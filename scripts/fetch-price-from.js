#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const productionSource = 'https://www.lyctrides.com/api/public/client-rates';
const priceFile = path.resolve(__dirname, '../data/price-from.json');
const requiredServices = ['AIRPORT_TRANSFER', 'CITY_TRIP', 'CHARTER_HALF_DAY', 'CHARTER_FULL_DAY'];
const serviceTypes = [...requiredServices, 'INTERCITY'];
const inclusionFields = ['includedKm', 'includedHours'];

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
    if (!serviceTypes.includes(serviceType) || !Number.isSafeInteger(rate?.from) || rate.from <= 0 ||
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
  return data;
}

function startingPrices(items) {
  const services = {};
  for (const serviceType of serviceTypes) {
    let lowest;
    for (const item of items) {
      if (item?.serviceType !== serviceType) continue;
      const amount = numberFrom(item.fixedPrice ?? item.basePrice);
      if (!Number.isFinite(amount) || amount <= 0) {
        if (serviceType === 'INTERCITY') continue;
        throw new Error(`Invalid price for ${serviceType} (${item.vehicleType}).`);
      }
      if (!lowest || amount < lowest.amount) lowest = { amount, item };
    }
    if (!lowest) {
      if (serviceType !== 'INTERCITY') throw new Error(`Missing price for ${serviceType}.`);
      console.warn('No valid INTERCITY price. Omitting this optional service.');
      continue;
    }
    const { amount, item } = lowest;
    const rate = { from: Math.ceil(amount), vehicleType: item.vehicleType };
    for (const field of inclusionFields) {
      if (item[field] != null) rate[field] = numberFrom(item[field]);
    }
    services[serviceType] = rate;
  }
  return services;
}

async function main() {
  const source = process.env.PRICE_SOURCE_URL || productionSource;
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
  if (response.status !== 200) throw new Error(`Price endpoint returned HTTP ${response.status}.`);
  const card = await response.json();
  if (card?.currency !== 'CNY' || !Array.isArray(card.items)) {
    throw new Error('Expected a CNY rate card with an items array.');
  }
  const data = validatePriceData({
    source,
    fetchedAt: new Date().toISOString(),
    ratesUpdatedAt: card.updatedAt,
    currency: card.currency,
    services: startingPrices(card.items),
  });

  const tempFile = `${priceFile}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempFile, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx' });
    fs.renameSync(tempFile, priceFile);
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
  console.log(`Fetched ${Object.keys(data.services).length} starting prices from ${source}.`);
  console.log(`Rate card updated ${data.ratesUpdatedAt}. Wrote data/price-from.json.`);
}

if (require.main === module) {
  main().catch(error => {
    console.error(`Could not fetch starting prices: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { priceFile, validatePriceData };
