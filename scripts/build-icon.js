'use strict';

// Renders the service icon as a PNG. React Native's <Image> cannot read SVG,
// so the registry entry needs a raster copy of cover.svg. No dependencies:
// polygons are scanline filled at 2x and boxed down for smooth edges.

const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');

const SIZE = 512;
const SCALE = 2;
const W = SIZE * SCALE;

const SKY = [[246, 239, 225], [222, 211, 189]];
const SHAPES = [
  { points: [[376, 250], [256, 310], [256, 330], [376, 270]], color: [169, 164, 149] },
  { points: [[136, 250], [256, 310], [256, 330], [136, 270]], color: [142, 138, 124] },
  { points: [[256, 190], [376, 250], [256, 310], [136, 250]], color: [210, 206, 194] },
  { points: [[336, 238], [360, 250], [336, 262], [312, 250]], color: [38, 36, 42] },
  { points: [[296, 182], [256, 202], [256, 270], [296, 250]], color: [192, 140, 52] },
  { points: [[216, 182], [256, 202], [256, 270], [216, 250]], color: [150, 104, 42] },
  { points: [[256, 162], [296, 182], [256, 202], [216, 182]], color: [232, 180, 90] },
];

function paintBackground(pixels) {
  for (let y = 0; y < W; y += 1) {
    const t = y / (W - 1);
    const row = SKY[0].map((channel, index) => Math.round(channel + (SKY[1][index] - channel) * t));
    for (let x = 0; x < W; x += 1) {
      const offset = (y * W + x) * 3;
      pixels[offset] = row[0];
      pixels[offset + 1] = row[1];
      pixels[offset + 2] = row[2];
    }
  }
}

function fillPolygon(pixels, points, color) {
  const scaled = points.map(([x, y]) => [x * SCALE, y * SCALE]);
  const ys = scaled.map((point) => point[1]);
  const top = Math.max(0, Math.floor(Math.min(...ys)));
  const bottom = Math.min(W - 1, Math.ceil(Math.max(...ys)));
  for (let y = top; y <= bottom; y += 1) {
    const scan = y + 0.5;
    const crossings = [];
    for (let index = 0; index < scaled.length; index += 1) {
      const [x1, y1] = scaled[index];
      const [x2, y2] = scaled[(index + 1) % scaled.length];
      if ((y1 <= scan && y2 > scan) || (y2 <= scan && y1 > scan)) {
        crossings.push(x1 + ((scan - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    crossings.sort((a, b) => a - b);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const from = Math.max(0, Math.ceil(crossings[pair] - 0.5));
      const to = Math.min(W - 1, Math.floor(crossings[pair + 1] - 0.5));
      for (let x = from; x <= to; x += 1) {
        const offset = (y * W + x) * 3;
        pixels[offset] = color[0];
        pixels[offset + 1] = color[1];
        pixels[offset + 2] = color[2];
      }
    }
  }
}

function downsample(pixels) {
  const out = Buffer.alloc(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        let sum = 0;
        for (let dy = 0; dy < SCALE; dy += 1) {
          for (let dx = 0; dx < SCALE; dx += 1) {
            sum += pixels[((y * SCALE + dy) * W + x * SCALE + dx) * 3 + channel];
          }
        }
        out[(y * SIZE + x) * 3 + channel] = Math.round(sum / (SCALE * SCALE));
      }
    }
  }
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  const raw = Buffer.alloc(SIZE * (SIZE * 3 + 1));
  for (let y = 0; y < SIZE; y += 1) {
    raw[y * (SIZE * 3 + 1)] = 0; // filter: none
    rgb.copy(raw, y * (SIZE * 3 + 1) + 1, y * SIZE * 3, (y + 1) * SIZE * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon() {
  const pixels = Buffer.alloc(W * W * 3);
  paintBackground(pixels);
  for (const shape of SHAPES) fillPolygon(pixels, shape.points, shape.color);
  return encodePng(downsample(pixels));
}

if (require.main === module) {
  const file = path.join(__dirname, '..', 'icon.png');
  fs.writeFileSync(file, renderIcon());
  console.log(`Wrote ${path.basename(file)} (${SIZE}x${SIZE}, ${fs.statSync(file).size} bytes)`);
}

module.exports = { SIZE, renderIcon };
