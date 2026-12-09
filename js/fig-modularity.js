// Chapter 3. Two-track architecture switcher over the two transfer axes reported in the paper.
// Axis 1 swaps the world model under a fixed VLA. Axis 2 swaps the VLA under a fixed world model.
// Enhanced with a spring-sliding thumb, node swap halo, dual-photon RGB wire, and staggered chart glides.
(function () {
  const { $, $$, el, rows, onVisible, pin, reduced, easeOutExpo, tween, enhanceSeg } = window.WM;
  const root = $('#mod');
  if (!root) return;
  const AX = {
    wm: {
      wm: { swap: true, k: 'World model · swapped', from: 'Cosmos-Predict2.5-2B', name: 'DreamDojo', sub: 'Initialized from Cosmos-Predict2.5, then pretrained on human interaction videos with latent-action conditioning' },
      vla: { swap: false, k: 'VLA · unchanged', name: 'π<sub>0.5</sub>', sub: 'Same Meta-World post-training and forecast-then-act deployment' },
    },
    vla: {
      wm: { swap: false, k: 'World model · unchanged', name: 'Cosmos-Predict2.5-2B', sub: 'The same horizon-conditioned world model and scheduler' },
      vla: { swap: true, k: 'VLA · swapped', from: 'π<sub>0.5</sub>', name: 'GR00T-N1.6', sub: 'A vision-language module with a diffusion-transformer action head' },
    },
  };

  const segEl = $('.mod-bar .seg', root);
  const axisBtns = $$('.mod-bar [data-axis]', root);
  const seg = enhanceSeg(segEl, () => axisBtns.find((b) => b.getAttribute('aria-pressed') === 'true'));

  // Add second staggered photon on the RGB forecast wire for continuous rhythmic stream.
  const wire = $('.wire', root);
  if (wire && $$('i', wire).length === 1) {
    wire.appendChild(el('i', { class: 'p2' }));
  }

  // Axis 2 grid: macro success per delay from Table 6.
  const grid = $('#modGrid'), gr = rows('tab-gr00t');
  for (let d = 1; d <= 4; d++) {
    const g = gr.filter((r) => r.g === d), by = {};
    g.forEach((r) => { by[r.name] = r; });
    const me = by['WM4VLA+'];
    if (!me) continue;
    const macro = (r) => r.num[4], rank = 1 + g.filter((r) => macro(r) > macro(me)).length;
    const col = el('div', { class: 'dg-col', style: `--i:${d - 1}` });
    col.innerHTML = `<h5>d = ${d}</h5><b class="num">${me.text[4]}<small>%</small></b><span class="rank">WM4VLA+ · #${rank}</span>` +
      `<dl><div><dt>WM4VLA</dt><dd>${by['WM4VLA'].text[4]}</dd></div><div><dt>VLASH</dt><dd>${by['VLASH'].text[4]}</dd></div><div><dt>RTC</dt><dd>${by['RTC'].text[4]}</dd></div>` +
      `<div class="gain"><dt>over VLASH</dt><dd>+${(macro(me) - macro(by['VLASH'])).toFixed(2)}</dd></div><div class="gain"><dt>over RTC</dt><dd>+${(macro(me) - macro(by['RTC'])).toFixed(2)}</dd></div></dl>`;
    grid.appendChild(col);
  }

  const db = $('.db', root);
  const dbRows = $$('.db-row', root);
  dbRows.forEach((r, i) => r.style.setProperty('--i', i));
  let cancelCount = null;

  function animateWmPanel() {
    if (!db) return;
    db.classList.remove('in');
    if (reduced) { db.classList.add('in'); return; }
    void db.offsetWidth;
    requestAnimationFrame(() => db.classList.add('in'));
    const dstEl = $('[data-src="tab-dreamdojo@1|Avg.|DreamDojo@4"]', root);
    const srcEl = $('[data-src="tab-dreamdojo@1|Avg.|Cosmos@4"]', root);
    if (dstEl && srcEl) {
      const a = parseFloat(srcEl.textContent), b = parseFloat(dstEl.textContent);
      const raw = dstEl.textContent.trim();
      if (Number.isFinite(a) && Number.isFinite(b)) {
        if (cancelCount) cancelCount();
        cancelCount = tween(900, (u) => {
          dstEl.textContent = (a + (b - a) * easeOutExpo(u)).toFixed(2);
        }, () => { cancelCount = null; dstEl.textContent = raw; });
      }
    }
  }

  function fill(node, c, animate) {
    const wasSwap = node.classList.contains('swap');
    node.classList.toggle('swap', c.swap);
    $('.node-k', node).textContent = c.k;
    const from = $('.node-from', node);
    from.hidden = !c.from; from.innerHTML = c.from || '';
    $('.node-name', node).innerHTML = c.name;
    $('.node-sub', node).textContent = c.sub;
    if (animate && !reduced && c.swap && !wasSwap) {
      node.classList.remove('node-morph');
      void node.offsetWidth;
      node.classList.add('node-morph');
    }
  }

  function set(axis, animate) {
    root.dataset.axis = axis;
    axisBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.axis === axis)));
    seg.sync(!animate);
    fill($('#modWm'), AX[axis].wm, animate);
    fill($('#modVla'), AX[axis].vla, animate);
    $$('.mod-out', root).forEach((p) => {
      const show = p.dataset.panel === axis;
      p.hidden = !show;
      p.classList.remove('panel-enter');
      if (show && animate && !reduced) {
        void p.offsetWidth;
        p.classList.add('panel-enter');
      }
    });
    if (axis === 'wm' && animate) animateWmPanel();
    if (axis === 'vla') {
      grid.classList.remove('in');
      if (reduced || !animate) grid.classList.add('in');
      else { void grid.offsetWidth; requestAnimationFrame(() => grid.classList.add('in')); }
    }
  }

  axisBtns.forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.axis === root.dataset.axis) return;
    set(b.dataset.axis, true);
  }));

  const startAxis = pin('mod') === 'vla' ? 'vla' : 'wm';
  set(startAxis, false);
  if (reduced) {
    if (db) db.classList.add('in');
    grid.classList.add('in');
  } else {
    onVisible(root, () => {
      if (root.dataset.axis === 'wm') animateWmPanel();
      else grid.classList.add('in');
    });
  }
})();
