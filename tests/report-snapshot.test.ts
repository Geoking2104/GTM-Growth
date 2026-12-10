import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {saveStudioTemplate,generateStudioReport,studioRead,studioRoutes} from "../src/report/studio.js";
import {reportSnapshot,snapshotPresentation,SNAPSHOT_MODEL_VERSION,SNAPSHOT_RENDER_VERSION} from "../src/report/snapshot.js";
import {studioHtml,studioMarkdown,studioPdf} from "../src/report/studio-export.js";
import {handleToolCall,tools} from "../src/tools/index.js";
import {runWithMcpAuth} from "../src/mcp/context.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"report-snapshot-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>,t:Record<string,unknown>=tenant,role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:t,role,memberships:[{id:(t as {id:string}).id,role}]}} as unknown as HandlerContext);
function setup(){
 const template=saveStudioTemplate(ctx({revision:0,template:{name:"GEO",language:"en",modules:["geo"],brand:{name:"Acme",accentColor:"#123456"}}}));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-01",score:50}];});
 const report=generateStudioReport(ctx({previous:0,templateId:template.id,templateRevision:template.revision,title:"Snapshot report",summary:"Declared summary",actions:[{channel:"SEO",title:"Fix",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"Check"}],confirmed:true}));
 return {reportId:report.id,revision:studioRead(ctx({id:report.id,revision:1}))};
}
const mcpAuth=(t:Record<string,unknown>=tenant)=>({mode:"oauth" as const,sub:"user",scopes:["mcp:read"],tenant:t,role:"tenant-admin",platformAdmin:false,memberships:[{id:(t as {id:string}).id,role:"tenant-admin"}]});

it("projects the spec §4.2 snapshot contract with a deterministic digest",()=>{
 const {reportId,revision}=setup();
 const snapshot=reportSnapshot(reportId,revision);
 expect(snapshot).toMatchObject({modelVersion:SNAPSHOT_MODEL_VERSION,renderVersion:SNAPSHOT_RENDER_VERSION,id:reportId,revision:1,locale:"en",title:"Snapshot report",summary:"Declared summary",redaction:{policy:"verbatim"}});
 expect(snapshot.tenantScope).toBe(revision.scopeFingerprint);
 expect(snapshot.templateVersion).toMatchObject({id:revision.template.id,revision:revision.template.revision,name:"GEO"});
 expect(snapshot.branding).toMatchObject({name:"Acme",accentColor:"#123456"});
 expect(snapshot.findings[0]).toMatchObject({module:"geo",status:"available",totalRows:1});
 expect(snapshot.figures).toEqual([{key:"findings.geo.rows",value:1},{key:"findings.geo.totalRows",value:1},{key:"actionPlan",value:1}]);
 expect(snapshot.references).toEqual([]);
 expect(snapshot.contentDigest).toMatch(/^[0-9a-f]{64}$/);
 // Pure projection: the same revision always digests identically; another content never collides.
 expect(reportSnapshot(reportId,revision).contentDigest).toBe(snapshot.contentDigest);
 expect(reportSnapshot("00000000-0000-4000-8000-000000000000",revision).contentDigest).not.toBe(snapshot.contentDigest);
 // The client-portal projection carries the same canonical values, without workspace-internal fields.
 const presentation=snapshotPresentation(snapshot);
 expect(presentation.contentDigest).toBe(snapshot.contentDigest);
 expect(presentation.figures).toEqual(snapshot.figures);
 expect(presentation.findings).toEqual(snapshot.findings);
 expect(presentation.actionPlan).toEqual(snapshot.actionPlan);
 expect(presentation).not.toHaveProperty("tenantScope");
 expect(presentation).not.toHaveProperty("templateVersion");
 expect(presentation).not.toHaveProperty("id");
});

