// Hero cover overlay: a light optical layer drawn over the photograph, registered to it in image
// pixels (1920 x 1080) through the same object-fit: cover mapping. It adds a breathing glow and a
// slow meridian shimmer on the forecast ball, a pulse that travels the foresight arc from the tennis
// ball, and horizon ticks along the belt. The canvas sits inside .hero-media, so the slow zoom and
// the scroll parallax move it together with the photograph. The round button at the bottom right
// pauses both the overlay and the zoom.
(function () {
  const hero = document.getElementById('top');
  const canvas = document.getElementById('heroCanvas');
  const toggle = document.getElementById('heroToggle');
  if (!hero || !canvas) return;
  const media = canvas.parentElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const IW = 1920, IH = 1080;
  // Features of assets/img/hero-cover.webp in image pixels.
  const BALL = { x: 1461, y: 791, r: 61 };
  const HOLO = { x: 1707, y: 741, r: 55 };
  const ARC = [[1500, 740], [1596, 607], [1676, 677]];          // quadratic: from the ball, over, into the forecast
  const TICKS = { from: [1556, 842], to: [1898, 757], n: 9 };   // along the belt, ahead of the ball

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pinned = /fig-[a-z]+=/.test(location.hash);
  let wanted = !reduced && !pinned, visible = true, raf = 0, last = 0, clock = 2.4;
  let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0;

  function resize() {
    const r = media.getBoundingClientRect();
    // The zoom animation scales the box, so read the layout size instead.
    W = media.offsetWidth || r.width; H = media.offsetHeight || r.height;
    if (!W || !H) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const pos = parseFloat(getComputedStyle(hero).getPropertyValue('--hero-pos')) || 62;
    k = Math.max(W / IW, H / IH);
    ox = (W - IW * k) * pos / 100;
    oy = (H - IH * k) * 0.5;
    draw();
  }

  const quad = (u) => {
    const a = 1 - u;
    return [a * a * ARC[0][0] + 2 * a * u * ARC[1][0] + u * u * ARC[2][0], a * a * ARC[0][1] + 2 * a * u * ARC[1][1] + u * u * ARC[2][1]];
  };
  const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // From here on, coordinates are image pixels.
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    ctx.globalCompositeOperation = 'lighter';
    const t = clock, breath = 0.5 + 0.5 * Math.sin(t * 1.15);

    // Breathing glow on the forecast ball and its pool of light on the belt.
    let g = ctx.createRadialGradient(HOLO.x, HOLO.y, HOLO.r * 0.2, HOLO.x, HOLO.y, HOLO.r * 3.1);
    g.addColorStop(0, `rgba(70, 160, 255, ${(0.10 + 0.11 * breath).toFixed(3)})`);
    g.addColorStop(0.42, `rgba(0, 113, 227, ${(0.05 + 0.05 * breath).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0, 113, 227, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(HOLO.x - HOLO.r * 3.2, HOLO.y - HOLO.r * 3.2, HOLO.r * 6.4, HOLO.r * 6.4);
    ctx.save();
    ctx.translate(HOLO.x - 6, HOLO.y + HOLO.r + 14);
    ctx.scale(1, 0.24);
    g = ctx.createRadialGradient(0, 0, 4, 0, 0, HOLO.r * 2.1);
    g.addColorStop(0, `rgba(80, 170, 255, ${(0.12 + 0.12 * breath).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0, 113, 227, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, HOLO.r * 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Meridians sweeping across the globe: the forecast turns slowly.
    ctx.save();
    ctx.beginPath(); ctx.arc(HOLO.x, HOLO.y, HOLO.r - 1, 0, Math.PI * 2); ctx.clip();
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      const ph = t * 0.42 + i * Math.PI / 4;
      const rx = Math.abs(Math.cos(ph)) * (HOLO.r - 2), face = 0.5 + 0.5 * Math.sin(ph * 2);
      ctx.strokeStyle = `rgba(150, 205, 255, ${(0.10 + 0.16 * face).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(HOLO.x, HOLO.y, Math.max(0.5, rx), HOLO.r - 2, -0.16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = `rgba(140, 200, 255, ${(0.14 + 0.2 * breath).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(HOLO.x, HOLO.y, HOLO.r + 1.5, 0, Math.PI * 2); ctx.stroke();

    // A pulse travels the foresight arc from the tennis ball to its forecast, then rests.
    const cycle = (t * 0.34) % 1, u = smooth(cycle / 0.62), alive = cycle < 0.7 ? Math.min(1, cycle / 0.05, (0.7 - cycle) / 0.1) : 0;
    if (alive > 0.01) {
      ctx.lineCap = 'round';
      const N = 22, tail = 0.34;
      for (let i = 0; i < N; i++) {
        const a = Math.max(0, u - tail * (1 - i / N)), b = Math.max(0, u - tail * (1 - (i + 1) / N));
        if (b <= a) continue;
        const [x1, y1] = quad(a), [x2, y2] = quad(b), w = (i + 1) / N;
        ctx.strokeStyle = `rgba(150, 210, 255, ${(0.5 * w * w * alive).toFixed(3)})`;
        ctx.lineWidth = 1.2 + 2.2 * w;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      const [hx, hy] = quad(u);
      g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16);
      g.addColorStop(0, `rgba(235, 246, 255, ${(0.95 * alive).toFixed(3)})`);
      g.addColorStop(0.3, `rgba(110, 185, 255, ${(0.5 * alive).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 113, 227, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hx, hy, 16, 0, Math.PI * 2); ctx.fill();
    }
    // The forecast brightens as the pulse lands.
    const land = cycle > 0.56 && cycle < 0.95 ? Math.sin((cycle - 0.56) / 0.39 * Math.PI) : 0;
    if (land > 0.01) {
      ctx.strokeStyle = `rgba(170, 220, 255, ${(0.42 * land).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(HOLO.x, HOLO.y, HOLO.r + 4 + 16 * smooth((cycle - 0.56) / 0.39), 0, Math.PI * 2); ctx.stroke();
    }

    // Horizon ticks on the belt: one per control step, lit in sequence toward the forecast.
    const dx = TICKS.to[0] - TICKS.from[0], dy = TICKS.to[1] - TICKS.from[1];
    const nx = 0.86, ny = 0.5;                                   // across the belt in the picture plane
    const sweep = (t * 0.34 * TICKS.n) % (TICKS.n + 3);
    ctx.lineCap = 'round';
    for (let i = 0; i < TICKS.n; i++) {
      const f = i / (TICKS.n - 1), x = TICKS.from[0] + dx * f, y = TICKS.from[1] + dy * f;
      const lit = Math.max(0, 1 - Math.abs(sweep - i) / 1.6), major = i === 4;
      const half = (major ? 11 : 7) * (1 - 0.25 * f);
      ctx.strokeStyle = `rgba(160, 210, 255, ${(0.10 + 0.5 * lit * lit).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - nx * half, y - ny * half); ctx.lineTo(x + nx * half, y + ny * half); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    clock += last ? Math.min(now - last, 80) / 1000 : 0;
    last = now;
    draw();
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const run = wanted && visible && !document.hidden;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    hero.dataset.motion = wanted ? 'playing' : 'paused';
    if (toggle) toggle.setAttribute('aria-label', wanted ? 'Pause the cover animation' : 'Play the cover animation');
  }

  if (toggle) toggle.addEventListener('click', () => { wanted = !wanted; sync(); });
  document.addEventListener('visibilitychange', sync);
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(hero);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(media);
  else addEventListener('resize', resize);
  resize();
  sync();
})();

// Endless Horizon Frame Stream for #heroLogoSvg and #navLogoSvg:
// New future frames materialize continuously at the upper-right horizon, glide through the
// luminous glacial crystal alignment window, and recede/dissolve into the lower-left past (0.0000 seam).
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hero = document.getElementById('top');
  const nav = document.getElementById('topnav');
  const heroSvg = document.getElementById('heroLogoSvg');
  const navSvg = document.getElementById('navLogoSvg');
  if (!heroSvg && !navSvg) return;

  const S = 40.57 / 56.2;
  const to420 = (pts) => pts.map(([x, y]) => [(x - 511.5) * S + 210, (y - 511.5) * S + 210]);
  const V1 = to420([[255.4, 379.7], [569.7, 476.3], [518.3, 793.6], [255.6, 674.3]]);
  const V2 = to420([[369.5, 300.1], [664.8, 411.5], [653.5, 722.9], [358.2, 611.5]]);
  const V3 = [2, 3, 0, 1].map((i) => [420 - V1[i][0], 420 - V1[i][1]]);
  const mean = (v) => v.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
  const m1 = mean(V1), m2 = mean(V2), m3 = mean(V3);
  const extrap = (v, m, step, sc) => {
    const c = [m[0] + 0.88 * step[0], m[1] + 0.88 * step[1]];
    return v.map(([x, y]) => [c[0] + (x - m[0]) * sc, c[1] + (y - m[1]) * sc]);
  };
  const V0 = extrap(V1, m1, [m1[0] - m2[0], m1[1] - m2[1]], 0.76);
  const V4 = extrap(V3, m3, [m3[0] - m2[0], m3[1] - m2[1]], 0.76);

  const SLOTS_V = [V0, V1, V2, V3, V4];
  const SLOTS_R = [40.57 * 0.76, 40.57, 44.76, 40.57, 40.57 * 0.76];
  const SLOTS_C = [[216, 236, 252], [186, 216, 239], [106, 166, 208], [38, 104, 168], [84, 164, 235]];

  function quadD(v, r) {
    let out = '';
    for (let i = 0; i < 4; i++) {
      const p0 = v[(i + 3) % 4], p1 = v[i], p2 = v[(i + 1) % 4];
      let u1x = p0[0] - p1[0], u1y = p0[1] - p1[1], u2x = p2[0] - p1[0], u2y = p2[1] - p1[1];
      const L1 = Math.hypot(u1x, u1y), L2 = Math.hypot(u2x, u2y);
      u1x /= L1; u1y /= L1; u2x /= L2; u2y /= L2;
      const hth = 0.5 * Math.acos(Math.max(-0.999, Math.min(0.999, u1x * u2x + u1y * u2y)));
      const d = Math.min(r / Math.tan(hth), 0.48 * L1, 0.48 * L2), reff = (d * Math.tan(hth)).toFixed(2);
      out += `${i ? ' L' : 'M'} ${(p1[0] + u1x * d).toFixed(2)} ${(p1[1] + u1y * d).toFixed(2)} A ${reff} ${reff} 0 0 1 ${(p1[0] + u2x * d).toFixed(2)} ${(p1[1] + u2y * d).toFixed(2)}`;
    }
    return out + ' Z';
  }
  const hex = (a, b, f) => '#' + [0, 1, 2].map((i) => Math.round((1 - f) * a[i] + f * b[i]).toString(16).padStart(2, '0')).join('');
  function slotAt(u) {
    const i = Math.min(3, Math.max(0, u | 0)), f = u - i, sf = f * f * (3 - 2 * f);
    const v = SLOTS_V[i].map((p, k) => [(1 - sf) * p[0] + sf * SLOTS_V[i + 1][k][0], (1 - sf) * p[1] + sf * SLOTS_V[i + 1][k][1]]);
    return { d: quadD(v, (1 - sf) * SLOTS_R[i] + sf * SLOTS_R[i + 1]), c: hex(SLOTS_C[i], SLOTS_C[i + 1], sf) };
  }

  // Precompute 120-step seamless loop LUT (<0.3 ms)
  const N = 120, LUT = new Array(N);
  for (let k = 0; k < N; k++) {
    const p = k / N, sf = p * p * (3 - 2 * p);
    const s0 = slotAt(1 - p), s1 = slotAt(2 - p), s2 = slotAt(3 - p), s3 = slotAt(4 - p);
    const a0 = Math.pow(Math.cos(p * Math.PI * 0.5), 1.2), a3 = Math.pow(Math.sin(p * Math.PI * 0.5), 1.2);
    const pulse = 0.5 + 0.5 * Math.cos(2 * Math.PI * p);
    LUT[k] = {
      d0: s0.d, d1: s1.d, d2: s2.d, d3: s3.d,
      c0: s0.c, c1: s1.c, c2: s2.c, c3: s3.c,
      a0: a0.toFixed(3), a3: a3.toFixed(3),
      r0: (0.26 * a0).toFixed(3), r3: (0.26 * a3).toFixed(3),
      ov01: hex([64, 125, 173], [115, 168, 206], sf),
      ov12: hex([29, 86, 145], [64, 125, 173], sf),
      ov23: hex([46, 116, 184], [29, 86, 145], sf),
      core: hex([226, 241, 253], [255, 255, 255], pulse),
    };
  }

  function bindSvg(svg) {
    if (!svg) return null;
    const q = (r) => svg.querySelector(`[data-role="${r}"]`);
    return {
      c0: q('c0'), c1: q('c1'), c2: q('c2'),
      b0: q('b0'), b1: q('b1'), b2: q('b2'), b3: q('b3'),
      g01: q('g01'), ov01: q('ov01'), ov12: q('ov12'), ov23: q('ov23'),
      gc0: q('gc0'), core0: q('core0'), core1: q('core1'), g3: q('g3'),
      r0: q('r0'), r1: q('r1'), r2: q('r2'), r3: q('r3'),
    };
  }
  function applyFrame(b, f) {
    b.c0.setAttribute('d', f.d0); b.b0.setAttribute('d', f.d0); b.r0.setAttribute('d', f.d0);
    b.c1.setAttribute('d', f.d1); b.b1.setAttribute('d', f.d1); b.ov01.setAttribute('d', f.d1); b.r1.setAttribute('d', f.d1);
    b.c2.setAttribute('d', f.d2); b.b2.setAttribute('d', f.d2); b.ov12.setAttribute('d', f.d2); b.core0.setAttribute('d', f.d2); b.r2.setAttribute('d', f.d2);
    b.b3.setAttribute('d', f.d3); b.ov23.setAttribute('d', f.d3); b.core1.setAttribute('d', f.d3); b.r3.setAttribute('d', f.d3);
    b.b0.setAttribute('fill', f.c0); b.b0.setAttribute('fill-opacity', f.a0);
    b.b1.setAttribute('fill', f.c1); b.b2.setAttribute('fill', f.c2); b.b3.setAttribute('fill', f.c3);
    b.g01.setAttribute('opacity', f.a0); b.ov01.setAttribute('fill', f.ov01);
    b.ov12.setAttribute('fill', f.ov12); b.ov23.setAttribute('fill', f.ov23);
    b.gc0.setAttribute('opacity', f.a0); b.core0.setAttribute('fill', f.core); b.core1.setAttribute('fill', f.core);
    b.g3.setAttribute('opacity', f.a3);
    b.r0.setAttribute('stroke-opacity', f.r0); b.r3.setAttribute('stroke-opacity', f.r3);
  }

  const heroBind = bindSvg(heroSvg), navBind = bindSvg(navSvg);
  let heroVis = true, clock = 0, last = 0;
  if (hero && typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { heroVis = e.isIntersecting; }).observe(hero);
  }

  function loop(now) {
    const dt = last ? Math.min(now - last, 64) / 1000 : 0;
    last = now;
    if (!document.hidden) {
      const heroOn = heroBind && heroVis && (!hero || hero.dataset.motion !== 'paused');
      const navOn = navBind && nav && (nav.classList.contains('scrolled') || nav.classList.contains('open'));
      if (heroOn || navOn) {
        clock += dt;
        const raw = (clock * 0.58) % 1;
        // C^inf rhythmic velocity wave: never halts, glides gracefully through alignment & accelerates next horizon
        const p = (raw + 0.085 * Math.sin(2 * Math.PI * raw) + 1) % 1;
        const f = LUT[Math.min(N - 1, (p * N) | 0)];
        if (heroOn) applyFrame(heroBind, f);
        if (navOn) applyFrame(navBind, f);
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
