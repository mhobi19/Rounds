/* Rounds: Muutze-Stimmung, Promille-Schätzung, Booster, Boxen. Nur Darstellung, gerechnet wird in logic.js. */
(function (root) {
  'use strict';
  var L = root.RundeLogic;
  var RARITY = { g: 'gewöhnlich', s: 'selten', e: 'episch' };
  var BODY_KEY = 'rounds_body_';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dec(n) { return n.toFixed(1).replace('.', ','); }

  /* Körperdaten bleiben nur auf diesem Gerät. */
  function readBody(uid) {
    try { return JSON.parse(localStorage.getItem(BODY_KEY + uid) || 'null'); }
    catch (e) { console.warn('Körperdaten lesen', e); return null; }
  }
  function saveBody(uid, body) {
    try {
      if (body) localStorage.setItem(BODY_KEY + uid, JSON.stringify(body));
      else localStorage.removeItem(BODY_KEY + uid);
      return true;
    } catch (e) { console.warn('Körperdaten speichern', e); return false; }
  }

  /* ---------- Muutze und Promille ---------- */
  function nightDrinks(state) {
    var list = (state.night || []).slice();
    (state.pending || []).forEach(function (i) {
      if (i.failed || !i.drink) return;
      list.push({ alcohol_g: L.alcoholGrams(i.drink.abv, i.drink.volume_ml), created_at: i.takenAt || new Date().toISOString() });
    });
    return list;
  }

  function promilleRow(state, list, now) {
    var body = readBody(state.uid);
    if (body && body.off) return '';
    if (!body) {
      return '<div class="mood-ask"><span>Promille schätzen? Die Angaben bleiben auf deinem Handy.</span>' +
        '<div><button type="button" class="linkbtn" data-action="gsheet" data-kind="body">Angaben eintragen</button>' +
        '<button type="button" class="linkbtn quiet" data-action="body-off">Nein danke</button></div></div>';
    }
    // Ohne geladene Getränke käme ein zu niedriger Wert heraus.
    if (!state.night) return '<p class="tiny muted">' + L.netText(state, 'Die Promille-Schätzung braucht Netz.', 'Die Promille-Schätzung geht gerade nicht.') + '</p>';
    var p = L.promille(list, body, now);
    if (!p) return '';
    var text = p.hi < 0.05 ? 'kaum messbar' : dec(p.lo) + ' bis ' + dec(p.hi) + ' ‰';
    return '<button type="button" class="mood-pm" data-action="gsheet" data-kind="body">' +
      '<span>Geschätzt</span><b>' + text + '</b><small>Grobe Rechnung. Sagt nicht, ob du fahren darfst.</small></button>';
  }

  function moodCard(state) {
    var now = (state.now || new Date()).getTime();
    var grams = state.today ? Number(state.today.grams) || 0 : 0;
    var mood = L.moodStage(grams);
    var all = nightDrinks(state);
    return '<div class="card mood lv' + mood.level + '">' +
      '<div class="mood-top"><div class="mood-mz"><div class="mz-slot" data-mz="idle" data-tint="' + mood.tint + '"></div>' +
        (mood.level >= 3 ? '<i class="bub b1"></i><i class="bub b2"></i><i class="bub b3"></i>' : '') + '</div>' +
      '<div class="mood-t"><small>Muutze</small><b>' + esc(mood.name) + '</b><span>' + esc(mood.line) + '</span></div></div>' +
      promilleRow(state, all, now) +
    '</div>';
  }

  function bodySheet(state) {
    var b = readBody(state.uid) || {};
    if (b.off) b = {};
    function opt(v, label) { return '<option value="' + v + '"' + ((b.sex || '') === v ? ' selected' : '') + '>' + label + '</option>'; }
    return '<p class="tiny muted">Alle Angaben sind freiwillig und werden nur auf diesem Gerät gespeichert. Ohne Geschlecht wird die Spanne größer.</p>' +
      '<form id="body-form" class="body-form" novalidate>' +
        '<div class="grid2"><label>Gewicht in kg<input name="kg" type="text" inputmode="numeric" value="' + esc(b.kg || '') + '"></label>' +
        '<label>Größe in cm<input name="cm" type="text" inputmode="numeric" value="' + esc(b.cm || '') + '"></label></div>' +
        '<div class="grid2"><label>Geschlecht<select name="sex">' + opt('', 'keine Angabe') + opt('m', 'männlich') + opt('w', 'weiblich') + '</select></label>' +
        '<label>Alter<input name="age" type="text" inputmode="numeric" value="' + esc(b.age || '') + '" placeholder="freiwillig"></label></div>' +
        '<button type="submit" class="btn primary wide">Speichern</button>' +
      '</form>' +
      (b.kg ? '<button type="button" class="btn ghost wide" data-action="body-delete">Angaben löschen</button>' : '') +
      '<p class="tiny muted">Die Schätzung nutzt Trinkzeiten und Alkoholmenge aus Rounds. Essen, Medikamente und nicht Eingetragenes kennt sie nicht. Fahren nach Alkohol bitte nicht.</p>' +
      '<p class="msg" id="group-msg" role="alert"></p>';
  }

  /* ---------- Gruppe: Booster-Zeichen, Rahmen, Kartenfarbe ---------- */
  function extra(state, uid) { return (state.extras && state.extras[uid]) || {}; }
  function boostActive(state, uid) {
    var u = extra(state, uid).boost_until;
    return !!u && Date.parse(u) > Date.now();
  }
  function boostMark(state, uid) {
    return boostActive(state, uid) ? '<span class="boost-mark" title="Booster läuft">×1,5</span>' : '';
  }
  function skinClass(state, uid, kind) {
    var id = extra(state, uid)[kind];
    return /^[cf]_[a-z]+$/.test(id || '') ? ' sk-' + id : '';
  }

  /* ---------- Shop ---------- */
  var DECKEL = {
    d_anker: '<circle cx="24" cy="15" r="3"/><path d="M24 18v17M18 23h12M13 28c1 6 6 8 11 8s10-2 11-8"/>',
    d_hopfen: '<path d="M24 12c-7 4-10 10-10 15 0 6 5 10 10 10s10-4 10-10c0-5-3-11-10-15zM17 22l7 5 7-5M16 29l8 5 8-5"/>',
    d_fass: '<path d="M17 12h14c4 7 4 17 0 24H17c-4-7-4-17 0-24zM14.5 19h19M14.5 29h19"/>',
    d_wuerfel: '<rect x="13" y="13" width="22" height="22" rx="4"/><path d="M19 19h.1M29 19h.1M24 24h.1M19 29h.1M29 29h.1"/>',
    d_mond: '<path d="M30 13a12 12 0 1 0 5 18 10 10 0 0 1-5-18z"/>',
    d_berg: '<path d="M11 34l9-17 5 8 3-4 9 13zM17.5 22l2.5 3 2.5-2"/>',
    d_welle: '<path d="M11 21c4-5 9-5 13 0s9 5 13 0M11 30c4-5 9-5 13 0s9 5 13 0"/>',
    d_krone: '<path d="M13 33V17l6 7 5-10 5 10 6-7v16z"/>',
    d_turm: '<path d="M20 36l2-18h4l2 18zM21 18v-5h6v5M31 13l6-2M31 17l6 2M17 13l-6-2M17 36h14"/>',
    d_kompass: '<circle cx="24" cy="24" r="12"/><path d="M29 19l-3 7-7 3 3-7z"/>',
    d_stern: '<path d="M24 12l3.6 7.4 8 1.1-5.8 5.7 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.7 8-1.1z"/>',
    d_rounds: '<path d="M19 35V13h7a6.5 6.5 0 0 1 0 13h-7M26 26l6 9"/>'
  };
  function lootArt(item) {
    if (item.kind === 'deckel') {
      return '<svg class="deckel r-' + item.rarity + '" viewBox="0 0 48 48" aria-hidden="true"><circle class="rim" cx="24" cy="24" r="22"/><g>' + (DECKEL[item.id] || '') + '</g></svg>';
    }
    return '<span class="swatch sw-' + item.kind + ' sk-' + esc(item.id) + '" aria-hidden="true"></span>';
  }

  function sellerLine(c) {
    var bal = Number(c.balance) || 0, box = Number(c.box_price) || 0;
    var left = (c.loot || []).filter(function (i) { return !i.owned; }).length;
    if (!left) return 'Du hast alles aus den Boxen. Respekt, Sammler.';
    if (bal >= box) return 'Du hast genug für eine Box. Ich bin neugierig, was drin ist.';
    return 'Noch ' + L.money(box - bal) + ' Credits, dann öffnen wir eine Box.';
  }

  function shopExtra(c) {
    if (!c || !c.loot) return '';
    var bal = Number(c.balance) || 0;
    var until = c.boost_until && Date.parse(c.boost_until) > Date.now() ? L.clock(c.boost_until) : '';
    var boost = '<section class="gsec sx-sec"><h3>Booster</h3><div class="sx-row"><span class="sx-big">×1,5</span>' +
      '<div><b>60 Minuten mehr Punkte</b><small>Einer pro Abend, für die Gruppe sichtbar. Die Bonuspunkte bringen keine Credits. Limits gelten weiter.</small></div></div>' +
      (until ? '<p class="sx-on">Läuft bis ' + esc(until) + ' Uhr.</p>'
        : c.boost_today ? '<p class="tiny muted">Heute schon benutzt.</p>'
        : '<button type="button" class="btn wide" data-action="buy-boost"' + (bal < c.boost_price ? ' disabled' : '') + '>Starten für ' + L.money(c.boost_price) + ' Credits</button>') + '</section>';

    var left = c.loot.filter(function (i) { return !i.owned; });
    var odds = L.boxOdds(c.loot);
    var box = '<section class="gsec sx-sec"><h3>Box</h3><p class="tiny muted">Rahmen, Kartenfarbe oder Bierdeckel. Nie doppelt, nur mit Credits, nie mit Geld.</p>' +
      (left.length ? '<p class="tiny muted">Chancen jetzt: ' + ['g', 's', 'e'].filter(function (r) { return odds[r] > 0; }).map(function (r) { return RARITY[r] + ' ' + odds[r] + ' %'; }).join(', ') + '</p>' +
        '<button type="button" class="btn primary wide" data-action="open-box"' + (bal < c.box_price ? ' disabled' : '') + '>Box öffnen für ' + L.money(c.box_price) + ' Credits</button>'
        : '<p class="tiny muted">Du hast alle Stücke.</p>') + '</section>';

    function group(kind, title) {
      var all = c.loot.filter(function (i) { return i.kind === kind; });
      var have = all.filter(function (i) { return i.owned; }).length;
      return '<details class="fold"><summary>' + title + ' <span class="muted">' + have + ' von ' + all.length + '</span></summary><div class="loot-grid">' +
        all.map(function (i) {
          var on = c[kind] === i.id;
          return '<div class="loot-item' + (i.owned ? '' : ' locked') + (on ? ' on' : '') + '">' + lootArt(i) + '<b>' + esc(i.name) + '</b><small>' + RARITY[i.rarity] + '</small>' +
            (i.owned && kind !== 'deckel' ? '<button type="button" class="btn ghost" data-action="equip-skin" data-kind="' + kind + '" data-id="' + (on ? '' : esc(i.id)) + '">' + (on ? 'Ablegen' : 'Nutzen') + '</button>' : '') + '</div>';
        }).join('') + '</div></details>';
    }
    return boost + box + group('frame', 'Fotorahmen') + group('card', 'Kartenfarben') + group('deckel', 'Bierdeckel');
  }

  function seller(c) {
    if (!c || !c.loot) return '';
    return '<div class="seller"><div class="mz-slot" data-mz="wave"></div><p>' + esc(sellerLine(c)) + '</p></div>';
  }

  /* Ausgepacktes Stück groß zeigen, Antippen schließt. */
  function reveal(item) {
    var old = document.getElementById('loot-reveal');
    if (old) old.remove();
    var d = document.createElement('button');
    d.type = 'button';
    d.id = 'loot-reveal';
    d.className = 'reveal r-' + item.rarity;
    var kind = item.kind === 'frame' ? 'Fotorahmen' : item.kind === 'card' ? 'Kartenfarbe' : 'Bierdeckel';
    d.innerHTML = '<span class="rv-crate" aria-hidden="true"></span><span class="rv-item">' + lootArt(item) +
      '<b>' + esc(item.name) + '</b><small>' + kind + ', ' + RARITY[item.rarity] + '</small><em>Tippen zum Schließen</em></span>';
    d.addEventListener('click', function (e) { e.stopPropagation(); d.remove(); });
    document.body.appendChild(d);
    d.focus();
  }

  root.RoundsExtras = {
    moodCard: moodCard, bodySheet: bodySheet, readBody: readBody, saveBody: saveBody,
    boostActive: boostActive, boostMark: boostMark, skinClass: skinClass,
    shopExtra: shopExtra, seller: seller, reveal: reveal
  };
})(typeof window !== 'undefined' ? window : globalThis);
