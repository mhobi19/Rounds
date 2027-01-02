/* Runde – Ansichten als HTML-Text (ohne DOM-Zugriff, daher in Node testbar).
   Alles, was von Nutzern kommt (Namen, Getränke), läuft durch esc(). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./logic.js'), require('./bg.js'));
  } else {
    root.RundeViews = factory(root.RundeLogic, root.RoundsBg);
  }
})(typeof self !== 'undefined' ? self : this, function (Logic, Bg) {
  'use strict';

  var esc = Logic.esc;
  var fmt = Logic.fmt;

  function pwField(label, name, ac, placeholder) {
    return '<div class="pw-field"><label>' + label + '<input name="' + name + '" type="password" minlength="8" autocomplete="' + ac + '"' +
      (placeholder ? ' placeholder="' + placeholder + '"' : '') + '></label>' +
      '<button type="button" class="pw-eye" data-action="pw-toggle" aria-label="Passwort anzeigen" aria-pressed="false">' + icon('eye') + '</button></div>';
  }

  function icon(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }


  var ILL_KEYS = { bier: 1, radler: 1, wein: 1, sekt: 1, spirituose: 1, cocktail: 1, likoer: 1, longdrink: 1, gluehwein: 1, cidre: 1, craft: 1, bowle: 1, foto: 1 };
  var CAT_HUE = { bier: 78, radler: 100, wein: 12, sekt: 88, spirituose: 55, cocktail: 345, likoer: 35, longdrink: 205, gluehwein: 20, cidre: 135, craft: 62, bowle: 355 };
  function ill(name, cls) {
    return '<svg class="ill' + (cls ? ' ' + cls : '') + '" viewBox="0 0 48 48" aria-hidden="true"><use href="#d-' + name + '"></use></svg>';
  }
  function emptyArt(keys) {
    return '<div class="empty-art' + (keys.length === 1 ? ' one' : '') + '" aria-hidden="true">' + keys.map(function (k, i) { return ill(k, 'e' + i); }).join('') + '</div>';
  }
  function emptyBlock(keys, title, sub) {
    return '<div class="empty">' + emptyArt(keys) + '<p class="empty-t">' + esc(title) + '</p>' + (sub ? '<p class="muted">' + esc(sub) + '</p>' : '') + '</div>';
  }

  function seg(action, dataKey, options, current) {
    return '<div class="seg" role="group"><span class="seg-indicator" aria-hidden="true"></span>' + options.map(function (o) {
      return '<button type="button" class="' + (o.value === current ? 'on' : '') + '" data-action="' + action + '" data-' + dataKey + '="' + esc(o.value) + '" aria-pressed="' + (o.value === current) + '">' + esc(o.label) + '</button>';
    }).join('') + '</div>';
  }

  var PERIODS = [
    { value: 'heute', label: 'Heute' },
    { value: 'woche', label: 'Woche' },
    { value: 'monat', label: 'Monat' },
    { value: 'gesamt', label: 'Gesamt' }
  ];

  /* ---------- Rang-Abzeichen (SVG, Verläufe liegen einmal in index.html) ---------- */
  function rkStar(cx, cy, r) {
    var p = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r;
      p.push((cx + rr * Math.cos(a)).toFixed(1) + ',' + (cy + rr * Math.sin(a)).toFixed(1));
    }
    return 'M' + p.join('L') + 'Z';
  }

  function rkChev(y, w) {
    return '<path d="M' + (50 - w) + ' ' + (y + 13) + ' L50 ' + y + ' L' + (50 + w) + ' ' + (y + 13) + '"/>';
  }

  /* Gibt Linien-Formen (Winkel) und Flächen-Formen (Balken, Sterne, Kranz) getrennt zurück. */
  function rkShape(r) {
    var n = r.step, i, line = '', area = '', sw = 6, xs;
    if (r.tier === 1) {
      for (i = 0; i < n; i++) line += rkChev(30 + i * 15 - (n - 1) * 5, 34);
    } else if (r.tier === 2) {
      sw = 5.5;
      for (i = 0; i < n; i++) line += rkChev(40 + i * 14 - (n - 1) * 5, 30);
      area += '<rect x="24" y="' + (24 - (n - 1) * 5) + '" width="52" height="6.5" rx="1.5"/>';
    } else if (r.tier === 3) {
      xs = n === 1 ? [50] : n === 2 ? [38, 62] : [26, 50, 74];
      xs.forEach(function (x, k) { area += '<path d="' + rkStar(x, n === 3 && k === 1 ? 44 : 50, n === 1 ? 20 : 14.5) + '"/>'; });
      area += '<rect x="22" y="74" width="56" height="5.5" rx="1.5"/>';
    } else {
      var R = 36;
      for (var k = 0; k < 8; k++) {
        var phi = (14 + k * 15.5) * Math.PI / 180;
        [-1, 1].forEach(function (sd) {
          var cx = 50 + sd * R * Math.sin(phi), cy = 53 + R * Math.cos(phi);
          var rot = Math.atan2(sd * Math.cos(phi), Math.sin(phi)) * 180 / Math.PI - sd * 14;
          area += '<ellipse cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" rx="3.4" ry="7.2" transform="rotate(' + rot.toFixed(0) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')"/>';
        });
      }
      var sp = n === 1 ? [[50, 50, 17]] : n === 2 ? [[40, 52, 11], [60, 52, 11]] : [[32, 55, 9.5], [50, 47, 11.5], [68, 55, 9.5]];
      sp.forEach(function (q) { area += '<path d="' + rkStar(q[0], q[1], q[2]) + '"/>'; });
    }
    return { line: line, area: area, sw: sw };
  }

  function rankSvg(id, big) {
    var r = Logic.rankInfo(id);
    if (!r) return '';
    var o = rkShape(r), f = r.tier < 3 ? 'rk-brass' : 'rk-gold';
    function layer(attrsLine, attrsArea, extra) {
      return '<g' + (extra || '') + '>' +
        (o.line ? '<g fill="none" stroke-linejoin="miter" ' + attrsLine + '>' + o.line + '</g>' : '') +
        (o.area ? '<g stroke-linejoin="round" ' + attrsArea + '>' + o.area + '</g>' : '') + '</g>';
    }
    var out = '';
    if (big) out += layer('stroke="#000" stroke-width="' + (o.sw + 1) + '"', 'fill="#000" stroke="#000" stroke-width="2"', ' transform="translate(0 2.5)" opacity=".55" filter="url(#rk-sh)"');
    out += layer('stroke="url(#rk-edge)" stroke-width="' + (o.sw + 2.6) + '"', 'fill="url(#rk-edge)" stroke="url(#rk-edge)" stroke-width="2.4"');
    out += layer('stroke="url(#' + f + ')" stroke-width="' + o.sw + '"', 'fill="url(#' + f + ')" stroke="url(#' + f + ')" stroke-width=".6"');
    out += layer('stroke="#fff" stroke-opacity=".45" stroke-width="1.2"', 'fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".9"', ' transform="translate(-.4 -1)"');
    return '<svg viewBox="' + (big ? '0 0 100 100' : '8 8 84 84') + '" role="img" aria-label="Rang ' + esc(r.name) + '">' + out + '</svg>';
  }

  function extras() { return typeof window !== 'undefined' && window.RoundsExtras ? window.RoundsExtras : null; }
  function skin(state, uid, kind) { var x = extras(); return x ? x.skinClass(state, uid, kind) : ''; }

  function rankBadge(state, uid) {
    var id = state && state.ranks ? state.ranks[uid] : null;
    var r = id ? Logic.rankInfo(id) : null;
    var x = extras();
    return (r ? '<span class="rk" title="' + esc(r.name) + '">' + rankSvg(id, false) + '</span>' : '') + (x ? x.boostMark(state, uid) : '');
  }


  /* ---------- Anmeldung ---------- */
  function authView(mode) {
    var signup = mode === 'signup';
    var head = '<div class="auth-card lg">' +
      '<div class="dots-hero" aria-hidden="true"><canvas id="dots-hero"></canvas></div>' +
      '<h1>Rounds</h1>';
    if (mode === 'forgot') {
      return head +
        '<p class="muted center">Wir schicken dir einen Link per E-Mail. Damit legst du ein neues Passwort fest.</p>' +
        '<form id="forgot-form" class="lg-form" novalidate>' +
          '<label>E-Mail<input name="email" type="email" autocomplete="email" inputmode="email" placeholder="du@beispiel.de"></label>' +
          '<button class="btn primary wide" type="submit">Link senden</button>' +
          '<p class="msg" id="auth-msg" role="alert"></p>' +
          '<button type="button" class="btn ghost wide" data-action="auth-mode" data-mode="login">Zurück zur Anmeldung</button>' +
        '</form>' +
      '</div>';
    }
    if (mode === 'recover') {
      return head +
        '<p class="muted center">Lege ein neues Passwort fest.</p>' +
        '<form id="recover-form" class="lg-form" novalidate>' +
          pwField('Neues Passwort', 'password', 'new-password', 'mindestens 8 Zeichen') +
          pwField('Noch einmal', 'password2', 'new-password', '') +
          '<button class="btn primary wide" type="submit">Passwort speichern</button>' +
          '<p class="msg" id="auth-msg" role="alert"></p>' +
        '</form>' +
      '</div>';
    }
    return '' +
      '<div class="auth-card lg">' +
        '<div class="dots-hero" aria-hidden="true"><canvas id="dots-hero"></canvas></div>' +
        '<h1>Rounds</h1>' +
        '<p class="muted center">Getränke tracken, Rangliste, Karte. Mit deinen Freunden.</p>' +
        seg('auth-mode', 'mode', [{ value: 'login', label: 'Anmelden' }, { value: 'signup', label: 'Registrieren' }], signup ? 'signup' : 'login') +
        '<form id="auth-form" class="lg-form" data-mode="' + (signup ? 'signup' : 'login') + '" novalidate>' +
          (signup ? '<label>Name<input name="name" type="text" maxlength="24" autocomplete="nickname" placeholder="So sehen dich die anderen"></label>' : '') +
          '<label>E-Mail<input name="email" type="email" autocomplete="email" inputmode="email" placeholder="du@beispiel.de"></label>' +
          pwField('Passwort', 'password', signup ? 'new-password' : 'current-password', 'mindestens 8 Zeichen') +
          '<label class="check"><input type="checkbox" class="sw" role="switch" name="keep" checked><span>Angemeldet bleiben</span></label>' +
          (signup ? '<label class="check"><input type="checkbox" name="adult"><span>Ich bin mindestens 18 Jahre alt.</span></label>' : '') +
          '<button class="btn primary wide" type="submit">' + (signup ? 'Konto erstellen' : 'Anmelden') + '</button>' +
          '<p class="msg" id="auth-msg" role="alert"></p>' +
          (signup ? '' : '<button type="button" class="linkbtn" data-action="auth-forgot">Passwort vergessen?</button>') +
        '</form>' +
        '<p class="tiny muted center"><a href="datenschutz.html">Datenschutz</a> · <a href="impressum.html">Impressum</a></p>' +
      '</div>';
  }

  /* ---------- Noch keine Gruppe ---------- */
  function noGroupView() {
    return '' +
      '<div class="stack">' +
        emptyArt(['bier', 'cocktail', 'wein']) +
        '<div class="card">' +
          '<h2>Mit Code beitreten</h2>' +
          '<p class="muted">Ein Freund schickt dir den 6-stelligen Code aus seiner Gruppe.</p>' +
          '<form id="join-form" class="inline-form" novalidate>' +
            '<input name="code" type="text" maxlength="12" autocapitalize="characters" autocomplete="one-time-code" placeholder="CODE" aria-label="Einladungscode">' +
            '<button class="btn primary" type="submit">Beitreten</button>' +
          '</form>' +
        '</div>' +
        '<div class="card">' +
          '<h2>Neue Gruppe</h2>' +
          '<p class="muted">Du wirst Admin und bekommst einen Einladungscode für deine Freunde.</p>' +
          '<form id="create-form" class="inline-form" novalidate>' +
            '<input name="name" type="text" maxlength="40" placeholder="z. B. Mallorca 2027" aria-label="Gruppenname">' +
            '<button class="btn primary" type="submit">Erstellen</button>' +
          '</form>' +
        '</div>' +
        '<p class="msg" id="group-msg" role="alert"></p>' +
        '<button class="btn ghost wide" data-action="logout">Abmelden</button>' +
        '<button class="btn danger wide" data-action="delete-account">Konto löschen</button>' +
      '</div>';
  }

  /* ---------- Rangliste ---------- */
  function limitOrNull(v) { return v == null ? null : Number(v); }

  function bar(used, limit) {
    var pct = limit > 0 ? Math.min(100, Math.round(used / limit * 100)) : 0;
    var cls = pct >= 100 ? ' full' : (pct >= 80 ? ' warn' : '');
    return '<div class="bar' + cls + '"><i style="width:' + pct + '%"></i></div>';
  }

  function ring(used, limit) {
    var C = 2 * Math.PI * 52;
    var has = limit != null && limit > 0;
    var pct = has ? Math.min(1, used / limit) : 0;
    var cls = !has ? ' none' : (pct >= 1 ? ' full' : (pct >= 0.8 ? ' warn' : ''));
    var sub = has ? 'von ' + Logic.points(limit).replace(/e$/, 'en') : Logic.pointWord(used) + ' · kein Limit';
    return '<div class="ring-wrap' + cls + '">' +
      '<svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle class="r-bg" cx="60" cy="60" r="52"></circle>' +
      (has ? '<circle class="r-fg" cx="60" cy="60" r="52" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct)).toFixed(1) + '" transform="rotate(-90 60 60)"></circle>' : '') +
      '</svg><div class="ring-num"><b>' + fmt(used) + '</b><small>' + esc(sub) + '</small></div></div>';
  }

  function urgencyNotes(t, lp, lg) {
    var items = [
      { kind: 'Punkte-Limit', unit: Logic.pointWord(lp - (Number(t.points) || 0)), used: Number(t.points) || 0, lim: lp },
      { kind: 'Alkohol-Limit', unit: 'g', used: Number(t.grams) || 0, lim: lg }
    ];
    var out = '';
    items.forEach(function (i) {
      var lvl = Logic.limitUrgency(i.used, i.lim);
      if (lvl === 'none') return;
      var text = lvl === 'full'
        ? i.kind + ' erreicht. Ab jetzt gibt es dafür nichts mehr.'
        : i.kind + ' fast erreicht. Noch ' + fmt(Math.max(0, i.lim - i.used)) + ' ' + i.unit + '.';
      out += '<p class="urg ' + lvl + '" role="status">' + icon('alert') + '<span>' + esc(text) + '</span></p>';
    });
    if (out) return out + '<p class="tiny muted">Wasser, Essen, Pausen.</p>';
    return (lp != null || lg != null) ? '<p class="tiny muted">Ab Limit gibt es keine Punkte mehr. Wasser, Essen, Pausen.</p>' : '';
  }

  /* Heute eingetragen, aber noch nicht gesendet. */
  function waitingTonight(state) {
    var day = Logic.partyDay(state.now || new Date());
    return (state.pending || []).filter(function (i) { return !i.failed && i.partyDay === day; });
  }

  function heimwegLink(state) {
    var t = state.today || {};
    return t.count > 0 || t.grams > 0 || waitingTonight(state).length ? '<button type="button" class="linkbtn" data-action="open-heimweg">' + icon('map') + 'Heimweg-Check</button>' : '';
  }

  function tonightCard(state) {
    var g = state.group;
    var n = waitingTonight(state).filter(function (i) { return i.groupId === g.id; }).length;
    var t = state.today || { points: 0, grams: 0, count: 0 };
    var lp = limitOrNull(g.daily_limit), lg = limitOrNull(g.alcohol_limit_g);
    var alc = '<div class="stat"><span class="stat-l">Alkohol</span><span class="stat-v">' + fmt(t.grams) + ' g</span>' +
      (lg == null ? '<span class="stat-s">kein Limit</span>' : bar(t.grams, lg) + '<span class="stat-s">von ' + fmt(lg) + ' g</span>') + '</div>';
    var cnt = '<div class="stat"><span class="stat-l">' + (t.count === 1 ? 'Getränk' : 'Getränke') + '</span><span class="stat-v">' + t.count + '</span><span class="stat-s">heute</span></div>';
    return '<div class="card tonight">' +
      '<div class="card-title">Dein Abend</div>' +
      '<div class="tonight-body">' + ring(t.points, lp) + '<div class="tonight-side">' + alc + cnt + '</div></div>' +
      (n ? '<p class="tiny muted">Ohne ' + n + (n === 1 ? ' wartendes Getränk.' : ' wartende Getränke.') + '</p>' : '') +
      urgencyNotes(t, lp, lg) +
      '<div class="t-links">' + heimwegLink(state) +
      (t.count > 0 ? '<button type="button" class="linkbtn" data-action="open-abend">' + icon('share') + 'Abend-Karte</button>' : '') + '</div>' +
    '</div>';
  }

  function wrappedBanner(state) {
    var w = Logic.wrappedWindow(state.now || new Date());
    if (!w || state.offline || !state.group || !Logic.recapKnown(state, w).mine) return '';
    return '<div class="card wr-banner"><div class="wr-banner-t"><b>Dein ' + esc(w.label) + ' ist da</b>' +
      '<span>Dein persönlicher Rückblick, nur für dich. Noch bis ' + esc(w.untilLabel) + '.</span></div>' +
      '<button type="button" class="btn primary" data-action="open-wrapped">Ansehen</button></div>';
  }

  /* Bleibt auch ohne Netz stehen, damit der Tipp darauf den Grund nennt. */
  function crewWrappedBanner(state) {
    var w = Logic.wrappedWindow(state.now || new Date());
    if (!w || !state.group || !Logic.recapKnown(state, w).any) return '';
    return '<div class="card wr-banner"><div class="wr-banner-t"><b>Euer ' + esc(w.label) + ' ist da</b>' +
      '<span>Der Rückblick für die ganze Gruppe. Noch bis ' + esc(w.untilLabel) + '.</span></div>' +
      '<button type="button" class="btn primary" data-action="open-crew-wrapped" aria-label="Gruppen-Rückblick ansehen">Ansehen</button></div>';
  }

  function dbar(points, max, gold) {
    var v = max > 0 ? Math.max(0, Math.min(1, points / max)) : 0;
    return '<canvas class="dbar" data-noswipe data-v="' + v.toFixed(3) + '"' + (gold ? ' data-hl="gold"' : '') + ' aria-hidden="true"></canvas>';
  }

  function shopCard(state) {
    var c = state.credit && state.creditUid === state.uid ? state.credit : null;
    var mine = state.ranks ? Logic.rankInfo(state.ranks[state.uid]) : null;
    var next = c ? Logic.nextRank(c.owned) : null;
    var price = 0;
    if (next) (c.items || []).forEach(function (i) { if (i.id === next.id) price = Number(i.price) || 0; });
    var bal = c ? Number(c.balance) || 0 : 0;
    var pct = price ? Math.max(0, Math.min(100, Math.round(bal / price * 100))) : 0;
    var badge = mine || next || Logic.RANKS[0];
    var sub = !c ? 'Ränge kaufen und tragen' : !next ? 'Alle Ränge gekauft' : bal >= price ? next.name + ' jetzt kaufbar' : 'Noch ' + Logic.money(price - bal) + ' bis ' + next.name;
    var unknown = state.offline && !mine && !c;
    if (unknown) sub = Logic.netText(state, 'Braucht Netz', 'Gerade nicht erreichbar');
    return '<button type="button" class="shopc" data-action="gsheet" data-kind="shop">' +
      '<span class="shopc-b' + (mine ? '' : ' none') + '">' + rankSvg(badge.id, true) + '</span>' +
      '<span class="shopc-t">' + (unknown ? '' : '<small>Shop</small>') + '<b>' + esc(unknown ? 'Shop' : mine ? mine.name : 'Noch kein Rang') + '</b><span class="shopc-sub">' + esc(sub) + '</span>' +
      (price ? '<span class="shopc-bar"><i style="width:' + pct + '%"></i></span>' : '') + '</span>' +
      (c ? '<span class="shopc-n"><b>' + Logic.money(bal) + '</b><small>Credits</small></span>' : '') +
      '</button>';
  }

  function usageCard(state) {
    if (state.usage !== 'ask') return '';
    return '<div class="card usage-ask"><p>Darf Rounds speichern, wann du die App öffnest und ob sie installiert ist? Nur der Betreiber sieht das, 90 Tage lang. Freiwillig. <a href="datenschutz.html">Datenschutz</a></p>' +
      '<div class="usage-row"><button type="button" class="btn" data-action="usage-yes">Ja</button><button type="button" class="btn" data-action="usage-no">Nein</button></div></div>';
  }

  var CONSENT = {
    usage: ['Nutzungsstatistik', 'Darf Rounds speichern, wann du die App öffnest und ob sie installiert ist? Nur der Betreiber sieht das, 90 Tage lang.'],
    geo: ['Standort', 'Darf Rounds den Ort zu deinen Getränken speichern? Deine Gruppe sieht ihn auf der Karte. Pro Getränk abwählbar.'],
    health: ['Zähler', 'Darf Rounds speichern, was du unter Kippe, Snus und Kotzen zählst? Diese Angaben können etwas über deine Gesundheit aussagen. Bei Nein bleiben die Zähler ausgeblendet.']
  };

  function consentProg(total, done) {
    var left = total - done;
    return {
      pct: Math.round((done + 1) / (total + 1) * 100),
      label: left <= 0 ? 'Alles beantwortet' : 'Noch ' + left + (left === 1 ? ' Frage' : ' Fragen')
    };
  }

  function consentView(c) {
    var rows = c.open.map(function (k) {
      var btn = function (value, label) {
        return '<button type="button" class="btn" data-action="consent-pick" data-key="' + k + '" data-value="' + value + '" aria-pressed="false">' + label + '</button>';
      };
      return '<section class="consent-q" role="group" aria-label="' + CONSENT[k][0] + '"><h3>' + CONSENT[k][0] + '</h3><p>' + CONSENT[k][1] + '</p>' +
        '<div class="usage-row">' + btn('on', 'Ja') + btn('off', 'Nein') + '</div></section>';
    }).join('');
    var pg = consentProg(c.open.length, 0);
    return '<div class="consent-card" role="dialog" aria-modal="true" aria-labelledby="consent-title">' +
      '<div class="consent-body"><div class="prog" role="progressbar" aria-label="Fortschritt" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pg.pct + '"><i id="consent-bar" style="width:' + pg.pct + '%"></i></div>' +
      '<small class="prog-l" id="consent-prog-l">' + pg.label + '</small>' +
      '<h2 id="consent-title" tabindex="-1">Deine Entscheidung</h2>' +
      '<p class="muted">Alles ist freiwillig und später unter Gruppe, Mein Profil &amp; Gerät änderbar. <a href="datenschutz.html">Datenschutz</a></p>' + rows + '</div>' +
      '<div class="consent-foot"><button type="button" id="consent-save" class="btn primary wide" data-action="consent-save" disabled>Weiter</button></div></div>';
  }

  var ERR_KINDS = { server: 'Serverfehler', absturz: 'Absturz', fehler: 'Fehler' };

  function errorsView(state) {
    if (state.errsErr) return '<p class="msg" role="alert">' + esc(state.errsErr) + '</p>';
    if (!state.errs) return '<p class="tiny muted">Wird geladen …</p>';
    if (!state.errs.length) return '<p class="muted">Keine Fehler in den letzten 30 Tagen</p>';
    var line = function (label, value) { return value ? '<p class="adm-line"><span>' + label + '</span><b>' + esc(value) + '</b></p>' : ''; };
    return '<p class="tiny muted">Letzte 30 Tage</p><div class="adm-list adm-err">' + state.errs.map(function (x) {
      var title = x.source && /^(Skriptfehler|Unbehandelter Fehler)$/.test(x.place) ? 'Absturz in ' + x.source : x.place;
      var d = new Date(x.last_at);
      var when = isNaN(d.getTime()) ? '' : d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      return '<details class="adm-p"><summary><span class="adm-who"><b>' + esc(title) + '</b><small>' + esc('v' + x.version + (when ? ' · zuletzt ' + when : '')) + '</small></span>' +
        '<span class="adm-cnt"><b>' + Logic.money(x.count) + '</b><small>mal</small></span></summary>' +
        '<div class="adm-more">' + line('Art', ERR_KINDS[x.kind] || x.kind) + line('Code', x.code) + line('Datei', x.source) + line('Meldung', x.message) + '</div></details>';
    }).join('') + '</div>';
  }

  function adminView(state) {
    if (!state.isOwner) return '';
    var head = '<div class="stack adm"><div class="adm-head"><h2>Dashboard</h2><button type="button" class="linkbtn" data-action="admin-reload">Aktualisieren</button></div>';
    var tab = state.adminTab === 'people' || state.adminTab === 'errors' ? state.adminTab : 'over';
    head += seg('admintab', 'mode', [{ value: 'over', label: 'Übersicht' }, { value: 'people', label: 'Personen' }, { value: 'errors', label: 'Fehler' }], tab);
    if (tab === 'errors') return head + errorsView(state) + '</div>';
    var a = state.admin;
    if (!a) return head + (state.adminErr ? '<p class="msg" role="alert">' + esc(state.adminErr) + '</p>' : '<p class="tiny muted">Wird geladen …</p>') + '</div>';
    var day = function (iso) {
      var d = new Date(iso);
      return iso && !isNaN(d.getTime()) ? d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : 'keine Daten';
    };
    var line = function (label, value) { return '<p class="adm-line"><span>' + label + '</span><b>' + value + '</b></p>'; };

    if (tab === 'people') {
      var people = a.people || [];
      var max = people.reduce(function (m, p) { return Math.max(m, Number(p.opens) || 0); }, 1);
      return head + '<div class="adm-list">' + people.map(function (p) {
        var seen = !!p.last_at;
        return '<details class="adm-p"><summary><span class="adm-av">' + esc(Logic.initial(p.name)) + '</span>' +
          '<span class="adm-who"><b>' + esc(p.name) + '</b><span class="adm-meter"><i style="width:' + Math.round((Number(p.opens) || 0) / max * 100) + '%"></i></span>' +
          '<small>' + (seen ? 'zuletzt ' + day(p.last_at) : 'keine Daten') + '</small></span>' +
          '<span class="adm-cnt"><b>' + Logic.money(p.drinks) + '</b><small>Getränke</small></span></summary>' +
          '<div class="adm-more">' + (seen ? line('Öffnungen, 30 Tage', Logic.money(p.opens)) + line('Aktive Tage, 30 Tage', Logic.money(p.days)) + line('Als App installiert', p.installed ? 'ja' : 'nicht gesehen') : '') +
          line('Gekaufte Ränge', Logic.money(p.ranks)) + line('Angemeldet seit', day(p.joined)) + '</div></details>';
      }).join('') + '</div><p class="tiny muted">Öffnungen und Installation gibt es nur von Leuten, die zugestimmt haben.</p></div>';
    }

    var hero = '<section class="adm-hero"><small>Aktiv in den letzten 7 Tagen</small><p><b>' + Logic.money(a.active_7d) + '</b><span>von ' + Logic.money(a.users) + ' Konten</span></p></section>';
    var chart = '';
    if (a.series && a.series.length) {
      var top = a.series.reduce(function (m, x) { return Math.max(m, x.drinks); }, 1);
      var sum = a.series.reduce(function (m, x) { return m + x.drinks; }, 0);
      chart = '<section class="adm-chart"><div class="adm-chart-h"><small>Getränke, 14 Tage</small><b>' + Logic.money(sum) + '</b></div>' +
        '<div class="adm-bars" role="img" aria-label="' + sum + ' Getränke in 14 Tagen, höchstens ' + top + ' an einem Tag">' + a.series.map(function (x, i) {
          return '<span class="adm-col' + (i === a.series.length - 1 ? ' now' : '') + '"><i style="height:' + (x.drinks ? Math.max(6, Math.round(x.drinks / top * 100)) : 2) + '%"></i></span>';
        }).join('') + '</div><div class="adm-axis"><span>' + day(a.series[0].day) + '</span><span>heute</span></div></section>';
    }
    return head + hero + chart + '<section class="adm-list">' +
      line('Getränke, 7 Tage', Logic.money(a.drinks_7d)) + line('Getränke gesamt', Logic.money(a.drinks)) + line('Neue Konten, 7 Tage', Logic.money(a.new_7d)) +
      (a.photo_bytes == null ? '' : line('Fotos gespeichert', Logic.money(a.photos)) + line('Speicher von 1 GB', Math.round(a.photo_bytes / 1048576) + ' MB')) +
      line('Als App installiert', Logic.money(a.installed)) + line('Rang-Käufe', Logic.money(a.purchases)) + line('Ausgegebene Credits', Logic.money(a.spent)) + '</section></div>';
  }

  function lt(title, side) { return '<header class="lt"><h1>' + esc(title) + '</h1>' + (side || '') + '</header>'; }

  function periodSeg(state) { return seg('period', 'period', PERIODS, state.period); }

  function periodRow(state) {
    return lt('Statistik', '<button type="button" class="linkbtn" data-action="rankmode" data-mode="board">Rangliste' + icon('chevron', 'go') + '</button>') + periodSeg(state);
  }

  function groupImage(state) {
    var g = state.group;
    var hit = g && g.image_path && state.groupImg && state.groupImg[g.image_path];
    return hit ? '<img class="gban-img" src="' + esc(hit.url) + '" alt="">' : '';
  }

  function groupBanner(state) {
    var g = state.group;
    if (!g) return '';
    var ms = sortedMembers(state);
    return '<div class="gban" style="--c:' + Logic.colorFor(g.id) + '">' + (groupImage(state) || '<span class="gban-init" aria-hidden="true">' + esc(Logic.initial(g.name)) + '</span>') +
      '<div class="gban-t"><h2><button type="button" class="gban-menu" data-action="group-menu" aria-label="' + esc(g.name) + ', Gruppe wechseln"><span>' + esc(g.name) + '</span>' + icon('chevron') + '</button></h2><div class="gban-m"><span class="avs">' + ms.slice(0, 5).map(function (m) {
        return avatar(m.user_id, memberName(m));
      }).join('') + '</span>' + (ms.length ? '<span>' + ms.length + (ms.length === 1 ? ' Mitglied' : ' Mitglieder') + '</span>' : '') + '</div></div></div>';
  }

  function chatCard(state) {
    if (!state.group) return '';
    var m = state.lastMsg, n = state.unread || 0;
    return '<button type="button" class="chatcard' + (n ? ' new' : '') + '" data-action="open-chat">' + icon('chat') +
      '<span class="chatcard-t"><b>' + esc(m ? m.name : 'Gruppenchat') + '</b><small>' + esc(m ? m.body : 'Schreib, wer heute dabei ist') + '</small></span>' +
      (n ? '<em>' + (n > 99 ? '99+' : n) + '</em>' : '') + icon('chevron') + '</button>';
  }

  function standLine(state, at) {
    return state.stale && at ? '<p class="tiny muted center">' + esc(Logic.standLabel(at, state.now || new Date())) + '</p>' : '';
  }

  /* Noch nichts geladen ist etwas anderes als leer. */
  function noStand(state, period) {
    if (!state.stale) return '<p class="tiny muted center">Wird geladen …</p>';
    return '<div class="empty"><p class="empty-t">' + (period && state.loadedAt ? 'Für diesen Zeitraum ist kein Stand gespeichert.' : 'Für diese Gruppe ist noch kein Stand gespeichert.') +
      '</p><p class="muted">' + Logic.netText(state, 'Mit Netz lädt er automatisch.', 'Er lädt, sobald der Server wieder antwortet.') + '</p></div>';
  }

  function rankView(state) {
    if (state.rankMode === 'stats') return statsView(state);
    var rows = Logic.rankRows(state.board || []);
    var html = '<div class="stack rank">' + groupBanner(state) + '<div class="igroup navrows">' + chatCard(state) + shopCard(state) + '</div>' +
      usageCard(state) + wrappedBanner(state) + crewWrappedBanner(state) + (state.stale && !state.loadedAt ? (heimwegLink(state) && '<div class="card tonight"><div class="t-links">' + heimwegLink(state) + '</div></div>') : tonightCard(state) + (extras() ? extras().moodCard(state) : '')) +
      '<div class="sec-head"><h2>Rangliste</h2><button type="button" class="linkbtn" data-action="rankmode" data-mode="stats">Statistik' + icon('chevron', 'go') + '</button></div>' +
      periodSeg(state);
    if (state.board === null) return html + noStand(state, true) + '</div>';
    html += standLine(state, state.boardAt);
    if (!rows.length) {
      html += emptyBlock(['wein', 'bier'], 'Noch niemand in der Gruppe.', '');
    } else if (rows.every(function (r) { return r.drinks === 0; })) {
      html += emptyBlock(['wein', 'bier', 'cocktail'], 'Noch keine Getränke in diesem Zeitraum.', 'Tippe unten auf das Plus.');
    }
    var maxPts = rows.reduce(function (m, r) { return r.points > m ? r.points : m; }, 0);
    var mine = Logic.myRank(rows, state.uid);
    if (mine && mine.points > 0) html += '<p class="rankline">Du bist auf Platz <b>' + mine.rank + '</b> von ' + mine.total + '</p>';
    var podium = rows.length >= 3 && rows[2].points > 0;
    var listRows = podium ? rows.slice(3) : rows;
    if (podium) {
      var order = [rows[1], rows[0], rows[2]];
      html += '<div class="podium">' + order.map(function (r) {
        var me = r.user_id === state.uid;
        return '<button type="button" class="pod p' + r.rank + (me ? ' me' : '') + skin(state, r.user_id, 'card') + '" data-action="person" data-user="' + esc(r.user_id) + '">' +
          (r.rank === 1 ? '<span class="pod-crown">' + icon('b-sieger') + '</span>' : '') +
          '<span class="av" style="--c:' + Logic.colorFor(r.user_id) + '">' + esc(Logic.initial(r.display_name)) + '</span>' +
          '<span class="pod-name">' + esc(r.display_name) + rankBadge(state, r.user_id) + (me ? '<em>du</em>' : '') + '</span>' +
          '<span class="pod-pts">' + fmt(r.points) + '</span>' +
          '<small>' + r.drinks + (r.drinks === 1 ? ' Getränk' : ' Getränke') + '</small>' +
          dbar(r.points, maxPts, r.rank === 1 && r.points > 0) +
          '<span class="pod-step">' + r.rank + '</span>' +
        '</button>';
      }).join('') + '</div>';
    }
    html += '<ol class="board">' + listRows.map(function (r) {
      var me = r.user_id === state.uid;
      var medal = r.points > 0 && r.rank <= 3 ? ' p' + r.rank : '';
      return '<li class="row' + (me ? ' me' : '') + (r.rank === 1 && r.points > 0 ? ' first' : '') + skin(state, r.user_id, 'card') + '"><button type="button" class="row-btn" data-action="person" data-user="' + esc(r.user_id) + '">' +
        '<span class="pos' + medal + '">' + r.rank + '</span>' +
        '<span class="av" style="--c:' + Logic.colorFor(r.user_id) + '">' + esc(Logic.initial(r.display_name)) + '</span>' +
        '<span class="who"><b>' + esc(r.display_name) + rankBadge(state, r.user_id) + (me ? '<em>du</em>' : '') + '</b><small>' + r.drinks + (r.drinks === 1 ? ' Getränk' : ' Getränke') + '</small>' + dbar(r.points, maxPts, r.rank === 1 && r.points > 0) + '</span>' +
        '<span class="pts">' + fmt(r.points) + '</span>' + icon('chevron', 'go') +
      '</button></li>';
    }).join('') + '</ol></div>';
    return html;
  }

  /* ---------- Statistik ---------- */
  function shortDay(day) { return String(day).slice(8) + '.' + String(day).slice(5, 7) + '.'; }

  function nameOf(state, uid) {
    var m = (state.members || []).filter(function (x) { return x.user_id === uid; })[0];
    return m && m.profiles ? m.profiles.display_name : '?';
  }

  function tile(label, value, unit) {
    return '<div class="tile"><span class="tile-v">' + esc(value) + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</span><span class="tile-l">' + esc(label) + '</span></div>';
  }

  function nightChart(perNight) {
    var max = 0;
    perNight.forEach(function (n) { if (n.points > max) max = n.points; });
    if (max <= 0) return '<p class="tiny muted">In den letzten 14 Abenden noch nichts eingetragen.</p>';
    var W = 280, H = 96, bw = 14, gap = (W - bw * perNight.length) / (perNight.length - 1);
    var bars = perNight.map(function (n, i) {
      var h = n.points > 0 ? Math.max(3, Math.round(n.points / max * (H - 10))) : 2;
      var x = (i * (bw + gap)).toFixed(1);
      var last = i === perNight.length - 1;
      return '<rect class="nbar' + (last ? ' now' : '') + (n.points > 0 ? '' : ' zero') + '" x="' + x + '" y="' + (H - h) + '" width="' + bw + '" height="' + h + '" rx="4"><title>' + esc(shortDay(n.day) + ': ' + Logic.points(n.points) + ', ' + n.count + (n.count === 1 ? ' Getränk' : ' Getränke')) + '</title></rect>';
    }).join('');
    return '<svg class="nchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Punkte der letzten 14 Abende">' + bars + '</svg>' +
      '<div class="nchart-axis"><span>' + esc(shortDay(perNight[0].day)) + '</span><span>Höchster Abend: ' + esc(Logic.points(max)) + '</span><span>heute</span></div>';
  }

  function statsView(state) {
    var head = '<div class="stack">' + periodRow(state) + '<div class="rs-launches">' + storyLink('wrapped', 'Jahresrückblick') + storyLink('collection', 'Sammlung') + '</div>';
    if (state.statsError) return head + '<div class="empty">' + esc(state.statsError) + '<br><button class="btn" data-action="reload-stats">Erneut laden</button></div></div>';
    if (!state.statsDrinks && state.offline) return head + '<div class="empty">' + Logic.netText(state, 'Die Statistik braucht Netz.') + '</div></div>';
    if (!state.statsDrinks) return head + '<div class="empty">Lade Statistik…</div></div>';
    var st = Logic.computeStats(state.statsDrinks, state.uid, state.period, state.now || new Date(), (state.members || []).length || 1);
    var me = st.me;
    var html = head;
    html += '<section class="sec"><h3>Deine Zahlen</h3>' +
      (me.count
        ? '<div class="tiles">' + tile(me.count === 1 ? 'Getränk' : 'Getränke', String(me.count)) + tile(Logic.pointWord(me.points), fmt(me.points)) + tile('Alkohol', fmt(me.grams), ' g') + tile(me.nights === 1 ? 'Abend' : 'Abende', String(me.nights)) + '</div>' +
          (me.favorite ? '<p class="fav"><span class="muted">Lieblingsgetränk</span><b>' + esc(me.favorite.name) + '</b><span class="muted">' + me.favorite.count + 'x</span></p>' : '') +
          '<p class="tiny muted">Im Schnitt ' + esc(Logic.points(me.avgPointsPerNight)) + ' pro Abend.</p>'
        : '<p class="muted">In diesem Zeitraum hast du noch nichts eingetragen.</p>') +
      '</section>';
    if (me.byCategory.length) {
      html += '<section class="sec"><h3>Was du trinkst</h3><ul class="cats-bars">' + me.byCategory.map(function (c) {
        return '<li><span class="cb-l">' + esc(c.label) + '</span><span class="cb-bar"><i style="width:' + Math.max(4, Math.round(c.share * 100)) + '%"></i></span><span class="cb-n">' + c.count + '</span></li>';
      }).join('') + '</ul></section>';
    }
    html += '<section class="sec"><h3>Deine letzten 14 Abende</h3>' + nightChart(st.perNight) + '</section>';
    var g = st.group;
    html += '<section class="sec"><h3>Die ganze Gruppe</h3>' +
      (g.count
        ? '<div class="tiles three">' + tile(g.count === 1 ? 'Getränk' : 'Getränke', String(g.count)) + tile(Logic.pointWord(g.points), fmt(g.points)) + tile('Alkohol', fmt(g.grams), ' g') + '</div>' +
          '<div class="recs">' +
          (st.records.mostDrinks ? '<p class="rec"><span class="muted">Meiste Getränke an einem Abend</span><b>' + esc(nameOf(state, st.records.mostDrinks.user_id)) + ': ' + st.records.mostDrinks.count + '</b><span class="muted">am ' + esc(shortDay(st.records.mostDrinks.day)) + '</span></p>' : '') +
          (st.records.mostPoints ? '<p class="rec"><span class="muted">Meiste Punkte an einem Abend</span><b>' + esc(nameOf(state, st.records.mostPoints.user_id)) + ': ' + esc(fmt(st.records.mostPoints.points)) + '</b><span class="muted">am ' + esc(shortDay(st.records.mostPoints.day)) + '</span></p>' : '') +
          (g.favorite ? '<p class="rec"><span class="muted">Beliebtestes Getränk</span><b>' + esc(g.favorite.name) + '</b><span class="muted">' + g.favorite.count + 'x</span></p>' : '') + '</div>'
        : '<p class="muted">In diesem Zeitraum gibt es noch keine Getränke.</p>') +
      '</section>';
    html += badgesView(Logic.computeBadges(state.statsDrinks, state.uid, (state.members || []).length || 1, state.now || new Date()));
    return html + '</div>';
  }

  function badgesView(list) {
    var got = list.filter(function (b) { return b.earned; }).length;
    return '<section class="sec"><h3>Abzeichen</h3><p class="tiny muted">' + got + ' von ' + list.length + ' geholt</p><ul class="achs">' + list.map(function (b) {
      var prog = b.earned ? 'Geholt' : (b.target > 1 ? fmt(b.value) + ' von ' + b.target + (b.unit ? ' ' + b.unit : '') : 'Noch offen');
      return '<li class="ach ' + (b.earned ? 'on' : 'off') + '"><span class="ach-ic">' + icon('b-' + b.key) + '</span>' +
        '<b>' + esc(b.label) + '</b><span class="ach-d">' + esc(b.desc) + '</span><span class="ach-p">' + esc(prog) + '</span></li>';
    }).join('') + '</ul></section>';
  }

  /* ---------- App installieren ---------- */
  function installSteps(mode) {
    if (mode === 'prompt') {
      return '<p class="muted">Rounds bekommt ein eigenes Icon und startet im Vollbild, ohne Browserleiste.</p>' +
        '<button class="btn primary wide" data-action="open-install">Jetzt installieren</button>';
    }
    var steps = [
      ['share', 'Öffne die Seite in Safari und tippe auf das Teilen-Symbol.'],
      ['plus', 'Wähle „Zum Home-Bildschirm“.'],
      ['check', 'Tippe oben rechts auf „Hinzufügen“.'],
      ['glass', 'Öffne Rounds ab jetzt über das Icon.']
    ];
    return '<ol class="isteps">' + steps.map(function (s) {
      return '<li>' + icon(s[0]) + '<span>' + esc(s[1]) + '</span></li>';
    }).join('') + '</ol>' +
      '<p class="tiny muted">Safari kann gespeicherte Offline-Daten löschen, wenn du die Seite eine Woche lang nicht öffnest. Als App bleiben sie erhalten.</p>';
  }

  function installBanner(state) {
    if (!state.installBanner) return '';
    var prompt = state.installMode === 'prompt';
    return '<div class="pbar inst"><div><b>Als App installieren</b><small>' +
      (prompt ? 'Eigenes Icon und Vollbild, ohne Browserleiste.' : 'Vollbild, eigenes Icon, Offline-Daten bleiben erhalten.') + '</small></div>' +
      '<div class="pbtns"><button type="button" class="btn sm" data-action="open-install">' + (prompt ? 'Installieren' : 'So geht’s') + '</button>' +
      '<button type="button" class="btn sm ghost" data-action="dismiss-install">Ausblenden</button></div></div>';
  }

  function installSheet(mode) {
    return '<div class="sheet-card" role="dialog" aria-label="Als App installieren">' +
      '<header class="sheet-head"><h2>Als App installieren</h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="sheet-body">' + installSteps(mode) + '</div>' +
      '<footer class="sheet-foot"><button class="btn primary wide" data-action="close-sheet">Verstanden</button></footer></div>';
  }

  /* ---------- Abend-Karte ---------- */
  function abendView(ab) {
    var body;
    if (ab.loading) body = '<p class="lead abend-load">Karte wird erstellt…</p>';
    else if (ab.error || !ab.url) body = '<div class="alert"><b>' + esc(ab.error || 'Die Karte konnte nicht erstellt werden.') + '</b></div>';
    else body = '<img class="abend-img" src="' + ab.url + '" alt="Deine Abend-Karte">' +
      '<p class="tiny muted">Die Karte zeigt nur dich: keine Namen anderer, keine Alkoholmenge.</p>';
    var foot = '<footer class="sheet-foot row-btns">' +
      '<button class="btn" data-action="close-sheet">Schließen</button>' +
      (ab.url ? '<button class="btn primary" data-action="abend-share">' + (ab.canShare ? 'Teilen' : 'Speichern') + '</button>' : '') + '</footer>';
    return '<div class="sheet-card" role="dialog" aria-label="Abend-Karte">' +
      '<header class="sheet-head"><h2>Abend-Karte</h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="sheet-body">' + body + '</div>' + foot + '</div>';
  }

  /* ---------- Heimweg-Check ---------- */
  function heimwegView(info) {
    var g = Number(info.grams) || 0;
    var lead = g > 0 ? 'Du hast heute ' + fmt(g) + ' g reinen Alkohol getrunken.' : 'Heute ist noch kein Alkohol eingetragen.';
    var items = [
      ['glass', 'Trink ein Glas Wasser und iss etwas.'],
      ['map', 'Kläre deinen Heimweg: Taxi, Bahn oder jemand holt dich. Kein Auto, kein Fahrrad.'],
      ['users', 'Sag jemandem aus der Gruppe, dass du losgehst.']
    ];
    var html = '<div class="sheet-card" role="dialog" aria-label="Heimweg-Check">' +
      '<header class="sheet-head"><h2>Heimweg-Check</h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="sheet-body"><p class="lead">' + esc(lead) + '</p>' +
      '<ul class="checks">' + items.map(function (i) { return '<li>' + icon(i[0]) + '<span>' + esc(i[1]) + '</span></li>'; }).join('') + '</ul>';
    if (info.level >= 2) {
      html += '<div class="alert"><b>Das ist sehr viel Alkohol.</b><span>Bleib nicht allein und lass dich nicht allein nach Hause gehen. Bei Bewusstlosigkeit oder Atemproblemen: sofort 112 rufen, stabile Seitenlage.</span></div>';
    } else {
      html += '<p class="tiny muted">Bei Bewusstlosigkeit oder Atemproblemen: sofort 112 rufen, stabile Seitenlage.</p>';
    }
    html += '<p class="tiny muted">Das ist keine Promille-Messung und kein Freibrief zum Fahren.</p></div>' +
      '<footer class="sheet-foot row-btns"><a class="btn danger" href="tel:112">Notruf 112</a><button class="btn primary" data-action="close-sheet">Alles klar</button></footer></div>';
    return html;
  }

  /* ---------- Offline-Warteschlange ---------- */
  var SKEL_ROWS = '<div class="sk-row"><i class="sk sk-dot"></i><span><i class="sk sk-a"></i><i class="sk sk-b"></i></span></div>'.repeat(3);
  function skeletonView(tab) {
    var body = tab === 'feed' ? '<i class="sk sk-photo"></i><i class="sk sk-photo"></i>' : '<i class="sk sk-hero"></i>' + SKEL_ROWS;
    return '<div class="skel" role="status" aria-label="Lädt">' + body + '</div>';
  }

  function pendingBar(state) {
    var items = state.pending || [];
    var waiting = items.filter(function (i) { return !i.failed; });
    var failed = items.filter(function (i) { return i.failed; });
    var html = '';
    var server = Logic.serverDown(state);
    if (state.offline || state.stale) {
      var stand = esc(state.loadedAt ? Logic.standLabel(state.loadedAt, new Date()) : 'Kein Stand gespeichert');
      html += '<div class="pbar"><div><b>' + (server ? 'Server gerade nicht erreichbar' : (state.offline ? 'Offline' : 'Kein Netz') + ' · ' + stand) + '</b><small>' +
        (waiting.length
          ? waiting.length + (waiting.length === 1 ? ' Getränk wartet und wird' : ' Getränke warten und werden') + ' automatisch gesendet.'
          : !server ? 'Eintragen geht weiter. Fotos, Karte und Chat brauchen Netz.'
            : (state.offline ? 'Eintragen geht weiter. ' : '') + 'Neues lädt, sobald er wieder antwortet.') +
        // Geschützte Leerzeichen: Der Stand bricht nicht in sich um.
        (server ? ' ' + stand.replace(/ /g, '\u00a0') + '.' : '') + '</small></div></div>';
    } else if (waiting.length) {
      html += '<div class="pbar"><div><b>' + waiting.length + (waiting.length === 1 ? ' Getränk wartet' : ' Getränke warten') + (server ? ' auf den Server' : ' auf Netz') + '</b><small>Wird automatisch gesendet, sobald ' + (server ? 'er wieder antwortet' : 'du online bist') + '.</small></div>' +
        '<button type="button" class="btn sm" data-action="flush-queue">Jetzt senden</button></div>';
    }
    failed.forEach(function (i) {
      html += '<div class="pbar bad"><div><b>' + esc(i.drink.name) + ' konnte nicht gesendet werden</b><small>' + esc(i.failed) + '</small></div>' +
        '<div class="pbtns"><button type="button" class="btn sm" data-action="retry-pending" data-id="' + esc(i.id) + '">Erneut senden</button>' +
        '<button type="button" class="btn sm" data-action="discard-pending" data-id="' + esc(i.id) + '">Verwerfen</button></div></div>';
    });
    return html;
  }

  function pendingCard(i) {
    return '<article class="post pending">' +
      '<div class="shot-btn">' + (i.thumb ? '<img src="' + esc(i.thumb) + '" alt="">' : '') + '<span class="gain-chip wait">wartet</span></div>' +
      '<div class="post-body"><div class="post-row"><div class="post-drink"><b>' + esc(Logic.drinkLabel(i.drink)) + '</b><span>' + fmt(i.drink.abv) + ' % · Foto liegt auf deinem Gerät</span></div>' +
        '<button type="button" class="btn sm" data-action="discard-pending" data-id="' + esc(i.id) + '">Verwerfen</button></div></div>' +
    '</article>';
  }

  /* Geschütztes Leerzeichen: Der Punkt bleibt am Wort davor und beginnt nie eine Zeile. */
  function editedMark(d) { return d.edited_at ? '\u00a0· geändert' : ''; }

  /* ---------- Verlauf ---------- */
  function feedItem(d, state) {
    var me = d.user_id === state.uid;
    var flags = d.drink_flags || [];
    var flagCount = flags.length;
    var flaggedByMe = flags.some(function (f) { return f.user_id === state.uid; });
    var disputed = Logic.isDisputed(flagCount, (state.members || []).length || 1);
    var name = d.profiles && d.profiles.display_name ? d.profiles.display_name : '?';
    var now = state.now || new Date();
    var capped = Number(d.points) < Number(d.points_raw) - 1e-9;
    var actions = '', gap = d.edited_at ? '\u00a0' : ' ';
    if (!me) {
      actions += flaggedByMe
        ? '<button class="icon-btn on" data-action="unflag" data-id="' + esc(d.id) + '" aria-label="Meldung zurücknehmen">' + icon('flag') + '</button>'
        : '<button class="icon-btn" data-action="flag" data-id="' + esc(d.id) + '" aria-label="Getränk anzweifeln">' + icon('flag') + '</button>';
    }
    if (Logic.canEdit(d, state.uid, now)) {
      actions += '<button class="icon-btn" data-action="edit-drink" data-id="' + esc(d.id) + '" aria-label="Ändern">' + icon('edit') + '</button>';
    }
    if (Logic.canDelete(d, state.uid, now)) {
      actions += '<button class="icon-btn" data-action="delete" data-id="' + esc(d.id) + '" data-path="' + esc(d.photo_path) + '" aria-label="Löschen">' + icon('trash') + '</button>';
    }
    return '<article class="post' + (disputed ? ' disputed' : '') + '">' +
      '<div class="pc-head">' +
        '<button type="button" class="shot-by" data-action="person" data-user="' + esc(d.user_id) + '" aria-label="' + esc('Getränke von ' + name + ' ansehen') + '">' + avatar(d.user_id, name) +
          '<span class="shot-who"><b>' + esc(name) + rankBadge(state, d.user_id) + (me ? '<em>du</em>' : '') + '</b><small>' + esc(Logic.timeAgo(d.created_at, now)) + (d.lat === null ? ' · ohne Ort' : '') + '</small></span></button>' +
        '<span class="gain-chip' + (capped ? ' capped' : '') + '">+' + fmt(d.points) + '</span>' +
      '</div>' +
      '<button class="shot-btn' + (state.offline ? ' off' : '') + skin(state, d.user_id, 'frame') + '" data-action="zoom" data-path="' + esc(d.photo_path) + '" aria-label="Foto groß">' +
        (state.stale ? '<span class="shot-off">' + Logic.netText(state, 'Foto braucht Netz', 'Foto lädt später') + '</span>' : '') +
        '<img data-path="' + esc(d.photo_path) + '" alt="" loading="lazy">' +
        (Logic.songFromDrink(d) ? '<span class="song-chip">' + icon('note') + '<span>' + esc(Logic.songFromDrink(d).title) + '</span></span>' : '') +
        (disputed ? '<span class="dispute-flag">Angezweifelt, zählt nicht</span>' : '') +
      '</button>' +
      '<div class="post-body">' +
        '<div class="post-row">' +
          '<div class="post-drink"><b>' + esc(Logic.drinkLabel(d)) + '</b><span>' + fmt(d.abv) + ' % · ' + fmt(d.alcohol_g) + ' g Alkohol' + (Number(d.streak_x) > 1 ? ' · <span class="sx">Streak' + gap + '×' + fmt(d.streak_x) + '</span>' : '') + (Number(d.boost_p) > 0 ? ' · <span class="sx">Booster' + gap + '+' + fmt(d.boost_p) + '</span>' : '') + editedMark(d) + '</span></div>' +
          '<div class="acts">' + actions + '</div>' +
        '</div>' +
        (!disputed && flagCount ? '<div class="badge warn">' + flagCount + 'x gemeldet</div>' : '') +
      '</div>' +
    '</article>';
  }

  var FEED_MODES = [{ value: 'feed', label: 'Verlauf' }, { value: 'gallery', label: 'Galerie' }];

  function galleryStoryCovers(state) {
    var list = state.galMemories || [];
    if (!list.length) return '';
    return '<section class="rs-gallery"><h3>Abend-Cover</h3><div class="rs-gallery-strip">' + list.map(function(n) {
      return '<button type="button" class="rs-gallery-cover" data-story-open="archive" data-story-day="' + esc(n.party_day) + '">' +
        (n.photo ? '<img alt="" loading="lazy" data-story-bucket="' + esc(n.photo[0]) + '" data-story-photo="' + esc(n.photo[1]) + '">' : '') +
        '<span><small>' + esc(n.party_day) + '</small><b>' + esc(n.title) + '</b></span></button>';
    }).join('') + '</div></section>';
  }

  /* ---------- Abend-Galerie ---------- */
  function galleryView(state) {
    var head = lt('Verlauf') + seg('feedmode', 'mode', FEED_MODES, 'gallery') + '<div class="rs-launches">' + storyLink('archive', 'Night Memories') + '</div>';
    if (state.offline) return '<div class="stack">' + head + '<div class="empty">' + Logic.netText(state, 'Die Galerie braucht Netz.') + '<br><span class="muted">' + Logic.netText(state, 'Sobald du online bist, geht es weiter.', 'Sobald er wieder antwortet, geht es weiter.') + '</span></div></div>';
    if (state.galError) return '<div class="stack">' + head + '<div class="empty">' + esc(state.galError) + '<br><button class="btn" data-action="reload-gallery">Erneut laden</button></div></div>';
    if (!state.galDrinks) return '<div class="stack">' + head + '<div class="empty">Lade Galerie…</div></div>';
    var members = (state.members || []).length || 1;
    var days = Logic.galleryDays(state.galDrinks, members);
    if (!days.length) return '<div class="stack">' + head + galleryStoryCovers(state) + emptyBlock(['foto'], 'Noch keine Fotos.', 'Jedes Getränk mit Foto landet hier.') + '</div>';
    var today = Logic.partyDay(state.now || new Date());
    var sel = Logic.galleryPick(days, state.galDay);
    var items = Logic.galleryItems(state.galDrinks, sel, members);
    var people = {};
    items.forEach(function (d) { people[d.user_id] = true; });
    var np = Object.keys(people).length;
    var chips = '<div class="gal-days" role="group">' + days.map(function (x) {
      return '<button type="button" class="chip' + (x.day === sel ? ' on' : '') + '" data-action="gal-day" data-day="' + esc(x.day) + '">' +
        esc(Logic.dayLabelShort(x.day, today)) + '<small>' + x.count + (x.count === 1 ? ' Foto' : ' Fotos') + '</small></button>';
    }).join('') + '</div>';
    var tiles = items.map(function (d, i) {
      var name = d.profiles && d.profiles.display_name ? d.profiles.display_name : '?';
      return '<button type="button" class="gal-tile' + (i % 7 === 0 && items.length > 3 ? ' big' : '') + '" style="--d:' + ((i % 10) * 55) + 'ms" data-action="gal-open" data-i="' + i + '" aria-label="' + esc('Foto von ' + name + ' groß') + '">' +
        '<img data-path="' + esc(d.photo_path) + '" alt="" loading="lazy">' +
        (Logic.songFromDrink(d) ? '<span class="gal-note">' + icon('note') + '</span>' : '') +
        '<span class="av sm gal-by" style="--c:' + Logic.colorFor(d.user_id) + '">' + esc(Logic.initial(name)) + '</span></button>';
    }).join('');
    return '<div class="stack">' + head + galleryStoryCovers(state) + chips +
      '<p class="gal-sum"><b>' + esc(Logic.dayLabel(sel, today)) + '</b> · ' + items.length + (items.length === 1 ? ' Foto' : ' Fotos') + ' von ' + np + (np === 1 ? ' Person' : ' Personen') + '</p>' +
      '<div class="gal-grid flip">' + tiles + '</div>' +
      '<p class="tiny muted center">Alle Mitglieder der Gruppe sehen diese Fotos. Angezweifelte Fotos fehlen hier.</p></div>';
  }

  var STORY_ICON = { archive: 'b-nachteule', personal: 'user', wrapped: 'b-sieger', collection: 'b-allrounder', map: 'map' };
  function storyLink(page, label) {
    return '<button type="button" class="rs-launch" data-story-open="' + page + '">' + icon(STORY_ICON[page] || 'info') +
      '<span class="rs-t"><b>' + esc(label) + '</b>' + (page === 'archive' ? '<small>Fotos, Notizen und Songs vom Abend</small>' : '') + '</span>' + icon('chevron', 'go') + '</button>';
  }

  function feedView(state) {
    if (state.feedMode === 'gallery') return galleryView(state);
    var modeSeg = lt('Verlauf') + seg('feedmode', 'mode', FEED_MODES, 'feed') + '<div class="rs-launches">' + storyLink('archive', 'Night Memories') + '</div>';
    var list = state.drinks || [];
    var gidNow = state.group ? state.group.id : null;
    var pend = (state.pending || []).filter(function (i) { return !i.failed && i.groupId === gidNow; });
    if (state.drinks === null) return '<div class="stack feed">' + modeSeg + pend.map(pendingCard).join('') + noStand(state) + '</div>';
    if (!list.length && !pend.length) {
      return '<div class="stack">' + modeSeg + emptyBlock(['bier', 'sekt', 'cocktail'], 'Noch keine Getränke.', 'Das erste geht aufs Haus: Plus antippen.') + '</div>';
    }
    var todayDay = Logic.partyDay(state.now || new Date());
    var feed = state.feed && state.feed.gid === gidNow ? state.feed : { days: [], open: {} };
    var newest = list.length ? list[0].party_day : null;
    var head = function (day) { return '<div class="dh"><span>' + esc(Logic.dayLabel(day, todayDay)) + '</span></div>'; };
    var lastDay = null;
    var shown = feed.days.length ? list.filter(function (d) { return d.party_day === newest; }) : list;
    var items = shown.map(function (d) {
      var h = d.party_day !== lastDay ? head(d.party_day) : '';
      lastDay = d.party_day;
      return h + feedItem(d, state);
    }).join('');
    var older = feed.days.filter(function (x) { return newest && x.day < newest; }).map(function (x) {
      var rows = feed.open[x.day];
      var row = '<button type="button" class="dayrow" data-action="feed-day" data-day="' + esc(x.day) + '" aria-expanded="' + (x.day in feed.open) + '">' +
        '<span>' + esc(Logic.dayLabel(x.day, todayDay)) + '</span><span>' + x.n + (x.n === 1 ? ' Getränk' : ' Getränke') + '</span></button>';
      if (!(x.day in feed.open)) return row;
      return row + (rows ? rows.map(function (d) { return feedItem(d, state); }).join('') : '<p class="tiny muted center">Wird geladen …</p>');
    }).join('');
    return '<div class="stack feed">' + modeSeg + pend.map(pendingCard).join('') + items + older +
      '<p class="tiny muted center">Zweifelst du ein Foto an, tippe auf die Flagge. Mit genug Meldungen zählt das Getränk nicht.</p></div>';
  }

  /* ---------- Karte ---------- */
  function mapView(state) {
    var withLoc = 0, without = 0;
    (state.mapDrinks || []).forEach(function (d) { if (d.lat == null) without++; else withLoc++; });
    return '<div class="mapwrap' + (state.offline ? ' off' : '') + '">' +
      '<div class="map-header"><div class="maptools">' + seg('map-period', 'period', [{ value: 'heute', label: 'Heute' }, { value: 'woche', label: 'Woche' }, { value: 'gesamt', label: 'Alle' }], state.mapPeriod) + '</div>' +
      '<div class="rs-launches">' + storyLink('map', 'Social Map') + '</div></div>' +
      '<div id="map" class="map" role="region" aria-label="Karte"></div>' +
      '<p class="tiny muted center maphint">' + (state.offline ? Logic.netText(state, 'Die Karte braucht Netz.') : withLoc + (withLoc === 1 ? ' Ort' : ' Orte') + ' auf der Karte' + (without ? ' · ' + without + (without === 1 ? ' Getränk' : ' Getränke') + ' ohne Standort' : '')) + '</p>' +
    '</div>';
  }

  function mapPopup(cluster, state) {
    var now = state.now || new Date();
    return '<div class="pop">' + cluster.drinks.map(function (d) {
      var name = d.profiles && d.profiles.display_name ? d.profiles.display_name : '?';
      return '<div class="pop-row">' +
        '<button type="button" class="pop-photo" data-spot="' + esc(d.photo_path) + '" aria-label="Foto von ' + esc(name) + ' groß zeigen"><img data-path="' + esc(d.photo_path) + '" alt=""></button>' +
        '<div class="pop-info">' +
          '<b>' + esc(name) + '</b>' +
          '<span class="pop-drink">' + esc(Logic.drinkLabel(d)) + '</span>' +
          '<span class="pop-sub">' + fmt(d.abv) + ' % · ' + fmt(d.alcohol_g) + ' g Alkohol' + editedMark(d) + '</span>' +
          '<span class="pop-sub">' + esc(Logic.timeAgo(d.created_at, now)) + ' · <em class="pop-pts">+' + Logic.points(d.points) + '</em></span>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  /* ---------- Gruppe ---------- */
  function ruleTile(label, value, unit) {
    return '<div class="tile">' + (value === '' ? '<span class="tile-v off">Kein Limit</span>' : '<span class="tile-v">' + esc(value) + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</span>') +
      '<span class="tile-l">' + esc(label) + '</span></div>';
  }

  function sortedMembers(state) {
    return (state.members || []).slice().sort(function (a, b) {
      var an = a.profiles ? a.profiles.display_name : '';
      var bn = b.profiles ? b.profiles.display_name : '';
      return an.localeCompare(bn, 'de');
    });
  }

  function avatar(uid, name) {
    return '<span class="av sm" style="--c:' + Logic.colorFor(uid) + '">' + esc(Logic.initial(name)) + '</span>';
  }
  function memberName(m) { return m.profiles ? m.profiles.display_name : '?'; }

  function memberListHtml(state, members, isAdmin) {
    return '<div class="mcard"><ul class="members">' + members.map(function (m) {
      var n = memberName(m);
      return '<li><button type="button" class="m-open" data-action="person" data-user="' + esc(m.user_id) + '">' + avatar(m.user_id, n) +
        '<span class="m-name">' + esc(n) + (m.user_id === state.uid ? ' <em>du</em>' : '') + '</span></button>' +
        (m.role === 'admin' ? '<span class="badge admin">' + icon('b-sieger') + 'Admin</span>' : '') +
        (isAdmin && m.user_id !== state.uid ? '<button class="icon-btn" data-action="kick" data-user="' + esc(m.user_id) + '" data-name="' + esc(n) + '" aria-label="' + esc(n) + ' entfernen">' + icon('x') + '</button>' : '') + '</li>';
    }).join('') + '</ul></div>';
  }

  function bgPicker(prefs) {
    if (!Bg) return '';
    var cur = Bg.has(prefs.bg) ? prefs.bg : Bg.DEFAULT;
    return '<section class="gsec"><h3>Hintergrund</h3>' +
      '<div class="bgpick" role="radiogroup" aria-label="Hintergrund">' +
      Bg.THEMES.map(function (t) {
        return '<button type="button" class="bgp" role="radio" aria-checked="' + (t.id === cur ? 'true' : 'false') + '" data-action="bg-set" data-bg="' + t.id + '">' +
          '<canvas data-bgthumb="' + t.id + '" aria-hidden="true"></canvas><span>' + esc(t.name) + '</span></button>';
      }).join('') +
      '</div><p class="tiny muted">Gilt nur auf diesem Gerät.</p></section>';
  }

  function grow(kind, ic, title, sub, action) {
    return '<button type="button" class="grow" data-action="' + (action || 'gsheet') + '"' + (action ? '' : ' data-kind="' + kind + '"') + '>' +
      '<span class="grow-i">' + icon(ic) + '</span>' +
      '<span class="grow-t"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span>' + icon('chevron') + '</button>';
  }

  function groupView(state) {
    var g = state.group;
    var isAdmin = g.role === 'admin';
    var members = sortedMembers(state);
    var lpTxt = g.daily_limit == null ? '' : fmt(g.daily_limit);
    var lgTxt = g.alcohol_limit_g == null ? '' : fmt(g.alcohol_limit_g);
    var streakOn = !!g.streak_on;
    var canInstall = state.installMode && state.installMode !== 'none';
    var names = members.slice(0, 2).map(memberName).join(', ') + (members.length > 2 ? ' und ' + (members.length - 2) + ' weitere' : '');

    var hero = groupBanner(state);

    var code = '<div class="coderow"><div class="coderow-t"><span class="coderow-l">Einladungscode</span>' +
      '<span class="coderow-c">' + esc(g.invite_code) + '</span></div>' +
      '<button class="icon-btn" data-action="copy-code" aria-label="Code kopieren">' + icon('copy') + '</button>' +
      '<button class="icon-btn" data-action="share-code" aria-label="Code teilen">' + icon('share') + '</button></div>' +
      '<p class="tiny muted coderow-n">Wer den Code hat, sieht Fotos und Orte der Gruppe. Nur an Freunde geben.</p>';

    var mrow = '<button type="button" class="mrow" data-action="gsheet" data-kind="members" aria-label="Mitglieder anzeigen">' +
      '<span class="avs">' + members.slice(0, 5).map(function (m) {
        return avatar(m.user_id, memberName(m));
      }).join('') + (members.length > 5 ? '<span class="av sm more">+' + (members.length - 5) + '</span>' : '') + '</span>' +
      '<span class="grow-t"><b>' + members.length + (members.length === 1 ? ' Mitglied' : ' Mitglieder') + '</b><small>' + esc(names) + '</small></span>' + icon('chevron') + '</button>';

    var tiles = '<div class="tiles">' + ruleTile((lpTxt ? Logic.pointWord(g.daily_limit) : 'Punkte') + ' pro Abend', lpTxt) + ruleTile('Alkohol pro Abend', lgTxt, lgTxt ? 'g' : '') + '</div>' +
      '<p class="gline"><span>Streak-Bonus</span><b class="' + (streakOn ? 'on' : 'off') + '">' + (streakOn ? 'an' : 'aus') + '</b></p>';

    var rows = '<div class="glist">' +
      (isAdmin
        ? grow('manage', 'sliders', 'Gruppe verwalten', 'Name, Limits, Streak, Code, Sicherung')
        : grow('', 'x', 'Gruppe verlassen', 'Deine Getränke und Fotos dort werden gelöscht', 'leave-group')) +
      grow('way', 'route', 'Mein Weg', 'Abende, Orte und dein Ziel') +
      grow('wheel', 'wheel', 'Glücksrad', 'Wer zahlt die nächste Runde?') +
      grow('shop', 'trophy', 'Credits & Ränge', state.credit ? Logic.money(state.credit.balance) + ' Credits, Ränge kaufen und tragen' : 'Ränge kaufen und tragen') +
      grow('profile', 'user', 'Mein Profil & Gerät', 'Name, Kamera, Hintergrund, Abmelden') +
      grow('', 'user', 'Über den Entwickler', 'Wer hinter Rounds steckt', 'dev-open') +
      grow('notes', 'list', 'Neuigkeiten', 'Was sich geändert hat') +
      grow('help', 'info', 'Erklärungen', 'Punkte, Streak' + (canInstall ? ', App installieren' : '')) +
    '</div>';

    return '' +
      '<div class="stack group-view">' +
        hero + '<div>' + code + '</div>' + '<div class="igroup facts">' + mrow + tiles + '</div>' + rows +
        '<p class="tiny muted center">Trinkt verantwortungsvoll. Im Notfall: 112.</p>' +
      '</div>';
  }

  var PUSH_HELP = {
    ios: { title: 'Zahl am Icon und Banner einschalten', steps: [
      'iPhone-App „Einstellungen“ öffnen, dann „Mitteilungen“ und „Rounds“.',
      '„Mitteilungen erlauben“ einschalten.',
      '„Sperrbildschirm“, „Mitteilungszentrale“ und „Banner“ anhaken.',
      '„Kennzeichen“ einschalten. Das ist die Zahl am App-Icon.'],
      note: 'Rounds steht dort erst, wenn die App auf dem Home-Bildschirm liegt und du Mitteilungen einmal erlaubt hast. Die Zahl zählt ungelesene Chat-Nachrichten und neue Getränke. Kommt nichts an, prüf den Fokus („Nicht stören“).' },
    mac: { title: 'Zahl am Icon und Banner einschalten', steps: [
      '„Systemeinstellungen“ öffnen, dann „Mitteilungen“.',
      '„Rounds“ wählen, sonst deinen Browser.',
      '„Mitteilungen erlauben“ einschalten.',
      'Stil „Banner“ wählen und das Kennzeichen am App-Symbol einschalten.'],
      note: 'Kommt nichts an, prüf den Fokus („Nicht stören“).' },
    android: { title: 'Banner einschalten', steps: [
      '„Einstellungen“ öffnen, dann „Apps“.',
      '„Rounds“ wählen, sonst deinen Browser.',
      '„Benachrichtigungen“ erlauben.'],
      note: 'Am Icon zeigt Android je nach Gerät nur einen Punkt statt einer Zahl.' },
    other: { title: 'Mitteilungen im System erlauben', steps: [
      'Die Einstellungen deines Geräts öffnen.',
      'Bei den Mitteilungen Rounds oder deinen Browser erlauben.'],
      note: '' }
  };
  function reminderRows(push) {
    var on = !!(push && push.remind);
    var hour = (push && push.hour) || 20, options = '';
    for (var h = 10; h <= 23; h++) options += '<option value="' + h + '"' + (h === hour ? ' selected' : '') + '>' + h + ':00 Uhr</option>';
    return sw('Tägliche Erinnerung', 'data-push="remind"', on) +
      '<label class="setting" id="remind-row"' + (on ? '' : ' hidden') + '><span>Uhrzeit</span><select data-push-hour aria-label="Uhrzeit der Erinnerung">' + options + '</select></label>';
  }

  function pushHelp(state) {
    var h = PUSH_HELP[state.platform] || PUSH_HELP.ios;
    return '<details class="push-help" id="push-help"' + (state.pushHelp ? ' open' : '') + '><summary><span>' + h.title + '</span>' + icon('chevron', 'go') + '</summary>' +
      '<ol>' + h.steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' + (h.note ? '<p>' + h.note + '</p>' : '') + '</details>';
  }

  /* ---------- Getränke einer Person ---------- */
  function sheetShell(label, head, body) {
    return '<div class="sheet-card person-card" role="dialog" aria-label="' + esc(label) + '">' +
      '<header class="sheet-head">' + head + '<button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="sheet-body">' + body + '</div></div>';
  }

  function drinkArt(category) { return ill(ILL_KEYS[category] ? category : 'foto'); }

  function personSheetView(p, state) {
    var members = (state.members || []).length || 1;
    var me = p.uid === state.uid;
    var rankId = state.ranks ? state.ranks[p.uid] : null;
    var info = rankId ? Logic.rankInfo(rankId) : null;
    var head = '<div class="person-head"><span class="av lg" style="--c:' + Logic.colorFor(p.uid) + '">' + esc(Logic.initial(p.name)) + '</span>' +
      '<div><h2>' + esc(p.name) + (me ? '<em>du</em>' : '') + '</h2><p>' + (info ? rankBadge(state, p.uid) + esc(info.name) : state.offline ? '' : 'Noch kein Rang') + '</p></div></div>';
    var body = seg('person-period', 'period', PERIODS, p.period);
    if (p.error) {
      return sheetShell(p.name, head, body + '<p class="msg" role="alert">' + esc(p.error) + '</p><button type="button" class="btn wide" data-action="person-reload">Erneut laden</button>');
    }
    if (!p.drinks) {
      return sheetShell(p.name, head, body + '<div class="skel" role="status" aria-label="Lädt">' + SKEL_ROWS + '</div>');
    }
    var counted = p.drinks.filter(function (d) { return !Logic.isDisputed((d.drink_flags || []).length, members); });
    var grams = counted.reduce(function (s, d) { return s + (Number(d.alcohol_g) || 0); }, 0);
    var points = p.row ? Number(p.row.points) || 0 : counted.reduce(function (s, d) { return s + (Number(d.points) || 0); }, 0);
    var kpi = function (value, label) { return '<div><b>' + value + '</b><small>' + label + '</small></div>'; };
    body += '<div class="kpis">' + kpi(fmt(points), Logic.pointWord(points)) + kpi(counted.length, counted.length === 1 ? 'Getränk' : 'Getränke') + kpi(fmt(Math.round(grams)) + ' g', 'Alkohol') + '</div>';
    if (!p.drinks.length) {
      return sheetShell(p.name, head, body + emptyBlock(['bier', 'wein'], 'Kein Getränk in diesem Zeitraum.', p.period === 'gesamt' ? '' : 'Unter „Gesamt“ steht alles.'));
    }
    var kinds = {}, order = [];
    counted.forEach(function (d) {
      var key = Logic.drinkLabel(d);
      if (!kinds[key]) { kinds[key] = { n: 0, cat: d.category }; order.push(key); }
      kinds[key].n++;
    });
    order.sort(function (a, b) { return kinds[b].n - kinds[a].n || a.localeCompare(b, 'de'); });
    if (order.length) {
      body += '<h3 class="list-h">Getrunken</h3><ul class="igroup tally">' + order.map(function (key) {
        return '<li>' + drinkArt(kinds[key].cat) + '<span>' + esc(key) + '</span><b>' + kinds[key].n + '×</b></li>';
      }).join('') + '</ul>';
    }
    var today = Logic.partyDay(state.now || new Date());
    var shown = p.drinks.slice(0, p.limit || 30);
    var days = [];
    shown.forEach(function (d) {
      if (!days.length || days[days.length - 1].day !== d.party_day) days.push({ day: d.party_day, list: [] });
      days[days.length - 1].list.push(d);
    });
    body += '<h3 class="list-h">Einzeln</h3>' + days.map(function (x) {
      return '<p class="day-l">' + esc(Logic.dayLabel(x.day, today)) + '</p><ul class="igroup hist">' + x.list.map(function (d) {
        var off = Logic.isDisputed((d.drink_flags || []).length, members);
        var at = new Date(d.created_at);
        var time = String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0') + ' Uhr';
        return '<li' + (off ? ' class="off"' : '') + '>' +
          (d.photo_path ? '<button type="button" class="hist-photo" data-action="zoom" data-path="' + esc(d.photo_path) + '" aria-label="Foto groß"><img data-path="' + esc(d.photo_path) + '" alt="" loading="lazy"></button>' : '<span class="hist-photo">' + drinkArt(d.category) + '</span>') +
          '<span class="hist-t"><b>' + esc(Logic.drinkLabel(d)) + '</b><small>' + time + (off ? ' · zählt nicht' : '') + editedMark(d) + '</small></span>' +
          '<span class="hist-p">' + (off ? '0' : '+' + fmt(d.points)) + '</span></li>';
      }).join('') + '</ul>';
    }).join('');
    if (p.drinks.length > shown.length) body += '<button type="button" class="btn wide" data-action="person-more">Mehr anzeigen (' + (p.drinks.length - shown.length) + ')</button>';
    return sheetShell(p.name, head, body);
  }

  function longDay(d) {
    var p = String(d || '').split('-');
    return p.length === 3 ? Number(p[2]) + '. ' + Logic.MONTH_NAMES[Number(p[1]) - 1] + ' ' + p[0] : '–';
  }
  function abende(n) { return n + (n === 1 ? ' Abend' : ' Abende'); }

  /* Glücksrad: Zeiger oben, Felder im Uhrzeigersinn ab oben. */
  function wheelItems(state) {
    var w = state.wheel || { ids: [] };
    return sortedMembers(state).filter(function (m) { return w.ids.indexOf(m.user_id) !== -1; }).map(function (m) {
      return { id: m.user_id, name: memberName(m), color: Logic.colorFor(m.user_id) };
    });
  }
  function polar(r, a) {
    var t = a * Math.PI / 180;
    return (r * Math.sin(t)).toFixed(2) + ' ' + (-r * Math.cos(t)).toFixed(2);
  }
  function wheelSvg(items, rot) {
    var n = items.length, seg = 360 / n, R = 92, fs = n <= 5 ? 13 : (n <= 8 ? 11.5 : 10);
    var o = '<svg class="wheel-svg" viewBox="-104 -112 208 216" role="img" aria-label="Glücksrad mit ' + n + ' Namen">' +
      '<circle r="100" fill="#3a0f1a" stroke="#e0ac4f" stroke-width="3"/><g id="wheel-rot" transform="rotate(' + rot.toFixed(2) + ')">';
    items.forEach(function (it, i) {
      var a0 = i * seg, a1 = (i + 1) * seg, am = a0 + seg / 2, left = am > 180;
      var name = it.name.length > 9 ? it.name.slice(0, 8) + '…' : it.name;
      o += '<path d="M0 0L' + polar(R, a0) + 'A' + R + ' ' + R + ' 0 ' + (seg > 180 ? 1 : 0) + ' 1 ' + polar(R, a1) + 'Z" fill="' + it.color + '" stroke="rgba(26,6,12,.6)" stroke-width="1.2"/>' +
        '<text class="wheel-t" font-size="' + fs + '" dominant-baseline="central" text-anchor="' + (left ? 'start' : 'end') + '" transform="' +
        (left ? 'rotate(' + (am + 90).toFixed(2) + ') translate(' + (-R * 0.88).toFixed(1) + ' 0)' : 'rotate(' + (am - 90).toFixed(2) + ') translate(' + (R * 0.88).toFixed(1) + ' 0)') + '">' + esc(name) + '</text>';
    });
    for (var k = 0; k < n; k++) o += '<circle r="2.2" fill="#f1c267" transform="translate(' + polar(96, k * seg).replace(' ', ' ') + ')"/>';
    return o + '</g><circle r="12" fill="#e0ac4f" stroke="#3a1008" stroke-width="1.5"/><circle r="4" fill="#3a1008"/>' +
      '<path id="wheel-pt" class="wheel-pt" d="M-9 -109L9 -109L0 -88Z" fill="#f1c267" stroke="#3a1008" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  }
  function wheelResult(state) {
    var w = state.wheel;
    if (!w || !w.winner) return '';
    var m = (state.members || []).filter(function (x) { return x.user_id === w.winner; })[0];
    var name = m ? memberName(m) : '?';
    return '<span class="av" style="--c:' + Logic.colorFor(w.winner) + '">' + esc(Logic.initial(name)) + '</span>' +
      '<div class="who"><b>' + esc(name) + '</b><span>zahlt die nächste Runde.</span></div><div class="mz-slot" data-mz="wave"></div>';
  }
  function wheelSheet(state) {
    var w = state.wheel || { ids: [], rot: 0 }, items = wheelItems(state);
    var chips = sortedMembers(state).map(function (m) {
      var on = w.ids.indexOf(m.user_id) !== -1;
      return '<button type="button" class="wchip" data-action="wheel-toggle" data-id="' + esc(m.user_id) + '" aria-pressed="' + on + '">' +
        avatar(m.user_id, memberName(m)) + esc(memberName(m)) + '</button>';
    }).join('');
    var body = '<p class="tiny muted">Wer ist dabei? Namen antippen schaltet sie ein oder aus.</p><div class="wchips">' + chips + '</div>';
    if (items.length < 2) return gsheet('Glücksrad', body + '<p class="empty">Mindestens zwei Namen einschalten.</p>');
    return gsheet('Glücksrad', body + '<div class="wheel">' + wheelSvg(items, w.rot || 0) + '</div>' +
      '<div class="wheel-res" aria-live="polite">' + wheelResult(state) + '</div>' +
      '<button type="button" class="btn primary wide" id="wheel-go" data-action="wheel-spin">' + (w.winner ? 'Nochmal drehen' : 'Drehen') + '</button>');
  }

  /* Mein Weg */
  function waySheet(state) {
    var wy = state.way || {};
    if (wy.error) return gsheet('Mein Weg', '<p class="empty">' + esc(wy.error) + '</p>');
    if (!wy.stats) return gsheet('Mein Weg', '<p class="tiny muted" role="status">Lädt …</p>');
    var s = wy.stats, C = 2 * Math.PI * 76, mk = s.mark, cm = s.month, pm = s.prevMonth, mx = Math.max(cm.evenings, pm.evenings, 1);
    var hero = '<div class="way-hero"><div class="way-ring"><svg viewBox="0 0 176 176" aria-hidden="true">' +
      '<circle class="trk" cx="88" cy="88" r="76" fill="none" stroke-width="10"/>' +
      '<circle class="prg" cx="88" cy="88" r="76" fill="none" stroke-width="10" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - Math.max(0.02, Math.min(1, mk.share)))).toFixed(1) + '"/></svg>' +
      '<div class="way-n"><b>' + s.evenings + '</b><small>' + (s.evenings === 1 ? 'Abend' : 'Abende') + '</small></div></div>' +
      '<p>' + (mk.next ? 'Nächste Marke: ' + abende(mk.next) : 'Höchste Marke erreicht') + '</p></div>';
    var list = '<div class="way-list">' +
      '<div class="way-row"><span>Orte</span><b>' + (s.places || '–') + '</b></div>' +
      '<div class="way-row"><span>Dabei seit</span><b>' + esc(longDay(s.first)) + '</b></div>' +
      '<div class="way-row"><span>Tage ohne Getränk<small>in diesem Monat bis gestern</small></span><b>' + s.noDrinkDays + '</b></div></div>';
    var cmp = '<section class="way-card"><h3>Dieser Monat</h3>' +
      '<div class="way-cmp"><span>Dieser Monat</span><i style="--w:' + Math.round(cm.evenings / mx * 100) + '%"></i><b>' + cm.evenings + '</b></div>' +
      '<div class="way-cmp old"><span>Letzter Monat</span><i style="--w:' + Math.round(pm.evenings / mx * 100) + '%"></i><b>' + pm.evenings + '</b></div>' +
      '<p class="tiny muted">Abende. Getränke: ' + cm.drinks + ', im Vormonat ' + pm.drinks + '.</p></section>';
    var goal = wy.goal, gs = Logic.goalStatus(goal, cm.evenings), gcard;
    if (!goal) {
      gcard = '<section class="way-card"><h3>Mein Ziel</h3><p class="tiny muted">Lege fest, wie viele Abende du im Monat haben willst. Das siehst nur du, auf diesem Gerät.</p>' +
        '<button type="button" class="btn primary wide" data-action="goal-start">Ziel festlegen</button></section>';
    } else {
      gcard = '<section class="way-card"><h3>Mein Ziel</h3>' +
        '<div class="wseg" role="group" aria-label="Art des Ziels"><button type="button" data-action="goal-kind" data-kind="max" aria-pressed="' + (goal.kind === 'max') + '">Höchstens</button>' +
        '<button type="button" data-action="goal-kind" data-kind="min" aria-pressed="' + (goal.kind === 'min') + '">Mindestens</button></div>' +
        '<div class="wstep"><button type="button" data-action="goal-step" data-d="-1" aria-label="Weniger">' + icon('minus') + '</button>' +
        '<span><b>' + goal.n + '</b><small>Abende im Monat</small></span>' +
        '<button type="button" data-action="goal-step" data-d="1" aria-label="Mehr">' + icon('plus') + '</button></div>' +
        '<div class="way-bar"><i style="--w:' + Math.round(gs.share * 100) + '%"></i></div>' +
        '<p class="tiny" style="margin:0">' + cm.evenings + ' von ' + goal.n + ' Abenden. ' + esc(gs.text) + '</p>' +
        '<button type="button" class="linkbtn" data-action="goal-clear">Ziel entfernen</button></section>';
    }
    return gsheet('Mein Weg', hero + list + cmp + gcard + '<p class="tiny muted">Gezählt wird nur, was du in Rounds einträgst.</p>');
  }

  function gsheet(title, body) {
    return '<div class="sheet-card" role="dialog" aria-label="' + esc(title) + '">' +
      '<header class="sheet-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="sheet-body">' + body + '</div></div>';
  }


  function shopSheet(state) {
    var c = state.credit;
    if (!c) {
      return gsheet('Credits & Ränge', state.creditErr
        ? '<p class="msg" role="alert">' + esc(state.creditErr) + '</p><button type="button" class="btn wide" data-action="credit-reload">Erneut laden</button>'
        : '<p class="tiny muted">Wird geladen …</p>');
    }
    var price = {}, owned = {};
    (c.items || []).forEach(function (i) { price[i.id] = i.price; });
    (c.owned || []).forEach(function (i) { owned[i] = true; });
    var bal = Number(c.balance) || 0;
    var nx = Logic.nextRank(c.owned);
    var html = '<section class="cr-head"><div class="cr-bal"><span class="cr-n">' + Logic.money(bal) + '</span><small>Credits</small></div>' +
      '<p class="tiny muted">Verdient ' + Logic.money(c.earned) + ', ausgegeben ' + Logic.money(c.spent) + '</p></section>' + (extras() ? extras().seller(c) : '');
    if (nx && price[nx.id]) {
      var p = price[nx.id], pct = Math.max(0, Math.min(100, Math.round(bal / p * 100)));
      html += '<section class="cr-next"><div class="cr-next-b">' + rankSvg(nx.id, true) + '</div><div class="cr-next-t">' +
        '<small>Nächster Rang</small><b>' + esc(nx.name) + '</b><span class="cr-price">' + Logic.money(p) + ' Credits</span>' +
        '<div class="cr-bar" role="img" aria-label="' + pct + ' Prozent erreicht"><i style="width:' + pct + '%"></i></div>' +
        (bal >= p
          ? '<button type="button" class="btn" data-action="buy-rank" data-id="' + esc(nx.id) + '">Kaufen</button>'
          : '<small>Noch ' + Logic.money(p - bal) + ' Credits</small>') +
        '</div></section>';
    } else if (!nx) {
      html += '<p class="tiny muted">Du hast alle Ränge.</p>';
    }
    html += extras() ? extras().shopExtra(c) : '';
    html += '<h3 class="cr-h">Ränge</h3><p class="tiny muted">So erscheint dein Rang auf deinen Fotos. Abzeichen antippen zum Ansehen.</p>';
    for (var t = 1; t <= 4; t++) {
      html += '<section class="cr-tier"><h3>Stufe ' + Logic.TIER_ROMAN[t - 1] + ' <small>' + esc(Logic.TIER_NAMES[t - 1]) + '</small></h3><div class="cr-grid">';
      Logic.RANKS.filter(function (r) { return r.tier === t; }).forEach(function (r) {
        var have = !!owned[r.id], on = c.equipped === r.id, buy = !have && nx && nx.id === r.id && price[r.id] && bal >= price[r.id];
        html += '<div class="rk-card t' + t + (on ? ' on' : '') + (have ? '' : buy ? ' buy' : ' locked') + '">' +
          '<button type="button" class="rk-look" data-action="rank-preview" data-id="' + esc(r.id) + '" aria-label="' + esc('Animation für ' + r.name + ' ansehen') + '">' + rankSvg(r.id, true) + '</button>' +
          '<b>' + esc(r.name) + '</b><span>' + (have ? (on ? 'Aktiv' : 'Im Besitz') : Logic.money(price[r.id] || 0)) + '</span>' +
          (have
            ? '<button type="button" class="btn ghost" data-action="equip-rank" data-id="' + (on ? '' : esc(r.id)) + '">' + (on ? 'Ablegen' : 'Tragen') + '</button>'
            : '') + '</div>';
      });
      html += '</div></section>';
    }
    html += '<details class="fold"><summary>So kommen Credits rein</summary><p class="tiny muted">Verbucht wird nach dem Abend, also ab dem nächsten Tag um 6 Uhr. Je ganzer Punkt gibt es 1 Credit. Abendsieg in einer Gruppe: 100 Credits, mit mindestens 3 Punkten und mindestens 2 Beteiligten. Monatswertung, nachdem der Monat vorbei ist: Platz 1 bekommt 500, Platz 2 250, Platz 3 100 Credits, mit mindestens 10 Punkten. Angezweifelte Getränke zählen nicht. Ränge gibt es der Reihe nach, einmal gekauft gehören sie dir.</p></details>';
    var rec = c.recent || [];
    html += '<section class="gsec"><h3>Zuletzt gutgeschrieben</h3>' + (rec.length
      ? '<ul class="cr-list">' + rec.map(function (a) {
          return '<li><span>' + esc(Logic.creditLabel(a)) + (a.group ? '<small>' + esc(a.group) + '</small>' : '') + '</span><b>+' + Logic.money(a.amount) + '</b></li>';
        }).join('') + '</ul>'
      : '<p class="tiny muted">Noch nichts. Nach dem ersten abgeschlossenen Abend erscheinen hier die Credits.</p>') + '</section>' +
      '<p class="msg" id="group-msg" role="alert"></p>';
    return gsheet('Shop', html);
  }

  function groupSheetView(kind, state) {
    var g = state.group;
    if (!g) return '';
    var isAdmin = g.role === 'admin';
    var prefs = state.prefs || { camera: 'auto', geo: 'auto' };
    var members = sortedMembers(state);
    var lpTxt = g.daily_limit == null ? '' : fmt(g.daily_limit);
    var lgTxt = g.alcohol_limit_g == null ? '' : fmt(g.alcohol_limit_g);
    var streakOn = !!g.streak_on;

    if (kind === 'shop') return shopSheet(state);
    if (kind === 'body') return gsheet('Promille-Schätzung', extras() ? extras().bodySheet(state) : '');

    if (kind === 'members') {
      return gsheet('Mitglieder (' + members.length + ')',
        memberListHtml(state, members, isAdmin) +
        (isAdmin ? '<p class="tiny muted">Nach einem Rauswurf unter „Gruppe verwalten“ einen neuen Code erzeugen, sonst kommt die Person mit dem alten Code wieder rein.</p>' : ''));
    }

    if (kind === 'manage' && isAdmin) {
      return gsheet('Gruppe verwalten',
        '<section class="gsec"><h3>Name</h3>' +
          '<form id="groupname-form" class="inline-form" novalidate>' +
            '<input name="name" type="text" maxlength="40" value="' + esc(g.name) + '" aria-label="Neuer Gruppenname">' +
            '<button class="btn" type="submit">Speichern</button>' +
          '</form><p class="msg" id="rename-msg" role="alert"></p></section>' +
        '<section class="gsec"><h3>Gruppenbild</h3>' +
          '<label class="btn wide">Bild wählen<input id="group-image" type="file" accept="image/*" hidden></label>' +
          (g.image_path ? '<button type="button" class="btn wide" data-action="edit-group-image">Ausschnitt bearbeiten</button>' : '') +
          '<p class="tiny muted">Alle Mitglieder sehen das Bild.</p></section>' +
        '<section class="gsec"><h3>Limits pro Abend</h3>' +
          '<form id="limits-form" class="limits-form" novalidate>' +
            '<label>Punkte-Limit<input name="points" type="text" inputmode="decimal" value="' + esc(lpTxt) + '" placeholder="kein Limit"></label>' +
            '<label>Alkohol-Obergrenze in g Reinalkohol<input name="grams" type="text" inputmode="decimal" value="' + esc(lgTxt) + '" placeholder="kein Limit"></label>' +
            '<p class="tiny muted">Feld leer lassen = kein Limit.</p>' +
            '<button class="btn" type="submit">Limits speichern</button>' +
          '</form></section>' +
        '<section class="gsec"><h3>Streak-Bonus</h3>' +
          '<label class="setting"><span>Streak-Bonus</span><input type="checkbox" class="sw" role="switch" data-action="toggle-streak"' + (streakOn ? ' checked' : '') + '></label>' +
          '<p class="tiny muted">Schnelle Folgegetränke zählen mehr, Details unter „Erklärungen“.</p></section>' +
        '<section class="gsec"><h3>Einladung</h3>' +
          '<button class="btn wide" data-action="reset-code">Neuen Einladungscode erzeugen</button>' +
          '<p class="tiny muted">Der alte Code funktioniert danach nicht mehr.</p></section>' +
        '<section class="gsec"><h3>Sicherung und Rückblick</h3>' +
          '<button class="btn wide" data-action="export-csv">' + icon('share') + 'Sicherung als Tabelle laden</button>' +
          '<p class="tiny muted">Alle Getränke der Gruppe als CSV-Datei, ohne Fotos.</p>' +
          '<button class="btn wide" data-action="open-wrapped-preview">Rückblick-Vorschau (zum Testen)</button>' +
          '<button class="btn wide" data-action="open-crew-wrapped-preview">Gruppen-Rückblick-Vorschau</button>' +
          '<p class="tiny muted">Zeigt deinen laufenden Monat und den der Gruppe. Der echte Rückblick erscheint am letzten Tag des Monats für alle.</p></section>' +
        '<section class="gsec"><h3>Gefahr</h3>' +
          '<button class="btn danger wide" data-action="delete-group">Gruppe löschen</button></section>' +
        '<p class="msg" id="group-msg" role="alert"></p>');
    }

    if (kind === 'profile') {
      return gsheet('Mein Profil & Gerät',
        '<div class="rs-launches">' + storyLink('personal', 'Meine Erinnerungen') + '</div>' +
        '<button type="button" class="btn ghost wide" data-action="gsheet" data-kind="body">Promille-Schätzung</button>' +
        '<section class="gsec set"><h3>Name</h3>' +
          '<div class="igroup"><form id="rename-form" class="inline-form" novalidate>' +
            '<input name="name" type="text" maxlength="24" value="' + esc(state.profile ? state.profile.display_name : '') + '" aria-label="Mein Name">' +
            '<button class="btn" type="submit">Ändern</button>' +
          '</form></div></section>' +
        '<section class="gsec set"><h3>Dieses Gerät</h3><div class="igroup">' +
            '<label class="setting">Kamera<select data-pref="camera"><option value="auto"' + (prefs.camera === 'system' ? '' : ' selected') + '>Live-Kamera in der App</option><option value="system"' + (prefs.camera === 'system' ? ' selected' : '') + '>Systemkamera, ohne Abfrage</option></select></label>' +
            sw('Ton beim Loggen', 'data-pref="sound" data-on="on" data-off="off"', prefs.sound !== 'off') +
            sw('Songs bei Fotos abspielen', 'data-pref="songs" data-on="on" data-off="off"', prefs.songs !== 'off') +
            (state.usage ? sw('Nutzung erfassen', 'id="usage-switch"', state.usage === 'on') : '') +
            (state.health ? sw('Zähler für Kippe, Snus, Kotzen', 'id="health-switch"', state.health === 'on') : '') +
            sw('Standort', 'data-pref="geo" data-on="auto" data-off="off"', prefs.geo === 'auto') +
          '</div>' +
          '<p class="tiny muted">' + (prefs.geo === 'ask' ? 'Standort noch nicht entschieden. ' : '') + 'Ist der Standort an, kannst du ihn pro Getränk abwählen.</p>' +
          '<p class="tiny muted">iPhone, damit Safari nicht ständig fragt: Adressleiste → aA → Website-Einstellungen → Kamera und Standort auf „Erlauben“. Die Systemkamera braucht gar keine Erlaubnis.</p>' +
        '</section>' +
        '<section class="gsec set"><h3>Mitteilungen</h3><div class="igroup">' +
          sw('Neue Chat-Nachrichten', 'data-push="chat"', !!(state.push && state.push.chat)) +
          sw('Neue Getränke', 'data-push="drinks"', !!(state.push && state.push.drinks)) +
          reminderRows(state.push) +
          pushHelp(state) +
          '</div><p class="tiny muted">Gilt für dieses Gerät. Am iPhone nur in der App vom Home-Bildschirm. Erinnert wird höchstens einmal am Tag und nur, wenn noch nichts eingetragen ist.</p></section>' +
        bgPicker(prefs) +
        '<p class="msg" id="group-msg" role="alert"></p>' +
        '<section class="gsec set"><h3>Konto</h3><div class="igroup">' +
          '<button class="btn ghost wide" data-action="logout">Abmelden</button>' +
          '<button class="btn danger wide" data-action="delete-account">Konto löschen</button></div></section>');
    }

    if (kind === 'wheel') return wheelSheet(state);
    if (kind === 'way') return waySheet(state);

    if (kind === 'notes') {
      var all = typeof window !== 'undefined' && window.RoundsNotes ? window.RoundsNotes.LIST : [];
      var list = state.notes || all;
      var hero = '<div class="pn-hero"><div class="mz-slot" data-mz="' + (state.notes ? 'wave' : 'idle') + '"></div><div><b>' +
        (state.notes ? (state.mzGreet ? 'Moin, ich bin Muutze.' : 'Das ist neu.') : 'Neuigkeiten') + '</b><span>' +
        (state.notes ? (state.mzGreet ? 'Ich sage dir, was sich in Rounds ändert.' : 'Seit deinem letzten Besuch.') : 'Alles seit dem 24. Dezember.') + '</span></div></div>';
      return gsheet(state.notes ? 'Neu in Rounds' : 'Neuigkeiten', hero + list.map(function (n) {
        return '<section class="gsec pn"><small>' + esc(n.date) + '</small><h3>' + esc(n.title) + '</h3><ul>' +
          n.items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>';
      }).join('') + (state.notes ? '<button type="button" class="btn primary wide" data-action="close-sheet">Weiter</button>' +
        '<button type="button" class="linkbtn" data-action="gsheet" data-kind="notes">Ältere Neuigkeiten</button>' : ''));
    }

    if (kind === 'help') {
      var canInstall = state.installMode && state.installMode !== 'none';
      return gsheet('Erklärungen',
        '<button type="button" class="btn wide" data-action="tutorial-start">Tutorial abspielen</button>' +
        '<details class="fold" open><summary>So zählen die Punkte</summary>' + '<p class="tiny muted">Alkoholgehalt geteilt durch 5, pro Standardportion: Wein 0,2 l = 2,4, Vodka 4 cl = 3,5, Radler 0,5 l = 0,1. Bier zählt nach Glasgröße: 0,33 l = 1, 0,5 l = 2 (bei 5 %). Zigarette und Snus geben je 0,1, höchstens 2 Punkte pro Abend. Mit Streak-Bonus zählen schnelle Folgegetränke mehr. Ab Limit gibt es keine Punkte mehr. Der Abend wechselt um 6 Uhr morgens.</p>' + '</details>' +
        '<details class="fold"><summary>Streak-Bonus</summary>' + '<p class="tiny muted">Der Streak-Bonus ist <b>' + (streakOn ? 'an' : 'aus') + '</b>. Je kürzer der Abstand zum vorigen Getränk, desto mehr Punkte: bis 20 Min. ×1,3, bis 45 Min. ×1,2, bis 90 Min. ×1,1, danach ×1,0. Der Aufschlag gilt auf die Punkte des Getränks, schnelle Spirituosen bringen also mehr als Bier. Getränke unter 1 Punkt zählen dafür nicht. Punkte-Limit und Alkohol-Obergrenze gelten weiter.</p>' + '</details>' +
        (canInstall ? '<details class="fold"><summary>Als App installieren</summary>' + installSteps(state.installMode) + '</details>' : '') +
        '<p class="tiny muted center">Trinkt verantwortungsvoll. Im Notfall: 112.</p>' +
        '<p class="tiny muted center"><a href="datenschutz.html">Datenschutz</a> · <a href="impressum.html">Impressum</a></p>');
    }

    if (kind === 'groups') {
      return gsheet('Weitere Gruppen',
        '<section class="gsec"><h3>Beitreten</h3>' +
          '<form id="join-form" class="inline-form" novalidate>' +
            '<input name="code" type="text" maxlength="12" autocapitalize="characters" autocomplete="one-time-code" placeholder="Code" aria-label="Einladungscode">' +
            '<button class="btn" type="submit">Beitreten</button>' +
          '</form></section>' +
        '<section class="gsec"><h3>Neue Gruppe</h3>' +
          '<form id="create-form" class="inline-form" novalidate>' +
            '<input name="name" type="text" maxlength="40" placeholder="Neuer Gruppenname" aria-label="Gruppenname">' +
            '<button class="btn" type="submit">Erstellen</button>' +
          '</form></section>' +
        '<p class="msg" id="group-msg" role="alert"></p>');
    }
    return '';
  }

  /* ---------- Getränk loggen ---------- */
  function currentCategory(ls) {
    return Logic.categoryByKey(ls.category) || Logic.CATEGORIES[0];
  }

  function logDrinkValues(ls) {
    var cat = currentCategory(ls);
    return { name: ls.name, category: cat.key, abv: Number(ls.abv), volumeMl: Number(ls.sizeMl), refMl: cat.refMl };
  }

  function cat_label(v) { var c = Logic.categoryByKey(v.category); return c ? c.label : ''; }

  function logPreview(ls, ctx) {
    var v = logDrinkValues(ls);
    var err = Logic.validateDrink(v);
    if (err) return '<div class="preview muted">' + esc(err) + '</div>';
    var raw = Logic.pointsRaw(v.abv, v.volumeMl, v.refMl, v.category);
    var g = Logic.alcoholGrams(v.abv, v.volumeMl);
    var sctx = ctx.streak || null;
    var st = Logic.streakPreview({ on: !!(sctx && sctx.on), lastMs: sctx ? sctx.lastMs : null, nowMs: sctx ? sctx.nowMs : 0, rawPoints: raw });
    if (st.mt > 10) raw = Logic.streakApply(raw, st.mt);
    if (ctx.boost) raw = Logic.boosted(raw);
    var res = Logic.awardPoints({
      pointsRaw: raw, alcoholG: g,
      usedPoints: ctx.usage.points, usedGrams: ctx.usage.grams,
      limitPoints: ctx.limits.points, limitGrams: ctx.limits.grams
    });
    var note = '';
    if (res.capped && res.points <= 0) {
      note = '<div class="note bad">' + (res.reason === 'alkohol' ? 'Alkohol-Obergrenze erreicht' : 'Punkte-Limit erreicht') + ': dieses Getränk gibt keine Punkte mehr. Wasser, Essen, Pause.</div>';
    } else if (res.capped) {
      note = '<div class="note warn">Es zählen nur ' + Logic.points(res.points) + ' (' + (res.reason === 'alkohol' ? 'Alkohol-Obergrenze' : 'Punkte-Limit') + ').</div>';
    }
    if (sctx && sctx.on) {
      note += st.mt > 10
        ? '<div class="note streak">Streak ×' + fmt(st.x) + ': ' + (ls.edit ? st.gapMin + ' Min. nach dem vorigen Getränk.' : 'letztes Getränk vor ' + st.gapMin + ' Min.') + '</div>'
        : ls.edit ? '' : '<div class="note hint">Streak an: Bonus, wenn das letzte Getränk (ab 1 Punkt) höchstens 90 Min. her ist.</div>';
    }
    return '<div class="preview">' +
      '<div class="pv-pts"><b>' + fmt(res.capped ? res.points : raw) + '</b> ' + Logic.pointWord(res.capped ? res.points : raw) +
        (st.mt > 10 ? ' <span class="sx">×' + fmt(st.x) + '</span>' : '') + '</div>' +
      '<div class="pv-sub muted">' + esc(ls.name || cat_label(v)) + ' · ' + fmt(g) + ' g Alkohol · Vorschau</div>' + (ctx.boost ? '<div class="boost-note">Booster ×1,5' + (ls.edit ? '' : ' läuft') + '</div>' : '') + note +
    '</div>';
  }

  function sw(label, attrs, on) {
    return '<label class="setting"><span>' + label + '</span><input type="checkbox" class="sw" role="switch" ' + attrs + (on ? ' checked' : '') + '></label>';
  }

  function geoLine(geo) {
    var s = geo && geo.status;
    if (s === 'ok') return '<span class="dot ok"></span>Standort erfasst' +
      '<label class="check"><input id="geo-share" class="sw" role="switch" type="checkbox"' + (geo.share === false ? '' : ' checked') + '><span>Auf der Gruppenkarte zeigen</span></label>';
    if (s === 'ask') return '<span>Standort zu deinen Getränken speichern? Deine Gruppe sieht den Ort auf der Karte. Pro Getränk abwählbar. <a href="datenschutz.html">Datenschutz</a></span>' +
      '<span style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn" data-action="geo-yes">Ja, speichern</button><button type="button" class="btn" data-action="geo-no">Nein</button></span>';
    if (s === 'pending') return '<span class="dot wait"></span>Standort wird ermittelt…';
    if (s === 'off') return '<span class="dot bad"></span>Standort aus. Das Getränk erscheint nicht auf der Karte. Einstellung unter Gruppe.';
    if (s === 'denied') return '<span class="dot bad"></span>Standort nicht erlaubt. Das Getränk erscheint nicht auf der Karte.';
    return '<span class="dot bad"></span>Kein Standort verfügbar. Das Getränk erscheint nicht auf der Karte.';
  }

  function logPhoto(ls) {
    if (ls.previewUrl) {
      return '<div class="shot-wrap"><img class="shot" src="' + esc(ls.previewUrl) + '" alt="Dein Foto">' +
        '<div class="shot-btns">' +
          '<button type="button" class="btn small" data-action="open-camera">Neu aufnehmen</button>' +
          '<button type="button" class="btn small" data-action="add-selfie">' + icon('selfie') + (ls.selfieBlob ? 'Selfie neu' : 'Selfie dazu') + '</button>' +
          (ls.selfieBlob ? '<button type="button" class="btn small" data-action="remove-selfie">Selfie weg</button>' : '') +
        '</div></div>';
    }
    return '<button type="button" class="photo-btn" data-action="open-camera">' + icon('camera') + '<span>Foto vom Getränk aufnehmen</span><small>Pflicht. Nur so zählt es.</small></button>';
  }


  /* ---------- Song-Ausschnitt ---------- */
  function waveBars(seed, n) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    var s = h >>> 0;
    function rnd() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }
    var out = '', ph = rnd() * 6.28, ph2 = rnd() * 6.28;
    for (var k = 0; k < n; k++) {
      var env = 0.5 + 0.28 * Math.sin(k / n * 6.28 * 1.5 + ph) + 0.14 * Math.sin(k / n * 6.28 * 4 + ph2);
      var val = Math.max(0.14, Math.min(1, env * (0.55 + 0.6 * rnd())));
      out += '<i style="--h:' + val.toFixed(2) + '"></i>';
    }
    return out;
  }

  function songResults(ui) {
    if (ui.loading) return '<p class="song-note">Suche läuft…</p>';
    if (ui.error) return '<p class="msg" role="alert">' + esc(ui.error) + '</p>';
    var list = ui.results || [];
    if (!list.length) return ui.searched ? '<p class="song-note">Nichts gefunden. Anderen Suchbegriff probieren.</p>' : '';
    return '<div class="song-list">' + list.map(function (r, i) {
      return '<div class="song-row"><button type="button" class="song-pick" data-action="song-pick" data-i="' + i + '">' +
        (r.art ? '<img class="song-art" src="' + esc(r.art) + '" alt="" loading="lazy">' : '<span class="song-art ph">' + icon('note') + '</span>') +
        '<span class="song-t"><b>' + esc(r.title) + '</b><small>' + esc(r.artist) + '</small></span></button>' +
        '<button type="button" class="song-try" data-action="song-try" data-i="' + i + '" aria-label="Vorschau anhören">' + icon('play') + '</button></div>';
    }).join('') + '</div>';
  }

  function logSong(ls) {
    var ui = ls.songUi || {};
    var song = ls.song;
    if (ui.open) {
      return '<div class="song-card">' +
        '<div class="song-head"><b>Song wählen</b><button type="button" class="icon-btn" data-action="song-close" aria-label="' + (song ? 'Zurück' : 'Abbrechen') + '">' + icon('x') + '</button></div>' +
        '<div class="song-search">' + icon('search', 'ss-ic') + '<input id="song-q" type="search" inputmode="search" enterkeyhint="search" maxlength="80" autocomplete="off" autocapitalize="off" placeholder="Titel oder Interpret" aria-label="Song suchen" value="' + esc(ui.q || '') + '">' +
          '<button type="button" class="btn small primary" data-action="song-search">Suchen</button></div>' +
        '<div id="song-results">' + songResults(ui) + '</div>' +
        '<p class="tiny muted">Suche über Apple Music: 30-Sekunden-Vorschau, kostenlos, ohne Anmeldung. Apple sieht deinen Suchbegriff.</p>' +
      '</div>';
    }
    if (song) {
      var clip = Logic.songClip(song.start, song.len);
      var bars = waveBars(String(song.title) + '|' + String(song.artist), 60);
      var step = function (f, label, val, decLabel, incLabel, decOff, incOff) {
        return '<div class="clip-f"><span class="clip-l">' + label + '</span><div class="clip-step">' +
          '<button type="button" class="clip-b" data-action="song-step" data-f="' + f + '" data-d="-1" aria-label="' + decLabel + '"' + (decOff ? ' disabled' : '') + '>' + icon('minus') + '</button>' +
          '<output class="clip-v" id="song-' + f + '-val">' + esc(val) + '</output>' +
          '<button type="button" class="clip-b" data-action="song-step" data-f="' + f + '" data-d="1" aria-label="' + incLabel + '"' + (incOff ? ' disabled' : '') + '>' + icon('plus') + '</button>' +
        '</div></div>';
      };
      return '<div class="song-card song-edit" id="song-card" style="--s:' + clip.start + ';--l:' + clip.len + '">' +
        (song.art ? '<img class="song-bg" src="' + esc(song.art) + '" alt="">' : '') + '<span class="song-bg-scrim"></span>' +
        '<div class="song-top">' + (song.art ? '<img class="song-art big" src="' + esc(song.art) + '" alt="">' : '<span class="song-art big ph">' + icon('note') + '</span>') +
          '<span class="song-t"><b>' + esc(song.title) + '</b><small>' + esc(song.artist) + '</small></span></div>' +
        '<div class="wave" id="song-wave" role="slider" tabindex="0" aria-label="Ausschnitt wählen. Pfeiltasten verschieben, Umschalt mit Pfeiltasten ändert die Länge" aria-valuemin="0" aria-valuemax="' + Logic.SONG_TOTAL + '" aria-valuenow="' + clip.start + '" aria-valuetext="' + esc(Logic.songTime(clip.start) + ' bis ' + Logic.songTime(clip.end)) + '"><div class="wave-bars" aria-hidden="true">' + bars + '</div><div class="wave-bars on" aria-hidden="true">' + bars + '</div><span class="wave-win"></span><span class="wave-head"></span></div>' +
        '<div class="wave-times"><span>0:00</span><span><b id="song-start-label">' + esc(Logic.songTime(clip.start)) + '</b> bis <b id="song-end-label">' + esc(Logic.songTime(clip.end)) + '</b></span><span>0:30</span></div>' +
        '<div class="clip-ctl">' +
          step('start', 'Start', Logic.songTime(clip.start), 'Start eine Sekunde früher', 'Start eine Sekunde später', clip.start <= 0, clip.end >= Logic.SONG_TOTAL) +
          step('len', 'Länge', clip.len + ' s', 'Eine Sekunde kürzer', 'Eine Sekunde länger', clip.len <= Logic.SONG_LEN_MIN, clip.len >= Logic.SONG_LEN_MAX) +
        '</div>' +
        '<p class="tiny muted clip-note">Griffe oder Fenster ziehen, 10 bis 30 Sekunden. Mehr als 30 Sekunden pro Titel liefert Apple nicht.</p>' +
        '<div class="shot-btns">' +
          '<button type="button" class="btn primary song-play" data-action="song-preview">' + icon(ui.playing ? 'pause' : 'play') + (ui.playing ? 'Stopp' : 'Anhören') + '</button>' +
          '<button type="button" class="btn small" data-action="song-open">Anderer Song</button>' +
          '<button type="button" class="btn small" data-action="song-remove">Entfernen</button>' +
        '</div></div>';
    }
    return '<button type="button" class="song-add" data-action="song-open">' + icon('note') + '<span>Song dazu</span><small>Optional. 10 bis 30 Sekunden.</small></button>';
  }

  function logSaveDisabled(ls) {
    return (ls.edit ? !ls.edit.unsure && Logic.sameDrink(ls, ls.edit.start) : !ls.blob) || ls.saving || !!Logic.validateDrink(logDrinkValues(ls));
  }

  function modeChips(active, noCounters) {
    if (noCounters) return '';
    return '<div class="chips mode-chips" role="group">' +
      '<button type="button" class="chip' + (active === 'drink' ? ' on' : '') + '"' + (active === 'drink' ? ' aria-pressed="true"' : ' data-action="open-log"') + '>Getränk</button>' +
      '<button type="button" class="chip' + (active === 'counter' ? ' on' : '') + '"' + (active === 'counter' ? ' aria-pressed="true"' : ' data-action="open-counters"') + '>Zähler</button>' +
    '</div>';
  }

  /* ---------- Zähler: Zigarette, Snus, Kotzen ---------- */
  function counterSheetView(cv) {
    var sum = cv.sum;
    var rows = Logic.COUNTER_KINDS.map(function (k) {
      var sub = k.points > 0 ? '+' + Logic.points(k.points) + ' · Foto optional' : 'Ohne Punkte · nur für dich';
      var dis = cv.busy ? ' disabled' : '';
      return '<div class="cnt">' +
        '<span class="cnt-ic">' + icon(k.key) + '</span>' +
        '<div class="cnt-t"><b>' + esc(k.label) + '</b><small>' + esc(sub) + '</small>' +
          '<small>Heute&nbsp;' + (sum.today[k.key] || 0) + ' · Gesamt&nbsp;' + (sum.total[k.key] || 0) + '</small></div>' +
        '<div class="cnt-b">' +
          (k.photo ? '<button type="button" class="icon-btn" data-action="counter-photo" data-kind="' + esc(k.key) + '" aria-label="' + esc(k.label) + ' mit Foto zählen"' + dis + '>' + icon('camera') + '</button>' : '') +
          '<button type="button" class="icon-btn" data-action="counter-undo" data-kind="' + esc(k.key) + '" aria-label="Letzte(n) ' + esc(k.label) + ' zurücknehmen"' + dis + '>' + icon('minus') + '</button>' +
          '<button type="button" class="btn primary cnt-plus" data-action="counter-add" data-kind="' + esc(k.key) + '" aria-label="' + esc(k.label) + ' zählen"' + dis + '>' + icon('plus') + '1</button>' +
        '</div></div>';
    }).join('');
    var notes = '';
    if (cv.error) notes += '<p class="msg" role="alert">' + esc(cv.error) + '</p>';
    if (cv.queued > 0) notes += '<p class="tiny muted">' + cv.queued + (cv.queued === 1 ? ' Zähler wartet' : ' Zähler warten') + (cv.server ? ' auf den Server' : ' auf Netz') + ' und wird automatisch gesendet.</p>';
    else if (cv.offline) notes += '<p class="tiny muted">' + Logic.netText(cv, 'Kein Netz. Zählen geht trotzdem, Fotos brauchen Netz.', 'Server gerade nicht erreichbar. Zählen geht trotzdem, nur ohne Foto.') + '</p>';
    return '<div class="sheet-card" role="dialog" aria-modal="true" aria-label="Zähler">' +
      '<header class="sheet-head"><h2>Zähler</h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="sheet-body">' + modeChips('counter') + rows + notes +
        '<p class="cnt-sum">Zähler-Punkte heute: <b>' + fmt(sum.pointsToday) + '</b> von höchstens ' + fmt(Logic.COUNTER_DAY_CAP) + '. Die Gruppe sieht nur die Punkte in der Rangliste.</p>' +
        '<p class="tiny muted">Nach dem Kotzen: Wasser in kleinen Schlucken, kurz hinsetzen, nicht allein lassen. Bei Bewusstlosigkeit oder Atemproblemen sofort 112.</p>' +
      '</div>' +
      '<footer class="sheet-foot"><button class="btn wide" data-action="close-sheet">Fertig</button></footer></div>';
  }


  /* ---------- Monatsrückblick (Vollbild-Karten zum Durchtippen) ---------- */
  function wrPage(theme, html) { return { theme: theme, html: html }; }

  /* Rückblick der Gruppe: nur gemeinsame Werte, keine Namen von Mitgliedern. */
  function crewPages(wr) {
    var d = wr.data;
    var tag = wr.preview ? '<span class="wr-tag">Vorschau</span>' : '';
    var pages = [wrPage('a', tag + '<p class="wr-k">Euer Monat</p><h2 class="wr-huge">' + esc(wr.label) + '</h2><p class="wr-sub">' + esc(wr.year) + ' · ' + esc(wr.group) + '</p><p class="wr-hint">Tippe, um weiterzugehen</p>')];
    if (wr.loading) {
      pages.push(wrPage('b', '<p class="wr-k">Einen Moment</p><p class="wr-sub">Euer Rückblick wird erstellt…</p>'));
      return pages;
    }
    var close = '<div class="wr-actions"><button type="button" class="btn primary" data-action="wr-close">Schließen</button></div>';
    if (wr.error || !d) {
      pages.push(wrPage('b', '<p class="wr-k">Das hat nicht geklappt</p><p class="wr-sub">' + esc(wr.error || 'Euer Rückblick konnte nicht geladen werden.') + '</p>' + close));
      return pages;
    }
    if (d.count === 0) {
      pages.push(wrPage('b', '<p class="wr-k">Ruhiger Monat</p><h2 class="wr-big">Nichts getrackt</h2><p class="wr-sub">Im ' + esc(wr.label) + ' habt ihr kein Getränk eingetragen.</p>' + close));
      return pages;
    }
    var n = wr.sharedNights;
    pages.push(wrPage('b', '<p class="wr-k">Ihr zusammen</p><div class="wr-num" data-count="' + n + '">' + n + '</div>' +
      '<p class="wr-sub">' + (n === 1 ? 'gemeinsamer Abend' : 'gemeinsame Abende') + '</p>' +
      '<p class="wr-small">Gezählt, wenn mindestens zwei von euch etwas eingetragen haben</p>'));
    var fav = d.top[0];
    if (fav) {
      /* Längstes Wort bestimmt die Schriftgröße, damit es ganz in die Zeile passt. */
      var longest = Math.max.apply(null, fav.name.replace(/-/g, '- ').split(/\s+/).map(function (w) { return w.length; }));
      pages.push(wrPage('d', '<p class="wr-k">Euer Lieblingsgetränk</p><h2 class="wr-big wr-drink" style="--len:' + longest + '">' + esc(fav.name) + '</h2>' +
        '<p class="wr-sub">' + fav.count + '× eingetragen</p>'));
    }
    pages.push(wrPage('e', '<p class="wr-k">Euer stärkster Abend</p><h2 class="wr-big">' + esc(shortDay(d.bestNight.day)) + '</h2>' +
      '<p class="wr-sub">' + d.bestNight.count + (d.bestNight.count === 1 ? ' Getränk' : ' Getränke') + ' · ' + Logic.points(d.bestNight.points) + '</p>'));
    pages.push(wrPage('c', '<p class="wr-k">Das war euer ' + esc(wr.label) + '</p><h2 class="wr-big">' + d.count + (d.count === 1 ? ' Getränk' : ' Getränke') + '</h2>' +
      '<p class="wr-sub">' + esc(wr.group) + '</p>' + close));
    return pages;
  }

  function wrappedPages(wr) {
    if (wr.crew) return crewPages(wr);
    var pages = [];
    var d = wr.data;
    var tag = wr.preview ? '<span class="wr-tag">Vorschau</span>' : '';
    pages.push(wrPage('a', tag + '<p class="wr-k">Dein Monat</p><h2 class="wr-huge">' + esc(wr.label) + '</h2><p class="wr-sub">' + esc(wr.year) + ' · ' + esc(wr.group) + '</p><p class="wr-hint">Tippe, um weiterzugehen</p>'));
    if (wr.loading) {
      pages.push(wrPage('b', '<p class="wr-k">Einen Moment</p><p class="wr-sub">Dein Rückblick wird erstellt…</p>'));
      return pages;
    }
    if (wr.error || !d) {
      pages.push(wrPage('b', '<p class="wr-k">Das hat nicht geklappt</p><p class="wr-sub">' + esc(wr.error || 'Der Rückblick konnte nicht geladen werden.') + '</p>'));
      return pages;
    }
    if (d.count === 0) {
      pages.push(wrPage('b', '<p class="wr-k">Ruhiger Monat</p><h2 class="wr-big">Nichts getrackt</h2><p class="wr-sub">Im ' + esc(wr.label) + ' hast du kein Getränk eingetragen.</p>'));
      return pages;
    }
    pages.push(wrPage('b', '<p class="wr-k">Du hast getrackt</p><div class="wr-num" data-count="' + d.count + '">' + d.count + '</div>' +
      '<p class="wr-sub">' + (d.count === 1 ? 'Getränk' : 'Getränke') + ' an ' + d.nights + (d.nights === 1 ? ' Abend' : ' Abenden') + '</p>' +
      '<p class="wr-small">' + Logic.points(d.points) + ' aus Getränken</p>'));
    pages.push(wrPage('c', '<p class="wr-k">Deine Top ' + d.top.length + '</p><ol class="wr-top5">' + d.top.map(function (t, i) {
      return '<li><span class="wr-rk">' + (i + 1) + '</span><span class="wr-nm">' + esc(t.name) + '</span><span class="wr-ct">' + t.count + '×</span></li>';
    }).join('') + '</ol>'));
    var fc = d.favoriteCategory;
    if (fc) {
      var rest = d.categories.slice(1, 3);
      pages.push(wrPage('d', '<p class="wr-k">Deine Sorte</p>' + ill(fc.key, 'wr-ill') + '<h2 class="wr-big">' + esc(fc.label) + '</h2>' +
        '<p class="wr-sub">' + Math.round(fc.share * 100) + ' % deiner Getränke</p>' +
        (rest.length ? '<ul class="wr-bars2">' + rest.map(function (c) {
          return '<li><span>' + esc(c.label) + '</span><i style="width:' + Math.max(6, Math.round(c.share * 100)) + '%"></i><b>' + Math.round(c.share * 100) + ' %</b></li>';
        }).join('') + '</ul>' : '')));
    }
    if (d.bestNight) {
      pages.push(wrPage('e', '<p class="wr-k">Dein stärkster Abend</p><h2 class="wr-big">' + esc(shortDay(d.bestNight.day)) + '</h2>' +
        '<p class="wr-sub">' + d.bestNight.count + (d.bestNight.count === 1 ? ' Getränk' : ' Getränke') + ' · ' + Logic.points(d.bestNight.points) + '</p>'));
    }
    if (d.weekday) {
      pages.push(wrPage('b2', '<p class="wr-k">Dein Rhythmus</p><h2 class="wr-big">' + esc(d.weekday.label) + '</h2>' +
        '<p class="wr-sub">Dein Tag.' + (d.hour ? ' Die meisten Getränke gegen ' + d.hour.h + ' Uhr.' : '') + '</p>' +
        (d.type ? '<p class="wr-pill">' + esc(d.type) + '</p>' : '')));
    }
    if (d.streakCount > 0) {
      pages.push(wrPage('c2', '<p class="wr-k">Dein Tempo</p><div class="wr-num" data-count="' + d.streakCount + '">' + d.streakCount + '</div>' +
        '<p class="wr-sub">' + (d.streakCount === 1 ? 'Getränk' : 'Getränke') + ' mit Streak-Bonus</p>'));
    }
    if (wr.rank) {
      pages.push(wrPage('a2', '<p class="wr-k">Dein Platz</p><div class="wr-num" data-count="' + wr.rank.rank + '">' + wr.rank.rank + '</div>' +
        '<p class="wr-sub">von ' + wr.rank.total + ' in ' + esc(wr.group) + '</p><p class="wr-small">' + Logic.points(wr.rank.points) + ' im ' + esc(wr.label) + '</p>'));
    }
    var share = wr.url
      ? '<img class="wr-card" src="' + wr.url + '" alt="Deine Zusammenfassung">'
      : '<p class="wr-sub">Karte wird erstellt…</p>';
    pages.push(wrPage('c', '<p class="wr-k">Dein ' + esc(wr.label) + ' in Rounds</p>' + share +
      '<div class="wr-actions"><button type="button" class="btn primary" data-action="wr-share"' + (wr.url ? '' : ' disabled') + '>' + (wr.canShare ? 'Teilen' : 'Speichern') + '</button>' +
      '<button type="button" class="btn" data-action="wr-close">Schließen</button></div>' +
      '<p class="wr-small">Die Karte zeigt nur dich: keine Namen anderer, keine Alkoholmenge.</p>'));
    return pages;
  }

  function wrappedPageCount(wr) { return wrappedPages(wr).length; }

  function wrappedView(wr) {
    var pages = wrappedPages(wr);
    var i = Math.max(0, Math.min(pages.length - 1, wr.i || 0));
    var bars = pages.map(function (p, k) {
      return '<span class="wr-seg' + (k < i ? ' done' : '') + (k === i ? ' now' : '') + '"><i></i></span>';
    }).join('');
    return '<div class="wr-shell" data-theme="' + pages[i].theme + '" role="dialog" aria-modal="true" aria-label="' + (wr.crew ? 'Euer ' : 'Dein ') + esc(wr.label) + '">' +
      '<div class="wr-top"><div class="wr-bars">' + bars + '</div>' +
      '<div class="wr-head"><span class="wr-brand">Rounds</span><button type="button" class="wr-x" data-action="wr-close" aria-label="Schließen">' + icon('x') + '</button></div></div>' +
      '<div class="wr-stage" id="wr-stage">' + pages[i].html + '</div></div>';
  }

  function moreLabel(ls) {
    var shared = ls.geo && ls.geo.status === 'ok' && ls.geo.share !== false;
    return 'Mehr' + (shared ? ' · Standort wird geteilt' : '');
  }

  /* Was das Blatt zeigt: 'hits' Trefferliste oder Art, 'start' Einstieg, 'form' gewähltes Getränk. */
  function logMode(ls) {
    if (String(ls.q || '').trim()) return 'hits';
    if (ls.step !== 'find') return 'form';
    return ls.browse ? 'hits' : 'start';
  }

  var HITS_MAX = 40;
  function logHitList(ls) {
    if (String(ls.q || '').trim()) return Logic.searchDrinks(ls.q, HITS_MAX);
    return Logic.presetsOf(ls.browse || ls.category);
  }

  function logHitsTitle(ls) {
    if (!String(ls.q || '').trim()) return currentCategory({ category: ls.browse || ls.category }).label;
    var n = logHitList(ls).length;
    return n ? (n === HITS_MAX ? 'Die ersten ' : '') + n + ' Treffer' : 'Kein Treffer';
  }

  function logHits(ls) {
    var q = String(ls.q || '').trim().slice(0, 40);
    return logHitList(ls).map(function (p) {
      return '<button type="button" class="hit' + (q ? '' : ' slim') + '" data-action="log-preset" data-key="' + p.key + '">' + drinkArt(p.category) +
        '<span class="hit-t"><b>' + esc(p.name) + '</b>' + (q ? '<small>' + esc(Logic.categoryByKey(p.category).label) + '</small>' : '') + '</span><span class="hit-abv">' + fmt(p.abv) + ' %</span></button>';
    }).join('') +
      '<button type="button" class="hit own" data-action="log-custom" data-name="' + esc(q) + '">' + icon('edit') +
        '<span class="hit-t"><b>' + (q ? 'Selbst eintragen' : 'Eigenes eintragen') + '</b><small>' + (q ? '„' + esc(q) + '“' : 'Name, Alkohol und Menge frei wählen') + '</small></span></button>';
  }

  function logPicked(ls) {
    var cat = Logic.categoryByKey(ls.category);
    return '<button type="button" id="log-picked" data-action="log-change" style="--h:' + (CAT_HUE[cat.key] || 60) + '">' + drinkArt(cat.key) +
      '<span class="hit-t' + (ls.edit ? ' full' : '') + '"><b>' + esc(ls.custom ? 'Eigenes Getränk' : ls.name) + '</b><small>' + (ls.custom ? 'Name, Alkohol und Menge frei' : esc(cat.label) + ' · ' + fmt(ls.abv) + ' %') + '</small></span><span class="hit-abv">' + (ls.edit ? 'Andere Sorte' : 'Ändern') + '</span></button>';
  }

  function logSheetView(ls, ctx) {
    var cat = currentCategory(ls), mode = logMode(ls);
    var off = function (m) { return mode === m ? '' : ' hidden'; };
    var catButtons = '<div class="label">Arten</div><div class="cats grid" role="group" aria-label="Art des Getränks">' + Logic.CATEGORIES.map(function (c) {
      return '<button type="button" class="cat" style="--h:' + (CAT_HUE[c.key] || 60) + '" data-action="log-category" data-key="' + c.key + '"><span class="cat-art">' + (ILL_KEYS[c.key] ? ill(c.key) : icon(c.key)) + '</span><span class="cat-name">' + esc(c.label) + '</span></button>';
    }).join('') + '<button type="button" class="cat own" style="--h:285" data-action="log-custom"><span class="cat-art">' + icon('edit') + '</span><span class="cat-name">Eigenes eintragen</span></button></div>';

    var recent = (ctx.recent || []).slice(0, Logic.RECENT_SHOWN);
    var quick = recent.length
      ? '<div class="label">Zuletzt getrunken</div><div class="chips recent">' + recent.map(function (d, i) {
          return '<button type="button" class="chip" data-action="log-recent" data-i="' + i + '"><span>' + esc(d.name) + '</span><small>' + esc(Logic.describeSize(d.volume_ml)) + ' · ' + fmt(d.abv) + ' %</small></button>';
        }).join('') + '</div>'
      : '';

    var shots = '<div class="label">Shots</div><div class="chips">' + [['vodka', 'Vodka'], ['whiskey', 'Whiskey'], ['mexikaner', 'Mexikaner']].map(function (s) {
      return '<button type="button" class="chip" data-action="log-shot" data-key="' + s[0] + '">' + s[1] + '<small>4 cl</small></button>';
    }).join('') + '</div>';

    var body;
    if (ls.custom) {
      body = '<div class="custom">' +
        '<div class="grid2">' +
          '<label>Name<input id="log-name" type="text" maxlength="40" value="' + esc(ls.name) + '" placeholder="z. B. Hugo"></label>' +
          '<label>Art<select id="log-cat">' + Logic.CATEGORIES.map(function (c) {
            return '<option value="' + c.key + '"' + (c.key === ls.category ? ' selected' : '') + '>' + esc(c.label) + '</option>';
          }).join('') + '</select></label>' +
          '<label>Alkohol in %<input id="log-abv" type="text" inputmode="decimal" value="' + esc(fmt(ls.abv)) + '"></label>' +
          '<label>Menge in ml<input id="log-ml" type="text" inputmode="numeric" value="' + esc(ls.sizeMl) + '"></label>' +
        '</div>' +
        '<p class="tiny muted art-hint" id="log-art-hint"' + (ls.category === 'spirituose' ? '' : ' hidden') + '>Spirituose nur pur, 2 bis 10 cl. Mischgetränke wie Vodka-Sprite oder Gin Tonic als Cocktail eintragen.</p>' +
      '</div>';
    } else {
      var sizes = Logic.sizesOf(cat, Logic.presetByKey(ls.presetKey));
      var biggest = Math.max.apply(null, sizes);
      body = '<div class="chips sizes" role="group" aria-label="Menge">' + sizes.map(function (ml) {
        var on = ml === Number(ls.sizeMl);
        return '<button type="button" class="chip size' + (on ? ' on' : '') + '" data-action="log-size" data-ml="' + ml + '" aria-pressed="' + on + '"><span class="gauge" aria-hidden="true"><i style="--f:' + (ml / biggest).toFixed(2) + '"></i></span>' + esc(Logic.describeSize(ml)) + '</button>';
      }).join('') + '</div>';
    }

    var ask = ls.geo && ls.geo.status === 'ask';
    var geoBox = '<div class="geo" id="log-geo">' + geoLine(ls.geo) + '</div>';

    var ownValues = ls.custom ? '' : '<button type="button" class="btn' + (ls.edit ? ' wide' : '') + '" data-action="log-custom" data-name="' + esc(ls.name) + '">Menge oder Alkohol ' + (ls.edit ? '' : 'selbst ') + 'eingeben</button>';
    var title = ls.edit ? 'Getränk ändern' : 'Getränk loggen';

    /* Alle drei Teile stehen immer im Blatt, nur einer ist sichtbar. So bleibt das Suchfeld beim Tippen unberührt. */
    return '' +
      '<div class="sheet-card log-card" id="log-card" data-mode="' + mode + '" role="dialog" aria-modal="true" aria-label="' + title + '">' +
        '<header class="sheet-head"><h2>' + title + '</h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
        '<div class="song-search log-search">' + icon('search', 'ss-ic') + '<input id="log-q" type="search" enterkeyhint="search" maxlength="40" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Getränk suchen" aria-label="Getränk suchen" aria-controls="log-hits" value="' + esc(ls.q || '') + '"></div>' +
        '<div class="sheet-body">' +
          '<div class="log-part" id="log-start"' + off('start') + '>' +
            (ls.edit ? '' : modeChips('drink', ctx.noCounters)) +
            quick +
            shots +
            catButtons +
          '</div>' +
          '<div class="log-part" id="log-found"' + off('hits') + '>' +
            '<div class="hits-top"><span class="label" id="log-hits-n" role="status">' + esc(logHitsTitle(ls)) + '</span><button type="button" class="linkbtn" id="log-all" data-action="log-all">Alle Arten</button></div>' +
            '<div class="hits" id="log-hits">' + logHits(ls) + '</div>' +
          '</div>' +
          '<div class="log-part" id="log-form"' + off('form') + '>' +
            logPicked(ls) +
            body +
            '<div id="log-preview" aria-live="polite">' + logPreview(ls, ctx) + '</div>' +
            (ls.edit ? ownValues : '<div id="log-photo">' + logPhoto(ls) + '</div>' +
            '<div id="log-song">' + logSong(ls) + '</div>' +
            '<details class="fold more" id="log-more"' + (ls.moreOpen ? ' open' : '') + '><summary id="log-more-sum">' + esc(moreLabel(ls)) + '</summary>' +
              ownValues +
              '<div id="log-geo-home">' + (ask ? '' : geoBox) + '</div>' +
            '</details>') +
          '</div>' +
        '</div>' +
        '<footer class="sheet-foot" id="log-foot"' + off('form') + '>' +
          '<div id="log-ask">' + (ask ? geoBox : '') + '</div>' +
          '<p class="msg" id="log-msg" role="alert"></p>' +
          '<button id="log-save" class="btn primary wide" data-action="' + (ls.edit ? 'save-edit' : 'save-drink') + '"' + (logSaveDisabled(ls) ? ' disabled' : '') + '>' + (ls.saving ? 'Speichere…' : ls.edit ? 'Änderung speichern' : 'Speichern') + '</button></footer>' +
      '</div>';
  }


  /* ---------- Chat ---------- */
  function chatDay(iso, now) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var key = function (x) { return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
    var n = now || new Date();
    var y = new Date(n.getTime() - 86400000);
    if (key(d) === key(n)) return 'Heute';
    if (key(d) === key(y)) return 'Gestern';
    var p2 = function (v) { return v < 10 ? '0' + v : '' + v; };
    return ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'][d.getDay()] + ' ' + p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.';
  }

  function chatListView(cv) {
    if (!cv.loaded) return '<p class="chat-note">Lädt…</p>';
    var out = '';
    if (cv.error) out += '<p class="msg chat-err" role="alert">' + esc(cv.error) + '</p>';
    var drinks = cv.drinks || [];
    if (!cv.msgs.length && !drinks.length) {
      if (cv.error) return out;
      return '<div class="chat-empty"><span class="chat-empty-ic">' + icon('chat') + '</span><b>Noch nichts geschrieben</b><small>Schreib die erste Nachricht an die Runde.</small></div>';
    }
    if (cv.hasMore) out += '<p class="chat-note">Angezeigt werden die letzten ' + cv.limit + ' Nachrichten.</p>';
    var lastDay = '', prev = null;
    var items = cv.msgs.map(function (m) { return { at: new Date(m.created_at).getTime(), m: m }; });
    drinks.forEach(function (d) { items.push({ at: new Date(d.created_at).getTime(), d: d }); });
    items.sort(function (x, y) { return x.at - y.at; });
    var groups = [];
    items.forEach(function (it) {
      var g = groups[groups.length - 1];
      if (it.d && g && g.d && g.d.user_id === it.d.user_id && it.at - g.at < 600000) { g.n++; g.d = it.d; g.at = it.at; return; }
      groups.push({ at: it.at, m: it.m, d: it.d, n: 1 });
    });
    var mi = 0;
    groups.forEach(function (it) {
      if (it.d) {
        var d = it.d, who = cv.names[d.user_id] || 'Jemand';
        var dd = chatDay(d.created_at, cv.now);
        if (dd !== lastDay) { out += '<div class="chat-day"><span>' + esc(dd) + '</span></div>'; lastDay = dd; }
        var ch = (cv.cheers || []).filter(function (x) { return x.drink_id === d.id; });
        var my = ch.some(function (x) { return x.user_id === cv.uid; });
        out += '<div class="cev">' + avatar(d.user_id, who) +
          '<span class="cev-t"><b>' + esc(who) + '</b>: ' + (it.n > 1 ? it.n + ' Getränke, zuletzt ' : '') + esc(d.name) + '<small>' + esc(Logic.clock(d.created_at)) + ' Uhr</small></span>' +
          '<button type="button" class="cev-p" data-action="chat-cheer" data-id="' + esc(d.id) + '" aria-pressed="' + my + '">Prost' + (ch.length ? ' ' + ch.length : '') + '</button></div>';
        prev = null;
        return;
      }
      var m = it.m, i = mi++;
      var day = chatDay(m.created_at, cv.now);
      if (day !== lastDay) { out += '<div class="chat-day"><span>' + esc(day) + '</span></div>'; lastDay = day; prev = null; }
      var next = cv.msgs[i + 1];
      var t = new Date(m.created_at).getTime();
      var mine = m.user_id === cv.uid;
      var cont = !!prev && prev.user_id === m.user_id && (t - new Date(prev.created_at).getTime()) < 300000;
      var runEnd = !next || next.user_id !== m.user_id || (new Date(next.created_at).getTime() - t) >= 300000 || chatDay(next.created_at, cv.now) !== day;
      var name = cv.names[m.user_id] || 'Jemand';
      var sel = cv.sel === m.id;
      var canDel = mine || cv.admin;
      var cls = 'cm ' + (mine ? 'me' : 'ot') + (cont ? ' cont' : '') + (m.status ? ' ' + m.status : '');
      var lead = '';
      if (!mine) lead = cont ? '<span class="av-sp"></span>' : avatar(m.user_id, name);
      var meta = '';
      if (m.status === 'sending') meta = '<span class="cm-meta">Wird gesendet…</span>';
      else if (m.status === 'failed') meta = '<span class="cm-meta">' + esc(m.err || 'Nicht gesendet.') + '</span>';
      else if (runEnd || sel) meta = '<span class="cm-meta">' + esc(Logic.clock(m.created_at)) + ' Uhr</span>';
      var act = '';
      if (m.status === 'failed') {
        act = '<div class="cm-act"><button type="button" data-action="chat-retry" data-id="' + esc(m.id) + '">Nochmal senden</button><button type="button" class="danger" data-action="chat-delete" data-id="' + esc(m.id) + '">Verwerfen</button></div>';
      } else if (sel && canDel && !m.status) {
        act = '<div class="cm-act"><button type="button" class="danger" data-action="chat-delete" data-id="' + esc(m.id) + '">Löschen</button></div>';
      }
      out += '<div class="' + cls + '">' + lead + '<div class="cm-col">' +
        (!mine && !cont ? '<span class="cm-name" style="--c:' + Logic.colorFor(m.user_id) + '">' + esc(name) + '</span>' : '') +
        '<div class="cm-bub" data-action="chat-select" data-id="' + esc(m.id) + '">' + esc(m.body) + '</div>' +
        meta + act + '</div></div>';
      prev = m;
    });
    if (cv.pushAsk) out += '<button type="button" class="btn ghost wide" data-action="push-chat-on">Bei neuen Nachrichten benachrichtigen</button>';
    return out;
  }

  function chatSheetView(cv) {
    return '<div class="sheet-card chat-card" role="dialog" aria-modal="true" aria-label="Chat">' +
      '<header class="sheet-head' + (cv.img ? ' has-img' : '') + '">' + (cv.img ? '<img class="head-img" src="' + esc(cv.img) + '" alt="">' : '') + '<h2>Chat<span class="chat-grp">' + esc(cv.group) + '</span></h2><button class="icon-btn" data-action="close-sheet" aria-label="Schließen">' + icon('x') + '</button></header>' +
      '<div class="chat-list" id="chat-list">' + chatListView(cv) + '</div>' +
      '<div class="chat-quick">' + ['Wer kommt heute?', 'Bin dabei', 'Wo seid ihr?'].map(function (q) {
        return '<button type="button" class="chip" data-action="chat-quick" data-text="' + q + '">' + q + '</button>';
      }).join('') + '</div>' +
      '<div class="chat-compose"><textarea id="chat-input" rows="1" maxlength="500" placeholder="Nachricht schreiben" enterkeyhint="send" aria-label="Nachricht"></textarea>' +
        '<button type="button" class="btn primary chat-send" data-action="chat-send" aria-label="Senden">' + icon('send') + '</button></div>' +
      '<p class="tiny muted chat-foot"><span>Nicht verschlüsselt. Der Admin kann Nachrichten löschen.</span><span id="chat-count"></span></p>' +
    '</div>';
  }

  return {
    icon: icon,
    rankSvg: rankSvg,
    wheelItems: wheelItems,
    wheelResult: wheelResult,
    authView: authView,
    noGroupView: noGroupView,
    rankView: rankView,
    heimwegView: heimwegView,
    abendView: abendView,
    installBanner: installBanner,
    installSheet: installSheet,
    pendingBar: pendingBar,
    skeletonView: skeletonView,
    feedView: feedView,
    mapView: mapView,
    mapPopup: mapPopup,
    groupView: groupView,
    groupSheetView: groupSheetView,
    moreLabel: moreLabel,
    adminView: adminView,
    personSheetView: personSheetView,
    logSheetView: logSheetView,
    logMode: logMode,
    logHits: logHits,
    logHitsTitle: logHitsTitle,
    logSong: logSong,
    songResults: songResults,
    chatSheetView: chatSheetView,
    chatListView: chatListView,
    chatDay: chatDay,
    wrappedView: wrappedView,
    wrappedPageCount: wrappedPageCount,
    wrappedBanner: wrappedBanner,
    crewWrappedBanner: crewWrappedBanner,
    counterSheetView: counterSheetView,
    consentView: consentView,
    consentProg: consentProg,
    logPreview: logPreview,
    logPicked: logPicked,
    logPhoto: logPhoto,
    geoLine: geoLine,
    logSaveDisabled: logSaveDisabled
  };
});
