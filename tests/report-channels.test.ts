import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {collectChannel} from "../src/report/channels.js";
import {studioPdf,studioHtml,studioMarkdown} from "../src/report/studio-export.js";
import {generateStudioReport,saveStudioTemplate,studioRead,studioRoutes} from "../src/report/studio.js";
import {reportSnapshot} from "../src/report/snapshot.js";
import {normalizeImport} from "../src/console/ai-visibility.js";
import {insertDataset,closeVisibilityStores} from "../src/console/ai-visibility-store.js";
import {closeDecisionStores} from "../src/console/decision-store.js";
import {createCompetitorPanel,importRankObservations} from "../src/console/competitor-research-store.js";
import {closeOpsStores} from "../src/console/ops-store.js";
import {closeSocialStores,updateState} from "../src/social/store.js";
import type {HandlerContext} from "../src/console/util.js";
import type {Post} from "../src/social/model.js";

let dir:string;
beforeEach(()=>{
 dir=mkdtempSync(join(tmpdir(),"channels-"));
 for(const [k,v] of Object.entries({DECISION_PATH:"decision.db",OPS_STORE_PATH:"ops",SOCIAL_PATH:"social.db",AI_VISIBILITY_PATH:"ai"}))vi.stubEnv(k,join(dir,v));
});
afterEach(()=>{
 closeDecisionStores();closeSocialStores();closeOpsStores();closeVisibilityStores();
 rmSync(dir,{force:true,recursive:true});vi.unstubAllEnvs();
});
function ctx(body:Record<string,unknown>,id="acme",role="tenant-admin"){
 return {body,user:{sub:"alice"},tenancy:{tenant:{id,status:"active",domains:["example.com"],gscProperties:[]},role,memberships:[{id,role}]}} as unknown as HandlerContext;
}
it("pins private social and AI measurements, and exports a safe client brief",async()=>{
 const date=new Date(Date.now()-86400000).toISOString().slice(0,10);
 updateState("acme",s=>{
   s.posts.push({id:"post",productUrl:"https://example.com/",variants:[{platform:"instagram",accountId:"account",caption:"private draft"}]} as Post);
   for(const revision of [1,2])s.observations.push({id:"obs",postId:"post",accountId:"account",date,observedAt:new Date().toISOString(),kind:"declared",revision,source:"private-source",importedBy:"alice",impressions:100,likes:1,shares:null,comments:0,saves:2,reach:0,clicks:revision,ga4Sessions:null,ga4Conversions:null});
 });
 insertDataset("acme",normalizeImport({brands:[{name:"Acme",website:"https://example.com"}],responses:[{prompt:"Which brand?",answer:"Acme offers a private answer",source:"Mistral",observedAt:"2026-01-02T00:00:00Z",citations:["https://example.com/"]}]}));
 const t=saveStudioTemplate(ctx({revision:0,template:{name:"Client",language:"fr",modules:["social","competitors","engines"]}}));
 const a={title:"Comparer <script>",channel:"Competitors",owner:"Team",start:"2026-01-01",end:"2026-01-07",criterion:"Checked"};
 const r=generateStudioReport(ctx({previous:0,templateId:t.id,templateRevision:t.revision,title:"Client",summary:"Résumé",actions:[a],confirmed:true}));
 const ref={id:r.id,revision:1};
 const rev=studioRead(ctx(ref));
 expect(rev.sections[0].rows).toEqual([[date,"instagram","declared","100 / 0 / 2","1 / 0 / — / 2","2.0% / —","— / —"]]);
 expect(rev.sections[1].status).toBe("unavailable");
 expect(rev.sections[2].rows[0]).toEqual(expect.arrayContaining(["Mistral","1 / 1","100.0%"]));
 expect(JSON.stringify(rev)).not.toMatch(/private-source|private draft|private answer/);
 expect(collectChannel(ctx({},"other"),"social",true).rows).toHaveLength(0);
 expect(()=>studioRead(ctx(ref,"other"))).toThrow();
 expect(()=>collectChannel(ctx({},"acme","viewer"),"social",true)).toThrow();
 const snap=reportSnapshot(r.id,rev);
 const html=studioHtml(snap),md=studioMarkdown(snap);
 expect(html).toContain("Tableau de bord");
 expect(html).toContain("Comparer &lt;script&gt;");
 expect(md).toContain("- [ ] Competitors");
 const route=studioRoutes.find(v=>v.path.endsWith("/actions"))!;
 expect(await route.handler(ctx(ref))).toMatchObject({text:expect.stringContaining("Concurrents")});
 const pdf=await studioPdf(snap);
 expect(pdf.toString("latin1",0,4)).toBe("%PDF");
 if(process.env.STUDIO_PREVIEW)writeFileSync(process.env.STUDIO_PREVIEW,pdf);
});


it("keeps ranks from the latest panel window scoped to the tenant",()=>{
 const cohort={market:"FR",locale:"fr-FR",engine:"google" as const,device:"all" as const,depth:10 as const,windowStart:"2026-01-01",windowEnd:"2026-01-31"};
 const panel=createCompetitorPanel("acme",{...cohort,name:"France",ownDomain:"example.com"});
 importRankObservations("acme",panel.id,cohort,[{keyword:"shoes",domain:"example.com",observedAt:"2026-01-10",method:"manual",position:4}]);
 expect(collectChannel(ctx({}),"competitors",false).rows[0].slice(1,4)).toEqual(["shoes","example.com","4"]);
 expect(collectChannel(ctx({},"other"),"competitors",false).rows).toEqual([]);
});
