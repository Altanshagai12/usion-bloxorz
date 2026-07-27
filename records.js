(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BloxorzRecords = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STAGE_COUNT = 33;

  function empty() {
    return { version: 1, stages: {} };
  }

  function normalize(value) {
    const records = empty();
    if (!value || typeof value !== 'object' || !value.stages || typeof value.stages !== 'object') return records;
    for (let stage = 1; stage <= STAGE_COUNT; stage += 1) {
      const source = value.stages[String(stage)];
      const bestMs = Math.round(Number(source?.bestMs));
      const bestMoves = Math.round(Number(source?.bestMoves));
      if (!Number.isFinite(bestMs) || bestMs <= 0) continue;
      records.stages[String(stage)] = {
        bestMs,
        bestMoves: Number.isFinite(bestMoves) && bestMoves > 0 ? bestMoves : 0,
      };
    }
    return records;
  }

  function update(value, stage, elapsedMs, moves) {
    const records = normalize(value);
    const id = String(stage);
    const bestMs = Math.max(1, Math.round(Number(elapsedMs) || 0));
    const bestMoves = Math.max(1, Math.round(Number(moves) || 0));
    const previous = records.stages[id] || null;
    const isFirstClear = !previous;
    const current = {
      bestMs: previous ? Math.min(previous.bestMs, bestMs) : bestMs,
      bestMoves: previous?.bestMoves ? Math.min(previous.bestMoves, bestMoves) : bestMoves,
    };
    records.stages[id] = current;
    return {
      records,
      previous,
      current,
      isFirstClear,
      isNewBest: isFirstClear || current.bestMs < previous.bestMs || current.bestMoves < previous.bestMoves,
    };
  }

  function merge(left, right) {
    let merged = normalize(left);
    const incoming = normalize(right);
    for (let stage = 1; stage <= STAGE_COUNT; stage += 1) {
      const entry = incoming.stages[String(stage)];
      if (entry) merged = update(merged, stage, entry.bestMs, entry.bestMoves).records;
    }
    return merged;
  }

  function summary(value) {
    const records = normalize(value);
    const entries = Array.from({ length: STAGE_COUNT }, (_, index) => records.stages[String(index + 1)] || null);
    const cleared = entries.filter(Boolean).length;
    return {
      cleared,
      complete: cleared === STAGE_COUNT,
      totalBestMs: entries.reduce((sum, entry) => sum + (entry?.bestMs || 0), 0),
      totalMoves: entries.reduce((sum, entry) => sum + (entry?.bestMoves || 0), 0),
      stageBestMs: entries.map((entry) => entry?.bestMs || null),
    };
  }

  // Leaderboard score: how deep into the 33 stages the player has reached.
  function progressStage(completed, currentStage) {
    const cleared = Array.isArray(completed)
      ? completed.filter((stage) => Number.isInteger(stage) && stage >= 1 && stage <= STAGE_COUNT)
      : [];
    const furthest = cleared.length ? Math.max(...cleared) : 0;
    const current = Number.isInteger(currentStage) && currentStage >= 1 && currentStage <= STAGE_COUNT ? currentStage : 1;
    return Math.min(STAGE_COUNT, Math.max(1, current, furthest + 1));
  }

  function formatDuration(milliseconds) {
    const total = Math.max(0, Math.round(Number(milliseconds) || 0));
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const millis = total % 1000;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  }

  return { STAGE_COUNT, empty, formatDuration, merge, normalize, progressStage, summary, update };
});
