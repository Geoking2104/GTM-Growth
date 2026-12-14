import { describe, expect, it } from "vitest";
import {
  DIGITAL_PR_VERSION,
  PR_NOTE,
  PR_PITCH_MAX_PER_PROSPECT,
  PR_PITCHES_KEPT,
  PR_PROSPECTS_KEPT,
  prSummary,
  revokePrProspect,
  validatePrPitch,
  validatePrProspect,
  withdrawPrPitch,
  type PrProspect,
} from "../src/console/digital-pr.js";

const NOW = "2026-12-14T12:00:00.000Z";
const prospectInput = (extra: Record<string, unknown> = {}) => ({ id: "prsp-1", outlet: "TechRD Magazine", evidenceUrl: "https://techrd.example/articles/ai-crm", crmContactKey: "contact-42", relevance: "Le média couvre notre catégorie et cite nos concurrents directs.", rationale: "Une actualité produit de la semaine rend le pitch pertinent maintenant.", ...extra });
const pitchInput = (extra: Record<string, unknown> = {}) => ({ id: "pitch-1", prospectId: "prsp-1", channel: "email", subject: "Acme CRM et votre article sur les CRM IA", message: "Bonjour, votre article cite notre catégorie ; Acme CRM publie justement une actualité datée cette semaine.", note: "Confirmé le lundi matin.", confirmed: true, ...extra });

