'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Layout = require('../layout.js');
const Render = require('../render.js');

const view = { originX: 100, originY: 50, halfWidth: 20, halfHeight: 10, cubeHeight: 17, thickness: 6 };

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

test('a tapped point maps back to its tile', () => {
  const fitted = Layout.fit({ minX: 0, minY: 0, maxX: 9, maxY: 6 }, { width: 400, height: 300 });
  for (const cell of [{ x: 0, y: 0 }, { x: 4, y: 2 }, { x: 9, y: 6 }]) {
    const center = Layout.project({ x: cell.x + 0.5, y: cell.y + 0.5, z: 0 }, fitted);
    assert.deepEqual(Layout.cellFromPoint(center, fitted), cell);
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
