// Chapter 2, Part B. Horizon-conditioned skip-dynamics DiT: a spring-sliding horizon selector
// drives a 60fps skip-jump optical arc, staggered ghost frames, validity bits, and smooth rolling
// per-horizon metrics read from the three per-horizon ablation tables.
(function () {
  const { $, $$, el, row, pin, reduced, easeOutExpo, smoothstep, tween, enhanceSeg } = window.WM;
  const root = $('#dit');
  if (!root) return;
  const D = 6;
  const segEl = $('#ditH', root);
  const btns = $$('#ditH [data-h]', root), groups = $$('#ditRows > div', root);
  const seg = enhanceSeg(segEl, () => btns.find((b) => b.getAttribute('aria-pressed') === 'true'));
  const at = (t, h) => row(t, `0|h=${h}`);

  // Gains at every horizon, for the six-bar profile of each row.
  const gains = groups.map((g) => {
    const out = [];
    for (let h = 1; h <= D; h++) { const r = at(g.dataset.t, h); out.push(r ? r.num[0] - r.num[1] : 0); }
    return out;
  });
  groups.forEach((g, gi) => {
    const sp = $('.spark', g), max = Math.max.apply(null, gains[gi]);
    gains[gi].forEach((v) => { sp.appendChild(el('i')).style.height = Math.max(12, v / max * 100) + '%'; });
  });

  // Mount live HiDPI optical skip-jump canvas over .sk so a luminous Horizon Blue photon arcs
  // cleanly from o_{t-h} straight into o_t with a subtle landing ring pulse.
  const sk = $('.sk', root);
  const tgtBox = $('#ditTgt');
  const fxCanvas = el('canvas', { class: 'sk-fx', 'aria-hidden': 'true' });
  if (sk) sk.appendChild(fxCanvas);
  const ctx = fxCanvas.getContext ? fxCanvas.getContext('2d') : null;
  let cW = 0, cH = 0, dpr = 1, visible = false, raf = 0, last = 0, clock = 0.2;

  function resizeFx() {
    if (!sk || !ctx) return;
    cW = sk.clientWidth; cH = sk.clientHeight;
    if (!cW || !cH) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.round(cW * dpr);
    fxCanvas.height = Math.round(cH * dpr);
    drawFx();
  }
  function quadPt(x0, y0, cx, cy, x1, y1, u) {
    const a = 1 - u;
    return [a * a * x0 + 2 * a * u * cx + u * u * x1, a * a * y0 + 2 * a * u * cy + u * u * y1];
  }
  function drawFx() {
    if (!ctx || !cW || !cH || reduced) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cW, cH);
    const x0 = cW * 0.08, x1 = cW * 0.92, yBase = 42, yCtrl = -28, xMid = cW * 0.5;
    const cycle = (clock * 0.54) % 1;
    const u = smoothstep(cycle / 0.68);
    const alive = cycle < 0.76 ? Math.min(1, cycle / 0.06, (0.76 - cycle) / 0.1) : 0;
    if (alive > 0.01) {
      ctx.lineCap = 'round';
      const N = 20, tail = 0.30;
      for (let i = 0; i < N; i++) {
        const a = Math.max(0, u - tail * (1 - i / N));
        const b = Math.max(0, u - tail * (1 - (i + 1) / N));
        if (b <= a) continue;
        const [px1, py1] = quadPt(x0, yBase, xMid, yCtrl, x1, yBase, a);
        const [px2, py2] = quadPt(x0, yBase, xMid, yCtrl, x1, yBase, b);
        const w = (i + 1) / N;
        ctx.strokeStyle = `rgba(0, 113, 227, ${(0.76 * w * w * alive).toFixed(3)})`;
        ctx.lineWidth = 1.4 + 2.4 * w;
        ctx.beginPath(); ctx.moveTo(px1, py1); ctx.lineTo(px2, py2); ctx.stroke();
      }
      const [hx, hy] = quadPt(x0, yBase, xMid, yCtrl, x1, yBase, u);
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 11);
      g.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alive).toFixed(3)})`);
      g.addColorStop(0.35, `rgba(0, 113, 227, ${(0.85 * alive).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 113, 227, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2); ctx.fill();
    }
    if (cycle > 0.64 && cycle < 0.96) {
      const lf = (cycle - 0.64) / 0.32;
      const alpha = Math.sin(lf * Math.PI) * 0.55;
      ctx.strokeStyle = `rgba(0, 113, 227, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x1, yBase + 4, 4 + 12 * smoothstep(lf), 0, Math.PI * 2); ctx.stroke();
    }
  }
  function loop(now) {
    const dt = last ? Math.min(now - last, 64) / 1000 : 0;
    last = now;
    if (!document.hidden) { clock += dt; drawFx(); }
    if (visible && !reduced && !document.hidden) raf = requestAnimationFrame(loop);
    else raf = 0;
  }
  function syncFx() {
    const run = visible && !reduced && !document.hidden;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(loop); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; syncFx(); }, { threshold: 0.05 }).observe(root);
  }
  document.addEventListener('visibilitychange', syncFx);
  let roRaf = 0;
  const qResize = () => { if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; resizeFx(); }); };
  if (typeof ResizeObserver === 'function' && sk) new ResizeObserver(qResize).observe(sk);
  else addEventListener('resize', qResize, { passive: true });
  resizeFx();

  let h = 3, cancelNum = null;
  const curNums = { psnr: 37.3862, ssim: 0.9809, hbar: 0.4, g: [0, 0, 0] };

  function render(animate) {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.h === h)));
    seg.sync(!animate);
    $('#ditSkip').textContent = h === 1 ? 'skip 1 step' : `skip ${h} steps`;

    const mid = $('#ditMid');
    mid.textContent = '';
    for (let i = 1; i < h; i++) {
      const ghost = el('i');
      ghost.style.setProperty('--i', i - 1);
      if (animate && !reduced) ghost.classList.add('pop');
      mid.appendChild(ghost);
    }

    $('#ditSkNote').textContent = h === 1 ? 'Adjacent step, the shortest jump'
      : h === 2 ? '1 intermediate frame is never generated'
      : `${h - 1} intermediate frames are never generated`;
    tgtBox.style.setProperty('--bx', 20 + h * 10 + '%');
    if (animate && !reduced) {
      tgtBox.classList.remove('pulse');
      void tgtBox.offsetWidth;
      tgtBox.classList.add('pulse');
    }

    $$('#ditSlots i', root).forEach((s, j) => {
      const on = j < h;
      const changed = s.classList.contains('on') !== on;
      s.classList.toggle('on', on);
      s.textContent = on ? '1' : '0';
      if (changed && animate && !reduced) {
        s.classList.remove('flip');
        void s.offsetWidth;
        s.classList.add('flip');
      }
    });

    const targetHbar = (h - 1) / (D - 1);
    const base = at('tab-mixed', h);
    const targetPsnr = base ? base.num[0] : curNums.psnr;
    const targetSsim = base ? base.num[2] : curNums.ssim;
    const targetGains = groups.map((_, gi) => gains[gi][h - 1]);

    groups.forEach((g, gi) => {
      const r = at(g.dataset.t, h);
      if (r) $('dd span', g).textContent = `${r.text[0]} vs ${r.text[1]}`;
      $$('.spark i', g).forEach((b, j) => b.classList.toggle('on', j === h - 1));
    });

    if (cancelNum) { cancelNum(); cancelNum = null; }
    if (!animate || reduced) {
      curNums.psnr = targetPsnr; curNums.ssim = targetSsim; curNums.hbar = targetHbar;
      curNums.g = targetGains.slice();
      $('#ditHbar').textContent = targetHbar.toFixed(1);
      if (base) {
        $('#ditPsnr').innerHTML = `${base.text[0]}<small>dB</small>`;
        $('#ditSsim').innerHTML = `SSIM <b>${base.text[2]}</b>`;
      }
      groups.forEach((g, gi) => { $('dd b', g).textContent = `+${targetGains[gi].toFixed(2)} dB`; });
      return;
    }

    const from = { psnr: curNums.psnr, ssim: curNums.ssim, hbar: curNums.hbar, g: curNums.g.slice() };
    cancelNum = tween(360, (u) => {
      const k = easeOutExpo(u);
      curNums.psnr = from.psnr + (targetPsnr - from.psnr) * k;
      curNums.ssim = from.ssim + (targetSsim - from.ssim) * k;
      curNums.hbar = from.hbar + (targetHbar - from.hbar) * k;
      $('#ditHbar').textContent = curNums.hbar.toFixed(1);
      $('#ditPsnr').innerHTML = `${curNums.psnr.toFixed(4)}<small>dB</small>`;
      $('#ditSsim').innerHTML = `SSIM <b>${curNums.ssim.toFixed(4)}</b>`;
      groups.forEach((g, gi) => {
        curNums.g[gi] = from.g[gi] + (targetGains[gi] - from.g[gi]) * k;
        $('dd b', g).textContent = `+${curNums.g[gi].toFixed(2)} dB`;
      });
    }, () => {
      cancelNum = null;
      curNums.psnr = targetPsnr; curNums.ssim = targetSsim; curNums.hbar = targetHbar;
      curNums.g = targetGains.slice();
      $('#ditHbar').textContent = targetHbar.toFixed(1);
      if (base) {
        $('#ditPsnr').innerHTML = `${base.text[0]}<small>dB</small>`;
        $('#ditSsim').innerHTML = `SSIM <b>${base.text[2]}</b>`;
      }
      groups.forEach((g, gi) => { $('dd b', g).textContent = `+${targetGains[gi].toFixed(2)} dB`; });
    });
  }

  btns.forEach((b) => b.addEventListener('click', () => {
    const nextH = +b.dataset.h;
    if (nextH === h) return;
    h = nextH;
    clock = 0.02; // Launch fresh skip photon immediately on horizon selection!
    render(true);
  }));

  const p = pin('dit');
  if (p) h = Math.max(1, Math.min(D, +p || 3));
  render(false);
})();
