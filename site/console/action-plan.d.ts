import type { PlanAction, PlanChannel } from "../../src/report/gantt.js";
import type { Recommendation, GeoAuditResult } from "../../src/geo/types.js";
export function rankedActions<T extends { priority: string; points: number | null }>(actions: T[]): T[];
export function projectedScore(audit: GeoAuditResult, count: number): number;
export function proposedWindow(action: Pick<PlanAction, "priority" | "effort">): [number, number];
export function geoPlanActions(recommendations: Recommendation[]): PlanAction[];
export function smsOption(fr: boolean): PlanAction;
export const reviewers: Record<PlanChannel, Record<"fr" | "en", string>>;
