#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { priceMarkers, localizedPageFiles, sharedPages } = require('./seo-html.js');

const productionSource = 'https://www.lyctrides.com/api/public/client-rates';
const priceFile = path.resolve(__dirname, '../data/price-from.json');
const requiredServices = ['AIRPORT_TRANSFER', 'CITY_TRIP', 'CHARTER_HALF_DAY', 'CHARTER_FULL_DAY'];
const inclusionFields = ['includedKm', 'includedHours'];
const crossBorderRegions = ['HK', 'MO'];
const crossBorderVehicles = ['GREEN_MPV_7', 'LUXURY_MPV_7'];

function crossBorderKey(region, mainlandEn, vehicleType) {
  if (!crossBorderRegions.includes(region)) throw new Error(`Unknown cross-border region: ${region}.`);
  if (!crossBorderVehicles.includes(vehicleType)) throw new Error(`Unknown cross-border vehicleType: ${vehicleType}.`);
  if (typeof mainlandEn !== 'string' || !mainlandEn.trim()) {
    throw new Error('Missing mainlandZoneNameEn for cross-border price.');
  }
  const slug = mainlandEn.trim().toLowerCase().replace(/\s+/g, '-');
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Invalid cross-border slug: ${slug}.`);
  return `cross-border:${region}:${slug}:${vehicleType}`;
}

function numberFrom(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim()) return Number(value);
  return NaN;
}

function isTimestamp(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function validatePriceData(data) {
  if (data?.source !== productionSource || data.currency !== 'CNY' ||
      !isTimestamp(data.fetchedAt) || !isTimestamp(data.ratesUpdatedAt) ||
      !data.services || typeof data.services !== 'object' || Array.isArray(data.services)) {
    throw new Error('Invalid price data: expected production source, CNY, timestamps and services.');
  }
  for (const serviceType of requiredServices) {
    if (!Object.hasOwn(data.services, serviceType)) throw new Error(`Missing price for ${serviceType}.`);
  }
  for (const [serviceType, rate] of Object.entries(data.services)) {
    if (!requiredServices.includes(serviceType) || !Number.isSafeInteger(rate?.from) || rate.from <= 0 ||
        typeof rate.vehicleType !== 'string' || !rate.vehicleType.trim()) {
      throw new Error(`Invalid starting price or vehicle for ${serviceType}.`);
    }
    for (const field of inclusionFields) {
      if (Object.hasOwn(rate, field) && (!Number.isFinite(rate[field]) || rate[field] < 0)) {
        throw new Error(`Invalid ${field} for ${serviceType}.`);
      }
      if (serviceType.startsWith('CHARTER_') && !(rate[field] > 0)) {
        throw new Error(`Missing ${field} for ${serviceType}.`);
      }
    }
  }
  if (Object.hasOwn(data, 'crossBorder')) {
    if (!Array.isArray(data.crossBorder)) throw new Error('Expected a crossBorder array.');
    const keys = new Set();
    for (const rate of data.crossBorder) {
      const expectedKey = crossBorderKey(rate?.region, rate?.mainlandEn, rate?.vehicleType);
      if (!Object.hasOwn(rate, 'platformFrom')) {
        throw new Error(`Missing platformFrom for ${expectedKey}.`);
      }
      if (rate.key !== expectedKey || typeof rate.mainlandZh !== 'string' || !rate.mainlandZh.trim() ||
          !Number.isFinite(rate.platformFrom) || rate.platformFrom <= 0 ||
          !Number.isSafeInteger(rate.from) || rate.from !== Math.ceil(rate.platformFrom)) {
        throw new Error(`Invalid cross-border price entry for ${expectedKey}.`);
      }
      if (keys.has(rate.key)) throw new Error(`Duplicate cross-border key: ${rate.key}.`);
      keys.add(rate.key);
    }
  }
  return data;
}

function startingPrices(items) {
  const services = {};
  for (const serviceType of requiredServices) {
    let lowest;
    for (const item of items) {
      if (item?.serviceType !== serviceType) continue;
      const amount = numberFrom(item.fixedPrice ?? item.basePrice);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error(`Invalid price for ${serviceType} (${item.vehicleType}).`);
      }
      if (!lowest || amount < lowest.amount) lowest = { amount, item };
    }
    if (!lowest) throw new Error(`Missing price for ${serviceType}.`);
    const { amount, item } = lowest;
    const rate = { from: Math.ceil(amount), vehicleType: item.vehicleType };
    for (const field of inclusionFields) {
      if (item[field] != null) rate[field] = numberFrom(item[field]);
    }
    services[serviceType] = rate;
  }
  return services;
}

function normalizeRateCard(card, source) {
  if (card?.currency !== 'CNY' || !Array.isArray(card.items)) {
    throw new Error('Expected a CNY rate card with an items array.');
  }
  if (!Array.isArray(card.crossBorderFrom) || !card.crossBorderFrom.length) {
    throw new Error('Expected a non-empty crossBorderFrom array.');
  }
  const crossBorder = card.crossBorderFrom.map(row => {
    const { region, mainlandZoneNameZh: mainlandZh, mainlandZoneNameEn: mainlandEn, vehicleType, fromPrice } = row;
    const key = crossBorderKey(region, mainlandEn, vehicleType);
    if (!Number.isFinite(fromPrice) || fromPrice <= 0) throw new Error(`Invalid fromPrice for ${key}.`);
    const platformFrom = Math.round(fromPrice * 100) / 100;
    return { key, region, mainlandZh, mainlandEn, vehicleType, platformFrom, from: Math.ceil(platformFrom) };
  });
  crossBorder.sort((a, b) => {
    if (a.key === b.key) return 0;
    return a.key < b.key ? -1 : 1;
  });
  const data = validatePriceData({
    source,
    fetchedAt: new Date().toISOString(),
    ratesUpdatedAt: card.updatedAt,
    currency: card.currency,
    services: startingPrices(card.items),
    crossBorder,
  });
  const keys = new Set(crossBorder.map(rate => rate.key));
  for (const { region, mainlandEn } of crossBorder) {
    for (const vehicleType of crossBorderVehicles) {
      const key = crossBorderKey(region, mainlandEn, vehicleType);
      if (!keys.has(key)) throw new Error(`Incomplete crossBorderFrom: missing ${key}.`);
    }
  }
  return data;
}

async function fetchPrices({
  source = process.env.PRICE_SOURCE_URL || productionSource,
  outputFile = priceFile,
  root = path.resolve(__dirname, '..'),
  pages,
} = {}) {
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
  if (response.status !== 200) throw new Error(`Price endpoint returned HTTP ${response.status}.`);
  const data = normalizeRateCard(await response.json(), source);
  const files = [...sharedPages];
  for (const [file, zhFile] of localizedPageFiles(pages)) {
    files.push(file);
    if (fs.existsSync(path.join(root, zhFile))) files.push(zhFile);
  }
  const keys = new Set(data.crossBorder.map(rate => rate.key));
  const missing = new Set();
  for (const file of files) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    for (const { type } of priceMarkers(html)) {
      if (type?.startsWith('cross-border:') && !keys.has(type)) missing.add(type);
    }
  }
  if (missing.size) {
    throw new Error(`Incomplete crossBorderFrom: missing website price keys: ${[...missing].sort().join(', ')}.`);
  }

  const tempFile = `${outputFile}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempFile, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx' });
    fs.renameSync(tempFile, outputFile);
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
  console.log(`Fetched ${Object.keys(data.services).length} service and ${data.crossBorder.length} cross-border starting prices from ${source}.`);
  console.log(`Rate card updated ${data.ratesUpdatedAt}. Wrote data/price-from.json.`);
}

if (require.main === module) {
  fetchPrices().catch(error => {
    console.error(`Could not fetch starting prices: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { priceFile, validatePriceData, normalizeRateCard, crossBorderKey, crossBorderVehicles, fetchPrices };
