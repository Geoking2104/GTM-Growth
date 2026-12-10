import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {saveStudioTemplate,generateStudioReport,studioRead,studioRoutes} from "../src/report/studio.js";
import {reportSnapshot,snapshotPresentation,SNAPSHOT_MODEL_VERSION,SNAPSHOT_RENDER_VERSION} from "../src/report/snapshot.js";
import {reportContents,CONTENTS_MODEL_VERSION,MODULE_LABELS} from "../src/report/contents.js";
import {executivePage} from "../src/report/executive.js";
import {studioHtml,studioMarkdown,studioPdf} from "../src/report/studio-export.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";
import type {StudioAction,StudioSection} from "../src/report/studio.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"report-contents-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>,t:Record<string,unknown>=tenant,role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:t,role,memberships:[{id:(t as {id:string}).id,role}]}} as unknown as HandlerContext);
const technicalSection:StudioSection={module:"technical",scope:"https://example.com/ · static",status:"available",
 columns:["URL","Contrôle","Statut","Date","Action proposée"],
 rows:[["https://example.com/a","seo.meta:Canonical","Échec","2026-12-01","Fix the canonical URL"]],
 totalRows:1,note:"static findings",evidence:{pass:3,fail:1,unknown:1,notApplicable:0},
 auditRef:{id:"11111111-1111-4111-8111-111111111111",start:"https://example.com/",method:"static"}};
const geoSection:StudioSection={module:"geo",scope:"",status:"available",columns:["URL","Date","Préparation GEO"],rows:[["https://example.com/","2026-12-01","50"]],totalRows:1,note:"diagnosis"};
const keywordsSection:StudioSection={module:"keywords",scope:"",status:"unavailable",columns:[],rows:[],totalRows:0,note:"none"};
const actions:StudioAction[]=[
 {channel:"SEO",title:"Zeta",owner:"Ops",start:"2026-12-05",end:"2026-12-06",criterion:"c3"},
 {channel:"GEO",title:"Alpha",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"c1"},
 {channel:"SEO",title:"Mid",owner:"Team",start:"2026-12-03",end:"2026-12-04",criterion:"c2"},
 {channel:"CRM",title:"Last",owner:"Team",start:"2026-12-07",end:"2026-12-08",criterion:"c4"}];

it("projects the paginated structure purely from the revision (U04.04, fr)",()=>{
 const page=executivePage("fr",[technicalSection,geoSection,keywordsSection],actions);
 const c=reportContents("fr",[technicalSection,geoSection,keywordsSection],actions);
 expect(c.modelVersion).toBe(CONTENTS_MODEL_VERSION);
 // Table of contents: document order, and no drift with the executive page title.
 expect(c.entries[0]).toEqual({id:"executive",kind:"executive",label:page.title});
 expect(c.entries.map(entry=>entry.id)).toEqual(["executive","summary","findings.technical","findings.geo","findings.keywords","workstreams","gantt","measurement","evidence","competitive"]);
 expect(c.entries.find(entry=>entry.id==="findings.geo")?.label).toBe(MODULE_LABELS.geo[0]);
 // Workstreams: declared actions grouped by channel, groups ordered by first
 // start, owners unique in first-appearance order — nothing invented.
 expect(c.workstreams.map(g=>[g.channel,g.firstStart,g.lastEnd,g.owners,g.actions.length])).toEqual([
  ["GEO","2026-12-01","2026-12-02",["Team"],1],
  ["SEO","2026-12-03","2026-12-06",["Team","Ops"],2],
  ["CRM","2026-12-07","2026-12-08",["Team"],1]]);
 expect(c.workstreams[1].actions.map(a=>a.title)).toEqual(["Mid","Zeta"]);
 // Evidence: the pinned audit reference when there is one, the explicit
 // absence otherwise; screenshots are never fabricated.
 const technical=c.evidence.entries.find(entry=>entry.module==="technical");
 expect(technical?.status).toBe("audit-referenced");
 expect(technical?.audit).toEqual({id:"11111111-1111-4111-8111-111111111111",start:"https://example.com/",method:"static"});
 expect(c.evidence.entries.filter(entry=>entry.status==="declared-only").map(entry=>entry.module)).toEqual(["geo","keywords"]);
 expect(c.evidence.screenshotNote).toContain("Aucune capture d'écran n'est fabriquée");
 // Competitive context: explicitly not measured, never an invented comparison.
 expect(c.competitive.status).toBe("not-measured");
 expect(c.competitive.note).toContain("Aucun contexte concurrentiel n'est mesuré");
 expect(c.competitive.unlock).toContain("ensemble concurrentiel");
 // Measurement plan: the declared criteria with their owner and window;
 // before/after outcomes stay out of this revision.
 expect(c.measurement.entries.map(m=>[m.title,m.owner,m.criterion])).toEqual([["Alpha","Team","c1"],["Mid","Team","c2"],["Zeta","Ops","c3"],["Last","Team","c4"]]);
 expect(c.measurement.note).toContain("avant/après");
});

it("keeps the english labels explicit and invents nothing on an empty plan (en)",()=>{
 const c=reportContents("en",[],[]);
 expect(c.entries[0].label).toBe("Executive summary");
 expect(c.entries.map(entry=>entry.id)).toEqual(["executive","summary","workstreams","gantt","measurement","evidence","competitive"]);
 expect(c.workstreams).toEqual([]);
 expect(c.measurement.entries).toEqual([]);
 expect(c.evidence.entries).toEqual([]);
 expect(c.competitive.note).toContain("No competitive context is measured");
 expect(c.note).toContain("unknowns stay explicit");
});

