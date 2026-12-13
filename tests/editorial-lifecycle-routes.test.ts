import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { editorialLifecycleRoutes } from "../src/console/editorial-lifecycle-routes.js";
import { countItems } from "../src/console/editorial-lifecycle-store.js";
import { upsertBriefDraft, saveBrief } from "../src/console/answer-accuracy-store.js";
import { validateBriefDraft } from "../src/console/answer-accuracy.js";
import { upsertPublication } from "../src/console/crawler-impact-store.js";
import { validatePublicationEvent } from "../src/console/crawler-impact.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "editorial-lifecycle-"));
/** Fresh ops store per test: the lifecycle, brief and publication tables all
 * live in the shared operations sqlite store. */
const useStores = () => {
  const root = dir();
  process.env.OPS_STORE_PATH = root;
};
afterEach(() => {
  closeOpsStores();
  delete process.env.OPS_STORE_PATH;
  vi.unstubAllEnvs();
});

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = () => editorialLifecycleRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const NOW = "2026-12-13T10:00:00Z";
const draftOf = (id: string) => ({ ...validateBriefDraft({ id, brand: "Acme CRM", type: "unrepresented-fact", factIds: ["soc2-certified"] }, NOW), claims: [], facts: [] });

type Item = { id: string; stage: string; briefId: string | null; publicationId: string | null; action: string; owner: string; stageHistory: Array<{ stage: string; at: string }> };
type Summary = { summary: { lifecycleVersion: string; items: number; stages: Array<{ stage: string; count: number }> }; note: string };

