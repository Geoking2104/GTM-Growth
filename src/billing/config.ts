import { dirname, join, resolve } from "node:path";

/** Cloud billing is separate from the Apache-2.0 self-hosted product. */
export type BillingMode = "disabled" | "test" | "live";
export type PlanKey = "solo" | "agency";
export type CustomerType = "business" | "consumer";
export type BillingLocale = "en" | "fr";
export interface BillingSeller {
  legalName: string;
  registeredAddress: string;
  registrationId: string;
  contactEmail: string;
}
export interface BillingMailConfig {
  host: string; port: number; user: string; password: string; from: string;
}

export const PILOT_PLANS = {
  solo: { key: "solo", name: "Cloud Solo", pilotCents: 3900, interval: "1 month" },
  agency: { key: "agency", name: "Cloud Agence", pilotCents: 14900, interval: "1 month" },
} as const;

export interface BillingConfig {
  seller: BillingSeller | null;
  audience: "business_only" | "consumers_and_business" | null;
  legalApproved: boolean;
  termsText: { en: string; fr: string };
  withdrawalUrls: { en: string; fr: string };
  receiptDeliveryApproved: boolean;
  mail: BillingMailConfig | null;
  consumerCalendarApproved: boolean;
  consumerNonWorkingDates: string[];
  cloudTenants: string[];
  limits: { version: string; solo: { monthlyOperations: number; maxDomains: number }; agency: { monthlyOperations: number; maxDomains: number } } | null;
  termsUrls: { en: string; fr: string };
  mode: BillingMode;
  checkoutEnabled: boolean;
  apiKey: string;
  profileId: string;
  webhookUrl: string;
  returnUrl: string;
  publicOrigin: string;
  termsVersion: string;
  amounts: Record<PlanKey, number>;
  priceIncludesTax: boolean | null;
  pricesApproved: boolean;
  graceDays: number;
  dataPath: string;
  reconcileToken: string;
  reconcileEnabled: boolean;
}

const integer = (value: string | undefined, fallback: number): number => {
  if (value === undefined || value === "") return fallback;
  if (!/^\d+$/.test(value)) throw new Error("Invalid billing integer configuration");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error("Invalid billing integer configuration");
  return parsed;
};

