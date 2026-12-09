/** Browser acceptance for the bounded rule editor; fixture only, no production requests. */
import assert from "node:assert/strict";
import express from "express";
import {chromium} from "playwright-core";
const app=express();app.use(express.static("site"));
app.get("/technical-editor-fixture",(req,res)=>res.type("html").send('<!doctype html><html lang="en"><body><main></main></body></html>'));
const server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const lang of ["fr","en"]){
  const page=await browser.newPage({viewport:{width:390,height:900}}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:"+server.address().port+"/technical-editor-fixture?lang="+lang);
  await page.evaluate(async()=>{const {customRuleEditor}=await import("/console/custom-rule-editor.js");const editor=customRuleEditor({editable:true});document.querySelector("main").append(editor.root);window.readRules=editor.values;});
  await page.locator("summary").click();
  const add=page.getByRole("button",{name:lang==="fr"?"Ajouter un contrôle":"Add check"});
  await add.click();
  await page.locator("[name=custom-id]").fill("product-price");
  await page.locator("[name=custom-pathPrefix]").fill("/products");
  await page.locator("[name=custom-attribute]").selectOption("itemprop");
  await page.locator("[name=custom-attributeValue]").fill("price");
  assert.deepEqual(await page.evaluate(()=>window.readRules()),[{id:"product-price",pathPrefix:"/products",tag:"meta",attribute:"itemprop",attributeValue:"price",text:"",expect:"present",required:true}]);
  for(let i=1;i<12;i++)await add.click();
  assert.equal(await add.isDisabled(),true);
  await page.getByRole("button",{name:lang==="fr"?"Retirer":"Remove",exact:true}).nth(2).click();
  await add.click();
  const rules=await page.evaluate(()=>window.readRules());assert.equal(rules.length,12);assert.equal(new Set(rules.map(r=>r.id)).size,12);
  await page.evaluate(async()=>{const {customRuleEditor}=await import("/console/custom-rule-editor.js");document.querySelector("main").replaceChildren(customRuleEditor({editable:false}).root);});
  await page.locator("summary").click();assert.equal(await page.getByRole("button",{name:lang==="fr"?"Ajouter un contrôle":"Add check"}).isDisabled(),true);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log("Technical editor FR/EN acceptance passed");
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
