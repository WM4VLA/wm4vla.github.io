// Full-bleed dark editorial Hero canvas: live world-model foresight optics.
// Renders a calm, calibrated temporal field on the right half of the obsidian hero:
// moving target trajectories, a glowing #0071e3 predictive foresight beam from t - h to t,
// and smooth execution-aligned robotic trajectory arcs converging on the future state.
// Zero video files; pauses cleanly when off-screen or toggled.
(function () {
  const hero = document.getElementById('top');
  const canvas = document.getElementById('heroCanvas');
  const toggle = document.getElementById('heroToggle');
  const logoPlanes = [1, 2, 3].map((k) => [...document.querySelectorAll(`[data-wm-plane="${k}"]`)]);
  if (!hero || !canvas) return;

  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let wanted = !reduced;
  let visible = true;
  let raf = 0;
  let t = 1.6;
  let last = 0;
  let W = 0, H = 0, dpr = 1;

  function resize() {
    const r = hero.getBoundingClientRect();
    W = Math.max(320, r.width);
    H = Math.max(400, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Deep obsidian base with subtle cool studio radial depth
    const bg = ctx.createRadialGradient(W * 0.72, H * 0.36, 20, W * 0.65, H * 0.45, Math.max(W, H) * 0.85);
    bg.addColorStop(0, '#121d33');
    bg.addColorStop(0.45, '#0c111d');
    bg.addColorStop(1, '#080a10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle calibrated grid on the right optical stage
    const isNarrow = W < 860;
    const ox = isNarrow ? W * 0.5 : W * 0.68;
    const oy = isNarrow ? H * 0.27 : H * 0.44;
    const spanX = isNarrow ? W * 0.44 : Math.min(W * 0.31, 440);
    const spanY = isNarrow ? H * 0.16 : Math.min(H * 0.26, 230);

    // Fine vertical time-step rails
    ctx.save();
    const cols = 10;
    for (let i = -cols; i <= cols; i++) {
      const x = ox + (i / cols) * spanX * 1.45;
      const dist = Math.abs(i / cols);
      ctx.strokeStyle = `rgba(156, 200, 244, ${(0.065 * (1 - dist * 0.7)).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, oy - spanY * 1.35);
      ctx.lineTo(x, oy + spanY * 1.35);
      ctx.stroke();
    }
    const rows = 5;
    for (let j = -rows; j <= rows; j++) {
      const y = oy + (j / rows) * spanY * 1.25;
      const dist = Math.abs(j / rows);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.045 * (1 - dist * 0.75)).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox - spanX * 1.45, y);
      ctx.lineTo(ox + spanX * 1.45, y);
      ctx.stroke();
    }

    // Conveyor motion ribbon (subtle tilted perspective wave)
    const cycle = (t * 0.22) % 1;
    const pastU = -0.58 + cycle * 0.72;
    const horizonOffset = 0.46; // h steps ahead
    const futureU = pastU + horizonOffset;

    const ptX = u => ox + u * spanX;
    const ptY = u => oy + Math.sin(u * 2.2 + t * 0.45) * (spanY * 0.24) - u * (spanY * 0.16);

    // Draw background flow trajectories (multi-horizon latent manifold)
    for (let k = -2; k <= 2; k++) {
      const off = k * 24;
      ctx.beginPath();
      for (let s = 0; s <= 64; s++) {
        const u = -1.15 + (s / 64) * 2.3;
        const x = ptX(u);
        const y = ptY(u) + off + Math.cos(u * 3.1 - t * 0.5 + k) * 6;
        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const isCenter = k === 0;
      ctx.strokeStyle = isCenter ? 'rgba(156, 200, 244, 0.34)' : `rgba(156, 200, 244, ${(0.09 - Math.abs(k) * 0.02).toFixed(3)})`;
      ctx.lineWidth = isCenter ? 1.6 : 1;
      ctx.stroke();
    }

    // Past observation node o_{t-h} and predicted execution-time node o_hat_t
    const px = ptX(pastU), py = ptY(pastU);
    const fx = ptX(futureU), fy = ptY(futureU);

    // Foresight projection cone between o_{t-h} and o_hat_t
    const coneGrad = ctx.createLinearGradient(px, py, fx, fy);
    coneGrad.addColorStop(0, 'rgba(0, 113, 227, 0.04)');
    coneGrad.addColorStop(0.55, 'rgba(0, 113, 227, 0.20)');
    coneGrad.addColorStop(1, 'rgba(156, 200, 244, 0.32)');
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(fx, fy - 42);
    ctx.lineTo(fx, fy + 42);
    ctx.closePath();
    ctx.fillStyle = coneGrad;
    ctx.fill();

    // Glowing predictive arc from o_{t-h} directly skipping to o_hat_t
    const arcGrad = ctx.createLinearGradient(px, py, fx, fy);
    arcGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    arcGrad.addColorStop(0.5, '#3898FF');
    arcGrad.addColorStop(1, '#9CC8F4');
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo((px + fx) * 0.5, Math.min(py, fy) - spanY * 0.42, fx, fy);
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Traveling photon pulse along the skip-dynamics arc
    const pPhase = (t * 0.85) % 1;
    const qx = (1 - pPhase) * (1 - pPhase) * px + 2 * (1 - pPhase) * pPhase * ((px + fx) * 0.5) + pPhase * pPhase * fx;
    const qy = (1 - pPhase) * (1 - pPhase) * py + 2 * (1 - pPhase) * pPhase * (Math.min(py, fy) - spanY * 0.42) + pPhase * pPhase * fy;
    const pulseG = ctx.createRadialGradient(qx, qy, 1, qx, qy, 16);
    pulseG.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    pulseG.addColorStop(0.35, 'rgba(56, 152, 255, 0.7)');
    pulseG.addColorStop(1, 'rgba(0, 113, 227, 0)');
    ctx.fillStyle = pulseG;
    ctx.beginPath();
    ctx.arc(qx, qy, 16, 0, Math.PI * 2);
    ctx.fill();

    // Downstream VLA action chunk spline leaving o_hat_t
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    const ex = ptX(futureU + 0.44), ey = ptY(futureU + 0.44) - 18;
    ctx.bezierCurveTo(fx + 56, fy - 4, ex - 44, ey + 18, ex, ey);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    // Past node o_{t-h}
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 13, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Execution-time target node o_hat_t with concentric sonar rings
    const ringR = 16 + ((t * 18) % 24);
    const ringOp = Math.max(0, 1 - (ringR - 16) / 24);
    ctx.beginPath();
    ctx.arc(fx, fy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 152, 255, ${(ringOp * 0.55).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const halo = ctx.createRadialGradient(fx, fy, 2, fx, fy, 42);
    halo.addColorStop(0, 'rgba(56, 152, 255, 0.55)');
    halo.addColorStop(0.5, 'rgba(0, 113, 227, 0.18)');
    halo.addColorStop(1, 'rgba(0, 113, 227, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(fx, fy, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(fx, fy, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#0071E3';
    ctx.stroke();

    // Minimal monospace optical telemetry labels on desktop
    if (!isNarrow) {
      ctx.font = '500 11.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fillText('o(t - h)', px - 26, py + 28);
      ctx.fillStyle = 'rgba(156, 200, 244, 0.92)';
      ctx.fillText('ô(t) · 31.3 ms', fx - 34, fy + 32);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillText('U(t) · 63.7 ms', ex - 22, ey - 14);
    }

    ctx.restore();

    // Gentle reciprocating vertical wave across the three overlapping logo planes
    const w = t * 2.05;
    const offsets = [
      12.5 * Math.sin(w),
      12.5 * Math.sin(w - 1.05),
      12.5 * Math.sin(w - 2.10),
    ];
    for (let i = 0; i < 3; i++) {
      const tr = `translate(0 ${offsets[i].toFixed(2)})`;
      for (const el of logoPlanes[i]) el.setAttribute('transform', tr);
    }
  }

  function frame(now) {
    const dt = last ? Math.min(now - last, 50) / 1000 : 0;
    last = now;
    t += dt;
    draw();
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    const run = wanted && visible && !document.hidden;
    hero.setAttribute('data-motion', run ? 'playing' : 'paused');
    if (toggle) toggle.setAttribute('aria-label', run ? 'Pause hero animation' : 'Play hero animation');
    if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  if (toggle) {
    toggle.addEventListener('click', () => {
      wanted = !wanted;
      sync();
    });
  }

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  }, { threshold: 0.05 }).observe(hero);

  document.addEventListener('visibilitychange', sync);
  addEventListener('resize', resize, { passive: true });
  resize();
  sync();
})();
