import { describe, expect, it } from "vitest";
import {
  EDITORIAL_ACTION_MAX,
  EDITORIAL_FACTS_MAX,
  EDITORIAL_ITEMS_KEPT,
  EDITORIAL_LIFECYCLE_VERSION,
  EDITORIAL_NOTE,
  EDITORIAL_STAGES,
  canTransition,
  lifecycleSummary,
  requirementOf,
  transitionItem,
  validateEditorialItem,
  type EditorialItem,
} from "../src/console/editorial-lifecycle.js";

const NOW = "2026-12-13T10:00:00Z";
const item = (overrides: Record<string, unknown> = {}): EditorialItem => validateEditorialItem({
  id: "pricing-page",
  brand: "Acme CRM",
  stage: "gap",
  factIds: ["pricing-free-plan"],
  targetUrl: "https://acme.fr/pricing",
  briefId: null,
  publicationId: null,
  action: "Corriger la page tarifs.",
  owner: "Geoffroy",
  note: null,
  ...overrides,
}, NOW);

describe("editorial inventory and lifecycle (G04.01)", () => {
  it("versions the lifecycle and states the evidence-linked, adjacent-transition note", () => {
    expect(EDITORIAL_LIFECYCLE_VERSION).toBe("editorial-lifecycle-v1");
    expect(EDITORIAL_ITEMS_KEPT).toBe(200);
    expect(EDITORIAL_FACTS_MAX).toBe(10);
    expect(EDITORIAL_ACTION_MAX).toBe(500);
    expect(EDITORIAL_STAGES).toEqual(["gap", "brief", "draft", "review", "publication", "verification", "refresh"]);
    expect(EDITORIAL_NOTE).toContain("une transition adjacente à la fois");
    expect(EDITORIAL_NOTE).toContain("jamais un stade silencieux");
    expect(EDITORIAL_NOTE).toContain("brief approuvé");
    expect(EDITORIAL_NOTE).toContain("publication déclarée");
  });

  it("validates items fail-closed: evidence, target page, action and owner at every stage", () => {
    const valid = item();
    expect(valid).toMatchObject({ id: "pricing-page", brand: "Acme CRM", stage: "gap", factIds: ["pricing-free-plan"], targetUrl: "https://acme.fr/pricing", briefId: null, publicationId: null, action: "Corriger la page tarifs.", owner: "Geoffroy", note: null, updatedAt: NOW });
    expect(valid.stageHistory).toEqual([{ stage: "gap", at: NOW }]); // the audit trail starts at the entry stage
    expect(() => item({ id: "Bad Slug" })).toThrow(/slug/);
    expect(() => item({ stage: "closed" })).toThrow(/Stade requis parmi/);
    expect(() => item({ factIds: Array.from({ length: 11 }, (_, i) => `fact-${i}`) })).toThrow(/Au plus 10 faits/);
    expect(() => item({ factIds: ["pas un slug!"] })).toThrow(/slug attendu/);
    expect(() => item({ targetUrl: "ftp://acme.fr/pricing" })).toThrow(/http\(s\)/);
    expect(() => item({ briefId: "pas un slug!" })).toThrow(/Identifiant de brief/);
    expect(() => item({ publicationId: "pas un slug!" })).toThrow(/Identifiant de publication/);
    expect(() => item({ action: "   " })).toThrow(/Action explicite/);
    expect(() => item({ owner: "" })).toThrow(/Propriétaire déclaré/);
    expect(() => item({ note: "n".repeat(501) })).toThrow(/Note trop longue/);
    expect(() => validateEditorialItem({ id: "ok-item", brand: "Acme CRM", stage: "gap", factIds: ["pricing-free-plan"], targetUrl: "https://acme.fr/pricing", action: "Agir.", owner: "Geoffroy" }, "13/12/2026")).toThrow(/ISO/);
    expect(item({ factIds: ["fact-a", "fact-a", "fact-b"] }).factIds).toEqual(["fact-a", "fact-b"]); // fact links are deduplicated, never counted twice
  });

  it("states each stage's requirements explicitly — never a silent default", () => {
    expect(() => requirementOf({ ...item(), factIds: [] })).toThrow(/au moins un fait produit confirmé/);
    expect(() => requirementOf({ ...item(), stage: "brief" })).toThrow(/Stade brief : brief approuvé requis/);
    expect(() => requirementOf({ ...item(), stage: "draft" })).toThrow(/Stade draft : brief approuvé requis/);
    expect(() => requirementOf({ ...item(), stage: "review" })).toThrow(/Stade review : brief approuvé requis/);
    expect(() => requirementOf({ ...item(), stage: "publication" })).toThrow(/Stade publication : publication déclarée requise/);
    expect(() => requirementOf({ ...item(), stage: "verification" })).toThrow(/Stade verification : publication déclarée requise/);
    expect(() => requirementOf({ ...item(), stage: "refresh" })).toThrow(/Stade refresh : publication déclarée requise/);
    expect(requirementOf(item({ stage: "gap" }))).toBeUndefined();
    expect(requirementOf(item({ stage: "brief", briefId: "brief-soc2" }))).toBeUndefined();
    expect(requirementOf(item({ stage: "verification", briefId: "brief-soc2", publicationId: "pub-pricing" }))).toBeUndefined();
  });

  it("allows adjacent forward transitions only — one stage at a time", () => {
    expect(canTransition("gap", "brief")).toBe(true);
    expect(canTransition("review", "publication")).toBe(true);
    expect(canTransition("verification", "refresh")).toBe(true);
    expect(canTransition("refresh", "refresh")).toBe(true); // a refresh re-runs in place
    expect(canTransition("gap", "draft")).toBe(false); // never a skip
    expect(canTransition("gap", "refresh")).toBe(false);
    expect(canTransition("draft", "brief")).toBe(false); // never a step back
    expect(canTransition("publication", "publication")).toBe(false); // only a refresh re-runs
    expect(canTransition("brief", "closed" as never)).toBe(false); // unknown stages never match
  });

  it("carries an item through the full lifecycle with an explicit audit trail", () => {
    let current = item({ id: "full-chain", briefId: "brief-soc2", publicationId: "pub-pricing" });
    for (const stage of ["brief", "draft", "review", "publication", "verification", "refresh"]) {
      current = transitionItem(current, stage, NOW);
    }
    expect(current.stage).toBe("refresh");
    expect(current.stageHistory.map((entry) => entry.stage)).toEqual(["gap", "brief", "draft", "review", "publication", "verification", "refresh"]);
    const refreshed = transitionItem(current, "refresh", NOW);
    expect(refreshed.stage).toBe("refresh");
    expect(refreshed.stageHistory).toHaveLength(8); // the re-run is recorded, never hidden
    expect(() => transitionItem(item(), "brief", NOW)).toThrow(/Stade brief : brief approuvé requis/); // the stage requirements gate the transition itself
    expect(() => transitionItem(item({ stage: "review", briefId: "brief-soc2" }), "publication", NOW)).toThrow(/publication déclarée requise/);
  });

  it("refuses skips, returns and standstills explicitly", () => {
    expect(() => transitionItem(item(), "draft", NOW)).toThrow(/Transition invalide : gap → draft/);
    expect(() => transitionItem(item({ stage: "review", briefId: "brief-soc2" }), "brief", NOW)).toThrow(/Transition invalide : review → brief/);
    expect(() => transitionItem(item({ stage: "publication", briefId: "brief-soc2", publicationId: "pub-pricing" }), "publication", NOW)).toThrow(/Déjà au stade publication/);
    expect(() => transitionItem(item(), "closed" as never, NOW)).toThrow(/Stade requis parmi/);
    expect(() => transitionItem(item({ stage: "brief", briefId: "brief-soc2" }), "draft", "01/12/2026")).toThrow(/ISO/);
  });

  it("summarizes the inventory per stage, in the explicit stage order", () => {
    const summary = lifecycleSummary([
      item({ id: "item-1" }),
      item({ id: "item-2" }),
      item({ id: "item-3", stage: "brief", briefId: "brief-soc2" }),
      item({ id: "item-4", stage: "refresh", briefId: "brief-soc2", publicationId: "pub-pricing" }),
    ]);
    expect(summary).toEqual({
      lifecycleVersion: "editorial-lifecycle-v1",
      items: 4,
      stages: [
        { stage: "gap", count: 2 },
        { stage: "brief", count: 1 },
        { stage: "draft", count: 0 },
        { stage: "review", count: 0 },
        { stage: "publication", count: 0 },
        { stage: "verification", count: 0 },
        { stage: "refresh", count: 1 },
      ],
    }); // counts of what the inventory holds, never a completion rate
    expect(lifecycleSummary([])).toEqual({ lifecycleVersion: "editorial-lifecycle-v1", items: 0, stages: EDITORIAL_STAGES.map((stage) => ({ stage, count: 0 })) });
  });

  it("stays deterministic — the same input always yields the same item", () => {
    expect(item({ id: "same", briefId: "brief-soc2" })).toEqual(item({ id: "same", briefId: "brief-soc2" }));
    expect(transitionItem(item({ stage: "brief", briefId: "brief-soc2" }), "draft", NOW)).toEqual(transitionItem(item({ stage: "brief", briefId: "brief-soc2" }), "draft", NOW));
  });
});
