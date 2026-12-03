/* Ticket belt: a conveyor of everyday IT problems drifts left. At the scanner line each card dissolves into a cloud of
   particles, and to the left of the line the same card shows the plain-text fix we wrote down for it. A counter on the
   line tracks the steps handled for you.
   MotionSites "Distill comparison", re-made in Cumulus: tokens for colour, DOM cards, real text, one 2D canvas for the
   dissolve, one requestAnimationFrame loop that sleeps when the belt is off screen. Hover slows the belt, drag scrubs it
   with inertia, dragging a card back to the right rebuilds it. Reduced motion: the belt stands still, drag still works. */
(function () {
  'use strict';
  var stage = document.querySelector('[data-belt]');
  if (!stage) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function row(k, v) { return '<div class="kc-row"><span>' + k + '</span><b>' + v + '</b></div>'; }
  var ITEMS = [
    { app: 'Inbox', tag: 'Suspicious', title: 'Password expires today',
      body: row('From', 'it-help@m1crosoft-support.co') + row('Asks you to', 'sign in to keep access') + row('Sent to', 'the whole team'),
      steps: ['blocked the sender everywhere', 'reset 2 passwords after clicks', 'checked MFA on both accounts', 'sent a short note to the team'] },
    { app: 'Device', tag: 'Down', title: 'Laptop will not start',
      body: row('Device', 'Finance laptop') + row('Since', 'last night’s update') + row('Stuck', 'month-end report'),
      steps: ['rolled the failed update back', 'rebuilt the profile from backup', 'checked disk encryption is on'] },
    { app: 'Backups', tag: 'Failed', title: 'Backup failed',
      body: row('Nightly backup', 'failed') + row('Last good copy', 'Friday') + row('Next run', 'tonight'),
      steps: ['found the full disk on the server', 'cleared old copies, re-ran backup', 'test-restored a file to confirm', 'set an alert for next time'] },
    { app: 'People', tag: 'Starts Monday', title: 'New joiner on Monday',
      body: row('Laptop', 'not set up') + row('Email', 'not created') + row('MFA', 'not enrolled'),
      steps: ['made the account and MFA', 'set up and encrypted the laptop', 'added the right shared drives', 'sent the login steps by chat', 'ticked the joiner checklist'] },
    { app: 'Access', tag: 'Pending', title: 'Can I open the payroll folder?',
      body: row('Requested by', 'Priya, Finance') + row('Wants', 'the payroll folder') + row('Approved by', 'nobody yet'),
      steps: ['asked the folder owner to approve', 'gave read access only', 'logged who approved, and when'] },
    { app: 'Network', tag: 'Flaky', title: 'Wi-Fi drops in meetings',
      body: row('Where', 'Meeting room 2') + row('Drops', 'during video calls') + row('Affects', 'guests and staff'),
      steps: ['found a channel clash nearby', 'moved the access point to a free one', 'tested a long video call'] }
  ];

  /* ---- build the DOM: code layer, card layer, canvas, scanner, counter ---- */
  var codes = document.createElement('div'), cardsEl = document.createElement('div');
  codes.className = 'belt-codes'; cardsEl.className = 'belt-cards';
  var cv = document.createElement('canvas');
  cv.className = 'belt-fx';
  var scan = document.createElement('div');
  scan.className = 'belt-scan';
  scan.innerHTML = '<b></b><i></i>';
  var badge = document.createElement('div');
  badge.className = 'belt-badge';
  badge.innerHTML = '<span>Handled for you</span><div class="belt-pill"><em></em><u></u></div>';
  var numEl = badge.querySelector('em'), pctEl = badge.querySelector('u');

  var cards = [], blocks = [];
  ITEMS.forEach(function (it, i) {
    var c = document.createElement('div');
    c.className = 'kc';
    c.innerHTML = '<div class="kc-top"><span>' + it.app + '</span><i>' + it.tag + '</i></div><h4>' + it.title + '</h4>' + it.body;
    cardsEl.appendChild(c);
    var k = document.createElement('div');
    k.className = 'kc-code';
    var left = 'ticket   ' + it.title.toLowerCase() + '\nstatus   resolved\n\nsteps\n' +
      it.steps.map(function (s, n) { return '  ' + (n + 1) + '  ' + s; }).join('\n') + '\n\nleft for you   0';
    var meta = '# kept on the ticket\n# ' + it.steps.length + ' steps\n# nothing to chase';
    k.innerHTML = '<pre></pre><pre class="meta"></pre>';
    k.children[0].textContent = left;
    k.children[1].textContent = meta;
    codes.appendChild(k);
    cards.push(c); blocks.push(k);
    it.n = it.steps.length;
  });
  stage.appendChild(codes); stage.appendChild(cardsEl); stage.appendChild(cv); stage.appendChild(scan); stage.appendChild(badge);
  var ctx = cv.getContext('2d');
  stage.classList.add('is-built');

  /* ---- palette and haze from CSS tokens (change with the audience) ---- */
  var pal = [], haze = '15,69,207';
  function readTheme() {
    var cs = getComputedStyle(stage);
    pal = [];
    for (var i = 0; i < 7; i++) pal.push(cs.getPropertyValue('--p' + i).trim() || '#2F7CF6');
    haze = cs.getPropertyValue('--haze').trim() || haze;
  }
  readTheme();
  document.addEventListener('audiencechange', readTheme);

  /* ---- geometry ---- */
  var W = 0, H = 0, cw = 0, ch = 0, gap = 0, top = 0, Lx = 0, dpr = 1, radius = 0, span = 0, period = 0;
  var N = cards.length;
  var off = 0, vel = 0, hover = 0, hoverTarget = 0, dragging = false, lastX = 0, lastT = 0;
  var inited = false;
  function measure() {
    var cs = getComputedStyle(stage);
    W = stage.clientWidth; H = stage.clientHeight;
    cw = cards[0].offsetWidth; ch = cards[0].offsetHeight;
    gap = cw * 0.12;
    top = parseFloat(cs.getPropertyValue('--top')) || 90;
    Lx = W / 2;
    span = cw + gap; period = span * N;
    radius = parseFloat(getComputedStyle(cards[0]).borderTopLeftRadius) || 20;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (!inited) { off = W / 2 - 0.62 * cw; inited = true; }
  }

  /* ---- particles: a hash makes every dot repeatable, so the dissolve is pinned to the card and travels with it ---- */
  function hash(a, b, c) {
    var h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  var sparks = [];
  var buckets = [[], [], [], [], [], [], []];
  var CELL = 3;

  function drawFx(t, dt, crossing) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var tw = Math.floor(t * 9);
    for (var c = 0; c < crossing.length; c++) {
      var k = crossing[c], x = k.x, cut = k.cut;
      if (x + cw <= Lx) continue;
      /* haze: a warm wash from the line into the card */
      var hw = Math.min(150, x + cw - Lx);
      if (hw > 0) {
        var g = ctx.createLinearGradient(Lx, 0, Lx + 150, 0);
        g.addColorStop(0, 'rgba(' + haze + ',.34)');
        g.addColorStop(1, 'rgba(' + haze + ',0)');
        ctx.fillStyle = g;
        ctx.save();
        if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, top, cw, ch, radius); ctx.clip(); }
        ctx.fillRect(Lx, top, hw, ch);
        ctx.restore();
      }
      /* dithered dots fixed to the card surface */
      var R = 0.3 * cw, rows = Math.ceil(ch / CELL);
      var g0 = Math.floor(cut / CELL), g1 = Math.min(Math.ceil((cut + R) / CELL), Math.ceil(cw / CELL));
      for (var b = 0; b < 7; b++) buckets[b].length = 0;
      for (var gx = g0; gx < g1; gx++) {
        var sx = x + gx * CELL, d = sx - Lx;
        if (d < 0) continue;
        var p = Math.pow(Math.max(0, 1 - d / R), 1.7);
        if (p <= 0.004) continue;
        for (var row = -5; row < rows + 5; row++) {
          var inside = row >= 0 && row < rows;
          var pp = inside ? p * 0.92 : p * 0.16 * Math.max(0, 1 - (row < 0 ? -row : row - rows + 1) / 5);
          if (hash(gx, row, k.i) >= pp) continue;
          if (!reduce && hash(gx, row, tw + 97) < 0.22) continue;
          var h2 = hash(row, gx, k.i + 31);
          var ci = d < 10 ? 4 + Math.floor(h2 * 3) : Math.floor(h2 * h2 * 7);
          var s = 1.1 + h2 * 1.7;
          var jx = reduce ? 0 : (hash(gx, row, 5) - 0.5) * 1.6, jy = reduce ? 0 : (hash(row, gx, 9) - 0.5) * 1.6;
          buckets[ci].push(sx + jx, top + row * CELL + jy, s);
        }
      }
      for (var q = 0; q < 7; q++) {
        var arr = buckets[q];
        if (!arr.length) continue;
        ctx.fillStyle = pal[q];
        ctx.beginPath();
        for (var m = 0; m < arr.length; m += 3) ctx.rect(arr[m], arr[m + 1], arr[m + 2], arr[m + 2]);
        ctx.fill();
      }
    }
    /* free sparks drift off the line like embers */
    if (!reduce && crossing.length) {
      for (var n = 0; n < 3; n++) {
        if (Math.random() < 0.7 && sparks.length < 90) {
          sparks.push({ x: Lx + Math.random() * 30, y: top - 10 + Math.random() * (ch + 20),
            vx: -30 + Math.random() * 70 + vel * 0.6, vy: (Math.random() - 0.5) * 50,
            s: 0.8 + Math.random() * 1.8, life: 0.3 + Math.random() * 0.8, c: pal[Math.floor(Math.random() * 7)] });
        }
      }
    }
    for (var i = sparks.length - 1; i >= 0; i--) {
      var sp = sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) { sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      ctx.globalAlpha = Math.min(1, sp.life * 2.2);
      ctx.fillStyle = sp.c;
      ctx.fillRect(sp.x, sp.y, sp.s, sp.s);
    }
    ctx.globalAlpha = 1;
  }

  /* ---- counter ---- */
  var shown = 0, curCard = -1;
  function fmt(n) { return String(Math.round(n)); }
  function setCounter(card, progress, dt) {
    if (!card) {
      numEl.textContent = '0 steps'; pctEl.textContent = '0 left for you'; shown = 0; curCard = -1;
      return;
    }
    var total = ITEMS[card.i].n;
    if (curCard !== card.i) { curCard = card.i; shown = total * progress; }
    var target = total * progress;
    shown += (target - shown) * Math.min(1, dt * 14);
    var done = Math.min(total, Math.round(shown));
    numEl.textContent = done + (done === 1 ? ' step' : ' steps');
    pctEl.textContent = (total - done) + ' left for you';
  }

  /* ---- frame ---- */
  var autoSpeed = 0, running = false, visible = false, lastFrame = 0, raf = 0;
  function mod(a, n) { return ((a % n) + n) % n; }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) { running = false; return; }
    var dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    autoSpeed = reduce ? 0 : -0.075 * window.innerWidth;
    hover += (hoverTarget - hover) * Math.min(1, dt * 4);
    if (!dragging) {
      var target = autoSpeed * (1 - 0.65 * hover);
      vel += (target - vel) * (1 - Math.exp(-2.2 * dt));
      off += vel * dt;
    }
    var crossing = [], current = null;
    for (var i = 0; i < N; i++) {
      var x = mod(off + i * span + span, period) - span;
      var cut = Math.max(0, Math.min(cw, Lx - x));
      var c = cards[i], k = blocks[i];
      c.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
      if (cut > 0) {
        c.style.clipPath = 'inset(0 0 0 ' + cut.toFixed(1) + 'px round 0 ' + radius + 'px ' + radius + 'px 0)';
        var mk = 'linear-gradient(90deg,transparent ' + cut.toFixed(1) + 'px,#000 ' + (cut + 26).toFixed(1) + 'px)';
        c.style.webkitMaskImage = mk; c.style.maskImage = mk;
        k.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
        k.style.clipPath = 'inset(0 ' + (cw - cut).toFixed(1) + 'px 0 0)';
        k.style.visibility = 'visible';
        crossing.push({ i: i, x: x, cut: cut });
        if (cut < cw) current = { i: i, progress: cut / cw };
      } else {
        c.style.clipPath = ''; c.style.webkitMaskImage = ''; c.style.maskImage = '';
        k.style.visibility = 'hidden';
      }
    }
    setCounter(current, current ? current.progress : 0, dt);
    drawFx(now / 1000, dt, crossing);
    /* keep going while the belt moves; a still belt (reduced motion) sleeps until you touch it */
    if (!reduce || dragging || Math.abs(vel) > 0.5 || sparks.length) raf = requestAnimationFrame(frame);
    else running = false;
  }
  function wake() {
    if (running || !visible || document.hidden) return;
    running = true; lastFrame = performance.now();
    raf = requestAnimationFrame(frame);
  }

  /* ---- input: hover slows, drag scrubs with inertia, sideways wheel pushes ---- */
  stage.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hoverTarget = 1; });
  stage.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hoverTarget = 0; });
  stage.addEventListener('pointerdown', function (e) {
    dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0;
    stage.classList.add('is-drag');
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    wake();
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var now = performance.now(), dx = e.clientX - lastX;
    off += dx;
    vel = (dx / Math.max(8, now - lastT)) * 1000 * 0.8 + vel * 0.2;
    lastX = e.clientX; lastT = now;
    wake();
  });
  function release() { dragging = false; stage.classList.remove('is-drag'); wake(); }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { vel += -e.deltaX * 6; wake(); }
  }, { passive: true });

  /* ---- lifecycle: measure, run only while visible ---- */
  if ('ResizeObserver' in window) new ResizeObserver(function () { measure(); wake(); }).observe(stage);
  else window.addEventListener('resize', function () { measure(); wake(); });
  measure();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) wake(); }, { rootMargin: '80px' }).observe(stage);
  } else { visible = true; }
  document.addEventListener('visibilitychange', wake);
  document.fonts && document.fonts.ready.then(function () { measure(); wake(); });
  frame(performance.now());
})();
