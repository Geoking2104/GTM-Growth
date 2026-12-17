import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, 'site/assets/readme');
mkdirSync(out, { recursive: true });

const palette = ['#6d4aff', '#4358ca', '#087f8c', '#167653', '#a0479d'];
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const text = (x, y, value, size, fill, weight = 400, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${escape(value)}</text>`;
const svg = (title, desc, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${height}" role="img" aria-labelledby="title desc">
<title id="title">${escape(title)}</title><desc id="desc">${escape(desc)}</desc>
<rect width="1000" height="${height}" rx="20" fill="#f5f3ff"/>
<g font-family="Arial, Helvetica, sans-serif">${body}</g></svg>\n`;

const copy = {
  en: {
    journey: 'The five-stage growth loop',
    stages: [['Diagnose', 'Read a public page'], ['Understand', 'Review the evidence'], ['Prepare', 'Draft next actions'], ['Measure', 'Check observed results'], ['Coordinate', 'Review and repeat']],
    loop: 'Repeat with the same scope and new evidence',
    architecture: 'How the workspace connects',
    sources: ['Public pages', 'Authorised sources', 'Local imports'],
    engine: ['GTM Growth', 'Evidence and review'],
    surfaces: ['Web console', 'CLI', 'MCP clients'],
    gate: 'External changes require explicit approval',
  },
  fr: {
    journey: 'Le parcours de croissance en cinq étapes',
    stages: [['Diagnostiquer', 'Lire une page publique'], ['Comprendre', 'Examiner les preuves'], ['Préparer', 'Rédiger les actions'], ['Mesurer', 'Vérifier les résultats'], ['Coordonner', 'Valider et recommencer']],
    loop: 'Recommencer avec le même périmètre et de nouvelles preuves',
    architecture: 'Comment les éléments se connectent',
    sources: ['Pages publiques', 'Sources autorisées', 'Imports locaux'],
    engine: ['GTM Growth', 'Preuves et validation'],
    surfaces: ['Console web', 'CLI', 'Clients MCP'],
    gate: 'Toute modification externe exige une validation explicite',
  },
};

for (const [lang, c] of Object.entries(copy)) {
  const cards = c.stages.map(([label, detail], i) => {
    const x = 26 + i * 192;
    return `<rect x="${x}" y="66" width="180" height="126" rx="13" fill="#fff" stroke="#ded8f5"/>
<circle cx="${x + 25}" cy="92" r="15" fill="${palette[i]}"/>${text(x + 25, 98, String(i + 1), 16, '#fff', 700, 'middle')}
${text(x + 14, 135, label, 21, '#211b38', 700)}${text(x + 14, 163, detail, 14, '#514a68')}`;
  }).join('');
  const journey = svg(c.journey, c.stages.map(s => s.join(': ')).join('; ') + '. ' + c.loop, 258,
    text(26, 39, c.journey, 23, '#211b38', 700) + cards +
    `<path d="M 904 204 V 218 H 96 V 204" fill="none" stroke="#6d4aff" stroke-width="2"/><path d="M 90 210 L 96 203 L 102 210" fill="none" stroke="#6d4aff" stroke-width="2"/>` +
    text(500, 244, c.loop, 15, '#514a68', 400, 'middle'));
  writeFileSync(join(out, `journey-${lang}.svg`), journey);

  const side = (items, x, fill) => items.map((label, i) => {
    const y = 69 + i * 49;
    return `<rect x="${x}" y="${y}" width="218" height="39" rx="9" fill="${fill}" stroke="#d7d0f0"/>` + text(x + 109, y + 25, label, 17, '#211b38', 700, 'middle');
  }).join('');
  const architecture = svg(c.architecture, `${c.sources.join(', ')} → ${c.engine.join(' / ')} → ${c.surfaces.join(', ')}. ${c.gate}`, 290,
    text(26, 39, c.architecture, 23, '#211b38', 700) + side(c.sources, 26, '#fff') + side(c.surfaces, 756, '#fff') +
    `<path d="M250 132 H327 M315 125 L327 132 L315 139 M673 132 H750 M738 125 L750 132 L738 139" fill="none" stroke="#6d4aff" stroke-width="3" stroke-linejoin="round"/>
<rect x="335" y="78" width="330" height="108" rx="15" fill="#332169"/>` +
    text(500, 122, c.engine[0], 24, '#fff', 700, 'middle') + text(500, 151, c.engine[1], 17, '#e1dafa', 400, 'middle') +
    `<rect x="200" y="239" width="600" height="34" rx="17" fill="#e5dfff"/>` + text(500, 262, c.gate, 16, '#382774', 700, 'middle'));
  writeFileSync(join(out, `connections-${lang}.svg`), architecture);
}
