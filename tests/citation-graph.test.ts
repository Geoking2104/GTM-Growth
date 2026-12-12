import { describe, expect, it } from "vitest";
import {
  CITATION_GRAPH_VERSION,
  GRAPH_HOSTS_MAX,
  NODE_URLS_MAX,
  brandPanelSignature,
  citationGainLoss,
  citationInventories,
  classifyHost,
  hostOf,
  reviewSource,
  type CitationDataset,
} from "../src/console/citation-graph.js";

const AT = "2026-12-10T10:00:00.000Z";

const observation = (overrides: Partial<CitationDataset["observations"][number]> & { id: string }): CitationDataset["observations"][number] => ({
  prompt: "Quel CRM choisir ?",
  answer: "Acme est un CRM fiable.",
  citations: [],
  citationSpans: [],
  observedAt: "2026-12-10T09:00:00.000Z",
  measurement: { engine: "claude", mode: "api" },
  ...overrides,
});

const dataset = (overrides: Partial<CitationDataset>): CitationDataset => ({
  id: "ds-1",
  createdAt: "2026-12-10T12:00:00.000Z",
  brands: [{ name: "Acme", aliases: ["Acme"] }],
  observations: [],
  ...overrides,
});

describe("citation graph (G03.04)", () => {
  it("normalise les hôtes sans jamais deviner", () => {
    expect(hostOf("https://www.Example.com/Path?q=1")).toBe("example.com");
    expect(hostOf("http://acme.fr:8443/pricing")).toBe("acme.fr");
    expect(hostOf("blog.acme.fr")).toBe("blog.acme.fr");
    expect(hostOf("WWW.acme.fr")).toBe("acme.fr");
    expect(hostOf("not a host")).toBeNull();
    expect(hostOf("")).toBeNull();
  });

  it("classe structurellement : propre depuis les domaines, concurrent déclaré uniquement", () => {
    expect(classifyHost("acme.fr", ["acme.fr"], [])).toBe("own");
    expect(classifyHost("blog.acme.fr", ["acme.fr"], [])).toBe("own");
    expect(classifyHost("competitor.io", ["acme.fr"], ["competitor.io"])).toBe("competitor");
    expect(classifyHost("sub.competitor.io", ["acme.fr"], ["competitor.io"])).toBe("competitor");
    expect(classifyHost("press.example.com", ["acme.fr"], [])).toBe("third-party");
  });

  it("valide les revues fail-closed", () => {
    expect(reviewSource({ host: "competitor.io", classification: "competitor", quality: "authoritative", notes: "Revu en décembre." }, AT))
      .toMatchObject({ host: "competitor.io", classification: "competitor", quality: "authoritative", notes: "Revu en décembre." });
    expect(() => reviewSource({ host: "competitor.io" }, AT)).toThrow(/Revue vide/);
    expect(() => reviewSource({ host: "competitor.io", quality: "premium" }, AT)).toThrow(/Qualité inconnue/);
    expect(() => reviewSource({ host: "acme.fr", classification: "own" }, AT)).toThrow(/concurrent/);
    expect(() => reviewSource({ host: "competitor.io", notes: "x".repeat(501) }, AT)).toThrow(/Notes trop longues/);
    expect(() => reviewSource({ host: "competitor.io", notes: "note" }, "2026-12-10")).toThrow(/Horodatage/);
    expect(() => reviewSource({ host: "!!" }, AT)).toThrow(/Hôte de source requis/);
  });

  it("calcule un inventaire par origine, jamais mélangés", () => {
    const inventories = citationInventories(dataset({
      observations: [
        observation({ id: "obs-1", citations: ["https://acme.fr/doc", "https://press.example.com/news"], citationSpans: [{ start: 0, end: 4, url: "https://acme.fr/doc" }] }),
        observation({ id: "obs-2", citations: ["https://acme.fr/doc"], citationSpans: [{ start: 0, end: 4, url: "https://acme.fr/doc" }], observedAt: "2026-12-10T10:00:00.000Z" }),
        observation({ id: "obs-3", answer: "Acme reste discret sur ce point.", measurement: { engine: "mistral", mode: "api" }, observedAt: "2026-12-10T11:00:00.000Z" }),
      ],
    }), { brand: "Acme", ownHosts: ["acme.fr"], reviews: [{ host: "press.example.com", classification: null, quality: "low-quality", notes: null, reviewedAt: AT }] });

    expect(inventories).toHaveLength(2);
    const claude = inventories.find((item) => item.origin.engine === "claude");
    const mistral = inventories.find((item) => item.origin.engine === "mistral");
    expect(claude?.observations).toBe(2);
    expect(mistral?.observations).toBe(1);
    expect(claude).toMatchObject({ graphVersion: CITATION_GRAPH_VERSION, datasetId: "ds-1", day: "2026-12-10", brand: "Acme", citationsCount: 3, truncated: false });
    expect(claude?.nodes[0]).toMatchObject({ host: "acme.fr", classification: "own", quality: null, urls: ["https://acme.fr/doc"], urlsTotal: 1, citations: 2, firstObservedAt: "2026-12-10T09:00:00.000Z", lastObservedAt: "2026-12-10T10:00:00.000Z" });
    expect(claude?.nodes[1]).toMatchObject({ host: "press.example.com", classification: "third-party", quality: "low-quality", citations: 1 });
    expect(claude?.ownCoverage).toEqual({ ownHosts: ["acme.fr"], ownCited: true, ownHostsCited: ["acme.fr"], ownHostsMissing: [] });
  });

  it("filtre par moteur et borne les URL distinctes sans mentir sur le total", () => {
    const urls = Array.from({ length: NODE_URLS_MAX + 1 }, (_, i) => `https://big.example.com/page-${i}`);
    const only = dataset({
      observations: [observation({ id: "obs-1", citations: urls, measurement: { engine: "mistral", mode: "api" } }), observation({ id: "obs-2" })],
    });
    const mistral = citationInventories(only, { engine: "mistral" });
    expect(mistral).toHaveLength(1);
    expect(mistral[0].nodes).toHaveLength(1);
    expect(mistral[0].nodes[0].urls).toHaveLength(NODE_URLS_MAX);
    expect(mistral[0].nodes[0].urlsTotal).toBe(NODE_URLS_MAX + 1);
  });

  it("signale les mentions sans citation couvrante comme gaps, jamais comme citations", () => {
    const inventories = citationInventories(dataset({
      observations: [
        observation({ id: "obs-1", citations: ["https://acme.fr/doc"], citationSpans: [{ start: 0, end: 4, url: "https://acme.fr/doc" }] }),
        observation({ id: "obs-2", answer: "Acme reste discret sur ce point." }),
      ],
    }), { brand: "Acme" });
    expect(inventories).toHaveLength(1);
    expect(inventories[0].gaps).toEqual([{ observationId: "obs-2", prompt: "Quel CRM choisir ?", observedAt: "2026-12-10T09:00:00.000Z" }]);
    expect(inventories[0].gapsTotal).toBe(1);

    const brandless = citationInventories(dataset({ observations: [observation({ id: "obs-2", answer: "Acme reste discret sur ce point." })] }));
    expect(brandless[0].gaps).toEqual([]);
    expect(brandless[0].gapsTotal).toBe(0);
  });

  it("tronque honnêtement au-delà de cent hôtes cités", () => {
    const many = dataset({
      observations: Array.from({ length: GRAPH_HOSTS_MAX + 1 }, (_, i) => observation({ id: `obs-${i}`, citations: [`https://host-${i}.example.com/page`] })),
    });
    const [inventory] = citationInventories(many);
    expect(inventory.nodes).toHaveLength(GRAPH_HOSTS_MAX);
    expect(inventory.hostsTotal).toBe(GRAPH_HOSTS_MAX + 1);
    expect(inventory.truncated).toBe(true);
  });

  it("exige la discipline de comparaison pour le gain/perte de citations", () => {
    const from = dataset({
      id: "ds-a",
      createdAt: "2026-12-09T12:00:00.000Z",
      observations: [observation({ id: "obs-1", citations: ["https://acme.fr/a", "https://shared.example.com/s"] })],
    });
    const to = dataset({
      id: "ds-b",
      createdAt: "2026-12-10T12:00:00.000Z",
      observations: [observation({ id: "obs-2", citations: ["https://shared.example.com/s", "https://acme.fr/b"] })],
    });
    const result = citationGainLoss(from, to, { ownHosts: ["acme.fr"] });
    expect(result.comparable).toBe(true);
    expect(result.origin).toEqual({ engine: "claude", mode: "api" });
    expect(result.gained).toEqual([{ url: "https://acme.fr/b", host: "acme.fr", classification: "own" }]);
    expect(result.lost).toEqual([{ url: "https://acme.fr/a", host: "acme.fr", classification: "own" }]);

    const panelMismatch = citationGainLoss(from, dataset({ ...to, brands: [{ name: "Acme", aliases: ["Acme"] }, { name: "Other", aliases: [] }] }));
    expect(panelMismatch.comparable).toBe(false);
    expect(panelMismatch.incompatibilities[0]).toContain("Panneaux de marques différents");

    const reversed = citationGainLoss(to, from);
    expect(reversed.comparable).toBe(false);
    expect(reversed.incompatibilities).toContain("Ordre chronologique inversé : le second jeu de données précède le premier.");
  });

  it("refuse les origines multiples sans filtre, compare avec un filtre explicite", () => {
    const both = (id: string, day: string): CitationDataset => dataset({
      id,
      createdAt: day,
      observations: [
        observation({ id: `${id}-1`, measurement: { engine: "claude", mode: "api" } }),
        observation({ id: `${id}-2`, measurement: { engine: "mistral", mode: "api" }, answer: "Acme reste discret sur ce point." }),
      ],
    });
    const pooled = citationGainLoss(both("ds-a", "2026-12-09T12:00:00.000Z"), both("ds-b", "2026-12-10T12:00:00.000Z"));
    expect(pooled.comparable).toBe(false);
    expect(pooled.incompatibilities).toContain("Plusieurs origines : précisez le moteur et le mode pour comparer une seule origine.");

    const filtered = citationGainLoss(both("ds-a", "2026-12-09T12:00:00.000Z"), both("ds-b", "2026-12-10T12:00:00.000Z"), { engine: "mistral" });
    expect(filtered.comparable).toBe(true);
    expect(filtered.origin).toEqual({ engine: "mistral", mode: "api" });

    const absent = citationGainLoss(both("ds-a", "2026-12-09T12:00:00.000Z"), both("ds-b", "2026-12-10T12:00:00.000Z"), { engine: "grok" });
    expect(absent.comparable).toBe(false);
    expect(absent.incompatibilities).toContain("Aucune observation pour cette origine : rien à comparer.");
  });

  it("signe le panneau de marques de façon stable", () => {
    expect(brandPanelSignature([{ name: "Acme", aliases: ["A", "Acme"] }])).toBe(brandPanelSignature([{ name: "Acme", aliases: ["Acme", "A"] }]));
    expect(brandPanelSignature([{ name: "Acme", aliases: [] }])).not.toBe(brandPanelSignature([{ name: "Acme", aliases: [] }, { name: "Other", aliases: [] }]));
  });
});
