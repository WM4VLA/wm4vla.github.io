// Chapter 1. Dual optical viewfinder: the frame the VLA plans from beside the scene at execution time,
// using the real Franka Research 3 camera frames of the four hardware rollouts.
(function () {
  const { $, $$, row, onVisible, pin, reduced } = window.WM;
  const card = $('#vf');
  if (!card) return;
  const DIR = 'assets/img/frames/';
  const M = (v, sub) => `<span class="m">${v}<sub>${sub}</sub></span>`;
  const MODES = {
    sync: {
      file: 'sync', n: 5, rec: '0|Sync', L: (k) => k, R: (k) => k + 1, look: () => 'live',
      tag: () => `${M('o', 't')} · captured · stalled`,
      strip: 'Execution waits for inference', arc: '',
      out: ['Stalled · scene keeps moving', 'Stalled · scene keeps moving', 'Stalled · scene keeps moving', 'Stalled · ball passes'], tone: 'bad',
      verdict: 'Sync uses a fresh image but pauses while the ball keeps moving. The frame it planned from no longer matches the scene when motion restarts.',
    },
    async: {
      file: 'async', n: 4, rec: '0|NaiveAsync', L: (k) => Math.max(1, k - 1), R: (k) => k, look: (k) => (k > 1 ? 'stale' : 'live'),
      tag: (k) => (k > 1 ? `${M('o', 't−d')} · stale frame` : `${M('o', '0')} · first frame`),
      strip: 'Motion continues on a stale frame', arc: 'planned from the stale frame',
      out: ['First chunk · no gap yet', 'Scene has moved on', 'Scene has moved on', 'Stale target · grasps behind'], tone: 'bad',
      verdict: 'Naive Async removes the pauses, yet both its observation and the first actions in the returned chunk are already stale when execution resumes.',
    },
    rtc: {
      file: 'rtc', n: 4, rec: '0|RTC', L: (k) => Math.max(1, k - 1), R: (k) => k, look: (k) => (k > 1 ? 'stale' : 'live'),
      tag: (k) => (k > 1 ? `${M('o', 't−d')} · stale frame` : `${M('o', '0')} · first frame`),
      strip: 'Smooth action boundary, stale frame', arc: 'action prefix known, frame stale',
      out: ['First chunk · no gap yet', 'Smooth boundary · stale view', 'Smooth boundary · stale view', 'Stale target · grasps behind'], tone: 'bad',
      verdict: 'RTC matches the returned chunk to the actions already in progress. It still lacks a fresh visual estimate at that boundary.',
    },
    wm: {
      file: 'wm', n: 5, rec: '0|WM4VLA', L: (k) => k, R: (k) => k, look: () => 'forecast',
      tag: () => `${M('ô', 't')} · 31.3 ms forecast`,
      strip: 'Forecast bridges observation to execution', arc: 'forecast ô at horizon h',
      out: ['Aligned at chunk start', 'Aligned approach', 'Aligned grasp', 'Aligned catch · lifts cleanly'], tone: 'good',
      verdict: 'WM4VLA predicts both camera views at the next chunk start and combines them with the propagated robot state, so the plan and the scene meet at the same step.',
    },
  };
  const STEPS = 4, DWELL = 2100;
  const scrL = $('#vfL'), scrR = $('#vfR'), strip = $('#vfStrip'), play = $('#vfPlay');
  const modeBtns = $$('.vf-bar [data-mode]', card), stepBtns = $$('.vf-steps [data-step]', card);
  let mode = 'wm', step = 1, timer = 0, playing = false, loaded = false;

  function swap(screen, src) {
    const imgs = $$('img', screen), cur = imgs.find((i) => !i.classList.contains('out')), nxt = imgs.find((i) => i !== cur);
    if (cur.getAttribute('src') === src) return;
    const show = () => { nxt.classList.remove('out'); cur.classList.add('out'); nxt.alt = cur.alt; nxt.removeAttribute('aria-hidden'); cur.alt = ''; cur.setAttribute('aria-hidden', 'true'); };
    nxt.onload = show; nxt.onerror = show;
    nxt.src = src;
    if (nxt.complete && nxt.naturalWidth) { nxt.onload = null; show(); }
  }
  function render() {
    const m = MODES[mode], l = m.L(step), r = m.R(step);
    card.dataset.mode = mode; strip.dataset.mode = mode;
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    stepBtns.forEach((b) => { if (+b.dataset.step === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    swap(scrL, `${DIR}${m.file}_${l}.webp`); swap(scrR, `${DIR}${m.file}_${r}.webp`);
    scrL.dataset.look = m.look(step);
    $('#vfLTag').innerHTML = m.tag(step);
    $('#vfLMeta').textContent = `Frame ${l} of ${m.n}`;
    $('#vfRMeta').textContent = `Frame ${r} of ${m.n}`;
    const out = $('#vfRTag'), final = step === STEPS;
    out.dataset.tone = mode === 'wm' ? 'good' : final ? 'bad' : 'idle';
    out.lastElementChild.textContent = m.out[step - 1];
    $('#vfStripK').textContent = m.strip;
    $('#vfArc').textContent = m.arc;
    $('#vfVerdict').textContent = m.verdict;
    const rec = row('tab-real', m.rec);
    if (rec) $('#vfRec').textContent = `${(rec.text[0].match(/\d+\/\d+/) || [''])[0]} · ${rec.text[1]} s`;
    const scan = $('.vf-scan', scrL);
    scan.classList.remove('go');
    if (mode === 'wm' && !reduced) { void scan.offsetWidth; scan.classList.add('go'); }
  }
  function stop() { clearTimeout(timer); playing = false; play.dataset.state = 'paused'; play.setAttribute('aria-label', 'Play the step sequence'); }
  function tick() {
    timer = setTimeout(() => {
      if (step >= STEPS) { stop(); return; }
      step++; render(); tick();
    }, DWELL);
  }
  function start() {
    if (step >= STEPS) { step = 1; render(); }
    clearTimeout(timer); playing = true; play.dataset.state = 'playing'; play.setAttribute('aria-label', 'Pause the step sequence');
    tick();
  }
  function preload() {
    if (loaded) return; loaded = true;
    Object.values(MODES).forEach((m) => { for (let i = 1; i <= m.n; i++) { const im = new Image(); im.src = `${DIR}${m.file}_${i}.webp`; } });
  }

  modeBtns.forEach((b) => b.addEventListener('click', () => {
    preload(); mode = b.dataset.mode;
    if (reduced) { stop(); step = STEPS; render(); } else { step = 1; render(); start(); }
  }));
  stepBtns.forEach((b) => b.addEventListener('click', () => { preload(); stop(); step = +b.dataset.step; render(); }));
  play.addEventListener('click', () => { preload(); if (playing) stop(); else start(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });

  const p = pin('vf');
  if (p) {
    const [pm, pk] = p.split(',');
    if (MODES[pm]) mode = pm;
    step = Math.max(1, Math.min(STEPS, +pk || 1));
    render();
  } else {
    render();
    onVisible(card, () => { preload(); if (reduced) { step = STEPS; render(); } else start(); });
  }
})();
