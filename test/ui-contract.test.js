'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('the page loads the production Usion SDK and every game module', () => {
  assert.match(html, /https:\/\/usions\.com\/usion-sdk\.js/);
  for (const file of ['game-core.js', 'records.js', 'layout.js', 'render.js', 'app.js']) {
    assert.match(html, new RegExp(`src="${file.replace('.', '\\.')}\\?v=`), file);
  }
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /maximum-scale=1/);
});

test('every element the app reaches for exists in the page', () => {
  const ids = new Set([...app.matchAll(/getElementById\('([^']+)'\)/g)].map((match) => match[1]));
  assert.ok(ids.size > 10);
  for (const id of ids) {
    assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  }
});

test('the pad drives the four grid directions', () => {
  const moves = [...html.matchAll(/data-move="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual([...moves].sort(), ['down', 'left', 'right', 'up']);
});

test('the app follows the host contract', () => {
  assert.match(app, /window\.Usion\.init\(/);
  assert.match(app, /sdk\?\.getLanguage\?\.\(\)/);
  assert.match(app, /sdk\?\.getTheme\?\.\(\)/);
  assert.match(app, /sdk\?\.storage\?\.set/);
  assert.match(app, /sdk\?\.cloud\?\.set/);
  assert.match(app, /sdk\?\.leaderboard\?\.submit/);
  // The stage pack is fetched, never inlined, so levels/levels.json stays canonical.
  assert.match(app, /fetch\(LEVELS_URL/);
});

test('both languages carry the same copy keys', () => {
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const english = source.slice(source.indexOf('en: {'), source.indexOf('mn: {'));
  const mongolian = source.slice(source.indexOf('mn: {'), source.indexOf('const canvas'));
  const keys = (block) => [...block.matchAll(/^\s{6}(\w+):/gm)].map((match) => match[1]).sort();
  assert.deepEqual(keys(english), keys(mongolian));

  const hintKeys = (block) => [...block.matchAll(/^\s{8}(\w+):/gm)].map((match) => match[1]).sort();
  assert.deepEqual(hintKeys(english), hintKeys(mongolian));
});

test('translated strings cover every data-i18n hook', () => {
  const hooks = new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((match) => match[1]));
  for (const hook of hooks) {
    assert.match(app, new RegExp(`\\b${hook}:`), `missing copy for ${hook}`);
  }
});
