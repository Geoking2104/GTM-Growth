import type { BillingConfig, BillingLocale, BillingSeller, CustomerType, PlanKey } from "./config.js";

/** The server records exactly the contractual offer acknowledged by the customer.
 * No marketing consent or waiver of the statutory withdrawal right is inferred. */
export interface BillingConsentSnapshot {
  schemaVersion: 1;
  planKey: PlanKey;
  mode: "test" | "live";
  currency: "EUR";
  amountCents: number;
  priceIncludesTax: boolean | null;
  interval: "1 month";
  acceptedTerms: true;
  acceptedRecurring: true;
  customerType: CustomerType;
  immediateServiceRequested: boolean;
  locale: BillingLocale;
  termsVersion: string;
  termsUrl: string;
  termsText: string;
  limitsVersion: string;
  limits: { monthlyOperations: number; maxDomains: number };
  seller: BillingSeller | null;
  withdrawalUrl: string;
  consumerNonWorkingDates: string[];
}

export function consentSnapshot(config: BillingConfig, plan: PlanKey, body: Record<string, unknown>): BillingConsentSnapshot | null {
  if (config.mode === "disabled" || !config.termsVersion || !config.limits ||
    body.acceptedTerms !== true || body.acceptedRecurring !== true ||
    body.termsVersion !== config.termsVersion || body.limitsVersion !== config.limits.version ||
    body.amountCents !== config.amounts[plan] || body.currency !== "EUR" || body.priceIncludesTax !== config.priceIncludesTax ||
    (body.locale !== "fr" && body.locale !== "en") ||
    (body.customerType !== "business" && body.customerType !== "consumer") ||
    typeof body.immediateServiceRequested !== "boolean" ||
    (config.audience === "business_only" && body.customerType === "consumer")) return null;
  if (config.mode === "live" && (!config.seller || !config.legalApproved || !config.audience || config.priceIncludesTax !== true ||
    !config.pricesApproved || !config.mail || !config.receiptDeliveryApproved ||
    !config.termsUrls[body.locale] || !config.termsText[body.locale].trim() ||
    (body.customerType === "consumer" && (!config.withdrawalUrls[body.locale] || !config.consumerCalendarApproved)))) return null;
  return {
    schemaVersion: 1, planKey: plan, mode: config.mode, currency: "EUR", amountCents: config.amounts[plan],
    priceIncludesTax: config.priceIncludesTax, interval: "1 month", acceptedTerms: true, acceptedRecurring: true,
    customerType: body.customerType, immediateServiceRequested: body.immediateServiceRequested, locale: body.locale,
    termsVersion: config.termsVersion, termsUrl: config.termsUrls[body.locale], termsText: config.termsText[body.locale],
    limitsVersion: config.limits.version, limits: { ...config.limits[plan] }, seller: config.seller ? { ...config.seller } : null,
    withdrawalUrl: config.withdrawalUrls[body.locale],
    consumerNonWorkingDates: [...config.consumerNonWorkingDates],
  };
}
