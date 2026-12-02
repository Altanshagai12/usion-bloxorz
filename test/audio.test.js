'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Audio = require('../audio.js');

test('audio engine is safe without a browser AudioContext', () => {
  const sound = Audio.create();
  assert.equal(typeof sound.play, 'function');
  assert.equal(typeof sound.unlock, 'function');
  assert.doesNotThrow(() => sound.play('roll'));
});

test('audio preference can be toggled and queried', () => {
  const sound = Audio.create({ enabled: true });
  assert.equal(sound.isEnabled(), true);
  assert.equal(sound.toggle(), false);
  assert.equal(sound.isEnabled(), false);
  assert.equal(sound.setEnabled(true), true);
});
