import { describe, expect, it } from "vitest";
import {
  JOURNEY_ADAPTERS,
  JOURNEY_ADAPTERS_KEPT_CONNECTIONS,
  JOURNEY_ADAPTERS_KEPT_QUALIFICATIONS,
  JOURNEY_ADAPTERS_KEPT_RUNS,
  JOURNEY_ADAPTERS_NOTE,
  JOURNEY_ADAPTER_IDS,
  JOURNEY_ADAPTER_VERSION,
  JOURNEY_ADAPTER_QUALIFICATION_STATUSES,
  latestJourneyAdapterQualification,
  mapJourneyAdapterPage,
  mapJourneyAdapterRecord,
  nextJourneyAdapterCursor,
  planJourneyAdapterRun,
  validateJourneyAdapterConnection,
  validateJourneyAdapterQualification,
  journeyAdapterOf,
} from "../src/console/journey-adapters.js";
import {
  validateJourneyEventSource,
  type JourneyEventSource,
} from "../src/console/journey-events.js";

const NOW = "2026-12-14T14:00:00.000Z";
const sourceInput = (extra: Record<string, unknown> = {}) => ({ id: "src-shop-1", channel: "ecommerce", label: "Boutique (parcours)", note: "Commandes de la boutique.", ...extra });
const qualificationInput = (extra: Record<string, unknown> = {}) => ({
  id: "qual-shop-1", adapterId: "shopify", status: "qualified",
  evidence: "Bac à sable autorisé Shopify n°42, piloté avec consentement écrit du 2026-12-10.", ...extra,
});
const connectionInput = (extra: Record<string, unknown> = {}) => ({
  id: "conn-shop-1", adapterId: "shopify", sourceId: "src-shop-1",
  credentialRef: "vault://shopify/prod", note: "Référence opérateur, jamais le secret.", ...extra,
});
const recordInput = (extra: Record<string, unknown> = {}) => ({
  externalId: "order-1024", type: "order", contactKey: "customer-42",
  occurredAt: "2026-12-10T11:05:00.000Z", consentRef: "consent-shop-1024",
  amount: { currency: "EUR", minorUnits: 4900 }, detail: "Commande n°1024 confirmée et payée.", ...extra,
});

const source = (): JourneyEventSource => validateJourneyEventSource(sourceInput(), "owner-1", NOW);

