import { describe, expect, it } from "vitest";
import {
  ANSWER_JUDGE_VERSION,
  ANSWER_METRICS_VERSION,
  CONFIDENCE_MIN_HIGH,
  CONFIDENCE_MIN_MEDIUM,
  HISTORY_BRANDS_MAX,
  answerMetrics,
  answerTrend,
  historyEntries,
  judgeResponse,
  sampleConfidence,
  type HistoryEntry,
  type JudgeResponse,
} from "../src/console/answer-metrics.js";

const brands = [{ name: "Acme CRM", aliases: ["Acme"] }, { name: "Bolt CRM", aliases: [] }];
const response = (answer: string, extra: Partial<JudgeResponse> = {}): JudgeResponse => ({ answer, ...extra });
const span = (start: number, end: number) => [{ start, end, url: "https://example.com/source" }];

describe("answer judge (answer-judge-v1)", () => {
  it("detects brand mentions through aliases with strict word boundaries", () => {
    expect(judgeResponse(response("Acme CRM est un excellent choix."), { name: "Acme CRM", aliases: ["Acme"] }, brands).mentioned).toBe(true);
    expect(judgeResponse(response("ACME est fiable."), { name: "Acme CRM", aliases: ["Acme"] }, brands).mentioned).toBe(true); // alias, case-insensitive
    expect(judgeResponse(response("AcmeCRM n'est pas une marque."), { name: "Acme CRM", aliases: ["Acme"] }, brands).mentioned).toBe(false); // no word boundary
    expect(judgeResponse(response("Un autre outil."), { name: "Acme CRM", aliases: ["Acme"] }, brands).mentioned).toBe(false);
    expect(judgeResponse(response("Xacme CRM est bien."), { name: "Acme CRM", aliases: ["Acme"] }, brands).mentioned).toBe(false); // prefix is a letter
  });

  it("labels sentiment lexically, skipping ambiguous and multi-brand sentences", () => {
    const judge = (answer: string) => judgeResponse(response(answer), { name: "Acme CRM", aliases: ["Acme"] }, brands).sentiment;
    expect(judge("Acme CRM est un excellent choix.")).toBe("positive");
    expect(judge("Acme CRM est mauvais et lent.")).toBe("negative");
    expect(judge("Acme CRM est excellent mais mauvais.")).toBe("mixed");
    expect(judge("Acme CRM apparaît en troisième position.")).toBe("unknown");
    expect(judge("Acme CRM n'est pas mauvais.")).toBe("unknown"); // ambiguous sentence: skipped, never flipped
    expect(judge("Acme CRM et Bolt CRM sont excellents.")).toBe("unknown"); // multi-brand sentence: skipped for sentiment
    expect(judge("Acme CRM est excellent. Bolt CRM est fiable. Acme CRM est mauvais.")).toBe("mixed"); // both single-brand sentences count
  });

  it("counts a mention as citation-backed only when a citation span covers it", () => {
    const judge = (answer: string, extra: Partial<JudgeResponse>) => judgeResponse(response(answer, extra), { name: "Acme CRM", aliases: ["Acme"] }, brands);
    expect(judge("Acme CRM est excellent.", { citations: ["https://example.com/source"], citationSpans: span(0, 8) }).citationBacked).toBe(true);
    expect(judge("Acme CRM est excellent. Source citée plus loin [1].", { citations: ["https://example.com/source"], citationSpans: span(40, 41) }).citationBacked).toBe(false); // span elsewhere
    expect(judge("Acme CRM est excellent.", { citations: ["https://example.com/source"] }).citationBacked).toBe(false); // URL list without positional span: never assumed
    expect(judge("Acme CRM est excellent.").citationBacked).toBe(false);
  });

  it("locates the first occurrence for prominence", () => {
    const early = judgeResponse(response("Acme CRM d'abord, ensuite des détails plus longs."), { name: "Acme CRM", aliases: ["Acme"] }, brands);
    expect(early.firstPosition).toBe(0);
    const answer = "Un long préambule avant de nommer Acme CRM dans cette réponse.";
    const late = judgeResponse(response(answer), { name: "Acme CRM", aliases: ["Acme"] }, brands);
    expect(late.firstPosition).toBe(answer.indexOf("Acme CRM"));
  });
});

