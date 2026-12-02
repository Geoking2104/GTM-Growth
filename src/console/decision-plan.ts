import { randomUUID } from "node:crypto";
import { z } from "zod";
import { runFreeRead } from "../freeread/index.js";
import { fetchPublicPage } from "../http/public-fetch.js";
import type { ReportAction } from "../freeread/report360.js";
import {
  actionOutcome,
  compareAuditSnapshots,
  type AuditSnapshot,
  type AuditComparison,
} from "../audit-jobs/comparison.js";
import { rankedActions } from "../../site/console/action-plan.js";
import { decisionPrincipal, ownedPage } from "./decision-context.js";
import { readDecision, changeDecision, logDecision, type DecisionState } from "./decision-store.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

interface TrackedFix {
  id: string;
  action: ReportAction;
  owner: string;
  reviewer: string;
  due: string;
  question: string;
  observedAt: string;
  grid: string;
  method: string;
  reviewId?: string;
}

export interface PagePlan {
  url: string;
  revision: string;
  snapshot: AuditSnapshot;
  fixes: TrackedFix[];
  comparison: AuditComparison;
}

function pagePlan(ctx: HandlerContext, s: DecisionState, url: string) {
  const target = ownedPage(ctx, url);
  const plan = s.pagePlans?.find((p) => p.url === target);
  if (plan) ownedPage(ctx, plan.snapshot.finalUrl);
  return plan;
}

function present(s: DecisionState, plan: PagePlan) {
  const { snapshot, fixes, revision, comparison } = plan;
  const targets = new Set([plan.url, ...fixes.map((f) => f.id), ...fixes.map((f) => f.reviewId)]);
  for (const r of s.reviews) if (r.payload.plan && targets.has(r.payload.plan.id)) targets.add(r.id);
  return {
    report: snapshot.report360,
    revision,
    comparison,
    journal: s.auditLog.filter((e) => targets.has(e.target)).slice(-100),
    fixes: fixes.map((f) => {
      const review = s.reviews.find((r) => r.id === f.reviewId);
      const comparable = f.grid === snapshot.geoV2.gridVersion && f.method === snapshot.report360.method;
      const measured = comparable ? actionOutcome(snapshot, f.action) : "unknown";
      const outcome =
        measured === "pass" && !(Date.parse(snapshot.report360.observedAt) > Date.parse(f.observedAt))
          ? "unknown"
          : measured;
      const proof =
        f.action.pillar === "geo"
          ? snapshot.geoV2.controls.find((c) => c.controlId === f.action.checkId)?.proof?.value
          : snapshot.tables.flatMap((t) => t.rows.filter((r) => t.id + ":" + r.label === f.action.proof?.id)).at(0)
              ?.value;
      return {
        ...f,
        outcome,
        proof: comparable ? proof : null,
        review: review
          ? {
              status:
                ["approved", "proposed"].includes(review.status) && Date.parse(review.expiresAt) <= Date.now()
                  ? "expired"
                  : review.status,
              approval: review.approval,
            }
          : null,
      };
    }),
  };
}

const address = z.string().trim().url().max(2048);
export async function measurePlan(ctx: HandlerContext, fetcher = fetchPublicPage) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const url = ownedPage(ctx, address.parse(ctx.body.url));
  const before = pagePlan(ctx, readDecision(tenant.id), url);
  const result = await runFreeRead({
    url,
    fetcher: async (target, options) => {
      const page = await fetcher(target, options);
      if (target === url) ownedPage(ctx, page.url || url);
      return page;
    },
  });
  const { geoV2, httpStatus, finalUrl } = result;
  ownedPage(ctx, finalUrl);
  if (httpStatus < 200 || httpStatus >= 300 || geoV2.status === "failed") throw new Error("PLAN_READ_FAILED");
  if (before && before.snapshot.finalUrl !== finalUrl) throw new Error("PLAN_PAGE_CHANGED");
  const report360 = {
    ...result.report360,
    publicDetails: undefined,
    actions: rankedActions(result.report360.actions),
  };
  const snapshot = {
    report360,
    geoV2,
    httpStatus,
    finalUrl,
    tables: result.tables.filter((t) => t.id.startsWith("seo.") && !t.connected && !t.sample),
  };
  return changeDecision(tenant.id, (s) => {
    const prior = pagePlan(ctx, s, url);
    if (prior?.revision !== before?.revision) throw new Error("PLAN_CHANGED");
    const plan = {
      url,
      snapshot,
      revision: randomUUID(),
      fixes: prior?.fixes ?? [],
      comparison: compareAuditSnapshots(prior?.snapshot, snapshot),
    };
    s.pagePlans = [...(s.pagePlans ?? []).filter((p) => p !== prior), plan];
    logDecision(s, actor, "plan-measured", url);
    return present(s, plan);
  });
}

