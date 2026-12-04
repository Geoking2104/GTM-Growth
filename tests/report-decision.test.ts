import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { controlStats, controlExplanation, decisionBrief, impactLabel, actionDates } from "../site/console/report-decision.js";
import { GEO_V2_CONTROLS } from "../src/geo/score/v2/approved-grid.js";
import { auditFileStem } from "../src/report/identity.js";
import { phase2Routes } from "../src/console/phase2.js";
import { listTenantReports, readTenantReport } from "../src/tenants/data.js";
import { renderReportPdf } from "../src/report-access/export.js";
import type { TenantContext } from "../src/tenants/context.js";

vi.mock("../src/http/public-fetch.js", () => ({ fetchPublicPage: async (target: string) => ({
  url: target, ok: target === "https://example.org/fr/", status: target === "https://example.org/fr/" ? 200 : 404,
  headers: {}, body: target === "https://example.org/fr/" ? "<html><title>Title</title><h1>Evidence</h1></html>" : "",
}) }));
vi.mock("../src/report-access/export.js", () => ({renderReportPdf:vi.fn(async () => Buffer.from("%PDF-route-fixture"))}));
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

const measured = (id: string, outcome: string) => ({controlId:id,status:"measured",outcome});
const observedAt = "2026-12-03T23:30:00Z";
const base = {observedAt, actions:[], geoV2:{gridVersion:"v2.1.0",controls:[]}};
const action = (id: string, checkId: string, priority = "medium") => ({
  id, checkId, kind:"observed_fix", pillar:"geo", code:"geo_v2_check", priority, effort:"medium",
});

