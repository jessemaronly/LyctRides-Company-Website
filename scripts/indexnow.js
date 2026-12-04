#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const key = '6834d8351dc03df34189c8057353e018';
const site = new URL('https://www.lyctai.com/');
const endpoint = 'https://api.indexnow.org/indexnow';
const root = path.resolve(__dirname, '..');

async function main() {
  const keyFile = `${key}.txt`;
  if (fs.readFileSync(path.join(root, keyFile), 'utf8').trim() !== key) {
    throw new Error(`IndexNow key does not match ${keyFile}.`);
  }
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const xmlEntities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const urlList = [...new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, loc]) =>
    loc.trim().replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => xmlEntities[name])
  ))];
  if (!urlList.length || urlList.some(url => new URL(url).origin !== site.origin)) {
    throw new Error('Expected a nonempty sitemap with only https://www.lyctai.com URLs.');
  }
  for (let offset = 0; offset < urlList.length; offset += 10_000) {
    const batch = urlList.slice(offset, offset + 10_000);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: site.hostname,
        key,
        keyLocation: new URL(keyFile, site).href,
        urlList: batch,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (![200, 202].includes(response.status)) {
      throw new Error(`IndexNow returned HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    console.log(`Submitted ${batch.length} URLs (HTTP ${response.status}${response.status === 202 ? ', key validation pending' : ''}).`);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
