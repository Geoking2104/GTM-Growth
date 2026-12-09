import { expect, it } from "vitest";
import { captureBillingReturn, clearBillingReturn, rememberBillingCheckout } from "../site/console/billing-context.js";
const id = "02ce1a13-8116-4d45-911b-a1dc1ac4fa11";
const storage = () => { const data = new Map(); return { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }; };
it("preserves the payment reference and workspace through sign-in without granting access", () => {
  const session = storage();
  const value = captureBillingReturn({ search: `?checkout=return&billingAttempt=${id}&tenant=acme`, hash: "#billing" }, session, 100);
  expect(value).toEqual({ attemptId: id, tenant: "acme", expires: 7_200_100 });
  expect(captureBillingReturn({ search: "?code=oidc&state=verified-elsewhere" }, session, 500)).toEqual(value);
  clearBillingReturn(session); expect(captureBillingReturn({ search: "" }, session, 600)).toBeNull();
});
it("uses a matching prepared checkout only on a return, and expires pending navigation", () => {
  const session = storage(); rememberBillingCheckout(session, id, "acme", 100);
  expect(captureBillingReturn({ search: "?billingAttempt=" + id }, session, 200)?.tenant).toBe("acme");
  expect(captureBillingReturn({ search: "?code=oidc" }, session, 7_200_201)).toBeNull();
  rememberBillingCheckout(session, id, "acme", 100);
  expect(captureBillingReturn({ search: "" }, session, 200)).toBeNull();
});
it("rejects malformed references and workspace names and tolerates denied storage", () => {
  for (const search of [`?billingAttempt=tr_provider-id&tenant=acme`, `?billingAttempt=${id}&tenant=../other`]) expect(captureBillingReturn({ search }, storage(), 100)).toBeNull();
  const denied = { getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() { throw new Error(); } };
  expect(captureBillingReturn({ search: `?billingAttempt=${id}&tenant=acme` }, denied, 100)?.attemptId).toBe(id);
});
