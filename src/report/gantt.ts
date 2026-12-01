import type { ReportPriority } from "../freeread/report360.js";
import type { Recommendation } from "../geo/types.js";
import type { ReportLanguage } from "../report-access/service.js";
import { channels, drawArtBand, paper } from "./theme.js";

export type PlanChannel = keyof typeof channels;
export interface PlanAction {
  channel: PlanChannel;
  title: string;
  owner: string;
  priority: ReportPriority;
  effort: "low" | "medium" | "high";
  conditional: boolean;
}

const reviewers: Record<PlanChannel, Record<ReportLanguage, string>> = {
  seo: { fr: "Responsable du site", en: "Site owner" },
  geo: { fr: "Responsable du site", en: "Site owner" },
  ai: { fr: "Direction marketing", en: "Marketing lead" },
  crm: { fr: "Responsable CRM", en: "CRM lead" },
  social: { fr: "Resp. communication", en: "Communications lead" },
  sms: { fr: "Référent vie privée", en: "Privacy lead" },
};

const firstWeek = { critical: 1, high: 1, medium: 2, low: 3 } as const;
const duration = { low: 1, medium: 2, high: 3 } as const;

export function proposedWindow(action: PlanAction): [number, number] {
  const start = firstWeek[action.priority];
  return [start, Math.min(4, start + duration[action.effort] - 1)];
}

const geoRoles: Record<Recommendation["category"], [PlanChannel, string]> = {
  blockers: ["seo", "Technical team"], meta: ["seo", "SEO team"], signals: ["seo", "SEO team"],
  content: ["geo", "Content team"], llms: ["geo", "Content team"], schema: ["geo", "Technical team"],
  brand_entity: ["geo", "Brand team"], robots: ["geo", "Technical team"], ai_discovery: ["ai", "Technical team"],
};

export function geoPlanActions(recommendations: Recommendation[]): PlanAction[] {
  return recommendations.map(row => {
    const [channel, owner] = geoRoles[row.category];
    return { channel, owner, title: row.action, priority: row.priority, effort: "medium", conditional: false };
  });
}

// Public snapshots have no campaign settings or verified contact names.
// Include the requested SMS channel as a conditional planning step only.
function smsOption(fr: boolean): PlanAction {
  return {
    channel: "sms", owner: fr ? "Équipe CRM" : "CRM team", priority: "low", effort: "medium", conditional: true,
    title: fr ? "Si le SMS est retenu, vérifier les consentements et faire valider le message pilote."
      : "If SMS is selected, check opt-ins and approve the pilot message.",
  };
}

