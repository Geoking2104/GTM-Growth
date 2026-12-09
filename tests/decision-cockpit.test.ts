import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const file = (path: string): string => readFileSync(join(process.cwd(), "site", path), "utf8");

describe("U02.01 — decision cockpit", () => {
  const cockpit = file("console/cockpit.js");
  const app = file("console/app.js");

  it("covers the six required dimensions, bilingually (spec §3.8)", () => {
    for (const label of [
      "Recherche organique", "Visibilité IA", "Présence locale",
      "Revenus et clients", "Objectif de l'espace", "Alertes d'indexation",
    ]) {
      expect(cockpit).toContain(label);
    }
    for (const label of [
      "Organic search", "AI visibility", "Local presence",
      "Revenue and customers", "Workspace goal", "Indexing alerts",
    ]) {
      expect(cockpit).toContain(label);
    }
  });

  it("never converts a missing metric into zero or an estimate (evidence rule, spec §3.2)", () => {
    expect(cockpit).toContain("Aucune donnée sur la période.");
    expect(cockpit).toContain("No data for this period.");
    expect(cockpit).toContain("L'audit GEO mesure la préparation, pas les mentions.");
    expect(cockpit).toContain("readiness, not mentions");
    expect(cockpit).toContain("Aucune source de revenus suivie");
    expect(cockpit).toContain("No revenue source tracked");
    expect(cockpit).toContain("Profil de site non renseigné");
    expect(cockpit).toContain("Site profile not filled in");
    // AI visibility comes from collected answers only, never from the GEO audit.
    expect(cockpit).toContain("!ai.unavailable && Number.isFinite(Number(ai.total))");
  });

  it("links every tile to an existing console route", () => {
    const routes = [...cockpit.matchAll(/"#([a-z_/-]+)"/g)].map((m) => `#${m[1]}`);
    for (const route of [
      "#gsc", "#tracking/status", "#ai_visibility", "#local_seo/network",
      "#commerce", "#crm", "#settings/sources", "#indexnow/readiness",
    ]) {
      expect(routes).toContain(route);
    }
    for (const id of ["gsc", "tracking", "ai_visibility", "local_seo", "commerce", "crm", "indexnow", "readiness"]) {
      expect(app).toContain(`id: "${id}"`);
    }
    expect(file("console/decision-navigation.js")).toContain("{ id: 'sources'");
  });

  it("derives local and revenue states from real payload reads", () => {
    expect(cockpit).toContain('import { sourceAvailability } from "./decision-workspace.js";');
    expect(cockpit).toContain('api("/local-seo/state", {})');
    expect(cockpit).toContain('api("/crm/overview", {})');
    expect(cockpit).toContain("value.settings?.enabled === true");
  });

  it("is mounted first in the console home board", () => {
    expect(app).toContain('import { renderCockpit } from "./cockpit.js";');
    expect(app).toContain(
      "return [renderCockpit({ overview: ov?.loadError ? null : ov, status, search, ga4, bing, ai, state, api }), renderJourneyBoard(",
    );
  });
});
