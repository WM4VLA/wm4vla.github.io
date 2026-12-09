// Act 03 figure: the horizon-conditioned skip-dynamics DiT block. A film strip on top shows what the
// model does in time: from the source frame o_{t-h} it predicts the frame at step t directly and
// never generates the h - 1 frames in between. Below it, the block takes the source latent and the
// noisy target, the masked committed-action prefix M_{t,h} through cross-attention, and the normalized
// horizon through the AdaLN pathways, drawn as a modulation wave whose shape follows the selected h.
// The telemetry under the figure is read from the per-horizon tables in the Design Ablations tab.
(function () {
  const { C, mix, el, attr, rich, setRich, text, sym, defs, play, mount, clamp, ease, lerp, fadeIO, passRing, march, cell, paintCell, signal } = PF;
  const root = document.getElementById('fig-horizon');
  if (!root) return;

  const DMAX = 6, W = 1120, H = 436;
  const svg = mount(root, W, H, 'Horizon-conditioned world model: a DiT block with self-attention, cross-attention and feed-forward layers. The masked committed-action prefix enters through cross-attention and the normalized horizon modulates every AdaLN layer. The block predicts the observation at step t directly from the observation at t minus h, without generating intermediate frames.');
  const D = defs(svg);
  let h = 5;

  // ---------- Film strip ----------
  const SX = k => 262 + k * 116, TILE = { w: 72, h: 46, y: 40 }, TARGET = SX(DMAX);
  const arc = el('path', { fill: 'none', stroke: C.blue, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'marker-end': D.heads.blue }, svg);
  const tiles = Array.from({ length: DMAX + 1 }, (_, k) => {
    const g = el('g', { transform: `translate(${SX(k) - TILE.w / 2} ${TILE.y})` }, svg);
    const box = el('rect', { class: 'fx', width: TILE.w, height: TILE.h, rx: 9 }, g);
    const belt = el('line', { class: 'fx', x1: 10, x2: TILE.w - 10, y1: 33, y2: 33, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, g);
    const ball = el('circle', { class: 'fx', cx: 15 + k / DMAX * (TILE.w - 30), cy: 25.5, r: 5.6 }, g);
    const ring = el('rect', { x: -3, y: -3, width: TILE.w + 6, height: TILE.h + 6, rx: 11, fill: 'none', stroke: C.ink, 'stroke-width': 1.8, opacity: 0 }, g);
    return { g, box, belt, ball, ring };
  });
  const labSrc = rich(svg, 0, TILE.y + TILE.h + 15, [sym('o', 't−h')], { class: 't-mid', size: 14 });
  rich(svg, TARGET, TILE.y + TILE.h + 15, [sym('ô', 't')], { class: 't-mid', size: 14, fill: C.blue });
  const labSkip = text(svg, 0, TILE.y + TILE.h + 15, '', { class: 't-small t-mid' });
  const labArc = text(svg, 0, 0, 'one direct prediction', { class: 't-small t-mid' });
  labArc.style.fill = C.blue;
  text(svg, 0, TILE.y + TILE.h / 2 - 9, 'Skip dynamics', { class: 't-kick' }).style.fontSize = '13.5px';
  text(svg, 0, TILE.y + TILE.h / 2 + 9, 'no intermediate frames', { class: 't-small' });

  // ---------- DiT block ----------
  const B = { x: 440, y: 146, w: 372, h: 252 }, SLAB = { x: 486, w: 306, h: 54 }, RAIL = 464, MID = 640;
  el('rect', { x: B.x, y: B.y, width: B.w, height: B.h, rx: 24, fill: C.paper, stroke: C.grid, 'stroke-width': 1.2 }, svg);
  text(svg, SLAB.x, B.y + 21, 'DiT block', { class: 't-kick' }).style.fontSize = '13.5px';
  text(svg, SLAB.x + SLAB.w, B.y + 21, 'one model, every horizon', { class: 't-small t-end' });
  const slabs = [['Self-attention', 'source and target latents'], ['Cross-attention', 'task text and action tokens'], ['Feed-forward', 'pointwise projection']].map(([name, note], i) => {
    const y = B.y + 38 + i * 68;
    const box = el('rect', { class: 'fx', x: SLAB.x, y, width: SLAB.w, height: SLAB.h, rx: 14, fill: C.lane }, svg);
    const ring = passRing(svg, D, { x: SLAB.x - 3, y: y - 3, width: SLAB.w + 6, height: SLAB.h + 6, rx: 16.5, 'stroke-width': 2 });
    const pill = el('rect', { x: SLAB.x + 10, y: y + 9, width: 58, height: 22, rx: 11, fill: C.tint, stroke: C.blueSoft, 'stroke-width': 1.1 }, svg);
    const pt = text(svg, SLAB.x + 39, y + 20, 'AdaLN', { class: 't-tag t-mid', fill: C.deep, size: 10.5 });
    const t = text(svg, SLAB.x + 80, y + 20, name, {});
    t.style.fontWeight = 600; t.style.fontSize = '13.5px';
    text(svg, SLAB.x + 80, y + 39, note, { class: 't-small' });
    if (i < 2) el('path', { d: `M${MID} ${y + SLAB.h + 2} v10 m-3.5 -4 l3.5 4 l3.5 -4`, fill: 'none', stroke: C.faint, 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    return { y, box, ring, pill, pt, port: y + 20 };
  });
  const [SA, CA, FF] = slabs;

  // Latent input from the source frame, forecast output to the target frame.
  const wIn = el('path', { fill: 'none', stroke: C.faint, 'stroke-width': 1.4, 'stroke-linejoin': 'round', 'marker-end': D.heads.gray }, svg);
  const labIn = rich(svg, MID + 10, B.y - 13, [sym('z', 'c'), ', ', sym('z', 'σ')], { size: 13.5 });
  const OUT = [[SLAB.x + SLAB.w + 1, FF.y + SLAB.h / 2], [TARGET, FF.y + SLAB.h / 2], [TARGET, TILE.y + TILE.h + 30]];
  el('path', { d: `M${OUT[0][0]} ${OUT[0][1]} H${TARGET} V${OUT[2][1]}`, fill: 'none', stroke: C.blue, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'marker-end': D.heads.blue }, svg);
  text(svg, (B.x + B.w + TARGET) / 2, OUT[0][1] - 13, 'decoded forecast', { class: 't-small t-mid' });
  rich(svg, TARGET - 6, B.y + B.h - 6, [sym('ô', 't'), ' = ', sym('W', 'ϕ'), '(', sym('o', 't−h'), ', ', sym('M', 't,h'), ', ', sym('h̄'), ', ', sym('x'), ')'], { class: 't-mid', size: 14.5 });

  // ---------- Horizon dial ----------
  const DIAL = { x0: 2, x1: 330, y: 204 };
  const dx = k => lerp(DIAL.x0 + 8, DIAL.x1 - 8, (k - 1) / (DMAX - 1));
  text(svg, 0, DIAL.y - 30, 'Normalized horizon', { class: 't-kick' }).style.fontSize = '13.5px';
  const labH = rich(svg, DIAL.x1, DIAL.y - 30, [], { class: 't-end', size: 14, fill: C.blue });
  el('line', { x1: DIAL.x0, x2: DIAL.x1, y1: DIAL.y, y2: DIAL.y, stroke: C.line, 'stroke-width': 6, 'stroke-linecap': 'round' }, svg);
  const dialFill = el('line', { x1: DIAL.x0, y1: DIAL.y, y2: DIAL.y, stroke: C.blue, 'stroke-width': 6, 'stroke-linecap': 'round' }, svg);
  const detents = Array.from({ length: DMAX }, (_, i) => {
    const hit = el('circle', { cx: dx(i + 1), cy: DIAL.y, r: 13, fill: 'transparent', style: 'cursor:pointer' }, svg);
    hit.addEventListener('click', () => select(i + 1));
    const dot = el('circle', { class: 'fx', cx: dx(i + 1), cy: DIAL.y, r: 2.2, 'pointer-events': 'none' }, svg);
    const lab = text(svg, dx(i + 1), DIAL.y + 19, String(i + 1), { class: 't-small t-mid fx' });
    lab.style.fontFamily = 'var(--font-mono)';
    return { dot, lab };
  });
  const thumb = el('circle', { cy: DIAL.y, r: 8.5, fill: '#fff', stroke: C.blue, 'stroke-width': 2.4, 'pointer-events': 'none' }, svg);

  // The modulation rail: from the dial into the block, down its left gutter, into each AdaLN.
  const wave = el('path', { fill: 'none', stroke: C.blue, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const TRUNK = [[DIAL.x1 + 10, DIAL.y], [RAIL, DIAL.y], [RAIL, FF.port]];
  const BRANCH = slabs.map(s => [[RAIL, s.port], [SLAB.x + 9, s.port]]);

  // ---------- Masked prefix slots ----------
  const SLOT = { x0: 0, w: 48, gap: 8, y: 274, h: 40 };
  const sx = j => SLOT.x0 + j * (SLOT.w + SLOT.gap);
  text(svg, SLOT.x0, SLOT.y - 22, 'Masked action prefix', { class: 't-kick' }).style.fontSize = '13.5px';
  rich(svg, DIAL.x1, SLOT.y - 22, [sym('M', 't,h'), ',  ', sym('D'), ' = 6 slots'], { class: 't-end', size: 14, fill: C.deep });
  const val = a => 0.5 + (signal(a * 0.95 + 1.2) - 0.5) * 1.3;
  const slots = Array.from({ length: DMAX }, (_, j) => {
    const c = cell(svg, sx(j), SLOT.y, SLOT.w, SLOT.h, D.noise, 8);
    attr(c.n, 'opacity', 0);
    const hollow = el('rect', { class: 'fx', x: sx(j), y: SLOT.y, width: SLOT.w, height: SLOT.h, rx: 8, fill: C.paper, stroke: C.grid, 'stroke-dasharray': '3 3' }, svg);
    const zero = el('line', { class: 'fx', x1: sx(j) + 9, x2: sx(j) + SLOT.w - 9, y1: SLOT.y + SLOT.h / 2, y2: SLOT.y + SLOT.h / 2, stroke: C.grid, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, svg);
    const chip = el('rect', { class: 'fx', x: sx(j) + 9, y: SLOT.y + SLOT.h + 7, width: SLOT.w - 18, height: 18, rx: 6 }, svg);
    const bit = text(svg, sx(j) + SLOT.w / 2, SLOT.y + SLOT.h + 16.5, '0', { class: 't-mid fx' });
    bit.style.fontFamily = 'var(--font-mono)'; bit.style.fontSize = '11.5px'; bit.style.fontWeight = 600;
    return { c, hollow, zero, chip, bit };
  });
  const labValid = text(svg, SLOT.x0, SLOT.y + SLOT.h + 46, '', { class: 't-small' });
  const TOK = [[DIAL.x1 + 6, SLOT.y + SLOT.h / 2], [SLAB.x - 1, SLOT.y + SLOT.h / 2]];
  // A white halo lets the token wire cross the modulation rail cleanly.
  el('line', { x1: RAIL - 7, x2: RAIL + 7, y1: TOK[0][1], y2: TOK[0][1], stroke: C.paper, 'stroke-width': 9 }, svg);
  el('path', { d: `M${TOK[0][0]} ${TOK[0][1]} H${TOK[1][0]}`, fill: 'none', stroke: C.deep, 'stroke-width': 1.5, 'marker-end': D.heads.deep }, svg);
  rich(svg, (TOK[0][0] + B.x) / 2 + 2, TOK[0][1] - 13, [sym('C', 't,h')], { class: 't-mid', size: 14, fill: C.deep });

  // Particles along a polyline.
  function stream(n, color, r = 2.2) {
    const dots = Array.from({ length: n }, () => el('circle', { r, fill: color, opacity: 0 }, svg));
    return (pts, phase, op) => {
      const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      const total = seg.reduce((a, b) => a + b, 0) || 1;
      dots.forEach((dot, q) => {
        const f = (((phase + q / n) % 1) + 1) % 1;
        let s = f * total, i = 0;
        while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
        const w = seg[i] ? s / seg[i] : 0;
        attr(dot, 'cx', lerp(pts[i][0], pts[i + 1][0], w).toFixed(1));
        attr(dot, 'cy', lerp(pts[i][1], pts[i + 1][1], w).toFixed(1));
        attr(dot, 'opacity', (op * Math.min(1, f / 0.12, (1 - f) / 0.12)).toFixed(2));
      });
    };
  }
  const sIn = stream(3, C.ink2), sTok = stream(3, C.deep), sOut = stream(3, C.blue);
  const packet = el('rect', { x: MID - 15, width: 30, height: 8, rx: 4, fill: C.blue, opacity: 0 }, svg);

  // ---------- Telemetry, read from the ablation tables ----------
  const readTable = id => {
    const out = {};
    document.querySelectorAll(`#${id} tbody tr[data-h]`).forEach(tr => {
      out[tr.dataset.h] = [...tr.cells].slice(1).map(td => td.textContent.trim());
    });
    return out;
  };
  const multi = readTable('tbl-multi'), action = readTable('tbl-action');
  const box = root.querySelector('.telemetry');
  const haveData = box && Object.keys(multi).length === DMAX && Object.keys(action).length === DMAX;
  const T = {};
  if (haveData) {
    const hs = Array.from({ length: DMAX }, (_, i) => String(i + 1));
    const bars = (fn, base) => `<div class="tm-bars" aria-hidden="true">${hs.map(k => { const [v, b] = fn(k); return `<i data-h="${k}" style="--v:${(v * 100).toFixed(1)}%;--b:${base ? (b * 100).toFixed(1) : 0}%"></i>`; }).join('')}</div>`;
    const scale = (v, lo, hi) => clamp((v - lo) / (hi - lo), 0.06, 1);
    box.innerHTML = `
      <div class="tm is-accent"><p class="tm-label">Normalized horizon <span class="m">h̄</span></p><p class="tm-val" data-k="hbar"></p><p class="tm-sub" data-k="slots"></p>${bars(k => [0.14 + 0.86 * (k - 1) / (DMAX - 1), 0])}</div>
      <div class="tm"><p class="tm-label">PSNR, multi-horizon</p><p class="tm-val" data-k="psnr"></p><p class="tm-sub" data-k="psnrSub"></p>${bars(k => { const m = scale(Number(multi[k][0]), 31, 38.6); return [m, scale(Number(multi[k][1]), 31, 38.6) / m]; }, true)}</div>
      <div class="tm"><p class="tm-label">SSIM, multi-horizon</p><p class="tm-val" data-k="ssim"></p><p class="tm-sub" data-k="ssimSub"></p>${bars(k => { const m = scale(Number(multi[k][2]), 0.962, 0.984); return [m, scale(Number(multi[k][3]), 0.962, 0.984) / m]; }, true)}</div>
      <div class="tm"><p class="tm-label">PSNR without action tokens</p><p class="tm-val" data-k="noact"></p><p class="tm-sub" data-k="noactSub"></p>${bars(k => [scale(Number(action[k][1]), 22, 38.6), 0])}</div>`;
    box.querySelectorAll('[data-k]').forEach(n => { T[n.dataset.k] = n; });
    T.bars = [...box.querySelectorAll('.tm-bars i')];
  } else if (box) box.hidden = true;

  // ---------- Everything that depends on the selected horizon ----------
  const pills = [...root.querySelectorAll('.horizon-pills button')];
  let srcX = 0, IN = [], hbar = 0;
  function layout() {
    const src = DMAX - h;
    hbar = (h - 1) / (DMAX - 1);
    srcX = SX(src);
    tiles.forEach((t, k) => {
      const role = k < src ? 'off' : k === src ? 'src' : k === DMAX ? 'tgt' : 'skip';
      attr(t.g, 'opacity', role === 'off' ? 0 : 1);
      attr(t.box, 'fill', role === 'tgt' ? C.tint : role === 'skip' ? 'none' : C.paper);
      attr(t.box, 'stroke', role === 'tgt' ? C.blue : C.grid);
      attr(t.box, 'stroke-width', role === 'tgt' ? 1.6 : 1.1);
      attr(t.box, 'stroke-dasharray', role === 'skip' ? '4 4' : 'none');
      attr(t.belt, 'stroke', role === 'tgt' ? C.blueSoft : C.grid);
      attr(t.belt, 'opacity', role === 'skip' ? 0.5 : 1);
      attr(t.ball, 'fill', role === 'tgt' ? 'rgba(0,113,227,0.18)' : role === 'skip' ? 'none' : C.faint);
      attr(t.ball, 'stroke', role === 'tgt' ? C.blue : role === 'skip' ? C.grid : 'none');
      attr(t.ball, 'stroke-width', 1.4);
      attr(t.ball, 'stroke-dasharray', role === 'skip' ? '2 2.4' : 'none');
    });
    attr(labSrc, 'x', srcX);
    const mid = (srcX + TARGET) / 2;
    attr(labSkip, 'x', mid);
    labSkip.textContent = h === 1 ? '' : h === 2 ? '1 skipped' : `${h - 1} frames never generated`;
    const rise = 22 + 2 * h;
    attr(arc, 'd', `M${srcX} ${TILE.y - 6} C${srcX + 30} ${TILE.y - rise} ${TARGET - 30} ${TILE.y - rise} ${TARGET - 2} ${TILE.y - 7}`);
    arc.__len = arc.getTotalLength ? arc.getTotalLength() : 400;
    attr(arc, 'stroke-dasharray', `${arc.__len.toFixed(1)} ${arc.__len.toFixed(1)}`);
    attr(labArc, 'x', mid); attr(labArc, 'y', TILE.y - rise * 0.75 - 9);
    const inY = TILE.y + TILE.h + 28;
    IN = [[srcX, inY], [srcX, B.y - 26], [MID, B.y - 26], [MID, SA.y - 2]];
    attr(wIn, 'd', `M${srcX} ${inY} V${B.y - 26} H${MID} V${SA.y - 4}`);
    // Dial
    attr(dialFill, 'x2', dx(h)); attr(thumb, 'cx', dx(h));
    setRich(labH, [sym('h̄'), ` = (${h} − 1)/5 = ${hbar.toFixed(2)}`]);
    detents.forEach((d, i) => {
      attr(d.dot, 'fill', i + 1 <= h ? '#fff' : C.faint);
      d.lab.style.fill = i + 1 === h ? C.blue : C.faint;
      d.lab.style.fontWeight = i + 1 === h ? 700 : 400;
    });
    // Slots: valid actions carry indicator 1, padded slots carry 0.
    slots.forEach((s, j) => {
      const valid = j < h;
      paintCell(s.c, 0, { exec: true, op: valid ? 1 : 0, a: j + 0.5, val, half: 0.5 });
      attr(s.hollow, 'opacity', valid ? 0 : 1);
      attr(s.zero, 'opacity', valid ? 0 : 1);
      attr(s.chip, 'fill', valid ? C.exec : C.paper);
      attr(s.chip, 'stroke', valid ? 'none' : C.grid);
      s.bit.textContent = valid ? '1' : '0';
      s.bit.style.fill = valid ? '#fff' : C.faint;
    });
    labValid.textContent = h === DMAX ? `${h} committed actions, no padding` : `${h} committed action${h > 1 ? 's' : ''}, ${DMAX - h} zero-padded with mask 0`;
    pills.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.h) === h)));

    if (haveData) {
      const m = multi[h], a = action[h], f2 = v => Number(v).toFixed(2);
      const dP = Number(m[0]) - Number(m[1]), dS = Number(m[2]) - Number(m[3]), dA = Number(a[0]) - Number(a[1]);
      T.hbar.textContent = hbar.toFixed(2);
      T.slots.innerHTML = `<b>${h}</b> valid · ${DMAX - h} masked of ${DMAX} slots`;
      T.psnr.innerHTML = `${f2(m[0])}<small>dB</small>`;
      T.psnrSub.innerHTML = `<b>+${dP.toFixed(2)} dB</b> vs horizon-specific ${f2(m[1])}`;
      T.ssim.textContent = m[2];
      T.ssimSub.innerHTML = `<b>+${dS.toFixed(4)}</b> vs horizon-specific ${m[3]}`;
      T.noact.innerHTML = `${f2(a[1])}<small>dB</small>`;
      T.noactSub.innerHTML = `<b>−${dA.toFixed(2)} dB</b> · SSIM ${a[3]}`;
      T.bars.forEach(i => i.classList.toggle('on', Number(i.dataset.h) === h));
    }
  }
  let lastT = 0;
  function select(next) {
    if (next === h) return;
    h = next;
    layout();
    render(lastT);
  }
  pills.forEach(b => b.addEventListener('click', () => select(Number(b.dataset.h))));

  // A sine carried along a polyline: the AdaLN modulation. Longer horizons modulate harder.
  function wavePath(pts, phase, amp, lambda) {
    let d = '', run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], len = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len, n = Math.max(2, Math.round(len / 3));
      for (let q = i ? 1 : 0; q <= n; q++) {
        const s = q / n * len, edge = Math.min(1, s / 8, (len - s) / 8);
        const o = amp * edge * Math.sin((run + s) / lambda * Math.PI * 2 - phase);
        d += `${d ? 'L' : 'M'}${(x1 + ux * s - uy * o).toFixed(1)} ${(y1 + uy * s + ux * o).toFixed(1)}`;
      }
      run += len;
    }
    return d;
  }

  const SPAN = 9;
  function render(t) {
    lastT = t;
    // Source frame, latent in
    attr(tiles[DMAX - h].ring, 'opacity', fadeIO(t, 0.1, 2.4, 0.3).toFixed(2));
    tiles.forEach((tl, k) => { if (k !== DMAX - h) attr(tl.ring, 'opacity', 0); });
    sIn(IN, t * 0.9, fadeIO(t, 0.3, 2.2, 0.3));
    sTok(TOK, t * 1.1, fadeIO(t, 1.2, 4.6, 0.3));

    // Modulation wave: always running, stronger and tighter at longer horizons.
    const amp = 1.5 + 2.3 * hbar, lambda = 30 - 13 * hbar, phase = t * (2.2 + 1.6 * hbar);
    attr(wave, 'd', wavePath(TRUNK, phase, amp, lambda) + BRANCH.map((b, i) => wavePath(b, phase - (slabs[i].port - DIAL.y) / lambda * Math.PI * 2, amp * 0.8, lambda)).join(''));
    slabs.forEach((s, i) => {
      const beat = 0.5 + 0.5 * Math.sin(phase - (s.port - DIAL.y) / lambda * Math.PI * 2 - 1.2);
      attr(s.pill, 'fill', mix(C.tint, C.blueSoft, 0.15 + (0.35 + 0.5 * hbar) * beat));
    });

    // The latent passes through the three layers in turn.
    const win = [[1.7, 3.1], [3.1, 4.7], [4.7, 5.9]];
    slabs.forEach((s, i) => {
      const on = fadeIO(t, win[i][0], win[i][1], 0.2);
      attr(s.ring, 'opacity', on.toFixed(2));
      march(s.ring, t, 30);
      attr(s.box, 'fill', mix(C.lane, C.tint, on));
    });
    const py = t < 1.7 ? lerp(B.y - 4, SA.y - 9, ease((t - 1.1) / 0.6))
      : lerp(SA.y - 9, FF.y + SLAB.h + 1, clamp((t - 1.7) / 4.2));
    attr(packet, 'y', py.toFixed(1));
    attr(packet, 'opacity', (fadeIO(t, 1.1, 5.9, 0.2) * 0.9).toFixed(2));

    // Forecast out, and the direct jump on the film strip.
    sOut(OUT, (t - 5.7) * 0.8, fadeIO(t, 5.7, 7.3, 0.25));
    const drawn = ease((t - 5.9) / 1.3);
    attr(arc, 'stroke-dashoffset', (arc.__len * (1 - drawn)).toFixed(1));
    attr(arc, 'opacity', drawn > 0.02 ? 1 : 0);
    attr(labArc, 'opacity', ease((t - 6.6) / 0.5).toFixed(2));
    const lit = ease((t - 6.9) / 0.5);
    attr(tiles[DMAX].ball, 'fill', mix('#E3EFFC', C.blue, lit * 0.85));
    attr(tiles[DMAX].ring, 'stroke', C.blue);
    attr(tiles[DMAX].ring, 'opacity', (fadeIO(t, 6.9, 8.6, 0.3) * 0.9).toFixed(2));
  }

  layout();
  play(root, { duration: SPAN, unitMs: 800, holdMs: 1200, still: 8, render });
})();
