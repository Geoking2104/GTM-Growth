/**
 * Before/after comparisons between the requestor's own completed public audit
 * snapshots for the same URL. Evidence-first contract: outcomes only, never
 * earned points or scores, and only after method and scope both match.
 */
import type { FreeReadResult } from "../freeread/index.js";

export type AuditSnapshot = Pick<FreeReadResult, "geoV2" | "httpStatus" | "finalUrl" | "tables" | "report360">;

export type AuditControlOutcome = "pass" | "review" | "unknown" | "not_applicable";
export type AuditControlChange =
  | "improved" | "regressed" | "unchanged"
  | "newly_observed" | "newly_unavailable"
  | "newly_applicable" | "no_longer_applicable";

export interface AuditComparisonControl {
  controlId: string;
  title: string;
  previousOutcome: AuditControlOutcome | null;
  currentOutcome: AuditControlOutcome | null;
  change: AuditControlChange;
}

export interface AuditComparisonActions {
  resolved: string[];
  unconfirmed: string[];
  new: string[];
  unchanged: number;
}

export type AuditComparison =
  | {
      status: "compared";
      method: FreeReadResult["report360"]["method"];
      scope: "single_public_url";
      url: string;
      gridVersion: string;
      previousObservedAt: string;
      currentObservedAt: string;
      summary: {
        improved: number; regressed: number; unchanged: number;
        newlyObserved: number; newlyUnavailable: number;
        newlyApplicable: number; noLongerApplicable: number;
      };
      controls: AuditComparisonControl[];
      actions: AuditComparisonActions;
      note: string;
    }
  | { status: "not_comparable"; reason: "no_previous_snapshot" | "method_mismatch" | "grid_mismatch" | "scope_mismatch"; note: string };

/** Consult the full evidence, even for older snapshots whose recommendation list was truncated. */
export function actionOutcome(result: Pick<FreeReadResult, "tables" | "geoV2" | "httpStatus">, action: FreeReadResult["report360"]["actions"][number]): AuditControlOutcome {
  if (result.httpStatus < 200 || result.httpStatus >= 300 || action.kind !== "observed_fix") return "unknown";
  if (action.pillar === "geo" && action.code === "geo_v2_check" && result.geoV2.status !== "failed") {
    const check = result.geoV2.controls.find(c => c.controlId === action.checkId);
    if (check?.status === "not_applicable") return "not_applicable";
    return check?.status === "measured" && check.proof ? check.outcome : "unknown";
  }
  if (action.pillar === "seo") {
    for (const table of result.tables ?? []) {
      if (!table.id.startsWith("seo.") || table.connected || table.sample) continue;
      const row = table.rows.find(r => table.id + ":" + r.label === action.proof?.id);
      if (row?.status === "pass") return "pass";
      if (row?.status === "fail" || row?.status === "warn") return "review";
    }
  }
  return "unknown";
}

const NOTE_OUTCOMES_ONLY = "Comparison of public outcomes only: earned points and private scores remain withheld.";

const outcomeOf = (result: AuditSnapshot, controlId: string): AuditControlOutcome | null =>
  result.geoV2?.controls.find(c => c.controlId === controlId)?.outcome ?? null;

const classify = (previous: AuditControlOutcome | null, current: AuditControlOutcome | null): AuditControlChange => {
  if (previous === current) return "unchanged";
  if (current === null) return previous === null || previous === "unknown" ? "unchanged" : "newly_unavailable";
  if (current === "unknown") return previous === null || previous === "unknown" ? "unchanged" : "newly_unavailable";
  if (previous === null || previous === "unknown") return current === "not_applicable" ? "unchanged" : "newly_observed";
  if (current === "not_applicable") return "no_longer_applicable";
  if (previous === "not_applicable") return "newly_applicable";
  if (previous !== "pass" && current === "pass") return "improved";
  if (previous === "pass" && current !== "pass") return "regressed";
  return "unchanged";
};

