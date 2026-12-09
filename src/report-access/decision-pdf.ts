import { decisionBrief, impactLabel, actionDates } from "../../site/console/report-decision.js";
import type { FreeReport360, ReportAction } from "../freeread/report360.js";
import { channels, drawArtBand, drawReportHero, houseLogo, paper } from "../report/theme.js";
import { readableOn, type WhiteLabelBrand } from "./brand.js";
import type { ReportLanguage } from "./service.js";

type Doc = PDFKit.PDFDocument;
type Model = ReturnType<typeof decisionBrief>;
type ActionTitle = (action: ReportAction) => string;
const x = 42;
const widthOf = (doc: Doc) => doc.page.width - 2 * x;

function text(doc: Doc, value: string, left: number, y: number, width: number, size = 9, bold = false, color: string = paper.ink) {
  doc.font(bold ? "Inter-Bold" : "Inter").fontSize(size).fillColor(color).text(value, left, y, { width, lineGap: 1 });
  return doc.y;
}

export function executivePage(doc: Doc, report: FreeReport360, lang: ReportLanguage, model: Model, title: ActionTitle, auditDate: string, brand?: WhiteLabelBrand | null) {
  const fr = lang === "fr", w = widthOf(doc), hostname = new URL(report.sourceUrl).hostname;
  const bg = brand?.accentColor ?? undefined, ink = bg ? readableOn(bg) : paper.ink;
  doc.fillColor(ink);
  drawReportHero(doc, 136, x, "GTM Growth", houseLogo, bg);
  drawArtBand(doc, "report", x + w - 124, 20, 124, 94);
  text(doc, fr ? "Synthèse exécutive" : "Executive summary", x, 69, w - 140, 23, true, ink);
  doc.fillColor(bg ? ink : paper.accent).font("Inter-Bold").fontSize(12)
    .text(hostname, x, 105, { width: w - 140, height: 17, ellipsis: true });
  let y = 149;
  if (brand) y = text(doc, [brand.name, brand.tagline].filter(Boolean).join(" · "), x, y, w, 8.5, false, paper.muted) + 3;
  y = text(doc, (fr ? "Rapport 360° · Exécution de l’audit" : "360° report · Audit execution") + " · " + auditDate, x, y, w, 9.3, true) + 3;
  doc.font("Inter").fontSize(8.5).fillColor(paper.muted).text(report.sourceUrl, x, y, { width: w, height: 21, ellipsis: true, link: report.sourceUrl });
  y = doc.y + 15;
  const s = model.stats;
  const hasLedger = Boolean(s.total);
  y = text(doc, fr ? "Statut des contrôles GEO" : "GEO check status", x, y, w, 14, true) + 8;
  const cards = [
    [fr ? "Prouvés" : "Proven", hasLedger ? `${s.proved}/${s.total}` : "—", "#EADBFF"],
    [fr ? "Conformes" : "Passed", hasLedger ? s.passed : "—", "#DDF1E8"],
    [fr ? "À corriger" : "To fix", hasLedger ? s.review : "—", "#FFE5DC"],
    [fr ? "À vérifier" : "Pending", hasLedger ? s.pending : "—", "#E1E6FF"],
    ["N/A", hasLedger ? s.na : "—", "#E8E1F7"],
  ] as const;
  const cw = (w - 24) / cards.length;
  for (const [i, [label, value, tint]] of cards.entries()) {
    const cx = x + (cw + 6) * i;
    doc.roundedRect(cx, y, cw, 41, 6).fill(tint);
    text(doc, label, cx + 7, y + 4, cw - 14, 8);
    text(doc, String(value), cx + 7, y + 17, cw - 14, 13, true);
  }
  y += 48;
  const compliance = s.compliance === null
    ? (fr ? "Conformité indéterminée." : "Compliance undetermined.")
    : (fr ? `Conformité parmi les contrôles prouvés : ${s.compliance} % (${s.passed}/${s.proved}).`
      : `Compliance among proven checks: ${s.compliance}% (${s.passed}/${s.proved}).`);
  const progress = hasLedger
    ? (fr ? `Couverture prouvée : ${s.coverage} %. ${compliance}` : `Proven coverage: ${s.coverage}%. ${compliance}`)
    : (fr ? "Le registre des contrôles GEO est indisponible pour ce relevé." : "The GEO check ledger is unavailable for this observation.");
  y = text(doc, progress, x, y, w, 9.2) + 4;
  if (hasLedger && (s.pending > 0 || s.total < 42)) {
    y = text(doc, fr ? "L’évaluation globale attend les preuves manquantes et l’accord du propriétaire."
      : "An overall rating requires the outstanding evidence and the owner’s consent.", x, y, w, 8.5, false, paper.muted) + 4;
  }
  y += 8;
  y = text(doc, model.top.length === 3 ? (fr ? "Trois priorités de décision" : "Three decision priorities") : (fr ? "Priorités de décision" : "Decision priorities"), x, y, w, 14, true) + 6;
  if (!model.top.length) y = text(doc, fr ? "Aucune correction étayée par ce relevé." : "No corrective action is supported by this observation.", x, y, w, 9) + 5;
  for (const [i, action] of model.top.entries()) {
    doc.circle(x + 8, y + 8, 8).fill(channels[action.pillar].color);
    text(doc, String(i + 1), x + 5, y + 2.3, 9, 8, true, paper.white);
    y = text(doc, title(action), x + 22, y, w - 22, 10, true) + 2;
    y = text(doc, impactLabel(report, action, lang), x + 22, y, w - 22, 8.8, false, paper.muted) + 8;
  }
  y += 3;
  y = text(doc, fr ? "Chantiers de correction" : "Corrective workstreams", x, y, w, 14, true) + 6;
  const half = (w - 12) / 2;
  for (let i = 0; i < model.workstreams.length; i += 2) {
    let end = y;
    for (const [j, group] of model.workstreams.slice(i, i + 2).entries()) {
      const label = `${group.title} · ${group.actions.length}`;
      end = Math.max(end, text(doc, label, x + j * (half + 12), y, half, 9, false, paper.ink));
    }
    y = end + 5;
  }
  y += 7;
  y = text(doc, fr ? "Accès à obtenir" : "Access to request", x, y, w, 14, true) + 5;
  for (const access of model.access) {
    const h1 = text(doc, access.title, x, y, 122, 8.8, true, paper.accent);
    const h2 = text(doc, access.unlock, x + 130, y, w - 130, 8.8);
    y = Math.max(h1, h2) + 5;
  }
}

