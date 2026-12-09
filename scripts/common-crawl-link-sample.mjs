#!/usr/bin/env node
// Extract bounded host edges from local Common Crawl host graph text files.
// No network or paid cloud query. Accepts gzip or plain files; IDs stay strings.
import {createReadStream} from "node:fs";
import {createGunzip} from "node:zlib";
import {createInterface} from "node:readline";
import {parseArgs} from "node:util";
const {values}=parseArgs({options:{vertices:{type:"string",multiple:true},edges:{type:"string",multiple:true},target:{type:"string",multiple:true},limit:{type:"string",default:"1000"}},strict:true});
const valid=h=>/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(h);
const targets=new Set(values.target||[]),limit=Number(values.limit);
if(!values.vertices?.length||!values.edges?.length||!targets.size||[...targets].some(h=>!valid(h))||!Number.isInteger(limit)||limit<1||limit>1000)throw Error("Supply --vertices FILE --edges FILE --target exact.host (repeat options for files/targets) --limit 1..1000");
async function* lines(paths){for(const path of paths){const input=createReadStream(path);const stream=path.endsWith(".gz")?input.pipe(createGunzip()):input;input.on("error",err=>stream.destroy(err));const rl=createInterface({input:stream,crlfDelay:Infinity});try{for await(const line of rl)yield line;}finally{rl.close();stream.destroy();input.destroy();}}}
const reverse=h=>h.split(".").reverse().join(".");
const ids=new Map();
for await(const line of lines(values.vertices)){const [id,rev]=line.split("\t");if(rev&&targets.has(reverse(rev)))ids.set(id,reverse(rev));}
if(!ids.size)throw Error("None of the exact target hosts were found in supplied vertex files");
const hits=new Map();let scanned=0,capped=false;
for await(const line of lines(values.edges)){scanned++;const [from,to]=line.split("\t");if(!ids.has(to)||from===to||!/^\d+$/.test(from))continue;const key=from+"\t"+to;if(hits.has(key))continue;if(hits.size===limit){capped=true;break;}hits.set(key,{from,to});}
const sources=new Set([...hits.values()].map(v=>v.from)),names=new Map();
for await(const line of lines(values.vertices)){const [id,rev]=line.split("\t");if(sources.has(id)&&rev&&valid(reverse(rev)))names.set(id,reverse(rev));if(names.size===sources.size)break;}
let output=0;for(const {from,to} of hits.values())if(names.has(from)){console.log(names.get(from)+"\t"+ids.get(to));output++;}
console.error(JSON.stringify({scannedEdges:scanned,output,unresolvedSources:sources.size-names.size,matchedTargets:[...ids.values()],missingTargets:[...targets].filter(h=>![...ids.values()].includes(h)),capped,coverage:"supplied-file-sample-only"}));
