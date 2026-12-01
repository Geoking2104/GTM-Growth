import { completionStats, seoCompletion, sourcePerformance, sitemapMonths } from "../../site/console/report-metrics.js";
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
): void {
  const fr = lang === "fr",
    x = 42,
    w = doc.page.width - 2 * x;
  const pct = (n: number | null) => (n === null ? "—" : `${n}${fr ? " %" : "%"}`);
  doc.addPage();
  drawArtBand(doc, "geo", x, 29, w, 75, "#DCE7FA");
  doc
    .fillColor(paper.ink)
    .font("Inter-Bold")
    .fontSize(21)
    .text(fr ? "Couverture des mesures" : "Measurement coverage", x, 120);
  const seo = report.pillars.find((p) => p.id === "seo");
  const checks = report.geoV2?.controls ?? [];
  const observed = completionStats(checks);
  const good = seoCompletion(seo);
  const cards = [
    [
      fr ? "SEO · contrôles conformes" : "SEO · checks passed",
      pct(good?.percent ?? null),
      good
        ? `${good.passed}/${good.total} · ${seo?.needsAttention} ${fr ? "à revoir" : "to review"}`
        : fr
          ? "Mesure indisponible"
          : "Unavailable",
    ],
    [
      fr ? "GEO · contrôles observés" : "GEO · observed checks",
      pct(observed.percent),
      observed.total
        ? `${observed.observed}/${observed.total} · ${observed.unknown} ${fr ? "à vérifier" : "to verify"}`
        : fr
          ? "Mesure indisponible"
          : "Unavailable",
    ],
  ];
  for (const [i, [title, value, note]] of cards.entries()) {
    const cw = (w - 12) / 2,
      cx = x + i * (cw + 12);
    doc.roundedRect(cx, 164, cw, 99, 8).fill(i ? "#EDF2FC" : "#F2EBFC");
    doc
      .fillColor(paper.ink)
      .font("Inter-Bold")
      .fontSize(10)
      .text(title, cx + 12, 176, { width: cw - 24 });
    doc.fontSize(23).text(value, cx + 12, 194);
    doc
      .fillColor(paper.muted)
      .font("Inter")
      .fontSize(9)
      .text(note, cx + 12, 237);
  }
  doc
    .fillColor(paper.ink)
    .font("Inter-Bold")
    .fontSize(14)
    .text(fr ? "Détail des contrôles GEO" : "GEO check breakdown", x, 292);
  const cols = [0, 122, 176, 236, 305, 340, 403, 461, w];
  const headings = fr
    ? ["Famille", "Observés", "% observé", "% traité", "OK", "À revoir", "Inconnus", "N/A"]
    : ["Category", "Observed", "% observed", "% resolved", "Pass", "Review", "Unknown", "N/A"];
  const header = (y: number) => {
    doc.roundedRect(x, y, w, 26, 4).fill(paper.ink);
    headings.forEach((v, i) =>
      doc
        .font("Inter-Bold")
        .fontSize(8)
        .fillColor(paper.white)
        .text(v, x + cols[i] + 6, y + 7, { width: cols[i + 1] - cols[i] - 9 })
    );
    return y + 30;
  };
  let y = header(321);
  const row = (label: string, controls: typeof checks, total = false) => {
    if (y + 40 > 745) {
      doc.addPage();
      y = header(45);
    }
    const stats = completionStats(controls);
    const pass = controls.filter((c) => c.status === "measured" && c.outcome === "pass").length;
    const values = [
      label,
      `${stats.observed}/${stats.total}`,
      pct(stats.percent),
      pct(stats.total ? Math.round((100 * (stats.observed + stats.notApplicable)) / stats.total) : null),
      pass,
      stats.observed - pass,
      stats.unknown,
      stats.notApplicable,
    ];
    doc.roundedRect(x, y, w, 32, 4).fill(total ? "#E6DCFA" : paper.soft);
    values.forEach((v, i) =>
      doc
        .fillColor(i === 2 ? paper.accent : paper.ink)
        .font(total || i === 2 ? "Inter-Bold" : "Inter")
        .fontSize(8.5)
        .text(String(v), x + cols[i] + 6, y + 9, { width: cols[i + 1] - cols[i] - 9 })
    );
    y += 36;
  };
  if (checks.length) {
    for (const key of categoryKeys(report, names))
      row(
        names[key]?.[fr ? 0 : 1] ?? key,
        checks.filter((c) => c.category === key)
      );
    row("Total", checks, true);
  }
  if (observed.total && report.geoV2?.status !== "failed") {
    const done = observed.observed + observed.notApplicable;
    const resolvedPercent = Math.round((100 * done) / 42);
    doc
      .fillColor(paper.ink)
      .font("Inter-Bold")
      .fontSize(10)
      .text(
        fr
          ? `Traités : ${done}/42 (${resolvedPercent} %) · Restant à vérifier : ${42 - done}/42 (${100 - resolvedPercent} %)`
          : `Resolved: ${done}/42 (${resolvedPercent}%) · Still to verify: ${42 - done}/42 (${100 - resolvedPercent}%)`,
        x,
        y + 5,
        { width: w }
      );
    y = doc.y + 3;
  }
  doc
    .fillColor(paper.muted)
    .font("Inter")
    .fontSize(9)
    .text(
      fr
        ? "Le taux observé compte les contrôles mesurés. Le taux traité inclut aussi les contrôles non applicables (N/A)."
        : "Observed counts measured checks. Resolved also includes checks confirmed as not applicable.",
      x,
      y + 7,
      { width: w }
    );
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
  const entry = (label: string, value: string) => {
    doc.font("Inter-Bold").fontSize(8.5);
    const lh = doc.heightOfString(label, { width: lead - 12 });
    doc.font("Inter").fontSize(8.5);
    const h = Math.max(lh, doc.heightOfString(value, { width: w - lead - 10 })) + 12;
    if (y + h > 750) {
      y = page();
      heading(section);
    }
    doc
      .fillColor(paper.ink)
      .font("Inter-Bold")
      .fontSize(8.5)
      .text(label, x + 3, y + 3, { width: lead - 12 });
    doc
      .font("Inter")
      .fontSize(8.5)
      .text(value, x + lead, y + 3, { width: w - lead - 10 });
    y += h;
    doc
      .moveTo(x, y - 3)
      .lineTo(x + w, y - 3)
      .lineWidth(0.5)
      .strokeColor(paper.line)
      .stroke();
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
  heading(fr ? "Sources à connecter" : "Sources to connect");
  entry(
    fr ? "Réponses des moteurs IA" : "AI engine answers",
    fr
      ? "Autorisez un compte API ou importez des réponses datées. Validez le coût avant toute requête."
      : "Authorise an API account or import dated answers. Confirm costs before running a query."
  );
  entry(
    fr ? "Conversions et parcours CRM" : "CRM conversions and journeys",
    fr
      ? "Reliez les événements GA4 ou CRM aux identités pour lesquelles vous disposez d’un consentement."
      : "Connect GA4 or CRM events to explicitly linked identities with consent."
  );
  entry(
    fr ? "Réseaux sociaux et liens entrants" : "Social networks and inbound links",
    fr
      ? "Confirmez les profils officiels. Connectez les statistiques autorisées et une source indépendante de liens entrants."
      : "Confirm official profiles. Connect authorised analytics and an independent inbound-link source."
  );
}
