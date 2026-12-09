#!/usr/bin/env bash
# Read-only nginx / Keycloak diagnostics for MCP OAuth discovery. Never prints secrets.
# Always exits 0 from the log parsers so a SIGPIPE or empty match cannot fail the run.
set -u
HOURS="${MCP_LOG_HOURS:-12}"
S=()
if [[ "$(id -u)" -ne 0 ]]; then S=(sudo -n); fi

echo "=== MCP diagnostics ($(date -u +%Y-%m-%dT%H:%M:%SZ), last ${HOURS}h, secrets redacted) ==="

python3 - "$HOURS" <<'PY'
import datetime, os, re, subprocess, sys

hours = int(sys.argv[1])
cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=hours)
sudo = [] if os.geteuid() == 0 else ["sudo", "-n"]

tokenish = re.compile(
    r"(?i)(access_token|refresh_token|id_token|client_secret|authorization=bearer|authorization: bearer |code=)([^\s&\"]+)"
)
query = re.compile(r"(\?|&)(code|state|session_state|access_token|refresh_token)=[^&\s]+")
date_re = re.compile(r"\[(\d{2})/([A-Za-z]{3})/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+\-]\d{4})\]")
req_re = re.compile(r'"([A-Z]+) ([^" ?]+)[^"]*" (\d{3})')
iso_re = re.compile(r"(20\d{2}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})")

def redact(line: str) -> str:
    line = tokenish.sub(lambda m: m.group(1) + "[REDACTED]", line)
    return query.sub(lambda m: m.group(1) + m.group(2) + "=[REDACTED]", line)

