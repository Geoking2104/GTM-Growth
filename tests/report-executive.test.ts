import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {saveStudioTemplate,generateStudioReport,studioRead,studioRoutes} from "../src/report/studio.js";
import {reportSnapshot,snapshotPresentation} from "../src/report/snapshot.js";
import {executivePage,EXECUTIVE_MODEL_VERSION} from "../src/report/executive.js";
import {studioHtml,studioMarkdown,studioPdf} from "../src/report/studio-export.js";
import {GEO_V2_CONTROLS} from "../src/geo/score/v2/approved-grid.js";
import {GRID_VERSION} from "../src/geo/score/v2/rubric.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";
import type {StudioAction,StudioSection} from "../src/report/studio.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"report-executive-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>,t:Record<string,unknown>=tenant,role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:t,role,memberships:[{id:(t as {id:string}).id,role}]}} as unknown as HandlerContext);
const technicalSection=(locale:"fr"|"en"):StudioSection=>({module:"technical",scope:"https://example.com/ · static",status:"available",
 columns:["URL","Contrôle","Statut","Date","Action proposée"],
 rows:[[ "2026-12-01",locale==="fr"?"Synthèse technique":"Technical summary","40%","2026-12-01",""],
  ["https://example.com/a","seo.meta:Canonical",locale==="fr"?"Échec":"fail","2026-12-01","Fix the canonical URL"],
  ["https://example.com/b","seo.meta:Canonical",locale==="fr"?"Échec":"fail","2026-12-01","Fix the canonical URL"],
  ["https://example.com/c","seo.meta:Canonical",locale==="fr"?"Inconnu":"unknown","2026-12-01",""],
  ["https://example.com/d","seo.meta:Robots meta",locale==="fr"?"Échec":"fail","2026-12-01","Allow indexing"]],
 totalRows:5,note:"static findings"});
const geoSection:StudioSection={module:"geo",scope:"",status:"available",columns:["URL","Date","Préparation GEO"],
 rows:[["https://example.com/","2026-12-01","50"],["https://example.com/x","2026-12-02","—"]],totalRows:2,note:"diagnosis"};
const keywordsSection:StudioSection={module:"keywords",scope:"",status:"unavailable",columns:[],rows:[],totalRows:0,note:"none"};
const actions:StudioAction[]=[
 {channel:"SEO",title:"Zeta",owner:"Team",start:"2026-12-05",end:"2026-12-06",criterion:"c3"},
 {channel:"GEO",title:"Alpha",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"c1"},
 {channel:"AI",title:"Mid",owner:"Team",start:"2026-12-03",end:"2026-12-04",criterion:"c2"},
 {channel:"CRM",title:"Last",owner:"Team",start:"2026-12-07",end:"2026-12-08",criterion:"c4"}];

it("projects the executive first page purely from the revision evidence (U04.02, fr)",()=>{
 const page=executivePage("fr",[technicalSection("fr"),geoSection,keywordsSection],actions);
 expect(page.modelVersion).toBe(EXECUTIVE_MODEL_VERSION);
 expect(page.title).toBe("Synthèse exécutive");
 // Top three priorities: the declared plan in start order, ranked 1-3.
 expect(page.mainAction).toMatchObject({rank:1,title:"Alpha",channel:"GEO",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"c1"});
 expect(page.priorities.map(p=>[p.rank,p.title])).toEqual([[1,"Alpha"],[2,"Mid"],[3,"Zeta"]]);
 expect(page.prioritiesNote).toContain("Trois premières actions");
 // Grouped corrections: summary row excluded, failures and unknowns stay
 // distinct, sample URLs capped at three, largest group first.
 expect(page.corrections).toEqual([
  {control:"seo.meta:Canonical",occurrences:3,failures:2,unknowns:1,sampleUrls:["https://example.com/a","https://example.com/b","https://example.com/c"],action:"Fix the canonical URL"},
  {control:"seo.meta:Robots meta",occurrences:1,failures:1,unknowns:0,sampleUrls:["https://example.com/d"],action:"Allow indexing"}]);
 // 42 GEO controls status: the approved versioned grid, nothing evidenced
 // per control in a studio snapshot — explicit unknowns, never a pass.
 const expected=GEO_V2_CONTROLS.reduce((map,control)=>{const entry=map.get(control.category)??{id:control.category,controls:0,points:0,evidenced:0,unknown:0};entry.controls+=1;entry.points+=control.maxPoints;entry.unknown+=1;map.set(control.category,entry);return map;},new Map<string,{id:string;controls:number;points:number;evidenced:number;unknown:number}>());
 expect(page.geoControls).toMatchObject({gridVersion:GRID_VERSION,totalControls:GEO_V2_CONTROLS.length,totalPoints:100,evidencedControls:0,unknownControls:GEO_V2_CONTROLS.length});
 expect(page.geoControls.categories).toEqual([...expected.values()]);
 expect(page.geoControls.note).toContain("inconnu n'est pas un échec");
 expect(page.geoControls.unlock.length).toBeGreaterThan(10);
 // Observed readiness comes from the geo rows; "—" stays null, never zero.
 expect(page.geoControls.observedReadiness).toEqual([{url:"https://example.com/",at:"2026-12-01",score:50},{url:"https://example.com/x",at:"2026-12-02",score:null}]);
 // Missing sources: only unavailable modules, each with what access unlocks.
 expect(page.missingSources).toEqual([{module:"keywords",missing:expect.any(String),unlocks:expect.any(String)}]);
 expect(page.missingSources[0].unlocks).toContain("Search Console");
 expect(page.note).toContain("snapshot canonique");
});

