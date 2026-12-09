/** Only infer an existing, unambiguous membership. Never choose among customers. */
export async function resolveWorkspace(loadMe, selected, remember) {
  let me = await loadMe(selected);
  if (!me.tenant && !selected && me.memberships?.length === 1) {
    const candidate = me.memberships[0].id;
    me = await loadMe(candidate);
    if (me.tenant?.id === candidate) remember(candidate);
  } else if (me.tenant) remember(me.tenant.id);
  return me;
}

/** Only the reports view can include a PDF basename as a third path segment. */
export function reportFileFromHash(hash) {
  const match = typeof hash === "string" && /^#overview\/reports\/([A-Za-z0-9_-][A-Za-z0-9_.-]{0,250}\.pdf)$/.exec(hash);
  return match && !match[1].includes("..") ? match[1] : null;
}

/** Preserve a Slack/console deep link across the OIDC round trip. The server
 * still authorizes the requested tenant before it becomes the active selection. */
export function workspaceHandoff(location, storage, now = Date.now()) {
  const key = "gtm-console-handoff", params = new URLSearchParams(location.search);
  const tenant = params.get("tenant");
  const validTenant = value => typeof value === "string" && /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(value);
  const validHash = value => typeof value === "string" && (/^#[a-z0-9_]+(?:\/[a-z0-9-]+)?$/.test(value) || Boolean(reportFileFromHash(value)));
  if (validTenant(tenant)) {
    const value = { tenant, hash: validHash(location.hash) ? location.hash : "#overview", expires: now + 600000 };
    storage.setItem(key, JSON.stringify(value)); return value;
  }
  try {
    const value = JSON.parse(storage.getItem(key) || "null");
    if (value && validTenant(value.tenant) && validHash(value.hash) && Number.isFinite(value.expires) && value.expires > now) return value;
  } catch { /* invalid pending intent cannot select a workspace */ }
  storage.removeItem(key); return null;
}
import { journeyContent } from '../journey-content.js';
import { DECISION_AREAS, DECISION_VIEWS, RETIRED_AREAS } from './decision-navigation.js';

/** A website feature choice survives sign-in without selecting a tenant or
 * granting access. Only known product destinations may be restored. */
export function featureHandoff(location, storage, now = Date.now()) {
  const key = 'gtm-console-feature-handoff';
  const { features } = journeyContent('en');
  const routes = new Set(features.flatMap(f => [f.route, f.next]).filter(route => route !== '#c-public-read'));
  routes.add('#portfolio');
  for (const area of DECISION_AREAS) {
    routes.add(`#${area.id}`);
    for (const view of DECISION_VIEWS[area.id] || []) routes.add(`#${area.id}/${view.id}`);
  }
  // Retired five-zone map deep links stay valid product destinations.
  for (const [area, views] of Object.entries(RETIRED_AREAS)) {
    routes.add(`#${area}`);
    for (const view of views) routes.add(`#${area}/${view}`);
  }
  try {
    if (location.hash === '#c-public-read') { storage.removeItem(key); return null; }
    if (routes.has(location.hash) && !new URLSearchParams(location.search).has('code')) {
      const value = { hash: location.hash, expires: now + 600000 };
      storage.setItem(key, JSON.stringify(value)); return value;
    }
    const value = JSON.parse(storage.getItem(key) || 'null');
    if (value && routes.has(value.hash) && Number.isFinite(value.expires) && value.expires > now) return value;
    storage.removeItem(key);
  } catch { /* Storage is optional; normal sign-in still works. */ }
  return null;
}