describe("public report decision model", () => {
  it("distinguishes measured coverage, compliance on measured findings, pending and justified exemptions", () => {
    const totals = controlStats([...Array.from({length:8}, (_,i) => measured(String(i),"pass")),
      ...Array.from({length:15}, (_,i) => measured(String(i),"review")),
      ...Array.from({length:19},() => ({status:"unknown"}))]);
    expect(totals).toEqual({total:42,proved:23,passed:8,review:15,pending:19,na:0,coverage:55,compliance:35});
    expect(controlStats([{status:"unknown"},{status:"not_applicable"}])).toMatchObject({pending:1,na:1,coverage:0,compliance:null});
    expect(controlStats([])).toMatchObject({coverage:null,compliance:null});
  });

  it("uses the actual versioned allocation only as an upper bound, deduplicates shared control impact and prioritises observed fixes", () => {
    for (const control of GEO_V2_CONTROLS) {
      const item = action(control.id,control.id);
      const report = {...base,actions:[item],geoV2:{...base.geoV2,controls:[measured(control.id,"review")]}};
      expect(impactLabel(report,item,"en")).toContain(`up to ${control.maxPoints} point`);
    }
    const first = action("geo.title","M01","high"), alias = {...first,id:"seo.title",checkId:undefined,code:"title",pillar:"seo"};
    const r04 = action("sitemap","R04","high"), j01 = action("schema","J01"), conditional = {...first,id:"optional",kind:"next_step"};
    const report = {...base,actions:[j01,conditional,alias,r04,first],
      geoV2:{gridVersion:"v2.1.0",controls:[measured("M01","review"),measured("R04","review"),measured("J01","review")]}};
    const brief = decisionBrief(report,"en");
    expect(brief.top.map(a => a.id)).toEqual(["seo.title","sitemap","schema"]);
    expect(brief.conditional).toEqual([conditional]);
    expect(brief.workstreams.flatMap(g => g.actions)).toHaveLength(4);
    expect(impactLabel(report,first,"fr")).toContain("non cumulable");
    expect(impactLabel(report,conditional,"en")).toContain("cannot be quantified");
    expect(impactLabel({...report,geoV2:{gridVersion:"v3.0.0",controls:report.geoV2.controls}},first,"en")).toContain("cannot be quantified");
    expect(impactLabel({...report,geoV2:{...report.geoV2,controls:[measured("M01","pass")]}},alias,"en")).toContain("0 additional");
    expect(impactLabel(report,{...alias,code:"internal_links"},"en")).toContain("cannot be quantified");
  });

  it("limits social and bot explanations to preserved evidence, including incomplete and archival evidence", () => {
    const b03 = value => ({...measured("B03","review"),proof:{value}});
    const proof = 'Social outbound links: [{"platform":"facebook","url":"https://facebook.com/a","sources":["anchor"]}]';
    expect(controlExplanation(b03(proof),"fr")).toContain("Déclaration sameAs manquante · facebook");
    expect(controlExplanation(b03(proof.slice(0,-2)),"fr")).toContain("ne permet pas d’isoler");
    expect(controlExplanation(b03('unrelated source []'),"en")).toContain("cannot isolate");
    const old = {...measured("R05","pass"),proof:{value:"Path /; wildcard=true; specific=[]; unspecified bots inherit fallback"}};
    expect(controlExplanation(old,"en")).toContain("combined wildcard and implicit default");
    expect(controlExplanation({...measured("R02","pass"),proof:{robots:{decisions:[
      {bot:"OAI-SearchBot",source:"wildcard",allowed:true},{bot:"Googlebot",source:"explicit",allowed:false},
    ]}}},"en")).toContain("OAI-SearchBot · wildcard group · allowed / Googlebot · named group · blocked");
  });

  it("keeps report dates, four consecutive weeks and filenames on the chosen civil calendar, including a DST transition", () => {
    const first = action("one","R04","high");
    expect(auditFileStem("https://www.Example.org/page?x=1",observedAt,"fr")).toBe("www.example.org-2026-12-04");
    expect(auditFileStem("https://www.Example.org/page",observedAt,"en")).toBe("www.example.org-2026-12-03");
    expect(actionDates(base,first,"fr")).toBe("4 déc. 2026 – 17 déc. 2026");
    const fr = decisionBrief({...base,observedAt:"2026-03-28T23:30:00Z"},"fr");
    expect(fr.schedule.map(s => [s.from,s.to])).toEqual([
      ["29 mars 2026","4 avr. 2026"],["5 avr. 2026","11 avr. 2026"],
      ["12 avr. 2026","18 avr. 2026"],["19 avr. 2026","25 avr. 2026"],
    ]);
    expect(fr.supplemental.map(row => row.id)).toEqual(["citability","risks","engines"]);
    expect(fr.access.find(row => row.id === "ownership").unlock).not.toContain("0 contrôles");
  });

  it("saves the authenticated console export under the exact audit-day filename encoded in its workspace QR", async () => {
    const dir = mkdtempSync(join(tmpdir(),"gtm-tenant-report-"));
    vi.stubEnv("REPORTS_PATH",dir);
    vi.stubEnv("REPORT_PUBLIC_ORIGIN","https://gtm.example.org");
    vi.useFakeTimers({toFake:["Date"]}); vi.setSystemTime(new Date(observedAt));
    try {
      const handler = phase2Routes.find(route => route.path === "/report/pdf")!.handler;
      const out = await handler({url:"https://example.org/fr/",body:{language:"fr"},tenancy:{tenant:{id:"acme"}} as TenantContext}) as {filename:string;pdf:Buffer};
      expect(out.filename).toMatch(/^gtm-growth-example\.org-2026-12-04-geo-[a-f0-9]{8}\.pdf$/);
      expect(renderReportPdf).toHaveBeenCalledWith(expect.objectContaining({observedAt:new Date(observedAt).toISOString(),geoV2:expect.objectContaining({gridVersion:"v2.1.0",score:null})}),"fr",
        expect.objectContaining({workspaceUrl:`https://gtm.example.org/console/?lang=fr&tenant=acme#overview/reports/${out.filename}`}));
      expect(listTenantReports("acme").map(row => row.file)).toEqual([out.filename]);
      expect(readTenantReport("acme",out.filename)).toEqual(out.pdf);
      expect(() => readTenantReport("other",out.filename)).toThrow();
    } finally { rmSync(dir,{force:true,recursive:true}); }
  });
});
