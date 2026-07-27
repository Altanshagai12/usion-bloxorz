'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Core = require('../game-core.js');
const Records = require('../records.js');
const { loadLevels } = require('../level-source.js');
const { solve } = require('../scripts/solve-levels.js');

const levels = Core.parsePack(loadLevels());

test('the pack carries the original 33 stages with unique codes', () => {
  assert.equal(levels.length, Records.STAGE_COUNT);
  assert.equal(new Set(levels.map((level) => level.code)).size, Records.STAGE_COUNT);
  assert.equal(levels[0].code, '780464');
  assert.equal(levels.at(-1).code, '614955');
  for (const level of levels) assert.match(level.code, /^\d{6}$/);
});

test('every stage starts on solid ground with exactly one goal', () => {
  for (const level of levels) {
    const start = Core.createState(level);
    assert.ok(Core.isSolid(level, start.bridgeMask, level.spawn.x, level.spawn.y), `stage ${level.stage} spawn`);
    const goals = level.tiles.join('').split('').filter((tile) => tile === Core.GOAL);
    assert.equal(goals.length, 1, `stage ${level.stage} goals`);
  }
});

test('switch and teleport targets stay inside the stage', () => {
  for (const level of levels) {
    for (const actions of Object.values(level.triggers)) {
      for (const action of actions) {
        assert.ok(
          Core.isBridgeTile(Core.tileAt(level, action.x, action.y)),
          `stage ${level.stage} switch target ${action.x},${action.y}`,
        );
      }
    }
    for (const destinations of Object.values(level.teleports)) {
      assert.equal(destinations.length, 2);
      for (const cell of destinations) {
        assert.notEqual(Core.tileAt(level, cell.x, cell.y), Core.VOID, `stage ${level.stage} teleport target`);
      }
    }
  }
});

test('drawing bounds cover only the used part of the grid', () => {
  for (const level of levels) {
    const { minX, minY, maxX, maxY } = level.bounds;
    assert.ok(minX <= maxX && minY <= maxY);
    assert.ok(minX >= 0 && maxX < Core.WIDTH && minY >= 0 && maxY < Core.HEIGHT);
    for (let y = 0; y < Core.HEIGHT; y += 1) {
      for (let x = 0; x < Core.WIDTH; x += 1) {
        if (Core.tileAt(level, x, y) === Core.VOID) continue;
        assert.ok(x >= minX && x <= maxX && y >= minY && y <= maxY);
      }
    }
  }
});

test('stage 1 is the canonical seven move opener', () => {
  const result = solve(levels[0]);
  assert.equal(result.solved, true);
  assert.equal(result.path.length, 7);
});

test('the stages that introduce a mechanic stay solvable', () => {
  for (const stage of [2, 4, 5, 8, 16]) {
    const result = solve(levels[stage - 1]);
    assert.equal(result.solved, true, `stage ${stage}`);
  }
});

test('stage codes resolve back to their stage', () => {
  assert.equal(Core.stageByCode(levels, '000241'), 15);
  assert.equal(Core.stageByCode(levels, 241), 15);
  assert.equal(Core.stageByCode(levels, '999999'), -1);
});
