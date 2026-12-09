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
  const logoPlanes = [1, 2, 3].map((k) => [...document.querySelectorAll(`[data-wm-plane="${k}"]`)]);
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

    // Gentle reciprocating vertical wave across the three overlapping Horizon Blue logo planes.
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
