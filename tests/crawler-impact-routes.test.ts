import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ConsoleRoute, HandlerContext } from "../src/console/util.js";
import { closeOpsStores } from "../src/console/ops-store.js";
import { closeVisibilityStores, insertDataset } from "../src/console/ai-visibility-store.js";
import { normalizeImport } from "../src/console/ai-visibility.js";
import { crawlerImpactRoutes } from "../src/console/crawler-impact-routes.js";
import { countLogEntries, countPublications } from "../src/console/crawler-impact-store.js";
import { upsertBriefDraft, saveBrief } from "../src/console/answer-accuracy-store.js";
import { validateBriefDraft } from "../src/console/answer-accuracy.js";

const dir = () => mkdtempSync(path.join(tmpdir(), "crawler-impact-"));
/** Fresh stores per test: the ops store and the dataset store are separate files. */
const useStores = () => {
  const root = dir();
  process.env.OPS_STORE_PATH = root;
  process.env.AI_VISIBILITY_PATH = path.join(root, "ai-visibility");
};
afterEach(() => {
  closeOpsStores();
  closeVisibilityStores();
  delete process.env.OPS_STORE_PATH;
  delete process.env.AI_VISIBILITY_PATH;
  vi.unstubAllEnvs();
});

const ctx = (extra: Record<string, unknown> = {}) => ({
  url: "",
  body: {},
  tenancy: { tenant: { id: "acme", domains: ["acme.fr"] } },
  ...extra,
}) as unknown as HandlerContext;

const routeMap = () => crawlerImpactRoutes().reduce((map, route) => map.set(route.path, route), new Map<string, ConsoleRoute>());

const NOW = "2026-12-13T10:00:00Z";
const makeDataset = (tenant: string, answers: Array<{ answer: string; at: string }>) => {
  const dataset = normalizeImport({
    brands: [{ name: "Acme CRM", aliases: [] }, { name: "Beta CRM", aliases: [] }],
    responses: answers.map((response, i) => ({
      prompt: `Question ${i + 1} ?`,
      answer: response.answer,
      source: "Import de test",
      observedAt: response.at,
      measurement: { engine: "claude", mode: "api" },
    })),
  }, "imported");
  insertDataset(tenant, dataset);
  return dataset;
};

type Activity = { window: { from: string | null; to: string | null }; accesses: number; bots: Array<{ bot: string; accesses: number; distinctUrls: number; activeDays: number; firstAccess: string | null; lastAccess: string | null }> };
type Timeline = { impactVersion: string; datasetId: string; brand: string; windowDays: number; before: { from: string; to: string; observations: number }; after: { from: string; to: string; observations: number }; difference: { mentionRate: { value: number | null; direction: string | null } } };

const line = (bot: string, at: string, url = "https://acme.fr/pricing") => ({ bot, userAgent: `Mozilla/5.0 (compatible; ${bot}/1.0)`, url, accessedAt: at });

