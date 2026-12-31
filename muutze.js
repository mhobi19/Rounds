/* Rounds: Maskottchen Muutze. Die Bilder sind Sprite-Blätter (muutze-idle.webp, -wave, -peek) und werden erst beim ersten Auftritt geladen. */
(function (root) {
  'use strict';
  var FPS = 12;
  var SHEETS = {
    idle: { src: 'muutze-idle.webp', n: 24, cols: 6 },
    blau: { src: 'muutze-blau-idle.webp', n: 24, cols: 6 },
    wave: { src: 'muutze-wave.webp', n: 16, cols: 4 },
    peek: { src: 'muutze-peek.webp', n: 16, cols: 4 }
  };
  var state = {}, items = [], raf = 0;

  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  function load(mode, cb) {
    var s = SHEETS[mode];
    if (!s) { cb(false); return; }
    var st = state[mode];
    if (st === true) { cb(true); return; }
    if (st === false) { cb(false); return; }
    if (st) { st.push(cb); return; }
    st = state[mode] = [cb];
    var img = new Image();
    img.onload = function () { var q = state[mode]; state[mode] = true; q.forEach(function (f) { f(true); }); };
    img.onerror = function () { var q = state[mode]; state[mode] = false; q.forEach(function (f) { f(false); }); console.warn('Muutze: Bild nicht geladen', s.src); };
    img.src = s.src;
  }

  function paint(inst) {
    var s = SHEETS[inst.mode], f = inst.frame % s.n, rows = Math.ceil(s.n / s.cols);
    var col = f % s.cols, row = Math.floor(f / s.cols), st = inst.el.style;
    st.backgroundImage = 'url(' + s.src + ')';
    st.backgroundSize = (s.cols * 100) + '% ' + (rows * 100) + '%';
    st.backgroundPosition = (s.cols > 1 ? col / (s.cols - 1) * 100 : 0) + '% ' + (rows > 1 ? row / (rows - 1) * 100 : 0) + '%';
    if (inst.tint) {
      var t = inst.tint.style;
      t.backgroundSize = st.backgroundSize;
      t.backgroundPosition = st.backgroundPosition;
    }
  }

  function tick(now) {
    raf = 0;
    items = items.filter(function (i) { return !i.dead && i.el.isConnected; });
    if (!items.length) return;
    if (!document.hidden) {
      items.forEach(function (i) {
        if (!i.ready || i.still) return;
        var s = SHEETS[i.mode], f = Math.floor((now - i.t0) / 1000 * FPS);
        if (i.loop) f = f % s.n;
        else if (f >= s.n - 1) {
          f = s.n - 1;
          if (!i.done) { i.done = true; if (i.onend) i.onend(); }
        }
        if (f !== i.frame) { i.frame = f; paint(i); }
      });
    }
    raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  /* host: Element, opts: { mode: 'idle' | 'wave' | 'peek', loop: true } */
  function mount(host, opts) {
    opts = opts || {};
    var el = document.createElement('div');
    el.className = 'mz';
    el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);
    var inst = { el: el, mode: opts.mode || 'idle', loop: opts.loop !== false, frame: -1, t0: 0, ready: false, still: reduced(), done: false, onend: null, dead: false };
    items.push(inst);
    /* Blaue Fassung deckungsgleich darüber, je betrunkener desto deckender. Nur zum Ruhebild. */
    if (opts.tint > 0 && inst.mode === 'idle') {
      var tint = document.createElement('div');
      tint.className = 'mz-tint';
      tint.style.opacity = Math.min(1, opts.tint);
      el.appendChild(tint);
      load('blau', function (ok) {
        if (!ok || inst.dead) return;
        tint.style.backgroundImage = 'url(' + SHEETS.blau.src + ')';
        inst.tint = tint;
        if (inst.ready) paint(inst);
      });
    }
    function begin(mode, loop, onend) {
      inst.mode = mode; inst.loop = loop; inst.onend = onend || null; inst.done = false; inst.frame = -1; inst.ready = false;
      load(mode, function (ok) {
        if (inst.dead || inst.mode !== mode) return;
        if (!ok) { el.hidden = true; return; }
        inst.ready = true; inst.t0 = performance.now(); inst.frame = 0; el.hidden = false;
        paint(inst); el.classList.add('ready'); wake();
        if (inst.still && onend) onend();
      });
    }
    begin(inst.mode, inst.loop, null);
    return {
      el: el,
      play: function (mode, loop, onend) {
        if (inst.mode === mode && inst.loop === loop && loop) return;
        begin(mode, loop !== false, onend);
      },
      destroy: function () { inst.dead = true; if (el.parentNode) el.parentNode.removeChild(el); }
    };
  }

  /* Schaut ab und zu vom Rand herein und verschwindet wieder. Gibt eine Funktion zum Beenden zurück. */
  function peekLoop(host) {
    if (reduced()) return function () {};
    var timer = 0, stopped = false, first = true;
    var wrap = document.createElement('div');
    wrap.className = 'mz-peek';
    wrap.setAttribute('aria-hidden', 'true');
    host.appendChild(wrap);
    var mz = mount(wrap, { mode: 'peek', loop: false });
    function later(ms, f) { timer = setTimeout(function () { if (!stopped) f(); }, ms); }
    function schedule() {
      var wait = first ? 8000 + Math.random() * 7000 : 20000 + Math.random() * 25000;
      first = false;
      later(wait, show);
    }
    function show() {
      if (document.hidden) { schedule(); return; }
      var left = Math.random() < 0.3;
      wrap.className = 'mz-peek' + (left ? ' l' : '');
      wrap.style.setProperty('--y', (22 + Math.random() * 40).toFixed(0) + '%');
      mz.play('peek', false, function () {
        later(500, function () {
          wrap.classList.remove('in');
          later(900, schedule);
        });
      });
      later(60, function () { wrap.classList.add('in'); });
    }
    schedule();
    return function () { stopped = true; clearTimeout(timer); mz.destroy(); if (wrap.parentNode) wrap.parentNode.removeChild(wrap); };
  }

  root.RoundsMuutze = { mount: mount, peekLoop: peekLoop };
})(window);
