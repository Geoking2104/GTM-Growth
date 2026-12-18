/** U04.02 — Executive first page. A pure, localized projection of the
 * canonical snapshot (U04.01): the status of the 42 approved GEO v2
 * controls, the top three declared priorities, technical corrections
 * grouped by control, and the missing sources with what access unlocks —
 * so an executive reader can identify the main action without specialist
 * detail. Nothing is invented: per-control GEO status stays unknown until
 * an instrument measures it (unknown is not a failure), an empty plan is
 * reported as "no main action" instead of a derived one, and every count
 * comes from the pinned revision's own rows.
 * U04.03 — the page also separates evidence coverage from compliance:
 * compliance is computed only among evidenced applicable controls, N/A is
 * excluded from every denominator, unknown never counts as a failure, and
 * a zero denominator leaves the percentage unknown — never 0 and never
 * 100 by default, so an incomplete audit can never read as full compliance. */
import { GEO_V2_CONTROLS } from "../geo/score/v2/approved-grid.js";
import { GRID_VERSION } from "../geo/score/v2/rubric.js";
import type { V2Category } from "../geo/score/v2/rubric.js";
import type { StudioAction, StudioSection } from "./studio.js";

export const EXECUTIVE_MODEL_VERSION = 2;
export const EVIDENCE_MODEL_VERSION = 1;

/** One declared action of the report plan, ranked for the executive reader. */
export interface ExecutivePriority { rank: number; title: string; channel: string; owner: string; start: string; end: string; criterion: string }

/** Technical corrections grouped by control: occurrences are evidence rows,
 * never a compliance claim; unknown counts stay separate from failures. */
export interface ExecutiveCorrectionGroup { control: string; occurrences: number; failures: number; unknowns: number; sampleUrls: string[]; action: string }

/** One findings module this revision could not observe, with what access unlocks. */
export interface ExecutiveMissingSource { module: StudioSection["module"]; missing: string; unlocks: string }

/** Raw control counts of one evidence universe (spec §6 U04.03). */
export interface EvidenceCounts { pass: number; fail: number; unknown: number; notApplicable: number }

/** Evidence coverage and compliance, kept separate. Formulas match
 * technicalCoverage (src/technical-seo/rules.ts) exactly: applicable =
 * pass + fail + unknown (N/A excluded), measured = pass + fail; coverage is
 * the evidenced share of applicable controls, compliance the pass share of
 * measured controls. A zero denominator leaves the percentage null — it is
 * the caller's job to render null as unknown, never as 0 or 100. */
export interface EvidenceStatus { measured: number; applicable: number; coveragePercent: number | null; compliancePercent: number | null }

export function evidenceStatus(counts: EvidenceCounts): EvidenceStatus {
 const measured = counts.pass + counts.fail;
 const applicable = measured + counts.unknown;
 return {
  measured, applicable,
  coveragePercent: applicable > 0 ? Math.round(100 * measured / applicable) : null,
  compliancePercent: measured > 0 ? Math.round(100 * counts.pass / measured) : null,
 };
}

/** One evidence universe of the revision, with its explicit denominators. */
export type ExecutiveEvidenceSource =
 | { id: "geo-v2-grid" | "technical-audit"; label: string; status: "computed"; pass: number; fail: number; unknown: number; notApplicable: number; applicable: number; measured: number; coveragePercent: number | null; compliancePercent: number | null; note: string }
 | { id: "technical-audit"; label: string; status: "unavailable"; note: string };

/** Evidence coverage vs compliance across the revision's control universes. */
export interface ExecutiveEvidence { modelVersion: number; sources: ExecutiveEvidenceSource[]; note: string }

/** Status of the 42 approved GEO v2 controls for this revision. */
export interface ExecutiveGeoControls {
 gridVersion: string;
 totalControls: number;
 totalPoints: number;
 /** Controls with per-control evidence in this snapshot. Studio findings
  * carry none today, so this stays 0 — never a fabricated status. */
 evidencedControls: number;
 unknownControls: number;
 categories: Array<{ id: V2Category; controls: number; points: number; evidenced: number; unknown: number }>;
 /** Historical diagnosis scores observed in the geo section — explicitly
  * not per-control GEO v2 evidence. */
 observedReadiness: Array<{ url: string; at: string; score: number | null }>;
 note: string;
 unlock: string;
}

