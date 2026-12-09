/** U03.01 — Unified action registry route. One versioned action model maps the
 * stored records of Apply Mode (decision reviews of kind 'diff'), Campaign
 * Studio (scenario plan nodes, with their audit evidence provenance) and the
 * pre-approved operations ledger, plus the audit findings and coach proposals
 * the caller observed on this tenant's own reads. Read-only: this route maps
 * and links under one ID scheme; it never proposes, approves, executes or
 * stores anything. */
import type { ConsoleRoute, HandlerContext } from './util.js';
import { readDecision } from './decision-store.js';
import { decisionPrincipal } from './decision-context.js';
import * as plans from '../scenarios/service.js';
import { ActionLedger } from '../actions/ledger.js';
import { ACTION_MODEL_VERSION, dedupeActions, fromApplyDiff, fromAuditFinding, fromCampaignAction, fromCoachProposal, fromPapOperation, type UnifiedAction } from '../actions/model.js';

export interface UnifiedActionDeps { ledger?: ActionLedger; }
let defaultLedger: ActionLedger | null = null;
/** The server keeps one SQLite authority across processes; tests inject their own. */
const ledgerOf = (deps: UnifiedActionDeps): ActionLedger => {
  if (deps.ledger) return deps.ledger;
  defaultLedger ??= new ActionLedger(process.env.ACTIONS_DB_PATH || 'data/actions.sqlite3');
  return defaultLedger;
};

export function unifiedActionRoutes(deps: UnifiedActionDeps = {}): ConsoleRoute[] {
  return [
    { path: '/actions/unified', needsUrl: false, handler: async (ctx: HandlerContext) => {
      const who = decisionPrincipal(ctx);
      const actions: Array<UnifiedAction | null> = [];
      for (const review of readDecision(who.tenant.id).reviews ?? []) actions.push(fromApplyDiff(review));
      for (const plan of plans.listPlans(who.tenant.id)) for (const node of plan.nodes) actions.push(fromCampaignAction(plan, node, plan.evidence));
      for (const operation of ledgerOf(deps).list(who.tenant.id, 100)) actions.push(fromPapOperation(operation));
      // Findings and coach proposals are mapped under the same ID scheme so
      // they join the registry with the same identity; nothing is stored here.
      const url = typeof ctx.body.url === 'string' ? ctx.body.url : null;
      const findings = Array.isArray(ctx.body.findings) ? ctx.body.findings.slice(0, 200) : [];
      for (const finding of findings) actions.push(fromAuditFinding(url, finding as Record<string, unknown>));
      const coach = Array.isArray(ctx.body.coach) ? ctx.body.coach.slice(0, 50) : [];
      for (const proposal of coach) actions.push(fromCoachProposal(proposal as Record<string, unknown>));
      return { modelVersion: ACTION_MODEL_VERSION, actions: dedupeActions(actions) };
    } },
  ];
}
