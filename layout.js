(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BloxorzLayout = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // A dimetric projection. Wide screens get the classic 2:1 Bloxorz camera;
  // on a tall phone the camera tilts up to FLAT_TILT so the board fills the frame.
  const CUBE_RATIO = 0.86;
  const THICKNESS_RATIO = 0.3;
  const FLAT_TILT = 0.5;
  const STEEP_TILT = 0.78;
  const MIN_HALF_WIDTH = 6;
  const MAX_HALF_WIDTH = 44;

  function project(point, view) {
    return {
      x: view.originX + (point.x - point.y) * view.halfWidth,
      y: view.originY + (point.x + point.y) * view.halfHeight - (point.z || 0) * view.cubeHeight,
    };
  }

  function fit(bounds, size, options = {}) {
    const padding = Number.isFinite(options.padding) ? options.padding : 14;
    const spanX = bounds.maxX - bounds.minX + 1;
    const spanY = bounds.maxY - bounds.minY + 1;
    const span = spanX + spanY;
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

    const minU = bounds.minX - (bounds.maxY + 1);
    const maxU = bounds.maxX + 1 - bounds.minY;
    const minV = bounds.minX + bounds.minY;
    const maxV = bounds.maxX + 1 + bounds.maxY + 1;
    const contentWidth = (maxU - minU) * halfWidth;
    const contentTop = minV * halfHeight - 2 * cubeHeight;
    const contentHeight = maxV * halfHeight + thickness - contentTop;

    return {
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
    return { x: Math.floor((u + v) / 2), y: Math.floor((v - u) / 2) };
  }

  // Screen headings of the four grid axes in this projection.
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

  return { CUBE_RATIO, THICKNESS_RATIO, cellFromPoint, directionFromVector, fit, project };
});
