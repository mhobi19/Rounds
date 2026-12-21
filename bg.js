/* Rounds – Hintergründe.
   Alles ist mit Canvas gezeichnet: keine Fotos, keine Stock- oder KI-Bilder.
   Jede Szene bekommt (Zeichenfläche, Breite, Höhe, Einheit U, Zufall R).
   U = Breite / 390, damit Vorschau und Vollbild gleich aussehen.
   Farben stehen in OKLCH und werden hier in sRGB umgerechnet, damit es auch auf älteren Safari-Versionen läuft. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RoundsBg = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TAU = Math.PI * 2;

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ok(L, C, H, A) {
    var a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    var l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
    var m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
    var s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    var r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    var g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    var bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
    function f(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); }
    return 'rgba(' + f(r) + ',' + f(g) + ',' + f(bl) + ',' + (A == null ? 1 : A) + ')';
  }

  function lg(c, x0, y0, x1, y1, st) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < st.length; i++) g.addColorStop(st[i][0], st[i][1]);
    return g;
  }
  function glow(c, x, y, r, L, C, H, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, ok(L, C, H, a));
    g.addColorStop(1, ok(L, C, H, 0));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function vignette(c, w, h, a) {
    var g = c.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h * 0.45, Math.max(w, h) * 0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  function pick(R, arr) { return arr[Math.floor(R() * arr.length) % arr.length]; }

  /* ---------- Gläser: Profil von unten (0) nach oben (1), Halbbreite in U ---------- */
  var GL = {
    pint: { H: 84, k: [[0, 12], [1, 21]] },
    weizen: { H: 112, k: [[0, 10], [0.22, 12.5], [0.46, 16.5], [0.64, 14.5], [0.84, 17.5], [1, 20]] },
    stange: { H: 96, k: [[0, 12], [1, 13.5]] },
    tulpe: { H: 108, k: [[0, 17], [0.03, 17], [0.07, 3.5], [0.3, 3], [0.37, 11], [0.52, 18], [0.8, 16.5], [1, 13.5]] },
    krug: { H: 88, k: [[0, 22], [0.06, 23.5], [1, 21.5]], handle: true },
    kelch: { H: 100, k: [[0, 15], [0.03, 15], [0.07, 3], [0.38, 3], [0.5, 10], [0.64, 16.5], [0.82, 17], [1, 12.5]] },
    shot: { H: 34, k: [[0, 8], [1, 11.5]] },
    flasche: { H: 104, k: [[0, 12], [0.5, 12], [0.57, 10.5], [0.66, 5.5], [0.78, 4.6], [0.93, 4.6], [0.94, 5.8], [1, 5.8]], bottle: true }
  };
  var ORDER = ['pint', 'pint', 'pint', 'weizen', 'weizen', 'weizen', 'stange', 'stange', 'tulpe', 'tulpe', 'krug', 'kelch', 'shot', 'flasche', 'flasche'];
  var BEER = [{ L: 0.68, C: 0.15, H: 78 }, { L: 0.5, C: 0.13, H: 62 }, { L: 0.74, C: 0.12, H: 88 }];

  function prof(k, t) {
    for (var i = 1; i < k.length; i++) {
      if (t <= k[i][0]) {
        var a = k[i - 1], b = k[i], u = (t - a[0]) / ((b[0] - a[0]) || 1);
        u = u * u * (3 - 2 * u);
        return a[1] + (b[1] - a[1]) * u;
      }
    }
    return k[k.length - 1][1];
  }
  function maxhw(g) {
    var m = 0;
    for (var i = 0; i < g.k.length; i++) if (g.k[i][1] > m) m = g.k[i][1];
    return m;
  }
  function lathe(c, g, x, y, s) {
    var N = 30, i, t;
    c.beginPath();
    for (i = 0; i <= N; i++) {
      t = i / N;
      if (i === 0) c.moveTo(x - prof(g.k, t) * s, y - t * g.H * s);
      else c.lineTo(x - prof(g.k, t) * s, y - t * g.H * s);
    }
    for (i = N; i >= 0; i--) {
      t = i / N;
      c.lineTo(x + prof(g.k, t) * s, y - t * g.H * s);
    }
    c.closePath();
  }

  function glassAt(c, g, x, y, s, liq) {
    var m = maxhw(g) * s, Hs = g.H * s;
    if (g.bottle) {
      lathe(c, g, x, y, s);
      c.fillStyle = lg(c, x - m, 0, x + m, 0, [[0, ok(0.18, 0.06, 62)], [0.3, ok(0.5, 0.1, 68)], [0.62, ok(0.3, 0.08, 62)], [1, ok(0.15, 0.05, 60)]]);
      c.fill();
      c.fillStyle = ok(0.84, 0.05, 90, 0.9); c.fillRect(x - m, y - Hs * 0.42, m * 2, Hs * 0.2);
      c.fillStyle = ok(0.36, 0.14, 20, 0.95); c.fillRect(x - m, y - Hs * 0.33, m * 2, 3 * s);
      c.fillStyle = ok(0.74, 0.12, 85); c.fillRect(x - 5.8 * s, y - Hs, 11.6 * s, 4.5 * s);
      return;
    }
    lathe(c, g, x, y, s);
    c.fillStyle = lg(c, x - m, 0, x + m, 0, [[0, ok(0.88, 0.03, 85, 0.3)], [0.2, ok(0.86, 0.03, 85, 0.1)], [0.5, ok(0.8, 0.02, 85, 0.05)], [0.82, ok(0.86, 0.03, 85, 0.12)], [1, ok(0.92, 0.03, 85, 0.36)]]);
    c.fill();
    if (liq) {
      c.save();
      lathe(c, g, x, y, s);
      c.clip();
      var top = y - Hs * liq.lv;
      c.fillStyle = lg(c, 0, top, 0, y, [[0, ok(liq.L + 0.1, liq.C, liq.H, 0.88)], [1, ok(liq.L - 0.08, liq.C, liq.H, 0.92)]]);
      c.fillRect(x - m - 2, top, m * 2 + 4, y - top);
      if (liq.foam) {
        c.fillStyle = ok(0.94, 0.03, 92, 0.92);
        c.fillRect(x - m - 2, top - Hs * liq.foam, m * 2 + 4, Hs * liq.foam + 1);
      }
      c.restore();
    }
    lathe(c, g, x, y, s);
    c.strokeStyle = ok(0.93, 0.04, 88, 0.38); c.lineWidth = 1.3 * s; c.stroke();
    c.strokeStyle = ok(0.97, 0.03, 90, 0.3); c.lineWidth = 2 * s;
    c.beginPath(); c.moveTo(x - m * 0.55, y - Hs * 0.14); c.lineTo(x - m * 0.5, y - Hs * 0.72); c.stroke();
    if (g.handle) {
      c.strokeStyle = ok(0.9, 0.04, 88, 0.34); c.lineWidth = 4.2 * s;
      c.beginPath(); c.ellipse(x + m + 2 * s, y - Hs * 0.5, 12 * s, Hs * 0.26, 0, -Math.PI / 2, Math.PI / 2); c.stroke();
    }
  }

  /* ---------- 1) Gläserregal ---------- */
  function glaeser(c, w, h, U, R) {
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, ok(0.23, 0.055, 18)], [0.5, ok(0.17, 0.045, 18)], [1, ok(0.1, 0.03, 18)]]);
    c.fillRect(0, 0, w, h);
    glow(c, w * 0.66, h * 0.28, 380 * U, 0.62, 0.12, 70, 0.24);
    glow(c, w * 0.14, h * 0.64, 300 * U, 0.5, 0.1, 60, 0.14);
    var gap = Math.max(h * 0.2, 140 * U), y0 = h * 0.17, last = '';
    for (var row = 0; y0 + row * gap < h - 30 * U; row++) {
      var y = y0 + row * gap;
      c.fillStyle = lg(c, 0, y, 0, y + 11 * U, [[0, ok(0.42, 0.07, 62)], [0.14, ok(0.3, 0.06, 58)], [1, ok(0.15, 0.04, 55)]]);
      c.fillRect(0, y, w, 11 * U);
      c.fillStyle = lg(c, 0, y + 11 * U, 0, y + 80 * U, [[0, ok(0.9, 0.12, 85, 0.34)], [1, ok(0.9, 0.12, 85, 0)]]);
      c.fillRect(0, y + 11 * U, w, 70 * U);
      var x = -14 * U + R() * 16 * U;
      while (x < w + 6 * U) {
        var key;
        do { key = pick(R, ORDER); } while (key === last);
        last = key;
        var g = GL[key], s = U * (0.9 + R() * 0.2), m = maxhw(g) * s, liq = null;
        if (key === 'pint' || key === 'weizen' || key === 'stange' || key === 'tulpe' || key === 'krug') {
          if (R() < 0.62) { var kind = pick(R, BEER); liq = { lv: 0.66 + R() * 0.16, foam: 0.08 + R() * 0.05, L: kind.L, C: kind.C, H: kind.H }; }
        } else if (key === 'kelch' && R() < 0.5) {
          liq = { lv: 0.55, foam: 0, L: 0.3, C: 0.12, H: 15 };
        } else if (key === 'shot' && R() < 0.6) {
          liq = { lv: 0.7, foam: 0, L: 0.7, C: 0.13, H: 80 };
        }
        glassAt(c, g, x + m, y, s, liq);
        x += m * 2 + (8 + R() * 20) * U + (g.handle ? 14 * U : 0);
      }
    }
    vignette(c, w, h, 0.5);
  }

  /* ---------- 2) Biergarten ---------- */
  function palm(c, x, y, sz, rot, col) {
    c.fillStyle = col;
    for (var k = -3; k <= 3; k++) {
      c.save();
      c.translate(x, y);
      c.rotate(rot + k * 0.4);
      c.beginPath();
      c.ellipse(0, sz * 0.52, sz * 0.15 * (1 - Math.abs(k) * 0.06), sz * 0.52, 0, 0, TAU);
      c.fill();
      c.restore();
    }
  }
  function bulb(c, x, y, U) {
    c.globalCompositeOperation = 'lighter';
    glow(c, x, y, 34 * U, 0.72, 0.15, 75, 0.34);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = ok(0.98, 0.08, 95); c.beginPath(); c.arc(x, y, 3.4 * U, 0, TAU); c.fill();
    c.fillStyle = ok(0.35, 0.02, 60); c.fillRect(x - 1.8 * U, y - 7 * U, 3.6 * U, 4 * U);
  }
  function festoon(c, x0, y0, x1, y1, sag, n, U) {
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    c.strokeStyle = ok(0.08, 0.02, 60, 0.95); c.lineWidth = 1.4 * U;
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
    for (var i = 1; i < n; i++) {
      var t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
      bulb(c, a * x0 + b * mx + d * x1, a * y0 + b * my + d * y1 + 6 * U, U);
    }
  }
  function table(c, cx, y, sc, U) {
    var s = U * sc, tw = 190 * s;
    glow(c, cx, y - 30 * s, 150 * s, 0.8, 0.13, 80, 0.2);
    c.fillStyle = ok(0.1, 0.025, 55);
    c.fillRect(cx - tw * 0.42, y, 7 * s, 64 * s);
    c.fillRect(cx + tw * 0.42 - 7 * s, y, 7 * s, 64 * s);
    c.fillStyle = lg(c, 0, y - 5 * s, 0, y + 6 * s, [[0, ok(0.36, 0.06, 58)], [1, ok(0.18, 0.04, 55)]]);
    c.fillRect(cx - tw / 2, y - 5 * s, tw, 11 * s);
    var liq = { lv: 0.72, foam: 0.1, L: 0.64, C: 0.15, H: 78 };
    glassAt(c, GL.krug, cx - tw * 0.22, y - 5 * s, s * 0.8, liq);
    glassAt(c, GL.krug, cx + tw * 0.02, y - 5 * s, s * 0.86, liq);
    glassAt(c, GL.krug, cx + tw * 0.26, y - 5 * s, s * 0.78, liq);
    c.fillStyle = ok(0.11, 0.03, 55);
    c.fillRect(cx - tw * 0.55, y + 34 * s, tw * 1.1, 8 * s);
    c.fillRect(cx - tw * 0.5, y + 42 * s, 6 * s, 40 * s);
    c.fillRect(cx + tw * 0.5 - 6 * s, y + 42 * s, 6 * s, 40 * s);
  }
  function biergarten(c, w, h, U, R) {
    var hz = h * 0.6, i, x;
    c.fillStyle = lg(c, 0, 0, 0, hz, [[0, ok(0.2, 0.06, 255)], [0.5, ok(0.28, 0.08, 250)], [0.82, ok(0.46, 0.11, 55)], [1, ok(0.64, 0.13, 68)]]);
    c.fillRect(0, 0, w, hz + 2);
    glow(c, w * 0.3, hz, 340 * U, 0.74, 0.14, 65, 0.3);
    c.fillStyle = ok(0.13, 0.035, 165);
    for (x = -20 * U; x < w + 20 * U; x += 13 * U) { c.beginPath(); c.arc(x, hz + 4 * U, (14 + R() * 22) * U, 0, TAU); c.fill(); }
    c.fillStyle = lg(c, 0, hz, 0, h, [[0, ok(0.2, 0.04, 120)], [1, ok(0.07, 0.02, 150)]]);
    c.fillRect(0, hz + 2 * U, w, h);
    table(c, w * 0.72, hz + 0.09 * h, 0.62, U);
    table(c, w * 0.3, h * 0.8, 1, U);
    var dk = ok(0.19, 0.06, 148), dk2 = ok(0.12, 0.04, 150), lite = ok(0.3, 0.1, 138);
    for (i = 0; i < 52; i++) palm(c, R() * w * 1.1 - w * 0.05, R() * 0.17 * h - 8 * U, (48 + R() * 30) * U, (R() - 0.5) * 1.1, R() < 0.22 ? lite : dk);
    festoon(c, -12 * U, h * 0.1, w + 12 * U, h * 0.13, 44 * U, 13, U);
    festoon(c, -12 * U, h * 0.21, w + 12 * U, h * 0.17, 58 * U, 11, U);
    festoon(c, -12 * U, h * 0.33, w + 12 * U, h * 0.3, 36 * U, 12, U);
    for (i = 0; i < 32; i++) palm(c, R() * w * 1.1 - w * 0.05, R() * 0.05 * h - 14 * U, (58 + R() * 34) * U, (R() - 0.5) * 1.1, dk2);
    vignette(c, w, h, 0.4);
  }

  /* ---------- 3) Fasskeller ---------- */
  function barrel(c, cx, cy, len, hgt, U) {
    var x0 = cx - len / 2, x1 = cx + len / 2, he = hgt * 0.84, ty = cy - he / 2, by = cy + he / 2;
    var cT = 2 * (cy - hgt / 2) - ty, cB = 2 * (cy + hgt / 2) - by, k, f;
    function body() { c.beginPath(); c.moveTo(x0, ty); c.quadraticCurveTo(cx, cT, x1, ty); c.lineTo(x1, by); c.quadraticCurveTo(cx, cB, x0, by); c.closePath(); }
    body();
    c.fillStyle = lg(c, 0, cy - hgt / 2, 0, cy + hgt / 2, [[0, ok(0.3, 0.07, 58)], [0.32, ok(0.5, 0.1, 64)], [0.6, ok(0.36, 0.085, 56)], [1, ok(0.18, 0.05, 50)]]);
    c.fill();
    c.save();
    body();
    c.clip();
    c.strokeStyle = ok(0.12, 0.03, 50, 0.45); c.lineWidth = Math.max(1, U);
    for (k = -3; k <= 3; k++) {
      f = k / 3.6;
      c.beginPath(); c.moveTo(x0, cy + f * he / 2); c.quadraticCurveTo(cx, cy + f * (hgt - he / 2), x1, cy + f * he / 2); c.stroke();
    }
    var hoops = [0.1, 0.28, 0.72, 0.9];
    for (k = 0; k < hoops.length; k++) {
      var hx = x0 + len * hoops[k];
      c.fillStyle = ok(0.17, 0.015, 250); c.fillRect(hx - 4.5 * U, cy - hgt, 9 * U, hgt * 2);
      c.fillStyle = ok(0.6, 0.02, 250, 0.45); c.fillRect(hx - 4.5 * U, cy - hgt, 1.6 * U, hgt * 2);
    }
    c.restore();
    c.fillStyle = ok(0.44, 0.09, 68);
    c.beginPath(); c.ellipse(x1, cy, len * 0.045, he / 2, 0, 0, TAU); c.fill();
    c.strokeStyle = ok(0.2, 0.05, 55, 0.8); c.lineWidth = 1.4 * U; c.stroke();
    c.fillStyle = ok(0.08, 0.02, 50);
    c.beginPath(); c.ellipse(cx - len * 0.12, cy - hgt / 2 + 4 * U, 5 * U, 2.4 * U, 0, 0, TAU); c.fill();
  }
  function keller(c, w, h, U, R) {
    var bw = 46 * U, bh = 22 * U, row, x, i, a0, a1;
    c.fillStyle = ok(0.1, 0.02, 45); c.fillRect(0, 0, w, h);
    for (row = 0; row * bh < h; row++) {
      for (x = -(row % 2) * bw / 2; x < w; x += bw) {
        c.fillStyle = ok(0.2 + (R() - 0.5) * 0.04, 0.05, 46 + R() * 12);
        c.fillRect(x + 1, row * bh + 1, bw - 2, bh - 2);
      }
    }
    var ax = w / 2, ar = w * 0.43, asy = h * 0.5;
    c.beginPath(); c.moveTo(ax - ar, h); c.lineTo(ax - ar, asy); c.arc(ax, asy, ar, Math.PI, 0); c.lineTo(ax + ar, h); c.closePath();
    c.fillStyle = ok(0.07, 0.02, 45); c.fill();
    for (i = 0; i < 13; i++) {
      a0 = Math.PI + i * Math.PI / 13; a1 = a0 + Math.PI / 13 - 0.02;
      c.beginPath(); c.arc(ax, asy, ar, a0, a1); c.arc(ax, asy, ar + 26 * U, a1, a0, true); c.closePath();
      c.fillStyle = ok(0.3 + (R() - 0.5) * 0.04, 0.05, 58); c.fill();
    }
    for (row = 0; asy + row * 26 * U < h; row++) {
      c.fillStyle = ok(0.28 + (R() - 0.5) * 0.04, 0.05, 58);
      c.fillRect(ax - ar - 26 * U, asy + row * 26 * U + 1, 26 * U, 25 * U);
      c.fillStyle = ok(0.28 + (R() - 0.5) * 0.04, 0.05, 58);
      c.fillRect(ax + ar, asy + row * 26 * U + 1, 26 * U, 25 * U);
    }
    var ly = h * 0.37;
    glow(c, ax, ly, 330 * U, 0.85, 0.14, 78, 0.5);
    c.strokeStyle = ok(0.12, 0.02, 60); c.lineWidth = 2 * U;
    c.beginPath(); c.moveTo(ax, 0); c.lineTo(ax, ly - 16 * U); c.stroke();
    c.fillStyle = ok(0.12, 0.02, 60);
    c.fillRect(ax - 9 * U, ly - 18 * U, 18 * U, 5 * U);
    c.beginPath(); c.moveTo(ax - 9 * U, ly - 13 * U); c.lineTo(ax + 9 * U, ly - 13 * U); c.lineTo(ax + 12 * U, ly + 12 * U); c.lineTo(ax - 12 * U, ly + 12 * U); c.closePath();
    c.fillStyle = ok(0.97, 0.1, 90); c.fill();
    c.strokeStyle = ok(0.14, 0.02, 60); c.lineWidth = 2 * U; c.stroke();
    var fy = h * 0.9, len = 150 * U, hg = 124 * U;
    c.fillStyle = ok(0.2, 0.05, 55);
    c.fillRect(ax - ar, fy - 4 * U, ar * 2, 10 * U);
    barrel(c, ax - 80 * U, fy - hg * 0.5 - 4 * U, len, hg, U);
    barrel(c, ax + 80 * U, fy - hg * 0.5 - 4 * U, len, hg, U);
    barrel(c, ax, fy - hg * 1.42 - 4 * U, len, hg * 0.94, U);
    c.fillStyle = lg(c, 0, fy + 6 * U, 0, h, [[0, ok(0.16, 0.03, 50)], [1, ok(0.07, 0.02, 50)]]);
    c.fillRect(0, fy + 6 * U, w, h);
    vignette(c, w, h, 0.5);
  }

  /* ---------- 4) Sudhaus ---------- */
  function tank(c, cx, yt, d, bh, ch, yf, U) {
    var r = d / 2, yb = yt + bh, yc = yb + ch, dh = r * 0.42, k;
    c.fillStyle = ok(0.22, 0.02, 250);
    c.fillRect(cx - r * 0.78 - 4 * U, yb - 8 * U, 8 * U, yf - yb + 8 * U);
    c.fillRect(cx + r * 0.78 - 4 * U, yb - 8 * U, 8 * U, yf - yb + 8 * U);
    function body() {
      c.beginPath(); c.moveTo(cx - r, yt); c.quadraticCurveTo(cx, yt - dh * 2, cx + r, yt);
      c.lineTo(cx + r, yb); c.lineTo(cx + r * 0.1, yc); c.lineTo(cx - r * 0.1, yc); c.lineTo(cx - r, yb); c.closePath();
    }
    body();
    c.fillStyle = lg(c, cx - r, 0, cx + r, 0, [[0, ok(0.26, 0.025, 250)], [0.18, ok(0.52, 0.02, 250)], [0.34, ok(0.74, 0.015, 250)], [0.55, ok(0.5, 0.02, 250)], [0.8, ok(0.36, 0.025, 250)], [1, ok(0.24, 0.025, 250)]]);
    c.fill();
    c.save(); body(); c.clip();
    for (k = 0; k < 4; k++) {
      var wy = yt + bh * k / 3.2;
      c.fillStyle = ok(0.16, 0.02, 250, 0.55); c.fillRect(cx - r, wy, r * 2, 1.6 * U);
      c.fillStyle = ok(0.92, 0.01, 250, 0.18); c.fillRect(cx - r, wy + 1.6 * U, r * 2, 1 * U);
    }
    c.fillStyle = ok(0.3, 0.025, 250, 0.35); c.fillRect(cx - r, yt + bh * 0.18, r * 2, 34 * U);
    c.fillStyle = ok(0.95, 0.01, 250, 0.22); c.fillRect(cx - r * 0.46, yt - dh, 5 * U, bh + dh);
    c.restore();
    c.strokeStyle = ok(0.14, 0.02, 250, 0.9); c.lineWidth = 1.6 * U; c.beginPath(); c.ellipse(cx - r * 0.3, yt + bh * 0.46, 12 * U, 16 * U, 0, 0, TAU); c.stroke();
    c.fillStyle = ok(0.4, 0.02, 250, 0.6); c.beginPath(); c.ellipse(cx - r * 0.3, yt + bh * 0.46, 9 * U, 13 * U, 0, 0, TAU); c.fill();
    c.fillStyle = ok(0.66, 0.03, 95); c.beginPath(); c.arc(cx + r * 0.38, yt + bh * 0.66, 8 * U, 0, TAU); c.fill();
    c.strokeStyle = ok(0.4, 0.02, 250); c.lineWidth = 2 * U; c.stroke();
    c.fillStyle = ok(0.46, 0.16, 262); c.fillRect(cx - 16 * U, yt + bh * 0.1, 32 * U, 14 * U);
    c.fillStyle = ok(0.9, 0.02, 90, 0.8); c.fillRect(cx - 12 * U, yt + bh * 0.1 + 4 * U, 24 * U, 2 * U); c.fillRect(cx - 12 * U, yt + bh * 0.1 + 8 * U, 15 * U, 2 * U);
    c.fillStyle = ok(0.3, 0.02, 250); c.fillRect(cx - 5 * U, yc, 10 * U, 12 * U);
  }
  function pipe(c, pts, wd, U) {
    var i;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = ok(0.46, 0.11, 52); c.lineWidth = wd;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
    c.strokeStyle = ok(0.78, 0.1, 70, 0.8); c.lineWidth = wd * 0.28;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1] - wd * 0.2); for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0] - wd * 0.2 * (pts[i][0] === pts[i - 1][0] ? 1 : 0), pts[i][1] - wd * 0.2 * (pts[i][1] === pts[i - 1][1] ? 1 : 0)); c.stroke();
    c.lineCap = 'butt';
  }
  function sudhaus(c, w, h, U) {
    var x, y, t = 30 * U;
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, ok(0.27, 0.035, 245)], [1, ok(0.14, 0.03, 250)]]);
    c.fillRect(0, 0, w, h);
    c.strokeStyle = ok(0.9, 0.01, 250, 0.07); c.lineWidth = 1;
    for (x = 0; x < w; x += t) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (y = 0; y < h; y += t) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    var yf = h * 0.86, yp = h * 0.075;
    var T = [{ cx: w * 0.2, d: 112 * U, yt: h * 0.22, bh: h * 0.4, ch: h * 0.14 }, { cx: w * 0.52, d: 124 * U, yt: h * 0.13, bh: h * 0.5, ch: h * 0.14 }, { cx: w * 0.84, d: 108 * U, yt: h * 0.27, bh: h * 0.36, ch: h * 0.14 }];
    pipe(c, [[-10, yp], [w + 10, yp]], 9 * U, U);
    T.forEach(function (q) {
      pipe(c, [[q.cx, yp], [q.cx, q.yt - q.d * 0.21]], 7 * U, U);
      tank(c, q.cx, q.yt, q.d, q.bh, q.ch, yf, U);
    });
    c.fillStyle = ok(0.42, 0.17, 25);
    c.beginPath(); c.arc(w * 0.36, yp, 8 * U, 0, TAU); c.fill();
    c.fillStyle = lg(c, 0, yf, 0, h, [[0, ok(0.24, 0.02, 250)], [1, ok(0.1, 0.02, 250)]]);
    c.fillRect(0, yf, w, h - yf);
    c.fillStyle = ok(0.9, 0.01, 250, 0.1); c.fillRect(0, yf, w, 2 * U);
    c.fillStyle = lg(c, w * 0.05, 0, w * 0.9, h * 0.8, [[0, ok(0.95, 0.02, 230, 0.16)], [1, ok(0.95, 0.02, 230, 0)]]);
    c.beginPath(); c.moveTo(w * 0.02, 0); c.lineTo(w * 0.36, 0); c.lineTo(w * 1.0, h * 0.78); c.lineTo(w * 0.42, h * 0.84); c.closePath(); c.fill();
    vignette(c, w, h, 0.45);
  }

  /* ---------- 5) Gerstenfeld ---------- */
  function ear(c, bx, by, len, lean, col, awn, sw, n) {
    var tx = bx + lean * len, ty = by - len, qx = bx + lean * len * 0.25, qy = by - len * 0.55, i, p, px, py, sd;
    c.strokeStyle = col; c.lineWidth = sw;
    c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(qx, qy, tx, ty); c.stroke();
    var ang = Math.atan2(ty - qy, tx - qx), el = len * 0.3, gl = el / n;
    c.fillStyle = col;
    for (i = 0; i < n; i++) {
      p = (i + 0.6) * gl; px = tx + Math.cos(ang) * p; py = ty + Math.sin(ang) * p;
      for (sd = -1; sd <= 1; sd += 2) {
        c.save(); c.translate(px, py); c.rotate(ang + sd * 0.5);
        c.beginPath(); c.ellipse(gl * 0.5, 0, gl, gl * 0.5, 0, 0, TAU); c.fill();
        c.restore();
      }
    }
    if (awn) {
      c.strokeStyle = awn; c.lineWidth = Math.max(0.7, sw * 0.35);
      c.beginPath();
      for (i = 0; i < n; i++) {
        p = (i + 0.8) * gl; px = tx + Math.cos(ang) * p; py = ty + Math.sin(ang) * p;
        for (sd = -1; sd <= 1; sd += 2) {
          var al = el * (0.8 + 0.5 * i / n);
          c.moveTo(px, py); c.lineTo(px + Math.cos(ang + sd * 0.14) * al, py + Math.sin(ang + sd * 0.14) * al);
        }
      }
      c.stroke();
    }
  }
  function gerste(c, w, h, U, R) {
    var hz = h * 0.56, i, x, dens = Math.max(0.5, w / 390);
    c.fillStyle = lg(c, 0, 0, 0, hz, [[0, ok(0.18, 0.07, 12)], [0.45, ok(0.36, 0.12, 20)], [0.78, ok(0.66, 0.14, 60)], [1, ok(0.84, 0.12, 88)]]);
    c.fillRect(0, 0, w, hz + 2);
    glow(c, w * 0.72, hz - 6 * U, 230 * U, 0.97, 0.08, 95, 0.5);
    c.fillStyle = ok(0.97, 0.07, 95, 0.92); c.beginPath(); c.arc(w * 0.72, hz - 6 * U, 24 * U, 0, TAU); c.fill();
    c.fillStyle = ok(0.3, 0.07, 20, 0.85);
    c.beginPath(); c.moveTo(0, hz + 2);
    for (x = 0; x <= w; x += 10) c.lineTo(x, hz - (10 + 8 * Math.sin(x / (46 * U)) + 6 * Math.sin(x / (17 * U) + 1)) * U);
    c.lineTo(w, hz + 2); c.closePath(); c.fill();
    c.fillStyle = lg(c, 0, hz, 0, h, [[0, ok(0.64, 0.12, 82)], [0.4, ok(0.4, 0.1, 75)], [1, ok(0.13, 0.05, 60)]]);
    c.fillRect(0, hz, w, h - hz);
    var L = [
      { n: 120, ya: hz + 4 * U, yb: hz + 0.1 * h, len: 44, col: ok(0.7, 0.13, 86, 0.9), awn: ok(0.9, 0.1, 90, 0.5), sw: 1 * U, gr: 7 },
      { n: 56, ya: hz + 0.08 * h, yb: hz + 0.2 * h, len: 92, col: ok(0.5, 0.12, 80), awn: ok(0.85, 0.12, 88, 0.5), sw: 1.6 * U, gr: 9 },
      { n: 24, ya: hz + 0.22 * h, yb: h * 0.9, len: 170, col: ok(0.3, 0.085, 70), awn: ok(0.86, 0.12, 88, 0.55), sw: 2.6 * U, gr: 10 },
      { n: 9, ya: h * 0.94, yb: h * 1.02, len: 300, col: ok(0.12, 0.04, 60), awn: ok(0.8, 0.1, 86, 0.35), sw: 4.2 * U, gr: 11 }
    ];
    L.forEach(function (ly) {
      var n = Math.round(ly.n * dens);
      for (i = 0; i < n; i++) {
        ear(c, -20 * U + R() * (w + 40 * U), ly.ya + R() * (ly.yb - ly.ya), ly.len * U * (0.8 + R() * 0.4), (R() - 0.5) * 0.5, ly.col, ly.awn, ly.sw, ly.gr);
      }
    });
    vignette(c, w, h, 0.38);
  }

  /* ---------- 6) Zapfhähne ---------- */
  function zapf(c, w, h, U, R) {
    var x, k, i, pw = 36 * U;
    c.fillStyle = ok(0.2, 0.05, 40); c.fillRect(0, 0, w, h);
    for (x = 0; x < w; x += pw) {
      var L = 0.2 + (R() - 0.5) * 0.035;
      c.fillStyle = lg(c, x, 0, x + pw, 0, [[0, ok(L - 0.02, 0.05, 40)], [0.5, ok(L + 0.012, 0.055, 42)], [1, ok(L - 0.03, 0.05, 38)]]);
      c.fillRect(x, 0, pw, h);
      c.strokeStyle = ok(0.12, 0.03, 38, 0.3); c.lineWidth = 0.8 * U;
      for (k = 0; k < 5; k++) { var gx = x + R() * pw; c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx + (R() - 0.5) * 10 * U, h); c.stroke(); }
      c.fillStyle = ok(0.07, 0.02, 38, 0.7); c.fillRect(x, 0, 1.4 * U, h);
    }
    glow(c, w * 0.5, h * 0.2, 380 * U, 0.74, 0.12, 78, 0.3);
    var by = h * 0.26, bt = 26 * U, n = 5, tray = h * 0.5;
    var cols = [[0.34, 0.15, 20], [0.78, 0.13, 86], [0.42, 0.17, 262], [0.92, 0.03, 88], [0.34, 0.15, 20]];
    for (i = 0; i < n; i++) {
      var px = w * (i + 0.5) / n, hh = (116 + (i % 2 ? 0 : 18)) * U, hw = 15 * U, col = cols[i];
      c.beginPath();
      c.moveTo(px - 8 * U, by - 8 * U);
      c.bezierCurveTo(px - hw * 1.1, by - hh * 0.3, px - hw * 1.05, by - hh * 0.72, px - 9 * U, by - hh * 0.96);
      c.quadraticCurveTo(px, by - hh * 1.04, px + 9 * U, by - hh * 0.96);
      c.bezierCurveTo(px + hw * 1.05, by - hh * 0.72, px + hw * 1.1, by - hh * 0.3, px + 8 * U, by - 8 * U);
      c.closePath();
      c.fillStyle = lg(c, px - hw, 0, px + hw, 0, [[0, ok(col[0] - 0.12, col[1], col[2])], [0.38, ok(col[0] + 0.08, col[1], col[2])], [1, ok(col[0] - 0.14, col[1], col[2])]]);
      c.fill();
      c.fillStyle = ok(0.9, 0.03, 88, 0.9); c.fillRect(px - 8 * U, by - hh * 0.62, 16 * U, 26 * U);
      c.fillStyle = ok(col[0], col[1], col[2]); c.fillRect(px - 8 * U, by - hh * 0.62 + 20 * U, 16 * U, 6 * U);
    }
    c.fillStyle = lg(c, 0, by, 0, by + bt, [[0, ok(0.5, 0.09, 78)], [0.2, ok(0.86, 0.11, 92)], [0.5, ok(0.66, 0.11, 82)], [1, ok(0.3, 0.07, 70)]]);
    c.fillRect(-4, by, w + 8, bt);
    c.fillStyle = ok(0.97, 0.05, 95, 0.35); c.fillRect(0, by + bt * 0.22, w, 2 * U);
    for (i = 0; i < n; i++) {
      var tx = w * (i + 0.5) / n;
      c.fillStyle = lg(c, tx - 10 * U, 0, tx + 10 * U, 0, [[0, ok(0.4, 0.08, 74)], [0.4, ok(0.84, 0.11, 90)], [1, ok(0.3, 0.07, 70)]]);
      c.fillRect(tx - 11 * U, by - 4 * U, 22 * U, bt + 8 * U);
      c.fillRect(tx - 9 * U, by + bt, 18 * U, 28 * U);
      c.beginPath(); c.moveTo(tx - 6 * U, by + bt + 28 * U); c.lineTo(tx + 6 * U, by + bt + 28 * U); c.lineTo(tx + 3 * U, by + bt + 56 * U); c.lineTo(tx - 3 * U, by + bt + 56 * U); c.closePath(); c.fill();
    }
    var liqs = [{ lv: 0.7, foam: 0.1, L: 0.68, C: 0.15, H: 78 }, { lv: 0.52, foam: 0, L: 0.68, C: 0.15, H: 78 }, { lv: 0.74, foam: 0.1, L: 0.5, C: 0.13, H: 62 }];
    c.strokeStyle = ok(0.74, 0.15, 80, 0.9); c.lineWidth = 3.5 * U;
    c.beginPath(); c.moveTo(w * 0.5, by + bt + 56 * U); c.lineTo(w * 0.5, tray - GL.pint.H * U * 0.52); c.stroke();
    glassAt(c, GL.weizen, w * 0.3, tray, U * 0.95, liqs[0]);
    glassAt(c, GL.pint, w * 0.5, tray, U * 1.05, liqs[1]);
    glassAt(c, GL.stange, w * 0.7, tray, U * 1.0, liqs[2]);
    c.fillStyle = lg(c, 0, tray, 0, tray + 14 * U, [[0, ok(0.7, 0.01, 250)], [0.3, ok(0.5, 0.01, 250)], [1, ok(0.22, 0.01, 250)]]);
    c.fillRect(w * 0.08, tray, w * 0.84, 14 * U);
    c.fillStyle = ok(0.12, 0.01, 250, 0.7);
    for (x = w * 0.1; x < w * 0.9; x += 11 * U) c.fillRect(x, tray + 4 * U, 6 * U, 3 * U);
    c.fillStyle = lg(c, 0, tray + 22 * U, 0, h, [[0, ok(0.38, 0.07, 55)], [0.03, ok(0.2, 0.05, 50)], [1, ok(0.09, 0.03, 45)]]);
    c.fillRect(0, tray + 22 * U, w, h);
    var fr = h * 0.78;
    c.fillStyle = lg(c, 0, fr, 0, fr + 10 * U, [[0, ok(0.86, 0.1, 92)], [0.4, ok(0.6, 0.1, 82)], [1, ok(0.3, 0.07, 70)]]);
    c.fillRect(0, fr, w, 10 * U);
    c.fillStyle = ok(0.4, 0.08, 74);
    [0.15, 0.5, 0.85].forEach(function (f) { c.fillRect(w * f - 3 * U, fr + 10 * U, 6 * U, 42 * U); });
    vignette(c, w, h, 0.45);
  }

  function schlicht(c, w, h) {
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, ok(0.17, 0.05, 18)], [1, ok(0.09, 0.03, 18)]]);
    c.fillRect(0, 0, w, h);
  }

  var THEMES = [
    { id: 'aus', name: 'Schlicht', blur: 0, seed: 1, draw: schlicht },
    { id: 'glaeser', name: 'Gläserregal', blur: 2.2, seed: 11, draw: glaeser },
    { id: 'biergarten', name: 'Biergarten', blur: 2.4, seed: 22, draw: biergarten },
    { id: 'keller', name: 'Fasskeller', blur: 2.2, seed: 33, draw: keller },
    { id: 'sudhaus', name: 'Sudhaus', blur: 2.4, seed: 44, draw: sudhaus },
    { id: 'gerste', name: 'Gerstenfeld', blur: 2.6, seed: 55, draw: gerste },
    { id: 'zapf', name: 'Zapfhähne', blur: 2.2, seed: 66, draw: zapf }
  ];
  var DEFAULT_ID = 'glaeser';

  function byId(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return null;
  }

  function paint(canvas, id, cssW, cssH, scale) {
    var th = byId(id);
    if (!th) return false;
    canvas.width = Math.max(1, Math.round(cssW * scale));
    canvas.height = Math.max(1, Math.round(cssH * scale));
    var c = canvas.getContext('2d');
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, cssW, cssH);
    var U = Math.max(0.18, Math.min(cssW, cssH * 0.62) / 390);
    th.draw(c, cssW, cssH, U, rng(th.seed));
    return true;
  }

  function thumb(canvas, id) { return paint(canvas, id, 72, 128, 2); }

  function mount(wrap, canvas, id) {
    var cur = id, tm = 0, last = { w: 0, h: 0 };
    function size() {
      return { w: Math.round(Math.max(320, window.innerWidth) * 1.12), h: Math.round(Math.max(480, window.innerHeight) * 1.06) };
    }
    function draw() {
      var th = byId(cur);
      if (!th || th.id === 'aus') { wrap.hidden = true; return; }
      wrap.hidden = false;
      last = size();
      paint(canvas, cur, last.w, last.h, 0.7);
      canvas.style.filter = th.blur ? 'blur(' + th.blur + 'px)' : 'none';
      wrap.setAttribute('data-bg', cur);
    }
    window.addEventListener('resize', function () {
      clearTimeout(tm);
      tm = setTimeout(function () {
        var s = size();
        if (Math.abs(s.w - last.w) > 30 || Math.abs(s.h - last.h) > 140) draw();
      }, 250);
    });
    draw();
    return {
      set: function (nid) {
        cur = nid;
        canvas.style.opacity = '0';
        setTimeout(function () { draw(); canvas.style.opacity = '1'; }, 180);
      },
      redraw: draw
    };
  }

  return {
    THEMES: THEMES,
    DEFAULT: DEFAULT_ID,
    byId: byId,
    has: function (id) { return !!byId(id); },
    paint: paint,
    thumb: thumb,
    mount: mount,
    ok: ok,
    rng: rng
  };
});
