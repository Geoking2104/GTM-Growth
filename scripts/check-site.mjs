#!/usr/bin/env node
/** Verify the bilingual static contract, not merely that both pages exist. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseHTML } from 'linkedom';
execFileSync(process.execPath, ['scripts/render-landing.mjs', '--check'], { stdio: 'inherit' });
const root = path.resolve('site');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const documents = ['index.html', 'fr/index.html'].map(file => parseHTML(read(file)).document);
const translatedAttributes = new Set(['lang', 'aria-label', 'alt', 'title', 'placeholder', 'aria-current', 'data-pause', 'data-play']);
function structure(document) {
  return [...document.body.querySelectorAll('*')].map(node => [node.localName, [...node.attributes]
    .filter(a => !translatedAttributes.has(a.name))
    .map(a => [a.name, a.value.replace(/([?&](?:lang|tl)=)(?:en|fr)(?=&|#|$)/g, '$1LOCALE').replace(/geo-board-(en|fr)\.svg/g, 'geo-board-LOCALE.svg').replace('/fr/confidentialite.html', '/privacy.html').replace(/^\/fr\/(?=guides\/|about\.html|feed\.xml|$|#)/, '/')])]);
}
assert.deepEqual(structure(documents[0]), structure(documents[1]), 'EN/FR structure, actions and assets must match');
for (const [i, document] of documents.entries()) {
  const locale = i ? 'fr' : 'en';
  const canonical = `https://gtm.kayroslab.com/${i ? 'fr/' : ''}`;
  assert.equal(document.documentElement.lang, locale);
  assert.equal(document.querySelector('link[rel="canonical"]').href, canonical);
  assert.ok(read('sitemap.xml').includes(canonical));
  assert.equal(document.querySelector('.lang [aria-current="page"]').textContent, locale.toUpperCase());
  const ids = [...document.querySelectorAll('[id]')].map(n => n.id);
  assert.equal(new Set(ids).size, ids.length, `${locale}: duplicate IDs`);
  for (const id of ['main','url-form','url-input','read-result','lead-form','lead-name','lead-email','lead-url','audit','ops','console','roadmap','offres','faq']) assert.ok(document.getElementById(id), `${locale}: missing ${id}`);
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(script.textContent);
  assert.ok(document.querySelector('script[type="application/ld+json"]'));
  for (const node of document.querySelectorAll('[src],link[href],a[href]')) {
    const value = node.getAttribute('src') || node.getAttribute('href');
    if (!value || /^(https?:|data:)/.test(value)) continue;
    if (value.startsWith('#')) { assert.ok(document.getElementById(value.slice(1)), `${locale}: missing anchor ${value}`); continue; }
    if (value.startsWith('/console/')) { assert.ok(value.includes(`lang=${locale}`), `${locale}: console language lost`); continue; }
    const file = path.resolve(root, '.' + new URL(value, canonical).pathname);
    assert.ok(file.startsWith(root + path.sep) || file === root, `Path outside site: ${value}`);
    assert.ok(fs.existsSync(file), `${locale}: missing asset ${value}`);
  }
  const intelligence = document.querySelector('#growth-intelligence');
  assert.ok(intelligence, 'Local-first capability section');
  assert.equal(intelligence.querySelectorAll('.gi-card').length, 6);
  assert.deepEqual([...intelligence.querySelectorAll('.gi-metrics strong')].map(n => n.textContent), ['42','34','7','108']);
  assert.ok(intelligence.querySelector('a[href="/console/?lang='+locale+'#overview/reports"]'));
  assert.ok(document.querySelector('a[href="#growth-intelligence"]'));
  const text = document.querySelector('#offres').textContent;
  assert.match(text, /39/); assert.match(text, /149/); assert.match(text, /Mollie/);
  assert.match(text, locale === 'fr' ? /HT\/TTC/ : /VAT/);
  assert.equal(document.querySelectorAll('#faq details').length, 8, 'Keep the full French FAQ');
  assert.equal(document.querySelectorAll('#ops .loop-node').length, 6, 'Keep all French Ops stages');
  assert.equal(document.querySelectorAll('#roadmap .phase').length, 3, 'Keep all French roadmap phases');
  assert.equal(document.querySelectorAll('#toolkit .lever').length, 7, 'Keep all French toolkit items');
}

// Guides are static, indexable pages. Every local destination and fragment must resolve.
for (const track of ['marketing', 'technical']) {
  const guides = ['en', 'fr'].map(locale => ({ locale, url: `${locale === 'fr' ? '/fr' : ''}/guides/${track}/` }));
  const pages = guides.map(({url}) => parseHTML(read(url.slice(1) + 'index.html')).document);
  assert.deepEqual(structure(pages[0]), structure(pages[1]), `${track}: translated structure/actions must match`);
  for (const [i, document] of pages.entries()) {
    const {locale, url} = guides[i];
    assert.equal(document.documentElement.lang, locale);
    assert.equal(document.querySelector('link[rel="canonical"]').href, `https://gtm.kayroslab.com${url}`);
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.querySelectorAll('.guide-stages > li').length, 5);
    assert.equal(document.querySelector('.lang [aria-current="page"]').textContent, locale.toUpperCase());
    assert.ok(read('sitemap.xml').includes(`https://gtm.kayroslab.com${url}`));
    const ids = [...document.querySelectorAll('[id]')].map(n => n.id);
    assert.equal(new Set(ids).size, ids.length, `${url}: duplicate IDs`);
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(script.textContent);
    for (const node of document.querySelectorAll('[src],link[href],a[href]')) {
      const value = node.getAttribute('src') || node.getAttribute('href');
      if (!value || /^(https?:|data:)/.test(value)) continue;
      const target = new URL(value, `https://gtm.kayroslab.com${url}`);
      if (target.pathname.startsWith('/console/')) {
        assert.equal(target.searchParams.get('lang'), locale, `${url}: console language lost`);
        continue;
      }
      let file = path.join(root, target.pathname);
      assert.ok(fs.existsSync(file), `${url}: missing destination ${value}`);
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      assert.ok(fs.existsSync(file), `${url}: missing index ${value}`);
      if (target.hash) assert.ok(parseHTML(fs.readFileSync(file, 'utf8')).document.getElementById(target.hash.slice(1)), `${url}: missing fragment ${value}`);
    }
  }
}

// About pages, guide indexes and feeds: bilingual, indexable, linked from every footer.
for (const [en, fr] of [['about.html', 'fr/about.html'], ['guides/index.html', 'fr/guides/index.html']]) {
  const pages = [en, fr].map(file => parseHTML(read(file)).document);
  assert.deepEqual(structure(pages[0]), structure(pages[1]), `${en}: translated structure/actions must match`);
  for (const [i, document] of pages.entries()) {
    const locale = i ? 'fr' : 'en';
    assert.equal(document.documentElement.lang, locale);
    assert.equal(document.querySelectorAll('h1').length, 1);
    const canonical = document.querySelector('link[rel="canonical"]').href;
    assert.ok(read('sitemap.xml').includes(canonical), `${canonical} missing from sitemap.xml`);
    assert.ok(read('llms.txt').includes(canonical), `${canonical} missing from llms.txt`);
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(script.textContent);
    assert.ok(document.querySelector('link[type="application/rss+xml"]'), `${en}: feed link`);
  }
}
for (const [i, document] of documents.entries()) assert.ok(document.querySelector(`.site-footer a[href="${i ? '/fr/about.html' : '/about.html'}"]`), 'About link in footer');
for (const feed of ['feed.xml', 'fr/feed.xml']) { const xml = read(feed); assert.match(xml, /^<\?xml/); assert.ok((xml.match(/<item>/g) || []).length >= 4, `${feed}: items`); }
assert.ok(read('llms.txt').includes('https://gtm.kayroslab.com/reports/opendpe.html'), 'llms.txt lists the sample report');

const behavior = read('landing.js');
for (const hook of ['url-form','lead-form','/api/free-read','/api/lead','auditUrlShape','sampleTables(dict)','translateLiveTables','renderSitemapMap']) assert.ok(behavior.includes(hook), `Missing shared behavior: ${hook}`);
assert.doesNotMatch(behavior, /mailto:/);
assert.ok(read('console/index.html').includes('src="locale-shell.js"'));
assert.ok(read('reports/opendpe.html').includes('/report/?sample=opendpe'));
assert.doesNotMatch(read('reports/opendpe.html'), /opendpe\.pdf/);
console.log('site check OK — English layout, full French content, bilingual actions, four guides, assets, SEO and generated-file parity');
