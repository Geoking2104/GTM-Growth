import { describe, expect, it } from "vitest";
import { chmodSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = join(process.cwd(), "deploy/kayroslab-vps/sync-google-api-key.sh");
const workflow = readFileSync(join(process.cwd(), ".github/workflows/deploy-kayroslab-vps.yml"), "utf8");
const sample = "AIzaSyTESTKEYNOTREAL0000000000000";

function run(envFile: string, input: Buffer | string, extraEnv: Record<string, string> = {}) {
  return spawnSync("bash", [script], {
    env: { ...process.env, ENV_FILE: envFile, SKIP_RESTART: "true", ...extraEnv },
    input,
    encoding: "utf8",
  });
}

function text(result: ReturnType<typeof run>) {
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

describe("sync-google-api-key.sh", () => {
  it("writes the key atomically, keeps other lines, and sets mode 600", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-api-key-"));
    const file = join(dir, ".env.local");
    writeFileSync(file, "MCP_API_TOKEN=keep-me\nGOOGLE_API_KEY=old\nFOO=bar\n");
    chmodSync(file, 0o644);
    const result = run(file, sample + "\n");
    expect(result.status, text(result)).toBe(0);
    expect(text(result)).toBe("GOOGLE_API_KEY updated\n");
    expect(text(result)).not.toContain(sample);
    expect(text(result)).not.toMatch(/\b(32|39)\b/);
    const body = readFileSync(file, "utf8");
    expect(body).toBe("MCP_API_TOKEN=keep-me\nGOOGLE_API_KEY=" + sample + "\nFOO=bar\n");
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it("appends the key when the line is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-api-key-"));
    const file = join(dir, ".env.local");
    writeFileSync(file, "MCP_API_TOKEN=keep-me\n");
    const result = run(file, sample);
    expect(result.status, text(result)).toBe(0);
    expect(readFileSync(file, "utf8")).toBe("MCP_API_TOKEN=keep-me\nGOOGLE_API_KEY=" + sample + "\n");
  });

  it("leaves the file unchanged when stdin is empty", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-api-key-"));
    const file = join(dir, ".env.local");
    const before = "MCP_API_TOKEN=keep-me\nGOOGLE_API_KEY=old\n";
    writeFileSync(file, before);
    const result = run(file, "");
    expect(result.status).toBe(2);
    expect(text(result)).toContain("leaving .env.local unchanged");
    expect(text(result)).not.toContain("updated");
    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it("rejects a missing env file without creating one", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-api-key-"));
    const file = join(dir, "missing.env");
    const result = run(file, sample);
    expect(result.status).toBe(1);
    expect(text(result)).toMatch(/Missing /);
    expect(() => readFileSync(file)).toThrow();
  });
});

describe("deploy workflow: sync_google_api_key", () => {
  it("adds an opt-in input and fails closed when the secret is empty", () => {
    expect(workflow).toMatch(/sync_google_api_key:/);
    expect(workflow).toMatch(/default:\s*false/);
    expect(workflow).toMatch(/GOOGLE_API_KEY is empty or missing/);
    expect(workflow).toMatch(/leaving \.env\.local unchanged/);
  });

  it("passes the secret over SSH stdin, never as a remote argument", () => {
    expect(workflow).toMatch(/sys\.stdout\.buffer\.write\(os\.environ\["GOOGLE_API_KEY"\]\.encode\(\)\)/);
    expect(workflow).toMatch(/sync-google-api-key\.sh/);
    const remote = workflow.split("<<'REMOTE'")[1]?.split("REMOTE")[0] ?? "";
    expect(remote).not.toContain("GOOGLE_API_KEY");
    expect(workflow).not.toMatch(/ssh[^\n]*\$\{?GOOGLE_API_KEY/);
    expect(workflow).not.toMatch(/bash[^\n]*\$\{?GOOGLE_API_KEY/);
  });
});