/** Fail closed: live requires an explicitly approved fiscal price and legal terms. */
export function billingConfigFromEnv(env: NodeJS.ProcessEnv = process.env): BillingConfig {
  const mode = env.BILLING_MODE ?? "disabled";
  if (!["disabled", "test", "live"].includes(mode)) throw new Error("Invalid BILLING_MODE");
  const selectedMode = mode as BillingMode;
  const publicOrigin = env.BILLING_PUBLIC_ORIGIN ?? "https://gtm.kayroslab.com";
  const webhookUrl = env.MOLLIE_GTM_WEBHOOK_URL ?? `${publicOrigin}/api/billing/mollie/webhook`;
  const returnUrl = env.MOLLIE_GTM_RETURN_URL ?? `${publicOrigin}/console/?checkout=return`;
  const urls = [publicOrigin, webhookUrl, returnUrl].map((raw) => new URL(raw));
  if (urls.some((u) => u.protocol !== "https:" || u.username || u.password || u.origin !== urls[0].origin)) {
    throw new Error("Billing URLs must use HTTPS and the configured GTM origin");
  }
  if (urls[0].pathname !== "/" || urls[0].search || urls[0].hash) throw new Error("BILLING_PUBLIC_ORIGIN must be an origin");
  if (urls[1].pathname !== "/api/billing/mollie/webhook" || !urls[2].pathname.startsWith("/console/")) {
    throw new Error("Invalid billing webhook/return path");
  }
  const priceIncludesTax = env.BILLING_PRICE_INCLUDES_TAX === "true" ? true : env.BILLING_PRICE_INCLUDES_TAX === "false" ? false : null;
  const amounts = {
    solo: integer(env.BILLING_SOLO_AMOUNT_CENTS, PILOT_PLANS.solo.pilotCents),
    agency: integer(env.BILLING_AGENCY_AMOUNT_CENTS, PILOT_PLANS.agency.pilotCents),
  };
  const checkoutEnabled = env.BILLING_CHECKOUT_ENABLED === "true";
  const cloudTenants = (env.BILLING_CLOUD_TENANTS ?? "").split(",").map(v => v.trim()).filter(Boolean);
  if (cloudTenants.some(v => !/^[a-z0-9][a-z0-9-]{0,62}$/.test(v))) throw new Error("Invalid BILLING_CLOUD_TENANTS");
  const limits = env.BILLING_LIMITS_JSON ? JSON.parse(env.BILLING_LIMITS_JSON) as BillingConfig["limits"] : null;
  if (limits && (typeof limits.version !== "string" || !limits.version.trim() || [limits.solo, limits.agency].some(v =>
      !v || !Number.isSafeInteger(v.monthlyOperations) || v.monthlyOperations < 1 || !Number.isSafeInteger(v.maxDomains) || v.maxDomains < 1))) {
    throw new Error("Invalid BILLING_LIMITS_JSON");
  }
  if (cloudTenants.length && (selectedMode === "disabled" || !limits)) throw new Error("Cloud enrollment requires billing and explicit limits");
  const termsUrls = { en: env.BILLING_TERMS_URL_EN ?? "", fr: env.BILLING_TERMS_URL_FR ?? "" };
  const withdrawalUrls = { en: env.BILLING_WITHDRAWAL_URL_EN ?? "", fr: env.BILLING_WITHDRAWAL_URL_FR ?? "" };
  for (const raw of [...Object.values(termsUrls), ...Object.values(withdrawalUrls)].filter(Boolean)) {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.origin !== urls[0].origin || u.username || u.password) throw new Error("Invalid billing terms URL");
  }
  const audience = env.BILLING_AUDIENCE || null;
  if (audience !== null && audience !== "business_only" && audience !== "consumers_and_business") throw new Error("Invalid BILLING_AUDIENCE");
  const suppliedSeller = env.BILLING_SELLER_JSON ? JSON.parse(env.BILLING_SELLER_JSON) as BillingSeller : null;
  if (suppliedSeller && ([suppliedSeller.legalName, suppliedSeller.registeredAddress, suppliedSeller.registrationId, suppliedSeller.contactEmail].some(v => typeof v !== "string" || !v.trim() || v.length > 500) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(suppliedSeller.contactEmail))) throw new Error("Invalid BILLING_SELLER_JSON");
  const seller = suppliedSeller ? { legalName: suppliedSeller.legalName.trim(), registeredAddress: suppliedSeller.registeredAddress.trim(),
    registrationId: suppliedSeller.registrationId.trim(), contactEmail: suppliedSeller.contactEmail.trim() } : null;
  const termsText = env.BILLING_TERMS_SNAPSHOT_JSON ? JSON.parse(env.BILLING_TERMS_SNAPSHOT_JSON) as { en: string; fr: string } : { en: "", fr: "" };
  if (!termsText || [termsText.en, termsText.fr].some(v => typeof v !== "string" || v.length > 100_000)) throw new Error("Invalid BILLING_TERMS_SNAPSHOT_JSON");
  const consumerNonWorkingDates: unknown = env.BILLING_CONSUMER_NON_WORKING_DATES_JSON ? JSON.parse(env.BILLING_CONSUMER_NON_WORKING_DATES_JSON) : [];
  if (!Array.isArray(consumerNonWorkingDates) || consumerNonWorkingDates.length > 1500 || consumerNonWorkingDates.some(v => typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v)) throw new Error("Invalid consumer non-working dates");
  const mailFields = [env.BILLING_SMTP_HOST, env.BILLING_SMTP_USER, env.BILLING_SMTP_PASSWORD, env.BILLING_SMTP_FROM];
  const mailPort = integer(env.BILLING_SMTP_PORT, 587);
  if (![465, 587].includes(mailPort)) throw new Error("Billing SMTP requires TLS on port 465 or 587");
  if (mailFields.some(Boolean) && !mailFields.every(Boolean)) throw new Error("Incomplete billing receipt SMTP configuration");
  if (mailFields.every(Boolean) && (!/^[a-z0-9.-]+$/i.test(mailFields[0]!) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mailFields[3]!))) throw new Error("Invalid billing SMTP host/from");
  const mail = mailFields.every(Boolean) ? { host: mailFields[0]!, user: mailFields[1]!, password: mailFields[2]!, from: mailFields[3]!, port: mailPort } : null;
  const config: BillingConfig = { cloudTenants, limits, termsUrls, seller, audience, withdrawalUrls, mail, termsText,
    consumerCalendarApproved: env.BILLING_CONSUMER_CALENDAR_APPROVED === "true", consumerNonWorkingDates,
    legalApproved: env.BILLING_LEGAL_APPROVED === "true", receiptDeliveryApproved: env.BILLING_RECEIPT_DELIVERY_APPROVED === "true",
    mode: selectedMode, checkoutEnabled,
    apiKey: env.MOLLIE_GTM_API_KEY ?? "", profileId: env.MOLLIE_GTM_PROFILE_ID ?? "",
    webhookUrl, returnUrl, publicOrigin: urls[0].origin,
    termsVersion: env.BILLING_TERMS_VERSION ?? "", amounts, priceIncludesTax,
    pricesApproved: env.BILLING_PRICES_APPROVED === "true",
    graceDays: integer(env.BILLING_GRACE_DAYS, 7),
    dataPath: resolve(env.BILLING_DATA_PATH ?? join(dirname(env.TENANTS_PATH ?? "data/tenants.json"), "billing.sqlite3")),
    reconcileToken: env.BILLING_RECONCILE_TOKEN ?? "",
    reconcileEnabled: env.BILLING_RECONCILE_ENABLED === "true",
  };
  if (config.graceDays > 30 || Object.values(amounts).some((value) => value < 50 || value > 10_000_000)) throw new Error("Invalid billing amounts/grace period");
  if (selectedMode !== "disabled") {
    if (!config.apiKey.startsWith(`${selectedMode}_`) || !/^pfl_[A-Za-z0-9]+$/.test(config.profileId)) {
      throw new Error("GTM Mollie API key/profile missing or inconsistent with BILLING_MODE");
    }
    if (!config.termsVersion && checkoutEnabled) throw new Error("BILLING_TERMS_VERSION required to enable checkout");
  }
  if (selectedMode === "live") {
    if (env.BILLING_LIVE_APPROVED !== "true" || !config.pricesApproved || priceIncludesTax !== true ||
        !env.BILLING_SOLO_AMOUNT_CENTS || !env.BILLING_AGENCY_AMOUNT_CENTS || !config.termsVersion ||
        !termsUrls.en || !termsUrls.fr || !limits || !cloudTenants.length || !config.reconcileEnabled ||
        !seller || !audience || !config.legalApproved || !termsText.en.trim() || !termsText.fr.trim() || !mail || !config.receiptDeliveryApproved ||
        (audience === "consumers_and_business" && (!withdrawalUrls.en || !withdrawalUrls.fr || !config.consumerCalendarApproved))) {
      throw new Error("Live billing blocked: legal, tax, price or owner approval missing");
    }
  }
  if (selectedMode === "disabled" && checkoutEnabled) throw new Error("Cannot enable checkout when billing is disabled");
  return config;
}

