/** Answer-history recording and console routes (G03.03).
 *
 * Versioned, denominator-explicit metrics (mention rate, citation rate,
 * share of voice, recommendation prominence, sentiment) recorded per
 * dataset, origin and brand. Recording is idempotent: the same dataset
 * always updates the same entries, and the entries always name the metric
 * definitions version, the local judge version and the sample confidence.
 * Origins stay distinct — an engine's API answers are never pooled with
 * another engine's, with consumer-mode answers, or with measurement-less
 * imports — and the trend endpoint refuses to mix them. Datasets recorded
 * from a cohort run (G03.02) keep the stable cohort metadata snapshot, so
 * later matched-period comparisons (G03.05) never re-derive anything. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { str, num } from "./util.js";
import { getDataset } from "./ai-visibility-store.js";
import { answerTrend, historyEntries, type HistoryCohort, type HistoryEntry, type MetricsDataset } from "./answer-metrics.js";
import { listHistoryEntries, upsertHistoryEntry } from "./answer-history-store.js";

export const HISTORY_NOTE =
  "Définitions de métriques versionnées (answer-metrics-v1) calculées par le juge local déterministe (answer-judge-v1) : chaque métrique porte son numérateur et son dénominateur explicites, jamais un pourcentage deviné. Les origines (moteur, mode API/consumer) ne sont jamais mélangées ; la confiance de l'échantillon est déclarée, un petit échantillon reste un petit échantillon. Le juge est une heuristique locale non validée : aucune métrique n'est inventée et aucun moteur n'est appelé ici.";

/** Record (or re-record, idempotently) one dataset's history entries. */
export function recordAnswerHistory(tenantId: string, datasetId: string, options: { cohort?: HistoryCohort | null } = {}): { datasetId: string; recorded: number; entries: HistoryEntry[] } {
  const dataset = getDataset<MetricsDataset>(tenantId, datasetId);
  if (!dataset) throw new Error("Jeu de données introuvable.");
  const entries = historyEntries(dataset, { cohort: options.cohort ?? null, recordedAt: new Date().toISOString() });
  for (const entry of entries) upsertHistoryEntry(tenantId, entry);
  return { datasetId, recorded: entries.length, entries };
}

export function answerHistoryRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  return [
    { path: "/answer-history/record", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const datasetId = str(ctx.body.datasetId as string);
      if (!datasetId) throw new Error("id de jeu de données requis.");
      const recorded = recordAnswerHistory(tenantId, datasetId);
      return { ...recorded, note: HISTORY_NOTE };
    } },

    { path: "/answer-history/list", needsUrl: false, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const engine = str(ctx.body.engine as string) ?? null;
      const mode = str(ctx.body.mode as string) ?? null;
      const brand = str(ctx.body.brand as string) ?? null;
      const entries = listHistoryEntries(tenantId, { brand, engine, mode, limit: num(ctx.body.limit, 50, 1, 200) });
      return { entries, note: HISTORY_NOTE };
    } },

    { path: "/answer-history/get", needsUrl: false, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const datasetId = str(ctx.body.datasetId as string);
      if (!datasetId) throw new Error("id de jeu de données requis.");
      const brand = str(ctx.body.brand as string) ?? null;
      const entries = listHistoryEntries(tenantId, { datasetId, brand, limit: 200 });
      if (!entries.length) throw new Error("Aucun historique pour ce jeu de données.");
      return { datasetId, entries, note: HISTORY_NOTE };
    } },

    { path: "/answer-history/trend", needsUrl: false, handler: async (ctx) => {
      const tenantId = tenantOf(ctx).id;
      const brand = str(ctx.body.brand as string);
      if (!brand) throw new Error("Marque requise pour une tendance.");
      const engine = str(ctx.body.engine as string);
      const mode = str(ctx.body.mode as string);
      const entries = listHistoryEntries(tenantId, { brand, limit: 200 });
      const trend = answerTrend(entries as HistoryEntry[], { brand, engine, mode });
      return { ...trend, note: HISTORY_NOTE };
    } },
  ];
}
