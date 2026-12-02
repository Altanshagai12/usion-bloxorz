(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BloxorzRecords = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STAGE_COUNT = 33;
  const SCORE_PROGRESS_FRACTION = 0.004;
  const COMPLETION_MASK_MAX = (2 ** STAGE_COUNT) - 1;

  function empty() {
    return { version: 2, stages: {} };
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
        firstClearedAt: Math.max(0, Math.round(Number(source?.firstClearedAt) || 0)),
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
    // A stage record is the first successful clear, not a personal best.
    // Once present it is immutable so replaying cannot improve the leaderboard.
    const current = previous || {
      bestMs,
      bestMoves,
      firstClearedAt: Date.now(),
    };
    records.stages[id] = current;
    return {
      records,
      previous,
      current,
      isFirstClear,
      isNewBest: isFirstClear,
    };
  }

  function merge(left, right) {
    let merged = normalize(left);
    const incoming = normalize(right);
    for (let stage = 1; stage <= STAGE_COUNT; stage += 1) {
      const entry = incoming.stages[String(stage)];
      if (!entry) continue;
      const id = String(stage);
      const current = merged.stages[id];
      if (!current) {
        merged.stages[id] = entry;
        continue;
      }
      // If both devices know when the first clear happened, the earlier event
      // wins. Legacy v1 records have no timestamp and remain authoritative.
      if (current.firstClearedAt > 0 && entry.firstClearedAt > 0 && entry.firstClearedAt < current.firstClearedAt) {
        merged.stages[id] = entry;
      }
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

  // Keep Game Center's visible metric as an integer Level N while ensuring
  // every newly-cleared stage is a strictly better score. The sub-cent
  // fraction rounds away in the host UI but makes metadata refresh even for
  // out-of-order clears and the final stage.
  function progressScore(completed, currentStage) {
    const stages = Array.isArray(completed)
      ? [...new Set(completed.filter((stage) => Number.isInteger(stage) && stage >= 1 && stage <= STAGE_COUNT))]
      : [];
    const mask = stages.reduce((sum, stage) => sum + (2 ** (stage - 1)), 0);
    return progressStage(stages, currentStage) + (mask / COMPLETION_MASK_MAX) * SCORE_PROGRESS_FRACTION;
  }

  function leaderboardMetadata(value) {
    const normalized = normalize(value);
    const summaryValue = summary(normalized);
    return {
      format: 'bloxorz-progress-v2',
      cleared: summaryValue.cleared,
      complete: summaryValue.complete,
      totalFirstMs: summaryValue.totalBestMs,
      totalFirstMoves: summaryValue.totalMoves,
      stageFirstMs: summaryValue.stageBestMs,
      stageFirstMoves: Array.from(
        { length: STAGE_COUNT },
        (_, index) => normalized.stages[String(index + 1)]?.bestMoves || null,
      ),
    };
  }

  function stageEntries(entries, stage) {
    const index = Math.max(0, Math.min(STAGE_COUNT - 1, Math.round(Number(stage) || 1) - 1));
    return (Array.isArray(entries) ? entries : [])
      .map((entry) => {
        const milliseconds = Math.round(Number(entry?.metadata?.stageFirstMs?.[index]));
        return Number.isFinite(milliseconds) && milliseconds > 0 ? { ...entry, milliseconds } : null;
      })
      .filter(Boolean)
      .sort((left, right) => left.milliseconds - right.milliseconds)
      .map((entry, rank) => ({ ...entry, stageRank: rank + 1 }));
  }

  function emptyAttempts() {
    return { version: 1, stages: {} };
  }

  function normalizeAttempts(value) {
    const attempts = emptyAttempts();
    if (!value || typeof value !== 'object' || !value.stages || typeof value.stages !== 'object') return attempts;
    for (let stage = 1; stage <= STAGE_COUNT; stage += 1) {
      const source = value.stages[String(stage)];
      const elapsedMs = Math.max(0, Math.round(Number(source?.elapsedMs) || 0));
      if (elapsedMs <= 0) continue;
      attempts.stages[String(stage)] = {
        elapsedMs,
        updatedAt: Math.max(0, Math.round(Number(source?.updatedAt) || 0)),
      };
    }
    return attempts;
  }

  function mergeAttempts(left, right) {
    const merged = normalizeAttempts(left);
    const incoming = normalizeAttempts(right);
    for (let stage = 1; stage <= STAGE_COUNT; stage += 1) {
      const id = String(stage);
      const current = merged.stages[id];
      const candidate = incoming.stages[id];
      if (!candidate) continue;
      if (!current || candidate.elapsedMs > current.elapsedMs) merged.stages[id] = candidate;
    }
    return merged;
  }

  function saveAttempt(value, stage, elapsedMs, updatedAt = Date.now()) {
    const attempts = normalizeAttempts(value);
    const id = String(stage);
    const duration = Math.max(0, Math.round(Number(elapsedMs) || 0));
    if (duration > 0) {
      attempts.stages[id] = {
        elapsedMs: Math.max(duration, attempts.stages[id]?.elapsedMs || 0),
        updatedAt: Math.max(0, Math.round(Number(updatedAt) || 0)),
      };
    }
    return attempts;
  }

  function clearAttempt(value, stage) {
    const attempts = normalizeAttempts(value);
    delete attempts.stages[String(stage)];
    return attempts;
  }

  function formatDuration(milliseconds) {
    const total = Math.max(0, Math.round(Number(milliseconds) || 0));
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const millis = total % 1000;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  }

  return {
    STAGE_COUNT,
    clearAttempt,
    empty,
    emptyAttempts,
    formatDuration,
    leaderboardMetadata,
    merge,
    mergeAttempts,
    normalize,
    normalizeAttempts,
    progressScore,
    progressStage,
    saveAttempt,
    stageEntries,
    summary,
    update,
  };
});
