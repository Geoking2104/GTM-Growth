import { controlStats } from "../../site/console/report-decision.js";
import { seoCompletion, sourcePerformance, sitemapMonths } from "../../site/console/report-metrics.js";
import { auditUrlShape } from "../../site/preview.js";
import { dictFor } from "../../site/i18n.js";
import { translateLiveTables } from "../../site/fr/server-tables.js";
import type { FreeReport360 } from "../freeread/report360.js";
import { drawArtBand, paper } from "../report/theme.js";
import type { ReportLanguage } from "./service.js";

export function categoryKeys(report: FreeReport360, names: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(names), ...(report.geoV2?.controls ?? []).map((c) => c.category)])];
}

export function drawMetrics(
  doc: PDFKit.PDFDocument,
  report: FreeReport360,
  lang: ReportLanguage,
  names: Record<string, [string, string]>
): number {
  const fr = lang === "fr", x = 42, w = doc.page.width - 2 * x;
  const checks = report.geoV2?.controls ?? [];
  const seo = seoCompletion(report.pillars.find(p => p.id === "seo"));
  const display = (n: number | null) => n === null ? (fr ? "Indisponible" : "Unavailable") : `${n}${fr ? " %" : "%"}`;
  doc.addPage();
  drawArtBand(doc, "geo", x + w - 108, 15, 108, 39);
  doc.font("Inter-Bold").fontSize(18).fillColor(paper.ink).text(fr ? "Couverture et conformité" : "Coverage and compliance", x, 31, { width: w - 117 });
  const intro = fr
    ? "La couverture compte les contrôles prouvés parmi tous les contrôles. La conformité compte les contrôles conformes parmi ceux qui sont prouvés. Un contrôle à vérifier ne compte pas comme un échec."
    : "Coverage is the share of all checks with evidence. Compliance is the share of proven checks that passed. A pending check does not count as a failure.";
  doc.font("Inter").fontSize(9).fillColor(paper.muted).text(intro, x, 63, { width: w, lineGap: 1 });
  const social = report.pillars.find(p => p.id === "social")?.observedCount;
  const seoText = seo ? `SEO · ${seo.passed}/${seo.total} · ${display(seo.percent)}` : `SEO · ${display(null)}`;
  doc.font("Inter-Bold").fontSize(10).fillColor(paper.ink)
    .text([seoText, social == null ? "" : `${fr ? "Liens de profils sociaux" : "Social profile links"} · ${social}`].filter(Boolean).join("      "), x, 98, { width: w });
  const gaugeWidth = (w - 125) / 2;
  doc.font("Inter-Bold").fontSize(9).fillColor(paper.accent)
    .text(fr ? "Famille" : "Category", x, 124, { width: 112 })
    .text(fr ? "Contrôles prouvés / total" : "Proven checks / total", x + 125, 124, { width: gaugeWidth - 8 })
    .text(fr ? "Conformes / prouvés" : "Passed / proven", x + 125 + gaugeWidth, 124, { width: gaugeWidth - 8 });
  let y = 142;
  function gauge(left: number, numerator: number, denominator: number, percent: number | null, color: string) {
    const gw = gaugeWidth - 16;
    doc.roundedRect(left, y + 15, gw, 4, 2).fill(paper.line);
    if (percent !== null && numerator > 0) doc.roundedRect(left, y + 15, gw * numerator / denominator, 4, 2).fill(color);
    doc.font("Inter").fontSize(8.5).fillColor(paper.ink)
      .text(`${numerator}/${denominator} · ${display(percent)}`, left, y + 2, { width: gw });
  }
  function row(label: string, subset: typeof checks) {
    const stats = controlStats(subset);
    doc.font("Inter-Bold").fontSize(9).fillColor(paper.ink).text(label, x, y + 3, { width: 118 });
    gauge(x + 125, stats.proved, stats.total, stats.coverage, "#6935DC");
    gauge(x + 125 + gaugeWidth, stats.passed, stats.proved, stats.compliance, "#287056");
    doc.font("Inter").fontSize(7.5).fillColor(paper.muted).text(
      fr ? `${stats.passed} conformes · ${stats.review} à corriger · ${stats.pending} à vérifier · ${stats.na} N/A`
        : `${stats.passed} passed · ${stats.review} to fix · ${stats.pending} pending · ${stats.na} N/A`, x + 125, y + 21, { width: w - 125 });
    y += 35;
  }
  if (checks.length) {
    for (const key of categoryKeys(report, names)) row(names[key]?.[fr ? 0 : 1] ?? key, checks.filter(c => c.category === key));
    row("Total", checks);
  } else {
    doc.font("Inter").fontSize(10).fillColor(paper.muted).text(fr ? "Aucun registre de contrôles disponible." : "No check ledger available.", x, y + 10);
  }
  return y + 15;
}

