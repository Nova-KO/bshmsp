/* BSH Technologies · Cumulus site behaviour
   Nav menus, one-shot scroll entrances, tabs, accordions.
   No scroll listeners: entrances use IntersectionObserver. */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');
  root.setAttribute('data-js-ready', '');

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

  /* ============================================================
     Audience: non-profit (np) | business (co)
     partials/head.html sets html[data-audience] before first paint.
     Variants are marked data-aud="np" | "co" and shown or hidden by CSS,
     so both stay in the HTML and nothing here rewrites content.
     ============================================================ */
  var AUD_KEY = 'bsh_audience', AUD_SWAP_MS = 450;
  var AUD_NAME = { np: 'non-profits', co: 'businesses' };
  var audLive = null, audTimer = null;

  function currentAud() { return root.getAttribute('data-audience') === 'co' ? 'co' : 'np'; }

  function syncRadios() {
    var a = currentAud();
    document.querySelectorAll('.aud-toggle [data-set-aud]').forEach(function (b) {
      var on = b.getAttribute('data-set-aud') === a;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }

  function setAudience(a, silent) {
    if (a !== 'np' && a !== 'co') return;
    var changed = a !== currentAud();
    root.setAttribute('data-audience', a);
    /* business view is dark: keep browser chrome and form controls in step */
    var cs = document.querySelector('meta[name="color-scheme"]'), tc = document.querySelector('meta[name="theme-color"]');
    if (cs) cs.content = a === 'co' ? 'dark' : 'light';
    if (tc) tc.content = a === 'co' ? '#0E0F12' : '#ECECEA';
    /* the business (dark) view gets the silver mark as its site icon; non-profit keeps the violet disc */
    var ic = document.getElementById('site-icon');
    if (ic) ic.href = a === 'co' ? '/images/favicon-dark.png' : '/images/favicon.png';
    try { localStorage.setItem(AUD_KEY, a); } catch (e) { /* storage blocked: choice lasts this page */ }
    syncRadios();
    if (!changed || silent) return;

    /* keep the link shareable: ?for=business for business, clean URL for non-profit */
    try {
      var u = new URL(location.href);
      if (a === 'co') u.searchParams.set('for', 'business'); else u.searchParams.delete('for');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch (e) { /* ignore */ }

    root.classList.add('aud-swap');
    clearTimeout(audTimer);
    audTimer = setTimeout(function () { root.classList.remove('aud-swap'); }, AUD_SWAP_MS);

    if (!audLive) {
      audLive = document.createElement('div');
      audLive.className = 'sr-only';
      audLive.setAttribute('aria-live', 'polite');
      document.body.appendChild(audLive);
    }
    audLive.textContent = 'Showing content for ' + AUD_NAME[a];

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'audience_toggle', audience: a === 'co' ? 'business' : 'nonprofit' });
    document.dispatchEvent(new CustomEvent('audiencechange', { detail: { audience: a } }));
  }
  window.bshAudience = { get: currentAud, set: setAudience };

  /* inline switch for pages with variants: <div data-aud-slot></div> */
  var AUD_TOGGLE_HTML = '<div class="aud-toggle" role="radiogroup" aria-label="Show content for">' +
    '<button type="button" role="radio" aria-checked="true" data-set-aud="np">Non-profit</button>' +
    '<button type="button" role="radio" aria-checked="false" data-set-aud="co" tabindex="-1">Business</button>' +
    '<span class="aud-knob" aria-hidden="true"></span></div>';
  document.querySelectorAll('[data-aud-slot]').forEach(function (slot) {
    slot.classList.add('aud-slot');
    var label = slot.getAttribute('data-aud-slot') || 'Showing IT for';
    slot.innerHTML = '<span>' + label + '</span>' + AUD_TOGGLE_HTML;
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-set-aud]');
    if (b) setAudience(b.getAttribute('data-set-aud'));
  });
  document.addEventListener('keydown', function (e) {
    var b = e.target.closest && e.target.closest('.aud-toggle [role="radio"]');
    if (!b) return;
    var next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = 'co';
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = 'np';
    else if (e.key === 'Home') next = 'np';
    else if (e.key === 'End') next = 'co';
    if (!next) return;
    e.preventDefault();
    setAudience(next);
    var group = b.closest('.aud-toggle');
    var target = group.querySelector('[data-set-aud="' + next + '"]');
    if (target) target.focus();
  });
  syncRadios();

  /* ---- menus ----
     Services and Industries glide inside one shared panel (.dd): it morphs x, width and height to fit the next menu and the
     content slides the way you moved. The mobile sheet stays a plain disclosure. */
  var allToggles = [].slice.call(document.querySelectorAll('[data-menu]'));
  var menuToggles = allToggles.filter(function (t) {
    var m = document.getElementById(t.getAttribute('aria-controls'));
    return m && m.classList.contains('menu');
  });
  var sheetToggles = allToggles.filter(function (t) { return menuToggles.indexOf(t) < 0; });

  function closeSheets(except) {
    sheetToggles.forEach(function (t) {
      if (t === except) return;
      t.setAttribute('aria-expanded', 'false');
      var m = document.getElementById(t.getAttribute('aria-controls'));
      if (m) m.classList.remove('open');
    });
  }
  sheetToggles.forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = t.getAttribute('aria-expanded') !== 'true';
      closeSheets(t);
      t.setAttribute('aria-expanded', String(open));
      var m = document.getElementById(t.getAttribute('aria-controls'));
      if (m) m.classList.toggle('open', open);
    });
  });

  var headEl = document.querySelector('.site-head');
  var dd = null, ddPanels = {}, ddOrder = [], ddCurrent = null, ddTimer = null, ddInside = false;
  var ddTrigger = function (id) { return menuToggles.filter(function (t) { return t.getAttribute('aria-controls') === id; })[0]; };

  /* a stacked preview per service: icon, name, one line, and what it covers */
  function buildPreview(ul, panel) {
    var links = [].slice.call(ul.querySelectorAll('a[data-covers]'));
    if (!links.length) return;
    var aside = document.createElement('div');
    aside.className = 'dd-prev';
    aside.setAttribute('aria-hidden', 'true');
    links.forEach(function (a) {
      var text = a.querySelector('span:not(.icon-chip)'), small = text && text.querySelector('small'), chip = a.querySelector('.icon-chip');
      var pv = document.createElement('div');
      pv.className = 'dd-pv';
      if (chip) pv.appendChild(chip.cloneNode(true));
      var h = document.createElement('h4'); h.textContent = text ? text.firstChild.textContent : ''; pv.appendChild(h);
      var d = document.createElement('p'); d.textContent = small ? small.textContent : ''; pv.appendChild(d);
      var lab = document.createElement('span'); lab.className = 'label'; lab.textContent = 'Covers'; pv.appendChild(lab);
      var list = document.createElement('ul');
      a.getAttribute('data-covers').split('|').forEach(function (c) {
        var li = document.createElement('li'); li.textContent = c; list.appendChild(li);
      });
      pv.appendChild(list);
      aside.appendChild(pv);
      a._pv = pv;
      var show = function () { setPreview(ul, a); };
      a.addEventListener('pointerenter', show);
      a.addEventListener('focus', show);
    });
    panel.appendChild(aside);
  }
  function setPreview(ul, active) {
    [].slice.call(ul.querySelectorAll('a[data-covers]')).forEach(function (a) {
      var on = a === active;
      a.classList.toggle('is-active', on);
      if (a._pv) a._pv.classList.toggle('is-active', on);
    });
  }
  function firstVisibleLink(ul) {
    return [].slice.call(ul.querySelectorAll('a')).filter(function (a) { return a.offsetParent !== null; })[0];
  }

  if (headEl && menuToggles.length) {
    dd = document.createElement('div');
    dd.className = 'dd';
    dd.id = 'dd';
    menuToggles.forEach(function (t) {
      var id = t.getAttribute('aria-controls'), ul = document.getElementById(id);
      var panel = document.createElement('div');
      panel.className = 'dd-panel';
      panel.setAttribute('data-for', id);
      panel.appendChild(ul);
      buildPreview(ul, panel);
      dd.appendChild(panel);
      ddPanels[id] = panel;
      ddOrder.push(id);
    });
    headEl.appendChild(dd);
  }

  function ddPlace(id) {
    var panel = ddPanels[id], navEl = headEl.querySelector('.nav');
    var w = panel.offsetWidth, h = panel.offsetHeight;
    var nr = navEl.getBoundingClientRect(), base = headEl.getBoundingClientRect().left;
    var x = ddTrigger(id).getBoundingClientRect().left - 20;
    x = Math.max(nr.left + 8, Math.min(x, nr.right - w - 8)) - base;
    dd.style.setProperty('--x', x + 'px');
    dd.style.setProperty('--w', w + 'px');
    dd.style.setProperty('--h', h + 'px');
  }
  function ddOpen(id, focusFirst) {
    clearTimeout(ddTimer);
    var next = ddPanels[id], ul = document.getElementById(id);
    if (ddCurrent !== id) {
      var seed = firstVisibleLink(ul);
      if (seed && seed._pv) setPreview(ul, seed);
      if (!ddCurrent) {
        /* first open: appear in place (position and size do not animate), then fade, scale and unblur */
        dd.classList.add('instant', 'snap');
        ddOrder.forEach(function (k) { ddPanels[k].classList.add('snap'); ddPanels[k].removeAttribute('data-state'); });
        ddPlace(id);
        void dd.offsetWidth;
        dd.classList.remove('snap');
        ddOrder.forEach(function (k) { ddPanels[k].classList.remove('snap'); });
        dd.classList.add('open');
        requestAnimationFrame(function () { dd.classList.remove('instant'); });
      } else {
        /* switch: morph the container, slide the content the way you moved */
        var dir = ddOrder.indexOf(id) > ddOrder.indexOf(ddCurrent) ? 1 : -1;
        ddPanels[ddCurrent].setAttribute('data-state', dir > 0 ? 'exit-left' : 'exit-right');
        next.classList.add('snap');
        next.setAttribute('data-state', dir > 0 ? 'exit-right' : 'exit-left');
        void next.offsetWidth;
        next.classList.remove('snap');
        ddPlace(id);
      }
      next.setAttribute('data-state', 'active');
      menuToggles.forEach(function (t) { t.setAttribute('aria-expanded', String(t.getAttribute('aria-controls') === id)); });
      ddCurrent = id;
    }
    if (focusFirst) requestAnimationFrame(function () { var f = firstVisibleLink(ul); if (f) f.focus(); });
  }
  function ddClose() {
    clearTimeout(ddTimer);
    if (!ddCurrent) return;
    dd.classList.remove('open');
    ddPanels[ddCurrent].removeAttribute('data-state');
    menuToggles.forEach(function (t) { t.setAttribute('aria-expanded', 'false'); });
    ddCurrent = null;
  }
  function ddSchedule(ms) { clearTimeout(ddTimer); ddTimer = setTimeout(ddClose, ms == null ? 140 : ms); }

  if (dd) {
    menuToggles.forEach(function (t) {
      var id = t.getAttribute('aria-controls');
      t.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') ddOpen(id); });
      t.addEventListener('click', function (e) {
        e.stopPropagation();
        closeSheets();
        if (ddCurrent === id) ddClose(); else ddOpen(id, e.detail === 0);
      });
    });
    /* hovering a plain nav link closes the panel */
    [].slice.call(headEl.querySelectorAll('.nav-links > li > a')).forEach(function (a) {
      a.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') ddSchedule(60); });
    });
    headEl.addEventListener('pointerenter', function () { ddInside = true; clearTimeout(ddTimer); });
    headEl.addEventListener('pointerleave', function (e) { ddInside = false; if (e.pointerType === 'mouse') ddSchedule(); });
    dd.addEventListener('pointerenter', function () { clearTimeout(ddTimer); });
    headEl.addEventListener('focusout', function (e) {
      if (!headEl.contains(e.relatedTarget) && !ddInside) ddSchedule(0);
    });
    window.addEventListener('resize', function () { if (ddCurrent) ddPlace(ddCurrent); });
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.dd, .mobile-sheet')) { closeSheets(); ddClose(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var openT = menuToggles.concat(sheetToggles).filter(function (t) { return t.getAttribute('aria-expanded') === 'true'; })[0];
    closeSheets();
    ddClose();
    if (openT) openT.focus();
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

  /* ============================================================
     Text motion (MagicUI ports admitted under Cumulus rules).
     Every effect finishes instantly under reduced motion or in a
     hidden tab, so nothing is ever stranded half-drawn.
     ============================================================ */
  var instant = function () { return calm || document.hidden; };

  /* ---- Text Animate: the page's opening and closing headings rise word by
         word. Section headings stay still on purpose: the same entrance on
         every section reads as template motion. ---- */
  var WORD_STAGGER_CAP = 10;
  /* the opening h1 is deliberately not split: CSS already rises it on the first frame, and splitting it here (after the deferred script
     runs, late on a slow phone) hid it again and replayed it word by word, which held the page's visual completeness back to ~4s */
  document.querySelectorAll('.final h2').forEach(function (h) {
    var i = 0;
    [].slice.call(h.childNodes).forEach(function (n) {
      if (n.nodeType === 1) {                       /* e.g. the .hl marker: one unit */
        n.classList.add('w');
        n.style.setProperty('--wi', Math.min(i++, WORD_STAGGER_CAP));
        return;
      }
      if (n.nodeType !== 3 || !n.textContent.trim()) return;
      var frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var w = document.createElement('span');
        w.className = 'w';
        w.textContent = part;
        w.style.setProperty('--wi', Math.min(i++, WORD_STAGGER_CAP));
        frag.appendChild(w);
      });
      h.replaceChild(frag, n);
    });
    h.classList.add('words');
    if (!h.closest('[data-once]') && !h.hasAttribute('data-once')) h.setAttribute('data-once', '');
  });

  /* ---- Highlighter variant A: inject rectangle + pointer once ---- */
  document.querySelectorAll('.hl.box').forEach(function (h) {
    var r = document.createElement('i');
    r.className = 'rect';
    h.appendChild(r);
    h.insertAdjacentHTML('beforeend', '<svg class="ptr" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M14.082 2.182a.5.5 0 0 1 .103.557L8.528 15.467a.5.5 0 0 1-.917-.007L5.57 10.694.803 8.652a.5.5 0 0 1-.006-.916l12.728-5.657a.5.5 0 0 1 .556.103z"/></svg>');
  });

  /* ---- Typing Animation: prepare typed bubbles (dots first, text later) ---- */
  var TYPE_DOTS_MS = 180, TYPE_MS_PER_CHAR = 4, TYPE_MAX_MS = 260;
  function typeDuration(len) { return Math.min(TYPE_MAX_MS, len * TYPE_MS_PER_CHAR); }
  document.querySelectorAll('[data-typed]').forEach(function (b) {
    if (b.closest('main > :first-child')) return;   /* first screen: the finished text stays put (see .stage in cumulus.css) */
    var full = b.textContent.trim();
    b._full = full;
    /* keep the bubble as tall as its finished text while it types, so the chat does not grow and push the hero around */
    b.style.minHeight = b.getBoundingClientRect().height + 'px';
    b.textContent = '';
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = full;
    var shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    shown.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    b.appendChild(sr);
    b.appendChild(shown);
    b._shown = shown;
  });
  function runTyping(b, wait) {
    if (b._done) return;
    b._done = true;
    var out = b._shown, full = b._full;
    var finish = function () { out.textContent = full; out.classList.remove('typed-caret'); b.style.minHeight = ''; };
    if (instant()) { finish(); return; }
    setTimeout(function () {
      if (instant()) { finish(); return; }
      out.textContent = '';
      out.classList.add('typed-caret');
      var dur = typeDuration(full.length), t0 = null;
      requestAnimationFrame(function step(now) {
        if (t0 === null) t0 = now;
        var p = Math.min(1, (now - t0) / dur);
        out.textContent = full.slice(0, Math.round(full.length * p));
        if (p < 1 && !document.hidden) requestAnimationFrame(step); else finish();
      });
    }, wait + TYPE_DOTS_MS);
  }

  /* ---- staged children: delay derived from position; a typed bubble
         pushes everything after it back by its dots + typing time ---- */
  /* short on purpose: the first screen is judged on how fast it is visually complete, so the whole chat settles in ~1.2s (STAGE_BASE_MS mirrors the .stage delay in cumulus.css) */
  var STAGE_STEP_MS = 140, STAGE_BASE_MS = 120, BUBBLE_IN_MS = 380;
  document.querySelectorAll('.stage').forEach(function (s) {
    if (s.closest('main > :first-child')) return;   /* first screen is staggered in CSS */
    var extra = 0;
    [].forEach.call(s.children, function (c, i) {
      var at = Math.floor(i / 2) * STAGE_STEP_MS + (i % 2) * 60 + extra;
      c.style.setProperty('--s', at);
      if (c._full) {
        c._typeAt = at + STAGE_BASE_MS + BUBBLE_IN_MS;
        extra += TYPE_DOTS_MS + typeDuration(c._full.length);
      }
    });
  });

  /* ---- Number Ticker (motion pattern 04): cubic ease-out, tab-safe ---- */
  var COUNT_MS = 900, COUNT_DELAY_MS = 500, inflight = [];
  function countUp(el) {
    var target = parseFloat(el.dataset.count);
    if (isNaN(target)) return;
    var pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
    var finish = function () { el.textContent = pre + target + suf; el._counting = false; };
    el._fin = finish;
    if (instant()) { finish(); return; }
    el._counting = true;
    inflight.push(el);
    el.textContent = pre + '0' + suf;
    setTimeout(function () {
      var t0 = null;
      requestAnimationFrame(function step(now) {
        if (!el._counting) return;
        if (t0 === null) t0 = now;
        var p = Math.min(1, (now - t0) / COUNT_MS);
        el.textContent = pre + Math.round(target * (1 - Math.pow(1 - p, 3))) + suf;
        if (p < 1) requestAnimationFrame(step); else finish();
      });
    }, COUNT_DELAY_MS);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    inflight.forEach(function (el) { if (el._counting) el._fin(); });
  });

  /* ---- Hyper Text: decode characters left to right ---- */
  var SCRAMBLE_MS = 700, GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/-_';
  function scramble(el) {
    var full = el.textContent;
    el.setAttribute('aria-label', full);
    if (instant()) return;
    var t0 = null;
    requestAnimationFrame(function step(now) {
      if (t0 === null) t0 = now;
      var p = Math.min(1, (now - t0) / SCRAMBLE_MS), fixed = Math.floor(full.length * p);
      el.textContent = full.slice(0, fixed) + full.slice(fixed).replace(/[^\s]/g, function () {
        return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      });
      if (p < 1) requestAnimationFrame(step); else el.textContent = full;
    });
  }

  /* ---- Word Rotate (pattern 07): cycles only while on screen ---- */
  var ROTATE_MS = 3200;
  document.querySelectorAll('.rotate[data-words]').forEach(function (r) {
    var words = r.dataset.words.split('|');
    r.textContent = '';
    r.setAttribute('aria-hidden', 'true');
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = words.join(', ');
    r.parentNode.insertBefore(sr, r);
    var spans = words.map(function (w, i) {
      var s = document.createElement('span');
      s.textContent = w;
      if (i === 0) s.className = 'on';
      r.appendChild(s);
      return s;
    });
    if (calm || !('IntersectionObserver' in window)) return;
    var idx = 0, timer = null;
    function tick() {
      if (document.hidden) return;
      var cur = spans[idx];
      idx = (idx + 1) % spans.length;
      cur.className = 'out';
      spans[idx].className = 'on';
      setTimeout(function () { if (cur.className === 'out') cur.className = ''; }, 440);
    }
    new IntersectionObserver(function (en) {
      en.forEach(function (e) {
        if (e.isIntersecting && !timer) timer = setInterval(tick, ROTATE_MS);
        if (!e.isIntersecting && timer) { clearInterval(timer); timer = null; }
      });
    }).observe(r);
  });

  /* ---- Sparkle burst: once, when a form reports success ---- */
  var BURST_RAYS = 8, BURST_STAGGER_MS = 40, BURST_LIFE_MS = 1200;
  document.querySelectorAll('.form-status').forEach(function (st) {
    new MutationObserver(function () {
      if (!st.classList.contains('ok') || calm || st.querySelector('.burst')) return;
      var b = document.createElement('span');
      b.className = 'burst';
      b.setAttribute('aria-hidden', 'true');
      for (var k = 0; k < BURST_RAYS; k++) {
        var ray = document.createElement('i');
        ray.style.setProperty('--r', (k * 360 / BURST_RAYS) + 'deg');
        ray.style.animationDelay = (k * BURST_STAGGER_MS) + 'ms';
        b.appendChild(ray);
      }
      st.classList.add('has-burst');
      st.appendChild(b);
      setTimeout(function () { b.remove(); }, BURST_LIFE_MS);
    }).observe(st, { attributes: true, attributeFilter: ['class'] });
  });

  /* ---- when a block enters: start the text motion inside it ---- */
  function onRun(el) {
    var scope = [el].concat([].slice.call(el.querySelectorAll('*')));
    scope.forEach(function (n) {
      if (n._full && n._typeAt !== undefined) runTyping(n, n._typeAt);
      if (n.dataset && n.dataset.count !== undefined) countUp(n);
      if (n.dataset && n.dataset.scramble !== undefined) scramble(n);
    });
  }

  /* ---- scroll marquee: two rows slide in opposite directions as the page scrolls.
     Each row is repeated (aria-hidden clones) until it covers the viewport; the transform
     is written straight from one passive scroll listener. Reduced motion keeps rows still.
     Rows build on first sight, so the row of the hidden audience builds when it is shown. ---- */
  (function () {
    var rows = [].slice.call(document.querySelectorAll('.mq-row'));
    if (!rows.length || calm) return;
    function build(row) {
      if (!row._src) row._src = [].slice.call(row.children);
      [].slice.call(row.querySelectorAll('.mq-copy')).forEach(function (c) { row.removeChild(c); });
      var gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      var one = row.scrollWidth + gap;
      if (!one) return;
      var copies = Math.ceil((innerWidth * 2) / one) + 2;
      for (var i = 0; i < copies; i++) {
        var copy = document.createElement('div');
        copy.className = 'mq-copy';
        copy.setAttribute('aria-hidden', 'true');
        row._src.forEach(function (chip) { copy.appendChild(chip.cloneNode(true)); });
        row.appendChild(copy);
      }
      row._one = one;
    }
    function update() {
      rows.forEach(function (row) {
        if (!row.offsetParent) return;
        if (!row._one) build(row);
        if (!row._one) return;
        var d = (innerHeight - row.getBoundingClientRect().top) * 0.3 * (+row.dataset.dir || 1);
        row.style.transform = 'translate3d(' + (-row._one + (d % row._one)) + 'px,0,0)';
      });
    }
    function rebuild() { rows.forEach(function (r) { r._one = 0; }); update(); }
    update();
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', rebuild);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild);
  })();

  /* ---- swarm-build on every page (home mounts its own copy): the head partial sets data-swarm-pending on desktop with a pointer
     and motion allowed. The engine is fetched only then, so phones and reduced-motion visitors never download it. Cards, steps,
     FAQ rows and beam nodes are extra roots, so each one builds on its own. Widgets that rewrite their own text are swept in
     ("media") instead of retyped. ---- */
  (function () {
    var d = document.documentElement;
    if (!d.hasAttribute('data-swarm-pending')) return;
    if (window.SwarmBuild || document.querySelector('script[src*="swarm-build"]')) return;
    var ROOTS = '#main, .site-foot, .foot-card, .svc-cards, .steps, .faq, .grid-2, .grid-3, .bento, .lab, [data-beam], .beam-col';
    var release = function () { d.removeAttribute('data-swarm-pending'); };
    function layerOf(el) {
      for (var n = el; n && n.parentElement; n = n.parentElement) {
        if (n.parentElement.matches(ROOTS)) return n;
      }
      return null;
    }
    function tag() {
      [].slice.call(document.querySelectorAll('[data-typed],[data-count],[data-scramble],.rotate,.words,.stage,.faq-item,.tiers,.mq')).forEach(function (el) {
        var layer = el.classList.contains('faq-item') ? el : layerOf(el);
        if (layer && !layer.hasAttribute('data-swarm')) layer.setAttribute('data-swarm', el.classList.contains('mq') ? 'skip' : 'media');
      });
    }
    var s = document.createElement('script');
    s.src = '/js/swarm-build.js';
    s.setAttribute('data-cookieconsent', 'ignore');
    s.onload = function () {
      if (!window.SwarmBuild) return release();
      try {
        tag();
        window.SwarmBuild.mount({ root: ROOTS, logo: 'none', hint: '', start: 'immediate', agents: 12, finale: 'flock' });
      } catch (e) { release(); }
    };
    s.onerror = release;
    document.head.appendChild(s);
  })();

  /* ---- scroll progress bar: a 3px line at the top, scaled by how far down the page you are ---- */
  if (!calm) {
    var bar = document.createElement('div');
    bar.className = 'scroll-bar';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    var barQueued = false;
    var barUpdate = function () {
      barQueued = false;
      var max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, scrollY / max) : 0) + ')';
    };
    addEventListener('scroll', function () {
      if (!barQueued) { barQueued = true; requestAnimationFrame(barUpdate); }
    }, { passive: true });
    barUpdate();
  }

  /* ---- scroll reveal: below-the-fold headings, cards and FAQ rows fade up once, staggered per group.
     Skipped on pages that run swarm-build, for reduced motion, and without IntersectionObserver.
     Classes are removed afterwards so hover transitions go back to normal. ---- */
  if (!calm && 'IntersectionObserver' in window && !document.querySelector('[data-swarm]') && !document.documentElement.hasAttribute('data-swarm-pending')) {
    var first = document.querySelector('main > :first-child');
    var targets = [].slice.call(document.querySelectorAll(
      'main .sec-head, main .card, main .svc-cards > li, main .faq-item, main .index li, main .prose > h2'
    )).filter(function (el) {
      return !(first && first.contains(el)) && !el.closest('.rise, [data-once], .step, .words, .steps.stack');
    });
    var seen = new Map();
    targets.forEach(function (el) {
      var i = seen.get(el.parentElement) || 0;
      seen.set(el.parentElement, i + 1);
      el.style.setProperty('--rd', Math.min(i, 6) * 70 + 'ms');
      el.classList.add('reveal');
    });
    var pending = targets.slice();
    var reveal = function (el) {
      var i = pending.indexOf(el);
      if (i < 0) return;
      pending.splice(i, 1);
      revealIO.unobserve(el);
      el.classList.add('in');
      setTimeout(function () {
        el.classList.remove('reveal', 'in');
        el.style.removeProperty('--rd');
      }, 1100 + (parseFloat(el.style.getPropertyValue('--rd')) || 0));
    };
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) reveal(e.target); });
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (el) { revealIO.observe(el); });
    /* fallback: if an observer callback is ever missed, scroll position still reveals what is on screen */
    var sweepQueued = false;
    var sweep = function () {
      sweepQueued = false;
      pending.slice().forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < innerHeight * 0.92 && r.bottom > 0) reveal(el);
      });
    };
    var queueSweep = function () { if (!sweepQueued && pending.length) { sweepQueued = true; requestAnimationFrame(sweep); } };
    addEventListener('scroll', queueSweep, { passive: true });
    addEventListener('resize', queueSweep);
    addEventListener('load', queueSweep);
    queueSweep();
  }

  /* ---- pointer tilt on service cards and the contact ticket: a few degrees toward the cursor, one rAF write per frame ---- */
  if (canHover && !calm) {
    document.querySelectorAll('.svc, [data-tilt]').forEach(function (el) {
      var raf = 0;
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function () {
          el.style.transform = 'perspective(900px) rotateX(' + (-y * 4).toFixed(2) + 'deg) rotateY(' + (x * 4).toFixed(2) + 'deg) translateY(-2px)';
        });
      });
      el.addEventListener('pointerleave', function () { cancelAnimationFrame(raf); el.style.transform = ''; });
    });
  }

  /* ---- scramble reveal (dqnamo Lab "Scramble Text"): switching audience re-types the headline and intro through encrypted
     characters, one letter at a time. Same glyph count the whole way, so layout holds; reduced motion just swaps. ---- */
  if (!calm) {
    var SCR = '-_~`!@#$%^&*()+=[]{}|;:,.<>?', SCR_STEPS = 48;
    var scrambleEl = function (el) {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], n;
      while ((n = w.nextNode())) if (n.nodeValue.trim()) nodes.push(n);
      if (!nodes.length) return;
      var orig = nodes.map(function (t) { return Array.from(t.nodeValue); });
      var total = orig.reduce(function (sum, a) { return sum + a.length; }, 0);
      var step = Math.max(1, Math.ceil(total / SCR_STEPS)), shown = 0;
      clearInterval(el._scr);
      el.setAttribute('aria-busy', 'true');
      el._scr = setInterval(function () {
        shown = Math.min(total, shown + step);
        var k = 0;
        nodes.forEach(function (node, i) {
          node.nodeValue = orig[i].map(function (c) {
            var idx = k++;
            return (/\s/.test(c) || idx < shown) ? c : SCR[Math.floor(Math.random() * SCR.length)];
          }).join('');
        });
        if (shown >= total) { clearInterval(el._scr); el.removeAttribute('aria-busy'); }
      }, 32);
    };
    document.addEventListener('audiencechange', function () {
      var seen = 0;
      [].slice.call(document.querySelectorAll('main h1[data-aud], main .lede[data-aud]')).forEach(function (el) {
        if (el.offsetParent !== null && seen++ < 2) scrambleEl(el);
      });
    });
  }

  /* ---- dynamic button (dqnamo Lab "Dynamic Button"): [data-dynamic-copy="text"] copies text; the width glides to the new
     label while the icon and words cross-fade ---- */
  document.querySelectorAll('[data-dynamic-copy]').forEach(function (btn) {
    var value = btn.getAttribute('data-dynamic-copy'), idle = btn.textContent.trim() || 'Copy';
    var IC = {
      copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
      check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4.5 4.5L19 7"/></svg>'
    };
    btn.classList.add('dyn');
    btn.innerHTML = '<span class="dyn-in"><span class="dyn-ic dyn-slot"></span><span class="dyn-slot"></span></span><span class="dyn-measure" aria-hidden="true"></span>';
    var slots = btn.querySelectorAll('.dyn-slot'), iconSlot = slots[0], textSlot = slots[1], measure = btn.querySelector('.dyn-measure');
    var live = document.createElement('span');
    live.className = 'sr-only'; live.setAttribute('aria-live', 'polite');
    btn.insertAdjacentElement('afterend', live);
    var timer = 0;
    function fit(text) {
      measure.innerHTML = '<span style="display:inline-flex;align-items:center;gap:8px"><span style="width:16px"></span><span class="dyn-mt"></span></span>';
      measure.querySelector('.dyn-mt').textContent = text;
      var cs = getComputedStyle(btn);
      return Math.ceil(measure.firstChild.getBoundingClientRect().width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight));
    }
    function put(slot, html, text, animate) {
      var old = slot.firstElementChild, nu = document.createElement('span');
      if (text != null) nu.textContent = text; else nu.innerHTML = html;
      slot.appendChild(nu);
      if (!animate || calm) { if (old) old.remove(); return; }
      var ease = 'cubic-bezier(.23,1,.32,1)';
      nu.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: ease });
      if (old) old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 180, easing: ease, fill: 'forwards' }).onfinish = function () { old.remove(); };
    }
    function show(state, text, animate) {
      btn.style.width = fit(text) + 'px';
      put(iconSlot, IC[state], null, animate);
      put(textSlot, '', text, animate);
      if (animate) live.textContent = text;
    }
    show('copy', idle, false);
    btn.style.width = btn.offsetWidth + 'px';
    function legacyCopy() {
      var ta = document.createElement('textarea');
      ta.value = value; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      return ok;
    }
    btn.addEventListener('click', function () {
      clearTimeout(timer);
      var done = function (ok) {
        show(ok ? 'check' : 'copy', ok ? 'Copied' : 'Copy failed', true);
        timer = setTimeout(function () { show('copy', idle, true); }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(function () { done(true); }, function () { done(legacyCopy()); });
      else done(legacyCopy());
    });
  });

  /* ---- border beam (MagicUI "Border Beam"): add the ring to every [data-border-beam] and run it only while on screen.
     data-border-beam="rev" runs it the other way; --bb-delay and --bb-r (corner radius) come from the host's style ---- */
  if (!calm && window.CSS && CSS.supports && CSS.supports('offset-path', 'rect(0 auto auto 0)')) {
    var bbHosts = [].slice.call(document.querySelectorAll('[data-border-beam]'));
    bbHosts.forEach(function (h) {
      var ring = document.createElement('span');
      ring.className = 'bb-ring' + (h.getAttribute('data-border-beam') === 'rev' ? ' rev' : '');
      ring.setAttribute('aria-hidden', 'true');
      ring.appendChild(document.createElement('i'));
      h.appendChild(ring);
      var r = parseFloat(getComputedStyle(h).borderTopLeftRadius);
      if (r) ring.style.setProperty('--bb-r', r + 'px');
    });
    if ('IntersectionObserver' in window && bbHosts.length) {
      var bbIO = new IntersectionObserver(function (es) {
        es.forEach(function (e) { e.target.classList.toggle('is-live', e.isIntersecting); });
      }, { rootMargin: '80px' });
      bbHosts.forEach(function (h) { bbIO.observe(h); });
    } else bbHosts.forEach(function (h) { h.classList.add('is-live'); });
  }

  /* ---- flip cards: hover and focus turn them in CSS; on touch (no hover) a tap or Enter/Space turns them ---- */
  document.querySelectorAll('.fc').forEach(function (c) {
    c.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      if (!matchMedia('(hover: none)').matches) return;
      c.classList.toggle('is-flipped');
    });
    c.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); c.classList.toggle('is-flipped'); }
    });
  });

  /* ---- mouse-trail CTA: service icons drop at the cursor, drift up and fade (Web Animations, one node per ~90ms, max 14 alive) ---- */
  if (canHover && !calm) {
    document.querySelectorAll('[data-trail]').forEach(function (box) {
      var chips = [].slice.call(box.querySelectorAll('.trail-chip'));
      if (!chips.length) return;
      var layer = document.createElement('div');
      layer.className = 'trail-layer';
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none';
      box.insertBefore(layer, box.firstChild);
      var last = 0, live = 0;
      box.addEventListener('pointermove', function (e) {
        var now = performance.now();
        if (now - last < 90 || live >= 14) return;
        last = now;
        var r = box.getBoundingClientRect(), x = e.clientX - r.left - 24, y = e.clientY - r.top - 24;
        var bit = document.createElement('span');
        bit.className = 'trail-bit';
        bit.appendChild(chips[Math.floor(Math.random() * chips.length)].firstElementChild.cloneNode(true));
        layer.appendChild(bit);
        live++;
        var rot = ((Math.random() - 0.5) * 28).toFixed(1);
        var at = function (dy, sc, op, off) {
          return { opacity: op, offset: off, transform: 'translate(' + x + 'px,' + (y + dy) + 'px) scale(' + sc + ') rotate(' + rot + 'deg)' };
        };
        bit.animate([at(0, 0.6, 0, 0), at(-4, 1, 1, 0.2), at(-26, 0.9, 0, 1)], { duration: 1000, easing: 'cubic-bezier(.23,1,.32,1)' })
          .onfinish = function () { layer.removeChild(bit); live--; };
      });
    });
  }

  /* ---- radial diagram pulses (services hub): a lit segment travels out along each spoke from the hub, clockwise in turn,
     and the service chip glows as it lands. Plays only while the diagram is on screen and built (swarm), still under reduced motion. ---- */
  (function () {
    var svgs = [].slice.call(document.querySelectorAll('.orbit-lines'));
    if (!svgs.length || calm) return;
    var NS = 'http://www.w3.org/2000/svg', PERIOD = 6000, LEN = 0.3, TRAVEL = 0.26, uid = 0;
    var ease = 'cubic-bezier(.45,0,.2,1)';
    svgs.forEach(function (svg) {
      var orbit = svg.closest('.orbit'), lines = [].slice.call(svg.querySelectorAll('line'));
      var nodes = orbit ? [].slice.call(orbit.querySelectorAll('.orbit-node')) : [];
      var core = orbit && orbit.querySelector('.orbit-core');
      if (!lines.length) return;
      var anims = [], onScreen = false, defs = document.createElementNS(NS, 'defs');
      svg.insertBefore(defs, svg.firstChild);
      /* border beam on the outer ring: two comets, opposite directions, driven by CSS (.orbit-beam) */
      ['', ' rev'].forEach(function (cls) {
        var b = document.createElement('span');
        b.className = 'orbit-beam' + cls;
        b.setAttribute('aria-hidden', 'true');
        svg.parentNode.insertBefore(b, svg.nextSibling);
      });
      var n = lines.length;
      lines.forEach(function (ln, i) {
        var id = 'orbit' + (uid++);
        var g = document.createElementNS(NS, 'linearGradient');
        ['x1', 'y1', 'x2', 'y2'].forEach(function (k) { g.setAttribute(k, ln.getAttribute(k)); });
        g.setAttribute('id', id); g.setAttribute('gradientUnits', 'userSpaceOnUse');
        [['0', 'var(--brand)'], ['1', 'var(--mint,var(--brand))']].forEach(function (st) {
          var stop = document.createElementNS(NS, 'stop');
          stop.setAttribute('offset', st[0]); stop.setAttribute('style', 'stop-color:' + st[1]);
          g.appendChild(stop);
        });
        defs.appendChild(g);
        var lit = document.createElementNS(NS, 'path');
        lit.setAttribute('d', 'M' + ln.getAttribute('x1') + ' ' + ln.getAttribute('y1') + 'L' + ln.getAttribute('x2') + ' ' + ln.getAttribute('y2'));
        lit.setAttribute('class', 'orbit-lit');
        lit.setAttribute('pathLength', '1');
        lit.setAttribute('stroke', 'url(#' + id + ')');
        lit.setAttribute('stroke-dasharray', LEN + ' 2');
        lit.style.strokeDashoffset = LEN;
        svg.appendChild(lit);
        var phase = (i / n) * (1 - TRAVEL - 0.1) + 0.04;
        anims.push(lit.animate([
          { strokeDashoffset: LEN, opacity: 0, offset: 0 },
          { opacity: 1, offset: TRAVEL * 0.2 },
          { strokeDashoffset: -1, opacity: 1, offset: TRAVEL, easing: 'linear' },
          { strokeDashoffset: -1, opacity: 0, offset: 1 }
        ], { duration: PERIOD, delay: 1600 + phase * PERIOD, iterations: Infinity, easing: ease }));
        var chip = nodes[i] && nodes[i].querySelector('.icon-chip');
        if (chip) {
          var at = Math.min(0.92, phase + TRAVEL), cl = function (v) { return Math.min(1, Math.max(0, v)); };
          anims.push(chip.animate([
            { boxShadow: '0 0 0 0 transparent', offset: 0 },
            { boxShadow: '0 0 0 0 transparent', offset: cl(at - 0.02) },
            { boxShadow: '0 0 0 4px color-mix(in srgb, var(--brand) 32%, transparent)', offset: cl(at + 0.03) },
            { boxShadow: '0 0 0 0 transparent', offset: cl(at + 0.12) },
            { boxShadow: '0 0 0 0 transparent', offset: 1 }
          ], { duration: PERIOD, delay: 1600, iterations: Infinity }));
        }
      });
      if (core) {   /* the hub swells as the sweep starts */
        anims.push(core.animate([
          { boxShadow: 'var(--sh-card), 0 0 0 0 transparent', offset: 0 },
          { boxShadow: 'var(--sh-card), 0 0 0 8px color-mix(in srgb, var(--brand) 22%, transparent)', offset: 0.03 },
          { boxShadow: 'var(--sh-card), 0 0 0 0 transparent', offset: 0.14 },
          { boxShadow: 'var(--sh-card), 0 0 0 0 transparent', offset: 1 }
        ], { duration: PERIOD, delay: 1600, iterations: Infinity }));
      }
      function sync() {
        var run = onScreen && !document.hidden && !svg.closest('[data-swarm-hidden]');
        orbit.classList.toggle('is-live', run);
        anims.forEach(function (a) { if (run) a.play(); else a.pause(); });
      }
      anims.forEach(function (a) { a.pause(); });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; sync(); }, { rootMargin: '60px' }).observe(orbit);
      } else { onScreen = true; sync(); }
      document.addEventListener('visibilitychange', sync);
      if ('MutationObserver' in window) {
        new MutationObserver(sync).observe(orbit.closest('.orbit-wrap') || orbit, { subtree: true, attributes: true, attributeFilter: ['data-swarm-hidden'] });
        var hidden = svg.closest('[data-swarm-hidden]');
        if (hidden) new MutationObserver(sync).observe(hidden, { attributes: true, attributeFilter: ['data-swarm-hidden'] });
      }
    });
  })();

  /* ---- animated beam: SVG paths from each source node to a hub and from the hub to each result node.
     A lit segment (dash on a 0-1 pathLength) travels each path; inbound beams run first, the hub pulses as they land,
     then outbound beams run and their nodes glow on arrival. Rebuilt on resize (ResizeObserver), paused when off-screen
     or the tab is hidden, drawn static under reduced motion. Hover or focus a node to light just its beam. ---- */
  (function () {
    var boxes = [].slice.call(document.querySelectorAll('[data-beam]'));
    if (!boxes.length) return;
    var NS = 'http://www.w3.org/2000/svg', PERIOD = 5200, LEN = 0.26, TRAVEL = 0.4, uid = 0;
    var ease = 'cubic-bezier(.45,0,.2,1)';
    function el(name, attrs) {
      var n = document.createElementNS(NS, name);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      return n;
    }
    boxes.forEach(function (box) {
      var svg = box.querySelector('.beam-svg'), hub = box.querySelector('[data-beam-hub]');
      var ins = [].slice.call(box.querySelectorAll('[data-beam-from]'));
      var outs = [].slice.call(box.querySelectorAll('[data-beam-to]'));
      if (!svg || !hub || !ins.length || !outs.length) return;
      var anims = [], paths = [], onScreen = false, queued = false;

      /* point on a node's edge (r, l, t, b) in box coordinates: beams run edge to edge so the whole pulse is visible */
      function edge(n, b, side) {
        var r = n.getBoundingClientRect();
        var cx = r.left - b.left + r.width / 2, cy = r.top - b.top + r.height / 2;
        if (side === 'r') return { x: r.right - b.left, y: cy };
        if (side === 'l') return { x: r.left - b.left, y: cy };
        if (side === 't') return { x: cx, y: r.top - b.top };
        return { x: cx, y: r.bottom - b.top };
      }
      function route(a, b, vertical) {
        if (vertical) { var my = (a.y + b.y) / 2; return 'M' + a.x + ' ' + a.y + 'C' + a.x + ' ' + my + ' ' + b.x + ' ' + my + ' ' + b.x + ' ' + b.y; }
        var mx = (a.x + b.x) / 2;
        return 'M' + a.x + ' ' + a.y + 'C' + mx + ' ' + a.y + ' ' + mx + ' ' + b.y + ' ' + b.x + ' ' + b.y;
      }
      function hook(node, track) {
        var on = function () { track.classList.add('on'); }, off = function () { track.classList.remove('on'); };
        node.addEventListener('pointerenter', on); node.addEventListener('pointerleave', off);
      }
      function build() {
        queued = false;
        anims.forEach(function (a) { a.cancel(); }); anims = []; paths = [];
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        var b = box.getBoundingClientRect();
        if (!b.width || !b.height) return;
        svg.setAttribute('viewBox', '0 0 ' + b.width + ' ' + b.height);
        var vertical = getComputedStyle(box).getPropertyValue('--beam-axis').trim() === 'y';
        var defs = el('defs', {});
        svg.appendChild(defs);

        function beam(from, to, phase, node, endNode, needs) {
          var d = route(from, to, vertical), id = 'beam' + (uid++);
          var g = el('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: from.x, y1: from.y, x2: to.x, y2: to.y });
          g.appendChild(el('stop', { offset: '0', style: 'stop-color:var(--brand)' }));
          g.appendChild(el('stop', { offset: '1', style: 'stop-color:var(--mint,var(--brand))' }));
          defs.appendChild(g);
          var track = el('path', { d: d, class: 'beam-track', pathLength: 1 });
          var lit = el('path', { d: d, class: 'beam-lit', pathLength: 1, stroke: 'url(#' + id + ')', 'stroke-dasharray': LEN + ' 2' });
          svg.appendChild(track); svg.appendChild(lit);
          paths.push({ track: track, lit: lit, needs: needs, shown: false });
          if (node) hook(node, track);
          if (calm) { lit.style.strokeDasharray = 'none'; lit.style.opacity = '.5'; return; }
          lit.style.strokeDashoffset = LEN;
          anims.push(lit.animate([
            { strokeDashoffset: LEN, opacity: 0, offset: 0 },
            { opacity: 1, offset: TRAVEL * 0.15 },
            { strokeDashoffset: -1, opacity: 1, offset: TRAVEL, easing: 'linear' },
            { strokeDashoffset: -1, opacity: 0, offset: 1 }
          ], { duration: PERIOD, delay: phase * PERIOD, iterations: Infinity, easing: ease }));
          if (endNode) {   /* the node glows as the beam lands */
            var at = Math.min(0.9, phase + TRAVEL), cl = function (v) { return Math.min(1, Math.max(0, v)); };
            anims.push(endNode.animate([
              { boxShadow: '0 0 0 0 transparent', offset: 0 },
              { boxShadow: '0 0 0 0 transparent', offset: cl(at - 0.02) },
              { boxShadow: '0 0 0 4px color-mix(in srgb, var(--brand) 28%, transparent)', offset: cl(at + 0.03) },
              { boxShadow: '0 0 0 0 transparent', offset: cl(at + 0.12) },
              { boxShadow: '0 0 0 0 transparent', offset: 1 }
            ], { duration: PERIOD, iterations: Infinity }));
          }
        }
        var a = vertical ? ['b', 't', 'b', 't'] : ['r', 'l', 'r', 'l'];   /* in-node exit, hub entry, hub exit, out-node entry */
        var outStart = 0.46;
        if (vertical) {   /* stacked layout: one trunk beam per group, so beams never pass behind other nodes */
          beam(edge(ins[0].parentElement, b, 'b'), edge(hub, b, 't'), 0, null, null, ins.concat(hub));
          beam(edge(hub, b, 'b'), edge(outs[0].parentElement, b, 't'), outStart, null, null, [hub].concat(outs));
        } else {
          ins.forEach(function (n, i) { beam(edge(n, b, a[0]), edge(hub, b, a[1]), i * 0.04, n, null, [n, hub]); });
          outs.forEach(function (n, j) { beam(edge(hub, b, a[2]), edge(n, b, a[3]), outStart + j * 0.04, n, n, [hub, n]); });
        }
        refresh(true);
        if (!calm) {   /* hub pulse while the inbound beams land */
          var land = TRAVEL + 0.02, end = Math.min(0.9, TRAVEL + (vertical ? 0 : ins.length - 1) * 0.04 + 0.14);
          anims.push(hub.animate([
            { transform: 'scale(1)', offset: 0 }, { transform: 'scale(1)', offset: land },
            { transform: 'scale(1.07)', offset: (land + end) / 2 }, { transform: 'scale(1)', offset: end }, { transform: 'scale(1)', offset: 1 }
          ], { duration: PERIOD, iterations: Infinity }));
        }
        sync();
      }
      /* swarm-build hides each node and the hub until it has built them ([data-swarm-hidden]); a beam is only
         shown, and draws itself in, once both of its endpoints exist. Without swarm everything shows at once. */
      function built(n) { return !n.closest('[data-swarm-hidden]'); }
      function refresh(first) {
        paths.forEach(function (p) {
          if (p.shown) return;
          if (p.needs.every(built)) {
            p.shown = true;
            p.track.style.visibility = ''; p.lit.style.visibility = '';
            if (!first && !calm) {
              p.track.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 650, easing: ease });
            }
          } else {
            p.track.style.visibility = 'hidden'; p.lit.style.visibility = 'hidden';
          }
        });
      }
      function sync() {
        var run = onScreen && !document.hidden;
        anims.forEach(function (a) { if (run) a.play(); else a.pause(); });
      }
      function queue() { if (!queued) { queued = true; requestAnimationFrame(build); } }

      if ('ResizeObserver' in window) new ResizeObserver(queue).observe(box); else addEventListener('resize', queue);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; sync(); }, { rootMargin: '80px' }).observe(box);
      } else { onScreen = true; }
      document.addEventListener('visibilitychange', sync);
      if ('MutationObserver' in window) {
        new MutationObserver(function () { refresh(false); }).observe(box, { subtree: true, attributes: true, attributeFilter: ['data-swarm-hidden'] });
      }
      queue();
    });
  })();

  /* ---- one-shot entrances: fire once, then stop observing ---- */
  var els = document.querySelectorAll('[data-once]');
  if (!('IntersectionObserver' in window)) {
    els.forEach(function (e) { e.classList.add('run'); onRun(e); });
    return;
  }
  /* threshold 0 + bottom inset: a ratio threshold never fires on elements
     taller than the viewport divided by that ratio */
  var io = new IntersectionObserver(function (entries, obs) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('run');
      onRun(e.target);
      obs.unobserve(e.target);
    });
  }, { threshold: 0, rootMargin: '0px 0px -12% 0px' });
  els.forEach(function (e) { io.observe(e); });
})();
