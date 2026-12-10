/**
 * Scheduled J+14/J+28 white-label client follow-ups (R9, scheduled slice;
 * U04.07 completes the schedule contract).
 *
 * A follow-up exists only through the agency's explicit opt-in at invitation
 * time (`followUp: "auto"`), and is only dispatched when the operator enables
 * REPORT_FOLLOW_UPS_ENABLED: the default posture stays fail-closed. The
 * recipient address is stored AES-256-GCM sealed under an HKDF-derived key
 * bound to the report-access secret: never in clear, never logged. Dispatch
 * re-measures the exact same URL with the same public method, then reuses the
 * existing A4 export pipeline (branded PDF) and the bilingual suggestion
 * text; no metric is ever summed across snapshots or clients here.
 *
 * U04.07: every schedule is resolved in one explicit IANA timezone (stored on
 * the durable row, default UTC), every scheduled mail discloses its source
 * freshness and carries a self-service unsubscribe link whose token is an
 * HMAC-bound pseudonymous digest, and one verified click withdraws the
 * recipient durably: pending rows stop and no later invitation re-schedules
 * follow-ups for that address while the withdrawal stands.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { ReportLanguage } from "./service.js";
import type { WhiteLabelBrand } from "./brand.js";
import { brandSlug } from "./brand.js";

export type FollowUpChoice = "none" | "auto";
export const FOLLOWUP_MAX_ATTEMPTS = 3;
/** Only when the operator explicitly opts in; nothing runs via a bare R9 upgrade. */
export const followUpsEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.REPORT_FOLLOW_UPS_ENABLED === "true";

/** U04.07 — every scheduled date is resolved in one explicit timezone (IANA
 * name). The default stays UTC, which keeps the historical day boundary. */
export function parseTimezone(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return "UTC";
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return null;
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return value; } catch { return null; }
}

/** Offset (ms) of one timezone at one instant, read through Intl only. */
function zoneOffsetMs(instant: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(instant)).reduce<Record<string, string>>((acc, part) => { acc[part.type] = part.value; return acc; }, {});
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day),
    Number(parts.hour) % 24, Number(parts.minute), Number(parts.second));
  return asUtc - instant;
}

/** U04.07 — due instant of one milestone: local midnight of the observed
 * calendar date plus N days, resolved in the recipient's timezone. UTC keeps
 * the exact historical semantics (UTC midnight). Null when unreadable. */
export function zonedDueAt(observedAt: string, days: number, timezone: string): number | null {
  const observed = Date.parse(observedAt);
  if (!Number.isFinite(observed)) return null;
  let zone: string;
  try { new Intl.DateTimeFormat("en-US", { timeZone: timezone }); zone = timezone; } catch { return null; }
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(observed)).reduce<Record<string, string>>((acc, part) => { acc[part.type] = part.value; return acc; }, {});
  const midnightUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) + days * 86_400_000;
  // Two passes absorb DST transitions between the observed date and the due date.
  let due = midnightUtc - zoneOffsetMs(midnightUtc, zone);
  due = midnightUtc - zoneOffsetMs(due, zone);
  return due;
}

/** Strict accept/reject of the invitation-level opt-in (default: no scheduling). */
export function parseFollowUpChoice(value: unknown): FollowUpChoice | null {
  if (value === undefined || value === null || value === "") return "none";
  return (value === "none" || value === "auto") ? value : null;
}

/** Purpose-separated key derivation: the follow-up key never signs codes or sessions. */
const deriveSealKey = (secret: string): Buffer =>
  Buffer.from(hkdfSync("sha256", secret, Buffer.from("gtm-growth-report-followups-v1"), Buffer.from("email-encryption"), 32));

/** Authenticated encryption of one recipient address (no insecure fallback). */
export function sealAddress(secret: string, email: string): string {
  if (!secret || secret.length < 32) throw new Error("REPORT_ACCESS_SECRET must be at least 32 characters");
  if (typeof email !== "string" || !email || email.length > 254) throw new Error("Invalid follow-up address");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveSealKey(secret), nonce);
  const blob = {
    n: nonce.toString("base64"),
    c: Buffer.concat([cipher.update(Buffer.from(email, "utf8")), cipher.final()]).toString("base64"),
    t: cipher.getAuthTag().toString("base64"),
  };
  return JSON.stringify(blob);
}

/** Returns the address only when the ciphertext is authenticated; null otherwise. */
export function openAddress(secret: string, sealed: string): string | null {
  try {
    const blob = JSON.parse(sealed) as { n?: unknown; c?: unknown; t?: unknown };
    const nonce = typeof blob.n === "string" ? Buffer.from(blob.n, "base64") : null;
    const ciphertext = typeof blob.c === "string" ? Buffer.from(blob.c, "base64") : null;
    const tag = typeof blob.t === "string" ? Buffer.from(blob.t, "base64") : null;
    if (!nonce || nonce.length !== 12 || !ciphertext || !tag || tag.length !== 16 || ciphertext.length === 0 || ciphertext.length > 320) return null;
    const decipher = createDecipheriv("aes-256-gcm", deriveSealKey(secret), nonce);
    decipher.setAuthTag(tag);
    const email = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    return email.length <= 254 && email.includes("@") ? email : null;
  } catch { return null; }
}

