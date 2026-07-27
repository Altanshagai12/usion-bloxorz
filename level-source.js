'use strict';

// Node-side access to the canonical stage data. The browser fetches the same
// file at runtime, so `levels/levels.json` stays the single source of truth.
const fs = require('node:fs');
const path = require('node:path');

const FILE = path.join(__dirname, 'levels', 'levels.json');

function loadLevels() {
  return JSON.parse(fs.readFileSync(FILE, 'utf8'));
}

module.exports = { FILE, loadLevels };
