'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Layout = require('../layout.js');
const Render = require('../render.js');
const Core = require('../game-core.js');
const { loadLevels } = require('../level-source.js');

const view = { originX: 100, originY: 50, halfWidth: 20, halfHeight: 10, cubeHeight: 17, thickness: 6 };
const levels = Core.parsePack(loadLevels());

test('the projection is 2:1 dimetric with height going up', () => {
  assert.deepEqual(Layout.project({ x: 0, y: 0, z: 0 }, view), { x: 100, y: 50 });
  assert.deepEqual(Layout.project({ x: 1, y: 0, z: 0 }, view), { x: 120, y: 60 });
  assert.deepEqual(Layout.project({ x: 0, y: 1, z: 0 }, view), { x: 80, y: 60 });
  assert.deepEqual(Layout.project({ x: 0, y: 0, z: 1 }, view), { x: 100, y: 33 });
});

test('fit keeps the used tiles inside the canvas', () => {
  const bounds = { minX: 2, minY: 1, maxX: 12, maxY: 8 };
  const size = { width: 390, height: 520 };
  const fitted = Layout.fit(bounds, size);
  const corners = [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX + 1, y: bounds.minY },
    { x: bounds.maxX + 1, y: bounds.maxY + 1 },
    { x: bounds.minX, y: bounds.maxY + 1 },
  ].map((corner) => Layout.project({ ...corner, z: 0 }, fitted));

  assert.ok(fitted.halfWidth > 0);
  assert.ok(fitted.halfHeight >= fitted.halfWidth * 0.5 && fitted.halfHeight <= fitted.halfWidth * 0.78);
  for (const corner of corners) {
    assert.ok(corner.x >= 0 && corner.x <= size.width, `x ${corner.x}`);
    assert.ok(corner.y >= 0 && corner.y <= size.height, `y ${corner.y}`);
  }
});

test('a wide screen keeps the classic 2:1 camera, a tall one tilts', () => {
  const bounds = { minX: 0, minY: 0, maxX: 14, maxY: 9 };
  const wide = Layout.fit(bounds, { width: 900, height: 400 });
  assert.ok(Math.abs(wide.halfHeight / wide.halfWidth - 0.5) < 0.001);

  const tall = Layout.fit(bounds, { width: 375, height: 620 });
  assert.ok(tall.halfHeight / tall.halfWidth > 0.6);
});

test('a tapped point maps back to its tile at every yaw', () => {
  for (let yaw = 0; yaw < 4; yaw += 1) {
    const fitted = Layout.fit({ minX: 0, minY: 0, maxX: 9, maxY: 6 }, { width: 400, height: 300 }, { yaw });
    for (const cell of [{ x: 0, y: 0 }, { x: 4, y: 2 }, { x: 9, y: 6 }]) {
      const center = Layout.project({ x: cell.x + 0.5, y: cell.y + 0.5, z: 0 }, fitted);
      assert.deepEqual(Layout.cellFromPoint(center, fitted), cell, `yaw ${yaw}`);
    }
  }
});

test('a quarter turn is a real rotation and it round-trips', () => {
  assert.deepEqual(Layout.rotate({ x: 3, y: 1 }, 0), { x: 3, y: 1 });
  assert.deepEqual(Layout.rotate({ x: 3, y: 1 }, 1), { x: -1, y: 3 });
  assert.deepEqual(Layout.rotate({ x: 3, y: 1 }, 2), { x: -3, y: -1 });
  assert.deepEqual(Layout.rotate({ x: 3, y: 1 }, 3), { x: 1, y: -3 });
  for (let yaw = 0; yaw < 4; yaw += 1) {
    assert.deepEqual(Layout.rotate(Layout.rotate({ x: 5, y: -2 }, yaw), -yaw), { x: 5, y: -2 });
  }
});

test('camera space input rolls the block the way the screen suggests', () => {
  const size = { width: 400, height: 400 };
  for (let yaw = 0; yaw < 4; yaw += 1) {
    const fitted = Layout.fit({ minX: 0, minY: 0, maxX: 9, maxY: 9 }, size, { yaw });
    const from = Layout.project({ x: 5, y: 5, z: 0 }, fitted);
    const steps = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
    for (const camera of ['up', 'down', 'left', 'right']) {
      const step = steps[Layout.gridDirection(camera, yaw)];
      const to = Layout.project({ x: 5 + step.x, y: 5 + step.y, z: 0 }, fitted);
      // Screen headings: up/right lift the block away, left/up move it screen-left.
      if (camera === 'up' || camera === 'left') assert.ok(to.y < from.y, `${camera} at yaw ${yaw}`);
      else assert.ok(to.y > from.y, `${camera} at yaw ${yaw}`);
      if (camera === 'up' || camera === 'right') assert.ok(to.x > from.x, `${camera} at yaw ${yaw}`);
      else assert.ok(to.x < from.x, `${camera} at yaw ${yaw}`);
    }
    assert.equal(Layout.gridDirection('swap', yaw), 'swap');
  }
});

