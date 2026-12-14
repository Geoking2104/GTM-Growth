/** G05.05 — Revenue analytics and attribution policy. Every total is
 * currency-aware: amounts are summed per currency and never across
 * currencies. Refunds and cancellations are explicit declared
 * adjustments, each bounded by the purchase it references — never an
 * inferred reversal. The evaluation window is explicit, the attribution
 * policy is a declared rule (not a silent default), traffic that cannot
 * be attributed is reported as unassigned instead of guessed, and any
 * truncation (a window starting before the stored history, an
 * adjustment whose purchase is gone or out of the window) is shown.
 * No GA4 join is performed here: a join happens only when implemented
 * and proven, and nothing is fetched, sent or published from this
 * module. */
import type { JourneyEvent, JourneyEventSource } from './journey-events.js';

export const JOURNEY_REVENUE_VERSION = 1;
export const JOURNEY_REVENUE_POLICIES_KEPT = 20;
export const JOURNEY_REVENUE_ADJUSTMENTS_KEPT = 2000;
export const JOURNEY_REVENUE_NOTE_MAX = 500;
export const REVENUE_ADJUSTMENT_NOTE_MAX = 500;
export const REVENUE_AMOUNT_MAX = 1_000_000_000_000;
/** Versioned schema note carried by every route. */
export const JOURNEY_REVENUE_NOTE = "Une analytique de revenus versionnée (journey-revenue-v1) : les totaux sont sensibles à la devise et jamais sommés entre devises, les remboursements et annulations sont des ajustements explicites bornés par leur achat, la fenêtre de dates est explicite, la politique d'attribution est déclarée, le trafic non attribué et la troncature éventuelle sont toujours affichés, et aucune jointure GA4 n'est effectuée ici faute d'implémentation prouvée.";

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const bounded = (value: unknown, max: number): string => text(value).slice(0, max);
const shortId = (value: unknown, label: string, max = 80): string => {
  const id = text(value);
  if (!new RegExp(`^[a-zA-Z0-9_-]{1,${max}}$`).test(id)) throw new Error(`${label} (${max} caractères au maximum).`);
  return id;
};
const timestamp = (at: string): string => {
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at)) || new Date(at).toISOString() !== at) throw new Error('Horodatage ISO (UTC) requis.');
  return at;
};
const principal = (value: unknown, label: string): string => {
  const actor = text(value);
  if (!actor || actor.length > 200) throw new Error(`${label} requis (200 caractères au maximum).`);
  return actor;
};
const intOf = (value: unknown, min: number, max: number, label: string): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(label);
  return parsed;
};

/** The declared attribution models: the source of the purchase event
 * itself, the first source observed for the contact key, or the last
 * source observed strictly before the purchase. No model invents a
 * source, and no model is a silent default. */
export const ATTRIBUTION_MODELS = ['purchase-source', 'contact-first-source', 'contact-last-source'] as const;
export type AttributionModel = typeof ATTRIBUTION_MODELS[number];

export interface RevenuePolicy {
  id: string;
  label: string;
  model: AttributionModel;
  note: string;
  declaredBy: string;
  declaredAt: string;
}

export interface RevenuePolicyInput {
  id?: unknown;
  label?: unknown;
  model?: unknown;
  note?: unknown;
}

export function validateRevenuePolicy(input: RevenuePolicyInput, declaredBy: unknown, at: string): RevenuePolicy {
  const id = shortId(input?.id, 'Identifiant de politique requis');
  const label = text(input?.label);
  if (!label || label.length > 200) throw new Error('Libellé de politique requis (200 caractères au maximum).');
  const model = text(input?.model) as AttributionModel;
  if (!ATTRIBUTION_MODELS.includes(model)) throw new Error('Modèle d\'attribution requis (purchase-source, contact-first-source ou contact-last-source).');
  return { id, label, model, note: bounded(input?.note, JOURNEY_REVENUE_NOTE_MAX), declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at) };
}

/** A refund or a cancellation is an explicit declared adjustment over
 * one purchase event: the currency must match, a refund never exceeds
 * the purchase amount, a cancellation reprises it exactly, and the
 * sum of the adjustments of one purchase never exceeds its amount. */
export const REVENUE_ADJUSTMENT_KINDS = ['refund', 'cancellation'] as const;
export type RevenueAdjustmentKind = typeof REVENUE_ADJUSTMENT_KINDS[number];

export interface RevenueAdjustment {
  id: string;
  kind: RevenueAdjustmentKind;
  purchaseEventId: string;
  currency: string;
  minorUnits: number;
  declaredBy: string;
  declaredAt: string;
  note: string;
}

export interface RevenueAdjustmentInput {
  id?: unknown;
  kind?: unknown;
  purchaseEventId?: unknown;
  currency?: unknown;
  minorUnits?: unknown;
  note?: unknown;
}

