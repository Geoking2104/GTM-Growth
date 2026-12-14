/** Journey identity console routes (G05.02): session/contact timeline and
 * lawful identity resolution over the G05.01 journey events. Every identity
 * link is explicit, justified by a documented basis and traceable; an
 * anonymous contact key stays anonymous absent such a link; contradictory
 * links are reported as a conflict and never auto-merged; revocation falls
 * back to anonymous; erasing a contact removes the contact, its links and
 * the identity from its events. The timeline is assembled only from the
 * tenant's own observed events — nothing is fetched, sent or published
 * from these routes. */
import type { ConsoleRoute } from "./util.js";
import { str } from "./util.js";
import { decisionPrincipal } from "./decision-context.js";
import {
  JOURNEY_IDENTITY_NOTE,
  buildTimeline,
  erasureManifest,
  resolveIdentity,
  validateJourneyContact,
  validateJourneyIdentityLink,
} from "./journey-identity.js";
import {
  deleteContact,
  deleteLink,
  getContact,
  getLink,
  listContacts,
  listLinks,
  scrubEventIdentities,
  upsertContact,
  upsertLink,
} from "./journey-identity-store.js";
import { listEvents } from "./journey-events-store.js";

export function journeyIdentityRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    { path: "/journey-identity/contact-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const contact = validateJourneyContact(ctx.body, actor, at());
      upsertContact(tenant.id, contact);
      return { contact, note: JOURNEY_IDENTITY_NOTE };
    } },

    { path: "/journey-identity/contact-list", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const links = listLinks(tenant.id);
      return {
        contacts: listContacts(tenant.id).map((contact) => ({
          ...contact,
          linkCount: links.filter((link) => link.contactId === contact.id && link.revokedAt === null).length,
        })),
        note: JOURNEY_IDENTITY_NOTE,
      };
    } },

    { path: "/journey-identity/link-save", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant, actor } = decisionPrincipal(ctx, true);
      const contactId = str(ctx.body.contactId as string);
      if (!contactId) throw new Error("Contact requis.");
      const contact = getContact(tenant.id, contactId);
      if (!contact) throw new Error("Contact introuvable pour ce tenant.");
      const link = validateJourneyIdentityLink(ctx.body, contact, actor, at());
      upsertLink(tenant.id, link);
      return { link, note: JOURNEY_IDENTITY_NOTE };
    } },

    { path: "/journey-identity/link-revoke", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const linkId = str(ctx.body.id as string);
      if (!linkId) throw new Error("Lien d'identité requis.");
      const link = getLink(tenant.id, linkId);
      if (!link) throw new Error("Lien d'identité introuvable pour ce tenant.");
      // Idempotent revocation: an already revoked link keeps its original
      // revocation date, and the key falls back to anonymous.
      if (link.revokedAt === null) {
        link.revokedAt = at();
        upsertLink(tenant.id, link);
      }
      return { link, note: JOURNEY_IDENTITY_NOTE };
    } },

    { path: "/journey-identity/resolve", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const contactKey = str(ctx.body.contactKey as string);
      if (!contactKey) throw new Error("Clé de contact requise.");
      return { resolution: resolveIdentity(listLinks(tenant.id), contactKey), note: JOURNEY_IDENTITY_NOTE };
    } },

    { path: "/journey-identity/timeline", needsUrl: false, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx);
      const contactKey = str(ctx.body.contactKey as string);
      if (!contactKey) throw new Error("Clé de contact requise.");
      return { timeline: buildTimeline(listEvents(tenant.id), listLinks(tenant.id), contactKey), note: JOURNEY_IDENTITY_NOTE };
    } },

    { path: "/journey-identity/contact-erase", needsUrl: false, adminOnly: true, handler: async (ctx) => {
      const { tenant } = decisionPrincipal(ctx, true);
      const contactId = str(ctx.body.contactId as string);
      if (!contactId) throw new Error("Contact requis.");
      const contact = getContact(tenant.id, contactId);
      if (!contact) throw new Error("Contact introuvable pour ce tenant.");
      /** The whole erasure is planned exactly before anything is removed:
       * every link of the contact and the identity of the events bound by
       * its still-active keys. */
      const manifest = erasureManifest(contact, listLinks(tenant.id), listEvents(tenant.id));
      const scrubbed = scrubEventIdentities(tenant.id, manifest.eventIds);
      for (const linkId of manifest.linkIds) deleteLink(tenant.id, linkId);
      deleteContact(tenant.id, contact.id);
      return { erased: { contact: contact.id, links: manifest.linkIds.length, eventsScrubbed: scrubbed }, note: JOURNEY_IDENTITY_NOTE };
    } },
  ];
}
