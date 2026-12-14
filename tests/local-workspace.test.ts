import { describe, expect, it } from "vitest";
import {
  LOCAL_WORKSPACE_NOTE,
  LOCAL_WORKSPACE_VERSION,
  WORKSPACE_STALE_DAYS,
  approveUpdate,
  latestPerformance,
  listingHealth,
  validateLocationProfile,
  validatePerformanceImport,
  validateUpdateProposal,
  withdrawUpdate,
  workspaceSummary,
  type PerformanceImport,
  type UpdateProposal,
} from "../src/console/local-workspace.js";

const NOW = "2026-12-14T09:00:00.000Z";
const profileInput = (extra: Record<string, unknown> = {}) => ({
  id: "paris-11e", name: "Atelier Paris 11e", website: "https://example.com/paris-11e",
  placeId: "ChIJPxxxx", phone: "+33123456789", primaryCategory: "Boulangerie",
  additionalCategories: ["Pâtisserie", "Café"], country: "FR", languages: ["fr"], note: "Établissement principal.",
  ...extra,
});
const importInput = (extra: Record<string, unknown> = {}) => ({
  id: "imp-nov", locationId: "paris-11e", source: "gbp-export",
  periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 1200, calls: 14, directions: 33 },
  ...extra,
});

describe("local workspace (G04.04)", () => {
  it("validates a location profile fail-closed on every field", () => {
    const profile = validateLocationProfile(profileInput(), "owner-1", NOW);
    expect(profile).toMatchObject({ id: "paris-11e", name: "Atelier Paris 11e", website: "https://example.com/paris-11e", placeId: "ChIJPxxxx", phone: "+33123456789", primaryCategory: "Boulangerie", additionalCategories: ["Pâtisserie", "Café"], country: "FR", languages: ["fr"], declaredBy: "owner-1", declaredAt: NOW });
    expect(() => validateLocationProfile(profileInput({ id: "Bad Slug" }), "owner-1", NOW)).toThrow(/Identifiant d'établissement requis/);
    expect(() => validateLocationProfile(profileInput({ name: "  " }), "owner-1", NOW)).toThrow(/Nom d'établissement requis/);
    expect(() => validateLocationProfile(profileInput({ website: "ftp://example.com/" }), "owner-1", NOW)).toThrow(/Site web public HTTP/);
    expect(() => validateLocationProfile(profileInput({ website: "https://user:pass@example.com/" }), "owner-1", NOW)).toThrow(/Site web public HTTP/);
    expect(() => validateLocationProfile(profileInput({ phone: "01 23 45 67 89" }), "owner-1", NOW)).toThrow(/E.164/);
    expect(() => validateLocationProfile(profileInput({ primaryCategory: "" }), "owner-1", NOW)).toThrow(/Catégorie principale requise/);
    expect(() => validateLocationProfile(profileInput({ country: "france" }), "owner-1", NOW)).toThrow(/Code pays ISO/);
    expect(() => validateLocationProfile(profileInput({ languages: [] }), "owner-1", NOW)).toThrow(/Au moins une langue/);
    expect(() => validateLocationProfile(profileInput(), "", NOW)).toThrow(/Déclarant requis/);
    expect(() => validateLocationProfile(profileInput(), "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
    const bare = validateLocationProfile(profileInput({ placeId: "", phone: "", additionalCategories: [], note: "" }), "owner-1", NOW);
    expect(bare).toMatchObject({ placeId: null, phone: null, additionalCategories: [], note: "" }); // absent values stay explicit null, never invented
  });

  it("dedupes and bounds categories and languages instead of rejecting silently", () => {
    const profile = validateLocationProfile(profileInput({ additionalCategories: ["Café", " Café ", "", "Sandwich"], languages: ["fr", "fr", "en"] }), "owner-1", NOW);
    expect(profile.additionalCategories).toEqual(["Café", "Sandwich"]); // duplicates and blanks collapse, bounded to 10
    expect(profile.languages).toEqual(["fr", "en"]);
    expect(() => validateLocationProfile(profileInput({ additionalCategories: Array.from({ length: 11 }, (_, i) => `Cat-${i}`) }), "owner-1", NOW)).toThrow(/Dix catégories/);
  });

  it("validates a dated performance import fail-closed, with absent metrics kept null", () => {
    const performance = validatePerformanceImport(importInput(), "owner-1", NOW);
    expect(performance).toMatchObject({ id: "imp-nov", locationId: "paris-11e", source: "gbp-export", periodStart: "2026-11-01", periodEnd: "2026-11-30" });
    expect(performance.metrics).toEqual({ views: 1200, searches: null, calls: 14, directions: 33, interactions: null, bookings: null }); // unknown stays null, never zero
    expect(() => validatePerformanceImport(importInput({ id: "bad id" }), "owner-1", NOW)).toThrow(/Identifiant d'import/);
    expect(() => validatePerformanceImport(importInput({ source: "scraper" }), "owner-1", NOW)).toThrow(/Source d'import requise/);
    expect(() => validatePerformanceImport(importInput({ periodStart: "2026-11-32" }), "owner-1", NOW)).toThrow(/Période de début/);
    expect(() => validatePerformanceImport(importInput({ periodEnd: "2026-10-15" }), "owner-1", NOW)).toThrow(/la fin précède le début/);
    expect(() => validatePerformanceImport(importInput({ periodStart: "2025-11-01" }), "owner-1", NOW)).toThrow(/366 jours/);
    expect(() => validatePerformanceImport(importInput({ metrics: { views: 1.5 } }), "owner-1", NOW)).toThrow(/entier positif/);
    expect(() => validatePerformanceImport(importInput({ metrics: { views: -3 } }), "owner-1", NOW)).toThrow(/entier positif/);
    expect(() => validatePerformanceImport(importInput({ metrics: {} }), "owner-1", NOW)).toThrow(/Au moins une métrique observée/); // an import without observation is a refusal, never zeros
    expect(() => validatePerformanceImport(importInput(), "", NOW)).toThrow(/Importateur requis/);
  });

  it("selects the current data deterministically: latest period end, then id", () => {
    const november = validatePerformanceImport(importInput(), "owner-1", NOW);
    const december = validatePerformanceImport(importInput({ id: "imp-dec", periodStart: "2026-12-01", periodEnd: "2026-12-13", metrics: { views: 90 } }), "owner-1", NOW);
    const older = validatePerformanceImport(importInput({ id: "imp-oct", periodStart: "2026-10-01", periodEnd: "2026-10-31", metrics: { views: 800 } }), "owner-1", NOW);
    expect(latestPerformance([older, november, december])?.id).toBe("imp-dec");
    const tie = validatePerformanceImport(importInput({ id: "imp-b", periodStart: "2026-11-01", periodEnd: "2026-11-30", metrics: { views: 7 } }), "owner-1", NOW);
    expect(latestPerformance([november, tie])?.id).toBe("imp-nov");
    expect(latestPerformance([])).toBeNull(); // no import is explicit, never an invented current value
  });

  it("computes explicit listing health: missing stays missing, stale stays stale", () => {
    const profile = validateLocationProfile(profileInput(), "owner-1", NOW);
    const bare = validateLocationProfile(profileInput({ id: "lyon-2e", placeId: "", phone: "", additionalCategories: [], note: "" }), "owner-1", NOW);
    expect(listingHealth(bare, [], NOW).checks).toEqual([
      { id: "phone", status: "missing", detail: "Aucun téléphone déclaré." },
      { id: "place-id", status: "missing", detail: "Aucun identifiant de lieu GBP déclaré." },
      { id: "additional-categories", status: "missing", detail: "Aucune catégorie complémentaire déclarée." },
      { id: "performance-freshness", status: "unknown", detail: "Aucun import de performance déclaré." },
    ]);
    const current = validatePerformanceImport(importInput(), "owner-1", NOW);
    expect(listingHealth(profile, [current], NOW).checks.map(check => [check.id, check.status])).toEqual([["phone", "ok"], ["place-id", "ok"], ["additional-categories", "ok"], ["performance-freshness", "current"]]);
    const staleEnd = new Date(Date.parse(NOW) - (WORKSPACE_STALE_DAYS + 10) * 86_400_000).toISOString().slice(0, 10);
    const stale = validatePerformanceImport(importInput({ id: "imp-old", periodStart: "2026-08-01", periodEnd: staleEnd, metrics: { views: 10 } }), "owner-1", NOW);
    const health = listingHealth(profile, [stale], NOW);
    expect(health.checks.find(check => check.id === "performance-freshness")).toMatchObject({ status: "stale", detail: `Dernières données au ${staleEnd} : un import rafraîchi est requis.` });
  });

  it("carries a supervised update through proposal, single-use approval and withdrawal", () => {
    const proposal = validateUpdateProposal({ id: "upd-hours", locationId: "paris-11e", field: "hours", value: "Lu–Sa 08:00–19:00", note: "Nouveaux horaires d'hiver." }, "owner-1", NOW);
    expect(proposal).toMatchObject({ id: "upd-hours", locationId: "paris-11e", field: "hours", value: "Lu–Sa 08:00–19:00", status: "proposed", approvedBy: null, approvedAt: null });
    expect(() => validateUpdateProposal({ id: "upd-x", locationId: "paris-11e", field: "rank", value: "position 1" }, "owner-1", NOW)).toThrow(/Champ de mise à jour requis/);
    expect(() => validateUpdateProposal({ id: "upd-x", locationId: "paris-11e", field: "hours", value: "  " }, "owner-1", NOW)).toThrow(/Valeur de mise à jour requise/);
    const approved = approveUpdate(proposal, "admin-1", NOW);
    expect(approved).toMatchObject({ status: "approved", approvedBy: "admin-1", approvedAt: NOW });
    expect(() => approveUpdate(approved, "admin-1", NOW)).toThrow(/déjà approuvée/); // approval is single-use, never repeated
    const withdrawn = withdrawUpdate(approveUpdate(validateUpdateProposal({ id: "upd-2", locationId: "paris-11e", field: "phone", value: "+33123456789" }, "owner-1", NOW), "admin-1", NOW), NOW);
    expect(withdrawn).toMatchObject({ status: "withdrawn", approvedBy: null, approvedAt: null }); // a withdrawn approval leaves no durable approval behind
    expect(() => withdrawUpdate(withdrawn, NOW)).toThrow(/déjà retirée/);
    expect(() => approveUpdate(withdrawn, "admin-1", NOW)).toThrow(/retirée/);
    expect(() => withdrawUpdate(proposal, "2026-12-14")).toThrow(/Horodatage ISO/);
  });

  it("summarizes the workspace with versioned counters, never a rate", () => {
    const profile = validateLocationProfile(profileInput(), "owner-1", NOW);
    const second = validateLocationProfile(profileInput({ id: "lyon-2e", name: "Atelier Lyon 2e" }), "owner-1", NOW);
    const performance = validatePerformanceImport(importInput(), "owner-1", NOW);
    const updates: UpdateProposal[] = [
      validateUpdateProposal({ id: "upd-1", locationId: "paris-11e", field: "hours", value: "Lu–Sa 08:00–19:00" }, "owner-1", NOW),
      approveUpdate(validateUpdateProposal({ id: "upd-2", locationId: "paris-11e", field: "phone", value: "+33123456789" }, "owner-1", NOW), "admin-1", NOW),
      withdrawUpdate(validateUpdateProposal({ id: "upd-3", locationId: "lyon-2e", field: "description", value: "Atelier du quartier." }, "owner-1", NOW), NOW),
    ];
    expect(workspaceSummary([profile, second], [performance], updates)).toEqual({ version: LOCAL_WORKSPACE_VERSION, locations: 2, performanceImports: 1, updatesProposed: 1, updatesApproved: 1, updatesWithdrawn: 1 });
    expect(LOCAL_WORKSPACE_NOTE).toContain("aucune grille de rang local n'est fabriquée");
    expect(LOCAL_WORKSPACE_NOTE).toContain("local-workspace-v1");
  });

  it("is deterministic: the same declared data produces the same health", () => {
    const profile = validateLocationProfile(profileInput(), "owner-1", NOW);
    const performance: PerformanceImport[] = [validatePerformanceImport(importInput(), "owner-1", NOW)];
    expect(JSON.stringify(listingHealth(profile, performance, NOW))).toBe(JSON.stringify(listingHealth(validateLocationProfile(profileInput(), "owner-1", NOW), [validatePerformanceImport(importInput(), "owner-1", NOW)], NOW)));
  });
});
