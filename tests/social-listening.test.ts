import { describe, expect, it } from "vitest";
import {
  LISTENING_STALE_DAYS,
  SOCIAL_LISTENING_NOTE,
  SOCIAL_LISTENING_VERSION,
  listeningFreshness,
  listeningPerformance,
  listeningSummary,
  validateListeningSource,
  validateMention,
  validateMentionBatch,
  type ListeningMention,
} from "../src/console/social-listening.js";

const NOW = "2026-12-14T09:00:00.000Z";
const sourceInput = (extra: Record<string, unknown> = {}) => ({ id: "src-li-1", platform: "linkedin", account: "@acme-crm", permission: "owner", termsAccepted: true, ...extra });
const mentionInput = (extra: Record<string, unknown> = {}) => ({
  id: "mention-1", platform: "linkedin", author: "@prospect-jules", excerpt: "Acme CRM a complètement changé notre prospection.",
  url: "https://linkedin.com/posts/abc", keyword: "acme crm", observedAt: "2026-12-10T18:30:00.000Z",
  metrics: { likes: 24, comments: 6, shares: null, views: null }, ...extra,
});

describe("social listening (G04.05)", () => {
  it("validates an authorized listening source fail-closed on every field", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    expect(source).toMatchObject({ id: "src-li-1", platform: "linkedin", account: "@acme-crm", permission: "owner", termsAccepted: true, authorizedBy: "owner-1", authorizedAt: NOW });
    expect(() => validateListeningSource(sourceInput({ id: "bad id" }), "owner-1", NOW)).toThrow(/Identifiant de source requis/);
    expect(() => validateListeningSource(sourceInput({ platform: "pinterest" }), "owner-1", NOW)).toThrow(/Plateforme requise/);
    expect(() => validateListeningSource(sourceInput({ account: "  " }), "owner-1", NOW)).toThrow(/Compte autorisé requis/);
    expect(() => validateListeningSource(sourceInput({ permission: "guest" }), "owner-1", NOW)).toThrow(/Niveau d'autorisation requis/);
    expect(() => validateListeningSource(sourceInput({ termsAccepted: false }), "owner-1", NOW)).toThrow(/Acceptation explicite des conditions/); // platform terms are never assumed
    expect(() => validateListeningSource(sourceInput({ termsAccepted: "yes" }), "owner-1", NOW)).toThrow(/Acceptation explicite des conditions/); // strictly true, never a truthy string
    expect(() => validateListeningSource(sourceInput(), "", NOW)).toThrow(/Autorisateur requis/);
    expect(() => validateListeningSource(sourceInput(), "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
  });

  it("validates a dated mention fail-closed, bound to its source's platform", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    const mention = validateMention(mentionInput(), source, "owner-1", NOW);
    expect(mention).toMatchObject({ id: "mention-1", sourceId: "src-li-1", platform: "linkedin", author: "@prospect-jules", keyword: "acme crm", observedAt: "2026-12-10T18:30:00.000Z" });
    expect(mention.metrics).toEqual({ likes: 24, comments: 6, shares: null, views: null }); // absent metrics stay null, never invented zeros
    expect(() => validateMention(mentionInput({ platform: "x" }), source, "owner-1", NOW)).toThrow(/Plateforme incohérente/);
    expect(() => validateMention(mentionInput({ author: "  " }), source, "owner-1", NOW)).toThrow(/Auteur de la mention requis/);
    expect(() => validateMention(mentionInput({ excerpt: "" }), source, "owner-1", NOW)).toThrow(/Extrait de la mention requis/);
    expect(() => validateMention(mentionInput({ url: "ftp://example.com/a" }), source, "owner-1", NOW)).toThrow(/URL publique HTTP/);
    expect(() => validateMention(mentionInput({ observedAt: "2026-12-20T09:00:00.000Z" }), source, "owner-1", NOW)).toThrow(/Observation future refusée/); // source freshness: never a future observation
    expect(() => validateMention(mentionInput({ observedAt: "hier" }), source, "owner-1", NOW)).toThrow(/Horodatage ISO/);
    expect(() => validateMention(mentionInput({ metrics: { likes: 1.5 } }), source, "owner-1", NOW)).toThrow(/entier positif/);
    expect(() => validateMention(mentionInput({ metrics: { likes: -4 } }), source, "owner-1", NOW)).toThrow(/entier positif/);
    const bare = validateMention(mentionInput({ id: "mention-2", url: "", keyword: "", metrics: {} }), source, "owner-1", NOW);
    expect(bare).toMatchObject({ url: null, keyword: null, metrics: { likes: null, comments: null, shares: null, views: null } }); // a mention without metrics is still an observed mention
  });

  it("imports a batch all-or-nothing, never a silent partial import", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    const batch = validateMentionBatch([mentionInput(), mentionInput({ id: "mention-2", observedAt: "2026-12-11T10:00:00.000Z" })], source, "owner-1", NOW);
    expect(batch).toHaveLength(2);
    expect(() => validateMentionBatch([], source, "owner-1", NOW)).toThrow(/Un lot de mentions requis/);
    expect(() => validateMentionBatch([mentionInput(), mentionInput({ id: "bad id" })], source, "owner-1", NOW)).toThrow(/Identifiant de mention requis/); // the whole batch is refused
    expect(() => validateMentionBatch(Array.from({ length: 201 }, (_, i) => mentionInput({ id: `m-${i}` })), source, "owner-1", NOW)).toThrow(/Un lot de mentions requis/); // bounded batch
  });

  it("reports freshness explicitly: current within the threshold, stale beyond, unknown when empty", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    const recent = validateMention(mentionInput(), source, "owner-1", NOW);
    expect(listeningFreshness([], NOW)).toEqual({ status: "unknown", latestObservedAt: null });
    expect(listeningFreshness([recent], NOW)).toEqual({ status: "current", latestObservedAt: "2026-12-10T18:30:00.000Z" });
    const staleAt = new Date(Date.parse(NOW) - (LISTENING_STALE_DAYS + 20) * 86_400_000).toISOString();
    const stale = validateMention(mentionInput({ id: "mention-old", observedAt: staleAt }), source, "owner-1", NOW);
    expect(listeningFreshness([stale], NOW)).toEqual({ status: "stale", latestObservedAt: staleAt });
    expect(listeningFreshness([stale, recent], NOW).status).toBe("current"); // the latest observation decides, deterministically
  });

  it("aggregates performance over an explicit window, observed metrics only", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    const inWindow = validateMention(mentionInput(), source, "owner-1", NOW);
    const alsoInWindow = validateMention(mentionInput({ id: "mention-2", observedAt: "2026-12-05T08:00:00.000Z", metrics: { likes: 10, views: 500 } }), source, "owner-1", NOW);
    const outOfWindow = validateMention(mentionInput({ id: "mention-3", observedAt: "2026-11-20T08:00:00.000Z", metrics: { likes: 999, views: 9999 } }), source, "owner-1", NOW);
    const performance = listeningPerformance([inWindow, alsoInWindow, outOfWindow], "2026-12-01", "2026-12-31");
    expect(performance).toEqual({ window: { from: "2026-12-01", to: "2026-12-31" }, mentions: 2, likes: 34, comments: 6, shares: null, views: 500 });
    expect(listeningPerformance([inWindow], "2026-12-01", "2026-12-31").comments).toBe(6);
    expect(listeningPerformance([], "2026-12-01", "2026-12-31")).toEqual({ window: { from: "2026-12-01", to: "2026-12-31" }, mentions: 0, likes: null, comments: null, shares: null, views: null }); // an empty window is explicit, never zeros for metrics
    expect(() => listeningPerformance([inWindow], "2026-12-31", "2026-12-01")).toThrow(/la fin précède le début/);
    expect(() => listeningPerformance([inWindow], "2025-12-01", "2026-12-31")).toThrow(/366 jours/);
    expect(() => listeningPerformance([inWindow], "2026-13-01", "2026-12-31")).toThrow(/Début de fenêtre requis/);
  });

  it("summarizes the listening with versioned counters, never a rate", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    const second = validateListeningSource(sourceInput({ id: "src-x-1", platform: "x", account: "@acme" }), "owner-1", NOW);
    const mentions: ListeningMention[] = [
      validateMention(mentionInput(), source, "owner-1", NOW),
      validateMention(mentionInput({ id: "mention-2", platform: "x", observedAt: "2026-12-12T10:00:00.000Z" }), second, "owner-1", NOW),
    ];
    expect(listeningSummary([source, second], mentions)).toEqual({ version: SOCIAL_LISTENING_VERSION, sources: 2, mentions: 2 });
    expect(SOCIAL_LISTENING_NOTE).toContain("social-listening-v1");
    expect(SOCIAL_LISTENING_NOTE).toContain("aucun contact non sollicité");
  });

  it("is deterministic: the same observations produce the same analysis", () => {
    const source = validateListeningSource(sourceInput(), "owner-1", NOW);
    const mentions = [validateMention(mentionInput(), source, "owner-1", NOW)];
    const first = JSON.stringify({ freshness: listeningFreshness(mentions, NOW), performance: listeningPerformance(mentions, "2026-12-01", "2026-12-31") });
    const rebuilt = [validateListeningSource(sourceInput(), "owner-1", NOW)].map(s => validateMention(mentionInput(), s, "owner-1", NOW));
    const second = JSON.stringify({ freshness: listeningFreshness(rebuilt, NOW), performance: listeningPerformance(rebuilt, "2026-12-01", "2026-12-31") });
    expect(second).toBe(first);
  });
});
