import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import {executivePage,evidenceStatus,EXECUTIVE_MODEL_VERSION,EVIDENCE_MODEL_VERSION} from "../src/report/executive.js";
import {saveStudioTemplate,generateStudioReport,studioRead} from "../src/report/studio.js";
import {reportSnapshot,snapshotPresentation} from "../src/report/snapshot.js";
import {studioHtml,studioMarkdown,studioPdf} from "../src/report/studio-export.js";
import {DomainVerificationRegistry} from "../src/geo/rendering/domain-registry.js";
import {createSiteAudit,stepSiteAudit} from "../src/console/site-audit-pro.js";
import {technicalCoverage} from "../src/technical-seo/rules.js";
import type {TechnicalFinding} from "../src/technical-seo/rules.js";
import {closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";
import type {StudioSection} from "../src/report/studio.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"report-evidence-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));vi.stubEnv("GEO_DOMAIN_REGISTRY_PATH",path.join(dir,"registry.db"));});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>,t:Record<string,unknown>=tenant,role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:t,role,memberships:[{id:(t as {id:string}).id,role}]}} as unknown as HandlerContext);
const technicalSection=(locale:"fr"|"en",evidence:StudioSection["evidence"],rows:string[][]=[]):StudioSection=>({module:"technical",scope:"https://example.com/ · static",status:"available",
 columns:["URL","Contrôle","Statut","Date","Action proposée"],
 rows:[[ "2026-12-01",locale==="fr"?"Synthèse technique":"Technical summary","40%","2026-12-01",""],...rows],
 totalRows:1+rows.length,note:"static findings",...(evidence?{evidence}:{})});

it("keeps evidenceStatus at exact parity with technicalCoverage (no formula drift)",()=>{
 const cases=[{pass:4,fail:0,unknown:2,notApplicable:1},{pass:3,fail:1,unknown:1,notApplicable:0},{pass:0,fail:0,unknown:3,notApplicable:0},{pass:0,fail:0,unknown:0,notApplicable:5},{pass:2,fail:1,unknown:0,notApplicable:0},{pass:5,fail:0,unknown:0,notApplicable:2}];
 for(const counts of cases){
  const findings:TechnicalFinding[]=[
   ...Array.from({length:counts.pass},()=>({id:"r",status:"pass"})),
   ...Array.from({length:counts.fail},()=>({id:"r",status:"fail"})),
   ...Array.from({length:counts.unknown},()=>({id:"r",status:"unknown"})),
   ...Array.from({length:counts.notApplicable},()=>({id:"r",status:"not-applicable"})),
  ];
  const tc=technicalCoverage(findings),status=evidenceStatus(counts);
  expect({measured:status.measured,applicable:status.applicable,coveragePercent:status.coveragePercent,compliancePercent:status.compliancePercent})
   .toEqual({measured:tc.measured,applicable:tc.applicable,coveragePercent:tc.coverage,compliancePercent:tc.health});
 }
});

