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

// 5-Slot Visual Shepard Infinite Horizon Stream for #heroLogoSvg and #navLogoSvg:
// Exact partition-of-unity raised-cosine window (sum of weights === 3.50000000 everywhere),
// zero dead plateau, unbroken crystal stream, and 100% self-similar 5-slot handoff at 120Hz/60Hz.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hero = document.getElementById('top');
  const heroSvg = document.getElementById('heroLogoSvg');
  const navSvg = document.getElementById('navLogoSvg');
  if (!heroSvg && !navSvg) return;

  const S = 40.57 / 56.2;
  const to420 = (pts) => pts.map(([x, y]) => [(x - 511.5) * S + 210, (y - 511.5) * S + 210]);
  const V1 = to420([[255.4, 379.7], [569.7, 476.3], [518.3, 793.6], [255.6, 674.3]]);
  const V2 = to420([[369.5, 300.1], [664.8, 411.5], [653.5, 722.9], [358.2, 611.5]]);
  const V3 = [2, 3, 0, 1].map((i) => [420 - V1[i][0], 420 - V1[i][1]]);
  const mean = (v) => v.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
  const M1 = mean(V1), M2 = mean(V2), M3 = mean(V3);
  const STEP = [M3[0] - M2[0], M3[1] - M2[1]];
  const makeExt = (ve, me, sgn) => {
    const cx = me[0] + sgn * 0.92 * STEP[0], cy = me[1] + sgn * 0.92 * STEP[1];
    return ve.map(([x, y]) => [cx + (x - me[0]) * 0.72, cy + (y - me[1]) * 0.72]);
  };

  const UK = [0.0, 1.5, 2.5, 3.5, 5.0];
  const KV = [makeExt(V1, M1, -1), V1, V2, V3, makeExt(V3, M3, 1)];
  const KR = [40.57 * 0.72, 40.57, 44.76, 40.57, 40.57 * 0.72];
  const KC = [[64, 138, 204], [188, 218, 240], [108, 168, 210], [38, 104, 168], [18, 68, 130]];
  const UOV = [0.5, 2.0, 3.0, 4.5];
  const KOV = [[76, 140, 194], [66, 127, 175], [27, 84, 143], [15, 56, 108]];

  function buildNUS(uk, vals) {
    const n = uk.length - 1;
    const slope = (k) => {
      if (k === 0) return (vals[1] - vals[0]) / (uk[1] - uk[0]);
      if (k === n) return (vals[n] - vals[n - 1]) / (uk[n] - uk[n - 1]);
      const h0 = uk[k] - uk[k - 1], h1 = uk[k + 1] - uk[k];
      const s0 = (vals[k] - vals[k - 1]) / h0, s1 = (vals[k + 1] - vals[k]) / h1;
      return (h1 * s0 + h0 * s1) / (h0 + h1);
    };
    const segs = [];
    for (let i = 0; i < n; i++) {
      const h = uk[i + 1] - uk[i], p0 = vals[i], p1 = vals[i + 1];
      const m0 = slope(i) * h, m1 = slope(i + 1) * h;
      segs.push({ u0: uk[i], invH: 1 / h, c: [2 * p0 + m0 - 2 * p1 + m1, -3 * p0 - 2 * m0 + 3 * p1 - m1, m0, p0] });
    }
    return segs;
  }
  function evalNUS(segs, u) {
    const n = segs.length;
    let i = n - 1;
    for (let s = 0; s < n - 1; s++) { if (u < segs[s + 1].u0) { i = s; break; } }
    const seg = segs[i], t = Math.max(0, Math.min(1, (u - seg.u0) * seg.invH)), c = seg.c;
    return ((c[0] * t + c[1]) * t + c[2]) * t + c[3];
  }

  const SX = [0, 1, 2, 3].map((vi) => buildNUS(UK, KV.map((v) => v[vi][0])));
  const SY = [0, 1, 2, 3].map((vi) => buildNUS(UK, KV.map((v) => v[vi][1])));
  const SR = buildNUS(UK, KR);
  const SC = [0, 1, 2].map((ci) => buildNUS(UK, KC.map((c) => c[ci])));
  const SOV = [0, 1, 2].map((ci) => buildNUS(UOV, KOV.map((c) => c[ci])));

  function quadD(v, r) {
    let out = '';
    for (let i = 0; i < 4; i++) {
      const p0 = v[(i + 3) & 3], p1 = v[i], p2 = v[(i + 1) & 3];
      let u1x = p0[0] - p1[0], u1y = p0[1] - p1[1], u2x = p2[0] - p1[0], u2y = p2[1] - p1[1];
      const L1 = Math.hypot(u1x, u1y), L2 = Math.hypot(u2x, u2y);
      u1x /= L1; u1y /= L1; u2x /= L2; u2y /= L2;
      const hth = 0.5 * Math.acos(Math.max(-0.999, Math.min(0.999, u1x * u2x + u1y * u2y)));
      const tanH = Math.tan(hth);
      const d = Math.min(r / tanH, 0.48 * L1, 0.48 * L2), reff = (d * tanH).toFixed(2);
      out += `${i ? ' L' : 'M'} ${(p1[0] + u1x * d).toFixed(2)} ${(p1[1] + u1y * d).toFixed(2)} A ${reff} ${reff} 0 0 1 ${(p1[0] + u2x * d).toFixed(2)} ${(p1[1] + u2y * d).toFixed(2)}`;
    }
    return out + ' Z';
  }
  const rgbHex = (r, g, b) => '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  function shepardW(u) {
    if (u <= 0 || u >= 5) return 0;
    if (u < 1.5) { const s = Math.sin(0.5 * Math.PI * (u / 1.5)); return s * s; }
    if (u > 3.5) { const s = Math.sin(0.5 * Math.PI * ((5 - u) / 1.5)); return s * s; }
    return 1;
  }

  const tmpV = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const slotsData = [{}, {}, {}, {}, {}];
  function evalShepard(q) {
    for (let k = 0; k < 5; k++) {
      const u = k + 1 - q;
      for (let vi = 0; vi < 4; vi++) {
        tmpV[vi][0] = evalNUS(SX[vi], u);
        tmpV[vi][1] = evalNUS(SY[vi], u);
      }
      const s = slotsData[k];
      s.d = quadD(tmpV, evalNUS(SR, u));
      s.c = rgbHex(evalNUS(SC[0], u), evalNUS(SC[1], u), evalNUS(SC[2], u));
      s.a = shepardW(u).toFixed(4);
      s.ov = k >= 1 ? rgbHex(evalNUS(SOV[0], u - 0.5), evalNUS(SOV[1], u - 0.5), evalNUS(SOV[2], u - 0.5)) : '';
    }
    return slotsData;
  }

  function bindShepardSvg(svg) {
    if (!svg) return null;
    return [0, 1, 2, 3, 4].map((k) => {
      const g = svg.querySelector(`[data-slot="${k}"]`);
      return {
        clip: svg.querySelector(`[data-clip="${k}"]`),
        g,
        base: g.querySelector('[data-part="base"]'),
        rim: g.querySelector('[data-part="rim"]'),
        gov: g.querySelector('[data-part="gov"]'),
        ov: g.querySelector('[data-part="ov"]'),
        gc2: g.querySelector('[data-part="gc2"]'),
        gc1: g.querySelector('[data-part="gc1"]'),
        core: g.querySelector('[data-part="core"]'),
      };
    });
  }

  function applyShepard(bind, sd) {
    for (let k = 0; k < 5; k++) {
      const b = bind[k], s = sd[k];
      b.clip.setAttribute('d', s.d);
      b.g.setAttribute('opacity', s.a);
      b.base.setAttribute('d', s.d);
      b.base.setAttribute('fill', s.c);
      b.rim.setAttribute('d', s.d);
      if (k >= 1) {
        b.gov.setAttribute('opacity', sd[k - 1].a);
        b.ov.setAttribute('d', s.d);
        b.ov.setAttribute('fill', s.ov);
      }
      if (k >= 2) {
        b.gc2.setAttribute('opacity', sd[k - 2].a);
        b.gc1.setAttribute('opacity', sd[k - 1].a);
        b.core.setAttribute('d', s.d);
      }
    }
  }

  const heroBind = bindShepardSvg(heroSvg);
  const navBind = bindShepardSvg(navSvg);
  let heroVis = true, clock = 0, last = 0;
  if (hero && typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { heroVis = e.isIntersecting; }).observe(hero);
  }

  function loop(now) {
    const dt = last ? Math.min(now - last, 64) / 1000 : 0;
    last = now;
    const paused = hero && hero.dataset.motion === 'paused';
    if (!document.hidden && !paused && (navBind || (heroBind && heroVis))) {
      clock += dt;
      // Start at phase 0.5 (exact canonical 3-card focal pose) and flow with constant Shepard angular velocity
      const sd = evalShepard((0.5 + clock * 0.48) % 1);
      if (heroBind && heroVis) applyShepard(heroBind, sd);
      if (navBind) applyShepard(navBind, sd);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