export function drawChannelGantt(doc: PDFKit.PDFDocument, actions: PlanAction[], language: ReportLanguage): void {
  const fr = language === "fr";
  const { left, right } = doc.page.margins;
  const width = doc.page.width - left - right;
  const weekWidth = 31;
  const timeline = left + width - 4 * weekWidth;
  const roles = left + width * 0.45;
  const titleWidth = roles - left - 18;
  const rolesWidth = timeline - roles - 8;
  const bottom = doc.page.height - 89;
  const axis = fr ? "S" : "W";
  const rows = [...actions, smsOption(fr)];
  const label = (value: string, x: number, y: number, w: number) => doc.text(value, x, y, { width: w });
  function newPage(): number {
    doc.addPage();
    doc.rect(0, 0, doc.page.width, 108).fill(paper.soft);
    drawArtBand(doc,"apply_mode",left+width-115,10,115,53,"#DDF1E8");
    doc.fillColor(paper.accent).font("Inter-Bold").fontSize(9);
    label(fr ? "PLAN D’ACTION" : "ACTION PLAN", left, 19, width);
    doc.fillColor(paper.ink).fontSize(23);
    label(fr ? "Gantt par canal" : "Channel Gantt chart", left, 36, width);
    doc.fillColor(paper.muted).font("Inter").fontSize(9);
    label(fr ? "Calendrier proposé sur quatre semaines à compter du lancement. Confirmez les dates et les personnes qui piloteront et valideront chaque action."
      : "Proposed four-week schedule from kickoff. Confirm dates and the people who will lead and approve each action.", left, 74, width);
    const y = 120;
    doc.fillColor(paper.ink).font("Inter-Bold").fontSize(8);
    label("Action", left + 6, y, titleWidth);
    label(fr ? "Pilote / Validation" : "Lead / Approval", roles, y, rolesWidth);
    for (let week = 0; week < 4; week++) {
      doc.text(axis + (week + 1), timeline + week * weekWidth, y, { width: weekWidth, align: "center" });
    }
    return y + 19;
  }
  const measureRow = (row: PlanAction) => {
    const reviewLabel = (fr ? "Validation · " : "Approval · ") + reviewers[row.channel][language];
    doc.font("Inter").fontSize(8.5);
    const textHeight = doc.heightOfString(row.title, { width: titleWidth });
    doc.font("Inter-Bold").fontSize(8.2);
    const ownerHeight = doc.heightOfString(row.owner, { width: rolesWidth });
    doc.font("Inter").fontSize(7.5);
    const reviewHeight = doc.heightOfString(reviewLabel, { width: rolesWidth });
    const rowHeight = Math.max(32, ownerHeight + reviewHeight + 12, textHeight + (row.conditional ? 21 : 12));
    return { row, reviewLabel, textHeight, ownerHeight, rowHeight };
  };
  const tableTop = newPage();
  let y = tableTop;
  doc.addNamedDestination("channel-gantt", "Fit");
  if (!actions.length) {
    doc.font("Inter").fontSize(9).fillColor(paper.muted);
    label(fr ? "Aucune action issue de l’audit dans ce relevé." : "This snapshot contains no audit actions.", left, y, width);
    y = doc.y + 12;
  }
  for (const id of Object.keys(channels) as PlanChannel[]) {
    const group = rows.filter(row => row.channel === id)
      .sort((a, b) => firstWeek[a.priority] - firstWeek[b.priority])
      .map(measureRow);
    if (!group.length) continue;
    const style = channels[id];
    const groupHeight = 21 + group.reduce((height, item) => height + item.rowHeight, 0);
    // Keep an entire channel together when it fits on a fresh page.
    if (y + groupHeight > bottom && groupHeight <= bottom - tableTop) y = newPage();
    let showGroup = true;
    for (const { row, reviewLabel, textHeight, ownerHeight, rowHeight } of group) {
      if (y + rowHeight + (showGroup ? 21 : 0) > bottom) { y = newPage(); showGroup = true; }
      if (showGroup) {
        doc.roundedRect(left, y, width, 18, 5).fill(style.tint);
        doc.fillColor(style.color).font("Inter-Bold").fontSize(9);
        label(style[language], left + 7, y + 4, titleWidth);
        y += 21;
        showGroup = false;
      }
      doc.fillColor(paper.ink).font("Inter").fontSize(8.5);
      label(row.title, left + 6, y + 4, titleWidth);
      if (row.conditional) {
        doc.fillColor(style.color).font("Inter-Bold").fontSize(7);
        label(fr ? "Étape conditionnelle" : "Conditional step", left + 6, y + 7 + textHeight, titleWidth);
      }
      doc.fillColor(paper.ink).font("Inter-Bold").fontSize(8.2);
      label(row.owner, roles, y + 4, rolesWidth);
      doc.fillColor(paper.muted).font("Inter").fontSize(7.5);
      label(reviewLabel, roles, y + 7 + ownerHeight, rolesWidth);
      for (let week = 0; week < 4; week++) {
        doc.rect(timeline + week * weekWidth + 1, y + 2, weekWidth - 2, rowHeight - 5).fill(paper.soft);
      }
      const [start, end] = proposedWindow(row);
      const x = timeline + (start - 1) * weekWidth + 3;
      const barWidth = (end - start + 1) * weekWidth - 6;
      const barY = y + (rowHeight - 15) / 2;
      doc.roundedRect(x, barY, barWidth, 14, 5).lineWidth(0.8).fillAndStroke(row.conditional ? paper.white : style.color, style.color);
      doc.fillColor(row.conditional ? style.color : paper.white).font("Inter-Bold").fontSize(7);
      doc.text(start === end ? axis + start : axis + start + "–" + axis + end, x, barY + 2.5, { width: barWidth, align: "center" });
      y += rowHeight;
      doc.moveTo(left, y - 1).lineTo(left + width, y - 1).lineWidth(0.5).strokeColor(paper.line).stroke();
    }
    y += 4;
  }
}