/** Milestone as stored on the scheduled rows ("J14"/"J28"); the surfaced
 * timeline labels "J+14"/"J+28" keep their own form in the impact module. */
export type ScheduledMilestone = "J14" | "J28";

export interface DueFollowUp {
  id: string;
  email: string;
  language: ReportLanguage;
  brand: WhiteLabelBrand | null;
  url: string;
  observedAt: string;
  milestone: ScheduledMilestone;
  dueAt: string;
  attempts: number;
  /** U04.07 — timezone the schedule is resolved in, and the self-service
   * unsubscribe token carried by every scheduled mail. */
  timezone: string;
  unsubscribeToken: string;
}

/** Structural contract the drain needs from the report-access store. */
export interface FollowUpStore {
  dueFollowUps(now: number, limit: number): DueFollowUp[];
  completeFollowUp(id: string, outcome: { status: "sent" | "failed"; error?: string; freshPayload?: string }): void;
}

export interface FollowUpMail {
  to: string;
  language: ReportLanguage;
  brand: WhiteLabelBrand | null;
  milestone: ScheduledMilestone;
  observedAt: string;
  measuredAt: string;
  url: string;
  suggestion: { fr: string; en: string };
  reportNote: { fr: string; en: string };
  /** U04.07 — self-service unsubscribe link for this recipient. */
  unsubscribeUrl: string;
  pdf: Buffer;
  filename: string;
}

export type FollowUpSender = (mail: FollowUpMail) => Promise<void>;
export type FollowUpReader = (url: string) => Promise<{ observedAt: string; sourceUrl: string; blob: string }>;

/** Bilingual scope note attached to every scheduled follow-up: no score
 * totals, no cross-scope sums, in either language. */
export const FOLLOWUP_REPORT_NOTE: { fr: string; en: string } = {
  fr: "Chaque contrôle reste scope par scope : aucune somme de notes ni score global n'est publié sans couverture complète et accord du propriétaire.",
  en: "Every control stays scope by scope: no grade summing and no overall score is published without complete coverage and the owner's consent.",
};

/** U04.07 — source-freshness disclosure attached to every scheduled report
 * and to the recipient-visible plan: the text restates that each figure
 * carries its own observation date and nothing is live. */
export const FOLLOWUP_FRESHNESS_NOTE: { fr: string; en: string } = {
  fr: "Fraîcheur des sources : ce suivi reflète la page mesurée aux dates indiquées ; chaque donnée porte la date de sa propre observation, rien n'est publié en direct.",
  en: "Source freshness: this follow-up reflects the page as measured on the dates shown; every data point carries its own observation date and nothing is published live.",
};

/** Bilingual, brand-aware subject and body. No totals are ever included: the
 * text mentions single-scope dates and actions only. U04.07: the body always
 * carries the source-freshness disclosure, and a self-service unsubscribe
 * link whenever the dispatch can build one. */
export function followUpMailText(language: ReportLanguage, brand: WhiteLabelBrand | null, milestone: ScheduledMilestone, observedAt: string, measuredAt: string, url: string, suggestion: string, reportNote: { fr: string; en: string }, unsubscribeUrl = ""): { subject: string; text: string } {
  const name = brand?.name ?? "GTM Growth";
  const label = `J+${milestone === "J14" ? 14 : 28}`;
  const note = language === "fr" ? reportNote.fr : reportNote.en;
  const freshness = language === "fr" ? FOLLOWUP_FRESHNESS_NOTE.fr : FOLLOWUP_FRESHNESS_NOTE.en;
  const unsubscribe = unsubscribeUrl
    ? (language === "fr"
      ? `Pour ne plus jamais recevoir ces suivis (désinscription définitive et immédiate) :\n${unsubscribeUrl}`
      : `To never receive these follow-ups again (permanent, immediate unsubscribe):\n${unsubscribeUrl}`)
    : (language === "fr"
      ? "Si vous ne souhaitez plus recevoir ces suivis, ignorez cet e-mail et demandez à votre agence de les interrompre."
      : "If you no longer want these follow-ups, ignore this email and ask your agency to stop them.");
  if (language === "fr") {
    return {
      subject: `${name} - suivi ${label} de votre rapport 360°`,
      text: `Votre relevé de suivi ${label} est prêt. Page mesurée : ${url}\nPremier relevé : ${observedAt}\nNouveau relevé : ${measuredAt}\n\n${suggestion}\n\nComme le premier rapport, ce suivi porte sur cette page uniquement.\n${note}\n${freshness}\n\nPour relancer le diagnostic gratuit sur la même page, rechargez-la et redemandez votre rapport.\n${unsubscribe}`,
    };
  }
  return {
    subject: `${name} - ${label} follow-up on your 360° report`,
    text: `Your ${label} check-in is ready. Measured page: ${url}\nFirst observation: ${observedAt}\nNew observation: ${measuredAt}\n\n${suggestion}\n\nLike the first report, this follow-up covers this page only.\n${note}\n${freshness}\n\nTo run the free diagnostic again on the same page, reload it and request your report again.\n${unsubscribe}`,
  };
}

