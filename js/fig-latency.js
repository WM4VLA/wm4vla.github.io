// Speed section: Cumulative RTX 4090 acceleration waterfall (Table 4).
// Single source of truth: reads every latency, PSNR, and SSIM value directly from
// .latency-table rows. Animates the drop from 4178.7 ms to 31.3 ms (133.5x) on a
// logarithmic scale against the 63.7 ms pi_0.5 VLA reference while quality metrics rise.
(function () {
  const root = document.getElementById('fig-latency');
  const table = document.querySelector('.latency-table');
  if (!root || !table) return;

  const rows = [...table.querySelectorAll('tbody tr')];
  const stages = rows.map(tr => ({
    name: tr.querySelector('th').textContent.trim(),
    short: tr.dataset.short || tr.querySelector('th').textContent.trim(),
    ms: Number(tr.dataset.latencyMs),
    psnr: Number(tr.dataset.psnr),
    ssim: Number(tr.dataset.ssim),
  }));
  const S = stages.length - 1;
  const BASE_MS = stages[0].ms;
  const VLA_MS = 63.7;

  // Logarithmic width mapping [10 ms .. 4178.7 ms] -> [0 .. 1]
  const MIN_LOG = Math.log10(10);
  const MAX_LOG = Math.log10(BASE_MS);
  const logWidth = ms => Math.min(1, Math.max(0.06, (Math.log10(Math.max(10, ms)) - MIN_LOG) / (MAX_LOG - MIN_LOG)));

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = x => x * x * x * (10 - 15 * x + 6 * x * x);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // Position the fixed VLA reference bar (63.7 ms)
  const vlaFill = document.getElementById('latVlaFill');
  if (vlaFill) vlaFill.style.transform = `scaleX(${logWidth(VLA_MS).toFixed(4)})`;

  const fillEl = document.getElementById('latFill');
  const trailEl = document.getElementById('latTrail');
  const msEl = document.getElementById('latCurrentMs');
  const labelEl = document.getElementById('latStageLabel');
  const speedEl = document.getElementById('latSpeedVal');
  const psnrEl = document.getElementById('latPsnrVal');
  const ssimEl = document.getElementById('latSsimVal');
  const currentEl = root.querySelector('.latency-stage-current');
  const stageList = root.querySelector('.latency-stages');

  const stageButtons = stages.map((st, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span class="latency-stage-bar" aria-hidden="true"><i></i></span><span class="latency-stage-name">${st.short}</span>`;
    b.setAttribute('aria-label', `Inspect stage ${i + 1}: ${st.name}`);
    b.addEventListener('click', () => seekStage(i));
    li.appendChild(b);
    stageList.appendChild(li);
    return b;
  });

  const MOVE = 0.56, HOLD = 0.34, LEAD = 0.35;
  const STEP = MOVE + HOLD, TOTAL = LEAD + S * STEP;

  const stageAt = t => {
    const u = t - LEAD;
    if (u <= 0) return 0;
    const k = Math.min(S - 1, Math.floor(u / STEP));
    return k + smooth(clamp((u - k * STEP) / MOVE));
  };

  let trailW = 1, lastStage = -1, curPos = 0;

  function render(s, dt) {
    curPos = s;
    const k = Math.min(S - 1, Math.floor(s));
    const f = s - k;
    const a = stages[k], b = stages[k + 1];

    // Interpolate latency geometrically so log-bar motion stays smooth
    const ms = Math.pow(10, Math.log10(a.ms) + (Math.log10(b.ms) - Math.log10(a.ms)) * f);
    const psnr = a.psnr + (b.psnr - a.psnr) * f;
    const ssim = a.ssim + (b.ssim - a.ssim) * f;
    const w = logWidth(ms);

    if (fillEl) fillEl.style.transform = `scaleX(${w.toFixed(4)})`;
    trailW = dt == null ? w : Math.max(w, trailW + (w - trailW) * (1 - Math.exp(-dt / 0.24)));
    if (trailEl) trailEl.style.transform = `scaleX(${trailW.toFixed(4)})`;

    if (msEl) msEl.textContent = `${ms.toFixed(1)} ms`;
    if (speedEl) speedEl.textContent = (BASE_MS / ms).toFixed(1);
    if (psnrEl) psnrEl.textContent = `${psnr.toFixed(2)} dB`;
    if (ssimEl) ssimEl.textContent = ssim.toFixed(4);

    const reached = s >= S - 1e-6 ? S : Math.floor(s + 1e-6);
    root.classList.toggle('is-final', reached === S);
    if (reached !== lastStage) {
      lastStage = reached;
      stageButtons.forEach((btn, i) => {
        btn.classList.toggle('is-done', i <= reached);
        btn.setAttribute('aria-pressed', String(i === reached));
      });
      const st = stages[reached];
      if (labelEl) labelEl.textContent = reached === 0 ? 'Base world model' : `WM4VLA · ${st.name.replace(/^\+\s*/, '')}`;
      if (currentEl) currentEl.textContent = `${st.name} (${st.ms.toFixed(1)} ms)`;
    }
    stageButtons.forEach((btn, i) => {
      const fill = i === 0 ? 1 : clamp(s - (i - 1));
      btn.style.setProperty('--fill', fill.toFixed(4));
    });
  }

  let raf = 0, t0 = 0, played = false;

  function run() {
    cancelAnimationFrame(raf);
    let prev = 0;
    t0 = performance.now();
    const frame = now => {
      const t = (now - t0) / 1000;
      render(stageAt(t), prev ? (now - prev) / 1000 : 0);
      prev = now;
      if (t < TOTAL) raf = requestAnimationFrame(frame);
      else { raf = 0; render(S); }
    };
    raf = requestAnimationFrame(frame);
  }

  function seekStage(target) {
    cancelAnimationFrame(raf); raf = 0; played = true;
    if (reduced) { render(target); return; }
    const from = curPos;
    const dur = 0.42 * Math.max(1, Math.abs(target - from) ** 0.5);
    const start = performance.now();
    let prev = 0;
    const frame = now => {
      const f = clamp((now - start) / 1000 / dur);
      render(from + (target - from) * smooth(f), prev ? (now - prev) / 1000 : 0);
      prev = now;
      if (f < 1) raf = requestAnimationFrame(frame); else raf = 0;
    };
    raf = requestAnimationFrame(frame);
  }

  root.querySelector('.latency-replay').addEventListener('click', () => {
    played = true;
    if (reduced) { render(S); return; }
    trailW = 1;
    render(0);
    run();
  });

  if (reduced) { render(S); return; }
  render(0);

  const io = new IntersectionObserver(entries => {
    if (!entries[0].isIntersecting || played) return;
    played = true;
    io.disconnect();
    run();
  }, { threshold: 0.35 });
  io.observe(root);
})();
