#!/usr/bin/env bash
# Deploy GTM Growth alongside OpenDPE and KayrosLab on the shared OVH VPS.
# Run as root after the repository has been updated in /opt/gtm-growth.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/gtm-growth}"
DEPLOY_DIR="${APP_DIR}/deploy/kayroslab-vps"
ENV_FILE="${DEPLOY_DIR}/.env.local"
COMPOSE_FILE="${DEPLOY_DIR}/docker-compose.prod.yml"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing ${ENV_FILE}. Copy .env.production.example to .env.local and set MCP_API_TOKEN first." >&2
  exit 1
fi

# Stable, independent secrets for the audit ledger and internal monitoring.
for name in AUDIT_DB_PASSWORD AUDIT_JOBS_SECRET METRICS_TOKEN; do
  if ! grep -q "^${name}=" "${ENV_FILE}"; then
    umask 077
    printf '\n%s=%s\n' "$name" "$(openssl rand -hex 32)" >> "${ENV_FILE}"
  fi
done

# Generate a stable, dedicated HMAC secret without exposing it in Actions logs.
# Existing values are never overwritten; disabling the feature still works.
if ! grep -q '^REPORT_ACCESS_SECRET=' "${ENV_FILE}"; then
  umask 077
  printf '\nREPORT_ACCESS_SECRET=%s\n' "$(openssl rand -hex 32)" >> "${ENV_FILE}"
  echo "Created persisted report-code signing secret."
fi

if [[ ! -f "${APP_DIR}/.secrets/service-account.json" ]]; then
  echo "Missing optional Google service account at ${APP_DIR}/.secrets/service-account.json." >&2
  echo "GA4, GSC and GTM connectors will not be available until it is installed." >&2
fi

cd "${APP_DIR}"
# A bind-mounted theme edit is invisible to Compose. Include its content digest
# in the service configuration so only theme changes recreate Keycloak and clear
# its production theme cache. The database and other applications are preserved.
GTM_THEME_REVISION="$(find deploy/kayroslab-vps/keycloak/themes -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d ' ' -f 1)"
export GTM_THEME_REVISION
compose=(docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}")
# Optional release image built on a trusted GitHub runner. Do not fetch npm
# dependencies or rebuild on the shared VPS. The normal manual path is unchanged.
if [[ -n "${GTM_PREBUILT_IMAGE:-}" ]]; then
  [[ "$GTM_PREBUILT_IMAGE" =~ ^gtm-growth-release:[0-9a-f]{40}$ ]] || { echo "Invalid release image tag." >&2; exit 1; }
  revision="$(git rev-parse HEAD)"
  [[ "$GTM_PREBUILT_IMAGE" == "gtm-growth-release:$revision" ]] || { echo "Release image does not match the checkout." >&2; exit 1; }
  [[ "$(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$GTM_PREBUILT_IMAGE")" == "$revision" ]] || { echo "Release image label mismatch." >&2; exit 1; }
  override="$(mktemp "${DEPLOY_DIR}/.release-compose.XXXXXX.yml")"
  trap 'rm -f "$override"' EXIT
  printf 'services:\n  gtm-growth:\n    image: %s\n  audit-worker:\n    image: %s\n' "$GTM_PREBUILT_IMAGE" "$GTM_PREBUILT_IMAGE" > "$override"
  compose+=(-f "$override")
  "${compose[@]}" config -q
  "${compose[@]}" up -d --no-build --pull never
  expected_id="$(docker image inspect --format '{{.Id}}' "$GTM_PREBUILT_IMAGE")"
  for service in gtm-growth audit-worker; do
    container="$("${compose[@]}" ps -q "$service")"
    [[ -n "$container" && "$(docker inspect --format '{{.Image}}' "$container")" == "$expected_id" ]] || { echo "Wrong image for $service" >&2; exit 1; }
  done
else
  "${compose[@]}" up -d --build --remove-orphans
fi
for attempt in $(seq 1 36); do
  if curl --max-time 5 -fsS http://127.0.0.1:4300/api/health/readiness >/dev/null; then break; fi
  if [ "$attempt" = 36 ]; then echo "Audit dependencies did not become ready." >&2; exit 1; fi
  sleep 5
done
# Wait for SSO after a changed theme, then check the public delivery rather than
# reporting success solely because Compose started the containers.
for attempt in $(seq 1 36); do
  if curl --max-time 5 -fsS http://127.0.0.1:8180/realms/gtm-growth/.well-known/openid-configuration >/dev/null; then break; fi
  if [ "$attempt" = 36 ]; then echo "Keycloak did not become ready." >&2; exit 1; fi
  sleep 5
done
"${compose[@]}" exec -T gtm-growth node --input-type=module < scripts/check-keycloak-brand.mjs
# Browser modules require a JavaScript MIME type; HTTP 200 alone can be a SPA
# fallback or an octet-stream download. Match the public bundle to this checkout.
STUDIO_JOINT_SHA256="$(sha256sum site/assets/vendor/joint-core/joint.js | cut -d ' ' -f 1)"
"${compose[@]}" exec -T \
  -e "STUDIO_JOINT_SHA256=${STUDIO_JOINT_SHA256}" gtm-growth \
  node --input-type=module < scripts/check-campaign-studio.mjs
"${compose[@]}" ps

# Print only the public identity of the Google service account (client_email is
# not a secret: the console already shows it under "Statut des accès"). The
# private key is never read into output. Failure here never fails the release.
"${compose[@]}" exec -T gtm-growth \
  node --input-type=commonjs -e 'try { const j = JSON.parse(require("fs").readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8")); console.log("Google service account (public identity): " + (j.client_email || "absent")); } catch { console.log("Google service account: absent"); }' || true
echo "GTM Growth containers updated. Verify: curl -fsS http://127.0.0.1:4300/health"
