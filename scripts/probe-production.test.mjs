import test from 'node:test';
import assert from 'node:assert/strict';
import { endpoints, probe, runProbes } from './probe-production.mjs';

const html = endpoints[0];
const ready = endpoints[2];
const response = (body, status = 200, type = 'text/html') =>
  new Response(body, { status, headers: { 'content-type': type } });

test('HTML 200 passes; proxy error, wrong MIME and redirects to login fail', async () => {
  assert.equal((await probe(html, {fetchImpl: async () => response('<html/>')})).ok, true);
  assert.equal((await probe(html, {fetchImpl: async () => response('unavailable', 503)})).ok, false);
  assert.equal((await probe(html, {fetchImpl: async () => response('{}', 200, 'application/json')})).ok, false);
  assert.equal((await probe(html, {fetchImpl: async url => url.pathname === '/' ?
    new Response(null, {status:302, headers:{location:'/login'}}) : response('<html/>')})).ok, false);
});

test('readiness requires 200 JSON with status ok and preserves auditJobs flag', async () => {
  const mock = payload => async () => response(JSON.stringify(payload), 200, 'application/json');
  assert.equal((await probe(ready, {fetchImpl:mock({status:'ok', auditJobs:false})})).auditJobs,false);
  assert.equal((await probe(ready, {fetchImpl:mock({status:'unavailable'})})).ok,false);
  assert.equal((await probe(ready, {fetchImpl:mock({status:'ok'})})).ok,true);
  assert.equal((await probe(ready, {fetchImpl:async()=>response('bad json',200,'application/json')})).ok,false);
});

test('external redirects and transport failures fail closed without leaking error text', async () => {
  const redirected = await probe(html, {fetchImpl: async()=>new Response(null,{status:302,headers:{location:'https://example.com/'}})});
  assert.equal(redirected.reason,'unexpected_redirect');
  const failed = await probe(html,{fetchImpl:async()=>{throw new Error('sensitive value')}});
  assert.equal(failed.reason,'transport_or_invalid_response');
  assert.equal(JSON.stringify(failed).includes('sensitive value'),false);
});

test('aggregate never passes a partial or empty result', async () => {
  const report = await runProbes({targets:[html,ready],fetchImpl:async url=>url.pathname==='/'?response('<html/>'):response('down',503)});
  assert.equal(report.ok,false);
  assert.equal(report.results.length,2);
  assert.equal(report.results[0].ok,true);
  assert.equal(report.results[1].ok,false);
  assert.equal((await runProbes({targets:[]})).ok,false);
});
