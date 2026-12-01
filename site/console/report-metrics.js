/** Counts observed / unknown / not-applicable controls; percentages are rounded shares of the total. */
export function completionStats(controls) {
  const list = Array.isArray(controls) ? controls : [];
  const observed = list.filter((c) => c?.status === "measured").length;
  const notApplicable = list.filter((c) => c?.status === "not_applicable").length;
  const total = list.length;
  const unknown = total - observed - notApplicable;
  const pct = (n) => (total ? (100 * n) / total : 0);
  return {
    observed,
    unknown,
    notApplicable,
    total,
    percent: total ? Math.round(pct(observed)) : null,
    observedShare: pct(observed),
    notApplicableShare: pct(notApplicable),
  };
}

/** Share of observed SEO checks that need no attention. */
export function seoCompletion(pillar) {
  const total = pillar?.observedChecks,
    attention = pillar?.needsAttention;
  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(attention) || attention < 0 || attention > total)
    return null;
  const passed = total - attention;
  return { passed, total, percent: Math.round((100 * passed) / total) };
}

export function sourcePerformance(tables) {
  const rows = tables
    .filter((t) => !t.sample)
    .flatMap((t) => t.rows ?? [])
    .filter((r) => ["pass", "warn", "fail"].includes(r.status));
  const passed = rows.filter((r) => r.status === "pass").length;
  return { passed, total: rows.length, percent: rows.length ? Math.round((100 * passed) / rows.length) : null };
}

export function sitemapMonths(map, observedAt) {
  const time = Date.parse(observedAt);
  if (!Number.isFinite(time) || !map?.nodes?.length) return null;
  const end = new Date(time);
  const key = (d) => d.getUTCFullYear() * 12 + d.getUTCMonth();
  const last = key(end),
    months = Array(6).fill(0);
  let dated = 0;
  for (const n of map.nodes) {
    const stamp = Date.parse(n.lastmod);
    if (!Number.isFinite(stamp) || stamp > time) continue;
    dated++;
    const idx = key(new Date(stamp)) - last + 5;
    if (idx >= 0 && idx < 6) months[idx]++;
  }
  if (!dated) return null;
  return { end, months, dated };
}
