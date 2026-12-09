// Act 03: Interactive Horizon-Conditioned DiT Block & Masked Action Prefix (Eq. 4-6).
// Allows selecting h in {1..6} (or auto-cycling) to inspect how M_{t,h} masks unused slots
// for cross-attention while normalized horizon h_bar modulates AdaLN pathways.
// Telemetry metrics are verbatim from camera-ready Tables tab:mixed_vs_single & tab:action_condition_ablation.
(function () {
  const { C, el, attr, rich, text, sym, defs, passRing, march, flow, play, mount } = WM;
  const root = document.getElementById('fig-horizon');
  if (!root) return;

  const METRICS = {
    1: { psnr: 38.4753, dedPsnr: 36.7360, ssim: 0.9832, dedSsim: 0.9796, noActPsnr: 28.5667 },
    2: { psnr: 37.8439, dedPsnr: 36.1040, ssim: 0.9820, dedSsim: 0.9771, noActPsnr: 30.5036 },
    3: { psnr: 37.3862, dedPsnr: 34.5991, ssim: 0.9809, dedSsim: 0.9734, noActPsnr: 31.7842 },
    4: { psnr: 36.9518, dedPsnr: 34.5207, ssim: 0.9796, dedSsim: 0.9702, noActPsnr: 31.1154 },
    5: { psnr: 36.5775, dedPsnr: 34.2675, ssim: 0.9785, dedSsim: 0.9714, noActPsnr: 28.9440 },
    6: { psnr: 36.1238, dedPsnr: 33.3191, ssim: 0.9771, dedSsim: 0.9677, noActPsnr: 26.9461 },
  };

  const W = 1040, H = 376;
  const svg = mount(root, W, H, 'Horizon-conditioned DiT block: masked action prefix M_{t,h} and task text tokens enter cross-attention, while normalized horizon h_bar and flow timestep sigma modulate self-attention, cross-attention, and MLP through AdaLN.');
  const D = defs(svg);

  // ---- Left column: Masked action prefix M_{t,h} (top) and Horizon embedding h_bar (bottom) ----
  el('rect', { x: 24, y: 24, width: 416, height: 158, rx: 16, fill: C.lane, stroke: C.line, 'stroke-width': 1.2 }, svg);
  rich(svg, 44, 48, ['Committed action prefix ', sym('M', 't,h'), '  ∈ ℝ', '⁶ˣ⁽ᵐ⁺¹⁾'], { class: 't-title', size: 14.5 });
  text(svg, 44, 68, 'Valid slots carry indicator 1 while padded slots carry [0, 0]', { class: 't-small' });

  const slots = [];
  for (let j = 0; j < 6; j++) {
    const sx = 44 + j * 63;
    const g = el('g', {}, svg);
    const box = el('rect', { class: 'fx', x: sx, y: 86, width: 55, height: 52, rx: 9, 'stroke-width': 1.5 }, g);
    const aTxt = rich(g, sx + 27.5, 105, [sym('a', j + 1)], { class: 't-mid fx', size: 13, weight: 700 });
    const bit = text(g, sx + 27.5, 125, 'm = 1', { class: 't-mid t-mono fx', size: 10.5 });
    slots.push({ box, aTxt, bit });
  }
  rich(svg, 44, 160, ['+ Task text ', sym('E', 'x'), '(', sym('x'), ')  →  Context tokens ', sym('C', 't,h')], { class: 't-small', fill: C.blue, weight: 600 });

  // Bottom-left card: Normalized horizon h_bar & flow timestep sigma
  el('rect', { x: 24, y: 204, width: 416, height: 148, rx: 16, fill: C.lane, stroke: C.line, 'stroke-width': 1.2 }, svg);
  rich(svg, 44, 228, ['Explicit horizon  ', sym('h̄'), ' = (', sym('h'), ' − 1) / 5'], { class: 't-title', size: 14.5 });
  text(svg, 44, 248, 'Injected alongside flow timestep σ into every AdaLN pathway', { class: 't-small' });

  // Gauge track
  el('rect', { x: 44, y: 274, width: 320, height: 10, rx: 5, fill: '#E2E4EA' }, svg);
  const gaugeFill = el('rect', { x: 44, y: 274, width: 128, height: 10, rx: 5, fill: C.blue }, svg);
  const gaugeKnob = el('circle', { cx: 172, cy: 279, r: 8, fill: '#FFFFFF', stroke: C.blue, 'stroke-width': 2.6 }, svg);
  const gaugeVal = text(svg, 378, 279, '0.40', { class: 't-mono', fill: C.blue, size: 14, weight: 700 });
  text(svg, 44, 304, '0.00 (h=1)', { class: 't-small' });
  text(svg, 364, 304, '1.00 (h=6)', { class: 't-small t-end' });
  rich(svg, 44, 330, ['Embed(', sym('h̄'), ') + Embed(', sym('σ'), ')  →  AdaLN Scale γ & Shift β'], { class: 't-small', fill: C.deep, weight: 600 });

  // ---- Right column: Horizon-Conditioned DiT Block ----
  const BX = 502, BW = 392;
  el('rect', { x: BX, y: 24, width: BW, height: 328, rx: 20, fill: '#FFFFFF', stroke: C.grid, 'stroke-width': 1.5 }, svg);
  const ditRing = passRing(svg, D, { x: BX - 4, y: 20, width: BW + 8, height: 336, rx: 23 });
  text(svg, BX + 22, 46, 'Horizon-Conditioned DiT Block', { class: 't-title', size: 14.5, fill: C.ink });
  text(svg, BX + BW - 20, 46, 'Cosmos / DreamDojo', { class: 't-small t-end' });

  // Input latent badge
  el('rect', { x: BX + 22, y: 68, width: BW - 44, height: 36, rx: 10, fill: C.lane, stroke: C.line }, svg);
  rich(svg, BX + BW / 2, 86, ['Source latent ', sym('z', 'c'), '  +  noisy target ', sym('z', 'σ')], { class: 't-mid t-small', fill: C.ink, weight: 600 });

  // Sub-blocks inside DiT
  const mkSub = (y, title, subParts, accent) => {
    const r = el('rect', { x: BX + 22, y, width: BW - 44, height: 54, rx: 12, fill: accent ? C.tint : '#FAFAFC', stroke: accent ? C.blue : C.grid, 'stroke-width': accent ? 1.6 : 1.2 }, svg);
    text(svg, BX + 36, y + 20, title, { size: 13.5, weight: 700, fill: accent ? C.blue : C.ink });
    rich(svg, BX + 36, y + 39, subParts, { class: 't-small', fill: C.ink2 });
    // AdaLN pill badge on right inside sub-block
    el('rect', { x: BX + BW - 102, y: y + 14, width: 68, height: 26, rx: 13, fill: '#EBF3FC', stroke: C.blueSoft }, svg);
    text(svg, BX + BW - 68, y + 27, 'AdaLN', { class: 't-mid t-tag', fill: C.deep });
    return r;
  };
  mkSub(122, '1. Self-Attention', ['Spatial-temporal source & target fusion'], false);
  mkSub(192, '2. Cross-Attention', ['Task text + valid action slots ', sym('C', 't,h')], true);
  mkSub(262, '3. Feed-Forward MLP', ['Pointwise projection via (', sym('σ'), ', ', sym('h̄'), ')'], false);

  // Small down arrows between DiT layers
  [104, 176, 246].forEach(y => {
    el('line', { x1: BX + BW / 2, y1: y, x2: BX + BW / 2, y2: y + 16, stroke: C.faint, 'stroke-width': 1.4, 'marker-end': D.heads.gray }, svg);
  });

  // Output card on far right
  const OX = 924, OW = 94;
  el('rect', { x: OX, y: 126, width: OW, height: 124, rx: 16, fill: C.tint, stroke: C.blue, 'stroke-width': 1.6 }, svg);
  rich(svg, OX + OW / 2, 166, [sym('ô', 't')], { class: 't-mid', fill: C.blue, size: 26, weight: 700 });
  text(svg, OX + OW / 2, 198, 'Direct frame', { class: 't-mid t-small', fill: C.ink, weight: 600 });
  text(svg, OX + OW / 2, 216, 'no rollout', { class: 't-mid t-small', fill: C.muted });

  // Connecting paths from Left -> DiT -> Output
  el('path', { d: `M440 112 H472 V219 H${BX + 20}`, fill: 'none', stroke: C.blue, 'stroke-width': 2, 'marker-end': D.heads.blue }, svg);
  el('path', { d: `M440 279 H484 V149 H${BX + 20} M484 279 V289 H${BX + 20}`, fill: 'none', stroke: C.deep, 'stroke-width': 1.6, 'stroke-dasharray': '4 3', 'marker-end': D.heads.deep }, svg);
  el('line', { x1: BX + BW, y1: 188, x2: OX - 4, y2: 188, stroke: C.blue, 'stroke-width': 2, 'marker-end': D.heads.blue }, svg);

  // Animated flow particles
  const pCross = flow(svg, 3, C.blue, 2.6);
  const pAda = flow(svg, 3, C.deep, 2.3);
  const pOut = flow(svg, 2, C.blue, 2.5);

  // DOM metric readouts
  const elNorm = document.getElementById('hmNorm');
  const elSlots = document.getElementById('hmSlots');
  const elPsnr = document.getElementById('hmPsnr');
  const elPsnrGain = document.getElementById('hmPsnrGain');
  const elSsim = document.getElementById('hmSsim');
  const elSsimGain = document.getElementById('hmSsimGain');
  const elAct = document.getElementById('hmAct');
  const pills = [...root.querySelectorAll('.horizon-pills button')];

  let curH = 3;
  let manual = false;

  function applyHorizon(h) {
    curH = h;
    pills.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.h) === h)));

    slots.forEach((s, j) => {
      const active = j < h;
      attr(s.box, 'fill', active ? C.blue : '#EBEBF0');
      attr(s.box, 'stroke', active ? C.deep : C.grid);
      s.aTxt.style.fill = active ? '#FFFFFF' : C.faint;
      s.bit.style.fill = active ? 'rgba(255,255,255,0.86)' : C.faint;
      s.bit.textContent = active ? 'm = 1' : 'm = 0';
    });

    const hBar = (h - 1) / 5;
    const fillW = Math.max(10, hBar * 320);
    attr(gaugeFill, 'width', fillW.toFixed(1));
    attr(gaugeKnob, 'cx', (44 + hBar * 320).toFixed(1));
    gaugeVal.textContent = hBar.toFixed(2);

    const m = METRICS[h];
    if (elNorm) elNorm.textContent = hBar.toFixed(2);
    if (elSlots) elSlots.textContent = `${h} active · ${6 - h} masked`;
    if (elPsnr) elPsnr.textContent = `${m.psnr.toFixed(2)} dB`;
    if (elPsnrGain) elPsnrGain.textContent = `+${(m.psnr - m.dedPsnr).toFixed(2)} dB vs. dedicated`;
    if (elSsim) elSsim.textContent = m.ssim.toFixed(4);
    if (elSsimGain) elSsimGain.textContent = `+${(m.ssim - m.dedSsim).toFixed(4)} vs. dedicated`;
    if (elAct) elAct.textContent = `+${(m.psnr - m.noActPsnr).toFixed(2)} dB`;
  }

  applyHorizon(curH);

  const ctrl = play(root, {
    duration: 12,
    unitMs: 750,
    seamless: true,
    progress: false,
    still: 4.5,
    render(u) {
      if (!manual) {
        const autoH = (Math.floor(u / 2) % 6) + 1;
        if (autoH !== curH) applyHorizon(autoH);
      }
      attr(ditRing, 'opacity', 0.88);
      march(ditRing, u, 24);
      pCross(440, 112, 472, 219, u * 0.45, 0.95);
      pAda(440, 279, 484, 155, u * 0.42, 0.85);
      pOut(BX + BW, 188, OX - 4, 188, u * 0.5, 0.95);
    }
  });

  pills.forEach(b => b.addEventListener('click', () => {
    manual = true;
    applyHorizon(Number(b.dataset.h));
    ctrl.draw();
  }));
})();