it("carries the contents structure through the snapshot contract and its digest",async()=>{
 const template=saveStudioTemplate(ctx({revision:0,template:{name:"GEO",language:"en",modules:["geo"]}}));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-01",score:50}];});
 const report=generateStudioReport(ctx({previous:0,templateId:template.id,templateRevision:template.revision,title:"Contents report",summary:"Declared",actions:[{channel:"SEO",title:"Fix",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"Check"}],confirmed:true}));
 const revision=studioRead(ctx({id:report.id,revision:1}));
 const snapshot=reportSnapshot(report.id,revision);
 expect(snapshot.modelVersion).toBe(SNAPSHOT_MODEL_VERSION);
 expect(snapshot.renderVersion).toBe(SNAPSHOT_RENDER_VERSION);
 expect(snapshot.contents).toEqual(reportContents("en",revision.sections,revision.actions));
 // The contents structure is part of the digest input: a different plan
 // never digests identically.
 const other=reportSnapshot(report.id,{...revision,actions:[{channel:"GEO",title:"Other",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"Check"}]});
 expect(other.contentDigest).not.toBe(snapshot.contentDigest);
 // The client-portal projection and the console route carry the same structure.
 expect(snapshotPresentation(snapshot).contents).toEqual(snapshot.contents);
 const route=studioRoutes.find(route=>route.path==="/decision/report-studio/snapshot")!;
 const routed=await route.handler(ctx({id:report.id,revision:1}));
 expect((routed as {contents:unknown}).contents).toEqual(snapshot.contents);
});

it("renders a paginated document from one snapshot across HTML, Markdown and PDF (U04.04 acceptance)",async()=>{
 const template=saveStudioTemplate(ctx({revision:0,template:{name:"GEO",language:"en",modules:["geo"]}}));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-01",score:50}];});
 const report=generateStudioReport(ctx({previous:0,templateId:template.id,templateRevision:template.revision,title:"Contents report",summary:"Declared",actions:[{channel:"SEO",title:"Fix",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"Check"}],confirmed:true}));
 const snapshot=reportSnapshot(report.id,studioRead(ctx({id:report.id,revision:1})));
 // HTML: the table of contents comes first and every anchor resolves to the
 // section it names, in the snapshot's own document order.
 const html=studioHtml(snapshot);
 expect(html.indexOf("id='toc'")).toBeGreaterThan(-1);
 for(const entry of snapshot.contents.entries){
  expect(html).toContain("href='#"+entry.id+"'");
  expect(html).toContain("id='"+entry.id+"'");
  expect(html.indexOf("href='#"+entry.id+"'")).toBeLessThan(html.indexOf("id='"+entry.id+"'"));
 }
 // Grouped workstreams, evidence policy, competitive status, measurement plan.
 expect(html).toContain("SEO · Fix · Team · 2026-12-01 — 2026-12-02 · Check");
 expect(html).toContain("No screenshot is fabricated");
 expect(html).toContain("Status : not measured");
 expect(html).toContain("Measurement criterion : Check");
 // Print pagination: every major section breaks to its own page and a
 // table row is never split or clipped.
 expect(html).toContain("break-before:page");
 expect(html).toContain("tr{break-inside:avoid}");
 // Markdown: the contents list and the new blocks, as plain lines — never a
 // pipe line, so the findings tables stay the only Markdown tables.
 const markdown=studioMarkdown(snapshot);
 expect(markdown).toContain("## Contents");
 expect(markdown).toContain("- [Executive summary](#executive)");
 expect(markdown).toContain("## Action plan: grouped workstreams");
 expect(markdown).toContain("## Channel Gantt");
 expect(markdown).toContain("## Measurement plan and owners");
 expect(markdown).toContain("## Evidence and screenshots");
 expect(markdown).toContain("## Competitive context");
 expect(markdown).toContain("- SEO · Fix · Team · 2026-12-01 — 2026-12-02 · Check");
 const pipeLines=markdown.split("\n").filter(line=>line.startsWith("|"));
 expect(pipeLines.length).toBe(2*snapshot.findings.length+snapshot.findings.reduce((sum,section)=>sum+section.rows.length,0));
 // Parse the findings tables back: two header lines per table, then the rows.
 let cursor=0;const rows:string[][]=[];
 for(const section of snapshot.findings){
  rows.push(...pipeLines.slice(cursor,cursor+2+section.rows.length).slice(2).map(line=>line.slice(1,-1).trim().split(" | ").map(cell=>cell.replace(/\\\|/g,"|"))));
  cursor+=2+section.rows.length;
 }
 expect(cursor).toBe(pipeLines.length);
 expect(rows).toEqual(snapshot.findings.flatMap(section=>section.rows));
 // PDF: paginated — a cover page plus one starting page per contents block,
 // every block retained (no clipped table, no dropped evidence).
 const pdf=await studioPdf(snapshot);
 expect(pdf.subarray(0,4).toString()).toBe("%PDF");
 const pageCount=(pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g)??[]).length;
 expect(pageCount).toBeGreaterThanOrEqual(1+snapshot.contents.entries.length);
});
