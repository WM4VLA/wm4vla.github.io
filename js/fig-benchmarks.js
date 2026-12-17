// Chapter 4 benchmark charts. Part A real-world bars and the five-tab explorer of Part C.
// Every plotted number is read at runtime from the static paper tables through WM.rows and WM.row.
// Derived values are limited to means over the four delay rows of one table and differences of two cells.
(function () {
  const { $, $$, el, svg, rows, row, onVisible, reduced, clamp, smoothstep, easeOutExpo, tween, enhanceSeg } = window.WM;

  const C = {
    blue: '#0071E3', deep: '#15467A', slate: '#5C6470', mute: '#9096A0', mid: '#7A828E',
    pale: '#B5B9C0', stone: '#A39C92', hz: '#6B7785', warn: '#B0562B',
  };
  const MINUS = '−';
  const f1 = (n) => n.toFixed(1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const round2 = (v) => Math.round(v * 100 + 1e-7) / 100;
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const signed = (v, d) => (v < 0 ? MINUS : '+') + Math.abs(v).toFixed(d == null ? 2 : d);
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const DELAYS = [1, 2, 3, 4];
  const TIERS = ['Easy', 'Medium', 'Hard', 'Very Hard', 'Macro'];
  const TIERS_S = ['Easy', 'Med.', 'Hard', 'V. Hard', 'Macro'];
  const M = (v) => `<span class="m">${v}</span>`;
  const DELAY_OPTS = [{ v: 'avg', html: 'Avg' }].concat(DELAYS.map((d) => ({ v: d, html: `${M('d')} = ${d}` })));
  const delayWord = (d) => (d === 'avg' ? 'mean of d = 1 to 4' : `d = ${d}`);

  /* ---------- table access ---------- */
  const at = (id, g, name) => rows(id).find((r) => r.g === g && r.name === name);
  // Five tier cells of one method at one delay. 'avg' is the mean of its four delay rows.
  function cells(id, name, d) {
    if (d !== 'avg') {
      const r = at(id, d, name);
      return r ? { v: r.num.slice(0, 5), t: r.text.slice(0, 5) } : null;
    }
    const rs = DELAYS.map((k) => at(id, k, name));
    if (rs.some((r) => !r)) return null;
    const v = range(5).map((i) => round2(mean(rs.map((r) => r.num[i]))));
    return { v, t: v.map((x) => x.toFixed(2)) };
  }
  const keyed = (id, key) => { const r = row(id, key); return r ? { v: r.num.slice(0, 5), t: r.text.slice(0, 5) } : null; };
  // The paper reports delay-averaged rows for WM4VLA and WM4VLA+ in Table 5 (Cosmos rows). They are used
  // for 'avg' whenever the four per-delay Cosmos rows match the main table cell for cell.
  function paperAvg(id, name, g) {
    const same = DELAYS.every((d) => {
      const a = at(id, d, name), b = row('tab-dreamdojo', `${g}|${d}|Cosmos`);
      return a && b && a.text.slice(0, 5).join() === b.text.slice(0, 5).join();
    });
    return same ? keyed('tab-dreamdojo', `${g}|Avg.|Cosmos`) : null;
  }
  function seedSd(name, d) {
    const r = row('tab-multiseed', `0|${name}|d=${d}`);
    if (!r) return null;
    const t = r.text.slice(0, 5).map((s) => (s.split('±')[1] || '').trim());
    return t.every((s) => s) ? { v: t.map(parseFloat), t } : null;
  }

  /* ---------- shared plumbing ---------- */
  function watch(plot, draw) {
    let lastW = 0, raf = 0;
    const run = () => { raf = 0; const w = Math.round(plot.clientWidth); if (w && w !== lastW) { lastW = w; draw(w); } };
    const queue = () => { if (!raf) raf = requestAnimationFrame(run); };
    if (typeof ResizeObserver === 'function') new ResizeObserver(queue).observe(plot);
    else addEventListener('resize', queue, { passive: true });
    run();
    return run;
  }
  // A hidden tab panel has no width. When one is shown, its charts measure, draw and replay at once.
  const panelHooks = new Map();
  function onPanelShow(node, fn) {
    const p = node.closest('.tabpanel');
    if (!p || typeof MutationObserver !== 'function') return;
    if (!panelHooks.has(p)) {
      const list = [];
      panelHooks.set(p, list);
      new MutationObserver(() => { if (!p.hidden) list.forEach((f) => f()); }).observe(p, { attributes: true, attributeFilter: ['hidden'] });
    }
    panelHooks.get(p).push(fn);
  }
  // Entrance: reset to the empty state, then play once the chart is on screen. Re-armed on every tab show.
  function reveal(host, measure, reset, enter) {
    if (reduced) { onPanelShow(host, measure); return; }
    let gen = 0;
    const arm = () => { const g = ++gen; reset(); onVisible(host, () => { if (g === gen) enter(); }); };
    arm();
    onPanelShow(host, () => { measure(); arm(); });
  }
  function makeSeg(aria, opts, value, onPick, anchor) {
    const box = el('div', { class: 'seg bm-seg', role: 'group', 'aria-label': aria });
    const btns = opts.map((o) => {
      const b = el('button', { type: 'button', 'aria-pressed': String(o.v === value) }, o.html);
      b.addEventListener('click', () => {
        if (b.getAttribute('aria-pressed') === 'true') return;
        btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        th.sync();
        onPick(o.v);
      });
      box.appendChild(b);
      return b;
    });
    const th = enhanceSeg(box);
    // The control is not attached yet, so its tab panel is found through the chart host.
    onPanelShow(anchor || box, () => th.sync(true));
    return box;
  }
  function floatTip(tip, cx, half, w, top) {
    const tw = tip.offsetWidth, left = cx + half + 10 + tw > w ? cx - half - 10 - tw : cx + half + 10;
    tip.style.left = Math.max(0, Math.min(w - tw, left)) + 'px';
    tip.style.top = (w < 480 ? -(tip.offsetHeight + 6) : top) + 'px';
    tip.classList.add('on');
  }
  const localX = (root, e, w) => { const b = root.getBoundingClientRect(); return (e.clientX - b.left) * w / b.width; };
  // Legend whose entries spotlight one series. Click pins the spotlight for touch and keyboard.
  function legendOf(box, onHot) {
    let pinned = null, hover = null;
    const emit = () => onHot(hover || pinned);
    return function fill(items, ref) {
      box.textContent = '';
      if (items.some((s) => s.note != null)) box.appendChild(el('span', { class: 'bm-leg-k' }, 'Mean'));
      if (pinned && !items.some((s) => s.id === pinned)) pinned = null;
      hover = null;
      items.forEach((s) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(pinned === s.id), 'data-s': s.id },
          `<i class="${s.line ? 'ln' : 'sq'}" style="background:${s.c}"></i><span>${s.label}</span>${s.note != null ? `<b class="num">${s.note}</b>` : ''}`);
        const on = () => { hover = s.id; emit(); }, off = () => { if (hover === s.id) { hover = null; emit(); } };
        b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off);
        b.addEventListener('focus', on); b.addEventListener('blur', off);
        b.addEventListener('click', () => {
          pinned = pinned === s.id ? null : s.id;
          $$('button', box).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.s === pinned)));
          emit();
        });
        box.appendChild(b);
      });
      if (ref) box.appendChild(el('span', { class: 'bm-ref-k' }, `<i></i>${ref}`));
      emit();
    };
  }

  /* ---------- grouped vertical bars ---------- */
  // o: { groups, groupsShort, slots, init, controls, model(state), head(state, g), stat(model) }
  // model: { series: [{ id, label, c, lead, v, t, sd }], ref: { label, v, t }, pills: [number] }
  function barChart(host, o) {
    const state = Object.assign({}, o.init);
    const NS = o.slots, NG = o.groups.length, YMAX = o.yMax || 80, YSTEP = 20;
    const bar = el('div', { class: 'bm-bar' });
    const stat = el('p', { class: 'bm-stat', 'aria-live': 'polite' });
    const plot = el('div', { class: 'bm-plot' });
    const legendBox = el('div', { class: 'legend bm-legend' });
    const tip = el('div', { class: 'chart-tip bm-tip', role: 'status' });
    (o.controls || []).forEach((c) => bar.appendChild(makeSeg(c.aria, c.opts, state[c.key], (v) => { state[c.key] = v; update(); }, host)));
    if (o.stat) bar.appendChild(stat);
    if (bar.childElementCount) host.appendChild(bar);
    host.append(plot, legendBox);

    let model = o.model(state), geo = null, root = null, N = null, stop = null, live = reduced, hot = null, curG = -1;
    const target = (m) => ({
      n: m.series.length,
      v: range(NS).map((s) => range(NG).map((g) => (m.series[s] ? m.series[s].v[g] : 0))),
      sd: range(NG).map((g) => (m.series[0].sd ? m.series[0].sd.v[g] : 0)),
      pill: m.pills ? m.pills.slice() : null,
    });
    const zero = (m) => { const t = target(m); t.v = t.v.map((a) => a.map(() => 0)); t.sd = t.sd.map(() => 0); return t; };
    const copy = (c) => ({ n: c.n, v: c.v.map((a) => a.slice()), sd: c.sd.slice(), pill: c.pill ? c.pill.slice() : null });
    let cur = live ? target(model) : zero(model);
    const fillLegend = legendOf(legendBox, (id) => { hot = id; spot(); });

    function barPath(x, y, w, base) {
      const h = base - y;
      if (h < 0.4 || w <= 0) return `M${f1(x)} ${f1(base)}h${f1(Math.max(0, w))}`;
      const r = Math.min(4, h, w / 2);
      return `M${f1(x)} ${f1(base)}V${f1(y + r)}Q${f1(x)} ${f1(y)} ${f1(x + r)} ${f1(y)}H${f1(x + w - r)}Q${f1(x + w)} ${f1(y)} ${f1(x + w)} ${f1(y + r)}V${f1(base)}Z`;
    }

    function draw(w) {
      const h = Math.round(clamp(w * (o.aspect || 0.46), o.minH || 250, o.maxH || 400));
      const m = { l: 34, r: 6, t: 34, b: 30 };
      const band = (w - m.l - m.r) / NG, base = h - m.b;
      const y = (v) => base - v / YMAX * (base - m.t);
      const short = band < 78;
      geo = { w, h, m, band, base, y, x0: m.l, cap: o.cap || 34, short, pillW: short ? 42 : 60 };
      plot.textContent = '';
      root = svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, tabindex: 0, role: 'img' });
      for (let v = 0; v <= YMAX; v += YSTEP) {
        root.appendChild(svg('line', { class: v ? 'grid' : 'axis', x1: m.l, x2: w - m.r, y1: f1(y(v)), y2: f1(y(v)) }));
        const t = svg('text', { x: m.l - 8, y: f1(y(v) + 3.8), 'text-anchor': 'end' }); t.textContent = v; root.appendChild(t);
      }
      const yt = svg('text', { class: 'ttl', x: 0, y: 11 }); yt.textContent = 'Success (%)'; root.appendChild(yt);
      const hi = svg('rect', { class: 'band', x: 0, y: m.t - 8, width: f1(band - 6), height: f1(base - m.t + 8), rx: 8 });
      root.appendChild(hi);
      if (o.split) root.appendChild(svg('line', { class: 'split', x1: f1(m.l + band * (NG - 1)), x2: f1(m.l + band * (NG - 1)), y1: m.t - 4, y2: h - 6 }));
      const labels = (short && o.groupsShort) || o.groups;
      labels.forEach((name, g) => {
        const t = svg('text', { class: 'gl' + (o.split && g === NG - 1 ? ' is-key' : ''), x: f1(m.l + band * (g + 0.5)), y: h - 9, 'text-anchor': 'middle' });
        t.textContent = name; root.appendChild(t);
      });
      N = { hi, bars: [], whisk: [], halo: [], refs: [], pills: [] };
      for (let s = NS - 1; s >= 0; s--) {
        N.bars[s] = range(NG).map(() => root.appendChild(svg('path', { class: 'bar' })));
      }
      for (let g = 0; g < NG; g++) {
        N.refs[g] = root.appendChild(svg('line', { class: 'ref' }));
        N.halo[g] = root.appendChild(svg('path', { class: 'whisk halo' }));
        N.whisk[g] = root.appendChild(svg('path', { class: 'whisk' }));
      }
      if (model.pills) {
        for (let g = 0; g < NG; g++) {
          const p = svg('g', { class: 'pill' });
          p.appendChild(svg('rect', { x: -geo.pillW / 2, y: -9, width: geo.pillW, height: 18, rx: 9 }));
          const t = svg('text', { x: 0, y: 3.7, 'text-anchor': 'middle' });
          p.appendChild(t); root.appendChild(p);
          N.pills[g] = { g: p, t };
        }
      }
      plot.append(root, tip);
      const pick = (e) => show(clamp(Math.floor((localX(root, e, w) - m.l) / band), 0, NG - 1));
      root.addEventListener('pointermove', pick);
      root.addEventListener('pointerdown', pick);
      root.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && document.activeElement !== root) hide(); });
      root.addEventListener('focus', () => { if (root.matches(':focus-visible')) show(curG < 0 ? NG - 1 : curG); });
      root.addEventListener('blur', hide);
      root.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(clamp((curG < 0 ? NG - 1 : curG) + (e.key === 'ArrowRight' ? 1 : -1), 0, NG - 1)); }
        else if (e.key === 'Home') { e.preventDefault(); show(0); }
        else if (e.key === 'End') { e.preventDefault(); show(NG - 1); }
        else if (e.key === 'Escape') hide();
      });
      dress(); paint(); spot();
      if (curG >= 0) show(curG);
    }

    // Identity: colors, series keys and the accessible summary follow the model.
    function dress() {
      if (!root) return;
      for (let s = 0; s < NS; s++) {
        const ser = model.series[s];
        N.bars[s].forEach((b) => { if (ser) { b.setAttribute('fill', ser.c); b.setAttribute('data-s', ser.id); } });
      }
      N.pills.forEach((p, g) => p.g.classList.toggle('neg', model.pills[g] < 0));
      // Spoken summary: sentence case and commas in place of the visual middle dots.
      const say = (t) => { t = t.replace(/ · /g, ', '); return t.charAt(0).toUpperCase() + t.slice(1); };
      root.setAttribute('aria-label', `${o.title}. ${say(o.head(state, -1))}. Success in percent. ` + model.series.map((s) =>
        `${s.label}: ` + o.groups.map((gname, g) => `${gname} ${s.t[g]}`).join(', ')).join('. ') +
        (model.ref ? `. ${say(model.ref.label)}: ${model.ref.t.join(', ')}` : '') + '.');
    }

    function paint() {
      if (!root) return;
      const { band, base, y, x0, cap } = geo, gap = 2, n = cur.n;
      const bw = Math.min(cap, (band * 0.78 - gap * (n - 1)) / n), tot = n * bw + (n - 1) * gap;
      for (let g = 0; g < NG; g++) {
        const gx = x0 + g * band + (band - tot) / 2;
        let top = base;
        for (let s = 0; s < NS; s++) {
          const node = N.bars[s][g], on = clamp(n - s);
          const yy = y(cur.v[s][g]);
          node.setAttribute('d', barPath(gx + s * (bw + gap), yy, bw, base));
          node.style.opacity = on < 1 ? on.toFixed(3) : '';
          if (on > 0.5) top = Math.min(top, yy);
        }
        const sd = cur.sd[g], cx = gx + bw / 2, wk = N.whisk[g], hl = N.halo[g];
        if (sd > 0.02) {
          const a = y(cur.v[0][g] + sd), b = y(Math.max(0, cur.v[0][g] - sd)), c = Math.min(4, bw / 2 - 1);
          const d = `M${f1(cx)} ${f1(a)}V${f1(b)}M${f1(cx - c)} ${f1(a)}h${f1(2 * c)}M${f1(cx - c)} ${f1(b)}h${f1(2 * c)}`;
          wk.setAttribute('d', d); hl.setAttribute('d', d);
          wk.style.opacity = hl.style.opacity = clamp(sd / 0.3).toFixed(2);
          top = Math.min(top, a);
        } else { wk.setAttribute('d', ''); hl.setAttribute('d', ''); wk.style.opacity = hl.style.opacity = '0'; }
        const rf = N.refs[g];
        if (model.ref) {
          const ry = f1(y(model.ref.v[g]));
          rf.setAttribute('x1', f1(gx - 5)); rf.setAttribute('x2', f1(gx + tot + 5));
          rf.setAttribute('y1', ry); rf.setAttribute('y2', ry);
        }
        if (cur.pill && N.pills[g]) {
          const p = N.pills[g];
          p.g.setAttribute('transform', `translate(${f1(gx + tot / 2)} ${f1(top - 16)})`);
          const txt = signed(cur.pill[g]) + (!geo.short && g === NG - 1 ? ' pp' : '');
          if (p.t.textContent !== txt) p.t.textContent = txt;
        }
      }
    }

    function run(from, to, dur, stagger) {
      if (stop) stop();
      const span = 1 + stagger * (NG - 1);
      stop = tween(dur, (u) => {
        cur.n = lerp(from.n, to.n, easeOutExpo(u));
        for (let g = 0; g < NG; g++) {
          const k = easeOutExpo(clamp(u * span - stagger * g));
          for (let s = 0; s < NS; s++) cur.v[s][g] = lerp(from.v[s][g], to.v[s][g], k);
          cur.sd[g] = lerp(from.sd[g], to.sd[g], k);
          if (cur.pill && from.pill && to.pill) cur.pill[g] = lerp(from.pill[g], to.pill[g], k);
        }
        paint();
      }, () => { stop = null; cur = copy(to); paint(); });
    }

    function spot() {
      if (!root) return;
      root.classList.toggle('dim', !!hot);
      $$('.bar', root).forEach((b) => b.classList.toggle('hot', b.dataset.s === hot));
      tip.querySelectorAll('div[data-s]').forEach((d) => d.classList.toggle('lead', hot ? d.dataset.s === hot : d.dataset.lead === '1'));
    }

    function show(g) {
      curG = g;
      const { band, x0, w, m } = geo;
      root.classList.add('on');
      N.hi.style.transform = `translateX(${f1(x0 + g * band + 3)}px)`;
      const lead = model.series.find((s) => s.lead);
      const others = model.series.filter((s) => !s.hero);
      const rival = others.slice().sort((a, b) => b.v[g] - a.v[g])[0];
      tip.innerHTML = `<h5>${o.head(state, g)}</h5>` +
        model.series.slice().sort((a, b) => b.v[g] - a.v[g]).map((s) =>
          `<div data-s="${s.id}" data-lead="${s.lead ? 1 : 0}"${(hot ? s.id === hot : s.lead) ? ' class="lead"' : ''}><span><i style="background:${s.c}"></i>${s.label}</span>` +
          `<b>${s.t[g]}${s.sd ? `<em> ± ${s.sd.t[g]}</em>` : ''}</b></div>`).join('') +
        (model.ref ? `<div class="rf"><span><i></i>${model.ref.label}</span><b>${model.ref.t[g]}</b></div>` : '') +
        (rival && rival !== lead ? `<div class="dl"><span>Δ vs ${rival.label}</span><b>${signed(lead.v[g] - rival.v[g])} pp</b></div>` : '');
      floatTip(tip, x0 + (g + 0.5) * band, band / 2 - 4, w, m.t - 8);
    }
    function hide() {
      curG = -1;
      if (root) root.classList.remove('on');
      tip.classList.remove('on');
    }

    let legendKey = '';
    function chrome() {
      const key = model.series.map((s) => s.id).join('|') + (model.ref ? model.ref.label : '');
      if (key !== legendKey) { legendKey = key; fillLegend(model.series, model.ref && model.ref.label); }
      if (o.stat) stat.innerHTML = o.stat(model, state);
    }
    function update() {
      const next = o.model(state);
      if (!next) return;
      model = next;
      chrome(); dress(); spot();
      if (!root || !live) { cur = live ? target(model) : zero(model); paint(); }
      else run(copy(cur), target(model), 640, 0);
      if (curG >= 0 && root) show(curG);
    }

    chrome();
    const measure = watch(plot, draw);
    reveal(host, measure,
      () => { live = false; if (stop) { stop(); stop = null; } cur = zero(model); paint(); if (root) root.classList.add('pre'); },
      () => { live = true; if (root) root.classList.remove('pre'); run(zero(model), target(model), 1050, 0.09); });
    document.addEventListener('pointerdown', (e) => { if (curG >= 0 && !plot.contains(e.target)) hide(); });
  }

  /* ---------- horizon line charts with a PSNR / SSIM morph ---------- */
  // o: { title, series: [{ id, label, c, lead, sw, dash, psnr: { v, t, avg }, ssim: { v, t, avg } }], ribbon: [i, j, color], badge(metric) }
  const METRIC = {
    psnr: { label: 'PSNR (dB)', unit: ' dB', dp: 2 },
    ssim: { label: 'SSIM', unit: '', dp: 4 },
  };
  function nice(lo, hi) {
    const raw = (hi - lo) / 3.5, p = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw);
    const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step;
    const dp = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    const ticks = [];
    for (let v = a; v <= b + step * 1e-6; v += step) ticks.push(+v.toFixed(dp + 2));
    return { a, b, ticks, fmt: (v) => v.toFixed(dp) };
  }
  let uid = 0;
  function lineChart(host, o) {
    const HS = [1, 2, 3, 4, 5, 6], S = o.series;
    const DOM = {};
    ['psnr', 'ssim'].forEach((k) => {
      const all = S.flatMap((s) => s[k].v);
      DOM[k] = nice(Math.min.apply(null, all), Math.max.apply(null, all));
    });
    const bar = el('div', { class: 'bm-bar' });
    const badge = el('p', { class: 'bm-stat', 'aria-live': 'polite' });
    const plot = el('div', { class: 'pl-plot bm-line' });
    const legendBox = el('div', { class: 'legend bm-legend' });
    const tip = el('div', { class: 'chart-tip bm-tip', role: 'status' });
    let metric = 'psnr', mu = 0, stopMorph = null, live = reduced, cur = 0, hot = null;
    let root = null, geo = null, clip = null, cross = null, rib = null, ser = [];
    bar.appendChild(makeSeg('Metric', [{ v: 'psnr', html: 'PSNR (dB)' }, { v: 'ssim', html: 'SSIM' }], metric, setMetric, host));
    bar.appendChild(badge);
    host.append(bar, plot, legendBox);
    const fillLegend = legendOf(legendBox, (id) => { hot = id; spot(); });
    const chrome = () => {
      badge.innerHTML = o.badge(metric);
      fillLegend(S.map((s) => ({ id: s.id, label: s.label, c: s.c, line: true, note: s[metric].avg })), null);
    };

    const yPix = (s, j) => geo.y.psnr(s.psnr.v[j]) * (1 - mu) + geo.y.ssim(s.ssim.v[j]) * mu;
    function draw(w) {
      const h = Math.round(clamp(w * 0.58, 232, 330)), m = { l: 46, r: 14, t: 26, b: 42 };
      const x = (hz) => m.l + 12 + (hz - 1) / 5 * (w - m.l - m.r - 24);
      const sc = (d) => (v) => h - m.b - (v - d.a) / (d.b - d.a) * (h - m.b - m.t);
      geo = { w, h, m, x, y: { psnr: sc(DOM.psnr), ssim: sc(DOM.ssim) } };
      plot.textContent = '';
      root = svg('svg', {
        viewBox: `0 0 ${w} ${h}`, width: w, height: h, tabindex: 0, role: 'img', 'data-metric': metric,
        'aria-label': `${o.title}. PSNR in dB and SSIM at forecast horizons 1 to 6. ` + S.map((s) => `${s.label}: PSNR ${s.psnr.t.join(', ')}. SSIM ${s.ssim.t.join(', ')}`).join('. ') + '.',
      });
      const id = `bmc${++uid}`, defs = svg('defs'), cp = svg('clipPath', { id });
      clip = svg('rect', { x: 0, y: 0, width: live ? w : 0, height: h });
      cp.appendChild(clip); defs.appendChild(cp); root.appendChild(defs);
      ['psnr', 'ssim'].forEach((k) => {
        const g = svg('g', { class: 'tk', 'data-m': k });
        DOM[k].ticks.forEach((v) => {
          const py = f1(geo.y[k](v));
          g.appendChild(svg('line', { class: 'grid', x1: m.l, x2: w - m.r, y1: py, y2: py }));
          const t = svg('text', { x: m.l - 8, y: f1(geo.y[k](v) + 3.8), 'text-anchor': 'end' }); t.textContent = DOM[k].fmt(v); g.appendChild(t);
        });
        const yt = svg('text', { class: 'ttl', x: 0, y: 11 }); yt.textContent = METRIC[k].label; g.appendChild(yt);
        root.appendChild(g);
      });
      root.appendChild(svg('line', { class: 'axis', x1: m.l, x2: w - m.r, y1: h - m.b, y2: h - m.b }));
      HS.forEach((hz) => {
        const t = svg('text', { x: f1(x(hz)), y: h - m.b + 18, 'text-anchor': 'middle' }); t.textContent = hz; root.appendChild(t);
      });
      const xt = svg('text', { class: 'ttl', x: f1((m.l + w - m.r) / 2), y: h - 4, 'text-anchor': 'middle' }); xt.textContent = 'Forecast horizon h'; root.appendChild(xt);
      cross = svg('line', { class: 'cross', x1: 0, x2: 0, y1: m.t, y2: h - m.b });
      root.appendChild(cross);
      const layer = svg('g', { 'clip-path': `url(#${id})` });
      root.appendChild(layer);
      rib = o.ribbon ? layer.appendChild(svg('path', { class: 'rib', fill: o.ribbon[2] })) : null;
      ser = S.slice().reverse().map((s) => {
        const g = svg('g', { class: 'ser', 'data-s': s.id });
        const p = svg('path', { class: 'ln' + (s.lead ? ' lead' : ''), stroke: s.c, 'stroke-width': s.sw || 2 });
        if (s.dash) p.setAttribute('stroke-dasharray', s.dash);
        g.appendChild(p);
        const mk = HS.map(() => g.appendChild(svg('circle', { class: 'mk', r: s.lead ? 4.5 : 4, fill: s.c })));
        layer.appendChild(g);
        return { s, g, p, mk };
      });
      plot.append(root, tip);
      const pick = (e) => show(clamp(Math.round((localX(root, e, w) - x(1)) / (x(2) - x(1))) + 1, 1, 6));
      root.addEventListener('pointermove', pick);
      root.addEventListener('pointerdown', pick);
      root.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && document.activeElement !== root) hide(); });
      root.addEventListener('focus', () => { if (root.matches(':focus-visible')) show(cur || 6); });
      root.addEventListener('blur', hide);
      root.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(clamp((cur || 6) + (e.key === 'ArrowRight' ? 1 : -1), 1, 6)); }
        else if (e.key === 'Home') { e.preventDefault(); show(1); }
        else if (e.key === 'End') { e.preventDefault(); show(6); }
        else if (e.key === 'Escape') hide();
      });
      paint(); spot();
      if (cur) show(cur);
    }
    function paint() {
      if (!root) return;
      const pts = (s) => HS.map((hz, j) => [geo.x(hz), yPix(s, j)]);
      ser.forEach(({ s, p, mk }) => {
        const q = pts(s);
        p.setAttribute('d', q.map((c, j) => `${j ? 'L' : 'M'}${f1(c[0])} ${f1(c[1])}`).join(''));
        mk.forEach((node, j) => {
          node.setAttribute('cx', f1(q[j][0])); node.setAttribute('cy', f1(q[j][1]));
          node.style.transformOrigin = `${f1(q[j][0])}px ${f1(q[j][1])}px`;
        });
      });
      if (rib) {
        const a = pts(S[o.ribbon[0]]), b = pts(S[o.ribbon[1]]).reverse();
        rib.setAttribute('d', a.concat(b).map((c, j) => `${j ? 'L' : 'M'}${f1(c[0])} ${f1(c[1])}`).join('') + 'Z');
      }
    }
    function spot() {
      if (!root) return;
      root.classList.toggle('dim', !!hot);
      ser.forEach(({ s, g }) => g.classList.toggle('hot', s.id === hot));
      tip.querySelectorAll('div[data-s]').forEach((d) => d.classList.toggle('lead', hot ? d.dataset.s === hot : d.dataset.lead === '1'));
    }
    function show(hz) {
      cur = hz;
      const MT = METRIC[metric], j = hz - 1, cx = geo.x(hz), lead = S[0];
      root.classList.add('on');
      cross.style.transform = `translateX(${f1(cx)}px)`;
      ser.forEach(({ mk }) => mk.forEach((node, k) => node.classList.toggle('hot', k === j)));
      tip.innerHTML = `<h5>h = ${hz} · ${MT.label}</h5>` +
        S.map((s) => `<div data-s="${s.id}" data-lead="${s.lead ? 1 : 0}"${(hot ? s.id === hot : s.lead) ? ' class="lead"' : ''}><span><i style="background:${s.c}"></i>${s.label}</span><b>${s[metric].t[j]}</b></div>`).join('') +
        (S.length > 2
          ? S.slice(1).map((s) => `<div class="dl"><span>Δ ${s.label}</span><b>${signed(s[metric].v[j] - lead[metric].v[j], MT.dp)}${MT.unit}</b></div>`).join('')
          : `<div class="dl"><span>Δ</span><b>${signed(lead[metric].v[j] - S[1][metric].v[j], MT.dp)}${MT.unit}</b></div>`);
      floatTip(tip, cx, 4, geo.w, geo.m.t);
    }
    function hide() {
      cur = 0;
      if (!root) return;
      root.classList.remove('on');
      ser.forEach(({ mk }) => mk.forEach((node) => node.classList.remove('hot')));
      tip.classList.remove('on');
    }
    function setMetric(k) {
      metric = k;
      if (root) root.setAttribute('data-metric', k);
      chrome();
      if (cur) show(cur);
      const from = mu, to = k === 'ssim' ? 1 : 0;
      if (stopMorph) stopMorph();
      stopMorph = tween(680, (u) => { mu = lerp(from, to, smoothstep(u)); paint(); }, () => { mu = to; paint(); stopMorph = null; });
    }
    let stopIn = null;
    chrome();
    const measure = watch(plot, draw);
    reveal(host, measure,
      () => { live = false; if (stopIn) { stopIn(); stopIn = null; } if (clip) clip.setAttribute('width', 0); },
      () => {
        live = true;
        if (!clip) return;
        stopIn = tween(1100, (u) => clip.setAttribute('width', f1(geo.w * easeOutExpo(u))), () => { stopIn = null; clip.setAttribute('width', geo.w); });
      });
    document.addEventListener('pointerdown', (e) => { if (cur && !plot.contains(e.target)) hide(); });
  }

  /* ---------- Part A: real-world conveyor picking ---------- */
  (function real() {
    const host = $('#bmReal');
    if (!host) return;
    const METHODS = [
      { key: '0|WM4VLA', label: 'WM4VLA', c: C.blue, me: true },
      { key: '0|RTC', label: 'RTC', c: C.slate },
      { key: '0|Sync', label: 'Sync', c: C.warn },
      { key: '0|NaiveAsync', label: 'Naive Async', c: C.stone },
    ];
    const data = METHODS.map((mt) => {
      const r = row('tab-real', mt.key);
      if (!r) return null;
      const frac = (r.text[0].match(/\d+\/\d+/) || [''])[0], pct = (r.text[0].match(/([\d.]+)%/) || [])[1];
      return frac && pct ? Object.assign({ frac, pct, time: r.text[1], p: parseFloat(pct), s: r.num[1] }, mt) : null;
    });
    if (data.some((d) => !d)) return;
    data.sort((a, b) => b.p - a.p);
    const tMax = Math.ceil(Math.max.apply(null, data.map((d) => d.s)) / 10) * 10;
    host.setAttribute('role', 'table');
    host.setAttribute('aria-label', 'Real-world conveyor picking. Success rate and completion time for four methods');
    host.innerHTML =
      `<div class="rwb-r is-head" role="row"><span role="columnheader" class="sr-only">Method</span>` +
      `<span role="columnheader">Success rate (%) <i>↑</i></span><span role="columnheader">Completion time (s) <i>↓</i><em>shorter is faster</em></span></div>` +
      data.map((d, i) =>
        `<div class="rwb-r${d.me ? ' is-me' : ''}" role="row" style="--c:${d.c};--i:${i};--a:${d.p}%;--b:${(d.s / tMax * 100).toFixed(2)}%">` +
        `<span class="rwb-k" role="rowheader">${d.label}</span>` +
        `<span class="rwb-c" role="cell"><span class="rwb-v"><b class="num">${d.pct}<small>%</small></b><small class="num">${d.frac}</small></span><u><em></em></u></span>` +
        `<span class="rwb-c" role="cell"><span class="rwb-v"><b class="num">${d.time}<small>s</small></b></span><u><em></em></u></span>` +
        `</div>`).join('') +
      `<div class="rwb-r is-ax" aria-hidden="true"><span></span><span><i>0</i><i>50</i><i>100</i></span><span><i>0</i><i>${tMax / 2}</i><i>${tMax}</i></span></div>`;
    if (reduced) host.classList.add('in');
    else onVisible(host, () => host.classList.add('in'));
  })();

  /* ---------- Tab 1: Meta-World on π0.5 ---------- */
  (function metaWorld() {
    const host = $('#bmMw');
    if (!host) return;
    const REG = {
      adapted: {
        table: 'tab-plus', g: 2,
        series: [['WM4VLA+', 'WM4VLA+', C.deep], ['REMAC', 'REMAC', C.slate], ['Training-TimeRTC', 'Training-Time RTC', C.mute], ['VLASH', 'VLASH', C.pale]],
      },
      frozen: {
        table: 'tab-main', g: 1,
        series: [['WM4VLA', 'WM4VLA', C.blue], ['RTC', 'RTC', C.mid], ['NaiveAsync', 'Naive Async', C.pale]],
      },
    };
    const refRow = keyed('tab-main', '0|Pretrained(nodelay)');
    function model(st) {
      const R = REG[st.reg];
      const series = R.series.map(([name, label, c], i) => {
        const cs = (i === 0 && st.d === 'avg' && paperAvg(R.table, name, R.g)) || cells(R.table, name, st.d);
        return cs && { id: name, label, c, lead: i === 0, hero: i === 0, v: cs.v, t: cs.t, sd: i === 0 && st.d !== 'avg' ? seedSd(name, st.d) : null };
      });
      return series.every(Boolean) && refRow ? { series, ref: { label: 'Pretrained · no delay', v: refRow.v, t: refRow.t } } : null;
    }
    if (!model({ reg: 'adapted', d: 'avg' }) || !model({ reg: 'frozen', d: 1 })) return;
    barChart(host, {
      title: 'Meta-World MT50 success by difficulty tier',
      groups: TIERS, groupsShort: TIERS_S, slots: 4, split: true,
      init: { reg: 'adapted', d: 'avg' },
      controls: [
        { key: 'reg', aria: 'Policy regime', opts: [{ v: 'adapted', html: 'Adapted · WM4VLA+' }, { v: 'frozen', html: 'Frozen · WM4VLA' }] },
        { key: 'd', aria: 'Inference delay', opts: DELAY_OPTS },
      ],
      model,
      head: (st, g) => (g < 0 ? '' : `${TIERS[g]} · `) + `${st.reg === 'adapted' ? 'adapted' : 'frozen'} policy · ${delayWord(st.d)}`,
      stat: (m) => {
        const lead = m.series[0], rival = m.series.slice(1).sort((a, b) => b.v[4] - a.v[4])[0];
        return `<span>Macro</span><b class="num">${lead.t[4]}%</b><i></i><span><b class="num">${signed(lead.v[4] - rival.v[4])} pp</b> over ${rival.label}</span>`;
      },
    });
  })();

  /* ---------- Tab 1 strip: multi-seed paired significance ---------- */
  (function signif() {
    const host = $('#bmSig');
    const r = row('tab-signif', '0|WM4VLA+vs.WM4VLA');
    const seeds = ['0', '1', '2'].map((k) => row('tab-seedsens', `0|${k}`));
    if (!host || !r || seeds.some((s) => !s)) return;
    // Units are written here, so a cell reads the same with or without a trailing % or pp.
    const bare = (s) => s.replace(/\s*(%|pp)$/i, '');
    const [a, b, delta, ci, w, p, rrb] = r.text.map((s, i) => (i < 3 ? bare(s) : s));
    const va = parseFloat(a), vb = parseFloat(b), ciN = (ci.match(/[\d.]+/g) || []).map(parseFloat);
    if (ciN.length !== 2 || !isFinite(va) || !isFinite(vb) || seeds.some((s) => !isFinite(s.num[0]))) return;
    const lo = Math.floor((va - 5) / 5) * 5, hi = Math.ceil((vb + 5) / 5) * 5;
    const pos = (v) => ((v - lo) / (hi - lo) * 100).toFixed(2) + '%';
    const gMax = Math.ceil(Math.max(ciN[1], Math.max.apply(null, seeds.map((s) => s.num[0]))) / 2) * 2;
    const gp = (v) => (v / gMax * 100).toFixed(2) + '%';
    const pText = (s) => (/^</.test(s) ? `${M('p')} &lt; ${s.slice(1)}` : `${M('p')} = ${s}`);
    const ticks = [];
    for (let v = lo; v <= hi; v += 5) ticks.push(`<i style="left:${pos(v)}">${v}</i>`);
    host.innerHTML =
      `<div class="sig-main">` +
        `<p class="bm-k">Task-level adaptation gain · 50 paired tasks</p>` +
        `<p class="sig-big"><b class="num">${delta}</b><small>pp</small></p>` +
        `<div class="sig-db" style="--a:${pos(va)};--b:${pos(vb)}" role="img" aria-label="Task-averaged success ${a}% for WM4VLA and ${b}% for WM4VLA+">` +
          `<span class="sig-l a"><em>WM4VLA</em><b class="num">${a}%</b></span><span class="sig-l b"><em>WM4VLA+</em><b class="num">${b}%</b></span>` +
          `<div class="sig-track"><span class="sig-link"></span><span class="sig-dot a"></span><span class="sig-dot b"></span></div>` +
          `<div class="sig-ax" aria-hidden="true">${ticks.join('')}</div>` +
        `</div>` +
        `<ul class="sig-stats"><li>95% CI <b class="num">${ci}</b> pp</li><li>Wilcoxon ${M('W')} = <b class="num">${w}</b></li><li>${pText(p)}</li><li>${M('r')}<sub>rb</sub> = <b class="num">${rrb}</b></li></ul>` +
      `</div>` +
      `<div class="sig-seeds" role="table" aria-label="Paired improvement of WM4VLA+ over WM4VLA in percentage points">` +
        `<p class="bm-k">Paired gain in pp</p>` +
        `<div class="sig-r is-ci" role="row" style="--lo:${gp(ciN[0])};--hi:${gp(ciN[1])};--at:${gp(parseFloat(delta))};--i:0"><span role="rowheader">All seeds</span><u><em></em><i></i></u><b class="num" role="cell">${delta}</b><small role="cell">95% CI</small></div>` +
        seeds.map((s, i) => `<div class="sig-r" role="row" style="--w:${gp(s.num[0])};--i:${i}"><span role="rowheader">Seed ${s.name}</span><u><em></em></u><b class="num" role="cell">${bare(s.text[0])}</b><small role="cell">${pText(s.text[1])}</small></div>`).join('') +
        `<div class="sig-r is-ax" aria-hidden="true"><span></span><u><i>0</i><i>${gMax / 2}</i><i>${gMax}</i></u><b></b><small></small></div>` +
      `</div>`;
    if (reduced) host.classList.add('in');
    else onVisible(host, () => host.classList.add('in'));
  })();

  /* ---------- Tab 2: world-model transfer to DreamDojo ---------- */
  (function dreamDojo() {
    const host = $('#bmDd');
    if (!host) return;
    function model(st) {
      const g = st.reg === 'frozen' ? 1 : 2, d = st.d === 'avg' ? 'Avg.' : st.d;
      const a = keyed('tab-dreamdojo', `${g}|${d}|Cosmos`), b = keyed('tab-dreamdojo', `${g}|${d}|DreamDojo`);
      if (!a || !b) return null;
      return {
        series: [
          { id: 'Cosmos', label: 'Cosmos-Predict2.5-2B', c: C.slate, v: a.v, t: a.t },
          { id: 'DreamDojo', label: 'DreamDojo', c: C.blue, lead: true, hero: true, v: b.v, t: b.t },
        ],
        pills: b.v.map((x, i) => round2(x - a.v[i])),
      };
    }
    if (!model({ reg: 'frozen', d: 'avg' }) || !model({ reg: 'adapted', d: 4 })) return;
    barChart(host, {
      title: 'Meta-World MT50 success with each world model',
      groups: TIERS, groupsShort: TIERS_S, slots: 2, split: true, cap: 40,
      init: { reg: 'frozen', d: 'avg' },
      controls: [
        { key: 'reg', aria: 'Policy regime', opts: [{ v: 'frozen', html: 'Frozen · WM4VLA' }, { v: 'adapted', html: 'Adapted · WM4VLA+' }] },
        { key: 'd', aria: 'Inference delay', opts: DELAY_OPTS },
      ],
      model,
      head: (st, g) => (g < 0 ? '' : `${TIERS[g]} · `) + `${st.reg === 'adapted' ? 'adapted' : 'frozen'} policy · ${delayWord(st.d)}`,
      stat: (m) => `<span>Macro</span><b class="num">${m.series[1].t[4]}%</b><i></i><span><b class="num">${signed(m.pills[4])} pp</b> against Cosmos</span>`,
    });
  })();

  /* ---------- Tab 3: VLA backbone transfer to GR00T-N1.6 ---------- */
  (function gr00t() {
    const host = $('#bmGr');
    if (!host) return;
    const SER = [['WM4VLA+', C.deep, true], ['WM4VLA', C.blue, true], ['VLASH', C.slate, false], ['RTC', C.mute, false]];
    const refRow = keyed('tab-gr00t', '0|Basepolicy(nodelay)');
    function model(st) {
      const series = SER.map(([name, c, hero], i) => {
        const cs = cells('tab-gr00t', name, st.d);
        return cs && { id: name, label: name, c, lead: i === 0, hero, v: cs.v, t: cs.t };
      });
      return series.every(Boolean) && refRow ? { series, ref: { label: 'Base policy · no delay', v: refRow.v, t: refRow.t } } : null;
    }
    if (!model({ d: 'avg' }) || !model({ d: 1 })) return;
    barChart(host, {
      title: 'Meta-World MT50 success with the GR00T-N1.6 backbone',
      groups: TIERS, groupsShort: TIERS_S, slots: 4, split: true,
      init: { d: 'avg' },
      controls: [{ key: 'd', aria: 'Inference delay', opts: DELAY_OPTS }],
      model,
      head: (st, g) => (g < 0 ? '' : `${TIERS[g]} · `) + delayWord(st.d),
      stat: (m) => {
        const lead = m.series[0], rival = m.series.filter((s) => !s.hero).sort((a, b) => b.v[4] - a.v[4])[0];
        return `<span>Macro</span><b class="num">${lead.t[4]}%</b><i></i><span><b class="num">${signed(lead.v[4] - rival.v[4])} pp</b> over ${rival.label}</span>`;
      },
    });
  })();

  /* ---------- Tab 4: design ablations ---------- */
  (function ablations() {
    const grid = $('#bmAb');
    if (!grid) return;
    function card(title, sub) {
      const c = el('section', { class: 'ab-card' }, `<header class="ab-head"><h4>${title}</h4><p>${sub}</p></header>`);
      const body = el('div', { class: 'bm' });
      c.appendChild(body); grid.appendChild(c);
      return body;
    }
    // Columns of a two-method horizon table: PSNR a, PSNR b, SSIM a, SSIM b. Avg from the table when it has one.
    function horizon(id, ia, ib) {
      const hs = range(6).map((i) => row(id, `0|h=${i + 1}`)), avg = row(id, '0|Avg.');
      if (hs.some((r) => !r)) return null;
      const col = (i, dp) => ({
        v: hs.map((r) => r.num[i]), t: hs.map((r) => r.text[i]),
        mean: avg ? avg.num[i] : mean(hs.map((r) => r.num[i])),
        avg: (avg ? avg.num[i] : mean(hs.map((r) => r.num[i]))).toFixed(dp),
      });
      return { psnr: col(ia, 2), ssim: col(ib, 4) };
    }
    const gapBadge = (A, B, tail) => (k) => `<b class="num">${signed(A[k].mean - B[k].mean, METRIC[k].dp)}${METRIC[k].unit}</b><span>${tail}</span>`;

    // 1. Masked against causal, downstream control.
    (function () {
      const ds = ['1', '2', '3', '4', 'Avg.'];
      const get = (name) => ds.map((d) => row('tab-causal', `0|${d}|${name}`));
      const a = get('Masked'), b = get('Causal');
      if (a.concat(b).some((r) => !r)) return;
      const groups = DELAYS.map((d) => `d = ${d}`).concat('Avg');
      const ser = (id, c, rs, lead) => ({ id, label: id, c, lead, hero: lead, v: rs.map((r) => r.num[4]), t: rs.map((r) => r.text[4]) });
      const m = { series: [ser('Causal', C.stone, b, false), ser('Masked', C.blue, a, true)] };
      m.pills = m.series[1].v.map((x, i) => round2(x - m.series[0].v[i]));
      barChart(card('Masked vs Causal · Control Success', 'Meta-World macro success at each inference delay.'), {
        title: 'Masked against causal design, Meta-World macro success',
        groups, slots: 2, split: true, cap: 30, aspect: 0.58, minH: 258, maxH: 330,
        init: {}, model: () => m,
        head: (st, g) => (g < 0 ? 'Macro success' : `${g === 4 ? 'Mean of d = 1 to 4' : groups[g]} · macro success`),
        stat: () => `<b class="num">${signed(m.pills[4])} pp</b><span>mean over delays</span>`,
      });
    })();

    // 2. Masked against causal, forecast quality.
    (function () {
      const A = horizon('tab-masked', 0, 2), B = horizon('tab-masked', 1, 3);
      if (!A || !B) return;
      lineChart(card('Masked vs Causal · Forecast Quality', 'Fidelity against real future frames at each horizon.'), {
        title: 'Masked against causal design, forecast quality',
        series: [
          Object.assign({ id: 'Masked', label: 'Masked', c: C.blue, lead: true, sw: 2.75 }, A),
          Object.assign({ id: 'Causal', label: 'Causal', c: C.stone }, B),
        ],
        ribbon: [0, 1, 'rgba(0, 113, 227, .11)'],
        badge: gapBadge(A, B, 'mean over horizons'),
      });
    })();

    // 3. One shared model against six dedicated models.
    (function () {
      const A = horizon('tab-mixed', 0, 2), B = horizon('tab-mixed', 1, 3);
      if (!A || !B) return;
      lineChart(card('Multi-Horizon vs Horizon-Specific', 'One shared multi-horizon model against six horizon-specific models.'), {
        title: 'Multi-horizon model against horizon-specific models',
        series: [
          Object.assign({ id: 'Multi', label: 'Multi-horizon', c: C.blue, lead: true, sw: 2.75 }, A),
          Object.assign({ id: 'Specific', label: 'Horizon-specific', c: C.slate }, B),
        ],
        ribbon: [0, 1, 'rgba(0, 113, 227, .11)'],
        badge: gapBadge(A, B, 'mean over horizons'),
      });
    })();

    // 4. Conditioning: full model, without the horizon embedding, without the action prefix.
    (function () {
      const A = horizon('tab-action', 0, 2), NA = horizon('tab-action', 1, 3), NH = horizon('tab-horizon', 1, 3);
      if (!A || !NA || !NH) return;
      lineChart(card('Horizon and Action Conditioning', 'Full horizon-conditioned model against variants without horizon or action conditioning.'), {
        title: 'Conditioning ablations',
        series: [
          Object.assign({ id: 'Full', label: 'Full model', c: C.blue, lead: true, sw: 2.75 }, A),
          Object.assign({ id: 'NoH', label: 'w/o Horizon', c: C.hz }, NH),
          Object.assign({ id: 'NoA', label: 'w/o Action', c: C.stone }, NA),
        ],
        ribbon: [0, 2, 'rgba(163, 156, 146, .13)'],
        badge: gapBadge(NA, A, 'without action conditioning'),
      });
    })();
  })();
})();
