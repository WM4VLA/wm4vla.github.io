// Page choreography: Hero scroll depth parallax, top reading progress hairline, floating navbar
// with sliding spring indicator pill, inter-chapter optical seams & flowing part connectors,
// universal sliding segmented thumbs, staggered scroll reveals with tabular-nums count-up,
// pointer-following studio sheen, spring-animated tabs/details, and BibTeX copy confirmation.
(function () {
  const { $, $$, row, reduced, clamp, easeOutExpo, tween, enhanceSeg } = window.WM;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const compact = matchMedia('(max-width: 880px)');

  /* ---------- 1. Floating top navigation + sliding spring indicator + Hero depth parallax ---------- */
  const nav = $('#topnav');
  const toggle = $('#navToggle');
  const navLinksBox = $('#navLinks');
  const links = $$('#navLinks a');
  const hero = $('#top');
  const heroMedia = hero ? $('.hero-media', hero) : null;
  const heroHead = hero ? $('.hero-head', hero) : null;
  const progressWrap = $('#scrollProgress');
  const progressFill = progressWrap ? $('span', progressWrap) : null;

  // Inject sliding active pill inside desktop floating navbar.
  const navIndicator = document.createElement('span');
  navIndicator.className = 'nav-indicator';
  navIndicator.setAttribute('aria-hidden', 'true');
  if (navLinksBox) {
    navLinksBox.prepend(navIndicator);
    navLinksBox.classList.add('has-indicator');
  }
  let navIndicatorReady = false;
  let currentLink = null;

  function moveNavIndicator(a, instant) {
    if (!a || compact.matches || !nav.classList.contains('scrolled')) {
      navIndicator.style.opacity = '0';
      return;
    }
    const x = a.offsetLeft, y = a.offsetTop, w = a.offsetWidth, h = a.offsetHeight;
    if (instant || !navIndicatorReady || reduced) {
      navIndicator.style.transition = 'none';
      navIndicator.style.width = `${w}px`;
      navIndicator.style.height = `${h}px`;
      navIndicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      navIndicator.style.opacity = '1';
      void navIndicator.offsetWidth;
      navIndicator.style.transition = '';
      navIndicatorReady = true;
    } else {
      navIndicator.style.width = `${w}px`;
      navIndicator.style.height = `${h}px`;
      navIndicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      navIndicator.style.opacity = '1';
    }
  }

  let heroH = hero ? hero.offsetHeight : 0;
  let docSpan = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  let heroTouched = false;
  let scrollQueued = false;

  // Scroll-linked subtle vertical drift on section headers and thesis for fluid part-to-part flow.
  const flowHeads = $$('main .sec > .wrap > .head');
  const thesisSec = $('#thesis');

  function measurePage() {
    heroH = hero ? hero.offsetHeight : 0;
    docSpan = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    if (currentLink) moveNavIndicator(currentLink, true);
    paintScroll();
  }

  function paintScroll() {
    scrollQueued = false;
    const y = scrollY;
    const pastHero = y > Math.max(120, heroH - 96);
    const wasScrolled = nav.classList.contains('scrolled');
    nav.classList.toggle('scrolled', pastHero);
    if (pastHero !== wasScrolled && currentLink) moveNavIndicator(currentLink, !pastHero);

    if (progressWrap && progressFill) {
      progressWrap.classList.toggle('is-on', pastHero);
      progressFill.style.transform = `scaleX(${clamp(y / docSpan).toFixed(4)})`;
    }

    // OneFlow-caliber Hero depth parallax while descending seamlessly into the Thesis band.
    if (!reduced && heroMedia && heroHead && heroH > 0) {
      if (y <= heroH + 160) {
        const f = clamp(y / heroH);
        heroMedia.style.setProperty('--hero-y', `${(f * 84).toFixed(1)}px`);
        heroHead.style.transform = `translate3d(0, ${(-f * 46).toFixed(1)}px, 0)`;
        heroHead.style.opacity = (1 - f * 0.82).toFixed(3);
        heroTouched = true;
      } else if (heroTouched) {
        heroMedia.style.setProperty('--hero-y', '84px');
        heroHead.style.transform = 'translate3d(0, -46px, 0)';
        heroHead.style.opacity = '0.18';
        heroTouched = false;
      }
    }

    // Subtle scroll-linked luminance shift on Thesis headline as it rises into reading focus.
    if (!reduced && thesisSec) {
      const r = thesisSec.getBoundingClientRect();
      const vh = innerHeight;
      if (r.top < vh && r.bottom > 0) {
        const focus = clamp((vh * 0.86 - r.top) / (vh * 0.56));
        thesisSec.style.setProperty('--th-focus', focus.toFixed(3));
      }
    }

    // Subtle scroll-linked vertical momentum drift on chapter headers (independent CSS translate property).
    if (!reduced && innerWidth > 880) {
      const vh = innerHeight;
      for (let i = 0; i < flowHeads.length; i++) {
        const el = flowHeads[i];
        const r = el.getBoundingClientRect();
        if (r.top < vh + 100 && r.bottom > -100) {
          const center = (r.top + r.height * 0.5 - vh * 0.5) / vh;
          el.style.setProperty('--drift', `${(clamp(center, -1, 1) * 14).toFixed(1)}px`);
        }
      }
    }
  }

  addEventListener('scroll', () => {
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(paintScroll); }
  }, { passive: true });

  let measureRaf = 0;
  const queueMeasure = () => {
    if (measureRaf) return;
    measureRaf = requestAnimationFrame(() => { measureRaf = 0; measurePage(); });
  };
  addEventListener('resize', queueMeasure, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(queueMeasure).observe(document.documentElement);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueMeasure);
  paintScroll();

  /* ---------- 2. Section spy driving the sliding nav pill ---------- */
  const targets = links.map((a) => ({ a, s: $(a.getAttribute('href')) })).filter((t) => t.s);
  const hit = new Set();
  function markActive() {
    const t = targets.find((x) => hit.has(x.s));
    const a = t ? t.a : null;
    if (a === currentLink) return;
    links.forEach((l) => {
      const on = l === a;
      l.classList.toggle('on', on);
      if (on) l.setAttribute('aria-current', 'true');
      else l.removeAttribute('aria-current');
    });
    currentLink = a;
    moveNavIndicator(a, false);
  }
  if (typeof IntersectionObserver === 'function') {
    const spy = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) hit.add(e.target); else hit.delete(e.target); });
      markActive();
    }, { rootMargin: '-34% 0px -56% 0px' });
    targets.forEach((t) => spy.observe(t.s));
  }

  /* ---------- 3. Mobile drawer ---------- */
  function setMenu(open) {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close the section menu' : 'Open the section menu');
  }
  toggle.addEventListener('click', (e) => { e.stopPropagation(); setMenu(!nav.classList.contains('open')); });
  links.forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('click', (e) => { if (nav.classList.contains('open') && !e.target.closest('.topnav')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); } });
  if (compact.addEventListener) compact.addEventListener('change', () => { if (!compact.matches) setMenu(false); if (currentLink) moveNavIndicator(currentLink, true); });
  $$('a[aria-disabled="true"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

  /* ---------- 4. Table-bound values ---------- */
  $$('[data-src]').forEach((n) => {
    const [id, key, i] = n.dataset.src.split('@'), r = row(id, key);
    if (r && r.text[+i] != null) n.textContent = r.text[+i];
  });

  /* ---------- 5. Count-up animation for Thesis anchors, Isolation scale, Real-World stats & Foresight strip ---------- */
  function animateNumericText(el, dur = 980, delay = 0) {
    if (reduced || !el || el.dataset.counted) return;
    el.dataset.counted = '1';
    const firstNode = el.firstChild;
    if (!firstNode || firstNode.nodeType !== 3) return;
    const raw = firstNode.textContent.trim();
    const target = parseFloat(raw);
    if (!Number.isFinite(target)) return;
    const decimals = (raw.split('.')[1] || '').length;
    const startVal = target * 0.18;
    const run = () => tween(dur, (u) => {
      const val = startVal + (target - startVal) * easeOutExpo(u);
      firstNode.textContent = val.toFixed(decimals);
    }, () => { firstNode.textContent = raw; });
    if (delay > 0) setTimeout(run, delay); else run();
  }

  function animateIsoRow(rowEl) {
    if (reduced || rowEl.dataset.isoRan) return;
    rowEl.dataset.isoRan = '1';
    const fcDd = $('.iso-vals .f dd', rowEl);
    if (!fcDd || !fcDd.firstChild) return;
    const stale = parseFloat(rowEl.style.getPropertyValue('--stale')) || 0;
    const fc = parseFloat(rowEl.style.getPropertyValue('--fc')) || 0;
    const raw = fcDd.firstChild.textContent.trim();
    const decimals = (raw.split('.')[1] || '').length;
    setTimeout(() => {
      tween(1380, (u) => {
        const v = stale + (fc - stale) * easeOutExpo(u);
        fcDd.firstChild.textContent = v.toFixed(decimals);
      }, () => { fcDd.firstChild.textContent = raw; });
    }, 260);
  }

  /* ---------- 6. Staggered Scroll Reveals + Inter-Chapter Seams + Flowing Part Threads ---------- */
  const revealNodes = $$('.rv, .iso-row, .rw-stats, .fs, main > .sec, .part');
  if (typeof IntersectionObserver === 'function' && !reduced) {
    const rv = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        const target = e.target;
        target.classList.add('in');
        if (target.classList.contains('anchors')) {
          $$('dt.num', target).forEach((dt, idx) => animateNumericText(dt, 1020, idx * 95));
        }
        if (target.classList.contains('iso-row')) animateIsoRow(target);
        if (target.classList.contains('rw-stats')) {
          $$('dd', target).forEach((dd, idx) => animateNumericText(dd, 960, idx * 110));
        }
        if (target.classList.contains('fs')) {
          $$('ol li b', target).forEach((b, idx) => animateNumericText(b, 940, idx * 85));
        }
        rv.unobserve(target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });

    revealNodes.forEach((n) => {
      const r = n.getBoundingClientRect();
      if (n.closest('[hidden]') || (r.height > 0 && r.top < innerHeight * 0.88)) {
        n.classList.add('in');
      } else {
        rv.observe(n);
      }
    });
  } else {
    revealNodes.forEach((n) => n.classList.add('in'));
  }

  /* ---------- 7. Pointer-following Apple studio sheen on interactive cards ---------- */
  if (finePointer && !reduced) {
    $$('.card, .dg-col, .node').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      }, { passive: true });
    });
  }

  /* ---------- 8. Benchmark Tabs with sliding spring thumb & smooth panel entrance ---------- */
  const tabBox = $('#tabs .seg');
  const tabs = $$('#tabs [role="tab"]');
  const tabSeg = enhanceSeg(tabBox, () => tabs.find((b) => b.getAttribute('aria-selected') === 'true'));

  function selectTab(t, focus, animate) {
    tabs.forEach((b) => {
      const on = b === t;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      const panel = $('#' + b.getAttribute('aria-controls'));
      if (!panel) return;
      panel.hidden = !on;
      panel.classList.remove('panel-enter');
      if (on && animate && !reduced) {
        void panel.offsetWidth;
        panel.classList.add('panel-enter');
      }
    });
    tabSeg.sync(!animate);
    if (focus) t.focus();
    if (t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t, false, true));
    t.addEventListener('keydown', (e) => {
      const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (k) { e.preventDefault(); selectTab(tabs[(i + k + tabs.length) % tabs.length], true, true); }
      else if (e.key === 'Home') { e.preventDefault(); selectTab(tabs[0], true, true); }
      else if (e.key === 'End') { e.preventDefault(); selectTab(tabs[tabs.length - 1], true, true); }
    });
  });
  const want = window.WM.pin('tab');
  if (want) { const t = $('#tab-b-' + want); if (t) selectTab(t, false, false); }
  else if (tabs[0]) tabSeg.sync(true);

  /* ---------- 9. BibTeX copy with spring confirmation state ---------- */
  const copy = $('#copyBib');
  if (copy) copy.addEventListener('click', async () => {
    const text = $('#bibText').textContent;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (err) {
      const r = document.createRange(); r.selectNodeContents($('#bibText'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    }
    copy.textContent = ok ? 'Copied' : 'Select and copy';
    copy.classList.toggle('done', ok);
    setTimeout(() => { copy.textContent = 'Copy'; copy.classList.remove('done'); }, 1800);
  });
})();
