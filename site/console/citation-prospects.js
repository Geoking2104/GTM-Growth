// Read-only analysis of a filtered visibility report. Never fetch a cited URL.
const buying = /\b(?:best|top|alternatives?|versus|vs|compar(?:e|ison)|meilleur(?:e?s?)|comparatifs?|comparer|choisir|recommandez|recommend)\b/iu;

export function buyingPrompts(rows) {
  return [...new Set(rows.map(row => row.prompt).filter(prompt => buying.test(prompt)))];
}

// Keep source and effective provenance separate even when every measurement field is missing.
export function context(row) {
  const { engine, model, mode, language, market } = row.measurement ?? {};
  const origin = row.provenance === "collected" && row.collectionVerified ? "collected"
    : row.provenance === "imported" ? "imported" : "unverified";
  return JSON.stringify([row.source, origin, engine, model, mode, language, market]);
}

function pageUrl(raw) {
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|gclid|fbclid|msclkid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url;
  } catch { return null; }
}

const host = url => url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
const community = ["reddit.com", "youtube.com", "youtu.be", "linkedin.com", "lnkd.in", "wikipedia.org"];

export function rankPages(report, scope, prompts) {
  const blocked = [...community];
  for (const brand of report.brands) {
    const site = pageUrl(brand.website);
    if (site) blocked.push(host(site));
  }
  const pages = new Map();
  const selected = new Set(prompts);
  const rows = report.responses.filter(row => context(row) === scope && selected.has(row.prompt));
  let covered = 0;
  for (const row of rows) {
    if (row.citations?.length || row.citationMetadata === "available") covered++;
    for (const raw of row.citations ?? []) {
      const url = pageUrl(raw);
      if (!url || (/^\/(?:index\.(?:html?|php))?$/i.test(url.pathname) && !url.search)) continue;
      const domain = host(url);
      if (blocked.some(b => domain === b || domain.endsWith("." + b))) continue;
      const page = pages.get(url.href) ?? { url: url.href, prompts: new Set(), evidence: [] };
      page.prompts.add(row.prompt);
      page.evidence.push({ row, raw });
      pages.set(url.href, page);
    }
  }
  return {
    covered, total: rows.length,
    pages: [...pages.values()].sort((a, b) => b.prompts.size - a.prompts.size || a.url.localeCompare(b.url)),
  };
}

export function eligible(review) {
  return ["list", "review", "comparison", "article"].includes(review.kind)
    && review.thirdParty && review.absent && Boolean(review.competitor);
}

const DAY = 86400000;
export function addWeek(date) {
  return new Date(Date.parse(date) + 7 * DAY).toISOString().slice(0, 10);
}

// One row per answer, including answers that stopped citing the placement.
// Only user-reviewed recommendations count. Missing metadata stays unknown.
export function placementRows(report, scope, page, live) {
  const start = Date.parse(live);
  const baseline = new Set(page.evidence.filter(({ row }) => Date.parse(row.observedAt) < start).map(({ row }) => row.prompt));
  return report.responses.filter(row => context(row) === scope && baseline.has(row.prompt))
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
    .map(row => {
      const week = Math.floor((Date.parse(row.observedAt) - start) / (7 * DAY));
      const cited = row.citations?.length || row.citationMetadata === "available"
        ? (row.citations ?? []).some(raw => pageUrl(raw)?.href === page.url) : null;
      const mentioned = row.mentions.some(m => m.brand === report.brand && m.status !== "rejected");
      return { row, week, cited, mentioned };
    });
}
