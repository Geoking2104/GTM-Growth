import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const file = (path: string): string => readFileSync(join(process.cwd(), path), "utf8");

describe("U01.03 — projet de croissance (objectif, offre, audience, marché)", () => {
  const store = file("src/tenants/store.ts");
  const api = file("src/console/api.ts");
  const wizard = file("site/console/onboarding-wizard.js");
  const settings = file("site/console/analytics.js");
  const cockpit = file("site/console/cockpit.js");
  const coach = file("site/console/coach-model.js");

  it("persiste et renvoie le projet déclaré par l'espace", () => {
    expect(store).toContain("growthProfile?: { goal: string; offer: string; audience: string; market: string };");
    expect(api).toContain("growthProfile: t.growthProfile ?? null");
    expect(api).toContain("growthProfile, ga4Properties: ga4List ?? t.ga4Properties");
  });

  it("valide l'objectif contre les ids du coach et borne les champs libres", () => {
    expect(api).toContain('const GROWTH_GOALS = new Set(["traffic", "leads", "sales", "ai-visibility", "local"]);');
    expect(api).toContain("Projet de croissance invalide.");
    expect(api).toContain("Objectif de croissance inconnu.");
    for (const goal of ["traffic", "leads", "sales", "ai-visibility", "local"]) {
      expect(coach).toContain(`id: '${goal}'`);
    }
  });

  it("ajoute l'étape projet du wizard sans forcer l'enregistrement", () => {
    expect(wizard).toContain('import { COACH_GOALS } from "./coach-model.js";');
    expect(wizard).toContain("Votre projet");
    expect(wizard).toContain("Your project");
    expect(wizard).toContain("${step + 1} / 6");
    expect(wizard).toContain("Enregistrer mon projet");
    expect(wizard).toContain("Save my project");
    expect(wizard).toContain("growthProfile: { goal: growth.goal, offer: growth.offer, audience: growth.audience, market: growth.market }");
    expect(wizard).toContain("poursuivre sans enregistrer");
    expect(wizard).toContain("continue without saving");
    // Étapes décalées : connexions en 3, audit en 5, fin sur 5.
    expect(wizard).toContain("if (step === 3 && !hasVerifiedAccess(status))");
    expect(wizard).toContain("if (step === 5) close(true)");
    expect(wizard).toContain("(step === 5 && !audit)");
  });

  it("garde l'onglet paramètres comme surface d'édition permanente", () => {
    expect(settings).toContain('import { COACH_GOALS } from "./coach-model.js";');
    expect(settings).toContain("Votre projet de croissance");
    expect(settings).toContain("Your growth project");
    expect(settings).toContain('body.growthProfile = { goal: String(fd.get("growthGoal") ?? "")');
  });

  it("affiche l'objectif déclaré dans le cockpit sans en inventer", () => {
    expect(cockpit).toContain('import { COACH_GOALS } from "./coach-model.js";');
    expect(cockpit).toContain("state?.me?.tenant?.growthProfile");
    expect(cockpit).toContain("Projet déclaré : objectif, offre, audience et marché renseignés.");
    expect(cockpit).toContain("Declared project: goal, offer, audience and market filled in.");
    // La branche « rien de déclaré » reste inchangée (règle d'évidence).
    expect(cockpit).toContain("Profil de site non renseigné");
    expect(cockpit).toContain("Site profile not filled in");
  });

  it("laisse l'objectif déclaré guider le coach à défaut d'objectif personnel", () => {
    expect(coach).toContain("(profile?.goal || tenant?.growthProfile?.goal)");
  });
});
