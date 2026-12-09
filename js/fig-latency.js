// Speed figure: image-to-image latency of the world model falls through the seven cumulative
// configurations of Table 4 on a logarithmic axis and passes the 63.7 ms latency of the VLA, drawn
// as a dashed threshold. Every latency, PSNR and SSIM value is read from the data attributes of the
// static table, so the table stays the single source of truth. The drop plays once when the figure
// comes into view. Replay and the stage buttons repeat it or hold one configuration.
(function () {
  const root = document.getElementById('fig-latency');
  const table = document.querySelector('.latency-table');
  if (!root || !table) return;

  const rows = [...table.querySelectorAll('tbody tr')].map(tr => ({
    name: tr.querySelector('th').textContent.trim(),
    short: tr.dataset.short,
    ms: Number(tr.dataset.latencyMs),
    psnr: Number(tr.dataset.psnr),
    ssim: Number(tr.dataset.ssim),
    ssimText: tr.dataset.ssim,
  }));
  const S = rows.length - 1;                       // stage 0 is the base model, stages 1..S are cumulative
  const VLA_MS = 63.7, AXIS = [10, 5000];
  const span = Math.log10(AXIS[1] / AXIS[0]);
  const X = ms => Math.log10(ms / AXIS[0]) / span;  // position on the logarithmic axis, 0..1

  const MOVE = 0.72, HOLD = 0.4, LEAD = 0.5;
  const STEP = MOVE + HOLD, TOTAL = LEAD + S * STEP;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = x => x * x * x * (10 - 15 * x + 6 * x * x);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const $ = id => document.getElementById(id);

  const plot = root.querySelector('.lat-plot');
  plot.style.setProperty('--decade', `${(100 / span).toFixed(3)}%`);
  $('latVla').style.setProperty('--x', `${(X(VLA_MS) * 100).toFixed(3)}%`);
  $('latBase').style.setProperty('--w', X(rows[0].ms).toFixed(4));
  $('latAxis').innerHTML = [[10, '10 ms'], [100, '100 ms'], [1000, '1 s']].map(([v, s]) => `<span style="left:${(X(v) * 100).toFixed(2)}%">${s}</span>`).join('') + '<em>5 s · log scale</em>';

  // Stage selector: one button per configuration, the base model included.
  const stageList = root.querySelector('.latency-stages');
  const current = root.querySelector('.latency-stage-current');
  const buttons = rows.map((r, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span class="latency-stage-bar" aria-hidden="true"><i></i></span><span class="latency-stage-name">${r.short}</span><span class="latency-stage-ms">${r.ms.toFixed(1)} ms</span>`;
    b.setAttribute('aria-label', `Show ${r.name.replace(/^\+\s*/, 'with ')}, ${r.ms.toFixed(1)} milliseconds`);
    b.addEventListener('click', () => seekStage(i));
    li.appendChild(b);
    stageList.appendChild(li);
    return b;
  });

  const E = { fill: $('latFill'), trail: $('latTrail'), ms: $('latMs'), lane: $('latLaneMs'), stage: $('latStage'), speed: $('latSpeed'), psnr: $('latPsnr'), ssim: $('latSsim'), pg: $('latPsnrGauge'), sg: $('latSsimGauge'), verdict: $('latVerdict') };

  // Fractional stage at time t (seconds): a smooth drop, then a hold at each configuration.
  const stageAt = t => {
    const u = t - LEAD;
    if (u <= 0) return 0;
    const k = Math.min(S - 1, Math.floor(u / STEP));
    return k + smooth(clamp((u - k * STEP) / MOVE));
  };

  let lastStage = -1, trailW = 1, pos = 0;
  function render(s, dt) {
    pos = s;
    const k = Math.min(S - 1, Math.floor(s)), f = s - k, a = rows[k], b = rows[k + 1];
    // Interpolate in log space so the bar glides evenly along the logarithmic axis.
    const exact = f < 1e-6 ? a : f > 1 - 1e-6 ? b : null;
    const ms = exact ? exact.ms : Math.exp(Math.log(a.ms) + (Math.log(b.ms) - Math.log(a.ms)) * f);
    const psnr = exact ? exact.psnr : a.psnr + (b.psnr - a.psnr) * f;
    const ssim = exact ? exact.ssim : a.ssim + (b.ssim - a.ssim) * f;
    const w = X(ms);
    E.fill.style.setProperty('--w', w.toFixed(4));
    // The share of latency just removed lingers briefly as a pale trail behind the bar.
    trailW = dt == null ? w : Math.max(w, trailW + (w - trailW) * (1 - Math.exp(-dt / 0.26)));
    E.trail.style.setProperty('--w', trailW.toFixed(4));
    const msText = ms.toFixed(1);
    E.ms.textContent = msText;
    E.lane.textContent = `${msText} ms`;
    E.speed.textContent = (rows[0].ms / ms).toFixed(1);
    E.psnr.textContent = `${psnr.toFixed(2)} dB`;
    E.ssim.textContent = exact ? exact.ssimText : ssim.toFixed(4);
    E.pg.style.setProperty('--g', clamp((psnr - 34) / 3.5).toFixed(4));
    E.sg.style.setProperty('--g', clamp((ssim - 0.955) / 0.027).toFixed(4));
    const under = ms < VLA_MS;
    root.classList.toggle('is-under', under);
    E.verdict.textContent = `${(ms / VLA_MS).toFixed(2)}× the VLA latency`;

    const reached = s >= S - 1e-6 ? S : Math.floor(s + 1e-6);
    root.classList.toggle('is-final', reached === S);
    if (reached !== lastStage) {
      lastStage = reached;
      buttons.forEach((btn, i) => {
        btn.classList.toggle('is-done', i <= reached);
        btn.setAttribute('aria-pressed', String(i === reached));
      });
      const name = rows[reached].name.replace(/^\+\s*/, '');
      E.stage.innerHTML = `<b>${name}</b>`;
      current.textContent = rows[reached].name;
    }
    buttons.forEach((btn, i) => btn.style.setProperty('--fill', i === 0 ? 1 : clamp(s - (i - 1))));
  }

  let raf = 0, played = false;
  function run() {
    cancelAnimationFrame(raf);
    let prev = 0;
    const t0 = performance.now();
    const frame = now => {
      const t = (now - t0) / 1000;
      render(stageAt(t), prev ? (now - prev) / 1000 : 0);
      prev = now;
      if (t < TOTAL) raf = requestAnimationFrame(frame);
      else { raf = 0; render(S); }
    };
    raf = requestAnimationFrame(frame);
  }
  function seekStage(k) {
    cancelAnimationFrame(raf); raf = 0; played = true;
    if (reduced) { render(k); return; }
    const from = pos, dur = 0.5 * Math.max(1, Math.abs(k - from)) ** 0.5;
    const start = performance.now();
    let prev = 0;
    const frame = now => {
      const f = clamp((now - start) / 1000 / dur);
      render(from + (k - from) * smooth(f), prev ? (now - prev) / 1000 : 0);
      prev = now;
      if (f < 1) raf = requestAnimationFrame(frame); else { raf = 0; render(k); }
    };
    raf = requestAnimationFrame(frame);
  }

  root.querySelector('.latency-replay').addEventListener('click', () => {
    played = true;
    if (reduced) { render(S); return; }
    trailW = 1; render(0); run();
  });

  // `#fig-latency=<stage>` freezes the figure at a fractional stage (used for screenshots).
  const pin = /fig-latency=([\d.]+)/.exec(location.hash);
  if (pin) { render(clamp(Number(pin[1]), 0, S)); return; }
  if (reduced) { render(S); return; }
  render(0);
  const io = new IntersectionObserver(entries => {
    if (!entries[0].isIntersecting || played) return;
    played = true;
    io.disconnect();
    run();
  }, { threshold: 0.5 });
  io.observe(plot);
})();
