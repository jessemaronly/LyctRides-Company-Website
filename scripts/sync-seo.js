#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pages = require('./seo-pages.json');
const news = require('../data/news.json');
const site = 'https://www.lyctai.com';
const zhPrefix = '/zh-cn';
const brand = 'Lyctrides';
const sharedPages = ['article.html', 'booking.html', 'brand-preview.html', 'holding.html'];
const formPages = new Set(['index.html', 'book.html', 'contact.html', 'careers.html']);
const check = process.argv.includes('--check');
const stale = [];
const pagePath = file => file === 'index.html' ? '/' : '/' + file;
const localizedPaths = new Set(Object.keys(pages).map(pagePath));
const escapeHtml = value => value.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

function write(file, output) {
  const target = path.join(root, file);
  if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') === output) return;
  if (check) {
    stale.push(file);
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, output);
}

function normalizePath(pathname) {
  const unprefixed = pathname.replace(/^\/zh-cn(?=\/)/, '');
  return unprefixed === '/index.html' ? '/' : unprefixed;
}

function localizeLinks(html, route, zh, dynamic) {
  return html.replace(/<a\b[^>]*>/gi, link => {
    if (link.includes('data-ly-lang-toggle')) return link;
    return link.replace(/href=(["'])([^"'<>]+)\1(?: data-site-link="[^"]*")?/, (attribute, quote, href) => {
      if (href.startsWith('#') || href.includes('${')) return attribute;
      const target = new URL(href, site + route);
      const pathname = normalizePath(target.pathname);
      if (target.origin !== site || !localizedPaths.has(pathname)) return attribute;
      // Retain already-escaped query strings and fragments in the source HTML.
      const suffix = href.match(/[?#].*$/)?.[0] || '';
      const enPath = pathname + suffix;
      const url = zh ? zhPrefix + enPath : enPath;
      return `href=${quote}${url}${quote}${dynamic ? ` data-site-link="${enPath}"` : ''}`;
    });
  });
}

function switchLink(html, target, zh) {
  const label = zh ? '切换到英文' : 'Switch to Chinese';
  const locale = zh ? 'en' : 'zh-CN';
  return html.replace(
    /<(button|a)\b[^>]*\bdata-ly-lang-toggle\b[^>]*>([\s\S]*?)<\/\1>/,
    (_, tag, contents) => `<a href="${target}" hreflang="${locale}" class="ly-nav__lang" data-ly-lang-toggle aria-label="${label}">${contents}</a>`
  );
}

function structuredData(file, url, lang, title, description) {
  const cn = lang === 'zh-CN';
  const org = { '@id': site + '/#business' };
  const page = {
    '@type': ({ 'about.html': 'AboutPage', 'contact.html': 'ContactPage', 'news.html': 'CollectionPage' })[file] || 'WebPage',
    '@id': url + '#page',
    url,
    name: title,
    description,
    inLanguage: lang,
    isPartOf: { '@id': site + '/#website' },
    about: org,
  };
  if (file === 'index.html') {
    return [
      {
        '@type': 'Organization',
        ...org,
        name: brand,
        alternateName: ['LyctRides', '光年出行'],
        legalName: 'LyctRides Car Service Co., Ltd.',
        url: site + '/',
        logo: site + '/assets/brand/icon-512-2026.png',
        telephone: '+8615822918415',
        email: 'bd@lyctai.com',
        sameAs: ['https://www.linkedin.com/company/lyctrides', 'https://www.crunchbase.com/organization/lyctrides'],
      },
      {
        '@type': 'WebSite',
        '@id': site + '/#website',
        url: site + '/',
        name: brand,
        alternateName: ['LyctRides', '光年出行'],
        publisher: org,
        inLanguage: ['en', 'zh-CN'],
      },
      page,
    ];
  }
  const graph = [page];
  if (file.startsWith('services/')) {
    const routePrefix = site + (cn ? zhPrefix : '');
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: cn ? '首页' : 'Home', item: routePrefix + '/' },
        { '@type': 'ListItem', position: 2, name: cn ? '用车服务' : 'Services', item: routePrefix + '/services.html' },
        { '@type': 'ListItem', position: 3, name: title.split(cn ? '｜' : ' | ')[0], item: url },
      ],
    });
  }
  return graph;
}

