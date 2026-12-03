// From the repository root: npm ci (Node 20+)
// Then: node scripts/build-fleet-assets.js /path/to/Carassets/output [private-master-directory]
// The original registration mounts come from the sibling Website/ photographs.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const calibration = require('./fleet-photo-calibration.json');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'assets/fleet/2026-12');
const plateLogo = path.join(root, 'assets/brand/nav-en-reverse.svg');
const width = 2400;
const height = 1440;
const widths = [480, 960, 1600, 2400];

const fleet = [
  ['COMFORT_SEDAN', 'han-l', '1-BYD HAN'],
  ['ELITE_SEDAN_5', 'e-class', '2-Benz Eclass'],
  ['LUXURY_SEDAN_5', 's-class', '3-Mercedes Sclass'],
  ['BUSINESS_MPV_7', 'gl8', '4-Buick GL8'],
  ['GREEN_MPV_7', 'zeekr009', '5-Zeekr009'],
  ['PREMIUM_MPV_7', 'v-class', '6-benz vclass'],
  ['LUXURY_MPV_7', 'alphard', '7-Toyota Alphard'],
  ['EXECUTIVE_BUS_19', 'coaster', '9-Toyota Coaster'],
];

// Project the official vector artwork onto the photographed plate. Sampling the unprinted edges
// preserves each car's plate colour and lighting; only the interior printable surface is touched.
function plateProjection([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2,
    dy2 = y3 - y2,
    dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant,
    h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const a = x1 - x0 + g * x1,
    b = x3 - x0 + h * x3,
    c = y1 - y0 + g * y1,
    d = y3 - y0 + h * y3;
  return {
    screen(u, v) {
      const scale = 1 + g * u + h * v;
      return [(a * u + b * v + x0) / scale, (c * u + d * v + y0) / scale];
    },
    plate(x, y) {
      const A = a - g * x,
        B = b - h * x,
        C = c - g * y,
        D = d - h * y;
      const det = A * D - B * C;
      return [((x - x0) * D - B * (y - y0)) / det, (A * (y - y0) - (x - x0) * C) / det];
    },
  };
}

// Restore the grille, bumper and original mount just around the retired aftermarket panel.
// The four source points are registered against surrounding unaltered bodywork in each photograph.
async function restoreMount(pixels, capture, inputDir, flipped) {
  let camera = sharp(path.join(inputDir, '..', 'Website', capture.source));
  if (flipped) camera = camera.flop();
  const { data, info } = await camera.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [left, top, right, bottom] = capture.repairBounds;
  const transform = plateProjection(capture.sourceCorners);
  const samples = [];
  const local = [];
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const [sx, sy] = transform.screen((x - left) / (right - left), (y - top) / (bottom - top));
      const ix = Math.floor(sx),
        iy = Math.floor(sy);
      const fractionX = sx - ix,
        fractionY = sy - iy;
      const pixel = (iy * info.width + ix) * 3;
      const rgb = [];
      for (let channel = 0; channel < 3; channel++) {
        const index = pixel + channel;
        const rowTop = data[index] * (1 - fractionX) + data[index + 3] * fractionX;
        const rowBottom =
          data[index + info.width * 3] * (1 - fractionX) + data[index + info.width * 3 + 3] * fractionX;
        rgb.push(rowTop * (1 - fractionY) + rowBottom * fractionY);
      }
      const target = (y * width + x) * 4;
      const edge = Math.min(x - left, right - x, y - top, bottom - y);
      if (edge >= 1 && edge < 9) samples.push(rgb.map((level, c) => pixels[target + c] - level));
      local.push({ target, rgb, edge });
    }
  }
  const offset = [0, 1, 2].map((channel) => {
    const values = samples.map((rgb) => rgb[channel]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
  for (const { target, rgb, edge } of local) {
    const weight = Math.min(1, edge / 10);
    for (let channel = 0; channel < 3; channel++) {
      const corrected = Math.max(0, Math.min(255, rgb[channel] + offset[channel]));
      pixels[target + channel] = Math.round(weight * corrected + (1 - weight) * pixels[target + channel]);
    }
  }
}

function printPlate(pixels, capture, mark) {
  const light = capture.stock === 'light';
  // Cover the anti-aliased pale edge of the old photographic display plate, leaving its black mount visible.
  const corners = capture.plateCorners;
  const projection = plateProjection(corners);
  const bounds = corners.reduce(
    ([l, t, r, b], [x, y]) => [Math.min(l, x), Math.min(t, y), Math.max(r, x), Math.max(b, y)],
    [width, height, 0, 0],
  );
  const [left, top, right, bottom] = [
    Math.floor(bounds[0]) - 2,
    Math.floor(bounds[1]) - 2,
    Math.ceil(bounds[2]) + 2,
    Math.ceil(bounds[3]) + 2,
  ];
  // Clean, unprinted patches at the four corners establish a smooth, photographed lighting field.
  // Using corner patches avoids chrome reflections from the neighbouring grille on the V-Class.
  const stock = [0.1, 0.9].map((v) =>
    [0.07, 0.93].map((u) => {
      const [x, y] = projection.screen(u, v);
      const channels = [[], [], []];
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const index = 4 * ((Math.round(y) + dy) * width + Math.round(x) + dx);
          for (let c = 0; c < 3; c++) channels[c].push(pixels[index + c]);
        }
      }
      return channels.map((values) => {
        const level = values.sort((a, b) => a - b)[24];
        return light ? 9 + level / 19 : Math.min(49, level);
      });
    }),
  );
  const grain = [];
  const [sampleX, sampleY] = projection.screen(0.09, 0.13).map(Math.round);
  for (let y = 0; y < 8; y++) {
    const row = [];
    for (let x = 0; x < 12; x++) {
      const index = ((sampleY + y) * width + sampleX + x) * 4;
      row.push((pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3);
    }
    grain.push(row);
  }
  const grainMedian = grain.flat().sort((a, b) => a - b)[48];
  const logoFraction = 0.77;
  // The logo is printed on the photographed plane and follows both physical plate edges.
  const plateAspect =
    ((Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]) +
      Math.hypot(corners[2][0] - corners[3][0], corners[2][1] - corners[3][1])) /
      (Math.hypot(corners[3][0] - corners[0][0], corners[3][1] - corners[0][1]) +
        Math.hypot(corners[2][0] - corners[1][0], corners[2][1] - corners[1][1]))) *
    1.05;
  const logoHeight = (logoFraction * plateAspect * mark.info.height) / mark.info.width;
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const [u, v] = projection.plate(x + 0.5, y + 0.5);
      const horizontal = Math.min(u, 1 - u) * (right - left);
      const vertical = Math.min(v, 1 - v) * (bottom - top);
      const radius = light ? 4.5 : 2.5;
      const margin = radius - Math.hypot(Math.max(0, radius - horizontal), Math.max(0, radius - vertical));
      const mix = Math.min(1, light ? (margin + 2.4) / 1.6 : margin / 1.5);
      if (mix <= 0) continue;
      const texture = Math.max(-1.8, Math.min(1.8, (grain[y % 8][x % 12] - grainMedian) * 0.38));
      const bevel = light && vertical < 2 ? 2.5 : 0;
      const shade = stock[0][0].map((topLeft, c) => {
        const upper = topLeft + (stock[0][1][c] - topLeft) * u;
        const lower = stock[1][0][c] + (stock[1][1][c] - stock[1][0][c]) * u;
        return upper + (lower - upper) * v + texture + bevel + (light ? 3 * (1 - v) : 0);
      });
      const ink = [0, 0, 0];
      let opacity = 0;
      for (const sampleY of [0.25, 0.75]) {
        for (const sampleX of [0.25, 0.75]) {
          const [pu, pv] = projection.plate(x + sampleX, y + sampleY);
          const lx = Math.floor(((pu - 0.5) / logoFraction + 0.5) * mark.info.width);
          const ly = Math.floor(((pv - 0.5) / logoHeight + 0.5) * mark.info.height);
          if (lx < 0 || ly < 0 || lx >= mark.info.width || ly >= mark.info.height) continue;
          const src = 4 * (ly * mark.info.width + lx);
          // Four subpixel samples of a 90% reflective print on black plate stock.
          const alpha = (mark.data[src + 3] / 255) * (0.9 / 4);
          opacity += alpha;
          for (let channel = 0; channel < 3; channel++) {
            ink[channel] += mark.data[src + channel] * alpha;
          }
        }
      }
      const idx = 4 * (y * width + x);
      for (let channel = 0; channel < 3; channel++) {
        const printed = ink[channel] + shade[channel] * (1 - opacity);
        pixels[idx + channel] = Math.round(printed * mix + pixels[idx + channel] * (1 - mix));
      }
    }
  }
}