/** Public contractual configuration. Never expose the SMTP credentials or API key. */
export function billingPublicContract(config: BillingConfig) {
  return {
    seller: config.seller, audience: config.audience, withdrawalUrls: config.withdrawalUrls,
    legalApproved: config.legalApproved, receiptDeliveryReady: Boolean(config.mail && config.receiptDeliveryApproved),
    contractConclusion: "verified_first_payment", consumerDeferredStartDays: 14,
    consumerDeferredStartRule: "after_withdrawal_deadline", consumerCalendarCountry: "FR", consumerCalendarTimeZone: "Europe/Paris",
  };
}

export function planPrice(config: BillingConfig, key: PlanKey): { value: string; cents: number; currency: "EUR" } {
  const cents = config.amounts[key];
  return { cents, value: (cents / 100).toFixed(2), currency: "EUR" };
}

export function billingCatalog(config: BillingConfig) {
  return Object.values(PILOT_PLANS).map((plan) => ({
    key: plan.key, name: plan.name, interval: plan.interval,
    testChargeCents: config.mode === "test" ? config.amounts[plan.key] : null,
    pilotPriceCents: plan.pilotCents, chargeCents: config.pricesApproved ? config.amounts[plan.key] : null,
    priceIncludesTax: config.priceIncludesTax,
    limits: config.limits?.[plan.key] ?? null,
  }));
}
