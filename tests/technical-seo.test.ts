import {expect,it} from "vitest";
import {assessTechnicalPage,technicalCoverage,technicalRules} from "../src/technical-seo/rules.js";
import {evaluateTechnicalGate,TECHNICAL_METHOD} from "../src/technical-seo/gate.js";
const url="https://example.com/";
const html='<!doctype html><html lang="en"><head><title>Page</title><meta name="description" content="Description"><link rel="canonical" href="/"><meta charset="utf-8"></head><body><main><img alt="" width="50" height="50" src="/image"><label for="q">Query</label><input id="q"><button>Go</button></main></body></html>';
const checks=(body=html)=>assessTechnicalPage(url,body,{"content-type":"text/html","strict-transport-security":"max-age=31536000","content-security-policy":"default-src 'self'","x-content-type-options":"nosniff"});
it("registers stable unique rules, distinguishes decorative alt and missing measurements",()=>{
 const rules=technicalRules(),result=checks();expect(rules).toHaveLength(30);expect(new Set(rules.map(r=>r.id)).size).toBe(30);
 expect(result.find(f=>f.id==="a11y.image.alt")?.status).toBe("pass");
 expect(result.find(f=>f.id==="a11y.form.label")?.status).toBe("pass");
 expect(result.find(f=>f.id==="a11y.contrast")?.status).toBe("unknown");
 expect(result.find(f=>f.id==="core.canonical.single")?.status).toBe("pass");
 expect(technicalCoverage(result).coverage).toBeLessThan(100);
 expect(technicalCoverage([]).health).toBeNull();
});
it("flags defects without storing raw resource URLs or cookie values",()=>{
 const result=assessTechnicalPage(url,html.replace('alt=""','').replace('<button>Go</button>','<button></button><script src="http://example.net/private?token=sensitive"></script>'),{"set-cookie":"secret=private"});
 expect(result.find(f=>f.id==="a11y.image.alt")?.status).toBe("fail");
 expect(result.find(f=>f.id==="a11y.button.name")?.status).toBe("fail");
 expect(result.find(f=>f.id==="security.mixed-resource")?.status).toBe("fail");
 expect(JSON.stringify(result)).not.toContain("sensitive");expect(JSON.stringify(result)).not.toContain("secret");
 expect(assessTechnicalPage(url,"x".repeat(1024*1024+1),{}).every(f=>f.status==="unknown")).toBe(true);
});
const sample=(at:string,technical=checks())=>({method:TECHNICAL_METHOD,scope:"same",createdAt:at,queue:[],capped:false,pages:[{url,outcome:"html",technical}]});
it("gates comparable required evidence, refuses unknown or disappeared pages",()=>{
 const a=sample("2026-12-01"),b=sample("2026-12-02");
 expect(evaluateTechnicalGate(a,b,["core.title.single"]).status).toBe("passed");
 expect(evaluateTechnicalGate(a,b,["a11y.contrast"]).status).toBe("blocked");
 expect(evaluateTechnicalGate(a,sample("2026-12-02",checks(html.replace("<title>Page</title>",""))),["core.title.single"]).findings).toContainEqual({url,id:"core.title.single",reason:"regression"});
 expect(evaluateTechnicalGate(a,{...b,pages:[]},["core.title.single"]).status).toBe("blocked");
 expect(evaluateTechnicalGate(a,{...b,method:"old"},["core.title.single"]).status).toBe("not-comparable");
});
