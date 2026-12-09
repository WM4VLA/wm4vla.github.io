// Chapter 2, Part B. Horizon-conditioned skip-dynamics DiT: a horizon selector drives the schematic and the
// per-horizon metrics, which are read from the three per-horizon ablation tables.
(function () {
  const { $, $$, el, row, pin } = window.WM;
  const root = $('#dit');
  if (!root) return;
  const D = 6;
  const btns = $$('#ditH [data-h]', root), groups = $$('#ditRows > div', root);
  const at = (t, h) => row(t, `0|h=${h}`);
  // Gains at every horizon, for the six-bar profile of each row.
  const gains = groups.map((g) => { const out = []; for (let h = 1; h <= D; h++) { const r = at(g.dataset.t, h); out.push(r ? r.num[0] - r.num[1] : 0); } return out; });
  groups.forEach((g, gi) => {
    const sp = $('.spark', g), max = Math.max.apply(null, gains[gi]);
    gains[gi].forEach((v) => { sp.appendChild(el('i')).style.height = Math.max(12, v / max * 100) + '%'; });
  });
  let h = 3;

  function render() {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.h === h)));
    $('#ditSkip').textContent = h === 1 ? 'skip 1 step' : `skip ${h} steps`;
    const mid = $('#ditMid');
    mid.textContent = '';
    for (let i = 1; i < h; i++) mid.appendChild(el('i'));
    $('#ditSkNote').textContent = h === 1 ? 'Adjacent step, the shortest jump' : h === 2 ? '1 intermediate frame is never generated' : `${h - 1} intermediate frames are never generated`;
    $('#ditTgt').style.setProperty('--bx', 20 + h * 10 + '%');
    $$('#ditSlots i', root).forEach((s, j) => { const on = j < h; s.classList.toggle('on', on); s.textContent = on ? '1' : '0'; });
    $('#ditHbar').textContent = ((h - 1) / (D - 1)).toFixed(1);
    const base = at('tab-mixed', h);
    if (base) {
      $('#ditPsnr').innerHTML = `${base.text[0]}<small>dB</small>`;
      $('#ditSsim').innerHTML = `SSIM <b>${base.text[2]}</b>`;
    }
    groups.forEach((g, gi) => {
      const r = at(g.dataset.t, h);
      if (!r) return;
      $('dd b', g).textContent = `+${gains[gi][h - 1].toFixed(2)} dB`;
      $('dd span', g).textContent = `${r.text[0]} vs ${r.text[1]}`;
      $$('.spark i', g).forEach((b, j) => b.classList.toggle('on', j === h - 1));
    });
  }
  btns.forEach((b) => b.addEventListener('click', () => { h = +b.dataset.h; render(); }));
  const p = pin('dit');
  if (p) h = Math.max(1, Math.min(D, +p || 3));
  render();
})();