it("reports no main action instead of inventing one, and keeps unknowns distinct (en)",()=>{
 const page=executivePage("en",[technicalSection("en")],[]);
 expect(page.title).toBe("Executive summary");
 expect(page.mainAction).toBeNull();
 expect(page.mainActionNote).toContain("cannot be derived from evidence alone");
 expect(page.priorities).toEqual([]);
 expect(page.prioritiesNote).toContain("No declared priority");
 // English status labels group the same way; unknown is not a failure.
 expect(page.corrections).toEqual([
  {control:"seo.meta:Canonical",occurrences:3,failures:2,unknowns:1,sampleUrls:["https://example.com/a","https://example.com/b","https://example.com/c"],action:"Fix the canonical URL"},
  {control:"seo.meta:Robots meta",occurrences:1,failures:1,unknowns:0,sampleUrls:["https://example.com/d"],action:"Allow indexing"}]);
 expect(page.correctionsNote).toContain("unknown is not a failure");
 expect(page.missingSources).toEqual([]);
 expect(page.geoControls.unknownControls).toBe(42);
 // No technical evidence at all: explicit empty, not a fabricated group.
 const empty=executivePage("en",[keywordsSection],[]);
 expect(empty.corrections).toEqual([]);
 expect(empty.correctionsNote).toContain("No grouped technical finding");
 expect(empty.missingSources.map(m=>m.module)).toEqual(["keywords"]);
});

it("leads every surface from one snapshot: exports, portal presentation and route (U04.02 acceptance)",async()=>{
 const template=saveStudioTemplate(ctx({revision:0,template:{name:"GEO",language:"en",modules:["geo"]}}));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-01",score:50}];});
 const report=generateStudioReport(ctx({previous:0,templateId:template.id,templateRevision:template.revision,title:"Executive report",summary:"Declared",actions:[{channel:"SEO",title:"Fix",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"Check"}],confirmed:true}));
 const snapshot=reportSnapshot(report.id,studioRead(ctx({id:report.id,revision:1})));
 // The executive page is part of the canonical snapshot and its digest input.
 expect(snapshot.executive.mainAction).toMatchObject({rank:1,title:"Fix"});
 expect(snapshot.executive.geoControls.observedReadiness).toEqual([{url:"https://example.com/",at:"2026-12-01",score:50}]);
 expect(reportSnapshot(report.id,studioRead(ctx({id:report.id,revision:1}))).contentDigest).toBe(snapshot.contentDigest);
 // Client portal: the presentation carries the same executive page.
 const presentation=snapshotPresentation(snapshot);
 expect(presentation.executive).toEqual(snapshot.executive);
 // HTML: the executive first page leads, before the declared summary.
 const html=studioHtml(snapshot);
 expect(html.indexOf("Executive summary")).toBeGreaterThan(-1);
 expect(html.indexOf("Executive summary")).toBeLessThan(html.indexOf("Declared summary"));
 expect(html).toContain("Main action");
 expect(html).toContain("GEO controls (grid v2.0.0)");
 // Markdown: the executive page adds no pipe line, so the U04.01 fixture
 // still parses every pipe line back into exactly the findings rows.
 const markdown=studioMarkdown(snapshot);
 expect(markdown.indexOf("## Executive summary")).toBeLessThan(markdown.indexOf("## Declared summary"));
 expect(markdown).toContain("1. SEO · Fix · Team · 2026-12-01 — 2026-12-02 · Check");
 const rows=markdown.split("\n").filter(line=>line.startsWith("|")).slice(2).map(line=>line.slice(1,-1).trim().split(" | ").map(cell=>cell.replace(/\\\|/g,"|")));
 expect(rows).toEqual(snapshot.findings.flatMap(section=>section.rows));
 // PDF: rendered from the same snapshot object.
 expect((await studioPdf(snapshot)).subarray(0,4).toString()).toBe("%PDF");
 // Console route: members read the same executive page with the snapshot.
 const route=studioRoutes.find(route=>route.path==="/decision/report-studio/snapshot")!;
 const routed=await route.handler(ctx({id:report.id,revision:1}));
 expect(routed).toMatchObject({contentDigest:snapshot.contentDigest});
 expect(routed.executive).toEqual(snapshot.executive);
});