def exists(path: str) -> bool:
    try:
        subprocess.check_call(sudo + ["test", "-f", path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return True
    except Exception:
        return False

def iter_lines(path: str):
    try:
        proc = subprocess.Popen(sudo + ["cat", path], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        assert proc.stdout is not None
        for line in proc.stdout:
            yield line
        proc.wait()
    except Exception as exc:
        print(f"(could not read {path}: {type(exc).__name__})")

def parse_nginx_date(raw: str):
    dm = date_re.search(raw)
    if not dm:
        return None
    day, mon, year, hh, mm, ss, tz = dm.groups()
    try:
        return datetime.datetime.strptime(f"{day}/{mon}/{year}:{hh}:{mm}:{ss} {tz}", "%d/%b/%Y:%H:%M:%S %z")
    except ValueError:
        return None

interesting = re.compile(
    r"/mcp|/\.well-known/|clients-registrations|/sse|/messages|oauth-authorization-server|openid-configuration"
)

print("\n=== nginx access logs (method path status time ua) ===")
log_candidates = [
    "/var/log/nginx/gtm.kayroslab.com.access.log",
    "/var/log/nginx/auth.kayroslab.com.access.log",
    "/var/log/nginx/access.log",
    "/var/log/nginx/access.log.1",
]
try:
    listing = subprocess.check_output(sudo + ["ls", "-1", "/var/log/nginx"], text=True, stderr=subprocess.DEVNULL)
    for name in listing.splitlines():
        path = f"/var/log/nginx/{name}"
        if "access" in name and path not in log_candidates:
            log_candidates.append(path)
except Exception:
    pass
found = [p for p in log_candidates if exists(p)]
if not found:
    # list whatever is in /var/log/nginx
    try:
        listing = subprocess.check_output(sudo + ["ls", "-1", "/var/log/nginx"], text=True, stderr=subprocess.DEVNULL)
        print("No named access log matched. Files in /var/log/nginx:")
        print(listing.strip() or "(empty)")
    except Exception:
        print("No nginx access log found and /var/log/nginx could not be listed")
else:
    print("log files:")
    for path in found:
        print(f"  {path}")
    count = 0
    shown = 0
    raw_fallback = []
    for path in found:
        for raw in iter_lines(path):
            if not interesting.search(raw):
                continue
            line = redact(raw.rstrip("\n"))
            when = parse_nginx_date(line)
            if when is None:
                raw_fallback.append(f"{path}: {line[:400]}")
                continue
            if when < cutoff:
                continue
            rm = req_re.search(line)
            if not rm:
                raw_fallback.append(f"{when.isoformat()} {path}: {line[:400]}")
                continue
            method, path_only, status = rm.group(1), rm.group(2), rm.group(3)
            ip = line.split()[0] if line.split() else "?"
            quotes = re.findall(r'"([^"]*)"', line)
            ua = quotes[-1][:180] if quotes else ""
            bm = re.search(r'"\s+(\d{3})\s+(\d+)\s+"', line)
            bytes_sent = bm.group(2) if bm else "?"
            hm = re.search(r"\bhost=(\S+)", line)
            rtm = re.search(r"\brt=(\S+)", line)
            urtm = re.search(r"\burt=(\S+)", line)
            host = hm.group(1) if hm else "-"
            rt = rtm.group(1) if rtm else "-"
            urt = urtm.group(1) if urtm else "-"
            times = re.findall(r"\s(\d+\.\d+)\s*$", line)
            if rt == "-" and times:
                rt = times[-1]
            print(
                f"{when.isoformat()} {ip} {method} {path_only} {status} bytes={bytes_sent} host={host} rt={rt} urt={urt} ua={ua}"
            )
            shown += 1
            count += 1
            if shown >= 400:
                break
        if shown >= 400:
            break
    print(f"--- {count} parsed matching request(s) ---")
    if count == 0 and raw_fallback:
        print("=== raw fallback (unparsed but matching, last 40) ===")
        for line in raw_fallback[-40:]:
            print(line)

print("\n=== nginx error log (mcp / well-known / upstream) ===")
for path in (
    "/var/log/nginx/error.log",
    "/var/log/nginx/gtm.kayroslab.com.error.log",
    "/var/log/nginx/auth.kayroslab.com.error.log",
):
    if not exists(path):
        continue
    print(f"-- {path} --")
    n = 0
    for raw in iter_lines(path):
        if not re.search(r"mcp|well-known|upstream timed|connect\(\) failed|auth\.kayroslab", raw, re.I):
            continue
        print(redact(raw.rstrip("\n"))[:800])
        n += 1
        if n >= 80:
            break
    print(f"--- {n} error line(s) ---")

print("\n=== Keycloak logs: client registration / trusted host (redacted) ===")
try:
    listing = subprocess.check_output(["docker", "ps", "--format", "{{.ID}} {{.Names}}"], text=True)
except Exception:
    print("docker not available")
    listing = ""
cid = ""
for row in listing.splitlines():
    low = row.lower()
    if "keycloak" in low and "keycloak-db" not in low:
        cid = row.split()[0]
        break
if cid:
    print(f"container={cid}")
    try:
        logs = subprocess.check_output(
            ["docker", "logs", "--since", f"{hours}h", cid],
            stderr=subprocess.STDOUT,
            text=True,
            errors="replace",
        )
    except Exception as exc:
        print(f"could not read docker logs: {type(exc).__name__}")
        logs = ""
    keep = re.compile(
        r"client[- ]registration|ClientRegistration|trusted.host|trusted host|redirect_uri|redirect_uris|Dynamic Client|invalid_client_metadata|403|401|register",
        re.I,
    )
    secret = re.compile(r'(?i)("?(?:access_token|refresh_token|client_secret|authorization|code)"?\s*[:=]\s*)("?)([^,"\s]+)\2')
    uri_re = re.compile(r"(https?://[^\s\"<>]+|cursor://[^\s\"<>]+)")
    printed = 0
    uris = []
    for line in logs.splitlines():
        if not keep.search(line):
            continue
        line = secret.sub(lambda m: m.group(1) + (m.group(2) or "") + "[REDACTED]" + (m.group(2) or ""), line)
        line = redact(line)
        for match in uri_re.findall(line):
            uris.append(match.split("?", 1)[0][:200])
        print(line[:800])
        printed += 1
        if printed >= 200:
            break
    print(f"--- {printed} matching log line(s) ---")
    uniq = []
    for item in uris:
        if item not in uniq:
            uniq.append(item)
    if uniq:
        print("=== URIs mentioned (query stripped) ===")
        for item in uniq[:80]:
            print(item)
else:
    print("No Keycloak container found")

print("\n=== nginx limits and access_log (no certificates) ===")
try:
    conf = subprocess.check_output(sudo + ["nginx", "-T"], stderr=subprocess.STDOUT, text=True, errors="replace")
except Exception as exc:
    conf = ""
    print(f"nginx -T unavailable: {type(exc).__name__}")
for raw in conf.splitlines():
    line = raw.rstrip()
    if re.search(r"ssl_certificate|PRIVATE KEY|BEGIN CERT", line, re.I):
        continue
    if re.search(r"limit_req|limit_conn|log_format|access_log|server_name |listen ", line):
        print(line[:300])

print("\n=== host firewall (read-only) ===")
for cmd in (
    ["ufw", "status", "verbose"],
    ["fail2ban-client", "status"],
    ["cscli", "status"],
    ["crowdsec", "-version"],
):
    try:
        out = subprocess.check_output(sudo + cmd, stderr=subprocess.STDOUT, text=True, errors="replace", timeout=8)
        print("$ " + " ".join(cmd))
        print(out[:2000].rstrip())
    except FileNotFoundError:
        print(cmd[0] + ": not installed")
    except Exception as exc:
        print(cmd[0] + ": " + type(exc).__name__)

print("=== end diagnostics ===")
PY

echo "=== diagnostics script finished ==="
exit 0