export function groupedActions(doc: Doc, report: FreeReport360, lang: ReportLanguage, model: Model, title: ActionTitle, owner: (a: ReportAction) => string) {
  const fr = lang === "fr", w = widthOf(doc);
  const start = () => {
    doc.addPage();
    drawArtBand(doc, "apply_mode", x + w - 101, 15, 101, 36);
    text(doc, fr ? "Chantiers prioritaires" : "Priority workstreams", x, 35, w - 115, 17, true);
    return 70;
  };
  let y = start();
  const ensure = (height: number) => { if (y + height > 747) y = start(); };
  const measured = (s: string, font: string, size: number, width: number) => doc.font(font).fontSize(size).heightOfString(s, { width, lineGap: 1 });
  const priorities = fr ? { critical: "critique", high: "haute", medium: "moyenne", low: "basse" } : { critical: "critical", high: "high", medium: "medium", low: "low" };
  const level = fr ? { low: "faible", medium: "moyen", high: "élevé" } : { low: "low", medium: "medium", high: "high" };
  const shown = model.workstreams.filter(group => group.actions.length);
  if (!shown.length) y = text(doc, fr ? "Aucune correction observée dans ce relevé." : "No observed correction in this snapshot.", x, y, w, 10) + 12;
  for (const group of shown) {
    const heading = `${group.title} · ${group.actions.length}`;
    const header = () => {
      doc.roundedRect(x, y, w, 23, 4).fill("#E8E1F7");
      text(doc, heading, x + 7, y + 4, w - 14, 10.5, true);
      y += 30;
    };
    ensure(108);
    header();
    for (const action of group.actions) {
      const label = title(action);
      const detail = action.proof ? [action.proof.value, action.proof.note].filter(Boolean).join(" · ").replace(/\s+/g, " ").trim() : "";
      const decision = fr ? `Priorité ${priorities[action.priority]} · Effort ${level[action.effort]} · Risque ${level[action.risk]}`
        : `Priority ${priorities[action.priority]} · Effort ${level[action.effort]} · Risk ${level[action.risk]}`;
      const meta = [decision, owner(action), actionDates(report, action, lang), impactLabel(report, action, lang)].filter(Boolean).join(" · ");
      const h = measured(label, "Inter-Bold", 10, w - 18) + measured(meta, "Inter", 8.5, w - 18) + (detail ? measured(detail, "Inter", 9, w - 18) : 0) + 20;
      if (y + h > 747) { y = start(); header(); }
      y = text(doc, label, x + 9, y, w - 18, 10, true) + 2;
      if (detail) {
        const top = y;
        y = text(doc, detail, x + 9, y, w - 18, 9) + 2;
        if (action.proof?.sourceUrl) doc.link(x + 9, top, w - 18, y - top, action.proof.sourceUrl);
      }
      y = text(doc, meta, x + 9, y, w - 18, 8.5, false, paper.muted) + 8;
      doc.moveTo(x + 7, y - 4).lineTo(x + w - 7, y - 4).strokeColor(paper.line).lineWidth(0.5).stroke();
    }
    y += 5;
  }
}

