import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = join(process.cwd(), "deploy/kayroslab-vps/patch-nginx-auth-discovery.py");

function patch(source: string) {
  const dir = mkdtempSync(join(tmpdir(), "nginx-auth-"));
  const file = join(dir, "vhost.conf");
  writeFileSync(file, source);
  const result = spawnSync("python3", [script, "--write", file], { encoding: "utf8" });
  return { status: result.status, out: `${result.stdout}${result.stderr}`, text: readFileSync(file, "utf8") };
}

const redirect80 = `
server {
  listen 80;
  server_name auth.kayroslab.com;
  location ^~ /.well-known/acme-challenge/ { root /var/www/html; }
  location / { return 301 https://$host$request_uri; }
}
`;

const httpsKeycloak = `
server {
  listen 443 ssl;
  server_name auth.kayroslab.com;
  location ~ ^/(realms|resources|js)/ {
    proxy_pass http://127.0.0.1:8180;
  }
  location /admin/ { proxy_pass http://127.0.0.1:8180; }
  location / { return 404; }
}
`;

describe("nginx Keycloak RFC 8414 path-insert patcher", () => {
  it("inserts path-insert rewrites only on the Keycloak vhost", () => {
    const { status, out, text } = patch(redirect80 + httpsKeycloak);
    expect(status, out).toBe(0);
    expect(out).toContain("inserted");
    const [http, https] = text.split("listen 443");
    expect(http).not.toContain("oauth-authorization-server/(realms/");
    expect(https).toContain("location ^~ /.well-known/oauth-authorization-server/");
    expect(https).toContain("location ^~ /.well-known/openid-configuration/");
    expect(https).toContain("rewrite ^/\\.well-known/oauth-authorization-server/(realms/[^/]+)/?$");
    expect(https).toContain("/$1/.well-known/oauth-authorization-server last;");
    expect(http).toMatch(/location \^~ \/\.well-known\/acme-challenge\//);
    expect(https).not.toMatch(/acme-challenge/);
    const again = patch(text);
    expect(again.status, again.out).toBe(0);
    expect(again.out).toContain("already");
    expect(again.text).toBe(text);
  });

  it("adds the missing OIDC path-insert without duplicating the OAuth location", () => {
    const partial = httpsKeycloak.replace(
      "  location ~ ^/(realms|resources|js)/",
      "  location ^~ /.well-known/oauth-authorization-server/ {\n    rewrite ^/\\\\.well-known/oauth-authorization-server/(realms/[^/]+)/?$ /$1/.well-known/oauth-authorization-server last;\n    return 404;\n  }\n  location ~ ^/(realms|resources|js)/",
    );
    const { status, out, text } = patch(partial);
    expect(status, out).toBe(0);
    expect(out).toContain("inserted-oidc");
    expect(text.split("location ^~ /.well-known/oauth-authorization-server/").length - 1).toBe(1);
    expect(text).toContain("location ^~ /.well-known/openid-configuration/");
  });
});
