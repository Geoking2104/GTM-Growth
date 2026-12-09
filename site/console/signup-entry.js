/* Account creation entry point — bridges the public audit and Keycloak sign-up.
 * Three triggers share one flow:
 *  - the "Create my account" button on the login card (#c-signup-btn),
 *  - the end-of-report CTA dispatched by public-read.js ("gtm-request-signup"),
 *  - a /console/?signup=1 deep link from the public website.
 * The audited e-mail, saved by report-invite.js as "gtm-report-email", pre-fills
 * the login field and becomes the registration login_hint so Keycloak shows it
 * directly. Tenant discovery stays best-effort: a shared-realm visitor simply
 * registers on the platform realm. */
import { signup, currentTenant, setTenant } from "./auth.js";
import { DISCOVER } from "./config.js";
import { t, LANG } from "./i18n.js";

const EMAIL_KEY = "gtm-report-email";

async function discoverTenant(query) {
  try {
    const res = await fetch(`${DISCOVER}?${new URLSearchParams(query)}`, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

async function startSignup(email) {
  const button = document.querySelector("#c-signup-btn");
  const errorBox = document.querySelector("#c-login-error");
  if (errorBox) errorBox.textContent = "";
  if (button) { button.disabled = true; button.textContent = t("signupBtnBusy"); }
  try {
    if (email && !currentTenant()) {
      const tenant = await discoverTenant({ email });
      if (tenant) setTenant(tenant);
    }
    await signup(email || undefined);
  } catch (error) {
    if (button) { button.disabled = false; button.textContent = t("signupCta"); }
    if (errorBox) errorBox.textContent = `${t("loginFail")} : ${error?.message ?? error}`;
  }
}

/** End-of-report CTA (public-read.js). Cancelled = handled here. */
document.addEventListener("gtm-request-signup", (event) => {
  event.preventDefault();
  const detail = event.detail || {};
  if (detail.email) {
    const field = document.querySelector("#c-login-email");
    if (field && !field.value) field.value = detail.email;
  }
  void startSignup(detail.email || document.querySelector("#c-login-email")?.value.trim() || "");
});

document.addEventListener("DOMContentLoaded", () => {
  const button = document.querySelector("#c-signup-btn");
  if (button) button.addEventListener("click", () => { void startSignup(document.querySelector("#c-login-email")?.value.trim() || ""); });

  // Resume the e-mail collected during the public audit, if any.
  let reportEmail = "";
  try { reportEmail = sessionStorage.getItem(EMAIL_KEY) || ""; } catch { /* storage is optional */ }
  const field = document.querySelector("#c-login-email");
  if (reportEmail && field && !field.value) field.value = reportEmail;

  // Deep link from the public website: focus the account creation card.
  if (new URLSearchParams(location.search).get("signup") === "1") {
    const card = document.querySelector(".public-login-card");
    if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
    if (field) field.focus({ preventScroll: true });
  }
});
