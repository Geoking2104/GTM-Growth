/** Publisher entity, content dates and asset revisions shared by every generated public page. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ORIGIN = 'https://gtm.kayroslab.com';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Date of the last editorial review of the public pages (ISO). */
export const SITE_UPDATED = '2026-11-30';
/** First public release of the website and guides (ISO). */
export const SITE_PUBLISHED = '2026-11-02';
/** Guides carry their own review date, shown in their footer. */
export const GUIDES_REVIEWED = '2026-11-14';

export const ORG_ID = `${ORIGIN}/#organization`;
export const PERSON_ID = `${ORIGIN}/#founder`;
export const WEBSITE_ID = `${ORIGIN}/#website`;

// Only profiles verified on the publisher's own pages (www.kayroslab.com, GitHub profile, legal notice).
export const organization = {
  '@type': 'Organization', '@id': ORG_ID, name: 'KayrosLab', alternateName: 'KayrosLab SASU (in formation)',
  url: 'https://www.kayroslab.com/', logo: `${ORIGIN}/fr/assets/logo-rocket.png`, email: 'contact@kayroslab.com',
  address: { '@type': 'PostalAddress', streetAddress: '36, rue de l’Abbé Groult', postalCode: '75015', addressLocality: 'Paris', addressCountry: 'FR' },
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: 'contact@kayroslab.com', availableLanguage: ['en', 'fr'] },
  founder: { '@id': PERSON_ID },
  sameAs: ['https://www.kayroslab.com/', 'https://github.com/Geoking2104/GTM-Growth', 'https://forum.gtmgrowth.kayroslab.com/'],
};
export const person = {
  '@type': 'Person', '@id': PERSON_ID, name: 'Geoffroy de La Tournelle', jobTitle: 'Founder, publication director',
  worksFor: { '@id': ORG_ID },
  sameAs: ['https://github.com/Geoking2104', 'https://www.linkedin.com/in/gdelatournelle/', 'https://x.com/gdelatournelle'],
};

export const aboutPath = locale => (locale === 'fr' ? '/fr/about.html' : '/about.html');
export const feedPath = locale => (locale === 'fr' ? '/fr/feed.xml' : '/feed.xml');
export const guidesIndexPath = locale => (locale === 'fr' ? '/fr/guides/' : '/guides/');
export const aboutLabel = locale => (locale === 'fr' ? 'À propos' : 'About');
export const feedTitle = locale => (locale === 'fr' ? 'GTM Growth — guides et rapports' : 'GTM Growth — guides and reports');

/** Public files referenced with ?v=<sha256 prefix> so the CDN/browser cache can be immutable. */
export function assetUrl(file) {
  const content = fs.readFileSync(path.join(root, 'site', file));
  return `/${file}?v=${createHash('sha256').update(content).digest('hex').slice(0, 12)}`;
}

/** <head> tags shared by generated pages: author, RSS feed. */
export function entityHead(locale) {
  return `<meta name="author" content="${person.name}"><link rel="alternate" type="application/rss+xml" title="${feedTitle(locale)}" href="${feedPath(locale)}">`;
}

export const ldJson = data => `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;
