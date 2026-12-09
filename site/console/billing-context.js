/** Checkout identifiers only restore navigation. The server must verify the
 * payment and authorize the workspace before granting any Cloud access. */
const returnKey = "gtm-console-billing-return", checkoutKey = "gtm-console-billing-checkout";
const validAttempt = value => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const validTenant = value => typeof value === "string" && /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(value);
const read = (storage, key, now) => {
  try { const value = JSON.parse(storage.getItem(key) || "null"); if (value && validAttempt(value.attemptId) && (value.tenant === null || validTenant(value.tenant)) && Number.isFinite(value.expires) && value.expires > now) return value; }
  catch { /* Optional session storage must not prevent sign-in. */ }
  return null;
};
export function rememberBillingCheckout(storage, attemptId, tenant, now = Date.now()) {
  if (!validAttempt(attemptId) || !validTenant(tenant)) return;
  try { storage.setItem(checkoutKey, JSON.stringify({ attemptId, tenant, expires: now + 7_200_000 })); } catch { /* The provider return also carries the workspace. */ }
}
export function captureBillingReturn(location, storage, now = Date.now()) {
  const params = new URLSearchParams(location.search);
  if (params.has("billingAttempt")) {
    const attemptId = params.get("billingAttempt"), explicitTenant = params.get("tenant");
    if (!validAttempt(attemptId) || (explicitTenant !== null && !validTenant(explicitTenant))) { clearBillingReturn(storage); return null; }
    const prepared = read(storage, checkoutKey, now);
    const tenant = explicitTenant || (prepared?.attemptId === attemptId ? prepared.tenant : null);
    const value = { attemptId, tenant, expires: now + 7_200_000 };
    try { storage.setItem(returnKey, JSON.stringify(value)); } catch { /* In-memory navigation still works. */ }
    return value;
  }
  const pending = read(storage, returnKey, now);
  if (!pending) clearBillingReturn(storage);
  return pending;
}
export function clearBillingReturn(storage) {
  try { storage.removeItem(returnKey); storage.removeItem(checkoutKey); } catch { /* Storage is optional. */ }
}
