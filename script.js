(() => {
  const CALL_STEP = 5;
  const PREP_STEP = 5;
  const BREAK_STEP = 15;
  const MIN_TIME = 5;
  const MAX_TIME = 3600;
  const MIN_COUNT = 1;
  const MAX_COUNT = 99;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 100;

  const config = {
    call: 30,
    prep: 15,
    breakTime: 60,
    rounds: 8,
    sets: 1,
  };

  const el = {
    callDisplay: document.getElementById('callDisplay'),
    prepDisplay: document.getElementById('prepDisplay'),
    breakDisplay: document.getElementById('breakDisplay'),
    roundsDisplay: document.getElementById('roundsDisplay'),
    setsDisplay: document.getElementById('setsDisplay'),
    summary: document.getElementById('summary'),
    startBtn: document.getElementById('startBtn'),
    setup: document.getElementById('setup'),
    timer: document.getElementById('timer'),
    done: document.getElementById('done'),
    phaseLabel: document.getElementById('phaseLabel'),
    roundLabel: document.getElementById('roundLabel'),
    callsCounter: document.getElementById('callsCounter'),
    doneCallsCounter: document.getElementById('doneCallsCounter'),
    ringBg: document.getElementById('ringBg'),
    ringProgress: document.getElementById('ringProgress'),
    timeDisplay: document.getElementById('timeDisplay'),
    pauseBtn: document.getElementById('pauseBtn'),
    skipBtn: document.getElementById('skipBtn'),
    resetBtn: document.getElementById('resetBtn'),
    restartBtn: document.getElementById('restartBtn'),
  };

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.ceil(totalSeconds));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function updateSetupDisplay() {
    el.callDisplay.textContent = formatTime(config.call);
    el.prepDisplay.textContent = formatTime(config.prep);
    el.breakDisplay.textContent = formatTime(config.breakTime);
    el.roundsDisplay.textContent = String(config.rounds);
    el.setsDisplay.textContent = String(config.sets);
  }

  function updateCallsCounter() {
    const text = `Calls completed: ${callsCompleted}`;
    el.summary.textContent = text;
    el.callsCounter.textContent = text;
    el.doneCallsCounter.textContent = text;
  }

  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      const action = btn.dataset.action;
      const dir = action === 'inc' ? 1 : -1;

      if (target === 'call') {
        config.call = clamp(config.call + dir * CALL_STEP, MIN_TIME, MAX_TIME);
      } else if (target === 'prep') {
        config.prep = clamp(config.prep + dir * PREP_STEP, MIN_TIME, MAX_TIME);
      } else if (target === 'break') {
        config.breakTime = clamp(config.breakTime + dir * BREAK_STEP, MIN_TIME, MAX_TIME);
      } else if (target === 'rounds') {
        config.rounds = clamp(config.rounds + dir, MIN_COUNT, MAX_COUNT);
      } else if (target === 'sets') {
        config.sets = clamp(config.sets + dir, MIN_COUNT, MAX_COUNT);
      }
      updateSetupDisplay();
    });
  });

  // ---- Random contrast-safe color for the active-call screen ----

  function hslToRgb(h, s, l) {
    s /= 100;
    l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  }

  function relativeLuminance(r, g, b) {
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function randomCallTheme() {
    const hue = Math.floor(Math.random() * 360);
    const sat = 55 + Math.random() * 30; // 55-85%
    const light = 28 + Math.random() * 44; // 28-72%
    const [r, g, b] = hslToRgb(hue, sat, light);
    const bg = `hsl(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${light.toFixed(0)}%)`;

    // WCAG-ish contrast pick: light background gets dark text, dark background gets light text.
    const luminance = relativeLuminance(r, g, b);
    const text = luminance > 0.42 ? '#12121a' : '#f7f7fb';
    const dim = luminance > 0.42 ? 'rgba(18,18,26,0.65)' : 'rgba(247,247,251,0.75)';
    const faint = luminance > 0.42 ? 'rgba(18,18,26,0.18)' : 'rgba(247,247,251,0.22)';

    return { bg, text, dim, faint };
  }

  function applyCallTheme() {
    const theme = randomCallTheme();
    document.body.classList.add('call-active');
    document.body.style.background = theme.bg;
    el.phaseLabel.style.color = theme.text;
    el.roundLabel.style.color = theme.dim;
    el.timeDisplay.style.color = theme.text;
    el.ringProgress.style.stroke = theme.text;
    el.ringBg.style.stroke = theme.faint;
    [el.pauseBtn, el.skipBtn, el.resetBtn].forEach((btn) => {
      btn.style.color = theme.text;
      btn.style.borderColor = theme.faint;
      btn.style.background = 'transparent';
    });
  }

  function clearCallTheme() {
    document.body.classList.remove('call-active');
    document.body.style.background = '';
    el.phaseLabel.style.color = '';
    el.roundLabel.style.color = '';
    el.timeDisplay.style.color = '';
    el.ringBg.style.stroke = '';
    [el.pauseBtn, el.skipBtn, el.resetBtn].forEach((btn) => {
      btn.style.color = '';
      btn.style.borderColor = '';
      btn.style.background = '';
    });
  }

  // ---- Timer engine ----

  let queue = [];
  let currentIndex = 0;
  let remainingMs = 0;
  let phaseDurationMs = 0;
  let running = false;
  let intervalId = null;
  let lastTick = 0;
  let callsCompleted = 0;

  function buildQueue() {
    const q = [];
    for (let s = 1; s <= config.sets; s++) {
      for (let r = 1; r <= config.rounds; r++) {
        q.push({ type: 'call', round: r, set: s, duration: config.call });
        if (r < config.rounds) {
          q.push({ type: 'prep', round: r, set: s, duration: config.prep });
        }
      }
      if (s < config.sets) {
        q.push({ type: 'break', set: s, duration: config.breakTime });
      }
    }
    return q;
  }

  function showScreen(name) {
    el.setup.classList.toggle('hidden', name !== 'setup');
    el.timer.classList.toggle('hidden', name !== 'timer');
    el.done.classList.toggle('hidden', name !== 'done');
    if (name !== 'timer') {
      clearCallTheme();
    }
  }

  function startWorkout() {
    queue = buildQueue();
    currentIndex = 0;
    running = true;
    callsCompleted = 0;
    updateCallsCounter();
    loadPhase(currentIndex);
    showScreen('timer');
    el.pauseBtn.textContent = 'Pause';
    startTicking();
  }

  function loadPhase(index) {
    const phase = queue[index];
    phaseDurationMs = phase.duration * 1000;
    remainingMs = phaseDurationMs;
    renderPhase(phase);
    renderTime();
  }

  function renderPhase(phase) {
    if (phase.type === 'call') {
      el.phaseLabel.textContent = 'CALL';
      el.phaseLabel.className = 'phase-label call';
      applyCallTheme();
    } else if (phase.type === 'prep') {
      el.phaseLabel.textContent = 'PREP AND DIAL';
      el.phaseLabel.className = 'phase-label prep';
      clearCallTheme();
      el.ringProgress.style.stroke = 'var(--prep-color)';
    } else {
      el.phaseLabel.textContent = 'BREAK';
      el.phaseLabel.className = 'phase-label break';
      clearCallTheme();
      el.ringProgress.style.stroke = 'var(--break-color)';
    }

    if (phase.type === 'break') {
      el.roundLabel.textContent = `Set ${phase.set} / ${config.sets} complete`;
    } else {
      const setSuffix = config.sets > 1 ? ` · Set ${phase.set} / ${config.sets}` : '';
      el.roundLabel.textContent = `Round ${phase.round} / ${config.rounds}${setSuffix}`;
    }
  }

  function renderTime() {
    el.timeDisplay.textContent = formatTime(remainingMs / 1000);
    const fraction = phaseDurationMs > 0 ? remainingMs / phaseDurationMs : 0;
    el.ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - fraction));
  }

  function startTicking() {
    lastTick = performance.now();
    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(tick, 100);
  }

  function tick() {
    if (!running) return;
    const now = performance.now();
    const delta = now - lastTick;
    lastTick = now;
    remainingMs -= delta;

    if (remainingMs <= 0) {
      advancePhase();
    } else {
      renderTime();
    }
  }

  function advancePhase() {
    const finishedPhase = queue[currentIndex];
    if (finishedPhase && finishedPhase.type === 'call') {
      callsCompleted += 1;
      updateCallsCounter();
    }

    currentIndex += 1;
    if (currentIndex >= queue.length) {
      finishWorkout();
      return;
    }
    loadPhase(currentIndex);
  }

  function finishWorkout() {
    running = false;
    clearInterval(intervalId);
    intervalId = null;
    showScreen('done');
  }

  function togglePause() {
    running = !running;
    el.pauseBtn.textContent = running ? 'Pause' : 'Resume';
    if (running) {
      lastTick = performance.now();
    }
  }

  function skipPhase() {
    advancePhase();
  }

  function resetWorkout() {
    running = false;
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
    showScreen('setup');
  }

  el.startBtn.addEventListener('click', startWorkout);
  el.pauseBtn.addEventListener('click', togglePause);
  el.skipBtn.addEventListener('click', skipPhase);
  el.resetBtn.addEventListener('click', resetWorkout);
  el.restartBtn.addEventListener('click', () => showScreen('setup'));

  updateSetupDisplay();
  updateCallsCounter();
})();
