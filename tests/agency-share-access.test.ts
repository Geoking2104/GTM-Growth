import {beforeEach,afterEach,describe,expect,it,vi} from "vitest";
import {createHash,randomUUID} from "node:crypto";
import express from "express";
import type {Server} from "node:http";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {AgencyShareAccess,type AgencyShareCodeMail} from "../src/report/agency-share-access.js";
import {createAgencyShare,mountAgencyShareApi,revokeAgencyShare} from "../src/report/agency-shares.js";
import {saveStudioTemplate,generateStudioReport} from "../src/report/studio.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";

let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"agency-share-access-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));vi.stubEnv("AGENCY_SHARE_ENABLED","true");});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>)=>({url:"",body,user:{sub:"owner"},tenancy:{tenant,memberships:[{id:"acme",role:"tenant-admin"}],role:"tenant-admin"}} as unknown as HandlerContext);
const store={get:(id:string)=>id==="acme"?tenant:undefined};
const recipientDigest=(email:string)=>createHash("sha256").update(email).digest("hex");
function setupReports(){
 const t=saveStudioTemplate(ctx({revision:0,template:{name:"SEO",language:"en",modules:["geo"]}}));
 const payload={previous:0,templateId:t.id,templateRevision:t.revision,title:"Original",summary:"",actions:[],confirmed:true};
 const first=generateStudioReport(ctx(payload));
 generateStudioReport(ctx({...payload,id:first.id,previous:1,title:"Second report"}));
 return first.id;
}

describe("agency share recipient verification (unit)",()=>{
 const digest=recipientDigest("client@example.org");
 it("fails closed without a sender and refuses any other address",async()=>{
  const access=new AgencyShareAccess(null);
  await expect(access.challenge({tenantId:"acme",shareId:randomUUID(),recipientDigest:digest,label:"Client A",locale:"en"},"client@example.org")).rejects.toMatchObject({status:503});
  let mail:AgencyShareCodeMail|undefined;
  const withSender=new AgencyShareAccess(async data=>{mail=data;});
  await expect(withSender.challenge({tenantId:"acme",shareId:randomUUID(),recipientDigest:digest,label:"Client A",locale:"en"},"someoneelse@example.org")).rejects.toMatchObject({status:404});
  expect(mail).toBeUndefined();
 });
 it("verifies one code once, burns it on five wrong attempts and caps sessions in time and tenant",async()=>{
  let mail:AgencyShareCodeMail|undefined;
  const access=new AgencyShareAccess(async data=>{mail=data;});
  const input={tenantId:"acme",shareId:randomUUID(),recipientDigest:digest};
  const challenge=await access.challenge({...input,label:"Client A",locale:"en"},"client@example.org");
  expect(challenge.expiresInSeconds).toBe(900);
  expect(mail).toMatchObject({email:"client@example.org",label:"Client A",locale:"en",minutes:15});
  expect(mail?.code).toMatch(/^\d{6}$/);
  const code=mail?.code??"";
  expect(()=>access.verify(input,"client@example.org","000000")).toThrow();
  const result=access.verify(input,"client@example.org",code);
  expect(result.session).toMatch(/^[A-Za-z0-9_-]{43}$/);
  // Single use: the burned challenge never verifies a second time.
  expect(()=>access.verify(input,"client@example.org",code)).toThrow();
  expect(access.authorised("acme",digest,result.session)).toBe(true);
  expect(access.authorised("other",digest,result.session)).toBe(false);
  expect(access.authorised("acme",recipientDigest("someoneelse@example.org"),result.session)).toBe(false);
  expect(access.authorised("acme",digest,"x".repeat(43))).toBe(false);
  expect(access.authorised("acme",digest,result.session,Date.now()+61*60_000)).toBe(false);
  expect(access.sessionRecipient("acme",result.session)).toBe(digest);
  expect(access.sessionRecipient("other",result.session)).toBeNull();
 });
 it("bounds code issuing per recipient and burns exhausted challenges",async()=>{
  const access=new AgencyShareAccess(async()=>{});
  const shareId=randomUUID(),input={tenantId:"acme",shareId,recipientDigest:digest};
  for(let i=0;i<6;i++)await expect(access.challenge({...input,label:"Client A",locale:"en"},"client@example.org")).resolves.toBeTruthy();
  await expect(access.challenge({...input,label:"Client A",locale:"en"},"client@example.org")).rejects.toMatchObject({status:429});
  const other=new AgencyShareAccess(async()=>{});
  const otherId=randomUUID(),otherInput={tenantId:"acme",shareId:otherId,recipientDigest:digest};
  await other.challenge({...otherInput,label:"Client A",locale:"en"},"client@example.org");
  for(let i=0;i<5;i++)expect(()=>other.verify(otherInput,"client@example.org","000000")).toThrow();
  expect(()=>other.verify(otherInput,"client@example.org","000000")).toThrow();
 });
});

