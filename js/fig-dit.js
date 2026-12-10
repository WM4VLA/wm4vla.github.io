// Chapter 2, Part B. Horizon-conditioned skip-dynamics DiT:
// 1) Interactive 3D isometric crystal filmstrip canvas with smooth spring-interpolated bypassed planes,
//    live target trajectory progression, overhead luminous skip-jump photon arc, and holographic scanline.
// 2) NVIDIA GEAR-style interactive DiT Block network architecture (Video Latent -> AdaLN -> Self-Attention ->
//    AdaLN -> Cross-Attention -> AdaLN -> FFN -> Updated Latent with residual skip rails, 3-tap Horizon
//    AdaLN modulation bus, and Masked Action -> Action Encoder -> Cross-Attention K,V injection).
// 3) Interactive ablation sparklines and 60fps rolling metrics read from the static tables.
(function () {
  const { $, $$, el, svg, row, pin, reduced, clamp, easeOutExpo, smoothstep, tween, enhanceSeg } = window.WM;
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

  /* ---------- Part 1: HiDPI Isometric 3D Crystal Filmstrip Canvas ---------- */
  const stage = $('#ditStage', root);
  const canvas = $('#ditCanvas', root);
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;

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

    const beltY = y + hBox * 0.64;
    const beltH = hBox * 0.22;
    c.fillStyle = isTarget ? 'rgba(0, 113, 227, 0.14)' : 'rgba(29, 29, 31, 0.08)';
    c.fillRect(x, beltY, w, beltH);
    c.strokeStyle = isTarget ? 'rgba(0, 113, 227, 0.25)' : 'rgba(29, 29, 31, 0.12)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, beltY); c.lineTo(x + w, beltY); c.stroke();

    c.strokeStyle = isTarget ? 'rgba(0, 113, 227, 0.22)' : 'rgba(29, 29, 31, 0.12)';
    const offset = (progress * 26) % 14;
    for (let tx = x - 14 + offset; tx < x + w + 14; tx += 14) {
      c.beginPath(); c.moveTo(tx, beltY + 3); c.lineTo(tx - 4, beltY + beltH - 3); c.stroke();
    }

    const bx = x + w * (0.22 + progress * 0.54);
    const by = beltY + beltH * 0.34;
    const br = Math.max(5.5, w * 0.075);

    c.fillStyle = 'rgba(13, 53, 97, 0.18)';
    c.beginPath(); c.ellipse(bx, by + br * 0.95, br * 1.05, br * 0.32, 0, 0, Math.PI * 2); c.fill();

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

    const fw = Math.max(5, w * 0.075), fh = Math.max(6, hBox * 0.12);
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(gx - fw, gy + fh);
    c.lineTo(gx - fw, gy + 2);
    c.lineTo(gx + fw, gy + 2);
    c.lineTo(gx + fw, gy + fh);
    c.stroke();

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
    const fw = clamp(cW * (compact ? 0.27 : 0.22), 86, 138);
    const fh = fw * 0.72;
    const xSrc = compact ? fw * 0.5 + 8 : cW * 0.165;
    const xTgt = compact ? cW - fw * 0.5 - 8 : cW * 0.835;
    const yMid = cH * (compact ? 0.49 : 0.52);

    ctx.save();
    ctx.strokeStyle = 'rgba(13, 53, 97, 0.08)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(xSrc + fw * 0.52, yMid);
    ctx.lineTo(xTgt - fw * 0.52, yMid);
    ctx.stroke();
    ctx.restore();

    const aura = ctx.createRadialGradient(xTgt, yMid, fw * 0.15, xTgt, yMid, fw * 0.95);
    aura.addColorStop(0, 'rgba(0, 113, 227, 0.14)');
    aura.addColorStop(1, 'rgba(0, 113, 227, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(xTgt, yMid, fw * 0.95, 0, Math.PI * 2); ctx.fill();

    const spanL = xSrc + fw * 0.5 + (compact ? 14 : 26);
    const spanR = xTgt - fw * 0.5 - (compact ? 14 : 26);
    const gw = clamp(fw * (animH >= 4.5 ? 0.24 : 0.30), 20, 38);
    const gh = fh * 0.72;

    for (let i = 0; i < 5; i++) {
      const g = ghosts[i];
      if (g.alpha < 0.02) continue;
      const gx = spanL + g.x * Math.max(12, spanR - spanL);
      const gy = yMid + Math.sin(clock * 1.4 + i * 0.9) * 1.5;
      const sc = 0.84 + 0.16 * g.alpha;

      ctx.save();
      ctx.globalAlpha = g.alpha * 0.85;
      ctx.translate(gx, gy);
      ctx.transform(sc, -0.11 * sc, 0, sc, 0, 0);

      roundRectPath(ctx, -gw * 0.5, -gh * 0.5, gw, gh, 6);
      ctx.fillStyle = 'rgba(240, 244, 249, 0.78)';
      ctx.fill();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(110, 110, 115, 0.42)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.setLineDash([]);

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

    const ringF = burstT < 1 ? burstT : (cycle > 0.60 && cycle < 0.96 ? (cycle - 0.60) / 0.36 : -1);
    if (ringF >= 0 && ringF <= 1) {
      const expand = 4 + 10 * smoothstep(ringF);
      const alpha = Math.sin(ringF * Math.PI) * 0.42;
      roundRectPath(ctx, tx - expand, ty - expand, fw + expand * 2, fh + expand * 2, 10 + expand * 0.5);
      ctx.strokeStyle = `rgba(0, 113, 227, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const arcY0 = sy - 5, arcX0 = xSrc, arcX1 = xTgt, arcMid = cW * 0.5, arcCtrlY = -2;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 113, 227, 0.14)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(arcX0, arcY0); ctx.quadraticCurveTo(arcMid, arcCtrlY, arcX1, arcY0); ctx.stroke();

    const arcGrad = ctx.createLinearGradient(arcX0, arcY0, arcX1, arcY0);
    arcGrad.addColorStop(0, '#AED0EA');
    arcGrad.addColorStop(0.5, '#0071E3');
    arcGrad.addColorStop(1, '#15467A');
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 1.75;
    ctx.beginPath(); ctx.moveTo(arcX0, arcY0); ctx.quadraticCurveTo(arcMid, arcCtrlY, arcX1, arcY0); ctx.stroke();

    ctx.fillStyle = '#0071E3';
    ctx.beginPath();
    ctx.moveTo(arcX1, arcY0 + 3);
    ctx.lineTo(arcX1 - 5.5, arcY0 - 6);
    ctx.lineTo(arcX1 + 2.5, arcY0 - 4);
    ctx.closePath();
    ctx.fill();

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

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'italic 500 14.5px "STIX Two Text", Georgia, serif';
    ctx.fillStyle = '#1d1d1f';
    ctx.fillText('oₜ₋ₕ', xSrc, sy + fh + 18);
    ctx.fillStyle = '#0071E3';
    ctx.fillText('ôₜ', xTgt, ty + fh + 18);
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#86868b';
    ctx.fillText('SOURCE', xSrc, sy + fh + 32);
    ctx.fillStyle = '#2B6CA8';
    ctx.fillText('FORECAST', xTgt, ty + fh + 32);
    ctx.restore();
  }

  /* ---------- Part 2: DOM-Registered NVIDIA GEAR-Style DiT Block Network SVG ---------- */
  const netEl = $('#ditNet', root);
  const netSvg = $('#ditNetSvg', root);
  const netNodes = {
    latIn: $('#netLatIn', root),
    latOut: $('#netLatOut', root),
    block: $('#netBlock', root),
    adaln: $$('.net-adaln', root),
    selfAttn: $('#netSelfAttn', root),
    crossAttn: $('#netCrossAttn', root),
    ffn: $('#netFfn', root),
    horEnc: $('#netHorEnc', root),
    horIn: $('#netHorIn', root),
    actEnc: $('#netActEnc', root),
    actIn: $('#netActIn', root),
    branchHor: $('#netBranchHor', root),
    branchAct: $('#netBranchAct', root),
    cond: $('#netCond', root),
  };

  let netPaths = [];

  function boxOf(node, base) {
    const r = node.getBoundingClientRect();
    return {
      l: r.left - base.left,
      r: r.right - base.left,
      t: r.top - base.top,
      b: r.bottom - base.top,
      cx: (r.left + r.right) * 0.5 - base.left,
      cy: (r.top + r.bottom) * 0.5 - base.top,
      w: r.width,
      h: r.height,
    };
  }

  function addArrow(parent, x, y, dir, color) {
    let pts;
    if (dir === 'down') pts = `${x},${y} ${x - 3.6},${y - 5.6} ${x + 3.6},${y - 5.6}`;
    else if (dir === 'up') pts = `${x},${y} ${x - 3.6},${y + 5.6} ${x + 3.6},${y + 5.6}`;
    else if (dir === 'left') pts = `${x},${y} ${x + 5.8},${y - 3.6} ${x + 5.8},${y + 3.6}`;
    else pts = `${x},${y} ${x - 5.8},${y - 3.6} ${x - 5.8},${y + 3.6}`;
    parent.appendChild(svg('polygon', { points: pts, fill: color }));
  }

  function buildNet() {
    if (!netEl || !netSvg || !netNodes.block) return;
    const base = netEl.getBoundingClientRect();
    if (!base.width || !base.height) return;

    // Reset branch offsets before aligning encoders dead-straight to Scale & Shift 0 and Cross-Attention.
    if (netNodes.branchHor) netNodes.branchHor.style.marginTop = '';
    if (netNodes.branchAct) netNodes.branchAct.style.marginTop = '';

    const preBlock = boxOf(netNodes.block, base);
    const preAd0 = boxOf(netNodes.adaln[0], base);
    const preCa = boxOf(netNodes.crossAttn, base);
    const preHorEnc = boxOf(netNodes.horEnc, base);
    const sideBySide = preHorEnc.l > preBlock.r + 8;

    if (sideBySide && netNodes.branchHor && netNodes.branchAct && netNodes.cond) {
      const condTop = boxOf(netNodes.cond, base).t;
      const horTop = Math.max(0, Math.round(preAd0.cy - preHorEnc.h * 0.5 - condTop));
      netNodes.branchHor.style.marginTop = `${horTop}px`;
      const afterHor = boxOf(netNodes.branchHor, base);
      const actEncH = netNodes.actEnc.getBoundingClientRect().height;
      const actGap = Math.max(14, Math.round((preCa.cy - actEncH * 0.5) - afterHor.b));
      netNodes.branchAct.style.marginTop = `${actGap}px`;
    }

    const base2 = netEl.getBoundingClientRect();
    const W = base2.width, H = base2.height;
    netSvg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`);
    netSvg.textContent = '';
    netPaths = [];

    const latIn = boxOf(netNodes.latIn, base2);
    const latOut = boxOf(netNodes.latOut, base2);
    const block = boxOf(netNodes.block, base2);
    const ad = netNodes.adaln.map((n) => boxOf(n, base2));
    const sa = boxOf(netNodes.selfAttn, base2);
    const ca = boxOf(netNodes.crossAttn, base2);
    const ffn = boxOf(netNodes.ffn, base2);
    const horEnc = boxOf(netNodes.horEnc, base2);
    const horIn = boxOf(netNodes.horIn, base2);
    const actEnc = boxOf(netNodes.actEnc, base2);
    const actIn = boxOf(netNodes.actIn, base2);

    const gLines = svg('g', { class: 'net-wires' });
    const gPulses = svg('g', { class: 'net-pulses' });
    netSvg.appendChild(gLines);
    netSvg.appendChild(gPulses);

    const BLUE = '#0071E3';
    const NAVY = '#15467A';
    const TEAL = '#0F766E';
    const SLATE = '#646c78';

    const occluders = [ad[0], sa, ad[1], ca, ad[2], ffn].map((b) => [b.t + 1, b.b - 1]);
    const registerPulse = (d, color, phase, speed, radius, occlude) => {
      const p = svg('path', { d, fill: 'none', stroke: 'none' });
      gLines.appendChild(p);
      const len = p.getTotalLength ? p.getTotalLength() : 0;
      if (len < 6) return;
      const dot = svg('circle', { class: 'net-dot', r: radius || 2.8, fill: color });
      gPulses.appendChild(dot);
      netPaths.push({ p, len, dot, phase, speed, occlude: occlude ? occluders : null });
    };

    // 1. Main Vertical Video Latent Spine inside DiT Block.
    const xMain = sa.cx;
    const yPlus = [
      (sa.b + ad[1].t) * 0.5,
      (ca.b + ad[2].t) * 0.5,
      Math.min(block.b - 10, ffn.b + 12),
    ];
    const spineSegs = [
      [latIn.b + 2, ad[0].t - 2, true],
      [ad[0].b, sa.t - 2, true],
      [sa.b, yPlus[0] - 5.5, false],
      [yPlus[0] + 5.5, ad[1].t - 2, true],
      [ad[1].b, ca.t - 2, true],
      [ca.b, yPlus[1] - 5.5, false],
      [yPlus[1] + 5.5, ad[2].t - 2, true],
      [ad[2].b, ffn.t - 2, true],
      [ffn.b, yPlus[2] - 5.5, false],
      [yPlus[2] + 5.5, latOut.t - 2, true],
    ];
    spineSegs.forEach(([y1, y2, arr]) => {
      if (y2 <= y1) return;
      gLines.appendChild(svg('line', { x1: xMain, y1, x2: xMain, y2: arr ? y2 - 3 : y2, stroke: SLATE, 'stroke-width': 1.25 }));
      if (arr) addArrow(gLines, xMain, y2, 'down', SLATE);
    });
    registerPulse(`M ${xMain} ${latIn.b + 2} L ${xMain} ${latOut.t - 4}`, BLUE, 0.0, 0.40, 2.7, true);
    registerPulse(`M ${xMain} ${latIn.b + 2} L ${xMain} ${latOut.t - 4}`, BLUE, 0.5, 0.40, 2.7, true);

    // 2. Three Crisp Left-Side Residual Skip Connections (+ sum nodes neatly inside .net-block).
    const xRes = block.l + 11;
    const resGroups = [
      { yTop: ad[0].t - 10, yBot: yPlus[0] },
      { yTop: yPlus[0], yBot: yPlus[1] },
      { yTop: yPlus[1], yBot: yPlus[2] },
    ];
    resGroups.forEach((rg, gi) => {
      const r = 6;
      const startX = gi === 0 ? xMain : xMain - 5.5;
      if (gi === 0) gLines.appendChild(svg('circle', { cx: xMain, cy: rg.yTop, r: 2.1, fill: SLATE }));
      const dRes = `M ${startX} ${rg.yTop} L ${xRes + r} ${rg.yTop} Q ${xRes} ${rg.yTop} ${xRes} ${rg.yTop + r} L ${xRes} ${rg.yBot - r} Q ${xRes} ${rg.yBot} ${xRes + r} ${rg.yBot} L ${xMain - 6.5} ${rg.yBot}`;
      gLines.appendChild(svg('path', { d: dRes, fill: 'none', stroke: 'rgba(100, 108, 120, 0.42)', 'stroke-width': 1.1 }));
      // Crisp '+' residual addition circle.
      gLines.appendChild(svg('circle', { cx: xMain, cy: rg.yBot, r: 5.2, fill: '#fff', stroke: SLATE, 'stroke-width': 1.15 }));
      gLines.appendChild(svg('line', { x1: xMain - 2.5, y1: rg.yBot, x2: xMain + 2.5, y2: rg.yBot, stroke: SLATE, 'stroke-width': 1.15 }));
      gLines.appendChild(svg('line', { x1: xMain, y1: rg.yBot - 2.5, x2: xMain, y2: rg.yBot + 2.5, stroke: SLATE, 'stroke-width': 1.15 }));
    });

    // 3. Input -> Encoder Vertical Arrows inside Right Conditioning Column.
    if (horIn.t > horEnc.b + 4) {
      gLines.appendChild(svg('line', { x1: horEnc.cx, y1: horIn.t - 1, x2: horEnc.cx, y2: horEnc.b + 5, stroke: BLUE, 'stroke-width': 1.4 }));
      addArrow(gLines, horEnc.cx, horEnc.b + 2, 'up', BLUE);
      registerPulse(`M ${horEnc.cx} ${horIn.t - 1} L ${horEnc.cx} ${horEnc.b + 2}`, BLUE, 0.1, 0.62, 2.6);
    }
    if (actIn.t > actEnc.b + 4) {
      gLines.appendChild(svg('line', { x1: actEnc.cx, y1: actIn.t - 1, x2: actEnc.cx, y2: actEnc.b + 5, stroke: TEAL, 'stroke-width': 1.4 }));
      addArrow(gLines, actEnc.cx, actEnc.b + 2, 'up', TEAL);
      registerPulse(`M ${actEnc.cx} ${actIn.t - 1} L ${actEnc.cx} ${actEnc.b + 2}`, TEAL, 0.35, 0.62, 2.6);
    }

    // 4. Side-by-Side Desktop Routing: Dead-Straight Horizon -> Scale & Shift 0 and Action -> Cross-Attention!
    if (sideBySide) {
      const busX = block.r + Math.max(14, (horEnc.l - block.r) * 0.44);
      const r = 6;
      const y0 = ad[0].cy;
      const y1 = ad[1].cy;
      const y2 = ad[2].cy;

      // Dead-straight horizontal Horizon line into Scale & Shift 0.
      gLines.appendChild(svg('line', { x1: horEnc.l, y1: y0, x2: ad[0].r + 5, y2: y0, stroke: NAVY, 'stroke-width': 1.35, 'stroke-opacity': '0.82' }));
      // Junction node at (busX, y0) dropping down cleanly to Scale & Shift 1 & 2.
      gLines.appendChild(svg('circle', { cx: busX, cy: y0, r: 2.3, fill: NAVY }));
      gLines.appendChild(svg('path', {
        d: `M ${busX} ${y0} L ${busX} ${y2 - r} Q ${busX} ${y2} ${busX - r} ${y2} L ${ad[2].r + 5} ${y2}`,
        fill: 'none', stroke: NAVY, 'stroke-width': 1.35, 'stroke-opacity': '0.82',
      }));
      // Clean horizontal branch at y1 into Scale & Shift 1.
      gLines.appendChild(svg('circle', { cx: busX, cy: y1, r: 2.2, fill: NAVY }));
      gLines.appendChild(svg('line', { x1: busX, y1: y1, x2: ad[1].r + 5, y2: y1, stroke: NAVY, 'stroke-width': 1.35, 'stroke-opacity': '0.82' }));
      ad.forEach((aBox) => addArrow(gLines, aBox.r + 2, aBox.cy, 'left', NAVY));

      // Three synchronized Horizon Blue pulses.
      registerPulse(`M ${horEnc.l} ${y0} L ${ad[0].r + 4} ${y0}`, BLUE, 0.28, 0.54, 2.7);
      registerPulse(`M ${horEnc.l} ${y0} L ${busX} ${y0} L ${busX} ${y1} L ${ad[1].r + 4} ${y1}`, BLUE, 0.36, 0.54, 2.7);
      registerPulse(`M ${horEnc.l} ${y0} L ${busX} ${y0} L ${busX} ${y2} L ${ad[2].r + 4} ${y2}`, BLUE, 0.44, 0.54, 2.7);

      // Dead-straight horizontal Action Encoder -> Cross-Attention (K,V) with crisp bridge knockout over vertical bus!
      const yCa = ca.cy;
      const dAct = `M ${actEnc.l} ${yCa} L ${ca.r + 5} ${yCa}`;
      gLines.appendChild(svg('line', { x1: busX - 4, y1: yCa, x2: busX + 4, y2: yCa, stroke: '#ffffff', 'stroke-width': 6 }));
      gLines.appendChild(svg('path', { d: dAct, fill: 'none', stroke: TEAL, 'stroke-width': 1.5 }));
      addArrow(gLines, ca.r + 2, yCa, 'left', TEAL);

      // Subtle floating K,V label cleanly above the straight teal line.
      const kvX = (busX + actEnc.l) * 0.5;
      const kvTx = svg('text', { x: kvX, y: yCa - 6, 'text-anchor': 'middle', fill: TEAL, 'font-family': 'JetBrains Mono, monospace', 'font-size': '9', 'font-weight': '600', 'letter-spacing': '0.03em' });
      kvTx.textContent = 'K, V';
      gLines.appendChild(kvTx);

      registerPulse(dAct, TEAL, 0.62, 0.54, 2.8);
    }
  }

  function updateNetPulses() {
    if (reduced || !netPaths.length) return;
    for (let i = 0; i < netPaths.length; i++) {
      const np = netPaths[i];
      const u = (clock * np.speed + np.phase) % 1;
      const pt = np.p.getPointAtLength(u * np.len);
      let alpha = Math.min(1, u / 0.12, (1 - u) / 0.12);
      if (np.occlude) {
        for (let k = 0; k < np.occlude.length; k++) {
          if (pt.y > np.occlude[k][0] && pt.y < np.occlude[k][1]) { alpha = 0; break; }
        }
      }
      np.dot.setAttribute('cx', pt.x.toFixed(1));
      np.dot.setAttribute('cy', pt.y.toFixed(1));
      np.dot.setAttribute('opacity', alpha.toFixed(2));
    }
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
      updateNetPulses();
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
  const qResize = () => {
    if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; resizeCanvas(); buildNet(); });
  };
  if (typeof ResizeObserver === 'function') {
    if (stage) new ResizeObserver(qResize).observe(stage);
    if (netEl) new ResizeObserver(qResize).observe(netEl);
  } else {
    addEventListener('resize', qResize, { passive: true });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(qResize);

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
    const hValEl = $('#ditHVal');
    if (hValEl) hValEl.textContent = String(h);

    slotBtns.forEach((b, j) => {
      const on = j < h;
      const changed = b.classList.contains('on') !== on;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      $('i', b).innerHTML = on ? `a<sub>${j + 1}</sub>` : 'PAD';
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
      netNodes.adaln.forEach((strip, idx) => {
        strip.classList.remove('flash');
        void strip.offsetWidth;
        strip.style.setProperty('--fi', idx);
        strip.classList.add('flash');
      });
      if (netNodes.crossAttn) {
        netNodes.crossAttn.classList.remove('flash-act');
        void netNodes.crossAttn.offsetWidth;
        netNodes.crossAttn.classList.add('flash-act');
      }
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
  requestAnimationFrame(buildNet);
})();