/** Print the original public rows, values and evidence, including zero and missing statuses. */
export function drawPublicDetails(doc: PDFKit.PDFDocument, report: FreeReport360, lang: ReportLanguage): void {
  const details = report.publicDetails,
    fr = lang === "fr";
  if (!details) return;
  const x = 42,
    w = doc.page.width - 2 * x,
    lead = 150;
  const title = fr ? "Relevé technique de la page" : "Technical page observations";
  const page = () => {
    doc.addPage();
    drawArtBand(doc, "audit", x, 28, w, 47, "#DDF1E8");
    doc.fillColor(paper.ink).font("Inter-Bold").fontSize(16).text(title, x, 86);
    return 120;
  };
  let y = page(),
    section = "";
  const heading = (name: string) => {
    if (y + 62 > 749) y = page();
    section = name;
    doc.fillColor(paper.accent).font("Inter-Bold").fontSize(11).text(name, x, y, { width: w });
    y = doc.y + 8;
  };
  // An old snapshot can contain a very long sitemap or source cell. Split both columns
  // against the real remaining height so PDFKit never writes through a running footer.
  function takeCell(value: string, width: number, available: number, bold: boolean): string {
    doc.font(bold ? "Inter-Bold" : "Inter").fontSize(8.5);
    if (doc.heightOfString(value, { width }) <= available) return value;
    let low = 1, high = value.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (doc.heightOfString(value.slice(0, mid), { width }) <= available) low = mid;
      else high = mid - 1;
    }
    const cut = value.lastIndexOf(" ", low - 1);
    return value.slice(0, cut > low / 2 ? cut + 1 : low);
  }
  const entry = (label: string, value: string) => {
    const labelWidth = lead - 12, valueWidth = w - lead - 10;
    doc.font("Inter-Bold").fontSize(8.5);
    const lh = doc.heightOfString(label, { width: labelWidth });
    doc.font("Inter").fontSize(8.5);
    const natural = Math.max(lh, doc.heightOfString(value, { width: valueWidth })) + 12;
    if (y + Math.min(natural, 140) > 750) { y = page(); heading(section); }
    let remainingLabel = label, remainingValue = value;
    do {
      const available = 750 - y - 12;
      const a = takeCell(remainingLabel, labelWidth, available, true);
      const b = takeCell(remainingValue, valueWidth, available, false);
      doc.fillColor(paper.ink).font("Inter-Bold").fontSize(8.5).text(a, x + 3, y + 3, { width: labelWidth });
      const end = doc.y;
      doc.font("Inter").fontSize(8.5).text(b, x + lead, y + 3, { width: valueWidth });
      y = Math.max(end, doc.y) + 9;
      remainingLabel = remainingLabel.slice(a.length);
      remainingValue = remainingValue.slice(b.length);
      if (remainingLabel || remainingValue) { y = page(); heading(section); }
    } while (remainingLabel || remainingValue);
    doc.moveTo(x, y - 3).lineTo(x + w, y - 3).lineWidth(0.5).strokeColor(paper.line).stroke();
  };
  const address = auditUrlShape(new URL(details.requestedUrl ?? report.sourceUrl), dictFor(lang));
  heading(fr ? "Vérification de l’adresse" : "URL format checks");
  entry(fr ? "Adresse conforme" : "URL checks passed", `${address.passed}/${address.total} · ${address.score} %`);
  if (typeof details.durationMs === "number")
    entry(
      fr ? "Durée de la lecture" : "Read duration",
      (details.durationMs / 1000).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s"
    );
  for (const c of address.checks)
    entry(
      c.label,
      [c.status === "pass" ? (fr ? "Conforme" : "Passed") : fr ? "À revoir" : "Review", c.evidence, c.fix]
        .filter(Boolean)
        .join(" · ")
    );
  heading(fr ? "Conformité par source" : "Checks passed by source");
  for (const [prefix, name] of [
    ["seo", "SEO"],
    ["ga4", "Google Analytics 4"],
    ["gsc", "Google Search Console"],
  ]) {
    const stats = sourcePerformance(details.tables.filter((t) => t.id.startsWith(prefix + ".")));
    entry(
      name,
      stats.percent === null
        ? "—"
        : `${stats.percent} % · ${stats.passed}/${stats.total} ${fr ? "conformes" : "passed"} · ${stats.total - stats.passed} ${fr ? "à revoir" : "to review"}`
    );
  }
  const map = details.map;
  if (map) {
    heading(fr ? "Carte du sitemap" : "Sitemap map");
    entry("Sitemap", map.sitemapUrl);
    entry(fr ? "URL déclarées / affichées" : "Declared / displayed URLs", `${map.nodeCount} / ${map.shownNodeCount}`);
    entry(fr ? "Profondeur maximale" : "Maximum depth", String(map.metrics.maxDepth));
    entry(fr ? "Couverture lastmod" : "Lastmod coverage", map.metrics.lastmodCoveragePercent + " %");
    if (map.metrics.oldestLastmod)
      entry(fr ? "Première modification déclarée" : "Earliest lastmod", map.metrics.oldestLastmod);
    if (map.metrics.newestLastmod)
      entry(fr ? "Dernière modification déclarée" : "Latest lastmod", map.metrics.newestLastmod);
    entry(
      "Sections",
      map.metrics.sections.length + " · " + map.metrics.sections.map((s) => s.label + " (" + s.pages + ")").join(" · ")
    );
    const changes = sitemapMonths(map, report.observedAt);
    if (changes) {
      entry(fr ? "URL datées" : "Dated URLs", `${changes.dated}/${map.nodes.length}`);
      entry(
        fr ? "Modifications par mois" : "Changes by month",
        changes.months
          .map((n, i) => {
            const date = new Date(Date.UTC(changes.end.getUTCFullYear(), changes.end.getUTCMonth() - 5 + i, 1));
            return date.toLocaleDateString(lang, { month: "short", year: "2-digit", timeZone: "UTC" }) + " · " + n;
          })
          .join("   /   ")
      );
    }
    for (const page of map.nodes)
      entry(`${fr ? "Profondeur" : "Depth"} ${page.depth}`, [page.url, page.lastmod].filter(Boolean).join(" · "));
  }
  const tables = fr ? translateLiveTables(details.tables) : details.tables;
  for (const table of tables) {
    heading(table.title);
    for (const r of table.rows) {
      const status = fr ? { pass: "Conforme", warn: "À revoir", fail: "À corriger", info: "Info" }[r.status] : r.status;
      entry(r.label, [r.value, status, r.note].filter(Boolean).join(" · "));
    }
    y += 9;
  }
  heading(fr ? "Sources et indexation" : "Sources and indexing");
  const e = details.evidence,
    missing = fr ? "Non détecté" : "Not found";
  entry("HTTP", `${e.page.status} · ${e.page.url}`);
  entry(
    fr ? "Titre de la page" : "Page title",
    `${e.title.characters} ${fr ? "caractères" : "characters"} · ${e.title.value || missing}`
  );
  for (const v of e.canonicals.length ? e.canonicals : [{ value: missing }]) entry("Canonical", v.value || missing);
  for (const agent of ["robots", "googlebot"]) {
    const values = e.directives.filter((v) => v.agent === agent);
    for (const v of values.length ? values : [{ value: missing }]) entry(agent, v.value || missing);
  }
  entry("X-Robots-Tag", e.xRobotsTag.value || missing);
  entry("robots.txt", `${e.robots.status ?? "—"} · ${e.robots.url}`);
  for (const url of e.robots.declarations) entry("Sitemap · robots.txt", url);
  for (const item of e.sitemaps) {
    entry("Sitemap · HTTP", `${item.status ?? "—"} · ${item.url}`);
    if (item.document) entry(item.document.kind, [String(item.document.count), ...item.document.examples].join("\n"));
  }
  heading(fr ? "Profils sociaux observés" : "Observed social profiles");
  if (!details.profiles.length) entry(fr ? "Liens sortants" : "Outbound links", "0");
  for (const profile of details.profiles) entry(profile.platform, profile.url);
}
