(function () {
  'use strict';

  const Core = window.BloxorzCore;
  const Records = window.BloxorzRecords;
  const Layout = window.BloxorzLayout;
  const Render = window.BloxorzRender;
  const Audio = window.BloxorzAudio;

  const PROGRESS_KEY = 'bloxorz-progress-v1';
  const RECORDS_KEY = 'bloxorz-stage-records-v1';
  const ATTEMPTS_KEY = 'bloxorz-stage-attempts-v1';
  const LEVELS_URL = 'levels/levels.json';
  const ROLL_MS = 165;
  const FALL_MS = 620;
  const WIN_MS = 1050;
  // Room for the HUD above and the round controls below. On a wide screen those
  // live in the corners the board never reaches, so the board can grow instead.
  const INSETS = { portrait: { top: 108, bottom: 88 }, landscape: { top: 74, bottom: 68 } };

  const copy = {
    en: {
      moves: 'Moves',
      solved: 'SOLVED',
      campaign: 'CAMPAIGN',
      choose: 'Choose a stage',
      progressBoard: 'PROGRESS',
      levelTime: (stage) => `LEVEL ${stage} TIME`,
      codeLabel: 'Stage code',
      go: 'Go',
      friends: 'FRIENDS',
      global: 'GLOBAL',
      win: 'Nice roll.',
      next: 'Next stage',
      backToStages: 'Choose a stage',
      personalBest: 'Best',
      newRecord: 'First clear recorded',
      firstClear: 'First clear',
      moveLine: (moves) => `${moves} moves ·`,
      cleared: (count) => `Cleared ${count} / ${Records.STAGE_COUNT}`,
      campaignBest: 'Full campaign',
      codeUnknown: 'That code is not in the pack.',
      codeFound: (stage) => `Stage ${stage} unlocked.`,
      noFriends: 'No friend records yet',
      noGlobal: 'No global records yet',
      loading: 'Loading records…',
      stageLabel: (stage) => `Stage ${stage}`,
      soundOn: 'Mute sound',
      soundOff: 'Turn sound on',
      hints: {
        plain: 'Swipe to roll the block into the hole — it only drops in standing on end.',
        soft: 'Round switches fire under any part of the block.',
        heavy: 'X switches only fire with the block standing on end.',
        bridge: 'Switches raise and drop the bridges.',
        fragile: 'Orange tiles crack if the block stands on them.',
        teleport: 'The teleport splits the block in two. Tap a cube or ⇄ to swap.',
      },
    },
    mn: {
      moves: 'Нүүдэл',
      solved: 'ШИЙДЛЭЭ',
      campaign: 'АЯН',
      choose: 'Үе сонго',
      progressBoard: 'ЯВЦ',
      levelTime: (stage) => `${stage}-Р ҮЕИЙН ХУГАЦАА`,
      codeLabel: 'Үеийн код',
      go: 'Очих',
      friends: 'НАЙЗУУД',
      global: 'ДЭЛХИЙ',
      win: 'Гоё эргэлт.',
      next: 'Дараагийн үе',
      backToStages: 'Үе сонгох',
      personalBest: 'Дээд амжилт',
      newRecord: 'Анхны хугацаа хадгалагдлаа',
      firstClear: 'Анх давсан',
      moveLine: (moves) => `${moves} нүүдэл ·`,
      cleared: (count) => `${count} / ${Records.STAGE_COUNT} үе давсан`,
      campaignBest: 'Бүтэн аян',
      codeUnknown: 'Ийм код багцад алга.',
      codeFound: (stage) => `${stage}-р үе нээгдлээ.`,
      noFriends: 'Найзын рекорд хараахан алга',
      noGlobal: 'Global рекорд хараахан алга',
      loading: 'Рекорд ачаалж байна…',
      stageLabel: (stage) => `${stage}-р үе`,
      soundOn: 'Дуу хаах',
      soundOff: 'Дуу нээх',
      hints: {
        plain: 'Шудран блокоо нүх рүү унага — зөвхөн босоо байрлалд л ордог.',
        soft: 'Дугуй товч блокийн аль ч хэсэгт дарагдана.',
        heavy: 'X товч зөвхөн босоо блокийн жинд дарагдана.',
        bridge: 'Товчнууд гүүрийг нээж хаана.',
        fragile: 'Улбар шар хавтан босоо блокийн жинг даахгүй.',
        teleport: 'Телепорт блокийг хоёр хуваана. Шоо дээр дар эсвэл ⇄ товчийг ашигла.',
      },
    },
  };

  const canvas = document.getElementById('board');
  const context = canvas.getContext('2d');
  const boardWrap = document.getElementById('boardWrap');
  const stageNumber = document.getElementById('stageNumber');
  const stageCode = document.getElementById('stageCode');
  const moveCount = document.getElementById('moveCount');
  const stageTimer = document.getElementById('stageTimer');
  const stageHint = document.getElementById('stageHint');
  const soundButton = document.getElementById('soundButton');
  const swapButton = document.getElementById('swapButton');
  const winOverlay = document.getElementById('winOverlay');
  const stageOverlay = document.getElementById('stageOverlay');
  const nextButton = document.getElementById('nextButton');
  const codeForm = document.getElementById('codeForm');
  const codeInput = document.getElementById('codeInput');
  const codeMessage = document.getElementById('codeMessage');
  const sound = Audio.create();

  let sdk = null;
  let language = 'en';
  let t = copy.en;
  let theme = 'light';
  let levels = [];
  let level = null;
  let state = null;
  let stageIndex = 0;
  let view = null;
  let yaw = 0;
  let size = { width: 1, height: 1 };
  let animation = null;
  let frameHandle = 0;
  let queuedMove = null;
  let records = Records.empty();
  let attempts = Records.emptyAttempts();
  let completed = [];
  let unlocked = 1;
  let progressReady = false;
  let pendingProgress = null;
  let progressWrite = null;
  let elapsedMs = 0;
  let startedAt = 0;
  let timerRunning = false;
  let timerHandle = 0;
  let lastAttemptCheckpointAt = 0;
  let leaderboardScope = 'friends';
  const leaderboardCache = { friends: [], global: [] };
  const leaderboardCacheAt = { friends: 0, global: 0 };
  let leaderboardRequest = 0;

  const storage = {
    async get(key) {
      if (sdk?.storage?.get) {
        try { return await sdk.storage.get(key); } catch {}
      }
      return localValue(key);
    },
    async set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
      if (sdk?.storage?.set) return sdk.storage.set(key, value);
    },
  };

  function localValue(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function normalizeProgress(value) {
    const cleared = Array.isArray(value?.completed)
      ? [...new Set(value.completed.filter((stage) => Number.isInteger(stage) && stage >= 1 && stage <= Records.STAGE_COUNT))]
      : [];
    const furthest = cleared.length ? Math.max(...cleared) : 0;
    const current = Number(value?.currentStage);
    return {
      unlocked: Math.min(Records.STAGE_COUNT, Math.max(1, Number(value?.unlocked) || 1, furthest + 1)),
      completed: cleared.sort((a, b) => a - b),
      currentStage: Number.isInteger(current) && current >= 1 && current <= Records.STAGE_COUNT ? current : 1,
      updatedAt: Math.max(0, Number(value?.updatedAt) || 0),
    };
  }

  function mergeProgress(remote, local) {
    const server = normalizeProgress(remote);
    const device = normalizeProgress(local);
    const newest = device.updatedAt > server.updatedAt ? device : server;
    return normalizeProgress({
      unlocked: Math.max(server.unlocked, device.unlocked),
      completed: [...server.completed, ...device.completed],
      currentStage: newest.currentStage,
      updatedAt: Math.max(server.updatedAt, device.updatedAt),
    });
  }

  function persistProgress() {
    pendingProgress = normalizeProgress({
      unlocked,
      completed,
      currentStage: stageIndex + 1,
      updatedAt: Date.now(),
    });
    if (!progressReady || progressWrite) return progressWrite || Promise.resolve();
    progressWrite = (async () => {
      while (pendingProgress) {
        const snapshot = pendingProgress;
        await storage.set(PROGRESS_KEY, snapshot);
        if (pendingProgress === snapshot) pendingProgress = null;
      }
    })().catch(() => {}).finally(() => { progressWrite = null; });
    return progressWrite;
  }

  const recordStorage = {
    async get() {
      const local = localValue(RECORDS_KEY);
      if (!sdk?.cloud?.get) return Records.normalize(local);
      try {
        return Records.merge(await sdk.cloud.get(RECORDS_KEY), local);
      } catch {
        return Records.normalize(local);
      }
    },
    async set(value) {
      const normalized = Records.normalize(value);
      try { localStorage.setItem(RECORDS_KEY, JSON.stringify(normalized)); } catch {}
      if (sdk?.cloud?.set) await sdk.cloud.set(RECORDS_KEY, normalized);
    },
  };

  const attemptStorage = {
    async get() {
      const local = localValue(ATTEMPTS_KEY);
      if (!sdk?.cloud?.get) return Records.normalizeAttempts(local);
      try {
        return Records.mergeAttempts(await sdk.cloud.get(ATTEMPTS_KEY), local);
      } catch {
        return Records.normalizeAttempts(local);
      }
    },
    async set(value) {
      const normalized = Records.normalizeAttempts(value);
      try { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(normalized)); } catch {}
      if (sdk?.cloud?.set) await sdk.cloud.set(ATTEMPTS_KEY, normalized);
    },
  };

  function submitProgress() {
    if (!sdk?.leaderboard?.submit) return Promise.resolve();
    const summary = Records.summary(records);
    const stage = Math.max(unlocked, Records.progressStage(completed, stageIndex + 1));
    return sdk.leaderboard.submit(Records.progressScore(completed, stage), {
      ...Records.leaderboardMetadata(records),
      stage,
      totalFirstMs: summary.totalBestMs,
      totalFirstMoves: summary.totalMoves,
    });
  }

  function hintFor(current) {
    const glyphs = new Set(current.tiles.join(''));
    if (glyphs.has(Core.TELEPORT)) return t.hints.teleport;
    if (glyphs.has(Core.FRAGILE)) return t.hints.fragile;
    if (glyphs.has(Core.HEAVY_SWITCH)) return t.hints.heavy;
    if (glyphs.has(Core.SOFT_SWITCH)) return t.hints.soft;
    if ([...glyphs].some((glyph) => Core.isBridgeTile(glyph))) return t.hints.bridge;
    return t.hints.plain;
  }

  function applyLanguage(value) {
    language = String(value || '').toLowerCase().startsWith('mn') ? 'mn' : 'en';
    t = copy[language];
    document.documentElement.lang = language;
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const value = t[node.dataset.i18n];
      if (typeof value === 'string') node.textContent = value;
    });
    document.querySelectorAll('[data-leaderboard-scope]').forEach((button) => {
      button.textContent = button.dataset.leaderboardScope === 'friends' ? t.friends : t.global;
    });
    paintLeaderboardTitles();
    paintSoundButton();
  }

  function paintSoundButton() {
    const enabled = sound.isEnabled();
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.setAttribute('aria-label', enabled ? t.soundOn : t.soundOff);
    soundButton.classList.toggle('is-muted', !enabled);
    soundButton.querySelector('span').textContent = enabled ? '◖))' : '◖×';
  }

  function elapsed() {
    return timerRunning ? elapsedMs + performance.now() - startedAt : elapsedMs;
  }

  function paintTimer() {
    const duration = elapsed();
    stageTimer.textContent = Records.formatDuration(duration);
    if (timerRunning && Date.now() - lastAttemptCheckpointAt >= 1000) {
      lastAttemptCheckpointAt = Date.now();
      saveAttemptSnapshot({ remote: false });
    }
  }

  function startTimer() {
    if (timerRunning) return;
    startedAt = performance.now();
    timerRunning = true;
    if (!timerHandle) timerHandle = window.setInterval(paintTimer, 60);
  }

  function stopTimer() {
    if (timerRunning) elapsedMs += performance.now() - startedAt;
    timerRunning = false;
    if (timerHandle) window.clearInterval(timerHandle);
    timerHandle = 0;
    paintTimer();
    return elapsedMs;
  }

  function resetTimer() {
    stopTimer();
    elapsedMs = 0;
    paintTimer();
  }

  function attemptElapsed(stage = level?.stage) {
    return attempts.stages[String(stage)]?.elapsedMs || 0;
  }

  function saveAttemptSnapshot({ remote = true } = {}) {
    if (!level || records.stages[String(level.stage)]) return Promise.resolve();
    const duration = elapsed();
    if (duration <= 0) return Promise.resolve();
    attempts = Records.saveAttempt(attempts, level.stage, duration);
    try { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(attempts)); } catch {}
    return remote ? attemptStorage.set(attempts).catch(() => {}) : Promise.resolve();
  }

  function pauseAndSaveAttempt() {
    if (!level) return Promise.resolve();
    stopTimer();
    return saveAttemptSnapshot();
  }

  // The clock belongs to the attempt, so it only runs on a live board.
  function resumeTimer() {
    if (elapsedMs > 0 && state?.status === 'playing' && winOverlay.hidden && stageOverlay.hidden) startTimer();
  }

  function computeView() {
    const inset = INSETS[size.width > size.height ? 'landscape' : 'portrait'];
    const inner = {
      width: size.width,
      height: Math.max(140, size.height - inset.top - inset.bottom),
    };
    view = Layout.fit(level.bounds, inner, { padding: 16, yaw });
    view.originY += inset.top;
  }

  function resize() {
    const rect = boardWrap.getBoundingClientRect();
    size = { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (level) {
      computeView();
      draw();
    }
  }

  function draw() {
    if (!level || !state || !view) return;
    // Read the theme off the document so a host restyle repaints the board too.
    theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    Render.frame(context, { level, state, view, size, theme, animation });
    moveCount.textContent = String(state.moves);
    swapButton.hidden = !state.cubes;
  }

  function scheduleFrame() {
    if (!frameHandle) frameHandle = requestAnimationFrame(step);
  }

  function step(now) {
    frameHandle = 0;
    if (!animation) {
      draw();
      return;
    }
    animation.t = Math.min(1, (now - animation.startedAt) / animation.duration);
    draw();
    if (animation.t < 1) {
      scheduleFrame();
      return;
    }
    const finished = animation;
    animation = null;
    finishAnimation(finished);
  }

  function startAnimation(next) {
    animation = { ...next, t: 0, startedAt: performance.now() };
    scheduleFrame();
  }

  function finishAnimation(finished) {
    if (finished.kind === 'roll') {
      const events = finished.events;
      if (events.fell) {
        sound.play('fall', { shattered: !!events.shattered });
        startAnimation({
          kind: 'fall',
          from: state,
          direction: finished.direction,
          shattered: events.shattered,
          plan: Render.fallPlan(level, state, finished.from, finished.direction, events.fell.reason),
          duration: FALL_MS,
        });
        return;
      }
      sound.play('impact', { upright: state.block?.orient === 'up' });
      if (events.bridges.length) sound.play('switch');
      if (events.split) sound.play('split');
      if (events.merged) sound.play('merge');
      if (events.won) {
        sound.play('portal');
        startAnimation({ kind: 'win', from: state, duration: WIN_MS });
        return;
      }
      draw();
      flushQueue();
      return;
    }
    if (finished.kind === 'fall') {
      restartStage();
      return;
    }
    if (finished.kind === 'win') {
      sound.play('win');
      completeStage();
    }
  }

  function flushQueue() {
    const next = queuedMove;
    queuedMove = null;
    if (next) applyMove(next);
  }

  // Input arrives in camera space; the yaw turns it into a grid roll.
  function applyMove(cameraDirection) {
    if (!level || !state) return;
    if (animation) {
      queuedMove = cameraDirection;
      return;
    }
    if (state.status !== 'playing') return;
    const direction = Layout.gridDirection(cameraDirection, yaw);
    const result = Core.move(level, state, direction);
    if (!result.moved) return;
    if (result.swapped) {
      state = result.state;
      sound.play('ui');
      draw();
      return;
    }
    startTimer();
    const from = result.from;
    const index = from.cubes ? from.active : -1;
    state = result.state;
    sound.play('roll', { cube: !!from.cubes });
    startAnimation({
      kind: 'roll',
      from,
      direction,
      index,
      events: result.events,
      duration: ROLL_MS,
    });
  }

  function selectCubeAt(point) {
    if (!state.cubes) return false;
    const cell = Layout.cellFromPoint(point, view);
    const index = state.cubes.findIndex((cube) => cube.x === cell.x && cube.y === cell.y);
    if (index < 0 || index === state.active) return false;
    state = Core.move(level, state, 'swap').state;
    draw();
    return true;
  }

  function loadStage(index, options = {}) {
    pauseAndSaveAttempt();
    stageIndex = Math.min(levels.length - 1, Math.max(0, index));
    level = levels[stageIndex];
    // Face the stage the way the player has to solve it: spawn in front, goal away.
    yaw = Layout.cameraYaw(level.spawn, Core.goalCell(level));
    state = Core.createState(level);
    animation = null;
    queuedMove = null;
    resetTimer();
    if (!records.stages[String(level.stage)]) elapsedMs = attemptElapsed(level.stage);
    stageNumber.textContent = `${level.stage} / ${Records.STAGE_COUNT}`;
    stageCode.textContent = level.code;
    stageHint.textContent = hintFor(level);
    winOverlay.hidden = true;
    paintTimer();
    paintLeaderboardTitles();
    computeView();
    draw();
    if (options.persist !== false) persistProgress();
    resumeTimer();
  }

  function restartStage() {
    const keepFirstAttempt = !records.stages[String(level.stage)];
    const savedElapsed = elapsed();
    stopTimer();
    state = Core.createState(level);
    animation = null;
    queuedMove = null;
    if (keepFirstAttempt) {
      elapsedMs = savedElapsed;
      saveAttemptSnapshot();
      resumeTimer();
    } else {
      resetTimer();
    }
    draw();
  }

  async function completeStage() {
    const time = stopTimer();
    const result = Records.update(records, level.stage, time, state.moves);
    records = result.records;
    attempts = Records.clearAttempt(attempts, level.stage);
    if (!completed.includes(level.stage)) completed.push(level.stage);
    completed.sort((a, b) => a - b);
    unlocked = Math.min(Records.STAGE_COUNT, Math.max(unlocked, level.stage + 1));

    document.getElementById('winTitle').textContent = t.win;
    document.getElementById('winDetail').textContent = [
      `${t.moveLine(state.moves)} ${Records.formatDuration(time)}`,
      result.isFirstClear || result.isNewBest
        ? t.newRecord
        : `${t.firstClear}: ${Records.formatDuration(result.current.bestMs)}`,
    ].join(' · ');
    nextButton.textContent = stageIndex === levels.length - 1 ? t.backToStages : t.next;
    renderLeaderboardLoading();
    winOverlay.hidden = false;

    await Promise.allSettled([
      persistProgress(),
      recordStorage.set(records),
      attemptStorage.set(attempts),
      submitProgress(),
    ]);
    refreshLeaderboard(true);
  }

  function renderStageGrid() {
    const grid = document.getElementById('stageGrid');
    grid.replaceChildren();
    const summary = Records.summary(records);
    document.getElementById('campaignRecord').textContent = summary.complete
      ? `${t.campaignBest}: ${Records.formatDuration(summary.totalBestMs)}`
      : t.cleared(summary.cleared);
    levels.forEach((entry, index) => {
      const button = document.createElement('button');
      const number = document.createElement('span');
      const best = document.createElement('small');
      const record = records.stages[String(entry.stage)];
      button.type = 'button';
      number.textContent = completed.includes(entry.stage) ? `✓ ${entry.stage}` : String(entry.stage);
      best.textContent = record ? Records.formatDuration(record.bestMs) : '—';
      button.append(number, best);
      button.disabled = entry.stage > unlocked;
      if (completed.includes(entry.stage)) button.classList.add('done');
      if (index === stageIndex) button.classList.add('current');
      button.addEventListener('click', () => {
        stageOverlay.hidden = true;
        loadStage(index);
      });
      grid.appendChild(button);
    });
  }

  function renderLeaderboard(entries) {
    const lists = [document.getElementById('winBoardList'), document.getElementById('stageBoardList')];
    const stageRecords = Records.stageEntries(entries, level?.stage);
    for (const list of lists) {
      list.replaceChildren();
      if (!stageRecords.length) {
        const empty = document.createElement('li');
        empty.className = 'board-empty';
        empty.textContent = leaderboardScope === 'global' ? t.noGlobal : t.noFriends;
        list.appendChild(empty);
        continue;
      }
      stageRecords.slice(0, 50).forEach((entry, index) => {
        const item = document.createElement('li');
        const rank = document.createElement('span');
        const name = document.createElement('b');
        const score = document.createElement('em');
        rank.textContent = String(entry.stageRank || index + 1);
        name.textContent = entry.name || '—';
        score.textContent = Records.formatDuration(entry.milliseconds);
        if (entry.is_me) item.classList.add('is-me');
        item.append(rank, name, score);
        list.appendChild(item);
      });
    }
  }

  function renderLeaderboardLoading() {
    for (const id of ['winBoardList', 'stageBoardList']) {
      const list = document.getElementById(id);
      const item = document.createElement('li');
      item.className = 'board-empty';
      item.textContent = t.loading;
      list.replaceChildren(item);
    }
  }

  function paintLeaderboardTitles() {
    if (!level) return;
    for (const id of ['winBoardTitle', 'stageBoardTitle']) {
      const title = document.getElementById(id);
      if (title) title.textContent = t.levelTime(level.stage);
    }
  }

  async function refreshLeaderboard(force = false) {
    const scope = leaderboardScope;
    const request = ++leaderboardRequest;
    const fetchEntries = scope === 'global' ? sdk?.leaderboard?.top : sdk?.leaderboard?.friends;
    if (!fetchEntries) {
      renderLeaderboard([]);
      return;
    }
    if (!force && Date.now() - leaderboardCacheAt[scope] < 15000) {
      renderLeaderboard(leaderboardCache[scope]);
      return;
    }
    try {
      const entries = await fetchEntries.call(sdk.leaderboard, { limit: 200 });
      if (request !== leaderboardRequest || scope !== leaderboardScope) return;
      leaderboardCache[scope] = Array.isArray(entries) ? entries : [];
      leaderboardCacheAt[scope] = Date.now();
    } catch {
      // Keep whatever the cache already holds.
    }
    if (request === leaderboardRequest && scope === leaderboardScope) {
      renderLeaderboard(leaderboardCache[scope]);
    }
  }

  function openStageMenu() {
    if (timerRunning) stopTimer();
    renderStageGrid();
    codeMessage.textContent = '';
    codeMessage.classList.remove('error');
    renderLeaderboard(leaderboardCache[leaderboardScope]);
    stageOverlay.hidden = false;
    refreshLeaderboard();
  }

  async function initialize(config = {}, connected = false) {
    sdk = connected ? window.Usion || null : null;
    applyLanguage(config.language || sdk?.getLanguage?.() || navigator.language);
    theme = config.theme || sdk?.getTheme?.() || 'light';
    document.documentElement.dataset.theme = theme;

    const pack = await fetch(LEVELS_URL, { cache: 'no-cache' }).then((response) => response.json());
    levels = Core.parsePack(pack);

    const [remoteProgress, savedRecords, savedAttempts] = await Promise.all([
      storage.get(PROGRESS_KEY),
      recordStorage.get(),
      attemptStorage.get(),
    ]);
    const progress = mergeProgress(remoteProgress, localValue(PROGRESS_KEY));
    records = Records.normalize(savedRecords);
    attempts = Records.normalizeAttempts(savedAttempts);
    const recordedStages = Object.keys(records.stages).map(Number);
    completed = [...new Set([...progress.completed, ...recordedStages])].sort((a, b) => a - b);
    const furthestRecord = recordedStages.length ? Math.max(...recordedStages) : 0;
    unlocked = Math.min(Records.STAGE_COUNT, Math.max(progress.unlocked, furthestRecord + 1));
    for (const stage of recordedStages) attempts = Records.clearAttempt(attempts, stage);
    progressReady = true;

    resize();
    loadStage(progress.currentStage - 1, { persist: false });
    persistProgress();
    recordStorage.set(records).catch(() => {});
    attemptStorage.set(attempts).catch(() => {});
    submitProgress().then(() => refreshLeaderboard(true)).catch(() => {});
  }

  document.getElementById('stagesButton').addEventListener('click', openStageMenu);
  soundButton.addEventListener('click', () => {
    const enabled = sound.toggle();
    paintSoundButton();
    if (enabled) sound.play('ui');
  });
  document.getElementById('resetButton').addEventListener('click', () => {
    if (state?.status === 'won') return;
    sound.play('reset');
    restartStage();
  });
  swapButton.addEventListener('click', () => applyMove('swap'));
  document.getElementById('closeStages').addEventListener('click', () => {
    stageOverlay.hidden = true;
    resumeTimer();
  });
  nextButton.addEventListener('click', () => {
    winOverlay.hidden = true;
    if (stageIndex < levels.length - 1) loadStage(stageIndex + 1);
    else openStageMenu();
  });

  document.addEventListener('click', (event) => {
    const scope = event.target.closest('[data-leaderboard-scope]')?.dataset.leaderboardScope;
    if (!scope || scope === leaderboardScope) return;
    leaderboardScope = scope;
    document.querySelectorAll('[data-leaderboard-scope]').forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.leaderboardScope === scope));
    });
    renderLeaderboard(leaderboardCache[scope]);
    refreshLeaderboard();
  });

  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const index = Core.stageByCode(levels, codeInput.value);
    if (index < 0) {
      codeMessage.textContent = t.codeUnknown;
      codeMessage.classList.add('error');
      return;
    }
    codeMessage.classList.remove('error');
    codeMessage.textContent = t.codeFound(index + 1);
    unlocked = Math.min(Records.STAGE_COUNT, Math.max(unlocked, index + 1));
    codeInput.value = '';
    stageOverlay.hidden = true;
    loadStage(index);
  });

  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
  };

  document.addEventListener('keydown', (event) => {
    sound.unlock();
    if (event.target instanceof HTMLInputElement) return;
    if (!winOverlay.hidden || !stageOverlay.hidden) return;
    const move = KEYS[event.key] || KEYS[event.key.toLowerCase?.()];
    if (move) {
      event.preventDefault();
      applyMove(move);
      return;
    }
    if (event.key === ' ' || event.key === 'Shift') {
      event.preventDefault();
      applyMove('swap');
    } else if (event.key.toLowerCase?.() === 'r') {
      restartStage();
    }
  });

  let pointerStart = null;
  canvas.addEventListener('pointerdown', (event) => {
    sound.unlock();
    pointerStart = { x: event.clientX, y: event.clientY, at: performance.now() };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!pointerStart) return;
    const rect = canvas.getBoundingClientRect();
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    const direction = Layout.directionFromVector(dx, dy);
    if (direction) {
      applyMove(direction);
      return;
    }
    selectCubeAt({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  });
  canvas.addEventListener('pointercancel', () => { pointerStart = null; });

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseAndSaveAttempt();
    else resumeTimer();
  });
  window.addEventListener('pagehide', () => {
    stopTimer();
    saveAttemptSnapshot({ remote: false });
  });

  let started = false;
  function startOnce(config, connected) {
    if (started) return;
    started = true;
    initialize(config, connected).catch((error) => {
      stageHint.textContent = String(error?.message || error);
    });
  }

  const isEmbeddedHost = () => !!window.ReactNativeWebView || window.parent !== window;

  function boot(attempt = 0) {
    if (window.Usion?.init) {
      const pending = window.Usion.init((config) => startOnce(config, true), { timeout: 8000 });
      if (pending?.catch) {
        pending.catch(() => {
          if (!isEmbeddedHost()) startOnce({}, false);
        });
      }
    } else if (isEmbeddedHost() || attempt < 100) {
      window.setTimeout(() => boot(attempt + 1), 50);
    } else {
      startOnce({}, false);
    }
  }

  boot();
})();
