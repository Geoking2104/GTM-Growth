import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { HYPOTHESIS_NOTE } from "../src/console/prompt-templates.js";
import { promptPortfolioRoutes } from "../src/console/prompt-portfolio.js";
import {
  COHORT_PROMPTS_MAX,
  COHORT_QUESTIONS_MAX,
  PROMPT_COHORTS_MAX,
  addCohortPrompts,
  addCohortQuestions,
  createPromptCohort,
  deletePromptCohort,
  editCohortPrompt,
  getPromptCohort,
  listPromptCohorts,
  removeCohortPrompt,
  removeCohortQuestion,
  updatePromptCohort,
} from "../src/console/prompt-portfolio-store.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "prompts-"));
afterEach(() => { closeOpsStores(); vi.unstubAllEnvs(); });

const fields = {
  name: "CRM PME",
  offer: "un CRM pour PME",
  locale: "fr-FR",
  intent: "comparison",
  objective: "recommendation",
};

describe("prompt cohort store (G03.01)", () => {
  it("creates, lists, updates and deletes cohorts with bounds", () => {
    process.env.OPS_STORE_PATH = dir();
    const cohort = createPromptCohort("acme", fields);
    expect(cohort).toMatchObject({ name: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "recommendation" });
    expect(() => createPromptCohort("acme", { ...fields, locale: "FR" })).toThrow(/Locale invalide/);
    expect(() => createPromptCohort("acme", { ...fields, intent: "trending" })).toThrow(/Intention non autorisée/);
    expect(() => createPromptCohort("acme", { ...fields, objective: "ranking" })).toThrow(/Objectif non autorisé/);
    expect(() => createPromptCohort("acme", { ...fields, offer: " " })).toThrow(/Offre requise/);
    expect(listPromptCohorts("acme").map((c) => c.name)).toEqual(["CRM PME"]);

    // editing cohorts: only the provided fields change
    const updated = updatePromptCohort("acme", cohort.id, { name: "CRM PME — marché FR", objective: "visibility" });
    expect(updated).toMatchObject({ name: "CRM PME — marché FR", objective: "visibility", offer: "un CRM pour PME", locale: "fr-FR" });
    const after = getPromptCohort("acme", cohort.id);
    expect(after).toMatchObject({ name: "CRM PME — marché FR", intent: "comparison" });

    expect(() => getPromptCohort("acme", "missing")).toThrow(/introuvable/);
    expect(deletePromptCohort("acme", cohort.id)).toBe(true);
    expect(listPromptCohorts("acme")).toHaveLength(0);
    for (let i = 0; i < PROMPT_COHORTS_MAX; i++) createPromptCohort("acme", { ...fields, name: `Cohorte ${i + 1}` });
    expect(() => createPromptCohort("acme", { ...fields, name: "Une de trop" })).toThrow(/Limite de 20 cohortes/);
  });

  it("keeps cohorts tenant-scoped and validates the tenant id", () => {
    process.env.OPS_STORE_PATH = dir();
    const cohort = createPromptCohort("acme", fields);
    addCohortQuestions("acme", cohort.id, ["Quel CRM choisir ?"]);
    const other = createPromptCohort("blogilvista", { ...fields, name: "Autre périmètre" });
    expect(listPromptCohorts("blogilvista")).toHaveLength(1);
    expect(listPromptCohorts("blogilvista")[0].id).toBe(other.id);
    expect(getPromptCohort("blogilvista", other.id).questions).toHaveLength(0);
    expect(() => getPromptCohort("blogilvista", cohort.id)).toThrow(/introuvable/);
    expect(() => listPromptCohorts("ACME")).toThrow(/Invalid tenant/);
  });

  it("refuses duplicate questions and prompts structurally, first entry wins", () => {
    process.env.OPS_STORE_PATH = dir();
    const cohort = createPromptCohort("acme", fields);
    const first = addCohortQuestions("acme", cohort.id, ["Quel CRM choisir ?", "  quel   CRM choisir ?"]);
    expect(first.added).toHaveLength(1);
    expect(first.duplicates).toEqual([{ question: "quel CRM choisir ?" }]);
    const second = addCohortQuestions("acme", cohort.id, ["Quel CRM choisir ?", "Meilleur CRM PME ?"]);
    expect(second.added.map((q) => q.question)).toEqual(["Meilleur CRM PME ?"]);
    expect(second.duplicates).toEqual([{ question: "Quel CRM choisir ?" }]);
    expect(removeCohortQuestion("acme", cohort.id, "QUEL CRM CHOISIR ?")).toBe(true);
    expect(removeCohortQuestion("acme", cohort.id, "Quel CRM choisir ?")).toBe(false);

    const prompts = addCohortPrompts("acme", cohort.id, [{ text: "Quel CRM choisir ?", origin: "template", originVersion: "prompt-templates-v1" }]);
    expect(prompts.added).toHaveLength(1);
    const dup = addCohortPrompts("acme", cohort.id, [{ text: "quel   CRM choisir ?", origin: "manual" }]);
    expect(dup.added).toHaveLength(0);
    expect(dup.duplicates).toEqual([{ text: "quel CRM choisir ?", origin: "template" }]); // cleaned text, first origin kept, never merged
  });

  it("labels the hypothesis structurally from the origin, never from the caller", () => {
    process.env.OPS_STORE_PATH = dir();
    const cohort = createPromptCohort("acme", fields);
    const added = addCohortPrompts("acme", cohort.id, [
      { text: "Prompt manuel", origin: "manual" },
      { text: "Prompt template", origin: "template", originVersion: "prompt-templates-v1" },
      { text: "Prompt généré", origin: "local-generation", originVersion: "prompt-variants-v1" },
    ]);
    const byText = (text: string) => added.added.find((p) => p.text === text)!;
    expect(byText("Prompt manuel")).toMatchObject({ origin: "manual", originVersion: null, hypothesis: false });
    expect(byText("Prompt template")).toMatchObject({ origin: "template", originVersion: "prompt-templates-v1", hypothesis: true });
    expect(byText("Prompt généré")).toMatchObject({ origin: "local-generation", originVersion: "prompt-variants-v1", hypothesis: true });
    expect(() => addCohortPrompts("acme", cohort.id, [{ text: "x", origin: "nonsense" as never }])).toThrow(/Origine non autorisée/);
    const summary = listPromptCohorts("acme")[0];
    expect(summary).toMatchObject({ prompts: 3, hypotheses: 2, promptsByOrigin: { manual: 1, template: 1, "local-generation": 1 } });
  });

  it("edits and removes prompts, refusing to create duplicates by edit", () => {
    process.env.OPS_STORE_PATH = dir();
    const cohort = createPromptCohort("acme", fields);
    const added = addCohortPrompts("acme", cohort.id, [
      { text: "Premier prompt", origin: "template", originVersion: "prompt-templates-v1" },
      { text: "Deuxième prompt", origin: "manual" },
    ]);
    const first = added.added[0];
    const edited = editCohortPrompt("acme", cohort.id, first.id, "Premier prompt reformulé");
    expect(edited).toMatchObject({ text: "Premier prompt reformulé", origin: "template", hypothesis: true });
    expect(edited.editedAt).toBeTruthy();
    expect(() => editCohortPrompt("acme", cohort.id, first.id, "DEUXIÈME   prompt")).toThrow(/existe déjà/);
    expect(() => editCohortPrompt("acme", cohort.id, "missing", "texte")).toThrow(/introuvable/);
    expect(removeCohortPrompt("acme", cohort.id, added.added[1].id)).toBe(true);
    expect(removeCohortPrompt("acme", cohort.id, added.added[1].id)).toBe(false);
    expect(removeCohortPrompt("acme", cohort.id, first.id)).toBe(true); // an edited prompt stays removable
    expect(getPromptCohort("acme", cohort.id).prompts).toHaveLength(0);
  });

  it("bounds questions, prompts and text lengths", () => {
    process.env.OPS_STORE_PATH = dir();
    const cohort = createPromptCohort("acme", fields);
    expect(() => addCohortQuestions("acme", cohort.id, [`q`.repeat(301)])).toThrow(/300 caractères/);
    expect(() => addCohortQuestions("acme", cohort.id, [])).toThrow(/Au moins une question/);
    for (let i = 0; i < COHORT_QUESTIONS_MAX; i++) addCohortQuestions("acme", cohort.id, [`Question ${i} ?`]);
    expect(() => addCohortQuestions("acme", cohort.id, ["Une de trop ?"])).toThrow(/Limite de 50 questions/);
    expect(() => addCohortPrompts("acme", cohort.id, [{ text: "x".repeat(501), origin: "manual" }])).toThrow(/500 caractères/);
    for (let i = 0; i < COHORT_PROMPTS_MAX; i += 100) {
      addCohortPrompts("acme", cohort.id, Array.from({ length: 100 }, (_, j) => ({ text: `Prompt ${i + j}`, origin: "manual" as const })));
    }
    expect(() => addCohortPrompts("acme", cohort.id, [{ text: "Un de trop", origin: "manual" }])).toThrow(/Limite de 200 prompts/);
  });
});

