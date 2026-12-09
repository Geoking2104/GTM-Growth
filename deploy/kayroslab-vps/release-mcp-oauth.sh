#!/usr/bin/env bash
# Production helper for MCP OAuth (#103): env keys, nginx well-known path, Keycloak script.
# Never prints secret values. Intended to run on the VPS after git ff-only to main.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/gtm-growth}"
DEPLOY_DIR="${APP_DIR}/deploy/kayroslab-vps"
ENV_FILE="${DEPLOY_DIR}/.env.local"
NGINX_LIVE="${NGINX_LIVE:-/etc/nginx/sites-available/gtm.kayroslab.com}"
APPLY_KEYCLOAK=false
RELOAD_NGINX=false
ENSURE_ENV=true

for arg in "$@"; do
  case "$arg" in
    --apply-keycloak=true|--apply-keycloak) APPLY_KEYCLOAK=true ;;
    --apply-keycloak=false) APPLY_KEYCLOAK=false ;;
    --nginx=true|--nginx) RELOAD_NGINX=true ;;
    --nginx=false) RELOAD_NGINX=false ;;
    --ensure-env=false) ENSURE_ENV=false ;;
    --ensure-env=true|--ensure-env) ENSURE_ENV=true ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done

S=()
if [[ "$(id -u)" -ne 0 ]]; then
  S=(sudo -n)
fi

present() {
  local key="$1"
  [[ -f "$ENV_FILE" ]] && grep -q "^${key}=" "$ENV_FILE"
}

# Read a value from .env.local without printing it. Supports optional quotes.
read_env() {
  local key="$1"
  python3 - "$ENV_FILE" "$key" <<'PY'
import sys
from pathlib import Path
path, key = Path(sys.argv[1]), sys.argv[2]
if not path.is_file():
    raise SystemExit(0)
for raw in path.read_text().splitlines():
    if raw.startswith(key + "="):
        value = raw[len(key) + 1:]
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        sys.stdout.write(value)
        break
PY
}

set_env_line() {
  local key="$1" value="$2"
  umask 077
  python3 - "$ENV_FILE" "$key" "$value" <<'PY'
import sys
from pathlib import Path
path, key, value = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
text = path.read_text() if path.is_file() else ""
lines = text.splitlines()
out, found = [], False
for line in lines:
    if line.startswith(key + "="):
        out.append(f"{key}={value}")
        found = True
    else:
        out.append(line)
if not found:
    if out and out[-1] != "":
        out.append("")
    out.append(f"{key}={value}")
path.write_text("\n".join(out) + "\n")
path.chmod(0o600)
PY
}

if [[ "$ENSURE_ENV" == true ]]; then
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Missing ${ENV_FILE}; refusing to continue." >&2
    exit 1
  fi
  if present MCP_RESOURCE; then
    echo "MCP_RESOURCE: already set"
  else
    set_env_line MCP_RESOURCE "https://gtm.kayroslab.com/mcp"
    echo "MCP_RESOURCE: added default public resource URL"
  fi
  if present MCP_PUBLIC_ORIGIN; then
    echo "MCP_PUBLIC_ORIGIN: already set"
  else
    set_env_line MCP_PUBLIC_ORIGIN "https://gtm.kayroslab.com"
    echo "MCP_PUBLIC_ORIGIN: added default public origin"
  fi
  # Keep the operator static bearer enabled (existing Mistral workspace connector).
  set_env_line MCP_STATIC_TOKEN_ENABLED true
  echo "MCP_STATIC_TOKEN_ENABLED: true"
fi