it("separates coverage from compliance: a 100% compliance never reads as full compliance when evidence is incomplete",()=>{
 const page=executivePage("fr",[technicalSection("fr",{pass:4,fail:0,unknown:2,notApplicable:1})],[]);
 expect(page.modelVersion).toBe(EXECUTIVE_MODEL_VERSION);
 expect(page.evidence.modelVersion).toBe(EVIDENCE_MODEL_VERSION);
 const sources=page.evidence.sources;
 expect(sources.map(s=>s.id)).toEqual(["geo-v2-grid","technical-audit"]);
 const geo=sources[0];
 // The GEO universe: nothing evidenced per control, so compliance stays unknown — never 0, never 100.
 expect(geo).toMatchObject({status:"computed",pass:0,fail:0,notApplicable:0,applicable:42,measured:0,coveragePercent:0,compliancePercent:null});
 expect(geo.unknown).toBe(page.geoControls.unknownControls);
 const technical=sources[1];
 // Coverage 4/6 evidenced (67%), compliance 4/4 evidenced (100%): the 100% is
 // explicitly scoped to evidenced controls, and 2 applicable controls remain unknown.
 expect(technical).toMatchObject({status:"computed",pass:4,fail:0,unknown:2,notApplicable:1,applicable:6,measured:4,coveragePercent:67,compliancePercent:100});
 expect(technical.note).toContain("contrôles applicables avec preuve uniquement");
 expect(technical.note).toContain("2");
 // Exports: every figure carries its explicit denominator, so the compliance
 // line can never be read as a global 100%.
 const snapshot=reportSnapshot("00000000-0000-4000-8000-000000000001",{revision:1,createdAt:"2026-12-10T10:00:00.000Z",template:{id:"t",revision:1,name:"GEO",language:"fr",modules:["technical"],brand:null},title:"Rapport",summary:"",actions:[],sections:[technicalSection("fr",{pass:4,fail:0,unknown:2,notApplicable:1})],scopeFingerprint:"fp"});
 const markdown=studioMarkdown(snapshot);
 expect(markdown).toContain("Couverture des preuves: 67 % (4/6 mesurés)");
 expect(markdown).toContain("Conformité (contrôles avec preuve): 100 % (4/4 réussis)");
 expect(markdown).toContain("Inconnus: 2 · N/A: 1");
 const html=studioHtml(snapshot);
 expect(html).toContain("Couverture des preuves et conformité");
 expect(html).toContain("67 % (4/6 mesurés)");
 expect(html).toContain("100 % (4/4 réussis)");
});

it("zero denominator leaves the percentages unknown, never 0 or 100 (U04.03 acceptance)",()=>{
 // Nothing evidenced among applicable controls: coverage is a true 0, compliance unknown.
 const none=executivePage("en",[technicalSection("en",{pass:0,fail:0,unknown:3,notApplicable:0})],[]);
 expect(none.evidence.sources[1]).toMatchObject({coveragePercent:0,compliancePercent:null});
 expect(none.evidence.sources[1].note).toContain("never 0% or 100%");
 // No applicable control at all (all N/A): even the coverage denominator is zero.
 const allNa=executivePage("en",[technicalSection("en",{pass:0,fail:0,unknown:0,notApplicable:5})],[]);
 expect(allNa.evidence.sources[1]).toMatchObject({coveragePercent:null,compliancePercent:null,notApplicable:5});
 // The exports render null as unknown — and claim no 100% figure anywhere:
 // the only "100 %" strings left are the honesty notes themselves.
 const snapshot=reportSnapshot("00000000-0000-4000-8000-000000000002",{revision:1,createdAt:"2026-12-10T10:00:00.000Z",template:{id:"t",revision:1,name:"GEO",language:"en",modules:["technical"],brand:null},title:"Report",summary:"",actions:[],sections:[technicalSection("en",{pass:0,fail:0,unknown:0,notApplicable:5})],scopeFingerprint:"fp"});
 const markdown=studioMarkdown(snapshot);
 expect(markdown).toContain("unknown (zero denominator)");
 expect(markdown).toContain("unknown (no evidenced control)");
 expect(markdown).not.toContain("Compliance (evidenced controls): 100 %");
 expect(markdown).not.toContain("Evidence coverage: 100 %");
 expect(studioHtml(snapshot)).toContain("unknown (zero denominator)");
});

it("keeps compliance below 100 with explicit denominators when corrections exist",()=>{
 const section=technicalSection("fr",{pass:3,fail:1,unknown:1,notApplicable:0},[
  ["https://example.com/a","seo.meta:Canonical","Échec","2026-12-01","Fix the canonical URL"],
  ["https://example.com/b","seo.meta:Canonical","Inconnu","2026-12-01",""],
 ]);
 const page=executivePage("fr",[section],[]);
 const technical=page.evidence.sources[1];
 expect(technical).toMatchObject({coveragePercent:80,compliancePercent:75,measured:4,applicable:5});
 expect(page.corrections.length).toBe(1);
 const snapshot=reportSnapshot("00000000-0000-4000-8000-000000000003",{revision:1,createdAt:"2026-12-10T10:00:00.000Z",template:{id:"t",revision:1,name:"GEO",language:"fr",modules:["technical"],brand:null},title:"Rapport",summary:"",actions:[],sections:[section],scopeFingerprint:"fp"});
 const markdown=studioMarkdown(snapshot);
 expect(markdown).toContain("Couverture des preuves: 80 % (4/5 mesurés)");
 expect(markdown).toContain("Conformité (contrôles avec preuve): 75 % (3/4 réussis)");
});

