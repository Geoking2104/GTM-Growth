import { describe, expect, it } from "vitest";
import { journeyAdapterOf, mapJourneyAdapterRecord, type JourneyAdapter } from "../src/console/journey-adapters.js";
import { validateJourneyEventSource, type JourneyEventSource } from "../src/console/journey-events.js";
import {
  CONNECTOR_SDK_VERSION,
  checkConnectorQuota,
  connectorContractOf,
  connectorDisconnectPlan,
  connectorIdempotencyKeyOf,
  planConnectorRun,
  validateConnectorDeclaration,
  type ConnectorDeclaration,
} from "../src/console/connector-sdk.js";

const at = "2026-12-14T00:00:00.000Z";
const shopify = journeyAdapterOf("shopify");
const declarationBody = (extra: Record<string, unknown> = {}) => ({
  id: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale",
  readOperations: ["orders.list"], writeOperations: [], writes: "off",
  scopes: ["read_orders"], mapping: { order: "purchase" },
  pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 0,
  maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
  retentionDays: 730, disconnectBehavior: "purge", note: "", ...extra,
});
const declaration = (extra: Record<string, unknown> = {}, adapter: JourneyAdapter = shopify): ConnectorDeclaration =>
  validateConnectorDeclaration(declarationBody(extra), adapter, "owner-1", at);

