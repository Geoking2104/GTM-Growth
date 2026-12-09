import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

beforeEach(() => {
  const { document, window } = parseHTML('<html lang="en"><body></body></html>');
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("Node", window.Node);
  vi.stubGlobal("location", { search: "?lang=en" });
  vi.stubGlobal("localStorage", { getItem: () => "en", setItem: vi.fn() });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it("ships a bilingual locale dictionary with FR/EN parity", async () => {
  const { DS_TEXT } = await import("../site/console/design-system.js");
  expect(Object.keys(DS_TEXT.fr).sort()).toEqual(Object.keys(DS_TEXT.en).sort());
  for (const key of ["close", "cancel", "confirm", "approve", "reject", "observedAt", "scope", "noEvidence", "approvalNote", "state_unknown", "whyThisNumber", "method", "denominator", "relationships", "nextAction", "missingEvidence", "notAvailable"]) {
    expect(DS_TEXT.fr[key]?.length, key).toBeGreaterThan(3);
    expect(DS_TEXT.en[key]?.length, key).toBeGreaterThan(3);
  }
});

it("re-exports the shared primitives over render.js and visuals.js", async () => {
  const ds = await import("../site/console/design-system.js");
  for (const name of ["metrics", "table", "metricIcon", "gauge", "visibilityChart", "sourceBadge", "dsCard", "dsEvidence", "dsStateBadge", "dsNotice", "dsDialog", "dsApproval", "dsExplain", "dsText"]) {
    expect(typeof (ds as Record<string, unknown>)[name], name).toBe("function");
  }
});

it("renders observation cards on the existing visual classes", async () => {
  const { dsCard } = await import("../site/console/design-system.js");
  const card = dsCard({ symbol: "search", title: "Organic search", value: "42", note: "Search Console clicks · last 28 days", ctaLabel: "Open details →", ctaHref: "#gsc" });
  expect(card.className).toContain("audience-card");
  expect(card.querySelector("h4")?.textContent).toContain("Organic search");
  expect(card.querySelector(".v-metric-icon svg")).toBeTruthy();
  expect(card.querySelector(".audience-total")?.textContent).toBe("42");
  expect(card.querySelector(".c-note")?.textContent).toContain("Search Console clicks");
  expect(card.querySelector("a.btn")?.getAttribute("href")).toBe("#gsc");
});

it("keeps evidence honest: source, time and scope, or the explicit reason", async () => {
  const { dsEvidence } = await import("../site/console/design-system.js");
  const evidence = dsEvidence({ source: "Search Console", observedAt: "2026-12-08T10:20:00.000Z", scope: "sc-domain:example.com" });
  expect(evidence.querySelector(".v-source")?.textContent).toBe("Search Console");
  expect(evidence.textContent).toContain("Observed on");
  expect(evidence.textContent).toContain("sc-domain:example.com");
  const empty = dsEvidence({});
  expect(empty.textContent).toBe("No evidence available.");
});

it("keeps unknown states explicit and bilingual", async () => {
  const { dsStateBadge } = await import("../site/console/design-system.js");
  expect(dsStateBadge("connected").textContent).toBe("Connected");
  expect(dsStateBadge("restricted").textContent).toBe("Check permissions");
  const unknown = dsStateBadge("something-new");
  expect(unknown.textContent).toBe("Unknown state");
  expect(unknown.dataset.state).toBe("unknown");
});

it("makes informational notes statuses and errors alerts", async () => {
  const { dsNotice } = await import("../site/console/design-system.js");
  const info = dsNotice({ kind: "info", message: "Saved." });
  expect(info.className).toContain("c-note");
  expect(info.getAttribute("role")).toBe("status");
  const error = dsNotice({ kind: "error", message: "Source unavailable." });
  expect(error.className).toContain("c-error");
  expect(error.getAttribute("role")).toBe("alert");
});

it("renders dialogs on the wizard pattern with Esc close and explicit actions", async () => {
  const { dsDialog } = await import("../site/console/design-system.js");
  let closed = false;
  const seen: string[] = [];
  const dialog = dsDialog({
    title: "Confirm publication",
    body: document.createTextNode("Nothing is written automatically."),
    actions: [
      { label: "Publish", onClick: (close: () => void) => { seen.push("publish"); close(); } },
      { kind: "ghost", label: "Cancel", onClick: () => seen.push("cancel") },
    ],
    onClose: () => { closed = true; },
  });
  const overlay = document.querySelector(".ds-dialog")!;
  expect(overlay.getAttribute("role")).toBe("dialog");
  expect(overlay.getAttribute("aria-modal")).toBe("true");
  expect(overlay.getAttribute("aria-labelledby")).toBe(dialog.panel.querySelector("h2")?.id);
  const buttons = [...dialog.panel.querySelectorAll("button")] as HTMLButtonElement[];
  expect(buttons[0].textContent).toBe("Publish");
  expect(buttons[1].className).toContain("btn-ghost");
  buttons[0].click();
  expect(seen).toEqual(["publish"]);
  expect(closed).toBe(true);
  expect(document.querySelector(".ds-dialog")).toBeNull();
  const second = dsDialog({ title: "Esc", actions: [] });
  expect(document.querySelector(".ds-dialog")).toBeTruthy();
  const escape = new window.Event("keydown");
  Object.defineProperty(escape, "key", { value: "Escape" });
  document.dispatchEvent(escape);
  expect(document.querySelector(".ds-dialog")).toBeNull();
  second.overlay.remove();
});

it("requires an explicit, never automatic approval with visible evidence", async () => {
  const { dsApproval } = await import("../site/console/design-system.js");
  let decision = "";
  const approval = dsApproval({
    title: "Publish the corrected robots.txt",
    summary: "Preview · no direct write",
    evidence: ["Diff reviewed 2026-12-08", "Independent review required"],
    onApprove: () => { decision = "approved"; },
    onReject: () => { decision = "rejected"; },
  });
  expect(approval.querySelector(".ds-approval-evidence summary")?.textContent).toBe("Evidence");
  expect(approval.querySelectorAll(".ds-approval-evidence .c-note")).toHaveLength(2);
  expect(approval.textContent).toContain("never automatic");
  const buttons = [...approval.querySelectorAll("button")] as HTMLButtonElement[];
  expect(buttons.map((b) => b.textContent)).toEqual(["Approve", "Reject"]);
  buttons[0].click();
  expect(decision).toBe("approved");
  buttons[1].click();
  expect(decision).toBe("rejected");
  const locked = dsApproval({ title: "Locked", onApprove: () => { decision = "should not fire"; }, disabled: true });
  for (const button of [...locked.querySelectorAll("button")] as HTMLButtonElement[]) expect(button.disabled).toBe(true);
});

it("aligns with the existing visual direction and stays framework-free", () => {
  const ds = read("site/console/design-system.js");
  // Reuses the console's existing classes instead of a second skin.
  for (const cls of ["audience-card", "wizard-overlay", "wizard-panel", "decision-badge", "c-note", "c-error", "btn-ghost", "btn btn-small"]) {
    expect(ds).toContain(cls);
  }
  // The v-source badge visual is reused from visuals.js through sourceBadge,
  // never duplicated as a second skin.
  expect(ds).toContain("sourceBadge(source)");
  expect(read("site/console/visuals.js")).toContain('"v-source"');
  expect(ds).not.toMatch(/from\s+["'](?:vue|nuxt|react|svelte)/);
});

it("is consumed by the guided setup and documented in the ADR with no rewrite prerequisite", () => {
  expect(read("site/console/onboarding-wizard.js")).toContain('import { dsNotice } from "./design-system.js";');
  expect(read("site/console/onboarding-wizard.js")).toContain('dsNotice({ kind: "info", message: notice })');
  const adr = read("docs/architecture/ADR-UI-COMPONENT-DESIGN-SYSTEM.md");
  expect(adr).toContain("no full rewrite prerequisite");
  expect(adr).toContain("Vue/Nuxt");
  expect(adr).toContain("Incremental");
  expect(adr).toMatch(/full Nuxt rewrite[\s\S]*Rejected|Rejected[\s\S]*full Nuxt rewrite/i);
  // Spec U02.03 acceptance: every reusable family has a named component.
  for (const family of ["cards", "charts", "evidence", "states", "tables", "dialogs", "notifications", "approvals", "locale dictionary"]) {
    expect(adr.toLowerCase()).toContain(family);
  }
});
