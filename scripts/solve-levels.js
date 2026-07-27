'use strict';

const Core = require('../game-core.js');
const { loadLevels } = require('../level-source.js');

const MOVES = ['up', 'down', 'left', 'right', 'swap'];

// Breadth-first search over (block pose, bridge mask) — the whole state space of a stage.
function solve(level, limit = 4_000_000) {
  const start = Core.createState(level);
  const queue = [{ state: start, path: [] }];
  const seen = new Set([Core.serialize(start)]);
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head];
    for (const direction of MOVES) {
      const result = Core.move(level, node.state, direction);
      if (!result.moved) continue;
      const next = result.state;
      if (next.status === 'fallen') continue;
      const path = node.path.concat(direction);
      if (next.status === 'won') return { solved: true, path, explored: seen.size };
      const id = Core.serialize(next);
      if (seen.has(id)) continue;
      seen.add(id);
      if (seen.size > limit) return { solved: false, explored: seen.size, reason: 'state limit' };
      queue.push({ state: next, path });
    }
  }
  return { solved: false, explored: seen.size, reason: 'exhausted' };
}

function main() {
  const levels = Core.parsePack(loadLevels());
  const wanted = Number(process.argv[2]);
  const targets = Number.isInteger(wanted) ? levels.filter((level) => level.stage === wanted) : levels;
  let failed = 0;
  for (const level of targets) {
    const started = process.hrtime.bigint();
    const result = solve(level);
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (result.solved) {
      console.log(
        `stage ${String(level.stage).padStart(2)} ${level.code}  ${String(result.path.length).padStart(3)} moves`
        + `  ${String(result.explored).padStart(7)} states  ${ms.toFixed(0)}ms`,
      );
    } else {
      failed += 1;
      console.error(`stage ${level.stage} ${level.code}  UNSOLVABLE (${result.reason}, ${result.explored} states)`);
    }
  }
  if (failed) {
    console.error(`${failed} stage(s) could not be solved.`);
    process.exitCode = 1;
  } else {
    console.log(`All ${targets.length} stage(s) solvable.`);
  }
}

module.exports = { solve };

if (require.main === module) main();
