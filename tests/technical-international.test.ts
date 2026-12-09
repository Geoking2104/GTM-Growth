import {expect,it} from "vitest";
import {extractInternationalEvidence,internationalFindings,resolveInternationalFindings} from "../src/technical-seo/international.js";
import {assessTechnicalPage} from "../src/technical-seo/rules.js";
const a="https://example.com/en/",b="https://example.com/fr/";
const markup=(lang:string,here:string,other:string,otherLang:string,extra="")=>'<html lang="'+lang+'"><head><link rel="canonical" href="'+here+'"><link rel="alternate" hreflang="'+lang+'" href="'+here+'"><link rel="alternate" hreflang="'+otherLang+'" href="'+other+'">'+extra+'</head><body>Text</body></html>';
const page=(url:string,html:string)=>({url,outcome:"html",international:extractInternationalEvidence(html,url,{}),technical:assessTechnicalPage(url,html,{})});
it("checks observed reciprocal variants without issuing requests",()=>{
 const en=page(a,markup("en",a,b,"fr")),fr=page(b,markup("fr",b,a,"en"));
 expect(internationalFindings(en,[en,fr]).every(f=>f.status==="pass")).toBe(true);
 expect(internationalFindings(en,[en]).find(f=>f.id.endsWith("reciprocity"))?.status).toBe("unknown");
 expect(resolveInternationalFindings([en,fr])[0].technical.find(f=>f.id.endsWith("reciprocity"))?.status).toBe("pass");
});
it("flags measured missing return, noindex, canonical and language mismatch",()=>{
 const en=page(a,markup("en",a,b,"fr")),fr=page(b,'<html lang="de"><head><link rel="canonical" href="'+a+'"><meta name="robots" content="noindex"></head><body>Text</body></html>');
 const findings=internationalFindings(en,[en,fr]);
 for(const id of ["reciprocity","target-indexability","target-canonical","target-language"])expect(findings.find(f=>f.id.endsWith(id))?.status).toBe("fail");
});
it("does not retain off-origin or query-bearing targets",()=>{
 const en=page(a,markup("en",a,"https://external.com/?secret=hidden","fr"));
 expect(JSON.stringify(en.international)).not.toContain("hidden");expect(JSON.stringify(en.international)).not.toContain("external.com");
 expect(internationalFindings(en,[en]).find(f=>f.id.endsWith("reciprocity"))?.status).toBe("unknown");
});