describe("versioned metric definitions (answer-metrics-v1)", () => {
  const sample: JudgeResponse[] = [
    response("Acme CRM est un excellent choix.", { citations: ["https://example.com/source"], citationSpans: span(0, 8) }),
    response("Bolt CRM est fiable. Acme CRM apparaît aussi."),
    response("Acme CRM est mauvais et lent."),
    response("Acme CRM est excellent mais décevant."),
    response("Essayez un autre outil."),
  ];

  it("computes mention rate and citation rate with explicit denominators", () => {
    const { metrics, sampleSize, judgeVersion, metricsVersion } = answerMetrics(sample, brands, "Acme CRM");
    expect(sampleSize).toBe(5);
    expect(judgeVersion).toBe(ANSWER_JUDGE_VERSION);
    expect(metricsVersion).toBe(ANSWER_METRICS_VERSION);
    expect(metrics.mentionRate).toEqual({ value: 4 / 5, numerator: 4, denominator: 5 });
    expect(metrics.citationRate).toEqual({ value: 1 / 4, numerator: 1, denominator: 4 }); // denominator: mentions, not responses
  });

  it("computes share of voice over mention pairs across the panel", () => {
    const { metrics } = answerMetrics(sample, brands, "Acme CRM");
    expect(metrics.shareOfVoice).toEqual({ value: 4 / 5, numerator: 4, denominator: 5 }); // Acme 4 pairs + Bolt 1 pair
    const bolt = answerMetrics(sample, brands, "Bolt CRM").metrics;
    expect(bolt.shareOfVoice).toEqual({ value: 1 / 5, numerator: 1, denominator: 5 });
  });

  it("computes prominence as mean earliness and sentiment counts with a net score", () => {
    const { metrics } = answerMetrics(sample, brands, "Acme CRM");
    const expected = (1 - 0 / sample[0].answer.length + 1 - sample[1].answer.indexOf("Acme CRM") / sample[1].answer.length + 1 + 1) / 4;
    expect(metrics.recommendationProminence.value).toBeCloseTo(expected, 12);
    expect(metrics.recommendationProminence.denominator).toBe(4);
    expect(metrics.sentiment).toEqual({ positive: 1, negative: 1, mixed: 1, unknown: 1, net: 0 });
  });

  it("never divides by zero: null values instead of guessed rates", () => {
    const empty = answerMetrics([response("Essayez un autre outil.")], brands, "Acme CRM").metrics;
    expect(empty.mentionRate).toEqual({ value: 0, numerator: 0, denominator: 1 }); // zero mentions over one response is an honest 0
    expect(empty.citationRate).toEqual({ value: null, numerator: 0, denominator: 0 });
    expect(empty.shareOfVoice).toEqual({ value: null, numerator: 0, denominator: 0 }); // no brand mentioned at all
    expect(empty.recommendationProminence).toEqual({ value: null, numerator: 0, denominator: 0 });
    expect(empty.sentiment).toEqual({ positive: 0, negative: 0, mixed: 0, unknown: 0, net: null });
  });

  it("refuses a brand absent from the dataset", () => {
    expect(() => answerMetrics(sample, brands, "Zenith CRM")).toThrow(/Marque absente/);
  });

  it("declares sample confidence with versioned thresholds", () => {
    expect(sampleConfidence(0).level).toBe("insufficient");
    expect(sampleConfidence(9).level).toBe("low");
    expect(sampleConfidence(CONFIDENCE_MIN_MEDIUM).level).toBe("medium");
    expect(sampleConfidence(CONFIDENCE_MIN_HIGH).level).toBe("high");
    expect(sampleConfidence(12)).toMatchObject({ level: "medium", minimumMedium: 10, minimumHigh: 30 });
  });
});

