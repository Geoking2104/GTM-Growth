import { describe, expect, it } from "vitest";
import {
  AEO_CONTENT_VERSION,
  CONTENT_TYPES,
  approveContentDraft,
  contentDraftSummary,
  prepareContentDraft,
  type AeoContentDraft,
} from "../src/console/aeo-content.js";
import type { ProductFact } from "../src/console/answer-accuracy.js";

const NOW = "2026-12-13T10:00:00Z";
const PANEL = [
  { prompt: "Quel est le plan gratuit d'Acme CRM ?", observedAt: NOW },
  { prompt: "Acme CRM est-il fiable ?", observedAt: NOW },
];
const fact = (id: string, text: string, sourceUrl = "https://acme.fr/pricing"): ProductFact => ({ id, brand: "Acme CRM", fact: text, sourceUrl, confirmedAt: NOW });
const PRICING = fact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");
const SOC2 = fact("soc2-certified", "Acme CRM est certifié SOC 2 Type II.", "https://acme.fr/conformite");

describe("AEO content preparation (G04.02)", () => {
  it("prepares a draft from an observed prompt, grounded on verbatim confirmed facts", () => {
    const draft = prepareContentDraft({ id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["pricing-free-plan"], note: "À relire avant publication." }, PANEL, [PRICING, SOC2], "panel-import-001", NOW);
    expect(draft).toMatchObject({ id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: "panel-import-001", prompt: "Quel est le plan gratuit d'Acme CRM ?", status: "draft", decidedAt: null, note: "À relire avant publication." });
    expect(draft.titles).toHaveLength(3); // reused AEO Writer generators, bounded
    expect(draft.titles.every((title) => title.text.length === title.chars)).toBe(true);
    expect(draft.outline.h1).toContain("plan gratuit");
    expect(draft.claims).toEqual([{ text: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", source: { factId: "pricing-free-plan", sourceUrl: "https://acme.fr/pricing" } }]); // verbatim, sourced, never rewritten
    expect(draft.questions).toHaveLength(4);
    expect(draft.questions.every((question) => question.question.toLowerCase().includes("plan gratuit"))).toBe(true); // every question is about the observed prompt
    const again = prepareContentDraft({ id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["pricing-free-plan"] }, PANEL, [PRICING, SOC2], "panel-import-001", NOW);
    expect(again.questions).toEqual(draft.questions); // deterministic — the same input always yields the same draft
  });

  it("refuses a prompt the panel never observed — a FAQ is never invented", async () => {
    expect(() => prepareContentDraft({ id: "faq-invention", brand: "Acme CRM", type: "faq", prompt: "Question jamais posée ?", factIds: ["pricing-free-plan"] }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/introuvable dans le panneau stocké/);
  });

  it("requires named confirmed facts, fail-closed", () => {
    expect(() => prepareContentDraft({ id: "faq-nofact", brand: "Acme CRM", type: "faq", prompt: PANEL[0].prompt, factIds: [] }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/Au moins un fait produit confirmé/);
    expect(() => prepareContentDraft({ id: "faq-unknown", brand: "Acme CRM", type: "faq", prompt: PANEL[0].prompt, factIds: ["missing-fact"] }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/introuvable pour cette marque/);
    expect(() => prepareContentDraft({ id: "faq-other", brand: "Beta CRM", type: "faq", prompt: PANEL[0].prompt, factIds: ["pricing-free-plan"] }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/introuvable pour cette marque/); // a fact of another brand never grounds this draft
    expect(() => prepareContentDraft({ id: "faq-bad-id", brand: "Acme CRM", type: "faq", prompt: PANEL[0].prompt, factIds: ["x"] }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/Identifiants de faits invalides/);
    expect(() => prepareContentDraft({ id: "faq-bounds", brand: "Acme CRM", type: "faq", prompt: PANEL[0].prompt, factIds: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"] }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/Au plus 10 faits produit/);
  });

  it("validates the draft input fail-closed", () => {
    const base = { brand: "Acme CRM", type: "faq", prompt: PANEL[0].prompt, factIds: ["pricing-free-plan"] };
    expect(() => prepareContentDraft({ ...base, id: "Bad Slug" }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/slug/);
    expect(() => prepareContentDraft({ ...base, id: "faq-bad-type", type: "blog" }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/Type de contenu requis/);
    expect(() => prepareContentDraft({ ...base, id: "faq-bad-dataset" }, PANEL, [PRICING], "bad dataset", NOW)).toThrow(/Identifiant de panneau/);
    expect(() => prepareContentDraft({ ...base, id: "faq-empty-prompt", prompt: "  " }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/Prompt observé requis/);
    expect(() => prepareContentDraft({ ...base, id: "faq-long-note", note: "x".repeat(501) }, PANEL, [PRICING], "panel-import-001", NOW)).toThrow(/Note trop longue/);
    expect(() => prepareContentDraft({ ...base, id: "faq-bad-at" }, PANEL, [PRICING], "panel-import-001", "13/12/2026")).toThrow(/Horodatage ISO/);
  });

  it("flags every unsupported generated question — null answer, never an invention", () => {
    const draft = prepareContentDraft({ id: "faq-soc2", brand: "Acme CRM", type: "structured-data", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["soc2-certified"] }, PANEL, [PRICING, SOC2], "panel-import-001", NOW);
    expect(draft.questions.every((question) => question.supported)).toBe(false); // the SOC 2 fact shares no vocabulary with the generated pricing questions
    expect(draft.questions.every((question) => question.answer === null && question.source === null)).toBe(true); // flagged and unanswered, never an invented answer
    expect(draft.unsupported).toHaveLength(draft.questions.length);
    expect(draft.structuredData.mainEntity).toHaveLength(0); // structured data carries supported answers only
    expect(draft.claims).toEqual([{ text: "Acme CRM est certifié SOC 2 Type II.", source: { factId: "soc2-certified", sourceUrl: "https://acme.fr/conformite" } }]); // the claim itself stays verbatim and sourced
  });

  it("answers each supported question from its best-matching named fact, verbatim", () => {
    const draft = prepareContentDraft({ id: "faq-mixed", brand: "Acme CRM", type: "comparison", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["pricing-free-plan", "soc2-certified"] }, PANEL, [PRICING, SOC2], "panel-import-001", NOW);
    expect(draft.questions.every((question) => question.supported)).toBe(true); // the pricing fact carries the vocabulary the questions share
    for (const question of draft.questions) {
      expect(question.answer).toBe("Le plan gratuit d'Acme CRM inclut 3 utilisateurs.");
      expect(question.source).toEqual({ factId: "pricing-free-plan", sourceUrl: "https://acme.fr/pricing" });
    }
    expect(draft.structuredData.mainEntity).toHaveLength(4); // every supported question, answer verbatim, source named
    expect(draft.structuredData.mainEntity[0]).toEqual({ "@type": "Question", name: draft.questions[0].question, acceptedAnswer: { "@type": "Answer", text: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", sourceFactId: "pricing-free-plan" } });
    expect(draft.unsupported).toEqual([]);
    expect(draft.claims).toHaveLength(2); // both named facts stay the draft's supported claims
  });

  it("deduplicates internal links per source page", () => {
    const USERS = fact("pricing-users", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs actifs.");
    const draft = prepareContentDraft({ id: "faq-links", brand: "Acme CRM", type: "internal-links", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["pricing-free-plan", "pricing-users"] }, PANEL, [PRICING, USERS, SOC2], "panel-import-001", NOW);
    expect(draft.internalLinks).toEqual([{ url: "https://acme.fr/pricing", anchor: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs." }]); // same page linked once
    const two = prepareContentDraft({ id: "faq-links-two", brand: "Acme CRM", type: "internal-links", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["pricing-free-plan", "soc2-certified"] }, PANEL, [PRICING, SOC2], "panel-import-001", NOW);
    expect(two.internalLinks.map((link) => link.url).sort()).toEqual(["https://acme.fr/conformite", "https://acme.fr/pricing"]); // one link per evidence page, verbatim URLs
  });

  it("approves a draft once — an approved draft is never edited again", () => {
    const draft = prepareContentDraft({ id: "faq-approve", brand: "Acme CRM", type: "product", prompt: "Quel est le plan gratuit d'Acme CRM ?", factIds: ["pricing-free-plan"] }, PANEL, [PRICING], "panel-import-001", NOW);
    const approved = approveContentDraft(draft, NOW);
    expect(approved).toMatchObject({ status: "approved", decidedAt: NOW, updatedAt: NOW });
    expect(() => approveContentDraft(approved, NOW)).toThrow(/déjà approuvé/);
    expect(() => approveContentDraft(draft, "13/12/2026")).toThrow(/Horodatage ISO/);
  });

  it("summarizes versioned counts per type and status, never a rate", () => {
    const draftA = prepareContentDraft({ id: "faq-a", brand: "Acme CRM", type: "faq", prompt: PANEL[0].prompt, factIds: ["pricing-free-plan"] }, PANEL, [PRICING], "panel-import-001", NOW);
    const draftB = prepareContentDraft({ id: "faq-b", brand: "Acme CRM", type: "comparison", prompt: PANEL[0].prompt, factIds: ["pricing-free-plan"] }, PANEL, [PRICING], "panel-import-001", NOW);
    const summary = contentDraftSummary([draftA, approveContentDraft(draftB, NOW)] as AeoContentDraft[]);
    expect(summary.contentVersion).toBe(AEO_CONTENT_VERSION);
    expect(summary.drafts).toBe(2);
    expect(summary.types.map((entry) => entry.type)).toEqual([...CONTENT_TYPES]); // the explicit type order
    expect(summary.types.find((entry) => entry.type === "faq")).toEqual({ type: "faq", draft: 1, approved: 0 });
    expect(summary.types.find((entry) => entry.type === "comparison")).toEqual({ type: "comparison", draft: 0, approved: 1 });
    expect(summary.types.find((entry) => entry.type === "structured-data")).toEqual({ type: "structured-data", draft: 0, approved: 0 });
    expect(JSON.stringify(summary).match(/rate|taux/i)).toBeNull(); // a count, never a completion rate
  });
});
