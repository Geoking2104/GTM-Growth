import { describe, expect, it } from "vitest";
import {
  ACCURACY_NOTE,
  ANSWER_ACCURACY_VERSION,
  accuracyMetrics,
  BRIEF_FACTS_MAX,
  candidateFacts,
  claimKeyOf,
  contentOpportunities,
  decideBrief,
  extractClaims,
  FACT_TEXT_MAX,
  reviewClaim,
  reviewsByOrigin,
  validateBriefDraft,
  validateProductFact,
  type AccuracyDataset,
  type ClaimReview,
  type ProductFact,
} from "../src/console/answer-accuracy.js";

const BRANDS = [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }];
const NOW = "2026-12-13T10:00:00Z";
const dataset = (id: string, observations: AccuracyDataset["observations"]) => ({ id, createdAt: NOW, brands: BRANDS, observations });
const obs = (id: string, prompt: string, answer: string, engine = "claude", mode = "api") => ({ id, prompt, answer, observedAt: NOW, measurement: { engine, mode } });

const fact = (id: string, text: string, brand = "Acme CRM"): ProductFact => validateProductFact({ id, brand, fact: text, sourceUrl: "https://acme.fr/pricing" }, NOW);
const pricingFact = () => fact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");

const review = (claimKey: string, sentence: string, verdict: "consistent" | "contradicted" | "unverifiable", factIds: string[] = [], engine = "claude"): ClaimReview =>
  reviewClaim({ claimKey, brand: "Acme CRM", sentence, verdict, factIds, notes: null }, { engine, mode: "api" }, NOW);

/** o1 mentions Acme twice, o2 once (its second sentence), o3 is Beta-only on mistral. */
const claimsDataset = (): AccuracyDataset => dataset("d1", [
  obs("o1", "Question 1 ?", "Acme CRM est excellent. Le plan gratuit d'Acme CRM inclut 3 utilisateurs."),
  obs("o2", "Question 2 ?", "Beta CRM est fiable. Acme CRM propose aussi une offre gratuite."),
  obs("o3", "Question 3 ?", "Beta CRM est fiable.", "mistral"),
]);