/** The executive first page of one revision (spec §6 U04.02, U04.03). */
export interface ExecutivePage {
 modelVersion: number;
 locale: "fr" | "en";
 title: string;
 mainAction: ExecutivePriority | null;
 mainActionNote: string;
 priorities: ExecutivePriority[];
 prioritiesNote: string;
 corrections: ExecutiveCorrectionGroup[];
 correctionsNote: string;
 geoControls: ExecutiveGeoControls;
 /** U04.03 — evidence coverage and compliance, separated, with explicit
  * denominators, unknown and N/A counts. Pure projection of the same
  * revision: the GEO grid universe and the technical audit's structured
  * counts; nothing recomputed or invented. */
 evidence: ExecutiveEvidence;
 missingSources: ExecutiveMissingSource[];
 note: string;
}

/** Localized missing/unlock copy per module; index 0 is fr, 1 is en. */
const MISSING: Record<StudioSection["module"], { missing: [string, string]; unlocks: [string, string] }> = {
 keywords: { missing: ["Requêtes SEO non observées dans cette révision.", "No SEO query observations in this revision."], unlocks: ["Connecter une propriété Search Console ou Bing et sélectionner une période débloque des observations requête-page réelles.", "Connecting a Search Console or Bing property and selecting a period unlocks actual query-page observations."] },
 ranks: { missing: ["Historique des positions non observé dans cette révision.", "No rank history observed in this revision."], unlocks: ["Sélectionner une cohorte de positions importée débloque l'historique comparable.", "Selecting an imported rank cohort unlocks the comparable history."] },
 audits: { missing: ["Aucun audit technique terminé à présenter.", "No completed technical audit to present."], unlocks: ["Vérifier un domaine et exécuter une tâche Site Audit Pro débloque la progression du crawl.", "Verifying a domain and running a Site Audit Pro job unlocks crawl progress."] },
 geo: { missing: ["Aucun instantané de diagnostic GEO autorisé dans cette révision.", "No authorized GEO diagnosis snapshot in this revision."], unlocks: ["Exécuter le diagnostic GEO autorisé débloque les scores de préparation observés.", "Running the authorized GEO diagnosis unlocks observed readiness scores."] },
 social: {missing:["Aucun relevé social sur la période.","No social metrics for this period."],unlocks:["Importer les statistiques des publications.","Import post analytics."]},
 competitors: {missing:["Aucune position concurrente retenue.","No retained competitor positions."],unlocks:["Importer les positions du panel.","Import panel rankings."]},
 engines: {missing:["Aucune réponse IA enregistrée.","No retained AI answers."],unlocks:["Importer un panel de réponses datées.","Import a dated answer panel."]},
 technical: { missing: ["Aucun audit technique vérifié sélectionné pour cette révision.", "No verified technical audit selected for this revision."], unlocks: ["Sélectionner un audit technique vérifié débloque les constats par contrôle et par URL.", "Selecting a verified technical audit unlocks per-control, per-URL findings."] },
};

/** Pure projection: same revision in, same executive page out. The main
 * action is the first declared action of the plan (start order), never a
 * computed guess; grouped corrections and unknowns come from the revision's
 * own evidence rows only. */