test('every stage is framed looking from the spawn towards the goal', () => {
  const size = { width: 375, height: 600 };
  for (const level of levels) {
    const goal = Core.goalCell(level);
    const yaw = Layout.cameraYaw(level.spawn, goal);
    const fitted = Layout.fit(level.bounds, size, { yaw });
    const spawn = Layout.project({ x: level.spawn.x + 0.5, y: level.spawn.y + 0.5, z: 0 }, fitted);
    const hole = Layout.project({ x: goal.x + 0.5, y: goal.y + 0.5, z: 0 }, fitted);
    assert.ok(hole.y < spawn.y, `stage ${level.stage}: goal must sit deeper into the screen`);
  }
});

test('the whole map stays on screen at the stage camera, and the yaw costs no size', () => {
  const size = { width: 375, height: 600 };
  for (const level of levels) {
    const yaw = Layout.cameraYaw(level.spawn, Core.goalCell(level));
    const fitted = Layout.fit(level.bounds, size, { yaw });
    assert.equal(fitted.halfWidth, Layout.fit(level.bounds, size, { yaw: 0 }).halfWidth, `stage ${level.stage} scale`);
    for (let y = 0; y < Core.HEIGHT; y += 1) {
      for (let x = 0; x < Core.WIDTH; x += 1) {
        if (Core.tileAt(level, x, y) === Core.VOID) continue;
        for (const corner of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const point = Layout.project({ x: x + corner[0], y: y + corner[1], z: 0 }, fitted);
          assert.ok(point.x >= 0 && point.x <= size.width, `stage ${level.stage} x ${point.x}`);
          assert.ok(point.y >= 0 && point.y <= size.height, `stage ${level.stage} y ${point.y}`);
        }
      }
    }
  }
});

test('swipes map to the four isometric headings', () => {
  assert.equal(Layout.directionFromVector(80, 40), 'right');
  assert.equal(Layout.directionFromVector(-80, 40), 'down');
  assert.equal(Layout.directionFromVector(-80, -40), 'left');
  assert.equal(Layout.directionFromVector(80, -40), 'up');
  assert.equal(Layout.directionFromVector(4, 2), null);
});

test('a roll pivots on the edge the block tips across', () => {
  const box = { x: 3, y: 3, z: 0, w: 1, d: 1, h: 2 };
  assert.deepEqual(Render.rollPivot(box, 'right').pivot, { x: 4, y: 3, z: 0 });
  assert.deepEqual(Render.rollPivot(box, 'left').pivot, { x: 3, y: 3, z: 0 });
  assert.deepEqual(Render.rollPivot(box, 'down').pivot, { x: 3, y: 4, z: 0 });
  assert.deepEqual(Render.rollPivot(box, 'up').pivot, { x: 3, y: 3, z: 0 });
});

test('a finished roll lands exactly on the next pose', () => {
  const box = { x: 3, y: 3, z: 0, w: 1, d: 1, h: 2 };
  const { pivot, axis, angle } = Render.rollPivot(box, 'right');
  const landed = Render.boxCorners(box)
    .map((corner) => Render.rotate(corner, pivot, axis, angle))
    .map((corner) => ({ x: Math.round(corner.x), y: Math.round(corner.y), z: Math.round(corner.z) }));
  const xs = landed.map((corner) => corner.x);
  const zs = landed.map((corner) => corner.z);
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [4, 6]);
  assert.deepEqual([Math.min(...zs), Math.max(...zs)], [0, 1]);
});

test('the block boxes follow the pose', () => {
  assert.deepEqual(Render.stateBoxes({ block: { x: 2, y: 5, orient: 'up' }, cubes: null }), [
    { x: 2, y: 5, z: 0, w: 1, d: 1, h: 2, index: -1 },
  ]);
  assert.deepEqual(Render.stateBoxes({ block: { x: 2, y: 5, orient: 'x' }, cubes: null }), [
    { x: 2, y: 5, z: 0, w: 2, d: 1, h: 1, index: -1 },
  ]);
  assert.deepEqual(Render.stateBoxes({ block: null, cubes: [{ x: 1, y: 1 }, { x: 4, y: 4 }] }).length, 2);
});
