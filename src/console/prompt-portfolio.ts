/** Prompt portfolio routes (G03.01): cohorts of prompts linked to an offer,
 * buyer questions, a locale, an intent and an objective.
 *
 * The user edits cohorts (fields, questions, prompts) through administrator
 * routes; template and locally generated prompts are always labeled
 * hypotheses and the answer says so. The portfolio never collects anything:
 * no engine is called here, collection is the separate authorized step of
 * G03.02, and manual prompts are the user's own words. The offer a cohort is
 * linked to is declared by the user at creation or taken verbatim from the
 * tenant's growth profile; it is never guessed. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str, num } from "./util.js";
import {
  COHORT_INTENTS,
  COHORT_OBJECTIVES,
  HYPOTHESIS_NOTE,
  VARIANTS_PER_QUESTION_MAX,
  buildTemplatePrompts,
  generateLocalPromptVariants,
  portfolioProvenance,
  PROMPT_ORIGINS,
  type PromptOrigin,
} from "./prompt-templates.js";
import {
  PROMPT_ADD_BATCH_MAX,
  QUESTION_ADD_BATCH_MAX,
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
} from "./prompt-portfolio-store.js";

const tenantOf = (ctx: HandlerContext) => {
  const tenant = ctx.tenancy?.tenant;
  if (!tenant) throw new Error("Sélectionnez un tenant.");
  return tenant;
};

/** The cohort's declared offer: the request's own words, else the growth
 * profile offer the user declared. Never invented. */
const resolveOffer = (ctx: HandlerContext, raw: unknown): string => {
  const tenant = tenantOf(ctx);
  const own = str(raw as string);
  if (own) return own;
  const profile = tenant.growthProfile?.offer;
  if (profile && profile.trim()) return profile;
  throw new Error("Offre requise : chaque cohorte est liée à une offre déclarée (fournie ici ou déclarée dans le profil de croissance du tenant).");
};

const stringList = (raw: unknown, batchMax: number, what: string): string[] => {
  const items = (Array.isArray(raw) ? raw : []).filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  if (!items.length) throw new Error(`Au moins ${what} est requis.`);
  return items.slice(0, batchMax);
};

