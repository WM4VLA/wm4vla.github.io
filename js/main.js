// Page chrome: navigation state, scroll progress, reveal on scroll, table-bound values, tabs, and BibTeX copy.
(function () {
  const { $, $$, row } = window.WM;

  // Navigation.
  const nav = $('#topnav'), toggle = $('#navToggle'), hero = $('#top'), bar = $('#scrollProgress span');
  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = window.scrollY, limit = hero ? hero.offsetHeight - 90 : 200;
    nav.classList.toggle('scrolled', y > Math.min(limit, 420));
    const max = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
  function closeMenu() { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open the section menu'); }
  toggle.addEventListener('click', () => {
    const open = !nav.classList.contains('open');
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close the section menu' : 'Open the section menu');
  });
  $$('#navLinks a').forEach((a) => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  $$('a[aria-disabled="true"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

  // Scroll spy.
  const links = $$('#navLinks a'), secs = links.map((a) => $(a.getAttribute('href')));
  if (typeof IntersectionObserver === 'function') {
    const spy = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) links.forEach((a, i) => a.classList.toggle('on', secs[i] === e.target)); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach((s) => s && spy.observe(s));
    // Reveal on scroll.
    const rv = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    $$('.rv, .iso-row').forEach((n) => rv.observe(n));
  } else {
    $$('.rv, .iso-row').forEach((n) => n.classList.add('in'));
  }

  // Values bound to a table cell: data-src="tableId@rowKey@valueIndex".
  $$('[data-src]').forEach((n) => {
    const [id, key, i] = n.dataset.src.split('@'), r = row(id, key);
    if (r && r.text[+i] != null) n.textContent = r.text[+i];
  });

  // Tabs.
  const tabs = $$('#tabs [role="tab"]');
  function select(t, focus) {
    tabs.forEach((b) => {
      const on = b === t;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
      $('#' + b.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) t.focus();
    if (t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (k) { e.preventDefault(); select(tabs[(i + k + tabs.length) % tabs.length], true); }
      else if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
      else if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
    });
  });
  const want = window.WM.pin('tab');
  if (want) { const t = $('#tab-b-' + want); if (t) select(t); }

  // BibTeX copy.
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
    setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
  });
})();
