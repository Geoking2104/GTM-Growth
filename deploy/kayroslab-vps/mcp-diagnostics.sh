#!/usr/bin/env bash
# Read-only nginx / Keycloak diagnostics for MCP OAuth discovery. Never prints secrets.
set -euo pipefail
HOURS="${MCP_LOG_HOURS:-12}"
S=()
if [[ "$(id -u)" -ne 0 ]]; then S=(sudo -n); fi

redact() {
  python3 - "$HOURS" <<'PY'
import re, sys
hours = int(sys.argv[1])
# This helper is also used as a line filter on stdin.
tokenish = re.compile(r'(?i)(access_token|refresh_token|id_token|client_secret|authorization=bearer|code=)([^\s&"]+)')
query = re.compile(r'(\?|&)(code|state|session_state|access_token|refresh_token)=[^&\s]+')
for raw in sys.stdin:
    line = tokenish.sub(lambda m: m.group(1) + "[REDACTED]", raw)
    line = query.sub(lambda m: m.group(1) + m.group(2) + "=[REDACTED]", line)
    sys.stdout.write(line)
PY
}

echo "=== MCP diagnostics ($(date -u +%Y-%m-%dT%H:%M:%SZ), last ${HOURS}h, secrets redacted) ==="

echo
echo "=== nginx access: /mcp and /.well-known (method path status time ua) ==="
# Prefer vhost logs, fall back to the default access log.
logs=()
for candidate in \
  /var/log/nginx/gtm.kayroslab.com.access.log \
  /var/log/nginx/access.log \
  /var/log/nginx/access.log.1; do
  if "${S[@]}" test -f "$candidate"; then logs+=("$candidate"); fi
done
if [[ ${#logs[@]} -eq 0 ]]; then
  echo "No nginx access log found"
else
  # awk: print time, ip, method, path-without-query, status, request_time, ua — no cookies
  "${S[@]}" awk -v hours="$HOURS" '
    BEGIN { cutoff = systime() - hours*3600 }
    $0 ~ /\/mcp|\/\.well-known\// {
      # common combined / timed format: ip - - [date] "METHOD path proto" status ...
      line=$0
      # skip obvious health-only noise later
      print line
    }
  ' "${logs[@]}" 2>/dev/null | python3 - "$HOURS" <<'PY' | tail -n 400
import re, sys, datetime
hours = int(sys.argv[1])
cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=hours)
# nginx date: 28/Nov/2026:19:00:01 +0000
date_re = re.compile(r"\[(\d{2})/([A-Za-z]{3})/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+\-]\d{4})\]")
req_re = re.compile(r'"([A-Z]+) ([^" ?]+)[^"]*" (\d{3})')
ua_re = re.compile(r'"([^"]*)"\s*$')
months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
tokenish = re.compile(r'(?i)(access_token|refresh_token|id_token|client_secret|authorization=bearer|code=)([^\s&"]+)')
count = 0
for raw in sys.stdin:
    raw = tokenish.sub(lambda m: m.group(1) + "[REDACTED]", raw)
    dm = date_re.search(raw)
    if not dm:
        continue
    day, mon, year, hh, mm, ss, tz = dm.groups()
    try:
        when = datetime.datetime.strptime(f"{day}/{mon}/{year}:{hh}:{mm}:{ss} {tz}", "%d/%b/%Y:%H:%M:%S %z")
    except ValueError:
        continue
    if when < cutoff:
        continue
    rm = req_re.search(raw)
    if not rm:
        continue
    method, path, status = rm.group(1), rm.group(2), rm.group(3)
    if not (path.startswith("/mcp") or "/.well-known/" in path or path.startswith("/sse") or path.startswith("/messages")):
        continue
    ip = raw.split()[0]
    ua = ""
    quotes = re.findall(r'"([^"]*)"', raw)
    if quotes:
        ua = quotes[-1][:180]
    # request_time is often the last numeric field
    times = re.findall(r"\s(\d+\.\d+)\s*$", raw)
    rtime = times[-1] if times else "?"
    print(f"{when.isoformat()} {ip} {method} {path} {status} time={rtime} ua={ua}")
    count += 1
print(f"--- {count} matching request(s) ---")
PY
fi

echo
echo "=== nginx error log (mcp / well-known / upstream, last ${HOURS}h if dated) ==="
for candidate in /var/log/nginx/error.log /var/log/nginx/gtm.kayroslab.com.error.log; do
  if "${S[@]}" test -f "$candidate"; then
    echo "-- $candidate --"
    "${S[@]}" grep -Ei 'mcp|well-known|upstream timed|connect\\(\\) failed' "$candidate" | tail -n 80 | python3 -c '
import re,sys
tok=re.compile(r"(?i)(access_token|refresh_token|authorization: bearer )\\S+")
for line in sys.stdin:
    print(tok.sub(lambda m: m.group(1)+"[REDACTED]", line), end="")
'
  fi
done

echo
echo "=== Keycloak logs: client registration / trusted host (redacted) ==="
# docker compose service name from previous deploys
if command -v docker >/dev/null 2>&1; then
  cid="$(docker ps --format '{{.ID}} {{.Names}}' | awk 'tolower($0) ~ /keycloak/ && tolower($0) !~ /keycloak-db/ {print $1; exit}')"
  if [[ -n "${cid:-}" ]]; then
    echo "container=$cid"
    docker logs --since "${HOURS}h" "$cid" 2>&1 | python3 <<'PY'
import re, sys
keep = re.compile(r"client[- ]registration|ClientRegistration|trusted.host|trusted host|redirect_uri|redirect_uris|Dynamic Client|invalid_client_metadata|403|401|register", re.I)
secret = re.compile(r'(?i)("?(?:access_token|refresh_token|client_secret|authorization|code)"?\s*[:=]\s*)("?)([^,"\s]+)\2')
uri = re.compile(r'(https?://[^\s"<>]+|cursor://[^\s"<>]+)')
printed = 0
uris = []
for line in sys.stdin:
    if not keep.search(line):
        continue
    line = secret.sub(lambda m: m.group(1) + (m.group(2) or "") + "[REDACTED]" + (m.group(2) or ""), line)
    for match in uri.findall(line):
        # keep host + path, drop query
        uris.append(match.split("?", 1)[0][:200])
    print(line[:800].rstrip())
    printed += 1
    if printed >= 200:
        break
print(f"--- {printed} matching log line(s) ---")
# unique redirect-like URIs
uniq = []
for item in uris:
    if item not in uniq:
        uniq.append(item)
if uniq:
    print("=== URIs mentioned (query stripped) ===")
    for item in uniq[:80]:
        print(item)
PY
  else
    echo "No Keycloak container found"
  fi
else
  echo "docker not available"
fi
echo "=== end diagnostics ==="
