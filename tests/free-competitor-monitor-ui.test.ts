import { afterEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

function dom(lang = "fr") {
  const { document, window } = parseHTML("<html><body></body></html>");
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: `?lang=${lang}` });
  vi.stubGlobal("localStorage", { getItem: () => lang, setItem: vi.fn() });
  vi.stubGlobal("confirm", () => true);
  return { document };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const monitorAnswer = () => ({
  method: "competitor-monitor-v1",
  provenance: "authorized-bounded-fetch",
  coverage: "single-page-observation",
  thirdPartyCostUsd: 0,
  monitors: [{
    domain: "rival.fr",
    cadenceDays: 7,
    updatedAt: "2026-12-02T09:00:00.000Z",
    snapshots: 2,
    pages: [{
      url: "https://rival.fr/pricing",
      lastObservedAt: "2026-12-10T09:00:00.000Z",
      httpStatus: 200,
      robotsStatus: "allowed",
      nextEligibleAt: "2026-12-17T09:00:00.000Z",
      due: false,
      snapshots: 2,
    }],
  }],
  alerts: [{
    id: "a1",
    domain: "rival.fr",
    page: "https://rival.fr/pricing",
    kind: "title-changed",
    before: "Rival CRM",
    after: "Rival CRM — Offres 2027",
    added: [],
    removed: [],
    firstSeenAt: "2026-12-08T09:00:00.000Z",
    lastSeenAt: "2026-12-24T09:00:00.000Z",
    occurrences: 2,
  }],
  alertCount: 1,
  note: "Vérification ponctuelle et bornée d’une page autorisée (robots.txt respecté, cadence fixée par l’utilisateur, aucun fetch autonome en arrière-plan).",
  limits: ["Not a continuous crawler: one page per user-triggered run, robots.txt respected"],
});

const byText = (root: ParentNode, tag: string, text: string) =>
  [...root.querySelectorAll(tag)].find((node) => node.textContent === text) as HTMLButtonElement | undefined;