if [[ "$RELOAD_NGINX" == true ]]; then
  patcher="${DEPLOY_DIR}/patch-nginx-mcp-metadata.py"
  if [[ ! -f "$patcher" ]]; then
    echo "Missing ${patcher}" >&2
    exit 1
  fi
  mapfile -t candidates < <(
    {
      [[ -e "$NGINX_LIVE" ]] && printf '%s\n' "$NGINX_LIVE"
      "${S[@]}" ls /etc/nginx/sites-available/gtm.kayroslab.com /etc/nginx/sites-enabled/gtm.kayroslab.com 2>/dev/null || true
      "${S[@]}" grep -lR --include='*.conf' --include='gtm.kayroslab.com' -E 'gtm\.kayroslab\.com' /etc/nginx/sites-available /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null || true
    } | awk 'NF && !seen[$0]++'
  )
  if [[ ${#candidates[@]} -eq 0 ]]; then
    echo "No nginx vhost mentioning gtm.kayroslab.com was found." >&2
    exit 1
  fi
  echo "Nginx candidate files:"
  for file in "${candidates[@]}"; do
    echo "  $file"
  done
  stamp="$(date +%Y%m%d-%H%M%S)"
  patched=0
  declare -A seen_real=()
  for file in "${candidates[@]}"; do
    [[ -e "$file" ]] || continue
    real="$("${S[@]}" realpath "$file")"
    if [[ -n "${seen_real[$real]:-}" ]]; then
      echo "Skipping $file (same file as ${seen_real[$real]})"
      continue
    fi
    seen_real[$real]="$file"
    backup="/root/nginx-$(basename "$real").${stamp}"
    "${S[@]}" cp -a "$real" "$backup"
    echo "Nginx backup: ${backup} (from ${file})"
    tmp="$(mktemp)"
    "${S[@]}" cat "$real" > "$tmp"
    set +e
    python3 "$patcher" --write "$tmp"
    status=$?
    set -e
    if [[ "$status" -ne 0 ]]; then
      echo "Failed to patch ${file}; left live file unchanged (backup ${backup})." >&2
      rm -f "$tmp"
      exit "$status"
    fi
    "${S[@]}" cp "$tmp" "$real"
    rm -f "$tmp"
    patched=$((patched + 1))
  done
  if [[ "$patched" -eq 0 ]]; then
    echo "No nginx vhost file could be patched." >&2
    exit 1
  fi

  # RFC 8414 path-insert on auth.kayroslab.com (Keycloak). Same stamp, same rollback.
  auth_patcher="${DEPLOY_DIR}/patch-nginx-auth-discovery.py"
  if [[ -f "$auth_patcher" ]]; then
    mapfile -t auth_candidates < <(
      {
        printf '%s\n' /etc/nginx/sites-available/auth.kayroslab.com /etc/nginx/sites-enabled/auth.kayroslab.com
        "${S[@]}" grep -lR --include='*.conf' --include='auth.kayroslab.com' -E 'auth\.kayroslab\.com' /etc/nginx/sites-available /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null || true
      } | awk 'NF && !seen[$0]++'
    )
    echo "Auth nginx candidate files:"
    for file in "${auth_candidates[@]}"; do
      echo "  $file"
    done
    auth_patched=0
    for file in "${auth_candidates[@]}"; do
      [[ -e "$file" ]] || continue
      real="$("${S[@]}" realpath "$file")"
      if [[ -n "${seen_real[$real]:-}" ]]; then
        echo "Skipping $file (same file as ${seen_real[$real]})"
        continue
      fi
      seen_real[$real]="$file"
      backup="/root/nginx-$(basename "$real").${stamp}"
      "${S[@]}" cp -a "$real" "$backup"
      echo "Nginx backup: ${backup} (from ${file})"
      tmp="$(mktemp)"
      "${S[@]}" cat "$real" > "$tmp"
      set +e
      python3 "$auth_patcher" --write "$tmp"
      status=$?
      set -e
      if [[ "$status" -ne 0 ]]; then
        echo "Failed to patch ${file}; left live file unchanged (backup ${backup})." >&2
        rm -f "$tmp"
        exit "$status"
      fi
      "${S[@]}" cp "$tmp" "$real"
      rm -f "$tmp"
      auth_patched=$((auth_patched + 1))
      candidates+=("$file")
    done
    if [[ "$auth_patched" -eq 0 ]]; then
      echo "No auth.kayroslab.com vhost could be patched." >&2
      exit 1
    fi
  else
    echo "Missing ${auth_patcher}; skipping Keycloak path-insert nginx patch." >&2
  fi

  # Timed access logs (request_time + upstream_response_time) on GTM and Keycloak only.
  timed_format="${DEPLOY_DIR}/nginx-gtm-timed-access.conf"
  timed_patcher="${DEPLOY_DIR}/patch-nginx-timed-access.py"
  if [[ -f "$timed_format" ]]; then
    "${S[@]}" cp "$timed_format" /etc/nginx/conf.d/gtm-timed-access.conf
    echo "Installed /etc/nginx/conf.d/gtm-timed-access.conf"
  fi
  if [[ -f "${DEPLOY_DIR}/logrotate-gtm-kayroslab" ]]; then
    "${S[@]}" cp "${DEPLOY_DIR}/logrotate-gtm-kayroslab" /etc/logrotate.d/gtm-kayroslab
  fi
  if [[ -f "$timed_patcher" ]]; then
    mapfile -t timed_candidates < <(
      {
        printf '%s\n' /etc/nginx/sites-available/gtm.kayroslab.com /etc/nginx/sites-available/auth.kayroslab.com
        printf '%s\n' /etc/nginx/sites-enabled/gtm.kayroslab.com /etc/nginx/sites-enabled/auth.kayroslab.com
      } | awk 'NF && !seen[$0]++'
    )
    for file in "${timed_candidates[@]}"; do
      [[ -e "$file" ]] || continue
      real="$("${S[@]}" realpath "$file")"
      backup="/root/nginx-$(basename "$real").${stamp}"
      if ! "${S[@]}" test -f "$backup"; then
        "${S[@]}" cp -a "$real" "$backup"
        echo "Nginx backup: ${backup} (from ${file})"
      fi
      if [[ -n "${seen_real[$real]:-}" && "${seen_real[$real]}" != "$file" ]]; then
        echo "Skipping timed-access $file (same file as ${seen_real[$real]})"
        continue
      fi
      seen_real[$real]="$file"
      tmp="$(mktemp)"
      "${S[@]}" cat "$real" > "$tmp"
      set +e
      python3 "$timed_patcher" --write "$tmp"
      status=$?
      set -e
      if [[ "$status" -ne 0 ]]; then
        echo "Failed to add timed access_log on ${file}; left live file unchanged." >&2
        rm -f "$tmp"
        exit "$status"
      fi
      "${S[@]}" cp "$tmp" "$real"
      rm -f "$tmp"
      candidates+=("$file")
    done
  fi

  # Static delivery on gtm.kayroslab.com only: gzip, UTF-8, Cache-Control by type.
  static_map="${DEPLOY_DIR}/nginx-gtm-static-cache.conf"
  static_snippet="${DEPLOY_DIR}/nginx-gtm-static.conf"
  static_patcher="${DEPLOY_DIR}/patch-nginx-static-delivery.py"
  static_installed=()
  if [[ -f "$static_map" && -f "$static_snippet" && -f "$static_patcher" ]]; then
    for pair in "${static_map}:/etc/nginx/conf.d/gtm-static-cache.conf" "${static_snippet}:/etc/nginx/snippets/gtm-static.conf"; do
      src="${pair%%:*}"; dst="${pair#*:}"
      if "${S[@]}" test -f "$dst"; then
        "${S[@]}" cp -a "$dst" "/root/nginx-$(basename "$dst").${stamp}"
      else
        static_installed+=("$dst")
      fi
      "${S[@]}" mkdir -p "$(dirname "$dst")"
      "${S[@]}" cp "$src" "$dst"
      echo "Installed ${dst}"
    done
    for file in /etc/nginx/sites-available/gtm.kayroslab.com /etc/nginx/sites-enabled/gtm.kayroslab.com; do
      [[ -e "$file" ]] || continue
      real="$("${S[@]}" realpath "$file")"
      backup="/root/nginx-$(basename "$real").${stamp}"
      if ! "${S[@]}" test -f "$backup"; then
        "${S[@]}" cp -a "$real" "$backup"
        echo "Nginx backup: ${backup} (from ${file})"
      fi
      tmp="$(mktemp)"
      "${S[@]}" cat "$real" > "$tmp"
      set +e
      python3 "$static_patcher" --write "$tmp"
      status=$?
      set -e
      if [[ "$status" -ne 0 ]]; then
        echo "Failed to include the static delivery snippet on ${file}; left live file unchanged." >&2
        rm -f "$tmp"
        for dst in "${static_installed[@]}"; do "${S[@]}" rm -f "$dst"; done
        exit "$status"
      fi
      "${S[@]}" cp "$tmp" "$real"
      rm -f "$tmp"
      candidates+=("$file")
      break
    done
  fi

  if ! "${S[@]}" nginx -t; then
    echo "nginx -t failed; restoring backups from ${stamp}" >&2
    for file in "${candidates[@]}"; do
      backup="/root/nginx-$(basename "$file").${stamp}"
      if "${S[@]}" test -f "$backup"; then
        "${S[@]}" cp -a "$backup" "$file"
      fi
    done
    # Remove snippets that did not exist before this release; restore replaced ones.
    for dst in "${static_installed[@]:-}"; do [[ -n "$dst" ]] && "${S[@]}" rm -f "$dst"; done
    for dst in /etc/nginx/conf.d/gtm-static-cache.conf /etc/nginx/snippets/gtm-static.conf; do
      backup="/root/nginx-$(basename "$dst").${stamp}"
      if "${S[@]}" test -f "$backup"; then "${S[@]}" cp -a "$backup" "$dst"; fi
    done
    "${S[@]}" nginx -t || true
    exit 1
  fi
  "${S[@]}" systemctl reload nginx
  echo "nginx reloaded"
  probe_ok=0
  for attempt in 1 2 3 4 5; do
    if curl -fsS --max-time 8 -H "Accept: application/json" \
        --resolve auth.kayroslab.com:443:127.0.0.1 \
        "https://auth.kayroslab.com/.well-known/oauth-authorization-server/realms/gtm-growth" \
        | python3 -c 'import json,sys; d=json.load(sys.stdin); assert "issuer" in d and "registration_endpoint" in d, list(d)[:8]'; then
      probe_ok=1
      break
    fi
    echo "Path-insert probe attempt ${attempt} failed; retrying..."
    sleep 1
  done
  if [[ "$probe_ok" -ne 1 ]]; then
    echo "Path-insert discovery probe failed after reload." >&2
    exit 1
  fi
  echo "Keycloak RFC 8414 path-insert discovery: ok"
fi

if [[ "$APPLY_KEYCLOAK" == true ]]; then
  export ALLOW_PROD_KEYCLOAK=yes
  export REALM="${REALM:-gtm-growth}"
  export MCP_RESOURCE="${MCP_RESOURCE:-https://gtm.kayroslab.com/mcp}"
  export KEYCLOAK_URL="${KEYCLOAK_URL:-http://127.0.0.1:8180}"
  export MCP_DCR_TRUSTED_HOSTS="${MCP_DCR_TRUSTED_HOSTS:-callback.mistral.ai,chat.mistral.ai,console.mistral.ai,www.cursor.com,cursor.com,localhost,anysphere.cursor-mcp}"

  if present KEYCLOAK_ADMIN_CLIENT_ID && present KEYCLOAK_ADMIN_CLIENT_SECRET; then
    export KEYCLOAK_ADMIN_CLIENT_ID="$(read_env KEYCLOAK_ADMIN_CLIENT_ID)"
    export KEYCLOAK_ADMIN_CLIENT_SECRET="$(read_env KEYCLOAK_ADMIN_CLIENT_SECRET)"
    if present KEYCLOAK_ADMIN_REALM; then
      export KEYCLOAK_ADMIN_REALM="$(read_env KEYCLOAK_ADMIN_REALM)"
    else
      export KEYCLOAK_ADMIN_REALM="${REALM}"
    fi
    echo "Keycloak auth: service account client id is present (value not printed)"
  elif present KEYCLOAK_ADMIN && present KEYCLOAK_ADMIN_PASSWORD; then
    export KEYCLOAK_ADMIN="$(read_env KEYCLOAK_ADMIN)"
    export KEYCLOAK_ADMIN_PASSWORD="$(read_env KEYCLOAK_ADMIN_PASSWORD)"
    echo "Keycloak auth: admin username is present (value not printed)"
  elif present KC_BOOTSTRAP_ADMIN_USERNAME && present KC_BOOTSTRAP_ADMIN_PASSWORD; then
    export KEYCLOAK_ADMIN="$(read_env KC_BOOTSTRAP_ADMIN_USERNAME)"
    export KEYCLOAK_ADMIN_PASSWORD="$(read_env KC_BOOTSTRAP_ADMIN_PASSWORD)"
    echo "Keycloak auth: bootstrap admin username is present (value not printed)"
  else
    echo "KEYCLOAK_CREDENTIALS_MISSING" >&2
    echo "Needed in ${ENV_FILE} (one of):" >&2
    echo "  - KEYCLOAK_ADMIN_CLIENT_ID and KEYCLOAK_ADMIN_CLIENT_SECRET (recommended: gtm-provisioner, with manage-realm and manage-clients)" >&2
    echo "  - or KEYCLOAK_ADMIN and KEYCLOAK_ADMIN_PASSWORD (master admin)" >&2
    echo "No Keycloak secret was printed or changed." >&2
    exit 4
  fi

  # Do not pass --test: that would create local fixture users.
  bash "${DEPLOY_DIR}/keycloak/mcp-oauth/apply-mcp-oauth.sh"
  echo "Keycloak MCP OAuth script applied to realm ${REALM}"
fi
