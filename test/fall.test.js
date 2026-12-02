'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Core = require('../game-core.js');
const Render = require('../render.js');

function level(rows, spawn, extra = {}) {
  const tiles = Array.from({ length: Core.HEIGHT }, (_, y) => (rows[y] || '').padEnd(Core.WIDTH, ' '));
  return Core.parseLevel({ id: 'test', code: 123456, tiles, spawn, ...extra });
}

function planFor(stage, moves) {
  let result = { state: Core.createState(stage), from: null, direction: null };
  for (const direction of moves) {
    const next = Core.move(stage, result.state, direction);
    result = { state: next.state, from: next.from, direction, events: next.events };
  }
  return {
    plan: Render.fallPlan(stage, result.state, result.from, result.direction, result.events.fell?.reason),
    result,
  };
}

test('a block that rolls off the edge keeps turning over the edge it left', () => {
  const stage = level(['bbb'], [0, 0]);
  const { plan, result } = planFor(stage, ['right', 'right']);
  assert.equal(result.state.status, 'fallen');
  assert.equal(result.events.fell.reason, 'void');
  assert.equal(plan.mode, 'tip');
  assert.equal(plan.axis, 'y');
  assert.equal(plan.sign, 1);
  // Standing on (2,0) then rolling right: the last ground edge is x = 3.
  assert.equal(plan.pivot.x, 3);
});

test('a block hanging half off tips over the ground that still holds it', () => {
  // Standing on (3,0), rolling right lies across (4,0) and the void at (5,0).
  const stage = level(['bbbbb'], [0, 0]);
  const { plan, result } = planFor(stage, ['right', 'right', 'right']);
  assert.equal(result.events.fell.reason, 'void');
  assert.deepEqual(Core.cells(result.state), [{ x: 4, y: 0 }, { x: 5, y: 0 }]);
  assert.equal(plan.mode, 'tip');
  assert.equal(plan.pivot.x, 5, 'pivots on the far edge of the last solid cell');
});

test('a shattered tile drops the block flat instead of tipping it', () => {
  const stage = level(['bbff'], [0, 0]);
  const { plan, result } = planFor(stage, ['right', 'right']);
  assert.equal(result.events.fell.reason, 'fragile');
  assert.deepEqual(result.events.shattered, { x: 3, y: 0 });
  assert.equal(plan.mode, 'drop');
});

test('a bridge closing under the block also drops it flat', () => {
  const stage = level(['bbbbsk'], [0, 0], { switches: { 40: [[5, 0, 'off']] } });
  const { plan, result } = planFor(stage, ['right', 'right', 'right']);
  assert.equal(result.events.fell.reason, 'bridge');
  assert.equal(plan.mode, 'drop');
});

test('the fall accelerates and turns past the edge', () => {
  const plan = { mode: 'tip', pivot: { x: 1, y: 0, z: 0 }, axis: 'y', sign: 1 };
  const corner = { x: 0.5, y: 0.5, z: 1 };
  const heights = [0, 0.25, 0.5, 0.75, 1].map((t) => Render.fallTransform(plan, t).apply(corner).z);
  for (let index = 1; index < heights.length; index += 1) {
    assert.ok(heights[index] < heights[index - 1], `frame ${index} must keep going down`);
  }
  const early = heights[1] - heights[0];
  const late = heights[4] - heights[3];
  assert.ok(late < early * 2, 'gravity should speed the block up, not slow it down');

  const upright = Render.fallTransform(plan, 0).normal([0, 0, 1]);
  const tipped = Render.fallTransform(plan, 1).normal([0, 0, 1]);
  assert.ok(upright[2] > 0.99, 'starts upright');
  assert.ok(tipped[2] < 0, 'ends up turned past horizontal');
});

test('a straight drop still wobbles but never turns over', () => {
  const plan = { mode: 'drop', axis: 'x', sign: -1 };
  const normal = Render.fallTransform(plan, 1).normal([0, 0, 1]);
  assert.ok(normal[2] > 0.9, 'stays roughly upright');
  assert.ok(Render.fallTransform(plan, 1).apply({ x: 0, y: 0, z: 0 }).z < -20, 'and still falls out of frame');
});

test('the falling block is inserted immediately behind the tiles in front of its footprint', () => {
  const stage = level(['bbbbbb'], [0, 0]);
  const { result } = planFor(stage, ['right', 'right', 'right']);
  assert.equal(Render.fallLayerDepth(result.state, 0), 5);
  assert.equal(Render.fallLayerDepth(result.state, 2), -4, 'depth follows the stage camera yaw');
});

test('only the active split cube chooses the falling depth layer', () => {
  const state = {
    block: null,
    cubes: [{ x: 1, y: 1 }, { x: 8, y: 4 }],
    active: 1,
  };
  assert.equal(Render.fallLayerDepth(state, 0), 12);
  state.active = 0;
  assert.equal(Render.fallLayerDepth(state, 0), 2);
});