export interface DispatchOptions {
  store: FollowUpStore;
  reader: FollowUpReader;
  send: FollowUpSender;
  renderPdf: (report: unknown, language: ReportLanguage, options: { brand?: WhiteLabelBrand | null }) => Promise<Buffer>;
  suggestionFor: (milestone: ScheduledMilestone) => { fr: string; en: string };
  reportNote: { fr: string; en: string };
  limit?: number;
  now?: () => Date;
  /** U04.07 — public origin the self-service unsubscribe link points at. */
  publicOrigin?: string;
}

const MAX_FRESH_BYTES = 500_000;

/** One branded follow-up dispatch, same page/scope, no score summing. Shared
 * by the scheduled pass and the pre-approved action catalog (R11): it is the
 * single execution path, so both journals see identical external effects. */
export async function dispatchOneFollowUp(options: DispatchOptions, item: DueFollowUp): Promise<{ status: "sent" } | { status: "failed"; error: string; tag: string }> {
  try {
    const fresh = await options.reader(item.url);
    if (fresh.sourceUrl !== item.url) {
      options.store.completeFollowUp(item.id, { status: "failed", error: "scope_mismatch" });
      return { status: "failed", error: "scope_mismatch", tag: "failed:scope_mismatch" };
    }
    if (!fresh.observedAt || !Number.isFinite(Date.parse(fresh.observedAt)) || !fresh.blob || Buffer.byteLength(fresh.blob, "utf8") > MAX_FRESH_BYTES) {
      options.store.completeFollowUp(item.id, { status: "failed", error: "unreadable_snapshot" });
      return { status: "failed", error: "unreadable_snapshot", tag: "failed:unreadable_snapshot" };
    }
    const report = JSON.parse(fresh.blob);
    const pdf = await options.renderPdf(report, item.language, { brand: item.brand });
    const suggestions = options.suggestionFor(item.milestone);
    const brandName = item.brand?.name ?? "gtm-growth";
    const filename = `${brandSlug(brandName)}-rapport-360-suivi-${item.milestone.toLowerCase()}-${item.language}.pdf`;
    // U04.07 — every scheduled mail carries a one-click, self-service
    // unsubscribe link; the token is pseudonymous (no address in the URL).
    const unsubscribeUrl = item.unsubscribeToken
      ? `${options.publicOrigin ?? "https://gtm.kayroslab.com"}/report/?lang=${item.language}&unsubscribe=${encodeURIComponent(item.unsubscribeToken)}`
      : "";
    await options.send({ to: item.email, language: item.language, brand: item.brand, milestone: item.milestone, observedAt: item.observedAt, measuredAt: fresh.observedAt, url: item.url, suggestion: suggestions, reportNote: options.reportNote, unsubscribeUrl, pdf, filename });
    options.store.completeFollowUp(item.id, { status: "sent", freshPayload: fresh.blob });
    return { status: "sent" };
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 120);
    options.store.completeFollowUp(item.id, { status: "failed", error: message });
    return { status: "failed", error: message, tag: "failed" };
  }
}

/** One bounded pass over due follow-ups: re-measure the exact same URL, then
 * reuse the A4 branded pipeline for the dispatch. Failures retry up to
 * FOLLOWUP_MAX_ATTEMPTS; permanent failures keep their evidence row. */
export async function dispatchDueFollowUps(options: DispatchOptions): Promise<{ sent: number; failed: number; details: Array<{ milestone: string; status: string }> }> {
  const limit = Math.max(1, Math.min(options.limit ?? 5, 20));
  const now = options.now ?? (() => new Date());
  const due = options.store.dueFollowUps(now().getTime(), limit);
  const details: Array<{ milestone: string; status: string }> = [];
  let sent = 0, failed = 0;
  for (const item of due) {
    const result = await dispatchOneFollowUp(options, item);
    if (result.status === "sent") { sent++; details.push({ milestone: item.milestone, status: "sent" }); }
    else { failed++; details.push({ milestone: item.milestone, status: result.tag }); }
  }
  return { sent, failed, details };
}
