// Page choreography: scroll reveals that can never strand content, anchor landing, the floating
// navbar with its sliding indicator, hero depth parallax, the reading progress hairline, table-bound
// values, count-ups, benchmark tabs, the overview film stage and BibTeX copy feedback.
(function () {
  const { $, $$, row, reduced, clamp, easeOutExpo, tween, enhanceSeg } = window.WM;
  const root = document.documentElement;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const compact = matchMedia('(max-width: 880px)');
  const viewH = () => innerHeight || root.clientHeight;

  /* ---------- 1. Count-ups for the key numbers, isolation rows, real-world stats and foresight strip ---------- */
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

  function runCountUps(target) {
    if (target.classList.contains('anchors')) $$('dt.num', target).forEach((dt, idx) => animateNumericText(dt, 1020, idx * 95));
    if (target.classList.contains('iso-row')) animateIsoRow(target);
    if (target.classList.contains('rw-stats')) $$('dd', target).forEach((dd, idx) => animateNumericText(dd, 960, idx * 110));
    if (target.classList.contains('fs')) $$('ol li b', target).forEach((b, idx) => animateNumericText(b, 940, idx * 85));
  }

  /* ---------- 2. Scroll reveals ----------
     A node animates in only when it enters from the lower edge during ordinary scrolling. Anything that
     is already above the fold line, already scrolled past, hidden, or reached through an anchor jump,
     a restored scroll position or a fast fling is shown at once with no transition, so no section can
     be seen blank or washed out. The observer is the trigger and every scroll, resize, load and hash
     change re-checks whatever is still pending. */
  const revealNodes = $$('.rv, .iso-row, .rw-stats, .fs, main > .sec, .part');
  const pending = new Set();
  let revealIO = null;
  let jumpUntil = 0;
  let lastY = scrollY;

  function reveal(n, instant) {
    if (!pending.delete(n)) return;
    if (revealIO) revealIO.unobserve(n);
    if (instant) {
      n.classList.add('rv-now');
      setTimeout(() => n.classList.remove('rv-now'), 160);
    }
    n.classList.add('in');
    if (!instant) runCountUps(n);
  }

  function sweepReveals(force) {
    if (!pending.size) return;
    const vh = viewH();
    const jumping = force || performance.now() < jumpUntil;
    pending.forEach((n) => {
      const r = n.getBoundingClientRect();
      if (!r.width && !r.height) { reveal(n, true); return; }       // inside a hidden panel: ready when it opens
      if (r.bottom <= 0) { reveal(n, true); return; }                 // already scrolled past
      if (r.top < vh * 1.1) reveal(n, jumping || r.top < vh * 0.5);   // in view or about to be
    });
  }

  // Show everything from the top of the page down to one screen below an anchor target, before the scroll starts.
  function revealThrough(target) {
    if (!pending.size || !target) return;
    const limit = target.getBoundingClientRect().top + viewH() * 1.25;
    pending.forEach((n) => { if (n.getBoundingClientRect().top < limit) reveal(n, true); });
  }

  if (typeof IntersectionObserver === 'function' && !reduced) {
    revealNodes.forEach((n) => pending.add(n));
    revealIO = new IntersectionObserver((entries) => {
      const vh = viewH();
      const jumping = performance.now() < jumpUntil;
      entries.forEach((e) => {
        const r = e.boundingClientRect;
        if (e.isIntersecting) reveal(e.target, jumping || r.top < vh * 0.5);
        else if (r.bottom <= 0 || (!r.width && !r.height)) reveal(e.target, true);
      });
    }, { rootMargin: '0px 0px 10% 0px', threshold: 0 });
    pending.forEach((n) => revealIO.observe(n));
    sweepReveals(true);
    addEventListener('resize', () => sweepReveals(false), { passive: true });
    ['load', 'pageshow'].forEach((type) => addEventListener(type, () => sweepReveals(true)));
    document.addEventListener('visibilitychange', () => sweepReveals(true));
    document.addEventListener('toggle', () => sweepReveals(true), true);
    setTimeout(() => sweepReveals(false), 400);
    setTimeout(() => sweepReveals(false), 1600);
  } else {
    revealNodes.forEach((n) => n.classList.add('in'));
  }
  window.WM_REVEAL_READY = true;

  /* ---------- 3. Anchor landing ----------
     Late layout work above a target can move it after the browser has scrolled. Reveal the path first,
     then check the landing once the scroll has come to rest and correct it unless the reader has taken over. */
  let userMoved = false;
  let lastScrollAt = 0;
  let settleTimer = 0;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((type) => {
    addEventListener(type, () => { userMoved = true; }, { passive: true, capture: true });
  });

  function hashTarget(hash) {
    if (!hash || hash.length < 2 || hash.indexOf('=') >= 0) return null;
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch (err) { return null; }
  }

  function settle(target, tries) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (userMoved || !target.isConnected) return;
      if (performance.now() - lastScrollAt < 140 && tries > 0) { settle(target, tries - 1); return; }
      const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      const want = target.id === 'top' ? 0 : pad;
      const off = target.getBoundingClientRect().top - want;
      const room = root.scrollHeight - viewH() - scrollY;
      if (Math.abs(off) > 6 && (off < 0 || room > 2)) {
        jumpUntil = performance.now() + 500;
        scrollTo({ top: Math.max(0, scrollY + off), behavior: 'auto' });
      }
      sweepReveals(true);
      window.WM.sweep();
    }, 220);
  }

  function goTo(target, delay) {
    jumpUntil = performance.now() + 1600;
    revealThrough(target);
    userMoved = false;
    setTimeout(() => { if (!userMoved) settle(target, 12); }, delay);
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    const target = a ? hashTarget(a.getAttribute('href')) : null;
    if (target) goTo(target, reduced ? 60 : 520);
  });
  addEventListener('hashchange', () => {
    const target = hashTarget(location.hash);
    if (target) { jumpUntil = performance.now() + 1600; revealThrough(target); }
    sweepReveals(true);
  });
  const firstTarget = hashTarget(location.hash);
  if (firstTarget) {
    jumpUntil = performance.now() + 2400;
    revealThrough(firstTarget);
    const land = () => { if (!userMoved) settle(firstTarget, 12); };
    addEventListener('load', land);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(land);
  }

  /* ---------- 4. Floating top navigation, sliding indicator, hero depth parallax, progress hairline ---------- */
  const nav = $('#topnav');
  const toggle = $('#navToggle');
  const navLinksBox = $('#navLinks');
  const links = $$('#navLinks a');
  const hero = $('#top');
  const heroMedia = hero ? $('.hero-media', hero) : null;
  const heroHead = hero ? $('.hero-head', hero) : null;
  const progressWrap = $('#scrollProgress');
  const progressFill = progressWrap ? $('span', progressWrap) : null;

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
    if (!a || compact.matches || !nav || !nav.classList.contains('scrolled')) {
      navIndicator.style.opacity = '0';
      return;
    }
    const x = a.offsetLeft, y = a.offsetTop, w = a.offsetWidth, h = a.offsetHeight;
    const snap = instant || !navIndicatorReady || reduced;
    if (snap) navIndicator.style.transition = 'none';
    navIndicator.style.width = `${w}px`;
    navIndicator.style.height = `${h}px`;
    navIndicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    navIndicator.style.opacity = '1';
    if (snap) {
      void navIndicator.offsetWidth;
      navIndicator.style.transition = '';
      navIndicatorReady = true;
    }
  }

  let heroH = hero ? hero.offsetHeight : 0;
  let docSpan = Math.max(1, root.scrollHeight - viewH());
  let heroTouched = false;
  let scrollQueued = false;

  const flowHeads = $$('main .sec > .wrap > .head');
  const thesisSec = $('#thesis');

  function measurePage() {
    heroH = hero ? hero.offsetHeight : 0;
    docSpan = Math.max(1, root.scrollHeight - viewH());
    if (currentLink) moveNavIndicator(currentLink, true);
    paintScroll();
  }

  function paintScroll() {
    scrollQueued = false;
    const y = scrollY;
    const vh = viewH();

    // A leap of most of a screen in one frame is a jump, not reading. Reveal what it lands on at once.
    if (Math.abs(y - lastY) > vh * 0.85) jumpUntil = Math.max(jumpUntil, performance.now() + 420);
    lastY = y;
    sweepReveals(false);

    if (nav) {
      const pastHero = y > Math.max(120, heroH - 96);
      const wasScrolled = nav.classList.contains('scrolled');
      nav.classList.toggle('scrolled', pastHero);
      if (pastHero !== wasScrolled && currentLink) moveNavIndicator(currentLink, true);
      if (progressWrap && progressFill) {
        progressWrap.classList.toggle('is-on', pastHero);
        progressFill.style.transform = `scaleX(${clamp(y / docSpan).toFixed(4)})`;
      }
    }

    // Hero depth parallax while descending into the thesis band.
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

    // Luminance shift on the thesis headline as it rises into reading focus.
    if (!reduced && thesisSec) {
      const r = thesisSec.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) {
        const focus = clamp((vh * 0.92 - r.top) / (vh * 0.42));
        thesisSec.style.setProperty('--th-focus', focus.toFixed(3));
      } else if (r.bottom <= 0) {
        thesisSec.style.setProperty('--th-focus', '1');
      }
    }

    // Slight vertical drift on chapter headers through the independent CSS translate property.
    if (!reduced && innerWidth > 880) {
      for (let i = 0; i < flowHeads.length; i++) {
        const el = flowHeads[i];
        const r = el.getBoundingClientRect();
        if (r.top < vh + 100 && r.bottom > -100) {
          const center = (r.top + r.height * 0.5 - vh * 0.5) / vh;
          el.style.setProperty('--drift', `${(clamp(center, -1, 1) * 10).toFixed(1)}px`);
        }
      }
    }
  }

  addEventListener('scroll', () => {
    lastScrollAt = performance.now();
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(paintScroll); }
  }, { passive: true });
  addEventListener('scrollend', () => { sweepReveals(true); window.WM.sweep(); });

  let measureRaf = 0;
  const queueMeasure = () => {
    if (measureRaf) return;
    measureRaf = requestAnimationFrame(() => { measureRaf = 0; measurePage(); });
  };
  addEventListener('resize', queueMeasure, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(queueMeasure).observe(root);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueMeasure);
  paintScroll();

  /* ---------- 5. Section spy driving the sliding nav pill ---------- */
  const targets = links.map((a) => ({ a, s: hashTarget(a.getAttribute('href')) })).filter((t) => t.s);
  const hit = new Set();
  function markActive() {
    const t = targets.find((x) => hit.has(x.s));
    const a = t ? t.a : null;
    if (a === currentLink) return;
    links.forEach((l) => {
      const on = l === a;
      l.classList.toggle('on', on);
      if (on) l.setAttribute('aria-current', 'location');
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

  /* ---------- 6. Mobile drawer ---------- */
  function setMenu(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close the section menu' : 'Open the section menu');
  }
  if (nav && toggle) {
    toggle.addEventListener('click', (e) => { e.stopPropagation(); setMenu(!nav.classList.contains('open')); });
    links.forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('click', (e) => { if (nav.classList.contains('open') && !e.target.closest('.topnav')) setMenu(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); } });
    if (compact.addEventListener) compact.addEventListener('change', () => { if (!compact.matches) setMenu(false); if (currentLink) moveNavIndicator(currentLink, true); });
  }
  $$('a[aria-disabled="true"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

  /* ---------- 7. Table-bound values ---------- */
  $$('[data-src]').forEach((n) => {
    const [id, key, i] = n.dataset.src.split('@'), r = row(id, key);
    if (r && r.text[+i] != null) n.textContent = r.text[+i];
  });

  /* ---------- 8. Pointer-following studio sheen on cards ---------- */
  if (finePointer && !reduced) {
    $$('.card, .dg-col, .node').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      }, { passive: true });
    });
  }

  /* ---------- 9. Benchmark tabs with a sliding thumb and panel entrance ---------- */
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
    // Keep the chosen tab inside its own scroller without moving the page.
    const bar = t.closest('.tabs-bar');
    if (bar && bar.scrollWidth > bar.clientWidth + 1) {
      const left = t.offsetLeft + tabBox.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2;
      bar.scrollTo({ left: Math.max(0, left), behavior: animate && !reduced ? 'smooth' : 'auto' });
    }
    window.WM.sweep();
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

  /* ---------- 10. Overview film ----------
     The markup is a plain native player. Script upgrades it to a poster stage with one Play button.
     Play starts the film with sound and hands over to the native controls. Ending or an error returns
     the stage to its poster. Nothing is fetched before the first press. */
  const cinema = $('#cinema');
  const film = cinema ? $('video', cinema) : null;
  if (cinema && film) {
    const playBtn = $('.cinema-play', cinema);
    const playLabel = playBtn ? $('.sr-only', playBtn) : null;
    const note = $('.cinema-note', cinema);
    let started = false;

    const setState = (state) => { cinema.dataset.state = state; };
    const label = (text) => { if (playLabel) playLabel.textContent = text; };
    const toPoster = (again) => {
      film.controls = false;
      film.removeAttribute('controls');
      setState('idle');
      label(again ? 'Replay the overview film with sound' : 'Play the overview film with sound');
      if (playBtn) playBtn.hidden = false;
    };

    film.preload = 'none';
    toPoster(false);
    cinema.classList.add('is-enhanced');

    const start = () => {
      if (cinema.dataset.state === 'loading' || cinema.dataset.state === 'playing') return;
      if (note) note.hidden = true;
      setState('loading');
      started = true;
      film.muted = false;
      // A failed first attempt leaves the element without a source. Run source selection again.
      if (film.networkState === 3) film.load();
      else if (film.ended) film.currentTime = 0;
      const attempt = film.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch((err) => {
          if (err && err.name === 'AbortError') return;
          if (err && err.name === 'NotAllowedError') {
            // Sound was blocked. Hand over to the native controls so one more press starts it.
            film.controls = true;
            setState('playing');
            if (playBtn) playBtn.hidden = true;
            return;
          }
          fail();
        });
      }
    };

    const fail = () => {
      if (!started) return;
      started = false;
      toPoster(false);
      if (note) note.hidden = false;
    };

    if (playBtn) playBtn.addEventListener('click', start);
    film.addEventListener('playing', () => {
      if (!started) return;
      film.controls = true;
      setState('playing');
      if (playBtn) {
        const hadFocus = document.activeElement === playBtn;
        playBtn.hidden = true;
        if (hadFocus) film.focus({ preventScroll: true });
      }
    });
    film.addEventListener('ended', () => {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      const full = document.fullscreenElement || document.webkitFullscreenElement;
      if (full && exit) { try { const p = exit.call(document); if (p && p.catch) p.catch(() => {}); } catch (err) { /* stay as is */ } }
      if (film.webkitDisplayingFullscreen && film.webkitExitFullscreen) { try { film.webkitExitFullscreen(); } catch (err) { /* stay as is */ } }
      const hadFocus = document.activeElement === film;
      started = false;
      toPoster(true);
      try { film.currentTime = 0; } catch (err) { /* not seekable yet */ }
      if (hadFocus && playBtn) playBtn.focus({ preventScroll: true });
    });
    film.addEventListener('error', fail);
    const source = $('source', film);
    if (source) source.addEventListener('error', fail);
  }

  /* ---------- 11. BibTeX copy with a confirmed state ---------- */
  const copy = $('#copyBib');
  const bib = $('#bibText');
  if (copy && bib) {
    const copyText = $('span', copy) || copy;
    const status = $('#copyStatus');
    const idle = copyText.textContent;
    let resetTimer = 0;
    copy.addEventListener('click', async () => {
      const text = bib.textContent.trim() + '\n';
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (err) {
        const r = document.createRange(); r.selectNodeContents(bib);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
        if (ok) s.removeAllRanges();
      }
      copyText.textContent = ok ? 'Copied' : 'Press Ctrl or ⌘ + C';
      copy.classList.toggle('done', ok);
      if (status) status.textContent = ok ? 'BibTeX entry copied to the clipboard.' : 'The entry is selected. Copy it with the keyboard.';
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyText.textContent = idle;
        copy.classList.remove('done');
        if (status) status.textContent = '';
      }, 2200);
    });
  }
})();
