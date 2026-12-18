/** U04.04 — Paginated contents structure. A pure, localized projection of
 * the canonical snapshot (U04.01): the ordered table of contents every
 * export paginates from, the declared action plan grouped into workstreams,
 * the retained evidence with an explicit screenshot policy, the competitive
 * context status and the measurement plan with its owners. Nothing is
 * invented: workstreams come only from declared actions, evidence comes only
 * from the revision's retained audit references, the competitive context
 * stays explicitly unmeasured until comparable observations exist, and the
 * measurement plan repeats the declared criteria — before/after outcomes
 * are reconciled separately (U03) and never claimed here. */
import type { StudioAction, StudioSection } from "./studio.js";

export const CONTENTS_MODEL_VERSION = 1;

/** Localized module labels, index 0 fr, index 1 en — shared by the contents
 * projection and every export so the section headings cannot drift. */
export const MODULE_LABELS: Record<StudioSection["module"], [string, string]> = {
 keywords: ["Requêtes SEO", "SEO queries"],
 ranks: ["Positions", "Rank history"],
 audits: ["Audits techniques", "Technical audits"],
 geo: ["Préparation GEO", "GEO readiness"],
 social: ["SNS · Réseaux sociaux","SNS · Social media"],
 competitors: ["Positions concurrentes","Competitor positions"],
 engines: ["Moteurs IA · Mentions et citations","AI engines · Mentions and citations"],
 technical: ["Santé technique SEO", "Technical SEO health"],
};

/** One entry of the paginated table of contents. The id is the anchor every
 * export uses; the PDF maps it to the page where the block starts. */
export interface ContentEntry { id: string; kind: "executive" | "summary" | "findings" | "workstreams" | "gantt" | "measurement" | "evidence" | "competitive"; label: string; module?: StudioSection["module"] }

/** One workstream: the declared actions of one channel, grouped. */
export interface WorkstreamGroup { channel: string; owners: string[]; firstStart: string; lastEnd: string; actions: StudioAction[] }

/** Evidence retained by one findings section: the pinned audit reference,
 * or the explicit absence of one. */
export interface EvidenceEntry { module: StudioSection["module"]; status: "audit-referenced" | "declared-only"; audit?: { id: string; start: string; method: string }; note: string }

/** Competitive context: never invented, explicitly unmeasured until
 * comparable observations exist. */
export interface CompetitiveContext { status: "not-measured" | "observed"; note: string; unlock: string }

/** One declared measurement: the author's criterion, window and owner. */
export interface MeasurementEntry { channel: string; title: string; owner: string; start: string; end: string; criterion: string }

/** The paginated document structure of one revision (spec §6 U04.04). */
export interface ReportContents {
 modelVersion: number;
 entries: ContentEntry[];
 workstreams: WorkstreamGroup[];
 evidence: { modelVersion: number; entries: EvidenceEntry[]; screenshotNote: string; note: string };
 competitive: CompetitiveContext;
 measurement: { modelVersion: number; entries: MeasurementEntry[]; note: string };
 note: string;
}

/** Declared plan order: start, end, then title — the same comparator the
 * executive page ranks priorities with, so the two never disagree. */
const byStart = (a: StudioAction, b: StudioAction) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? -1 : a.end > b.end ? 1 : a.title.localeCompare(b.title);

/** Pure projection: same revision in, same contents out. The table of
 * contents lists the blocks every export renders, in document order; the
 * workstreams, evidence, competitive context and measurement plan derive
 * only from the revision's own declared fields. */