describe("connector SDK module (G09.01)", () => {
  it("validates a connector declaration fail-closed, never a silent default", () => {
    expect(() => journeyAdapterOf("blackhole")).toThrow(/Adaptateur inconnu/);
    expect(declaration()).toMatchObject({ id: "conn-sdk-1", adapterId: "shopify", label: "Boutique principale", writes: "off", pagination: "cursor", pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 0, maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef", retentionDays: 730, disconnectBehavior: "purge", declaredBy: "owner-1", declaredAt: at });
    expect(() => declaration({ readOperations: ["inventory.list"] })).toThrow(/hors contrat de l'adaptateur/);
    expect(() => declaration({ readOperations: [] })).toThrow(/Opérations de lecture requises/);
    expect(() => declaration({ scopes: ["write_orders"] })).toThrow(/hors contrat de l'adaptateur/);
    expect(() => declaration({ mapping: { basket: "purchase" } })).toThrow(/Mappage hors contrat/);
    expect(() => declaration({ mapping: { order: "retention" } })).toThrow(/Mappage incohérent/);
    expect(() => declaration({ pageSize: 251 })).toThrow(/Taille de page requise/);
    expect(() => declaration({ maxCallsPerRun: 11 })).toThrow(/Budget d'appels par exécution requis/);
    expect(() => declaration({ maxCallsPerDay: 4 })).toThrow(/Quota d'appels par jour requis/);
    expect(() => declaration({ maxRetries: 4 })).toThrow(/Nombre de tentatives requis/);
    expect(() => declaration({ idempotencyKey: "run:sequence" })).toThrow(/schéma d'idempotence prouvé/);
    expect(() => declaration({ credentialHandling: "inline" })).toThrow(/référence opaque d'identifiant/);
    expect(() => declaration({ retentionDays: 0 })).toThrow(/Rétention requise/);
    expect(() => declaration({ disconnectBehavior: "keep" })).toThrow(/Comportement de déconnexion requis/);
    expect(() => declaration({ writes: "on" })).toThrow(/Politique d'écriture requise/);
    expect(() => declaration({ writes: "draft" })).toThrow(/draft exige au moins une opération d'écriture/);
  });

  it("narrows the adapter contract and never broadens it", () => {
    // At the adapter's exact declared bounds, a declaration is accepted.
    const widest = validateConnectorDeclaration({
      id: "conn-sdk-max", adapterId: "shopify", label: "Contrat complet",
      readOperations: ["orders.list", "customers.list"], writeOperations: [], writes: "off",
      scopes: ["read_orders", "read_customers"], mapping: { order: "purchase", subscription: "retention", checkout: "form" },
      pageSize: 250, maxCallsPerRun: 10, maxCallsPerDay: 1000, maxCostUnitsPerMonth: 100,
      maxRetries: 3, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef",
      retentionDays: 3650, disconnectBehavior: "retain", note: "",
    }, shopify, "owner-1", at);
    expect(widest.readOperations).toEqual(["orders.list", "customers.list"]);
    expect(widest.mapping).toEqual({ order: "purchase", subscription: "retention", checkout: "form" });
    // Narrowed bounds stay honest below the adapter's maxima.
    const narrowed = declaration({ pageSize: 10, maxCallsPerRun: 2, maxCallsPerDay: 30, maxRetries: 1 });
    expect(narrowed.pageSize).toBe(10);
    expect(narrowed.maxCallsPerRun).toBe(2);
    expect(narrowed.maxCallsPerDay).toBe(30);
    expect(narrowed.maxRetries).toBe(1);
  });

  it("builds the effective contract view from the declaration alone", () => {
    const contract = connectorContractOf(declaration());
    expect(contract).toMatchObject({ version: CONNECTOR_SDK_VERSION, declarationId: "conn-sdk-1", adapterId: "shopify", kind: "commerce", sourceChannel: "ecommerce", label: "Boutique principale", writes: "off", pagination: "cursor", pageSize: 50, maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 0, maxRetries: 2, idempotencyKey: "adapter:externalId", credentialHandling: "operatorRef", retentionDays: 730, disconnectBehavior: "purge" });
    expect(contract.readOperations).toEqual(["orders.list"]);
    expect(contract.scopes).toEqual(["read_orders"]);
    expect(contract.mapping).toEqual({ order: "purchase" });
    expect(contract.writeOperations).toEqual([]);
  });

  it("plans a bounded run, over-budget is a refusal never a clamp", () => {
    const plan = planConnectorRun(declaration(), { id: "run-1", pages: 3, retryCount: 1 });
    expect(plan).toEqual({ id: "run-1", declarationId: "conn-sdk-1", pages: 3, calls: 3, retryCount: 1 });
    expect(() => planConnectorRun(declaration(), { id: "run-2", pages: 6 })).toThrow(/Budget de pages requis/);
    expect(() => planConnectorRun(declaration(), { id: "run-3", pages: 1, retryCount: 3 })).toThrow(/Nombre de tentatives requis/);
  });

  it("gives explicit quota verdicts, never a silent clamp", () => {
    const narrowed = declaration({ maxCallsPerRun: 5, maxCallsPerDay: 100, maxCostUnitsPerMonth: 10 });
    const within = checkConnectorQuota(narrowed, { callsToday: 99, costUnitsThisMonth: 5 }, 2);
    expect(within).toMatchObject({ allowed: false, withinDailyCalls: false, withinMonthlyCost: true });
    expect(within.refusals[0]).toMatch(/Quota quotidien d'appels dépassé/);
    const allowed = checkConnectorQuota(narrowed, { callsToday: 98, costUnitsThisMonth: 5 }, 2);
    expect(allowed).toEqual({ allowed: true, refusals: [], withinDailyCalls: true, withinMonthlyCost: true });
    const overCost = checkConnectorQuota(narrowed, { callsToday: 10, costUnitsThisMonth: 11 }, 1);
    expect(overCost.allowed).toBe(false);
    expect(overCost.refusals[0]).toMatch(/Budget mensuel de coûts dépassé/);
    expect(() => checkConnectorQuota(narrowed, { callsToday: 10, costUnitsThisMonth: 0 }, 6)).toThrow(/Budget d'appels par exécution dépassé/);
    expect(() => checkConnectorQuota(narrowed, { callsToday: "beaucoup", costUnitsThisMonth: 0 }, 1)).toThrow(/Appels du jour requis/);
  });

  it("follows the declared disconnect behavior, and the credential reference always goes", () => {
    const purge = connectorDisconnectPlan(declaration({ disconnectBehavior: "purge" }));
    expect(purge.behavior).toBe("purge");
    expect(purge.actions).toHaveLength(3);
    expect(purge.actions[0]).toMatch(/supprimés pour de bon/);
    expect(purge.actions[1]).toMatch(/référence opaque d'identifiant est retirée/);
    const retain = connectorDisconnectPlan(declaration({ disconnectBehavior: "retain" }));
    expect(retain.behavior).toBe("retain");
    expect(retain.actions[0]).toMatch(/conservés avec leur provenance/);
    expect(retain.actions[1]).toMatch(/référence opaque d'identifiant est retirée/);
  });

  it("keeps the idempotency key exactly on the proven G05.03 scheme", () => {
    const source: JourneyEventSource = validateJourneyEventSource({ id: "src-shop-1", channel: "ecommerce", label: "Boutique" }, "owner-1", at);
    const event = mapJourneyAdapterRecord(shopify, { externalId: "ext-1", type: "order", contactKey: "contact-1", occurredAt: "2026-12-01T00:00:00.000Z", consentRef: "consent-1", amount: { currency: "EUR", minorUnits: 1200 }, detail: "Commande observée." }, source, "owner-1", at);
    expect(event.dedupKey).toBe("shopify:ext-1");
    expect(connectorIdempotencyKeyOf(declaration(), "ext-1")).toBe(event.dedupKey); // the SDK never invents another scheme
  });
});
