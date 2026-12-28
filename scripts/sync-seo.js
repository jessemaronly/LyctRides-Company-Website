#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { validatePriceData, crossBorderKey, crossBorderVehicles } = require('./fetch-price-from.js');
const { htmlTag, elements, attribute, priceMarkers, localizedPageFiles, sharedPages } = require('./seo-html.js');

const site = 'https://www.lyctai.com';
const zhPrefix = '/zh-cn';
const brand = 'Lyctrides';
const crossBorderVehicleNames = {
  GREEN_MPV_7: { en: 'Zeekr 009', zh: '极氪 009' },
  LUXURY_MPV_7: { en: 'Toyota Alphard', zh: '丰田埃尔法' },
};
const lastmodFile = 'scripts/sitemap-lastmod.json';
const lastmodVersion = 3;
const newsFile = 'data/news.json';
const shanghaiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const sha256 = content => createHash('sha256').update(content).digest('hex');
const handwrittenPrice = /(?:[¥￥]|\b(?:RMB|CNY)|人民币)\s*\d+(?:,\d{3})*|\d+(?:,\d{3})*\s*元/i;
const formPages = new Set(['index.html', 'book.html', 'contact.html', 'careers.html']);
const pagePath = file => file === 'index.html' ? '/' : '/' + file;
const escapeHtml = value => value.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

function normalizePath(pathname) {
  const unprefixed = pathname.replace(/^\/zh-cn(?=\/)/, '');
  return unprefixed === '/index.html' ? '/' : unprefixed;
}

function localizeLinks(html, route, zh, dynamic, localizedPaths) {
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

function structuredData(file, url, lang, title, description, shortName) {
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
        description: 'Lyctrides is a direct chauffeur and car service operator across mainland China, Hong Kong, Macau and Taiwan, not a ride-hailing app or booking platform. Chauffeured limousine service is available in mainland China, Hong Kong and Macau.',
        url: site + '/',
        logo: site + '/assets/brand/icon-512-2026.png',
        telephone: '+8615822918415',
        email: 'bd@lyctai.com',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'No. 2 Haijing Road, Panyu District',
          addressLocality: 'Guangzhou',
          addressRegion: 'Guangdong',
          addressCountry: 'CN',
        },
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
        { '@type': 'ListItem', position: 3, name: shortName ?? title.split(cn ? '｜' : ' | ')[0], item: url },
      ],
    });
  }
  return graph;
}

function serviceData(file, url, title, enTitle, zh, priceTypes, rates, serviceType, shortName, description, areaServed) {
  const bookingServices = {
    'services/airport.html': 'airport',
    'services/shanghai-airport.html': 'airport',
    'services/cityrides.html': 'city',
    'services/hourly.html': 'hourly',
    'services/citytocity.html': 'intercity',
  };
  const path = bookingServices[file] ? `/book.html?service=${bookingServices[file]}` : '/contact.html';
  const serviceName = pageTitle => pageTitle.split(/[|｜]/, 1)[0].trim();
  const serviceUrl = site + (zh ? zhPrefix : '') + path;
  const enService = serviceType || serviceName(enTitle);
  const service = {
    '@type': 'Service',
    '@id': url + '#service',
    name: shortName ?? (zh ? serviceName(title) : enService),
    ...(description === undefined ? {} : { description }),
    serviceType: enService,
    provider: { '@id': site + '/#business' },
    areaServed: areaServed ?? (zh ? ['中国内地', '香港', '澳门', '台湾地区'] : ['Mainland China', 'Hong Kong', 'Macau', 'Taiwan']),
    url,
    availableChannel: {
      '@type': 'ServiceChannel',
      serviceUrl,
    },
  };
  const offers = [];
  const offeredRoutes = new Set();
  // National starting fares are not Shanghai-specific offers.
  for (const type of file === 'services/shanghai-airport.html' ? [] : priceTypes) {
    const rate = rates.get(type);
    const offer = { '@type': 'Offer' };
    let minPrice = rate.from;
    if (file === 'services/citytocity.html' && type.startsWith('cross-border:')) {
      const route = crossBorderRouteRates(rates, rate.region, rate.mainlandEn);
      const routeKey = route[0].key;
      if (offeredRoutes.has(routeKey)) continue;
      offeredRoutes.add(routeKey);
      const vehicles = route.map(entry => crossBorderVehicleNames[entry.vehicleType][zh ? 'zh' : 'en']);
      offer.name = crossBorderRouteName(rate, zh) + (zh ? '单程' : ' one way');
      offer.description = zh
        ? vehicles.join(' 或') + '（或同级）；不含夜间费、路桥费和口岸费用'
        : vehicles.join(' or ') + ' (or similar); excludes night, toll and border fees';
      minPrice = Math.min(...route.map(entry => entry.from));
    }
    offer.priceSpecification = { '@type': 'PriceSpecification', minPrice, priceCurrency: 'CNY' };
    offer.url = serviceUrl;
    offers.push(offer);
  }
  if (offers.length) service.offers = offers.length === 1 ? offers[0] : offers;
  return service;
}

