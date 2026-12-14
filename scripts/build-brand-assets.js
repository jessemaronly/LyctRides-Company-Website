#!/usr/bin/env node
/**
 * Build optimized brand SVGs and copy brand icons from brand/2026/ into assets/brand/ and repo root.
 * Usage: node scripts/build-brand-assets.js
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { optimize } = require('svgo');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'brand', '2026');
const OUT = path.join(ROOT, 'assets', 'brand');

fs.mkdirSync(OUT, { recursive: true });

const SVGS = [
  ['logo-svg/图形加英文-方底-横排-彩色.svg', 'assets/brand/nav-en-color.svg'],
  ['logo-svg/图形加英文-方底-横排-反白.svg', 'assets/brand/nav-en-reverse.svg'],
  ['logo-svg/图形加中文-方底-横排-彩色.svg', 'assets/brand/nav-cn-color.svg'],
  ['logo-svg/图形加中文-方底-横排-反白.svg', 'assets/brand/nav-cn-reverse.svg'],
  ['logo-svg/图形加中英-方底-横排-反白.svg', 'assets/brand/footer-reverse.svg'],
  ['logo-svg/中英上下组合-彩色.svg', 'assets/brand/lockup-v-color.svg'],
  ['logo-svg/图形-彩色.svg', 'assets/brand/symbol-color.svg'],
  ['icons/favicon.svg', 'assets/brand/favicon-2026.svg'],
];

const COPIES = [
  ['icons/favicon.ico', 'favicon.ico'],
  ['icons/favicon-32.png', 'assets/brand/favicon-32-2026.png'],
  ['icons/apple-touch-icon-180.png', 'apple-touch-icon.png'],
  ['icons/网站图标-512.png', 'assets/brand/icon-512-2026.png'],
];

const svgoConfig = {
  multipass: true,
  plugins: [
    {
      name: 'preset-default',
      params: {
        overrides: {
          removeViewBox: false,
          cleanupNumericValues: { floatPrecision: 2 },
          convertPathData: { floatPrecision: 2 },
        },
      },
    },
    'removeDimensions',
    'removeMetadata',
    'removeEditorsNSData',
    'removeXMLNS',
  ],
};

// Keep xmlns on standalone SVG files so <img> renders in all browsers
svgoConfig.plugins = svgoConfig.plugins.filter((p) => p !== 'removeXMLNS');

for (const [srcRel, dstRel] of SVGS) {
  const srcPath = path.join(SRC, srcRel);
  const dstPath = path.join(ROOT, dstRel);
  const raw = fs.readFileSync(srcPath, 'utf8');
  const res = optimize(raw, { ...svgoConfig, path: srcPath });
  fs.writeFileSync(dstPath, res.data, 'utf8');
  const rawBytes = Buffer.byteLength(raw);
  const outBytes = Buffer.byteLength(res.data);
  const hasViewBox = /viewBox="/.test(res.data);
  const hasDims = /<svg[^>]*\s(width|height)=/.test(res.data);
  console.log(
    `${dstRel.padEnd(36)} ${String(rawBytes).padStart(6)}B -> ${String(outBytes).padStart(5)}B  viewBox=${hasViewBox} dims=${hasDims}`
  );
}

for (const [srcRel, dstRel] of COPIES) {
  const srcPath = path.join(SRC, srcRel);
  const dstPath = path.join(ROOT, dstRel);
  fs.copyFileSync(srcPath, dstPath);
  console.log(`COPY ${dstRel} (${fs.statSync(dstPath).size}B)`);
}

const searchIcon = path.join(OUT, 'favicon-navy-96-20261214.png');
sharp(path.join(SRC, 'icons', 'App图标-1024.png'))
  .resize(96, 96)
  .toFile(searchIcon)
  .then(({ width, height }) => console.log(`GENERATE ${path.relative(ROOT, searchIcon)} (${width}x${height})`))
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
