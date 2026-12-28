const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { run } = require('./sync-seo.js');
const { normalizeRateCard, validatePriceData, fetchPrices } = require('./fetch-price-from.js');

const airport = 'services/airport.html';
const chineseAirport = `zh-cn/${airport}`;
const prices = {
  source: 'https://www.lyctrides.com/api/public/client-rates',
  fetchedAt: '2026-11-30T16:00:00Z', // December 1 in Shanghai.
  ratesUpdatedAt: '2026-11-30T15:00:00Z',
  currency: 'CNY',
  services: {
    AIRPORT_TRANSFER: { from: 223, vehicleType: 'COMFORT_SEDAN' },
    CITY_TRIP: { from: 207, vehicleType: 'COMFORT_SEDAN' },
    CHARTER_HALF_DAY: { from: 501, vehicleType: 'COMFORT_SEDAN', includedKm: 50, includedHours: 4 },
    CHARTER_FULL_DAY: { from: 752, vehicleType: 'COMFORT_SEDAN', includedKm: 100, includedHours: 8 },
  },
};

function faq(en, cn) {
  return `<details open class='panel faq-item compact' data-example="a > b">
    <summary><span class="lang-en">How much is the transfer?</span><span class="lang-cn">机场接送多少钱？</span></summary>
    <div class="faq-body"><span class="copy lang-en">${en}</span><span class='lang-cn copy'>${cn}</span></div>
  </details>`;
}