function hasClass(element, className) {
  return attribute(element, 'class')?.split(/\s+/).includes(className);
}

function faqItems(source) {
  return elements(source, 'details').filter(item => hasClass(item, 'faq-item'));
}

function priceMonth(prices, locale) {
  const month = new Intl.DateTimeFormat(locale === 'cn' ? 'zh-CN' : 'en', {
    year: 'numeric', month: 'long', timeZone: 'Asia/Shanghai',
  }).format(new Date(prices.fetchedAt));
  return locale === 'cn' ? month.replace(/([年月])/g, ' $1 ').trim() : month;
}

function checkPriceClaims(source, file, crossBorderMarkers, rates) {
  const items = faqItems(source);
  for (const match of source.matchAll(htmlTag)) {
    const [, , closing, name, attributes] = match;
    if (!name || closing) continue;
    const claim = attribute({ attributes }, 'data-price-claim');
    if (claim === undefined) continue;
    if (claim !== 'cross-border-same') {
      throw new Error(`${file}: unknown data-price-claim value ${JSON.stringify(claim)}.`);
    }
    const element = elements(source, name.toLowerCase()).find(item => item.start === match.index);
    const markers = element ? crossBorderMarkers.filter(marker =>
      marker.start >= element.contentStart && marker.end <= element.contentEnd) : [];
    if (!markers.length) {
      throw new Error(`${file}: data-price-claim="${claim}" requires a cross-border price marker inside the element.`);
    }
    for (const { type } of markers) {
      const rate = rates.get(type);
      if (crossBorderVehicles.some(vehicleType =>
        rates.get(crossBorderKey(rate.region, rate.mainlandEn, vehicleType))?.platformFrom !== rate.platformFrom)) {
        const index = items.findIndex(item => match.index >= item.contentStart && match.index < item.contentEnd);
        const location = index < 0 ? file : `${file} FAQ ${index + 1}`;
        throw new Error(`${location}: 平台两车已不同价，删掉同价说法 (${rate.region}, ${rate.mainlandEn})。`);
      }
    }
  }
}

