/* BSH Technologies · Cumulus site behaviour
   Nav menus, one-shot scroll entrances, tabs, accordions.
   No scroll listeners: entrances use IntersectionObserver. */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  /* ---- footer year ---- */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  /* ---- current page in nav ---- */
  var here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  document.querySelectorAll('.nav-links a, .mobile-sheet a').forEach(function (a) {
    var p = (a.getAttribute('href') || '').replace(/\.html$/, '').replace(/\/$/, '') || '/';
    if (p === here) a.setAttribute('aria-current', 'page');
  });

  /* ---- disclosure menus (services dropdown, mobile sheet) ---- */
  var toggles = [].slice.call(document.querySelectorAll('[data-menu]'));
  function closeAll(except) {
    toggles.forEach(function (t) {
      if (t === except) return;
      t.setAttribute('aria-expanded', 'false');
      var m = document.getElementById(t.getAttribute('aria-controls'));
      if (m) m.classList.remove('open');
    });
  }
  toggles.forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = t.getAttribute('aria-expanded') !== 'true';
      closeAll(t);
      t.setAttribute('aria-expanded', String(open));
      var m = document.getElementById(t.getAttribute('aria-controls'));
      if (m) m.classList.toggle('open', open);
    });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.menu, .mobile-sheet')) closeAll();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = toggles.filter(function (t) { return t.getAttribute('aria-expanded') === 'true'; })[0];
    closeAll();
    if (open) open.focus();
  });

  /* ---- tabs (role=tablist) ---- */
  document.querySelectorAll('[role="tablist"]').forEach(function (list) {
    var tabs = [].slice.call(list.querySelectorAll('[role="tab"]'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var p = document.getElementById(t.getAttribute('aria-controls'));
        if (!p) return;
        p.hidden = !on;
        if (on) { p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap'); }
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!n) return;
        e.preventDefault();
        select(tabs[(i + n + tabs.length) % tabs.length], true);
      });
    });
  });

  /* ---- accordion ---- */
  document.querySelectorAll('.faq-q').forEach(function (q) {
    q.addEventListener('click', function () {
      q.setAttribute('aria-expanded', String(q.getAttribute('aria-expanded') !== 'true'));
    });
  });

  var canHover = matchMedia('(hover: hover)').matches;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- pointer sheen: rAF-throttled, pointer position as CSS vars ---- */
  if (canHover && !calm) {
    document.querySelectorAll('.sheen').forEach(function (el) {
      var queued = false, x = 0, y = 0;
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        x = e.clientX - r.left; y = e.clientY - r.top;
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () {
          el.style.setProperty('--mx', x + 'px');
          el.style.setProperty('--my', y + 'px');
          queued = false;
        });
      });
    });
  }

  /* ---- rolling nav links: split text into characters, 20ms stagger ---- */
  var ROLL_STEP_MS = 20;
  if (canHover && !calm) {
    document.querySelectorAll('.nav-links > li > a, .nav-links > li > button').forEach(function (el) {
      var node = [].filter.call(el.childNodes, function (n) {
        return n.nodeType === 3 && n.textContent.trim();
      })[0];
      if (!node) return;
      var text = node.textContent.trim();
      var wrap = document.createElement('span');
      wrap.className = 'roll';
      wrap.setAttribute('aria-hidden', 'true');
      text.split('').forEach(function (c, i) {
        var ch = document.createElement('span');
        ch.className = 'ch';
        ch.textContent = c;
        ch.setAttribute('data-c', c);
        ch.style.transitionDelay = (i * ROLL_STEP_MS) + 'ms';
        wrap.appendChild(ch);
      });
      el.setAttribute('aria-label', text);
      el.replaceChild(wrap, node);
    });
  }

  /* ---- staged children: delay derived from position, never hardcoded ---- */
  var STAGE_STEP_MS = 520;
  document.querySelectorAll('.stage').forEach(function (s) {
    [].forEach.call(s.children, function (c, i) {
      c.style.setProperty('--s', Math.floor(i / 2) * STAGE_STEP_MS + (i % 2) * 60);
    });
  });

  /* ---- one-shot entrances: fire once, then stop observing ---- */
  var els = document.querySelectorAll('[data-once]');
  if (!('IntersectionObserver' in window)) {
    els.forEach(function (e) { e.classList.add('run'); });
    return;
  }
  /* threshold 0 + bottom inset: a ratio threshold never fires on elements
     taller than the viewport divided by that ratio */
  var io = new IntersectionObserver(function (entries, obs) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('run');
      obs.unobserve(e.target);
    });
  }, { threshold: 0, rootMargin: '0px 0px -12% 0px' });
  els.forEach(function (e) { io.observe(e); });
})();
