const preferenceKey = "gtm-explicit-language";
const isLocale = value => value === "en" || value === "fr";

/** Persist a deliberate language-switch action. A stale bookmark can then be reopened safely. */
export function chooseReportLocale(language) {
  if (!isLocale(language)) return;
  try {
    localStorage.setItem(preferenceKey, language);
    localStorage.setItem("gtm-console-lang", language);
  } catch { /* Explicit links still work when browser storage is unavailable. */ }
}

export function selectedReportLocale() {
  const requested = new URLSearchParams(location.search).get("lang");
  try {
    const selected = localStorage.getItem(preferenceKey);
    if (isLocale(selected)) return selected;
    if (isLocale(requested)) {
      localStorage.setItem("gtm-console-lang", requested);
      return requested;
    }
    const saved = localStorage.getItem("gtm-console-lang");
    if (isLocale(saved)) return saved;
  } catch { /* Browser storage is optional. */ }
  return isLocale(requested) ? requested : null;
}

export function reportDate(value, language) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  const french = language === "fr";
  const zone = french ? "Europe/Paris" : "UTC";
  const datetime = new Intl.DateTimeFormat(french ? "fr-FR" : "en-GB", {
    dateStyle: "long", timeStyle: "short", timeZone: zone,
  }).format(date);
  return `${datetime} (${zone})`;
}
