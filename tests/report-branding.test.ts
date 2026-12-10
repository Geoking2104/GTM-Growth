import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {saveStudioTemplate,generateStudioReport,studioRead} from "../src/report/studio.js";
import {reportSnapshot,SNAPSHOT_RENDER_VERSION} from "../src/report/snapshot.js";
import {studioHtml,studioMarkdown,studioPdf} from "../src/report/studio-export.js";
import {accentInk,defaultBrand,parseBrand,resolveBrand,DEFAULT_BRAND_ACCENT,DEFAULT_BRAND_NAME} from "../src/report-access/brand.js";
import {changeDecision,closeDecisionStores} from "../src/console/decision-store.js";
import type {Tenant} from "../src/tenants/store.js";
import type {HandlerContext} from "../src/console/util.js";
let dir:string;
beforeEach(()=>{dir=mkdtempSync(path.join(tmpdir(),"report-branding-"));vi.stubEnv("DECISION_PATH",path.join(dir,"decision.db"));});
afterEach(()=>{closeDecisionStores();rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();});
const tenant={id:"acme",status:"active",domains:["example.com"],gscProperties:[],bingSites:[]} as unknown as Tenant;
const ctx=(body:Record<string,unknown>,t:Record<string,unknown>=tenant,role="tenant-admin")=>({url:"",body,user:{sub:"user"},tenancy:{tenant:t,role,memberships:[{id:(t as {id:string}).id,role}]}} as unknown as HandlerContext);
/** One canonical snapshot per case: the stored revision is the single
 * source, the template carries the optional agency brand. */
function snapshotOf(language:"fr"|"en",brand?:unknown){
 const template=saveStudioTemplate(ctx({revision:0,template:{name:"GEO",language,modules:["geo"],...(brand!==undefined?{brand}:{})}}));
 changeDecision("acme",s=>{s.overviews=[{url:"https://example.com/",at:"2026-12-01",score:50}];});
 const report=generateStudioReport(ctx({previous:0,templateId:template.id,templateRevision:template.revision,title:"Branding report",summary:"Declared",actions:[{channel:"SEO",title:"Fix",owner:"Team",start:"2026-12-01",end:"2026-12-02",criterion:"Check"}],confirmed:true}));
 return reportSnapshot(report.id,studioRead(ctx({id:report.id,revision:1})));
}

it("resolves one house identity with EN/FR parity and per-field agency fallback (U04.05)",()=>{
 expect(DEFAULT_BRAND_NAME).toBe("GTM Growth");
 expect(defaultBrand("fr")).toEqual({name:"GTM Growth",tagline:"Le système d'exploitation de la croissance open-source.",accentColor:"#6935dc"});
 expect(defaultBrand("en").tagline).toBe("The open-source Growth Operating System.");
 // No agency brand: the house identity, never a half-branded export.
 expect(resolveBrand(null,"en")).toEqual(defaultBrand("en"));
 // Partial agency brand: each field falls back per field, never a mix invented per customer.
 expect(resolveBrand({name:"Studio Némo",tagline:null,accentColor:null},"fr")).toEqual({name:"Studio Némo",tagline:defaultBrand("fr").tagline,accentColor:DEFAULT_BRAND_ACCENT});
 // Accessible accent ink: the house accent passes the AA guard, a near-white accent falls back to the report ink.
 expect(accentInk(DEFAULT_BRAND_ACCENT)).toBe(DEFAULT_BRAND_ACCENT);
 expect(accentInk("#f6f2ff")).toBe("#262144");
 expect(accentInk("#281649")).toBe("#281649");
});

it("renders the house brand, the growth mark and accessible markup on every export (U04.05 acceptance)",async()=>{
 const en=snapshotOf("en"),html=studioHtml(en);
 // The rendering contract bumps: the presentation changed, not the model.
 expect(SNAPSHOT_RENDER_VERSION).toBe(5);
 expect(en.renderVersion).toBe(SNAPSHOT_RENDER_VERSION);
 expect(html).toContain("GTM Growth");
 expect(html).toContain("The open-source Growth Operating System.");
 // Safe images: the growth mark is an inline SVG illustration — never an external or embedded image.
 expect(html).toContain("<svg");
 expect(html).not.toContain("<img");
 expect(html).not.toContain("<iframe");
 expect(html).not.toContain("<object");
 expect(html).not.toContain("<embed");
 expect(html).not.toContain("data:image");
 // Accessible HTML: language, labelled contents navigation, scoped column headers, captioned tables.
 expect(html).toContain('lang="en"');
 expect(html).toContain("aria-label='Contents'");
 expect(html).toContain("<th scope='col'>");
 expect(html).toContain("<caption class='sr'>");
 // Links keep an AA-readable accent: the house accent passes the ink guard as-is.
 expect(html).toContain(".toc a{color:#6935dc}");
 // EN/FR parity: the same structure and the localized house tagline in French
 // (the apostrophe is escaped in the HTML source).
 const fr=snapshotOf("fr"),frHtml=studioHtml(fr);
 expect(frHtml).toContain("Le système d&#39;exploitation de la croissance open-source.");
 expect(frHtml).toContain("aria-label='Sommaire'");
 // The same resolved identity leads the Markdown export.
 const markdown=studioMarkdown(fr);
 expect(markdown).toContain("GTM Growth — Le système d'exploitation de la croissance open-source.");
 expect(markdown).toContain("v1 · "+fr.createdAt+" · digest "+fr.contentDigest.slice(0,12));
 // The PDF renders from the same resolved identity and the same growth mark.
 const pdf=await studioPdf(en);
 expect(pdf.subarray(0,4).toString()).toBe("%PDF");
});

it("keeps the optional agency brand controlled: validated fields, escaped output, no house leak",async()=>{
 const brand=parseBrand({name:"Studio Némo & Co",tagline:"Référencement LLM",accentColor:"#123456"});
 if(!brand)throw new Error("expected a valid brand");
 const snapshotFr=snapshotOf("fr",{name:"Studio Némo & Co",tagline:"Référencement LLM",accentColor:"#123456"});
 expect(snapshotFr.branding).toEqual(brand);
 const html=studioHtml(snapshotFr);
 // Escaped output: the ampersand never reaches the document raw.
 expect(html).toContain("Studio Némo &amp; Co");
 expect(html).toContain("Référencement LLM");
 expect(html).toContain("background:#123456");
 // No house leak: name, tagline and accent all come from the agency brand only.
 expect(html).not.toContain("GTM Growth");
 expect(html).not.toContain("exploitation de la croissance");
 expect(html).not.toContain(DEFAULT_BRAND_ACCENT);
 const markdown=studioMarkdown(snapshotFr);
 expect(markdown).toContain("Studio Némo \\& Co");
 expect(markdown).not.toContain("GTM Growth");
 // The branded PDF renders the same controlled identity without error.
 expect((await studioPdf(snapshotFr)).subarray(0,4).toString()).toBe("%PDF");
 // Hostile brands never reach an export: the white-label contract rejects them at the boundary.
 expect(parseBrand({name:"<script>alert(1)</script>"})).toBeNull();
 expect(parseBrand({name:"KayrosLAB",evil:true})).toBeNull();
});
