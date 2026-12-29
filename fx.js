/* Rounds: Animationen für Ränge und neue Getränke. */
(function (root) {
  'use strict';
  var seq = 0, rankRun = null, drinkRun = null;

  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function make(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html) e.innerHTML = html;
    return e;
  }
  function anim(el, frames, ms, delay, easing) {
    if (!el || !el.animate) return;
    el.animate(frames, { duration: ms, delay: delay || 0, fill: 'both', easing: easing || 'cubic-bezier(.2,.8,.2,1)' });
  }

  function stopRank() {
    var r = rankRun;
    if (!r) return;
    rankRun = null;
    r.timers.forEach(clearTimeout);
    cancelAnimationFrame(r.raf);
    if (r.el.parentNode) r.el.parentNode.removeChild(r.el);
  }

  /* o: { tier 1-4, step 1-3, name, svg, preview, sealOnly } */
  function rank(host, o) {
    stopRank();
    var t = o.tier, i = t - 1, calm = reduced();
    var box = make('div', 'rfx t' + t + (o.preview ? ' preview' : ''));
    var run = rankRun = { el: box, timers: [], raf: 0 };
    function seal() {
      var s = make('button', 'rfx-seal', o.svg);
      s.type = 'button';
      s.setAttribute('data-action', 'rank-replay');
      s.setAttribute('aria-label', 'Rang ' + o.name + ', Animation noch einmal');
      box.appendChild(s);
    }
    if (o.preview) {
      box.setAttribute('role', 'button');
      box.setAttribute('aria-label', 'Vorschau schließen');
      box.tabIndex = 0;
      box.addEventListener('click', stopRank);
      box.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); stopRank(); } });
    }
    host.appendChild(box);
    if (o.preview) box.focus();
    if (o.sealOnly && !o.preview) { seal(); return; }

    var size = [50, 60, 72, 84][i] + (o.step - 1) * 2;
    var hit = [260, 420, 800, 1300][i], end = [1900, 2400, 3100, 4200][i], shade = [0.5, 0.6, 0.72, 0.86][i];
    var dim = make('i', 'rfx-dim'), rays = make('i', 'rfx-rays'), badge = make('div', 'rfx-badge', o.svg),
      label = make('div', 'rfx-name'), canvas = make('canvas'), frame = make('i', 'rfx-frame'), flash = make('i', 'rfx-flash');
    var rings = [make('i', 'rfx-ring'), make('i', 'rfx-ring'), make('i', 'rfx-ring')];
    label.textContent = o.name;
    label.appendChild(make('small', '', 'Stufe ' + ['I', 'II', 'III', 'IV'][i]));
    badge.style.width = 'min(' + size + 'vw,' + size * 4.4 + 'px)';
    [dim, rays].concat(rings, [badge, label, canvas, frame, flash]).forEach(function (e) { box.appendChild(e); });
    if (o.preview) box.appendChild(make('p', 'rfx-hint', 'Tippen zum Schließen'));

    function finish() {
      if (rankRun !== run || o.preview) return;
      var b = badge.getBoundingClientRect(), w = box.getBoundingClientRect();
      var top = (parseFloat(getComputedStyle(box).paddingTop) || 0) + 40;
      var dx = 40 - (b.left - w.left + b.width / 2), dy = top - (b.top - w.top + b.height / 2);
      anim(badge, [{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(' + (52 / b.width) + ')' }], 450);
      [label, dim, rays, frame].forEach(function (e) { anim(e, [{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], 350); });
      run.timers.push(setTimeout(function () {
        if (rankRun !== run) return;
        cancelAnimationFrame(run.raf);
        box.innerHTML = '';
        seal();
      }, 460));
    }

    if (calm) {
      anim(dim, [{ opacity: 0 }, { opacity: shade }], 200);
      anim(badge, [{ opacity: 0 }, { opacity: 1 }], 200);
      anim(label, [{ opacity: 0 }, { opacity: 1 }], 200);
      run.timers.push(setTimeout(finish, 1500));
      return;
    }

    var ctx = canvas.getContext('2d'), dpr = Math.min(2, root.devicePixelRatio || 1), parts = [];
    var W = box.clientWidth, H = box.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.scale(dpr, dpr);
    function burst(n) {
      for (var k = 0; k < n; k++) {
        var a = Math.random() * 6.283, s = 4 + Math.random() * (9 + t * 2);
        parts.push({ x: W / 2, y: H * 0.44, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0.26, life: 45 + Math.random() * 45, s: 3 + Math.random() * 7, r: a });
      }
    }
    function rain(n) {
      for (var k = 0; k < n; k++) parts.push({ x: Math.random() * W, y: -Math.random() * H * 0.6, vx: Math.random() * 2 - 1, vy: 2 + Math.random() * 4, g: 0.04, life: 220, s: 5 + Math.random() * 8, r: Math.random() * 6 });
    }
    function tick() {
      ctx.clearRect(0, 0, W, H);
      parts = parts.filter(function (p) { return --p.life > 0 && p.y < H + 20; });
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.97; p.r += 0.12;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.globalAlpha = Math.min(1, p.life / 30);
        ctx.fillStyle = p.s > 7 ? '#fff0c2' : (t < 3 ? '#c9a862' : '#e8b24e');
        ctx.fillRect(-p.s / 2, -p.s / 5, p.s, p.s / 2.5);
        ctx.restore();
      });
      run.raf = requestAnimationFrame(tick);
    }
    tick();

    anim(dim, [{ opacity: 0 }, { opacity: shade }], t === 4 ? 600 : 200);
    if (t === 4) {
      anim(badge, [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(.2)', filter: 'brightness(0)', offset: 0 },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(.45)', filter: 'brightness(.5)', offset: 0.6 },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1.45)', filter: 'brightness(1.5)', offset: 0.82 },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', filter: 'brightness(1)', offset: 1 }
      ], hit + 250);
    } else {
      anim(badge, [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(2.6) rotate(' + (t === 3 ? -25 : 0) + 'deg)' },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(.9) rotate(0deg)', offset: 0.7 },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1) rotate(0deg)' }
      ], hit);
    }
    anim(label, [{ opacity: 0, transform: 'translateY(24px)', letterSpacing: '.28em' }, { opacity: 1, transform: 'none', letterSpacing: '0em' }], 500, hit + 120);

    run.timers.push(setTimeout(function () {
      var shake = [0, -9, 7, -5, 3, 0].map(function (x) { return { transform: 'translateX(' + (x * t / 2) + 'px)' }; });
      anim(badge.firstElementChild, shake, 360);
      rings.slice(0, Math.min(t, 3)).forEach(function (e, k) {
        anim(e, [{ opacity: 0.9, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(4)' }], 850, k * 170);
      });
      burst([24, 55, 100, 170][i] + (o.step - 1) * 10);
      if (t > 2) {
        anim(rays, [{ opacity: 0, transform: 'translate(-50%,-50%) rotate(0deg)' }, { opacity: 1, offset: 0.15 }, { opacity: 0.85, transform: 'translate(-50%,-50%) rotate(' + (o.preview ? 240 : 80) + 'deg)' }], o.preview ? 14000 : end - hit, 0, 'linear');
        anim(flash, [{ opacity: t === 4 ? 0.85 : 0.4 }, { opacity: 0 }], 450);
      }
      if (t === 4) {
        rain(150);
        run.timers.push(setTimeout(function () { burst(90); }, 500));
        anim(frame, [{ opacity: 0 }, { opacity: 1 }], 600, 300);
      }
    }, hit));
    run.timers.push(setTimeout(finish, end));
  }

  /* ---------- Neues Getränk ---------- */
  var SHAPE = {
    mug: ['M24 28H74L71 124Q70 130 63 130H35Q28 130 27 124Z', '<path d="M73 48h9q11 0 11 12v24q0 13-12 14l-10 1"/>'],
    wine: ['M22 26H78Q84 76 50 82Q16 76 22 26Z', '<path d="M50 82V126M30 129H70"/>'],
    flute: ['M36 14H64Q65 74 50 86Q35 74 36 14Z', '<path d="M50 86V128M33 131H67"/>'],
    shot: ['M27 62H73L65 128H35Z', ''],
    tumbler: ['M22 36H78L71 130H29Z', '']
  };

  function drinkStyle(category, name) {
    var n = String(name || '').toLowerCase();
    var pick = function (re, a, b) { return re.test(n) ? a : b; };
    switch (category) {
      case 'bier': return { shape: 'mug', c: '#e8a526', foam: true };
      case 'craft': return { shape: 'mug', c: '#b9651b', foam: true };
      case 'radler': return { shape: 'mug', c: '#f1d05a', foam: true };
      case 'wein': return { shape: 'wine', c: pick(/ros/, '#e58b8b', pick(/wei[sß]|riesling|grau/, '#e6d27a', '#8e1b33')) };
      case 'sekt': return { shape: 'flute', c: '#efd88a' };
      case 'spirituose': return { shape: 'shot', c: pick(/vodka|wodka|korn|gin|ouzo|sambuca|tequila/, '#cfe0ea', pick(/mexik/, '#b8321f', '#c47a2c')), slam: true };
      case 'likoer': return { shape: 'shot', c: '#6b2f1c', slam: true };
      case 'cocktail': return { shape: 'tumbler', c: '#ff8a3c', c2: '#c81e4a', ice: true, straw: true };
      case 'longdrink': return { shape: 'tumbler', c: pick(/cola|cuba|jacky|asbach/, '#5a2a14', '#8fc3d6'), ice: true, straw: true };
      case 'gluehwein': return { shape: 'mug', c: '#7d1628', steam: true };
      case 'cidre': return { shape: 'tumbler', c: '#d9a83a' };
      default: return { shape: 'tumbler', c: '#c9406a' };
    }
  }

  function glassSvg(s) {
    var id = 'rfxc' + (++seq), sh = SHAPE[s.shape], top = s.shape === 'shot' ? 74 : (s.shape === 'wine' ? 40 : (s.shape === 'flute' ? 26 : 42));
    var fill = s.c, defs = '<clipPath id="' + id + '"><path d="' + sh[0] + '"/></clipPath>';
    if (s.c2) { defs += '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s.c + '"/><stop offset="1" stop-color="' + s.c2 + '"/></linearGradient>'; fill = 'url(#' + id + 'g)'; }
    var liq = '<g class="liq"><rect x="0" y="' + top + '" width="100" height="' + (140 - top) + '" fill="' + fill + '"/>';
    if (s.foam) liq += '<g fill="#fff4dc"><rect x="0" y="' + (top - 8) + '" width="100" height="12"/><circle cx="30" cy="' + (top - 8) + '" r="8"/><circle cx="43" cy="' + (top - 11) + '" r="10"/><circle cx="58" cy="' + (top - 9) + '" r="9"/><circle cx="69" cy="' + (top - 8) + '" r="7"/></g>';
    liq += '</g>';
    var bubbles = '';
    for (var k = 0; k < (s.shape === 'flute' ? 9 : 6); k++) bubbles += '<circle class="bb" cx="' + (s.shape === 'flute' || s.shape === 'shot' ? 42 + Math.random() * 16 : 34 + Math.random() * 32).toFixed(1) + '" cy="' + (s.shape === 'flute' ? 76 : 116) + '" r="' + (1 + Math.random() * 1.8).toFixed(1) + '" fill="#fff" fill-opacity=".6"/>';
    var ice = s.ice ? '<g class="ice" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-opacity=".7"><rect x="32" y="48" width="18" height="18" rx="4" transform="rotate(-14 41 57)"/><rect x="50" y="60" width="17" height="17" rx="4" transform="rotate(18 58 68)"/></g>' : '';
    var straw = s.straw ? '<path class="straw" d="M56 112 74 6" fill="none" stroke="#e0ac4f" stroke-width="5" stroke-linecap="round"/>' : '';
    var steam = s.steam ? '<g class="steam" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"><path d="M38 22q-8-8 0-16"/><path d="M52 20q8-9 0-18"/><path d="M66 22q-7-8 0-15"/></g>' : '';
    return '<svg viewBox="0 -6 100 146" aria-hidden="true"><defs>' + defs + '</defs>' + straw + '<g clip-path="url(#' + id + ')">' + liq + bubbles + ice + '</g>' +
      '<g fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="' + sh[0] + '"/>' + sh[1] + '</g>' + steam + '</svg>';
  }

  function stopDrink() {
    var d = drinkRun;
    if (!d) return;
    drinkRun = null;
    clearTimeout(d.timer);
    if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
  }

  /* o: { category, name, big, sub } */
  function drink(o) {
    stopDrink();
    var s = drinkStyle(o.category, o.name), calm = reduced();
    var box = make('div', 'dfx');
    box.setAttribute('aria-hidden', 'true');
    var glass = make('div', 'dfx-glass', glassSvg(s)), num = make('div', 'dfx-num');
    num.textContent = o.big;
    num.appendChild(make('small', '', ''));
    num.lastChild.textContent = o.sub;
    box.appendChild(glass); box.appendChild(num);
    document.body.appendChild(box);
    var total = 1900;
    anim(box, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], total, 0, 'linear');
    if (!calm) {
      if (s.slam) anim(glass, [{ transform: 'translateY(-60vh) rotate(-12deg)' }, { transform: 'translateY(0) rotate(0) scale(1.18,.84)', offset: 0.6 }, { transform: 'scale(.95,1.06)', offset: 0.8 }, { transform: 'none' }], 520);
      else anim(glass, [{ transform: 'translateY(60px) scale(.6)' }, { transform: 'none' }], 420);
      anim(glass.querySelector('.liq'), [{ transform: 'translateY(100px)' }, { transform: 'translateY(0)' }], s.slam ? 450 : 850, s.slam ? 380 : 180, 'cubic-bezier(.3,.7,.3,1)');
      Array.prototype.forEach.call(glass.querySelectorAll('.bb'), function (b, k) {
        anim(b, [{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translateY(-' + (40 + k * 7) + 'px)', opacity: 0 }], 900, 500 + k * 80, 'linear');
      });
      if (s.ice) anim(glass.querySelector('.ice'), [{ transform: 'translateY(-90px)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'translateY(4px)', offset: 0.75 }, { transform: 'none' }], 620, 320);
      if (s.straw) anim(glass.querySelector('.straw'), [{ transform: 'translateY(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 700);
      if (s.steam) anim(glass.querySelector('.steam'), [{ transform: 'translateY(8px)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'translateY(-10px)', opacity: 0 }], 1200, 600);
      anim(num, [{ transform: 'translateY(26px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 620);
    }
    drinkRun = { el: box, timer: setTimeout(stopDrink, total) };
  }

  root.RoundsFx = { rank: rank, stopRank: stopRank, drink: drink, stopDrink: stopDrink };
})(window);
