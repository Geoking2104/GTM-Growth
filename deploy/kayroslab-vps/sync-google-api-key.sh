#!/usr/bin/env bash
# Write GOOGLE_API_KEY from stdin into deploy/kayroslab-vps/.env.local, then
# recreate the gtm-growth service so PageSpeed and CrUX can use it.
# The value is never printed, logged, or passed as a command-line argument.
# Intended to run on the VPS after git ff-only to main.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/gtm-growth}"
DEPLOY_DIR="${APP_DIR}/deploy/kayroslab-vps"
ENV_FILE="${ENV_FILE:-${DEPLOY_DIR}/.env.local}"
COMPOSE_FILE="${COMPOSE_FILE:-${DEPLOY_DIR}/docker-compose.prod.yml}"
SKIP_RESTART="${SKIP_RESTART:-false}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing ${ENV_FILE}; refusing to continue." >&2
  exit 1
fi

# Read the key from stdin only. Strip a single trailing newline. Reject empty
# input, NULs, CRs, internal newlines, and characters that would break a .env
# line. Never print the value or its length.
status=0
python3 - "$ENV_FILE" 3<&0 <<'PY' || status=$?
import sys
from pathlib import Path

path = Path(sys.argv[1])
data = __import__("os").fdopen(3, "rb").read()
if data.endswith(b"\r\n"):
    data = data[:-2]
elif data.endswith(b"\n"):
    data = data[:-1]
if not data:
    print("GOOGLE_API_KEY is empty; leaving .env.local unchanged.", file=sys.stderr)
    raise SystemExit(2)
if b"\0" in data or b"\n" in data or b"\r" in data:
    print("GOOGLE_API_KEY has unsupported characters; leaving .env.local unchanged.", file=sys.stderr)
    raise SystemExit(3)
try:
    value = data.decode("ascii")
except UnicodeDecodeError:
    print("GOOGLE_API_KEY has unsupported characters; leaving .env.local unchanged.", file=sys.stderr)
    raise SystemExit(3)
if not all(c.isalnum() or c in "-_" for c in value):
    print("GOOGLE_API_KEY has unsupported characters; leaving .env.local unchanged.", file=sys.stderr)
    raise SystemExit(3)

text = path.read_text()
lines = text.splitlines()
out, found = [], False
for line in lines:
    if line.startswith("GOOGLE_API_KEY="):
        out.append("GOOGLE_API_KEY=" + value)
        found = True
    else:
        out.append(line)
if not found:
    out.append("GOOGLE_API_KEY=" + value)
tmp = path.with_name(path.name + ".tmp")
tmp.write_text("\n".join(out) + "\n")
tmp.chmod(0o600)
tmp.replace(path)
path.chmod(0o600)
PY

if [[ "$status" -ne 0 ]]; then
  exit "$status"
fi

if [[ "$SKIP_RESTART" != true ]]; then
  if [[ ! -f "$COMPOSE_FILE" ]]; then
    echo "Missing ${COMPOSE_FILE}; .env.local was updated but the service was not recreated." >&2
    exit 1
  fi
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --no-deps --force-recreate gtm-growth
fi

echo "GOOGLE_API_KEY updated"
