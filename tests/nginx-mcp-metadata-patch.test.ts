import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = join(process.cwd(), "deploy/kayroslab-vps/patch-nginx-mcp-metadata.py");

function patch(source: string) {
  const dir = mkdtempSync(join(tmpdir(), "nginx-mcp-"));
  const file = join(dir, "vhost.conf");
  writeFileSync(file, source);
  const result = spawnSync("python3", [script, "--write", file], { encoding: "utf8" });
  return { status: result.status, out: `${result.stdout}${result.stderr}`, text: readFileSync(file, "utf8") };
}

const redirect80 = `
server {
  listen 80;
  server_name gtm.kayroslab.com;
  location ^~ /.well-known/acme-challenge/ { root /var/www/html; }
  location / { return 301 https://$host$request_uri; }
}
`;

const httpsApp = `
server {
  listen 443 ssl;
  server_name gtm.kayroslab.com *.gtm.kayroslab.com;
  location /api/ { proxy_pass http://127.0.0.1:4300; }
  location ~ ^/(mcp|sse|messages)$ { proxy_pass http://127.0.0.1:4300; }
  location / { try_files $uri $uri/ =404; }
}
`;

function wellKnownLocations(text: string): string[] {
  return text.split("\n").map((line) => line.trim()).filter((line) => line.includes(".well-known") && line.includes("location"));
}

describe("nginx MCP metadata patcher", () => {
  it("inserts the well-known proxy only on the app vhost", () => {
    const { status, out, text } = patch(redirect80 + httpsApp);
    expect(status, out).toBe(0);
    expect(out).toContain("inserted");
    const [http, https] = text.split("listen 443");
    expect(http).not.toContain("oauth-protected-resource(/mcp)?");
    expect(https).toContain("oauth-protected-resource(/mcp)?");
    expect(https).toContain("openid-configuration(/mcp)?");
    expect(https).toContain("oauth-authorization-server(/mcp");
    expect(https).toContain("proxy_pass http://127.0.0.1:4300;");
    expect(text).toContain('location ~ "^/\\.well-known/');
    expect(text).not.toContain(")${");
  });

  it("updates a legacy well-known regex and is idempotent afterwards", () => {
    const legacy = httpsApp.replace(
      "  location /api/",
      "  location ~ ^/\\.well-known/(poppy\\.json|oauth-protected-resource|oauth-authorization-server/api/poppy/oauth)$ {\n    proxy_pass http://127.0.0.1:4300;\n  }\n  location /api/",
    );
    const first = patch(legacy);
    expect(first.status, first.out).toBe(0);
    expect(first.out).toContain("updated:");
    expect(first.text).toContain("oauth-protected-resource(/mcp)?");
    expect(first.text).toContain("openid-configuration(/mcp)?");
    expect(first.text).not.toContain(")${");
    const second = patch(first.text);
    expect(second.status, second.out).toBe(0);
    expect(second.out).toMatch(/already|normalized/);
    expect(second.text).toBe(first.text);
  });

  it("upgrades the #104 well-known regex to also proxy RFC 8414 and OIDC discovery", () => {
    const from104 = httpsApp.replace(
      "  location /api/",
      "  location ~ ^/\\.well-known/(poppy\\.json|oauth-protected-resource(/mcp)?|oauth-authorization-server/api/poppy/oauth)$ {\n    proxy_pass http://127.0.0.1:4300;\n  }\n  location /api/",
    );
    const { status, out, text } = patch(from104);
    expect(status, out).toBe(0);
    expect(out).toContain("updated:");
    expect(text).toContain("openid-configuration(/mcp)?");
    expect(text).toContain("oauth-authorization-server(/mcp|/api/poppy/oauth)?");
    expect(text).not.toContain(")${");
    expect(text).toMatch(/\$" \{/);
    for (const line of wellKnownLocations(text)) {
      if (line.includes("acme-challenge")) continue;
      expect(line, line).toMatch(/\{\s*$/);
    }
  });

  it("does not emit $ { when the #104 location has its brace on the next line", () => {
    const nextLine = httpsApp.replace(
      "  location /api/",
      "  location ~ ^/\\.well-known/(poppy\\.json|oauth-protected-resource(/mcp)?|oauth-authorization-server/api/poppy/oauth)$\n  {\n    proxy_pass http://127.0.0.1:4300;\n  }\n  location /api/",
    );
    const next = patch(nextLine);
    expect(next.status, next.out).toBe(0);
    expect(next.text).not.toContain(")${");
    expect(next.text).not.toMatch(/\{\s*\{/);
    expect(next.text).toContain("openid-configuration(/mcp)?");
    expect(next.text).toMatch(/\$" \{/);
    expect(next.text.match(/\{/g)?.length).toBe(next.text.match(/\}/g)?.length);
    const again = patch(next.text);
    expect(again.status, again.out).toBe(0);
    expect(again.text).toBe(next.text);
  });
});
