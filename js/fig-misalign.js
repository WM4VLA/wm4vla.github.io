// Act 01 figure: two controllers drive the same 7-DoF Panda over one continuously moving conveyor on
// one shared clock (control steps). The left card switches between Naive Async and Sync and the right
// card is WM4VLA. Every pose, ball position and status comes from WMKin.sim(mode, t), a pure function
// of the clock, so the scrubber can move in both directions. The 3D studio is js/wm-robot-scene.js.
// Without WebGL each card draws a flat SVG view of the same state.
(function () {
  const root = document.getElementById('fig-misalign');
  const KIN = window.WMKin;
  if (!root || !KIN || !window.PF) return;
  const { el, play, clamp, attr } = PF;
  const K = KIN.K, SPAN = K.SPAN;
  const STUDIO = window.WMRobotStudio;

  const BASE = {
    async: {
      title: 'Naive Async', sub: 'Keeps moving, plans from a stale frame',
      aria: 'Naive Async: the arm keeps moving but tracks a stale observation and closes behind the ball',
      obs: 'o<sub>t−d</sub>', chip: 'Stale obs', tag: 'stale observation',
    },
    sync: {
      title: 'Sync', sub: 'Fresh frame, stalls during VLA inference',
      aria: 'Sync: the arm freezes during every VLA inference and reaches the belt after the ball has passed',
      obs: 'o<sub>t</sub>', chip: 'Stall', tag: 'last observation',
    },
  };
  let baseMode = 'async';

  const chevron = '<svg class="race-rail-chev" viewBox="0 0 6 10" aria-hidden="true"><path d="M1 1.5 L4.5 5 L1 8.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const cap = (kind, w, html, cls = '') => `<span class="wm-cap${cls}" data-kind="${kind}" style="--w:${w}"><i></i><span>${html}</span></span>`;
  const railHtml = lane => lane.ours
    ? [cap('obs', 0.9, '<span class="m">o<sub>t−h</sub></span>'), cap('wm', 1.5, `WM <small>${K.WM_MS} ms</small>`), cap('vla', 2.3, `VLA <small>${K.VLA_MS} ms</small>`), cap('out', 0.9, '<span class="m">U<sub>t</sub></span>')].join(chevron)
    : [cap('obs', 0.9, `<span class="m">${BASE[baseMode].obs}</span>`), cap('vla', 2.3, `VLA <small>${K.VLA_MS} ms</small>`), cap('out', 0.9, '<span class="m">U<sub>t</sub></span>')].join(chevron)
      + cap('chip', 1, BASE[baseMode].chip, ' is-chip');

  const ticksHtml = [0, 4, 8, 12, 16, 20, 24].map(v => `<span style="left:${(v / SPAN * 100).toFixed(2)}%">${v}</span>`).join('');
  const winLeft = (K.WINDOW[0] / SPAN * 100).toFixed(3), winWidth = ((K.WINDOW[1] - K.WINDOW[0]) / SPAN * 100).toFixed(3);

  const canvas = root.querySelector('.fig-canvas');
  canvas.classList.add('race-studio');
  canvas.innerHTML = `
    <div class="race-scenes"></div>
    <div class="race-timeline">
      <div class="race-timeline-head">
        <span class="race-timeline-title">Shared clock in control steps</span>
        <span class="race-timeline-legend">
          <span><i class="race-key k-wm"></i>WM forecast</span>
          <span><i class="race-key k-vla"></i>VLA inference</span>
          <span><i class="race-key k-stall"></i>Stall</span>
          <span><i class="race-key-win"></i>Grasp window</span>
          <span><i class="race-key-dot"></i>Gripper closes</span>
        </span>
      </div>
      <div class="race-ticks" aria-hidden="true">${ticksHtml}</div>
      <div class="race-tapes"></div>
      <div class="race-win-captions" aria-hidden="true"><span style="left:${((K.WINDOW[0] + K.WINDOW[1]) / 2 / SPAN * 100).toFixed(2)}%">Grasp window</span></div>
    </div>
    <div class="race-player" role="group" aria-label="Comparison playback">
      <div class="race-player-btns">
        <button class="race-icon-btn race-play-btn" type="button" aria-label="Play or pause the comparison">
          <svg class="i-play" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.2 1.8 L10.2 6 L3.2 10.2 Z" fill="currentColor"/></svg>
          <svg class="i-pause" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.2" y="1.8" width="2.4" height="8.4" rx="0.7" fill="currentColor"/><rect x="7.4" y="1.8" width="2.4" height="8.4" rx="0.7" fill="currentColor"/></svg>
        </button>
        <button class="race-icon-btn race-restart" type="button" aria-label="Restart the comparison">
          <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2.6 7a4.4 4.4 0 1 0 1.3-3.1" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M2.6 1.8v2.6h2.6" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="race-scrubber">
        <div class="race-scrub-track">
          <span class="race-scrub-fill"></span>
          <input type="range" min="0" max="${SPAN}" step="0.02" value="0" aria-label="Comparison time in control steps">
        </div>
        <output class="race-elapsed">step 0 / ${SPAN}</output>
      </div>
      <div class="race-views race-speeds" role="group" aria-label="Playback speed">
        <button type="button" data-rate="0.5" aria-pressed="false">0.5×</button>
        <button type="button" data-rate="1" aria-pressed="true">1×</button>
        <button type="button" data-rate="2" aria-pressed="false">2×</button>
      </div>
    </div>`;

  const sceneGrid = canvas.querySelector('.race-scenes');
  const tapesRoot = canvas.querySelector('.race-tapes');
  const LANES = [{ ours: false }, { ours: true }];
  const modeOf = L => L.ours ? 'ours' : baseMode;

  // ---------- Flat SVG view of the same state, used only when the 3D studio is unavailable ----------
  function fallbackScene(viewport, L) {
    viewport.classList.add('is-fallback');
    const svg = el('svg', { class: 'race-fallback', viewBox: '0 0 320 200', 'aria-hidden': 'true' }, viewport);
    const S = 300, X = z => 160 - z * S, Y = y => 176 - y * S, R = K.BALL_R * S;
    const round = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    el('line', { x1: 20, y1: Y(0), x2: 300, y2: Y(0), stroke: '#E8E8ED', 'stroke-width': 1 }, svg);
    // The pedestal and the landing pad sit behind the belt.
    el('rect', { x: X(0) - 15, y: Y(0.27), width: 30, height: 0.27 * S, rx: 10, fill: '#FFFFFF', stroke: '#D2D2D7' }, svg);
    el('rect', { x: X(K.PAD_Z) - 19, y: Y(K.PAD_TOP), width: 38, height: K.PAD_TOP * S, rx: 1.8, fill: '#C8CDD2' }, svg);
    const link = w => { const g = [el('line', { stroke: '#C7C7CC', 'stroke-width': w + 1.6, ...round }, svg), el('line', { stroke: '#FFFFFF', 'stroke-width': w, ...round }, svg)]; return g; };
    const upper = link(10), fore = link(8.5);
    const wrist = el('line', { stroke: '#D2D2D7', 'stroke-width': 6, ...round }, svg);
    const joints = [0, 1].map(() => el('circle', { r: 4.2, fill: '#1D1D1F' }, svg));
    const jaws = el('path', { fill: 'none', stroke: '#1D1D1F', 'stroke-width': 2.2, ...round }, svg);
    el('rect', { x: X(K.Z_ENTRY) - 5, y: Y(K.BELT_TOP), width: X(K.Z_END) - X(K.Z_ENTRY) + 10, height: K.BELT_TOP * S, rx: 5, fill: '#1D4A3E' }, svg);
    for (const z of [K.Z_ENTRY, K.Z_END]) el('circle', { cx: X(z), cy: Y(K.BELT_TOP / 2), r: 3.6, fill: '#B4B9BF' }, svg);
    const mark = L.ours
      ? el('circle', { r: R, fill: 'rgba(0,113,227,0.14)', stroke: '#0071E3', 'stroke-width': 1.3, 'stroke-dasharray': '3 2.4' }, svg)
      : el('circle', { r: R, fill: 'rgba(142,142,147,0.26)', stroke: '#8E8E93', 'stroke-width': 1 }, svg);
    const lead = el('path', { fill: 'none', stroke: '#0071E3', 'stroke-width': 1.3, 'stroke-linecap': 'round' }, svg);
    const ball = el('circle', { r: R, fill: '#C4DC12', stroke: '#9AAE0E', 'stroke-width': 0.8 }, svg);
    const L1 = 0.22 * S, L2 = 0.26 * S, SX = X(0), SY = Y(0.27);
    const f = v => v.toFixed(1);
    const seg = (pair, x1, y1, x2, y2) => pair.forEach(l => { attr(l, 'x1', f(x1)); attr(l, 'y1', f(y1)); attr(l, 'x2', f(x2)); attr(l, 'y2', f(y2)); });
    return {
      ready: Promise.resolve(),
      set(s) {
        const tx = X(s.tool.z), ty = Y(s.tool.y), wy = ty - 0.12 * S;
        const d = clamp(Math.hypot(tx - SX, wy - SY), Math.abs(L1 - L2) + 1, L1 + L2 - 1);
        const a = Math.atan2(wy - SY, tx - SX) - Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) * (tx >= SX ? 1 : -1);
        const ex = SX + L1 * Math.cos(a), ey = SY + L1 * Math.sin(a);
        seg(upper, SX, SY, ex, ey); seg(fore, ex, ey, tx, wy); seg([wrist], tx, wy, tx, ty - 16);
        attr(joints[0], 'cx', f(SX)); attr(joints[0], 'cy', f(SY)); attr(joints[1], 'cx', f(ex)); attr(joints[1], 'cy', f(ey));
        const g = Math.max(1.4, s.finger * S);
        attr(jaws, 'd', `M${f(tx - g)} ${f(ty + 6)} V${f(ty - 15)} H${f(tx + g)} V${f(ty + 6)}`);
        attr(ball, 'cx', f(X(s.ball.z))); attr(ball, 'cy', f(Y(s.ball.y))); attr(ball, 'opacity', s.ball.opacity.toFixed(2));
        const m = L.ours ? s.holo : s.ghost;
        attr(mark, 'opacity', m ? m.opacity.toFixed(2) : 0);
        if (m) { attr(mark, 'cx', f(X(m.z))); attr(mark, 'cy', f(Y(K.BALL_Y))); }
        if (L.ours && s.holo && s.holo.lead > 0.03) {
          const x0 = X(s.ball.z), x1 = X(s.holo.z), y0 = Y(K.BALL_Y + K.BALL_R);
          attr(lead, 'd', `M${f(x0)} ${f(y0)} Q${f((x0 + x1) / 2)} ${f(y0 - s.holo.lead * 170)} ${f(x1)} ${f(y0)}`);
          attr(lead, 'opacity', s.holo.opacity.toFixed(2));
        } else attr(lead, 'opacity', 0);
      },
    };
  }

  // ---------- Cards ----------
  LANES.forEach(L => {
    const card = document.createElement('article');
    card.className = `race-card${L.ours ? ' race-card-ours' : ''}`;
    card.innerHTML = `
      <header class="race-card-heading">
        <div class="race-card-id">
          <h4>${L.ours ? 'WM4VLA' : 'Baseline'}</h4>
          <span class="race-method">${L.ours ? 'Keeps moving, plans from the forecast' : BASE[baseMode].sub}</span>
        </div>
        ${L.ours ? '' : `<div class="race-views race-switch" role="group" aria-label="Baseline controller">
          <button type="button" data-mode="async" aria-pressed="true">Naive Async</button>
          <button type="button" data-mode="sync" aria-pressed="false">Sync</button>
        </div>`}
      </header>
      <div class="race-stage">
        <div class="race-viewport robot-surface" role="img" aria-label="${L.ours ? 'WM4VLA: the arm tracks the moving ball with no stall, grasps it where the forecast placed it and sets it on the landing pad' : BASE[baseMode].aria}">
          <span class="race-loading">Loading studio</span>
          <span class="race-status" data-state="idle">Ready</span>
          <span class="race-tag"><i></i><span class="m">${L.ours ? 'ô<sub>t</sub>' : BASE[baseMode].obs}</span><span class="race-tag-text">${L.ours ? 'forecast' : BASE[baseMode].tag}</span></span>
        </div>
      </div>
      <div class="wm-rail" role="img" aria-label="${L.ours ? 'Pipeline: observation, 31.3 ms world-model forecast, 63.7 ms VLA inference, aligned chunk' : 'Pipeline: observation, 63.7 ms VLA inference, chunk'}">${railHtml(L)}</div>`;
    sceneGrid.appendChild(card);
    L.card = card;
    L.viewport = card.querySelector('.race-viewport');
    L.status = card.querySelector('.race-status');
    L.rail = card.querySelector('.wm-rail');
    L.sc = STUDIO?.mount?.(L.viewport, { onFail: () => { L.sc = fallbackScene(L.viewport, L); if (lastT != null) frame(lastT); } }) || fallbackScene(L.viewport, L);

    const tape = document.createElement('div');
    tape.className = `race-tape${L.ours ? ' race-tape-ours' : ''}`;
    tape.innerHTML = `
      <span class="race-tape-label">${L.ours ? 'WM4VLA' : BASE[baseMode].title}</span>
      <div class="race-tape-track">
        <div class="race-win-layer"><span class="race-win-band" style="left:${winLeft}%;width:${winWidth}%"></span></div>
        <div class="race-tape-cells"></div>
        <div class="race-latch-layer"></div>
        <div class="race-tape-head"></div>
      </div>
      <strong class="race-tape-res"></strong>`;
    tapesRoot.appendChild(tape);
    L.tape = tape;
    L.tapeTrack = tape.querySelector('.race-tape-track');
    L.tapeHead = tape.querySelector('.race-tape-head');
    L.tapeRes = tape.querySelector('.race-tape-res');
    bindLane(L);
  });

  // (Re)build what depends on the controller: rail capsules, tape cells and the latch dot.
  function bindLane(L) {
    const mode = modeOf(L);
    L.caps = {};
    L.rail.querySelectorAll('.wm-cap').forEach(c => { L.caps[c.dataset.kind] = c; });
    const cellsBox = L.tape.querySelector('.race-tape-cells');
    cellsBox.replaceChildren();
    L.cells = KIN.tape(mode).map(([a, b, kind]) => {
      const c = document.createElement('span');
      c.className = `race-tape-cell k-${kind}`;
      c.style.left = `${(a / SPAN * 100).toFixed(4)}%`;
      c.style.width = `${((b - a) / SPAN * 100).toFixed(4)}%`;
      cellsBox.appendChild(c);
      return { c, a, b };
    });
    const tl = KIN.latchTime(mode);
    L.tape.querySelector('.race-latch-layer').innerHTML = `<span class="race-latch-dot ${L.ours ? 'is-hit' : 'is-miss'}" style="left:${(tl / SPAN * 100).toFixed(3)}%"></span>`;
    L.latch = { dot: L.tape.querySelector('.race-latch-dot'), t: tl };
    L.last = {};
  }

  // Baseline switch
  const switchBtns = [...canvas.querySelectorAll('.race-switch button')];
  switchBtns.forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.mode === baseMode) return;
    baseMode = btn.dataset.mode;
    switchBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    const L = LANES[0], B = BASE[baseMode];
    L.card.querySelector('.race-method').textContent = B.sub;
    L.viewport.setAttribute('aria-label', B.aria);
    L.card.querySelector('.race-tag .m').innerHTML = B.obs;
    L.card.querySelector('.race-tag-text').textContent = B.tag;
    L.tape.querySelector('.race-tape-label').textContent = B.title;
    L.rail.innerHTML = railHtml(L);
    bindLane(L);
    frame(lastT ?? 0);
  }));

  // Player wiring
  const slider = canvas.querySelector('.race-scrub-track input');
  const scrubFill = canvas.querySelector('.race-scrub-fill');
  const clockEl = canvas.querySelector('.race-elapsed');
  const speedBtns = [...canvas.querySelectorAll('.race-speeds button')];
  slider.addEventListener('input', () => root.dispatchEvent(new CustomEvent('pf:seek', { detail: Number(slider.value) })));
  canvas.querySelector('.race-play-btn').addEventListener('click', () => root.dispatchEvent(new CustomEvent('pf:toggle')));
  canvas.querySelector('.race-restart').addEventListener('click', () => root.dispatchEvent(new CustomEvent('pf:replay')));
  speedBtns.forEach(btn => btn.addEventListener('click', () => {
    speedBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    root.dispatchEvent(new CustomEvent('pf:rate', { detail: Number(btn.dataset.rate) }));
  }));

  let trackWidth = 0;
  const measure = () => { const w = LANES[0].tapeTrack.getBoundingClientRect().width; if (w > 0) trackWidth = w; };
  if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(LANES[0].tapeTrack);
  measure();

  const setCap = (c, state, fill) => {
    if (!c) return;
    if (c.dataset.state !== state) c.dataset.state = state;
    if (fill != null) c.style.setProperty('--f', fill.toFixed(4));
  };

  let lastT = null;
  function frame(t) {
    lastT = t;
    const dpr = window.devicePixelRatio || 1;
    for (const L of LANES) {
      const mode = modeOf(L), s = KIN.sim(mode, t), st = s.stage, C = L.caps;
      L.sc.set(s);

      const pill = `${s.status[0]}:${s.status[1]}`;
      if (L.last.pill !== pill) {
        L.last.pill = pill;
        L.status.dataset.state = { forecast: 'forecast', hit: 'hit', done: 'done', missed: 'missed', stall: 'stall', stale: 'stale', exec: 'exec' }[s.status[0]];
        L.status.textContent = s.status[1];
      }
      if (L.last.result !== s.result) { L.last.result = s.result; L.tapeRes.textContent = s.result; }

      // Pipeline rail
      if (mode === 'ours') {
        setCap(C.obs, st.cyc < 0.14 ? 'on' : 'idle');
        setCap(C.wm, st.wm < 1 ? 'active' : 'idle', st.wm);
        setCap(C.vla, st.wm >= 1 ? 'active' : 'idle', st.vla);
        setCap(C.out, st.emit ? 'emit' : st.moving ? 'on' : 'idle');
      } else if (mode === 'async') {
        setCap(C.obs, !st.idle && st.vla < 0.2 ? 'on' : 'idle');
        setCap(C.vla, st.idle ? 'idle' : 'active', st.idle ? 0 : st.vla);
        setCap(C.out, st.emit ? 'emit' : st.moving ? 'on' : 'idle');
        setCap(C.chip, st.emit || (!st.idle && st.vla > 0.8) ? 'alert' : 'idle');
      } else {
        setCap(C.obs, st.stalled && st.vla < 0.2 ? 'on' : 'idle');
        setCap(C.vla, st.stalled ? 'active' : 'idle', st.stalled ? st.vla : 0);
        setCap(C.out, st.emit ? 'emit' : st.stalled ? 'idle' : 'on', st.stalled ? 0 : st.exec);
        setCap(C.chip, st.stalled ? 'alert' : 'idle');
      }

      // Timeline
      for (const cell of L.cells) cell.c.style.setProperty('--fill', clamp((t - cell.a) / (cell.b - cell.a)).toFixed(4));
      L.latch.dot.classList.toggle('is-reached', t >= L.latch.t);
      const ratio = Math.min(t, SPAN) / SPAN;
      if (trackWidth > 0) L.tapeHead.style.transform = `translateX(${Math.round(ratio * trackWidth * dpr) / dpr}px)`;
      else L.tapeHead.style.left = `${(ratio * 100).toFixed(3)}%`;
    }
    slider.value = t;
    scrubFill.style.transform = `scaleX(${(Math.min(t, SPAN) / SPAN).toFixed(4)})`;
    const step = Math.min(SPAN, Math.floor(t));
    clockEl.textContent = `step ${step} / ${SPAN}`;
    slider.setAttribute('aria-valuetext', `step ${step} of ${SPAN}`);
  }

  // Start once the studio is ready, or after a short grace period so the clock never hangs on a slow load.
  const ready = Promise.race([
    Promise.all(LANES.map(L => L.sc.ready).filter(Boolean)),
    new Promise(resolve => setTimeout(resolve, 6000)),
  ]);
  play(root, { duration: SPAN, unitMs: 420, holdMs: 2200, still: K.LATCH_P + 0.6, progress: false, ready, render: frame });
})();
