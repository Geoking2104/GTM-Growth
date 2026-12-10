import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {createHash} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {createAgencyShare,listAgencyShares,readAgencyShare,revokeAgencyShare} from "../src/report/agency-shares.js";
import {saveStudioTemplate,generateStudioReport,deleteStudioReport} from "../src/report/studio.js";
import {readDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"agency-share-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));vi.stubEnv("AGENCY_SHARE_ENABLED","true");});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>,role="tenant-admin")=>({url:"",body,user:{sub:"owner"},tenancy:{tenant,memberships:[{id:"acme",role}],role}} as unknown as HandlerContext);
const store={get:(id:string)=>id==="acme"?tenant:undefined};
function setup(){const t=saveStudioTemplate(ctx({revision:0,template:{name:"SEO",language:"en",modules:["geo"]}}));const payload={previous:0,templateId:t.id,templateRevision:t.revision,title:"Original",summary:"",actions:[],confirmed:true};const r=generateStudioReport(ctx(payload));generateStudioReport(ctx({...payload,id:r.id,previous:1,title:"New revision"}));return r.id;}
it("shares only the pinned revision, stores no secret and refuses invalid tenant or token",()=>{
 const id=setup(),now=Date.parse("2026-12-01");
 const share=createAgencyShare(ctx({id,revision:1,recipient:"Client@Example.org",label:"Client A",days:7,confirmed:true}),now);
 expect(readAgencyShare(store,"acme",share.token,now).revision.title).toBe("Original");
 expect(readAgencyShare(store,"acme",share.token,now).recipientDigest).toBe(createHash("sha256").update("client@example.org").digest("hex"));
 expect(JSON.stringify(readDecision("acme"))).not.toContain(share.token);
 expect(JSON.stringify(listAgencyShares(ctx({}),now))).not.toContain(share.token);
 expect(listAgencyShares(ctx({},"tenant-user"),now).shares).toEqual([]);
 expect(()=>readAgencyShare(store,"other",share.token,now)).toThrow();
 expect(()=>readAgencyShare(store,"acme","x".repeat(43),now)).toThrow();
 expect(()=>readAgencyShare(store,"acme",share.token,now+7*86400000)).toThrow();
 expect(()=>createAgencyShare(ctx({id,revision:1,recipient:"client@example.org",label:"Client",days:7,confirmed:true},"tenant-user"),now)).toThrow();
 revokeAgencyShare(ctx({id:share.id,confirmed:true}),now);
 expect(()=>readAgencyShare(store,"acme",share.token,now)).toThrow();
});
it("binds every share to one verified recipient, never storing the raw address (U04.06)",()=>{
 const id=setup(),now=Date.parse("2026-12-01");
 // The recipient is required and normalised; only its SHA-256 digest is stored.
 expect(()=>createAgencyShare(ctx({id,revision:1,label:"Client",days:7,confirmed:true}),now)).toThrow();
 expect(()=>createAgencyShare(ctx({id,revision:1,recipient:"pas une adresse",label:"Client",days:7,confirmed:true}),now)).toThrow();
 expect(()=>createAgencyShare(ctx({id,revision:1,recipient:"x@y..z",label:"Client",days:7,confirmed:true}),now)).toThrow();
 const share=createAgencyShare(ctx({id,revision:1,recipient:"  Recipient@Example.ORG ",label:"Client A",days:7,confirmed:true}),now);
 const stored=JSON.stringify(readDecision("acme"));
 expect(stored).not.toContain("Recipient@Example.ORG");
 expect(stored).not.toContain("recipient@example.org");
 expect(stored).toContain(createHash("sha256").update("recipient@example.org").digest("hex"));
 // The admin listing never carries the recipient address or the capability token.
 const listed=JSON.stringify(listAgencyShares(ctx({}),now));
 expect(listed).not.toContain("recipient@example.org");
 expect(listed).not.toContain(share.token);
 expect(listed).not.toContain("recipientDigest");
});
it("fails closed on scope change, suspension, feature disable and report deletion",()=>{
 const id=setup(),now=Date.now(),share=createAgencyShare(ctx({id,revision:1,recipient:"client@example.org",label:"Client",days:1,confirmed:true}),now);
 expect(()=>readAgencyShare({get:()=>({...tenant,domains:["changed.com"]})},"acme",share.token,now)).toThrow();
 expect(()=>readAgencyShare({get:()=>({...tenant,status:"suspended"})},"acme",share.token,now)).toThrow();
 vi.stubEnv("AGENCY_SHARE_ENABLED","false");
 expect(()=>readAgencyShare(store,"acme",share.token,now)).toThrow();
 vi.stubEnv("AGENCY_SHARE_ENABLED","true");deleteStudioReport(ctx({id,confirmed:true}));
 expect(()=>readAgencyShare(store,"acme",share.token,now)).toThrow();
});
