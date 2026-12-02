'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('the page loads the production Usion SDK and every game module', () => {
  assert.match(html, /https:\/\/usions\.com\/usion-sdk\.js/);
  for (const file of ['game-core.js', 'records.js', 'layout.js', 'render.js', 'audio.js', 'app.js']) {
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

test('the block is driven by swipes, not by an on-screen pad', () => {
  assert.equal(html.includes('data-move'), false, 'the direction pad should be gone');
  assert.match(app, /directionFromVector/);
  assert.match(app, /pointerdown/);
});

test('the swap control sits where the pad used to and starts hidden', () => {
  assert.match(html, /id="swapButton"[^>]*class="round-control swap-control"[^>]*hidden/);
  assert.match(css, /\.swap-control\s*{[^}]*position:\s*absolute/);
  assert.match(css, /\.swap-control\s*{[^}]*left:/);
  assert.match(css, /\.swap-control\s*{[^}]*bottom:/);
});

test('the metal HUD exposes a persistent sound control', () => {
  assert.match(html, /id="soundButton"[^>]*aria-pressed="true"/);
  assert.match(app, /BloxorzAudio/);
  assert.match(app, /sound\.play\('roll'/);
  assert.match(app, /sound\.play\('impact'/);
  assert.match(app, /sound\.play\('fall'/);
  assert.match(app, /sound\.play\('win'/);
  assert.match(app, /sound\.play\('portal'/);
  assert.match(css, /\.brand-lockup/);
  assert.match(css, /--metal:/);
  assert.match(css, /body::after/);
  assert.match(css, /radial-gradient/);
  assert.match(fs.readFileSync(path.join(root, 'render.js'), 'utf8'), /drawPlatformAura/);
  assert.match(fs.readFileSync(path.join(root, 'render.js'), 'utf8'), /drawGoalPortal/);
  assert.ok(fs.existsSync(path.join(root, 'assets', 'galaxy-background-v1.png')));
  assert.match(css, /galaxy-background-v1\.png/);
  assert.match(css, /@keyframes board-float/);
  assert.match(css, /animation:\s*board-float 6\.4s/);
  assert.match(css, /@keyframes aura-breathe/);
  assert.match(css, /prefers-reduced-motion/);
});

test('tile grid uses a dedicated lighter stroke instead of the heavy outer edge', () => {
  const render = fs.readFileSync(path.join(root, 'render.js'), 'utf8');
  assert.match(render, /grid: 'rgba\(/);
  assert.match(render, /context\.strokeStyle = palette\.grid;/);
  assert.match(render, /view\.halfWidth \* 0\.038/);
});

// Regression: .round-control sets display:grid, which outranks the UA rule for
// [hidden], so the swap button stayed on screen on stages with no teleport.
test('hidden elements are hidden even when a class sets display', () => {
  assert.match(css, /\[hidden\]\s*{\s*display:\s*none\s*!important;?\s*}/);
});

test('the app follows the host contract', () => {
  assert.match(app, /window\.Usion\.init\(/);
  assert.match(app, /sdk\?\.getLanguage\?\.\(\)/);
  assert.match(app, /sdk\?\.getTheme\?\.\(\)/);
  assert.match(app, /sdk\?\.storage\?\.set/);
  assert.match(app, /sdk\?\.cloud\?\.set/);
  assert.match(app, /sdk\?\.leaderboard\?\.submit/);
  assert.match(app, /Records\.progressScore/);
  assert.match(app, /Records\.stageEntries/);
  assert.match(app, /limit:\s*200/);
  assert.match(app, /ATTEMPTS_KEY/);
  assert.match(app, /pagehide/);
  // The stage pack is fetched, never inlined, so levels/levels.json stays canonical.
  assert.match(app, /fetch\(LEVELS_URL/);
});

test('the solved modal labels the leaderboard for the current level time', () => {
  assert.match(html, /id="winBoardTitle"/);
  assert.match(html, /id="winBoardList"/);
  assert.match(app, /t\.levelTime\(level\.stage\)/);
  assert.match(app, /Records\.formatDuration\(entry\.milliseconds\)/);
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