it.each(["fr", "en"] as const)("renders monitors and deduplicated alerts in %s", async lang => {
  const { document } = dom(lang);
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-competitor-monitor") return Promise.resolve(JSON.parse(JSON.stringify(monitorAnswer())));
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorMonitor } = await import("../site/console/free-competitor-monitor.js");
  const panel = renderCompetitorMonitor({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", lang === "fr" ? "Lire la surveillance" : "Read monitoring")!.click();
  await flush();
  expect(calls).toEqual([{ path: "/decision/free-competitor-monitor", body: {} }]);
  expect(panel.textContent).toContain("competitor-monitor-v1");
  expect(panel.textContent).toContain("rival.fr");
  expect(panel.textContent).toContain(lang === "fr" ? "Cadence : 7 jour(s) · mise à jour le 2026-12-02T09:00:00.000Z" : "Cadence: 7 day(s) · updated on 2026-12-02T09:00:00.000Z");
  expect(panel.textContent).toContain("https://rival.fr/pricing · " + (lang === "fr" ? "dernière observation : " : "last observation: ") + "2026-12-10T09:00:00.000Z · http 200 · " + (lang === "fr" ? "robots : " : "robots: ") + "allowed · " + (lang === "fr" ? "prochaine éligibilité le " : "next eligible on ") + "2026-12-17T09:00:00.000Z");
  expect(panel.textContent).toContain(lang === "fr" ? "Alertes dédupliquées (contenu observé avant/après)" : "Deduplicated alerts (observed before/after content)");
  expect(panel.textContent).toContain((lang === "fr" ? "titre : " : "title: ") + "Rival CRM → Rival CRM — Offres 2027");
  expect(panel.textContent).toContain("2 " + (lang === "fr" ? "occurrence(s) · première le " : "occurrence(s) · first seen ") + "2026-12-08T09:00:00.000Z · " + (lang === "fr" ? "dernière le " : "last seen ") + "2026-12-24T09:00:00.000Z");
  expect(panel.textContent).toContain("robots.txt respecté");
});

it("keeps the panel read-only for non-admin members", async () => {
  const { document } = dom("fr");
  const api = (path: string, body = {}) => {
    if (path === "/decision/free-competitor-monitor") return Promise.resolve(monitorAnswer());
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorMonitor } = await import("../site/console/free-competitor-monitor.js");
  const panel = renderCompetitorMonitor({ api, state: { me: { role: "member" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Lire la surveillance")!.click();
  await flush();
  expect(byText(panel, "button", "Vérifier maintenant")).toBeUndefined();
  expect(byText(panel, "button", "Supprimer la surveillance")).toBeUndefined();
  expect(byText(panel, "button", "Configurer la surveillance")).toBeUndefined();
  expect(panel.textContent).toContain("rival.fr");
  expect(panel.textContent).toContain("2 occurrence(s)");
});

it("configures a monitor with explicit confirmation and exact pages", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-competitor-monitor/configure") return Promise.resolve({ domain: "rival.fr", cadenceDays: 7, pages: ["https://rival.fr/pricing"], updated: false });
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorMonitor } = await import("../site/console/free-competitor-monitor.js");
  const panel = renderCompetitorMonitor({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  const inputs = [...panel.querySelectorAll("input")];
  const domain = inputs.find(i => i.placeholder === "Domaine concurrent (déclaré dans la mémoire projet)")!;
  const cadence = inputs.find(i => i.type === "number")!;
  const pages = panel.querySelector("textarea")!;
  domain.value = "rival.fr";
  cadence.value = "7";
  pages.value = "https://rival.fr/pricing\n";
  byText(panel, "button", "Configurer la surveillance")!.click();
  await flush();
  expect(calls).toEqual([{ path: "/decision/free-competitor-monitor/configure", body: { confirmed: true, domain: "rival.fr", cadenceDays: 7, pages: ["https://rival.fr/pricing"] } }]);
  expect(panel.textContent).toContain("Surveillance configurée : rival.fr · 7 jour(s) · 1 page(s).");
});

it("runs one authorized bounded check and appends the observed diff evidence", async () => {
  const { document } = dom("fr");
  const calls: Array<{ path: string; body: unknown }> = [];
  const runAnswer = {
    method: "competitor-monitor-v1", status: "observed", domain: "rival.fr", page: "https://rival.fr/pricing",
    observedAt: "2026-12-10T09:00:00.000Z", httpStatus: 200, robots: { status: "allowed", matchedAgent: "*" },
    firstObservation: false, changed: true,
    diff: [{ kind: "title-changed", before: "Rival CRM", after: "Rival CRM — Offres 2027", added: [], removed: [] }],
    alerts: [{ id: "a1", kind: "title-changed", occurrences: 1, reused: false }],
    evictedSnapshotId: null, provenance: "authorized-bounded-fetch", coverage: "single-page-observation", thirdPartyCostUsd: 0,
    note: "Contenu observé avant/après uniquement ; alertes dédupliquées par empreinte de changement.",
  };
  const api = (path: string, body = {}) => {
    calls.push({ path, body });
    if (path === "/decision/free-competitor-monitor") return Promise.resolve(monitorAnswer());
    if (path === "/decision/free-competitor-monitor/run") return Promise.resolve(runAnswer);
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorMonitor } = await import("../site/console/free-competitor-monitor.js");
  const panel = renderCompetitorMonitor({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Lire la surveillance")!.click();
  await flush();
  byText(panel, "button", "Vérifier maintenant")!.click();
  await flush();
  expect(calls[1]).toEqual({ path: "/decision/free-competitor-monitor/run", body: { confirmed: true, authorised: true, domain: "rival.fr", page: "https://rival.fr/pricing" } });
  expect(panel.textContent).toContain("https://rival.fr/pricing · observé le 2026-12-10T09:00:00.000Z · http 200 · robots : allowed · coût tiers : 0 $");
  expect(panel.textContent).toContain("titre : Rival CRM → Rival CRM — Offres 2027 · 1 occurrence(s) (alerte dédupliquée)");
  expect(panel.textContent).toContain("alertes dédupliquées par empreinte de changement");
});

it("renders not-due, robots-blocked and fetch failures without inventing changes", async () => {
  const { document } = dom("fr");
  const runs = [
    { method: "competitor-monitor-v1", status: "not-due", domain: "rival.fr", page: "https://rival.fr/pricing", cadenceDays: 7, lastObservedAt: "2026-12-10T09:00:00.000Z", nextEligibleAt: "2026-12-17T09:00:00.000Z", provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0 },
    { method: "competitor-monitor-v1", status: "robots-blocked", domain: "rival.fr", page: "https://rival.fr/pricing", robots: { status: "blocked", matchedAgent: "*" }, provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0 },
    { method: "competitor-monitor-v1", status: "fetch-failed", domain: "rival.fr", page: "https://rival.fr/pricing", httpStatus: 0, reason: "network-error", robots: { status: "allowed", matchedAgent: "*" }, provenance: "authorized-bounded-fetch", thirdPartyCostUsd: 0 },
  ];
  let index = 0;
  const api = (path: string, body = {}) => {
    if (path === "/decision/free-competitor-monitor") return Promise.resolve(monitorAnswer());
    if (path === "/decision/free-competitor-monitor/run") return Promise.resolve(runs[index++]);
    throw new Error(`Unexpected call ${path}`);
  };
  const { renderCompetitorMonitor } = await import("../site/console/free-competitor-monitor.js");
  const panel = renderCompetitorMonitor({ api, state: { me: { role: "tenant-admin" } } });
  document.body.append(panel);
  panel.open = true;
  byText(panel, "button", "Lire la surveillance")!.click();
  await flush();
  const buttons = () => byText(panel, "button", "Vérifier maintenant")!;
  buttons().click();
  await flush();
  expect(panel.textContent).toContain("Déjà vérifiée dans la fenêtre choisie : prochaine éligibilité le 2026-12-17T09:00:00.000Z (cadence 7 jour(s), dernière observation le 2026-12-10T09:00:00.000Z)");
  buttons().click();
  await flush();
  expect(panel.textContent).toContain("robots.txt bloque notre agent déclaré : aucun fetch effectué, aucune alerte.");
  buttons().click();
  await flush();
  expect(panel.textContent).toContain("Échec de récupération (network-error) : jamais interprété comme un changement, aucune alerte.");
});
