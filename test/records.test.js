'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Records = require('../records.js');

test('normalize drops anything that is not a real clear', () => {
  const records = Records.normalize({
    stages: { 1: { bestMs: 1200, bestMoves: 7 }, 2: { bestMs: 0 }, 99: { bestMs: 10 }, x: 5 },
  });
  assert.deepEqual(records.stages, { 1: { bestMs: 1200, bestMoves: 7, firstClearedAt: 0 } });
  assert.deepEqual(Records.normalize(null), Records.empty());
});

test('update permanently keeps the first successful run', () => {
  const first = Records.update(Records.empty(), 3, 9000, 40);
  assert.equal(first.isFirstClear, true);
  assert.equal(first.current.bestMs, 9000);
  assert.equal(first.current.bestMoves, 40);
  assert.ok(first.current.firstClearedAt > 0);

  const slower = Records.update(first.records, 3, 12000, 38);
  assert.equal(slower.isFirstClear, false);
  assert.equal(slower.current.bestMs, 9000);
  assert.equal(slower.current.bestMoves, 40);
  assert.equal(slower.isNewBest, false);

  const faster = Records.update(slower.records, 3, 1000, 7);
  assert.equal(faster.isNewBest, false);
  assert.equal(faster.current.bestMs, 9000);
  assert.equal(faster.current.bestMoves, 40);
});

test('merge takes the chronologically first clear across cloud and device', () => {
  const cloud = { version: 2, stages: { 1: { bestMs: 5000, bestMoves: 12, firstClearedAt: 100 } } };
  const device = { version: 2, stages: { 1: { bestMs: 4000, bestMoves: 20, firstClearedAt: 200 } } };
  const merged = Records.merge(cloud, device);
  assert.deepEqual(merged.stages['1'], { bestMs: 5000, bestMoves: 12, firstClearedAt: 100 });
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

test('every first clear advances metadata without changing the displayed level', () => {
  const score = Records.progressScore([1, 5], 5);
  assert.ok(score > 6 && score < 6.005);
  assert.equal(Math.round(score * 100) / 100, 6);
  assert.ok(Records.progressScore([1, 5, 2], 5) > score);
  assert.ok(Records.progressScore([1, 2], 20) > Records.progressScore([1], 20));
});

test('leaderboard metadata ranks a selected stage by first-clear time', () => {
  const entries = [
    { name: 'Slow', metadata: { stageFirstMs: [9000] } },
    { name: 'Not cleared', metadata: { stageFirstMs: [null] } },
    { name: 'Fast', metadata: { stageFirstMs: [4000] } },
  ];
  assert.deepEqual(
    Records.stageEntries(entries, 1).map((entry) => [entry.name, entry.milliseconds, entry.stageRank]),
    [['Fast', 4000, 1], ['Slow', 9000, 2]],
  );
});

test('unfinished attempts keep the longest elapsed checkpoint until cleared', () => {
  let attempts = Records.saveAttempt(Records.emptyAttempts(), 4, 1200, 10);
  attempts = Records.saveAttempt(attempts, 4, 900, 20);
  assert.equal(attempts.stages['4'].elapsedMs, 1200);

  const remote = Records.saveAttempt(Records.emptyAttempts(), 4, 1800, 30);
  assert.equal(Records.mergeAttempts(attempts, remote).stages['4'].elapsedMs, 1800);
  assert.equal(Records.clearAttempt(remote, 4).stages['4'], undefined);
});

test('durations render as mm:ss.mmm', () => {
  assert.equal(Records.formatDuration(0), '00:00.000');
  assert.equal(Records.formatDuration(65432), '01:05.432');
  assert.equal(Records.formatDuration(-5), '00:00.000');
});
