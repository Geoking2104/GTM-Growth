import { describe, expect, it } from "vitest";
import {
  ANSWER_COMPARE_VERSION,
  COMPARE_NOTE,
  COMPARE_WINDOW_MAX_DAYS,
  COMPARE_WINDOW_MIN_DAYS,
  compareAnswers,
  observedContexts,
  type CompareDataset,
  type CompareSide,
  type CompareSpec,
} from "../src/console/answer-compare.js";

const BRANDS = [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }];
const dataset = (id: string, observations: CompareDataset["observations"]): CompareDataset => ({ id, createdAt: "2026-11-01T08:00:00.000Z", brands: BRANDS, observations });

type ObsOptions = { at?: string; engine?: string; mode?: string; language?: string; market?: string; spans?: Array<{ start: number; end: number; url: string }> };
const obs = (id: string, answer: string, options: ObsOptions = {}) => ({
  id,
  answer,
  observedAt: options.at ?? "2026-11-10T09:00:00Z",
  ...(options.spans ? { citationSpans: options.spans } : {}),
  measurement: {
    ...(options.engine !== undefined ? { engine: options.engine } : {}),
    ...(options.mode !== undefined ? { mode: options.mode } : {}),
    ...(options.language !== undefined ? { language: options.language } : {}),
    ...(options.market !== undefined ? { market: options.market } : {}),
  },
});

const WINDOW = { from: "2026-11-01", to: "2026-11-30" };
const CONTEXT = { engine: "claude", mode: "api", language: "fr" };
const side = (overrides: Partial<CompareSide> = {}, window = WINDOW): CompareSide => ({ ...window, ...overrides });
const spec = (overrides: Partial<CompareSpec> = {}, baseOverrides: Partial<CompareSide> = { ...CONTEXT, market: "FR" }, targetOverrides: Partial<CompareSide> = { ...CONTEXT, market: "US" }): CompareSpec => ({
  kind: "market" as const,
  metric: "mentionRate" as const,
  brand: "Acme CRM",
  base: side(baseOverrides),
  target: side(targetOverrides),
  ...overrides,
} as CompareSpec);