export function validateRevenueAdjustment(input: RevenueAdjustmentInput, purchase: JourneyEvent, existing: RevenueAdjustment[], declaredBy: unknown, at: string): RevenueAdjustment {
  const id = shortId(input?.id, "Identifiant d'ajustement requis", 120);
  const kind = text(input?.kind) as RevenueAdjustmentKind;
  if (!REVENUE_ADJUSTMENT_KINDS.includes(kind)) throw new Error("Type d'ajustement requis (refund ou cancellation).");
  if (text(input?.purchaseEventId) !== purchase.id) throw new Error("Ajustement incohérent avec son achat.");
  if (purchase.kind !== 'purchase' || purchase.amount === null) throw new Error('Ajustement autorisé uniquement sur un événement purchase avec montant.');
  const currency = text(input?.currency);
  if (currency !== purchase.amount.currency) throw new Error("Devise d'ajustement incohérente avec l'achat.");
  const minorUnits = intOf(input?.minorUnits, 1, REVENUE_AMOUNT_MAX, "Montant d'ajustement requis (entier positif borné).");
  if (kind === 'refund' && minorUnits > purchase.amount.minorUnits) throw new Error('Remboursement supérieur au montant de l\'achat.');
  if (kind === 'cancellation' && minorUnits !== purchase.amount.minorUnits) throw new Error('Une annulation doit reprendre exactement le montant de l\'achat.');
  const others = existing.filter((adjustment) => adjustment.id !== id && adjustment.purchaseEventId === purchase.id);
  const alreadyDeclared = others.reduce((sum, adjustment) => sum + adjustment.minorUnits, 0);
  if (alreadyDeclared + minorUnits > purchase.amount.minorUnits) throw new Error('Le total des ajustements dépasse le montant de l\'achat.');
  return { id, kind, purchaseEventId: purchase.id, currency, minorUnits, declaredBy: principal(declaredBy, 'Déclarant'), declaredAt: timestamp(at), note: bounded(input?.note, REVENUE_ADJUSTMENT_NOTE_MAX) };
}

/** The evaluation window is explicit and never future-dated: it is
 * declared per report, never a silent default. */
export interface RevenueWindow {
  from: string;
  to: string;
}

export function validateRevenueWindow(input: unknown, at: string): RevenueWindow {
  const raw = (input ?? {}) as { from?: unknown; to?: unknown };
  const from = text(raw.from);
  const to = text(raw.to);
  if (!from || !to) throw new Error('Fenêtre de dates requise (from et to ISO UTC).');
  const fromAt = timestamp(from);
  const toAt = timestamp(to);
  if (Date.parse(fromAt) >= Date.parse(toAt)) throw new Error('Fenêtre de dates invalide (from doit précéder to).');
  if (Date.parse(toAt) > Date.parse(at) + 60_000) throw new Error('Fenêtre future refusée : la borne to ne peut pas être dans le futur.');
  return { from: fromAt, to: toAt };
}

/** Per-currency totals: gross purchases minus refunds and
 * cancellations, each counted — never summed across currencies. */
export interface CurrencyTotals {
  currency: string;
  purchases: number;
  grossMinorUnits: number;
  refunds: number;
  refundMinorUnits: number;
  cancellations: number;
  cancellationMinorUnits: number;
  netMinorUnits: number;
}

export interface SourceAttribution {
  sourceId: string;
  label: string;
  purchases: number;
  netByCurrency: Array<{ currency: string; netMinorUnits: number }>;
}

export interface RevenueReport {
  version: number;
  evaluatedAt: string;
  window: RevenueWindow;
  policy: { id: string; model: AttributionModel; label: string };
  totals: CurrencyTotals[];
  attribution: {
    model: AttributionModel;
    bySource: SourceAttribution[];
    unassigned: { purchases: number; netByCurrency: Array<{ currency: string; netMinorUnits: number }> };
  };
  coverage: {
    eventsTotal: number;
    purchasesTotal: number;
    purchasesInWindow: number;
    purchasesOutOfWindow: number;
    purchasesWithoutContactKey: number;
    adjustmentsNotApplied: number;
    windowTruncated: boolean;
    oldestEventAt: string | null;
    sources: Array<{ sourceId: string; label: string; events: number }>;
  };
  /** A GA4 join happens only when implemented and proven: here it is
   * explicitly not performed, never silently assumed. */
  ga4Join: { performed: boolean };
}

