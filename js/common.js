// Shared helpers for WM4VLA interactive figures: palette tokens, SVG builders,
// animated pass outlines, flowing particles, and visibility-aware RAF playback.
(function () {
  const NS = 'http://www.w3.org/2000/svg';

  const C = {
    ink: '#1D1D1F',
    ink2: '#424245',
    muted: '#6E6E73',
    faint: '#86868B',
    line: '#E8E8ED',
    grid: '#D2D2D7',
    lane: '#F5F5F7',
    paper: '#FFFFFF',
    blue: '#0071E3',
    blueSoft: '#9CC8F4',
    tint: '#F2F7FD',
    deep: '#003A7A',
    belt: '#1F6F4A',
    beltDark: '#165336',
    ball: '#E8C538',
    ballEdge: '#B59217',
  };

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const smooth = x => { x = clamp(x); return x * x * x * (10 - 15 * x + 6 * x * x); };
  const lerp = (a, b, w) => a + (b - a) * w;

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function attr(e, k, v) {
    const c = e.__c || (e.__c = {});
    if (c[k] !== v) { c[k] = v; e.setAttribute(k, v); }
  }

  function setRich(e, parts) {
    parts = [].concat(parts);
    const key = JSON.stringify(parts);
    if (e.__rich === key) return e;
    e.__rich = key;
    e.textContent = '';
    const span = (s, a) => { const t = el('tspan', a, e); t.textContent = s.replace(/ /g, '\u00A0'); return t; };
    let back = null;
    for (const p of parts) {
      const reset = back ? { dy: back } : {};
      back = null;
      if (typeof p === 'string') { span(p, reset); continue; }
      span(p.m, { class: 'mt', ...reset });
      if (p.s != null && p.s !== '') {
        span(String(p.s), { 'font-size': '0.72em', dy: '0.28em' });
        back = '-0.20em';
      }
    }
    return e;
  }

  function rich(parent, x, y, parts, attrs) {
    const { fill, size, weight, ...rest } = attrs || {};
    const e = el('text', { x, y, ...rest }, parent);
    if (fill) e.style.fill = fill;
    if (size) e.style.fontSize = `${size}px`;
    if (weight) e.style.fontWeight = String(weight);
    return setRich(e, parts);
  }

  const text = (parent, x, y, s, attrs) => rich(parent, x, y, [s], attrs);
  const sym = (m, s) => ({ m, s });

  let uid = 0;
  function defs(svg) {
    const id = `wm${++uid}`;
    const d = el('defs', {}, svg);
    const pass = el('linearGradient', { id: `${id}-pass`, x1: 0, y1: 0, x2: 1, y2: 1 }, d);
    el('stop', { offset: '0%', 'stop-color': '#7DB8F5' }, pass);
    el('stop', { offset: '50%', 'stop-color': '#0071E3' }, pass);
    el('stop', { offset: '100%', 'stop-color': '#003A7A' }, pass);

    const heads = {};
    for (const [name, color] of Object.entries({ gray: C.faint, blue: C.blue, deep: C.deep, ink: C.ink })) {
      const m = el('marker', { id: `${id}-${name}`, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, d);
      el('path', { d: 'M0,1 L9,5 L0,9 Z', fill: color }, m);
      heads[name] = `url(#${id}-${name})`;
    }
    return { pass: `url(#${id}-pass)`, heads, root: d, id };
  }

  function passRing(parent, D, attrs) {
    return el('rect', { fill: 'none', stroke: D.pass, 'stroke-width': 2.2, 'stroke-dasharray': '9 5', 'stroke-linecap': 'round', opacity: 0, ...attrs }, parent);
  }
  const march = (ring, t, speed = 20) => attr(ring, 'stroke-dashoffset', (-t * speed).toFixed(1));

  function flow(parent, n = 3, color = C.blue, r = 2.4) {
    const dots = Array.from({ length: n }, () => el('circle', { r, fill: color, opacity: 0 }, parent));
    return (x1, y1, x2, y2, phase, op) => dots.forEach((d, q) => {
      const f = (((phase + q / n) % 1) + 1) % 1;
      attr(d, 'cx', (x1 + (x2 - x1) * f).toFixed(1));
      attr(d, 'cy', (y1 + (y2 - y1) * f).toFixed(1));
      attr(d, 'opacity', (op * Math.min(1, f / 0.16, (1 - f) / 0.16)).toFixed(2));
    });
  }

  const ICON_PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor"/><rect x="7.4" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6 L10.4 6 L3 10.4 Z" fill="currentColor"/></svg>';

  function play(root, { duration, unitMs, holdMs = 1500, still = duration * 0.55, render, seamless = false, progress = !seamless }) {
    const btn = root.querySelector('.fig-ctrl');
    const canvas = root.querySelector('.fig-canvas');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const span = duration * unitMs;
    const total = span + (seamless ? 0 : holdMs);
    const FADE = seamless ? 0 : 240;

    let wanted = !reduced, visible = false, raf = 0, last = 0, loop = 0, fadeIn = false, rate = 1;
    let pos = reduced ? still * unitMs : 0;
    let bar = null;
    if (progress && root.querySelector('.fig-bar')) {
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
      if (o !== shown && canvas) { shown = o; canvas.style.opacity = o === 1 ? '' : ease(o).toFixed(3); }
    };

    function frame(now) {
      pos += last ? Math.min(now - last, 80) * rate : 0;
      last = now;
      if (pos >= total) { pos -= total; loop++; fadeIn = FADE > 0; }
      draw();
      raf = requestAnimationFrame(frame);
    }

    function sync() {
      const run = wanted && visible && !document.hidden;
      if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
      else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
      root.classList.toggle('is-playing', run);
      if (btn) {
        btn.innerHTML = wanted ? `${ICON_PAUSE}Pause` : `${ICON_PLAY}Play`;
        btn.setAttribute('aria-pressed', String(!wanted));
      }
    }

    root.addEventListener('wm:seek', e => { pos = clamp(e.detail, 0, duration) * unitMs; fadeIn = false; draw(); });
    root.addEventListener('wm:pause', () => { wanted = false; sync(); });
    root.addEventListener('wm:play', () => { wanted = true; sync(); });
    root.addEventListener('wm:rate', e => { rate = clamp(e.detail, 0.25, 2.5); });
    document.addEventListener('visibilitychange', sync);
    draw();

    new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) visible = false;
      else if (e.intersectionRatio >= 0.2) visible = true;
      sync();
    }, { threshold: [0, 0.2, 0.5] }).observe(root);

    if (btn) btn.addEventListener('click', () => { wanted = !wanted; sync(); });
    sync();
    return { draw, getPos: () => pos / unitMs };
  }

  function mount(root, W, H, label, fit) {
    const svg = el('svg', { class: fit ? 'fig fit' : 'fig', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
    root.querySelector('.fig-canvas').appendChild(svg);
    return svg;
  }

  window.WM = { C, clamp, ease, smooth, lerp, el, attr, rich, setRich, text, sym, defs, passRing, march, flow, play, mount };
})();