export function executivePage(locale: "fr" | "en", findings: StudioSection[], actionPlan: StudioAction[]): ExecutivePage {
 const fr = locale === "fr", L = (a: string, b: string) => fr ? a : b;
 const ranked = [...actionPlan].sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? -1 : a.end > b.end ? 1 : a.title.localeCompare(b.title))
  .map((action, index) => ({ rank: index + 1, title: action.title, channel: action.channel, owner: action.owner, start: action.start, end: action.end, criterion: action.criterion }));
 const priorities = ranked.slice(0, 3);
 // Grouped corrections: technical rows are [url, control, status, date,
 // action]; the section's own summary row is excluded so counts stay evidence.
 const summaryLabels = new Set(["Synthèse technique", "Technical summary"]);
 const failureLabels = new Set(["Échec", "fail"]);
 const unknownLabels = new Set(["Inconnu", "unknown"]);
 const groups = new Map<string, ExecutiveCorrectionGroup>();
 for (const section of findings) {
  if (section.module !== "technical") continue;
  for (const row of section.rows) {
   const control = String(row[1] ?? "");
   if (summaryLabels.has(control)) continue;
   const status = String(row[2] ?? "");
   const group = groups.get(control) ?? { control, occurrences: 0, failures: 0, unknowns: 0, sampleUrls: [], action: String(row[4] ?? "").trim() };
   group.occurrences += 1;
   if (failureLabels.has(status)) group.failures += 1;
   else if (unknownLabels.has(status)) group.unknowns += 1;
   const url = String(row[0] ?? "");
   if (url && group.sampleUrls.length < 3 && !group.sampleUrls.includes(url)) group.sampleUrls.push(url);
   groups.set(control, group);
  }
 }
 const corrections = [...groups.values()].sort((a, b) => b.occurrences - a.occurrences || a.control.localeCompare(b.control));
 // GEO v2 registry status: the approved grid is versioned; per-control
 // evidence is not part of a studio snapshot, so every control keeps an
 // explicit unknown status — never a pass, never a failure.
 const categories = new Map<V2Category, { id: V2Category; controls: number; points: number; evidenced: number; unknown: number }>();
 for (const control of GEO_V2_CONTROLS) {
  const category = categories.get(control.category) ?? { id: control.category, controls: 0, points: 0, evidenced: 0, unknown: 0 };
  category.controls += 1;
  category.points += control.maxPoints;
  category.unknown += 1;
  categories.set(control.category, category);
 }
 const observedReadiness: ExecutiveGeoControls["observedReadiness"] = [];
 for (const section of findings) {
  if (section.module !== "geo") continue;
  for (const row of section.rows) {
   const raw = String(row[2] ?? "").trim();
   const parsed = raw === "—" || raw === "" ? null : Number(raw);
   observedReadiness.push({ url: String(row[0] ?? ""), at: String(row[1] ?? ""), score: parsed !== null && Number.isFinite(parsed) ? parsed : null });
  }
 }
 const list = [...categories.values()];
 const totalControls = list.reduce((sum, category) => sum + category.controls, 0);
 const totalPoints = list.reduce((sum, category) => sum + category.points, 0);
 const evidencedControls = list.reduce((sum, category) => sum + category.evidenced, 0);
 const unknownControls = list.reduce((sum, category) => sum + category.unknown, 0);
 const geoControls: ExecutiveGeoControls = {
  gridVersion: GRID_VERSION, totalControls, totalPoints, evidencedControls, unknownControls,
  categories: list, observedReadiness,
  note: L("Aucun contrôle de la grille GEO v2 approuvée n'est mesuré contrôle par contrôle dans ce rapport : un inconnu n'est pas un échec. Les scores listés sont des diagnostics historiques, pas des preuves par contrôle.", "No control of the approved GEO v2 grid is measured control by control in this report: unknown is not a failure. The listed scores are historical diagnoses, not per-control evidence."),
  unlock: L("Un diagnostic GEO v2 autorisé débloque le statut par contrôle ; la catégorie rendering exige en plus un rendu Playwright vérifié.", "An authorized GEO v2 diagnosis unlocks the per-control status; the rendering category additionally requires verified Playwright rendering."),
 };
 const missingSources: ExecutiveMissingSource[] = findings
  .filter(section => section.status === "unavailable")
  .map(section => ({ module: section.module, missing: MISSING[section.module].missing[fr ? 0 : 1], unlocks: MISSING[section.module].unlocks[fr ? 0 : 1] }));
 // U04.03 — evidence coverage vs compliance, one source per control universe.
 // The GEO grid universe is fully unevidenced in a studio snapshot; the
 // technical audit carries structured counts on its section (absent on
 // legacy revisions, then reported unavailable — never recomputed).
 const geoStatus = evidenceStatus({ pass: 0, fail: 0, unknown: totalControls, notApplicable: 0 });
 const sources: ExecutiveEvidenceSource[] = [{
  id: "geo-v2-grid", status: "computed", pass: 0, fail: 0, unknown: totalControls, notApplicable: 0,
  applicable: geoStatus.applicable, measured: geoStatus.measured,
  coveragePercent: geoStatus.coveragePercent, compliancePercent: geoStatus.compliancePercent,
  label: L("Contrôles GEO (grille " + GRID_VERSION + ")", "GEO controls (grid " + GRID_VERSION + ")"),
  note: L("Aucun contrôle GEO n'a de preuve par contrôle dans ce rapport : la conformité reste inconnue, jamais 100 % par défaut.", "No GEO control has per-control evidence in this report: compliance stays unknown, never 100% by default."),
 }];
 const technicalSection = findings.find(section => section.module === "technical");
 if (technicalSection) {
  const counts = technicalSection.evidence ?? null;
  if (counts) {
   const status = evidenceStatus(counts);
   const note = status.compliancePercent === null
    ? L("Aucun contrôle applicable avec preuve : la conformité reste inconnue (dénominateur nul), jamais 0 % ni 100 %.", "No evidenced applicable control: compliance stays unknown (zero denominator), never 0% or 100%.")
    : status.coveragePercent !== null && status.coveragePercent < 100
     ? L("Conformité parmi les contrôles applicables avec preuve uniquement : " + counts.unknown + " contrôle(s) applicable(s) restent sans preuve, un 100 % de conformité ne s'y étend pas.", "Compliance among evidenced applicable controls only: " + counts.unknown + " applicable control(s) remain without evidence, a 100% compliance does not extend to them.")
     : L("Tous les contrôles applicables de cet audit ont une preuve.", "Every applicable control of this audit has evidence.");
   sources.push({
    id: "technical-audit", status: "computed",
    pass: counts.pass, fail: counts.fail, unknown: counts.unknown, notApplicable: counts.notApplicable,
    applicable: status.applicable, measured: status.measured,
    coveragePercent: status.coveragePercent, compliancePercent: status.compliancePercent,
    label: L("Audit technique SEO", "Technical SEO audit"), note,
   });
  } else {
   sources.push({
    id: "technical-audit", status: "unavailable",
    label: L("Audit technique SEO", "Technical SEO audit"),
    note: L("Cette révision antérieure ne transporte pas de comptes de preuve structurés : couverture et conformité ne sont pas recalculées.", "This earlier revision carries no structured evidence counts: coverage and compliance are not recomputed."),
   });
  }
 }
 const evidence: ExecutiveEvidence = {
  modelVersion: EVIDENCE_MODEL_VERSION, sources,
  note: L("La couverture des preuves et la conformité sont séparées : la conformité ne porte que sur les contrôles applicables avec preuve, les inconnus ne sont ni réussis ni en échec, les N/A sont exclus des dénominateurs, et un dénominateur nul laisse le pourcentage inconnu.", "Evidence coverage and compliance are separate: compliance covers only evidenced applicable controls, unknowns are neither pass nor fail, N/A are excluded from the denominators, and a zero denominator leaves the percentage unknown."),
 };
 return {
  modelVersion: EXECUTIVE_MODEL_VERSION, locale,
  title: L("Synthèse exécutive", "Executive summary"),
  mainAction: ranked.length > 0 ? ranked[0] : null,
  mainActionNote: ranked.length ? "" : L("Aucune action planifiée dans cette révision : l'action principale ne peut pas être déduite des preuves seules.", "No planned action in this revision: the main action cannot be derived from evidence alone."),
  priorities,
  prioritiesNote: ranked.length ? L("Trois premières actions du plan déclaré, par date de début.", "First three declared actions of the plan, by start date.") : L("Aucune priorité déclarée dans cette révision.", "No declared priority in this revision."),
  corrections,
  correctionsNote: corrections.length ? L("Constats techniques groupés par contrôle (échecs et inconnus ; un inconnu n'est pas un échec).", "Technical findings grouped by control (failures and unknowns; unknown is not a failure).") : L("Aucun constat technique groupé dans cette révision (module non inclus ou sans preuve).", "No grouped technical finding in this revision (module not included or without evidence)."),
  geoControls, evidence, missingSources,
  note: L("Page dérivée uniquement du snapshot canonique de cette révision : aucun indicateur inventé, les inconnus restent explicites.", "Page derived solely from the canonical snapshot of this revision: no invented indicator, unknowns stay explicit."),
 };
}