function fixture(t, bodies, priceData = prices, pageOptions = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'w36-seo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, content) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const page = body => `<!DOCTYPE html>
<html lang="en"><head>
<meta name="viewport" content="width=device-width">
</head><body>${body}</body></html>\n`;
  const pages = {};
  for (const [file, body] of Object.entries(bodies)) {
    write(file, page(body));
    pages[file] = ['Airport transfer | LyctRides', 'Airport description', '机场接送｜LyctRides', '机场接送介绍', undefined, pageOptions[file]];
  }
  for (const file of ['article.html', 'booking.html', 'brand-preview.html', 'holding.html']) write(file, page(''));
  write('data/price-from.json', JSON.stringify(priceData));
  write('data/news.json', '[]');
  return {
    root,
    pages,
    read,
    write,
    sync: (sourceOverrides, now) => run({ root, pages, sourceOverrides, now }),
    check: sourceOverrides => run({ root, pages, check: true, sourceOverrides }),
    schema: (file, type) => {
      const [, json] = read(file).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      return JSON.parse(json)['@graph'].find(node => node['@type'] === type);
    },
  };
}

const amount = (type, value = 1) => `<span data-price-from="${type}">¥${value}</span>`;

const lastmodFile = 'scripts/sitemap-lastmod.json';
const airportUrl = `https://www.lyctai.com/${airport}`;

test('lastmod keeps its date when the file hash is unchanged', t => {
  const site = fixture(t, { [airport]: '' });
  assert.equal(site.sync(undefined, new Date('2026-12-01T10:00:00Z')), 0);
  const manifest = site.read(lastmodFile);
  assert.equal(JSON.parse(manifest).urls[airportUrl].lastmod, '2026-12-01');
  assert.equal(site.sync(undefined, new Date('2026-12-02T10:00:00Z')), 0);
  assert.equal(site.read(lastmodFile), manifest);
});

test('lastmod updates to the Shanghai date after a page changes', t => {
  const site = fixture(t, { [airport]: '' });
  assert.equal(site.sync(undefined, new Date('2026-12-01T10:00:00Z')), 0);
  const before = JSON.parse(site.read(lastmodFile)).urls[airportUrl];
  site.write(airport, site.read(airport).replace('</body>', '<p>Updated content.</p></body>'));
  assert.equal(site.sync(undefined, new Date('2026-12-02T16:00:00Z')), 0);
  const after = JSON.parse(site.read(lastmodFile)).urls[airportUrl];
  assert.notEqual(after.sha256, before.sha256);
  assert.equal(after.sha256, createHash('sha256').update(site.read(airport)).digest('hex'));
  assert.equal(after.lastmod, '2026-12-03');
  assert.ok(site.read('sitemap.xml').includes(`<loc>${airportUrl}</loc><lastmod>2026-12-03</lastmod>`));
  assert.equal(site.check(), 0);
});

test('check rejects a file hash or sitemap date that disagrees with the manifest', t => {
  const site = fixture(t, { [airport]: '' });
  assert.equal(site.sync(undefined, new Date('2026-12-01T10:00:00Z')), 0);
  const errors = t.mock.method(console, 'error', () => {});
  const manifest = site.read(lastmodFile);
  const original = site.read(airport);
  const updated = original.replace('</body>', '<p>Updated content.</p></body>');
  site.write(airport, updated);
  assert.equal(site.check(), 1);
  assert.match(errors.mock.calls[0].arguments[0], /npm run sync:seo.*sitemap-lastmod\.json/);
  assert.equal(site.read(airport), updated);
  assert.equal(site.read(lastmodFile), manifest);
  site.write(airport, original);

  const sitemap = site.read('sitemap.xml').replace('2026-12-01', '2026-12-02');
  site.write('sitemap.xml', sitemap);
  assert.equal(site.check(), 1);
  assert.match(errors.mock.calls[1].arguments[0], /npm run sync:seo.*sitemap\.xml/);
  assert.equal(site.read('sitemap.xml'), sitemap);
});

test('a new URL takes the Shanghai date and removed URLs leave the manifest and sitemap', t => {
  const site = fixture(t, { [airport]: '' });
  assert.equal(site.sync(undefined, new Date('2026-12-01T10:00:00Z')), 0);
  site.pages['coverage.html'] = site.pages[airport];
  site.write('coverage.html', site.read(airport));
  delete site.pages[airport];
  assert.equal(site.sync(undefined, new Date('2026-12-02T16:00:00Z')), 0);
  const { urls } = JSON.parse(site.read(lastmodFile));
  assert.equal(urls['https://www.lyctai.com/coverage.html'].lastmod, '2026-12-03');
  assert.equal(urls['https://www.lyctai.com/zh-cn/coverage.html'].lastmod, '2026-12-03');
  assert.equal(urls[airportUrl], undefined);
  assert.equal(urls[`https://www.lyctai.com/${chineseAirport}`], undefined);
  assert.ok(!site.read('sitemap.xml').includes(airport));
  assert.equal(site.check(), 0);
});

test('referenced JSON changes update only dependent pages and ignore the price snapshot', t => {
  const site = fixture(t, {
    [airport]: '<a href="/data/cities.json">Cities</a><a href="/data/price-from.json">Prices</a>',
    'coverage.html': '',
  });
  site.write('data/cities.json', '[]');
  assert.equal(site.sync(undefined, new Date('2026-12-01T10:00:00Z')), 0);
  const before = JSON.parse(site.read(lastmodFile)).urls;
  site.write('data/price-from.json', JSON.stringify(prices, null, 2));
  assert.equal(site.check(), 0);
  site.write('data/cities.json', '["Shenzhen"]');
  const errors = t.mock.method(console, 'error', () => {});
  assert.equal(site.check(), 1);
  assert.match(errors.mock.calls[0].arguments[0], /sitemap-lastmod\.json/);
  assert.equal(site.sync(undefined, new Date('2026-12-02T16:00:00Z')), 0);
  const after = JSON.parse(site.read(lastmodFile)).urls;
  for (const url of [airportUrl, `https://www.lyctai.com/${chineseAirport}`]) {
    assert.deepEqual(after[url].dependencies, ['data/cities.json']);
    assert.notEqual(after[url].sha256, before[url].sha256);
    assert.equal(after[url].lastmod, '2026-12-03');
  }
  assert.deepEqual(after['https://www.lyctai.com/coverage.html'], before['https://www.lyctai.com/coverage.html']);
  assert.equal(site.check(), 0);
});

test('legacy lastmod migration preserves dates for unchanged pages while hashing dependencies', t => {
  const site = fixture(t, { [airport]: '<a href="/data/news.json">News</a>' });
  assert.equal(site.sync(undefined, new Date('2026-12-01T10:00:00Z')), 0);
  const { urls } = JSON.parse(site.read(lastmodFile));
  const legacy = Object.fromEntries(Object.entries(urls).map(([url, { file, lastmod }]) => [
    url, { file, lastmod, sha256: createHash('sha256').update(site.read(file)).digest('hex') },
  ]));
  site.write(lastmodFile, JSON.stringify(legacy));
  assert.equal(site.sync(undefined, new Date('2026-12-02T16:00:00Z')), 0);
  assert.deepEqual(JSON.parse(site.read(lastmodFile)).urls, urls);
  assert.equal(site.check(), 0);
});

test('article migration preserves dates and one edited record updates only its URL and the news lists', t => {
  const fallback = '<a href="/data/news.json">News</a>';
  const site = fixture(t, { 'news.html': fallback, [airport]: '' });
  site.write('article.html', site.read('article.html').replace('</body>', fallback + '</body>'));
  const first = { id: 'one', title: { en: 'One', cn: '一' } };
  const second = { id: 'two', title: { en: 'Two', cn: '二' } };
  const news = JSON.stringify([first, second]);
  site.write('data/news.json', news);
  const digest = content => createHash('sha256').update(content).digest('hex');
  const firstUrl = 'https://www.lyctai.com/article.html?id=one';
  const secondUrl = 'https://www.lyctai.com/article.html?id=two';
  const december1 = new Date('2026-12-01T10:00:00Z');
  const december3 = new Date('2026-12-02T16:00:00Z');
  assert.equal(site.sync(undefined, december1), 0);
  const readManifest = () => JSON.parse(site.read(lastmodFile));
  const migrated = readManifest();
  const oldUrls = { ...migrated.urls };
  for (const [url, article] of [[firstUrl, first], [secondUrl, second]]) {
    oldUrls[url] = {
      ...oldUrls[url],
      sha256: digest(JSON.stringify([digest(site.read('article.html')), [['data/news.json', digest(news)]]])),
      dependencies: ['data/news.json'],
      articleSha256: digest(JSON.stringify(article)),
    };
  }
  site.write(lastmodFile, JSON.stringify({ version: 2, urls: oldUrls }));
  assert.equal(site.sync(undefined, december3), 0);
  assert.deepEqual(readManifest(), migrated);
  assert.deepEqual(migrated.urls[firstUrl].dependencies, ['data/news.json#one']);
  assert.deepEqual(migrated.urls[secondUrl].dependencies, ['data/news.json#two']);

  site.write('data/news.json', JSON.stringify([
    { ...first, title: { ...first.title, en: 'Updated' } },
    { title: { cn: '二', en: 'Two' }, id: 'two' },
  ], null, 2));
  assert.equal(site.sync(undefined, december3), 0);
  const after = readManifest().urls;
  const changed = new Set([firstUrl, 'https://www.lyctai.com/news.html', 'https://www.lyctai.com/zh-cn/news.html']);
  for (const [url, entry] of Object.entries(after)) {
    if (changed.has(url)) {
      assert.equal(entry.lastmod, '2026-12-03');
      assert.notEqual(entry.sha256, migrated.urls[url].sha256);
      assert.ok(site.read('sitemap.xml').includes(`<loc>${url}</loc><lastmod>2026-12-03</lastmod>`));
    } else {
      assert.deepEqual(entry, migrated.urls[url]);
    }
  }
  assert.equal(site.check(), 0);
});

test('data dependencies resolve relative references and same-site absolute URLs', t => {
  const site = fixture(t, {
    [airport]: '<script>fetch("../data/relative.json"); fetch("https://www.lyctai.com/data/absolute.json"); fetch("https://example.com/data/external.json");</script>',
  });
  site.write('data/relative.json', '[]');
  site.write('data/absolute.json', '[]');
  assert.equal(site.sync(), 0);
  const { urls } = JSON.parse(site.read(lastmodFile));
  assert.deepEqual(urls[airportUrl].dependencies, ['data/absolute.json', 'data/relative.json']);
  assert.deepEqual(urls[`https://www.lyctai.com/${chineseAirport}`].dependencies, ['data/absolute.json']);
  assert.equal(site.check(), 0);
});

test('missing JSON dependencies identify the referring page and the missing file', t => {
  const site = fixture(t, { [airport]: '<script>fetch("../data/missing.json");</script>' });
  const expected = { message: 'services/airport.html references missing SEO data dependency data/missing.json' };
  assert.throws(() => site.sync(), expected);
  assert.throws(() => site.check(), expected);
});

test('check rejects a missing manifest', t => {
  const site = fixture(t, { [airport]: '' });
  assert.equal(site.sync(), 0);
  fs.unlinkSync(path.join(site.root, lastmodFile));
  const errors = t.mock.method(console, 'error', () => {});
  assert.equal(site.check(), 1);
  assert.match(errors.mock.calls[0].arguments[0], /sitemap-lastmod\.json/);
  assert.equal(fs.existsSync(path.join(site.root, lastmodFile)), false);
});

test('shortName localizes the final breadcrumb and Service name while preserving the SEO title', t => {
  const site = fixture(t, { [airport]: '' }, prices, {
    [airport]: { shortName: { en: 'Airport rides', 'zh-CN': '机场用车' } },
  });
  assert.equal(site.sync(), 0);
  for (const [file, shortName, title] of [
    [airport, 'Airport rides', 'Airport transfer | LyctRides'],
    [chineseAirport, '机场用车', '机场接送｜LyctRides'],
  ]) {
    assert.equal(site.schema(file, 'BreadcrumbList').itemListElement.at(-1).name, shortName);
    const service = site.schema(file, 'Service');
    assert.equal(service.name, shortName);
    assert.equal(service.serviceType, 'Airport transfer');
    assert.equal(service.description, undefined);
    assert.ok(site.read(file).includes(`<title>${title}</title>`));
  }
});

test('includeServiceDescription adds the localized SEO description to Service', t => {
  const site = fixture(t, { [airport]: '' }, prices, { [airport]: { includeServiceDescription: true } });
  assert.equal(site.sync(), 0);
  assert.equal(site.schema(airport, 'Service').description, 'Airport description');
  assert.equal(site.schema(chineseAirport, 'Service').description, '机场接送介绍');
});

test('areaServed overrides the Service coverage per locale', t => {
  const site = fixture(t, { [airport]: '' }, prices, {
    [airport]: { areaServed: { en: ['Shanghai'], 'zh-CN': ['上海'] } },
  });
  assert.equal(site.sync(), 0);
  assert.deepEqual(site.schema(airport, 'Service').areaServed, ['Shanghai']);
  assert.deepEqual(site.schema(chineseAirport, 'Service').areaServed, ['上海']);
});

test('Shanghai airport page keeps its FAQ price but emits no Offer', t => {
  const shanghai = 'services/shanghai-airport.html';
  const fare = amount('AIRPORT_TRANSFER');
  const site = fixture(t, { [shanghai]: faq(`From ${fare}.`, `${fare}起。`) });
  site.pages[shanghai] = require('./seo-pages.json')[shanghai];
  assert.equal(site.sync(), 0);
  for (const [file, area] of [[shanghai, ['Shanghai']], [`zh-cn/${shanghai}`, ['上海']]]) {
    const service = site.schema(file, 'Service');
    assert.deepEqual(service.areaServed, area);
    assert.equal(service.offers, undefined);
    assert.match(site.schema(file, 'FAQPage').mainEntity[0].acceptedAnswer.text, /¥223/);
  }
  assert.equal(site.check(), 0);
});

test('data-alt-zh localizes image alt text on Chinese pages only', t => {
  const site = fixture(t, { [airport]: '<img src="/a.png" alt="Car" data-alt-zh="汽车" />' });
  assert.equal(site.sync(), 0);
  assert.ok(site.read(airport).includes('alt="Car"'));
  assert.ok(site.read(chineseAirport).includes('<img src="/a.png" alt="汽车" data-alt-zh="汽车" />'));
  assert.equal(site.check(), 0);
});

const green = {
  region: 'HK',
  mainlandZoneId: 'fixture-zone',
  mainlandZoneNameZh: '测试城市',
  mainlandZoneNameEn: 'Test City',
  vehicleType: 'GREEN_MPV_7',
  fromPrice: 1234.5,
};
const luxury = { ...green, vehicleType: 'LUXURY_MPV_7' };
const greenKey = 'cross-border:HK:test-city:GREEN_MPV_7';
const luxuryKey = 'cross-border:HK:test-city:LUXURY_MPV_7';
const rateCard = {
  currency: 'CNY',
  updatedAt: prices.ratesUpdatedAt,
  items: Object.entries(prices.services).map(([serviceType, rate]) => ({
    serviceType, ...rate, fixedPrice: rate.from,
  })),
};
const normalize = crossBorderFrom => normalizeRateCard({ ...rateCard, crossBorderFrom }, prices.source);

function llmsPriceLines(t, data) {
  const site = fixture(t, { [airport]: '' }, data);
  assert.equal(site.sync(), 0);
  return llmsPrices(site);
}

function llmsPrices(site) {
  return site.read('llms.txt').split('## Prices\n\n')[1].split('\n\n')[0].split('\n');
}

function crossBorderRows() {
  return [
    ['MO', 'Shenzhen', '深圳', 2500],
    ['HK', 'Guangzhou', '广州', 2800],
    ['HK', 'Shenzhen', '深圳', 1300],
  ].flatMap(([region, mainlandZoneNameEn, mainlandZoneNameZh, fromPrice]) =>
    [luxury, green].map(car => ({ ...car, region, mainlandZoneNameEn, mainlandZoneNameZh, fromPrice })));
}

test('llms lists cross-border routes in published order with verified common fares', t => {
  const lines = llmsPriceLines(t, normalize(crossBorderRows()));
  assert.equal(lines[4], '- Cross-border one way, Zeekr 009 or Toyota Alphard (or similar): Hong Kong–Shenzhen from ¥1300; Hong Kong–Guangzhou from ¥2800; Shenzhen–Macau from ¥2500. Both vehicles have the same starting fare on these routes. Excludes night, toll and border fees; Hong Kong–Macau is quoted by address and time.');
});

test('llms lists fares by vehicle when platform fares differ even if display fares match', t => {
  const rows = crossBorderRows();
  rows[0].fromPrice -= 0.5;
  const lines = llmsPriceLines(t, normalize(rows));
  assert.equal(lines[4], '- Cross-border one way: Hong Kong–Shenzhen (Zeekr 009 from ¥1300, Toyota Alphard from ¥1300); Hong Kong–Guangzhou (Zeekr 009 from ¥2800, Toyota Alphard from ¥2800); Shenzhen–Macau (Zeekr 009 from ¥2500, Toyota Alphard from ¥2500). Excludes night, toll and border fees; Hong Kong–Macau is quoted by address and time.');
});

test('llms keeps existing service fares when crossBorder is absent', t => {
  const lines = llmsPriceLines(t, prices);
  assert.equal(lines.length, 6);
  assert.match(lines[3], /^- Full-day charter:/);
  assert.equal(lines[4], '- Book rides from Shenzhen Bao’an Airport to Hong Kong as Hong Kong–Shenzhen cross-border rides.');
  assert.match(lines[5], /^- All prices are in RMB\. Prices checked /);
});

test('FAQ comparisons use guarded snapshot prices without adding Service offers', t => {
  const markers = `${amount(greenKey)} / ${amount('AIRPORT_TRANSFER')}`;
  const comparison = faq(markers, markers).replace('<details ', '<details data-faq-price-reference ');
  const site = fixture(t, { [airport]: comparison }, normalize([green, luxury]));
  assert.equal(site.sync(), 0);
  assert.equal(site.check(), 0);
  for (const file of [airport, chineseAirport]) {
    assert.equal(site.schema(file, 'FAQPage').mainEntity[0].acceptedAnswer.text, '¥1235 / ¥223');
    assert.equal(site.schema(file, 'Service').offers, undefined);
  }
  const manual = faq('￥1235', '￥1235').replace('<details ', '<details data-faq-price-reference ');
  const overrides = new Map([[airport, site.read(airport).replace(/<details[\s\S]*?<\/details>/, manual)]]);
  assert.throws(() => site.sync(overrides), /put handwritten prices in data-price-from spans/);
  assert.throws(() => site.check(overrides), /put handwritten prices in data-price-from spans/);
});

test('FAQ price references reject any disallowed price marker across both languages', t => {
  const comparison = faq(amount('AIRPORT_TRANSFER', 223), amount('CITY_TRIP', 207))
    .replace('<details ', '<details data-faq-price-reference ');
  const site = fixture(t, { [airport]: comparison });
  assert.throws(() => site.check(), /services\/airport\.html FAQ 1: data-faq-price-reference requires only AIRPORT_TRANSFER or cross-border:\*/);
});

test('check rejects an airport FAQ comparison when the two vehicle fares diverge', t => {
  const markers = `${amount(greenKey)} / ${amount('AIRPORT_TRANSFER')}`;
  const comparison = faq(markers, markers).replace('<details ', '<details data-faq-price-reference ')
    .replace('class="faq-body"', 'class="faq-body" data-price-claim="cross-border-same"');
  const site = fixture(t, { [airport]: comparison, 'services/citytocity.html': comparison }, normalize([green, luxury]));
  assert.equal(site.sync(), 0);
  assert.equal(site.check(), 0);
  site.write('data/price-from.json', JSON.stringify(normalize([green, { ...luxury, fromPrice: 1236 }])));
  for (const file of [airport, 'services/citytocity.html']) {
    assert.throws(() => run({ root: site.root, pages: { [file]: site.pages[file] }, check: true }),
      { message: `${file} FAQ 1: 平台两车已不同价，删掉同价说法 (HK, Test City)。` });
  }
});

test('normalizes cross-border rows, rounds up and sorts by key', () => {
  const { crossBorder } = normalize([luxury, green]);
  assert.deepEqual(crossBorder, [
    { key: greenKey, region: 'HK', mainlandZh: '测试城市', mainlandEn: 'Test City', vehicleType: 'GREEN_MPV_7', platformFrom: 1234.5, from: 1235 },
    { key: luxuryKey, region: 'HK', mainlandZh: '测试城市', mainlandEn: 'Test City', vehicleType: 'LUXURY_MPV_7', platformFrom: 1234.5, from: 1235 },
  ]);
});

test('rejects missing or malformed cross-border rate card rows', () => {
  assert.throws(() => normalizeRateCard(rateCard, prices.source), /expected a non-empty crossBorderFrom array/i);
  assert.throws(() => normalize({}), /expected a non-empty crossBorderFrom array/i);
  assert.throws(() => normalize([{ ...green, mainlandZoneNameEn: ' ' }]), /missing mainlandZoneNameEn/i);
  assert.throws(() => normalize([{ ...green, mainlandZoneNameEn: 'Test/City' }]), /invalid cross-border slug/i);
  assert.throws(() => normalize([green, { ...green, mainlandZoneNameEn: 'test  city' }]), /duplicate cross-border key/i);
  assert.throws(() => normalize([{ ...green, vehicleType: 'SEDAN' }]), /unknown cross-border vehicleType/i);
  assert.throws(() => normalize([{ ...green, region: 'CN' }]), /unknown cross-border region/i);
  for (const fromPrice of [0, -1, Infinity, NaN, '1234.5']) {
    assert.throws(() => normalize([{ ...green, fromPrice }]), /invalid fromPrice/i);
  }
});

test('validates optional stored cross-border data and rejects malformed entries', () => {
  assert.equal(validatePriceData(prices), prices);
  const [rate] = normalize([green, luxury]).crossBorder;
  assert.throws(() => validatePriceData({ ...prices, crossBorder: null }), /expected a crossBorder array/i);
  assert.throws(() => validatePriceData({ ...prices, crossBorder: [rate, rate] }), /duplicate cross-border key/i);
  for (const invalidRate of [
    { ...rate, key: luxuryKey },
    { ...rate, mainlandZh: undefined },
    { ...rate, from: 1.5 },
    { ...rate, from: 0 },
    { ...rate, from: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.throws(() => validatePriceData({ ...prices, crossBorder: [invalidRate] }), /invalid cross-border price entry/i);
  }
});

test('syncs cross-border prices into HTML, FAQ and Offer JSON-LD in both languages', t => {
  const marker = amount(greenKey);
  const page = 'services/citytocity.html';
  const site = fixture(t, { [page]: faq(`Starts at ${marker}.`, `${marker}起。`) },
    normalize([green, { ...luxury, fromPrice: 1100 }]));
  assert.equal(site.sync(), 0);
  assert.equal(site.check(), 0);
  for (const [file, answer, name, description] of [
    [page, 'Starts at ¥1235.', 'Hong Kong–Test City one way', 'Zeekr 009 or Toyota Alphard (or similar); excludes night, toll and border fees'],
    [`zh-cn/${page}`, '¥1235起。', '香港—测试城市单程', '极氪 009 或丰田埃尔法（或同级）；不含夜间费、路桥费和口岸费用'],
  ]) {
    assert.ok(site.read(file).includes(`data-price-from="${greenKey}">¥1235</span>`));
    assert.equal(site.schema(file, 'FAQPage').mainEntity[0].acceptedAnswer.text, answer);
    const service = site.schema(file, 'Service');
    assert.deepEqual(service.offers, { ...offer(1100, service.availableChannel.serviceUrl), name, description });
  }
});

test('lists only available vehicles in cross-border Offers and llms prices', t => {
  const page = 'services/citytocity.html';
  const data = normalize(crossBorderRows());
  data.crossBorder = data.crossBorder.filter(rate => rate.key !== 'cross-border:HK:shenzhen:LUXURY_MPV_7');
  const shenzhen = amount('cross-border:HK:shenzhen:GREEN_MPV_7');
  const guangzhouGreen = amount('cross-border:HK:guangzhou:GREEN_MPV_7');
  const guangzhouLuxury = amount('cross-border:HK:guangzhou:LUXURY_MPV_7');
  const markers = `${shenzhen} / ${guangzhouGreen} / ${guangzhouLuxury}`;
  const site = fixture(t, { [page]: faq(markers, markers) }, data);
  assert.equal(site.sync(), 0);
  assert.equal(site.check(), 0);
  for (const [file, name, description] of [
    [page, 'Hong Kong–Shenzhen one way', 'Zeekr 009 (or similar); excludes night, toll and border fees'],
    [`zh-cn/${page}`, '香港—深圳单程', '极氪 009（或同级）；不含夜间费、路桥费和口岸费用'],
  ]) {
    const service = site.schema(file, 'Service');
    assert.equal(service.offers.length, 2);
    assert.deepEqual(service.offers[0], { ...offer(1300, service.availableChannel.serviceUrl), name, description });
  }
  assert.equal(llmsPrices(site)[4], '- Cross-border one way: Hong Kong–Shenzhen (Zeekr 009 from ¥1300); Hong Kong–Guangzhou (Zeekr 009 from ¥2800, Toyota Alphard from ¥2800); Shenzhen–Macau (Zeekr 009 from ¥2500, Toyota Alphard from ¥2500). Excludes night, toll and border fees; Hong Kong–Macau is quoted by address and time.');
});

test('rejects a cross-border marker absent from either legacy or current data', t => {
  for (const priceData of [prices, normalize([green, luxury].map(row => ({ ...row, region: 'MO' })))]) {
    const site = fixture(t, { [airport]: amount(greenKey) }, priceData);
    const error = /unknown data-price-from value "cross-border:HK:test-city:GREEN_MPV_7"\. Run npm run fetch:prices\./;
    assert.throws(site.sync, error);
    assert.throws(site.check, error);
    assert.throws(() => site.read('llms.txt'), { code: 'ENOENT' });
  }
});

test('fetch rejects incomplete crossBorderFrom without replacing the snapshot', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-fetch-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const snapshot = path.join(root, 'price-from.json');
  fs.writeFileSync(snapshot, 'existing snapshot');
  let crossBorderFrom;
  t.mock.method(globalThis, 'fetch', async () => ({
    status: 200,
    json: async () => ({ ...rateCard, crossBorderFrom }),
  }));
  for (const [rows, error] of [
    [undefined, /expected a non-empty crossBorderFrom array/i],
    [[], /expected a non-empty crossBorderFrom array/i],
    [[green, luxury, { ...green, region: 'MO' }], /incomplete crossBorderFrom: missing cross-border:MO:test-city:LUXURY_MPV_7/i],
    [[luxury], /incomplete crossBorderFrom: missing cross-border:HK:test-city:GREEN_MPV_7/i],
  ]) {
    crossBorderFrom = rows;
    await assert.rejects(fetchPrices({ source: prices.source, outputFile: snapshot }), error);
    assert.equal(fs.readFileSync(snapshot, 'utf8'), 'existing snapshot');
    assert.deepEqual(fs.readdirSync(root), ['price-from.json']);
  }
});

test('fetch reports both missing Shenzhen–Macau prices and preserves the snapshot', async t => {
  const macauRows = [green, luxury].map(row => ({
    ...row, region: 'MO', mainlandZoneNameEn: 'Shenzhen', mainlandZoneNameZh: '深圳',
  }));
  const previous = normalize([green, luxury, ...macauRows]);
  const missing = previous.crossBorder.filter(rate => rate.region === 'MO').map(rate => rate.key);
  const site = fixture(t, { [airport]: missing.map(key => amount(key)).join('') }, previous);
  const snapshot = site.read('data/price-from.json');
  t.mock.method(globalThis, 'fetch', async () => ({
    status: 200,
    json: async () => ({ ...rateCard, crossBorderFrom: [green, luxury] }),
  }));
  await assert.rejects(fetchPrices({
    root: site.root,
    pages: site.pages,
    outputFile: path.join(site.root, 'data/price-from.json'),
  }), { message: `Incomplete crossBorderFrom: missing website price keys: ${missing.join(', ')}.` });
  assert.equal(site.read('data/price-from.json'), snapshot);
  assert.deepEqual(fs.readdirSync(path.join(site.root, 'data')).sort(), ['news.json', 'price-from.json']);
});

test('normalizes floating-point noise before rounding up for display', () => {
  const { crossBorder } = normalize([{ ...green, fromPrice: 1300.0000000000002 }, luxury]);
  assert.equal(crossBorder[0].platformFrom, 1300);
  assert.equal(crossBorder[0].from, 1300);
});

test('sync rejects a legacy cross-border row without platformFrom and asks for a fetch', t => {
  const data = normalize([green, luxury]);
  delete data.crossBorder[0].platformFrom;
  const site = fixture(t, { [airport]: amount(greenKey) }, data);
  assert.throws(site.sync, /missing platformFrom.*run npm run fetch:prices first/i);
});

test('same-price claims check platform fares only on the routes inside each claim', t => {
  const moGreen = { ...green, region: 'MO', fromPrice: 1299.5 };
  const moLuxury = { ...luxury, region: 'MO', fromPrice: 1299.8 };
  const moKey = greenKey.replace(':HK:', ':MO:');
  const data = normalize([green, luxury, moGreen, moLuxury]);
  assert.deepEqual(data.crossBorder.filter(row => row.region === 'MO').map(row => row.from), [1300, 1300]);
  const site = fixture(t, { [airport]: `<p data-price-claim='cross-border-same'><strong>${amount(greenKey)}</strong></p>${amount(moKey)}` }, data);
  assert.equal(site.sync(), 0);
  assert.equal(site.check(), 0);
  const error = /平台两车已不同价，删掉同价说法 \(MO, Test City\)/;
  const zh = site.read(chineseAirport);
  site.write(chineseAirport, zh.replace('</strong>', `${amount(moKey, 1300)}</strong>`));
  assert.throws(site.check, error);
  site.write(airport, site.read(airport).replace('</strong>', `${amount(moKey, 1300)}</strong>`));
  assert.throws(site.sync, error);
});

test('rejects unknown price claims and requires a cross-border marker inside a same-price claim', t => {
  for (const [claim, error] of [
    ['cross-border-smae', /unknown data-price-claim value "cross-border-smae"/],
    ['', /unknown data-price-claim value ""/],
    ['cross-border-same', /requires a cross-border price marker inside the element/],
  ]) {
    const site = fixture(t, { [airport]: `<p data-price-claim="${claim}">A claim.</p>${amount(greenKey, 1235)}` }, normalize([green, luxury]));
    assert.throws(site.sync, error);
    assert.throws(site.check, error);
  }
});

test('checks handwritten amounts across cross-border pages while ignoring scripts, comments and price spans', t => {
  const ignored = '<p data-price-claim="typo">¥500</p>';
  const site = fixture(t, {
    [airport]: `<!-- ${ignored} --><script>const example = ${JSON.stringify(ignored)};</script>${amount(greenKey)}${amount('AIRPORT_TRANSFER')}`,
  }, normalize([green, luxury]));
  assert.equal(site.sync(), 0);
  assert.equal(site.check(), 0);
  const original = site.read(airport);
  assert.ok(original.includes(amount(greenKey, 1235)));
  for (const manual of ['¥300', '￥999', '¥ 1,300', 'RMB 999', 'CNY 999', '人民币 999 元', '¥ <b>300</b>', '&yen;&nbsp;300', '&#165;300']) {
    site.write(airport, original.replace('</body>', `<p>${manual}</p></body>`));
    assert.throws(site.sync, /put handwritten prices in data-price-from spans/);
    assert.throws(site.check, /put handwritten prices in data-price-from spans/);
  }
});

test('checks updated partial sources without rewriting either locale', t => {
  const site = fixture(t, { [airport]: '<p>Existing navigation.</p>' });
  assert.equal(site.sync(), 0);
  const storedEn = site.read(airport);
  const storedZh = site.read(chineseAirport);
  const sourceOverrides = new Map([[airport, storedEn.replace('Existing navigation.', 'Updated navigation.')]]);

  assert.equal(site.check(sourceOverrides), 1);
  assert.equal(site.read(airport), storedEn);
  assert.equal(site.read(chineseAirport), storedZh);
  assert.equal(site.sync(sourceOverrides), 0);
  assert.match(site.read(airport), /Updated navigation/);
  assert.match(site.read(chineseAirport), /Updated navigation/);
  assert.equal(site.check(), 0);
});
const pricedFaq = faq(
  `Transfers start at <span class="emphasis">${amount('AIRPORT_TRANSFER')}</span> per ride as of <span data-price-as-of="en">November</span>.`,
  `机场接送${amount('AIRPORT_TRANSFER')}起，价目更新于<span data-price-as-of='cn'>11 月</span>。`,
);

function offer(minPrice, url) {
  return {
    '@type': 'Offer',
    priceSpecification: { '@type': 'PriceSpecification', minPrice, priceCurrency: 'CNY' },
    url,
  };
}

test('fills nested prices and Shanghai months in both languages and generates complete FAQ and Offer nodes', t => {
  const ignoredMarker = amount('UNKNOWN');
  const site = fixture(t, { [airport]: `<!-- ${ignoredMarker} --><script>const sample = '${ignoredMarker}';</script>${pricedFaq}` });
  assert.equal(site.sync(), 0);
  const expected = [
    [airport, 'How much is the transfer?', 'Transfers start at ¥223 per ride as of December 2026.', 'https://www.lyctai.com/book.html?service=airport'],
    [chineseAirport, '机场接送多少钱？', '机场接送¥223起，价目更新于2026 年 12 月。', 'https://www.lyctai.com/zh-cn/book.html?service=airport'],
  ];
  for (const [file, question, answer, url] of expected) {
    const html = site.read(file);
    assert.ok(html.includes('<span data-price-from="AIRPORT_TRANSFER">¥223</span>'));
    assert.ok(html.includes('<span data-price-as-of="en">December 2026</span>'));
    assert.ok(html.includes("<span data-price-as-of='cn'>2026 年 12 月</span>"));
    assert.deepEqual(site.schema(file, 'FAQPage').mainEntity, [
      { '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } },
    ]);
    const service = site.schema(file, 'Service');
    assert.equal(service.availableChannel.serviceUrl, url);
    assert.deepEqual(service.offers, offer(prices.services.AIRPORT_TRANSFER.from, url));
  }
});

test('sync is idempotent and both generated pages pass check', t => {
  const site = fixture(t, { [airport]: pricedFaq });
  assert.equal(site.sync(), 0);
  const files = [airport, chineseAirport, 'llms.txt', 'sitemap.xml'];
  const firstRun = files.map(file => site.read(file));
  assert.equal(site.sync(), 0);
  assert.deepEqual(files.map(file => site.read(file)), firstRun);
  assert.equal(site.check(), 0);
});

test('FAQ works on any listed page and creates no node on pages without FAQ', t => {
  const site = fixture(t, {
    'coverage.html': faq('Ask our team for details.', '请联系客服了解详情。'),
    [airport]: amount('AIRPORT_TRANSFER'),
  });
  site.sync();
  assert.ok(site.schema('coverage.html', 'FAQPage'));
  assert.ok(site.schema('zh-cn/coverage.html', 'FAQPage'));
  assert.equal(site.schema(airport, 'FAQPage'), undefined);
  assert.equal(site.schema(airport, 'Service').offers, undefined);
  assert.equal(site.schema(chineseAirport, 'Service').offers, undefined);
});

test('offers follow distinct FAQ price types visible in the rendered language', t => {
  const half = amount('CHARTER_HALF_DAY');
  const full = amount('CHARTER_FULL_DAY');
  const site = fixture(t, { [airport]: faq(`${half} for half a day, ${full} for a full day, or ${half} for another half day.`, '请联系客服询价。') });
  site.sync();
  const service = site.schema(airport, 'Service');
  const { serviceUrl } = service.availableChannel;
  assert.deepEqual(service.offers, [offer(prices.services.CHARTER_HALF_DAY.from, serviceUrl), offer(prices.services.CHARTER_FULL_DAY.from, serviceUrl)]);
  assert.equal(site.schema(chineseAirport, 'Service').offers, undefined);
});

test('check rejects stale amount and month text in source and localized output without rewriting it', t => {
  const site = fixture(t, { [airport]: pricedFaq });
  site.sync();
  const cases = [
    [airport, '>¥223</span>', '>¥999</span>', /services\/airport\.html FAQ 1: data-price-from=.*should contain "¥223"/],
    [chineseAirport, '>¥223</span>', '>¥999</span>', /zh-cn\/services\/airport\.html FAQ 1: data-price-from=.*should contain "¥223"/],
    [chineseAirport, '>2026 年 12 月</span>', '>2026 年 11 月</span>', /zh-cn\/services\/airport\.html FAQ 1: data-price-as-of=.*should contain "2026 年 12 月"/],
  ];
  for (const [file, before, after, error] of cases) {
    const original = site.read(file);
    const stale = original.replace(before, after);
    site.write(file, stale);
    assert.throws(site.check, error);
    assert.equal(site.read(file), stale);
    site.write(file, original);
  }
});

test('check rejects handwritten amounts in either language, even across inline markup', t => {
  for (const amount of ['¥300', '￥999', '¥ 1,300', 'RMB 300', 'CNY<span>300</span>', '人民币 999 元', '&yen;&nbsp;300', '300元', '300 元']) {
    const site = fixture(t, { [airport]: faq('Contact us to book.', `可按${amount}预约。`) });
    site.sync();
    assert.throws(site.check, /services\/airport\.html FAQ 1: put handwritten prices in data-price-from spans/, amount);
  }
});

test('unknown price types and as-of locales fail sync and check before outputs are written', t => {
  const cases = [
    [amount('INTERCITY'), /unknown data-price-from value "INTERCITY"/],
    [amount('constructor'), /unknown data-price-from value "constructor"/],
    ['<span data-price-as-of="zh-CN">December</span>', /unknown data-price-as-of value "zh-CN"/],
  ];
  for (const [marker, error] of cases) {
    const site = fixture(t, { 'contact.html': faq('Contact us to book.', '请联系客服预约。'), [airport]: faq(`${marker} per ride.`, '请联系客服询价。') });
    const firstPage = site.read('contact.html');
    assert.throws(site.sync, error);
    assert.equal(site.read('contact.html'), firstPage);
    assert.throws(() => site.read('llms.txt'), { code: 'ENOENT' });
    assert.throws(site.check, error);
  }
});

test('missing localized FAQ copy identifies the file and item number', t => {
  const site = fixture(t, { [airport]: `${pricedFaq}${faq('An English answer.', '')}` });
  assert.throws(site.sync, /zh-cn\/services\/airport\.html FAQ 2 has no lang-cn question or answer/);
});
