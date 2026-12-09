// Chapter 1. Dual optical viewfinder: the frame the VLA plans from beside the scene at execution time,
// using the real Franka Research 3 camera frames of the four hardware rollouts, paired with a 60fps
// optical alignment strip and spring-sliding segmented control.
(function () {
  const { $, $$, el, row, onVisible, pin, reduced, clamp, smoothstep, enhanceSeg } = window.WM;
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

  const STEPS = 4, DWELL = 2250;
  const scrL = $('#vfL'), scrR = $('#vfR'), strip = $('#vfStrip'), play = $('#vfPlay');
  const segEl = $('.vf-bar .seg', card);
  const modeBtns = $$('.vf-bar [data-mode]', card), stepBtns = $$('.vf-steps [data-step]', card);
  const seg = enhanceSeg(segEl, () => modeBtns.find((b) => b.getAttribute('aria-pressed') === 'true'));

  // Inject subtle continuous step progress hairline above the footer.
  const prog = el('div', { class: 'vf-progress', 'aria-hidden': 'true' });
  const progFill = el('span');
  prog.appendChild(progFill);
  const foot = $('.vf-foot', card);
  if (foot) card.insertBefore(prog, foot);

  // Inject HiDPI optical FX canvas onto the alignment strip for live 60fps photon & motion pulses.
  const track = $('.as-track', strip);
  const fxCanvas = el('canvas', { class: 'as-fx', 'aria-hidden': 'true' });
  if (track) track.appendChild(fxCanvas);
  const ctx = fxCanvas.getContext ? fxCanvas.getContext('2d') : null;

  let mode = 'wm', step = 1, playing = false, loaded = false;
  let visible = false, fxRaf = 0, fxLast = 0, fxClock = 0.25, dwellMs = 0;
  let cW = 0, cH = 0, dpr = 1;

  function resizeFx() {
    if (!track || !ctx) return;
    cW = track.clientWidth; cH = track.clientHeight;
    if (!cW || !cH) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.round(cW * dpr);
    fxCanvas.height = Math.round(cH * dpr);
    drawFx();
  }

  function quadPt(x0, y0, cx, cy, x1, y1, u) {
    const a = 1 - u;
    return [a * a * x0 + 2 * a * u * cx + u * u * x1, a * a * y0 + 2 * a * u * cy + u * u * y1];
  }

  function drawFx() {
    if (!ctx || !cW || !cH) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cW, cH);
    const xObs = cW * 0.22, xExec = cW * 0.72, yRail = 79;
    const t = fxClock;

    if (mode === 'wm') {
      // Luminous Horizon Blue photon comet arcing cleanly from observation time to execution boundary.
      const cycle = (t * 0.56) % 1;
      const u = smoothstep(cycle / 0.66);
      const alive = cycle < 0.74 ? Math.min(1, cycle / 0.06, (0.74 - cycle) / 0.1) : 0;
      const yBase = 39, yCtrl = -22, xMid = (xObs + xExec) * 0.5;
      if (alive > 0.01) {
        ctx.lineCap = 'round';
        const N = 18, tail = 0.32;
        for (let i = 0; i < N; i++) {
          const a = Math.max(0, u - tail * (1 - i / N));
          const b = Math.max(0, u - tail * (1 - (i + 1) / N));
          if (b <= a) continue;
          const [x1, y1] = quadPt(xObs, yBase, xMid, yCtrl, xExec, yBase, a);
          const [x2, y2] = quadPt(xObs, yBase, xMid, yCtrl, xExec, yBase, b);
          const w = (i + 1) / N;
          ctx.strokeStyle = `rgba(0, 113, 227, ${(0.72 * w * w * alive).toFixed(3)})`;
          ctx.lineWidth = 1.4 + 2.2 * w;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
        const [hx, hy] = quadPt(xObs, yBase, xMid, yCtrl, xExec, yBase, u);
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 11);
        g.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alive).toFixed(3)})`);
        g.addColorStop(0.32, `rgba(0, 113, 227, ${(0.85 * alive).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0, 113, 227, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2); ctx.fill();
      }
      // Crisp landing ripple ring at the execution boundary dot.
      if (cycle > 0.60 && cycle < 0.98) {
        const lf = (cycle - 0.60) / 0.38;
        const alpha = Math.sin(lf * Math.PI) * 0.55;
        ctx.strokeStyle = `rgba(0, 113, 227, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(xExec, yRail, 6 + 14 * smoothstep(lf), 0, Math.PI * 2); ctx.stroke();
      }
      // Smooth laminar blue wave gliding continuously along the robot-motion rail.
      const rx = ((t * 0.32) % 1) * cW;
      const rg = ctx.createLinearGradient(rx - 52, yRail, rx + 52, yRail);
      rg.addColorStop(0, 'rgba(0, 113, 227, 0)');
      rg.addColorStop(0.5, 'rgba(0, 113, 227, 0.72)');
      rg.addColorStop(1, 'rgba(0, 113, 227, 0)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(Math.max(0, rx - 52), yRail); ctx.lineTo(Math.min(cW, rx + 52), yRail); ctx.stroke();
    } else if (mode === 'sync') {
      // Robot pauses at observation time while a warm terracotta stall ring pulses at xObs.
      const pulse = (t * 0.72) % 1;
      const alpha = Math.sin(pulse * Math.PI) * 0.55;
      ctx.strokeStyle = `rgba(176, 86, 43, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(xObs, yRail, 6 + 13 * smoothstep(pulse), 0, Math.PI * 2); ctx.stroke();
      // Drifting time caret showing the physical world moving on while the arm waits.
      const dx = xObs + ((t * 0.45) % 1) * (xExec - xObs);
      const g = ctx.createRadialGradient(dx, 55, 0, dx, 55, 9);
      g.addColorStop(0, 'rgba(176, 86, 43, 0.52)');
      g.addColorStop(1, 'rgba(176, 86, 43, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(dx, 55, 9, 0, Math.PI * 2); ctx.fill();
    } else {
      // Async / RTC: muted stale echo lagging from observation time while robot motion continues.
      const u = smoothstep(((t * 0.44) % 1));
      const yBase = 39, yCtrl = -22, xMid = (xObs + xExec) * 0.5;
      const [hx, hy] = quadPt(xObs, yBase, xMid, yCtrl, xExec, yBase, u);
      const a = Math.sin(u * Math.PI) * 0.58;
      ctx.fillStyle = `rgba(142, 142, 147, ${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(hx, hy, 3.6, 0, Math.PI * 2); ctx.fill();
      if (mode === 'rtc' && u > 0.86) {
        const lf = (u - 0.86) / 0.14;
        ctx.strokeStyle = `rgba(110, 110, 115, ${(Math.sin(lf * Math.PI) * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(xExec, yRail, 5 + 9 * lf, 0, Math.PI * 2); ctx.stroke();
      }
      const rx = ((t * 0.30) % 1) * cW;
      const rg = ctx.createLinearGradient(rx - 44, yRail, rx + 44, yRail);
      rg.addColorStop(0, 'rgba(142, 142, 147, 0)');
      rg.addColorStop(0.5, 'rgba(142, 142, 147, 0.55)');
      rg.addColorStop(1, 'rgba(142, 142, 147, 0)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(Math.max(0, rx - 44), yRail); ctx.lineTo(Math.min(cW, rx + 44), yRail); ctx.stroke();
    }
  }

  function paintProgress(frac) {
    const overall = clamp(((step - 1) + frac) / STEPS);
    progFill.style.transform = `scaleX(${overall.toFixed(4)})`;
  }

  function tickLoop(now) {
    const dt = fxLast ? Math.min(now - fxLast, 64) : 0;
    fxLast = now;
    if (!document.hidden) {
      fxClock += dt / 1000;
      drawFx();
      if (playing) {
        dwellMs += dt;
        paintProgress(clamp(dwellMs / DWELL));
        if (dwellMs >= DWELL) {
          dwellMs = 0;
          if (step >= STEPS) {
            stop();
            paintProgress(1);
          } else {
            step++;
            render(true);
          }
        }
      }
    }
    if ((visible || playing) && !reduced && !document.hidden) {
      fxRaf = requestAnimationFrame(tickLoop);
    } else {
      fxRaf = 0;
    }
  }

  function syncLoop() {
    const run = (visible || playing) && !reduced && !document.hidden;
    if (run && !fxRaf) { fxLast = 0; fxRaf = requestAnimationFrame(tickLoop); }
    else if (!run && fxRaf) { cancelAnimationFrame(fxRaf); fxRaf = 0; }
  }

  function swap(screen, src) {
    const imgs = $$('img', screen), cur = imgs.find((i) => !i.classList.contains('out')), nxt = imgs.find((i) => i !== cur);
    if (cur.getAttribute('src') === src) return;
    const show = () => {
      nxt.classList.remove('out');
      cur.classList.add('out');
      nxt.alt = cur.alt; nxt.removeAttribute('aria-hidden');
      cur.alt = ''; cur.setAttribute('aria-hidden', 'true');
    };
    nxt.onload = show; nxt.onerror = show;
    nxt.src = src;
    if (nxt.complete && nxt.naturalWidth) { nxt.onload = null; show(); }
  }

  function render(animateSeg) {
    const m = MODES[mode], l = m.L(step), r = m.R(step);
    const modeChanged = card.dataset.mode !== mode;
    card.dataset.mode = mode; strip.dataset.mode = mode;
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    seg.sync(!animateSeg);
    stepBtns.forEach((b) => {
      if (+b.dataset.step === step) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    swap(scrL, `${DIR}${m.file}_${l}.webp`);
    swap(scrR, `${DIR}${m.file}_${r}.webp`);
    scrL.dataset.look = m.look(step);
    $('#vfLTag').innerHTML = m.tag(step);
    $('#vfLMeta').textContent = `Frame ${l} of ${m.n}`;
    $('#vfRMeta').textContent = `Frame ${r} of ${m.n}`;
    const out = $('#vfRTag'), final = step === STEPS;
    out.dataset.tone = mode === 'wm' ? 'good' : final ? 'bad' : 'idle';
    out.lastElementChild.textContent = m.out[step - 1];
    $('#vfStripK').textContent = m.strip;
    $('#vfArc').textContent = m.arc;
    const verdict = $('#vfVerdict');
    if (verdict.textContent !== m.verdict) {
      verdict.textContent = m.verdict;
      if (!reduced && modeChanged) {
        verdict.classList.remove('vf-fade');
        void verdict.offsetWidth;
        verdict.classList.add('vf-fade');
      }
    }
    const rec = row('tab-real', m.rec);
    if (rec) $('#vfRec').textContent = `${(rec.text[0].match(/\d+\/\d+/) || [''])[0]} · ${rec.text[1]} s`;
    const scan = $('.vf-scan', scrL);
    scan.classList.remove('go');
    if (mode === 'wm' && !reduced) { void scan.offsetWidth; scan.classList.add('go'); }
    if (!playing) paintProgress(step === STEPS ? 1 : 0);
    drawFx();
  }

  function stop() {
    playing = false; dwellMs = 0;
    play.dataset.state = 'paused';
    play.setAttribute('aria-label', 'Play the step sequence');
    syncLoop();
  }
  function start() {
    if (step >= STEPS) { step = 1; render(true); }
    playing = true; dwellMs = 0;
    play.dataset.state = 'playing';
    play.setAttribute('aria-label', 'Pause the step sequence');
    paintProgress(0);
    syncLoop();
  }
  function preload() {
    if (loaded) return; loaded = true;
    Object.values(MODES).forEach((m) => {
      for (let i = 1; i <= m.n; i++) { const im = new Image(); im.src = `${DIR}${m.file}_${i}.webp`; }
    });
  }

  modeBtns.forEach((b) => b.addEventListener('click', () => {
    preload(); mode = b.dataset.mode; dwellMs = 0;
    if (reduced) { stop(); step = STEPS; render(false); }
    else { step = 1; render(true); start(); }
  }));
  stepBtns.forEach((b) => b.addEventListener('click', () => {
    preload(); stop(); step = +b.dataset.step; render(true);
    paintProgress(step === STEPS ? 1 : 0);
  }));
  play.addEventListener('click', () => { preload(); if (playing) stop(); else start(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); syncLoop(); });

  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; syncLoop(); }, { threshold: 0.05 }).observe(card);
  }
  let roRaf = 0;
  const qResize = () => { if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; resizeFx(); }); };
  if (typeof ResizeObserver === 'function' && track) new ResizeObserver(qResize).observe(track);
  else addEventListener('resize', qResize, { passive: true });
  resizeFx();

  const p = pin('vf');
  if (p) {
    const [pm, pk] = p.split(',');
    if (MODES[pm]) mode = pm;
    step = Math.max(1, Math.min(STEPS, +pk || 1));
    render(false);
  } else {
    render(false);
    onVisible(card, () => { preload(); if (reduced) { step = STEPS; render(false); } else start(); });
  }
})();
