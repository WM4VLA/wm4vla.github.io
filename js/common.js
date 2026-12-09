// Shared helpers. Every figure reads its numbers from the static tables in the page through WM.rows.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, attrs, html) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) { if (k === 'class') n.className = attrs[k]; else n.setAttribute(k, attrs[k]); }
    if (html != null) n.innerHTML = html;
    return n;
  }
  function svg(tag, attrs) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  // Rows of a static data table: { g: group index, key, name, text: [cell text], num: [cell number] }.
  const cache = {};
  function rows(id) {
    if (cache[id]) return cache[id];
    const t = document.getElementById(id);
    if (!t) return (cache[id] = []);
    return (cache[id] = $$('tbody tr[data-key]', t).map((tr) => {
      const key = tr.dataset.key, all = $$('td', tr);
      // Label cells come first. Two-label tables mark the second label with class "l".
      const li = all.findIndex((td) => td.classList.contains('l'));
      const text = all.slice(li >= 0 ? li + 1 : 1).map((td) => td.textContent.trim());
      return { g: +tr.dataset.g, key, name: key.split('|').slice(1).join('|'), text, num: text.map((s) => parseFloat(s)) };
    }));
  }
  const row = (id, key) => rows(id).find((r) => r.key === key);

  // Run cb once when the element first nears the viewport.
  function onVisible(node, cb, margin) {
    if (!node) return;
    if (typeof IntersectionObserver !== 'function') { cb(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); cb(); } }, { rootMargin: margin || '0px', threshold: 0.2 });
    io.observe(node);
  }
  // Optional pin for screenshots and deep links, for example #vf=rtc,4 or #lab=2.
  function pin(name) {
    const m = new RegExp('(?:^|[#&])' + name + '=([^&]*)').exec(location.hash);
    return m ? decodeURIComponent(m[1]) : null;
  }

  window.WM = { $, $$, el, svg, rows, row, onVisible, pin, reduced };
})();
