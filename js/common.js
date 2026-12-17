// Shared helpers. Every figure reads its numbers from the static tables in the page through WM.rows.
// Also provides shared 60fps tweening and Apple-spring sliding thumbs for segmented controls.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOut = (u) => { u = clamp(u); return 1 - Math.pow(1 - u, 3); };
  const easeOutExpo = (u) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(u)));
  const smoothstep = (u) => { u = clamp(u); return u * u * u * (10 - 15 * u + 6 * u * u); };

  function el(tag, attrs, html) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) { if (k === 'class') n.className = attrs[k]; else n.setAttribute(k, attrs[k]); }
    if (html != null) n.innerHTML = html;
    return n;
  }
  function svg(tag, attrs) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  // Smooth 60fps RAF tween returning a cancel handle.
  function tween(dur, onFrame, onDone) {
    if (reduced || dur <= 0) { onFrame(1); if (onDone) onDone(); return () => {}; }
    let raf = 0, alive = true;
    const t0 = performance.now();
    function step(now) {
      if (!alive) return;
      const u = clamp((now - t0) / dur);
      onFrame(u);
      if (u < 1) raf = requestAnimationFrame(step);
      else { raf = 0; if (onDone) onDone(); }
    }
    raf = requestAnimationFrame(step);
    return () => { alive = false; if (raf) cancelAnimationFrame(raf); };
  }

  // Upgrade any .seg segmented control with a smooth spring-sliding glass thumb.
  function enhanceSeg(seg, getActive) {
    if (!seg || seg.dataset.thumbReady) return { sync: () => {} };
    seg.dataset.thumbReady = '1';
    const thumb = el('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
    seg.prepend(thumb);
    seg.classList.add('has-thumb');
    let ready = false;
    function sync(instant) {
      const btn = getActive ? getActive() : seg.querySelector('[aria-pressed="true"], [aria-selected="true"]');
      if (!btn || seg.offsetWidth === 0) { thumb.style.opacity = '0'; return; }
      const x = btn.offsetLeft, y = btn.offsetTop, w = btn.offsetWidth, h = btn.offsetHeight;
      const isAccent = btn.classList.contains('accent');
      thumb.classList.toggle('is-accent', isAccent);
      if (instant || !ready || reduced) {
        thumb.style.transition = 'none';
        thumb.style.width = `${w}px`;
        thumb.style.height = `${h}px`;
        thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        thumb.style.opacity = '1';
        void thumb.offsetWidth;
        thumb.style.transition = '';
        ready = true;
      } else {
        thumb.style.width = `${w}px`;
        thumb.style.height = `${h}px`;
        thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        thumb.style.opacity = '1';
      }
    }
    addEventListener('resize', () => sync(true), { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => sync(true));
    requestAnimationFrame(() => sync(true));
    return { sync };
  }

  // Rows of a static data table: { g: group index, key, name, text: [cell text], num: [cell number] }.
  const cache = {};
  function rows(id) {
    if (cache[id]) return cache[id];
    const t = document.getElementById(id);
    if (!t) return (cache[id] = []);
    return (cache[id] = $$('tbody tr[data-key]', t).map((tr) => {
      const key = tr.dataset.key, all = $$('td', tr);
      const li = all.findIndex((td) => td.classList.contains('l'));
      const text = all.slice(li >= 0 ? li + 1 : 1).map((td) => td.textContent.trim());
      return { g: +tr.dataset.g, key, name: key.split('|').slice(1).join('|'), text, num: text.map((s) => parseFloat(s)) };
    }));
  }
  const row = (id, key) => rows(id).find((r) => r.key === key);

  // Entrance gate for figures. The callback runs once, as soon as a meaningful part of the node is
  // on screen. It also runs for a node that was already scrolled past, so an anchor jump, a restored
  // scroll position or a fast fling never leaves a figure stuck in its pre-entrance state. One shared
  // observer wakes the check and scroll, resize, load and hash changes back it up.
  const gates = new Set();
  let gateIO = null, gateQueued = false;
  function gateReady(node, vh) {
    const r = node.getBoundingClientRect();
    if (!r.width && !r.height) return false;           // display: none or a hidden panel. Wait for it.
    if (r.bottom <= 0) return true;                    // already above the viewport
    if (r.top >= vh) return false;
    const seen = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    return seen >= Math.min(r.height * 0.16, vh * 0.22) || r.top < vh * 0.5;
  }
  function sweepGates() {
    gateQueued = false;
    const vh = innerHeight || document.documentElement.clientHeight;
    gates.forEach((g) => {
      if (!gateReady(g.node, vh)) return;
      gates.delete(g);
      if (gateIO) gateIO.unobserve(g.node);
      try { g.cb(); } catch (err) { if (window.console) console.error(err); }
    });
  }
  function sweep() {
    if (gateQueued || !gates.size) return;
    gateQueued = true;
    requestAnimationFrame(sweepGates);
  }
  function onVisible(node, cb) {
    if (!node) return;
    if (typeof IntersectionObserver !== 'function') { cb(); return; }
    if (!gateIO) {
      gateIO = new IntersectionObserver(sweep, { threshold: [0, 0.05, 0.16, 0.3, 0.5] });
      addEventListener('scroll', sweep, { passive: true });
      addEventListener('resize', sweep, { passive: true });
      ['load', 'pageshow', 'hashchange'].forEach((type) => addEventListener(type, sweep));
      document.addEventListener('visibilitychange', sweep);
    }
    gates.add({ node, cb });
    gateIO.observe(node);
    sweep();
  }
  function pin(name) {
    const m = new RegExp('(?:^|[#&])' + name + '=([^&]*)').exec(location.hash);
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (err) { return null; }
  }

  window.WM = { $, $$, el, svg, rows, row, onVisible, sweep, pin, reduced, clamp, easeOut, easeOutExpo, smoothstep, tween, enhanceSeg };
})();
