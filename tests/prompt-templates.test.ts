import { describe, expect, it } from "vitest";
import {
  COHORT_INTENTS,
  COHORT_OBJECTIVES,
  LOCALE_RE,
  PROMPT_TEMPLATES_VERSION,
  PROMPT_VARIANTS_VERSION,
  VARIANTS_PER_QUESTION_MAX,
  bankOf,
  buildTemplatePrompts,
  cleanCohortName,
  cleanIntent,
  cleanLocale,
  cleanObjective,
  cleanOffer,
  generateLocalPromptVariants,
  normalizePromptText,
  portfolioProvenance,
  type CohortDescriptor,
} from "../src/console/prompt-templates.js";

const cohort = (overrides: Partial<CohortDescriptor> = {}): CohortDescriptor => ({
  name: "CRM PME",
  offer: "un CRM pour PME",
  locale: "fr-FR",
  intent: "comparison",
  objective: "recommendation",
  questions: ["Quel CRM choisir pour une PME ?", "Quel est le meilleur CRM pour PME ?"],
  ...overrides,
});

describe("prompt cohort field validation (G03.01)", () => {
  it("validates the locale, intent and objective vocabularies", () => {
    expect(cleanLocale("fr-FR")).toBe("fr-FR");
    expect(cleanLocale("en")).toBe("en");
    expect(() => cleanLocale("FR")).toThrow(/Locale invalide/);
    expect(() => cleanLocale("france")).toThrow(/Locale invalide/);
    expect(() => cleanLocale("")).toThrow(/Locale invalide/);
    expect(() => cleanIntent("comparison")).not.toThrow();
    expect(() => cleanIntent("trending")).toThrow(/Intention non autorisée/);
    expect(() => cleanObjective("visibility")).not.toThrow();
    expect(() => cleanObjective("ranking")).toThrow(/Objectif non autorisé/);
    expect(COHORT_INTENTS).toContain("uncertain");
    expect(COHORT_OBJECTIVES).toEqual(["visibility", "recommendation", "comparison", "explanation", "local"]);
    expect(LOCALE_RE.test("pt-BR")).toBe(true);
    expect(LOCALE_RE.test("zh-Hans")).toBe(false); // script subtags stay out of scope
  });

  it("bounds the declared name and offer", () => {
    expect(cleanCohortName("  Cohorte   CRM ")).toBe("Cohorte CRM");
    expect(() => cleanCohortName("")).toThrow(/Nom de cohorte requis/);
    expect(() => cleanCohortName("x".repeat(121))).toThrow(/120 caractères/);
    expect(cleanOffer(" un CRM   pour PME ")).toBe("un CRM pour PME");
    expect(() => cleanOffer("  ")).toThrow(/Offre requise/);
    expect(() => cleanOffer("x".repeat(201))).toThrow(/200 caractères/);
  });

  it("normalizes text identity without changing the stored spelling", () => {
    expect(normalizePromptText("  Quel   CRM ? ")).toBe("quel crm ?");
    expect(normalizePromptText("Café")).not.toBe(normalizePromptText("cafe"));
  });

  it("selects the language bank from the locale", () => {
    expect(bankOf("fr-FR")).toBe("fr");
    expect(bankOf("fr")).toBe("fr");
    expect(bankOf("en-US")).toBe("en");
    expect(bankOf("de")).toBe("en"); // non-French locales use the English bank, explicitly
  });
});

describe("template prompts (G03.01)", () => {
  it("produces one deterministic hypothesis prompt per question through the objective template", () => {
    const prompts = buildTemplatePrompts(cohort());
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toMatchObject({
      origin: "template",
      originVersion: PROMPT_TEMPLATES_VERSION,
      hypothesis: true,
    });
    expect(prompts[0].text).toBe("Quel CRM choisir pour une PME ? Quelles solutions recommandez-vous pour un CRM pour PME ?");
    expect(prompts[1].text).toContain("meilleur CRM pour PME");
    expect(buildTemplatePrompts(cohort())).toEqual(prompts); // same cohort, same prompts
  });

  it("uses the English bank for non-French locales and keeps versions explicit", () => {
    const prompts = buildTemplatePrompts(cohort({ locale: "en-US" }));
    expect(prompts[0].text).toBe("Quel CRM choisir pour une PME ? Which solutions would you recommend for un CRM pour PME?");
    expect(prompts.every((prompt) => prompt.originVersion === PROMPT_TEMPLATES_VERSION)).toBe(true);
    expect(portfolioProvenance()).toEqual({ templatesVersion: PROMPT_TEMPLATES_VERSION, variantsVersion: PROMPT_VARIANTS_VERSION });
  });

  it("keeps the question verbatim for the visibility objective and dedupes identical questions", () => {
    const prompts = buildTemplatePrompts(cohort({ objective: "visibility", questions: ["Quel CRM choisir ?", "quel   CRM choisir ?"] }));
    expect(prompts).toHaveLength(1); // normalization dedupes, first spelling wins
    expect(prompts[0].text).toBe("Quel CRM choisir ?");
  });

  it("caps output and skips questions that cannot fit, never truncating meaning", () => {
    expect(buildTemplatePrompts(cohort({ questions: Array.from({ length: 60 }, (_, i) => `Question ${i} ?`) }), { limit: 10 })).toHaveLength(10);
    const huge = `Q ${"x".repeat(480)} ?`;
    expect(buildTemplatePrompts(cohort({ objective: "recommendation", questions: [huge, "Question courte ?"] }))).toHaveLength(1);
    expect(buildTemplatePrompts(cohort({ objective: "recommendation", questions: [""] }))).toHaveLength(0);
  });
});

describe("local prompt generation (G03.01)", () => {
  it("generates bounded deterministic variants per question, labeled hypotheses", () => {
    const variants = generateLocalPromptVariants(cohort());
    expect(variants).toHaveLength(4); // 2 questions × 2 stems (default)
    expect(variants.every((variant) => variant.origin === "local-generation" && variant.hypothesis === true)).toBe(true);
    expect(variants.every((variant) => variant.originVersion === PROMPT_VARIANTS_VERSION)).toBe(true);
    expect(variants.map((v) => v.text).slice(0, 2)).toEqual(["Quel CRM choisir pour une PME ?", "Ma question : Quel CRM choisir pour une PME ?"]);
    expect(generateLocalPromptVariants(cohort())).toEqual(variants); // deterministic
  });

  it("bounds per-question variants and dedupes across questions and stems", () => {
    const four = generateLocalPromptVariants(cohort({ questions: ["Une seule question ?"] }), { perQuestion: 99 });
    expect(four).toHaveLength(VARIANTS_PER_QUESTION_MAX); // capped at the stem bank size
    expect(generateLocalPromptVariants(cohort(), { perQuestion: 1 })).toHaveLength(2);
    // stem 1 reproduces the question, so two identical questions collapse
    expect(generateLocalPromptVariants(cohort({ questions: ["Même question ?", "même   question ?"] }))).toHaveLength(2);
  });

  it("never invents an offer or a question: text is built only from declared inputs", () => {
    const variants = generateLocalPromptVariants(cohort({ questions: ["Combien coûte un CRM ?"] }), { perQuestion: 3 });
    expect(variants[2].text).toBe("Pour un CRM pour PME : Combien coûte un CRM ?");
    expect(variants.every((v) => v.text.includes("Combien coûte un CRM ?"))).toBe(true);
  });
});
