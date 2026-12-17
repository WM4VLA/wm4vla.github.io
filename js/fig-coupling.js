// Chapter 2, Part A. Acceleration: seven cumulative acceleration stages read from Table 4
// drive one causal chain, animated continuously in 60fps log-space from latency to coupled horizon
// to visual fidelity, with a sliding stage pill, pale-blue delta trail, and threshold crossing pulse.
(function () {
  const { $, $$, el, rows, onVisible, pin, reduced, clamp, easeOut, easeOutExpo, tween } = window.WM;
  const lab = $('#lab');
  if (!lab) return;
  const data = rows('tab-accel').map((r) => ({
    name: r.name.replace(/^\+/, '+ '),
    lat: r.num[0],
    latText: r.text[0],
    psnr: r.num[1],
    ssim: r.num[2],
    ssimText: r.text[2],
  }));
  if (data.length !== 7) return;
  const NAMES = ['Base world model', '+ Guidance-free inference', '+ DMD2 distillation', '+ LightVAE', '+ Full-graph compilation', '+ Source-only encoding', '+ Selective decoding'];
  const NOTES = [
    'The post-trained rectified-flow teacher, initialized from Cosmos-Predict2.5-2B, before any acceleration.',
    'Evaluates only the conditional branch, removing one DiT forward pass from every denoising step.',
    'DMD2 distills the rectified-flow teacher into a few-step student. Rows from this stage onward use one denoising step.',
    'Distills the Wan2.1 tokenizer into a LightVAE on robot observations inside the same DiT latent space.',
    'Compiles the complete student DiT as one static graph for fixed input and conditioning shapes.',
    'Encodes only the source image and zero-pads the remaining latent slots of the fixed DiT layout.',
    'Decodes only the first predicted frame consumed by the VLA rather than the full pseudo-video.',
  ];
  const VLA = 63.7, HMAX = 6;
  const LOG0 = 1, DEC = 3;
  const lx = (ms) => clamp((Math.log10(Math.max(10, ms)) - LOG0) / DEC, 0, 1) * 100;
  const sig = (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(3));
  const P = { lo: 34, hi: 38 }, S = { lo: 0.955, hi: 0.985 };

  let stage = 6, d = 1;
  let cancelTween = null, holdTimer = 0, replaying = false;

  // Build stage list + spring-sliding active pill.
  const list = $('#labStages');
  const stageIndicator = el('span', { class: 'stage-indicator', 'aria-hidden': 'true' });
  list.appendChild(stageIndicator);
  list.classList.add('has-indicator');
  const stageBtns = [];
  // WM.rows keys drop their spaces, so the row label of Table 4 is read from the table cell itself.
  const rowLabels = $$('#tab-accel tbody tr[data-key] td:first-child').map((td) => td.textContent.trim());
  data.forEach((s, i) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'false', 'data-i': i }, `<span>${NAMES[i]}</span><b>${s.latText} ms</b>`);
    if (rowLabels[i] && rowLabels[i].toLowerCase() !== NAMES[i].toLowerCase()) b.title = `Table 4 row: ${rowLabels[i]}`;
    b.addEventListener('click', () => { stopReplay(); goTo(i, 540); });
    list.appendChild(b);
    stageBtns.push(b);
  });

  let indicatorReady = false;
  function moveStageIndicator(idx, instant) {
    const btn = stageBtns[idx];
    if (!btn || list.offsetWidth === 0) return;
    const y = btn.offsetTop, h = btn.offsetHeight;
    if (instant || !indicatorReady || reduced) {
      stageIndicator.style.transition = 'none';
      stageIndicator.style.height = `${h}px`;
      stageIndicator.style.transform = `translate3d(0, ${y}px, 0)`;
      stageIndicator.style.opacity = '1';
      void stageIndicator.offsetWidth;
      stageIndicator.style.transition = '';
      indicatorReady = true;
    } else {
      stageIndicator.style.height = `${h}px`;
      stageIndicator.style.transform = `translate3d(0, ${y}px, 0)`;
      stageIndicator.style.opacity = '1';
    }
  }
  addEventListener('resize', () => moveStageIndicator(stage, true), { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveStageIndicator(stage, true));

  // Enhance logbar with lagging pale-blue delta trail & threshold marker.
  const bar = $('#labBar');
  const track = $('.logbar-track', bar);
  const fillEl = $('#labFill');
  const trailEl = el('div', { class: 'logbar-trail', 'aria-hidden': 'true' });
  if (track && fillEl) track.insertBefore(trailEl, fillEl);
  const thrEl = $('#labThr');
  thrEl.style.left = lx(VLA) + '%';
  data.forEach((s) => {
    const g = el('i', { class: 'logbar-ghost' });
    g.style.left = lx(s.lat) + '%';
    bar.appendChild(g);
  });

  // Delay-horizon pair buttons.
  const pairs = $('#labPairs');
  for (let k = 1; k <= 4; k++) {
    const b = el('button', { type: 'button', 'aria-pressed': String(k === d), 'data-d': k }, `<span>d = ${k}</span><b></b>`);
    b.addEventListener('click', () => { d = k; paintDiscrete(stage, true); });
    pairs.appendChild(b);
  }

  // Fidelity tracks with smooth filled progress spans + milestone ticks + active dots.
  const pt = $('#labPsnrT'), st = $('#labSsimT');
  const pFill = pt.appendChild(el('span', { class: 'fid-fill' }));
  const sFill = st.appendChild(el('span', { class: 'fid-fill' }));
  data.forEach((s) => {
    pt.appendChild(el('i')).style.left = (s.psnr - P.lo) / (P.hi - P.lo) * 100 + '%';
    st.appendChild(el('i')).style.left = (s.ssim - S.lo) / (S.hi - S.lo) * 100 + '%';
  });
  const pk = pt.appendChild(el('b')), sk = st.appendChild(el('b'));

  // Animated continuous state.
  const state = {
    lat: data[stage].lat,
    psnr: data[stage].psnr,
    ssim: data[stage].ssim,
    trailPct: lx(data[stage].lat),
    wasUnder: data[stage].lat < VLA,
  };

  function pulseThreshold() {
    if (reduced) return;
    thrEl.classList.remove('crossed');
    void thrEl.offsetWidth;
    thrEl.classList.add('crossed');
  }

  function paintContinuous(lat, psnr, ssim, trailPct, exact) {
    const under = lat < VLA;
    if (under && !state.wasUnder) pulseThreshold();
    state.wasUnder = under;

    const latStr = exact ? exact.latText : lat.toFixed(1);
    const speed = data[0].lat / lat;
    const rho = lat / VLA;
    const coef = 1 + rho;

    $('#labLat').innerHTML = `${latStr}<small>ms</small>`;
    $('#labSpeed').innerHTML = (exact && exact === data[0])
      ? 'Base model · <b>1.0×</b>'
      : `<b>${speed.toFixed(1)}×</b> faster than the base model`;

    const pct = lx(lat);
    fillEl.style.width = `${pct.toFixed(3)}%`;
    trailEl.style.width = `${Math.max(pct, trailPct).toFixed(3)}%`;
    bar.classList.toggle('under', under);

    const rhoEl = $('#labRho');
    rhoEl.innerHTML = `${sig(rho)}<small>×</small>`;
    rhoEl.classList.toggle('blue', rho < 1);
    $('#labCoef').textContent = sig(coef);

    const psnrPct = clamp((psnr - P.lo) / (P.hi - P.lo)) * 100;
    const ssimPct = clamp((ssim - S.lo) / (S.hi - S.lo)) * 100;
    $('#labPsnr').innerHTML = `${(exact ? exact.psnr : psnr).toFixed(2)}<small>dB PSNR</small>`;
    $('#labSsim').innerHTML = `${exact ? exact.ssimText : ssim.toFixed(4)}<small>SSIM</small>`;
    pk.style.left = `${psnrPct.toFixed(3)}%`;
    sk.style.left = `${ssimPct.toFixed(3)}%`;
    pFill.style.width = `${psnrPct.toFixed(3)}%`;
    sFill.style.width = `${ssimPct.toFixed(3)}%`;
  }

  function paintDiscrete(idx, animateStage) {
    const s = data[idx], rho = s.lat / VLA, coef = 1 + rho;
    const hOf = (k) => Math.ceil(coef * k - 1e-9);
    stageBtns.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === idx));
      b.classList.toggle('done', i <= idx);
    });
    moveStageIndicator(idx, !animateStage);

    const noteEl = $('#labNote');
    noteEl.setAttribute('aria-live', replaying ? 'off' : 'polite');
    if (noteEl.textContent !== NOTES[idx]) {
      noteEl.textContent = NOTES[idx];
      if (!reduced && animateStage) {
        noteEl.classList.remove('vf-fade');
        void noteEl.offsetWidth;
        noteEl.classList.add('vf-fade');
      }
    }

    let fit = 0;
    $$('button', pairs).forEach((b, i) => {
      const h = hOf(i + 1), over = h > HMAX;
      if (!over) fit++;
      b.lastElementChild.textContent = `h = ${h}`;
      b.classList.toggle('over', over);
      b.setAttribute('aria-label', `d = ${i + 1}, h = ${h}${over ? ', beyond the trained range h ≤ 6' : ''}`);
      b.setAttribute('aria-pressed', String(i + 1 === d));
    });
    $('#labPairsNote').textContent = fit === 4 ? 'All delays fit within h ≤ 6.'
      : fit ? `${fit} of 4 delays fit within h ≤ 6.`
      : 'No delay fits within h ≤ 6.';

    const h = hOf(d), over = h > HMAX, span = coef * d;
    const rib = $('#labRibbon');
    rib.classList.toggle('over', over);
    $('#labRibbonCap').textContent = `d = ${d} · ${s.latText} ms WM + ${VLA} ms VLA spans ${span >= 10 ? span.toFixed(1) : span.toFixed(3)} steps, prefix h = ${h}`;
    const chip = $('#labStall');
    chip.classList.toggle('warn', over);
    chip.innerHTML = over ? `h = ${h} exceeds h ≤ 6` : '<span class="m">T</span><sub>stall</sub> = 0 ms';
    $('#labWm').style.width = `calc(${(rho * d / h * 100).toFixed(3)}% - 2px)`;
    $('#labVla').style.width = `${(d / h * 100).toFixed(3)}%`;
    $('#labWm').textContent = rho * d / h > 0.09 ? 'WM' : '';
    $('#labVla').textContent = d / h > 0.09 ? 'VLA' : '';
    const pre = $('#labPrefix'), cells = h <= 12 ? h : 1;
    if (pre.childElementCount !== cells) {
      pre.textContent = '';
      for (let i = 0; i < cells; i++) {
        const cell = el('i');
        cell.style.setProperty('--i', i);
        pre.appendChild(cell);
      }
    }
  }

  function goTo(targetIdx, dur, onDone) {
    if (cancelTween) { cancelTween(); cancelTween = null; }
    stage = targetIdx;
    const dst = data[targetIdx];
    paintDiscrete(targetIdx, dur > 0);
    if (reduced || dur <= 0) {
      state.lat = dst.lat; state.psnr = dst.psnr; state.ssim = dst.ssim; state.trailPct = lx(dst.lat);
      paintContinuous(dst.lat, dst.psnr, dst.ssim, state.trailPct, dst);
      if (onDone) onDone();
      return;
    }
    const logA = Math.log10(state.lat), logB = Math.log10(dst.lat);
    const pA = state.psnr, pB = dst.psnr;
    const sA = state.ssim, sB = dst.ssim;
    const pctA = lx(state.lat), pctB = lx(dst.lat);
    const trailStart = pctB < pctA ? Math.max(state.trailPct, pctA) : pctB;

    cancelTween = tween(dur, (u) => {
      const k = easeOutExpo(u);
      const lat = Math.pow(10, logA + (logB - logA) * k);
      const psnr = pA + (pB - pA) * k;
      const ssim = sA + (sB - sA) * k;
      const trailK = pctB < pctA ? easeOut(clamp((u - 0.14) / 0.86)) : 1;
      const trailPct = trailStart + (pctB - trailStart) * trailK;
      state.lat = lat; state.psnr = psnr; state.ssim = ssim; state.trailPct = trailPct;
      paintContinuous(lat, psnr, ssim, trailPct, null);
    }, () => {
      cancelTween = null;
      state.lat = dst.lat; state.psnr = dst.psnr; state.ssim = dst.ssim; state.trailPct = lx(dst.lat);
      paintContinuous(dst.lat, dst.psnr, dst.ssim, state.trailPct, dst);
      if (onDone) onDone();
    });
  }

  function stopReplay() {
    replaying = false;
    $('#labNote').setAttribute('aria-live', 'polite');
    clearTimeout(holdTimer); holdTimer = 0;
    if (cancelTween) { cancelTween(); cancelTween = null; }
  }

  function replay() {
    stopReplay();
    if (reduced) { goTo(6, 0); return; }
    replaying = true;
    goTo(0, 0);
    const stepNext = (nextIdx) => {
      if (!replaying || nextIdx > 6) { replaying = false; return; }
      holdTimer = setTimeout(() => {
        if (!replaying) return;
        goTo(nextIdx, 620, () => {
          if (replaying && nextIdx < 6) stepNext(nextIdx + 1);
          else stopReplay();
        });
      }, nextIdx === 1 ? 840 : 540);
    };
    stepNext(1);
  }

  const replayBtn = $('#labReplay');
  if (reduced) replayBtn.hidden = true;
  replayBtn.addEventListener('click', () => {
    if (!reduced) {
      replayBtn.classList.remove('spin');
      void replayBtn.offsetWidth;
      replayBtn.classList.add('spin');
    }
    replay();
  });

  const p = pin('lab');
  if (p !== null) {
    const [ps, pd] = p.split(',');
    stage = clamp(Math.round(+ps) || 0, 0, 6);
    d = clamp(Math.round(+pd) || 1, 1, 4);
    goTo(stage, 0);
  } else {
    goTo(6, 0);
    onVisible(lab, replay);
  }
})();
