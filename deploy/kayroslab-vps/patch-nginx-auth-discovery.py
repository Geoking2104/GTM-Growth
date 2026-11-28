#!/usr/bin/env python3
"""Patch the live auth.kayroslab.com nginx vhost so RFC 8414 path-insert
discovery reaches Keycloak.

Idempotent. Never prints certificate material or secrets. The official MCP
TypeScript SDK looks up issuer https://auth.kayroslab.com/realms/gtm-growth
at /.well-known/oauth-authorization-server/realms/gtm-growth first. The
stock vhost only proxies /realms|/resources|/js/ and returns 404 for the
rest, including those well-known paths.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

APP_HINT = "127.0.0.1:8180"
SERVER_NAME_HINT = "auth.kayroslab.com"
HAS_PATH_INSERT = "location ^~ /.well-known/oauth-authorization-server/"

LOCATION = (
    "  location ^~ /.well-known/oauth-authorization-server/ {\n"
    "    rewrite ^/\\.well-known/oauth-authorization-server/(realms/[^/]+)/?$ /$1/.well-known/oauth-authorization-server last;\n"
    "    return 404;\n"
    "  }\n"
    "  location ^~ /.well-known/openid-configuration/ {\n"
    "    rewrite ^/\\.well-known/openid-configuration/(realms/[^/]+)/?$ /$1/.well-known/openid-configuration last;\n"
    "    return 404;\n"
    "  }\n"
)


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


def summarize(text: str) -> list[str]:
    lines = []
    for idx, (_, _, body) in enumerate(iter_server_blocks(text), start=1):
        listens = re.findall(r"^\s*listen\s+([^;]+);", body, re.M)
        names = re.findall(r"^\s*server_name\s+([^;]+);", body, re.M)
        locations = re.findall(r"^\s*location\s+[^{]+", body, re.M)
        lines.append(
            f"server#{idx} listen={','.join(listens) or '?'} "
            f"server_name={','.join(names) or '?'} "
            f"proxies_keycloak={APP_HINT in body} "
            f"has_path_insert={HAS_PATH_INSERT in body} "
            f"locations={len(locations)}"
        )
        for loc in locations:
            compact = " ".join(loc.split())
            if any(tok in compact for tok in (".well-known", "/realms", "/admin", "location /")):
                lines.append(f"  {compact}")
    return lines


OIDC_PATH_INSERT = "location ^~ /.well-known/openid-configuration/"

OIDC_LOCATION = (
    "  location ^~ /.well-known/openid-configuration/ {\n"
    "    rewrite ^/\\.well-known/openid-configuration/(realms/[^/]+)/?$ /$1/.well-known/openid-configuration last;\n"
    "    return 404;\n"
    "  }\n"
)


def patch_block(body: str) -> tuple[str, str]:
    has_oauth = HAS_PATH_INSERT in body
    has_oidc = OIDC_PATH_INSERT in body
    if has_oauth and has_oidc:
        return body, "already"
    if APP_HINT not in body or SERVER_NAME_HINT not in body:
        return body, "skipped"
    if has_oauth and not has_oidc:
        # Insert only the missing OIDC path-insert, after the OAuth one.
        match = re.search(
            r"^\s*location\s+\^~\s+/\.well-known/oauth-authorization-server/\s*\{[^}]*(?:\n[^}]*)*\n\s*\}",
            body,
            re.M,
        )
        if not match:
            return body, "no-anchor"
        updated = body[: match.end()] + "\n" + OIDC_LOCATION + body[match.end() :]
        return updated, "inserted-oidc"
    anchors = [
        re.search(r"^\s*location\s+~\s+\^/\(realms", body, re.M),
        re.search(r"^\s*location\s+/realms", body, re.M),
        re.search(r"^\s*location\s+/admin", body, re.M),
        re.search(r"^\s*location\s+/\s*\{", body, re.M),
        re.search(r"^\s*location\s+/\s*;", body, re.M),
    ]
    anchor = next((m for m in anchors if m), None)
    if not anchor:
        return body, "no-anchor"
    updated = body[: anchor.start()] + LOCATION + "\n" + body[anchor.start() :]
    return updated, "inserted"


def patch_text(text: str) -> tuple[str, list[str]]:
    actions: list[str] = []
    out = text
    for start, end, body in reversed(iter_server_blocks(text)):
        new_body, action = patch_block(body)
        actions.append(action)
        if new_body != body:
            out = out[:start] + new_body + out[end:]
    actions.reverse()
    if HAS_PATH_INSERT not in out:
        raise SystemExit(
            "LIVE_AUTH_WELLKNOWN_UNRECOGNIZED: could not add Keycloak RFC 8414 path-insert locations safely"
        )
    return out, actions


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("path")
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    path = Path(args.path)
    text = path.read_text()
    for line in summarize(text):
        print(line)
    updated, actions = patch_text(text)
    print("actions=" + ",".join(actions))
    if updated == text:
        print("nginx auth vhost already includes RFC 8414 path-insert discovery")
        return 0
    if args.write:
        path.write_text(updated)
        print("nginx auth vhost written")
    else:
        print("nginx auth vhost would be updated (dry-run)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
