// Act 02 figure: the execution-aligned forecast-then-act schedule on one clock. Four lanes share the
// time axis in control steps: the camera, the world model, the VLA and the robot action stream. For a
// chunk that starts at step t, the world model starts at t - h from o_{t-h} and the committed prefix
// M_{t,h}, hands its forecast to the VLA, and the aligned chunk U_t is ready before the playhead
// reaches t, so the action stream never pauses. The pills select a VLA delay d and its calibrated
// horizon h(d) = ceil(1.491 d). The stage widths follow the measured latency ratio: the VLA takes d
// steps and the world model 0.491 d steps.
(function () {
  const { C, el, attr, rich, setRich, text, sym, defs, play, mount, clamp, ease, lerp, fadeIO, passRing, march, cell, paintCell, signal } = PF;
  const root = document.getElementById('fig-schedule');
  if (!root) return;

  const RATIO = 31.3 / 63.7;                                  // world-model share of the VLA delay, 0.491
  const W = 1120, H = 416;
  const svg = mount(root, W, H, 'Execution-aligned schedule: the world model forecasts the observation at step t from the observation at t minus h and the committed action prefix, the VLA plans the next chunk from that forecast, and the chunk is ready before step t so the robot never stalls.');
  const D = defs(svg);

  // Geometry: 12 step columns from t - 7 to t + 5.
  const X0 = 168, CW = 61, U0 = -7, U1 = 5, XT = X0 + (0 - U0) * CW;
  const tx = u => XT + u * CW;
  const CAM = { y: 44, h: 42, w: 50 }, WMY = 130, VLAY = 196, BARH = 38, ACT = { y: 282, h: 46 };
  const PANEL = { x: 928, y: 40, w: 192, h: 288 };

  let d = 3, h = 5;
  const state = () => {
    const wm = RATIO * d, comp = wm + d;
    return { d, h, wm, comp, uS: -h, uW: -h + wm, uE: -h + comp };
  };

  // ---------- Lane labels ----------
  const lane = (y, title, parts) => {
    const t = text(svg, 0, y - 8, title, { class: 't-kick' });
    t.style.fontSize = '13.5px';
    rich(svg, 0, y + 10, parts, { class: 't-small' });
  };
  lane(CAM.y + CAM.h / 2, 'Camera', ['observation ', sym('o')]);
  lane(WMY + BARH / 2, 'World model', [sym('W', 'ϕ'), '  ·  31.3 ms']);
  lane(VLAY + BARH / 2, 'VLA policy', [sym('π', 'θ'), '  ·  63.7 ms']);
  lane(ACT.y + ACT.h / 2, 'Robot', ['one action per step']);

  // Lane rails
  for (const y of [WMY, VLAY]) el('rect', { x: tx(U0), y, width: (U1 - U0) * CW, height: BARH, rx: 10, fill: C.lane }, svg);

  // Step grid and the two boundaries.
  for (let u = U0; u <= U1; u++) el('line', { x1: tx(u), y1: ACT.y + ACT.h + 6, x2: tx(u), y2: ACT.y + ACT.h + 11, stroke: C.grid, 'stroke-width': 1 }, svg);
  const guideS = el('line', { y1: 26, y2: ACT.y + ACT.h + 14, stroke: C.faint, 'stroke-width': 1, 'stroke-dasharray': '2 4' }, svg);
  el('line', { x1: XT, x2: XT, y1: 26, y2: ACT.y + ACT.h + 14, stroke: C.ink, 'stroke-width': 1.2, 'stroke-dasharray': '2 4' }, svg);
  const labS = rich(svg, 0, 14, [sym('t'), ' − ', sym('h')], { class: 't-mid', size: 14 });
  rich(svg, XT, 14, [sym('t')], { class: 't-mid', size: 14 });

  // ---------- Camera lane: one frame per step, each a tiny belt with the ball where it is then ----------
  const frames = [];
  for (let u = U0; u <= U1 - 1; u++) {
    const g = el('g', { transform: `translate(${tx(u) - CAM.w / 2} ${CAM.y})` }, svg);
    el('rect', { width: CAM.w, height: CAM.h, rx: 7, fill: C.paper, stroke: C.grid }, g);
    el('line', { x1: 7, x2: CAM.w - 7, y1: 30, y2: 30, stroke: C.grid, 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    const bx = 11 + (u - U0) / (U1 - 1 - U0) * (CAM.w - 22);
    const ball = el('circle', { cx: bx, cy: 23.5, r: 5, fill: C.faint }, g);
    const ring = el('rect', { x: -2.5, y: -2.5, width: CAM.w + 5, height: CAM.h + 5, rx: 9, fill: 'none', stroke: C.ink, 'stroke-width': 1.8, opacity: 0 }, g);
    frames.push({ u, g, ball, ring, bx });
  }
  // The forecast frame: drawn at step t before the camera gets there.
  const fc = el('g', { transform: `translate(${XT - CAM.w / 2} ${CAM.y})`, opacity: 0 }, svg);
  el('rect', { width: CAM.w, height: CAM.h, rx: 7, fill: C.tint, stroke: C.blue, 'stroke-width': 1.6 }, fc);
  el('line', { x1: 7, x2: CAM.w - 7, y1: 30, y2: 30, stroke: C.blueSoft, 'stroke-width': 2, 'stroke-linecap': 'round' }, fc);
  const fcBall = el('circle', { cy: 23.5, r: 5, fill: 'rgba(0,113,227,0.18)', stroke: C.blue, 'stroke-width': 1.4 }, fc);
  const fcReal = el('circle', { cy: 23.5, r: 5, fill: C.blue, opacity: 0 }, fc);
  attr(fcBall, 'cx', frames.find(f => f.u === 0).bx); attr(fcReal, 'cx', frames.find(f => f.u === 0).bx);
  const labO = rich(svg, 0, CAM.y + CAM.h + 15, [sym('o', 't−h')], { size: 13.5, opacity: 0 });
  const labF = rich(svg, XT + 9, CAM.y + CAM.h + 15, [sym('ô', 't')], { fill: C.blue, size: 14, opacity: 0 });

  // ---------- Stage bars ----------
  const stage = (y, color) => {
    const g = el('g', {}, svg);
    const base = el('rect', { y, height: BARH, rx: 10, fill: C.paper, stroke: C.blueSoft, 'stroke-width': 1.2 }, g);
    const clipId = `${D.id}-clip${y}`;
    const clip = el('rect', { y, height: BARH, rx: 10 }, el('clipPath', { id: clipId }, D.root));
    const fill = el('rect', { y, height: BARH, fill: color, 'clip-path': `url(#${clipId})` }, g);
    const ring = passRing(g, D, { y: y - 3, height: BARH + 6, rx: 12, 'stroke-width': 2 });
    const label = text(g, 0, y + BARH / 2, '', { class: 't-tag t-mid', size: 11.5 });
    return { g, base, clip, fill, ring, label };
  };
  const wm = stage(WMY, C.blueSoft), vla = stage(VLAY, C.blue);
  const slack = el('rect', { y: VLAY + 12, height: BARH - 24, rx: 4, fill: 'none', stroke: C.grid, 'stroke-dasharray': '3 3' }, svg);

  // Connectors and the particles that travel them.
  const wire = (color, w = 1.4) => el('path', { fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const wObs = wire(C.faint), wPre = wire(C.deep), wFc = wire(C.blue), wOut = wire(C.blue), wProj = wire(C.blue, 1.2);
  attr(wProj, 'stroke-dasharray', '2 4');
  // Particles along a polyline given as [[x, y], ...].
  function stream(n, color, r = 2.1) {
    const dots = Array.from({ length: n }, () => el('circle', { r, fill: color, opacity: 0 }, svg));
    return (pts, phase, op) => {
      const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      const total = seg.reduce((a, b) => a + b, 0) || 1;
      dots.forEach((dot, q) => {
        const f = (((phase + q / n) % 1) + 1) % 1;
        let s = f * total, i = 0;
        while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
        const w = seg[i] ? s / seg[i] : 0;
        attr(dot, 'cx', lerp(pts[i][0], pts[i + 1][0], w).toFixed(1));
        attr(dot, 'cy', lerp(pts[i][1], pts[i + 1][1], w).toFixed(1));
        attr(dot, 'opacity', (op * Math.min(1, f / 0.12, (1 - f) / 0.12)).toFixed(2));
      });
    };
  }
  const sObs = stream(2, C.ink2), sPre = stream(3, C.deep), sFc = stream(3, C.blue), sOut = stream(3, C.blue);
  const poly = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const labM = rich(svg, 0, 0, [sym('M', 't,h')], { class: 't-end', fill: C.deep, size: 14, opacity: 0 });
  const labFc = rich(svg, 0, 0, [sym('ô', 't')], { fill: C.blue, size: 14, opacity: 0 });
  const labU = rich(svg, 0, 0, [sym('U', 't')], { fill: C.blue, size: 14, opacity: 0 });

  // ---------- Action stream: one waveform cell per control step ----------
  const cells = [];
  for (let u = U0; u < U1; u++) {
    const c = cell(svg, tx(u) + 3, ACT.y, CW - 6, ACT.h, D.noise, 7);
    attr(c.n, 'opacity', 0);
    const hollow = el('rect', { x: tx(u) + 3, y: ACT.y, width: CW - 6, height: ACT.h, rx: 7, fill: C.paper, stroke: C.grid, 'stroke-dasharray': '3 3' }, svg);
    const now = el('rect', { x: tx(u) + 1.5, y: ACT.y - 1.5, width: CW - 3, height: ACT.h + 3, rx: 8.5, fill: 'none', stroke: C.ink, 'stroke-width': 1.8, opacity: 0 }, svg);
    cells.push({ u, c, hollow, now });
  }
  const val = a => 0.5 + (signal(a * 0.9 + 3) - 0.5) * 1.25;
  // Brackets under the stream.
  const brPre = el('path', { fill: 'none', stroke: C.deep, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, svg);
  const brNew = el('path', { d: `M${tx(0) + 4} ${ACT.y + ACT.h + 16} v5 H${tx(U1) - 4} v-5`, fill: 'none', stroke: C.blue, 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0 }, svg);
  const brPreLab = rich(svg, 0, ACT.y + ACT.h + 36, [], { class: 't-mid t-small' });
  const brNewLab = rich(svg, (tx(0) + tx(U1)) / 2, ACT.y + ACT.h + 36, ['aligned chunk ', sym('U', 't'), ', planned from ', sym('ô', 't')], { class: 't-mid t-small', opacity: 0 });
  brNewLab.style.fill = C.blue;

  // Playhead
  const head = el('g', {}, svg);
  el('line', { y1: 32, y2: ACT.y + ACT.h + 9, stroke: C.ink, 'stroke-width': 1.5 }, head);
  el('path', { d: 'M-5 26 H5 L0 33 Z', fill: C.ink }, head);
  const rider = el('circle', { r: 4.2, fill: '#fff', stroke: C.ink, 'stroke-width': 1.8 }, svg);

  // ---------- Calibration readout ----------
  el('rect', { x: PANEL.x, y: PANEL.y, width: PANEL.w, height: PANEL.h, rx: 18, fill: C.lane }, svg);
  text(svg, PANEL.x + 20, PANEL.y + 28, 'Delay calibration', { class: 't-kick' });
  // h = ceil(1.491 d), with the ceiling brackets drawn as paths so they never depend on a fallback font.
  const eqA = rich(svg, PANEL.x + 20, PANEL.y + 62, [sym('h'), ' ='], { size: 15 });
  const eqB = rich(svg, 0, PANEL.y + 62, [], { size: 15 });
  const eqL = el('path', { fill: 'none', stroke: C.ink, 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const eqR = el('path', { fill: 'none', stroke: C.ink, 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const measure = (t, chars) => { let w = 0; try { w = t.getComputedTextLength(); } catch { w = 0; } return w > 1 ? w : chars * 8.2; };
  function setEq() {
    setRich(eqB, ['1.491 · ', String(d)]);
    const y = PANEL.y + 62, x0 = PANEL.x + 20 + measure(eqA, 3) + 8, wB = measure(eqB, 9), x1 = x0 + 6 + wB + 6;
    attr(eqB, 'x', (x0 + 6).toFixed(1));
    attr(eqL, 'd', `M${(x0 + 4.5).toFixed(1)} ${y - 10} H${x0.toFixed(1)} V${y + 9}`);
    attr(eqR, 'd', `M${(x1 - 4.5).toFixed(1)} ${y - 10} H${x1.toFixed(1)} V${y + 9}`);
  }
  const big = text(svg, PANEL.x + 20, PANEL.y + 106, '', { class: 't-num' });
  big.style.fontSize = '44px';
  const bigUnit = text(svg, 0, PANEL.y + 112, 'steps of foresight', { class: 't-small' });
  const row = (y, parts) => {
    el('line', { x1: PANEL.x + 20, x2: PANEL.x + PANEL.w - 20, y1: y - 18, y2: y - 18, stroke: C.grid }, svg);
    rich(svg, PANEL.x + 20, y, parts, { size: 13 });
    const v = text(svg, PANEL.x + PANEL.w - 20, y, '', { class: 't-end' });
    v.style.fontFamily = 'var(--font-mono)'; v.style.fontSize = '12.5px';
    return v;
  };
  const vComp = row(PANEL.y + 164, [sym('T', 'comp')]);
  const vBudget = row(PANEL.y + 200, [sym('h'), ' ', sym('Δt')]);
  const vStall = row(PANEL.y + 236, [sym('T', 'stall')]);
  vStall.style.fill = C.blue; vStall.style.fontWeight = 600;
  text(svg, PANEL.x + 20, PANEL.y + 268, 'The robot never waits.', { class: 't-small' });

  // Legend
  const LY = H - 14;
  const key = (x, label, attrs) => { el('rect', { x, y: LY - 6, width: 18, height: 12, rx: 3.5, ...attrs }, svg); text(svg, x + 25, LY, label, { class: 't-small' }); };
  key(tx(U0), 'committed action', { fill: C.exec });
  key(tx(U0) + 150, 'world-model forecast', { fill: C.blueSoft });
  key(tx(U0) + 322, 'VLA inference and new chunk', { fill: C.blue });
  key(tx(U0) + 536, 'idle margin', { fill: 'none', stroke: C.grid, 'stroke-dasharray': '3 3' });

  // Everything that depends on the selected delay.
  function layout() {
    const s = state();
    attr(guideS, 'x1', tx(s.uS)); attr(guideS, 'x2', tx(s.uS));
    attr(labS, 'x', tx(s.uS)); attr(labO, 'x', tx(s.uS) + 17);
    for (const [st, a, b, name] of [[wm, s.uS, s.uW, 'WM'], [vla, s.uW, s.uE, 'VLA']]) {
      const x = tx(a) + 1.5, w = tx(b) - tx(a) - 3;
      for (const r of [st.base, st.clip]) { attr(r, 'x', x.toFixed(1)); attr(r, 'width', w.toFixed(1)); }
      attr(st.ring, 'x', (x - 3).toFixed(1)); attr(st.ring, 'width', (w + 6).toFixed(1));
      attr(st.fill, 'x', x.toFixed(1));
      attr(st.label, 'x', (x + w / 2).toFixed(1));
      st.label.textContent = w > 44 ? name : '';
      st.x = x; st.w = w;
    }
    const sx = tx(s.uE) + 3, sw = XT - tx(s.uE) - 6;
    attr(slack, 'x', sx.toFixed(1)); attr(slack, 'width', Math.max(0, sw).toFixed(1));
    attr(slack, 'opacity', sw > 8 ? 1 : 0);
    // Wires
    const xs = tx(s.uS) + 10, xw = tx(s.uW), xe = tx(s.uE);
    s.pObs = [[xs, CAM.y + CAM.h + 4], [xs, WMY - 2]];
    s.pPre = [[xs + 2, ACT.y - 5], [xs + 2, ACT.y - 18], [xs - 24, ACT.y - 18], [xs - 24, WMY + BARH / 2], [xs - 9, WMY + BARH / 2]];
    s.pFc = [[xw - 8, WMY + BARH + 1], [xw - 8, VLAY - 12], [xw + 9, VLAY - 12], [xw + 9, VLAY - 1]];
    s.pOut = [[xe - 9, VLAY + BARH + 1], [xe - 9, ACT.y - 20], [XT + 14, ACT.y - 20], [XT + 14, ACT.y - 4]];
    attr(wObs, 'd', poly(s.pObs)); attr(wPre, 'd', poly(s.pPre)); attr(wFc, 'd', poly(s.pFc)); attr(wOut, 'd', poly(s.pOut));
    attr(wProj, 'd', `M${xw.toFixed(1)} ${WMY - 2} C${xw.toFixed(1)} ${WMY - 26} ${XT} ${CAM.y + CAM.h + 34} ${XT} ${CAM.y + CAM.h + 5}`);
    attr(labM, 'x', xs - 31); attr(labM, 'y', (VLAY + BARH + ACT.y) / 2 + 2);
    attr(labFc, 'x', xw + 16); attr(labFc, 'y', VLAY - 14);
    attr(labU, 'x', XT + 22); attr(labU, 'y', ACT.y - 22);
    attr(brPre, 'd', `M${tx(s.uS) + 4} ${ACT.y + ACT.h + 16} v5 H${XT - 4} v-5`);
    attr(brPreLab, 'x', (tx(s.uS) + XT) / 2);
    setRich(brPreLab, ['committed prefix ', sym('M', 't,h'), h > 2 ? `, ${h} actions` : '']);
    brPreLab.style.fill = C.deep;
    // Readout
    setEq();
    big.textContent = String(h);
    attr(bigUnit, 'x', PANEL.x + 20 + (h >= 10 ? 60 : 34));
    vComp.textContent = `${s.comp.toFixed(2)} Δt`;
    vBudget.textContent = `${h} Δt`;
    vStall.textContent = '0 ms';
    return s;
  }
  let S = layout(), lastT = 0;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setEq);

  const SPAN = 10;
  function render(t) {
    lastT = t;
    const s = S, u = lerp(s.uS - 1.1, 2.9, t / SPAN);
    const wmOn = fadeIO(u, s.uS, s.uW, 0.12), vlaOn = fadeIO(u, s.uW, s.uE, 0.12);
    const wmP = clamp((u - s.uS) / (s.uW - s.uS)), vlaP = clamp((u - s.uW) / (s.uE - s.uW));
    const emitted = ease((u - s.uE) / 0.35), arrived = ease((u - 0) / 0.25);

    // Camera: frames appear as the playhead passes them.
    for (const f of frames) {
      const seen = ease((u - f.u + 0.15) / 0.3);
      attr(f.g, 'opacity', (f.u === 0 ? seen : 0.28 + 0.72 * seen).toFixed(2));
      attr(f.ball, 'opacity', seen.toFixed(2));
      attr(f.ring, 'opacity', f.u === s.uS ? fadeIO(u, s.uS - 0.1, s.uW + 0.4, 0.2).toFixed(2) : 0);
    }
    attr(labO, 'opacity', ease((u - s.uS + 0.2) / 0.3).toFixed(2));
    const fcOn = ease((u - s.uW) / 0.3);
    attr(fc, 'opacity', fcOn.toFixed(2));
    attr(fcReal, 'opacity', arrived.toFixed(2));
    attr(labF, 'opacity', fcOn.toFixed(2));
    attr(wProj, 'opacity', (0.9 * fcOn * (1 - 0.6 * arrived)).toFixed(2));

    // Stages
    attr(wm.fill, 'width', (wm.w * wmP).toFixed(1));
    attr(vla.fill, 'width', (vla.w * vlaP).toFixed(1));
    attr(wm.ring, 'opacity', wmOn.toFixed(2)); march(wm.ring, t, 40);
    attr(vla.ring, 'opacity', vlaOn.toFixed(2)); march(vla.ring, t, 40);
    wm.label.style.fill = wmP > 0.5 ? C.deep : C.muted;
    vla.label.style.fill = vlaP > 0.5 ? '#fff' : C.muted;

    // Wires and particles
    const obsOn = fadeIO(u, s.uS - 0.25, s.uS + 0.5, 0.15), preOn = fadeIO(u, s.uS - 0.15, s.uW, 0.15);
    const fcFlow = fadeIO(u, s.uW - 0.1, s.uW + 0.7, 0.15), outOn = fadeIO(u, s.uE - 0.1, s.uE + 0.8, 0.15);
    attr(wObs, 'opacity', (0.25 + 0.75 * obsOn).toFixed(2));
    attr(wPre, 'opacity', (0.25 + 0.75 * preOn).toFixed(2));
    attr(wFc, 'opacity', (0.25 + 0.75 * Math.max(fcFlow, vlaOn * 0.6)).toFixed(2));
    attr(wOut, 'opacity', (0.25 + 0.75 * Math.max(outOn, emitted)).toFixed(2));
    sObs(s.pObs, t * 1.6, obsOn);
    sPre(s.pPre, t * 1.3, preOn);
    sFc(s.pFc, t * 1.8, fcFlow);
    sOut(s.pOut, t * 1.5, outOn);
    attr(labM, 'opacity', (0.55 + 0.45 * preOn).toFixed(2));
    attr(labFc, 'opacity', fcOn.toFixed(2));
    attr(labU, 'opacity', emitted.toFixed(2));

    // Action stream
    for (const c of cells) {
      const isNew = c.u >= 0, shown = isNew ? ease((u - s.uE - 0.08 * c.u) / 0.3) : 1;
      const done = u >= c.u + 1, running = u >= c.u && u < c.u + 1;
      if (isNew) {
        paintCell(c.c, 0, { op: shown, a: c.u + 0.5, val, half: 0.5 });
        attr(c.hollow, 'opacity', (1 - shown).toFixed(2));
      } else {
        const inPrefix = c.u >= s.uS;
        paintCell(c.c, 0, { exec: true, op: done || running ? 1 : inPrefix ? 0.62 : 0.4, a: c.u + 0.5, val, half: 0.5 });
        attr(c.hollow, 'opacity', 0);
      }
      attr(c.now, 'opacity', running ? 1 : 0);
    }
    attr(brPre, 'opacity', (0.45 + 0.55 * preOn).toFixed(2));
    attr(brNew, 'opacity', emitted.toFixed(2));
    attr(brNewLab, 'opacity', emitted.toFixed(2));

    // Playhead and the point the robot is executing.
    const hx = tx(clamp(u, U0, U1 - 0.02));
    attr(head, 'transform', `translate(${hx.toFixed(1)} 0)`);
    attr(rider, 'cx', hx.toFixed(1));
    attr(rider, 'cy', (ACT.y + 3 + (1 - clamp(val(u))) * (ACT.h - 6)).toFixed(1));
  }

  // Delay pills
  const pills = [...root.querySelectorAll('.schedule-delays button')];
  pills.forEach(btn => btn.addEventListener('click', () => {
    d = Number(btn.dataset.d); h = Number(btn.dataset.h);
    pills.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    S = layout();
    render(lastT);
  }));

  play(root, { duration: SPAN, unitMs: 950, holdMs: 1500, still: 8.6, render });
})();