describe("prompt portfolio routes (G03.01)", () => {
  const map = promptPortfolioRoutes().reduce((m, route) => m.set(route.path, route), new Map<string, ConsoleRoute>());
  const ctx = (extra: Record<string, unknown> = {}) => ({
    url: "",
    body: {},
    tenancy: { tenant: { id: "acme", domains: ["acme.fr"], growthProfile: { goal: "g1", offer: "un CRM pour PME", audience: "PME", market: "France" } } },
    ...extra,
  }) as unknown as HandlerContext;

  it("guards writes with adminOnly and the tenant scope", async () => {
    process.env.OPS_STORE_PATH = dir();
    for (const path of ["/prompt-portfolio/create", "/prompt-portfolio/update", "/prompt-portfolio/delete", "/prompt-portfolio/questions/add", "/prompt-portfolio/prompts/templates", "/prompt-portfolio/prompts/generate", "/prompt-portfolio/prompts/manual", "/prompt-portfolio/prompts/edit", "/prompt-portfolio/prompts/remove"]) {
      expect(map.get(path)?.adminOnly).toBe(true);
    }
    expect(map.get("/prompt-portfolio/list")?.adminOnly).toBeFalsy();
    await expect(map.get("/prompt-portfolio/list")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
  });

  it("creates a cohort from the declared offer, or the tenant growth profile offer, never invented", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await map.get("/prompt-portfolio/create")!.handler(ctx({ body: { name: "CRM PME", locale: "fr-FR", intent: "comparison", objective: "recommendation" } })) as { cohort: { id: string; offer: string }; note: string };
    expect(created.cohort.offer).toBe("un CRM pour PME"); // growth-profile offer, declared by the user
    expect(created.note).toContain("hypothèses");
    await expect(map.get("/prompt-portfolio/create")!.handler(ctx({ body: { name: "Sans offre", locale: "fr-FR", intent: "comparison", objective: "recommendation" }, tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } } }))).rejects.toThrow(/Offre requise/);
    const explicit = await map.get("/prompt-portfolio/create")!.handler(ctx({ body: { name: "Offre explicite", offer: "un audit GEO", locale: "fr-FR", intent: "discovery", objective: "visibility" } })) as { cohort: { offer: string } };
    expect(explicit.cohort.offer).toBe("un audit GEO");
    await expect(map.get("/prompt-portfolio/create")!.handler(ctx({ body: { name: "Mauvaise locale", offer: "x", locale: "france", intent: "discovery", objective: "visibility" } }))).rejects.toThrow(/Locale invalide/);
  });

  it("runs the full flow: questions, templates, local generation, manual prompts, edit, update", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await map.get("/prompt-portfolio/create")!.handler(ctx({ body: { name: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "recommendation" } })) as { cohort: { id: string } };
    const id = created.cohort.id;

    const questions = await map.get("/prompt-portfolio/questions/add")!.handler(ctx({ body: { id, questions: ["Quel CRM choisir pour une PME ?", "Meilleur CRM pour PME ?"] } })) as { added: unknown[]; duplicates: unknown[] };
    expect(questions.added).toHaveLength(2);
    const dupQuestions = await map.get("/prompt-portfolio/questions/add")!.handler(ctx({ body: { id, questions: ["quel CRM choisir pour une PME ?"] } })) as { added: unknown[]; duplicates: unknown[] };
    expect(dupQuestions.added).toHaveLength(0);
    expect(dupQuestions.duplicates).toHaveLength(1);

    const templates = await map.get("/prompt-portfolio/prompts/templates")!.handler(ctx({ body: { id } })) as {
      added: Array<{ text: string; origin: string; hypothesis: boolean }>; templatesVersion: string; note: string; cohort: { prompts: unknown[] };
    };
    expect(templates.added).toHaveLength(2);
    expect(templates.added.every((p) => p.origin === "template" && p.hypothesis === true)).toBe(true);
    expect(templates.templatesVersion).toBe("prompt-templates-v1");
    expect(templates.note).toBe(HYPOTHESIS_NOTE);

    const generated = await map.get("/prompt-portfolio/prompts/generate")!.handler(ctx({ body: { id, perQuestion: 2 } })) as {
      added: Array<{ origin: string; hypothesis: boolean }>; variantsVersion: string;
    };
    expect(generated.added.length).toBeGreaterThanOrEqual(2);
    expect(generated.added.every((p) => p.origin === "local-generation" && p.hypothesis === true)).toBe(true);
    expect(generated.variantsVersion).toBe("prompt-variants-v1");

    const manual = await map.get("/prompt-portfolio/prompts/manual")!.handler(ctx({ body: { id, texts: ["Mon prompt à moi pour comparer les CRM"] } })) as {
      added: Array<{ origin: string; hypothesis: boolean }>; cohort: { prompts: Array<{ origin: string; hypothesis: boolean; editedAt: string | null }> };
    };
    expect(manual.added[0]).toMatchObject({ origin: "manual", hypothesis: false });
    const stored = manual.cohort.prompts;
    expect(stored.filter((p) => p.hypothesis).length).toBe(templates.added.length + generated.added.length);
    expect(stored.filter((p) => !p.hypothesis)).toHaveLength(1);

    const manualPrompt = stored.find((p) => p.origin === "manual")!;
    const edited = await map.get("/prompt-portfolio/prompts/edit")!.handler(ctx({ body: { id, promptId: (manualPrompt as unknown as { id: string }).id, text: "Mon prompt à moi, reformulé" } })) as { prompt: { text: string; editedAt: string } };
    expect(edited.prompt.text).toBe("Mon prompt à moi, reformulé");
    expect(edited.prompt.editedAt).toBeTruthy();

    const updated = await map.get("/prompt-portfolio/update")!.handler(ctx({ body: { id, name: "CRM PME — FR", objective: "visibility" } })) as { cohort: { name: string; objective: string; offer: string } };
    expect(updated.cohort).toMatchObject({ name: "CRM PME — FR", objective: "visibility", offer: "un CRM pour PME" });
    await expect(map.get("/prompt-portfolio/update")!.handler(ctx({ body: { id, offer: "" } }))).rejects.toThrow(/Offre vide/);

    const full = await map.get("/prompt-portfolio/get")!.handler(ctx({ body: { id } })) as { cohort: { name: string; questions: unknown[]; prompts: unknown[] }; provenance: { templatesVersion: string } };
    expect(full.cohort.name).toBe("CRM PME — FR");
    expect(full.cohort.questions).toHaveLength(2);
    expect(full.cohort.prompts).toHaveLength(templates.added.length + generated.added.length + 1);
    expect(full.provenance.templatesVersion).toBe("prompt-templates-v1");

    const listed = await map.get("/prompt-portfolio/list")!.handler(ctx()) as { cohorts: Array<{ prompts: number; hypotheses: number; promptsByOrigin: Record<string, number> }> };
    expect(listed.cohorts[0].promptsByOrigin).toMatchObject({ template: 2, "local-generation": generated.added.length, manual: 1 });
    expect(listed.cohorts[0].hypotheses).toBe(templates.added.length + generated.added.length);

    await expect(map.get("/prompt-portfolio/questions/remove")!.handler(ctx({ body: { id, question: "Question absente ?" } }))).rejects.toThrow(/introuvable/);
    await expect(map.get("/prompt-portfolio/prompts/remove")!.handler(ctx({ body: { id, promptId: "missing" } }))).rejects.toThrow(/introuvable/);
    await map.get("/prompt-portfolio/delete")!.handler(ctx({ body: { id } }));
    const afterDelete = await map.get("/prompt-portfolio/list")!.handler(ctx()) as { cohorts: unknown[] };
    expect(afterDelete.cohorts).toHaveLength(0);
  });

  it("isolates cohorts per tenant and never crosses scopes", async () => {
    process.env.OPS_STORE_PATH = dir();
    const created = await map.get("/prompt-portfolio/create")!.handler(ctx({ body: { name: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "recommendation" } })) as { cohort: { id: string } };
    const other = { ...ctx(), tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } } as unknown as HandlerContext;
    await expect(map.get("/prompt-portfolio/get")!.handler({ ...other, body: { id: created.cohort.id } })).rejects.toThrow(/introuvable/);
    await expect(map.get("/prompt-portfolio/update")!.handler({ ...other, body: { id: created.cohort.id, name: "Volé" } })).rejects.toThrow(/introuvable/);
  });
});