export function buildRevenueReport(policy: RevenuePolicy, sources: JourneyEventSource[], events: JourneyEvent[], adjustments: RevenueAdjustment[], window: RevenueWindow, at: string): RevenueReport {
  const purchases = events.filter((event) => event.kind === 'purchase');
  const inWindow = purchases.filter((event) => event.occurredAt >= window.from && event.occurredAt <= window.to);
  /** Only adjustments over in-window purchases are applied; every other
   * adjustment is reported as not applied, never silently dropped. */
  const adjustmentsByPurchase = new Map<string, RevenueAdjustment[]>();
  let adjustmentsNotApplied = 0;
  for (const adjustment of adjustments) {
    const purchase = inWindow.find((event) => event.id === adjustment.purchaseEventId);
    if (!purchase) { adjustmentsNotApplied += 1; continue; }
    const declared = adjustmentsByPurchase.get(purchase.id) ?? ([] as RevenueAdjustment[]);
    declared.push(adjustment);
    adjustmentsByPurchase.set(purchase.id, declared);
  }
  const netOf = (purchase: JourneyEvent): number => {
    const declared = adjustmentsByPurchase.get(purchase.id) ?? ([] as RevenueAdjustment[]);
    const refund = declared.filter((adjustment) => adjustment.kind === 'refund').reduce((sum, adjustment) => sum + adjustment.minorUnits, 0);
    const cancelled = declared.filter((adjustment) => adjustment.kind === 'cancellation').reduce((sum, adjustment) => sum + adjustment.minorUnits, 0);
    return (purchase.amount?.minorUnits ?? 0) - refund - cancelled;
  };
  const totalsByCurrency = new Map<string, CurrencyTotals>();
  const totalsOf = (currency: string): CurrencyTotals => {
    const entry = totalsByCurrency.get(currency) ?? { currency, purchases: 0, grossMinorUnits: 0, refunds: 0, refundMinorUnits: 0, cancellations: 0, cancellationMinorUnits: 0, netMinorUnits: 0 };
    totalsByCurrency.set(currency, entry);
    return entry;
  };
  for (const purchase of inWindow) {
    const amount = purchase.amount;
    if (!amount) continue;
    const entry = totalsOf(amount.currency);
    entry.purchases += 1;
    entry.grossMinorUnits += amount.minorUnits;
    for (const adjustment of adjustmentsByPurchase.get(purchase.id) ?? ([] as RevenueAdjustment[])) {
      if (adjustment.kind === 'refund') { entry.refunds += 1; entry.refundMinorUnits += adjustment.minorUnits; }
      else { entry.cancellations += 1; entry.cancellationMinorUnits += adjustment.minorUnits; }
    }
    entry.netMinorUnits = entry.grossMinorUnits - entry.refundMinorUnits - entry.cancellationMinorUnits;
  }
  const totals = [...totalsByCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
  /** Attribution follows the declared model exactly; a purchase that
   * cannot be attributed is unassigned traffic, reported, never guessed. */
  const sortedEvents = events.slice().sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
  const attributed = new Map<string, JourneyEvent[]>();
  const unassigned: JourneyEvent[] = [];
  for (const purchase of inWindow) {
    let sourceId: string | null = null;
    if (policy.model === 'purchase-source') sourceId = purchase.sourceId;
    else if (purchase.contactKey !== null) {
      const own = sortedEvents.filter((event) => event.contactKey === purchase.contactKey);
      if (policy.model === 'contact-first-source' && own.length > 0) sourceId = own[0].sourceId;
      if (policy.model === 'contact-last-source') {
        const before = own.filter((event) => event.occurredAt < purchase.occurredAt || (event.occurredAt === purchase.occurredAt && event.id < purchase.id));
        if (before.length > 0) sourceId = before[before.length - 1].sourceId;
      }
    }
    if (sourceId === null) unassigned.push(purchase);
    else {
      const list = attributed.get(sourceId) ?? ([] as JourneyEvent[]);
      list.push(purchase);
      attributed.set(sourceId, list);
    }
  }
  const labelById = new Map(sources.map((source) => [source.id, source.label]));
  const netByCurrencyOf = (list: JourneyEvent[]): Array<{ currency: string; netMinorUnits: number }> => {
    const byCurrency = new Map<string, number>();
    for (const purchase of list) {
      const currency = purchase.amount?.currency;
      if (!currency) continue;
      byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + netOf(purchase));
    }
    return [...byCurrency.entries()].map(([currency, netMinorUnits]) => ({ currency, netMinorUnits })).sort((a, b) => a.currency.localeCompare(b.currency));
  };
  const bySource = [...attributed.entries()]
    .map(([sourceId, list]) => ({ sourceId, label: labelById.get(sourceId) ?? sourceId, purchases: list.length, netByCurrency: netByCurrencyOf(list) }))
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId));
  const eventsBySource = new Map<string, number>();
  for (const event of events) eventsBySource.set(event.sourceId, (eventsBySource.get(event.sourceId) ?? 0) + 1);
  const oldestEventAt = sortedEvents.length > 0 ? sortedEvents[0].occurredAt : null;
  return {
    version: JOURNEY_REVENUE_VERSION,
    evaluatedAt: timestamp(at),
    window,
    policy: { id: policy.id, model: policy.model, label: policy.label },
    totals,
    attribution: { model: policy.model, bySource, unassigned: { purchases: unassigned.length, netByCurrency: netByCurrencyOf(unassigned) } },
    coverage: {
      eventsTotal: events.length,
      purchasesTotal: purchases.length,
      purchasesInWindow: inWindow.length,
      purchasesOutOfWindow: purchases.length - inWindow.length,
      purchasesWithoutContactKey: inWindow.filter((event) => event.contactKey === null).length,
      adjustmentsNotApplied,
      /** The stored history starts after the window start: the window
       * may be truncated by retention, and that is shown. */
      windowTruncated: oldestEventAt !== null && oldestEventAt > window.from,
      oldestEventAt,
      sources: [...eventsBySource.entries()].map(([sourceId, count]) => ({ sourceId, label: labelById.get(sourceId) ?? sourceId, events: count })).sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    },
    ga4Join: { performed: false },
  };
}