it("reports legacy revisions without structured counts as unavailable, never recomputed",()=>{
 const page=executivePage("fr",[technicalSection("fr",undefined)],[]);
 const technical=page.evidence.sources[1];
 expect(technical.status).toBe("unavailable");
 if(technical.status!=="unavailable")throw Error("unreachable");
 expect(technical.note).toContain("ne transporte pas de comptes de preuve structurés");
 // A report without a technical module lists the GEO universe only.
 const geoOnly=executivePage("en",[],[]);
 expect(geoOnly.evidence.sources.map(s=>s.id)).toEqual(["geo-v2-grid"]);
});

it("carries the real audit's structured counts through every surface (integration)",async()=>{
 const reg=new DomainVerificationRegistry();reg.close();
 const db=new Database(path.join(dir,"registry.db"));
 db.prepare("INSERT INTO domain_grants (hostname,tenant_id,actor_id,verified_at,expires_at,status) VALUES (?,?,?,?,?,?)").run("example.com","acme","user",new Date(Date.now()-1000).toISOString(),new Date(Date.now()+3600000).toISOString(),"verified");db.close();
 const dep={now:Date.now,verify:()=>{},fetch:async(url:string)=>({url,status:url.endsWith("robots.txt")?404:200,ok:true,headers:{"content-type":"text/html"},body:"<html><body><main>Page</main></body></html>"})};
 const j=createSiteAudit(ctx({start:"https://example.com/",maxPages:1,confirmed:true}),dep);await stepSiteAudit(ctx({id:j.id}),dep);
 const t=saveStudioTemplate(ctx({revision:0,template:{name:"Technical",language:"en",modules:["technical"]}}));
 const report=generateStudioReport(ctx({previous:0,templateId:t.id,templateRevision:t.revision,title:"Evidence report",summary:"",actions:[],auditId:j.id,confirmed:true}));
 const revision=studioRead(ctx({id:report.id,revision:1}));
 const section=revision.sections[0];
 expect(section.evidence).toBeDefined();
 const snapshot=reportSnapshot(report.id,revision);
 const source=snapshot.executive.evidence.sources.find(s=>s.id==="technical-audit");
 if(source?.status!=="computed")throw Error("technical source not computed");
 // The executive source mirrors the section's structured counts exactly.
 expect({pass:source.pass,fail:source.fail,unknown:source.unknown,notApplicable:source.notApplicable}).toEqual(section.evidence);
 const status=evidenceStatus(section.evidence!);
 expect({coveragePercent:source.coveragePercent,compliancePercent:source.compliancePercent}).toEqual({coveragePercent:status.coveragePercent,compliancePercent:status.compliancePercent});
 // Client portal: the presentation carries the same evidence block.
 expect(snapshotPresentation(snapshot).executive.evidence).toEqual(snapshot.executive.evidence);
 // Exports render the block; the Markdown evidence lines add no pipe line,
 // so the findings tables stay the only tables (robust parse: the technical
 // summary row ends with an empty cell).
 const markdown=studioMarkdown(snapshot);
 expect(markdown).toContain("### Evidence coverage and compliance");
 const pipeLines=markdown.split("\n").filter(line=>line.startsWith("|"));
 expect(pipeLines.length).toBe(2+snapshot.findings.reduce((sum,s)=>sum+s.rows.length,0));
 const rows=pipeLines.slice(2).map(line=>line.slice(1,-1).split(" | ").map(cell=>cell.trim().replace(/\\\|/g,"|")));
 expect(rows).toEqual(snapshot.findings.flatMap(s=>s.rows));
 const html=studioHtml(snapshot);
 expect(html).toContain("Evidence coverage and compliance");
 // U04.04 — the paginated table of contents precedes the sections, so the
 // order is asserted on the section anchors, not on heading text.
 expect(html.indexOf("Evidence coverage and compliance")).toBeLessThan(html.indexOf("id='summary'"));
 expect((await studioPdf(snapshot)).subarray(0,4).toString()).toBe("%PDF");
});
