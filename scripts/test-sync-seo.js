const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { run } = require('./sync-seo.js');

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

function fixture(t, bodies, pageOptions = {}) {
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
  write('data/price-from.json', JSON.stringify(prices));
  write('data/news.json', '[]');
  return {
    read,
    write,
    sync: sourceOverrides => run({ root, pages, sourceOverrides }),
    check: sourceOverrides => run({ root, pages, check: true, sourceOverrides }),
    schema: (file, type) => {
      const [, json] = read(file).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      return JSON.parse(json)['@graph'].find(node => node['@type'] === type);
    },
  };
}

const amount = type => `<span data-price-from="${type}">¥1</span>`;

test('shortName localizes the final breadcrumb and Service name while preserving the SEO title', t => {
  const site = fixture(t, { [airport]: '' }, {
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
  const site = fixture(t, { [airport]: '' }, { [airport]: { includeServiceDescription: true } });
  assert.equal(site.sync(), 0);
  assert.equal(site.schema(airport, 'Service').description, 'Airport description');
  assert.equal(site.schema(chineseAirport, 'Service').description, '机场接送介绍');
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
  for (const amount of ['¥300', 'RMB 300', 'CNY<span>300</span>', '&yen;&nbsp;300', '300元', '300 元']) {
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