function fillPrices(source, file, prices, rates, check) {
  const markers = priceMarkers(source);
  const items = faqItems(source);
  const replacements = [];
  let cursor = 0;
  for (const marker of markers) {
    const { type, locale, content, contentStart, contentEnd } = marker;
    const index = items.findIndex(item => item.start < marker.start && marker.end < item.end);
    const location = index < 0 ? file : `${file} FAQ ${index + 1}`;
    if (type !== undefined && locale !== undefined) {
      throw new Error(`${location}: use separate spans for data-price-from and data-price-as-of.`);
    }
    const attributeName = type === undefined ? 'data-price-as-of' : 'data-price-from';
    const value = type ?? locale;
    const valid = type === undefined ? locale === 'en' || locale === 'cn' : rates.has(type);
    if (!valid) {
      const hint = type?.startsWith('cross-border:') ? ' Run npm run fetch:prices.' : '';
      throw new Error(`${location}: unknown ${attributeName} value ${JSON.stringify(value)}.${hint}`);
    }
    if (contentStart < cursor) throw new Error(`${location}: price marker spans cannot be nested inside each other.`);
    const expected = type === undefined ? priceMonth(prices, locale) : `¥${rates.get(type).from}`;
    if (check && content !== expected) {
      throw new Error(`${location}: ${attributeName}="${value}" should contain ${JSON.stringify(expected)}. Run npm run sync:seo.`);
    }
    replacements.push(source.slice(cursor, contentStart), expected);
    cursor = contentEnd;
  }
  const crossBorderMarkers = markers.filter(({ type }) => type?.startsWith('cross-border:'));
  checkPriceClaims(source, file, crossBorderMarkers, rates);
  if (crossBorderMarkers.length) {
    let outsidePrices = source;
    for (const { start, end } of markers.filter(({ type }) => type !== undefined).reverse()) {
      outsidePrices = outsidePrices.slice(0, start) + ' ' + outsidePrices.slice(end);
    }
    if (handwrittenPrice.test(htmlText(outsidePrices))) {
      throw new Error(`${file}: put handwritten prices in data-price-from spans.`);
    }
  }
  return replacements.join('') + source.slice(cursor);
}

function htmlText(fragment, location) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', yen: '¥', ndash: '–', mdash: '—',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };
  return fragment.replace(htmlTag, (markup, raw, closing, tag) => tag?.toLowerCase() === 'br' ? ' ' : '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (markup, entity) => {
      if (entity.startsWith('#')) {
        const number = entity.slice(1);
        return String.fromCodePoint(Number(/^x/i.test(number) ? '0' + number : number));
      }
      if (!Object.hasOwn(entities, entity)) {
        if (location) throw new Error(`${location}: unsupported FAQ entity &${entity};`);
        return markup;
      }
      return entities[entity];
    })
    .replace(/[\t\n\r ]+/g, ' ').trim();
}