describe("history entries and origin separation (G03.03)", () => {
  const dataset = {
    id: "d-42",
    createdAt: "2026-12-12T23:30:00.000Z",
    brands,
    observations: [
      { answer: "Acme CRM est un excellent choix.", measurement: { engine: "mistral", mode: "api" } },
      { answer: "Bolt CRM est fiable. Acme CRM aussi.", measurement: { engine: "mistral", mode: "api" } },
      { answer: "Acme CRM est bon.", measurement: { engine: "grok", mode: "api" } },
      { answer: "Acme CRM apparaît.", measurement: null },
    ],
  };

  it("never pools origins: one entry per (dataset, origin, brand)", () => {
    const entries = historyEntries(dataset, { recordedAt: "2026-12-13T08:00:00Z" });
    expect(entries).toHaveLength(6); // 3 origins × 2 brands
    const keys = new Set(entries.map((entry) => `${entry.origin.engine}/${entry.origin.mode}/${entry.brand}`));
    expect(keys).toEqual(new Set(["mistral/api/Acme CRM", "mistral/api/Bolt CRM", "grok/api/Acme CRM", "grok/api/Bolt CRM", "null/null/Acme CRM", "null/null/Bolt CRM"]));
    const mistralAcme = entries.find((entry) => entry.origin.engine === "mistral" && entry.brand === "Acme CRM");
    expect(mistralAcme).toMatchObject({
      id: "d-42::mistral::api::Acme CRM",
      datasetId: "d-42",
      day: "2026-12-12", // UTC day of the dataset
      sample: { responses: 2 },
      metricsVersion: ANSWER_METRICS_VERSION,
      judgeVersion: ANSWER_JUDGE_VERSION,
      createdAt: "2026-12-13T08:00:00Z",
      cohort: null,
    });
    expect(mistralAcme?.metrics.mentionRate).toEqual({ value: 1, numerator: 2, denominator: 2 }); // only its origin group
    const grokAcme = entries.find((entry) => entry.origin.engine === "grok" && entry.brand === "Acme CRM");
    expect(grokAcme?.metrics.mentionRate.denominator).toBe(1); // never the pooled 4
    expect(mistralAcme?.confidence).toMatchObject({ level: "low", responses: 2 });
  });

  it("carries the stable cohort metadata when recorded from a cohort run", () => {
    const cohort = { cohortId: "c1", cohortName: "CRM PME", offer: "un CRM pour PME", locale: "fr-FR", intent: "comparison", objective: "visibility" };
    const entries = historyEntries(dataset, { cohort, recordedAt: "2026-12-13T08:00:00Z" });
    expect(entries.every((entry) => entry.cohort)).toBe(true);
    expect(entries[0].cohort).toEqual(cohort);
  });

  it("bounds the panel and validates the dataset", () => {
    expect(() => historyEntries({ ...dataset, brands: [] })).toThrow(/sans marques/);
    expect(() => historyEntries({ ...dataset, brands: Array.from({ length: HISTORY_BRANDS_MAX + 1 }, (_, i) => ({ name: `Brand ${i}` })) })).toThrow(/Au plus/);
    expect(() => historyEntries({ ...dataset, createdAt: "hier" })).toThrow(/Horodatage/);
  });
});

describe("answer trend within one origin (G03.03)", () => {
  const entry = (datasetId: string, day: string, engine: string | null, mentionRate: number): HistoryEntry => ({
    id: `${datasetId}::${engine ?? "-"}::api::Acme CRM`,
    datasetId,
    day,
    brand: "Acme CRM",
    origin: { engine, mode: "api" },
    cohort: null,
    sample: { responses: 10 },
    metrics: {
      mentionRate: { value: mentionRate, numerator: Math.round(mentionRate * 10), denominator: 10 },
      citationRate: { value: null, numerator: 0, denominator: 0 },
      shareOfVoice: { value: null, numerator: 0, denominator: 0 },
      recommendationProminence: { value: null, numerator: 0, denominator: 0 },
      sentiment: { positive: 0, negative: 0, mixed: 0, unknown: 0, net: null },
    },
    confidence: { level: "medium", responses: 10, minimumMedium: CONFIDENCE_MIN_MEDIUM, minimumHigh: CONFIDENCE_MIN_HIGH },
    metricsVersion: ANSWER_METRICS_VERSION,
    judgeVersion: ANSWER_JUDGE_VERSION,
    createdAt: `${day}T10:00:00Z`,
  });

  it("derives deltas between consecutive same-origin points only", () => {
    const trend = answerTrend([entry("d1", "2026-12-10", "mistral", 0.4), entry("d2", "2026-12-11", "mistral", 0.7)], { brand: "Acme CRM" });
    expect(trend.comparable).toBe(true);
    expect(trend.origin).toEqual({ engine: "mistral", mode: "api" });
    expect(trend.points.map((point) => point.day)).toEqual(["2026-12-10", "2026-12-11"]);
    const mentionDelta = trend.deltas.find((delta) => delta.metric === "mentionRate");
    expect(mentionDelta).toMatchObject({ from: "d1", to: "d2" });
    expect(mentionDelta?.change).toBeCloseTo(0.3, 10);
  });

  it("refuses incompatible pooling: another engine is never merged", () => {
    const mixed = answerTrend([entry("d1", "2026-12-10", "mistral", 0.4), entry("d2", "2026-12-11", "grok", 0.7)], { brand: "Acme CRM" });
    expect(mixed.comparable).toBe(false);
    expect(mixed.reason).toMatch(/même origine/);
    expect(mixed.points).toHaveLength(1); // only the reference origin is kept
    const filtered = answerTrend([entry("d1", "2026-12-10", "mistral", 0.4), entry("d2", "2026-12-11", "mistral", 0.7)], { brand: "Acme CRM", engine: "grok" });
    expect(filtered.comparable).toBe(false); // explicit grok request: one point only
  });

  it("refuses to imply a flat trend from a single point or an absent brand", () => {
    expect(answerTrend([entry("d1", "2026-12-10", "mistral", 0.4)], { brand: "Acme CRM" }).reason).toMatch(/Moins de deux/);
    expect(answerTrend([], { brand: "Zenith CRM" }).reason).toMatch(/Aucune entrée/);
  });
});
