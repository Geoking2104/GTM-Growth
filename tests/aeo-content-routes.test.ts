import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeVisibilityStores, insertDataset } from "../src/console/ai-visibility-store.js";
import { normalizeImport } from "../src/console/ai-visibility.js";
import { aeoContentRoutes } from "../src/console/aeo-content-routes.js";
import { countDrafts } from "../src/console/aeo-content-store.js";
import { upsertFact } from "../src/console/answer-accuracy-store.js";
import { validateProductFact } from "../src/console/answer-accuracy.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "aeo-content-"));
/** Fresh stores per test: the ops store (facts, drafts) and the dataset store are separate files. */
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

const routeMap = () => aeoContentRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const NOW = "2026-12-13T10:00:00Z";
const makeDataset = (tenant: string, prompts: string[]) => {
  const dataset = normalizeImport({
    brands: [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }],
    responses: prompts.map((prompt, i) => ({
      prompt,
      answer: `Réponse observée ${i + 1}.`,
      source: "Import de test",
      observedAt: "2026-12-12T09:00:00Z",
      measurement: { engine: "claude", mode: "api" },
    })),
  }, "imported");
  insertDataset(tenant, dataset);
  return dataset;
};
const saveFact = (id: string, fact: string, sourceUrl: string, brand = "Acme CRM") =>
  upsertFact("acme", validateProductFact({ id, brand, fact, sourceUrl }, NOW));

type Draft = { id: string; status: string; decidedAt: string | null; prompt: string; datasetId: string; brand: string; questions: Array<{ supported: boolean; answer: string | null; source: { factId: string; sourceUrl: string } | null }>; claims: Array<{ text: string; source: { factId: string } }>; internalLinks: Array<{ url: string }>; structuredData: { mainEntity: unknown[] } };
type Summary = { summary: { contentVersion: string; drafts: number; types: Array<{ type: string; draft: number; approved: number }> }; note: string };

const PROMPT = "Quel est le plan gratuit d'Acme CRM ?";
const generate = (map: Map<string, ConsoleRoute>, body: Record<string, unknown>) =>
  map.get("/aeo-content/draft-generate")!.handler(ctx({ body })) as Promise<{ draft: Draft; note: string }>;

