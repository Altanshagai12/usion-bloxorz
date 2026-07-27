'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const { SIZE, renderIcon } = require('../scripts/build-icon.js');

function decode(png) {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks = [];
  let offset = 8;
  const parts = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    chunks.push(type);
    if (type === 'IDAT') parts.push(png.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = SIZE * 3 + 1;
  return {
    chunks,
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    depth: png[24],
    colorType: png[25],
    pixel: (x, y) => [...raw.subarray(y * stride + 1 + x * 3, y * stride + 4 + x * 3)],
  };
}

test('the icon is a valid 512px truecolour PNG', () => {
  const image = decode(renderIcon());
  assert.deepEqual(image.chunks, ['IHDR', 'IDAT', 'IEND']);
  assert.equal(image.width, SIZE);
  assert.equal(image.height, SIZE);
  assert.equal(image.depth, 8);
  assert.equal(image.colorType, 2);
});

test('the artwork lands where cover.svg puts it', () => {
  const image = decode(renderIcon());
  assert.deepEqual(image.pixel(5, 5), [246, 239, 225]);
  assert.deepEqual(image.pixel(256, 175), [232, 180, 90]);
  assert.deepEqual(image.pixel(230, 230), [150, 104, 42]);
  assert.deepEqual(image.pixel(336, 250), [38, 36, 42]);
});

test('the committed icon.png matches the builder', () => {
  const file = path.join(__dirname, '..', 'icon.png');
  assert.ok(fs.existsSync(file), 'run npm run icon:build');
  assert.deepEqual(fs.readFileSync(file), renderIcon());
});