describe("brand factual accuracy (G03.06)", () => {
  it("versions the review and states the no-invention, approval-required note", () => {
    expect(ANSWER_ACCURACY_VERSION).toBe("answer-accuracy-v1");
    expect(FACT_TEXT_MAX).toBe(500);
    expect(BRIEF_FACTS_MAX).toBe(10);
    expect(ACCURACY_NOTE).toContain("jamais à un fait inventé");
    expect(ACCURACY_NOTE).toContain("n'existe qu'après approbation explicite");
  });

  it("validates product facts fail-closed: declared, confirmed, sourced — never inferred", () => {
    const valid = validateProductFact({ id: "pricing-free-plan", brand: "Acme CRM", fact: "  Le plan gratuit d'Acme CRM inclut 3 utilisateurs.  ", sourceUrl: "https://acme.fr/pricing" }, NOW);
    expect(valid).toMatchObject({ id: "pricing-free-plan", brand: "Acme CRM", fact: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", sourceUrl: "https://acme.fr/pricing" });
    expect(() => validateProductFact({ id: "Bad Slug", brand: "Acme CRM", fact: "Un fait confirmé suffisamment long.", sourceUrl: "https://acme.fr/a" }, NOW)).toThrow(/slug/);
    expect(() => validateProductFact({ id: "x", brand: "Acme CRM", fact: "Un fait confirmé suffisamment long.", sourceUrl: "https://acme.fr/a" }, NOW)).toThrow(/slug/);
    expect(() => validateProductFact({ id: "ok-id", brand: "", fact: "Un fait confirmé suffisamment long.", sourceUrl: "https://acme.fr/a" }, NOW)).toThrow(/Marque/);
    expect(() => validateProductFact({ id: "ok-id", brand: "Acme CRM", fact: "Trop bref", sourceUrl: "https://acme.fr/a" }, NOW)).toThrow(/Fait produit requis/);
    expect(() => validateProductFact({ id: "ok-id", brand: "Acme CRM", fact: "Un fait confirmé suffisamment long.", sourceUrl: "ftp://acme.fr/a" }, NOW)).toThrow(/http\(s\)/);
    expect(() => validateProductFact({ id: "ok-id", brand: "Acme CRM", fact: "Un fait confirmé suffisamment long.", sourceUrl: "https://acme.fr/a" }, "13/12/2026")).toThrow(/ISO/);
  });

  it("extracts verbatim mention claims per origin, deterministically and with judge parity", () => {
    const claims = extractClaims(claimsDataset(), { brand: "Acme CRM" });
    expect(claims).toHaveLength(3); // o1's two sentences and o2's second sentence
    expect(claims.every((claim) => claim.brand === "Acme CRM" && claim.origin.engine === "claude" && claim.origin.mode === "api")).toBe(true);
    expect(claims.map((claim) => claim.sentence)).toEqual([
      "Acme CRM est excellent.",
      "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.",
      "Acme CRM propose aussi une offre gratuite.",
    ]);
    expect(claims[0]).toMatchObject({ datasetId: "d1", observationId: "o1", prompt: "Question 1 ?" });
    expect(claims.every((claim) => claim.claimKey === claimKeyOf(claim.observationId, claim.brand, claim.sentence))).toBe(true);
    expect(extractClaims(claimsDataset(), { brand: "Acme CRM", engine: "mistral" })).toHaveLength(0); // no Acme mention on mistral: nothing invented
    expect(extractClaims(claimsDataset(), {})).toHaveLength(5); // all brands: the three Acme claims plus Beta's mentions in o2 and o3
    expect(() => extractClaims(claimsDataset(), { brand: "Gamma CRM" })).toThrow(/Marque absente du jeu de données/);
    expect(extractClaims(claimsDataset(), { brand: "Acme CRM" })).toEqual(extractClaims(claimsDataset(), { brand: "Acme CRM" })); // deterministic
  });

  it("reviews claims fail-closed: verdicts rest anchored on explicit confirmed facts", () => {
    const consistent = review('["o1","Acme CRM","Acme CRM est excellent."]', "Acme CRM est excellent.", "consistent", ["pricing-free-plan"]);
    expect(consistent).toMatchObject({ verdict: "consistent", factIds: ["pricing-free-plan"], notes: null, brand: "Acme CRM" });
    expect(() => review("claim-key-x", "Phrase.", "consistent", [])).toThrow(/au moins un fait confirmé/);
    expect(() => review("claim-key-x", "Phrase.", "contradicted", [])).toThrow(/au moins un fait confirmé/);
    expect(() => review("claim-key-x", "Phrase.", "unverifiable", ["pricing-free-plan"])).toThrow(/aucun fait confirmé ne doit être référencé/);
    expect(() => review("claim-key-x", "Phrase.", "maybe")).toThrow(/Verdict requis/);
    expect(() => review("k".repeat(11), "Phrase.", "consistent", ["pas un slug!"])).toThrow(/slug/);
    expect(() => review("court", "Phrase.", "consistent", ["pricing-free-plan"])).toThrow(/Clé d'affirmation/);
    expect(() => review("k".repeat(9), "Phrase.", "consistent", [])).toThrow(/Clé d'affirmation/);
    expect(() => reviewClaim({ claimKey: "k".repeat(11), brand: "Acme CRM", sentence: "Phrase.", verdict: "consistent", factIds: ["pricing-free-plan"], notes: "n".repeat(501) }, { engine: null, mode: null }, NOW)).toThrow(/Notes trop longues/);
  });

  it("computes versioned accuracy metrics with explicit denominators, never a guessed rate", () => {
    const reviews = [
      review("claim-key-1", "S1.", "consistent", ["pricing-free-plan"]),
      review("claim-key-2", "S2.", "consistent", ["pricing-free-plan"]),
      review("claim-key-3", "S3.", "contradicted", ["pricing-free-plan"]),
      review("claim-key-4", "S4.", "unverifiable", []),
    ];
    const metrics = accuracyMetrics(reviews);
    expect(metrics).toMatchObject({ accuracyVersion: "answer-accuracy-v1", judgeVersion: "answer-judge-v1", reviewed: 4, consistent: 2, contradicted: 1, unverifiable: 1 });
    expect(metrics.accuracyRate).toEqual({ value: 2 / 3, numerator: 2, denominator: 3 });
    const empty = accuracyMetrics([]);
    expect(empty.accuracyRate).toEqual({ value: null, numerator: 0, denominator: 0 }); // empty is null, never zero
    const unverifiableOnly = accuracyMetrics([review("claim-key-4", "S4.", "unverifiable", [])]);
    expect(unverifiableOnly.accuracyRate.value).toBeNull(); // unverifiable never inflates the denominator
  });

  it("groups reviews per origin — accuracy is never pooled across origins", () => {
    const reviews = [
      review("claim-key-1", "S1.", "consistent", ["pricing-free-plan"], "claude"),
      review("claim-key-2", "S2.", "contradicted", ["pricing-free-plan"], "claude"),
      review("claim-key-3", "S3.", "consistent", ["pricing-free-plan"], "mistral"),
    ];
    const groups = reviewsByOrigin(reviews);
    expect(groups).toHaveLength(2);
    expect(groups[0].origin).toEqual({ engine: "claude", mode: "api" });
    expect(groups[0].reviews).toHaveLength(2);
    expect(groups[1].origin).toEqual({ engine: "mistral", mode: "api" });
    expect(accuracyMetrics(groups[0].reviews).accuracyRate).toEqual({ value: 0.5, numerator: 1, denominator: 2 });
    expect(accuracyMetrics(groups[1].reviews).accuracyRate).toEqual({ value: 1, numerator: 1, denominator: 1 });
  });

  it("suggests candidate facts by lexical overlap only, labeled and never a verdict", () => {
    const facts = [fact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs."), fact("beta-uptime", "Beta CRM garantit un temps de disponibilité de 99,9 %.", "Beta CRM")];
    const suggestions = candidateFacts("Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", facts, "Acme CRM");
    expect(suggestions).toHaveLength(1); // the Beta fact never matches another brand's claim
    expect(suggestions[0].factId).toBe("pricing-free-plan");
    expect(suggestions[0].sharedWords.length).toBeGreaterThan(0);
    expect(candidateFacts("Une phrase sans rapport avec le produit.", facts, "Acme CRM")).toHaveLength(0); // no overlap: no suggestion, never a guess
    expect(candidateFacts("Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", facts, "Beta CRM")).toHaveLength(0); // another brand's claim never sees Acme facts
  });

  it("lists evidence-backed opportunities only: contradicted claims and unrepresented facts", () => {
    const claims = extractClaims(claimsDataset(), { brand: "Acme CRM" });
    const [c1] = claims;
    const reviews = [
      { ...review(c1.claimKey, c1.sentence, "contradicted", ["pricing-free-plan"]), factIds: ["pricing-contrast"] },
      review(claims[1].claimKey, claims[1].sentence, "consistent", ["pricing-free-plan"]),
    ];
    const facts = [
      fact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs."),
      fact("soc2-certified", "Acme CRM est certifié SOC 2 Type II."),
      fact("security-sso", "Acme CRM intègre l'authentification unique SSO."),
    ];
    const opportunities = contentOpportunities(claims, reviews, facts);
    expect(opportunities).toHaveLength(3);
    const contradicted = opportunities.find((item) => item.type === "contradicted-claim");
    expect(contradicted).toMatchObject({ claimKey: c1.claimKey, sentence: c1.sentence, observationId: "o1", factIds: ["pricing-contrast"] });
    const unrepresented = opportunities.filter((item) => item.type === "unrepresented-fact");
    expect(unrepresented.map((item) => (item as { factId: string }).factId).sort()).toEqual(["security-sso", "soc2-certified"]); // pricing is referenced by a consistent review
    expect(unrepresented.every((item) => (item as { measuredClaims: number }).measuredClaims === 3)).toBe(true); // honest measured absence, never proof of absence
    // a contradicted review whose claim is no longer measurable yields nothing
    const stale = contentOpportunities([], reviews, facts);
    expect(stale.filter((item) => item.type === "contradicted-claim")).toHaveLength(0);
    // a lexically observed fact is not unrepresented, even without a review
    const observedOnly = contentOpportunities(claims, reviews, [fact("free-offer", "Acme CRM propose aussi une offre gratuite.")]);
    expect(observedOnly.filter((item) => item.type === "unrepresented-fact")).toHaveLength(0);
  });

  it("validates brief drafts fail-closed and grounds them on verbatim evidence", () => {
    const claims = extractClaims(claimsDataset(), { brand: "Acme CRM" });
    const c1 = claims[0];
    const draft = validateBriefDraft({ id: "brief-pricing-correction", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [c1.claimKey], factIds: ["pricing-contrast"], objective: "Corriger la page tarifs." }, NOW);
    expect(draft).toMatchObject({ id: "brief-pricing-correction", brand: "Acme CRM", type: "contradicted-claim", status: "draft", decidedAt: null, objective: "Corriger la page tarifs." });
    expect(() => validateBriefDraft({ id: "b", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [c1.claimKey], factIds: ["f"] }, NOW)).toThrow(/slug/);
    expect(() => validateBriefDraft({ id: "ok-brief", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [], factIds: ["f"] }, NOW)).toThrow(/au moins une affirmation contredite/);
    expect(() => validateBriefDraft({ id: "ok-brief", brand: "Acme CRM", type: "unrepresented-fact", claimKeys: [c1.claimKey], factIds: ["f"] }, NOW)).toThrow(/aucune affirmation contredite/);
    expect(() => validateBriefDraft({ id: "ok-brief", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [c1.claimKey], factIds: [] }, NOW)).toThrow(/au moins un fait confirmé/);
    expect(() => validateBriefDraft({ id: "ok-brief", brand: "Acme CRM", type: "unknown", claimKeys: [c1.claimKey], factIds: ["f"] }, NOW)).toThrow(/Type de brief requis/);
    expect(() => validateBriefDraft({ id: "ok-brief", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [c1.claimKey], factIds: ["ok-fact"], objective: "o".repeat(501) }, NOW)).toThrow(/Objectif trop long/);
  });

  it("decides briefs explicitly: only a draft can be approved or rejected, never re-decided", () => {
    const claims = extractClaims(claimsDataset(), { brand: "Acme CRM" });
    const draft = { ...validateBriefDraft({ id: "brief-1", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [claims[0].claimKey], factIds: ["pricing-contrast"] }, NOW), claims: [claims[0]], facts: [fact("pricing-contrast", "Le plan payant d'Acme CRM démarre à 29 euros par mois.")] };
    const approved = decideBrief(draft, "approved", NOW);
    expect(approved).toMatchObject({ status: "approved", decidedAt: NOW });
    expect(() => decideBrief(approved, "approved", NOW)).toThrow(/Seul un brouillon/);
    expect(() => decideBrief(approved, "rejected", NOW)).toThrow(/Seul un brouillon/);
    const rejected = decideBrief(draft, "rejected", NOW);
    expect(rejected).toMatchObject({ status: "rejected", decidedAt: NOW });
  });
});
