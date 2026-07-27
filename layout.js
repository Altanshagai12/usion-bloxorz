(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BloxorzLayout = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // A dimetric projection. Wide screens get the classic 2:1 Bloxorz camera;
  // on a tall phone the camera tilts up to STEEP_TILT so the board fills the frame.
  const CUBE_RATIO = 0.86;
  const THICKNESS_RATIO = 0.3;
  const FLAT_TILT = 0.5;
  const STEEP_TILT = 0.78;
  const MIN_HALF_WIDTH = 6;
  const MAX_HALF_WIDTH = 44;

  // The camera also yaws in quarter turns so each stage is viewed from behind
  // the spawn, looking down the goal. Quarter turns keep the board's projected
  // width (spanX + spanY) unchanged, so nothing is ever cropped or shrunk.
  const TURN_ORDER = ['right', 'down', 'left', 'up'];

  const normalizeYaw = (yaw) => (((Math.round(Number(yaw) || 0) % 4) + 4) % 4);

  function rotate(point, yaw) {
    const turns = normalizeYaw(yaw);
    if (turns === 1) return { x: -point.y, y: point.x };
    if (turns === 2) return { x: -point.x, y: -point.y };
    if (turns === 3) return { x: point.y, y: -point.x };
    return { x: point.x, y: point.y };
  }

  // Which quarter turn puts the goal furthest from the camera, and as close to
  // straight ahead as a quarter turn allows.
  function cameraYaw(spawn, goal) {
    if (!spawn || !goal) return 0;
    const delta = { x: goal.x - spawn.x, y: goal.y - spawn.y };
    let best = 0;
    let bestDepth = Infinity;
    let bestDrift = Infinity;
    for (let yaw = 0; yaw < 4; yaw += 1) {
      const seen = rotate(delta, yaw);
      const depth = seen.x + seen.y;
      const drift = Math.abs(seen.x - seen.y);
      if (depth < bestDepth || (depth === bestDepth && drift < bestDrift)) {
        best = yaw;
        bestDepth = depth;
        bestDrift = drift;
      }
    }
    return best;
  }

  // Player input is expressed in camera space; the block rolls in grid space.
  function gridDirection(direction, yaw) {
    const index = TURN_ORDER.indexOf(direction);
    if (index < 0) return direction;
    return TURN_ORDER[(index - normalizeYaw(yaw) + 4) % 4];
  }

  function project(point, view) {
    const seen = rotate(point, view.yaw);
    return {
      x: view.originX + (seen.x - seen.y) * view.halfWidth,
      y: view.originY + (seen.x + seen.y) * view.halfHeight - (point.z || 0) * view.cubeHeight,
    };
  }

  function cameraBox(bounds, yaw) {
    const corners = [
      { x: bounds.minX, y: bounds.minY },
      { x: bounds.maxX + 1, y: bounds.minY },
      { x: bounds.maxX + 1, y: bounds.maxY + 1 },
      { x: bounds.minX, y: bounds.maxY + 1 },
    ].map((corner) => rotate(corner, yaw));
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  }

  function fit(bounds, size, options = {}) {
    const yaw = normalizeYaw(options.yaw);
    const padding = Number.isFinite(options.padding) ? options.padding : 14;
    const box = cameraBox(bounds, yaw);
    const span = box.maxX - box.minX + (box.maxY - box.minY);
    const width = Math.max(1, size.width - padding * 2);
    const height = Math.max(1, size.height - padding * 2);
    // Off-diamond vertical budget, in half-width units: a standing block plus the tile skirt.
    const extraUnits = 2 * CUBE_RATIO + THICKNESS_RATIO;
    let halfWidth = Math.min(width / span, options.maxHalfWidth || MAX_HALF_WIDTH);
    let tilt = FLAT_TILT;
    if (span * halfWidth * FLAT_TILT + extraUnits * halfWidth > height) {
      halfWidth = height / (span * FLAT_TILT + extraUnits);
    } else {
      tilt = Math.min(STEEP_TILT, (height - extraUnits * halfWidth) / (span * halfWidth));
    }
    halfWidth = Math.max(MIN_HALF_WIDTH, halfWidth);
    const halfHeight = halfWidth * tilt;
    const cubeHeight = halfWidth * CUBE_RATIO;
    const thickness = halfWidth * THICKNESS_RATIO;

    const minU = box.minX - box.maxY;
    const maxU = box.maxX - box.minY;
    const minV = box.minX + box.minY;
    const maxV = box.maxX + box.maxY;
    const contentWidth = (maxU - minU) * halfWidth;
    const contentTop = minV * halfHeight - 2 * cubeHeight;
    const contentHeight = maxV * halfHeight + thickness - contentTop;

    return {
      yaw,
      halfWidth,
      halfHeight,
      cubeHeight,
      thickness,
      originX: (size.width - contentWidth) / 2 - minU * halfWidth,
      originY: (size.height - contentHeight) / 2 - contentTop,
    };
  }

  function cellFromPoint(point, view) {
    const u = (point.x - view.originX) / view.halfWidth;
    const v = (point.y - view.originY) / view.halfHeight;
    const seen = { x: (u + v) / 2, y: (v - u) / 2 };
    const grid = rotate(seen, -normalizeYaw(view.yaw));
    return { x: Math.floor(grid.x), y: Math.floor(grid.y) };
  }

  // Screen headings of the four camera axes in this projection.
  const HEADINGS = [
    { direction: 'right', x: 2, y: 1 },
    { direction: 'down', x: -2, y: 1 },
    { direction: 'left', x: -2, y: -1 },
    { direction: 'up', x: 2, y: -1 },
  ];

  function directionFromVector(dx, dy, threshold = 18) {
    const length = Math.hypot(dx, dy);
    if (length < threshold) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const heading of HEADINGS) {
      const scale = Math.hypot(heading.x, heading.y);
      const score = (dx * heading.x + dy * heading.y) / (length * scale);
      if (score > bestScore) {
        bestScore = score;
        best = heading.direction;
      }
    }
    return best;
  }

  return {
    CUBE_RATIO,
    THICKNESS_RATIO,
    TURN_ORDER,
    cameraBox,
    cameraYaw,
    cellFromPoint,
    directionFromVector,
    fit,
    gridDirection,
    normalizeYaw,
    project,
    rotate,
  };
});
