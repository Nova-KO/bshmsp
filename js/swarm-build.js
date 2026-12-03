/*
 * SwarmBuild: a swarm of cursors that rebuilds a page as the visitor scrolls, styled like
 * a design tool. Rulers, red guides, selection boxes with W × H badges, an I-beam that types,
 * a pen that draws lines between anchor points, and drag-duplicates for repeated items.
 *
 *   SwarmBuild.mount({ root: '#content' });
 *
 * Zero dependencies. The original DOM nodes are kept: text is blanked and retyped in place,
 * so event listeners on the page survive.
 *
 * Credit: the cursor artwork, the cursor palette and the editor-chrome values (ruler, guide,
 * badge and selection colours and sizes) come from Joel Califa's Swarm
 * (https://califa.github.io/swarm-site/), used with the author's permission. The engine
 * itself was written for this skill.
 */
(function (global) {
  'use strict';

  const BLUE = '#0D99FF';
  const RED = '#F24822';
  const ORANGE = '#FF8A00';
  const RULER = 20;
  const PALETTE = ['#F24E1E', '#A259FF', '#1ABCFE', '#0ACF83', '#FF7262', '#FFC700',
    '#9747FF', '#E8467C', '#14AE5C', '#0D99FF', '#FF8A00', '#00B5CE'];

  // Cursor artwork from Swarm. Every shape is drawn in a 28 × 28 box; HOTSPOT is the click point.
  const ARROW = 'M4.6 3.9 C4.2 3.1 4.9 2.4 5.7 2.8 L20.6 9.4 C21.5 9.8 21.4 11.1 20.4 11.3 L13.9 12.9 ' +
    'C13.4 13 13 13.4 12.9 13.9 L11.3 20.4 C11.1 21.4 9.8 21.5 9.4 20.6 Z';
  const IBEAM = 'M8.5 4.5 H10.5 Q12 4.5 12 6 Q12 4.5 13.5 4.5 H15.5 M12 6 V18 ' +
    'M8.5 19.5 H10.5 Q12 19.5 12 18 Q12 19.5 13.5 19.5 H15.5';
  const CROSS = 'M12 3.5 V20.5 M3.5 12 H20.5';
  const PLUS = 'M23 19.5 V26.5 M19.5 23 H26.5';
  const OUTLINE = 'stroke="#fff" stroke-width="1.5" stroke-linejoin="round"';
  const HOTSPOT = {
    arrow: [5, 3.5], dup: [5, 3.5], pen: [3, 3], 'pen-add': [3, 3],
    cross: [12, 12], ibeam: [12, 12], ew: [12, 12], ns: [12, 12]
  };

  function toolShape(tool, c) {
    const pen = `<path d="M17.4 10.6 L20.6 13.8 L13.8 20.6 L10.6 17.4 Z" fill="${c}" ${OUTLINE}/>` +
      `<path d="M3 3 L13.1 6.3 L17.4 10.6 L10.6 17.4 L6.3 13.1 Z" fill="${c}" ${OUTLINE}/>` +
      '<path d="M3.6 3.6 L8.9 8.9" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>' +
      '<circle cx="10.2" cy="10.2" r="1.75" fill="none" stroke="#fff" stroke-width="1.2"/>';
    switch (tool) {
      case 'dup':
        return `<path d="${ARROW}" transform="translate(4 3.5)" fill="#fff" stroke="${c}" stroke-width="1.3" stroke-linejoin="round"/>` +
          `<path d="${ARROW}" fill="${c}" ${OUTLINE}/>`;
      case 'pen':
        return pen;
      case 'pen-add':
        return pen + `<g stroke-linecap="round"><path d="${PLUS}" stroke="#fff" stroke-width="3.4"/>` +
          `<path d="${PLUS}" stroke="#1E1E1E" stroke-width="1.3"/></g>`;
      case 'cross':
        return `<g stroke-linecap="round"><path d="${CROSS}" stroke="#fff" stroke-width="3.6"/>` +
          `<path d="${CROSS}" stroke="${c}" stroke-width="1.5"/></g>`;
      case 'ibeam':
        return `<g fill="none" stroke-linecap="round"><path d="${IBEAM}" stroke="#fff" stroke-width="3.6"/>` +
          `<path d="${IBEAM}" stroke="${c}" stroke-width="1.5"/></g>`;
      case 'ew':
      case 'ns':
        return `<path d="M2.5 12 L7 7.5 V10.4 H17 V7.5 L21.5 12 L17 16.5 V13.6 H7 V16.5 Z"` +
          `${tool === 'ns' ? ' transform="rotate(90 12 12)"' : ''} fill="${c}" ${OUTLINE}/>`;
      default:
        return `<path d="${ARROW}" fill="${c}" ${OUTLINE}/>`;
    }
  }

  const STYLE = `
#swarm-ov{position:fixed;inset:0;pointer-events:none;z-index:2147483000;overflow:hidden;font:600 11px/1 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
#swarm-ov .sw-cursor{position:absolute;left:0;top:0;transform-origin:0 0;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.28));transition:opacity .4s ease;will-change:transform}
#swarm-ov .sw-cursor svg{display:block;overflow:visible}
#swarm-ov .sw-ruler{position:absolute;left:0;top:0;transition:transform .35s ease}
#swarm-ov .sw-ruler.top{transform:translateY(-100%)}
#swarm-ov .sw-ruler.left{transform:translateX(-100%)}
#swarm-ov.rulers-on .sw-ruler{transform:none}
#swarm-ov .sw-guide{position:absolute;left:0;top:${RULER}px;bottom:0;width:1px;transition:opacity .4s ease}
#swarm-ov .sw-guide i{display:block;width:1px;height:100%;background:${RED};transform-origin:top}
#swarm-ov .sw-sel{position:absolute;left:0;top:0;outline:1px solid ${BLUE};transition:opacity .3s ease}
#swarm-ov .sw-sel.ph{background:rgba(128,132,140,.16);border-radius:4px}
#swarm-ov .sw-h{position:absolute;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;background:#fff;border:1px solid ${BLUE};box-sizing:border-box}
#swarm-ov .sw-badge{position:absolute;left:50%;top:calc(100% + 8px);transform:translateX(-50%);background:${BLUE};color:#fff;padding:1px 4px;border-radius:2px;font:600 11px/16px Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
#swarm-ov .sw-caret{position:absolute;left:0;top:0;width:1px;background:currentColor;animation:sw-blink 1s steps(2,start) infinite}
@keyframes sw-blink{to{visibility:hidden}}
#swarm-ov .sw-pen{position:absolute;left:0;top:0;height:2px;background:${BLUE};transition:opacity .3s ease}
#swarm-ov .sw-anchor{position:absolute;left:-4px;top:-4px;width:8px;height:8px;border-radius:50%;background:#fff;border:1.5px solid ${BLUE};box-sizing:border-box;transition:opacity .3s ease}
#swarm-ov .sw-ghost{position:absolute;left:0;top:0;outline:1px solid ${ORANGE};background:rgba(255,122,26,.04);border-radius:4px;transition:opacity .3s ease}
#swarm-ov .sw-gap{position:absolute;left:0;top:0;transition:opacity .3s ease}
#swarm-ov .sw-gap span{position:absolute;background:${RED};color:#fff;padding:1px 4px;border-radius:2px;font:600 11px/16px Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
#swarm-ov .sw-logo{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);transition:opacity .5s ease}
#swarm-ov .sw-mark{width:64px;height:64px;border-radius:16px;background:rgba(128,132,140,.3);display:grid;place-items:center;font:800 32px/1 system-ui,sans-serif;color:rgba(255,255,255,.95)}
#swarm-ov img.sw-mark{background:none;object-fit:contain}
#swarm-ov .sw-hint{position:absolute;left:50%;top:calc(100% + 64px);transform:translateX(-50%);white-space:nowrap;font:500 11px/1 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:rgba(128,132,140,.95);animation:sw-pulse 2s ease-in-out infinite}
@keyframes sw-pulse{50%{opacity:.35}}
#swarm-ov .sw-out{opacity:0!important}
[data-swarm-hidden]{opacity:0!important;pointer-events:none!important}
[data-swarm-layer]{transition:opacity .3s ease}
[data-swarm-sweep]{clip-path:inset(0 0 100% 0)}
[data-swarm-sweep=go]{clip-path:inset(0);transition:clip-path .6s cubic-bezier(.2,.7,.2,1)}
`;

  const MEDIA = 'img,video,canvas,iframe,picture';
  // Icons (lucide arrows and the like) don't make a block media; only a real graphic does.
  const MIN_SVG = 48;
  // Layers taller than this many viewports are split into their children.
  const TALL = 1.5;
  const MAX_SPLIT = 4;
  // How often unlock is re-checked while building, so springs and pinned scenes are caught
  // even when no scroll event fires.
  const POLL_MS = 150;
  // A task that runs longer than this is finished instantly.
  const LAYER_TIMEOUT = 12000;
  // A layer that stays visible-but-gated this long, or at the end of the page, is revealed.
  const STUCK_MS = 20000;
  const STUCK_AT_END_MS = 1500;
  const MIN_OPACITY = 0.05;

  function hasMedia(n) {
    if (n.matches(MEDIA) || n.querySelector(MEDIA)) return true;
    const svgs = n.matches('svg') ? [n] : Array.from(n.querySelectorAll('svg'));
    return svgs.some((s) => {
      const r = s.getBoundingClientRect();
      return r.width >= MIN_SVG && r.height >= MIN_SVG;
    });
  }

  function el(tag, cls, parent) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  }

  function injectStyle() {
    if (document.getElementById('swarm-build-style')) return;
    const s = el('style');
    s.id = 'swarm-build-style';
    s.textContent = STYLE;
    document.head.appendChild(s);
  }

  function toolSvg(tool, color) {
    const [hx, hy] = HOTSPOT[tool] || HOTSPOT.arrow;
    return `<svg width="28" height="28" viewBox="0 0 28 28" style="transform:translate(${-hx}px,${-hy}px)">` +
      `${toolShape(tool, color)}</svg>`;
  }

  // card: drawn box with handles; line: pen stroke; media: box then a top-down sweep; text: typed.
  function guessType(n) {
    const own = n.dataset.swarm;
    if (own) return own === 'fade' ? 'media' : own;
    if (hasMedia(n)) return 'media';
    const r = n.getBoundingClientRect();
    if (n.tagName === 'HR' || r.height <= 4) return 'line';
    const cs = getComputedStyle(n);
    const fill = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    const boxed = parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderLeftWidth) > 0;
    if (fill || boxed) return 'card';
    if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0) return 'line';
    return 'text';
  }

  // Which edge a line-type layer's rule sits on.
  function lineEdge(n) {
    if (n.getBoundingClientRect().height <= 4) return 'middle';
    const cs = getComputedStyle(n);
    if (parseFloat(cs.borderTopWidth) > 0) return 'top';
    if (parseFloat(cs.borderBottomWidth) > 0) return 'bottom';
    return 'top';
  }

  function signature(n) {
    return `${n.tagName}.${Array.from(n.classList).sort().join('.')}#${n.children.length}`;
  }

  function textNodes(n) {
    const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT, {
      acceptNode(t) {
        const p = t.parentElement;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return t.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const out = [];
    while (walker.nextNode()) out.push(walker.currentNode);
    return out;
  }

  function caretPoint(node) {
    // React or framer can swap a text node out mid-build; park the caret off screen then.
    if (!node.isConnected || !node.parentElement) return { x: -100, top: -100, h: 0 };
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    const r = range.getClientRects()[0];
    if (r && r.height) return { x: r.right, top: r.top, h: r.height };
    const pr = node.parentElement.getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(node.parentElement).fontSize) || 16;
    return { x: pr.left, top: pr.top, h: fs * 1.15 };
  }

  function sizeCanvas(cv, w, h, dpr) {
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
    }
  }

  function mount(options) {
    const opts = Object.assign({
      root: null,
      agents: 16,
      speed: 1,
      start: 'scroll',
      autoStart: null,
      logo: 'favicon',
      hint: 'Scroll to build',
      rulers: true,
      guides: false,
      finale: 'flock',
      exit: true,
      follow: true,
      followIdle: 2500,
      scroller: global
    }, options || {});

    // A selector root is re-queried as the page changes, so sections that mount later
    // (lazy imports, data that arrives after a fetch) join the build.
    const liveRoots = typeof opts.root === 'string';
    const findRoots = () => (liveRoots
      ? Array.from(document.querySelectorAll(opts.root))
      : [].concat(opts.root || []).filter((n) => n && n.isConnected));
    let containers = findRoots();
    if (!containers.length) throw new Error('SwarmBuild: root not found');

    const noop = () => {};
    const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return { ready: Promise.resolve(), replay: noop, setSpeed: noop, tour: noop, destroy: noop };

    injectStyle();
    const scroller = opts.scroller || global;
    const isWindow = scroller === global;
    const scrollX = () => (isWindow ? global.scrollX : scroller.scrollLeft);
    const scrollY = () => (isWindow ? global.scrollY : scroller.scrollTop);
    const viewBottom = () => (isWindow ? global.innerHeight : scroller.getBoundingClientRect().bottom);

    let speed = opts.speed;
    let runId = 0;
    let phase = 'intro';
    let destroyed = false;
    let queue = [];
    let layers = [];
    let workers = 0;
    let lastPoll = 0;
    let pointer = null;
    let lastBusy = 0;
    let tourOn = false;
    let disarm = noop;
    let logo = null;
    let logoPos = { x: 0, y: 0 };
    let resolveReady = noop;
    const ready = new Promise((r) => { resolveReady = r; });
    const fxList = new Set();
    const guides = [];

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const pause = (ms) => wait(ms / speed);
    const rand = (a, b) => a + Math.random() * (b - a);
    const rectOf = (n) => n.getBoundingClientRect();

    // Each direct child of a root is a layer. A root nested inside another root is not a
    // layer itself; its children are. A child that wraps a root, or is much taller than the
    // viewport, is split into its children too, so no two layers share text and no layer
    // has to be built as one giant box.
    // Whether a block was split for being tall is decided once, the first time it is seen,
    // so a later resize or image load never re-cuts a section that is already built.
    const tallMemo = new WeakMap();
    const isTall = (n, depth) => {
      if (!tallMemo.has(n)) {
        tallMemo.set(n, Boolean(!n.dataset.swarm && n.children.length && depth < MAX_SPLIT &&
          n.getBoundingClientRect().height > global.innerHeight * TALL));
      }
      return tallMemo.get(n);
    };

    function layerEls() {
      const out = [];
      const visit = (parent, depth) => {
        Array.from(parent.children).forEach((n) => {
          if (/^(SCRIPT|STYLE|TEMPLATE|LINK|NOSCRIPT)$/.test(n.tagName)) return;
          if (n.dataset.swarm === 'skip' || containers.includes(n)) return;
          if (containers.some((c) => n.contains(c))) { visit(n, depth); return; }
          if (isTall(n, depth)) { visit(n, depth + 1); return; }
          out.push(n);
        });
      };
      containers.forEach((c) => visit(c, 0));
      return Array.from(new Set(out))
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    }

    // The block whose scrolling decides when a layer has been passed. Inside a pinned
    // (sticky) scene, transforms move layers above the screen and back again, so the
    // scene's own track counts, not the layer.
    function flowAnchor(n) {
      for (let e = n; e && e !== document.body; e = e.parentElement) {
        if (getComputedStyle(e).position === 'sticky') return e.parentElement || e;
      }
      return n;
    }

    function makeLayer(n) {
      return {
        el: n, i: 0, type: guessType(n), sig: signature(n), edge: lineEdge(n),
        nodes: [], texts: [], state: 'pending', seenAt: 0, forced: false, anchor: flowAnchor(n)
      };
    }

    // Read the text and the shape when the build starts, not at mount: the page may have
    // re-rendered in between.
    function capture(L) {
      L.nodes = textNodes(L.el);
      L.texts = L.nodes.map((t) => t.textContent);
      L.type = guessType(L.el);
      L.sig = signature(L.el);
      L.edge = lineEdge(L.el);
    }

    // Hiding uses data attributes rather than classes: React rewrites className whenever a
    // component re-renders, which would silently un-hide a layer. Hidden layers are inert,
    // so nothing inside them can be clicked or focused before they are built.
    function hide(L) {
      L.el.setAttribute('data-swarm-layer', '');
      L.el.setAttribute('data-swarm-hidden', '');
      if (!L.el.inert) { L.el.inert = true; L.inerted = true; }
    }

    function show(L) {
      L.el.removeAttribute('data-swarm-hidden');
      if (L.inerted) { L.el.inert = false; L.inerted = false; }
    }

    const isHidden = (L) => L.el.hasAttribute('data-swarm-hidden');

    function unhide(L) {
      L.el.style.minHeight = '';
      show(L);
      ['data-swarm-layer', 'data-swarm-sweep'].forEach((a) => L.el.removeAttribute(a));
    }

    // Puts back any text that a cancelled or timed-out typing left half done. Text that
    // something else rewrote in the meantime is left alone.
    function restoreText(L) {
      L.nodes.forEach((t, k) => {
        const full = L.texts[k];
        if (t.isConnected && t.textContent !== full && full.startsWith(t.textContent)) t.textContent = full;
      });
    }

    const remaining = () => layers.some((L) => L.state !== 'done');

    const ov = el('div', '', document.body);
    ov.id = 'swarm-ov';
    const guideLayer = el('div', '', ov);
    const fxLayer = el('div', '', ov);
    const leftRuler = el('canvas', 'sw-ruler left', opts.rulers ? ov : null);
    const topRuler = el('canvas', 'sw-ruler top', opts.rulers ? ov : null);
    const cursorLayer = el('div', '', ov);

    function setTool(a, tool) {
      if (a.tool === tool) return;
      a.tool = tool;
      a.node.innerHTML = toolSvg(tool, a.color);
    }

    const agents = Array.from({ length: opts.agents }, (_, i) => {
      const a = {
        node: el('div', 'sw-cursor', cursorLayer), color: PALETTE[i % PALETTE.length],
        x: global.innerWidth / 2, y: global.innerHeight / 2, vx: 0, vy: 0, tx: 0, ty: 0,
        rot: 0, press: 1, pressTo: 1, tool: '', busy: false, point: null, mode: 'school',
        ax: 0, ay: 0, orbit: 75, avoid: 0, jit: Math.random() * 2 - 1, seed: Math.random() * 100
      };
      setTool(a, 'arrow');
      return a;
    });

    // The pointer counts as moving until it has rested for `followIdle` ms or left the page.
    const onPointer = (e) => { pointer = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const onPointerLeave = () => { if (pointer) pointer.t = -Infinity; };
    global.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);

    // ---- Overlay effects. Each one re-reads its target's rect every frame, so it follows scrolling.

    // rectFn returns the box to draw, in viewport coordinates.
    function selFx(rectFn, { badge = false, handles = false, placeholder = false } = {}) {
      const box = el('div', 'sw-sel' + (placeholder ? ' ph' : ''), fxLayer);
      const hs = handles ? [0, 1, 2, 3].map(() => el('div', 'sw-h', box)) : [];
      const bd = badge ? el('div', 'sw-badge', box) : null;
      const fx = {
        p: 0, showHandles: false,
        // Only boxes with handles show on the rulers, as in Swarm.
        get band() { return fx.showHandles; },
        rect() {
          const r = rectFn();
          return { left: r.left, top: r.top, right: r.left + r.width * fx.p, bottom: r.top + r.height * fx.p };
        },
        update() {
          const r = rectFn();
          const w = r.width * fx.p;
          const h = r.height * fx.p;
          box.style.transform = `translate(${r.left}px,${r.top}px)`;
          box.style.width = w + 'px';
          box.style.height = h + 'px';
          if (bd) bd.textContent = `${Math.round(w)} × ${Math.round(h)}`;
          hs.forEach((hn, k) => {
            hn.style.display = fx.showHandles ? 'block' : 'none';
            hn.style.left = (k % 2 ? w : 0) + 'px';
            hn.style.top = (k > 1 ? h : 0) + 'px';
          });
        },
        hideBadge() { if (bd) bd.style.display = 'none'; },
        unfill() { box.classList.remove('ph'); },
        remove() {
          fxList.delete(fx);
          box.classList.add('sw-out');
          setTimeout(() => box.remove(), 320);
        }
      };
      fxList.add(fx);
      fx.update();
      return fx;
    }

    function caretFx() {
      const c = el('div', 'sw-caret', fxLayer);
      const fx = {
        node: null, band: false,
        update() {
          if (!fx.node || !fx.node.parentElement) return;
          const p = caretPoint(fx.node);
          c.style.transform = `translate(${p.x}px,${p.top}px)`;
          c.style.height = p.h + 'px';
          // The caret takes the colour of the text being typed.
          if (fx.colorOf !== fx.node) {
            fx.colorOf = fx.node;
            c.style.color = getComputedStyle(fx.node.parentElement).color;
          }
        },
        remove() { fxList.delete(fx); c.remove(); }
      };
      fxList.add(fx);
      return fx;
    }

    const lineY = (q, edge) => {
      if (edge === 'middle') return q.top + q.height / 2;
      if (edge === 'bottom') return q.bottom - 0.5;
      return q.top;
    };

    function penFx(target, edge) {
      const line = el('div', 'sw-pen', fxLayer);
      const a1 = el('div', 'sw-anchor', fxLayer);
      const a2 = el('div', 'sw-anchor', fxLayer);
      const fx = {
        p: 0, band: false,
        ends() {
          const r = rectOf(target);
          return { x1: r.left, x2: r.left + r.width * fx.p, y: lineY(r, edge) };
        },
        rect() { const e = fx.ends(); return { left: e.x1, top: e.y, right: e.x2, bottom: e.y + 1 }; },
        update() {
          const e = fx.ends();
          line.style.transform = `translate(${e.x1}px,${e.y - 1}px)`;
          line.style.width = Math.max(0, e.x2 - e.x1) + 'px';
          a1.style.transform = `translate(${e.x1}px,${e.y}px)`;
          a2.style.transform = `translate(${e.x2}px,${e.y}px)`;
          a2.style.display = fx.p >= 1 ? 'block' : 'none';
        },
        remove() {
          fxList.delete(fx);
          [line, a1, a2].forEach((n) => n.classList.add('sw-out'));
          setTimeout(() => [line, a1, a2].forEach((n) => n.remove()), 320);
        }
      };
      fxList.add(fx);
      fx.update();
      return fx;
    }

    // A ghost of the master dragged to the duplicate's slot, with the spacing measured in red.
    function dupFx(master, target) {
      const ghost = el('div', 'sw-ghost', fxLayer);
      const gap = el('div', 'sw-gap', fxLayer);
      const label = el('span', '', gap);
      const fx = {
        p: 0, band: true,
        geom() {
          const m = rectOf(master);
          const t = rectOf(target);
          return { m, t, x: m.left + (t.left - m.left) * fx.p, y: m.top + (t.top - m.top) * fx.p, w: t.width, h: t.height };
        },
        rect() { const q = fx.geom(); return { left: q.x, top: q.y, right: q.x + q.w, bottom: q.y + q.h }; },
        update() {
          const q = fx.geom();
          ghost.style.transform = `translate(${q.x}px,${q.y}px)`;
          ghost.style.width = q.w + 'px';
          ghost.style.height = q.h + 'px';
          const below = q.t.top >= q.m.bottom - 1;
          const len = below ? q.y - q.m.bottom : q.x - q.m.right;
          gap.style.display = len > 2 ? 'block' : 'none';
          label.textContent = String(Math.round(len));
          if (below) {
            gap.style.transform = `translate(${q.x + q.w / 2}px,${q.m.bottom}px)`;
            gap.style.width = '0';
            gap.style.height = len + 'px';
            gap.style.borderTop = 'none';
            gap.style.borderLeft = `1px solid ${RED}`;
            label.style.left = '18px';
            label.style.top = '50%';
            label.style.transform = 'translateY(-50%)';
          } else {
            gap.style.transform = `translate(${q.m.right}px,${q.y + q.h / 2}px)`;
            gap.style.height = '0';
            gap.style.width = len + 'px';
            gap.style.borderLeft = 'none';
            gap.style.borderTop = `1px solid ${RED}`;
            label.style.left = '50%';
            label.style.top = '8px';
            label.style.transform = 'translateX(-50%)';
          }
        },
        remove() {
          fxList.delete(fx);
          [ghost, gap].forEach((n) => n.classList.add('sw-out'));
          setTimeout(() => [ghost, gap].forEach((n) => n.remove()), 320);
        }
      };
      fxList.add(fx);
      fx.update();
      return fx;
    }

    // A red vertical guide that drops from the ruler at a shared left edge.
    function addGuide(pageX) {
      if (!opts.guides || guides.length >= 6) return;
      if (guides.some((g) => Math.abs(g.pageX - pageX) < 6)) return;
      const node = el('div', 'sw-guide', guideLayer);
      const line = el('i', '', node);
      line.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 380 / speed, easing: 'ease-out' });
      guides.push({ pageX, node });
    }

    // ---- Rulers, drawn on canvas each frame while visible.

    function drawRulers(W, H) {
      const dpr = global.devicePixelRatio || 1;
      sizeCanvas(topRuler, W, RULER, dpr);
      sizeCanvas(leftRuler, RULER, H, dpr);
      const bands = [];
      fxList.forEach((f) => { if (f.band) bands.push(f.rect()); });
      const sx = scrollX();
      const sy = scrollY();

      const RULER_BG = '#2C2C2C';
      const RULER_EDGE = '#3A3A3A';
      const TICK = '#5E5E5E';
      const LABEL = '#8C8C8C';
      const BAND = 'rgba(13,153,255,0.22)';
      const FONT = '500 9px Inter, system-ui, sans-serif';

      // Top ruler: page x coordinates, a major tick every 100 and a minor tick every 50.
      let c = topRuler.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = RULER_BG;
      c.fillRect(0, 0, W, RULER);
      c.fillStyle = BAND;
      bands.forEach((r) => c.fillRect(r.left, 0, Math.max(1, r.right - r.left), RULER));
      c.font = FONT;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.strokeStyle = TICK;
      c.fillStyle = LABEL;
      c.beginPath();
      for (let x = Math.floor(sx / 100) * 100; x - sx < W; x += 50) {
        const vx = Math.round(x - sx) + 0.5;
        const major = x % 100 === 0;
        c.moveTo(vx, major ? 13 : 16);
        c.lineTo(vx, RULER);
        if (major) c.fillText(String(x), vx + 3, 11);
      }
      c.stroke();
      c.fillStyle = BLUE;
      bands.forEach((r) => c.fillText(String(Math.round(r.left + sx)), r.left + 3, 11));
      guides.forEach((g) => {
        const vx = Math.round(g.pageX - sx) + 0.5;
        c.strokeStyle = RED;
        c.beginPath();
        c.moveTo(vx, 0);
        c.lineTo(vx, RULER);
        c.stroke();
        c.fillStyle = RED;
        c.fillText(String(Math.round(g.pageX)), vx + 4, 11);
      });
      c.fillStyle = RULER_EDGE;
      c.fillRect(0, RULER - 1, W, 1);

      // Left ruler: page y coordinates, labels turned to read upwards.
      c = leftRuler.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = RULER_BG;
      c.fillRect(0, 0, RULER, H);
      c.fillStyle = BAND;
      bands.forEach((r) => c.fillRect(0, r.top, RULER, Math.max(1, r.bottom - r.top)));
      c.font = FONT;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.strokeStyle = TICK;
      c.fillStyle = LABEL;
      c.beginPath();
      for (let y = Math.floor(sy / 100) * 100; y - sy < H; y += 50) {
        const vy = Math.round(y - sy) + 0.5;
        const major = y % 100 === 0;
        c.moveTo(major ? 13 : 16, vy);
        c.lineTo(RULER, vy);
        if (major) {
          c.save();
          c.translate(11, vy - 3);
          c.rotate(-Math.PI / 2);
          c.fillText(String(y), 0, 0);
          c.restore();
        }
      }
      c.stroke();
      c.fillStyle = RULER_EDGE;
      c.fillRect(RULER - 1, 0, 1, H);
    }

    // ---- The swarm. Springs pull each cursor to its target; idle cursors keep apart.

    // ---- Flocking for free cursors. Tuned to the measured behaviour of Swarm's swarm: a tight,
    // aligned school that cruises at about 100 px/s, circles its anchor counter-clockwise,
    // chases the anchor when it moves, and keeps clear of the mouse.

    const SCHOOL_CRUISE = 110;
    const SCHOOL_MIN = 80;
    const SCHOOL_COHESION = 2;
    const SCHOOL_ALIGN = 0.35;
    const SCHOOL_WANDER = 40;
    const SCHOOL_MAX = 560;
    const SCHOOL_REACH = 120;
    const MOUSE_ORBIT = 45;
    const SCHOOL_SPACE = 16;

    // tight: a close school (the intro around the mark). Otherwise a looser cloud that
    // circulates around its anchor, which is how the swarm sits around the mouse.
    function school(a, x, y, orbit, avoid, tight) {
      a.mode = 'school';
      a.ax = x;
      a.ay = y;
      a.orbit = orbit;
      a.avoid = avoid;
      a.cohesion = tight ? SCHOOL_COHESION : SCHOOL_COHESION * 0.3;
      a.align = tight ? SCHOOL_ALIGN : SCHOOL_ALIGN * 0.5;
      a.vary = tight ? 0.25 : 1;
    }

    function schoolForce(a, t) {
      const rx = a.x - a.ax;
      const ry = a.y - a.ay;
      const d = Math.hypot(rx, ry) || 0.001;
      const nx = rx / d;
      const ny = ry / d;
      // Each cursor has its own orbit radius and pace, plus a slow wander, so the school
      // keeps reshaping instead of holding one formation.
      const orbit = a.orbit + (a.jit * 18 + Math.sin(t * (0.6 + a.jit * 0.25) + a.seed) * 14) * a.vary;
      const cruise = SCHOOL_CRUISE * (1 + a.jit * 0.12 * a.vary);
      const wander = SCHOOL_WANDER * a.vary;
      // Swim counter-clockwise around the anchor, pulled back toward the orbit radius.
      const pull = Math.max(-300, Math.min(520, (d - orbit) * 3));
      let dvx = -ny * cruise - nx * pull + Math.sin(t * 1.3 + a.seed) * wander;
      let dvy = nx * cruise - ny * pull + Math.cos(t * 1.1 + a.seed * 1.7) * wander;

      // Stay with the school: steer toward nearby cursors and match their heading.
      let cx = 0;
      let cy = 0;
      let vx = 0;
      let vy = 0;
      let k = 0;
      for (const b of agents) {
        if (b === a || b.mode !== 'school') continue;
        const ox = b.x - a.x;
        const oy = b.y - a.y;
        const od = Math.hypot(ox, oy);
        if (od > SCHOOL_REACH) continue;
        cx += b.x;
        cy += b.y;
        vx += b.vx;
        vy += b.vy;
        k += 1;
        if (od > 0.01 && od < SCHOOL_SPACE) {
          const push = (SCHOOL_SPACE - od) * 40;
          dvx -= (ox / od) * push;
          dvy -= (oy / od) * push;
        }
      }
      if (k) {
        dvx += (cx / k - a.x) * a.cohesion;
        dvy += (cy / k - a.y) * a.cohesion;
        dvx = dvx * (1 - a.align) + (vx / k) * a.align;
        dvy = dvy * (1 - a.align) + (vy / k) * a.align;
      }

      // Give the anchor (the mouse or the mark) some room.
      if (a.avoid && d < a.avoid) {
        dvx += nx * (a.avoid - d) * 12;
        dvy += ny * (a.avoid - d) * 12;
      }
      return [(dvx - a.vx) * 5, (dvy - a.vy) * 5];
    }

    let last = performance.now();
    function tick(now) {
      if (destroyed) return;
      // Scheduled first, so an error later in the frame can't stop the loop for good.
      global.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const W = global.innerWidth;
      const H = global.innerHeight;
      // Free cursors swarm the mouse whenever it moves, in any phase, whether or not
      // the page has finished building. Busy cursors keep working.
      const following = opts.follow && pointer && now - pointer.t < opts.followIdle;

      agents.forEach((a) => {
        if (a.busy && a.point) {
          const p = a.point();
          a.tx = p.x;
          a.ty = p.y;
          a.mode = 'work';
        } else if (phase === 'intro') {
          // The intro school circles the mark, or the mouse while the mouse is moving.
          school(a, following ? pointer.x : logoPos.x, following ? pointer.y : logoPos.y, following ? MOUSE_ORBIT : 75, 40, !following);
        } else if (following && (phase === 'build' || opts.finale === 'flock')) {
          school(a, pointer.x, pointer.y, MOUSE_ORBIT, 40, false);
        } else if (opts.exit) {
          // Not needed: leave by the nearest side edge and wait just off screen.
          if (a.mode !== 'park') {
            a.parkSide = a.x < W / 2 ? -1 : 1;
            a.parkY = Math.min(H - 30, Math.max(30, a.y));
          }
          a.tx = a.parkSide < 0 ? -60 : W + 60;
          a.ty = a.parkY;
          a.mode = 'park';
        } else if (phase === 'done' && opts.finale === 'flock') {
          school(a, pointer ? pointer.x : W / 2, pointer ? pointer.y : H / 2, MOUSE_ORBIT, 40, false);
        } else {
          school(a, W / 2, H / 2, Math.min(W, H) * 0.22, 0, false);
        }
      });

      let remaining = dt * speed;
      while (remaining > 1e-6) {
        const h = Math.min(remaining, 1 / 120);
        remaining -= h;
        for (const a of agents) {
          let ax;
          let ay;
          if (a.mode === 'school') {
            [ax, ay] = schoolForce(a, now / 1000);
          } else {
            // Working and parking cursors ride a critically damped spring to their target.
            const k = a.mode === 'work' ? 320 : 50;
            const c = 2 * Math.sqrt(k);
            ax = (a.tx - a.x) * k - a.vx * c;
            ay = (a.ty - a.y) * k - a.vy * c;
          }
          a.vx += ax * h;
          a.vy += ay * h;
          const v = Math.hypot(a.vx, a.vy);
          const top = a.mode === 'school' ? SCHOOL_MAX : 5000;
          if (v > top) {
            a.vx *= top / v;
            a.vy *= top / v;
          } else if (a.mode === 'school' && v > 0.01 && v < SCHOOL_MIN) {
            a.vx *= SCHOOL_MIN / v;
            a.vy *= SCHOOL_MIN / v;
          }
        }
        for (const a of agents) {
          a.x += a.vx * h;
          a.y += a.vy * h;
        }
      }

      for (const a of agents) {
        // A moving arrow turns to face its heading; tools and working cursors stay upright.
        const v = Math.hypot(a.vx, a.vy);
        let want = 0;
        if (a.tool === 'arrow' && a.mode !== 'work') want = v > 30 ? Math.atan2(a.vy, a.vx) + (3 * Math.PI) / 4 : a.rot;
        const diff = Math.atan2(Math.sin(want - a.rot), Math.cos(want - a.rot));
        a.rot += diff * Math.min(1, dt * 14);
        a.press += (a.pressTo - a.press) * Math.min(1, dt * 20);
        a.node.style.transform = `translate3d(${a.x}px,${a.y}px,0) rotate(${a.rot}rad) scale(${a.press})`;
      }

      fxList.forEach((f) => {
        try { f.update(); } catch (e) { f.remove(); }
      });
      if (phase === 'build' && now - lastPoll > POLL_MS) {
        lastPoll = now;
        unlockVisible();
      }
      const sx = scrollX();
      guides.forEach((g) => { g.node.style.transform = `translateX(${g.pageX - sx}px)`; });
      if (opts.rulers) {
        if (agents.some((a) => a.busy)) lastBusy = now;
        const on = phase === 'build' && now - lastBusy < 700;
        ov.classList.toggle('rulers-on', on);
        if (on || ov.classList.contains('rulers-on')) drawRulers(W, H);
      }
    }

    // ---- Tasks. Each returns true when the layer is finished, false if the run was cancelled.

    function tween(ms, onP, gen) {
      return new Promise((resolve) => {
        const begin = performance.now();
        const dur = ms / speed;
        const step = (now) => {
          if (gen !== runId || destroyed) { resolve(false); return; }
          const p = Math.min(1, (now - begin) / dur);
          onP(p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
          if (p < 1) global.requestAnimationFrame(step);
          else resolve(true);
        };
        global.requestAnimationFrame(step);
      });
    }

    function goTo(a, fn, gen, timeout = 1500) {
      a.point = fn;
      return new Promise((resolve) => {
        const begin = performance.now();
        const check = (now) => {
          if (gen !== runId || destroyed) { resolve(false); return; }
          const p = fn();
          if (Math.hypot(p.x - a.x, p.y - a.y) < 4 || now - begin > timeout / speed) { resolve(true); return; }
          global.requestAnimationFrame(check);
        };
        global.requestAnimationFrame(check);
      });
    }

    function reveal(L, sweep) {
      if (L.forced) return;
      show(L);
      // Drop the fade once it has played, so the page's own opacity animations on this
      // element are not slowed by it afterwards.
      setTimeout(() => { if (!isHidden(L)) L.el.removeAttribute('data-swarm-layer'); }, 800);
      if (!sweep) return;
      L.el.setAttribute('data-swarm-sweep', '');
      void L.el.offsetWidth;
      L.el.setAttribute('data-swarm-sweep', 'go');
      setTimeout(() => L.el.removeAttribute('data-swarm-sweep'), 700);
    }

    // Blanks the layer's own text nodes and types them back in, keeping the original nodes.
    async function typeLayer(a, L, gen, anchor) {
      // The layer may have been settled while this task was still on its way here.
      if (L.forced) return false;
      if (!L.nodes.length) { reveal(L); return gen === runId; }
      const total = L.texts.reduce((s, x) => s + x.length, 0);
      const chunk = Math.max(1, Math.round(total / 90));
      L.el.style.minHeight = rectOf(L.el).height + 'px';
      L.nodes.forEach((t) => { t.textContent = ''; });
      reveal(L);
      setTool(a, 'ibeam');
      a.point = anchor;
      const caret = caretFx();
      for (let k = 0; k < L.nodes.length; k += 1) {
        const node = L.nodes[k];
        const full = L.texts[k];
        caret.node = node;
        let expect = '';
        for (let c = 0; c < full.length; c += chunk) {
          if (gen !== runId || destroyed || L.forced) {
            caret.remove();
            restoreText(L);
            L.el.style.minHeight = '';
            return false;
          }
          // Something else (React, framer) rewrote or removed this node: let it win.
          if (!node.isConnected || node.textContent !== expect) break;
          expect = full.slice(0, c + chunk);
          node.textContent = expect;
          await pause(rand(14, 28));
        }
        if (node.isConnected && node.textContent === expect) node.textContent = full;
      }
      caret.remove();
      L.el.style.minHeight = '';
      return gen === runId;
    }

    function typeOrSweep(a, L, gen) {
      const chars = L.texts.reduce((s, x) => s + x.length, 0);
      if (!chars || chars > 600) {
        reveal(L, true);
        return pause(500).then(() => gen === runId);
      }
      return typeLayer(a, L, gen, () => {
        const q = rectOf(L.el);
        return { x: q.right - 10, y: q.bottom - 12 };
      });
    }

    // The master for a repeated item is the nearest earlier sibling with the same shape.
    // Wait briefly for it to finish, so copies cascade down the list one after another.
    async function waitForMaster(L, gen) {
      let M = null;
      for (let j = L.i - 1; j >= Math.max(0, L.i - 6); j -= 1) {
        const C = layers[j];
        if (C && C.el.parentElement === L.el.parentElement && C.sig === L.sig && C.type === L.type) { M = C; break; }
      }
      if (!M || !M.el.isConnected) return null;
      const begin = performance.now();
      while (M.state !== 'done') {
        if (gen !== runId || destroyed || L.forced || M.state === 'pending' ||
          performance.now() - begin > 2500 / speed) return null;
        await wait(60);
      }
      return M;
    }

    // A rect that hugs the layer's text, kept relative to the layer so it follows scrolling.
    function textRectFn(L) {
      const range = document.createRange();
      range.selectNodeContents(L.el);
      const b = range.getBoundingClientRect();
      const r = rectOf(L.el);
      if (!b.width || !b.height) return () => rectOf(L.el);
      const off = { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
      return () => {
        const q = rectOf(L.el);
        const left = q.left + off.x;
        const top = q.top + off.y;
        return { left, top, width: off.w, height: off.h, right: left + off.w, bottom: top + off.h };
      };
    }

    // Crosshair-drag a box from the top-left corner to the bottom-right.
    // Only the part of a layer that is on screen is drawn, so a very tall layer doesn't send
    // the cursor thousands of pixels off screen.
    function onScreen(q) {
      const top = Math.max(q.top, 0);
      const bottom = Math.min(q.bottom, global.innerHeight);
      if (bottom - top < 8) return q;
      return { left: q.left, right: q.right, width: q.width, top, bottom, height: bottom - top };
    }

    async function dragBox(a, L, gen, opts2, ms, rectFn) {
      const r = rectFn || (() => onScreen(rectOf(L.el)));
      setTool(a, 'cross');
      if (!(await goTo(a, () => ({ x: r().left, y: r().top }), gen))) return null;
      const sel = selFx(r, opts2);
      a.point = () => {
        const q = r();
        return { x: q.left + q.width * sel.p, y: q.top + q.height * sel.p };
      };
      a.pressTo = 0.88;
      const ok = await tween(ms, (p) => { sel.p = p; }, gen);
      a.pressTo = 1;
      if (!ok) { sel.remove(); return null; }
      return sel;
    }

    async function buildText(a, L, gen) {
      const box = textRectFn(L);
      const sel = await dragBox(a, L, gen, { badge: true }, 300, box);
      if (!sel) return false;
      sel.hideBadge();
      addGuide(box().left + scrollX());
      const ok = await typeLayer(a, L, gen, () => {
        const q = box();
        return { x: q.right - 2, y: q.top + Math.min(q.height * 0.6, Math.max(8, q.height - 6)) };
      });
      sel.remove();
      return ok;
    }

    async function buildCard(a, L, gen) {
      const master = await waitForMaster(L, gen);
      if (master) return buildDuplicate(a, L, master, gen);
      const sel = await dragBox(a, L, gen, { badge: true, handles: true, placeholder: true }, 380);
      if (!sel) return false;
      sel.showHandles = true;
      await pause(140);
      sel.hideBadge();
      sel.unfill();
      addGuide(rectOf(L.el).left + scrollX());
      const ok = await typeOrSweep(a, L, gen);
      sel.remove();
      return ok;
    }

    async function buildMedia(a, L, gen) {
      const master = await waitForMaster(L, gen);
      if (master) return buildDuplicate(a, L, master, gen);
      const sel = await dragBox(a, L, gen, { badge: true, handles: true, placeholder: true }, 420);
      if (!sel) return false;
      sel.showHandles = true;
      sel.hideBadge();
      sel.unfill();
      reveal(L, true);
      await pause(650);
      sel.remove();
      return gen === runId;
    }

    async function buildLine(a, L, gen) {
      const master = L.el.classList.length ? await waitForMaster(L, gen) : null;
      if (master) return buildDuplicate(a, L, master, gen);
      const r = () => rectOf(L.el);
      setTool(a, 'pen');
      if (!(await goTo(a, () => ({ x: r().left, y: lineY(r(), L.edge) }), gen))) return false;
      a.pressTo = 0.88;
      setTool(a, 'pen-add');
      const pen = penFx(L.el, L.edge);
      a.point = () => {
        const q = r();
        return { x: q.left + q.width * pen.p, y: lineY(q, L.edge) };
      };
      const ok = await tween(320, (p) => { pen.p = p; }, gen);
      a.pressTo = 1;
      if (!ok) { pen.remove(); return false; }
      await pause(120);
      const typed = await typeOrSweep(a, L, gen);
      pen.remove();
      return typed;
    }

    async function buildDuplicate(a, L, M, gen) {
      const m = () => rectOf(M.el);
      setTool(a, 'arrow');
      if (!(await goTo(a, () => ({ x: m().left + m().width / 2, y: m().top + m().height / 2 }), gen))) return false;
      setTool(a, 'dup');
      a.pressTo = 0.88;
      const dup = dupFx(M.el, L.el);
      a.point = () => {
        const q = dup.rect();
        return { x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2 };
      };
      const ok = await tween(480, (p) => { dup.p = p; }, gen);
      a.pressTo = 1;
      if (!ok) { dup.remove(); return false; }
      await pause(120);
      dup.remove();
      return typeOrSweep(a, L, gen);
    }

    function runTask(a, L, gen) {
      if (L.type === 'card') return buildCard(a, L, gen);
      if (L.type === 'line') return buildLine(a, L, gen);
      if (L.type === 'media') return buildMedia(a, L, gen);
      return buildText(a, L, gen);
    }

    // ---- Run control.

    // How see-through the layer is through its ancestors (its own hiding is ignored), so a
    // block inside a faded-out panel waits until the panel fades in.
    function opacityOf(n) {
      // The layer's own computed opacity is 0 while hidden, but an inline opacity written by
      // framer or GSAP is the page's own fade and counts.
      const own = parseFloat(n.style.opacity);
      let o = isNaN(own) ? 1 : own;
      for (let e = n; e && e !== document.documentElement; e = e.parentElement) {
        if (e === n) continue;
        const v = parseFloat(getComputedStyle(e).opacity);
        if (!isNaN(v)) o *= v;
        if (o < MIN_OPACITY) break;
      }
      return o;
    }

    const atPageEnd = () => (isWindow
      ? global.scrollY + global.innerHeight >= document.documentElement.scrollHeight - 4
      : scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4);

    // Shows a layer at once, with no cursor: it was scrolled past, has no size, was removed,
    // or its task failed or ran too long.
    function settle(L) {
      if (L.state === 'done') return;
      queue = queue.filter((q) => q !== L);
      L.forced = true;
      restoreText(L);
      unhide(L);
      L.state = 'done';
      checkDone(runId);
    }

    // A layer unlocks once it is really on screen: inside the viewport on both axes, with a
    // size, and not inside something faded out. That holds for pinned scenes, sideways
    // panels and spring-driven fades as well as for plain sections.
    function unlockVisible() {
      if (phase !== 'build') return;
      const W = global.innerWidth;
      const H = viewBottom();
      const now = performance.now();
      const end = atPageEnd();
      layers.slice().forEach((L) => {
        if (L.state !== 'pending' && L.state !== 'queued') return;
        if (!L.el.isConnected) { settle(L); return; }
        const r = rectOf(L.el);
        const passed = L.anchor === L.el ? r.bottom : rectOf(L.anchor).bottom;
        if (passed <= 0) { settle(L); return; }
        if (L.state === 'queued') return;
        if (!r.width || !r.height) { settle(L); return; }
        const inView = r.top < H && r.bottom > 0 && r.left < W && r.right > 0;
        if (!inView || opacityOf(L.el) < MIN_OPACITY) {
          // Nothing more will scroll it into view: don't leave it hidden for good.
          if (r.top < H && r.bottom > 0) {
            if (!L.seenAt) L.seenAt = now;
            if (now - L.seenAt > STUCK_MS || (end && now - L.seenAt > STUCK_AT_END_MS)) settle(L);
          }
          return;
        }
        L.state = 'queued';
        queue.push(L);
      });
    }

    // The queued layer closest to the top of the screen goes first, so whatever the visitor
    // is looking at is built before layers they have scrolled away from.
    function nextTask() {
      let best = null;
      let bestScore = Infinity;
      const H = viewBottom();
      queue.forEach((L) => {
        const r = rectOf(L.el);
        const score = r.bottom > 0 && r.top < H ? Math.max(0, r.top) : 1e6 + Math.abs(r.top);
        if (score < bestScore) { best = L; bestScore = score; }
      });
      if (best) queue = queue.filter((q) => q !== best);
      return best;
    }

    function emit(name) {
      const target = containers.find((c) => c.isConnected) || document;
      target.dispatchEvent(new CustomEvent(name, { bubbles: true }));
    }

    function checkDone(gen) {
      if (phase === 'build' && !remaining()) finish(gen);
    }

    function finish(gen) {
      if (gen !== runId || phase === 'done') return;
      phase = 'done';
      ov.classList.remove('rulers-on');
      guides.forEach((g) => g.node.classList.add('sw-out'));
      if (opts.finale !== 'flock') agents.forEach((a) => a.node.classList.add('sw-out'));
      emit('swarm:done');
      resolveReady();
    }

    // Picks up roots that mounted or unmounted since the last look. New layers start
    // hidden; if the build had already finished, it starts again for them.
    function sync() {
      if (destroyed) return;
      containers = findRoots();
      const known = new Map(layers.map((L) => [L.el, L]));
      const next = layerEls().map((n) => known.get(n) || makeLayer(n));
      const kept = new Set(next);
      layers.forEach((L) => {
        if (kept.has(L)) return;
        queue = queue.filter((q) => q !== L);
        L.forced = true;
        if (L.el.isConnected) { restoreText(L); unhide(L); }
      });
      const built = layers.filter((L) => L.state === 'done').map((L) => L.el);
      const added = next.filter((L) => !known.has(L.el));
      next.forEach((L, i) => { L.i = i; });
      layers = next;
      if (phase === 'intro' && !runId) return;
      // A new layer that overlaps a block already built (a wrapper that stopped wrapping a
      // root, say) was already seen by the visitor: keep it shown.
      const fresh = added.filter((L) => {
        if (!built.some((d) => d.contains(L.el) || L.el.contains(d))) return true;
        L.state = 'done';
        return false;
      });
      if (!fresh.length) { checkDone(runId); return; }
      fresh.forEach(hide);
      if (phase === 'done') {
        phase = 'build';
        agents.forEach((a) => a.node.classList.remove('sw-out'));
      }
      if (phase === 'build') {
        if (!workers) agents.forEach((a) => worker(a, runId));
        unlockVisible();
      }
    }

    // React commits inside a microtask-timed observer callback, before the browser paints,
    // so a section that mounts is hidden before it ever shows.
    function relevant(records) {
      let removed = false;
      for (const m of records) {
        if (ov.contains(m.target)) continue;
        if (m.removedNodes.length) removed = true;
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.matches(opts.root) || n.querySelector(opts.root)) return true;
          if (n.parentElement && containers.includes(n.parentElement)) return true;
        }
      }
      return removed && layers.some((L) => !L.el.isConnected);
    }
    const observer = liveRoots && global.MutationObserver
      ? new MutationObserver((records) => { if (relevant(records)) sync(); })
      : null;

    function freeAgent(a) {
      a.busy = false;
      a.point = null;
      setTool(a, 'arrow');
    }

    // Runs one layer's task. A task that throws or runs too long is settled, so one bad
    // layer can never hold up the rest of the build.
    async function attempt(a, L, gen) {
      const task = Promise.resolve().then(() => runTask(a, L, gen)).catch(() => false);
      const timeout = new Promise((r) => { setTimeout(() => r('timeout'), LAYER_TIMEOUT / Math.min(1, speed)); });
      const ok = await Promise.race([task, timeout]);
      if (ok === 'timeout') {
        settle(L);
        // Let the abandoned task wind down before this cursor takes new work.
        await task;
      }
      return ok === true;
    }

    async function worker(a, gen) {
      workers += 1;
      await pause(rand(0, 450));
      while (gen === runId && !destroyed && phase === 'build') {
        const L = nextTask();
        if (!L) {
          freeAgent(a);
          await wait(100);
          continue;
        }
        if (!L.el.isConnected) { settle(L); continue; }
        a.busy = true;
        L.state = 'building';
        L.forced = false;
        capture(L);
        const ok = await attempt(a, L, gen);
        a.pressTo = 1;
        if (gen !== runId || destroyed) break;
        if (ok && L.state !== 'done') {
          L.state = 'done';
          checkDone(gen);
        } else {
          settle(L);
        }
        // Stay on the job while more work is queued, so a working cursor never darts
        // to the mouse between tasks. It only becomes free once the queue is empty.
        if (!queue.length) freeAgent(a);
        await pause(rand(60, 200));
      }
      freeAgent(a);
      workers -= 1;
    }

    function makeLogo() {
      const wrap = el('div', 'sw-logo', ov);
      // logo: 'none' draws no mark at all (the cursors still circle the centre; the hint, if any, shows under it)
      if (opts.logo === 'none') {
        if (opts.hint) el('div', 'sw-hint', wrap).textContent = opts.hint;
        return wrap;
      }
      const letter = () => {
        const m = el('div', 'sw-mark');
        const text = opts.logo && opts.logo !== 'favicon' ? opts.logo : (document.title || 'S');
        m.textContent = text.trim().charAt(0).toUpperCase();
        return m;
      };
      const icon = document.querySelector('link[rel~="icon"]');
      const src = opts.logo === 'favicon'
        ? (icon && icon.href)
        : (/^(https?:|\/|\.|data:)/.test(opts.logo || '') ? opts.logo : null);
      if (src) {
        const img = el('img', 'sw-mark', wrap);
        img.alt = '';
        img.onerror = () => img.replaceWith(letter());
        img.src = src;
      } else {
        wrap.appendChild(letter());
      }
      if (opts.hint) el('div', 'sw-hint', wrap).textContent = opts.hint;
      return wrap;
    }

    function beginBuild(gen) {
      if (gen !== runId || phase !== 'intro') return;
      disarm();
      phase = 'build';
      if (logo) {
        const old = logo;
        old.classList.add('sw-out');
        setTimeout(() => old.remove(), 500);
        logo = null;
      }
      unlockVisible();
      emit('swarm:start');
      agents.forEach((a) => worker(a, gen));
    }

    // The intro holds until the visitor scrolls. Pages that cannot scroll start on their own.
    function arm(gen) {
      const armedAt = performance.now();
      // Ignore the scroll a replay causes when it jumps back to the top.
      const go = (e) => {
        if (e && e.type === 'scroll' && performance.now() - armedAt < 400) return;
        beginBuild(gen);
      };
      const events = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
      events.forEach((e) => global.addEventListener(e, go, { passive: true }));
      scroller.addEventListener('scroll', go, { passive: true });
      disarm = () => {
        events.forEach((e) => global.removeEventListener(e, go));
        scroller.removeEventListener('scroll', go);
        disarm = noop;
      };
      const canScroll = isWindow
        ? document.documentElement.scrollHeight > global.innerHeight + 40
        : scroller.scrollHeight > scroller.clientHeight + 40;
      let delay = null;
      if (opts.start === 'immediate') delay = 0;
      else if (typeof opts.autoStart === 'number') delay = opts.autoStart;
      else if (!canScroll) delay = 1600;
      if (delay !== null) setTimeout(go, delay);
    }

    function run() {
      runId += 1;
      const gen = runId;
      disarm();
      phase = 'intro';
      queue = [];
      fxList.forEach((f) => f.remove());
      guides.splice(0).forEach((g) => g.node.remove());
      layers.forEach((L) => {
        restoreText(L);
        L.el.style.minHeight = '';
        L.el.removeAttribute('data-swarm-sweep');
        hide(L);
        L.state = 'pending';
        L.seenAt = 0;
        L.forced = false;
      });
      // Pages can hide their sections before this script loads with <html data-swarm-pending>.
      document.documentElement.removeAttribute('data-swarm-pending');
      if (logo) logo.remove();
      logo = makeLogo();
      logoPos = { x: global.innerWidth / 2, y: global.innerHeight / 2 };
      agents.forEach((a) => {
        a.node.classList.remove('sw-out');
        a.busy = false;
        a.point = null;
        setTool(a, 'arrow');
        if (gen === 1) {
          a.x = logoPos.x + rand(-60, 60);
          a.y = logoPos.y + rand(-60, 60);
        }
      });
      arm(gen);
    }

    const onScroll = () => unlockVisible();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    global.addEventListener('resize', onScroll);
    if (observer) observer.observe(document.body, { childList: true, subtree: true });
    sync();
    global.requestAnimationFrame(tick);
    run();

    return {
      ready,
      replay() { if (!destroyed) run(); },
      start() { beginBuild(runId); },
      setSpeed(s) { speed = Math.max(0.25, Number(s) || 1); },
      tour(on) {
        const wasOn = tourOn;
        tourOn = on === undefined ? !tourOn : on;
        if (!tourOn || wasOn) return;
        if (phase === 'intro') beginBuild(runId);
        const step = () => {
          if (!tourOn || destroyed) return;
          if (isWindow) global.scrollBy(0, 1.5 * speed);
          else scroller.scrollTop += 1.5 * speed;
          global.requestAnimationFrame(step);
        };
        global.requestAnimationFrame(step);
      },
      destroy() {
        destroyed = true;
        runId += 1;
        tourOn = false;
        disarm();
        scroller.removeEventListener('scroll', onScroll);
        global.removeEventListener('resize', onScroll);
        global.removeEventListener('pointermove', onPointer);
        document.documentElement.removeEventListener('pointerleave', onPointerLeave);
        if (observer) observer.disconnect();
        layers.forEach((L) => {
          restoreText(L);
          unhide(L);
        });
        ov.remove();
      }
    };
  }

  global.SwarmBuild = { mount };
})(typeof window !== 'undefined' ? window : this);
