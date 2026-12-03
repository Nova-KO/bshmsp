/* Quote printer states: ready -> processing (spinner) -> printing (paper feeds out) -> done. Plays once when it scrolls into
   view, and again on Replay. Reduced motion shows the finished quote. CSS does the movement (css/receipt.css). */
(function () {
  'use strict';
  var box = document.querySelector('[data-receipt]');
  if (!box) return;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var status = box.querySelector('[data-status]');
  var live = document.createElement('span');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  box.appendChild(live);
  var timers = [];

  function say(text) { status.textContent = text; live.textContent = text; }
  function reset() {
    timers.forEach(clearTimeout); timers = [];
    box.classList.remove('is-processing', 'is-printing', 'is-done');
  }
  function play() {
    reset();
    if (calm) { box.classList.add('is-printing', 'is-done'); say('Quote ready'); return; }
    void box.offsetWidth;
    box.classList.add('is-processing');
    say('Processing your request');
    timers.push(setTimeout(function () { box.classList.add('is-printing'); say('Printing your quote'); }, 1100));
    timers.push(setTimeout(function () { box.classList.remove('is-processing'); box.classList.add('is-done'); say('Quote ready'); }, 3800));
  }
  var btn = box.querySelector('[data-replay]');
  if (btn) btn.addEventListener('click', play);
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { io.disconnect(); play(); }
    }, { threshold: 0.45 });
    io.observe(box);
  } else play();
})();
