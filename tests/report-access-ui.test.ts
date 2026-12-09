import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import { readFileSync } from "node:fs";
import { renderActionBrief, renderReportReturn } from "../site/report/action-brief.js";
import { renderReportInvitation } from "../site/console/report-invite.js";

afterEach(() => vi.unstubAllGlobals());

describe("public report delivery experience", () => {
  it.each(["fr", "en"] as const)("keeps mail CTA disabled until the server confirms real delivery (%s)", async lang => {
    const { document, window } = parseHTML("<html><body></body></html>");
    vi.stubGlobal("document", document);
    vi.stubGlobal("window", window);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ enabled: false }) }));
    const section = renderReportInvitation({ schemaVersion: 1, sourceUrl: "https://example.com/" }, lang);
    expect(section).not.toBeNull();
    document.body.append(section!);
    await vi.waitFor(() => expect(section!.querySelector(".report-invite-feedback")?.textContent).toContain(lang === "fr" ? "pas encore activé" : "not yet activated"));
    expect(section!.querySelector("button")?.disabled).toBe(true);
    expect(section!.querySelector("input")?.getAttribute("type")).toBe("email");
  });

  it("copies the exact downloadable action brief, including Markdown punctuation, and links the invitation QR", async () => {
    const { document, window } = parseHTML("<html><body></body></html>");
    vi.stubGlobal("document", document);
    const text = "# https://example.com/\n- [ ] `M01` <b>Audit</b>\n";
    const request = vi.fn().mockResolvedValue({ ok: true, text: async () => text });
    vi.stubGlobal("fetch", request);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const href = "/api/report-access/download?id=some-invitation&format=actions-md";
    const brief = renderActionBrief(href, "en");
    const button = brief.querySelector("button")!;
    expect(button.disabled).toBe(true);
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    button.dispatchEvent(new window.Event("click"));
    expect(writeText).toHaveBeenCalledWith(text);
    expect(brief.querySelector("pre")?.textContent).toBe(text);
    expect(brief.querySelector("b")).toBeNull();
    expect(brief.querySelector("a")?.getAttribute("href")).toBe(href);
    expect(request).toHaveBeenCalledWith(href, { cache: "no-store", credentials: "same-origin" });
    const workspaceUrl = "https://gtm.example/report/?id=some-invitation&lang=en";
    const qr = renderReportReturn({ workspaceUrl, workspaceQr: "data:image/gif;base64,AAAA" }, "en");
    expect(qr.querySelector("img")?.getAttribute("src")).toBe("data:image/gif;base64,AAAA");
    expect(qr.querySelector("a")?.getAttribute("href")).toBe(workspaceUrl);
  });

  it("requires a code and recipient email before protected HTML/PDF/MD are shown", () => {
    const html = readFileSync("site/report/index.html", "utf8");
    const js = readFileSync("site/report/access.js", "utf8");
    const css = readFileSync("site/report/access.css", "utf8");
    const { document } = parseHTML(html);
    expect(document.querySelector("meta[name=robots]")?.getAttribute("content")).toContain("noindex");
    expect(document.querySelector("meta[name=referrer]")?.getAttribute("content")).toBe("no-referrer");
    expect(document.querySelector("#report-code-form input[name=email]")?.hasAttribute("required")).toBe(true);
    expect(document.querySelector("#report-code-form input[name=code]")?.getAttribute("pattern")).toBe("[0-9]{6}");
    expect(document.querySelector("#report-ready")?.hasAttribute("hidden")).toBe(true);
    expect(js).toContain("/verify");
    expect(js).toContain("/download?id=");
    expect(js).not.toContain("localStorage");
    expect(document.querySelector("#report-resend")?.getAttribute("type")).toBe("button");
    expect(js).toContain("/resend");
    expect(css).toContain("@media(max-width:660px)");
  });
});
