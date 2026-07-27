'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Core = require('../game-core.js');

function level(rows, spawn, extra = {}) {
  const tiles = Array.from({ length: Core.HEIGHT }, (_, y) => (rows[y] || '').padEnd(Core.WIDTH, ' '));
  return Core.parseLevel({ id: 'test', code: 123456, tiles, spawn, ...extra });
}

function play(current, state, moves) {
  let result = { state, events: {} };
  for (const direction of moves) {
    result = Core.move(current, result.state, direction);
  }
  return result;
}

test('a standing block tips onto two cells and back up', () => {
  const stage = level(['bbbbbbbbbb'], [0, 0]);
  let state = Core.createState(stage);
  assert.deepEqual(state.block, { x: 0, y: 0, orient: 'up' });

  state = Core.move(stage, state, 'right').state;
  assert.deepEqual(state.block, { x: 1, y: 0, orient: 'x' });
  assert.deepEqual(Core.cells(state), [{ x: 1, y: 0 }, { x: 2, y: 0 }]);

  state = Core.move(stage, state, 'right').state;
  assert.deepEqual(state.block, { x: 3, y: 0, orient: 'up' });
  assert.equal(state.moves, 2);
});

test('rolling past the edge loses the block', () => {
  const stage = level(['bbbbbbbbbb'], [0, 0]);
  const result = Core.move(stage, Core.createState(stage), 'up');
  assert.equal(result.state.status, 'fallen');
  assert.equal(result.events.fell.reason, 'void');
});

test('the goal only swallows a block standing on end', () => {
  const stage = level(['bbeb'], [0, 0]);
  const lying = Core.move(stage, Core.createState(stage), 'right');
  assert.equal(lying.state.status, 'playing');

  const standing = level(['bbbe'], [0, 0]);
  const won = play(standing, Core.createState(standing), ['right', 'right']);
  assert.equal(won.state.status, 'won');
  assert.equal(won.events.won, true);
});

test('fragile tiles hold a lying block and break under a standing one', () => {
  const stage = level(['bbffbbb'], [0, 0]);
  const lying = Core.move(stage, Core.createState(stage), 'right');
  assert.equal(lying.state.status, 'playing');

  const broken = play(stage, Core.createState(stage), ['right', 'right']);
  assert.equal(broken.state.status, 'fallen');
  assert.equal(broken.events.fell.reason, 'fragile');
  assert.deepEqual(broken.events.shattered, { x: 3, y: 0 });
});

test('soft switches answer to any part of the block', () => {
  const stage = level(['bsbbl bbb'], [0, 0], { switches: { 10: [[4, 0, 'onoff']] } });
  const state = Core.createState(stage);
  assert.equal(Core.isSolid(stage, state.bridgeMask, 4, 0), false);

  const result = Core.move(stage, state, 'right');
  assert.equal(Core.isSolid(stage, result.state.bridgeMask, 4, 0), true);
  assert.deepEqual(result.events.bridges, [{ x: 4, y: 0, open: true }]);
});

test('heavy switches need the whole block standing on end', () => {
  const stage = level(['bhbbbbl'], [4, 0], { switches: { 10: [[6, 0, 'on']] } });
  const lying = Core.move(stage, Core.createState(stage), 'left');
  assert.equal(Core.isSolid(stage, lying.state.bridgeMask, 6, 0), false);

  const standing = Core.move(stage, lying.state, 'left');
  assert.deepEqual(standing.state.block, { x: 1, y: 0, orient: 'up' });
  assert.equal(Core.isSolid(stage, standing.state.bridgeMask, 6, 0), true);
});

test('a switch that closes the bridge under the block drops it', () => {
  const stage = level(['bbbbsk'], [0, 0], { switches: { 40: [[5, 0, 'off']] } });
  const dropped = play(stage, Core.createState(stage), ['right', 'right', 'right']);
  assert.equal(dropped.state.status, 'fallen');
  assert.equal(dropped.events.fell.reason, 'bridge');
});

test('a teleport splits the block and the cubes rejoin side by side', () => {
  const stage = level(['bvbbbbbbbb'], [4, 0], { splits: { 10: [5, 0, 8, 0] } });
  const split = play(stage, Core.createState(stage), ['left', 'left']);
  assert.equal(split.state.block, null);
  assert.deepEqual(split.state.cubes, [{ x: 5, y: 0 }, { x: 8, y: 0 }]);
  assert.equal(split.state.active, 0);

  const swapped = Core.move(stage, split.state, 'swap');
  assert.equal(swapped.state.active, 1);

  const merged = play(stage, split.state, ['right', 'right']);
  assert.equal(merged.events.merged, true);
  assert.deepEqual(merged.state.block, { x: 7, y: 0, orient: 'x' });
  assert.equal(merged.state.cubes, null);
});

test('a single cube is swallowed by the goal and never wins', () => {
  const stage = level(['bvbbbebbbb'], [4, 0], { splits: { 10: [4, 0, 8, 0] } });
  const split = play(stage, Core.createState(stage), ['left', 'left']);
  assert.deepEqual(split.state.cubes, [{ x: 4, y: 0 }, { x: 8, y: 0 }]);

  const lost = Core.move(stage, split.state, 'right');
  assert.equal(lost.state.status, 'fallen');
  assert.equal(lost.events.fell.reason, 'hole');
});

test('cubes press soft switches but are too light for heavy ones', () => {
  const options = { splits: { 10: [3, 0, 8, 0] }, switches: { 50: [[9, 0, 'on']] } };
  const soft = level(['bvbbbsbbbl'], [4, 0], options);
  const softPressed = play(soft, Core.createState(soft), ['left', 'left', 'right', 'right']);
  assert.deepEqual(softPressed.state.cubes[0], { x: 5, y: 0 });
  assert.equal(Core.isSolid(soft, softPressed.state.bridgeMask, 9, 0), true);

  const heavy = level(['bvbbbhbbbl'], [4, 0], options);
  const heavyPressed = play(heavy, Core.createState(heavy), ['left', 'left', 'right', 'right']);
  assert.equal(Core.isSolid(heavy, heavyPressed.state.bridgeMask, 9, 0), false);
});

test('finished stages ignore further input', () => {
  const stage = level(['bbbe'], [0, 0]);
  const won = play(stage, Core.createState(stage), ['right', 'right']);
  const after = Core.move(stage, won.state, 'left');
  assert.equal(after.moved, false);
  assert.equal(after.state, won.state);
});

test('serialize separates pose, active cube and bridge state', () => {
  const stage = level(['bsbbl bbb'], [0, 0], { switches: { 10: [[4, 0, 'onoff']] } });
  const start = Core.createState(stage);
  const rolled = Core.move(stage, start, 'right').state;
  assert.notEqual(Core.serialize(start), Core.serialize(rolled));

  const split = { block: null, cubes: [{ x: 1, y: 1 }, { x: 5, y: 5 }], active: 0, bridgeMask: 0, moves: 0, status: 'playing' };
  const other = { ...split, active: 1 };
  assert.notEqual(Core.serialize(split), Core.serialize(other));
});
