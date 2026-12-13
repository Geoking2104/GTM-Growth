import { describe, expect, it } from "vitest";
import {
  CRAWLER_IMPACT_VERSION,
  crawlerActivity,
  entryKeyOf,
  IMPACT_NOTE,
  IMPACT_WINDOW_MAX,
  impactTimeline,
  LOG_ENTRIES_KEPT,
  LOG_IMPORT_MAX,
  PUBLICATIONS_KEPT,
  URL_MAX,
  USER_AGENT_MAX,
  validateCrawlerLogEntry,
  validatePublicationEvent,
  type CrawlerLogEntry,
} from "../src/console/crawler-impact.js";

const BRANDS = [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }];
const dataset = (observations: Array<{ answer: string; observedAt: string; engine?: string }>) => ({ id: "d1", createdAt: "2026-12-13T10:00:00Z", brands: BRANDS, observations: observations.map((o) => ({ answer: o.answer, observedAt: o.observedAt, measurement: { engine: o.engine ?? "claude", mode: "api" } })) });
const publication = () => validatePublicationEvent({ id: "pub-pricing", brand: "Acme CRM", briefId: "brief-soc2", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z" });

const entry = (bot: string, userAgent: string, url: string, accessedAt: string): CrawlerLogEntry => validateCrawlerLogEntry({ bot, userAgent, url, accessedAt });
const GPTBOT_UA = "GPTBot/1.2 (+https://openai.com/gptbot)";

/** Two observations before the 2026-12-01 publication, two after (its day counts after), two outside the default 30-day windows. */
const timelineDataset = () => dataset([
  { answer: "Acme CRM est excellent.", observedAt: "2026-11-10T09:00:00Z" },
  { answer: "Beta CRM est fiable.", observedAt: "2026-11-20T09:00:00Z" },
  { answer: "Acme CRM est excellent.", observedAt: "2026-12-01T18:00:00Z" },
  { answer: "Acme CRM est fiable et utile.", observedAt: "2026-12-15T09:00:00Z" },
  { answer: "Acme CRM est excellent.", observedAt: "2026-10-15T09:00:00Z" },
  { answer: "Acme CRM est excellent.", observedAt: "2027-01-15T09:00:00Z" },
]);

describe("crawler-log monitoring and editorial impact (G03.07)", () => {
  it("versions the monitoring and states the authorized-logs, no-causal-claim note", () => {
    expect(CRAWLER_IMPACT_VERSION).toBe("crawler-impact-v1");
    expect(LOG_IMPORT_MAX).toBe(2000);
    expect(LOG_ENTRIES_KEPT).toBe(5000);
    expect(PUBLICATIONS_KEPT).toBe(100);
    expect(USER_AGENT_MAX).toBe(500);
    expect(URL_MAX).toBe(2048);
    expect(IMPACT_WINDOW_MAX).toBe(366);
    expect(IMPACT_NOTE).toContain("journaux serveur autorisés");
    expect(IMPACT_NOTE).toContain("jamais une preuve d'indexation");
    expect(IMPACT_NOTE).toContain("jamais une revendication de causalité");
  });

  it("validates log entries fail-closed: verbatim identity evidence, never an inference", () => {
    const valid = entry("gptbot", "  GPTBot/1.2 (+https://openai.com/gptbot)  ", "https://acme.fr/pricing", "2026-12-02T04:05:06Z");
    expect(valid).toMatchObject({ bot: "gptbot", userAgent: "  GPTBot/1.2 (+https://openai.com/gptbot)  ", url: "https://acme.fr/pricing", accessedAt: "2026-12-02T04:05:06Z" });
    expect(() => entry("GPT Bot", GPTBOT_UA, "https://acme.fr/a", "2026-12-02T04:05:06Z")).toThrow(/slug/);
    expect(() => entry("x", GPTBOT_UA, "https://acme.fr/a", "2026-12-02T04:05:06Z")).toThrow(/slug/);
    expect(() => entry("gptbot", "", "https://acme.fr/a", "2026-12-02T04:05:06Z")).toThrow(/User-agent verbatim/);
    expect(() => entry("gptbot", "a".repeat(501), "https://acme.fr/a", "2026-12-02T04:05:06Z")).toThrow(/User-agent verbatim/);
    expect(() => entry("gptbot", "Bad\nAgent", "https://acme.fr/a", "2026-12-02T04:05:06Z")).toThrow(/User-agent verbatim/);
    expect(() => entry("gptbot", GPTBOT_UA, "ftp://acme.fr/a", "2026-12-02T04:05:06Z")).toThrow(/http\(s\)/);
    expect(() => entry("gptbot", GPTBOT_UA, "https://acme.fr/a", "02/12/2026")).toThrow(/ISO/);
  });

  it("keys entries on the exact evidence tuple — re-importing a log line is idempotent", () => {
    const a = entry("gptbot", GPTBOT_UA, "https://acme.fr/pricing", "2026-12-02T04:05:06Z");
    expect(entryKeyOf(a)).toBe(entryKeyOf(entry("gptbot", GPTBOT_UA, "https://acme.fr/pricing", "2026-12-02T04:05:06Z")));
    expect(entryKeyOf(a)).not.toBe(entryKeyOf(entry("gptbot", "GPTBot/1.3", "https://acme.fr/pricing", "2026-12-02T04:05:06Z")));
    expect(entryKeyOf(a)).not.toBe(entryKeyOf(entry("gptbot", GPTBOT_UA, "https://acme.fr/pricing", "2026-12-02T04:05:07Z")));
  });

  it("aggregates observed activity per declared bot over an explicit window", () => {
    const entries = [
      entry("gptbot", GPTBOT_UA, "https://acme.fr/pricing", "2026-12-01T04:00:00Z"),
      entry("gptbot", GPTBOT_UA, "https://acme.fr/pricing", "2026-12-03T04:00:00Z"),
      entry("gptbot", GPTBOT_UA, "https://acme.fr/docs", "2026-12-03T05:00:00Z"),
      entry("claudebot", "ClaudeBot/1.0", "https://acme.fr/blog", "2026-12-05T06:00:00Z"),
      entry("gptbot", GPTBOT_UA, "https://acme.fr/pricing", "2026-11-20T04:00:00Z"), // outside the window below
    ];
    const activity = crawlerActivity(entries, { from: "2026-12-01", to: "2026-12-31" });
    expect(activity.window).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(activity.accesses).toBe(4);
    expect(activity.bots).toHaveLength(2); // sorted by bot label, deterministic
    expect(activity.bots[0]).toMatchObject({ bot: "claudebot", accesses: 1, distinctUrls: 1, activeDays: 1, firstAccess: "2026-12-05T06:00:00Z", lastAccess: "2026-12-05T06:00:00Z" });
    expect(activity.bots[1]).toMatchObject({ bot: "gptbot", accesses: 3, distinctUrls: 2, activeDays: 2, firstAccess: "2026-12-01T04:00:00Z", lastAccess: "2026-12-03T05:00:00Z" });
    expect(crawlerActivity(entries, { bot: "gptbot", from: "2026-11-01", to: "2026-11-30" }).accesses).toBe(1);
    expect(crawlerActivity(entries, {}).bots).toHaveLength(2); // unbounded window: every observed access counts
    expect(() => crawlerActivity(entries, { from: "2026-12-31", to: "2026-12-01" })).toThrow(/précède la fin/);
    expect(() => crawlerActivity(entries, { from: "31/12/2026" })).toThrow(/jour UTC/);
    expect(() => crawlerActivity(entries, { bot: "Pas Un Slug" })).toThrow(/slug/);
  });

  it("validates publication events fail-closed, with an optional approved-brief link", () => {
    const valid = validatePublicationEvent({ id: "pub-pricing", brand: "Acme CRM", briefId: "brief-soc2", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z", note: "  Page tarifs mise à jour.  " });
    expect(valid).toMatchObject({ id: "pub-pricing", brand: "Acme CRM", briefId: "brief-soc2", targetUrl: "https://acme.fr/pricing", note: "Page tarifs mise à jour." });
    expect(validatePublicationEvent({ id: "pub-free", brand: "Acme CRM", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z" }).briefId).toBeNull();
    expect(() => validatePublicationEvent({ id: "Bad Id", brand: "Acme CRM", targetUrl: "https://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z" })).toThrow(/slug/);
    expect(() => validatePublicationEvent({ id: "pub-x", brand: "", targetUrl: "https://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z" })).toThrow(/Marque/);
    expect(() => validatePublicationEvent({ id: "pub-x", brand: "Acme CRM", briefId: "pas un slug!", targetUrl: "https://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z" })).toThrow(/slug attendu/);
    expect(() => validatePublicationEvent({ id: "pub-x", brand: "Acme CRM", targetUrl: "ftp://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z" })).toThrow(/http\(s\)/);
    expect(() => validatePublicationEvent({ id: "pub-x", brand: "Acme CRM", targetUrl: "https://acme.fr/a", publishedAt: "01/12/2026" })).toThrow(/ISO/);
    expect(() => validatePublicationEvent({ id: "pub-x", brand: "Acme CRM", targetUrl: "https://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z", note: "n".repeat(501) })).toThrow(/Note trop longue/);
  });

  it("compares measured observations before and after the publication, per explicit equal-length windows", () => {
    const timeline = impactTimeline(timelineDataset(), publication());
    expect(timeline).toMatchObject({ impactVersion: "crawler-impact-v1", metricsVersion: "answer-metrics-v1", judgeVersion: "answer-judge-v1", datasetId: "d1", brand: "Acme CRM", origin: { engine: null, mode: null }, windowDays: 30 });
    expect(timeline.before).toMatchObject({ from: "2026-11-01", to: "2026-11-30", observations: 2 });
    expect(timeline.after).toMatchObject({ from: "2026-12-01", to: "2026-12-30", observations: 2 }); // the publication day itself counts after
    expect(timeline.before.metrics.mentionRate).toEqual({ value: 0.5, numerator: 1, denominator: 2 });
    expect(timeline.after.metrics.mentionRate).toEqual({ value: 1, numerator: 2, denominator: 2 });
    expect(timeline.before.sampleConfidence).toMatchObject({ level: "low", responses: 2 }); // a small sample stays what it is
    expect(timeline.before.from <= publication().publishedAt.slice(0, 10)).toBe(true);
    const seven = impactTimeline(dataset([
      { answer: "Acme CRM est excellent.", observedAt: "2026-11-26T09:00:00Z" },
      { answer: "Beta CRM est fiable.", observedAt: "2026-11-27T09:00:00Z" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-05T09:00:00Z" },
    ]), publication(), { windowDays: 7 });
    expect(seven.before).toMatchObject({ from: "2026-11-24", to: "2026-11-30", observations: 2 });
    expect(seven.after).toMatchObject({ from: "2026-12-01", to: "2026-12-07", observations: 1 }); // equal length, non-overlapping
  });

  it("reports a measured difference only — with explicit directions and nulls, never a causal claim", () => {
    const timeline = impactTimeline(timelineDataset(), publication());
    expect(timeline.difference.mentionRate).toEqual({ value: 0.5, direction: "up" });
    expect(timeline.difference.shareOfVoice).toEqual({ value: 0.5, direction: "up" });
    expect(timeline.difference.recommendationProminence.direction).toBe("flat"); // 1 → 1: a flat difference is reported flat, never a fake direction
    expect(timeline.difference.citationRate).toEqual({ value: 0, direction: "flat" }); // no citation spans anywhere: 0 → 0
    expect(JSON.stringify(timeline.difference)).not.toContain("cause"); // the structure carries no causal claim
    const noMentions = impactTimeline(dataset([
      { answer: "Beta CRM est fiable.", observedAt: "2026-11-10T09:00:00Z" },
      { answer: "Beta CRM est fiable.", observedAt: "2026-12-10T09:00:00Z" },
    ]), validatePublicationEvent({ id: "pub-x", brand: "Acme CRM", targetUrl: "https://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z" }));
    expect(noMentions.before.metrics.mentionRate).toEqual({ value: 0, numerator: 0, denominator: 1 }); // zero mentions is an honest zero over an explicit denominator
    expect(noMentions.before.metrics.citationRate.value).toBeNull(); // no mentions: no citation rate is invented
    expect(noMentions.difference.mentionRate).toEqual({ value: 0, direction: "flat" });
    expect(noMentions.difference.citationRate).toEqual({ value: null, direction: null });
    expect(noMentions.difference.sentimentNet).toEqual({ value: null, direction: null });
  });

  it("keeps one measurement origin per timeline — never pooled across engines", () => {
    const mixed = dataset([
      { answer: "Acme CRM est excellent.", observedAt: "2026-11-10T09:00:00Z" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-11-11T09:00:00Z", engine: "mistral" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-10T09:00:00Z" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-11T09:00:00Z", engine: "mistral" },
    ]);
    const timeline = impactTimeline(mixed, publication(), { engine: "mistral" });
    expect(timeline.origin).toEqual({ engine: "mistral", mode: null });
    expect(timeline.before).toMatchObject({ observations: 1, from: "2026-11-01", to: "2026-11-30" });
    expect(timeline.after).toMatchObject({ observations: 1, from: "2026-12-01", to: "2026-12-30" }); // only the mistral observations, never pooled
  });

  it("refuses an empty side explicitly — never an implied zero", () => {
    const onlyAfter = dataset([
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-10T09:00:00Z" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-12T09:00:00Z" },
    ]);
    expect(() => impactTimeline(onlyAfter, publication())).toThrow(/avant la publication/);
    const onlyBefore = dataset([
      { answer: "Acme CRM est excellent.", observedAt: "2026-11-10T09:00:00Z" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-11-12T09:00:00Z" },
    ]);
    expect(() => impactTimeline(onlyBefore, publication())).toThrow(/après la publication/);
    expect(() => impactTimeline(dataset([{ answer: "Acme CRM est excellent.", observedAt: "2026-11-10T09:00:00Z" }, { answer: "Acme CRM est excellent.", observedAt: "2026-12-10T09:00:00Z" }]), validatePublicationEvent({ id: "pub-x", brand: "Gamma CRM", targetUrl: "https://acme.fr/a", publishedAt: "2026-12-01T10:00:00Z" }))).toThrow(/Marque absente/);
    for (const bad of [0, -1, 367, 2.5]) expect(() => impactTimeline(timelineDataset(), publication(), { windowDays: bad })).toThrow(/Fenêtre d'impact/);
    const noSide = impactTimeline(dataset([
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-01T08:00:00Z" }, // before the 10:00 publication instant, still the publication day → after
      { answer: "Acme CRM est excellent.", observedAt: "2026-12-10T09:00:00Z" },
      { answer: "Acme CRM est excellent.", observedAt: "2026-11-10T09:00:00Z" },
    ]), publication());
    expect(noSide.after.observations).toBe(2); // day granularity, honestly stated by the note
  });

  it("stays deterministic — the same dataset and publication always yield the same timeline", () => {
    expect(impactTimeline(timelineDataset(), publication(), { windowDays: 14 })).toEqual(impactTimeline(timelineDataset(), publication(), { windowDays: 14 }));
  });
});
