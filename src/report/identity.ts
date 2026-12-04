/** Stable, ASCII-only download names. The observation date is always the audit's UTC date. */
export function auditFileStem(sourceUrl: string, observedAt: string | Date): string {
  const hostname = new URL(sourceUrl).hostname.toLowerCase()
    .replace(/[^a-z0-9.-]/g, "-").replace(/\.+/g, ".").replace(/^[.-]+|[.-]+$/g, "");
  const day = new Date(observedAt).toISOString().slice(0, 10);
  return `${hostname.slice(0, 144) || "site"}-${day}`;
}

export function invitationWorkspaceUrl(origin: string, id: string, language: "fr" | "en"): string {
  const url = new URL("/report/", origin);
  url.searchParams.set("id", id);
  url.searchParams.set("lang", language);
  return url.href;
}
