// Act 01: Dynamic conveyor picking on one shared clock.
// Compares Sync (stalls during VLA inference, arrives late), Naive Async (moves continuously
// but acts on stale visual observation o_{t-d}, misses behind), and WM4VLA (forecasts the
// execution-time observation o_hat_t in 31.3 ms, then plans aligned chunk U_t to catch the ball).
(function () {
  const { C, clamp, smooth, lerp, el, attr } = WM;
  const root = document.getElementById('fig-misalign');
  if (!root) return;

  const DURATION = 5.4;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Build one satin metallic 2-link arm + moving green conveyor + yellow target ball per lane.
  const lanes = {};
  const laneOrder = ['sync', 'async', 'ours'];

  function buildScene(svg, lane) {
    const W = 360, H = 225, BELT_Y = 176, BALL_R = 11.5;
    const SX = 92, SY = 122, L1 = 76, L2 = 74;
    const id = `ms-${lane}`;
    const d = el('defs', {}, svg);
    const grad = (name, stops) => {
      const g = el('linearGradient', { id: `${id}-${name}`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, d);
      stops.forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, g));
      return `url(#${id}-${name})`;
    };
    const bg = grad('bg', [['0%', '#FFFFFF'], ['100%', lane === 'ours' ? '#F5F9FF' : '#F4F5F7']]);
    const shell = grad('shell', [['0%', '#FFFFFF'], ['45%', '#EEF2F5'], ['100%', '#B8C4CC']]);
    const dark = grad('dark', [['0%', '#52626D'], ['100%', '#1E2A32']]);
    const beltG = grad('belt', [['0%', '#257D53'], ['100%', '#175437']]);

    el('rect', { width: W, height: H, rx: 12, fill: bg }, svg);

    // Subtle workbench backplate
    el('rect', { x: 12, y: 158, width: W - 24, height: 18, rx: 3, fill: '#E5E8EC' }, svg);
    // Conveyor belt surface
    el('rect', { x: 12, y: BELT_Y, width: W - 24, height: 32, rx: 6, fill: beltG }, svg);
    el('line', { x1: 12, y1: BELT_Y, x2: W - 12, y2: BELT_Y, stroke: '#349B69', 'stroke-width': 1.5 }, svg);

    // Moving belt chevrons
    const ticksG = el('g', { opacity: 0.28 }, svg);
    const ticks = Array.from({ length: 11 }, (_, i) =>
      el('line', { y1: BELT_Y + 6, y2: BELT_Y + 26, stroke: '#FFFFFF', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, ticksG)
    );

    // Pedestal base
    el('rect', { x: SX - 16, y: SY + 4, width: 32, height: 48, rx: 7, fill: shell, stroke: '#9BA8B1', 'stroke-width': 1 }, svg);
    el('rect', { x: SX - 24, y: 150, width: 48, height: 12, rx: 4, fill: dark }, svg);

    // Stale / Forecast overlay markers
    const ghost = el('g', { opacity: 0 }, svg);
    el('circle', { r: BALL_R, fill: lane === 'ours' ? 'rgba(0,113,227,0.14)' : 'rgba(134,134,139,0.16)', stroke: lane === 'ours' ? C.blue : C.faint, 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }, ghost);
    el('rect', { x: -35, y: -44, width: 70, height: 18, rx: 9, fill: 'rgba(255,255,255,0.92)', stroke: lane === 'ours' ? 'rgba(0,113,227,0.22)' : 'rgba(0,0,0,0.08)' }, ghost);
    WM.rich(ghost, 0, -35, lane === 'ours' ? ['forecast ', WM.sym('ô', 't')] : ['stale ', WM.sym('o', 't−d')], { 'text-anchor': 'middle', 'dominant-baseline': 'central', size: 10, weight: 600, fill: lane === 'ours' ? C.blue : C.muted });

    const beam = el('path', { fill: 'none', stroke: lane === 'ours' ? C.blue : C.faint, 'stroke-width': 1.8, 'stroke-dasharray': '4 3', opacity: 0 }, svg);

    // Target ball
    const ballShadow = el('ellipse', { ry: 3.4, rx: 11, fill: '#0A281A', opacity: 0.35 }, svg);
    const ballG = el('g', {}, svg);
    el('circle', { r: BALL_R, fill: C.ball, stroke: C.ballEdge, 'stroke-width': 1.2 }, ballG);
    el('ellipse', { cx: -3.5, cy: -4, rx: 3.8, ry: 2.2, fill: '#FFF7C2', opacity: 0.72 }, ballG);

    // 2-link arm
    const mkLink = len => {
      const g = el('g', {}, svg);
      el('rect', { x: 0, y: -9, width: len, height: 18, rx: 9, fill: dark }, g);
      el('rect', { x: 3, y: -7.5, width: len - 6, height: 15, rx: 7.5, fill: shell, stroke: '#97A5AE', 'stroke-width': 0.8 }, g);
      el('line', { x1: 11, y1: -3.6, x2: len - 11, y2: -3.6, stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.9 }, g);
      return g;
    };
    const link1 = mkLink(L1), link2 = mkLink(L2);
    const mkJoint = r => {
      const g = el('g', {}, svg);
      el('circle', { r, fill: dark }, g);
      el('circle', { r: r * 0.65, fill: shell }, g);
      el('circle', { r: r * 0.3, fill: lane === 'ours' ? C.blue : '#5B6A74' }, g);
      return g;
    };
    const j0 = mkJoint(10.5), j1 = mkJoint(9), j2 = mkJoint(7);
    const grip = el('path', { fill: 'none', stroke: '#22313B', 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);

    // Outcome pill inside corner
    const badgeG = el('g', { opacity: 0 }, svg);
    el('rect', { x: 244, y: 14, width: 102, height: 24, rx: 12, fill: lane === 'ours' ? C.blue : '#1D1D1F' }, badgeG);
    const badgeTxt = el('text', { x: 295, y: 26, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 11, 'font-weight': 700, fill: '#FFFFFF' }, badgeG);
    badgeTxt.textContent = lane === 'ours' ? 'Caught cleanly' : lane === 'sync' ? 'Missed (late)' : 'Missed (stale)';

    // Pause indicator ring for Sync
    const stallTag = el('g', { opacity: 0 }, svg);
    el('rect', { x: 16, y: 14, width: 126, height: 24, rx: 12, fill: 'rgba(29,29,31,0.08)' }, stallTag);
    WM.rich(stallTag, 79, 26, lane === 'sync' ? ['Stalled on VLA...'] : lane === 'ours' ? ['WM forecast: 31.3 ms'] : ['Using stale ', WM.sym('o', 't−d')], { 'text-anchor': 'middle', 'dominant-baseline': 'central', size: 10.5, weight: 600, fill: C.ink2 });

    function poseArm(tx, ty, close) {
      const wx = tx, wy = ty - 26;
      const dist = Math.min(Math.hypot(wx - SX, wy - SY), L1 + L2 - 1);
      const a = Math.atan2(wy - SY, wx - SX) - Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
      const ex = SX + L1 * Math.cos(a), ey = SY + L1 * Math.sin(a);
      const rot = (x1, y1, x2, y2) => (Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI).toFixed(2);
      attr(link1, 'transform', `translate(${SX} ${SY}) rotate(${rot(SX, SY, ex, ey)})`);
      attr(link2, 'transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)}) rotate(${rot(ex, ey, wx, wy)})`);
      attr(j0, 'transform', `translate(${SX} ${SY})`);
      attr(j1, 'transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
      attr(j2, 'transform', `translate(${wx.toFixed(1)} ${wy.toFixed(1)})`);
      const palmY = ty - 14, tipY = ty + 11, spread = lerp(16, 10.2, close);
      attr(grip, 'd', `M${wx.toFixed(1)} ${wy.toFixed(1)} V${palmY.toFixed(1)} M${(wx - spread).toFixed(1)} ${tipY.toFixed(1)} V${palmY.toFixed(1)} H${(wx + spread).toFixed(1)} V${tipY.toFixed(1)}`);
    }

    return {
      update(t) {
        // Belt ticks glide steadily right
        const shift = (t * 52) % 34;
        ticks.forEach((line, i) => {
          const x = 18 + ((i * 34 + shift) % (W - 36));
          attr(line, 'x1', x.toFixed(1));
          attr(line, 'x2', x.toFixed(1));
        });

        // Ball glides from x=58 to x=316 unless caught by WM4VLA
        const freeBallX = lerp(58, 326, clamp(t / DURATION));
        const freeBallY = BELT_Y - BALL_R + 2;

        let armX = 166, armY = 82, close = 0;
        let bx = freeBallX, by = freeBallY;
        let ghostOp = 0, gx = freeBallX, gy = freeBallY;
        let beamOp = 0, beamD = '';
        let badgeOp = 0, tagOp = 0;
        let status = 'act', statusText = 'Moving';

        if (lane === 'sync') {
          // 0..1.1 approach idle; 1.1..2.3 STALL waiting on VLA; 2.3..3.5 descends to old spot; 3.5..end misses
          const targetX = lerp(58, 326, clamp(1.1 / DURATION));
          if (t < 1.1) {
            const f = smooth(t / 1.1);
            armX = lerp(142, 165, f); armY = lerp(82, 92, f);
            status = 'act'; statusText = 'Observing';
          } else if (t < 2.45) {
            armX = 165; armY = 92; // frozen stall!
            tagOp = 1;
            status = 'wait'; statusText = 'Stalled';
          } else if (t < 3.65) {
            const f = smooth((t - 2.45) / 1.2);
            armX = lerp(165, targetX + 34, f);
            armY = lerp(92, freeBallY - 2, f);
            close = smooth((t - 3.35) / 0.3);
            status = 'act'; statusText = 'Late lunge';
          } else {
            const f = smooth((t - 3.65) / 0.8);
            armX = targetX + 34; armY = lerp(freeBallY - 2, 108, f); close = 1;
            badgeOp = smooth((t - 3.7) / 0.35);
            status = 'miss'; statusText = 'Missed';
          }
        } else if (lane === 'async') {
          // Continuously moves, but plans from stale image captured at t=1.65 (ball lags behind!)
          const staleX = lerp(58, 326, clamp(1.65 / DURATION));
          if (t < 1.65) {
            const f = smooth(t / 1.65);
            armX = lerp(142, 174, f); armY = lerp(82, 102, f);
            status = 'act'; statusText = 'Tracking';
          } else if (t < 3.25) {
            const f = smooth((t - 1.65) / 1.6);
            armX = lerp(174, staleX + 18, f);
            armY = lerp(102, freeBallY - 2, f);
            close = smooth((t - 2.95) / 0.3);
            ghostOp = 0.9; gx = staleX; gy = freeBallY;
            beamOp = 0.7; beamD = `M${staleX.toFixed(1)} ${(freeBallY - 12).toFixed(1)} Q${((staleX + armX) / 2).toFixed(1)} ${(armY - 28).toFixed(1)} ${armX.toFixed(1)} ${(armY - 10).toFixed(1)}`;
            tagOp = 1;
            status = 'wait'; statusText = 'Stale obs';
          } else {
            const f = smooth((t - 3.25) / 0.85);
            armX = staleX + 18; armY = lerp(freeBallY - 2, 102, f); close = 1;
            ghostOp = Math.max(0, 1 - (t - 3.25) * 1.4); gx = staleX; gy = freeBallY;
            badgeOp = smooth((t - 3.35) / 0.35);
            status = 'miss'; statusText = 'Missed';
          }
        } else {
          // WM4VLA: at t=1.35 launches 31.3 ms WM forecast to execution step t_catch=3.05, then VLA executes aligned catch!
          const catchT = 3.05;
          const catchX = lerp(58, 326, clamp(catchT / DURATION));
          const startObsX = lerp(58, 326, clamp(1.35 / DURATION));
          if (t < 1.35) {
            const f = smooth(t / 1.35);
            armX = lerp(142, 178, f); armY = lerp(82, 98, f);
            status = 'act'; statusText = 'Executing';
          } else if (t < catchT) {
            const f = smooth((t - 1.35) / (catchT - 1.35));
            armX = lerp(178, catchX, f);
            armY = lerp(98, freeBallY - 1, f);
            close = smooth((t - (catchT - 0.25)) / 0.25);
            ghostOp = 0.95; gx = catchX; gy = freeBallY;
            beamOp = 0.85;
            beamD = `M${startObsX.toFixed(1)} ${(freeBallY - 10).toFixed(1)} Q${((startObsX + catchX) / 2).toFixed(1)} ${(freeBallY - 56).toFixed(1)} ${catchX.toFixed(1)} ${(freeBallY - 12).toFixed(1)}`;
            tagOp = t < 2.25 ? 1 : 0;
            status = t < 2.15 ? 'forecast' : 'act';
            statusText = t < 2.15 ? 'Forecasting' : 'Aligned plan';
          } else {
            const f = smooth((t - catchT) / 1.15);
            armX = lerp(catchX, catchX + 26, f);
            armY = lerp(freeBallY - 1, 78, f);
            close = 1;
            bx = armX;
            by = armY + 2;
            badgeOp = smooth((t - (catchT + 0.25)) / 0.35);
            status = 'hit'; statusText = 'Caught';
          }
        }

        poseArm(armX, armY, close);
        attr(ballG, 'transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)})`);
        attr(ballShadow, 'cx', bx.toFixed(1));
        attr(ballShadow, 'cy', (BELT_Y + 4).toFixed(1));
        attr(ballShadow, 'opacity', (0.35 * clamp(1 - (freeBallY - by) / 90)).toFixed(2));
        attr(ghost, 'transform', `translate(${gx.toFixed(1)} ${gy.toFixed(1)})`);
        attr(ghost, 'opacity', ghostOp.toFixed(2));
        attr(beam, 'd', beamD);
        attr(beam, 'opacity', beamOp.toFixed(2));
        attr(badgeG, 'opacity', badgeOp.toFixed(2));
        attr(stallTag, 'opacity', tagOp.toFixed(2));

        return { status, statusText };
      }
    };
  }

  // Build the 3 timeline tapes
  const tapeSpecs = {
    sync: [
      { a: 0, b: 0.20, c: '#86868B' },
      { a: 0.20, b: 0.45, c: '#D2D2D7' }, // stall
      { a: 0.45, b: 0.68, c: '#86868B' },
      { a: 0.68, b: 1.0, c: '#D2D2D7' },
    ],
    async: [
      { a: 0, b: 0.30, c: '#A1A1A6' },
      { a: 0.30, b: 0.60, c: '#86868B' }, // stale
      { a: 0.60, b: 1.0, c: '#A1A1A6' },
    ],
    ours: [
      { a: 0, b: 0.25, c: '#003A7A' },
      { a: 0.25, b: 0.40, c: '#0071E3' }, // WM forecast
      { a: 0.40, b: 0.57, c: '#003A7A' }, // VLA aligned
      { a: 0.57, b: 1.0, c: '#0071E3' },  // catch & lift
    ],
  };

  const heads = [];
  laneOrder.forEach(lane => {
    const card = root.querySelector(`.race-card[data-lane="${lane}"]`);
    const svg = card.querySelector('svg');
    const statusEl = card.querySelector('.race-status');
    lanes[lane] = { scene: buildScene(svg, lane), statusEl };

    const tape = root.querySelector(`.race-tape[data-tape="${lane}"]`);
    const bars = tape.querySelector('.race-tape-bars');
    tapeSpecs[lane].forEach(seg => {
      const div = document.createElement('div');
      div.className = 'race-tape-seg';
      div.style.left = `${(seg.a * 100).toFixed(2)}%`;
      div.style.width = `${((seg.b - seg.a) * 100).toFixed(2)}%`;
      div.style.background = seg.c;
      bars.appendChild(div);
    });
    heads.push(tape.querySelector('.race-tape-head'));
  });

  const playBtn = root.querySelector('.race-play-btn');
  const restartBtn = root.querySelector('.race-restart-btn');
  const scrub = root.querySelector('.race-scrub-track input');
  const scrubFill = root.querySelector('.race-scrub-fill');
  const elapsed = root.querySelector('.race-elapsed');
  const rateBtns = [...root.querySelectorAll('.race-speeds button')];

  let t = reduced ? 3.5 : 0;
  let wanted = !reduced;
  let visible = false;
  let rate = 1;
  let raf = 0;
  let last = 0;
  let hold = 0;

  function render() {
    const frac = clamp(t / DURATION);
    laneOrder.forEach(lane => {
      const { status, statusText } = lanes[lane].scene.update(t);
      const elSt = lanes[lane].statusEl;
      if (elSt.dataset.state !== status) elSt.dataset.state = status;
      if (elSt.textContent !== statusText) elSt.textContent = statusText;
    });
    heads.forEach(h => { h.style.left = `${(frac * 100).toFixed(2)}%`; });
    scrub.value = Math.round(frac * 1000);
    scrubFill.style.transform = `scaleX(${frac.toFixed(4)})`;
    elapsed.textContent = `${t.toFixed(2)} s`;
  }

  function frame(now) {
    const dt = last ? Math.min(now - last, 60) / 1000 * rate : 0;
    last = now;
    if (t >= DURATION) {
      hold += dt;
      if (hold >= 1.1) { t = 0; hold = 0; }
    } else {
      t = Math.min(DURATION, t + dt);
    }
    render();
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    const run = wanted && visible && !document.hidden;
    root.classList.toggle('is-playing', run);
    playBtn.setAttribute('aria-label', run ? 'Pause animation' : 'Play animation');
    if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  playBtn.addEventListener('click', () => { wanted = !wanted; sync(); });
  restartBtn.addEventListener('click', () => { t = 0; hold = 0; wanted = true; render(); sync(); });
  scrub.addEventListener('input', () => {
    t = (Number(scrub.value) / 1000) * DURATION;
    hold = 0;
    wanted = false;
    render();
    sync();
  });
  rateBtns.forEach(b => b.addEventListener('click', () => {
    rate = Number(b.dataset.rate) || 1;
    rateBtns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  }, { threshold: 0.2 }).observe(root);

  document.addEventListener('visibilitychange', sync);
  render();
  sync();
})();
