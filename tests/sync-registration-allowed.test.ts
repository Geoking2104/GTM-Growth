import { describe, expect, it } from "vitest";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = join(process.cwd(), "deploy/kayroslab-vps/sync-registration-allowed.sh");
const workflow = readFileSync(join(process.cwd(), ".github/workflows/deploy-kayroslab-vps.yml"), "utf8");

/** Fake Keycloak admin client: stores the realm in FAKE_STATE and logs calls. */
const fakeAdmin = `
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
const STATE = process.env.FAKE_STATE;
export function keycloakAdminFromEnv() { return { baseUrl: "x", authRealm: "master", clientId: "c", clientSecret: "s" }; }
export class KeycloakAdmin {
  async call(method, path, body) {
    appendFileSync(STATE + ".log", \`\${method} \${path} \${body === undefined ? "" : JSON.stringify(body)}\\n\`);
    const realm = JSON.parse(readFileSync(STATE, "utf8"));
    if (method === "GET") return { status: 200, data: structuredClone(realm) };
    if (method === "PUT") {
      for (const [k, v] of Object.entries(body)) {
        if (process.env.FAKE_DRIFT && k === "registrationAllowed") realm.rememberMe = true;
        realm[k] = v;
      }
      writeFileSync(STATE, JSON.stringify(realm));
      return { status: 204, data: null };
    }
  }
}
`;

function setup(realm: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), "gtm-registration-"));
  const adminDir = join(dir, "dist", "tenants");
  spawnSync("mkdir", ["-p", adminDir]);
  writeFileSync(join(adminDir, "keycloak-admin.js"), fakeAdmin);
  const state = join(dir, "realm.json");
  writeFileSync(state, JSON.stringify(realm));
  const fake = join(dir, "fakedocker");
  writeFileSync(fake, `#!/usr/bin/env bash\nshift 4\ncd "${dir}" && exec node "$@"\n`);
  chmodSync(fake, 0o755);
  return { dir, state, fake };
}

function run(fake: string, state: string, extra: Record<string, string> = {}) {
  const r = spawnSync("bash", [script], {
    env: { ...process.env, REGISTRATION_DOCKER_CMD: fake, FAKE_STATE: state, ...extra },
    encoding: "utf8",
  });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const baseRealm = {
  realm: "gtm-growth",
  registrationAllowed: false,
  rememberMe: false,
  smtpServer: { host: "smtp.example", password: "smtp-secret-value" },
  attributes: { "client-registration.policy.trusted-hosts": '["localhost"]' },
};

describe("sync-registration-allowed.sh", () => {
  it("sets only registrationAllowed=true and verifies other realm fields are unchanged", () => {
    const { state, fake } = setup(baseRealm);
    const r = run(fake, state);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain("previous registrationAllowed: false");
    expect(r.out).toContain("verified registrationAllowed: true");
    expect(r.out).not.toContain("smtp-secret-value");
    const log = readFileSync(state + ".log", "utf8").trimEnd().split("\n").map((l) => l.trimEnd());
    expect(log).toEqual(["GET /gtm-growth", 'PUT /gtm-growth {"registrationAllowed":true}', "GET /gtm-growth"]);
    expect(JSON.parse(readFileSync(state, "utf8"))).toEqual({ ...baseRealm, registrationAllowed: true });
  });

  it("is idempotent: no PUT when registration is already enabled", () => {
    const { state, fake } = setup({ ...baseRealm, registrationAllowed: true });
    const r = run(fake, state);
    expect(r.status, r.out).toBe(0);
    const log = existsSync(state + ".log") ? readFileSync(state + ".log", "utf8") : "";
    expect(log).not.toContain("PUT");
  });

  it("fails when another realm field changes", () => {
    const { state, fake } = setup(baseRealm);
    const r = run(fake, state, { FAKE_DRIFT: "1" });
    expect(r.status).not.toBe(0);
    expect(r.out).toContain("Other realm fields changed unexpectedly: rememberMe");
  });

  it("refuses a representation that is not the gtm-growth realm", () => {
    const { state, fake } = setup({ ...baseRealm, realm: "master" });
    const r = run(fake, state);
    expect(r.status).not.toBe(0);
    expect(readFileSync(state + ".log", "utf8")).not.toContain("PUT");
  });

  it("is wired to the deploy workflow as an opt-in input", () => {
    expect(workflow).toContain("sync_registration_allowed:");
    expect(workflow).toContain("SYNC_REGISTRATION_ALLOWED: ${{ inputs.sync_registration_allowed }}");
    expect(workflow).toContain('${ENABLE_REPORT_ACCESS:-false} ${SYNC_REGISTRATION_ALLOWED:-false} ${REGISTRATION_ONLY:-false}"');
    expect(workflow).toMatch(/if \[ "\$\{6:-false\}" = true \]; then\s+bash deploy\/kayroslab-vps\/sync-registration-allowed\.sh/);
  });
});

describe("registration_only maintenance mode", () => {
  it("runs only the registration sync, before any build or MCP OAuth helper", () => {
    expect(workflow).toContain("registration_only:");
    expect(workflow).toContain("REGISTRATION_ONLY: ${{ inputs.registration_only }}");
    expect(workflow).toContain('${SYNC_REGISTRATION_ALLOWED:-false} ${REGISTRATION_ONLY:-false}"');
    const block = workflow.indexOf('if [ "${7:-false}" = true ]; then');
    expect(block).toBeGreaterThan(-1);
    const sync = workflow.indexOf("bash deploy/kayroslab-vps/sync-registration-allowed.sh", block);
    const exit = workflow.indexOf("exit", sync);
    const mcp = workflow.indexOf("release-mcp-oauth.sh --ensure-env=true");
    const deploy = workflow.indexOf("bash deploy/kayroslab-vps/deploy.sh");
    expect(sync).toBeGreaterThan(block);
    expect(exit).toBeGreaterThan(sync);
    expect(exit).toBeLessThan(mcp);
    expect(exit).toBeLessThan(deploy);
    expect(workflow).toContain("Run registration-only maintenance separately from other operations.");
  });
});