function faqData(source, file, url, zh, check) {
  const localeClass = zh ? 'lang-cn' : 'lang-en';
  const localizedSpan = html => elements(html, 'span').find(span => hasClass(span, localeClass))?.content;
  const priceTypes = new Set();
  const questions = faqItems(source).map((item, index) => {
    const { content } = item;
    const priceReference = attribute(item, 'data-faq-price-reference') !== undefined;
    const location = `${file} FAQ ${index + 1}`;
    const [summary] = elements(content, 'summary');
    const question = summary && localizedSpan(summary.content);
    const answer = summary && localizedSpan(content.slice(summary.end));
    const name = question && htmlText(question, location);
    const text = answer && htmlText(answer, location);
    if (!name || !text) throw new Error(`${location} has no ${localeClass} question or answer.`);

    if (check || priceReference) {
      const markers = priceMarkers(content).filter(marker => marker.type !== undefined);
      let outsidePrices = content;
      for (const { start, end } of markers.reverse()) {
        outsidePrices = outsidePrices.slice(0, start) + ' ' + outsidePrices.slice(end);
      }
      if (handwrittenPrice.test(htmlText(outsidePrices, location))) {
        throw new Error(`${location}: put handwritten prices in data-price-from spans.`);
      }
      if (priceReference && (!markers.length || markers.some(({ type }) =>
        type !== 'AIRPORT_TRANSFER' && !type.startsWith('cross-border:')))) {
        throw new Error(`${location}: data-faq-price-reference requires only AIRPORT_TRANSFER or cross-border:* price markers.`);
      }
    }

    // A route comparison belongs in FAQPage without advertising another service's fare.
    if (!priceReference) {
      for (const { type } of priceMarkers(answer)) {
        if (type !== undefined) priceTypes.add(type);
      }
    }
    return { '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } };
  });

  return {
    node: questions.length ? { '@type': 'FAQPage', '@id': url + '#faq', mainEntity: questions } : null,
    priceTypes,
  };
}

function loadPrices(root) {
  try {
    return validatePriceData(JSON.parse(fs.readFileSync(path.join(root, 'data/price-from.json'), 'utf8')));
  } catch (error) {
    throw new Error(`data/price-from.json: ${error.message} Run npm run fetch:prices first.`);
  }
}

function crossBorderRouteName({ region, mainlandEn, mainlandZh }, zh) {
  const mainland = zh ? mainlandZh : mainlandEn;
  if (region === 'HK') return zh ? `香港—${mainland}` : `Hong Kong–${mainland}`;
  return zh ? `${mainland}—澳门` : `${mainland}–Macau`;
}

function crossBorderRouteRates(rates, region, mainland) {
  return crossBorderVehicles.map(vehicle => rates.get(crossBorderKey(region, mainland, vehicle))).filter(Boolean);
}

function crossBorderPriceLine(rates) {
  const byKey = new Map(rates.map(rate => [rate.key, rate]));
  // Use rate-card keys for lookup and the published corridor order for display.
  const corridors = [['HK', 'Shenzhen'], ['HK', 'Guangzhou'], ['MO', 'Shenzhen']];
  const routes = corridors.map(([region, mainland]) => crossBorderRouteRates(byKey, region, mainland))
    .filter(route => route.length);
  if (!routes.length) return '';

  const sameFare = routes.every(([first, second]) => second && first.platformFrom === second.platformFrom);
  const fares = routes.map(route => {
    const name = crossBorderRouteName(route[0], false);
    if (sameFare) return `${name} from ¥${route[0].from}`;
    return `${name} (${route.map(rate => `${crossBorderVehicleNames[rate.vehicleType].en} from ¥${rate.from}`).join(', ')})`;
  }).join('; ');
  const intro = sameFare ? ', Zeekr 009 or Toyota Alphard (or similar)' : '';
  const claim = sameFare ? ' Both vehicles have the same starting fare on these routes.' : '';
  return `- Cross-border one way${intro}: ${fares}.${claim} Excludes night, toll and border fees; Hong Kong–Macau is quoted by address and time.`;
}

function renderLlms(prices, check) {
  if (check && Date.now() - Date.parse(prices.fetchedAt) > 90 * 24 * 60 * 60 * 1000) {
    console.warn('data/price-from.json is over 90 days old. Run npm run fetch:prices, then npm run sync:seo.');
  }
  const labels = {
    AIRPORT_TRANSFER: 'Airport transfers',
    CITY_TRIP: 'City rides',
    CHARTER_HALF_DAY: 'Half-day charter',
    CHARTER_FULL_DAY: 'Full-day charter',
  };
  const lines = Object.entries(labels).flatMap(([type, label]) => {
    const price = prices.services[type];
    if (!price) return [];
    const allowance = type.startsWith('CHARTER_') ? ` (includes ${price.includedHours} hours and ${price.includedKm} km)` : '';
    return [`- ${label}: from ¥${price.from}${allowance}.`];
  });
  const crossBorder = crossBorderPriceLine(prices.crossBorder ?? []);
  if (crossBorder) lines.push(crossBorder);
  return fs.readFileSync(path.join(__dirname, 'llms-template.md'), 'utf8')
    .replace('{{STARTING_PRICES}}', lines.join('\n'))
    .replace('{{PRICE_MONTH}}', priceMonth(prices, 'en'));
}

function render(source, file, zh, { pages, prices, rates, check, localizedPaths }) {
  const outputFile = zh ? 'zh-cn/' + file : file;
  source = fillPrices(source, outputFile, prices, rates, check);
  const route = pagePath(file);
  const locale = zh ? 'zh-CN' : 'en';
  const [enTitle, enDescription, zhTitle, zhDescription, serviceType, options = {}] = pages[file];
  const title = zh ? zhTitle : enTitle;
  const description = zh ? zhDescription : enDescription;
  const shortName = options.shortName?.[locale];
  const enUrl = site + route;
  const zhUrl = site + zhPrefix + route;
  const url = zh ? zhUrl : enUrl;
  const image = site + '/assets/brand/og-2026.jpg';
  const meta = (name, value, type = 'name') => `<meta ${type}="${name}" content="${escapeHtml(value)}" />`;
  const alternate = (code, href) => `<link rel="alternate" hreflang="${code}" href="${href}" />`;
  const graph = structuredData(file, url, locale, title, description, shortName);
  const faq = faqData(source, outputFile, url, zh, check);
  if (file.startsWith('services/')) {
    graph.push(serviceData(file, url, title, enTitle, zh, faq.priceTypes, rates, serviceType, shortName,
      options.includeServiceDescription ? description : undefined, options.areaServed?.[locale]));
  }
  if (faq.node) graph.push(faq.node);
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
    JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replace(/</g, '\\u003c'),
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
    .replace(/<meta [^>]*viewport[^>]*>\r?\n/, viewport => viewport + parts.join('\n') + '\n');
  const output = switchLink(localizeLinks(page, route, zh, formPages.has(file), localizedPaths), zh ? route : zhPrefix + route, zh);
  if (!zh) return output;
  return output
    .replace(/<img\b[^>]*>/gi, img => {
      const alt = img.match(/\sdata-alt-zh="([^"]*)"/)?.[1];
      return alt === undefined ? img : img.replace(/\salt="[^"]*"/, () => ` alt="${alt}"`);
    })
    .replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Generated by npm run sync:seo from ' + file + '. -->');
}

