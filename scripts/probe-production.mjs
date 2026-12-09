// Production availability checks, read-only and dependency-free (Node 24).
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const endpoints = Object.freeze([
  { name: 'homepage-en', url: 'https://gtm.kayroslab.com/', kind: 'html' },
  { name: 'homepage-fr', url: 'https://gtm.kayroslab.com/fr/', kind: 'html' },
  { name: 'api-readiness', url: 'https://gtm.kayroslab.com/api/health/readiness', kind: 'readiness' },
  { name: 'forum', url: 'https://forum.gtmgrowth.kayroslab.com/', kind: 'html' },
]);

export async function probe(endpoint, { fetchImpl = fetch, timeoutMs = 12000 } = {}) {
  const started = Date.now();
  const result = { name: endpoint.name, status: null, ok: false };
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    let url = new URL(endpoint.url);
    const origin = url.origin;
    let response;
    for (let hop = 0; hop <= 3; hop++) {
      response = await fetchImpl(url, { signal, redirect: 'manual', headers: { 'cache-control': 'no-cache' } });
      result.status = response.status;
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location || hop === 3 || endpoint.kind === 'readiness') throw new Error('unexpected_redirect');
      url = new URL(location, url);
      if (url.origin !== origin || url.protocol !== 'https:' || url.username || url.password) throw new Error('unexpected_redirect');
    }
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error('unexpected_http_status');
    }
    const type = response.headers.get('content-type') || '';
    if (endpoint.kind === 'readiness') {
      if (!type.toLowerCase().includes('application/json')) {
        await response.body?.cancel();
        throw new Error('invalid_readiness_content_type');
      }
      const payload = await response.json();
      if (payload?.status !== 'ok') throw new Error('not_ready');
      result.auditJobs = typeof payload.auditJobs === 'boolean' ? payload.auditJobs : null;
    } else {
      await response.body?.cancel();
      if (!type.toLowerCase().includes('text/html')) throw new Error('invalid_html_content_type');
      if (url.pathname !== new URL(endpoint.url).pathname) throw new Error('unexpected_final_path');
    }
    result.ok = true;
  } catch (error) {
    // Never emit response bodies, redirect URLs, stack traces or credentials.
    const known = ['unexpected_redirect','unexpected_http_status','invalid_readiness_content_type','not_ready','invalid_html_content_type','unexpected_final_path'];
    result.reason = known.includes(error?.message) ? error.message :
      error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'transport_or_invalid_response';
  }
  return { ...result, elapsedMs: Date.now() - started };
}

export async function runProbes({ targets = endpoints, fetchImpl = fetch, timeoutMs = 12000 } = {}) {
  const results = await Promise.all(targets.map(endpoint => probe(endpoint, { fetchImpl, timeoutMs })));
  return { observedAt: new Date().toISOString(), ok: results.length > 0 && results.every(result => result.ok), results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const report = await runProbes();
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}
