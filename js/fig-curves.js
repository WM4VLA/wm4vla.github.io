// Chapter 4, Part B. Delay-robustness line charts. Every point is read from the static benchmark tables:
// macro success of each method at VLA inference delays d = 1..4, with the zero-delay base policy as a
// dashed reference. Features scroll-triggered SVG clipPath sweeps (preserving dashed patterns cleanly),
// subtle Horizon Blue area washes under the lead curve, staggered vertex pops, and spring-gliding tooltips.
(function () {
  const { $, $$, el, svg, rows, row, onVisible, reduced, easeOutExpo, tween } = window.WM;
  const host = $('#charts');
  if (!host) return;
  const BLUE = '#0071E3', DEEP = '#15467A';
  const STYLE = {
    'WM4VLA+': { c: DEEP, hero: true, mk: 'circle' },
    'WM4VLA': { c: BLUE, hero: true, mk: 'circle' },
    'RTC': { c: '#8a8a90', mk: 'square' },
    'NaiveAsync': { c: '#919196', mk: 'tri', dash: '5 4' },
    'REMAC': { c: '#5c6470', mk: 'diamond' },
    'Training-TimeRTC': { c: '#919197', mk: 'square', dash: '5 4' },
    'VLASH': { c: '#7d8794', mk: 'tri', dash: '1.5 4' },
  };
  const LABEL = { 'NaiveAsync': 'Naive Async', 'Training-TimeRTC': 'Training-Time RTC' };
  const CFG = {
    frozen: { table: 'tab-main', series: ['WM4VLA', 'RTC', 'NaiveAsync'], ref: ['tab-main', '0|Pretrained(nodelay)'], col: 4 },
    adapted: { table: 'tab-plus', series: ['WM4VLA+', 'REMAC', 'Training-TimeRTC', 'VLASH'], ref: ['tab-main', '0|Pretrained(nodelay)'], col: 4 },
    gr00t: { table: 'tab-gr00t', series: ['WM4VLA+', 'WM4VLA', 'VLASH', 'RTC'], ref: ['tab-gr00t', '0|Basepolicy(nodelay)'], col: 4 },
  };

  function marker(kind, x, y, c, r, idx) {
    r = r || 4;
    let node;
    if (kind === 'square') node = svg('rect', { class: 'mk', x: x - r + 0.5, y: y - r + 0.5, width: 2 * r - 1, height: 2 * r - 1, rx: 1, fill: c });
    else if (kind === 'tri') node = svg('path', { class: 'mk', d: `M${x} ${y - r - 0.5}L${x + r + 0.5} ${y + r - 0.5}L${x - r - 0.5} ${y + r - 0.5}Z`, fill: c });
    else if (kind === 'diamond') node = svg('path', { class: 'mk', d: `M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`, fill: c });
    else node = svg('circle', { class: 'mk', cx: x, cy: y, r: r + 0.5, fill: c });
    node.setAttribute('data-d', String(idx + 1));
    node.style.transformOrigin = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    return node;
  }

  let revealed = reduced;
  const chartControllers = [];

  $$('.chart', host).forEach((card, cardIdx) => {
    const key = card.dataset.chart;
    const cfg = CFG[key];
    if (!cfg) return;
    const all = rows(cfg.table);
    const series = cfg.series.map((name) => {
      const st = STYLE[name];
      const pts = [1, 2, 3, 4].map((d) => all.find((r) => r.g === d && r.name === name));
      if (pts.some((p) => !p || !isFinite(p.num[cfg.col]))) return null;
      return { name, label: LABEL[name] || name, st, v: pts.map((p) => p.num[cfg.col]), t: pts.map((p) => p.text[cfg.col]) };
    }).filter(Boolean);
    const refRow = row(cfg.ref[0], cfg.ref[1]);
    if (!series.length || !refRow || !isFinite(refRow.num[cfg.col])) return;
    const ref = { v: refRow.num[cfg.col], t: refRow.text[cfg.col] };
    const plot = $('.chart-plot', card), legend = $('.legend', card);
    const vals = series.flatMap((s) => s.v).concat(ref.v);
    const lo = Math.floor((Math.min.apply(null, vals) - 1.5) / 5) * 5;
    const hi = Math.ceil((Math.max.apply(null, vals) + 1.5) / 5) * 5;
    const stepY = hi - lo > 30 ? 10 : 5;
    const tip = el('div', { class: 'chart-tip', role: 'status' });
    let root = null, cur = 0, geo = null, clipBaseRect = null, clipLeadRect = null, markersAll = [];

    function draw() {
      const w = Math.max(220, Math.round(plot.clientWidth)), h = Math.round(Math.max(230, Math.min(300, w * 0.74)));
      const m = { l: 30, r: 12, t: 16, b: 28 };
      const x = (d) => m.l + 14 + (d - 1) / 3 * (w - m.l - m.r - 28);
      const y = (v) => m.t + (hi - v) / (hi - lo) * (h - m.t - m.b);
      geo = { w, h, m, x };
      plot.textContent = '';
      root = svg('svg', {
        viewBox: `0 0 ${w} ${h}`, width: w, height: h, tabindex: 0, role: 'img',
        'aria-label': `${card.querySelector('h4').textContent}. Macro success in percent at delays 1 to 4. ` + series.map((s) => `${s.label}: ${s.t.join(', ')}`).join('. ') + `. Zero-delay base policy: ${ref.t}.`,
      });

      const defs = svg('defs');
      const clipBaseId = `clip-base-${key}`, clipLeadId = `clip-lead-${key}`, gradId = `wash-${key}`;
      const initW = revealed ? w : 0;
      const cpBase = svg('clipPath', { id: clipBaseId });
      clipBaseRect = svg('rect', { x: 0, y: 0, width: initW, height: h });
      cpBase.appendChild(clipBaseRect);
      const cpLead = svg('clipPath', { id: clipLeadId });
      clipLeadRect = svg('rect', { x: 0, y: 0, width: initW, height: h });
      cpLead.appendChild(clipLeadRect);

      const lg = svg('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' });
      const leadColor = series[0].st.c;
      lg.appendChild(svg('stop', { offset: '0%', 'stop-color': leadColor, 'stop-opacity': '0.13' }));
      lg.appendChild(svg('stop', { offset: '100%', 'stop-color': leadColor, 'stop-opacity': '0.0' }));
      defs.appendChild(cpBase); defs.appendChild(cpLead); defs.appendChild(lg);
      root.appendChild(defs);

      for (let v = lo; v <= hi; v += stepY) {
        root.appendChild(svg('line', { class: 'grid', x1: m.l, x2: w - m.r, y1: y(v), y2: y(v) }));
        const t = svg('text', { x: m.l - 7, y: y(v) + 3.5, 'text-anchor': 'end' }); t.textContent = v; root.appendChild(t);
      }
      for (let d = 1; d <= 4; d++) {
        const t = svg('text', { x: x(d), y: h - 8, 'text-anchor': 'middle' }); t.textContent = 'd = ' + d; root.appendChild(t);
      }
      root.appendChild(svg('line', { class: 'ref', x1: m.l, x2: w - m.r, y1: y(ref.v), y2: y(ref.v) }));
      const rt = svg('text', { class: 'ref-t', x: w - m.r, y: y(ref.v) - 6, 'text-anchor': 'end' });
      rt.textContent = `no delay ${ref.t}`;
      root.appendChild(rt);

      // Crosshair translated via CSS transform for silky spring gliding.
      const cross = svg('line', { class: 'cross', y1: m.t, y2: h - m.b, x1: 0, x2: 0 });
      root.appendChild(cross);

      // Subtle translucent Horizon Blue area wash beneath top hero curve.
      const topS = series[0];
      const topD = topS.v.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join('');
      const areaD = `${topD}L${x(4).toFixed(1)} ${(h - m.b).toFixed(1)}L${x(1).toFixed(1)} ${(h - m.b).toFixed(1)}Z`;
      root.appendChild(svg('path', { class: 'wash', d: areaD, fill: `url(#${gradId})`, 'clip-path': `url(#${clipLeadId})` }));

      markersAll = [];
      // Baselines first, WM4VLA series on top.
      series.slice().reverse().forEach((s) => {
        const g = svg('g', { class: 'ser' + (s.st.hero ? ' lead' : ''), 'data-s': s.name });
        const pathGroup = svg('g', { 'clip-path': `url(#${s.st.hero ? clipLeadId : clipBaseId})` });
        const p = svg('path', { d: s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(''), stroke: s.st.c });
        if (s.st.dash) p.setAttribute('stroke-dasharray', s.st.dash);
        pathGroup.appendChild(p);
        g.appendChild(pathGroup);
        s.v.forEach((v, i) => {
          const mk = marker(s.st.mk, x(i + 1), y(v), s.st.c, s.st.hero ? 4.5 : 3.5, i);
          if (!revealed) mk.classList.add('mk-pre');
          g.appendChild(mk);
          markersAll.push({ mk, hero: !!s.st.hero, i });
        });
        root.appendChild(g);
      });

      plot.appendChild(root); plot.appendChild(tip);
      root.addEventListener('pointermove', (e) => {
        const b = root.getBoundingClientRect(), px = (e.clientX - b.left) * w / b.width;
        show(Math.max(1, Math.min(4, Math.round((px - x(1)) / (x(2) - x(1))) + 1)));
      });
      root.addEventListener('pointerdown', (e) => {
        const b = root.getBoundingClientRect(), px = (e.clientX - b.left) * w / b.width;
        show(Math.max(1, Math.min(4, Math.round((px - x(1)) / (x(2) - x(1))) + 1)));
      });
      root.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && document.activeElement !== root) hide(); });
      root.addEventListener('focus', () => show(cur || 1));
      root.addEventListener('blur', hide);
      root.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(1, Math.min(4, (cur || 1) + (e.key === 'ArrowRight' ? 1 : -1)))); }
        else if (e.key === 'Escape') hide();
      });
      if (cur) show(cur);
    }

    function animateIn() {
      if (!geo || !clipBaseRect || !clipLeadRect) return;
      // The width is read on every frame. A redraw during the sweep replaces the clip rectangles and may change the width.
      const delay = cardIdx * 115;
      setTimeout(() => {
        tween(640, (u) => {
          const curW = geo.w * easeOutExpo(u);
          clipBaseRect.setAttribute('width', curW.toFixed(1));
          markersAll.forEach((m) => { if (!m.hero && curW >= geo.x(m.i + 1) - 6) m.mk.classList.remove('mk-pre'); });
        }, () => {
          clipBaseRect.setAttribute('width', geo.w);
          markersAll.forEach((m) => { if (!m.hero) m.mk.classList.remove('mk-pre'); });
        });
      }, delay);
      setTimeout(() => {
        tween(840, (u) => {
          const curW = geo.w * easeOutExpo(u);
          clipLeadRect.setAttribute('width', curW.toFixed(1));
          markersAll.forEach((m) => { if (m.hero && curW >= geo.x(m.i + 1) - 6) m.mk.classList.remove('mk-pre'); });
        }, () => {
          clipLeadRect.setAttribute('width', geo.w);
          markersAll.forEach((m) => { if (m.hero) m.mk.classList.remove('mk-pre'); });
        });
      }, delay + 140);
    }

    function show(d) {
      cur = d;
      root.classList.add('on');
      const cx = geo.x(d), cross = $('.cross', root);
      cross.style.transform = `translateX(${cx.toFixed(1)}px)`;
      markersAll.forEach((m) => m.mk.classList.toggle('hot-d', m.i + 1 === d));
      tip.innerHTML = `<h5>DELAY d = ${d}</h5>` + series.slice().sort((a, b) => b.v[d - 1] - a.v[d - 1]).map((s) =>
        `<div class="${s.st.hero ? 'lead' : ''}"><span><i style="background:${s.st.c}"></i>${s.label}</span><b>${s.t[d - 1]}</b></div>`).join('') +
        `<div><span><i style="background:none;box-shadow:inset 0 0 0 1.5px #6e6e73"></i>No delay</span><b>${ref.t}</b></div>`;
      const tw = tip.offsetWidth, left = cx + 14 + tw > geo.w ? cx - 14 - tw : cx + 14;
      tip.style.left = Math.max(0, Math.min(geo.w - tw, left)) + 'px';
      tip.style.top = '6px';
      tip.classList.add('on');
    }
    function hide() {
      cur = 0;
      if (root) root.classList.remove('on');
      markersAll.forEach((m) => m.mk.classList.remove('hot-d'));
      tip.classList.remove('on');
    }

    series.forEach((s) => {
      const b = el('button', { type: 'button' });
      const sw = svg('svg', { viewBox: '0 0 22 10', 'aria-hidden': 'true' });
      const ln = svg('line', { x1: 0, x2: 22, y1: 5, y2: 5, stroke: s.st.c, 'stroke-width': s.st.hero ? 2.75 : 1.75 });
      if (s.st.dash) ln.setAttribute('stroke-dasharray', s.st.dash);
      sw.appendChild(ln); sw.appendChild(marker(s.st.mk, 11, 5, s.st.c, 3, 0));
      b.appendChild(sw); b.appendChild(document.createTextNode(s.label));
      const on = () => { if (!root) return; root.classList.add('dim'); $$('.ser', root).forEach((g) => g.classList.toggle('hot', g.dataset.s === s.name)); };
      const off = () => { if (root) root.classList.remove('dim'); };
      b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off);
      b.addEventListener('focus', on); b.addEventListener('blur', off);
      legend.appendChild(b);
    });

    let lastW = 0, roRaf = 0;
    const redraw = () => { const w = Math.round(plot.clientWidth); if (w && w !== lastW) { lastW = w; draw(); } };
    const qRedraw = () => { if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; redraw(); }); };
    if (typeof ResizeObserver === 'function') new ResizeObserver(qRedraw).observe(plot); else addEventListener('resize', qRedraw, { passive: true });
    redraw();
    document.addEventListener('pointerdown', (e) => { if (cur && !plot.contains(e.target)) hide(); });
    chartControllers.push(animateIn);
  });

  if (!reduced) {
    onVisible(host, () => {
      revealed = true;
      chartControllers.forEach((fn) => fn());
    });
  }
})();
