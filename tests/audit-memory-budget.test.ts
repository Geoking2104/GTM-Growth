import {readFileSync} from "node:fs";
import {describe,expect,it,vi,afterEach} from "vitest";
import {auditWorkerConcurrency} from "../src/audit-jobs/runtime.js";
afterEach(()=>vi.unstubAllEnvs());
describe("shared VPS resource limits",()=>{
 it("supports a serial worker and rejects unsafe concurrency",()=>{
  expect(auditWorkerConcurrency("1")).toBe(1);
  expect(auditWorkerConcurrency("2")).toBe(2);
  for(const v of ["0","3","10","1.5"," 1","NaN"])expect(()=>auditWorkerConcurrency(v)).toThrow();
  vi.stubEnv("AUDIT_WORKER_CONCURRENCY","1");
  expect(auditWorkerConcurrency()).toBe(1);
  vi.stubEnv("AUDIT_WORKER_CONCURRENCY","");
  expect(auditWorkerConcurrency()).toBe(2);
 });
 it("sets explicit VPS app and auth budgets without changing queue durability",()=>{
  const yaml=readFileSync(new URL("../deploy/kayroslab-vps/docker-compose.prod.yml",import.meta.url),"utf8");
  expect(yaml).toContain("GTM_APP_MEMORY_LIMIT:-768m");
  expect(yaml).toContain("GTM_NODE_OPTIONS:---max-old-space-size=512");
  expect(yaml).toContain("GTM_KEYCLOAK_MEMORY_LIMIT:-2g");
  expect(yaml).toContain("AUDIT_WORKER_CONCURRENCY:-1");
  expect(yaml).toContain("--maxmemory-policy noeviction");
 });
});