describe("digital PR (G04.06)", () => {
  it("validates an evidence-backed prospect fail-closed on every field", () => {
    const prospect = validatePrProspect(prospectInput(), "owner-1", NOW);
    expect(prospect).toMatchObject({ id: "prsp-1", outlet: "TechRD Magazine", evidenceUrl: "https://techrd.example/articles/ai-crm", crmContactKey: "contact-42", status: "active", revokedAt: null, revokedBy: null, revocationReason: null, createdBy: "owner-1", createdAt: NOW });
    expect(() => validatePrProspect(prospectInput({ id: "bad id" }), "owner-1", NOW)).toThrow(/Identifiant de prospect requis/);
    expect(() => validatePrProspect(prospectInput({ outlet: "  " }), "owner-1", NOW)).toThrow(/Média ou sortie requis/);
    expect(() => validatePrProspect(prospectInput({ evidenceUrl: "" }), "owner-1", NOW)).toThrow(/Preuve requise/);
    expect(() => validatePrProspect(prospectInput({ evidenceUrl: "ftp://techrd.example/a" }), "owner-1", NOW)).toThrow(/Preuve publique HTTP/); // the evidence is a public page, never a private protocol
    expect(() => validatePrProspect(prospectInput({ evidenceUrl: "https://user:pass@techrd.example/a" }), "owner-1", NOW)).toThrow(/Preuve publique HTTP/); // never a credentials-carrying proof
    expect(() => validatePrProspect(prospectInput({ crmContactKey: "" }), "owner-1", NOW)).toThrow(/Contact CRM lié requis/); // a prospect without a CRM link is a refusal
    expect(() => validatePrProspect(prospectInput({ relevance: "" }), "owner-1", NOW)).toThrow(/Pertinence requise/);
    expect(() => validatePrProspect(prospectInput({ rationale: "" }), "owner-1", NOW)).toThrow(/Justification requise/);
    expect(() => validatePrProspect(prospectInput(), "", NOW)).toThrow(/Créateur requis/);
    expect(() => validatePrProspect(prospectInput(), "owner-1", "2026-12-14")).toThrow(/Horodatage ISO/);
    expect(PR_PROSPECTS_KEPT).toBeGreaterThan(0);
    expect(PR_PITCHES_KEPT).toBeGreaterThan(0);
  });

  it("requires an explicit confirmation before any pitch exists", () => {
    const prospect = validatePrProspect(prospectInput(), "owner-1", NOW);
    const pitch = validatePrPitch(pitchInput(), prospect, [], "owner-1", NOW);
    expect(pitch).toMatchObject({ id: "pitch-1", prospectId: "prsp-1", channel: "email", subject: "Acme CRM et votre article sur les CRM IA", status: "confirmed", withdrawnAt: null, withdrawnBy: null, confirmedBy: "owner-1", confirmedAt: NOW });
    expect(() => validatePrPitch(pitchInput({ confirmed: false }), prospect, [], "owner-1", NOW)).toThrow(/Confirmation explicite requise/); // explicit confirmation, never assumed
    expect(() => validatePrPitch(pitchInput({ confirmed: "yes" }), prospect, [], "owner-1", NOW)).toThrow(/Confirmation explicite requise/); // strictly true, never a truthy string
    expect(() => validatePrPitch(pitchInput({ prospectId: "prsp-2" }), prospect, [], "owner-1", NOW)).toThrow(/Pitch incohérent/); // a pitch is bound to its prospect
    expect(() => validatePrPitch(pitchInput({ channel: "carrier" }), prospect, [], "owner-1", NOW)).toThrow(/Canal requis/);
    expect(() => validatePrPitch(pitchInput({ subject: "" }), prospect, [], "owner-1", NOW)).toThrow(/Objet du pitch requis/);
    expect(() => validatePrPitch(pitchInput({ message: "" }), prospect, [], "owner-1", NOW)).toThrow(/Message du pitch requis/);
    expect(() => validatePrPitch(pitchInput(), prospect, [], "", NOW)).toThrow(/Confirmateur requis/);
  });

  it("enforces the anti-spam cadence: at most one pitch per prospect, ever", () => {
    const prospect = validatePrProspect(prospectInput(), "owner-1", NOW);
    const first = validatePrPitch(pitchInput(), prospect, [], "owner-1", NOW);
    expect(() => validatePrPitch(pitchInput({ id: "pitch-2" }), prospect, [first], "owner-1", NOW)).toThrow(/Politique anti-spam/); // one prospect, one pitch
    const corrected = validatePrPitch(pitchInput({ note: "Corrigé en place." }), prospect, [first], "owner-1", NOW);
    expect(corrected.note).toBe("Corrigé en place."); // re-confirming the same pitch id corrects in place
    expect(PR_PITCH_MAX_PER_PROSPECT).toBe(1);
    const secondProspect = validatePrProspect(prospectInput({ id: "prsp-2", outlet: "SaaS Weekly" }), "owner-1", NOW);
    expect(() => validatePrPitch(pitchInput({ id: "pitch-3", prospectId: "prsp-2" }), secondProspect, [first], "owner-1", NOW)).not.toThrow(); // the cadence is per prospect, never global
  });

  it("honors durable revocation: a revoked prospect never receives a pitch again", () => {
    const prospect = validatePrProspect(prospectInput(), "owner-1", NOW);
    const revoked = revokePrProspect(prospect, "owner-2", NOW, "Plus pertinent.");
    expect(revoked).toMatchObject({ id: "prsp-1", status: "revoked", revokedAt: NOW, revokedBy: "owner-2", revocationReason: "Plus pertinent." });
    expect(() => revokePrProspect(revoked, "owner-2", NOW)).toThrow(/Prospect déjà révoqué/); // revocation is durable, never re-revoked
    expect(() => validatePrPitch(pitchInput(), revoked, [], "owner-1", NOW)).toThrow(/Prospect révoqué/); // a revoked prospect never receives a new pitch
    expect(() => revokePrProspect(prospect, "", NOW)).toThrow(/Révocateur requis/);
    const silent = revokePrProspect(prospect, "owner-2", NOW);
    expect(silent.revocationReason).toBe(""); // revocable at any time, with or without a declared reason
  });

  it("withdraws a pitch durably without freeing the anti-spam slot", () => {
    const prospect = validatePrProspect(prospectInput(), "owner-1", NOW);
    const pitch = validatePrPitch(pitchInput(), prospect, [], "owner-1", NOW);
    const withdrawn = withdrawPrPitch(pitch, "owner-2", NOW);
    expect(withdrawn).toMatchObject({ id: "pitch-1", status: "withdrawn", withdrawnAt: NOW, withdrawnBy: "owner-2" });
    expect(() => withdrawPrPitch(withdrawn, "owner-2", NOW)).toThrow(/Pitch déjà retiré/); // withdrawal is one-shot, never re-withdrawn
    expect(() => validatePrPitch(pitchInput({ id: "pitch-2" }), prospect, [withdrawn], "owner-1", NOW)).toThrow(/Politique anti-spam/); // a withdrawn pitch keeps the slot consumed
    expect(() => withdrawPrPitch(pitch, "", NOW)).toThrow(/Retirant requis/);
  });

  it("summarizes the pipeline with versioned counters, never a rate", () => {
    const active = validatePrProspect(prospectInput(), "owner-1", NOW);
    const second = validatePrProspect(prospectInput({ id: "prsp-2", outlet: "SaaS Weekly" }), "owner-1", NOW);
    const revoked = revokePrProspect(validatePrProspect(prospectInput({ id: "prsp-3", outlet: "Old Digest" }), "owner-1", NOW), "owner-1", NOW);
    const confirmed = validatePrPitch(pitchInput(), active, [], "owner-1", NOW);
    const withdrawn = withdrawPrPitch(validatePrPitch(pitchInput({ id: "pitch-2", prospectId: "prsp-2" }), second, [], "owner-1", NOW), "owner-1", NOW);
    expect(prSummary([active, second, revoked], [confirmed, withdrawn])).toEqual({ version: DIGITAL_PR_VERSION, prospects: 3, activeProspects: 2, revokedProspects: 1, pitches: 2, withdrawnPitches: 1 });
    expect(prSummary([], [])).toEqual({ version: DIGITAL_PR_VERSION, prospects: 0, activeProspects: 0, revokedProspects: 0, pitches: 0, withdrawnPitches: 0 });
    expect(PR_NOTE).toContain("digital-pr-v1");
    expect(PR_NOTE).toContain("aucune prospection non sollicitée");
  });

  it("is deterministic: the same evidence and confirmations produce the same pipeline", () => {
    const build = () => {
      const prospect: PrProspect = validatePrProspect(prospectInput(), "owner-1", NOW);
      const pitch = validatePrPitch(pitchInput(), prospect, [], "owner-1", NOW);
      return JSON.stringify({ prospect, pitch, summary: prSummary([prospect], [pitch]) });
    };
    expect(build()).toBe(build());
  });
});