function removeDetachedShadow(pixels) {
  // The old detached shadows are neutral-black low-alpha pixels in the bottom strip.
  // Keep cutout anti-aliasing next to the opaque tyres, including their original tread.
  const off = (x, y) => 4 * (y * width + x);
  for (let y = 1210; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = off(x, y),
        alpha = pixels[idx + 3];
      if (!alpha || alpha >= 90 || pixels[idx] || pixels[idx + 1] || pixels[idx + 2]) continue;
      let tyre = false;
      for (const [offsetX, offsetY] of [
        [-2, 0],
        [2, 0],
        [0, -2],
        [0, 2],
      ]) {
        if (pixels[off(x + offsetX, y + offsetY) + 3] >= 150) tyre = true;
      }
      if (!tyre) pixels[idx + 3] = 0;
    }
  }
}

function groundShadow(pixels, slug) {
  const off = (x, y) => 4 * (y * width + x);
  const ranges =
    slug === 'coaster'
      ? [
          [340, 650],
          [820, 1140],
          [1390, 1520],
          [1720, 2000],
        ]
      : [
          [230, 720],
          [900, 1550],
          [1790, 2150],
        ];
  const tyres = ranges.map(([left, right]) => {
    const bottoms = [];
    let peak = 0;
    for (let x = left; x <= right; x++) {
      let y = 1290;
      while (y > 980 && pixels[off(x, y) + 3] < 190) y--;
      bottoms.push([x, y]);
      peak = Math.max(peak, y);
    }
    const contacts = bottoms.filter(([, y]) => y >= peak - 2);
    return {
      x: Math.round(contacts.reduce((sum, p) => sum + p[0], 0) / contacts.length),
      y: peak,
      radius: Math.max(65, Math.min(122, contacts.length * 0.85)),
    };
  });
  const first = tyres[0],
    near = tyres[1],
    last = tyres.at(-1);
  const cx = (first.x + last.x) / 2,
    cy = (first.y + last.y) / 2;
  const slope = (last.y - first.y) / (last.x - first.x);
  const depth = near.y - first.y - slope * (near.x - first.x);
  const rearSupport =
    slug === 'alphard'
      ? '<g transform="translate(' +
        (near.x + last.x) / 2 +
        ' ' +
        ((near.y + last.y) / 2 - 6) +
        ') matrix(1 ' +
        (last.y - near.y) / (last.x - near.x) +
        ' 0 1 0 0)">' +
        '<ellipse rx="' +
        (last.x - near.x) * 0.59 +
        '" ry="34" fill="url(#ambient)"/></g>'
      : '';
  const ellipses = tyres
    .map(
      (p) =>
        '<ellipse cx="' + p.x + '" cy="' + (p.y - 1) + '" rx="' + p.radius + '" ry="12" fill="url(#contact)"/>',
    )
    .join('');
  // A shared ambient footprint plus a soft contact at each visible tyre.
  return Buffer.from(
    '<svg width="2400" height="1440"><defs>' +
      '<radialGradient id="ambient"><stop stop-color="#24252b" stop-opacity=".25"/><stop offset=".65" stop-color="#24252b" stop-opacity=".15"/><stop offset="1" stop-color="#24252b" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="contact"><stop stop-color="#18191d" stop-opacity=".58"/><stop offset=".6" stop-color="#18191d" stop-opacity=".30"/><stop offset="1" stop-color="#18191d" stop-opacity="0"/></radialGradient></defs>' +
      '<g transform="translate(' +
      cx +
      ' ' +
      (cy + depth * 0.25 - 7) +
      ') matrix(1 ' +
      slope +
      ' 0 1 0 0)"><ellipse rx="' +
      (last.x - first.x) * 0.58 +
      '" ry="' +
      Math.max(56, depth * 0.62) +
      '" fill="url(#ambient)"/></g>' +
      rearSupport +
      ellipses +
      '</svg>',
  );
}