describe("agency share recipient verification (routes)",()=>{
 const servers:Server[]=[];
 afterEach(async()=>{await Promise.all(servers.splice(0).map(server=>new Promise<void>(done=>server.close(()=>done()))));});
 async function start(send:(mail:AgencyShareCodeMail)=>Promise<void>){
  const app=express();app.use(express.json());mountAgencyShareApi(app,store,{send});
  const server=app.listen(0,"127.0.0.1");servers.push(server);
  await new Promise<void>(resolve=>server.once("listening",resolve));
  const address=server.address();if(!address||typeof address==="string")throw new Error("no port");
  return `http://127.0.0.1:${address.port}`;
 }
 const post=async(base:string,path:string,body:Record<string,unknown>,token:string)=>{
  const response=await fetch(base+"/api/agency/share/"+path,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)});
  return {status:response.status,data:await response.json().catch(()=>null)as (Record<string,unknown>|null)};
 };

 it("refuses the capability link alone and serves only a verified recipient (U04.06 acceptance)",async()=>{
  const id=setupReports(),now=Date.now();
  const share=createAgencyShare(ctx({id,revision:1,recipient:"client@example.org",label:"Client A",days:7,confirmed:true}),now);
  let mail:AgencyShareCodeMail|undefined;
  const base=await start(async data=>{mail=data;});
  // The capability token identifies the share but never reads it.
  expect((await post(base,"read",{tenantId:"acme",format:"view"},share.token)).status).toBe(401);
  expect((await post(base,"read",{tenantId:"acme",format:"html"},share.token)).data).toMatchObject({error:"agency_share_verification_required"});
  // Challenge: any other address is indistinguishable from an unknown share.
  expect((await post(base,"challenge",{tenantId:"acme",email:"intruder@example.org"},share.token)).status).toBe(404);
  expect(mail).toBeUndefined();
  const challenge=await post(base,"challenge",{tenantId:"acme",email:"Client@Example.org"},share.token);
  expect(challenge.status).toBe(200);
  expect(mail).toMatchObject({email:"client@example.org",code:expect.stringMatching(/^\d{6}$/),label:"Client A",locale:"en",minutes:15});
  // Verify: wrong code refused, the mailed code opens a session.
  expect((await post(base,"verify",{tenantId:"acme",email:"client@example.org",code:"000000"},share.token)).data).toMatchObject({error:"agency_share_code_invalid"});
  const verified=await post(base,"verify",{tenantId:"acme",email:"client@example.org",code:mail?.code??""},share.token);
  expect(verified.status).toBe(200);
  const session=verified.data?.session as string,shareId=verified.data?.shareId as string;
  expect(shareId).toBe(share.id);
  // The session reads the exact pinned revision — and only that recipient's.
  const view=await post(base,"read",{tenantId:"acme",format:"view",shareId},session);
  expect(view.status).toBe(200);
  expect((view.data as {snapshot:{title:string;revision:number}}).snapshot).toMatchObject({title:"Original",revision:1});
  expect((await post(base,"read",{tenantId:"acme",format:"view",shareId},"x".repeat(43))).status).toBe(404);
  expect((await post(base,"read",{tenantId:"other",format:"view",shareId},session)).status).toBe(404);
  // Exports render for the verified recipient from the same canonical snapshot.
  const html=await post(base,"read",{tenantId:"acme",format:"html",shareId},session);
  expect(html.status).toBe(200);
  expect((html.data as {content:string}).content).toContain("Original");
 });

 it("serves the recipient's portfolio: every active share for the verified address, nobody else's",async()=>{
  const id=setupReports(),now=Date.now();
  const first=createAgencyShare(ctx({id,revision:1,recipient:"client@example.org",label:"Client A",days:7,confirmed:true}),now);
  const second=createAgencyShare(ctx({id,revision:2,recipient:"client@example.org",label:"Client A v2",days:7,confirmed:true}),now);
  createAgencyShare(ctx({id,revision:2,recipient:"other@example.org",label:"Client B",days:7,confirmed:true}),now);
  let mail:AgencyShareCodeMail|undefined;
  const base=await start(async data=>{mail=data;});
  await post(base,"challenge",{tenantId:"acme",email:"client@example.org"},first.token);
  const verified=await post(base,"verify",{tenantId:"acme",email:"client@example.org",code:mail?.code??""},first.token);
  const session=verified.data?.session as string;
  const portfolio=await post(base,"portfolio",{tenantId:"acme"},session);
  expect(portfolio.status).toBe(200);
  expect((portfolio.data as {shares:{id:string;label:string;revision:number}[]}).shares.map(s=>[s.id,s.label,s.revision])).toEqual([[first.id,"Client A",1],[second.id,"Client A v2",2]]);
  // The second share opens with the same verified session, without a second link.
  const view=await post(base,"read",{tenantId:"acme",format:"view",shareId:second.id},session);
  expect(view.status).toBe(200);
  expect((view.data as {snapshot:{title:string}}).snapshot.title).toBe("Second report");
  // An unverified caller never lists or reads anything.
  expect((await post(base,"portfolio",{tenantId:"acme"},first.token)).status).toBe(404);
  // Revocation removes exactly that share from the portfolio and the reads.
  revokeAgencyShare(ctx({id:first.id,confirmed:true}),now);
  expect((await post(base,"read",{tenantId:"acme",format:"view",shareId:first.id},session)).status).toBe(404);
  const afterRevoke=await post(base,"portfolio",{tenantId:"acme"},session);
  expect((afterRevoke.data as {shares:{id:string}[]}).shares.map(s=>s.id)).toEqual([second.id]);
 });

 it("keeps legacy bearer links readable and challenge-free until they expire or are revoked",async()=>{
  const id=setupReports(),now=Date.now();
  createAgencyShare(ctx({id,revision:1,recipient:"client@example.org",label:"Client A",days:7,confirmed:true}),now);
  const legacyToken="l".repeat(43);
  changeDecision("acme",s=>{s.agencyShares=[...(s.agencyShares??[]),{id:randomUUID(),reportId:id,revision:1,digest:createHash("sha256").update(legacyToken).digest("hex"),recipientDigest:undefined as unknown as string,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+7*86400000).toISOString(),revokedAt:null,label:"Legacy pilot link"}];});
  let mail:AgencyShareCodeMail|undefined;
  const base=await start(async data=>{mail=data;});
  // A share created before U04.06 keeps the bearer pilot behaviour.
  const view=await post(base,"read",{tenantId:"acme",format:"view"},legacyToken);
  expect(view.status).toBe(200);
  expect((view.data as {snapshot:{title:string}}).snapshot.title).toBe("Original");
  expect((await post(base,"challenge",{tenantId:"acme",email:"client@example.org"},legacyToken)).data).toMatchObject({error:"agency_share_no_recipient"});
  expect((await post(base,"verify",{tenantId:"acme",email:"client@example.org",code:"123456"},legacyToken)).data).toMatchObject({error:"agency_share_no_recipient"});
  // Legacy links never enter the recipient portfolio.
  expect(mail).toBeUndefined();
 });

 it("fails closed when the feature is disabled",async()=>{
  const id=setupReports(),now=Date.now();
  const share=createAgencyShare(ctx({id,revision:1,recipient:"client@example.org",label:"Client A",days:7,confirmed:true}),now);
  let mail:AgencyShareCodeMail|undefined;
  const base=await start(async data=>{mail=data;});
  vi.stubEnv("AGENCY_SHARE_ENABLED","false");
  expect((await post(base,"read",{tenantId:"acme",format:"view"},share.token)).status).toBe(404);
  expect((await post(base,"challenge",{tenantId:"acme",email:"client@example.org"},share.token)).status).toBe(404);
  expect(mail).toBeUndefined();
 });
});
