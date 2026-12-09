import {expect,it} from "vitest";
import {customRulesSchema,customFindings,customAcceptance} from "../src/technical-seo/custom.js";
import {assessTechnicalPage} from "../src/technical-seo/rules.js";
const url="https://example.com/products/a";
const rules=customRulesSchema.parse([{id:"price",pathPrefix:"/products",tag:"meta",attribute:"itemprop",attributeValue:"price",expect:"present",required:true}]);
it("evaluates scoped literal checks without extracting values",()=>{
 const html='<meta itemprop="price" content="secret-amount">';
 const good=customFindings(rules,url,html);
 expect(good).toEqual([{id:"price",status:"pass",matches:1}]);
 expect(JSON.stringify(good)).not.toContain("secret-amount");
 expect(customFindings(rules,"https://example.com/products-other",html)[0].status).toBe("not-applicable");
 expect(customFindings(rules,url,null)[0].status).toBe("unknown");
 expect(customAcceptance(rules,[{url,custom:good}],false).status).toBe("passed");
 expect(customAcceptance(rules,[{url,custom:good}],true).status).toBe("blocked");
 expect(customAcceptance(rules,[],false).status).toBe("blocked");
 expect(customAcceptance(rules,[{url,custom:customFindings(rules,url,"")}],false).status).toBe("blocked");
});
it("rejects duplicate IDs, regex/tag injection and arbitrary attribute extraction",()=>{
 expect(()=>customRulesSchema.parse([...rules,...rules])).toThrow();
 expect(()=>customRulesSchema.parse([{...rules[0],tag:"script > *"}])).toThrow();
 expect(()=>customRulesSchema.parse([{...rules[0],attribute:"value"}])).toThrow();
});
it("recognises declaration signals, not certified expertise or normative HTML compliance",()=>{
 const result=assessTechnicalPage(url,'<html><head><title>Page</title><script type="application/ld+json">{bad}</script></head><body><article>Text</article><a href="/contact">Contact</a></body></html>',{});
 expect(result.find(f=>f.id==="trust.contact-link")?.status).toBe("pass");
 expect(result.find(f=>f.id==="trust.author-signal")?.status).toBe("fail");
 expect(result.find(f=>f.id==="html.jsonld.syntax")?.status).toBe("fail");
 expect(result.find(f=>f.id==="trust.editorial-review")?.status).toBe("unknown");
 expect(result.find(f=>f.id==="html.full-validation")?.status).toBe("unknown");
});