export function reportContents(locale: "fr" | "en", findings: StudioSection[], actionPlan: StudioAction[]): ReportContents {
 const fr = locale === "fr", L = (a: string, b: string) => fr ? a : b;
 const entries: ContentEntry[] = [
  { id: "executive", kind: "executive", label: L("Synthèse exécutive", "Executive summary") },
  { id: "summary", kind: "summary", label: L("Synthèse déclarée", "Declared summary") },
  ...findings.map(section => ({ id: "findings." + section.module, kind: "findings" as const, label: MODULE_LABELS[section.module][fr ? 0 : 1], module: section.module })),
  { id: "workstreams", kind: "workstreams", label: L("Plan d’action : chantiers groupés", "Action plan: grouped workstreams") },
  { id: "gantt", kind: "gantt", label: L("Gantt des canaux", "Channel Gantt") },
  { id: "measurement", kind: "measurement", label: L("Plan de mesure et propriétaires", "Measurement plan and owners") },
  { id: "evidence", kind: "evidence", label: L("Preuves et captures", "Evidence and screenshots") },
  { id: "competitive", kind: "competitive", label: L("Contexte concurrentiel", "Competitive context") },
 ];
 const sorted = [...actionPlan].sort(byStart);
 // Workstreams: declared actions grouped by channel, groups ordered by
 // first start; owners stay unique in first-appearance order.
 const groups = new Map<string, WorkstreamGroup>();
 for (const action of sorted) {
  const group = groups.get(action.channel) ?? { channel: action.channel, owners: [], firstStart: action.start, lastEnd: action.end, actions: [] };
  group.actions.push(action);
  if (!group.owners.includes(action.owner)) group.owners.push(action.owner);
  if (action.start < group.firstStart) group.firstStart = action.start;
  if (action.end > group.lastEnd) group.lastEnd = action.end;
  groups.set(action.channel, group);
 }
 const workstreams = [...groups.values()];
 // Evidence: the retained audit reference pins each technical finding; a
 // section without one carries its declared observations only, explicitly.
 const evidenceEntries: EvidenceEntry[] = [];
 for (const section of findings) {
  const ref = section.auditRef;
  if (ref) evidenceEntries.push({
   module: section.module, status: "audit-referenced", audit: { id: ref.id, start: ref.start, method: ref.method },
   note: L("Audit statique retenu, épinglé dans cette révision : aucune preuve n'est recalculée.", "Retained static audit, pinned in this revision: no evidence is recomputed."),
  });
  else evidenceEntries.push({
   module: section.module, status: "declared-only",
   note: L("Aucune référence d'audit conservée pour ce module dans cette révision : seules les observations déclarées de la révision figurent.", "No retained audit reference for this module in this revision: only the revision's declared observations appear."),
  });
 }
 const evidence = {
  modelVersion: CONTENTS_MODEL_VERSION, entries: evidenceEntries,
  screenshotNote: L("Aucune capture d'écran n'est fabriquée : la preuve d'un constat reste l'audit statique retenu (URL de départ, méthode, identifiant), pas une image. Une capture Playwright authentique exige un domaine vérifié et l'autorisation du propriétaire.", "No screenshot is fabricated: a finding's evidence remains the retained static audit (start URL, method, identifier), not an image. An authentic Playwright capture requires a verified domain and owner approval."),
  note: L("Chaque preuve listée est celle épinglée dans cette révision ; rien n'est recalculé et une collecte en échec n'efface pas la dernière observation valide.", "Every listed evidence item is what this revision pinned; nothing is recomputed and a failed collection does not erase the last valid observation."),
 };
 const competitive: CompetitiveContext = findings.some(f=>f.module==="competitors" && f.rows.length) ? {
  status:"observed", note:L("Voir les positions par requête et par domaine dans la section concurrentielle.","See competitor positions by query and domain in the findings."),
  unlock:L("Relancer une période comparable pour suivre les écarts.","Repeat the same scope to track changes.")
 } : {
  status: "not-measured",
  note: L("Aucun contexte concurrentiel n'est mesuré dans cette révision : aucun ensemble concurrentiel déclaré ni observation comparable n'y figure, et aucune comparaison n'est inventée.", "No competitive context is measured in this revision: no declared competitor set and no comparable observation appear, and no comparison is invented."),
  unlock: L("Déclarer un ensemble concurrentiel dans l'espace de travail et collecter des observations comparables débloquent un contexte concurrentiel réel et daté dans un futur rapport.", "Declaring a competitor set in the workspace and collecting comparable observations unlock real, dated competitive context in a future report."),
 };
 const measurement = {
  modelVersion: CONTENTS_MODEL_VERSION,
  entries: sorted.map(action => ({ channel: action.channel, title: action.title, owner: action.owner, start: action.start, end: action.end, criterion: action.criterion })),
  note: L("Le plan de mesure reprend les critères déclarés par l'auteur du rapport avec leur fenêtre et leur propriétaire ; les résultats avant/après font l'objet d'un rapprochement distinct et ne sont pas inclus dans cette révision.", "The measurement plan carries the criteria declared by the report author with their window and owner; before/after outcomes are reconciled separately and are not part of this revision."),
 };
 return {
  modelVersion: CONTENTS_MODEL_VERSION, entries, workstreams, evidence, competitive, measurement,
  note: L("Structure dérivée uniquement du snapshot canonique : aucun chantier, aucune mesure ni comparaison inventés, les inconnus restent explicites.", "Structure derived solely from the canonical snapshot: no invented workstream, measurement or comparison; unknowns stay explicit."),
 };
}
