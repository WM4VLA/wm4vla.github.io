// Chapter 2, Part B. Horizon-conditioned skip-dynamics DiT:
// 1) Interactive 3D isometric crystal filmstrip canvas with smooth spring-interpolated bypassed planes,
//    live target trajectory progression, overhead luminous skip-jump photon arc, and holographic scanline.
// 2) Live animated DiT block conditioning flow (clickable action mask tokens, horizon gauge, flowing SVG signals).
// 3) Interactive ablation sparklines and 60fps rolling metrics read from the static tables.
(function () {
  const { $, $$, el, row, pin, reduced, clamp, easeOutExpo, smoothstep, tween, enhanceSeg } = window.WM;
  const root = $('#dit');
  if (!root) return;
  const D = 6;
  const segEl = $('#ditH', root);
  const btns = $$('#ditH [data-h]', root);
  const slotBtns = $$('#ditSlots [data-slot]', root);
  const groups = $$('#ditRows > div', root);
  const seg = enhanceSeg(segEl, () => btns.find((b) => b.getAttribute('aria-pressed') === 'true'));
  const at = (t, h) => row(t, `0|h=${h}`);

  // Build interactive 6-bar sparklines for each ablation row.
  const gains = groups.map((g) => {
    const out = [];
    for (let k = 1; k <= D; k++) { const r = at(g.dataset.t, k); out.push(r ? r.num[0] - r.num[1] : 0); }
    return out;
  });
  groups.forEach((g, gi) => {
    const sp = $('.spark', g), max = Math.max.apply(null, gains[gi]);
    gains[gi].forEach((v, idx) => {
      const b = el('button', { type: 'button', title: `h = ${idx + 1}`, 'aria-label': `Select horizon h = ${idx + 1}` });
      b.style.height = Math.max(18, v / max * 100) + '%';
      b.addEventListener('click', () => selectHorizon(idx + 1));
      sp.appendChild(b);
    });
  });

  // HiDPI Isometric 3D Crystal Filmstrip Canvas + SVG Wire Photon Sync.
  const stage = $('#ditStage', root);
  const canvas = $('#ditCanvas', root);
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  const dot1 = $('.dit-wires .d1', root);
  const dot2 = $('.dit-wires .d2', root);
  const wire1 = $('.dit-wires .w1', root);
  const wire2 = $('.dit-wires .w2', root);
  const wireLen1 = wire1 && wire1.getTotalLength ? wire1.getTotalLength() : 62;
  const wireLen2 = wire2 && wire2.getTotalLength ? wire2.getTotalLength() : 62;

  let h = 3;
  let animH = 3;
  const ghosts = [0, 1, 2, 3, 4].map((i) => ({ alpha: i < 2 ? 1 : 0, x: 0.5 }));
  let cW = 0, cH = 0, dpr = 1, visible = false, raf = 0, last = 0;
  let clock = 0.2, scanT = 1.0, burstT = 1.0;

  function resizeCanvas() {
    if (!stage || !canvas || !ctx) return;
    cW = stage.clientWidth; cH = stage.clientHeight;
    if (!cW || !cH) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cW * dpr);
    canvas.height = Math.round(cH * dpr);
    drawStage();
  }

  function quadPt(x0, y0, cx, cy, x1, y1, u) {
    const a = 1 - u;
    return [a * a * x0 + 2 * a * u * cx + u * u * x1, a * a * y0 + 2 * a * u * cy + u * u * y1];
  }

  function roundRectPath(c, x, y, w, hBox, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + hBox - r);
    c.quadraticCurveTo(x + w, y + hBox, x + w - r, y + hBox);
    c.lineTo(x + r, y + hBox);
    c.quadraticCurveTo(x, y + hBox, x, y + hBox - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawMiniScene(c, x, y, w, hBox, progress, isTarget, scanPos) {
    c.save();
    roundRectPath(c, x, y, w, hBox, 10);
    c.clip();

    // Soft studio background gradient.
    const bg = c.createLinearGradient(x, y, x, y + hBox);
    if (isTarget) {
      bg.addColorStop(0, '#F5FAFF');
      bg.addColorStop(0.64, '#E4F1FC');
      bg.addColorStop(0.64, '#D3E5F6');
      bg.addColorStop(1, '#C5DDF3');
    } else {
      bg.addColorStop(0, '#F8F9FB');
      bg.addColorStop(0.64, '#ECEFF4');
      bg.addColorStop(0.64, '#DFE4EC');
      bg.addColorStop(1, '#D4DBE6');
    }
    c.fillStyle = bg;
    c.fillRect(x, y, w, hBox);

    // Subtle conveyor belt band.
    const beltY = y + hBox * 0.64;
    const beltH = hBox * 0.22;
    c.fillStyle = isTarget ? 'rgba(0, 113, 227, 0.14)' : 'rgba(29, 29, 31, 0.08)';
    c.fillRect(x, beltY, w, beltH);
    c.strokeStyle = isTarget ? 'rgba(0, 113, 227, 0.25)' : 'rgba(29, 29, 31, 0.12)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, beltY); c.lineTo(x + w, beltY); c.stroke();

    // Subtle ticks along belt moving with progress.
    c.strokeStyle = isTarget ? 'rgba(0, 113, 227, 0.22)' : 'rgba(29, 29, 31, 0.12)';
    const offset = (progress * 26) % 14;
    for (let tx = x - 14 + offset; tx < x + w + 14; tx += 14) {
      c.beginPath(); c.moveTo(tx, beltY + 3); c.lineTo(tx - 4, beltY + beltH - 3); c.stroke();
    }

    // Target ball smoothly translating right along the belt with horizon h.
    const bx = x + w * (0.22 + progress * 0.54);
    const by = beltY + beltH * 0.34;
    const br = Math.max(5.5, w * 0.075);

    // Ball floor shadow.
    c.fillStyle = 'rgba(13, 53, 97, 0.18)';
    c.beginPath(); c.ellipse(bx, by + br * 0.95, br * 1.05, br * 0.32, 0, 0, Math.PI * 2); c.fill();

    // Ball sphere.
    const ballGrad = c.createRadialGradient(bx - br * 0.3, by - br * 0.35, br * 0.15, bx, by, br);
    if (isTarget) {
      ballGrad.addColorStop(0, '#72C2FF');
      ballGrad.addColorStop(0.55, '#0071E3');
      ballGrad.addColorStop(1, '#15467A');
    } else {
      ballGrad.addColorStop(0, '#5B626E');
      ballGrad.addColorStop(0.6, '#2B2F36');
      ballGrad.addColorStop(1, '#14161A');
    }
    c.fillStyle = ballGrad;
    c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill();

    // Minimalist Franka gripper arm descending cleanly toward the ball intercept point.
    const gx = x + w * (0.64 - (1 - progress) * 0.18);
    const gy = y + hBox * (0.20 + progress * 0.24);
    c.strokeStyle = isTarget ? '#15467A' : '#3A3D45';
    c.lineWidth = Math.max(2, w * 0.025);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x + w * 0.78, y - 4);
    c.lineTo(gx + w * 0.06, gy - hBox * 0.14);
    c.lineTo(gx, gy);
    c.stroke();

    // Parallel gripper fingers.
    const fw = Math.max(5, w * 0.075), fh = Math.max(6, hBox * 0.12);
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(gx - fw, gy + fh);
    c.lineTo(gx - fw, gy + 2);
    c.lineTo(gx + fw, gy + 2);
    c.lineTo(gx + fw, gy + fh);
    c.stroke();

    // Optical corner reticles on forecast frame.
    if (isTarget) {
      const m = 6, len = 7;
      c.strokeStyle = 'rgba(0, 113, 227, 0.55)';
      c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(x + m, y + m + len); c.lineTo(x + m, y + m); c.lineTo(x + m + len, y + m);
      c.moveTo(x + w - m - len, y + m); c.lineTo(x + w - m, y + m); c.lineTo(x + w - m, y + m + len);
      c.moveTo(x + m, y + hBox - m - len); c.lineTo(x + m, y + hBox - m); c.lineTo(x + m + len, y + hBox - m);
      c.moveTo(x + w - m - len, y + hBox - m); c.lineTo(x + w - m, y + hBox - m); c.lineTo(x + w - m, y + hBox - m - len);
      c.stroke();
    }

    // Holographic scanline sweep on target arrival.
    if (isTarget && scanPos >= 0 && scanPos <= 1) {
      const sx = x + scanPos * (w + 36) - 18;
      const sg = c.createLinearGradient(sx - 18, y, sx + 18, y);
      sg.addColorStop(0, 'rgba(0, 113, 227, 0)');
      sg.addColorStop(0.5, 'rgba(128, 198, 255, 0.52)');
      sg.addColorStop(1, 'rgba(0, 113, 227, 0)');
      c.fillStyle = sg;
      c.fillRect(sx - 18, y, 36, hBox);
    }

    c.restore();
  }

  function drawStage() {
    if (!ctx || !cW || !cH) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cW, cH);

    const compact = cW < 440;
    const fw = clamp(cW * (compact ? 0.27 : 0.225), 86, 144);
    const fh = fw * 0.72;
    const xSrc = compact ? fw * 0.5 + 8 : cW * 0.165;
    const xTgt = compact ? cW - fw * 0.5 - 8 : cW * 0.835;
    const yMid = cH * (compact ? 0.49 : 0.53);

    // 1. Subtle studio optical baseline connecting o_{t-h} -> o_t.
    ctx.save();
    ctx.strokeStyle = 'rgba(13, 53, 97, 0.08)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(xSrc + fw * 0.52, yMid);
    ctx.lineTo(xTgt - fw * 0.52, yMid);
    ctx.stroke();
    ctx.restore();

    // 2. Soft Horizon Blue ambient glow under the target forecast frame.
    const aura = ctx.createRadialGradient(xTgt, yMid, fw * 0.15, xTgt, yMid, fw * 0.95);
    aura.addColorStop(0, 'rgba(0, 113, 227, 0.14)');
    aura.addColorStop(1, 'rgba(0, 113, 227, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(xTgt, yMid, fw * 0.95, 0, Math.PI * 2); ctx.fill();

    // 3. Bypassed isometric crystal ghost planes (echoing WM4VLA tilted frame geometry).
    const spanL = xSrc + fw * 0.5 + (compact ? 14 : 26);
    const spanR = xTgt - fw * 0.5 - (compact ? 14 : 26);
    const gw = clamp(fw * (animH >= 4.5 ? 0.24 : 0.30), 20, 38);
    const gh = fh * 0.72;

    for (let i = 0; i < 5; i++) {
      const g = ghosts[i];
      if (g.alpha < 0.02) continue;
      const gx = spanL + g.x * Math.max(12, spanR - spanL);
      const gy = yMid + Math.sin(clock * 1.4 + i * 0.9) * 1.6;
      const sc = 0.84 + 0.16 * g.alpha;

      ctx.save();
      ctx.globalAlpha = g.alpha * 0.85;
      ctx.translate(gx, gy);
      ctx.transform(sc, -0.11 * sc, 0, sc, 0, 0); // subtle isometric perspective plane!

      // Translucent bypassed crystal plane.
      roundRectPath(ctx, -gw * 0.5, -gh * 0.5, gw, gh, 6);
      ctx.fillStyle = 'rgba(240, 244, 249, 0.78)';
      ctx.fill();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(110, 110, 115, 0.42)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.setLineDash([]);

      // Faint ghost ball position + diagonal bypass slash.
      const frac = (i + 1) / Math.max(2, animH);
      ctx.fillStyle = 'rgba(142, 142, 147, 0.25)';
      ctx.beginPath();
      ctx.arc(-gw * 0.26 + frac * gw * 0.52, gh * 0.16, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(142, 142, 147, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-gw * 0.32, gh * 0.34);
      ctx.lineTo(gw * 0.32, -gh * 0.34);
      ctx.stroke();

      ctx.restore();
    }

    // 4. Source Frame o_{t-h}.
    const sx = xSrc - fw * 0.5, sy = yMid - fh * 0.5;
    ctx.save();
    ctx.shadowColor = 'rgba(13, 53, 97, 0.12)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, sx, sy, fw, fh, 10);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
    drawMiniScene(ctx, sx, sy, fw, fh, 0, false, -1);
    roundRectPath(ctx, sx, sy, fw, fh, 10);
    ctx.strokeStyle = 'rgba(29, 29, 31, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 5. Target Forecast Frame ô_t.
    const tx = xTgt - fw * 0.5, ty = yMid - fh * 0.5;
    const cycle = (clock * 0.52) % 1;
    const landScan = cycle > 0.62 ? (cycle - 0.62) / 0.30 : (scanT < 1 ? scanT : -1);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 113, 227, 0.26)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, tx, ty, fw, fh, 10);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
    drawMiniScene(ctx, tx, ty, fw, fh, (animH - 0.5) / 5.5, true, landScan);
    roundRectPath(ctx, tx, ty, fw, fh, 10);
    ctx.strokeStyle = '#0071E3';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crisp outer Horizon Blue pulse halo on landing or horizon switch.
    const ringF = burstT < 1 ? burstT : (cycle > 0.60 && cycle < 0.96 ? (cycle - 0.60) / 0.36 : -1);
    if (ringF >= 0 && ringF <= 1) {
      const expand = 4 + 10 * smoothstep(ringF);
      const alpha = Math.sin(ringF * Math.PI) * 0.42;
      roundRectPath(ctx, tx - expand, ty - expand, fw + expand * 2, fh + expand * 2, 10 + expand * 0.5);
      ctx.strokeStyle = `rgba(0, 113, 227, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 6. Overhead Luminous Skip-Jump Warp Arc.
    const arcY0 = sy - 5, arcX0 = xSrc, arcX1 = xTgt, arcMid = cW * 0.5, arcCtrlY = -12;
    ctx.save();
    // Soft ribbon glow.
    ctx.strokeStyle = 'rgba(0, 113, 227, 0.14)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(arcX0, arcY0); ctx.quadraticCurveTo(arcMid, arcCtrlY, arcX1, arcY0); ctx.stroke();

    // Precision Horizon Blue arc line.
    const arcGrad = ctx.createLinearGradient(arcX0, arcY0, arcX1, arcY0);
    arcGrad.addColorStop(0, '#AED0EA');
    arcGrad.addColorStop(0.5, '#0071E3');
    arcGrad.addColorStop(1, '#15467A');
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 1.75;
    ctx.beginPath(); ctx.moveTo(arcX0, arcY0); ctx.quadraticCurveTo(arcMid, arcCtrlY, arcX1, arcY0); ctx.stroke();

    // Landing chevron arrow at target top bezel.
    ctx.fillStyle = '#0071E3';
    ctx.beginPath();
    ctx.moveTo(arcX1, arcY0 + 3);
    ctx.lineTo(arcX1 - 5.5, arcY0 - 6);
    ctx.lineTo(arcX1 + 2.5, arcY0 - 4);
    ctx.closePath();
    ctx.fill();

    // 60fps Luminous Photon Comet soaring across the skip arc.
    if (!reduced) {
      const u = smoothstep(cycle / 0.64);
      const alive = cycle < 0.72 ? Math.min(1, cycle / 0.05, (0.72 - cycle) / 0.1) : 0;
      if (alive > 0.01) {
        const N = 22, tail = 0.30;
        for (let i = 0; i < N; i++) {
          const a = Math.max(0, u - tail * (1 - i / N));
          const b = Math.max(0, u - tail * (1 - (i + 1) / N));
          if (b <= a) continue;
          const [p1x, p1y] = quadPt(arcX0, arcY0, arcMid, arcCtrlY, arcX1, arcY0, a);
          const [p2x, p2y] = quadPt(arcX0, arcY0, arcMid, arcCtrlY, arcX1, arcY0, b);
          const w = (i + 1) / N;
          ctx.strokeStyle = `rgba(0, 113, 227, ${(0.82 * w * w * alive).toFixed(3)})`;
          ctx.lineWidth = 1.5 + 2.6 * w;
          ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.stroke();
        }
        const [hx, hy] = quadPt(arcX0, arcY0, arcMid, arcCtrlY, arcX1, arcY0, u);
        const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 12);
        hg.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * alive).toFixed(3)})`);
        hg.addColorStop(0.35, `rgba(0, 113, 227, ${(0.9 * alive).toFixed(3)})`);
        hg.addColorStop(1, 'rgba(0, 113, 227, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(hx, hy, 12, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // 7. Crisp optical labels beneath source & forecast frames.
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'italic 500 14.5px "STIX Two Text", Georgia, serif';
    ctx.fillStyle = '#1d1d1f';
    ctx.fillText('oₜ₋ₕ', xSrc, sy + fh + 20);
    ctx.fillStyle = '#0071E3';
    ctx.fillText('ôₜ', xTgt, ty + fh + 20);
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#86868b';
    ctx.fillText('SOURCE', xSrc, sy + fh + 34);
    ctx.fillStyle = '#2B6CA8';
    ctx.fillText('FORECAST', xTgt, ty + fh + 34);
    ctx.restore();
  }

  function updateWireDots() {
    if (reduced || !wire1 || !wire2 || !dot1 || !dot2 || !wire1.getPointAtLength) return;
    const p1 = wire1.getPointAtLength(((clock * 0.72) % 1) * wireLen1);
    const p2 = wire2.getPointAtLength((((clock * 0.72) + 0.45) % 1) * wireLen2);
    dot1.setAttribute('cx', p1.x.toFixed(1)); dot1.setAttribute('cy', p1.y.toFixed(1));
    dot2.setAttribute('cx', p2.x.toFixed(1)); dot2.setAttribute('cy', p2.y.toFixed(1));
  }

  function loop(now) {
    const dt = last ? Math.min(now - last, 64) / 1000 : 0.016;
    last = now;
    if (!document.hidden) {
      clock += dt;
      const damp = 1 - Math.exp(-dt * 10.5);
      animH += (h - animH) * damp;
      const count = h - 1;
      for (let i = 0; i < 5; i++) {
        const active = i < count;
        const targetA = active ? 1 : 0;
        const targetX = active ? (i + 1) / (count + 1) : (i < count ? 0.5 : 0.86);
        ghosts[i].alpha += (targetA - ghosts[i].alpha) * damp;
        ghosts[i].x += (targetX - ghosts[i].x) * damp;
      }
      if (scanT < 1) scanT = Math.min(1, scanT + dt * 1.9);
      if (burstT < 1) burstT = Math.min(1, burstT + dt * 1.6);
      drawStage();
      updateWireDots();
    }
    if (visible && !reduced && !document.hidden) raf = requestAnimationFrame(loop);
    else raf = 0;
  }

  function syncLoop() {
    const run = visible && !reduced && !document.hidden;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(loop); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; syncLoop(); }, { threshold: 0.05 }).observe(root);
  }
  document.addEventListener('visibilitychange', syncLoop);
  let roRaf = 0;
  const qResize = () => { if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; resizeCanvas(); }); };
  if (typeof ResizeObserver === 'function' && stage) new ResizeObserver(qResize).observe(stage);
  else addEventListener('resize', qResize, { passive: true });

  let cancelNum = null;
  const curNums = { psnr: 37.3862, ssim: 0.9809, hbar: 0.4, g: [0, 0, 0] };

  function render(animate) {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.h === h)));
    seg.sync(!animate);

    $('#ditSkip').textContent = h === 1 ? 'Direct jump · 1 step' : `Direct jump · skip ${h} steps`;
    $('#ditSkNote').textContent = h === 1
      ? 'Adjacent step · direct single-step prediction'
      : h === 2 ? '1 intermediate frame bypassed · zero rollout drift'
      : `${h - 1} intermediate frames bypassed · zero rollout drift`;
    $('#ditChipTag').textContent = `Active prefix ${h} / 6`;

    slotBtns.forEach((b, j) => {
      const on = j < h;
      const changed = b.classList.contains('on') !== on;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      $('b', b).textContent = on ? '1' : '0';
      if (changed && animate && !reduced) {
        b.classList.remove('flip');
        void b.offsetWidth;
        b.classList.add('flip');
      }
    });

    const targetHbar = (h - 1) / (D - 1);
    const pct = (targetHbar * 100).toFixed(1) + '%';
    $('#ditHbarFill').style.width = pct;
    $('#ditHbarThumb').style.left = pct;

    if (animate && !reduced) {
      const core = $('#ditCore');
      core.classList.remove('pulse');
      void core.offsetWidth;
      core.classList.add('pulse');
    }

    const base = at('tab-mixed', h);
    const targetPsnr = base ? base.num[0] : curNums.psnr;
    const targetSsim = base ? base.num[2] : curNums.ssim;
    const targetGains = groups.map((_, gi) => gains[gi][h - 1]);

    groups.forEach((g, gi) => {
      const r = at(g.dataset.t, h);
      if (r) $('dd span', g).textContent = `${r.text[0]} vs ${r.text[1]}`;
      $$('.spark button', g).forEach((b, j) => b.classList.toggle('on', j === h - 1));
    });

    if (reduced) {
      animH = h;
      const count = h - 1;
      for (let i = 0; i < 5; i++) {
        ghosts[i].alpha = i < count ? 1 : 0;
        ghosts[i].x = i < count ? (i + 1) / (count + 1) : 0.86;
      }
      drawStage();
    }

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

  function selectHorizon(nextH) {
    if (nextH === h) return;
    h = nextH;
    clock = 0.02;
    scanT = 0;
    burstT = 0;
    render(true);
  }

  btns.forEach((b) => b.addEventListener('click', () => selectHorizon(+b.dataset.h)));
  slotBtns.forEach((b) => b.addEventListener('click', () => selectHorizon(+b.dataset.slot)));

  const p = pin('dit');
  if (p) { h = Math.max(1, Math.min(D, +p || 3)); animH = h; }
  resizeCanvas();
  render(false);
})();
