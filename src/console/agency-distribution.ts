/**
 * C02.01 — Agency-led distribution helpers for the portfolio view.
 *
 * Project templates are stored per tenant (never shared across tenants) and
 * versioned on every save. The approval history is a read-only projection of
 * the tenant's own reviews and decision audit log. Every route runs behind the
 * console tenancy middleware, and decisionPrincipal requires an explicit
 * membership of the selected tenant, so a platform admin cannot enumerate
 * other tenants' templates through this surface.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { decisionPrincipal } from "./decision-context.js";
import { changeDecision, logDecision, readDecision } from "./decision-store.js";
import type { ConsoleRoute, HandlerContext } from "./util.js";

export interface AgencyProjectTemplate {
  id: string;
  revision: number;
  name: string;
  kind: "audit" | "content" | "local" | "reporting" | "onboarding";
  language: "fr" | "en";
  description: string;
  steps: string[];
  updatedAt: string;
  updatedBy: string;
}

const KINDS = ["audit", "content", "local", "reporting", "onboarding"] as const;
const text = (max: number) => z.string().trim().min(1).max(max).refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(v), "invalid characters");
const templateInput = z.object({
  id: z.string().uuid().optional(),
  revision: z.number().int().nonnegative(),
  name: text(120),
  kind: z.enum(KINDS),
  language: z.enum(["fr", "en"]),
  description: z.string().trim().max(1000).refine((v) => !/[<>]/.test(v), "invalid characters").default(""),
  steps: z.array(text(200)).max(20).default([]),
}).strict();

export function listAgencyTemplates(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx);
  z.object({}).strict().parse(ctx.body ?? {});
  const s = readDecision(who.tenant.id);
  return { editable: who.admin, templates: [...(s.agencyTemplates ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
}

export function saveAgencyTemplate(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx, true);
  const input = templateInput.parse(ctx.body);
  return changeDecision(who.tenant.id, (s) => {
    const list = s.agencyTemplates ?? [];
    const existing = input.id ? list.find((t) => t.id === input.id) : undefined;
    if (input.id && !existing) throw Object.assign(new Error("AGENCY_TEMPLATE_NOT_FOUND"), { status: 404 });
    if ((existing && existing.revision !== input.revision) || (!input.id && input.revision !== 0)) throw Object.assign(new Error("DECISION_CHANGED"), { status: 409 });
    if (!existing && list.length >= 50) throw Object.assign(new Error("AGENCY_TEMPLATE_CAPACITY"), { status: 409 });
    const t: AgencyProjectTemplate = { id: existing?.id ?? randomUUID(), revision: input.revision + 1, name: input.name, kind: input.kind, language: input.language, description: input.description, steps: input.steps, updatedAt: new Date().toISOString(), updatedBy: who.actor };
    s.agencyTemplates = [...list.filter((v) => v.id !== t.id), t];
    logDecision(s, who.actor, "agency-template-saved", t.id);
    return { template: t };
  });
}

export function deleteAgencyTemplate(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx, true);
  const input = z.object({ id: z.string().uuid(), revision: z.number().int().positive() }).strict().parse(ctx.body);
  return changeDecision(who.tenant.id, (s) => {
    const existing = (s.agencyTemplates ?? []).find((t) => t.id === input.id);
    if (!existing) throw Object.assign(new Error("AGENCY_TEMPLATE_NOT_FOUND"), { status: 404 });
    if (existing.revision !== input.revision) throw Object.assign(new Error("DECISION_CHANGED"), { status: 409 });
    s.agencyTemplates = (s.agencyTemplates ?? []).filter((t) => t.id !== input.id);
    logDecision(s, who.actor, "agency-template-deleted", input.id);
    return { deleted: input.id };
  });
}

export function agencyApprovalHistory(ctx: HandlerContext) {
  const who = decisionPrincipal(ctx);
  const input = z.object({ limit: z.number().int().min(1).max(100).optional() }).strict().parse(ctx.body ?? {});
  const s = readDecision(who.tenant.id);
  const reviews = (s.reviews ?? []).map((r) => ({
    id: r.id, kind: r.kind, title: r.title, status: r.status, proposedBy: r.author, proposedAt: r.createdAt,
    decidedBy: r.approval?.actor ?? null, decidedAt: r.approval?.at ?? null, comment: r.approval?.comment ?? null,
    executedAt: r.dispatchedAt ?? null,
  })).sort((a, b) => (b.decidedAt ?? b.proposedAt).localeCompare(a.decidedAt ?? a.proposedAt));
  const collaboration = (s.auditLog ?? []).filter((e) => /^(agency-|studio-|report-)/.test(e.action)).slice(-50).reverse()
    .map((e) => ({ at: e.at, actor: e.actor, action: e.action, target: e.target }));
  return { reviews: reviews.slice(0, input.limit ?? 50), total: reviews.length, collaboration };
}

export const agencyDistributionRoutes: ConsoleRoute[] = [
  { path: "/decision/agency/templates/list", needsUrl: false, handler: async (ctx) => listAgencyTemplates(ctx) },
  { path: "/decision/agency/templates/save", needsUrl: false, handler: async (ctx) => saveAgencyTemplate(ctx) },
  { path: "/decision/agency/templates/delete", needsUrl: false, handler: async (ctx) => deleteAgencyTemplate(ctx) },
  { path: "/decision/agency/approvals/history", needsUrl: false, handler: async (ctx) => agencyApprovalHistory(ctx) },
];
