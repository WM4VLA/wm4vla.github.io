// Chapter 3. Modularity.
// Two model tiles sit on one straight optical axis. Between them stands the only interface, an RGB
// image plane that straddles the decoupling seam. Axis 1 swaps the world model under a fixed VLA
// and Axis 2 swaps the VLA under a fixed world model. Clicking a tile selects the axis that swaps it.
// Both result matrices are built from #tab-dreamdojo and #tab-gr00t.
(function () {
  const { $, $$, el, rows, row, onVisible, pin, reduced, enhanceSeg } = window.WM;
  const root = $('#mod');
  if (!root) return;

  const HALF = {
    wm: {
      wm: { swap: true, k: 'World model', state: 'Upgraded', name: 'DreamDojo', note: 'replaces Cosmos-Predict2.5-2B' },
      vla: { swap: false, k: 'VLA policy', state: 'Fixed', name: 'π<sub>0.5</sub>', note: 'unchanged' },
    },
    vla: {
      wm: { swap: false, k: 'World model', state: 'Fixed', name: 'Cosmos-Predict2.5-2B', note: 'unchanged' },
      vla: { swap: true, k: 'VLA policy', state: 'Swapped', name: 'GR00T-N1.6', note: 'replaces π<sub>0.5</sub>' },
    },
  };

  const stage = $('#modStage', root);
  const halves = { wm: $('#modHalfWm', root), vla: $('#modHalfVla', root) };
  const segEl = $('.mod-bar .seg', root);
  const axisBtns = $$('.mod-bar [data-axis]', root);
  const seg = enhanceSeg(segEl, () => axisBtns.find((b) => b.getAttribute('aria-pressed') === 'true'));
  const BAR_MAX = 80;

  /* ---------- Result matrices: one component for both axes ---------- */
  const signed = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
  function matrix(host, corner, cols, body, deltas) {
    if (!host) return;
    const cell = (c, i) => `<span role="cell" class="mod-mx-c" style="--i:${i}"><b class="num">${c.text}</b><u><em style="--w:${clamp01(c.num / BAR_MAX) * 100}%"></em></u></span>`;
    host.style.setProperty('--cols', cols.length);
    host.innerHTML =
      `<div role="row" class="mod-mx-r is-head"><span role="columnheader" class="mod-mx-k">${corner}</span>${cols.map((c) => `<span role="columnheader">${c}</span>`).join('')}</div>` +
      body.map((r) => `<div role="row" class="mod-mx-r ${r.cls}"><span role="rowheader" class="mod-mx-k"><i></i>${r.label}</span>${r.cells.map(cell).join('')}</div>`).join('') +
      deltas.map((r) => `<div role="row" class="mod-mx-r is-delta"><span role="rowheader" class="mod-mx-k">${r.label}</span>${r.vals.map((v) => `<span role="cell" class="num">${v}</span>`).join('')}</div>`).join('');
  }
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const pick = (r, idx) => idx.map((i) => ({ text: r.text[i], num: r.num[i] }));

  // Axis 1 · Table 5, frozen policy, averaged over delays.
  (function () {
    const a = row('tab-dreamdojo', '1|Avg.|Cosmos'), b = row('tab-dreamdojo', '1|Avg.|DreamDojo');
    if (!a || !b) return;
    const heads = $$('#tab-dreamdojo thead th').map((th) => th.textContent.trim()).slice(2, 6);
    const idx = [0, 1, 2, 3];
    matrix($('#modMxWm', root), 'Difficulty', heads, [
      { label: 'Cosmos-Predict2.5-2B', cls: 'is-base', cells: pick(a, idx) },
      { label: 'DreamDojo', cls: 'is-new', cells: pick(b, idx) },
    ], [{ label: 'Gain in pp', vals: idx.map((i) => signed(b.num[i] - a.num[i])) }]);
    const gain = $('#modGainWm', root);
    if (gain) gain.textContent = `${signed(b.num[4] - a.num[4])} pp`;
  })();

  // Axis 2 · Table 6, GR00T-N1.6 macro success at each delay.
  (function () {
    const gr = rows('tab-gr00t'), ds = [1, 2, 3, 4];
    const get = (name) => ds.map((d) => gr.find((r) => r.g === d && r.name === name));
    const M = { plus: get('WM4VLA+'), wm: get('WM4VLA'), vlash: get('VLASH'), rtc: get('RTC') };
    if (Object.keys(M).some((k) => M[k].some((r) => !r))) return;
    const macro = (list) => list.map((r) => ({ text: r.text[4], num: r.num[4] }));
    const overV = ds.map((d, i) => M.plus[i].num[4] - M.vlash[i].num[4]);
    const overR = ds.map((d, i) => M.plus[i].num[4] - M.rtc[i].num[4]);
    matrix($('#modMxVla', root), 'Delay', ds.map((d) => `<span class="m">d</span> = ${d}`), [
      { label: 'WM4VLA+', cls: 'is-top', cells: macro(M.plus) },
      { label: 'WM4VLA', cls: 'is-new', cells: macro(M.wm) },
      { label: 'VLASH', cls: 'is-base', cells: macro(M.vlash) },
      { label: 'RTC', cls: 'is-base2', cells: macro(M.rtc) },
    ], [
      { label: 'WM4VLA+ over VLASH', vals: overV.map(signed) },
      { label: 'WM4VLA+ over RTC', vals: overR.map(signed) },
    ]);
    const put = (id, v) => { const n = $(id, root); if (n) n.textContent = v; };
    put('#modGainLo', signed(Math.min.apply(null, overV)));
    put('#modGainHi', signed(Math.max.apply(null, overV)));
    put('#modRtcLo', Math.min.apply(null, overR).toFixed(2));
    put('#modRtcHi', Math.max.apply(null, overR).toFixed(2));
  })();

  /* ---------- Tiles ---------- */
  function tileHTML(c) {
    return `<span class="mod-tile-k"><span>${c.k}</span><em>${c.state}</em></span>` +
      `<b class="mod-tile-n${c.name.length > 14 ? ' is-long' : ''}">${c.name}</b>` +
      `<span class="mod-tile-s">${c.note}</span>` +
      (c.swap ? '' : `<span class="mod-tile-a" aria-hidden="true">Swap this half<svg viewBox="0 0 12 12"><path d="M2.5 6h7M6.5 3l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`);
  }
  function setHalf(half, c, animate) {
    if (!half) return;
    const old = $('.mod-tile:not(.is-out)', half);
    const same = old && old.dataset.name === c.name;
    half.classList.toggle('is-swap', c.swap);
    half.setAttribute('aria-pressed', String(c.swap));
    if (same) return;
    const tile = el('div', { class: 'mod-tile' + (c.swap ? ' is-swap' : ''), 'data-name': c.name }, tileHTML(c));
    if (!old || !animate || reduced) {
      $$('.mod-tile', half).forEach((n) => n.remove());
      half.appendChild(tile);
      return;
    }
    // The outgoing module lifts out of the slot while the incoming one seats from below.
    old.classList.add('is-out');
    old.setAttribute('aria-hidden', 'true');
    tile.classList.add('is-in');
    half.appendChild(tile);
    setTimeout(() => old.remove(), 460);
    setTimeout(() => tile.classList.remove('is-in'), 760);
  }

  /* ---------- One pulse along the axis: world model, image plane, VLA ---------- */
  let lastFlow = 0;
  function flow() {
    if (reduced || document.hidden) return;
    lastFlow = performance.now();
    stage.classList.remove('go');
    void stage.offsetWidth;
    stage.classList.add('go');
  }

  function set(axis, animate) {
    root.dataset.axis = axis;
    axisBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.axis === axis)));
    seg.sync(!animate);
    setHalf(halves.wm, HALF[axis].wm, animate);
    setHalf(halves.vla, HALF[axis].vla, animate);
    $$('.mod-out', root).forEach((p) => {
      const show = p.dataset.panel === axis;
      p.hidden = !show;
      p.classList.remove('panel-enter');
      const mx = $('.mod-mx', p);
      if (mx) mx.classList.remove('in');
      if (!show) return;
      if (animate && !reduced) { void p.offsetWidth; p.classList.add('panel-enter'); }
      if (mx) {
        if (reduced || !shown) { if (reduced) mx.classList.add('in'); }
        else requestAnimationFrame(() => requestAnimationFrame(() => mx.classList.add('in')));
      }
    });
    if (animate) setTimeout(flow, 240);
  }

  axisBtns.forEach((b) => b.addEventListener('click', () => { if (b.dataset.axis !== root.dataset.axis) set(b.dataset.axis, true); }));
  Object.keys(halves).forEach((axis) => {
    const half = halves[axis];
    if (!half) return;
    half.addEventListener('click', () => { if (root.dataset.axis !== axis) set(axis, true); });
    half.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();                              // a button never scrolls the page on Space
      if (root.dataset.axis !== axis) set(axis, true);
    });
  });

  let shown = false, seen = false;
  set(pin('mod') === 'vla' ? 'vla' : 'wm', false);
  if (reduced) shown = true;
  else {
    onVisible(root, () => {
      shown = true;
      const mx = $('.mod-out:not([hidden]) .mod-mx', root);
      if (mx) mx.classList.add('in');
      setTimeout(flow, 350);
    });
    if (typeof IntersectionObserver === 'function') {
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.3 }).observe(stage);
    }
    setInterval(() => { if (seen && performance.now() - lastFlow > 4000) flow(); }, 8000);
  }
})();
