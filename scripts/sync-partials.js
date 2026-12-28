#!/usr/bin/env node
/**
 * Sync shared head tags, navigation and footer into the public site pages below.
 * Idempotent: running twice produces zero diff.
 * Usage: node scripts/sync-partials.js [--check]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
// Canonical version used in rendered policy text and the submitted consent record.
const LEGAL_VERSION = '2026-12.3';
// Change this version only when the ad-measurement disclosure or choice changes.
const AD_CONSENT_VERSION = '2026-12.1';
const NAV_HTML = fs.readFileSync(path.join(ROOT, 'partials', 'nav.html'), 'utf8').trim();
const FOOTER_HTML = fs.readFileSync(path.join(ROOT, 'partials', 'footer.html'), 'utf8').trim();

// Published pages and their data-page values (only pages with desktop nav items highlight)
const PAGES = [
  ['index.html', 'home', true],
  ['booking.html', 'booking', false],
  ['book.html', 'booking', false],
  ['brand-preview.html', 'services', false],
  ['services.html', 'services', false],
  ['vehicles.html', 'vehicles', false],
  ['enterprise.html', 'enterprise', false],
  ['lyctai.html', 'lyctai', false],
  ['coverage.html', 'coverage', false],
  ['about.html', 'about', false],
  ['contact.html', 'contact', false],
  ['news.html', 'news', false],
  ['careers.html', 'careers', false],
  ['article.html', 'article', false],
  ['holding.html', 'holding', false],
  ['privacy.html', 'privacy', false],
  ['terms.html', 'terms', false],
  ['services/airport.html', 'services/airport', false],
  ['services/shanghai-airport.html', 'services/shanghai-airport', false],
  ['services/airport-rail.html', 'services/airport-rail', false],
  ['services/cityrides.html', 'services/cityrides', false],
  ['services/citytocity.html', 'services/citytocity', false],
  ['services/events.html', 'services/events', false],
  ['services/hourly.html', 'services/hourly', false],
  ['services/longterm.html', 'services/longterm', false],
  ['services/privatejet.html', 'services/privatejet', false],
];

const NAV_BLOCK = `<!-- NAV:start -->\n${NAV_HTML}\n<!-- NAV:end -->`;
const FOOTER_BLOCK = `<!-- FOOTER:start -->\n${FOOTER_HTML}\n<!-- FOOTER:end -->`;
const FAVICON_LINK = '<link rel="icon" type="image/png" sizes="96x96" href="/assets/brand/favicon-navy-96-20261214.png" />';

// Remove balanced <div class="fab-group">...</div> (and optional preceding comment) without leaving stray tags
function stripLegacyFabGroup(html) {
  let out = html;
  const openRe = /\n*(?:<!--\s*Contact the concierge\s*-->\s*)?<div\s+class="fab-group"[^>]*>/i;
  let m;
  while ((m = openRe.exec(out))) {
    const start = m.index;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = start + m[0].length;
    let depth = 1;
    let end = -1;
    let t;
    while ((t = tagRe.exec(out))) {
      depth += t[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        end = tagRe.lastIndex;
        break;
      }
    }
    if (end === -1) break;
    while (end < out.length && (out[end] === ' ' || out[end] === '\t' || out[end] === '\r' || out[end] === '\n')) end++;
    out = out.slice(0, start) + '\n\n' + out.slice(end);
  }
  return out;
}

const check = process.argv.includes('--check');
const sourceOverrides = new Map();

for (const [relPath, pageKey, overHero] of PAGES) {
  const filePath = path.join(ROOT, relPath);
  const orig = fs.readFileSync(filePath, 'utf8');
  let html = orig;
  html = html.replace(/^([ \t]*)<link rel="icon"[^>]*>(?:\n[ \t]*<link rel="icon"[^>]*>)*/gm, `$1${FAVICON_LINK}`);
  html = html.replace(/\/assets\/lyct-events\.js(?:\?v=[\w-]+)?(?=\"\s*>)/g, '/assets/lyct-events.js?v=20261212payment');
  const adHead = [
    '<!-- AD:head -->',
    ...(relPath === 'privacy.html' ? ['<link rel="stylesheet" href="/assets/ad-consent.css?v=2">'] : []),
    `<script defer src="/assets/ad-consent.js?v=2" data-version="${AD_CONSENT_VERSION}"></script>`,
    '<!-- AD:end-head -->',
  ].join('\n  ');
  html = html.replace(/\s*<!-- Google tag \(gtag\.js\) -->\s*<script async[^>]+><\/script>\s*<script>[\s\S]*?<\/script>/i, '');
  html = html.replace(/\s*<!-- AD:head -->[\s\S]*?<!-- AD:end-head -->\s*/g, '\n').replace('</head>', '  ' + adHead + '\n</head>');

  // 1. Ensure <body data-page="..."> and data-nav="over-hero" on index.html
  html = html.replace(/<body([^>]*)>/i, (match, attrs) => {
    let nextAttrs = attrs
      .replace(/\s+data-page="[^"]*"/g, '')
      .replace(/\s+data-nav="[^"]*"/g, '');
    nextAttrs += ` data-page="${pageKey}"`;
    if (overHero) nextAttrs += ' data-nav="over-hero"';
    return `<body${nextAttrs}>`;
  });

  // 2. Replace NAV block (existing markers OR legacy <nav ...> + optional mobile menu)
  if (/<!-- NAV:start -->[\s\S]*?<!-- NAV:end -->/.test(html)) {
    html = html.replace(/<!-- NAV:start -->[\s\S]*?<!-- NAV:end -->/, NAV_BLOCK);
  } else if (/<nav\b[^>]*class="[^"]*fixed top-0[^"]*"[\s\S]*?<\/nav>/i.test(html)) {
    html = html.replace(
      /<nav\b[^>]*class="[^"]*fixed top-0[^"]*"[\s\S]*?<\/nav>(?:\s*<!--\s*Mobile menu\s*-->)?(?:\s*<div\b[^>]*id="mobile-menu"[\s\S]*?<div\b[^>]*>[\s\S]*?<\/div>\s*<\/div>)?/i,
      NAV_BLOCK
    );
  } else {
    throw new Error(`Could not locate NAV markers or legacy <nav> in ${relPath}`);
  }

  // 3. Replace FOOTER block (existing markers OR legacy <footer>...</footer>)
  if (/<!-- FOOTER:start -->[\s\S]*?<!-- FOOTER:end -->/.test(html)) {
    html = html.replace(/<!-- FOOTER:start -->[\s\S]*?<!-- FOOTER:end -->/, FOOTER_BLOCK);
  } else if (/<footer\b[\s\S]*?<\/footer>/i.test(html)) {
    html = html.replace(/<footer\b[\s\S]*?<\/footer>/i, FOOTER_BLOCK);
  } else {
    throw new Error(`Could not locate FOOTER markers or legacy <footer> in ${relPath}`);
  }

  // 3b. Remove legacy bottom-right .fab-group superseded by sitewide contact-capsule.js
  html = stripLegacyFabGroup(html);

  // 4. Ensure brand-nav.js and contact-capsule.js are loaded once before </body>
  if (!html.includes('/assets/brand-nav.js')) {
    html = html.replace(/<\/body>/i, `  <script defer src="/assets/brand-nav.js?v=20261204seo"></script>\n</body>`);
  }
  if (!html.includes('/assets/contact-capsule.js')) {
    html = html.replace(/<\/body>/i, `  <script defer src="/assets/contact-capsule.js?v=20261227jelly"></script>\n</body>`);
  }

  html = html.replace(/\/assets\/brand-nav\.js\?v=[\w-]+/g, '/assets/brand-nav.js?v=20261204seo');
  html = html.replace(/\/assets\/contact-capsule\.js\?v=[\w-]+/g, '/assets/contact-capsule.js?v=20261227jelly');
  html = html.replace(/\/assets\/brand\.css\?v=[\w-]+/g, '/assets/brand.css?v=20261227jelly');

  if (relPath === 'terms.html' || relPath === 'privacy.html') {
    html = html.replace(/<time data-legal-version>[^<]*<\/time>/, `<time data-legal-version>${LEGAL_VERSION}</time>`);
  }
  if (relPath === 'booking.html') {
    html = html.replace(/<meta name="booking-consent-version" content="[^"]*"/, `<meta name="booking-consent-version" content="${LEGAL_VERSION}"`);
  }
  if (html !== orig) {
    sourceOverrides.set(relPath, html);
  }
}

// Keep standalone trip.html brand.css and contact-capsule.js version stamps aligned
{
  const tripPath = path.join(ROOT, 'trip.html');
  const tripOrig = fs.readFileSync(tripPath, 'utf8');
  let tripHtml = tripOrig
    .replace(/\/assets\/brand\.css\?v=[\w-]+/g, '/assets/brand.css?v=20261227jelly')
    .replace(/\/assets\/contact-capsule\.js\?v=[\w-]+/g, '/assets/contact-capsule.js?v=20261227jelly');
  if (tripHtml !== tripOrig && !check) {
    fs.writeFileSync(tripPath, tripHtml);
  } else if (tripHtml !== tripOrig && check) {
    console.error('trip.html version stamps out of sync; run npm run sync:partials');
    process.exitCode = 1;
  }
}

process.exitCode = require('./sync-seo').run({ check, sourceOverrides }) || process.exitCode;

console.log(`sync-partials: processed ${PAGES.length} pages`);
