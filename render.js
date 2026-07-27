(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(
    node ? require('./layout.js') : root.BloxorzLayout,
    node ? require('./game-core.js') : root.BloxorzCore,
  );
  if (node) module.exports = api;
  else root.BloxorzRender = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Layout, Core) {
  'use strict';

  const HALF_TURN = Math.PI / 2;
  const LIGHT = normalize([0.55, -0.35, 0.9]);

  // Corner index = dx + 2 * dy + 4 * dz.
  const FACES = [
    { corners: [4, 5, 7, 6], normal: [0, 0, 1] },
    { corners: [1, 3, 7, 5], normal: [1, 0, 0] },
    { corners: [2, 6, 7, 3], normal: [0, 1, 0] },
    { corners: [0, 4, 6, 2], normal: [-1, 0, 0] },
    { corners: [0, 1, 5, 4], normal: [0, -1, 0] },
    { corners: [0, 2, 3, 1], normal: [0, 0, -1] },
  ];

  const PALETTES = {
    light: {
      ground: [210, 206, 194],
      bridge: [186, 199, 214],
      fragile: [230, 160, 66],
      teleport: [176, 156, 214],
      goalRim: [150, 146, 136],
      hole: [38, 36, 40],
      block: [214, 158, 62],
      cube: [222, 174, 88],
      mark: 'rgba(58,54,48,0.55)',
      edge: 'rgba(46,44,40,0.28)',
      ghost: 'rgba(90,96,112,0.22)',
      shadow: 'rgba(40,38,44,0.20)',
      highlight: 'rgba(255,255,255,0.85)',
    },
    dark: {
      ground: [92, 99, 116],
      bridge: [74, 92, 122],
      fragile: [196, 126, 48],
      teleport: [134, 112, 186],
      goalRim: [64, 69, 82],
      hole: [12, 12, 16],
      block: [222, 166, 70],
      cube: [232, 184, 100],
      mark: 'rgba(16,18,24,0.6)',
      edge: 'rgba(10,12,18,0.42)',
      ghost: 'rgba(190,204,232,0.18)',
      shadow: 'rgba(0,0,0,0.32)',
      highlight: 'rgba(255,255,255,0.7)',
    },
  };

  function normalize(vector) {
    const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
    return [vector[0] / length, vector[1] / length, vector[2] / length];
  }

  function shade(color, amount) {
    return `rgb(${color.map((channel) => Math.round(Math.max(0, Math.min(255, channel * amount)))).join(',')})`;
  }

  // Lambert, normalised so a face pointing at the sky keeps the base colour.
  const TOP_LIGHT = 0.45 + 0.55 * LIGHT[2];

  function faceShade(normal) {
    const lambert = Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]);
    return (0.45 + 0.55 * lambert) / TOP_LIGHT;
  }

  // The camera yaws in quarter turns, so a face's normal turns with it.
  function yawNormal(normal, yaw) {
    const turned = Layout.rotate({ x: normal[0], y: normal[1] }, yaw);
    return [turned.x, turned.y, normal[2]];
  }

  const facesCamera = (normal) => normal[0] + normal[1] + (normal[2] || 0) > 0.001;

  const cameraDepth = (cell, yaw) => {
    const seen = Layout.rotate(cell, yaw);
    return seen.x + seen.y;
  };

  function rotate(point, pivot, axis, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    if (axis === 'y') {
      const dx = point.x - pivot.x;
      const dz = point.z - pivot.z;
      return { x: pivot.x + dx * cos + dz * sin, y: point.y, z: pivot.z - dx * sin + dz * cos };
    }
    const dy = point.y - pivot.y;
    const dz = point.z - pivot.z;
    return { x: point.x, y: pivot.y + dy * cos - dz * sin, z: pivot.z + dy * sin + dz * cos };
  }

  function rotateNormal(normal, axis, angle) {
    const point = rotate({ x: normal[0], y: normal[1], z: normal[2] }, { x: 0, y: 0, z: 0 }, axis, angle);
    return [point.x, point.y, point.z];
  }

  function boxCorners(box) {
    const corners = [];
    for (let dz = 0; dz < 2; dz += 1) {
      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          corners[dx + 2 * dy + 4 * dz] = {
            x: box.x + dx * box.w,
            y: box.y + dy * box.d,
            z: (box.z || 0) + dz * box.h,
          };
        }
      }
    }
    return corners;
  }

  function stateBoxes(state) {
    if (state.cubes) {
      return state.cubes.map((cube, index) => ({ x: cube.x, y: cube.y, z: 0, w: 1, d: 1, h: 1, index }));
    }
    const block = state.block;
    if (!block) return [];
    if (block.orient === 'x') return [{ x: block.x, y: block.y, z: 0, w: 2, d: 1, h: 1, index: -1 }];
    if (block.orient === 'y') return [{ x: block.x, y: block.y, z: 0, w: 1, d: 2, h: 1, index: -1 }];
    return [{ x: block.x, y: block.y, z: 0, w: 1, d: 1, h: 2, index: -1 }];
  }

  // Where a box tips: the ground edge it rolls across.
  function rollPivot(box, direction) {
    if (direction === 'right') return { pivot: { x: box.x + box.w, y: box.y, z: 0 }, axis: 'y', angle: HALF_TURN };
    if (direction === 'left') return { pivot: { x: box.x, y: box.y, z: 0 }, axis: 'y', angle: -HALF_TURN };
    if (direction === 'down') return { pivot: { x: box.x, y: box.y + box.d, z: 0 }, axis: 'x', angle: -HALF_TURN };
    return { pivot: { x: box.x, y: box.y, z: 0 }, axis: 'x', angle: HALF_TURN };
  }

  function polygon(context, points) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) context.lineTo(points[index].x, points[index].y);
    context.closePath();
  }

  function tileCorners(x, y, view) {
    return [
      Layout.project({ x, y, z: 0 }, view),
      Layout.project({ x: x + 1, y, z: 0 }, view),
      Layout.project({ x: x + 1, y: y + 1, z: 0 }, view),
      Layout.project({ x, y: y + 1, z: 0 }, view),
    ];
  }

  // Only the two edges facing the camera need a skirt, and which two they are
  // depends on the yaw.
  const TILE_EDGES = [
    { from: [1, 0], to: [1, 1], normal: [1, 0, 0] },
    { from: [0, 1], to: [1, 1], normal: [0, 1, 0] },
    { from: [0, 0], to: [0, 1], normal: [-1, 0, 0] },
    { from: [0, 0], to: [1, 0], normal: [0, -1, 0] },
  ];

  function drawTile(context, x, y, view, palette, color) {
    const drop = view.thickness;
    for (const edge of TILE_EDGES) {
      const normal = yawNormal(edge.normal, view.yaw);
      if (!facesCamera(normal)) continue;
      const from = Layout.project({ x: x + edge.from[0], y: y + edge.from[1], z: 0 }, view);
      const to = Layout.project({ x: x + edge.to[0], y: y + edge.to[1], z: 0 }, view);
      context.fillStyle = shade(color, faceShade(normal));
      polygon(context, [from, to, { x: to.x, y: to.y + drop }, { x: from.x, y: from.y + drop }]);
      context.fill();
    }
    const corners = tileCorners(x, y, view);
    context.fillStyle = shade(color, 1);
    polygon(context, corners);
    context.fill();
    context.strokeStyle = palette.edge;
    context.lineWidth = 1;
    context.stroke();
    return corners;
  }

  function tileCenter(x, y, view) {
    return Layout.project({ x: x + 0.5, y: y + 0.5, z: 0 }, view);
  }

  function drawSoftSwitch(context, x, y, view, palette) {
    const center = tileCenter(x, y, view);
    context.save();
    context.translate(center.x, center.y);
    context.scale(1, 0.5);
    context.beginPath();
    context.arc(0, 0, view.halfWidth * 0.46, 0, Math.PI * 2);
    context.restore();
    context.strokeStyle = palette.mark;
    context.lineWidth = Math.max(1.5, view.halfWidth * 0.12);
    context.stroke();
  }

  function drawHeavySwitch(context, x, y, view, palette) {
    const inset = 0.24;
    const a = Layout.project({ x: x + inset, y: y + inset, z: 0 }, view);
    const b = Layout.project({ x: x + 1 - inset, y: y + 1 - inset, z: 0 }, view);
    const c = Layout.project({ x: x + 1 - inset, y: y + inset, z: 0 }, view);
    const d = Layout.project({ x: x + inset, y: y + 1 - inset, z: 0 }, view);
    context.strokeStyle = palette.mark;
    context.lineWidth = Math.max(1.5, view.halfWidth * 0.14);
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.moveTo(c.x, c.y);
    context.lineTo(d.x, d.y);
    context.stroke();
  }

  function drawTeleport(context, x, y, view, palette) {
    for (const inset of [0.2, 0.36]) {
      const points = [
        Layout.project({ x: x + 0.5, y: y + inset, z: 0 }, view),
        Layout.project({ x: x + 1 - inset, y: y + 0.5, z: 0 }, view),
        Layout.project({ x: x + 0.5, y: y + 1 - inset, z: 0 }, view),
        Layout.project({ x: x + inset, y: y + 0.5, z: 0 }, view),
      ];
      polygon(context, points);
      context.strokeStyle = palette.highlight;
      context.lineWidth = Math.max(1, view.halfWidth * 0.08);
      context.stroke();
    }
  }

  function drawFragile(context, x, y, view, palette) {
    const center = tileCenter(x, y, view);
    context.strokeStyle = palette.mark;
    context.lineWidth = Math.max(1, view.halfWidth * 0.07);
    context.beginPath();
    for (const [ox, oy] of [[0.22, 0.14], [0.78, 0.3], [0.66, 0.86], [0.2, 0.7]]) {
      const point = Layout.project({ x: x + ox, y: y + oy, z: 0 }, view);
      context.moveTo(center.x, center.y);
      context.lineTo(point.x, point.y);
    }
    context.stroke();
  }

  function drawGoal(context, x, y, view, palette) {
    const inset = 0.16;
    const rim = [
      Layout.project({ x: x + inset, y: y + inset, z: 0 }, view),
      Layout.project({ x: x + 1 - inset, y: y + inset, z: 0 }, view),
      Layout.project({ x: x + 1 - inset, y: y + 1 - inset, z: 0 }, view),
      Layout.project({ x: x + inset, y: y + 1 - inset, z: 0 }, view),
    ];
    polygon(context, rim);
    context.fillStyle = shade(palette.hole, 1);
    context.fill();
    context.strokeStyle = palette.edge;
    context.lineWidth = 1;
    context.stroke();
  }

  function tileColor(level, state, x, y, palette) {
    const tile = Core.tileAt(level, x, y);
    if (Core.isBridgeTile(tile)) return palette.bridge;
    if (tile === Core.FRAGILE) return palette.fragile;
    if (tile === Core.TELEPORT) return palette.teleport;
    if (tile === Core.GOAL) return palette.goalRim;
    return palette.ground;
  }

  function drawFloor(context, level, state, view, palette, options) {
    const cells = [];
    for (let y = 0; y < Core.HEIGHT; y += 1) {
      for (let x = 0; x < Core.WIDTH; x += 1) {
        if (Core.tileAt(level, x, y) !== Core.VOID) cells.push({ x, y });
      }
    }
    cells.sort((a, b) => cameraDepth(a, view.yaw) - cameraDepth(b, view.yaw));
    for (const cell of cells) {
      const tile = Core.tileAt(level, cell.x, cell.y);
      const solid = Core.isSolid(level, state.bridgeMask, cell.x, cell.y);
      const shattered = options.shattered && options.shattered.x === cell.x && options.shattered.y === cell.y;
      if (!solid || shattered) {
        // Closed bridges leave a faint trace so the geometry stays readable.
        polygon(context, tileCorners(cell.x, cell.y, view));
        context.strokeStyle = palette.ghost;
        context.setLineDash([Math.max(2, view.halfWidth * 0.2), Math.max(2, view.halfWidth * 0.24)]);
        context.lineWidth = 1;
        context.stroke();
        context.setLineDash([]);
        continue;
      }
      drawTile(context, cell.x, cell.y, view, palette, tileColor(level, state, cell.x, cell.y, palette));
      if (tile === Core.SOFT_SWITCH) drawSoftSwitch(context, cell.x, cell.y, view, palette);
      else if (tile === Core.HEAVY_SWITCH) drawHeavySwitch(context, cell.x, cell.y, view, palette);
      else if (tile === Core.TELEPORT) drawTeleport(context, cell.x, cell.y, view, palette);
      else if (tile === Core.FRAGILE) drawFragile(context, cell.x, cell.y, view, palette);
      else if (tile === Core.GOAL) drawGoal(context, cell.x, cell.y, view, palette);
    }
  }

  function drawShadow(context, boxes, view, palette, alpha) {
    if (alpha <= 0.01) return;
    context.save();
    context.globalAlpha = alpha;
    context.fillStyle = palette.shadow;
    for (const box of boxes) {
      polygon(context, [
        Layout.project({ x: box.x, y: box.y, z: 0 }, view),
        Layout.project({ x: box.x + box.w, y: box.y, z: 0 }, view),
        Layout.project({ x: box.x + box.w, y: box.y + box.d, z: 0 }, view),
        Layout.project({ x: box.x, y: box.y + box.d, z: 0 }, view),
      ]);
      context.fill();
    }
    context.restore();
  }

  function drawBox(context, box, view, palette, transform, options = {}) {
    const corners = boxCorners(box).map((corner) => {
      const moved = transform ? transform.apply(corner) : corner;
      return Layout.project(moved, view);
    });
    const visible = FACES
      .map((face) => ({ face, normal: yawNormal(transform ? transform.normal(face.normal) : face.normal, view.yaw) }))
      .filter((entry) => facesCamera(entry.normal));

    for (const entry of visible) {
      polygon(context, entry.face.corners.map((index) => corners[index]));
      context.fillStyle = shade(options.color || palette.block, faceShade(entry.normal));
      context.fill();
      context.strokeStyle = palette.edge;
      context.lineWidth = 1;
      context.stroke();
    }
    if (options.outline) {
      context.strokeStyle = options.outline;
      context.lineWidth = Math.max(2, view.halfWidth * 0.1);
      for (const entry of visible) {
        polygon(context, entry.face.corners.map((index) => corners[index]));
        context.stroke();
      }
    }
  }

  function rollTransform(box, direction, progress) {
    const { pivot, axis, angle } = rollPivot(box, direction);
    const turn = angle * progress;
    return {
      apply: (point) => rotate(point, pivot, axis, turn),
      normal: (normal) => rotateNormal(normal, axis, turn),
    };
  }

  // A fall reads as a fall when the block topples before it drops: it turns over
  // whatever edge last held it, then gravity takes over with the spin it earned.
  const TIP_PHASE = 0.34;
  const GRAVITY = 26;
  const TIP_AXIS = {
    right: { axis: 'y', sign: 1 },
    left: { axis: 'y', sign: -1 },
    down: { axis: 'x', sign: -1 },
    up: { axis: 'x', sign: 1 },
  };

  function fallPlan(level, state, previous, direction, reason) {
    const turn = TIP_AXIS[direction] || TIP_AXIS.right;
    // The ground itself vanished, so there is no edge to turn over.
    if (reason === 'fragile' || reason === 'bridge') return { mode: 'drop', ...turn };

    const footprint = Core.cells(state);
    const held = footprint.filter((cell) => Core.isSolid(level, state.bridgeMask, cell.x, cell.y));
    if (held.length && held.length < footprint.length) {
      const pivot = { x: 0, y: 0, z: 0 };
      if (direction === 'right') pivot.x = Math.max(...held.map((cell) => cell.x)) + 1;
      else if (direction === 'left') pivot.x = Math.min(...held.map((cell) => cell.x));
      else if (direction === 'down') pivot.y = Math.max(...held.map((cell) => cell.y)) + 1;
      else pivot.y = Math.min(...held.map((cell) => cell.y));
      return { mode: 'tip', pivot, ...turn };
    }

    // Nothing holds it: keep turning over the edge it just rolled across.
    const boxes = stateBoxes(previous);
    const box = boxes[previous.cubes ? previous.active : 0];
    return { mode: 'tip', pivot: rollPivot(box, direction).pivot, ...turn };
  }

  function fallTransform(plan, progress) {
    const free = Math.max(0, progress - TIP_PHASE);
    if (plan.mode === 'drop') {
      const wobble = plan.sign * 0.3 * progress * progress;
      const drop = GRAVITY * progress * progress;
      return {
        apply: (point) => {
          const spun = rotate(point, { x: point.x, y: point.y, z: 0 }, plan.axis, wobble);
          return { x: spun.x, y: spun.y, z: spun.z - drop };
        },
        normal: (normal) => rotateNormal(normal, plan.axis, wobble),
      };
    }
    const tip = Math.min(1, progress / TIP_PHASE);
    const angle = plan.sign * (HALF_TURN * 1.15 * Math.pow(tip, 1.7) + free * 2.4);
    const drop = GRAVITY * free * free;
    return {
      apply: (point) => {
        const turned = rotate(point, plan.pivot, plan.axis, angle);
        return { x: turned.x, y: turned.y, z: turned.z - drop };
      },
      normal: (normal) => rotateNormal(normal, plan.axis, angle),
    };
  }

  function drawShards(context, cell, view, palette, progress) {
    const center = { x: cell.x + 0.5, y: cell.y + 0.5 };
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const spread = 0.16 * progress;
    context.save();
    context.globalAlpha = Math.max(0, 1 - progress * progress);
    for (let index = 0; index < 4; index += 1) {
      const from = corners[index];
      const to = corners[(index + 1) % 4];
      const drop = GRAVITY * progress * progress * (0.5 + index * 0.14);
      const points = [center, { x: cell.x + from[0], y: cell.y + from[1] }, { x: cell.x + to[0], y: cell.y + to[1] }]
        .map((point) => Layout.project({
          x: point.x + (point.x - center.x) * spread,
          y: point.y + (point.y - center.y) * spread,
          z: -drop,
        }, view));
      polygon(context, points);
      context.fillStyle = shade(palette.fragile, 0.9 - index * 0.11);
      context.fill();
    }
    context.restore();
  }

  function frame(context, options) {
    const { level, state, view, animation } = options;
    const palette = PALETTES[options.theme === 'dark' ? 'dark' : 'light'];
    context.clearRect(0, 0, options.size.width, options.size.height);
    drawFloor(context, level, state, view, palette, {
      shattered: animation && animation.kind === 'fall' ? animation.shattered : null,
    });

    if (animation && animation.kind === 'roll') {
      const boxes = stateBoxes(animation.from);
      const moving = animation.index >= 0 ? animation.index : -1;
      drawShadow(context, boxes, view, palette, 1 - animation.t);
      drawShadow(context, stateBoxes(state), view, palette, animation.t);
      for (const box of boxes) {
        const isMoving = moving < 0 || box.index === moving;
        const transform = isMoving ? rollTransform(box, animation.direction, animation.t) : null;
        drawBox(context, box, view, palette, transform, {
          color: animation.from.cubes ? palette.cube : palette.block,
          outline: animation.from.cubes && box.index === animation.from.active ? palette.highlight : null,
        });
      }
      return;
    }

    const boxes = stateBoxes(animation && animation.from ? animation.from : state);
    if (animation && animation.kind === 'fall') {
      if (animation.shattered) drawShards(context, animation.shattered, view, palette, animation.t);
      const plan = animation.plan || { mode: 'drop', axis: 'y', sign: 1 };
      const moving = animation.from.cubes ? animation.from.active : -1;
      const fade = animation.t < 0.62 ? 1 : Math.max(0, 1 - (animation.t - 0.62) / 0.38);
      context.save();
      for (const box of boxes) {
        // Only the cube that lost its footing falls; its twin stays put.
        const falling = moving < 0 || box.index === moving;
        context.globalAlpha = falling ? fade : 1;
        drawBox(context, box, view, palette, falling ? fallTransform(plan, animation.t) : null, {
          color: animation.from.cubes ? palette.cube : palette.block,
        });
      }
      context.restore();
      return;
    }

    if (animation && animation.kind === 'win') {
      const sink = animation.t * 2.2;
      drawShadow(context, boxes, view, palette, Math.max(0, 0.6 - animation.t));
      for (const box of boxes) {
        drawBox(context, { ...box, z: -sink }, view, palette, null, { color: palette.block });
      }
      return;
    }

    drawShadow(context, boxes, view, palette, 1);
    for (const box of boxes) {
      drawBox(context, box, view, palette, null, {
        color: state.cubes ? palette.cube : palette.block,
        outline: state.cubes && box.index === state.active ? palette.highlight : null,
      });
    }
  }

  return { FACES, PALETTES, boxCorners, fallPlan, fallTransform, frame, rollPivot, rotate, stateBoxes };
});
