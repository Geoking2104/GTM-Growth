import {expect,it} from "vitest";
import {analyseBacklinks} from "../src/console/free-backlinks.js";
const own=new Set(["example.com"]),rivals=new Set(["rival.com"]);
const sample={observedOn:"2026-11-25",source:"common-crawl-graph" as const,reference:"sample",authorised:true as const,edges:[{from:"publisher.com",to:"rival.com"},{from:"publisher.com",to:"rival.com"},{from:"shared.com",to:"rival.com"},{from:"shared.com",to:"www.example.com"}]};
it("deduplicates edges, counts referring hosts and finds only sample gaps",()=>{
 const d=analyseBacklinks(sample,own,rivals);
 expect(d.uniqueEdges).toBe(3);expect(d.ownReferringHosts).toBe(1);expect(d.ownPageLinkPairs).toBe(0);
 expect(d.prospects.map(p=>p.domain)).toEqual(["publisher.com"]);expect(d.prospects[0].status).toBe("own-link-not-in-sample");
});
it("refuses out-of-scope targets and fabricated page-level graph evidence",()=>{
 expect(()=>analyseBacklinks({...sample,edges:[{from:"publisher.com",to:"foreign.com"}]},own,rivals)).toThrow("BACKLINK_TARGET_SCOPE");
 expect(()=>analyseBacklinks({...sample,edges:[{from:"publisher.com",to:"rival.com",sourceUrl:"https://publisher.com/a",targetUrl:"https://rival.com/b"}]},own,rivals)).toThrow("BACKLINK_GRAPH_HAS_NO_PAGE_EVIDENCE");
});
