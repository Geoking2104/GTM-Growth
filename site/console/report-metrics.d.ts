export function completionStats(controls?: ReadonlyArray<{ status: string }>): {
  observed: number;
  unknown: number;
  notApplicable: number;
  total: number;
  percent: number | null;
  observedShare: number;
  notApplicableShare: number;
};
export function seoCompletion(pillar?: {
  observedChecks: number | null;
  needsAttention: number | null;
}): { passed: number; total: number; percent: number } | null;
export function sourcePerformance(tables: Array<{ sample?: boolean; rows: Array<{ status: string }> }>): {
  passed: number;
  total: number;
  percent: number | null;
};
export function sitemapMonths(
  map: { nodes: Array<{ lastmod: string | null }> },
  observedAt: string
): { end: Date; months: number[]; dated: number } | null;