function dataDependencies(html, file) {
  const dependencies = new Set();
  for (const [, reference] of html.matchAll(/(?:^|[^\w./:-])((?:(?:[\w+.-]+:)?\/\/[^\s/"'<>]+\/|\/|(?:\.\.?\/)*)data\/[\w.-]+\.json)(?![\w./-])/g)) {
    const target = new URL(reference, site + pagePath(file));
    if (target.origin !== site || !target.pathname.startsWith('/data/')) continue;
    const dependency = target.pathname.slice(1);
    if (dependency !== 'data/price-from.json') dependencies.add(dependency);
  }
  return [...dependencies].sort();
}

function stableJson(value) {
  return JSON.stringify(value, (_, item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  });
}

function validLastmod(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function run({ root = path.resolve(__dirname, '..'), pages = require('./seo-pages.json'), check = false, sourceOverrides = new Map(), now = new Date() } = {}) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const readSource = file => sourceOverrides.get(file) ?? read(file);
  const exists = file => fs.existsSync(path.join(root, file));
  const readDependency = (file, dependency) => {
    try {
      return fs.readFileSync(path.join(root, dependency));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`${file} references missing SEO data dependency ${dependency}`);
    }
  };
  const prices = loadPrices(root);
  const rates = new Map(Object.entries(prices.services));
  for (const rate of prices.crossBorder ?? []) rates.set(rate.key, rate);
  const localizedPaths = new Set(Object.keys(pages).map(pagePath));
  const context = { pages, prices, rates, check, localizedPaths };
  const outputs = new Map([['llms.txt', renderLlms(prices, check)]]);
  for (const [file, zhFile] of localizedPageFiles(pages)) {
    const source = readSource(file);
    outputs.set(file, render(source, file, false, context));
    const zhOutput = render(source, file, true, context);
    outputs.set(zhFile, zhOutput);
    if (check && exists(zhFile)) {
      const current = read(zhFile);
      if (current !== zhOutput) {
        fillPrices(current, zhFile, prices, rates, check);
        faqData(current, zhFile, site + zhPrefix + pagePath(file), true, check);
      }
    }
  }
  for (const file of sharedPages) {
    const source = fillPrices(readSource(file), file, prices, rates, check);
    outputs.set(file, localizeLinks(source, pagePath(file), false, true, localizedPaths));
  }
  const stale = [];
  const syncFile = (file, output) => {
    if (exists(file) && read(file) === output) return;
    if (check) {
      stale.push(file);
    } else {
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, output);
    }
  };
  const routes = localizedPageFiles(pages).flatMap(([file, zhFile]) => [
    [pagePath(file), file],
    [zhPrefix + pagePath(file), zhFile],
  ]);
  for (const article of JSON.parse(readDependency('article.html', newsFile))) {
    routes.push(['/article.html?id=' + encodeURIComponent(article.id), 'article.html', article]);
  }
  const previous = exists(lastmodFile) ? JSON.parse(read(lastmodFile)) : null;
  const legacy = previous && !Object.hasOwn(previous, 'version');
  const manifest = { version: lastmodVersion, urls: {} };
  const today = shanghaiDate.format(now);
  const urls = [];
  for (const [route, file, article] of routes) {
    const url = site + route;
    const prior = (legacy ? previous : previous?.urls)?.[url];
    const generated = check ? undefined : outputs.get(file);
    const html = generated ?? (exists(file) ? read(file) : null);
    const articleDependency = article ? newsFile + '#' + encodeURIComponent(article.id) : null;
    const dependencies = article ? [articleDependency] : html === null ? [] : dataDependencies(html, file);
    const htmlHash = html === null ? null : sha256(html);
    const articleHash = article ? sha256(stableJson(article)) : undefined;
    const pageHash = (inputs, hashInput) => inputs.length
      ? sha256(JSON.stringify([htmlHash, inputs.map(dependency => [dependency, hashInput(dependency)])]))
      : htmlHash;
    const fileHash = dependency => sha256(readDependency(file, dependency));
    const hash = htmlHash === null ? null : pageHash(dependencies, article ? () => articleHash : fileHash);
    let comparisonHash = hash;
    let comparisonArticleHash = articleHash;
    // Compare the original inputs when migrating an existing entry.
    if (!check && legacy) {
      comparisonHash = htmlHash;
      comparisonArticleHash = article ? sha256(JSON.stringify(article)) : undefined;
    } else if (!check && article && previous?.version === 2 && prior) {
      comparisonHash = pageHash(prior.dependencies, fileHash);
      comparisonArticleHash = sha256(JSON.stringify(article));
    }
    const unchanged = htmlHash !== null && prior?.sha256 === comparisonHash &&
      prior.articleSha256 === comparisonArticleHash && validLastmod(prior.lastmod);
    const date = check ? (validLastmod(prior?.lastmod) ? prior.lastmod : '') :
      unchanged ? prior.lastmod : today;
    manifest.urls[url] = { file, sha256: hash, dependencies, ...(article ? { articleSha256: articleHash } : {}), lastmod: date };
    urls.push(`  <url><loc>${escapeHtml(url)}</loc><lastmod>${date}</lastmod></url>`);
  }
  for (const [file, output] of outputs) syncFile(file, output);
  if (check) {
    if (!isDeepStrictEqual(previous, manifest) ||
        Object.values(manifest.urls).some(entry => entry.sha256 === null || !validLastmod(entry.lastmod))) {
      stale.push(lastmodFile + ' (URL, file hash, or lastmod mismatch)');
    }
  } else {
    syncFile(lastmodFile, JSON.stringify(manifest, null, 2) + '\n');
  }
  syncFile('sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n'));
  if (stale.length) console.error('Run npm run sync:seo to refresh: ' + stale.join(', '));
  return stale.length ? 1 : 0;
}

if (require.main === module) process.exitCode = run({ check: process.argv.includes('--check') });

module.exports = { run };