async function stageSubject(pixels, slug) {
  const canvas = { width, height, channels: 4 };
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  if (slug === 'gl8') {
    const scale = 0.93;
    const scaledWidth = Math.round(width * scale);
    const scaledHeight = Math.round(height * scale);
    const left = Math.floor((width - scaledWidth) / 2);
    const top = Math.round(1257 * (1 - scale));
    return sharp(pixels, { raw: canvas })
      .resize(scaledWidth, scaledHeight)
      .extend({
        left,
        top,
        right: width - scaledWidth - left,
        bottom: height - scaledHeight - top,
        background: clear,
      })
      .raw()
      .toBuffer();
  }
  if (slug === 'alphard') {
    const rotation = await sharp(pixels, { raw: canvas })
      .rotate(2, { background: clear })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { data, info } = rotation;
    let minX = info.width,
      maxX = 0,
      lowest = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3] < 190) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        lowest = y;
      }
    }
    // Centre the intact car horizontally and place its nearest tyre back on the shared baseline.
    const left = Math.round((minX + maxX - width) / 2);
    const top = lowest - 1257;
    return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .extract({ left, top, width, height })
      .raw()
      .toBuffer();
  }
  return pixels;
}

async function build() {
  const sourceDir = process.argv[2];
  const masterDir = process.argv[3];
  if (!sourceDir) throw new Error('Supply the directory containing the eight *_optimized_retouched.png masters.');
  await fs.mkdir(output, { recursive: true });
  if (masterDir) await fs.mkdir(masterDir, { recursive: true });
  const logo = await sharp(plateLogo, { density: 360 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const manifest = {
    schemaVersion: 1,
    aspectRatio: [5, 3],
    aliases: { EXECUTIVE_MPV_7: 'PREMIUM_MPV_7', MINIBUS_19: 'EXECUTIVE_BUS_19' },
    vehicles: {},
  };
  for (const [key, slug, source] of fleet) {
    const src = path.join(sourceDir, source + '_optimized_retouched.png');
    const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== width || info.height !== height || info.channels !== 4)
      throw new Error('Unexpected source size or colour mode: ' + src);
    const capture = calibration[slug];
    await restoreMount(data, capture, sourceDir, slug === 'coaster');
    printPlate(data, capture, logo);
    removeDetachedShadow(data);
    const staged = await stageSubject(data, slug);
    const shadow = groundShadow(staged, slug);
    const subject = await sharp(staged, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer();
    const master = await sharp(shadow)
      .composite([{ input: subject }])
      .png()
      .toBuffer();
    if (masterDir) await fs.writeFile(path.join(masterDir, slug + '-2400.png'), master);
    const webp = widths.map((w) => ({ src: slug + '-' + w + '.webp', width: w, height: (w * 3) / 5 }));
    const png = { src: slug + '-960.png', width: 960, height: 576 };
    await Promise.all(
      webp.map((v) =>
        sharp(master)
          .resize(v.width)
          .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true })
          .toFile(path.join(output, v.src)),
      ),
    );
    await sharp(master).resize(png.width).png({ compressionLevel: 9 }).toFile(path.join(output, png.src));
    manifest.vehicles[key] = { slug, webp, png };
    console.log(key, slug);
  }
  await fs.writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}
build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
