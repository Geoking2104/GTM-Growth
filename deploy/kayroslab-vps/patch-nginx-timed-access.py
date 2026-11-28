#!/usr/bin/env python3
"""Point the GTM and Keycloak vhosts at a timed access log.

Idempotent. Never prints certificate material or secrets. Adds (or updates)
a server-level access_log so $request_time and $upstream_response_time are
recorded, without changing the default log used by other sites on the VPS.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

HOST_LOGS = {
    "gtm.kayroslab.com": "/var/log/nginx/gtm.kayroslab.com.access.log",
    "auth.kayroslab.com": "/var/log/nginx/auth.kayroslab.com.access.log",
}
FORMAT = "gtm_timed"


def iter_server_blocks(text: str) -> list[tuple[int, int, str]]:
    blocks: list[tuple[int, int, str]] = []
    i, n = 0, len(text)
    while True:
        match = re.search(r"\bserver\s*\{", text[i:])
        if not match:
            break
        start = i + match.start()
        brace = i + match.end() - 1
        depth = 0
        j = brace
        while j < n:
            if text[j] == "{":
                depth += 1
            elif text[j] == "}":
                depth -= 1
                if depth == 0:
                    blocks.append((start, j + 1, text[start : j + 1]))
                    i = j + 1
                    break
            j += 1
        else:
            raise ValueError("unbalanced server block")
    return blocks


def host_for(body: str) -> str | None:
    names = re.findall(r"^\s*server_name\s+([^;]+);", body, re.M)
    if not names:
        return None
    tokens = names[0].split()
    for host in HOST_LOGS:
        if host in tokens:
            return host
    return None


def access_line(host: str) -> str:
    return f"  access_log {HOST_LOGS[host]} {FORMAT};\n"


def patch_block(body: str) -> tuple[str, str]:
    host = host_for(body)
    if not host:
        return body, "skipped"
    wanted = access_line(host).strip()
    # Update an existing server-level access_log (not location-level, not "off").
    pattern = re.compile(r"^([ \t]*)access_log\s+(?!off\b)[^;]+;", re.M)

    def not_in_location(match: re.Match[str]) -> bool:
        before = body[: match.start()]
        # Count location blocks vs closing braces after the last "location"
        # that started after the server opening. Simpler: only rewrite
        # access_log whose indent is a single level (2 or 4 spaces) and that
        # appears before any location, or at server scope (indent <= 4).
        indent = match.group(1)
        if len(indent.replace("\t", "    ")) > 4:
            return False
        return True

    matches = [m for m in pattern.finditer(body) if not_in_location(m)]
    if matches and all(wanted in m.group(0) for m in matches):
        return body, "already"
    if matches:
        # Replace the first server-level access_log; leave extras alone if already timed.
        first = matches[0]
        if FORMAT in first.group(0) and HOST_LOGS[host] in first.group(0):
            return body, "already"
        updated = body[: first.start()] + access_line(host) + body[first.end() :].lstrip("\n")
        if not updated.endswith("\n") and body.endswith("\n"):
            pass
        return updated, "updated"
    # Insert after server_name (or after the opening server {).
    name = re.search(r"^\s*server_name\s+[^;]+;\n", body, re.M)
    if name:
        updated = body[: name.end()] + access_line(host) + body[name.end() :]
        return updated, "inserted"
    return body, "no-anchor"


def patch_text(text: str) -> tuple[str, list[str]]:
    actions: list[str] = []
    out = text
    for start, end, body in reversed(iter_server_blocks(text)):
        new_body, action = patch_block(body)
        actions.append(action)
        if new_body != body:
            out = out[:start] + new_body + out[end:]
    actions.reverse()
    if not any(a in {"inserted", "updated", "already"} for a in actions):
        raise SystemExit("LIVE_TIMED_ACCESS_UNRECOGNIZED: no GTM/Keycloak server block could be logged")
    return out, actions


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("path")
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    path = Path(args.path)
    text = path.read_text()
    updated, actions = patch_text(text)
    print("actions=" + ",".join(actions))
    if updated == text:
        print("timed access_log already present")
        return 0
    if args.write:
        path.write_text(updated)
        print("nginx vhost written")
    else:
        print("nginx vhost would be updated (dry-run)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
