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

  /* Farben der Flasche: 40 x 128 Felder, aus der Vorlage gemittelt (R,G,B je Byte, 0,0,0 = leer). */
  var PX_C = 40, PX_R = 128;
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
    if (!sw) return null;
    return [sr / sw, sg / sw, sb / sw];
  }

  /* Rundung des Glases: Mitte hell, Rand dunkel, Glanzstreifen links */
  function shade(u) {
    var round = Math.sqrt(Math.max(0, 1 - u * u));
    var s = 0.5 + 0.5 * round;
    var g = (u + 0.55) / 0.15;
    return Math.min(1.12, s + 0.2 * Math.exp(-g * g));
  }

  /* Eigenes Etikett: Kreis mit R, Schriftzug ROUNDS, goldene Linien */
  var LABEL_RGB = [238, 228, 210], INK_RGB = [132, 30, 60], GOLD_RGB = [206, 160, 72];
  var G_R = ['XXXX.', 'X...X', 'X...X', 'XXXX.', 'X.X..', 'X..X.', 'X...X'];
  var FONT = {
    R: ['XXX.', 'X..X', 'XXX.', 'X.X.', 'X..X'], O: ['.XX.', 'X..X', 'X..X', 'X..X', '.XX.'], U: ['X..X', 'X..X', 'X..X', 'X..X', '.XX.'],
    N: ['X..X', 'XX.X', 'X.XX', 'X..X', 'X..X'], D: ['XXX.', 'X..X', 'X..X', 'X..X', 'XXX.'], S: ['.XXX', 'X...', 'XXX.', '...X', 'XXX.']
  };
  var WORD = 'ROUNDS';

  function onBitmap(rows, w, h, lx, ly, cx, cy, cell) {
    var gx = Math.floor((lx - cx) / cell + w / 2), gy = Math.floor((ly - cy) / cell + h / 2);
    return gx >= 0 && gx < w && gy >= 0 && gy < h && rows[gy].charAt(gx) === 'X';
  }

  function inLabel(lx, ly, hw) {
    if (ly >= 0.51 && ly <= 0.875) return 1;
    if (ly >= 0.19 && ly <= 0.39) {
      var half = ly <= 0.3 ? hw : hw * (0.39 - ly) / 0.09;
      if (Math.abs(lx) <= half) return 2;
    }
    return 0;
  }

  function labelColor(lx, ly, hw, cell, kind) {
    var col = LABEL_RGB;
    if (kind === 1) {
      if (ly < 0.522 || ly > 0.863) col = GOLD_RGB;
      else {
        var ey = ly - 0.62, d = Math.sqrt(lx * lx + ey * ey);
        if (d > 0.066 && d < 0.079) col = INK_RGB;
        else if (d <= 0.066 && onBitmap(G_R, 5, 7, lx, ly, 0, 0.62, cell)) col = INK_RGB;
        else if (ly > 0.708 && ly < 0.718) col = GOLD_RGB;
        else {
          var gx = Math.floor(lx / cell + 14.5), gy = Math.floor((ly - 0.77) / cell + 2.5);
          if (gx >= 0 && gx < 29 && gy >= 0 && gy < 5 && gx % 5 < 4) {
            var rows = FONT[WORD.charAt(Math.floor(gx / 5))];
            if (rows[gy].charAt(gx % 5) === 'X') col = INK_RGB;
          }
        }
      }
    } else {
      var half = ly <= 0.3 ? hw : hw * (0.39 - ly) / 0.09;
      if (ly < 0.2 || (ly > 0.3 && half - Math.abs(lx) < 0.014)) col = GOLD_RGB;
    }
    return col;
  }

  /* Farbe eines Flaschenpunkts: Glas aus dem Foto, Etikett eigen, beides mit Rundung */
  function bottlePixel(lx, ly, hw, cell) {
    var u = hw > 0 ? lx / hw : 0;
    var kind = inLabel(lx, ly, hw);
    var sh = shade(u);
    var c;
    if (kind) {
      c = labelColor(lx, ly, hw, cell, kind);
      return [Math.min(255, c[0] * sh), Math.min(255, c[1] * sh), Math.min(255, c[2] * sh)];
    }
    c = bottleColor(lx, ly);
    for (var t = 1; !c && t <= 4; t++) c = bottleColor(lx * (1 - 0.12 * t), ly);
    if (ly < 0.06 && (!c || c[0] > c[2] + 60)) c = [176, 176, 170];
    if (!c || (ly > 0.06 && c[2] > c[0] * 0.8)) {
      var a = 0.55 + 0.6 * sh;
      c = [236 * a, 160 * a, 34 * a];
    }
    var rim = hw - Math.abs(lx) < 0.012 ? 1.22 : 1.1;
    return [Math.min(255, c[0] * rim + 8), Math.min(255, c[1] * rim + 8), Math.min(255, c[2] * rim + 8)];
  }

  function buildBottle(W, H, gap) {
    var hb = H * 0.94, cell = gap / hb;
    var cols = Math.max(1, Math.floor(W / gap)), rows = Math.max(1, Math.floor(H / gap));
    var dots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var hx = W / 2 + (c - (cols - 1) / 2) * gap, hy = H / 2 + (r - (rows - 1) / 2) * gap;
        // 1e-6: Bei gerader Spaltenzahl liegen Punkte genau auf Zellgrenzen, Rundung würde die Schrift verzerren.
        var lx = (hx - W / 2) / hb + 1e-6, ly = (hy - H / 2) / hb + 0.5;
        var hw = bottleHalfWidth(ly);
        if (hw <= 0 || Math.abs(lx) > hw) continue;
        dots.push({ hx: hx, hy: hy, col: bottlePixel(lx, ly, hw, cell), label: inLabel(lx, ly, hw) });
      }
    }
    return dots;
  }

  function buildBackdrop(W, H, gap) {
    var hb = H * 0.94;
    var cols = Math.max(1, Math.floor(W / gap)), rows = Math.max(1, Math.floor(H / gap));
    var dots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var hx = W / 2 + (c - (cols - 1) / 2) * gap, hy = H / 2 + (r - (rows - 1) / 2) * gap;
        var lx = (hx - W / 2) / hb, ly = (hy - H / 2) / hb + 0.5;
        if (Math.abs(lx) <= bottleHalfWidth(ly) + 0.03 && ly > -0.03 && ly < 1.03) continue;
        var nx = (hx - W / 2) / (W / 2), ny = (hy - H / 2) / (H / 2);
        var fade = 1 - smooth((Math.sqrt(nx * nx + ny * ny) - 0.5) / 0.55);
        if (fade < 0.03) continue;
        dots.push({ hx: hx, hy: hy, fade: fade });
      }
    }
    return dots;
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
  var BOTTLE_GAP = 2, BACK_GAP = 5;

  function stamp(data, cw, ch, cx, cy, rad, r, g, b, a) {
    var x0 = Math.max(0, Math.floor(cx - rad - 1)), x1 = Math.min(cw - 1, Math.ceil(cx + rad + 1));
    var y0 = Math.max(0, Math.floor(cy - rad - 1)), y1 = Math.min(ch - 1, Math.ceil(cy + rad + 1));
    for (var yy = y0; yy <= y1; yy++) {
      var dy = yy + 0.5 - cy;
      for (var xx = x0; xx <= x1; xx++) {
        var dx = xx + 0.5 - cx;
        var cov = rad + 0.5 - Math.sqrt(dx * dx + dy * dy);
        if (cov <= 0) continue;
        if (cov > 1) cov = 1;
        var sa = cov * a;
        var i = (yy * cw + xx) * 4;
        var da = data[i + 3] / 255;
        if (da === 0) {
          data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = sa * 255;
        } else {
          var k = da * (1 - sa), oa = sa + k;
          data[i] = (r * sa + data[i] * k) / oa;
          data[i + 1] = (g * sa + data[i + 1] * k) / oa;
          data[i + 2] = (b * sa + data[i + 2] * k) / oa;
          data[i + 3] = oa * 255;
        }
      }
    }
  }

  function parseRgb(str, fallback) {
    var m = /^#([0-9a-f]{6})$/i.exec(str || '');
    if (!m) return fallback;
    var v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  function hero(canvas) {
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var sz = sizeCanvas(canvas, 360, 270);
    var W = sz.W, H = sz.H, dpr = sz.dpr;
    var cw = canvas.width, ch = canvas.height;
    // Unter 240 px Höhe schrumpft das Raster mit, sonst ist der Schriftzug breiter als das Etikett.
    var gap = BOTTLE_GAP * Math.min(1, H / 240);
    var bottle = buildBottle(W, H, gap);
    var back = buildBackdrop(W, H, BACK_GAP);
    var nb = bottle.length, n = nb + back.length;
    var hx = new Float32Array(n), hy = new Float32Array(n);
    var x = new Float32Array(n), y = new Float32Array(n);
    var vx = new Float32Array(n), vy = new Float32Array(n), wk = new Float32Array(n);
    var cr = new Float32Array(n), cg = new Float32Array(n), cb = new Float32Array(n), fa = new Float32Array(n);
    var still = reduced();
    var fresh = !heroSeen && !still;
    heroSeen = true;
    var mut = parseRgb(cssVar('--mut', '#ad979f'), [173, 151, 159]);

    for (var i = 0; i < n; i++) {
      var isB = i < nb;
      var d = isB ? bottle[i] : back[i - nb];
      hx[i] = d.hx; hy[i] = d.hy;
      if (isB) { cr[i] = d.col[0]; cg[i] = d.col[1]; cb[i] = d.col[2]; fa[i] = 1; }
      else { cr[i] = mut[0]; cg[i] = mut[1]; cb[i] = mut[2]; fa[i] = 0.26 * d.fade; }
      var nx = (d.hx - W / 2) / (W / 2), ny = (d.hy - H / 2) / (H / 2);
      if (fresh) {
        x[i] = d.hx + (Math.random() - 0.5) * 60;
        y[i] = d.hy + (Math.random() - 0.5) * 60;
        wk[i] = Math.min(1, Math.sqrt(nx * nx + ny * ny)) * 0.8 + Math.random() * 0.35;
      } else {
        x[i] = d.hx; y[i] = d.hy; wk[i] = 0;
      }
    }

    var img = ctx.createImageData(cw, ch);
    var data = img.data;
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
        var i, dx, dy, d2, dd, f, k;
        for (i = 0; i < n; i++) {
          if (age < wk[i]) { busy = true; continue; }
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
          vx[i] += (hx[i] - x[i]) * k * s;
          vy[i] += (hy[i] - y[i]) * k * s;
          vx[i] *= damp; vy[i] *= damp;
          x[i] += vx[i] * s; y[i] += vy[i] * s;
          if (Math.abs(vx[i]) + Math.abs(vy[i]) > 0.03 || Math.abs(x[i] - hx[i]) + Math.abs(y[i] - hy[i]) > 0.06) busy = true;
        }
        return busy;
      },
      draw: function () {
        data.fill(0);
        var litOn = smooth((age - 1.0) / 0.9);
        var rB = gap * 0.47 * dpr, rD = (BOTTLE_GAP * 0.47 + (BACK_GAP / BOTTLE_GAP - 1) * 0.1) * dpr;
        var i, ap, a, t;
        for (i = 0; i < n; i++) {
          ap = smooth((age - wk[i]) / 0.25);
          if (ap <= 0) continue;
          if (i < nb) {
            t = litOn;
            a = (0.26 + 0.74 * t) * ap;
            stamp(data, cw, ch, x[i] * dpr, y[i] * dpr, rB,
              mut[0] + (cr[i] - mut[0]) * t, mut[1] + (cg[i] - mut[1]) * t, mut[2] + (cb[i] - mut[2]) * t, a);
          } else {
            a = fa[i] * ap;
            if (a < 0.012) continue;
            stamp(data, cw, ch, x[i] * dpr, y[i] * dpr, 1.15 * dpr, cr[i], cg[i], cb[i], a);
          }
        }
        ctx.putImageData(img, 0, 0);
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
          var dd = Math.abs(x[i] - hx[i]) + Math.abs(y[i] - hy[i]);
          if (dd > maxDisp) maxDisp = dd;
        }
        return { dots: n, bottle: nb, maxDisp: maxDisp, age: age };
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
    bottleColor: bottleColor,
    bottlePixel: bottlePixel,
    buildBottle: buildBottle,
    buildBackdrop: buildBackdrop
  };
});
