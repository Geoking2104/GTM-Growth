import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = join(process.cwd(), "deploy/kayroslab-vps/patch-nginx-static-delivery.py");
const include = "include /etc/nginx/snippets/gtm-static.conf;";

function patch(source: string) {
  const dir = mkdtempSync(join(tmpdir(), "nginx-static-"));
  const file = join(dir, "vhost.conf");
  writeFileSync(file, source);
  const result = spawnSync("python3", [script, "--write", file], { encoding: "utf8" });
  return { status: result.status, out: `${result.stdout}${result.stderr}`, text: readFileSync(file, "utf8") };
}

const live = `
server {
  listen 80;
  server_name other.example;
  location / { return 404; }
}
server {
  server_name gtm.kayroslab.com *.gtm.kayroslab.com;
  root /opt/gtm-growth/site;
  location /console/ { add_header Cache-Control "no-cache" always; }
  listen 443 ssl;
}
server {
  if ($host = gtm.kayroslab.com) { return 301 https://$host$request_uri; }
  listen 80;
  server_name gtm.kayroslab.com *.gtm.kayroslab.com;
  return 404;
}
`;

describe("nginx static delivery patcher", () => {
  it("includes the gzip/cache snippet in every GTM server block only, idempotently", () => {
    const { status, out, text } = patch(live);
    expect(status, out).toBe(0);
    expect(out).toContain("actions=skipped,inserted,inserted");
    expect(text.split(include).length - 1).toBe(2);
    expect(text.split("server_name other.example;")[1].split("}")[0]).not.toContain(include);
    expect(text).toContain(`server_name gtm.kayroslab.com *.gtm.kayroslab.com;\n  ${include}\n  root`);
    const again = patch(text);
    expect(again.status, again.out).toBe(0);
    expect(again.out).toContain("already present");
    expect(again.text).toBe(text);
  });

  it("refuses a file without any GTM vhost", () => {
    const { status, out } = patch("server {\n  server_name auth.kayroslab.com;\n}\n");
    expect(status).not.toBe(0);
    expect(out).toContain("LIVE_STATIC_DELIVERY_UNRECOGNIZED");
  });

  it("ships a snippet without brotli and a map that keeps HTML revalidated", () => {
    const snippet = readFileSync("deploy/kayroslab-vps/nginx-gtm-static.conf", "utf8");
    const map = readFileSync("deploy/kayroslab-vps/nginx-gtm-static-cache.conf", "utf8");
    expect(snippet).toMatch(/^gzip_types .*text\/css.*application\/javascript.*image\/svg\+xml;$/m);
    expect(snippet).not.toMatch(/^\s*brotli/m);
    expect(snippet).toContain("add_header Cache-Control $gtm_cache_control;");
    expect(map).toContain('"~^html:"        "no-cache";');
    expect(map).toContain('"~^asset:.+"     "public, max-age=31536000, immutable";');
    expect(readFileSync("deploy/kayroslab-vps/nginx-gtm-growth.conf", "utf8")).toContain(include);
  });
});
