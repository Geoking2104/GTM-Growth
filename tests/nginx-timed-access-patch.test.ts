import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = join(process.cwd(), "deploy/kayroslab-vps/patch-nginx-timed-access.py");

function patch(source: string) {
  const dir = mkdtempSync(join(tmpdir(), "nginx-timed-"));
  const file = join(dir, "vhost.conf");
  writeFileSync(file, source);
  const result = spawnSync("python3", [script, "--write", file], { encoding: "utf8" });
  return { status: result.status, out: `${result.stdout}${result.stderr}`, text: readFileSync(file, "utf8") };
}

const gtm = `
server {
  listen 80;
  server_name other.example;
  location / { return 404; }
}
server {
  listen 443 ssl;
  server_name gtm.kayroslab.com;
  location /console/ { access_log off; }
  location / { proxy_pass http://127.0.0.1:4300; }
}
`;

const auth = `
server {
  listen 443 ssl;
  server_name auth.kayroslab.com;
  access_log /var/log/nginx/access.log;
  location /admin/ { proxy_pass http://127.0.0.1:8180; }
  location / { return 404; }
}
`;

describe("nginx timed access_log patcher", () => {
  it("inserts a dedicated timed log on the GTM vhost and leaves other servers alone", () => {
    const { status, out, text } = patch(gtm);
    expect(status, out).toBe(0);
    expect(out).toContain("inserted");
    const [other, https] = text.split("listen 443");
    expect(other).not.toContain("gtm_timed");
    expect(https).toContain("access_log /var/log/nginx/gtm.kayroslab.com.access.log gtm_timed;");
    expect(https).toContain("location /console/ { access_log off; }");
    const again = patch(text);
    expect(again.status, again.out).toBe(0);
    expect(again.out).toContain("already");
    expect(again.text).toBe(text);
  });

  it("replaces a server-level combined access_log on the Keycloak vhost", () => {
    const { status, out, text } = patch(auth);
    expect(status, out).toBe(0);
    expect(out).toContain("updated");
    expect(text).toContain("access_log /var/log/nginx/auth.kayroslab.com.access.log gtm_timed;");
    expect(text).not.toContain("access_log /var/log/nginx/access.log;");
  });
});
