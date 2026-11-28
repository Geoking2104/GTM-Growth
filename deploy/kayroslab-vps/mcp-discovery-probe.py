#!/usr/bin/env python3
"""Time MCP / Keycloak OAuth discovery from the current host. Never prints secrets."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request

def doh(name: str, typ: str = "A") -> list[str]:
    url = f"https://cloudflare-dns.com/dns-query?name={name}&type={typ}"
    req = urllib.request.Request(url, headers={"Accept": "application/dns-json"})
    with urllib.request.urlopen(req, timeout=8) as response:
        data = json.load(response)
    return [a.get("data") for a in data.get("Answer") or [] if a.get("type") in (1, 28)]

def main() -> int:
    for host in ("gtm.kayroslab.com", "auth.kayroslab.com"):
        print(f"DNS {host} A={doh(host, 'A')} AAAA={doh(host, 'AAAA')}")
    urls = [
        ("GET", "https://gtm.kayroslab.com/mcp"),
        ("POST", "https://gtm.kayroslab.com/mcp"),
        ("GET", "https://gtm.kayroslab.com/.well-known/oauth-protected-resource/mcp"),
        ("GET", "https://gtm.kayroslab.com/.well-known/oauth-authorization-server"),
        ("GET", "https://auth.kayroslab.com/.well-known/oauth-authorization-server/realms/gtm-growth"),
        ("GET", "https://auth.kayroslab.com/.well-known/openid-configuration/realms/gtm-growth"),
        ("GET", "https://auth.kayroslab.com/realms/gtm-growth/.well-known/openid-configuration"),
    ]
    init = json.dumps({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "probe", "version": "0"}},
    }).encode()
    for method, url in urls:
        headers = {
            "User-Agent": "gtm-mcp-diagnostics/1",
            "Accept": "application/json, text/event-stream",
            "MCP-Protocol-Version": "2025-06-18",
        }
        data = init if method == "POST" else None
        if method == "POST":
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, method=method, headers=headers, data=data)
        started = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=15) as response:
                body = response.read(80)
                status = response.status
                ctype = response.headers.get("Content-Type")
                www = response.headers.get("WWW-Authenticate")
        except urllib.error.HTTPError as error:
            body = error.read(80)
            status = error.code
            ctype = error.headers.get("Content-Type")
            www = error.headers.get("WWW-Authenticate")
        except Exception as error:
            print(f"{method} {url} ERROR {time.perf_counter() - started:.3f}s {type(error).__name__}")
            continue
        kind = "json" if body.lstrip().startswith(b"{") else "html/other"
        print(
            f"{method} {url} status={status} {time.perf_counter() - started:.3f}s "
            f"type={kind} ctype={ctype} www={bool(www)}"
        )
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