describe("editorial lifecycle routes (G04.01)", () => {
  it("guards writes with adminOnly, the tenant scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/editorial-lifecycle/item-save", "/editorial-lifecycle/item-transition", "/editorial-lifecycle/item-delete"]) {
      expect(map.get(route)?.adminOnly).toBe(true);
    }
    for (const route of ["/editorial-lifecycle/item-list", "/editorial-lifecycle/summary"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy();
    }
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/editorial-lifecycle/item-list")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    const valid = { id: "soc2-page", brand: "Acme CRM", stage: "gap", factIds: ["soc2-certified"], targetUrl: "https://acme.fr/conformite", action: "Créer la page conformité.", owner: "Camille" };
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, id: "Bad Slug" } }))).rejects.toThrow(/slug/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, stage: "idea" } }))).rejects.toThrow(/Stade requis/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, factIds: [] } }))).rejects.toThrow(/au moins un fait produit confirmé/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, targetUrl: "ftp://acme.fr/a" } }))).rejects.toThrow(/URL cible/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, action: "  " } }))).rejects.toThrow(/Action explicite/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, owner: "" } }))).rejects.toThrow(/Propriétaire déclaré/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...valid, stage: "publication" } }))).rejects.toThrow(/publication déclarée requise/); // stage requirements are explicit refusals
    await expect(map.get("/editorial-lifecycle/item-transition")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'item/);
    await expect(map.get("/editorial-lifecycle/item-transition")!.handler(ctx({ body: { id: "missing" } }))).rejects.toThrow(/Item introuvable/);
    await expect(map.get("/editorial-lifecycle/item-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant d'item/);
  });

  it("anchors stage links on live evidence only: an approved brief, a declared publication", async () => {
    useStores();
    const map = routeMap();
    upsertBriefDraft("acme", draftOf("brief-soc2"));
    saveBrief("acme", { ...draftOf("brief-soc2"), status: "approved", decidedAt: NOW });
    upsertBriefDraft("acme", draftOf("brief-draft"));
    upsertPublication("acme", validatePublicationEvent({ id: "pub-conformite", brand: "Acme CRM", targetUrl: "https://acme.fr/conformite", publishedAt: "2026-12-01T10:00:00Z" }));
    const body = { id: "soc2-page", brand: "Acme CRM", stage: "brief", factIds: ["soc2-certified"], targetUrl: "https://acme.fr/conformite", action: "Rédiger la page conformité.", owner: "Camille" };
    const saved = await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, briefId: "brief-soc2" } })) as { item: Item; note: string };
    expect(saved.item).toMatchObject({ id: "soc2-page", stage: "brief", briefId: "brief-soc2" });
    expect(saved.note).toContain("editorial-lifecycle-v1");
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, id: "item-bad", briefId: "unknown-brief" } }))).rejects.toThrow(/Brief approuvé requis/);
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, id: "item-bad", briefId: "brief-draft" } }))).rejects.toThrow(/Brief approuvé requis/); // a draft brief never anchors a stage
    const pubBody = { id: "pub-item", brand: "Acme CRM", stage: "publication", factIds: ["soc2-certified"], targetUrl: "https://acme.fr/conformite", action: "Publier la page conformité.", owner: "Camille", publicationId: "unknown-pub" };
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: pubBody }))).rejects.toThrow(/Publication déclarée introuvable/);
    const published = await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...pubBody, id: "pub-ok", publicationId: "pub-conformite" } })) as { item: Item };
    expect(published.item).toMatchObject({ stage: "publication", publicationId: "pub-conformite" });
  });

  it("carries an item through the lifecycle one adjacent stage at a time, with an explicit audit trail", async () => {
    useStores();
    const map = routeMap();
    upsertBriefDraft("acme", draftOf("brief-soc2"));
    saveBrief("acme", { ...draftOf("brief-soc2"), status: "approved", decidedAt: NOW });
    upsertPublication("acme", validatePublicationEvent({ id: "pub-conformite", brand: "Acme CRM", targetUrl: "https://acme.fr/conformite", publishedAt: "2026-12-01T10:00:00Z" }));
    const body = { id: "soc2-page", brand: "Acme CRM", stage: "gap", factIds: ["soc2-certified"], targetUrl: "https://acme.fr/conformite", action: "Créer la page conformité.", owner: "Camille" };
    const created = await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body })) as { item: Item };
    expect(created.item.stageHistory).toHaveLength(1);

    const transition = (toStage: string) => map.get("/editorial-lifecycle/item-transition")!.handler(ctx({ body: { id: "soc2-page", toStage } }));
    await expect(transition("brief")).rejects.toThrow(/brief approuvé requis/); // the stage states its requirement explicitly
    const corrected = await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, briefId: "brief-soc2" } })) as { item: Item };
    expect(corrected.item.stageHistory).toHaveLength(1); // a correction in place keeps the audit trail intact
    const brief = await transition("brief") as { item: Item };
    expect(brief.item.stageHistory.map((entry) => entry.stage)).toEqual(["gap", "brief"]);

    await transition("draft");
    await transition("review");
    await expect(transition("publication")).rejects.toThrow(/publication déclarée requise/);
    await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, stage: "review", briefId: "brief-soc2", publicationId: "pub-conformite" } }));
    const publication = await transition("publication") as { item: Item };
    expect(publication.item.publicationId).toBe("pub-conformite");
    await transition("verification");
    const refreshed = await transition("refresh") as { item: Item };
    expect(refreshed.item.stageHistory).toHaveLength(7);
    const rerun = await transition("refresh") as { item: Item }; // a refresh may re-run in place
    expect(rerun.item.stageHistory).toHaveLength(8);

    await expect(transition("brief")).rejects.toThrow(/Transition invalide/); // never a step back
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, stage: "draft", briefId: "brief-soc2" } }))).rejects.toThrow(/item-transition/); // a stage moves only by a transition, never silently

    const second = await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { ...body, id: "pricing-page", factIds: ["pricing-free-plan"], action: "Corriger la page tarifs." } })) as { item: Item };
    expect(second.item.stage).toBe("gap");
    const step = (id: string, toStage: string) => map.get("/editorial-lifecycle/item-transition")!.handler(ctx({ body: { id, toStage } }));
    await expect(step("pricing-page", "draft")).rejects.toThrow(/Transition invalide/); // never a skip
    await expect(step("pricing-page", "gap")).rejects.toThrow(/Déjà au stade/); // never a standstill
  });

  it("lists, summarizes and deletes inventory items idempotently", async () => {
    useStores();
    const map = routeMap();
    await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { id: "soc2-page", brand: "Acme CRM", stage: "gap", factIds: ["soc2-certified"], targetUrl: "https://acme.fr/conformite", action: "Créer la page conformité.", owner: "Camille" } }));
    await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { id: "pricing-page", brand: "Beta CRM", stage: "gap", factIds: ["pricing-free-plan"], targetUrl: "https://acme.fr/pricing", action: "Corriger la page tarifs.", owner: "Nour" } }));
    expect(countItems("acme")).toBe(2);
    const listed = await map.get("/editorial-lifecycle/item-list")!.handler(ctx()) as { items: Item[]; note: string };
    expect(listed.items).toHaveLength(2);
    expect(listed.note).toContain("jamais un stade silencieux");
    const byStage = await map.get("/editorial-lifecycle/item-list")!.handler(ctx({ body: { stage: "gap" } })) as { items: Item[] };
    expect(byStage.items).toHaveLength(2);
    await expect(map.get("/editorial-lifecycle/item-transition")!.handler(ctx({ body: { id: "soc2-page", toStage: "brief" } }))).rejects.toThrow(); // gap → brief refused without an approved brief
    const byBrand = await map.get("/editorial-lifecycle/item-list")!.handler(ctx({ body: { brand: "Beta CRM" } })) as { items: Item[] };
    expect(byBrand.items.map((item) => item.id)).toEqual(["pricing-page"]);
    const summary = await map.get("/editorial-lifecycle/summary")!.handler(ctx()) as Summary;
    expect(summary.summary).toMatchObject({ lifecycleVersion: "editorial-lifecycle-v1", items: 2 });
    expect(summary.summary.stages.find((entry) => entry.stage === "gap")).toEqual({ stage: "gap", count: 2 });
    expect(summary.summary.stages.map((entry) => entry.stage)).toEqual(["gap", "brief", "draft", "review", "publication", "verification", "refresh"]); // the explicit stage order
    const removed = await map.get("/editorial-lifecycle/item-delete")!.handler(ctx({ body: { id: "pricing-page" } })) as { deleted: boolean };
    expect(removed.deleted).toBe(true);
    expect(await map.get("/editorial-lifecycle/item-delete")!.handler(ctx({ body: { id: "pricing-page" } }))).toMatchObject({ deleted: false });
    expect(countItems("acme")).toBe(1);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    upsertBriefDraft("acme", draftOf("brief-soc2"));
    saveBrief("acme", { ...draftOf("brief-soc2"), status: "approved", decidedAt: NOW });
    await map.get("/editorial-lifecycle/item-save")!.handler(ctx({ body: { id: "soc2-page", brand: "Acme CRM", stage: "brief", factIds: ["soc2-certified"], targetUrl: "https://acme.fr/conformite", action: "Rédiger la page conformité.", owner: "Camille", briefId: "brief-soc2" } }));
    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const listed = await map.get("/editorial-lifecycle/item-list")!.handler(other) as { items: Item[] };
    expect(listed.items).toHaveLength(0);
    const summary = await map.get("/editorial-lifecycle/summary")!.handler(other) as Summary;
    expect(summary.summary.items).toBe(0);
    await expect(map.get("/editorial-lifecycle/item-transition")!.handler(ctx({ ...other, body: { id: "soc2-page", toStage: "draft" } }))).rejects.toThrow(/Item introuvable/); // no item leaks across tenants
    await expect(map.get("/editorial-lifecycle/item-save")!.handler(ctx({ ...other, body: { id: "stolen-page", brand: "Acme CRM", stage: "brief", factIds: ["soc2-certified"], targetUrl: "https://blogilvista.fr/a", action: "Rédiger la page.", owner: "Nour", briefId: "brief-soc2" } }))).rejects.toThrow(/Brief approuvé requis/); // a brief never anchors another tenant's item
    expect(await map.get("/editorial-lifecycle/item-delete")!.handler(ctx({ ...other, body: { id: "soc2-page" } }))).toMatchObject({ deleted: false });
    expect(countItems("blogilvista")).toBe(0);
    expect(countItems("acme")).toBe(1);
  });
});
