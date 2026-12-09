#!/usr/bin/env python3
"""Include the GTM Growth static-delivery snippet in the gtm.kayroslab.com vhost.

Idempotent. Adds `include /etc/nginx/snippets/gtm-static.conf;` right after the
server_name line of every server block that serves gtm.kayroslab.com (gzip,
UTF-8 charset and Cache-Control by type). Other server blocks of the shared VPS
are left untouched. Never prints certificate material or secrets.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

HOST = "gtm.kayroslab.com"
INCLUDE = "include /etc/nginx/snippets/gtm-static.conf;"


def iter_server_blocks(text: str) -> list[tuple[int, int, str]]:
    blocks: list[tuple[int, int, str]] = []
    i, n = 0, len(text)
    while True:
        match = re.search(r"(?m)^[ \t]*server\s*\{", text[i:])
        if not match:
            break
        start = i + match.start()
        j = i + match.end() - 1
        depth = 0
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


def patch_block(body: str) -> tuple[str, str]:
    names = re.search(r"(?m)^([ \t]*)server_name\s+([^;]+);[^\n]*\n", body)
    if not names or HOST not in names.group(2).split():
        return body, "skipped"
    if INCLUDE in body:
        return body, "already"
    indent = names.group(1) or "  "
    line = f"{indent}{INCLUDE}\n"
    return body[: names.end()] + line + body[names.end() :], "inserted"


def patch_text(text: str) -> tuple[str, list[str]]:
    actions: list[str] = []
    out = text
    for start, end, body in reversed(iter_server_blocks(text)):
        new_body, action = patch_block(body)
        actions.append(action)
        if new_body != body:
            out = out[:start] + new_body + out[end:]
    actions.reverse()
    if not any(a in {"inserted", "already"} for a in actions):
        raise SystemExit("LIVE_STATIC_DELIVERY_UNRECOGNIZED: no gtm.kayroslab.com server block found")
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
        print("static delivery include already present")
        return 0
    if args.write:
        path.write_text(updated)
        print("nginx vhost written")
    else:
        print("nginx vhost would be updated (dry-run)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
