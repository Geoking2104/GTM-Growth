import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeVisibilityStores, insertDataset } from "../src/console/ai-visibility-store.js";
import { normalizeImport } from "../src/console/ai-visibility.js";
import { answerAccuracyRoutes } from "../src/console/answer-accuracy-routes.js";
import { countBriefs, countClaimReviews, countFacts } from "../src/console/answer-accuracy-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "answer-accuracy-"));
/** Fresh stores per test: the ops store and the dataset store are separate files. */
const useStores = () => {
  const root = dir();
  process.env.OPS_STORE_PATH = root;
  process.env.AI_VISIBILITY_PATH = path.join(root, "ai-visibility");
};
afterEach(() => {
  closeOpsStores();
  closeVisibilityStores();
  delete process.env.OPS_STORE_PATH;
  delete process.env.AI_VISIBILITY_PATH;
  vi.unstubAllEnvs();
});

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = () => answerAccuracyRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const makeDataset = (tenant: string, answers: string[]) => {
  const dataset = normalizeImport({
    brands: [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }],
    responses: answers.map((answer, i) => ({
      prompt: `Question ${i + 1} ?`,
      answer,
      source: "Import de test",
      observedAt: "2026-12-12T09:00:00Z",
      measurement: { engine: "claude", mode: "api" },
    })),
  }, "imported");
  insertDataset(tenant, dataset);
  return dataset;
};

type Claim = { claimKey: string; sentence: string; brand: string; origin: { engine: string | null; mode: string | null }; candidateFacts: Array<{ factId: string }>; review: { verdict: string } | null };
type Metrics = { origins: Array<{ origin: { engine: string | null; mode: string | null }; metrics: { reviewed: number; consistent: number; contradicted: number; unverifiable: number; accuracyRate: { value: number | null; numerator: number; denominator: number } } }> };
type Opportunity = { type: string; factId?: string; claimKey?: string; measuredClaims?: number };
type Brief = { id: string; status: string; type: string; decidedAt: string | null; facts: Array<{ id: string }>; claims: Array<{ claimKey: string }> };

const saveFact = async (map: Map<string, ConsoleRoute>, id: string, fact: string, brand = "Acme CRM") =>
  map.get("/answer-accuracy/fact-save")!.handler(ctx({ body: { id, brand, fact, sourceUrl: `https://acme.fr/${id}` } }));

