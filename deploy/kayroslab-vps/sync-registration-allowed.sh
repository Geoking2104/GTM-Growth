#!/usr/bin/env bash
# Explicit maintenance: enable self-registration on the existing `gtm-growth`
# realm, without restarting SSO and without touching any other realm setting.
# Existing service-account credentials stay inside the application container.
set -euo pipefail
APP_DIR="${APP_DIR:-/opt/gtm-growth}"
DEPLOY_DIR="${APP_DIR}/deploy/kayroslab-vps"
COMPOSE=(docker compose --env-file "${DEPLOY_DIR}/.env.local" -f "${DEPLOY_DIR}/docker-compose.prod.yml")
# Test-only override: REGISTRATION_DOCKER_CMD replaces "docker compose …" (e.g. with a fake).
if [ -n "${REGISTRATION_DOCKER_CMD:-}" ]; then
  read -r -a COMPOSE <<< "${REGISTRATION_DOCKER_CMD}"
fi
"${COMPOSE[@]}" exec -T gtm-growth node --input-type=module <<'KEYCLOAK'
import { KeycloakAdmin, keycloakAdminFromEnv } from './dist/tenants/keycloak-admin.js';

const REALM_PATH = '/gtm-growth';
const config = keycloakAdminFromEnv();
if (!config) throw new Error('Existing Keycloak provisioner credentials are not configured.');
const admin = new KeycloakAdmin({
  ...config,
  fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) }),
});

// Stable snapshot of every top-level realm field except registrationAllowed.
// Values are never printed; only the names of differing fields are reported.
const snapshot = (rep) => {
  const out = {};
  for (const key of Object.keys(rep ?? {}).sort()) {
    if (key === 'registrationAllowed') continue;
    out[key] = JSON.stringify(rep[key]);
  }
  return out;
};
const diffKeys = (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]).sort();
};

const before = (await admin.call('GET', REALM_PATH)).data;
if (!before || before.realm !== 'gtm-growth') throw new Error('Unexpected realm representation; refusing to update.');
console.log(`gtm-growth previous registrationAllowed: ${before.registrationAllowed === true}`);

if (before.registrationAllowed !== true) {
  // Partial representation: Keycloak 26 only applies the fields present in the
  // body, so sending just registrationAllowed leaves SMTP, themes, clients,
  // DCR trusted hosts and every other setting untouched.
  await admin.call('PUT', REALM_PATH, { registrationAllowed: true });
}

const after = (await admin.call('GET', REALM_PATH)).data;
if (after?.registrationAllowed !== true) throw new Error('registrationAllowed verification failed');
const changed = diffKeys(snapshot(before), snapshot(after));
if (changed.length) {
  throw new Error(`Other realm fields changed unexpectedly: ${changed.join(', ')}`);
}
console.log(`gtm-growth verified registrationAllowed: ${after.registrationAllowed === true}`);
console.log('Other realm fields unchanged (compared field by field, values not printed).');
KEYCLOAK