function render(source, file, zh) {
  const route = pagePath(file);
  const locale = zh ? 'zh-CN' : 'en';
  const [enTitle, enDescription, zhTitle, zhDescription] = pages[file];
  const title = zh ? zhTitle : enTitle;
  const description = zh ? zhDescription : enDescription;
  const enUrl = site + route;
  const zhUrl = site + zhPrefix + route;
  const url = zh ? zhUrl : enUrl;
  const image = site + '/assets/brand/og-2026.jpg';
  const meta = (name, value, type = 'name') => `<meta ${type}="${name}" content="${escapeHtml(value)}" />`;
  const alternate = (code, href) => `<link rel="alternate" hreflang="${code}" href="${href}" />`;
  const graph = structuredData(file, url, locale, title, description);
  const parts = [
    '<!-- SEO:start -->',
    `<title>${escapeHtml(title)}</title>`,
    meta('description', description),
    meta('robots', 'index, follow, max-image-preview:large'),
    `<link rel="canonical" href="${url}" />`,
    alternate('en', enUrl),
    alternate('zh-CN', zhUrl),
    alternate('x-default', enUrl),
    ...Object.entries({
      type: 'website',
      site_name: brand,
      title,
      description,
      url,
      locale: zh ? 'zh_CN' : 'en_US',
      'locale:alternate': zh ? 'en_US' : 'zh_CN',
      image,
    }).map(([key, value]) => meta('og:' + key, value, 'property')),
    meta('twitter:card', 'summary_large_image'),
    meta('twitter:image', image),
    '<script type="application/ld+json">',
    JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2),
    '</script>',
  ];
  if (formPages.has(file)) {
    // Keep the current document when changing languages with an unsent form.
    parts.push(`<script type="application/json" id="site-form-locales">${JSON.stringify({
      en: { title: enTitle, description: enDescription, url: enUrl },
      'zh-CN': { title: zhTitle, description: zhDescription, url: zhUrl },
    })}</script>`);
  }
  parts.push('<!-- SEO:end -->');
  const cleanHead = source
    .replace(/^[ \t]*<!-- SEO:start -->[\s\S]*?<!-- SEO:end -->\r?\n/gm, '')
    .replace(/^[ \t]*<title>[^<]*<\/title>\r?\n/gm, '')
    .replace(/^[ \t]*<meta (?:name="(?:description|keywords|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>\r?\n/gm, '')
    .replace(/^[ \t]*<link rel="(?:canonical|alternate)"[^>]*>\r?\n/gm, '')
    .replace(/^[ \t]*<script type="application\/ld\+json">[\s\S]*?<\/script>\r?\n/gm, '');
  const page = cleanHead
    .replace(/(<html\b[^>]*\blang=")[^"]+"/, `$1${locale}"`)
    .replace(/(<meta [^>]*viewport[^>]*>\r?\n)/, '$1' + parts.join('\n') + '\n');
  const output = switchLink(localizeLinks(page, route, zh, formPages.has(file)), zh ? route : zhPrefix + route, zh);
  if (!zh) return output;
  return output.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Generated by npm run sync:seo from ' + file + '. -->');
}

for (const file of Object.keys(pages)) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  write(file, render(source, file, false));
  write('zh-cn/' + file, render(source, file, true));
}
for (const file of sharedPages) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  write(file, localizeLinks(source, pagePath(file), false, true));
}
const paths = [...localizedPaths].map(route => [route, zhPrefix + route]).flat();
for (const article of news) paths.push('/article.html?id=' + encodeURIComponent(article.id));
write('sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...paths.map(route => `  <url><loc>${escapeHtml(site + route)}</loc></url>`),
  '</urlset>',
  '',
].join('\n'));
if (stale.length) {
  console.error('Run npm run sync:seo to refresh: ' + stale.join(', '));
  process.exitCode = 1;
}