describe("AEO content preparation routes (G04.02)", () => {
  it("guards writes with adminOnly, the tenant scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/aeo-content/draft-generate", "/aeo-content/draft-save", "/aeo-content/draft-approve", "/aeo-content/draft-delete"]) {
      expect(map.get(route)?.adminOnly).toBe(true);
    }
    for (const route of ["/aeo-content/draft-list", "/aeo-content/draft-summary"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy();
    }
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/aeo-content/draft-list")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ body: {} }))).rejects.toThrow(/Panneau de visibilité IA introuvable/); // no stored panel for this tenant
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ body: { datasetId: "missing-dataset" } }))).rejects.toThrow(/Panneau de visibilité IA introuvable/);
    const dataset = makeDataset("acme", [PROMPT]);
    const valid = { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] };
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ body: { ...valid, type: "blog" } }))).rejects.toThrow(/Type de contenu requis/);
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ body: { ...valid, prompt: "Question jamais posée ?" } }))).rejects.toThrow(/introuvable dans le panneau stocké/);
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ body: { ...valid, factIds: [] } }))).rejects.toThrow(/Au moins un fait produit confirmé/);
    await expect(map.get("/aeo-content/draft-save")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de brouillon/);
    await expect(map.get("/aeo-content/draft-save")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Brouillon introuvable/);
    await expect(map.get("/aeo-content/draft-approve")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de brouillon/);
    await expect(map.get("/aeo-content/draft-approve")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Brouillon introuvable/);
    await expect(map.get("/aeo-content/draft-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de brouillon/);
  });

  it("generates a draft from an observed panel prompt, grounded on live confirmed facts", async () => {
    useStores();
    const map = routeMap();
    saveFact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", "https://acme.fr/pricing");
    saveFact("soc2-certified", "Acme CRM est certifié SOC 2 Type II.", "https://acme.fr/conformite");
    const dataset = makeDataset("acme", [PROMPT]);
    const saved = await generate(map, { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"], note: "À relire." });
    expect(saved.draft).toMatchObject({ id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", status: "draft", decidedAt: null, datasetId: dataset.id, prompt: PROMPT, note: "À relire." });
    expect(saved.note).toContain("aeo-content-v1");
    expect(saved.draft.questions).toHaveLength(4);
    expect(saved.draft.questions.every((question) => question.supported)).toBe(true); // the pricing fact carries the questions' vocabulary
    expect(saved.draft.questions.every((question) => question.answer === "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.")).toBe(true); // verbatim, sourced
    expect(saved.draft.questions[0].source).toEqual({ factId: "pricing-free-plan", sourceUrl: "https://acme.fr/pricing" });
    expect(saved.draft.claims).toEqual([{ text: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", source: { factId: "pricing-free-plan", sourceUrl: "https://acme.fr/pricing" } }]);
    expect(saved.draft.internalLinks).toEqual([{ url: "https://acme.fr/pricing", anchor: "Le plan gratuit d'Acme CRM inclut 3 utilisateurs." }]);
    expect(saved.draft.structuredData.mainEntity).toHaveLength(4);
    await generate(map, { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] }); // regeneration corrects in place
    expect(countDrafts("acme")).toBe(1); // idempotent per id, never duplicated
    await expect(generate(map, { id: "faq-unknown", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["missing-fact"] })).rejects.toThrow(/introuvable pour cette marque/); // live fact check, never an assumed source
  });

  it("keeps the draft editable until the explicit approval freezes it", async () => {
    useStores();
    const map = routeMap();
    saveFact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", "https://acme.fr/pricing");
    saveFact("soc2-certified", "Acme CRM est certifié SOC 2 Type II.", "https://acme.fr/conformite");
    const dataset = makeDataset("acme", [PROMPT]);
    await generate(map, { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] });
    const revised = await map.get("/aeo-content/draft-save")!.handler(ctx({ body: { id: "faq-plan-gratuit", prompt: PROMPT, factIds: ["soc2-certified"], note: "Ancré conformité." } })) as { draft: Draft };
    expect(revised.draft.note).toBe("Ancré conformité."); // the draft stays editable
    expect(revised.draft.claims).toEqual([{ text: "Acme CRM est certifié SOC 2 Type II.", source: { factId: "soc2-certified", sourceUrl: "https://acme.fr/conformite" } }]); // re-grounded on the new named sources
    expect(revised.draft.questions.every((question) => question.supported)).toBe(false); // the SOC 2 fact supports none of the pricing questions
    expect(revised.draft.structuredData.mainEntity).toHaveLength(0); // structured data carries supported answers only

    const approved = await map.get("/aeo-content/draft-approve")!.handler(ctx({ body: { id: "faq-plan-gratuit" } })) as { draft: Draft };
    expect(approved.draft).toMatchObject({ status: "approved", decidedAt: expect.any(String) }); // the explicit decision
    await expect(map.get("/aeo-content/draft-save")!.handler(ctx({ body: { id: "faq-plan-gratuit", prompt: PROMPT, factIds: ["pricing-free-plan"] } }))).rejects.toThrow(/déjà approuvé/); // frozen
    await expect(generate(map, { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] })).rejects.toThrow(/déjà approuvé/); // never overwritten
    await expect(map.get("/aeo-content/draft-approve")!.handler(ctx({ body: { id: "faq-plan-gratuit" } }))).rejects.toThrow(/déjà approuvé/); // decided once
    expect(countDrafts("acme")).toBe(1);
  });

  it("lists, summarizes and deletes drafts idempotently", async () => {
    useStores();
    const map = routeMap();
    saveFact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", "https://acme.fr/pricing");
    const dataset = makeDataset("acme", [PROMPT]);
    await generate(map, { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] });
    await generate(map, { id: "comparison-plan", brand: "Acme CRM", type: "comparison", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] });
    await map.get("/aeo-content/draft-approve")!.handler(ctx({ body: { id: "comparison-plan" } }));
    expect(countDrafts("acme")).toBe(2);
    const listed = await map.get("/aeo-content/draft-list")!.handler(ctx()) as { drafts: Draft[]; note: string };
    expect(listed.drafts).toHaveLength(2);
    expect(listed.note).toContain("jamais une invention");
    const byType = await map.get("/aeo-content/draft-list")!.handler(ctx({ body: { type: "faq" } })) as { drafts: Draft[] };
    expect(byType.drafts.map((draft) => draft.id)).toEqual(["faq-plan-gratuit"]);
    const byStatus = await map.get("/aeo-content/draft-list")!.handler(ctx({ body: { status: "approved" } })) as { drafts: Draft[] };
    expect(byStatus.drafts.map((draft) => draft.id)).toEqual(["comparison-plan"]);
    const byBrand = await map.get("/aeo-content/draft-list")!.handler(ctx({ body: { brand: "Beta CRM" } })) as { drafts: Draft[] };
    expect(byBrand.drafts).toHaveLength(0);
    const summary = await map.get("/aeo-content/draft-summary")!.handler(ctx()) as Summary;
    expect(summary.summary.contentVersion).toBe("aeo-content-v1");
    expect(summary.summary.drafts).toBe(2);
    expect(summary.summary.types.find((entry) => entry.type === "faq")).toEqual({ type: "faq", draft: 1, approved: 0 });
    expect(summary.summary.types.find((entry) => entry.type === "comparison")).toEqual({ type: "comparison", draft: 0, approved: 1 });
    const removed = await map.get("/aeo-content/draft-delete")!.handler(ctx({ body: { id: "faq-plan-gratuit" } })) as { deleted: boolean };
    expect(removed.deleted).toBe(true);
    expect(await map.get("/aeo-content/draft-delete")!.handler(ctx({ body: { id: "faq-plan-gratuit" } }))).toMatchObject({ deleted: false });
    expect(countDrafts("acme")).toBe(1);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    saveFact("pricing-free-plan", "Le plan gratuit d'Acme CRM inclut 3 utilisateurs.", "https://acme.fr/pricing");
    const dataset = makeDataset("acme", [PROMPT]);
    await generate(map, { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", datasetId: dataset.id, prompt: PROMPT, factIds: ["pricing-free-plan"] });
    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    makeDataset("blogilvista", [PROMPT]);
    const listed = await map.get("/aeo-content/draft-list")!.handler(other) as { drafts: Draft[] };
    expect(listed.drafts).toHaveLength(0); // no draft leaks across tenants
    const summary = await map.get("/aeo-content/draft-summary")!.handler(other) as Summary;
    expect(summary.summary.drafts).toBe(0);
    await expect(map.get("/aeo-content/draft-generate")!.handler(ctx({ ...other, body: { id: "faq-plan-gratuit", brand: "Acme CRM", type: "faq", prompt: PROMPT, factIds: ["pricing-free-plan"] } }))).rejects.toThrow(/introuvable pour cette marque/); // another tenant's confirmed facts never ground its drafts
    await expect(map.get("/aeo-content/draft-save")!.handler(ctx({ ...other, body: { id: "faq-plan-gratuit", prompt: PROMPT, factIds: ["pricing-free-plan"] } }))).rejects.toThrow(/Brouillon introuvable/); // another tenant's draft is never editable from outside
    expect(await map.get("/aeo-content/draft-delete")!.handler(ctx({ ...other, body: { id: "faq-plan-gratuit" } }))).toMatchObject({ deleted: false });
    expect(countDrafts("blogilvista")).toBe(0);
    expect(countDrafts("acme")).toBe(1);
  });
});