describe("journey adapters (G05.03)", () => {
  it("declares the five adapters with an honest, versioned read contract", () => {
    expect(Object.keys(JOURNEY_ADAPTERS)).toEqual([...JOURNEY_ADAPTER_IDS]);
    expect(JOURNEY_ADAPTER_IDS).toEqual(["shopify", "prestashop", "woocommerce", "hubspot", "pipedrive"]);
    for (const id of JOURNEY_ADAPTER_IDS) {
      const declared = JOURNEY_ADAPTERS[id];
      expect(declared.id).toBe(id);
      expect(["commerce", "crm"]).toContain(declared.kind);
      expect(["cursor", "page"]).toContain(declared.pagination);
      expect(declared.pageSize).toBeGreaterThan(0);
      expect(declared.maxCallsPerRun).toBeGreaterThan(0);
      expect(declared.maxRetries).toBeGreaterThanOrEqual(0);
      expect(declared.scopes.length).toBeGreaterThan(0);
      expect(declared.operations.length).toBeGreaterThan(0);
      expect(declared.writes).toBe("off"); // external writes stay off by default
      expect(Object.keys(declared.recordKinds).length).toBeGreaterThan(0);
    }
    expect(JOURNEY_ADAPTERS.shopify).toMatchObject({ kind: "commerce", pagination: "cursor", pageSize: 250, sourceChannel: "ecommerce" });
    expect(JOURNEY_ADAPTERS.prestashop).toMatchObject({ kind: "commerce", pagination: "page", sourceChannel: "ecommerce" });
    expect(JOURNEY_ADAPTERS.woocommerce).toMatchObject({ kind: "commerce", pagination: "page" });
    expect(JOURNEY_ADAPTERS.hubspot).toMatchObject({ kind: "crm", sourceChannel: "crm" });
    expect(JOURNEY_ADAPTERS.pipedrive).toMatchObject({ kind: "crm", sourceChannel: "crm" });
    expect(() => journeyAdapterOf("magento")).toThrow(/Adaptateur inconnu/);
    expect(JOURNEY_ADAPTERS_KEPT_QUALIFICATIONS).toBeGreaterThan(0);
    expect(JOURNEY_ADAPTERS_KEPT_CONNECTIONS).toBeGreaterThan(0);
    expect(JOURNEY_ADAPTERS_KEPT_RUNS).toBeGreaterThan(0);
  });

  it("validates a qualification fail-closed, real sandbox evidence required", () => {
    const qualified = validateJourneyAdapterQualification(qualificationInput(), "owner-1", NOW);
    expect(qualified).toMatchObject({ id: "qual-shop-1", adapterId: "shopify", status: "qualified", qualifiedBy: "owner-1", qualifiedAt: NOW });
    expect(() => validateJourneyAdapterQualification(qualificationInput({ adapterId: "magento" }), "owner-1", NOW)).toThrow(/Adaptateur inconnu/);
    expect(() => validateJourneyAdapterQualification(qualificationInput({ status: "maybe" }), "owner-1", NOW)).toThrow(/Statut de qualification requis/);
    expect(JOURNEY_ADAPTER_QUALIFICATION_STATUSES).toEqual(["pending", "qualified", "refused"]);
    expect(() => validateJourneyAdapterQualification(qualificationInput({ evidence: "" }), "owner-1", NOW)).toThrow(/Justification de qualification requise/); // qualified only by evidenced sandbox or pilot
    expect(() => validateJourneyAdapterQualification(qualificationInput(), "", NOW)).toThrow(/Qualificateur requis/);
    expect(() => validateJourneyAdapterQualification(qualificationInput(), "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
  });

  it("keeps the latest qualification deterministic, pending is never qualified", () => {
    const first = validateJourneyAdapterQualification(qualificationInput({ id: "qual-a", status: "pending", evidence: "Bac à sable autorisé demandé au partenaire le 2026-12-09." }), "owner-1", "2026-12-12T09:00:00.000Z");
    const second = validateJourneyAdapterQualification(qualificationInput(), "owner-1", NOW);
    const latest = latestJourneyAdapterQualification([first, second], "shopify");
    expect(latest).toMatchObject({ id: "qual-shop-1", status: "qualified" });
    expect(latestJourneyAdapterQualification([first], "shopify")).toMatchObject({ id: "qual-a", status: "pending" });
    expect(latestJourneyAdapterQualification([first, second], "prestashop")).toBeNull(); // each adapter is qualified on its own
    const build = () => JSON.stringify(latestJourneyAdapterQualification([first, second], "shopify"));
    expect(build()).toBe(build()); // deterministic
  });

  it("validates a connection fail-closed, never the secret itself", () => {
    const connection = validateJourneyAdapterConnection(connectionInput(), "owner-1", NOW);
    expect(connection).toMatchObject({ id: "conn-shop-1", adapterId: "shopify", sourceId: "src-shop-1", credentialRef: "vault://shopify/prod", authorizedBy: "owner-1", authorizedAt: NOW, revokedAt: null });
    expect(() => validateJourneyAdapterConnection(connectionInput({ adapterId: "magento" }), "owner-1", NOW)).toThrow(/Adaptateur inconnu/);
    expect(() => validateJourneyAdapterConnection(connectionInput({ sourceId: "bad id" }), "owner-1", NOW)).toThrow(/Source d'événement requise/);
    expect(() => validateJourneyAdapterConnection(connectionInput(), "", NOW)).toThrow(/Autorisateur requis/);
    expect(validateJourneyAdapterConnection(connectionInput({ credentialRef: "" }), "owner-1", NOW).credentialRef).toBeNull(); // an absent reference stays absent
    expect(JOURNEY_ADAPTERS_NOTE).toContain("journey-adapters-v1");
    expect(JOURNEY_ADAPTERS_NOTE).toContain("écritures externes sont désactivées par défaut");
    expect(JOURNEY_ADAPTERS_NOTE).toContain("aucun secret");
  });

  it("bounds every import run fail-closed: pagination, calls, retries", () => {
    const shopify = JOURNEY_ADAPTERS.shopify;
    const page = (extra: Record<string, unknown> = {}) => ({ id: "run-1", connectionId: "conn-shop-1", pages: 1, records: [recordInput()], ...extra });
    const plan = planJourneyAdapterRun(shopify, page());
    expect(plan).toEqual({ id: "run-1", connectionId: "conn-shop-1", pages: 1, calls: 1, pageCursor: null, retryCount: 0, requested: 1 });
    expect(planJourneyAdapterRun(shopify, page({ pageCursor: "order-900", retryCount: 3 })).retryCount).toBe(3);
    expect(() => planJourneyAdapterRun(shopify, page({ pages: 0 }))).toThrow(/Budget de pages requis/);
    expect(() => planJourneyAdapterRun(shopify, page({ pages: shopify.maxCallsPerRun + 1 }))).toThrow(/Budget de pages requis/); // the call budget is a refusal, never a clamp
    expect(() => planJourneyAdapterRun(shopify, page({ retryCount: shopify.maxRetries + 1 }))).toThrow(/Nombre de tentatives requis/);
    expect(() => planJourneyAdapterRun(shopify, page({ records: [] }))).toThrow(/Page\(s\) d'enregistrements requise\(s\)/);
    expect(() => planJourneyAdapterRun(shopify, page({ pages: 1, records: Array.from({ length: shopify.pageSize + 1 }, (_, i) => recordInput({ externalId: `order-${i}` })) }))).toThrow(/Page\(s\) d'enregistrements requise\(s\)/); // one page is bounded by the declared page size
    expect(() => planJourneyAdapterRun(shopify, page({ id: "bad id" }))).toThrow(/Identifiant d'import requis/);
    expect(() => planJourneyAdapterRun(shopify, page({ connectionId: "bad id" }))).toThrow(/Connexion d'import requise/);
  });

  it("maps external records lawfully into the shared journey event schema", () => {
    const shopify = JOURNEY_ADAPTERS.shopify;
    const order = mapJourneyAdapterRecord(shopify, recordInput(), source(), "owner-1", NOW);
    expect(order).toMatchObject({ id: "order-1024", sourceId: "src-shop-1", kind: "purchase", contactKey: "customer-42", occurredAt: "2026-12-10T11:05:00.000Z", consentRef: "consent-shop-1024", dedupKey: "shopify:order-1024", amount: { currency: "EUR", minorUnits: 4900 }, importedBy: "owner-1" });
    expect(() => mapJourneyAdapterRecord(shopify, recordInput({ type: "webhook" }), source(), "owner-1", NOW)).toThrow(/Type d'enregistrement inconnu/); // the mapping is explicit, never guessed
    expect(() => mapJourneyAdapterRecord(shopify, recordInput({ consentRef: "" }), source(), "owner-1", NOW)).toThrow(/Référence de consentement requise/); // the adapter never invents consent
    expect(() => mapJourneyAdapterRecord(shopify, recordInput({ type: "subscription", amount: { currency: "EUR", minorUnits: 100 } }), source(), "owner-1", NOW)).toThrow(/Montant autorisé uniquement pour un événement purchase/);
    expect(() => mapJourneyAdapterRecord(shopify, recordInput({ occurredAt: "2026-12-20T11:05:00.000Z" }), source(), "owner-1", NOW)).toThrow(/Événement futur refusé/);
    const subscription = mapJourneyAdapterRecord(shopify, recordInput({ type: "subscription", amount: undefined, detail: "Abonnement newsletter confirmé." }), source(), "owner-1", NOW);
    expect(subscription).toMatchObject({ kind: "retention", amount: null });
    expect(mapJourneyAdapterPage(shopify, [recordInput()], source(), "owner-1", NOW)).toHaveLength(1);
    expect(() => mapJourneyAdapterPage(shopify, [], source(), "owner-1", NOW)).toThrow(/Un lot d'enregistrements requis/);
  });

  it("derives the resume cursor only from provided records, deterministically", () => {
    const shopify = JOURNEY_ADAPTERS.shopify;
    const prestashop = JOURNEY_ADAPTERS.prestashop;
    const events = mapJourneyAdapterPage(shopify, [recordInput({ externalId: "order-1" }), recordInput({ externalId: "order-2" })], source(), "owner-1", NOW);
    expect(nextJourneyAdapterCursor(shopify, events)).toBe("order-2"); // a cursor adapter resumes from the last mapped external id
    expect(nextJourneyAdapterCursor(prestashop, events)).toBeNull(); // a page adapter resumes by page number, never an invented cursor
    expect(nextJourneyAdapterCursor(shopify, [])).toBeNull();
    const build = () => JSON.stringify({ adapters: JOURNEY_ADAPTERS, cursor: nextJourneyAdapterCursor(shopify, events) });
    expect(build()).toBe(build()); // the registry is deterministic
    expect(JOURNEY_ADAPTER_VERSION).toBe(1);
  });
});
