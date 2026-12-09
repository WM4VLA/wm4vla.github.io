// Chapter 3. Hot-swappable modular dock bays over the Universal RGB Optical Bus.
// Axis 1 magnetically swaps Cosmos -> DreamDojo under a fixed π0.5 VLA.
// Axis 2 magnetically swaps π0.5 -> GR00T-N1.6 under a fixed Cosmos world model.
(function () {
  const { $, $$, el, rows, onVisible, pin, reduced, easeOutExpo, smoothstep, tween, enhanceSeg } = window.WM;
  const root = $('#mod');
  if (!root) return;
  const AX = {
    wm: {
      wm: {
        swap: true, status: 'Swapped', from: 'Cosmos-Predict2.5-2B', name: 'DreamDojo',
        sub: 'Initialized from Cosmos-Predict2.5 and pretrained on human interaction videos with latent-action conditioning',
        spec: 'RGB-in → RGB-out',
      },
      vla: {
        swap: false, status: 'Fixed', name: 'π<sub>0.5</sub>',
        sub: 'Same Meta-World post-training and forecast-then-act deployment',
        spec: 'Forecast-then-act',
      },
    },
    vla: {
      wm: {
        swap: false, status: 'Fixed', name: 'Cosmos-Predict2.5-2B',
        sub: 'Same horizon-conditioned world model and scheduler',
        spec: 'RGB-in → RGB-out',
      },
      vla: {
        swap: true, status: 'Swapped', from: 'π<sub>0.5</sub>', name: 'GR00T-N1.6',
        sub: 'Vision-language backbone with a diffusion-transformer action head',
        spec: 'Forecast-then-act',
      },
    },
  };

  const segEl = $('.mod-bar .seg', root);
  const axisBtns = $$('.mod-bar [data-axis]', root);
  const seg = enhanceSeg(segEl, () => axisBtns.find((b) => b.getAttribute('aria-pressed') === 'true'));

  const dockWm = $('#dockWm', root), dockVla = $('#dockVla', root);
  const nodeWm = $('#modWm', root), nodeVla = $('#modVla', root);
  const busEl = $('#modBus', root), busCanvas = $('#modBusCanvas', root);
  const ctx = busCanvas && busCanvas.getContext ? busCanvas.getContext('2d') : null;

  // Build Axis 2 delay cards with visual horizontal comparison bars from Table 6.
  const grid = $('#modGrid'), gr = rows('tab-gr00t');
  const BAR_MAX = 54;
  for (let d = 1; d <= 4; d++) {
    const g = gr.filter((r) => r.g === d), by = {};
    g.forEach((r) => { by[r.name] = r; });
    const me = by['WM4VLA+'];
    if (!me) continue;
    const macro = (r) => r.num[4], rank = 1 + g.filter((r) => macro(r) > macro(me)).length;
    const rowsData = [
      { k: 'WM4VLA+', v: macro(me), t: me.text[4], cls: 'top' },
      { k: 'WM4VLA', v: macro(by['WM4VLA']), t: by['WM4VLA'].text[4], cls: 'mid' },
      { k: 'VLASH', v: macro(by['VLASH']), t: by['VLASH'].text[4], cls: 'base' },
      { k: 'RTC', v: macro(by['RTC']), t: by['RTC'].text[4], cls: 'base' },
    ];
    const col = el('div', { class: 'dg-col', style: `--i:${d - 1}` });
    col.innerHTML =
      `<div class="dg-top"><h5>d = ${d}</h5><span class="rank">#${rank}</span></div>` +
      `<b class="num">${me.text[4]}<small>%</small></b>` +
      `<div class="dg-bars">` +
      rowsData.map((r) =>
        `<div class="dg-b ${r.cls}"><span>${r.k}</span><b>${r.t}</b><i><em style="--w:${(r.v / BAR_MAX * 100).toFixed(1)}%"></em></i></div>`
      ).join('') +
      `</div>` +
      `<div class="dg-gains"><span>vs VLASH <b>+${(macro(me) - macro(by['VLASH'])).toFixed(2)}</b></span><span>vs RTC <b>+${(macro(me) - macro(by['RTC'])).toFixed(2)}</b></span></div>`;
    grid.appendChild(col);
  }

  // Live 3-Channel Universal RGB Optical Bus Canvas (horizontal on desktop, vertical on narrow mobile).
  let bW = 0, bH = 0, dpr = 1, visible = false, raf = 0, last = 0, clock = 0.2, waveT = 1.0;

  function resizeBus() {
    if (!busEl || !busCanvas || !ctx) return;
    bW = busEl.clientWidth; bH = busEl.clientHeight;
    if (!bW || !bH) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    busCanvas.width = Math.round(bW * dpr);
    busCanvas.height = Math.round(bH * dpr);
    drawBus();
  }

  function cubicPt(x0, y0, cx1, cy1, cx2, cy2, x1, y1, t) {
    const u = 1 - t;
    return [
      u * u * u * x0 + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * x1,
      u * u * u * y0 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y1,
    ];
  }

  function drawBus() {
    if (!ctx || !bW || !bH) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bW, bH);

    const vertical = innerWidth <= 760;
    const CH = [
      { off: -16, stroke: 'rgba(232, 93, 107, 0.30)', glow: 'rgba(232, 93, 107, 0.88)' }, // R
      { off: 0, stroke: 'rgba(36, 168, 107, 0.30)', glow: 'rgba(36, 168, 107, 0.85)' },   // G
      { off: 16, stroke: 'rgba(0, 113, 227, 0.36)', glow: 'rgba(0, 113, 227, 0.96)' },    // B
    ];

    const mx = bW * 0.5, my = bH * 0.5;

    // 1. Draw the 3 R/G/B waveguides converging gracefully into the center RGB prism & fanning out.
    CH.forEach((ch) => {
      ctx.beginPath();
      if (!vertical) {
        const yEdge = my + ch.off;
        ctx.moveTo(0, yEdge);
        ctx.bezierCurveTo(bW * 0.25, yEdge, bW * 0.32, my + ch.off * 0.25, mx, my + ch.off * 0.2);
        ctx.bezierCurveTo(bW * 0.68, my + ch.off * 0.25, bW * 0.75, yEdge, bW - 7, yEdge);
      } else {
        const xEdge = mx + ch.off;
        ctx.moveTo(xEdge, 0);
        ctx.bezierCurveTo(xEdge, bH * 0.25, mx + ch.off * 0.25, bH * 0.32, mx + ch.off * 0.2, my);
        ctx.bezierCurveTo(mx + ch.off * 0.25, bH * 0.68, xEdge, bH * 0.75, xEdge, bH - 7);
      }
      ctx.strokeStyle = ch.stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // Endpoint port arrows into the VLA bay.
    ctx.fillStyle = '#0071E3';
    if (!vertical) {
      ctx.beginPath();
      ctx.moveTo(bW - 1, my); ctx.lineTo(bW - 9, my - 5); ctx.lineTo(bW - 9, my + 5); ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(mx, bH - 1); ctx.lineTo(mx - 5, bH - 9); ctx.lineTo(mx + 5, bH - 9); ctx.closePath();
      ctx.fill();
    }

    if (reduced) return;

    // 2. Streaming R/G/B optical micro-packets along the 3 waveguides.
    const posOnChannel = (off, u) => {
      if (!vertical) {
        const yEdge = my + off;
        if (u < 0.5) return cubicPt(0, yEdge, bW * 0.25, yEdge, bW * 0.32, my + off * 0.25, mx, my + off * 0.2, u * 2);
        return cubicPt(mx, my + off * 0.2, bW * 0.68, my + off * 0.25, bW * 0.75, yEdge, bW - 7, yEdge, (u - 0.5) * 2);
      }
      const xEdge = mx + off;
      if (u < 0.5) return cubicPt(xEdge, 0, xEdge, bH * 0.25, mx + off * 0.25, bH * 0.32, mx + off * 0.2, my, u * 2);
      return cubicPt(mx + off * 0.2, my, mx + off * 0.25, bH * 0.68, xEdge, bH * 0.75, xEdge, bH - 7, (u - 0.5) * 2);
    };

    for (let pkt = 0; pkt < 2; pkt++) {
      const baseU = (clock * 0.42 + pkt * 0.5) % 1;
      const fade = Math.min(1, baseU / 0.1, (1 - baseU) / 0.1);
      CH.forEach((ch, ci) => {
        const u = (baseU + (ci - 1) * 0.015 + 1) % 1;
        const [px, py] = posOnChannel(ch.off, u);
        const g = ctx.createRadialGradient(px, py, 0, px, py, 8);
        g.addColorStop(0, `rgba(255,255,255,${(0.95 * fade).toFixed(3)})`);
        g.addColorStop(0.35, ch.glow.replace(/[\d.]+\)$/, `${(0.72 * fade).toFixed(3)})`));
        g.addColorStop(1, 'rgba(0,113,227,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
      });

      // Miniature tilted crystal frame plane gliding over the center channel.
      const [fx, fy] = posOnChannel(0, baseU);
      ctx.save();
      ctx.globalAlpha = fade * 0.85;
      ctx.translate(fx, fy);
      ctx.transform(1, -0.18, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(240, 247, 253, 0.9)';
      ctx.strokeStyle = '#0071E3';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-5, -6.5, 10, 13, 2.5) : ctx.rect(-5, -6.5, 10, 13);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 3. Handshake Horizon Blue sync pulse when swapping either half!
    if (waveT < 1) {
      const u = smoothstep(waveT);
      const alpha = Math.sin(u * Math.PI) * 0.65;
      const [wx, wy] = posOnChannel(0, u);
      const wg = ctx.createRadialGradient(wx, wy, 0, wx, wy, 26);
      wg.addColorStop(0, `rgba(0, 113, 227, ${alpha.toFixed(3)})`);
      wg.addColorStop(1, 'rgba(0, 113, 227, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(wx, wy, 26, 0, Math.PI * 2); ctx.fill();

      // Concentric prism focus ring.
      ctx.strokeStyle = `rgba(0, 113, 227, ${(alpha * 0.8).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(mx, my, 24 + 26 * u, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function loop(now) {
    const dt = last ? Math.min(now - last, 64) / 1000 : 0.016;
    last = now;
    if (!document.hidden) {
      clock += dt;
      if (waveT < 1) waveT = Math.min(1, waveT + dt * 1.25);
      drawBus();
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
  const qResize = () => { if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; resizeBus(); }); };
  if (typeof ResizeObserver === 'function' && busEl) new ResizeObserver(qResize).observe(busEl);
  else addEventListener('resize', qResize, { passive: true });

  const db = $('.db', root);
  $$('.db-row', root).forEach((r, i) => r.style.setProperty('--i', i));
  let cancelCount = null;

  function animateWmPanel() {
    if (!db) return;
    db.classList.remove('in');
    if (reduced) { db.classList.add('in'); return; }
    void db.offsetWidth;
    requestAnimationFrame(() => db.classList.add('in'));
    const dstEl = $('[data-src="tab-dreamdojo@1|Avg.|DreamDojo@4"]', root);
    const srcEl = $('[data-src="tab-dreamdojo@1|Avg.|Cosmos@4"]', root);
    if (dstEl && srcEl) {
      const a = parseFloat(srcEl.textContent), b = parseFloat(dstEl.textContent);
      const raw = dstEl.textContent.trim();
      if (Number.isFinite(a) && Number.isFinite(b)) {
        if (cancelCount) cancelCount();
        cancelCount = tween(880, (u) => {
          dstEl.textContent = (a + (b - a) * easeOutExpo(u)).toFixed(2);
        }, () => { cancelCount = null; dstEl.textContent = raw; });
      }
    }
  }

  function fillBay(dock, statusEl, node, c, animate) {
    const wasSwap = node.classList.contains('swap');
    dock.classList.toggle('is-active', c.swap);
    node.classList.toggle('swap', c.swap);
    statusEl.innerHTML = `<i></i>${c.status}`;
    const from = $('.node-from', node);
    from.hidden = !c.from; from.innerHTML = c.from || '';
    $('.node-name', node).innerHTML = c.name;
    $('.node-sub', node).textContent = c.sub;
    $('.node-spec', node).textContent = c.spec;
    if (animate && !reduced && c.swap && !wasSwap) {
      node.classList.remove('dock-snap');
      dock.classList.remove('dock-ring');
      void node.offsetWidth;
      node.classList.add('dock-snap');
      dock.classList.add('dock-ring');
    }
  }

  function set(axis, animate) {
    root.dataset.axis = axis;
    axisBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.axis === axis)));
    seg.sync(!animate);
    fillBay(dockWm, $('#statusWm', root), nodeWm, AX[axis].wm, animate);
    fillBay(dockVla, $('#statusVla', root), nodeVla, AX[axis].vla, animate);
    if (animate && !reduced) waveT = 0;

    $$('.mod-out', root).forEach((p) => {
      const show = p.dataset.panel === axis;
      p.hidden = !show;
      p.classList.remove('panel-enter');
      if (show && animate && !reduced) {
        void p.offsetWidth;
        p.classList.add('panel-enter');
      }
    });
    if (axis === 'wm' && animate) animateWmPanel();
    if (axis === 'vla') {
      grid.classList.remove('in');
      if (reduced || !animate) grid.classList.add('in');
      else { void grid.offsetWidth; requestAnimationFrame(() => grid.classList.add('in')); }
    }
  }

  axisBtns.forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.axis === root.dataset.axis) return;
    set(b.dataset.axis, true);
  }));
  const bindDock = (elDock, axis) => {
    if (!elDock) return;
    elDock.addEventListener('click', () => { if (root.dataset.axis !== axis) set(axis, true); });
    elDock.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && root.dataset.axis !== axis) { e.preventDefault(); set(axis, true); }
    });
  };
  bindDock(dockWm, 'wm');
  bindDock(dockVla, 'vla');

  const startAxis = pin('mod') === 'vla' ? 'vla' : 'wm';
  resizeBus();
  set(startAxis, false);
  if (reduced) {
    if (db) db.classList.add('in');
    grid.classList.add('in');
  } else {
    onVisible(root, () => {
      if (root.dataset.axis === 'wm') animateWmPanel();
      else grid.classList.add('in');
    });
  }
})();
