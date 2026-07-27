(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BloxorzCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WIDTH = 15;
  const HEIGHT = 10;
  const STAGE_COUNT = 33;

  const VOID = ' ';
  const GOAL = 'e';
  const FRAGILE = 'f';
  const SOFT_SWITCH = 's';
  const HEAVY_SWITCH = 'h';
  const TELEPORT = 'v';
  const CLOSED_BRIDGE_TILES = 'lr';
  const OPEN_BRIDGE_TILES = 'kq';
  const BRIDGE_TILES = CLOSED_BRIDGE_TILES + OPEN_BRIDGE_TILES;
  const SWITCH_MODES = ['on', 'off', 'onoff'];

  const DIRECTIONS = {
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 },
  };

  const key = (x, y) => `${x},${y}`;
  const isBridgeTile = (tile) => BRIDGE_TILES.includes(tile);

  // The original Flash pack stores trigger cells column-major: x * HEIGHT + y.
  function indexToCell(index) {
    const value = Number(index);
    return { x: Math.floor(value / HEIGHT), y: value % HEIGHT };
  }

  function tileBounds(tiles) {
    let minX = WIDTH;
    let minY = HEIGHT;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        if (tiles[y][x] === VOID) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    return { minX, minY, maxX, maxY };
  }

  function parseLevel(raw, offset = 0) {
    const tiles = raw.tiles.slice();
    const bridges = [];
    const bridgeBits = Object.create(null);
    let openMask = 0;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const tile = tiles[y][x];
        if (!isBridgeTile(tile)) continue;
        bridgeBits[key(x, y)] = bridges.length;
        if (OPEN_BRIDGE_TILES.includes(tile)) openMask |= 1 << bridges.length;
        bridges.push({ x, y });
      }
    }

    const triggers = Object.create(null);
    for (const [index, actions] of Object.entries(raw.switches || {})) {
      const cell = indexToCell(index);
      triggers[key(cell.x, cell.y)] = (actions || [])
        .filter(([, , mode]) => SWITCH_MODES.includes(mode))
        .map(([x, y, mode]) => ({ x, y, mode }));
    }

    const teleports = Object.create(null);
    for (const [index, destination] of Object.entries(raw.splits || {})) {
      const cell = indexToCell(index);
      teleports[key(cell.x, cell.y)] = [
        { x: destination[0], y: destination[1] },
        { x: destination[2], y: destination[3] },
      ];
    }

    return {
      stage: offset + 1,
      id: raw.id,
      code: String(raw.code).padStart(6, '0'),
      tiles,
      spawn: { x: raw.spawn[0], y: raw.spawn[1] },
      triggers,
      teleports,
      bridges,
      bridgeBits,
      openMask,
      bounds: tileBounds(tiles),
    };
  }

  function parsePack(pack) {
    const levels = (pack?.levels || []).map(parseLevel);
    if (levels.length !== STAGE_COUNT) throw new Error(`Expected ${STAGE_COUNT} stages, got ${levels.length}.`);
    return levels;
  }

  function stageByCode(levels, code) {
    const wanted = String(code || '').replace(/\D/g, '').padStart(6, '0');
    return levels.findIndex((level) => level.code === wanted);
  }

  function tileAt(level, x, y) {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return VOID;
    return level.tiles[y][x];
  }

  function bridgeOpen(level, bridgeMask, x, y) {
    const bit = level.bridgeBits[key(x, y)];
    return bit === undefined ? true : (bridgeMask & (1 << bit)) !== 0;
  }

  function isSolid(level, bridgeMask, x, y) {
    const tile = tileAt(level, x, y);
    if (tile === VOID) return false;
    if (isBridgeTile(tile)) return bridgeOpen(level, bridgeMask, x, y);
    return true;
  }

  function goalCell(level) {
    for (let y = 0; y < HEIGHT; y += 1) {
      const x = level.tiles[y].indexOf(GOAL);
      if (x >= 0) return { x, y };
    }
    return null;
  }

  function blockCells(block) {
    if (!block) return [];
    if (block.orient === 'x') return [{ x: block.x, y: block.y }, { x: block.x + 1, y: block.y }];
    if (block.orient === 'y') return [{ x: block.x, y: block.y }, { x: block.x, y: block.y + 1 }];
    return [{ x: block.x, y: block.y }];
  }

  function cells(state) {
    return state.cubes ? state.cubes.map((cube) => ({ ...cube })) : blockCells(state.block);
  }

  function createState(level) {
    return {
      block: { x: level.spawn.x, y: level.spawn.y, orient: 'up' },
      cubes: null,
      active: 0,
      bridgeMask: level.openMask,
      moves: 0,
      status: 'playing',
    };
  }

  function cloneState(state) {
    return {
      block: state.block ? { ...state.block } : null,
      cubes: state.cubes ? state.cubes.map((cube) => ({ ...cube })) : null,
      active: state.active,
      bridgeMask: state.bridgeMask,
      moves: state.moves,
      status: state.status,
    };
  }

  function serialize(state) {
    const shape = state.cubes
      ? `s${state.cubes.map((cube) => `${cube.x}.${cube.y}`).join('|')}#${state.active}`
      : `${state.block.orient}${state.block.x}.${state.block.y}`;
    return `${shape}@${state.bridgeMask}`;
  }

  // A 1x1x2 block tips over the edge it rolls across.
  function roll(block, step) {
    const { x, y, orient } = block;
    if (orient === 'up') {
      if (step.dx > 0) return { x: x + 1, y, orient: 'x' };
      if (step.dx < 0) return { x: x - 2, y, orient: 'x' };
      if (step.dy > 0) return { x, y: y + 1, orient: 'y' };
      return { x, y: y - 2, orient: 'y' };
    }
    if (orient === 'x') {
      if (step.dx > 0) return { x: x + 2, y, orient: 'up' };
      if (step.dx < 0) return { x: x - 1, y, orient: 'up' };
      return { x, y: y + step.dy, orient: 'x' };
    }
    if (step.dy > 0) return { x, y: y + 2, orient: 'up' };
    if (step.dy < 0) return { x, y: y - 1, orient: 'up' };
    return { x: x + step.dx, y, orient: 'y' };
  }

  function supported(level, bridgeMask, footprint) {
    return footprint.every((cell) => isSolid(level, bridgeMask, cell.x, cell.y));
  }

  function emptyEvents() {
    return { bridges: [], shattered: null, split: null, merged: false, fell: null, won: false };
  }

  function ignored(state) {
    return { moved: false, state, from: state, direction: null, events: emptyEvents() };
  }

  function fall(state, events, footprint, reason) {
    state.status = 'fallen';
    events.fell = { reason, cells: footprint.map((cell) => ({ ...cell })) };
  }

  // Soft switches answer to any weight; heavy ones only to the whole block standing on end.
  function pullTriggers(level, state, footprint, standing, events) {
    for (const cell of footprint) {
      const tile = tileAt(level, cell.x, cell.y);
      if (tile !== SOFT_SWITCH && tile !== HEAVY_SWITCH) continue;
      if (tile === HEAVY_SWITCH && !standing) continue;
      for (const action of level.triggers[key(cell.x, cell.y)] || []) {
        const bit = level.bridgeBits[key(action.x, action.y)];
        if (bit === undefined) continue;
        const flag = 1 << bit;
        const wasOpen = (state.bridgeMask & flag) !== 0;
        const open = action.mode === 'on' ? true : action.mode === 'off' ? false : !wasOpen;
        state.bridgeMask = open ? state.bridgeMask | flag : state.bridgeMask & ~flag;
        if (open !== wasOpen) events.bridges.push({ x: action.x, y: action.y, open });
      }
    }
  }

  function mergeCubes(state, events) {
    const [a, b] = state.cubes;
    if (a.x === b.x && Math.abs(a.y - b.y) === 1) {
      state.block = { x: a.x, y: Math.min(a.y, b.y), orient: 'y' };
    } else if (a.y === b.y && Math.abs(a.x - b.x) === 1) {
      state.block = { x: Math.min(a.x, b.x), y: a.y, orient: 'x' };
    } else {
      return;
    }
    state.cubes = null;
    state.active = 0;
    events.merged = true;
  }

  function stepBlock(level, state, step, events) {
    state.block = roll(state.block, step);
    const footprint = blockCells(state.block);
    if (!supported(level, state.bridgeMask, footprint)) {
      fall(state, events, footprint, 'void');
      return;
    }

    const standing = state.block.orient === 'up';
    pullTriggers(level, state, footprint, standing, events);
    if (!supported(level, state.bridgeMask, footprint)) {
      fall(state, events, footprint, 'bridge');
      return;
    }
    if (!standing) return;

    const tile = tileAt(level, state.block.x, state.block.y);
    if (tile === FRAGILE) {
      events.shattered = { x: state.block.x, y: state.block.y };
      fall(state, events, footprint, 'fragile');
      return;
    }
    if (tile === GOAL) {
      state.status = 'won';
      events.won = true;
      return;
    }
    const destinations = level.teleports[key(state.block.x, state.block.y)];
    if (destinations) {
      state.cubes = destinations.map((cell) => ({ ...cell }));
      state.block = null;
      state.active = 0;
      events.split = { from: { x: destinations[0].x, y: destinations[0].y }, cells: state.cubes.map((cube) => ({ ...cube })) };
      mergeCubes(state, events);
    }
  }

  function stepCube(level, state, step, events) {
    const cube = state.cubes[state.active];
    cube.x += step.dx;
    cube.y += step.dy;
    const footprint = [{ ...cube }];
    if (!supported(level, state.bridgeMask, footprint)) {
      fall(state, events, footprint, 'void');
      return;
    }

    pullTriggers(level, state, footprint, false, events);
    if (!supported(level, state.bridgeMask, footprint)) {
      fall(state, events, footprint, 'bridge');
      return;
    }
    // A single cube is swallowed by the goal instead of finishing the stage.
    if (tileAt(level, cube.x, cube.y) === GOAL) {
      fall(state, events, footprint, 'hole');
      return;
    }
    mergeCubes(state, events);
  }

  function move(level, state, direction) {
    if (state.status !== 'playing') return ignored(state);
    if (direction === 'swap') {
      if (!state.cubes) return ignored(state);
      const swapped = cloneState(state);
      swapped.active = state.active === 0 ? 1 : 0;
      return { moved: true, swapped: true, from: state, state: swapped, direction, events: emptyEvents() };
    }

    const step = DIRECTIONS[direction];
    if (!step) return ignored(state);
    const next = cloneState(state);
    next.moves += 1;
    const events = emptyEvents();
    if (next.cubes) stepCube(level, next, step, events);
    else stepBlock(level, next, step, events);
    return { moved: true, from: state, state: next, direction, events };
  }

  return {
    BRIDGE_TILES,
    CLOSED_BRIDGE_TILES,
    DIRECTIONS,
    FRAGILE,
    GOAL,
    HEAVY_SWITCH,
    HEIGHT,
    OPEN_BRIDGE_TILES,
    SOFT_SWITCH,
    STAGE_COUNT,
    TELEPORT,
    VOID,
    WIDTH,
    blockCells,
    bridgeOpen,
    cells,
    createState,
    goalCell,
    indexToCell,
    isBridgeTile,
    isSolid,
    move,
    parseLevel,
    parsePack,
    roll,
    serialize,
    stageByCode,
    tileAt,
  };
});