export function promptPortfolioRoutes(): ConsoleRoute[] {
  return [
    { path: "/prompt-portfolio/list", needsUrl: false, handler: async (ctx) => ({
      cohorts: listPromptCohorts(tenantOf(ctx).id),
      provenance: portfolioProvenance(),
      note: HYPOTHESIS_NOTE,
    }) },

    { path: "/prompt-portfolio/create", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const cohort = createPromptCohort(tenant.id, {
        name: str(ctx.body.name as string) ?? "",
        offer: resolveOffer(ctx, ctx.body.offer),
        locale: str(ctx.body.locale as string) ?? "",
        intent: str(ctx.body.intent as string) ?? "",
        objective: str(ctx.body.objective as string) ?? "",
      });
      return { cohort, provenance: portfolioProvenance(), note: HYPOTHESIS_NOTE };
    } },

    { path: "/prompt-portfolio/get", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      return { cohort: getPromptCohort(tenant.id, id), provenance: portfolioProvenance(), note: HYPOTHESIS_NOTE };
    } },

    /** Edit one cohort's declared fields (acceptance: the user can edit
     * cohorts). Only the provided fields change. */
    { path: "/prompt-portfolio/update", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      const changes: Record<string, string> = {};
      for (const field of ["name", "offer", "locale", "intent", "objective"] as const) {
        const value = str((ctx.body as Record<string, unknown>)[field] as string);
        if (value !== undefined) changes[field] = value;
      }
      if (changes.offer === undefined && ctx.body.offer !== undefined) throw new Error("Offre vide : une cohorte est toujours liée à une offre déclarée.");
      return { cohort: updatePromptCohort(tenant.id, id, changes), provenance: portfolioProvenance() };
    } },

    { path: "/prompt-portfolio/delete", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      if (!deletePromptCohort(tenant.id, id)) throw new Error("Cohorte de prompts introuvable.");
      return { deleted: true };
    } },

    { path: "/prompt-portfolio/questions/add", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      const questions = stringList(ctx.body.questions, QUESTION_ADD_BATCH_MAX, "une question");
      const result = addCohortQuestions(tenant.id, id, questions);
      return { ...result, cohort: getPromptCohort(tenant.id, id) };
    } },

    { path: "/prompt-portfolio/questions/remove", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      const question = str(ctx.body.question as string);
      if (!id || !question) throw new Error("id et question requis.");
      if (!removeCohortQuestion(tenant.id, id, question)) throw new Error("Question introuvable dans la cohorte.");
      return { removed: true };
    } },

    /** Versioned template prompts from the cohort's own questions and offer,
     * labeled hypotheses. */
    { path: "/prompt-portfolio/prompts/templates", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      const cohort = getPromptCohort(tenant.id, id);
      const generated = buildTemplatePrompts({
        name: cohort.name, offer: cohort.offer, locale: cohort.locale, intent: cohort.intent, objective: cohort.objective,
        questions: cohort.questions.map((question) => question.question),
      });
      const result = addCohortPrompts(tenant.id, id, generated.map((prompt) => ({ text: prompt.text, origin: prompt.origin, originVersion: prompt.originVersion })));
      return {
        ...result,
        templatesVersion: portfolioProvenance().templatesVersion,
        cohort: getPromptCohort(tenant.id, id),
        note: HYPOTHESIS_NOTE,
      };
    } },

    /** Bounded local generation (deterministic paraphrase stems, no model, no
     * network), labeled hypotheses. */
    { path: "/prompt-portfolio/prompts/generate", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      const cohort = getPromptCohort(tenant.id, id);
      const generated = generateLocalPromptVariants({
        name: cohort.name, offer: cohort.offer, locale: cohort.locale, intent: cohort.intent, objective: cohort.objective,
        questions: cohort.questions.map((question) => question.question),
      }, { perQuestion: num(ctx.body.perQuestion, 2, 1, VARIANTS_PER_QUESTION_MAX) });
      const result = addCohortPrompts(tenant.id, id, generated.map((prompt) => ({ text: prompt.text, origin: prompt.origin, originVersion: prompt.originVersion })));
      return {
        ...result,
        variantsVersion: portfolioProvenance().variantsVersion,
        cohort: getPromptCohort(tenant.id, id),
        note: HYPOTHESIS_NOTE,
      };
    } },

    /** Manual prompts: the user's own words, never labeled hypotheses. */
    { path: "/prompt-portfolio/prompts/manual", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      if (!id) throw new Error("id requis.");
      const texts = stringList(ctx.body.texts, PROMPT_ADD_BATCH_MAX, "un prompt");
      const result = addCohortPrompts(tenant.id, id, texts.map((text) => ({ text, origin: "manual" as PromptOrigin })));
      return { ...result, cohort: getPromptCohort(tenant.id, id), note: "Prompts saisis par l'utilisateur : vos propres formulations, jamais des hypothèses générées." };
    } },

    { path: "/prompt-portfolio/prompts/edit", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      const promptId = str(ctx.body.promptId as string);
      const text = typeof ctx.body.text === "string" ? ctx.body.text : "";
      if (!id || !promptId) throw new Error("id et promptId requis.");
      return { prompt: editCohortPrompt(tenant.id, id, promptId, text) };
    } },

    { path: "/prompt-portfolio/prompts/remove", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const id = str(ctx.body.id as string);
      const promptId = str(ctx.body.promptId as string);
      if (!id || !promptId) throw new Error("id et promptId requis.");
      if (!removeCohortPrompt(tenant.id, id, promptId)) throw new Error("Prompt introuvable dans la cohorte.");
      return { removed: true };
    } },
  ];
}

/** Reference lists for the console UI, read-only. */
export const PROMPT_PORTFOLIO_VOCABULARY = { intents: COHORT_INTENTS, objectives: COHORT_OBJECTIVES, origins: PROMPT_ORIGINS } as const;