const SUMMARY_KEY = {
  improved: "improved", regressed: "regressed", unchanged: "unchanged", newly_observed: "newlyObserved",
  newly_unavailable: "newlyUnavailable", newly_applicable: "newlyApplicable", no_longer_applicable: "noLongerApplicable",
} as const;

/**
 * Compares a previous snapshot with the current one. Both results are the
 * requestor's own; the caller is responsible for never pairing results that
 * belong to different requestors. A guard response is returned whenever the
 * method, the scope, or the observed URL differs between snapshots.
 */
export function compareAuditSnapshots(previous: AuditSnapshot | null | undefined, current: AuditSnapshot | null | undefined): AuditComparison {
  if (!previous || !current) return { status: "not_comparable", reason: "no_previous_snapshot", note: "No previous completed snapshot of this URL is retained." };
  const previousReport = previous.report360, currentReport = current.report360;
  if (previousReport.method !== "geo-v2-public-evidence" || previousReport.method !== currentReport.method) return { status: "not_comparable", reason: "method_mismatch", note: "Both snapshots must use the same public GEO v2 evidence method." };
  if (previousReport.scope !== "single_public_url" || previousReport.scope !== currentReport.scope || previousReport.sourceUrl !== currentReport.sourceUrl || previous.finalUrl !== current.finalUrl)
    return { status: "not_comparable", reason: "scope_mismatch", note: "Snapshots cover different pages and are not comparable." };
  if (!previous.geoV2?.gridVersion || previous.geoV2.gridVersion !== current.geoV2?.gridVersion ||
      (previousReport.geoV2 && previousReport.geoV2.gridVersion !== previous.geoV2.gridVersion) ||
      (currentReport.geoV2 && currentReport.geoV2.gridVersion !== current.geoV2.gridVersion))
    return { status: "not_comparable", reason: "grid_mismatch", note: "The control grids differ or their versions are unavailable." };
  const summary = { improved: 0, regressed: 0, unchanged: 0, newlyObserved: 0, newlyUnavailable: 0, newlyApplicable: 0, noLongerApplicable: 0 };
  const controls: AuditComparisonControl[] = [];
  const currentIds = new Set(current.geoV2.controls.map(c => c.controlId));
  const controlIds = new Set([...previous.geoV2.controls.map(c => c.controlId), ...currentIds]);
  for (const controlId of controlIds) {
    const currentControl = current.geoV2.controls.find(c => c.controlId === controlId);
    const previousOutcome = outcomeOf(previous, controlId), currentOutcome = outcomeOf(current, controlId);
    const change = classify(previousOutcome, currentOutcome);
    summary[SUMMARY_KEY[change]] += 1;
    if (change !== "unchanged") controls.push({ controlId, title: currentControl?.title ?? previous.geoV2.controls.find(c => c.controlId === controlId)?.title ?? controlId, previousOutcome, currentOutcome, change });
  }
  const previousActionIds = new Set(previousReport.actions.map(a => a.id));
  const currentActionIds = new Set(currentReport.actions.map(a => a.id));
  const actions: AuditComparisonActions = {
    resolved: [], unconfirmed: [],
    new: currentReport.actions.filter(a => !previousActionIds.has(a.id)).map(a => a.id),
    unchanged: currentReport.actions.filter(a => previousActionIds.has(a.id)).length,
  };
  for (const action of previousReport.actions) {
    if (currentActionIds.has(action.id)) continue;
    const resolved = Date.parse(currentReport.observedAt) > Date.parse(previousReport.observedAt) && actionOutcome(previous, action) === "review" && actionOutcome(current, action) === "pass";
    (resolved ? actions.resolved : actions.unconfirmed).push(action.id);
  }
  return {
    status: "compared", method: currentReport.method, scope: currentReport.scope, url: currentReport.sourceUrl,
    gridVersion: current.geoV2.gridVersion,
    previousObservedAt: previousReport.observedAt, currentObservedAt: currentReport.observedAt,
    summary, controls, actions, note: NOTE_OUTCOMES_ONLY,
  };
}
