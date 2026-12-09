// Chapter 3. Two-track architecture switcher over the two transfer axes reported in the paper.
// Axis 1 swaps the world model under a fixed VLA. Axis 2 swaps the VLA under a fixed world model.
(function () {
  const { $, $$, el, rows, pin } = window.WM;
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
  function fill(node, c) {
    node.classList.toggle('swap', c.swap);
    $('.node-k', node).textContent = c.k;
    const from = $('.node-from', node);
    from.hidden = !c.from; from.innerHTML = c.from || '';
    $('.node-name', node).innerHTML = c.name;
    $('.node-sub', node).textContent = c.sub;
  }
  function set(axis) {
    root.dataset.axis = axis;
    $$('.mod-bar [data-axis]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.axis === axis)));
    fill($('#modWm'), AX[axis].wm); fill($('#modVla'), AX[axis].vla);
    $$('.mod-out', root).forEach((p) => { p.hidden = p.dataset.panel !== axis; });
  }

  // Axis 2 grid: macro success per delay from Table 6.
  const grid = $('#modGrid'), gr = rows('tab-gr00t');
  for (let d = 1; d <= 4; d++) {
    const g = gr.filter((r) => r.g === d), by = {};
    g.forEach((r) => { by[r.name] = r; });
    const me = by['WM4VLA+'];
    if (!me) continue;
    const macro = (r) => r.num[4], rank = 1 + g.filter((r) => macro(r) > macro(me)).length;
    const col = el('div', { class: 'dg-col' });
    col.innerHTML = `<h5>d = ${d}</h5><b class="num">${me.text[4]}<small>%</small></b><span class="rank">WM4VLA+ · #${rank}</span>` +
      `<dl><div><dt>WM4VLA</dt><dd>${by['WM4VLA'].text[4]}</dd></div><div><dt>VLASH</dt><dd>${by['VLASH'].text[4]}</dd></div><div><dt>RTC</dt><dd>${by['RTC'].text[4]}</dd></div>` +
      `<div class="gain"><dt>over VLASH</dt><dd>+${(macro(me) - macro(by['VLASH'])).toFixed(2)}</dd></div><div class="gain"><dt>over RTC</dt><dd>+${(macro(me) - macro(by['RTC'])).toFixed(2)}</dd></div></dl>`;
    grid.appendChild(col);
  }

  $$('.mod-bar [data-axis]', root).forEach((b) => b.addEventListener('click', () => set(b.dataset.axis)));
  set(pin('mod') === 'vla' ? 'vla' : 'wm');
})();