export function nextStepsPage(doc: Doc, lang: ReportLanguage, model: Model, title: ActionTitle) {
  const fr = lang === "fr", w = widthOf(doc);
  doc.addPage();
  let y = text(doc, fr ? "Pour compléter la mesure" : "To complete measurement", x, 42, w, 20, true) + 9;
  for (const action of model.conditional) y = text(doc, title(action), x, y, w, 10, true, channels[action.pillar].color) + 5;
  for (const item of model.supplemental) {
    y = text(doc, item.title, x, y, w, 10, true) + 2;
    y = text(doc, item.description, x, y, w, 9) + 8;
  }
  y += 7;
  y = text(doc, fr ? "Prochaines étapes datées" : "Dated next steps", x, y, w, 15, true) + 8;
  for (const step of model.schedule) {
    y = text(doc, `${step.from} – ${step.to} · ${step.phase}`, x, y, w, 10, true, paper.accent) + 2;
    y = text(doc, `${step.owner} · ${step.task}`, x, y, w, 9.5) + 2;
    y = text(doc, (fr ? "Accès" : "Access") + " · " + step.access, x, y, w, 8.5, false, paper.muted) + 10;
  }
}

export function accessPage(doc: Doc, lang: ReportLanguage, model: Model) {
  const fr = lang === "fr", w = widthOf(doc);
  doc.addPage();
  drawArtBand(doc, "report", x, 29, w, 55);
  let y = text(doc, fr ? "Accès et prochaines mesures" : "Access and next measurements", x, 103, w, 20, true) + 14;
  for (const access of model.access) {
    y = text(doc, access.title, x, y, w, 12, true, paper.accent) + 4;
    y = text(doc, access.unlock, x, y, w, 10) + 3;
    y = text(doc, access.owner, x, y, w, 9, false, paper.muted) + 17;
  }
  const methodUrl = "https://github.com/Geoking2104/GTM-Growth/blob/main/docs/mcp/GEO-RUBRIC-CROSSWALK.md";
  doc.font("Inter-Bold").fontSize(9).fillColor(paper.accent).text(
    fr ? "Consulter la correspondance des référentiels GEO et MCP" : "Open the GEO and MCP rubric crosswalk",
    x, y, { width: w, link: methodUrl, underline: true });
  return doc.y + 7;
}
