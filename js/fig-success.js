// Results figure: macro success of every method at each VLA inference delay, the visual-foresight
// baselines and the observation-isolation control, as small horizontal bar panels. Every value is read
// from the static tables below the figure, so the tables stay the single source of truth and nothing is
// typed in twice. A dashed marker shows the same policy with no injected delay. The same script fills
// the real-world success bars from Table 3.
(function () {
  const make = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || /fig-[a-z]+=/.test(location.hash);
  const growOnce = (node, threshold) => {
    if (still || typeof IntersectionObserver !== 'function') { node.classList.add('in'); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      node.classList.add('in');
      io.disconnect();
    }, { threshold });
    io.observe(node);
  };

  const SERIES = {
    base: { key: 'k-base', color: 'var(--series-base)', note: 'frozen VLA' },
    adapt: { key: 'k-adapt', color: 'var(--series-adapt)', note: 'adapted VLA' },
    ours: { key: 'k-ours', color: 'var(--series-ours)', cls: ' is-ours', note: 'frozen VLA' },
    plus: { key: 'k-plus', color: 'var(--series-plus)', cls: ' is-ours is-plus', note: 'adapted VLA' },
  };
  const seriesOf = name => name === 'WM4VLA+' ? 'plus' : name === 'WM4VLA' ? 'ours'
    : ['Naive Async', 'RTC'].includes(name) ? 'base' : 'adapt';

  // ---------- Success chart ----------
  const root = document.getElementById('fig-success');
  if (root) {
    const body = root.querySelector('.chart-body');
    const last = tr => tr.cells[tr.cells.length - 1].textContent.trim();
    const methodOf = tr => tr.cells[0].textContent.trim();

    // Rows of a delay-grouped table: { ref, delays: { d: [{ name, shown }] } }.
    function readDelays(selector) {
      const table = document.querySelector(selector), out = { ref: null, delays: {} };
      if (!table) return out;
      for (const tb of table.tBodies) {
        for (const tr of tb.rows) {
          if (tr.classList.contains('group')) continue;
          const d = tb.dataset.delay ?? tr.dataset.delay;
          if (d === '0') out.ref = last(tr);
          else if (d) (out.delays[d] = out.delays[d] || []).push({ name: methodOf(tr), shown: last(tr) });
        }
      }
      return out;
    }

    const groups = [];
    const frozen = readDelays('#tbl-mw-frozen'), adapted = readDelays('#tbl-mw-adapted');
    if (Object.keys(frozen.delays).length) {
      groups.push({
        title: 'Meta-World MT50', sub: 'π<sub>0.5</sub> backbone', ref: frozen.ref, refName: 'π<sub>0.5</sub> with no delay',
        panels: Object.keys(frozen.delays).sort().map(d => ({
          title: `<span class="m">d</span> = ${d}`, context: `Meta-World MT50, π<sub>0.5</sub>, <span class="m">d</span> = ${d}`,
          bars: [...frozen.delays[d], ...(adapted.delays[d] || []).map((b, i) => ({ ...b, sep: i === 0 }))],
        })),
      });
    }
    const gr = readDelays('#tbl-gr00t');
    if (Object.keys(gr.delays).length) {
      groups.push({
        title: 'Meta-World MT50', sub: 'GR00T-N1.6 backbone', ref: gr.ref, refName: 'GR00T-N1.6 with no delay',
        panels: Object.keys(gr.delays).sort().map(d => ({
          title: `<span class="m">d</span> = ${d}`, context: `Meta-World MT50, GR00T-N1.6, <span class="m">d</span> = ${d}`, bars: gr.delays[d],
        })),
      });
    }
    const controlled = { title: 'Controlled comparisons', sub: 'averaged over delays', cols: 3, panels: [] };
    const foresight = document.querySelector('#tbl-foresight');
    if (foresight) {
      controlled.panels.push({
        title: 'Visual-foresight baselines', context: 'Meta-World MT50, π<sub>0.5</sub>, <span class="m">d</span> = 1–4',
        bars: [...foresight.tBodies[0].rows].map(tr => ({ name: methodOf(tr), shown: last(tr) })),
      });
    }
    const isolation = document.querySelector('#tbl-isolation');
    if (isolation) {
      const head = [...isolation.tHead.rows[0].cells].map(c => c.textContent.trim());
      [...isolation.tBodies[0].rows].forEach((tr, i) => {
        const label = i === 0 ? 'Meta-World MT50' : 'Kinetix';
        controlled.panels.push({
          title: `Observation swap · ${label}`, context: `${tr.cells[0].innerHTML}, frozen policy`,
          bars: [1, 2, 3].map(c => ({ name: head[c], shown: tr.cells[c].textContent.trim(), series: c === 2 ? 'ours' : c === 1 ? 'base' : 'adapt', note: c === 2 ? 'WM4VLA forecast' : c === 1 ? 'stale observation' : 'oracle future observation' })),
        });
      });
    }
    if (controlled.panels.length) groups.push(controlled);

    // One tooltip for the whole figure.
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

    let index = 0;
    for (const group of groups) {
      const g = body.appendChild(make('section', 'chart-group'));
      g.appendChild(make('h4', 'chart-group-title', `${group.title}<small>${group.sub}</small>`));
      const grid = g.appendChild(make('div', `chart-panels${group.cols === 3 ? ' cols-3' : ''}`));
      for (const p of group.panels) {
        const panel = grid.appendChild(make('div', 'chart-panel'));
        panel.setAttribute('role', 'group');
        panel.appendChild(make('p', 'chart-panel-title', p.title));
        for (const b of p.bars) {
          const key = b.series || seriesOf(b.name), s = SERIES[key], value = Number(b.shown);
          const ref = group.ref ? `<i class="bar-ref" style="left:${Number(group.ref)}%"></i>` : '';
          const row = panel.appendChild(make('div', `bar-row${s.cls || ''}${b.sep ? ' is-sep' : ''}`,
            `<span class="bar-name">${b.name}</span>
             <span class="bar-track"><i class="bar-fill" style="width:${value}%;background:${s.color};transition-delay:${(index % 7) * 45}ms"></i>${ref}</span>
             <span class="bar-value">${b.shown}</span>`));
          index++;
          row.tabIndex = 0;
          row.setAttribute('role', 'img');
          row.setAttribute('aria-label', `${b.name}: ${b.shown}% success`);
          const html = `<b><i class="${s.key}"></i>${b.name}</b>
            <strong>${b.shown}%</strong> <span>${b.note || s.note}</span>
            <span>${p.context}</span>${group.ref ? `<span>${group.refName} ${group.ref}%</span>` : ''}`;
          row.addEventListener('pointerenter', () => showTip(row, html));
          row.addEventListener('pointerleave', hideTip);
          row.addEventListener('focus', () => showTip(row, html));
          row.addEventListener('blur', hideTip);
        }
        panel.appendChild(make('div', 'chart-axis', `<span></span><div aria-hidden="true">${[0, 25, 50, 75, 100].map(v => `<span>${v}</span>`).join('')}</div><span></span>`));
      }
    }
    growOnce(root, 0.08);
  }

  // ---------- Real-world success bars, from Table 3 ----------
  const bars = document.getElementById('rwBars'), real = document.querySelector('#tbl-real');
  if (bars && real) {
    for (const tr of real.tBodies[0].rows) {
      const name = tr.cells[0].textContent.trim();
      const pct = /\((\d+)%\)/.exec(tr.cells[1].textContent);
      if (!pct) continue;
      bars.appendChild(make('div', `rw-bar${tr.classList.contains('ours') ? ' is-ours' : ''}`,
        `<span>${name}</span><span class="rw-bar-track"><i style="--v:${pct[1]}%"></i></span><span class="rw-bar-val">${pct[1]}% · ${tr.cells[2].textContent.trim()} s</span>`));
    }
    growOnce(bars, 0.4);
  }
})();