describe("crawler-impact routes (G03.07)", () => {
  it("guards writes with adminOnly, the tenant scope and fail-closed validation", async () => {
    useStores();
    const map = routeMap();
    for (const route of ["/crawler-impact/log-import", "/crawler-impact/publication-save", "/crawler-impact/publication-delete"]) {
      expect(map.get(route)?.adminOnly).toBe(true);
    }
    for (const route of ["/crawler-impact/activity", "/crawler-impact/publication-list", "/crawler-impact/timeline"]) {
      expect(map.get(route)?.adminOnly).toBeFalsy();
    }
    await expect(map.get("/crawler-impact/log-import")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/crawler-impact/activity")!.handler(ctx({ tenancy: { tenant: null } }))).rejects.toThrow(/tenant/);
    await expect(map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries: [] } }))).rejects.toThrow(/Entrées de journal/);
    await expect(map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries: [line("GPT Bot", NOW)] } }))).rejects.toThrow(/slug/);
    await expect(map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries: [line("gptbot", "02/12/2026")] } }))).rejects.toThrow(/ISO/);
    await expect(map.get("/crawler-impact/publication-save")!.handler(ctx({ body: { id: "pub-x", brand: "Acme CRM", targetUrl: "https://acme.fr/a", publishedAt: "01/12/2026" } }))).rejects.toThrow(/ISO/);
    await expect(map.get("/crawler-impact/timeline")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de publication/);
    await expect(map.get("/crawler-impact/timeline")!.handler(ctx({ body: { publicationId: "pub-x" } }))).rejects.toThrow(/id de jeu de données/);
    await expect(map.get("/crawler-impact/publication-delete")!.handler(ctx({ body: {} }))).rejects.toThrow(/Identifiant de publication/);
  });

  it("imports authorized log lines idempotently and aggregates activity per bot", async () => {
    useStores();
    const map = routeMap();
    const entries = [line("gptbot", "2026-12-01T04:00:00Z"), line("gptbot", "2026-12-03T04:00:00Z", "https://acme.fr/docs"), line("claudebot", "2026-12-05T06:00:00Z")];
    const first = await map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries } })) as { imported: number; deduplicated: number; kept: number; activity: Activity };
    expect(first.imported).toBe(3);
    expect(first.deduplicated).toBe(0);
    expect(first.kept).toBe(3);
    expect(first.activity.bots.map((bot) => bot.bot).sort()).toEqual(["claudebot", "gptbot"]); // verbatim identity evidence, aggregated per declared bot
    const again = await map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries } })) as { imported: number; deduplicated: number; kept: number };
    expect(again.imported).toBe(0); // re-importing the same authorized log line is idempotent
    expect(again.kept).toBe(3);
    expect(countLogEntries("acme")).toBe(3);
    const withDuplicate = await map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries: [line("gptbot", "2026-12-01T04:00:00Z"), line("gptbot", "2026-12-01T04:00:00Z"), line("gptbot", "2026-12-07T04:00:00Z")] } })) as { imported: number; deduplicated: number };
    expect(withDuplicate.imported).toBe(1);
    expect(withDuplicate.deduplicated).toBe(1);
    expect(countLogEntries("acme")).toBe(4);
    const activity = await map.get("/crawler-impact/activity")!.handler(ctx({ body: { from: "2026-12-01", to: "2026-12-31" } })) as { activity: Activity };
    expect(activity.activity.accesses).toBe(4);
    const gptbot = activity.activity.bots.find((bot) => bot.bot === "gptbot");
    expect(gptbot).toMatchObject({ accesses: 3, distinctUrls: 2, activeDays: 3 }); // an observed access, never a proof of indexing
    const narrow = await map.get("/crawler-impact/activity")!.handler(ctx({ body: { bot: "claudebot", from: "2026-12-01", to: "2026-12-31" } })) as { activity: Activity };
    expect(narrow.activity.bots).toHaveLength(1);
    expect(narrow.activity.bots[0]).toMatchObject({ bot: "claudebot", accesses: 1 });
    await expect(map.get("/crawler-impact/activity")!.handler(ctx({ body: { from: "2026-12-31", to: "2026-12-01" } }))).rejects.toThrow(/précède la fin/);
  });

  it("links a publication only to an approved brief, and lists publications per brand", async () => {
    useStores();
    const map = routeMap();
    const draft = { ...validateBriefDraft({ id: "brief-soc2", brand: "Acme CRM", type: "unrepresented-fact", factIds: ["soc2-certified"] }, NOW), claims: [], facts: [] };
    upsertBriefDraft("acme", draft);
    saveBrief("acme", { ...draft, status: "approved", decidedAt: NOW });
    upsertBriefDraft("acme", { ...validateBriefDraft({ id: "brief-draft", brand: "Acme CRM", type: "unrepresented-fact", factIds: ["soc2-certified"] }, NOW), claims: [], facts: [] });
    const body = { id: "pub-pricing", brand: "Acme CRM", briefId: "brief-soc2", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z" };
    const saved = await map.get("/crawler-impact/publication-save")!.handler(ctx({ body })) as { publication: { id: string; briefId: string | null; status: undefined }; note: string };
    expect(saved.publication).toMatchObject({ id: "pub-pricing", brand: "Acme CRM", briefId: "brief-soc2", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z" });
    expect(saved.note).toContain("jamais une revendication de causalité");
    await expect(map.get("/crawler-impact/publication-save")!.handler(ctx({ body: { ...body, id: "pub-bad", briefId: "unknown-brief" } }))).rejects.toThrow(/Brief approuvé requis/);
    await expect(map.get("/crawler-impact/publication-save")!.handler(ctx({ body: { ...body, id: "pub-bad", briefId: "brief-draft" } }))).rejects.toThrow(/Brief approuvé requis/); // a draft brief never anchors a publication
    const free = await map.get("/crawler-impact/publication-save")!.handler(ctx({ body: { id: "pub-free", brand: "Beta CRM", targetUrl: "https://acme.fr/blog", publishedAt: "2026-12-02T10:00:00Z" } })) as { publication: { briefId: string | null } };
    expect(free.publication.briefId).toBeNull();
    const listed = await map.get("/crawler-impact/publication-list")!.handler(ctx({ body: { brand: "Acme CRM" } })) as { publications: Array<{ id: string; brand: string }> };
    expect(listed.publications).toHaveLength(1);
    expect(listed.publications[0].id).toBe("pub-pricing");
    expect(countPublications("acme")).toBe(2);
  });

  it("computes the timeline from a stored publication and dataset, and refuses empty sides", async () => {
    useStores();
    const map = routeMap();
    const dataset = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", at: "2026-11-10T09:00:00Z" },
      { answer: "Beta CRM est fiable.", at: "2026-11-20T09:00:00Z" },
      { answer: "Acme CRM est excellent.", at: "2026-12-05T09:00:00Z" },
      { answer: "Acme CRM est fiable et utile.", at: "2026-12-10T09:00:00Z" },
    ]);
    await map.get("/crawler-impact/publication-save")!.handler(ctx({ body: { id: "pub-pricing", brand: "Acme CRM", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z" } }));
    const result = await map.get("/crawler-impact/timeline")!.handler(ctx({ body: { publicationId: "pub-pricing", datasetId: dataset.id } })) as { timeline: Timeline; impactVersion: string; note: string };
    expect(result.impactVersion).toBe("crawler-impact-v1");
    expect(result.note).toContain("jamais une preuve d'indexation");
    expect(result.timeline).toMatchObject({ datasetId: dataset.id, brand: "Acme CRM", windowDays: 30 });
    expect(result.timeline.before).toMatchObject({ from: "2026-11-01", to: "2026-11-30", observations: 2 });
    expect(result.timeline.after).toMatchObject({ from: "2026-12-01", to: "2026-12-30", observations: 2 });
    expect(result.timeline.difference.mentionRate).toEqual({ value: 0.5, direction: "up" }); // a measured difference, never a causal claim
    const narrow = await map.get("/crawler-impact/timeline")!.handler(ctx({ body: { publicationId: "pub-pricing", datasetId: dataset.id, windowDays: 11 } })) as { timeline: Timeline };
    expect(narrow.timeline.before).toMatchObject({ from: "2026-11-20", to: "2026-11-30" }); // equal-length, non-overlapping windows
    expect(narrow.timeline.after).toMatchObject({ from: "2026-12-01", to: "2026-12-11" });
    const onlyAfter = makeDataset("acme", [
      { answer: "Acme CRM est excellent.", at: "2026-12-10T09:00:00Z" },
      { answer: "Acme CRM est excellent.", at: "2026-12-12T09:00:00Z" },
    ]);
    await expect(map.get("/crawler-impact/timeline")!.handler(ctx({ body: { publicationId: "pub-pricing", datasetId: onlyAfter.id } }))).rejects.toThrow(/avant la publication/); // an empty side is a refusal, never an implied zero
    await expect(map.get("/crawler-impact/timeline")!.handler(ctx({ body: { publicationId: "pub-pricing", datasetId: "missing" } }))).rejects.toThrow(/introuvable/);
    const removed = await map.get("/crawler-impact/publication-delete")!.handler(ctx({ body: { id: "pub-pricing" } })) as { deleted: boolean };
    expect(removed.deleted).toBe(true);
    expect(await map.get("/crawler-impact/publication-delete")!.handler(ctx({ body: { id: "pub-pricing" } }))).toMatchObject({ deleted: false });
    await expect(map.get("/crawler-impact/timeline")!.handler(ctx({ body: { publicationId: "pub-pricing", datasetId: dataset.id } }))).rejects.toThrow(/Publication introuvable/);
  });

  it("isolates tenants completely", async () => {
    useStores();
    const map = routeMap();
    await map.get("/crawler-impact/log-import")!.handler(ctx({ body: { entries: [line("gptbot", NOW)] } }));
    await map.get("/crawler-impact/publication-save")!.handler(ctx({ body: { id: "pub-pricing", brand: "Acme CRM", targetUrl: "https://acme.fr/pricing", publishedAt: "2026-12-01T10:00:00Z" } }));
    const other = ctx({ tenancy: { tenant: { id: "blogilvista", domains: ["blogilvista.fr"] } } });
    const activity = await map.get("/crawler-impact/activity")!.handler(ctx({ ...other, body: {} })) as { activity: Activity };
    expect(activity.activity.accesses).toBe(0); // no authorized log leaks across tenants
    expect(activity.activity.bots).toHaveLength(0);
    const publications = await map.get("/crawler-impact/publication-list")!.handler(ctx({ ...other, body: {} })) as { publications: unknown[] };
    expect(publications.publications).toHaveLength(0);
    expect(countLogEntries("blogilvista")).toBe(0);
    expect(countPublications("blogilvista")).toBe(0);
  });
});
