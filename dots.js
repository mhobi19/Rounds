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

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* ---------- Flaschenform (Vorlage: Euro-Bierflasche, Höhe = 1, y von oben nach unten) ---------- */
  var HW = [0.057, 0.065, 0.058, 0.063, 0.057, 0.058, 0.061, 0.066, 0.072, 0.08, 0.088, 0.096, 0.105, 0.113, 0.121, 0.129, 0.137, 0.145, 0.15, 0.154,
    0.155, 0.155, 0.154, 0.152, 0.151, 0.151, 0.151, 0.15, 0.15, 0.149, 0.149, 0.149, 0.149, 0.149, 0.148, 0.148, 0.148, 0.148, 0.148, 0.148,
    0.148, 0.147, 0.147, 0.148, 0.149, 0.149, 0.146, 0.143, 0.133, 0.111];

  function bottleHalfWidth(y) {
    if (y < 0 || y > 1) return 0;
    var n = HW.length;
    if (y > 0.99) return HW[n - 1] * Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.99) / 0.01, 2)));
    var f = y * n - 0.5;
    var i = Math.floor(f);
    if (i < 0) return HW[0] + (y < 0.012 ? 0.012 : 0);
    var t = f - i;
    return HW[i] * (1 - t) + HW[Math.min(n - 1, i + 1)] * t;
  }

  function bottleIntensity(x, y) {
    var hw = bottleHalfWidth(y);
    var ax = Math.abs(x);
    if (hw <= 0 || ax > hw) return 0;
    if (y <= 0.045) return 1;
    if (hw - ax < 0.022) return 1;
    if (y >= 0.19 && y <= 0.39) {
      var half = y <= 0.3 ? hw : hw * (0.39 - y) / 0.09;
      if (ax <= half) return 0.16;
    }
    if (y >= 0.51 && y <= 0.875) return 0.16;
    return 0.5;
  }

  /* Farben der Flasche: 20 x 64 Felder, aus der Vorlage gemittelt (R,G,B je Byte, 0,0,0 = leer). */
  var PX_C = 20, PX_R = 64;
  var PX_B64 = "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";
  var px = null;

  function pixels() {
    if (px) return px;
    px = new Uint8Array(PX_C * PX_R * 3);
    try {
      var bin = typeof atob === 'function' ? atob(PX_B64) : Buffer.from(PX_B64, 'base64').toString('binary');
      for (var i = 0; i < px.length && i < bin.length; i++) px[i] = bin.charCodeAt(i);
    } catch (e) { /* ohne Farbdaten: Bernstein */ }
    return px;
  }

  function bottleColor(x, y) {
    var d = pixels();
    var fx = (x + 0.155) / 0.31 * PX_C - 0.5;
    var fy = y * PX_R - 0.5;
    var x0 = Math.floor(fx), y0 = Math.floor(fy);
    var tx = fx - x0, ty = fy - y0;
    var sr = 0, sg = 0, sb = 0, sw = 0;
    for (var j = 0; j < 2; j++) {
      for (var i = 0; i < 2; i++) {
        var cx = Math.min(PX_C - 1, Math.max(0, x0 + i)), cy = Math.min(PX_R - 1, Math.max(0, y0 + j));
        var o = (cy * PX_C + cx) * 3;
        if (!(d[o] || d[o + 1] || d[o + 2])) continue;
        var w = (i ? tx : 1 - tx) * (j ? ty : 1 - ty) + 0.0001;
        sr += d[o] * w; sg += d[o + 1] * w; sb += d[o + 2] * w; sw += w;
      }
    }
    if (!sw) return [214, 140, 30];
    return [Math.round(sr / sw), Math.round(sg / sw), Math.round(sb / sw)];
  }

  /* Eigenes Etikett: das R von Rounds, 7 x 9 Felder */
  var GLYPH = ['XXXXX..', 'X....X.', 'X....X.', 'X....X.', 'XXXXX..', 'X..X...', 'X...X..', 'X....X.', 'X.....X'];
  var LABEL_RGB = [238, 228, 210], GOLD_RGB = [150, 34, 66];

  function buildGrid(W, H, gap, tilt) {
    var cols = Math.max(1, Math.floor(W / gap));
    var rows = Math.max(1, Math.floor(H / gap));
    var ox = (W - (cols - 1) * gap) / 2;
    var oy = (H - (rows - 1) * gap) / 2;
    var hb = H * 0.94;
    var a = -(tilt || 0) * Math.PI / 180;
    var ca = Math.cos(a), sa = Math.sin(a);
    var dots = [];
    var cell = gap / hb;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var hx = ox + c * gap, hy = oy + r * gap;
        var dx = hx - W / 2, dy = hy - H / 2;
        var lx = (dx * ca - dy * sa) / hb;
        var ly = (dx * sa + dy * ca) / hb + 0.5;
        var lit = bottleIntensity(lx, ly);
        var nx = dx / (W / 2), ny = dy / (H / 2);
        var fade = 1 - smooth((Math.sqrt(nx * nx + ny * ny) - 0.5) / 0.55);
        if (lit <= 0 && fade < 0.03) continue;
        var col = null, alpha = 0;
        if (lit > 0) {
          if (lit === 0.16) {
            col = LABEL_RGB; alpha = 0.92;
            if (ly >= 0.5 && ly <= 0.88) {
              var gx = Math.floor((lx + 3.5 * cell) / cell), gy = Math.floor((ly - 0.69 + 4.5 * cell) / cell);
              if (gx >= 0 && gx < 7 && gy >= 0 && gy < 9 && GLYPH[gy].charAt(gx) === 'X') { col = GOLD_RGB; alpha = 1; }
            }
          } else if (lit === 1 && ((ly >= 0.19 && ly <= 0.39) || (ly >= 0.51 && ly <= 0.875))) {
            col = LABEL_RGB; alpha = 0.95;
          } else {
            var c0 = bottleColor(lx, ly);
            col = [Math.min(255, Math.round(c0[0] * 1.12 + 10)), Math.min(255, Math.round(c0[1] * 1.12 + 10)), Math.min(255, Math.round(c0[2] * 1.12 + 10))];
            alpha = lit === 1 ? 1 : 0.92;
          }
        }
        dots.push({ hx: hx, hy: hy, lit: lit, fade: fade, col: col, a: alpha });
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

  function sprite(color, r, dpr) {
    var c = win.document.createElement('canvas');
    var d = Math.ceil((r * 2 + 2) * dpr);
    c.width = c.height = d;
    var x = c.getContext('2d');
    x.fillStyle = color;
    x.beginPath(); x.arc(d / 2, d / 2, r * dpr, 0, TWO_PI); x.fill();
    return { img: c, half: d / 2 / dpr, size: d / dpr };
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
      inst.pressed = true;
      inst.moved = false;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ältere Browser */ }
      if (inst.onDown) inst.onDown(inst.ptr);
      wake(inst);
    });
    canvas.addEventListener('pointermove', function (e) {
      var p = pos(e);
      if (inst.ptr && Math.abs(p.x - inst.ptr.x) + Math.abs(p.y - inst.ptr.y) > 2) inst.moved = true;
      inst.ptr = p;
      wake(inst);
    });
    function end(e) {
      if (inst.pressed && inst.onUp && inst.ptr) inst.onUp(inst.ptr);
      inst.pressed = false;
      inst.ptr = null;
      wake(inst);
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', function () { if (!inst.pressed) { inst.ptr = null; wake(inst); } });
    inst.R = R;
  }

  /* ---------- Startseite: Flasche ---------- */
  var heroSeen = false;

  function hero(canvas) {
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var sz = sizeCanvas(canvas, 360, 270);
    var W = sz.W, H = sz.H, dpr = sz.dpr;
    var grid = buildGrid(W, H, 5, 0);
    var n = grid.dots.length;
    var x = new Float32Array(n), y = new Float32Array(n);
    var vx = new Float32Array(n), vy = new Float32Array(n);
    var wk = new Float32Array(n);
    var still = reduced();
    var fresh = !heroSeen && !still;
    heroSeen = true;

    for (var i = 0; i < n; i++) {
      var d = grid.dots[i];
      var nx = (d.hx - W / 2) / (W / 2), ny = (d.hy - H / 2) / (H / 2);
      if (fresh) {
        x[i] = d.hx + (Math.random() - 0.5) * 60;
        y[i] = d.hy + (Math.random() - 0.5) * 60;
        wk[i] = Math.min(1, Math.sqrt(nx * nx + ny * ny)) * 0.8 + Math.random() * 0.35;
      } else {
        x[i] = d.hx; y[i] = d.hy; wk[i] = 0;
      }
    }

    var sDim = sprite(cssVar('--mut', '#ad979f'), 1.1, dpr);
    var spCache = {};
    var sp = new Array(n);
    for (i = 0; i < n; i++) {
      var gc = grid.dots[i].col;
      if (!gc) continue;
      var key = (gc[0] >> 3) + ',' + (gc[1] >> 3) + ',' + (gc[2] >> 3);
      if (!spCache[key]) spCache[key] = sprite('rgb(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ')', 1.7, dpr);
      sp[i] = spCache[key];
    }
    var age = fresh ? 0 : 3;
    var RP = Math.min(150, W * 0.42);
    var K = 0.045, DAMP = 0.905;

    var inst = {
      canvas: canvas, W: W, H: H, ptr: null, pressed: false, moved: false, R: RP,
      step: function (dt) {
        var s = Math.min(2, dt / 16.67);
        age += dt / 1000;
        var busy = age < 2.2 || !!inst.ptr;
        var damp = Math.pow(DAMP, s);
        var p = inst.ptr, pressed = inst.pressed;
        var i, g, dx, dy, d2, dd, f, k;
        for (i = 0; i < n; i++) {
          if (age < wk[i]) { busy = true; continue; }
          g = grid.dots[i];
          k = K;
          if (p) {
            dx = x[i] - p.x; dy = y[i] - p.y;
            d2 = dx * dx + dy * dy;
            if (pressed) {
              if (d2 < RP * RP) {
                dd = Math.sqrt(d2) + 0.01;
                f = 1 - dd / RP;
                k = K * (1 - 0.92 * f);
                vx[i] -= dx / dd * f * 2.6 * s;
                vy[i] -= dy / dd * f * 2.6 * s;
                vx[i] += -dy / dd * f * 0.5 * s;
                vy[i] += dx / dd * f * 0.5 * s;
                if (dd < 22) { var core = (1 - dd / 22) * 1.6 * s; vx[i] += dx / dd * core; vy[i] += dy / dd * core; }
              }
            } else if (d2 < 90 * 90 && d2 > 0.01) {
              dd = Math.sqrt(d2); f = 1 - dd / 90; f *= f;
              vx[i] += dx / dd * f * 5 * s;
              vy[i] += dy / dd * f * 5 * s;
            }
          }
          vx[i] += (g.hx - x[i]) * k * s;
          vy[i] += (g.hy - y[i]) * k * s;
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
        for (i = 0; i < n; i++) {
          g = grid.dots[i];
          a = 0.26 * g.fade * smooth((age - wk[i]) / 0.25);
          if (a < 0.012) continue;
          ctx.globalAlpha = a;
          ctx.drawImage(sDim.img, x[i] - sDim.half, y[i] - sDim.half, sDim.size, sDim.size);
        }
        for (i = 0; i < n; i++) {
          g = grid.dots[i];
          if (g.lit <= 0) continue;
          a = g.a * litOn * smooth((age - wk[i]) / 0.25);
          if (a < 0.02) continue;
          ctx.globalAlpha = a;
          ctx.drawImage(sp[i].img, x[i] - sp[i].half, y[i] - sp[i].half, sp[i].size, sp[i].size);
        }
        ctx.globalAlpha = 1;
      },
      burst: function (bx, by, power) {
        var p = power || 24, reach = W * 0.75;
        for (var i = 0; i < n; i++) {
          var dx = x[i] - bx, dy = y[i] - by;
          var d = Math.sqrt(dx * dx + dy * dy) + 1;
          var f = p * Math.pow(Math.max(0, 1 - d / reach), 1.1);
          if (f <= 0) continue;
          var ang = (Math.random() - 0.5) * 0.9;
          var ca = Math.cos(ang), sa = Math.sin(ang);
          var ux = (dx / d) * ca - (dy / d) * sa, uy = (dx / d) * sa + (dy / d) * ca;
          var sp = f * (0.5 + Math.random() * 0.9);
          vx[i] += ux * sp; vy[i] += uy * sp;
        }
        wake(inst);
      },
      onUp: function (p) { inst.burst(p.x, p.y, 24); },
      state: function () {
        var maxDisp = 0;
        for (var i = 0; i < n; i++) {
          var g = grid.dots[i];
          var dd = Math.abs(x[i] - g.hx) + Math.abs(y[i] - g.hy);
          if (dd > maxDisp) maxDisp = dd;
        }
        return { dots: n, lit: grid.dots.filter(function (d) { return d.lit > 0; }).length, maxDisp: maxDisp, age: age };
      },
      nearest: function (px, py) {
        var best = 0, bd = 1e9;
        for (var i = 0; i < n; i++) { var d = Math.abs(x[i] - px) + Math.abs(y[i] - py); if (d < bd) { bd = d; best = i; } }
        return { x: x[best], y: y[best], d: bd };
      }
    };

    if (still) {
      inst.draw();
    } else {
      pointerFor(canvas, inst, RP);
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
    buildGrid: buildGrid,
    bottleColor: bottleColor
  };
});
