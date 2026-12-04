/** Stable, ASCII-only download names. The observation date is the civil date shown on the audit. */
export function auditFileStem(sourceUrl: string, observedAt: string | Date, language?: "fr" | "en"): string {
  const hostname = new URL(sourceUrl).hostname.toLowerCase()
    .replace(/[^a-z0-9.-]/g, "-").replace(/\.+/g, ".").replace(/^[.-]+|[.-]+$/g, "");
  const date = new Date(observedAt);
  const day = language === "fr"
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
    : date.toISOString().slice(0, 10);
  return `${hostname.slice(0, 144) || "site"}-${day}`;
}

export function invitationWorkspaceUrl(origin: string, id: string, language: "fr" | "en"): string {
  const url = new URL("/report/", origin);
  url.searchParams.set("id", id);
  url.searchParams.set("lang", language);
  return url.href;
}
