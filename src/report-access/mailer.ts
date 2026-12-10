/** Strict TLS SMTP sender for the one-time report code (no third-party tracker). */
import nodemailer from "nodemailer";
import { isIP } from "node:net";
import type { ReportInvitation, MailSender } from "./service.js";
import { followUpMailText, type FollowUpSender } from "./follow-ups.js";
import type { AgencyShareCodeSender } from "../report/agency-share-access.js";

export interface SmtpSettings { host: string; port: number; user: string; password: string; from: string; publicOrigin: string }

export function smtpSettings(env: NodeJS.ProcessEnv = process.env): SmtpSettings | null {
  const { REPORT_SMTP_HOST: host, REPORT_SMTP_USER: user, REPORT_SMTP_PASSWORD: password, REPORT_SMTP_FROM: from } = env;
  const port = Number(env.REPORT_SMTP_PORT || "587");
  if (!host || !user || !password || !from || !Number.isSafeInteger(port) || port < 1 || port > 65535) return null;
  if (!/^[a-z0-9.-]+$/i.test(host) || !host.includes(".") || isIP(host) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) return null;
  const origin = env.REPORT_PUBLIC_ORIGIN || "https://gtm.kayroslab.com";
  let publicOrigin: string;
  try { const parsed = new URL(origin); if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return null; publicOrigin = parsed.origin; }
  catch { return null; }
  return { host, port, user, password, from, publicOrigin };
}

export function createSmtpSender(settings: SmtpSettings): MailSender {
  const transport = nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465,
    requireTLS: settings.port !== 465, auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  return async (invite: ReportInvitation): Promise<void> => {
    const link = new URL(`/report/?id=${encodeURIComponent(invite.id)}&lang=${invite.language}`, settings.publicOrigin).href;
    const fr = invite.language === "fr";
    const subject = fr ? "GTM Growth - votre code d'accès au rapport" : "GTM Growth - your report access code";
    const message = fr
      ? `Votre rapport gratuit GTM Growth est prêt.\n\nCode : ${invite.code}\nCe code expire dans 15 minutes et ne peut être utilisé qu'une fois.\n\n1. Retournez sur ${link}\n2. Saisissez l'adresse e-mail destinataire et ce code.\n3. Consultez le rapport HTML et téléchargez le PDF ou Markdown.\n\nSi vous n'avez pas demandé ce rapport, ignorez cet e-mail. Aucun compte n'a été créé.`
      : `Your GTM Growth free report is ready.\n\nCode: ${invite.code}\nThis code expires in 15 minutes and works only once.\n\n1. Return to ${link}\n2. Enter the receiving email address and this code.\n3. View the HTML report and download PDF or Markdown.\n\nIf you did not request this report, ignore this email. No account was created.`;
    await transport.sendMail({ from: settings.from, to: invite.email, subject, text: message,
      headers: { "X-Auto-Response-Suppress": "All" } });
  };
}

/** Scheduled J+14/J+28 white-label follow-ups: same strict TLS transport,
 * one branded PDF attachment reusing the A4 pipeline. */
export function createSmtpFollowUpSender(settings: SmtpSettings): FollowUpSender {
  const transport = nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465,
    requireTLS: settings.port !== 465, auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  return async (mail): Promise<void> => {
    const fields = followUpMailText(mail.language, mail.brand, mail.milestone, mail.observedAt, mail.measuredAt, mail.url,
      mail.language === "fr" ? mail.suggestion.fr : mail.suggestion.en, mail.reportNote, mail.unsubscribeUrl);
    const house = { from: settings.from };
    const headers: Record<string, string> = { "X-Auto-Response-Suppress": "All" };
    // U04.07 — the mailer's own withdrawal affordance points at the same
    // self-service page the body link opens.
    if (mail.unsubscribeUrl) headers["List-Unsubscribe"] = `<${mail.unsubscribeUrl}>`;
    await transport.sendMail({ from: house.from, to: mail.to, subject: fields.subject, text: fields.text,
      headers,
      attachments: [{ filename: mail.filename, content: mail.pdf, contentType: "application/pdf" }] });
  };
}

/** U04.06 — Agency share recipient verification: one strict-TLS code mail
 * per challenge, reusing the report transport; the raw recipient address
 * only ever appears here, never at rest. */
export function createAgencyShareCodeSender(settings: SmtpSettings): AgencyShareCodeSender {
  const transport = nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.port === 465,
    requireTLS: settings.port !== 465, auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  return async (mail) => {
    const fr = mail.locale === "fr";
    const subject = fr ? "GTM Growth - code d'accès au rapport partagé" : "GTM Growth - your shared report access code";
    const message = fr
      ? `Votre agence a partagé un rapport GTM Growth (${mail.label}).\n\nCode : ${mail.code}\nCe code expire dans ${mail.minutes} minutes et ne peut être utilisé qu'une seule fois.\n\n1. Retournez sur la page du rapport partagée par votre agence.\n2. Saisissez votre adresse e-mail destinataire et ce code.\n3. Consultez le rapport et téléchargez HTML, PDF ou Markdown.\n\nSi vous n'attendez aucun rapport, ignorez cet e-mail. Aucun compte n'a été créé.`
      : `Your agency shared a GTM Growth report (${mail.label}).\n\nCode: ${mail.code}\nThis code expires in ${mail.minutes} minutes and works only once.\n\n1. Return to the report page your agency sent you.\n2. Enter the recipient email address and this code.\n3. View the report and download HTML, PDF or Markdown.\n\nIf you are not expecting a report, ignore this email. No account was created.`;
    await transport.sendMail({ from: settings.from, to: mail.email, subject, text: message,
      headers: { "X-Auto-Response-Suppress": "All" } });
  };
}
