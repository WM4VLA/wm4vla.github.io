// Shared helpers for the WM4VLA figures: SVG construction, the palette, action-chunk waveform
// cells, travelling particles and a player that animates each figure with requestAnimationFrame
// while it is on screen.
(function () {
  const NS = 'http://www.w3.org/2000/svg';

  // Palette, shared with styles.css: the neutral studio grays and one blue. Blue #0071E3 marks the
  // forecast and the newly aligned chunk, deep blue #003A7A marks committed and executed actions,
  // and structure stays gray. A forward pass in progress is a moving light-to-deep blue outline.
  const C = {
    ink: '#1D1D1F', ink2: '#424245', muted: '#6E6E73', faint: '#86868B',
    line: '#E8E8ED', grid: '#D2D2D7', lane: '#F5F5F7', paper: '#FFFFFF',
    blue: '#0071E3', blueSoft: '#9CC8F4', tint: '#F2F7FD', deep: '#003A7A',
    no: '#86868B',
    noise: '#E8E8ED', noiseInk: '#A1A1A6', waveInk: '#515154', clean: '#0071E3', exec: '#003A7A', done: '#D2D2D7',
  };

  const rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  const mix = (a, b, w) => {
    const A = rgb(a), B = rgb(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * w).toString(16).padStart(2, '0')).join('');
  };
  // Fill of an intermediate action chunk at denoising timestep t_i of N.
  const level = (i, N) => mix(C.noise, C.clean, i / N);
  const inkOn = hex => {
    const [r, g, b] = rgb(hex);
    return 0.299 * r + 0.587 * g + 0.114 * b < 150 ? '#FFFFFF' : C.ink;
  };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, w) => a + (b - a) * w;

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  // Set an attribute only when it changes; the players call this every frame.
  function attr(e, k, v) {
    const c = e.__c || (e.__c = {});
    if (c[k] !== v) { c[k] = v; e.setAttribute(k, v); }
  }
  // Rich text: plain strings, or {m, s} for an italic symbol m with subscript s (e.g. X_{k,i}).
  function rich(parent, x, y, parts, attrs) {
    const { fill, size, ...rest } = attrs || {};
    const e = el('text', { x, y, ...rest }, parent);
    // Class rules in the stylesheet outrank presentation attributes, so colour and size go inline.
    if (fill) e.style.fill = fill;
    if (size) e.style.fontSize = `${size}px`;
    return setRich(e, parts);
  }
  // Replace the content of a text element; skipped when the parts are unchanged.
  function setRich(e, parts) {
    parts = [].concat(parts);
    const key = JSON.stringify(parts);
    if (e.__rich === key) return e;
    e.__rich = key;
    e.textContent = '';
    const span = (s, a) => { const t = el('tspan', a, e); t.textContent = s; return t; };
    let back = null;                     // baseline shift to undo after a subscript
    for (const p of parts) {
      const reset = back ? { dy: back } : {};
      back = null;
      if (typeof p === 'string') { span(p, reset); continue; }
      span(p.m, { class: 'mt', ...reset });
      if (p.s != null && p.s !== '') {
        // 0.3em of the 0.72em subscript is 0.216em of the parent text.
        span(String(p.s), { class: 'mt', 'font-size': '0.72em', dy: '0.3em' });
        back = '-0.216em';
      }
    }
    return e;
  }
  const text = (parent, x, y, s, attrs) => rich(parent, x, y, [s], attrs);
  const sym = (m, s) => ({ m, s });

  // Per-SVG definitions: a speckle for source noise, the gradient of a forward pass in progress,
  // and arrowheads in the figure colours.
  let uid = 0;
  function defs(svg) {
    const id = `pf${++uid}`;
    const d = el('defs', {}, svg);
    const p = el('pattern', { id: `${id}-noise`, width: 13, height: 13, patternUnits: 'userSpaceOnUse' }, d);
    for (const [x, y, r] of [[1.4, 2.1, 0.8], [6.2, 1.1, 0.6], [10.6, 3.2, 0.9], [3.9, 5.6, 0.65], [8.3, 6.9, 0.8], [12.1, 8.4, 0.55], [1.9, 9.3, 0.9], [5.7, 11.2, 0.7], [10.1, 11.6, 0.6]]) {
      el('circle', { cx: x, cy: y, r, fill: C.noiseInk }, p);
    }
    const pass = el('linearGradient', { id: `${id}-pass`, x1: 0, y1: 0, x2: 1, y2: 1 }, d);
    el('stop', { offset: 0, 'stop-color': '#7DB8F5' }, pass);
    el('stop', { offset: 0.5, 'stop-color': '#0071E3' }, pass);
    el('stop', { offset: 1, 'stop-color': '#003A7A' }, pass);
    const heads = {};
    for (const [name, color] of Object.entries({ gray: C.faint, blue: C.blue, deep: C.deep, ink: C.ink })) {
      const m = el('marker', { id: `${id}-${name}`, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, d);
      el('path', { d: 'M0,1 L9,5 L0,9 Z', fill: color }, m);
      heads[name] = `url(#${id}-${name})`;
    }
    return { noise: `url(#${id}-noise)`, pass: `url(#${id}-pass)`, heads, root: d, id };
  }

  // ---------- Trajectory cells ----------
  // Every figure draws an action chunk as a trajectory. A cell is one action
  // of a chunk; its fill encodes the denoising timestep, the speckle the remaining source noise, and
  // the curve crossing it the value of the chunk there, (1 − z) · estimate + z · noise for remaining
  // noise z. Neighbouring cells sample the same positions at their shared edge, so a row of cells
  // reads as one curve: jagged at t_0, the smooth action at t_N. All values are schematic.
  const signal = a => 0.5 + 0.27 * Math.sin(a * 0.78 + 0.6) + 0.11 * Math.sin(a * 1.93 + 1.4);
  const hash = (a, seed = 0) => { const s = Math.sin(seed * 127.1 + a * 311.7 + 12.9898) * 43758.5453; return s - Math.floor(s); };
  // Source noise at action position a (resolved to quarter steps), for the noise sample `seed`.
  const noiseAt = (a, seed = 0) => 0.06 + 0.88 * hash(Math.round(a * 4), seed);
  const blend = (est, z, a, seed = 0) => (1 - z) * est + z * noiseAt(a, seed);
  function cell(parent, x, y, w, h, noiseUrl, rx = 3) {
    const g = el('g', {}, parent);
    const r = el('rect', { x, y, width: w, height: h, rx }, g);
    const n = el('rect', { x, y, width: w, height: h, rx, fill: noiseUrl, 'pointer-events': 'none' }, g);
    const p = el('path', { fill: 'none', 'stroke-width': Math.max(1.1, Math.min(1.7, h / 13)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    return { g, r, n, p, x, y, w, h };
  }
  // Colour of the curve on a cell with remaining noise z: gray on pale noise, deep blue on the
  // middle timesteps, white on the clean blue.
  const waveInk = z => z > 0.5 ? mix(C.exec, C.waveInk, clamp((z - 0.5) / 0.15)) : mix('#FFFFFF', C.exec, clamp((z - 0.2) / 0.15));
  // Paint a cell: remaining noise z, and optionally `exec` (executed action), `op` (opacity), `tail`
  // (strength of the dashed outline of an appended tail) and the curve: `a` is the action position of
  // the cell and `val(pos)` the chunk's value around it. `half` is half the cell width in action units.
  function paintCell(c, z, { exec = false, op = 1, tail = 0, a = null, val = null, half = 0.43 } = {}) {
    z = clamp(z);
    attr(c.r, 'fill', exec ? C.exec : level(Math.round((1 - z) * 40), 40));
    attr(c.r, 'opacity', op.toFixed(2));
    attr(c.n, 'opacity', exec ? 0 : (z * 0.8 * op).toFixed(2));
    attr(c.r, 'stroke', tail > 0.02 ? C.blue : 'none');
    attr(c.r, 'stroke-width', 1.3);
    attr(c.r, 'stroke-dasharray', '3 2');
    attr(c.r, 'stroke-opacity', tail.toFixed(2));
    if (!val) { attr(c.p, 'opacity', 0); return; }
    const Y = v => c.y + 3 + (1 - clamp(v)) * (c.h - 6), f = v => v.toFixed(1);
    // Five samples per cell: enough for noise to look like noise and for the action to look smooth.
    let d = '';
    for (let q = 0; q <= 4; q++) d += `${q ? 'L' : 'M'}${f(c.x + 0.5 + q * (c.w - 1) / 4)} ${f(Y(val(a + half * (q / 2 - 1))))}`;
    attr(c.p, 'd', d);
    attr(c.p, 'stroke', exec ? '#FFFFFF' : waveInk(z));
    attr(c.p, 'opacity', (op * 0.92).toFixed(2));
  }

  // A forward pass in progress: a gradient outline whose dashes travel while the pass runs.
  // march(ring, t) advances it with the figure clock.
  function passRing(parent, D, attrs) {
    return el('rect', { fill: 'none', stroke: D.pass, 'stroke-width': 2.2, 'stroke-dasharray': '9 5', 'stroke-linecap': 'round', opacity: 0, ...attrs }, parent);
  }
  const march = (ring, t, speed = 16) => attr(ring, 'stroke-dashoffset', (-t * speed).toFixed(1));

  // Particles that travel along a straight connection while data moves through it, as in the hero.
  function flow(parent, n = 3, color = C.blue, r = 1.9) {
    const dots = Array.from({ length: n }, () => el('circle', { r, fill: color, opacity: 0 }, parent));
    return (x1, y1, x2, y2, phase, op) => dots.forEach((d, q) => {
      const f = (((phase + q / n) % 1) + 1) % 1;
      attr(d, 'cx', (x1 + (x2 - x1) * f).toFixed(1)); attr(d, 'cy', (y1 + (y2 - y1) * f).toFixed(1));
      // Each particle fades in at the start of the connection and out at its end.
      attr(d, 'opacity', (op * Math.min(1, f / 0.15, (1 - f) / 0.15)).toFixed(2));
    });
  }

  const ICON_PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor"/><rect x="7.4" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6 L10.4 6 L3 10.4 Z" fill="currentColor"/></svg>';

  // Animate render(t, loop) over t in [0, duration] figure units, hold the last state, then loop.
  // Every figure shares this clock: it starts from t = 0 once a good part of the figure is on screen,
  // stops when the figure leaves, and restarts each loop through a short cross-fade instead of a
  // jump. A hairline under the title shows the position in the loop. With reduced motion the figure
  // shows `still` until the reader presses Play. `seamless` loops (no hold, no fade) skip both.
  function play(root, { duration, unitMs, holdMs = 1800, still = duration, ready = Promise.resolve(), render, seamless = false, progress = !seamless }) {
    const btn = root.querySelector('.fig-ctrl'), canvas = root.querySelector('.fig-canvas');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const span = duration * unitMs, total = span + (seamless ? 0 : holdMs), FADE = seamless ? 0 : 260;
    let wanted = !reduced, visible = false, loaded = false, rate = 1, raf = 0, last = 0, loop = 0, fadeIn = false;
    let pos = reduced ? still * unitMs : 0;
    let bar = null;
    if (progress) {
      const track = document.createElement('div');
      track.className = 'fig-progress';
      track.setAttribute('aria-hidden', 'true');
      bar = track.appendChild(document.createElement('i'));
      root.querySelector('.fig-bar').after(track);
    }
    let shown = 1;
    const draw = () => {
      render(Math.min(pos / unitMs, duration), loop);
      if (bar) bar.style.transform = `scaleX(${Math.min(pos / span, 1).toFixed(4)})`;
      if (fadeIn && pos >= FADE) fadeIn = false;
      const o = !FADE ? 1 : pos > total - FADE ? (total - pos) / FADE : fadeIn ? pos / FADE : 1;
      if (o !== shown) { shown = o; canvas.style.opacity = o === 1 ? '' : ease(o).toFixed(3); }
    };
    // `#<figure id>=<t>` in the URL freezes that figure at time t (used for screenshots).
    const pin = new RegExp(`${root.id}=([\\d.]+)`).exec(location.hash);
    if (pin) { pos = Number(pin[1]) * unitMs; draw(); return; }
    function frame(now) {
      pos += last ? Math.min(now - last, 80) * rate : 0;
      last = now;
      if (pos >= total) { pos -= total; loop++; fadeIn = FADE > 0; }
      draw();
      raf = requestAnimationFrame(frame);
    }
    function sync() {
      const run = wanted && visible && loaded && !document.hidden;
      if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
      else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
      root.classList.toggle('is-playing', run);
      if (btn) {
        btn.innerHTML = wanted ? `${ICON_PAUSE}Pause` : `${ICON_PLAY}Play`;
        btn.setAttribute('aria-pressed', String(!wanted));
      }
    }
    root.addEventListener('pf:seek', event => { pos = clamp(event.detail, 0, duration) * unitMs; fadeIn = false; wanted = false; draw(); sync(); });
    root.addEventListener('pf:replay', () => { pos = 0; last = 0; fadeIn = false; wanted = true; draw(); sync(); });
    root.addEventListener('pf:toggle', () => { wanted = !wanted; sync(); });
    root.addEventListener('pf:rate', event => { rate = clamp(event.detail, 0.25, 2); });
    document.addEventListener('visibilitychange', sync);
    Promise.resolve(ready).finally(() => { loaded = true; sync(); });
    draw();
    // Start once 35% of the figure, or half a screen of it, is visible; stop when none of it is.
    new IntersectionObserver(([e]) => {
      const cover = e.intersectionRect.height / (e.rootBounds ? e.rootBounds.height : innerHeight);
      if (!e.isIntersecting) visible = false;
      else if (e.intersectionRatio >= 0.35 || cover >= 0.5) visible = true;
      sync();
    }, { threshold: [0, 0.2, 0.35, 0.5, 0.75] }).observe(root);
    if (btn) btn.addEventListener('click', () => { wanted = !wanted; sync(); });
    sync();
  }

  // Opacity of something shown from a to b, with soft edges of width w (figure units).
  const fadeIO = (u, a, b, w = 0.3) => clamp((u - a) / w) * (1 - clamp((u - b) / w));
  // Figures lay themselves out once, for the screen they load on.
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches;

  // Create the figure's SVG inside its container.
  // `fit` marks a layout drawn for narrow screens, which needs no sideways scrolling.
  function mount(root, W, H, label, fit) {
    const svg = el('svg', { class: fit ? 'fig fit' : 'fig', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
    root.querySelector('.fig-canvas').appendChild(svg);
    return svg;
  }

  window.PF = { C, mix, level, inkOn, clamp, ease, lerp, el, attr, rich, setRich, text, sym, defs, signal, noiseAt, blend, cell, paintCell, waveInk, passRing, march, flow, play, mount, fadeIO, narrow };
})();