/** Both sides measured by claude in api mode, in French, over the same window; only the market varies. */
const marketDatasets = (): CompareDataset[] => [
  dataset("fr-1", [
    obs("b1", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
    obs("b2", "Acme CRM reste utile.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
    obs("b3", "Beta CRM est fiable.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
    obs("b4", "Aucun outil n'est cité ici.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
    obs("dup", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
    obs("no-market", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr" }), // unspecified market: never pooled into FR
    obs("out-of-window", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-12-10T09:00:00Z" }),
  ]),
  dataset("fr-2", [
    obs("dup", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR" }), // same id: deduplicated
  ]),
  dataset("us-1", [
    obs("t1", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "US" }),
    obs("t2", "Beta CRM est fiable.", { engine: "claude", mode: "api", language: "fr", market: "US" }),
    obs("t3", "Aucun outil n'est cité ici.", { engine: "claude", mode: "api", language: "fr", market: "US" }),
    obs("t4", "Aucun outil n'est cité ici.", { engine: "claude", mode: "api", language: "fr", market: "US" }),
  ]),
];

describe("answer comparisons (G03.05)", () => {
  it("versions the comparison and states the no-pooling, no-global-representativeness note", () => {
    expect(ANSWER_COMPARE_VERSION).toBe("answer-compare-v1");
    expect(COMPARE_WINDOW_MIN_DAYS).toBe(1);
    expect(COMPARE_WINDOW_MAX_DAYS).toBe(366);
    expect(COMPARE_NOTE).toContain("jamais une recherche IA globalement représentative");
    expect(COMPARE_NOTE).toContain("aucune cohorte incompatible n'est mise en commun");
  });

  it("inventories observed contexts honestly, deduplicated by observation id", () => {
    const contexts = observedContexts(marketDatasets());
    expect(contexts).toHaveLength(3); // claude/api/fr/FR, claude/api/fr/US, claude/api/fr/unspecified — no pooling of the unspecified market
    expect(contexts[0]).toMatchObject({ context: { engine: "claude", mode: "api", language: "fr", market: "FR" }, observations: 6 });
    expect(contexts[1]).toMatchObject({ context: { engine: "claude", mode: "api", language: "fr", market: "US" }, observations: 4 });
    const unspecified = contexts.find((entry) => entry.context.market === null);
    expect(unspecified?.observations).toBe(1); // the no-market observation never joins the FR segment
    expect(contexts.every((entry) => /^\d{4}-\d\d-\d\dT/.test(entry.firstObservedAt) && /^\d{4}-\d\d-\d\dT/.test(entry.lastObservedAt))).toBe(true);
  });

  it("fails closed on malformed specs and bounds", () => {
    const datasets = marketDatasets();
    expect(() => compareAnswers(spec({ kind: "sector" as never }), datasets)).toThrow(/Type de comparaison/);
    expect(() => compareAnswers(spec({ metric: "ctr" as never }), datasets)).toThrow(/Métrique inconnue/);
    expect(() => compareAnswers(spec({ brand: "" }), datasets)).toThrow(/Marque requise/);
    expect(() => compareAnswers(spec({}, { market: "FRA" }, { market: "US" }), datasets)).toThrow(/Marché de segment invalide/);
    expect(() => compareAnswers(spec({}, { market: "FR", language: "french" }, { market: "US", language: "french" }), datasets)).toThrow(/Langue de segment invalide/);
    expect(() => compareAnswers(spec({}, { market: "FR", mode: "web" }, { market: "US", mode: "web" }), datasets)).toThrow(/Mode de mesure inconnu/);
    expect(() => compareAnswers(spec({}, { market: "FR", from: "", to: "" }, { market: "US" }), datasets)).toThrow(/Fenêtre .* requise/);
    expect(() => compareAnswers(spec({}, { market: "FR", from: "2026-11-30", to: "2026-11-01" }, { market: "US" }), datasets)).toThrow(/Fenêtre .* invalide/);
    expect(() => compareAnswers(spec({}, { market: "FR", from: "2025-01-01", to: "2026-12-31" }, { market: "US", from: "2025-01-01", to: "2026-12-31" }), datasets)).toThrow(/366 jours/);
  });

  it("compares markets with matched windows, explicit denominators and deduplicated observations", () => {
    const result = compareAnswers(spec(), marketDatasets());
    expect(result.comparable).toBe(true);
    expect(result.incompatibilities).toEqual([]);
    expect(result.compareVersion).toBe("answer-compare-v1");
    expect(result.metricsVersion).toBe("answer-metrics-v1");
    expect(result.judgeVersion).toBe("answer-judge-v1");
    expect(result.base.observations).toBe(5); // the duplicate id counts once; the unspecified-market and out-of-window decoys never join
    expect(result.target.observations).toBe(4);
    expect(result.base.numerator).toBe(3); // b1, b2, dup
    expect(result.base.denominator).toBe(5);
    expect(result.base.value).toBeCloseTo(0.6, 10);
    expect(result.target.numerator).toBe(1); // t1
    expect(result.target.denominator).toBe(4);
    expect(result.target.value).toBeCloseTo(0.25, 10);
    expect(result.delta).toBeCloseTo(-0.35, 10);
    expect(result.direction).toBe("lower");
    expect(result.base.confidence).toMatchObject({ level: "low", responses: 5 }); // a small sample stays a small sample
    expect(result.datasets).toBe(3);
  });

  it("refuses unmatched axes, contexts and windows explicitly", () => {
    const datasets = marketDatasets();
    const sameMarket = compareAnswers(spec({}, { market: "FR" }, { market: "FR" }), datasets);
    expect(sameMarket.comparable).toBe(false);
    expect(sameMarket.incompatibilities[0]).toContain("les deux marchés sont identiques");
    const missingAxis = compareAnswers(spec({}, { market: "FR" }, {}), datasets);
    expect(missingAxis.comparable).toBe(false);
    expect(missingAxis.incompatibilities[0]).toContain("doivent déclarer leur marché");
    const mismatchedEngine = compareAnswers(spec({}, { market: "FR", engine: "claude" }, { market: "US", engine: "mistral" }), datasets);
    expect(mismatchedEngine.comparable).toBe(false);
    expect(mismatchedEngine.incompatibilities[0]).toContain("Contextes non appariés : moteur");
    const mismatchedWindow = compareAnswers(spec({}, { market: "FR" }, { market: "US", from: "2026-10-01", to: "2026-10-30" }), datasets);
    expect(mismatchedWindow.comparable).toBe(false);
    expect(mismatchedWindow.incompatibilities[0]).toContain("Fenêtres non appariées");
  });

  it("compares languages and engines under the held-equal discipline", () => {
    const languageDatasets: CompareDataset[] = [
      dataset("fr", [
        obs("l1", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR", spans: [{ start: 0, end: 8, url: "https://acme.fr/a" }] }),
        obs("l2", "Acme CRM est discret.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
      ]),
      dataset("en", [
        obs("l3", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "en", market: "FR", spans: [{ start: 0, end: 8, url: "https://acme.fr/b" }] }),
        obs("l4", "Acme CRM est utile.", { engine: "claude", mode: "api", language: "en", market: "FR", spans: [{ start: 0, end: 8, url: "https://acme.fr/c" }] }),
      ]),
    ];
    const citation = compareAnswers(spec({ kind: "language", metric: "citationRate" }, { language: "fr", market: "FR", engine: "claude", mode: "api" }, { language: "en", market: "FR", engine: "claude", mode: "api" }), languageDatasets);
    expect(citation.comparable).toBe(true);
    expect(citation.base.value).toBeCloseTo(0.5, 10); // one covering span over two mentions
    expect(citation.target.value).toBe(1);
    expect(citation.delta).toBeCloseTo(0.5, 10);
    expect(citation.direction).toBe("higher");
    const mismatchedMarket = compareAnswers(spec({ kind: "language", metric: "citationRate" }, { language: "fr", market: "FR", engine: "claude", mode: "api" }, { language: "en", market: "GB", engine: "claude", mode: "api" }), languageDatasets);
    expect(mismatchedMarket.comparable).toBe(false);
    expect(mismatchedMarket.incompatibilities[0]).toContain("Contextes non appariés : marché");

    const engineDatasets: CompareDataset[] = [
      dataset("claude", [
        obs("e1", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
        obs("e2", "Acme CRM est fiable.", { engine: "claude", mode: "api", language: "fr", market: "FR" }),
      ]),
      dataset("mistral", [
        obs("e3", "Acme CRM est excellent.", { engine: "mistral", mode: "api", language: "fr", market: "FR" }),
        obs("e4", "Beta CRM est fiable.", { engine: "mistral", mode: "api", language: "fr", market: "FR" }),
      ]),
    ];
    const share = compareAnswers(spec({ kind: "engine", metric: "shareOfVoice" }, { engine: "claude", mode: "api", language: "fr", market: "FR" }, { engine: "mistral", mode: "api", language: "fr", market: "FR" }), engineDatasets);
    expect(share.comparable).toBe(true);
    expect(share.base.value).toBe(1); // two Acme mentions, no Beta mention on claude
    expect(share.target.value).toBeCloseTo(0.5, 10); // one Acme, one Beta on mistral
    expect(share.direction).toBe("lower");
  });

  it("compares matched sequential periods for one identical context", () => {
    const periodDatasets: CompareDataset[] = [
      dataset("periods", [
        obs("p1", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-11-05T09:00:00Z" }),
        obs("p2", "Acme CRM est fiable.", { engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-11-20T09:00:00Z" }),
        obs("p3", "Acme CRM est médiocre.", { engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-12-05T09:00:00Z" }),
        obs("p4", "Acme CRM est décevant.", { engine: "claude", mode: "api", language: "fr", market: "FR", at: "2026-12-20T09:00:00Z" }),
      ]),
    ];
    const context = { engine: "claude", mode: "api", language: "fr", market: "FR" };
    const sentiment = compareAnswers(
      spec({ kind: "period", metric: "sentiment", base: side(context, { from: "2026-11-01", to: "2026-11-28" }), target: side(context, { from: "2026-12-01", to: "2026-12-28" }) }),
      periodDatasets,
    );
    expect(sentiment.comparable).toBe(true);
    expect(sentiment.base.value).toBe(1); // two positive mentions over two mentions
    expect(sentiment.base).toMatchObject({ numerator: 2, denominator: 2 });
    expect(sentiment.target.value).toBe(-1); // two negative mentions over two mentions
    expect(sentiment.target).toMatchObject({ numerator: -2, denominator: 2 });
    expect(sentiment.delta).toBe(-2);
    expect(sentiment.direction).toBe("lower");

    const differentContext = compareAnswers(spec({ kind: "period", metric: "sentiment", base: side(context, { from: "2026-11-01", to: "2026-11-28" }), target: side({ ...context, engine: "mistral" }, { from: "2026-12-01", to: "2026-12-28" }) }), periodDatasets);
    expect(differentContext.comparable).toBe(false);
    expect(differentContext.incompatibilities[0]).toContain("les contextes (moteur, mode, langue, marché) doivent être identiques");
    const overlapping = compareAnswers(spec({ kind: "period", metric: "sentiment", base: side(context, { from: "2026-11-01", to: "2026-11-28" }), target: side(context, { from: "2026-11-15", to: "2026-12-12" }) }), periodDatasets);
    expect(overlapping.comparable).toBe(false);
    expect(overlapping.incompatibilities).toContain("Chevauchement ou ordre inversé : la fenêtre cible doit suivre la fenêtre de base.");
    const differentLength = compareAnswers(spec({ kind: "period", metric: "sentiment", base: side(context, { from: "2026-11-01", to: "2026-11-28" }), target: side(context, { from: "2026-12-01", to: "2026-12-31" }) }), periodDatasets);
    expect(differentLength.comparable).toBe(false);
    expect(differentLength.incompatibilities).toContain("Fenêtres de longueurs différentes : la comparaison exige des périodes appariées.");
  });

  it("never pools incompatible cohorts: empty segments, panels and brands are explicit refusals", () => {
    const datasets = marketDatasets();
    const emptyBase = compareAnswers(spec({}, { ...CONTEXT, market: "DE" }, { ...CONTEXT, market: "US" }), datasets);
    expect(emptyBase.comparable).toBe(false);
    expect(emptyBase.incompatibilities).toContain("Aucune observation pour le segment de base : rien à comparer.");
    expect(emptyBase.incompatibilities).not.toContain("Aucune observation pour le segment cible : rien à comparer.");
    expect(emptyBase.base.observations).toBe(0);
    expect(emptyBase.base.confidence.level).toBe("insufficient");
    expect(emptyBase.delta).toBeNull();

    const panelDatasets: CompareDataset[] = [
      dataset("panel-a", [obs("pa", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "FR" })]),
      { id: "panel-b", brands: [{ name: "Acme CRM", aliases: ["Acme"] }, { name: "Beta CRM", aliases: [] }], observations: [obs("pb", "Acme CRM est excellent.", { engine: "claude", mode: "api", language: "fr", market: "US" })] },
    ];
    const pooled = compareAnswers(spec(), panelDatasets);
    expect(pooled.comparable).toBe(false);
    expect(pooled.incompatibilities).toContain("Panneaux de marques différents : jamais de mise en commun de cohortes incompatibles.");

    const absentBrand = compareAnswers(spec({ brand: "Gamma CRM" }), datasets);
    expect(absentBrand.comparable).toBe(false);
    expect(absentBrand.incompatibilities).toContain("Marque absente du panneau : Gamma CRM.");
  });
});
