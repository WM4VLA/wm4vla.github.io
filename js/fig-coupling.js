// Chapter 2, Part A. Speed–Horizon Coupling Lab: seven cumulative acceleration stages read from Table 4
// drive one causal chain, from latency to the coupled horizon ratio to forecast fidelity.
(function () {
  const { $, $$, el, rows, onVisible, pin, reduced } = window.WM;
  const lab = $('#lab');
  if (!lab) return;
  const data = rows('tab-accel').map((r) => ({ name: r.name.replace(/^\+/, '+ '), lat: r.num[0], latText: r.text[0], psnr: r.num[1], ssim: r.num[2], ssimText: r.text[2] }));
  if (data.length !== 7) return;
  const NAMES = ['Base world model', '+ No CFG', '+ DMD2', '+ LightVAE', '+ Full-graph compilation', '+ Source-only encoding', '+ Selective decoding'];
  const NOTES = [
    'The multi-step rectified-flow teacher, initialized from Cosmos-Predict2.5-2B and evaluated with classifier-free guidance.',
    'Every call already supplies image, text, action, and horizon conditions, so only the conditional branch is evaluated.',
    'DMD2 distills the teacher into a student. Rows from here onward use one denoising step.',
    'The Wan2.1 tokenizer is distilled into a LightVAE on robot observations while preserving the latent space the DiT expects.',
    'Batch size, resolution, latent grid, and conditioning shapes are fixed, so the complete student DiT compiles as one static graph.',
    'Only the source image is encoded. The remaining latent slots of the fixed DiT layout are zero-padded.',
    'The VLA consumes only the first forecast, so only that image is decoded instead of the full pseudo-video.',
  ];
  const VLA = 63.7, HMAX = 6;                      // measured VLA latency in ms, trained horizons h = 1..6
  const LOG0 = 1, DEC = 3;                         // log axis from 10 ms to 10 s
  const lx = (ms) => (Math.log10(ms) - LOG0) / DEC * 100;
  const sig = (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(3));
  let stage = 6, d = 1, timer = 0;

  // Build the static parts.
  const list = $('#labStages');
  data.forEach((s, i) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'false', 'data-i': i }, `<span>${NAMES[i]}</span><b>${s.latText} ms</b>`);
    b.title = s.name;
    b.addEventListener('click', () => { stopReplay(); set(i); });
    list.appendChild(b);
  });
  const bar = $('#labBar');
  $('#labThr').style.left = lx(VLA) + '%';
  data.forEach((s) => { const g = el('i', { class: 'logbar-ghost' }); g.style.left = lx(s.lat) + '%'; bar.appendChild(g); });
  const pairs = $('#labPairs');
  for (let k = 1; k <= 4; k++) {
    const b = el('button', { type: 'button', 'aria-pressed': String(k === d), 'data-d': k }, `<span>d = ${k}</span><b></b>`);
    b.addEventListener('click', () => { d = k; render(); });
    pairs.appendChild(b);
  }
  const P = { lo: 34, hi: 38 }, S = { lo: 0.955, hi: 0.985 };
  const pt = $('#labPsnrT'), st = $('#labSsimT');
  data.forEach((s) => {
    pt.appendChild(el('i')).style.left = (s.psnr - P.lo) / (P.hi - P.lo) * 100 + '%';
    st.appendChild(el('i')).style.left = (s.ssim - S.lo) / (S.hi - S.lo) * 100 + '%';
  });
  const pk = pt.appendChild(el('b')), sk = st.appendChild(el('b'));

  function render() {
    const s = data[stage], rho = s.lat / VLA, coef = 1 + rho;
    const hOf = (k) => Math.ceil(coef * k - 1e-9);
    $$('button', list).forEach((b, i) => { b.setAttribute('aria-pressed', String(i === stage)); b.classList.toggle('done', i <= stage); });
    $('#labNote').textContent = NOTES[stage];
    // 1. Latency.
    $('#labLat').innerHTML = `${s.latText}<small>ms</small>`;
    $('#labSpeed').innerHTML = stage ? `<b>${(data[0].lat / s.lat).toFixed(1)}×</b> faster than the base model` : 'Base model · <b>1.0×</b>';
    $('#labFill').style.width = lx(s.lat) + '%';
    bar.classList.toggle('under', s.lat < VLA);
    // 2. Horizon.
    $('#labRho').innerHTML = `${sig(rho)}<small>×</small>`;
    $('#labRho').classList.toggle('blue', rho < 1);
    $('#labCoef').textContent = sig(coef);
    let fit = 0;
    $$('button', pairs).forEach((b, i) => {
      const h = hOf(i + 1), over = h > HMAX;
      if (!over) fit++;
      b.lastElementChild.textContent = `h = ${h}`;
      b.classList.toggle('over', over);
      b.setAttribute('aria-pressed', String(i + 1 === d));
    });
    $('#labPairsNote').textContent = fit === 4 ? 'All four delays land inside the six trained horizons h = 1 to 6.'
      : fit ? `Only ${fit} of 4 delays fit inside the six trained horizons. Struck pairs ask for a longer forecast.`
      : 'Every delay asks for a forecast beyond the six trained horizons.';
    const h = hOf(d), over = h > HMAX, span = coef * d;
    const rib = $('#labRibbon');
    rib.classList.toggle('over', over);
    $('#labRibbonCap').textContent = `d = ${d} · ${s.latText} ms WM + ${VLA} ms VLA spans ${span >= 10 ? span.toFixed(1) : span.toFixed(3)} steps, prefix h = ${h}`;
    const chip = $('#labStall');
    chip.classList.toggle('warn', over);
    chip.innerHTML = over ? `h = ${h} exceeds h ≤ 6` : '<span class="m">T</span><sub>stall</sub> = 0 ms';
    $('#labWm').style.width = `calc(${rho * d / h * 100}% - 2px)`;
    $('#labVla').style.width = `${d / h * 100}%`;
    $('#labWm').textContent = rho * d / h > 0.09 ? 'WM' : '';
    $('#labVla').textContent = d / h > 0.09 ? 'VLA' : '';
    const pre = $('#labPrefix'), cells = h <= 12 ? h : 1;
    if (pre.childElementCount !== cells) { pre.textContent = ''; for (let i = 0; i < cells; i++) pre.appendChild(el('i')); }
    // 3. Fidelity.
    $('#labPsnr').innerHTML = `${s.psnr.toFixed(2)}<small>dB PSNR</small>`;
    $('#labSsim').innerHTML = `${s.ssimText}<small>SSIM</small>`;
    pk.style.left = (s.psnr - P.lo) / (P.hi - P.lo) * 100 + '%';
    sk.style.left = (s.ssim - S.lo) / (S.hi - S.lo) * 100 + '%';
  }
  function set(i) { stage = i; render(); }
  function stopReplay() { clearTimeout(timer); timer = 0; }
  function replay() {
    stopReplay();
    if (reduced) { set(6); return; }
    set(0);
    const next = () => { timer = setTimeout(() => { if (stage < 6) { set(stage + 1); next(); } else timer = 0; }, stage === 0 ? 1500 : 1150); };
    next();
  }
  $('#labReplay').addEventListener('click', replay);

  const p = pin('lab');
  if (p !== null) { const [ps, pd] = p.split(','); stage = Math.max(0, Math.min(6, +ps || 0)); d = Math.max(1, Math.min(4, +pd || 1)); render(); }
  else { render(); onVisible(lab, replay); }
})();