it("renders HTML, PDF, Markdown, MCP and the client portal from one snapshot (U04.01 acceptance)",async()=>{
 const {reportId,revision}=setup();
 const snapshot=reportSnapshot(reportId,revision);
 const digest=snapshot.contentDigest.slice(0,12);
 // Every export carries the identity line: revision, creation time and digest.
 const html=studioHtml(snapshot);
 expect(html).toContain('lang="en"');
 expect(html).toContain("v1 · "+snapshot.createdAt+" · digest "+digest);
 expect(html).toContain("Snapshot report");
 expect(html).toContain("1/1");
 const markdown=studioMarkdown(snapshot);
 expect(markdown).toContain("v1 · "+snapshot.createdAt+" · digest "+digest);
 // Fixtures compare normalized values: the Markdown table parses back into
 // exactly the snapshot findings rows — findings, figures and locale match.
 const rows=markdown.split("\n").filter(line=>line.startsWith("|")).slice(2).map(line=>line.slice(1,-1).trim().split(" | ").map(cell=>cell.replace(/\\\|/g,"|")));
 expect(rows).toEqual(snapshot.findings.flatMap(section=>section.rows));
 expect(markdown).toContain("- SEO · Fix · Team · 2026-12-01 — 2026-12-02 · Check");
 // The PDF renders from the same snapshot object (binary checked by header).
 const pdf=await studioPdf(snapshot);
 expect(pdf.subarray(0,4).toString()).toBe("%PDF");
 // Client portal: the presentation carries the same locale, revision, figures and digest.
 const presentation=snapshotPresentation(snapshot);
 expect(presentation).toMatchObject({locale:"en",revision:1,redaction:{policy:"verbatim"},contentDigest:snapshot.contentDigest});
 // Console route: /decision/report-studio/snapshot returns the same canonical snapshot.
 const route=studioRoutes.find(route=>route.path==="/decision/report-studio/snapshot")!;
 expect(route.needsUrl).toBe(false);
 const routed=await route.handler(ctx({id:reportId,revision:1}));
 expect(routed).toMatchObject({modelVersion:SNAPSHOT_MODEL_VERSION,contentDigest:snapshot.contentDigest,locale:"en",revision:1});
 expect(routed).not.toHaveProperty("template");
 // MCP: the registered tool returns the same snapshot for the member, and refuses other tenants and anonymous callers.
 expect(tools.map(tool=>tool.name)).toContain("report_studio.snapshot");
 const viaMcp=await runWithMcpAuth(mcpAuth(),async()=>handleToolCall("report_studio.snapshot",{id:reportId,revision:1}));
 const parsed=JSON.parse((viaMcp as {content:{type:string;text:string}[]}).content[0].text);
 expect(parsed).toMatchObject({modelVersion:SNAPSHOT_MODEL_VERSION,contentDigest:snapshot.contentDigest,locale:"en",revision:1,tenantScope:revision.scopeFingerprint});
 expect(parsed.figures).toEqual(snapshot.figures);
 expect(parsed.findings).toEqual(snapshot.findings);
 const other={...tenant,id:"other",domains:["other.com"]};
 const deniedOther=await runWithMcpAuth(mcpAuth(other),async()=>handleToolCall("report_studio.snapshot",{id:reportId,revision:1}));
 expect((deniedOther as {isError?:boolean}).isError).toBe(true);
 const deniedAnonymous=await handleToolCall("report_studio.snapshot",{id:reportId,revision:1});
 expect((deniedAnonymous as {isError?:boolean}).isError).toBe(true);
});

it("pins the exact immutable revision: a newer revision never rewrites the old snapshot",()=>{
 const template=saveStudioTemplate(ctx({revision:0,template:{name:"GEO",language:"en",modules:["geo"]}}));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-01",score:0}];});
 const payload={previous:0,templateId:template.id,templateRevision:template.revision,title:"Revision one",summary:"",actions:[],confirmed:true};
 const first=generateStudioReport(ctx(payload));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-02",score:50}];});
 generateStudioReport(ctx({...payload,id:first.id,previous:1,title:"Revision two"}));
 // The snapshot of revision 1 keeps the values observed at generation time;
 // a same-revision read after regeneration still digests identically.
 const pinned=reportSnapshot(first.id,studioRead(ctx({id:first.id,revision:1})));
 expect(pinned.title).toBe("Revision one");
 expect(pinned.findings[0].rows[0][2]).toBe("0");
 expect(pinned.contentDigest).toBe(reportSnapshot(first.id,studioRead(ctx({id:first.id,revision:1}))).contentDigest);
 const second=reportSnapshot(first.id,studioRead(ctx({id:first.id,revision:2})));
 expect(second.title).toBe("Revision two");
 expect(second.findings[0].rows[0][2]).toBe("50");
 expect(second.revision).toBe(2);
 expect(second.contentDigest).not.toBe(pinned.contentDigest);
});
