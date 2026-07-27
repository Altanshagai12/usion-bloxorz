'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Records = require('../records.js');

test('normalize drops anything that is not a real clear', () => {
  const records = Records.normalize({
    stages: { 1: { bestMs: 1200, bestMoves: 7 }, 2: { bestMs: 0 }, 99: { bestMs: 10 }, x: 5 },
  });
  assert.deepEqual(records.stages, { 1: { bestMs: 1200, bestMoves: 7 } });
  assert.deepEqual(Records.normalize(null), Records.empty());
});

test('update keeps the fastest run and the shortest route', () => {
  const first = Records.update(Records.empty(), 3, 9000, 40);
  assert.equal(first.isFirstClear, true);
  assert.deepEqual(first.current, { bestMs: 9000, bestMoves: 40 });

  const slower = Records.update(first.records, 3, 12000, 38);
  assert.equal(slower.isFirstClear, false);
  assert.deepEqual(slower.current, { bestMs: 9000, bestMoves: 38 });
  assert.equal(slower.isNewBest, true);

  const worse = Records.update(slower.records, 3, 15000, 60);
  assert.equal(worse.isNewBest, false);
  assert.deepEqual(worse.current, { bestMs: 9000, bestMoves: 38 });
});

test('merge takes the best of the cloud copy and the device copy', () => {
  const cloud = Records.update(Records.empty(), 1, 5000, 12).records;
  const device = Records.update(Records.empty(), 1, 4000, 20).records;
  const merged = Records.merge(cloud, device);
  assert.deepEqual(merged.stages['1'], { bestMs: 4000, bestMoves: 12 });
});

test('summary reports campaign progress', () => {
  let records = Records.empty();
  records = Records.update(records, 1, 1000, 7).records;
  records = Records.update(records, 2, 2000, 17).records;
  const summary = Records.summary(records);
  assert.equal(summary.cleared, 2);
  assert.equal(summary.complete, false);
  assert.equal(summary.totalBestMs, 3000);
  assert.equal(summary.totalMoves, 24);
  assert.equal(summary.stageBestMs[0], 1000);
  assert.equal(summary.stageBestMs[32], null);
});

test('the leaderboard score is how deep the player has reached', () => {
  assert.equal(Records.progressStage([], 1), 1);
  assert.equal(Records.progressStage([1, 2, 3], 2), 4);
  assert.equal(Records.progressStage([1], 9), 9);
  assert.equal(Records.progressStage(Array.from({ length: 33 }, (_, i) => i + 1), 33), 33);
});

test('durations render as mm:ss.mmm', () => {
  assert.equal(Records.formatDuration(0), '00:00.000');
  assert.equal(Records.formatDuration(65432), '01:05.432');
  assert.equal(Records.formatDuration(-5), '00:00.000');
});
