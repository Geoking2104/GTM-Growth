import {describe,it,expect} from "vitest";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {InMemoryTransport} from "@modelcontextprotocol/sdk/inMemory.js";
import {createMcpServer} from "../src/mcp/http.js";
import {appKind,appUri,appToolMeta,attachAppData,projectAppData,APP_MIME,APP_TOOLS} from "../src/mcp/apps-data.js";
import {appResources,readAppResource} from "../src/mcp/apps-view.js";
describe("MCP Apps",()=>{
 it("exposes exactly seven static sandboxed views linked to existing tools",()=>{
  expect(appResources()).toHaveLength(7);
  for(const [name,kind] of Object.entries(APP_TOOLS)){
   expect(appKind(name)).toBe(kind);expect(appToolMeta(name)?.ui.resourceUri).toBe(appUri(kind));
   const r=readAppResource(appUri(kind)).contents[0];expect(r.mimeType).toBe(APP_MIME);
   expect(r.text).toContain("ui/initialize");expect(r.text).toContain("ui/notifications/tool-result");expect(r.text).toContain("connect-src 'none'");expect(r.text).not.toContain("innerHTML");expect(r.text).not.toContain("tools/call");expect(r._meta.ui.csp.connectDomains).toEqual([]);
  }
  expect(()=>readAppResource("file:///etc/passwd")).toThrow();
 });
 it("keeps unknowns, real zero and distinct rows; preserves legacy text and errors",()=>{
  const text=JSON.stringify({source:"gsc",rows:[{query:"<img src=x>",observations:[{page:"https://example.com",clicks:0,impressions:null,position:null}]}]});
  const old={content:[{type:"text",text}]};
  const result=attachAppData("free_seo.keywords",old) as {content:unknown;structuredContent:{gtmApp:{rows:Array<{cells:unknown[]}>}}};
  expect(result.content).toBe(old.content);expect(result.structuredContent.gtmApp.rows[0].cells.slice(0,5)).toEqual(["<img src=x>","https://example.com",0,null,null]);
  const failure={isError:true,content:old.content};expect(attachAppData("free_seo.keywords",failure)).toBe(failure);expect(attachAppData("unknown",old)).toBe(old);
  expect(projectAppData("ranks",{rows:[{query:"x",points:[{date:"2026-10-01",position:4},{date:"2026-11-01",position:null}],delta:null}]} )?.rows[0]).toMatchObject({cells:["x",null,null],points:[{value:4},{value:null}]});
  expect(projectAppData("traffic",{daily:[{date:"20261201",sessions:"0"}],totals:{sessions:"0"}})?.chart?.points[0].value).toBe(0);
  expect(projectAppData("geo",{error:"unavailable",score:0})?.cards).toEqual([]);
  expect(projectAppData("visibility",{byMode:{"consumer-ui":{visibility:{value:40,runCount:5}},"api-approximation":{visibility:{value:80,runCount:2}}}})?.rows.filter(r=>r.cells[1]==="visibility").map(r=>r.cells)).toEqual([["consumer-ui","visibility",40,5],["api-approximation","visibility",80,2]]);
 });
 it("advertises resources through the existing SDK and refuses unscoped private reads",async()=>{
  const server=createMcpServer(),client=new Client({name:"test",version:"1.0.0"},{capabilities:{}}),[ct,st]=InMemoryTransport.createLinkedPair();
  try{await server.connect(st);await client.connect(ct);const tools=await client.listTools();const entry=tools.tools.find(t=>t.name==="free_seo.keywords");expect(entry?._meta).toMatchObject({ui:{resourceUri:appUri("keywords")}});
   const listing=await client.listResources();expect(listing.resources).toHaveLength(7);const resource=await client.readResource({uri:appUri("keywords")});expect(resource.contents[0].mimeType).toBe(APP_MIME);
   const denied=await client.callTool({name:"free_seo.keywords",arguments:{}});expect(denied.isError).toBe(true);expect(denied.structuredContent).toBeUndefined();
  }finally{await client.close();await server.close();}
 });
});