describe("brand accuracy routes (G03.06)", () => {
  it("guards writes with adminOnly, the tenant scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/answer-accuracy/fact-save", "/answer-accuracy/fact-delete", "/answer-accuracy/review-save", "/answer-accuracy/brief-draft", "/answer-accuracy/brief-approve", "/answer-accuracy/brief-reject"]) {
      expect(map.get(route)?.adminOnly).toBe(true);
    }
    for (const route of ["/answer-accuracy/fact-list", "/answer-accuracy/claims", "/answer-accuracy/metrics", "/answer-accuracy/opportunities", "/answer-accuracy/brief-list"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy();
    }
    await expect(map.get("/answer-accuracy/fact-save")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/answer-accuracy/fact-list")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/answer-accuracy/fact-save")!.handler(ctx({ body: { id: "Bad Slug", brand: "Acme CRM", fact: "Un fait confirmé suffisamment long.", sourceUrl: "https://acme.fr/a" } }))).rejects.toThrow(/slug/);
    await expect(map.get("/answer-accuracy/fact-save")!.handler(ctx({ body: { id: "ok-fact", brand: "Acme CRM", fact: "Trop bref", sourceUrl: "https://acme.fr/a" } }))).rejects.toThrow(/Fait produit requis/);
    await expect(map.get("/answer-accuracy/claims")!.handler(ctx({ body: {} }))).rejects.toThrow(/id de jeu de données/);
    await expect(map.get("/answer-accuracy/claims")!.handler(ctx({ body: { datasetId: "missing" } }))).rejects.toThrow(/introuvable/);
    await expect(map.get("/answer-accuracy/metrics")!.handler(ctx({ body: {} }))).rejects.toThrow(/Marque requise/);
    await expect(map.get("/answer-accuracy/brief-approve")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de brief requis/);
  });

  it("saves, corrects and deletes confirmed facts idempotently", async () => {
    useStores();
    const map = routeMap();
    const saved = await saveFact(map, "pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.") as { fact: { id: string; fact: string; sourceUrl: string } };
    expect(saved.fact).toMatchObject({ id: "pricing-free-plan", fact: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", sourceUrl: "https://acme.fr/pricing-free-plan" });
    await saveFact(map, "pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 5 utilisateurs."); // correction updates in place
    expect(countFacts("acme")).toBe(1);
    const listed = await map.get("/answer-accuracy/fact-list")!.handler(ctx()) as { facts: Array<{ id: string; fact: string }> };
    expect(listed.facts).toHaveLength(1);
    expect(listed.facts[0].fact).toContain("5 utilisateurs");
    const removed = await map.get("/answer-accuracy/fact-delete")!.handler(ctx({ body: { id: "pricing-free-plan" } })) as { deleted: boolean };
    expect(removed.deleted).toBe(true);
    expect(await map.get("/answer-accuracy/fact-delete")!.handler(ctx({ body: { id: "pricing-free-plan" } }))).toMatchObject({ deleted: false });
  });

  it("extracts claims with candidate facts and reviews them correctably, per origin", async () => {
    useStores();
    const map = routeMap();
    await saveFact(map, "pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");
    const dataset = makeDataset("acme", ["Acme CRM est excellent. Le plan gratuit d'Acme CRM inclut 3 utilisateurs."]);
    const listed = await map.get("/answer-accuracy/claims")!.handler(ctx({ body: { datasetId: dataset.id, brand: "Acme CRM" } })) as { claims: Claim[]; note: string };
    expect(listed.note).toContain("answer-accuracy-v1");
    expect(listed.claims).toHaveLength(2);
    const [first, second] = listed.claims;
    expect(first.sentence).toBe("Acme CRM est excellent.");
    expect(second.sentence).toBe("Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");
    expect(second.candidateFacts.map((suggestion) => suggestion.factId)).toContain("pricing-free-plan"); // labeled suggestion, never a verdict
    expect(first.candidateFacts).toHaveLength(0);

    const reviewBody = (claim: Claim, verdict: string, factIds: string[]) => ({
      claimKey: claim.claimKey, brand: "Acme CRM", sentence: claim.sentence,
      engine: claim.origin.engine, mode: claim.origin.mode, verdict, factIds,
    });
    await map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(first, "contradicted", ["pricing-free-plan"]) }));
    await map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(second, "consistent", ["pricing-free-plan"]) }));
    const metrics = await map.get("/answer-accuracy/metrics")!.handler(ctx({ body: { brand: "Acme CRM" } })) as Metrics;
    expect(metrics.origins).toHaveLength(1); // one origin, never pooled
    expect(metrics.origins[0].origin).toEqual({ engine: "claude", mode: "api" });
    expect(metrics.origins[0].metrics).toMatchObject({ reviewed: 2, consistent: 1, contradicted: 1 });
    expect(metrics.origins[0].metrics.accuracyRate).toEqual({ value: 0.5, numerator: 1, denominator: 2 });

    await expect(map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(first, "consistent", ["unknown-fact"]) }))).rejects.toThrow(/Fait produit confirmé introuvable/);
    await map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(first, "consistent", ["pricing-free-plan"]) })); // the false positive is corrected
    expect(countClaimReviews("acme")).toBe(2); // idempotent per claim, never duplicated
    const corrected = await map.get("/answer-accuracy/metrics")!.handler(ctx({ body: { brand: "Acme CRM" } })) as Metrics;
    expect(corrected.origins[0].metrics.accuracyRate).toEqual({ value: 1, numerator: 2, denominator: 2 });

    const reloaded = await map.get("/answer-accuracy/claims")!.handler(ctx({ body: { datasetId: dataset.id, brand: "Acme CRM" } })) as { claims: Claim[] };
    expect(reloaded.claims.find((claim) => claim.claimKey === first.claimKey)?.review).toMatchObject({ verdict: "consistent" });
  });

  it("grounds opportunities and briefs on verbatim evidence, with explicit approval", async () => {
    useStores();
    const map = routeMap();
    await saveFact(map, "pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");
    await saveFact(map, "soc2-certified", "Acme CRM est certifié SOC 2 Type II.");
    const dataset = makeDataset("acme", ["Acme CRM est excellent. Le plan gratuit d'Acme CRM inclut 3 utilisateurs."]);
    const listed = await map.get("/answer-accuracy/claims")!.handler(ctx({ body: { datasetId: dataset.id, brand: "Acme CRM" } })) as { claims: Claim[] };
    const [first, second] = listed.claims;
    const reviewBody = (claim: Claim, verdict: string, factIds: string[]) => ({
      claimKey: claim.claimKey, brand: "Acme CRM", sentence: claim.sentence,
      engine: claim.origin.engine, mode: claim.origin.mode, verdict, factIds,
    });
    await map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(first, "consistent", ["pricing-free-plan"]) }));
    await map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(second, "consistent", ["pricing-free-plan"]) }));

    const before = await map.get("/answer-accuracy/opportunities")!.handler(ctx({ body: { brand: "Acme CRM" } })) as { opportunities: Opportunity[] };
    expect(before.opportunities).toHaveLength(1); // only the unobserved SOC 2 fact: pricing is reviewed, nothing invented
    expect(before.opportunities[0]).toMatchObject({ type: "unrepresented-fact", factId: "soc2-certified", measuredClaims: 2 });

    const draft = await map.get("/answer-accuracy/brief-draft")!.handler(ctx({ body: { id: "brief-soc2", brand: "Acme CRM", type: "unrepresented-fact", factIds: ["soc2-certified"], objective: "Publier la page conformité." } })) as { brief: Brief; note: string };
    expect(draft.brief).toMatchObject({ id: "brief-soc2", status: "draft", type: "unrepresented-fact", decidedAt: null });
    expect(draft.brief.facts).toEqual([expect.objectContaining({ id: "soc2-certified" })]); // verbatim product evidence
    expect(draft.note).toContain("approbation explicite");

    // evidence-gated: a brief cannot reference an uncontradicted or unrepresented-by-name fact
    await expect(map.get("/answer-accuracy/brief-draft")!.handler(ctx({ body: { id: "brief-bad", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [first.claimKey], factIds: ["pricing-free-plan"] } }))).rejects.toThrow(/Affirmation contredite introuvable/);
    await expect(map.get("/answer-accuracy/brief-draft")!.handler(ctx({ body: { id: "brief-bad", brand: "Acme CRM", type: "unrepresented-fact", factIds: ["pricing-free-plan"], objective: "x" } }))).rejects.toThrow(/Fait non représenté introuvable/);

    // the approval flow: a decided brief never changes
    const approved = await map.get("/answer-accuracy/brief-approve")!.handler(ctx({ body: { id: "brief-soc2" } })) as { brief: Brief };
    expect(approved.brief).toMatchObject({ status: "approved", decidedAt: expect.any(String) });
    await expect(map.get("/answer-accuracy/brief-approve")!.handler(ctx({ body: { id: "brief-soc2" } }))).rejects.toThrow(/Seul un brouillon/);
    await expect(map.get("/answer-accuracy/brief-draft")!.handler(ctx({ body: { id: "brief-soc2", brand: "Acme CRM", type: "unrepresented-fact", factIds: ["soc2-certified"] } }))).rejects.toThrow(/déjà approuvé/);
    await expect(map.get("/answer-accuracy/brief-reject")!.handler(ctx({ body: { id: "brief-soc2" } }))).rejects.toThrow(/Seul un brouillon/);

    // the evidence chain stays intact: a referenced fact is never silently deleted
    await expect(map.get("/answer-accuracy/fact-delete")!.handler(ctx({ body: { id: "soc2-certified" } }))).rejects.toThrow(/Fait référencé/);
    const briefs = await map.get("/answer-accuracy/brief-list")!.handler(ctx({ body: { brand: "Acme CRM", status: "approved" } })) as { briefs: Brief[] };
    expect(briefs.briefs).toHaveLength(1);
    expect(countBriefs("acme")).toBe(1);

    // a contradicted claim becomes a correction opportunity, then a brief
    await map.get("/answer-accuracy/review-save")!.handler(ctx({ body: reviewBody(first, "contradicted", ["pricing-free-plan"]) }));
    const after = await map.get("/answer-accuracy/opportunities")!.handler(ctx({ body: { brand: "Acme CRM" } })) as { opportunities: Opportunity[] };
    const contradicted = after.opportunities.find((item) => item.type === "contradicted-claim");
    expect(contradicted).toMatchObject({ claimKey: first.claimKey, sentence: "Acme CRM est excellent." });
    const correction = await map.get("/answer-accuracy/brief-draft")!.handler(ctx({ body: { id: "brief-correction", brand: "Acme CRM", type: "contradicted-claim", claimKeys: [first.claimKey], factIds: ["pricing-free-plan"] } })) as { brief: Brief };
    expect(correction.brief.claims).toEqual([expect.objectContaining({ claimKey: first.claimKey })]); // verbatim claim evidence
    const rejected = await map.get("/answer-accuracy/brief-reject")!.handler(ctx({ body: { id: "brief-correction" } })) as { brief: Brief };
    expect(rejected.brief).toMatchObject({ status: "rejected" });
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await saveFact(map, "pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");
    makeDataset("acme", ["Acme CRM est excellent."]);
    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const facts = await map.get("/answer-accuracy/fact-list")!.handler(other) as { facts: unknown[] };
    expect(facts.facts).toHaveLength(0);
    const metrics = await map.get("/answer-accuracy/metrics")!.handler(ctx({ ...other, body: { brand: "Acme CRM" } })) as Metrics;
    expect(metrics.origins).toEqual([]); // no review leaks across tenants
    const opportunities = await map.get("/answer-accuracy/opportunities")!.handler(ctx({ ...other, body: { brand: "Acme CRM" } })) as { opportunities: unknown[] };
    expect(opportunities.opportunities).toHaveLength(0);
    expect(countFacts("blogilvista")).toBe(0);
    expect(countClaimReviews("blogilvista")).toBe(0);
    expect(countBriefs("blogilvista")).toBe(0);
  });
});
