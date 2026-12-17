(() => {
  'use strict';

  /* ================= Constants and level ================= */
  const TAU = Math.PI * 2, HALF_PI = Math.PI / 2;
  const SPEED = 10;            // tiles per second (constant)
  const GRAVITY = 90;          // tiles per second squared
  const JUMP_V = 21;           // tiles per second at takeoff
  const PAD_V = 27;            // launch speed from a gold jump pad
  const ORB_V = 22.5;          // boost speed from a gold jump orb
  const FIXED_DT = 1 / 240;
  const ROT_SPEED = 13.2;      // cube spin while airborne
  const START = { x: 1, y: 0 };
  const HIT = { x0: 0.14, x1: 0.86, top: 0.92 };       // forgiving player hitbox
  const SPIKE_HIT = { x0: 0.25, x1: 0.75, y0: 0.07, y1: 0.68 };
  const GROUND_MIN = -40, GROUND_MAX = 430, GROUND_BOTTOM = -20;
  const BEST_KEY = 'prism-rush-best-v2';
  const LEGACY_BEST_KEY = 'prism-rush-best-v1';
  const PROGRESS_KEY = 'prism-rush-progress-v1';
  const SKIN_KEY = 'prism-rush-skin-v1';

  const MAPS = window.PRISM_MAPS;

  // Cube skins. Each one unlocks when its map is cleared in normal mode.
  const SKINS = [
    { id: 'prism', name: 'Prism', a: '#7df9ff', b: '#ff6bdc', shape: 'diamond', req: null },
    { id: 'neon', name: 'Neon', a: '#5cffb8', b: '#3ea8ff', shape: 'ring', req: 'neon-grid' },
    { id: 'ember', name: 'Ember', a: '#ffe066', b: '#ff5a3c', shape: 'triangle', req: 'prism-drive' },
    { id: 'mint', name: 'Mint', a: '#c8ff6b', b: '#2de2c4', shape: 'plus', req: 'stairway-sky' },
    { id: 'violet', name: 'Violet', a: '#e0a6ff', b: '#6a5cff', shape: 'square', req: 'violet-vault' },
    { id: 'gold', name: 'Gold', a: '#fff3b0', b: '#ffb020', shape: 'star', req: 'final-circuit' },
  ];

  // Built from the current map: solid rectangles (ground segments and blocks), spike hitboxes, pads and orbs.
  const groundSegs = [];
  const solids = [];
  const hazards = [];
  let map = MAPS[0];
  let checkpoints = [];
  let padList = [];
  let orbList = [];

  function buildMap(index) {
    map = MAPS[index];
    groundSegs.length = 0;
    solids.length = 0;
    hazards.length = 0;
    let cursor = GROUND_MIN;
    for (const [a, b] of map.gaps) {
      if (a > cursor) groundSegs.push({ left: cursor, right: a, top: 0, bottom: GROUND_BOTTOM, ground: true });
      cursor = b;
    }
    if (cursor < GROUND_MAX) groundSegs.push({ left: cursor, right: GROUND_MAX, top: 0, bottom: GROUND_BOTTOM, ground: true });
    solids.push(...groundSegs);
    for (const b of map.blocks) solids.push({ left: b.x, right: b.x + b.w, top: b.top, bottom: 0, ground: false });
    for (const sx of map.spikes) hazards.push({ left: sx + SPIKE_HIT.x0, right: sx + SPIKE_HIT.x1, bottom: SPIKE_HIT.y0, top: SPIKE_HIT.y1 });
    checkpoints = map.checkpoints.map((x) => ({ x }));
    padList = map.pads.map((p) => ({ x: p.x, y: p.y, w: 1, v: PAD_V }));
    orbList = map.orbs.map((o) => ({ x: o.x, y: o.y, v: ORB_V, used: false }));
  }

  /* ================= Small helpers ================= */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mod = (v, m) => ((v % m) + m) % m;
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); };
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const pad2 = (n) => String(n).padStart(2, '0');
  function formatTime(sec) {
    const total = Math.max(0, Math.round(sec * 100));
    const cs = total % 100, s = Math.floor(total / 100) % 60, m = Math.floor(total / 6000);
    return pad2(m) + ':' + pad2(s) + '.' + pad2(cs);
  }
  const hsla = (h, s, l, a) => 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')';
  const hsl = (h, s, l) => 'hsl(' + h + ',' + s + '%,' + l + '%)';
  const reduceMotion = (() => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  })();

  /* ================= Saved best runs (one per map) ================= */
  function readBest(data) {
    if (data && Number.isFinite(data.attempts) && data.attempts >= 1 && Number.isFinite(data.time) && data.time >= 0) {
      return { attempts: Math.floor(data.attempts), time: data.time };
    }
    return null;
  }
  function loadBests() {
    const bests = {};
    try {
      const raw = localStorage.getItem(BEST_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && typeof data === 'object') {
          for (const m of MAPS) {
            const best = readBest(data[m.id]);
            if (best) bests[m.id] = best;
          }
        }
      }
      // Carry a best run from the single-level version over to the first map.
      if (!bests[MAPS[0].id]) {
        const legacy = localStorage.getItem(LEGACY_BEST_KEY);
        if (legacy) {
          const best = readBest(JSON.parse(legacy));
          if (best) bests[MAPS[0].id] = best;
        }
      }
    } catch (e) { /* storage can be unavailable on file:// in some browsers */ }
    return bests;
  }
  function saveBests() {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(game.bests)); } catch (e) { /* ignore */ }
  }
  function loadProgress() {
    const out = {};
    try {
      const data = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
      if (data && typeof data === 'object') {
        for (const m of MAPS) {
          const v = data[m.id];
          if (Number.isFinite(v) && v > 0) out[m.id] = clamp(Math.floor(v), 1, 100);
        }
      }
    } catch (e) { /* ignore */ }
    return out;
  }
  function saveProgress() {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(game.progressBest)); } catch (e) { /* ignore */ }
  }
  function loadSkinId() {
    try { return localStorage.getItem(SKIN_KEY) || SKINS[0].id; } catch (e) { return SKINS[0].id; }
  }
  function mapNameById(id) { const m = MAPS.find((x) => x.id === id); return m ? m.name : ''; }
  function skinUnlocked(s) { return !s.req || !!game.bests[s.req]; }
  function currentSkin() {
    const found = SKINS.find((s) => s.id === game.skinId);
    return found && skinUnlocked(found) ? found : SKINS[0];
  }

  const Sound = window.PrismAudio;

  /* ================= Game state ================= */
  const game = {
    phase: 'ready',            // ready | playing | dying | paused | complete
    practice: false,
    mapIndex: 0,
    attempts: 1,
    runTime: 0,                // active play time for the whole run (all attempts)
    progress: 0,
    bests: loadBests(),
    best: null,
    progressBest: loadProgress(),
    skinId: loadSkinId(),
    deadTimer: 0,
    lastCp: -1,
    nextCp: 0,
    flash: 0,
    flashHue: 290,
    shake: 0,
    accumulator: 0,
    trailTimer: 0,
    jumpCount: 0,
    newBest: false,
    player: { x: START.x, y: 0, vy: 0, grounded: true, rot: 0 },
    camX: 0, camY: 0, leadFrac: 0.66,
  };
  let skin = SKINS[0];
  game.best = game.bests[map.id] || null;
  skin = currentSkin();
  const view = { W: 0, H: 0, DPR: 1, TILE: 70, groundBase: 0, viewW: 16, viewH: 9, portrait: false };
  const visual = { time: 0, last: performance.now() };
  const input = { keys: new Set(), pointers: new Set(), held: false };
  const particles = [];

  /* ================= DOM ================= */
  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), canvas = $('game'), ctx = canvas.getContext('2d');
  const hud = $('hud');
  const screenReady = $('screenReady'), screenComplete = $('screenComplete'), screenPause = $('screenPause');
  const startBtn = $('startBtn'), startLabel = $('startLabel'), practiceReady = $('practiceReady');
  const practiceHud = $('practiceHud'), pauseBtn = $('pauseBtn');
  const resumeBtn = $('resumeBtn'), restartBtn = $('restartBtn'), pauseTitleBtn = $('pauseTitleBtn');
  const againBtn = $('againBtn'), titleBtn = $('titleBtn');
  const attemptVal = $('attemptVal'), bestMini = $('bestMini'), timerEl = $('timer');
  const progressFill = $('progressFill'), progressHead = $('progressHead'), progressPct = $('progressPct'), progressTrack = $('progressTrack');
  const recordLine = $('recordLine');
  const mapList = $('mapList'), mapCount = $('mapCount'), mapMini = $('mapMini');
  const nextBtn = $('nextBtn');
  const finalJumps = $('finalJumps');
  const skinList = $('skinList'), skinName = $('skinName');
  const soundBtns = [$('soundReady'), $('soundHud')];
  const fullBtn = $('fullBtn');
  const completeKicker = $('completeKicker'), completeCopy = $('completeCopy');
  const finalAttempts = $('finalAttempts'), finalTime = $('finalTime'), finalBest = $('finalBest');
  const announcer = $('announcer');
  const hudCache = { attempts: '', time: '', pct: '', best: '' };
  let announceTimer = 0;

  /* ================= UI helpers ================= */
  function announce(message) {
    window.clearTimeout(announceTimer);
    announcer.textContent = '';
    announceTimer = window.setTimeout(() => { announcer.textContent = message; }, 40);
  }
  function blurActive() {
    const el = document.activeElement;
    if (el && el !== document.body && typeof el.blur === 'function') el.blur();
  }
  function isInteractive(el) {
    return !!(el && typeof el.closest === 'function' && el.closest('button, a, input, select, textarea, [role="switch"]'));
  }
  function syncPracticeUI() {
    practiceReady.setAttribute('aria-checked', String(game.practice));
    practiceHud.setAttribute('aria-checked', String(game.practice));
    practiceHud.setAttribute('aria-label', 'Practice mode: ' + (game.practice ? 'on' : 'off'));
    startLabel.textContent = game.practice ? 'Start practice' : 'Start run';
  }
  function tries(n) { return n + (n === 1 ? ' try' : ' tries'); }
  function updateRecordUI() {
    recordLine.textContent = '';
    const pct = game.progressBest[map.id] || 0;
    if (game.best) {
      recordLine.append('Best on ' + map.name + ': ');
      const strong = document.createElement('strong');
      strong.textContent = plural(game.best.attempts, 'attempt');
      recordLine.append(strong, ' in ' + formatTime(game.best.time) + ' · normal mode');
    } else if (pct > 0) {
      recordLine.append(map.name + ': best run reaches ');
      const strong = document.createElement('strong');
      strong.textContent = pct + '%';
      recordLine.append(strong, '. Clear it in normal mode to set a record.');
    } else {
      recordLine.textContent = 'No best run on ' + map.name + ' yet. Finish in normal mode to set one.';
    }
  }
  function updateSoundUI() {
    const on = Sound.isEnabled();
    for (const btn of soundBtns) {
      if (!btn) continue;
      btn.classList.toggle('is-off', !on);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', 'Sound: ' + (on ? 'on' : 'off'));
    }
  }
  function toggleSound() {
    Sound.ensure();
    Sound.toggle();
    updateSoundUI();
    announce('Sound ' + (Sound.isEnabled() ? 'on' : 'off') + '.');
  }
  function updateFullUI() {
    const on = !!document.fullscreenElement;
    fullBtn.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
    fullBtn.title = (on ? 'Exit fullscreen' : 'Fullscreen') + ' (F)';
  }
  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); }
      else if (document.documentElement.requestFullscreen) { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* fullscreen can be blocked by the browser */ }
  }
  function renderSkinList() {
    skinList.textContent = '';
    SKINS.forEach((s) => {
      const locked = !skinUnlocked(s);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'skin-btn';
      b.style.setProperty('--sa', s.a);
      b.style.setProperty('--sb', s.b);
      b.dataset.skin = s.id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(s.id === skin.id));
      b.setAttribute('aria-label', 'Cube skin: ' + s.name + (locked ? ' (locked — clear ' + mapNameById(s.req) + ')' : ''));
      b.title = locked ? 'Locked — clear ' + mapNameById(s.req) + ' to unlock' : s.name;
      if (locked) b.disabled = true;
      else b.tabIndex = s.id === skin.id ? 0 : -1;
      skinList.append(b);
    });
    skinName.textContent = skin.name;
  }
  function chooseSkin(id) {
    if (game.phase !== 'ready') return;
    const s = SKINS.find((x) => x.id === id);
    if (!s || !skinUnlocked(s) || s.id === skin.id) return;
    game.skinId = s.id;
    skin = currentSkin();
    try { localStorage.setItem(SKIN_KEY, game.skinId); } catch (e) { /* ignore */ }
    renderSkinList();
    announce('Cube skin: ' + skin.name + '.');
  }
  function renderMapList() {
    mapList.textContent = '';
    MAPS.forEach((m, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'map-card';
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(i === game.mapIndex));
      card.tabIndex = i === game.mapIndex ? 0 : -1;
      card.dataset.map = String(i);
      const best = game.bests[m.id];
      const bestPct = best ? 100 : (game.progressBest[m.id] || 0);
      card.setAttribute('aria-label', 'Map ' + (i + 1) + ': ' + m.name + '. Difficulty ' + m.difficulty + ' of 5. ' + (best ? 'Cleared in ' + tries(best.attempts) + '.' : bestPct > 0 ? 'Best run ' + bestPct + ' percent. Not cleared yet.' : 'Not cleared yet.'));
      const top = document.createElement('span');
      top.className = 'map-card-top';
      const num = document.createElement('span');
      num.className = 'map-num'; num.textContent = pad2(i + 1);
      const pips = document.createElement('span');
      pips.className = 'map-pips'; pips.setAttribute('aria-hidden', 'true');
      for (let d = 1; d <= 5; d++) {
        const dot = document.createElement('i');
        if (d <= m.difficulty) dot.className = 'on';
        pips.append(dot);
      }
      top.append(num, pips);
      const name = document.createElement('span');
      name.className = 'map-name'; name.textContent = m.name;
      const meta = document.createElement('span');
      meta.className = 'map-meta';
      if (best) {
        meta.append('Cleared · ');
        const b = document.createElement('span');
        b.className = 'map-clear'; b.textContent = tries(best.attempts);
        meta.append(b);
      } else if (bestPct > 0) {
        meta.append('Best run · ');
        const b = document.createElement('span');
        b.className = 'map-progress'; b.textContent = bestPct + '%';
        meta.append(b);
      } else {
        meta.textContent = m.tagline;
      }
      card.append(top, name, meta);
      mapList.append(card);
    });
    mapCount.textContent = (game.mapIndex + 1) + ' / ' + MAPS.length;
  }
  function updateHudLive() {
    const att = pad2(game.attempts);
    if (att !== hudCache.attempts) { attemptVal.textContent = att; hudCache.attempts = att; }
    const timeText = formatTime(game.runTime);
    if (timeText !== hudCache.time) { timerEl.textContent = timeText; hudCache.time = timeText; }
    const prog = clamp(game.phase === 'ready' ? 0 : game.progress, 0, 1);
    const pct = Math.round(prog * 100);
    if (String(pct) !== hudCache.pct) {
      progressPct.textContent = pct + '%';
      progressTrack.setAttribute('aria-valuenow', String(pct));
      hudCache.pct = String(pct);
    }
    progressFill.style.transform = 'scaleX(' + prog.toFixed(4) + ')';
    progressHead.style.left = (prog * 100).toFixed(2) + '%';
    progressHead.style.opacity = prog > 0.002 ? '1' : '0';
    const bestText = game.best ? 'Best ' + plural(game.best.attempts, 'attempt') : 'Best —';
    if (bestText !== hudCache.best) { bestMini.textContent = bestText; hudCache.best = bestText; }
  }
  function applyPhaseUI() {
    stage.dataset.state = game.phase;
    hud.inert = game.phase !== 'playing';
    screenReady.hidden = game.phase !== 'ready';
    screenComplete.hidden = game.phase !== 'complete';
    screenPause.hidden = game.phase !== 'paused';
    if (mapMini.textContent !== map.name) mapMini.textContent = map.name;
    syncPracticeUI();
    updateHudLive();
  }
  function focusWhenShown(el, phase) {
    requestAnimationFrame(() => { if (game.phase === phase) el.focus({ preventScroll: true }); });
  }

  /* ================= Run flow ================= */
  function resetPlayer(x, y) {
    const p = game.player;
    p.x = x; p.y = y; p.vy = 0; p.grounded = true; p.rot = 0;
    game.camY = 0;
    game.trailTimer = 0;
    for (const orb of orbList) orb.used = false;
  }

  function chooseMap(index) {
    if (game.phase !== 'ready' || index < 0 || index >= MAPS.length || index === game.mapIndex) return;
    game.mapIndex = index;
    buildMap(index);
    game.best = game.bests[map.id] || null;
    clearInput();
    particles.length = 0;
    game.progress = 0;
    game.flash = 0;
    game.shake = 0;
    game.attempts = 1;
    game.runTime = 0;
    resetPlayer(START.x, 0);
    updateRecordUI();
    renderMapList();
    applyPhaseUI();
    announce('Map ' + (index + 1) + ': ' + map.name + '. ' + map.tagline);
  }

  function nextMap() {
    if (game.phase !== 'complete' || game.mapIndex + 1 >= MAPS.length) return;
    game.mapIndex++;
    buildMap(game.mapIndex);
    game.best = game.bests[map.id] || null;
    game.progress = 0;
    startRun('Map ' + (game.mapIndex + 1) + ' of ' + MAPS.length + ': ' + map.name + '. Go.');
  }

  function startRun(message) {
    clearInput();
    blurActive();
    game.best = game.bests[map.id] || null;
    game.attempts = 1;
    game.runTime = 0;
    game.progress = 0;
    game.deadTimer = 0;
    game.lastCp = -1;
    game.nextCp = 0;
    game.flash = 0;
    game.shake = 0;
    game.newBest = false;
    game.accumulator = 0;
    game.jumpCount = 0;
    particles.length = 0;
    resetPlayer(START.x, 0);
    game.phase = 'playing';
    Sound.music.start();
    applyPhaseUI();
    visual.last = performance.now();
    announce(message || 'Attempt 1. Go.');
  }

  function respawn() {
    clearInput();
    game.attempts++;
    const useCp = game.practice && game.lastCp >= 0;
    const spawnX = useCp ? checkpoints[game.lastCp].x : START.x;
    particles.length = 0;
    resetPlayer(spawnX, 0);
    game.nextCp = useCp ? game.lastCp + 1 : 0;
    game.flash = 0;
    game.shake = 0;
    game.accumulator = 0;
    game.progress = clamp((spawnX - START.x) / (map.finish - START.x), 0, 1);
    game.phase = 'playing';
    applyPhaseUI();
    visual.last = performance.now();
    announce('Attempt ' + game.attempts + (useCp ? ', from checkpoint ' + (game.lastCp + 1) + '.' : '.'));
  }

  function die(reason) {
    if (game.phase !== 'playing') return;
    game.phase = 'dying';
    game.deadTimer = game.practice ? 0.32 : 0.46;
    const pal = getPalette();
    game.flash = 0.5;
    game.flashHue = pal.hueB;
    game.shake = reduceMotion ? 0 : Math.min(22, view.TILE * 0.24);
    FX().spawnDeathBurst(pal);
    Sound.death();
    // Remember the furthest point reached in normal mode for this map.
    if (!game.practice) {
      const pct = clamp(Math.floor(((game.player.x - START.x) / (map.finish - START.x)) * 100), 0, 99);
      if (pct >= 1 && pct > (game.progressBest[map.id] || 0)) {
        game.progressBest[map.id] = pct;
        saveProgress();
      }
    }
    clearInput();
    applyPhaseUI();
    announce('Attempt ' + game.attempts + ' failed. Restarting.');
  }

  function updateCompleteUI(prevBest, newBest) {
    finalAttempts.textContent = String(game.attempts);
    finalTime.textContent = formatTime(game.runTime);
    finalJumps.textContent = plural(game.jumpCount, 'jump');
    finalBest.className = 'result-best';
    const hasNext = game.mapIndex + 1 < MAPS.length;
    nextBtn.hidden = !hasNext;
    againBtn.className = hasNext ? 'btn btn-ghost' : 'btn btn-primary';
    completeCopy.textContent = map.clear;
    if (game.practice) {
      completeKicker.textContent = 'Practice complete · ' + map.name;
      finalBest.textContent = 'Practice run — no best saved';
    } else {
      completeKicker.textContent = 'Map ' + (game.mapIndex + 1) + ' of ' + MAPS.length + ' · ' + map.name;
      if (newBest) {
        finalBest.className = 'result-best is-new';
        finalBest.textContent = hasNext ? 'New best run' : 'New best run · circuit complete';
      } else {
        finalBest.textContent = prevBest ? 'Best run: ' + plural(prevBest.attempts, 'attempt') + ' in ' + formatTime(prevBest.time) : '';
      }
    }
  }

  function finishRun() {
    if (game.phase !== 'playing') return;
    const prevBest = game.best;
    let newBest = false;
    if (!game.practice) {
      if (!prevBest || game.attempts < prevBest.attempts || (game.attempts === prevBest.attempts && game.runTime < prevBest.time)) {
        game.best = { attempts: game.attempts, time: game.runTime };
        game.bests[map.id] = game.best;
        saveBests();
        newBest = true;
      }
      if ((game.progressBest[map.id] || 0) < 100) {
        game.progressBest[map.id] = 100;
        saveProgress();
      }
    }
    skin = currentSkin();
    game.newBest = newBest;
    game.progress = 1;
    game.phase = 'complete';
    game.flash = 0.32;
    game.flashHue = 68;
    game.shake = 0;
    clearInput();
    updateCompleteUI(prevBest, newBest);
    updateRecordUI();
    FX().spawnCompleteBurst(getPalette());
    Sound.music.stop();
    Sound.complete();
    applyPhaseUI();
    announce(game.practice
      ? 'Level complete in ' + plural(game.attempts, 'attempt') + ' and ' + formatTime(game.runTime) + '. Practice run.'
      : 'Level complete in ' + plural(game.attempts, 'attempt') + ' and ' + formatTime(game.runTime) + '.' + (newBest ? ' New best run.' : ''));
    focusWhenShown(game.mapIndex + 1 < MAPS.length ? nextBtn : againBtn, 'complete');
  }

  function togglePause() {
    if (game.phase === 'playing') {
      game.phase = 'paused';
      game.accumulator = 0;
      clearInput();
      Sound.music.pause();
      applyPhaseUI();
      announce('Paused.');
      focusWhenShown(resumeBtn, 'paused');
    } else if (game.phase === 'paused') {
      game.phase = 'playing';
      game.accumulator = 0;
      clearInput();
      blurActive();
      Sound.music.start();
      visual.last = performance.now();
      applyPhaseUI();
      announce('Resumed.');
    }
  }

  function togglePractice() {
    if (game.phase === 'dying') return;
    game.practice = !game.practice;
    if (game.phase === 'ready') {
      syncPracticeUI();
      announce(game.practice ? 'Practice mode on. Checkpoints will appear in the level.' : 'Practice mode off.');
      return;
    }
    startRun(game.practice ? 'Practice mode on. Run restarted with checkpoints.' : 'Practice mode off. Run restarted.');
  }

  function goTitle() {
    clearInput();
    blurActive();
    particles.length = 0;
    game.attempts = 1;
    game.runTime = 0;
    game.progress = 0;
    game.deadTimer = 0;
    game.lastCp = -1;
    game.nextCp = 0;
    game.flash = 0;
    game.shake = 0;
    game.newBest = false;
    game.accumulator = 0;
    game.jumpCount = 0;
    resetPlayer(START.x, 0);
    Sound.music.stop();
    game.phase = 'ready';
    skin = currentSkin();
    updateRecordUI();
    renderMapList();
    renderSkinList();
    updateSoundUI();
    applyPhaseUI();
    visual.last = performance.now();
    announce('Title screen.');
  }

  /* ================= Input ================= */
  const JUMP_CODES = new Set(['Space', 'KeyW', 'ArrowUp']);
  function clearInput() {
    input.keys.clear();
    input.pointers.clear();
    input.held = false;
  }
  function syncHeld() {
    input.held = input.keys.size > 0 || input.pointers.size > 0;
  }
  function handleJumpPress() {
    if (game.phase === 'ready' || game.phase === 'complete') { startRun(); return; }
    if (game.phase === 'playing') { input.held = true; }
  }

  window.addEventListener('keydown', (e) => {
    if (JUMP_CODES.has(e.code)) {
      // Let Space activate a focused button or switch natively.
      if (e.code === 'Space' && isInteractive(document.activeElement)) return;
      e.preventDefault();
      if (e.repeat) return;
      Sound.ensure();
      input.keys.add(e.code);
      syncHeld();
      handleJumpPress();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (e.repeat) return;
      if (game.phase === 'playing' || game.phase === 'paused') {
        e.preventDefault();
        togglePause();
      }
      return;
    }
    if (e.code === 'KeyM') { if (!e.repeat) toggleSound(); return; }
    if (e.code === 'KeyF') { if (!e.repeat && !isInteractive(document.activeElement)) toggleFullscreen(); return; }
    if (e.code === 'KeyR') {
      if (e.repeat) return;
      if (game.phase === 'playing' || game.phase === 'paused') { e.preventDefault(); Sound.ensure(); startRun('Run restarted.'); }
      return;
    }
    if (game.phase === 'ready' && e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5)) - 1;
      if (n >= 0 && n < MAPS.length && !isInteractive(document.activeElement)) { e.preventDefault(); chooseMap(n); }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (JUMP_CODES.has(e.code)) {
      input.keys.delete(e.code);
      syncHeld();
    }
  });
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractive(e.target)) return;
    if (e.cancelable) e.preventDefault();
    input.pointers.add(e.pointerId);
    syncHeld();
    Sound.ensure();
    handleJumpPress();
  }, { passive: false });
  function endPointer(e) {
    if (input.pointers.delete(e.pointerId)) syncHeld();
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  window.addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });
  window.addEventListener('blur', () => {
    clearInput();
    if (game.phase === 'playing') togglePause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInput();
      if (game.phase === 'playing') togglePause();
    } else {
      visual.last = performance.now();
    }
  });

  // Buttons and switches. Pointer clicks blur after the action so Space jumps next.
  startBtn.addEventListener('click', () => { Sound.ensure(); startRun(); });
  againBtn.addEventListener('click', () => { Sound.ensure(); startRun(); });
  titleBtn.addEventListener('click', () => { goTitle(); });
  pauseBtn.addEventListener('click', () => { togglePause(); });
  resumeBtn.addEventListener('click', () => { togglePause(); });
  restartBtn.addEventListener('click', () => { startRun('Run restarted.'); });
  pauseTitleBtn.addEventListener('click', () => { goTitle(); });
  practiceHud.addEventListener('click', () => { togglePractice(); });
  practiceReady.addEventListener('click', (e) => {
    togglePractice();
    if (e.detail > 0) practiceReady.blur();
  });
  nextBtn.addEventListener('click', () => { Sound.ensure(); nextMap(); });
  for (const btn of soundBtns) {
    if (btn) btn.addEventListener('click', (e) => { toggleSound(); if (e.detail > 0) btn.blur(); });
  }
  fullBtn.addEventListener('click', (e) => { toggleFullscreen(); if (e.detail > 0) fullBtn.blur(); });
  document.addEventListener('fullscreenchange', updateFullUI);
  skinList.addEventListener('click', (e) => {
    const btn = e.target.closest('.skin-btn');
    if (!btn || btn.disabled) return;
    Sound.ensure();
    chooseSkin(btn.dataset.skin);
    if (e.detail > 0) blurActive();
    else {
      const sel = skinList.querySelector('.skin-btn[aria-checked="true"]');
      if (sel) sel.focus({ preventScroll: true });
    }
  });
  skinList.addEventListener('keydown', (e) => {
    const dirs = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    if (!(e.code in dirs)) return;
    e.preventDefault();
    e.stopPropagation();
    const ids = SKINS.filter(skinUnlocked).map((s) => s.id);
    const cur = ids.indexOf(skin.id) >= 0 ? ids.indexOf(skin.id) : 0;
    chooseSkin(ids[(cur + dirs[e.code] + ids.length) % ids.length]);
    const sel = skinList.querySelector('.skin-btn[aria-checked="true"]');
    if (sel) sel.focus({ preventScroll: true });
  });
  mapList.addEventListener('click', (e) => {
    const card = e.target.closest('.map-card');
    if (!card) return;
    Sound.ensure();
    chooseMap(Number(card.dataset.map));
  });
  mapList.addEventListener('keydown', (e) => {
    const dirs = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    if (!(e.code in dirs)) return;
    e.preventDefault();
    e.stopPropagation();
    chooseMap((game.mapIndex + dirs[e.code] + MAPS.length) % MAPS.length);
    const card = mapList.querySelector('.map-card[aria-checked="true"]');
    if (card) card.focus({ preventScroll: true });
  });

  /* ================= Physics (fixed 240 Hz step) ================= */
  function stepGame(dt) {
    if (game.phase !== 'playing') return;
    game.runTime += dt;
    const p = game.player;
    const wasGrounded = p.grounded;

    // Pressing or holding while on a surface launches the jump.
    if (p.grounded && input.held) {
      p.vy = JUMP_V;
      p.grounded = false;
      game.jumpCount++;
      Sound.jump();
      FX().emitJumpDust(p);
    }

    const prevY = p.y;
    p.vy -= GRAVITY * dt;
    p.x += SPEED * dt;
    p.y += p.vy * dt;

    // Vertical resolution: land on top of ground or blocks; bonk the underside of a block.
    let landedTop = -Infinity;
    if (p.vy <= 0) {
      for (const s of solids) {
        if (p.x + HIT.x1 > s.left && p.x + HIT.x0 < s.right && prevY >= s.top - 1e-7 && p.y < s.top && s.top > landedTop) landedTop = s.top;
      }
    }
    if (landedTop > -Infinity) {
      p.y = landedTop;
      p.vy = 0;
    } else if (p.vy > 0) {
      for (const s of solids) {
        if (s.ground) continue;
        if (p.x + HIT.x1 > s.left && p.x + HIT.x0 < s.right && prevY + HIT.top <= s.bottom + 1e-7 && p.y + HIT.top > s.bottom) {
          p.y = s.bottom - HIT.top;
          p.vy = 0;
        }
      }
    }
    p.grounded = landedTop > -Infinity;

    // Gold jump pads launch the cube as soon as it runs over them.
    if (p.grounded) {
      for (const pad of padList) {
        if (p.x + HIT.x1 > pad.x && p.x + HIT.x0 < pad.x + pad.w && Math.abs(p.y - pad.y) < 0.05) {
          p.vy = pad.v;
          p.grounded = false;
          game.jumpCount++;
          Sound.pad();
          FX().emitPadBurst(pad);
          break;
        }
      }
    }

    // Gold jump orbs boost the cube while the jump button is held down.
    if (input.held) {
      for (const orb of orbList) {
        if (orb.used || p.vy > orb.v - 2) continue;
        if (Math.abs(p.x + 0.5 - orb.x) < 0.8 && Math.abs(p.y + 0.5 - orb.y) < 0.8) {
          orb.used = true;
          p.vy = orb.v;
          p.grounded = false;
          game.jumpCount++;
          Sound.orb();
          FX().emitOrbBurst(orb);
          break;
        }
      }
    }

    // Spin while airborne; snap to the nearest quarter turn on landing.
    if (p.grounded) {
      if (!wasGrounded) {
        p.rot = mod(Math.round(p.rot / HALF_PI) * HALF_PI, TAU);
        FX().emitLandingDust(p);
      }
    } else {
      p.rot = mod(p.rot + ROT_SPEED * dt, TAU);
    }

    // Neon trail behind the cube.
    game.trailTimer += dt;
    if (game.trailTimer >= 0.026) {
      game.trailTimer = 0;
      FX().emitTrail(p);
    }

    // Hitting the side of a block or the wall of a gap is fatal.
    for (const s of solids) {
      if (p.x + HIT.x1 > s.left && p.x + HIT.x0 < s.right && p.y < s.top - 0.01 && p.y + HIT.top > s.bottom + 0.01) {
        die(s.ground ? 'gap wall' : 'block side');
        return;
      }
    }
    // Spikes.
    for (const h of hazards) {
      if (p.x + HIT.x1 > h.left && p.x + HIT.x0 < h.right && p.y < h.top && p.y + HIT.top > h.bottom) {
        die('spike');
        return;
      }
    }
    // Falling into a pit.
    if (p.y < -5) { die('pit'); return; }

    game.progress = clamp((p.x - START.x) / (map.finish - START.x), 0, 1);

    // Practice checkpoints: save only when running on the ground at a marker.
    if (game.practice && p.grounded && p.y <= 0.001) {
      while (game.nextCp < checkpoints.length && p.x >= checkpoints[game.nextCp].x) {
        const idx = game.nextCp;
        game.lastCp = idx;
        game.nextCp = idx + 1;
        FX().emitCheckpointPing(checkpoints[idx].x + 0.5, 1.32);
        Sound.checkpoint();
      }
    }

    if (p.x >= map.finish) finishRun();
  }

  /* ================= Canvas, camera, palette ================= */
  function resizeCanvas() {
    const W = Math.max(280, window.innerWidth || document.documentElement.clientWidth || 800);
    const H = Math.max(280, window.innerHeight || document.documentElement.clientHeight || 600);
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    const portrait = H > W * 1.05;
    const TILE = Math.max(26, Math.min(104, Math.min(W / (portrait ? 12 : 16), H / 9.5)));
    const groundBase = H - Math.max(62, Math.min(190, H * 0.19));
    Object.assign(view, { W, H, DPR, TILE, groundBase, viewW: W / TILE, viewH: H / TILE, portrait });
    updateCamera(5);
  }

  function showcaseLead() {
    if (view.W >= 1180) return 0.72;
    if (view.portrait) return 0.6;
    return 0.9;
  }

  function updateCamera(dt) {
    const p = game.player;
    let targetLead = game.leadFrac;
    if (game.phase === 'ready') targetLead = showcaseLead();
    else if (game.phase === 'playing') targetLead = 0.28;
    else if (game.phase === 'complete') targetLead = 0.37;
    const leadRate = game.phase === 'playing' ? 5.5 : 3.2;
    game.leadFrac += (targetLead - game.leadFrac) * (1 - Math.exp(-dt * leadRate));
    let targetY = game.camY;
    if (game.phase === 'ready') targetY = 0;
    else if (game.phase === 'playing' || game.phase === 'dying') targetY = Math.max(0, p.y - 2.1) * 0.9;
    if (game.phase !== 'paused') game.camY += (targetY - game.camY) * (1 - Math.exp(-dt * 5));
    game.camX = p.x - game.leadFrac * view.viewW;
  }

  function getPalette() {
    const phase = game.progress * 1.15 + visual.time * map.hueSpeed;
    const wave = 0.5 - 0.5 * Math.cos(TAU * (phase + 0.06));
    const hueA = map.hueA[0] + (map.hueA[1] - map.hueA[0]) * wave;
    const hueB = (hueA + map.hueB) % 360;
    return { hueA, hueB, wave };
  }

  /* ================= Renderer bridge ================= */
  // Drawing and particles live in js/render.js, loaded right after this file.
  // They read live game state through this bridge of values and getters.
  window.PrismBridge = {
    ctx, view, game, visual, particles, groundSegs, reduceMotion, hsla, hsl, clamp, mod, hash, TAU, START, getPalette,
    get map() { return map; },
    get checkpoints() { return checkpoints; },
    get padList() { return padList; },
    get orbList() { return orbList; },
    get skin() { return skin; },
  };
  const FX = () => window.PrismRenderer;

  /* ================= Main loop ================= */
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - visual.last) / 1000;
    visual.last = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;

    if (game.phase !== 'paused') visual.time += dt;

    if (game.phase === 'playing') {
      game.accumulator += dt;
      let steps = 0;
      while (game.accumulator >= FIXED_DT && game.phase === 'playing' && steps < 16) {
        stepGame(FIXED_DT);
        game.accumulator -= FIXED_DT;
        steps++;
      }
      if (game.accumulator > FIXED_DT) game.accumulator = 0;
    } else {
      game.accumulator = 0;
    }

    if (game.phase !== 'paused') {
      if (game.phase === 'dying') {
        game.deadTimer -= dt;
        if (game.deadTimer <= 0) respawn();
      }
      game.flash = Math.max(0, game.flash - dt * 2);
      if (game.shake > 0) {
        game.shake *= Math.exp(-dt * 10);
        if (game.shake < 0.08) game.shake = 0;
      }
      FX().updateParticles(dt);
    }

    updateCamera(dt);
    if (window.PrismRenderer) window.PrismRenderer.render();
    updateHudLive();
  }

  function init() {
    buildMap(0);
    game.best = game.bests[map.id] || null;
    skin = currentSkin();
    resizeCanvas();
    renderMapList();
    renderSkinList();
    updateSoundUI();
    updateFullUI();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', () => window.setTimeout(resizeCanvas, 80));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeCanvas);
    updateRecordUI();
    applyPhaseUI();
    visual.last = performance.now();
    requestAnimationFrame(frame);
  }

  init();
})();
