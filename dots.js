/* Rounds – Punktraster.
   1. Startseite: Raster aus matten Punkten, das sich zu einer Bierflasche schärft.
      Tippen oder Ziehen schiebt die Punkte weg, sie federn zurück.
   2. Rangliste: Punktebalken aus Punkten, die sich beim Ziehen verformen.
   Ein gemeinsamer Zeichenzyklus; er schläft, sobald alles ruht. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(null);
  } else {
    root.RoundsDots = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (win) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var TILT = 8;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* ---------- Flaschenform (Höhe = 1, y von oben nach unten, x um die Mitte) ---------- */
  function bottleHalfWidth(y) {
    if (y < 0 || y > 1) return 0;
    if (y <= 0.05) return 0.09;
    if (y <= 0.4) return 0.062;
    if (y <= 0.58) return 0.062 + (0.165 - 0.062) * smooth((y - 0.4) / 0.18);
    if (y <= 0.94) return 0.165;
    return 0.165 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.94) / 0.06, 2)));
  }

  function bottleIntensity(x, y) {
    var hw = bottleHalfWidth(y);
    var ax = Math.abs(x);
    if (hw <= 0 || ax > hw) return 0;
    if (y <= 0.05) return 1;
    if (hw - ax < 0.03) return 1;
    if (y >= 0.66 && y <= 0.86) return 0.16;
    return 0.5;
  }

  function buildGrid(W, H, gap, tilt) {
    var cols = Math.max(1, Math.floor(W / gap));
    var rows = Math.max(1, Math.floor(H / gap));
    var ox = (W - (cols - 1) * gap) / 2;
    var oy = (H - (rows - 1) * gap) / 2;
    var hb = H * 0.92;
    var a = -(tilt || 0) * Math.PI / 180;
    var ca = Math.cos(a), sa = Math.sin(a);
    var dots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var hx = ox + c * gap, hy = oy + r * gap;
        var dx = hx - W / 2, dy = hy - H / 2;
        var lx = (dx * ca - dy * sa) / hb;
        var ly = (dx * sa + dy * ca) / hb + 0.5;
        dots.push({ hx: hx, hy: hy, lit: bottleIntensity(lx, ly) });
      }
    }
    return { cols: cols, rows: rows, dots: dots };
  }

  /* ---------- Umgebung ---------- */
  function reduced() {
    try { return !!(win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  function cssVar(name, fallback) {
    try {
      var v = win.getComputedStyle(win.document.documentElement).getPropertyValue(name);
      return v && v.trim() ? v.trim() : fallback;
    } catch (e) { return fallback; }
  }

  function sizeCanvas(canvas, defW, defH) {
    var rect = canvas.getBoundingClientRect();
    var W = Math.round(rect.width) || defW;
    var H = Math.round(rect.height) || defH;
    var dpr = Math.min(2, (win && win.devicePixelRatio) || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    return { W: W, H: H, dpr: dpr };
  }

  /* ---------- Gemeinsamer Zeichenzyklus ---------- */
  var active = [];
  var raf = 0;
  var last = 0;

  function loop(ts) {
    raf = 0;
    var dt = last ? Math.min(40, ts - last) : 16.7;
    last = ts;
    var next = [];
    for (var i = 0; i < active.length; i++) {
      var inst = active[i];
      if (!inst.canvas.isConnected) continue;
      var alive = inst.step(dt);
      inst.draw();
      if (alive) next.push(inst);
    }
    active = next;
    if (active.length) raf = win.requestAnimationFrame(loop);
    else last = 0;
  }

  function wake(inst) {
    if (active.indexOf(inst) === -1) active.push(inst);
    if (!raf && win && win.requestAnimationFrame) raf = win.requestAnimationFrame(loop);
  }

  function pointerFor(canvas, inst, R) {
    function pos(e) {
      var rect = canvas.getBoundingClientRect();
      var sx = rect.width ? inst.W / rect.width : 1;
      var sy = rect.height ? inst.H / rect.height : 1;
      return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
    }
    canvas.addEventListener('pointerdown', function (e) {
      inst.ptr = pos(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ältere Browser */ }
      if (inst.onDown) inst.onDown(inst.ptr);
      wake(inst);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' && !e.buttons && e.pressure === 0) return;
      inst.ptr = pos(e);
      wake(inst);
    });
    function leave() { inst.ptr = null; wake(inst); }
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointerup', leave);
    canvas.addEventListener('pointercancel', leave);
    inst.R = R;
  }

  /* ---------- Startseite: Flasche ---------- */
  var heroSeen = false;

  function hero(canvas) {
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var sz = sizeCanvas(canvas, 240, 190);
    var W = sz.W, H = sz.H, dpr = sz.dpr;
    var grid = buildGrid(W, H, 4, TILT);
    var n = grid.dots.length;
    var x = new Float32Array(n), y = new Float32Array(n);
    var vx = new Float32Array(n), vy = new Float32Array(n);
    var wk = new Float32Array(n), fade = new Float32Array(n);
    var still = reduced();
    var fresh = !heroSeen && !still;
    heroSeen = true;

    for (var i = 0; i < n; i++) {
      var d = grid.dots[i];
      var nx = (d.hx - W / 2) / (W / 2), ny = (d.hy - H / 2) / (H / 2);
      fade[i] = 1 - smooth((Math.sqrt(nx * nx + ny * ny) - 0.6) / 0.5);
      if (fresh) {
        x[i] = d.hx + (Math.random() - 0.5) * 46;
        y[i] = d.hy + (Math.random() - 0.5) * 46;
        wk[i] = Math.min(1, Math.sqrt(nx * nx + ny * ny)) * 0.8 + Math.random() * 0.35;
      } else {
        x[i] = d.hx; y[i] = d.hy; wk[i] = 0;
      }
    }

    var cMut = cssVar('--mut', '#ad979f');
    var cGold = cssVar('--gold', '#f0b85a');
    var age = fresh ? 0 : 3;

    var inst = {
      canvas: canvas, W: W, H: H, ptr: null, R: 34,
      step: function (dt) {
        var s = Math.min(2, dt / 16.67);
        age += dt / 1000;
        var busy = age < 2.2 || !!inst.ptr;
        var damp = 1 - 0.2 * s;
        var R = inst.R, R2 = R * R;
        for (var i = 0; i < n; i++) {
          if (age < wk[i]) { busy = true; continue; }
          var g = grid.dots[i];
          vx[i] += (g.hx - x[i]) * 0.1 * s;
          vy[i] += (g.hy - y[i]) * 0.1 * s;
          if (inst.ptr) {
            var dx = x[i] - inst.ptr.x, dy = y[i] - inst.ptr.y;
            var d2 = dx * dx + dy * dy;
            if (d2 < R2 && d2 > 0.01) {
              var dd = Math.sqrt(d2);
              var f = 1 - dd / R;
              f *= f;
              vx[i] += dx / dd * f * 2.4 * s;
              vy[i] += dy / dd * f * 2.4 * s;
            }
          }
          vx[i] *= damp; vy[i] *= damp;
          x[i] += vx[i] * s; y[i] += vy[i] * s;
          if (Math.abs(vx[i]) + Math.abs(vy[i]) > 0.03 || Math.abs(x[i] - g.hx) + Math.abs(y[i] - g.hy) > 0.06) busy = true;
        }
        return busy;
      },
      draw: function () {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        var litOn = smooth((age - 1.0) / 0.9);
        var i, a, g;
        ctx.fillStyle = cMut;
        for (i = 0; i < n; i++) {
          a = 0.24 * fade[i] * smooth((age - wk[i]) / 0.25);
          if (a < 0.01) continue;
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(x[i], y[i], 1.1, 0, TWO_PI); ctx.fill();
        }
        ctx.fillStyle = cGold;
        for (i = 0; i < n; i++) {
          g = grid.dots[i];
          if (g.lit <= 0) continue;
          a = g.lit * 0.92 * litOn * smooth((age - wk[i]) / 0.25);
          if (a < 0.02) continue;
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(x[i], y[i], 1.45 + 0.35 * g.lit, 0, TWO_PI); ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
      burst: function (bx, by, power) {
        var p = power || 6;
        for (var i = 0; i < n; i++) {
          var dx = x[i] - bx, dy = y[i] - by;
          var d = Math.sqrt(dx * dx + dy * dy) + 1;
          var f = p * (0.35 + 0.65 * Math.max(0, 1 - d / (W * 0.8)));
          vx[i] += dx / d * f * (0.6 + Math.random() * 0.8) + (Math.random() - 0.5) * 2;
          vy[i] += dy / d * f * (0.6 + Math.random() * 0.8) + (Math.random() - 0.5) * 2;
        }
        wake(inst);
      },
      onDown: function (p) { inst.burst(p.x, p.y, 7); },
      state: function () {
        var maxDisp = 0;
        for (var i = 0; i < n; i++) {
          var g = grid.dots[i];
          var dd = Math.abs(x[i] - g.hx) + Math.abs(y[i] - g.hy);
          if (dd > maxDisp) maxDisp = dd;
        }
        return { dots: n, lit: grid.dots.filter(function (d) { return d.lit > 0; }).length, maxDisp: maxDisp, age: age };
      }
    };

    if (still) {
      inst.draw();
    } else {
      pointerFor(canvas, inst, 34);
      wake(inst);
    }
    return inst;
  }

  /* ---------- Rangliste: Punktebalken ---------- */
  function makeBar(canvas, animate) {
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return null;
    var sz = sizeCanvas(canvas, 160, 14);
    var W = sz.W, H = sz.H, dpr = sz.dpr;
    var v = parseFloat(canvas.getAttribute('data-v'));
    v = isFinite(v) ? clamp(v, 0, 1) : 0;
    var gold = canvas.getAttribute('data-hl') === 'gold';
    var gap = 5, rows = 3;
    var cols = Math.max(1, Math.floor(W / gap));
    var ox = (W - (cols - 1) * gap) / 2;
    var oy = H / 2 - (rows - 1) * gap / 2;
    var filled = v > 0 ? Math.max(1, Math.round(v * cols)) : 0;
    var n = cols * rows;
    var offx = new Float32Array(n), offy = new Float32Array(n);
    var vx = new Float32Array(n), vy = new Float32Array(n), dl = new Float32Array(n);
    var still = reduced();
    var anim = animate && !still;
    for (var i = 0; i < n; i++) {
      var c = Math.floor(i / rows), r = i % rows;
      dl[i] = anim ? c * 16 + r * 22 : 0;
      if (anim && c < filled) offy[i] = 7;
    }
    var cTx = cssVar('--tx', '#f5ede9');
    var cGold = cssVar('--gold', '#f0b85a');
    var age = anim ? 0 : 9999;

    var inst = {
      canvas: canvas, W: W, H: H, ptr: null, R: 20,
      step: function (dt) {
        var s = Math.min(2, dt / 16.67);
        age += dt;
        var busy = age < cols * 16 + 400 || !!inst.ptr;
        var damp = 1 - 0.22 * s;
        for (var i = 0; i < n; i++) {
          if (age < dl[i]) { busy = true; continue; }
          var c = Math.floor(i / rows), r = i % rows;
          var hx = ox + c * gap + offx[i], hy = oy + r * gap + offy[i];
          vx[i] += -offx[i] * 0.14 * s;
          vy[i] += -offy[i] * 0.14 * s;
          if (inst.ptr) {
            var dx = hx - inst.ptr.x, dy = hy - inst.ptr.y;
            var d2 = dx * dx + dy * dy, R = inst.R;
            if (d2 < R * R && d2 > 0.01) {
              var dd = Math.sqrt(d2), f = 1 - dd / R;
              f *= f;
              vx[i] += dx / dd * f * 1.6 * s;
              vy[i] += dy / dd * f * 1.6 * s;
            }
          }
          vx[i] *= damp; vy[i] *= damp;
          offx[i] += vx[i] * s; offy[i] += vy[i] * s;
          if (Math.abs(vx[i]) + Math.abs(vy[i]) > 0.03 || Math.abs(offx[i]) + Math.abs(offy[i]) > 0.05) busy = true;
        }
        return busy;
      },
      draw: function () {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        for (var pass = 0; pass < 2; pass++) {
          ctx.fillStyle = pass === 0 ? cTx : (gold ? cGold : cTx);
          for (var i = 0; i < n; i++) {
            var c = Math.floor(i / rows), r = i % rows;
            var on = c < filled;
            if ((pass === 1) !== on) continue;
            var a = on ? (gold ? 0.95 : 0.62) * smooth((age - dl[i]) / 180) : 0.13;
            if (a < 0.01) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.arc(ox + c * gap + offx[i], oy + r * gap + offy[i], on ? 1.45 : 1.1, 0, TWO_PI);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      },
      state: function () { return { cols: cols, rows: rows, filled: filled, age: age }; }
    };

    if (still) {
      inst.draw();
    } else {
      pointerFor(canvas, inst, 20);
      if (anim) wake(inst); else inst.draw();
    }
    return inst;
  }

  function bars(rootEl, animate) {
    if (!rootEl || !rootEl.querySelectorAll) return 0;
    var list = rootEl.querySelectorAll('canvas.dbar:not([data-ready])');
    var made = 0;
    for (var i = 0; i < list.length; i++) {
      list[i].setAttribute('data-ready', '1');
      if (makeBar(list[i], !!animate)) made++;
    }
    return made;
  }

  return {
    hero: hero,
    bars: bars,
    reduced: reduced,
    bottleHalfWidth: bottleHalfWidth,
    bottleIntensity: bottleIntensity,
    buildGrid: buildGrid
  };
});