const assignment = z
  .object({
    editId: z.string().uuid().optional(),
    url: address,
    revision: z.string().uuid(),
    actionId: z.string().max(128),
    owner: z.string().trim().min(1).max(120),
    reviewer: z.string().trim().min(1).max(120),
    due: z.string().date(),
    question: z.string().trim().max(400).default(""),
  })
  .strict();
export function addToPlan(ctx: HandlerContext) {
  const { tenant, actor } = decisionPrincipal(ctx, true);
  const input = assignment.parse(ctx.body);
  return changeDecision(tenant.id, (s) => {
    const plan = pagePlan(ctx, s, input.url);
    if (!plan || plan.revision !== input.revision) throw new Error("PLAN_CHANGED");
    const { snapshot } = plan;
    const action = snapshot.report360.actions.find((a) => a.id === input.actionId);
    if (!action || actionOutcome(snapshot, action) !== "review") throw new Error("PLAN_CHANGED");
    const existing = plan.fixes.find(
      (f) =>
        f.action.id === action.id &&
        f.grid === snapshot.geoV2.gridVersion &&
        f.method === snapshot.report360.method
    );
    const { owner, reviewer, due, question } = input;
    if (input.editId && existing?.id !== input.editId) throw new Error("PLAN_CHANGED");
    if (existing && input.editId) {
      if (owner !== existing.owner || reviewer !== existing.reviewer) {
        const old = s.reviews.find((r) => r.id === existing.reviewId);
        if (old && ["approved", "proposed"].includes(old.status)) old.expiresAt = new Date().toISOString();
        delete existing.reviewId;
      }
      Object.assign(existing, { owner, reviewer, due, question });
      plan.revision = randomUUID();
      logDecision(s, actor, "plan-updated", existing.id);
      return present(s, plan);
    }
    if (existing) {
      if (
        existing.owner !== owner ||
        existing.reviewer !== reviewer ||
        existing.due !== due ||
        existing.question !== question
      )
        throw new Error("PLAN_CHANGED");
      return present(s, plan);
    }
    const id = randomUUID();
    plan.fixes.push({
      id,
      action,
      owner,
      reviewer,
      due,
      question,
      observedAt: snapshot.report360.observedAt,
      grid: snapshot.geoV2.gridVersion,
      method: snapshot.report360.method,
    });
    logDecision(s, actor, "plan-added", id);
    return present(s, plan);
  });
}

export function robotsPlanFix(ctx: HandlerContext, s: DecisionState, id: string, target: string) {
  const plan = s.pagePlans?.find((p) => p.fixes.some((f) => f.id === id));
  const fix = plan?.fixes.find((f) => f.id === id);
  if (
    !plan ||
    !fix ||
    ownedPage(ctx, plan.snapshot.finalUrl) !== target ||
    !/^R0[125]$/.test(fix.action.checkId ?? "") ||
    fix.grid !== plan.snapshot.geoV2.gridVersion ||
    fix.method !== plan.snapshot.report360.method ||
    actionOutcome(plan.snapshot, fix.action) !== "review"
  )
    throw new Error("PLAN_CHANGED");
  ownedPage(ctx, plan.url);
  return fix;
}

export const decisionPlanRoutes: ConsoleRoute[] = [
  {
    path: "/decision/plan/read",
    needsUrl: false,
    handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const url = ownedPage(ctx, address.parse(ctx.body.url));
      const s = readDecision(tenant.id),
        plan = pagePlan(ctx, s, url);
      return plan ? present(s, plan) : { report: null };
    },
  },
  { path: "/decision/plan/measure", needsUrl: false, adminOnly: true, handler: (ctx) => measurePlan(ctx) },
  { path: "/decision/plan/add", needsUrl: false, adminOnly: true, handler: async (ctx) => addToPlan(ctx) },
];
