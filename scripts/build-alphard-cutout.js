const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const sharp = require('sharp');

const capture = require('./fleet-photo-calibration.json').alphard;
const sourceWidth = 2184;
const sourceHeight = 1016;
const wheelContacts = [[477, 772], [960, 796], [1423, 727]];
const crop = { left: 275, top: 117, width: 1325, height: 704 };

function brightness(pixels, offset) {
  return (pixels[offset] + 2 * pixels[offset + 1] + pixels[offset + 2]) / 4;
}

// Sample the original turntable row by row. The unshadowed floor on both sides
// supplies its colour and brightness, so only the photographed light loss remains.
async function studioShadow(pixels, mask) {
  const raw = { width: crop.width, height: crop.height, channels: 4 };
  const ambientShadow = Buffer.alloc(crop.width * crop.height * 4);
  const contactShadow = Buffer.alloc(ambientShadow.length);
  for (let y = 665; y < crop.top + crop.height; y++) {
    const row = y * sourceWidth;
    const leftFloor = brightness(pixels, (row + 280) * 4);
    const rightFloor = brightness(pixels, (row + 1600) * 4);
    for (let x = 337; x < 1560; x++) {
      const index = row + x;
      const floor = leftFloor + (rightFloor - leftFloor) * (x - 280) / 1320;
      const density = mask[index] === 255 ? 1 : Math.max(0, 1 - brightness(pixels, 4 * index) / floor);
      const nearGround = x < 960
        ? 772 + (796 - 772) * (x - 477) / (960 - 477)
        : 796 + (727 - 796) * (x - 960) / (1423 - 960);
      const distanceBehindTyre = Math.max(0, y - nearGround);
      const falloff = Math.exp(-Math.pow(distanceBehindTyre / 16, 2));
      const ends = Math.max(0, Math.min(1, (x - 337) / 90, (1560 - x) / 90));
      const contact = Math.max(...wheelContacts.map(([cx, cy]) =>
        Math.exp(-Math.pow((x - cx) / 41, 2) - Math.pow((y - cy - 1) / 4.8, 2))));
      const underChassis = Math.exp(-Math.pow((x - 955) / 450, 2) - Math.pow((y - nearGround + 19) / 46, 2));
      const ambient = density * falloff * ends * (0.135 + 0.19 * underChassis);
      const out = 4 * ((y - crop.top) * crop.width + x - crop.left);
      ambientShadow[out] = 32;
      ambientShadow[out + 1] = ambientShadow[out + 2] = 33;
      ambientShadow[out + 3] = Math.round(255 * ambient);
      contactShadow[out] = contactShadow[out + 1] = contactShadow[out + 2] = 23;
      contactShadow[out + 3] = Math.round(255 * contact * 0.66);
    }
  }
  const contactLayer = await sharp(contactShadow, {raw}).blur(0.7).png().toBuffer();
  return sharp(ambientShadow, {raw}).blur(6).composite([{input: contactLayer}]).png().toBuffer();
}

async function buildAlphard(sourceDir, masterDir, logo, printPlate) {
  const input = path.resolve(sourceDir, '..', capture.source);
  const original = await fs.readFile(input);
  if (createHash('sha256').update(original).digest('hex') !== capture.sha256) {
    throw new Error('The Alphard contour requires the approved original file: ' + input);
  }
  const pixels = await sharp(original).ensureAlpha().raw().toBuffer();
  const mask = await sharp(path.join(__dirname, 'fleet-masks/alphard-autohome.svg'))
    .ensureAlpha().extractChannel('alpha').raw().toBuffer();
  const shadow = await studioShadow(pixels, mask);
  printPlate(pixels, capture, logo, sourceWidth);
  for (let i = 0; i < mask.length; i++) {
    pixels[i * 4 + 3] = mask[i];
    // The original edge pixels are already blended with the blue display floor.
    // Remove the residual tint from partially covered pixels on neutral bodywork.
    if (mask[i] > 0 && mask[i] < 255) {
      const index = i * 4;
      const spill = Math.min(15, Math.max(0, pixels[index + 2] - pixels[index] - 3));
      pixels[index] += Math.round(spill * 0.36);
      pixels[index + 2] -= Math.round(spill * 0.57);
    }
  }
  const rgba = { width: sourceWidth, height: sourceHeight, channels: 4 };
  if (masterDir) {
    await sharp(pixels, { raw: rgba }).extract({ left: 303, top: 136, width: 1270, height: 664 })
      .png({ compressionLevel: 9 }).toFile(path.join(masterDir, 'alphard-cutout.png'));
  }
  const body = await sharp(pixels, { raw: rgba }).extract(crop).png().toBuffer();
  const scene = await sharp(shadow).composite([{input: body}]).png().toBuffer();
  // Centre the factory body without changing its photographed angle. The
  // closest tyre meets the shared 1257px baseline on the 2400px stage.
  const studio = await sharp(scene).resize(2016).png().toBuffer();
  return sharp({ create: { width: 2400, height: 1440, channels: 4, background: '#00000000' } })
    .composite([{input: studio, left: 192, top: 224}]).png().toBuffer();
}
module.exports = buildAlphard;
