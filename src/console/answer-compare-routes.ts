/** Market, language, engine and matched-period comparison routes (G03.05).
 *
 * Read-only console routes over the tenant's stored datasets: the observed
 * measurement contexts (the honest inventory of what can be compared) and
 * the versioned matched comparisons themselves. Every comparison is computed
 * on demand from the stored observations under the fail-closed pure module
 * — incompatible cohorts are never pooled, unmeasured segments are refused
 * explicitly, and the results never imply globally representative AI
 * search. */
import type { ConsoleRoute, HandlerContext } from "./util.js";
import { recentDatasets } from "./ai-visibility-store.js";
import { COMPARE_NOTE, compareAnswers, observedContexts, type CompareDataset, type CompareSpec } from "./answer-compare.js";

export function answerCompareRoutes(): ConsoleRoute[] {
  const tenantOf = (ctx: HandlerContext) => {
    const tenant = ctx.tenancy?.tenant;
    if (!tenant) throw new Error("Sélectionnez un tenant.");
    return tenant;
  };
  const datasetsOf = (tenantId: string): CompareDataset[] => [...recentDatasets<CompareDataset>(tenantId)];
  return [
    { path: "/answer-compare/contexts", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      return { contexts: observedContexts(datasetsOf(tenant.id)), note: COMPARE_NOTE };
    } },

    { path: "/answer-compare/compare", needsUrl: false, handler: async (ctx) => {
      const tenant = tenantOf(ctx);
      const spec = {
        kind: ctx.body.kind,
        metric: ctx.body.metric,
        brand: ctx.body.brand,
        base: ctx.body.base,
        target: ctx.body.target,
      } as CompareSpec;
      const result = compareAnswers(spec, datasetsOf(tenant.id));
      return { ...result, note: COMPARE_NOTE };
    } },
  ];
}
