// Benchmarks visual summary chart: reads every metric directly from the static HTML
// tables (#tbl-mw-frozen, #tbl-mw-adapted, #tbl-gr00t, #tbl-foresight) so tables stay
// the single source of truth. Displays clean Apple Studio bar panels with hover tooltips
// and zero-delay base-policy reference markers.
(function () {
  const root = document.getElementById('fig-success');
  if (!root) return;
  const body = root.querySelector('.chart-body');
  if (!body) return;

  const STYLE = {
    'Naive Async': { color: 'var(--series-base)', key: 'k-base' },
    'RTC': { color: 'var(--series-base)', key: 'k-base' },
    'Training-Time RTC': { label: 'TT-RTC', color: 'var(--series-mid)', key: 'k-mid' },
    'VLASH': { color: 'var(--series-mid)', key: 'k-mid' },
    'REMAC': { color: 'var(--series-strong)', key: 'k-strong' },
    'Jetson-PI': { color: 'var(--series-base)', key: 'k-base' },
    'AHEAD': { color: 'var(--series-mid)', key: 'k-mid' },
    'F2F-AP': { color: 'var(--series-strong)', key: 'k-strong' },
    'WM4VLA': { color: 'var(--series-ours)', key: 'k-ours', cls: 'is-ours' },
    'WM4VLA+': { color: 'var(--series-plus)', key: 'k-plus', cls: 'is-plus' },
  };

  const make = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  // Parse delay-grouped macro averages from a Meta-World or GR00T table
  function readDelayTable(selector) {
    const tbl = document.querySelector(selector);
    if (!tbl) return { base: null, delays: {} };
    let base = null;
    const delays = {};
    for (const tb of tbl.tBodies) {
      const dAttr = tb.dataset.delay;
      for (const tr of tb.rows) {
        if (tr.classList.contains('group')) continue;
        const cells = [...tr.cells].map(c => c.textContent.trim());
        const method = cells[0];
        const macro = parseFloat(cells[cells.length - 1]);
        if (tr.dataset.delay === '0') { base = macro; continue; }
        if (dAttr) {
          (delays[dAttr] = delays[dAttr] || []).push({ method, value: macro, shown: cells[cells.length - 1] });
        }
      }
    }
    return { base, delays };
  }

  // Parse simple 2-col table (Visual-foresight baselines)
  function readSimpleTable(selector) {
    const tbl = document.querySelector(selector);
    if (!tbl) return [];
    const out = [];
    for (const tr of tbl.tBodies[0].rows) {
      const cells = [...tr.cells].map(c => c.textContent.trim());
      out.push({ method: cells[0], value: parseFloat(cells[1]), shown: cells[1] });
    }
    return out;
  }

  const mwFrozen = readDelayTable('#tbl-mw-frozen');
  const mwAdapted = readDelayTable('#tbl-mw-adapted');
  const gr00t = readDelayTable('#tbl-gr00t');
  const foresight = readSimpleTable('#tbl-foresight');

  // Build Group 1: Meta-World MT50 (pi_0.5) across d = 1..4
  const mwPanels = ['1', '2', '3', '4'].map(d => {
    const fRows = mwFrozen.delays[d] || [];
    const aRows = mwAdapted.delays[d] || [];
    const byName = Object.fromEntries([...fRows, ...aRows].map(r => [r.method, r]));
    const order = ['Naive Async', 'RTC', 'Training-Time RTC', 'VLASH', 'REMAC', 'WM4VLA', 'WM4VLA+'];
    return {
      title: `VLA Delay d = ${d}`,
      sub: 'Meta-World MT50',
      ref: mwFrozen.base,
      refLabel: `Pretrained no-delay: ${mwFrozen.base.toFixed(2)}%`,
      bars: order.filter(m => byName[m]).map(m => byName[m]),
    };
  });

  // Compute GR00T across-delay averages directly from #tbl-gr00t
  const gr00tOrder = ['RTC', 'VLASH', 'WM4VLA', 'WM4VLA+'];
  const gr00tAvgBars = gr00tOrder.map(m => {
    const vals = ['1', '2', '3', '4']
      .map(d => (gr00t.delays[d] || []).find(r => r.method === m)?.value)
      .filter(v => Number.isFinite(v));
    const avg = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    return { method: m, value: avg, shown: avg.toFixed(2) };
  });

  const genPanels = [
    {
      title: 'GR00T-N1.6 VLA',
      sub: 'd = 1–4 macro average',
      ref: gr00t.base,
      refLabel: `Base GR00T no-delay: ${gr00t.base.toFixed(2)}%`,
      bars: gr00tAvgBars,
    },
    {
      title: 'Visual-Foresight Baselines',
      sub: 'π₀.₅ · d = 1–4 macro average',
      ref: mwFrozen.base,
      refLabel: `Pretrained π₀.₅ no-delay: ${mwFrozen.base.toFixed(2)}%`,
      bars: foresight,
    },
  ];

  // Shared floating tooltip
  const tip = document.body.appendChild(make('div', 'chart-tip'));
  tip.setAttribute('role', 'status');
  function showTip(row, html) {
    tip.innerHTML = html;
    const r = row.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${r.top - h - 8 < 64 ? r.bottom + 8 : r.top - h - 8}px`;
    tip.classList.add('on');
  }
  const hideTip = () => tip.classList.remove('on');
  addEventListener('scroll', hideTip, { passive: true });

  const GROUPS = [
    { title: 'Meta-World MT50 with π₀.₅', sub: 'Difficulty-balanced macro success across delays', panels: mwPanels, scale: 80 },
    { title: 'Backbone Generalization & Visual-Foresight Comparisons', sub: 'Across-delay macro average', panels: genPanels, scale: 80 },
  ];

  let idx = 0;
  for (const grp of GROUPS) {
    const g = body.appendChild(make('section', 'chart-group'));
    g.appendChild(make('h4', 'chart-group-title', `${grp.title}<small>${grp.sub}</small>`));
    const grid = g.appendChild(make('div', 'chart-panels'));

    for (const p of grp.panels) {
      const panel = grid.appendChild(make('div', 'chart-panel'));
      panel.setAttribute('role', 'group');
      panel.setAttribute('aria-label', `${p.title}, ${p.sub}`);
      panel.appendChild(make('p', 'chart-panel-title', `${p.title} <span>· ${p.sub}</span>`));

      for (const b of p.bars) {
        const st = STYLE[b.method] || { color: 'var(--series-mid)', key: 'k-mid' };
        const pct = Math.min(100, (b.value / grp.scale) * 100);
        const refPct = p.ref ? Math.min(100, (p.ref / grp.scale) * 100) : null;
        const row = panel.appendChild(make(
          'div',
          `bar-row${st.cls ? ' ' + st.cls : ''}`,
          `<span class="bar-name">${st.label || b.method}</span>
           <span class="bar-track">
             <i class="bar-fill" style="width:${pct.toFixed(2)}%;background:${st.color};transition-delay:${(idx % 7) * 45}ms"></i>
             ${refPct != null ? `<span class="bar-ref" style="left:${refPct.toFixed(2)}%"></span>` : ''}
           </span>
           <span class="bar-value">${b.shown}</span>`
        ));
        idx++;
        row.tabIndex = 0;
        row.setAttribute('role', 'img');
        row.setAttribute('aria-label', `${b.method} on ${p.title}: ${b.shown}% macro success`);
        const html = `<b><i class="${st.key}"></i>${b.method}</b>
          <strong>${b.shown}%</strong> <span>${p.title} · ${p.sub}</span>
          ${p.refLabel ? `<span>${p.refLabel}</span>` : ''}`;
        row.addEventListener('pointerenter', () => showTip(row, html));
        row.addEventListener('pointerleave', hideTip);
        row.addEventListener('focus', () => showTip(row, html));
        row.addEventListener('blur', hideTip);
      }
    }

    // Axes under each column (0, 20, 40, 60, 80%)
    const axes = g.appendChild(make('div', 'chart-panels chart-axes'));
    for (let i = 0; i < Math.min(2, grp.panels.length); i++) {
      axes.appendChild(make('div', 'chart-axis', `<span></span><div aria-hidden="true">${[0, 20, 40, 60, 80].map(v => `<span>${v}%</span>`).join('')}</div><span></span>`));
    }
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { root.classList.add('in'); return; }
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    root.classList.add('in');
    io.disconnect();
  }, { threshold: 0.14 });
  io.observe(root);
})();
