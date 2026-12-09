// Act 02: Execution-aligned forecast-then-act pipeline (Eq. 1 & 2).
// Shows how robot execution of committed prefix M_{t,h} overlaps cleanly with serial
// 31.3 ms World Model forecasting (o_{t-h} -> o_hat_t) and 63.7 ms VLA planning (o_hat_t -> U_t),
// dynamically adapting to calibrated (d, h) pairs: (1,2), (2,3), (3,5), (4,6).
(function () {
  const { C, clamp, ease, el, attr, rich, setRich, text, sym, defs, passRing, march, flow, play, mount } = WM;
  const root = document.getElementById('fig-schedule');
  if (!root) return;

  const W = 1040, H = 372;
  const svg = mount(root, W, H, 'Execution-aligned WM4VLA schedule: committed robot execution runs in parallel with 31.3 ms world-model forecasting followed by 63.7 ms VLA chunk generation so the next action chunk arrives precisely at step t.');
  const D = defs(svg);

  let curD = 2, curH = 3;

  // Layout grid coordinates
  const LX = 186, RX = 988, TW = RX - LX;
  const Y_EXEC = 64, Y_WM = 178, Y_VLA = 278;

  // Lane titles on left
  text(svg, 24, Y_EXEC, 'Robot execution', { class: 't-title' });
  text(svg, 24, Y_EXEC + 20, 'Committed actions & camera', { class: 't-small' });

  text(svg, 24, Y_WM, 'World model', { class: 't-title', fill: C.blue });
  rich(svg, 24, Y_WM + 20, [sym('W', 'φ'), ' · 31.3 ms (1-step)'], { class: 't-small' });

  text(svg, 24, Y_VLA, 'VLA policy', { class: 't-title', fill: C.deep });
  rich(svg, 24, Y_VLA + 20, [sym('π', 'θ'), ' · 63.7 ms (chunk)'], { class: 't-small' });

  // Horizontal lane dividers
  [124, 228].forEach(y => el('line', { x1: 24, y1: y, x2: RX, y2: y, stroke: C.line, 'stroke-width': 1 }, svg));

  // Dynamic group rebuilt when (d, h) changes
  const dyn = el('g', {}, svg);
  const fx = el('g', {}, svg);

  // Persistent playhead line & animated particles
  const playhead = el('line', { y1: 28, y2: 334, stroke: C.ink, 'stroke-width': 1.8, 'stroke-dasharray': '4 3', opacity: 0.72 }, fx);
  const playDot = el('circle', { cy: 28, r: 4, fill: C.ink }, fx);
  const flowIn = flow(fx, 3, C.blue, 2.5);
  const flowMid = flow(fx, 3, C.blue, 2.5);
  const flowOut = flow(fx, 3, C.deep, 2.5);

  let geom = {};

  function rebuild() {
    dyn.textContent = '';
    const totalSteps = curH + 4; // show t-h .. t .. t+4
    const stepW = TW / totalSteps;
    const xAt = s => LX + s * stepW;
    const tBoundaryX = xAt(curH);

    // Subtle step grid lines & top tick labels
    for (let s = 0; s <= totalSteps; s++) {
      const x = xAt(s);
      const isStart = s === 0;
      const isT = s === curH;
      el('line', {
        x1: x, y1: 30, x2: x, y2: 332,
        stroke: isT ? C.deep : isStart ? C.blue : C.line,
        'stroke-width': isT || isStart ? 1.5 : 1,
        'stroke-dasharray': isT || isStart ? '4 3' : null,
        opacity: isT || isStart ? 0.65 : 1
      }, dyn);

      if (s === 0) rich(dyn, x, 16, [sym('t'), ' − ', sym('h')], { class: 't-mid t-small', fill: C.blue, weight: 600 });
      else if (s === curH) rich(dyn, x, 16, [sym('t'), ' (chunk boundary)'], { class: 't-mid t-small', fill: C.deep, weight: 700 });
      else if (s === totalSteps) rich(dyn, x, 16, [sym('t'), ' + 4'], { class: 't-mid t-small' });
    }

    // Execution lane blocks: h committed steps in deep blue, followed by next aligned chunk U_t
    const execCells = [];
    for (let j = 0; j < curH; j++) {
      const x = xAt(j) + 3, w = stepW - 6;
      const r = el('rect', { x, y: Y_EXEC - 16, width: w, height: 34, rx: 7, fill: '#EBF3FC', stroke: C.blueSoft, 'stroke-width': 1.2 }, dyn);
      rich(dyn, x + w / 2, Y_EXEC + 1, [sym('a', j === 0 ? 't−h' : j === curH - 1 ? 't−1' : `t−${curH - j}`)], { class: 't-mid t-small', fill: C.deep, weight: 600 });
      execCells.push({ r, x, w });
    }
    const nextCells = [];
    for (let j = 0; j < 4; j++) {
      const x = xAt(curH + j) + 3, w = stepW - 6;
      const r = el('rect', { x, y: Y_EXEC - 16, width: w, height: 34, rx: 7, fill: C.lane, stroke: C.grid, 'stroke-width': 1.2 }, dyn);
      const lbl = rich(dyn, x + w / 2, Y_EXEC + 1, [sym('u', j === 0 ? 't' : `t+${j}`)], { class: 't-mid t-small', fill: C.muted, weight: 600 });
      nextCells.push({ r, lbl });
    }

    // Bracket labeling M_{t,h}
    rich(dyn, (LX + tBoundaryX) / 2, Y_EXEC + 34, ['Committed prefix ', sym('M', 't,h'), ` (${curH} steps)`], { class: 't-mid t-small', fill: C.blue, weight: 600 });
    rich(dyn, (tBoundaryX + RX) / 2, Y_EXEC + 34, ['New aligned chunk ', sym('U', 't')], { class: 't-mid t-small', fill: C.deep, weight: 600 });

    // Serial compute widths inside [LX, tBoundaryX]:
    // WM takes ratio 31.3 / (31.3 + 63.7) = 0.3295 of total compute; VLA takes 0.6705
    const compSpan = tBoundaryX - LX;
    const wmRatio = 31.3 / (31.3 + 63.7);
    const wmX = LX + 4;
    const wmW = Math.max(122, compSpan * wmRatio - 8);
    const vlaX = wmX + wmW + 10;
    const vlaW = Math.max(140, tBoundaryX - vlaX - 4);

    // WM box
    const wmBox = el('rect', { x: wmX, y: Y_WM - 24, width: wmW, height: 52, rx: 12, fill: C.tint, stroke: C.blue, 'stroke-width': 1.6 }, dyn);
    const wmRing = passRing(dyn, D, { x: wmX - 4, y: Y_WM - 28, width: wmW + 8, height: 60, rx: 15 });
    rich(dyn, wmX + wmW / 2, Y_WM - 6, ['Forecast ', sym('ô', 't')], { class: 't-mid', fill: C.blue, size: 13.5, weight: 700 });
    text(dyn, wmX + wmW / 2, Y_WM + 13, '31.3 ms · skip frames', { class: 't-mid t-small', fill: C.ink2 });

    // VLA box
    const vlaBox = el('rect', { x: vlaX, y: Y_VLA - 24, width: vlaW, height: 52, rx: 12, fill: '#F0F4FA', stroke: C.deep, 'stroke-width': 1.6 }, dyn);
    const vlaRing = passRing(dyn, D, { x: vlaX - 4, y: Y_VLA - 28, width: vlaW + 8, height: 60, rx: 15 });
    rich(dyn, vlaX + vlaW / 2, Y_VLA - 6, ['Plan chunk ', sym('U', 't')], { class: 't-mid', fill: C.deep, size: 13.5, weight: 700 });
    rich(dyn, vlaX + vlaW / 2, Y_VLA + 13, ['from ', sym('ô', 't'), ' + state ', sym('s̃', 't'), ' · 63.7 ms'], { class: 't-mid t-small', fill: C.ink2 });

    // Connectors
    // 1. o_{t-h} & M_{t,h} down into WM
    el('path', { d: `M${LX + 24} ${Y_EXEC + 20} V${Y_WM - 26}`, fill: 'none', stroke: C.blue, 'stroke-width': 1.6, 'marker-end': D.heads.blue }, dyn);
    rich(dyn, LX + 34, (Y_EXEC + 20 + Y_WM - 26) / 2, [sym('o', 't−h'), ', ', sym('M', 't,h'), ', ', sym('h̄')], { class: 't-small', fill: C.blue, weight: 600 });

    // 2. WM output o_hat_t down-right into VLA
    const midX = wmX + wmW;
    el('path', { d: `M${midX} ${Y_WM + 2} H${vlaX + 26} V${Y_VLA - 26}`, fill: 'none', stroke: C.blue, 'stroke-width': 1.8, 'marker-end': D.heads.blue }, dyn);
    rich(dyn, vlaX + 34, (Y_WM + 2 + Y_VLA - 26) / 2, [sym('ô', 't')], { class: 't-small', fill: C.blue, weight: 700 });

    // 3. VLA output U_t up to step t execution lane
    el('path', { d: `M${vlaX + vlaW} ${Y_VLA + 2} H${tBoundaryX + 18} V${Y_EXEC + 20}`, fill: 'none', stroke: C.deep, 'stroke-width': 1.8, 'marker-end': D.heads.deep }, dyn);

    // Zero-stall calibration pill on right side
    const calX = Math.max(tBoundaryX + 42, RX - 244);
    el('rect', { x: calX, y: Y_WM - 18, width: RX - calX, height: 84, rx: 14, fill: C.lane, stroke: C.line, 'stroke-width': 1.2 }, dyn);
    text(dyn, calX + 16, Y_WM + 2, 'Delay calibration (RTX 4090)', { class: 't-tag', fill: C.ink });
    rich(dyn, calX + 16, Y_WM + 24, [sym('d'), ` = ${curD},  `, sym('h'), ' = ⌈1.491·', sym('d'), `⌉ = ${curH}`], { class: 't-mono', fill: C.blue, size: 12.5, weight: 700 });
    rich(dyn, calX + 16, Y_WM + 46, [sym('T', 'stall'), ' = 0 ms · continuous motion'], { class: 't-small', fill: C.ink2 });

    geom = {
      totalSteps, stepW, tBoundaryX, wmX, wmW, vlaX, vlaW,
      execCells, nextCells, wmRing, vlaRing, wmBox, vlaBox,
      inStart: [LX + 24, Y_EXEC + 20], inEnd: [LX + 24, Y_WM - 26],
      midA: [midX, Y_WM + 2], midB: [vlaX + 26, Y_VLA - 26],
      outA: [vlaX + vlaW, Y_VLA + 2], outB: [tBoundaryX + 18, Y_EXEC + 20],
    };
  }

  rebuild();

  const DURATION = 10;
  const ctrl = play(root, {
    duration: DURATION,
    unitMs: 560,
    holdMs: 1200,
    still: 7.2,
    render(u) {
      const f = clamp(u / DURATION);
      const px = LX + f * TW;
      attr(playhead, 'x1', px.toFixed(1));
      attr(playhead, 'x2', px.toFixed(1));
      attr(playDot, 'cx', px.toFixed(1));

      const tFrac = curH / geom.totalSteps;
      const wmStart = 0;
      const wmEnd = tFrac * (31.3 / 95.0);
      const vlaEnd = tFrac;

      // Highlight committed execution cells as playhead passes them
      geom.execCells.forEach((c, j) => {
        const done = px >= c.x + c.w * 0.25;
        attr(c.r, 'fill', done ? '#DCEBFA' : '#F4F8FD');
      });

      // Highlight new aligned chunk cells once VLA finishes at step t
      const chunkReady = f >= vlaEnd - 0.02;
      geom.nextCells.forEach((c, j) => {
        const execing = px >= geom.tBoundaryX + j * geom.stepW;
        attr(c.r, 'fill', execing ? C.deep : chunkReady ? '#E7F1FC' : C.lane);
        attr(c.r, 'stroke', execing ? C.deep : chunkReady ? C.blue : C.grid);
        c.lbl.style.fill = execing ? '#FFFFFF' : chunkReady ? C.deep : C.muted;
      });

      // Active pass rings
      const inWM = f >= wmStart && f < wmEnd + 0.04;
      const inVLA = f >= wmEnd - 0.02 && f < vlaEnd + 0.03;
      attr(geom.wmRing, 'opacity', inWM ? 1 : 0);
      if (inWM) march(geom.wmRing, u, 28);
      attr(geom.vlaRing, 'opacity', inVLA ? 1 : 0);
      if (inVLA) march(geom.vlaRing, u, 28);

      // Particle flows
      flowIn(geom.inStart[0], geom.inStart[1], geom.inEnd[0], geom.inEnd[1], u * 0.6, inWM ? 0.95 : 0.15);
      flowMid(geom.midA[0], geom.midA[1], geom.midB[0], geom.midB[1], u * 0.65, (f >= wmEnd - 0.06 && f <= wmEnd + 0.18) ? 1 : 0.12);
      flowOut(geom.outA[0], geom.outA[1], geom.outB[0], geom.outB[1], u * 0.65, (f >= vlaEnd - 0.08 && f <= vlaEnd + 0.22) ? 1 : 0.12);
    }
  });

  // Wire delay selector pills
  const delayBtns = [...root.querySelectorAll('.schedule-delays button')];
  delayBtns.forEach(b => b.addEventListener('click', () => {
    curD = Number(b.dataset.d);
    curH = Number(b.dataset.h);
    delayBtns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    rebuild();
    ctrl.draw();
  }));
})();
