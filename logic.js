/* Runde – reine Logik (Punkte, Limits, Datum, Formatierung).
   Läuft im Browser (window.RundeLogic) und in Node (Tests). Kein Netzwerk, kein DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./drinks.js'));
  } else {
    root.RundeLogic = factory(root.RoundsDrinks || []);
  }
})(typeof self !== 'undefined' ? self : this, function (Drinks) {
  'use strict';

  var POINT_DIVISOR = 5;
  var ALCOHOL_DENSITY = 0.789;
  var PARTY_DAY_CUTOFF_HOUR = 6;
  var DELETE_WINDOW_MIN = 60;

  var CATEGORIES = [
    { key: 'bier', label: 'Bier', refMl: 500, maxMl: 1500, sizes: [200, 330, 500, 1000], defaultSize: 500 },
    { key: 'radler', label: 'Radler', refMl: 2500, maxMl: 1500, sizes: [330, 500, 1000], defaultSize: 500 },
    { key: 'wein', label: 'Wein', refMl: 200, maxMl: 500, sizes: [100, 200, 250], defaultSize: 200 },
    { key: 'sekt', label: 'Sekt', refMl: 100, maxMl: 300, sizes: [100, 150], defaultSize: 100 },
    { key: 'spirituose', label: 'Spirituose', refMl: 91, maxMl: 100, sizes: [20, 40], defaultSize: 40 },
    { key: 'cocktail', label: 'Cocktail', refMl: 300, maxMl: 600, sizes: [200, 300, 400], defaultSize: 300 },
    { key: 'likoer', label: 'Likör', refMl: 91, maxMl: 100, sizes: [20, 40], defaultSize: 40 },
    { key: 'longdrink', label: 'Longdrink', refMl: 300, maxMl: 600, sizes: [200, 330, 400], defaultSize: 330 },
    { key: 'gluehwein', label: 'Glühwein', refMl: 200, maxMl: 500, sizes: [200, 300, 400], defaultSize: 200 },
    { key: 'cidre', label: 'Cidre & Seltzer', refMl: 330, maxMl: 1000, sizes: [330, 500], defaultSize: 330 },
    { key: 'craft', label: 'Craft & Bock', refMl: 250, maxMl: 1000, sizes: [330, 500], defaultSize: 330 },
    { key: 'bowle', label: 'Bowle', refMl: 200, maxMl: 500, sizes: [200, 300], defaultSize: 200 }
  ];

  /* Klassiker zuerst, danach die Bibliothek aus drinks.js. aka: weitere Suchwörter. */
  var PRESETS = [
    { key: 'pils', name: 'Pils', category: 'bier', abv: 4.9, aka: 'Pilsener, Pilsner' },
    { key: 'helles', name: 'Helles', category: 'bier', abv: 5.0 },
    { key: 'weizen', name: 'Weizen', category: 'bier', abv: 5.4, aka: 'Weißbier, Hefeweizen' },
    { key: 'alt', name: 'Alt', category: 'bier', abv: 4.8, ml: 200 },
    { key: 'koelsch', name: 'Kölsch', category: 'bier', abv: 4.8, ml: 200 },
    { key: 'radler', name: 'Radler', category: 'radler', abv: 2.5 },
    { key: 'alster', name: 'Alster', category: 'radler', abv: 2.5 },
    { key: 'weisswein', name: 'Weißwein', category: 'wein', abv: 11.5 },
    { key: 'rotwein', name: 'Rotwein', category: 'wein', abv: 13 },
    { key: 'sekt', name: 'Sekt', category: 'sekt', abv: 11 },
    { key: 'prosecco', name: 'Prosecco', category: 'sekt', abv: 11 },
    { key: 'vodka', name: 'Vodka', category: 'spirituose', abv: 40, aka: 'Wodka' },
    { key: 'jaeger', name: 'Jägermeister', category: 'spirituose', abv: 35 },
    { key: 'tequila', name: 'Tequila', category: 'spirituose', abv: 38 },
    { key: 'sambuca', name: 'Sambuca', category: 'spirituose', abv: 38 },
    { key: 'whiskey', name: 'Whiskey', category: 'spirituose', abv: 40 },
    { key: 'mexikaner', name: 'Mexikaner', category: 'spirituose', abv: 15 },
    { key: 'rum', name: 'Rum', category: 'spirituose', abv: 37.5 },
    { key: 'gin', name: 'Gin', category: 'spirituose', abv: 40 },
    { key: 'korn', name: 'Korn', category: 'spirituose', abv: 32 },
    { key: 'aperol', name: 'Aperol Spritz', category: 'cocktail', abv: 8 },
    { key: 'hugo', name: 'Hugo', category: 'cocktail', abv: 8 },
    { key: 'gintonic', name: 'Gin Tonic', category: 'cocktail', abv: 9 },
    { key: 'moscowmule', name: 'Moscow Mule', category: 'cocktail', abv: 10 },
    { key: 'mojito', name: 'Mojito', category: 'cocktail', abv: 11 },
    { key: 'caipi', name: 'Caipirinha', category: 'cocktail', abv: 15, ml: 200 },
    { key: 'cubalibre', name: 'Cuba Libre', category: 'cocktail', abv: 8, aka: 'Rum Cola, Bacardi Cola' },
    { key: 'longisland', name: 'Long Island Iced Tea', category: 'cocktail', abv: 18, ml: 200 },
    { key: 'pinacolada', name: 'Piña Colada', category: 'cocktail', abv: 12 },
    { key: 'sexonthebeach', name: 'Sex on the Beach', category: 'cocktail', abv: 10 },
    { key: 'baileys', name: 'Baileys', category: 'likoer', abv: 17 },
    { key: 'amaretto', name: 'Amaretto', category: 'likoer', abv: 21 },
    { key: 'eierlikoer', name: 'Eierlikör', category: 'likoer', abv: 20 },
    { key: 'limoncello', name: 'Limoncello', category: 'likoer', abv: 28 },
    { key: 'pfeffi', name: 'Pfefferminzlikör', category: 'likoer', abv: 21, aka: 'Pfeffi' },
    { key: 'vodkaenergy', name: 'Vodka Energy', category: 'longdrink', abv: 6 },
    { key: 'vodkalemon', name: 'Vodka Lemon', category: 'longdrink', abv: 6 },
    { key: 'whiskeycola', name: 'Whiskey Cola', category: 'longdrink', abv: 6, aka: 'Jacky Cola' },
    { key: 'ginlemon', name: 'Gin Lemon', category: 'longdrink', abv: 6 },
    { key: 'jaegerorange', name: 'Jäger Orange', category: 'longdrink', abv: 7 },
    { key: 'gluehwein', name: 'Glühwein', category: 'gluehwein', abv: 9 },
    { key: 'weissgluehwein', name: 'Weißer Glühwein', category: 'gluehwein', abv: 9 },
    { key: 'glueh_schuss', name: 'Glühwein mit Schuss', category: 'gluehwein', abv: 14 },
    { key: 'feuerzange', name: 'Feuerzangenbowle', category: 'gluehwein', abv: 12 },
    { key: 'cidre', name: 'Cidre', category: 'cidre', abv: 4.5 },
    { key: 'apfelwein', name: 'Apfelwein', category: 'cidre', abv: 6, aka: 'Äppler, Ebbelwoi, Most, Viez' },
    { key: 'hardseltzer', name: 'Hard Seltzer', category: 'cidre', abv: 5 },
    { key: 'bock', name: 'Bockbier', category: 'craft', abv: 7 },
    { key: 'doppelbock', name: 'Doppelbock', category: 'craft', abv: 8 },
    { key: 'ipa', name: 'IPA', category: 'craft', abv: 6.5 },
    { key: 'stout', name: 'Stout', category: 'craft', abv: 6 },
    { key: 'sangria', name: 'Sangria', category: 'bowle', abv: 7 },
    { key: 'erdbeerbowle', name: 'Erdbeerbowle', category: 'bowle', abv: 8 },
    { key: 'maibowle', name: 'Maibowle', category: 'bowle', abv: 10, aka: 'Waldmeisterbowle' }
  ].concat(Drinks);

  var COLORS = ['#f0b85a', '#e2735f', '#d9709a', '#7fb08a', '#6fa3d6', '#e58d45', '#5fb5ad', '#a9bf5a', '#cdb48a', '#a99ae0'];

  function categoryByKey(key) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].key === key) return CATEGORIES[i];
    }
    return null;
  }

  function presetByKey(key) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].key === key) return PRESETS[i];
    }
    return null;
  }

  function presetsOf(categoryKey) {
    return PRESETS.filter(function (p) { return p.category === categoryKey; });
  }

  /* Mengen-Knöpfe: die der Art, dazu die eigene Menge des Getränks. */
  function sizesOf(cat, preset) {
    var own = preset && preset.ml;
    if (!own || cat.sizes.indexOf(own) !== -1) return cat.sizes;
    return cat.sizes.concat(own).sort(function (a, b) { return a - b; });
  }

  /* ---------- Getränkesuche ---------- */
  /* Klein, ohne Akzente. ä und ae werden beide zu a (ebenso o und u), damit beide Schreibweisen treffen. */
  function foldText(s) {
    return String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f'’`´]/g, '')
      .replace(/ı/g, 'i').replace(/([aou])e/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /* Wenigste Tippfehler (falsch, fehlend, zu viel, vertauscht), um q in irgendeinen Anfang von w zu verwandeln. */
  function typoDistance(q, w) {
    var before = null, prev = [], i, j;
    for (j = 0; j <= w.length; j++) prev.push(j);
    for (i = 1; i <= q.length; i++) {
      var row = [i];
      for (j = 1; j <= w.length; j++) {
        var v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1));
        if (before && j > 1 && q[i - 1] === w[j - 2] && q[i - 2] === w[j - 1]) v = Math.min(v, before[j - 2] + 1);
        row.push(v);
      }
      before = prev; prev = row;
    }
    return Math.min.apply(null, prev);
  }
  function typosAllowed(len) { return len < 4 ? 0 : (len < 8 ? 1 : 2); }

  /* Kleiner ist besser: 0 genau, 0.5 Art, 1 Namensanfang, 2 Wortanfänge, 3 enthalten, 4 Anfang der Art, ab 5 unscharf. */
  function searchRank(q, tokens, name) {
    var qc = q.replace(/ /g, ''), nc = name.replace(/ /g, ''), words = name.split(' ');
    if (nc === qc) return 0;
    if (nc.indexOf(qc) === 0) return 1;
    if (tokens.every(function (t) { return words.some(function (w) { return w.indexOf(t) === 0; }); })) return 2;
    if (qc.length > 2 && nc.indexOf(qc) !== -1) return 3;
    var d = typoDistance(qc, nc);
    if (d <= typosAllowed(qc.length)) return 5 + d;
    var sum = 0;
    var ok = tokens.every(function (t) {
      var best = Math.min.apply(null, words.map(function (w) { return typoDistance(t, w); }));
      sum += best;
      return best <= typosAllowed(t.length);
    });
    return ok ? 5.5 + sum : Infinity;
  }

  var searchIndex = null;
  function searchDrinks(query, limit) {
    var q = foldText(query);
    if (!q) return [];
    if (!searchIndex) {
      searchIndex = PRESETS.map(function (p) {
        return { p: p, names: [p.name].concat(p.aka ? p.aka.split(',') : []).map(foldText), cat: foldText(categoryByKey(p.category).label) };
      });
    }
    var tokens = q.split(' ');
    var hits = [];
    searchIndex.forEach(function (e, i) {
      var r = Math.min.apply(null, e.names.map(function (n, k) { return searchRank(q, tokens, n) + (k ? 0.1 : 0); }));
      if (q === e.cat) r = Math.min(r, 0.5);
      else if (r > 4 && q.length > 2 && e.cat.indexOf(q) === 0) r = 4;
      if (r < Infinity) hits.push({ p: e.p, r: r, i: i });
    });
    hits.sort(function (a, b) { return a.r - b.r || a.i - b.i; });
    var clear = hits.filter(function (h) { return h.r < 5; });
    return (clear.length >= 8 ? clear : hits).slice(0, limit || 40).map(function (h) { return h.p; });
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function floor1(x) { return Math.floor(x * 10 + 1e-9) / 10; }

  /* Punkte = ABV / 5 pro Standardportion der Kategorie, anteilig nach Menge,
     auf 0,1 gerundet (halb auf). Reine Ganzzahl-Rechnung, damit das Ergebnis
     exakt dem SQL round(abv * ml / (5 * ref), 1) entspricht. */
  /* Bier zählt nach Glasgröße: 0,2 l = 0,5 | 0,3 und 0,33 l = 1 | 0,5 l = 2 | 1 l = 4 (bei 5 %).
     Dazwischen gerade Linien, darüber 4 Punkte je Liter. Ganzzahl-Rechnung wie in SQL (bier_tenths). */
  function bierTenths(abvT, ml) {
    var n, d;
    if (ml <= 200) { n = ml; d = 400; }
    else if (ml <= 300) { n = ml - 100; d = 200; }
    else if (ml <= 330) { n = 1; d = 1; }
    else if (ml <= 500) { n = ml - 160; d = 170; }
    else { n = ml; d = 250; }
    return Math.floor((2 * abvT * n + POINT_DIVISOR * d) / (10 * d));
  }

  function pointsRaw(abv, volumeMl, refMl, category) {
    var abvT = Math.round(abv * 10);
    if (category === 'bier') return bierTenths(abvT, volumeMl) / 10;
    var tenths = Math.floor((2 * abvT * volumeMl + POINT_DIVISOR * refMl) / (10 * refMl));
    return tenths / 10;
  }

  function alcoholGrams(abv, volumeMl) {
    var abvT = Math.round(abv * 10) / 10;
    return Math.round(volumeMl * abvT / 100 * ALCOHOL_DENSITY * 1000) / 1000;
  }

  /* Wie viele Punkte zählen wirklich? Beide Grenzen gelten: Punkte-Limit und Alkohol-Obergrenze.
     Ein Limit von null/undefined bedeutet: kein Limit. */
  function awardPoints(o) {
    var raw = o.pointsRaw;
    var remP = o.limitPoints == null ? Infinity : Math.max(0, o.limitPoints - o.usedPoints);
    var remG = o.limitGrams == null ? Infinity : Math.max(0, o.limitGrams - o.usedGrams);
    var byG = remG === Infinity ? Infinity : (o.alcoholG > 0 ? raw * remG / o.alcoholG : 0);
    var award = floor1(Math.min(raw, remP, byG));
    if (award < 0) award = 0;
    var capped = award < raw - 1e-9;
    var reason = null;
    if (capped) reason = byG <= remP ? 'alkohol' : 'punkte';
    return {
      points: award,
      capped: capped,
      reason: reason,
      remainingPoints: remP === Infinity ? null : Math.max(0, floor1(remP - award)),
      remainingGrams: remG === Infinity ? null : Math.max(0, Math.round((remG - o.alcoholG) * 10) / 10)
    };
  }

  /* Abend-Tag: bis 06:00 Uhr Ortszeit zählt noch zum Vortag. */
  function partyDay(date, cutoffHour) {
    var h = cutoffHour == null ? PARTY_DAY_CUTOFF_HOUR : cutoffHour;
    var d = new Date(date.getTime() - h * 3600 * 1000);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* Abend-Tag wie party_day auf dem Server: immer Berliner Zeit, egal wo das Handy steht. */
  function berlinDay(date) {
    var p = {};
    new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric' })
      .formatToParts(date).forEach(function (x) { p[x.type] = Number(x.value); });
    return new Date(Date.UTC(p.year, p.month - 1, p.day - (p.hour < PARTY_DAY_CUTOFF_HOUR ? 1 : 0))).toISOString().slice(0, 10);
  }

  /* Mein Weg: alles wird aus den eigenen Einträgen gezählt, nichts geschätzt. */
  var MARKS = [1, 3, 5, 10, 15, 25, 40, 60, 100, 150, 250, 400];
  function prevMonthKey(key) {
    var y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7)) - 1;
    if (m < 1) { y -= 1; m = 12; }
    return y + '-' + pad(m);
  }
  function wayStats(rows, today) {
    var days = {}, months = {}, spots = {}, first = null;
    (rows || []).forEach(function (d) {
      var day = d.party_day;
      if (!day) return;
      days[day] = 1;
      if (!first || day < first) first = day;
      var mk = String(day).slice(0, 7), m = months[mk] || (months[mk] = { days: {}, drinks: 0, points: 0 });
      m.days[day] = 1; m.drinks += 1; m.points += Number(d.points) || 0;
      if (d.lat != null && d.lng != null) spots[Math.round(d.lat * 100) + ',' + Math.round(d.lng * 100)] = 1;
    });
    var cur = String(today).slice(0, 7), prev = prevMonthKey(cur);
    function pickMonth(k) {
      var m = months[k];
      return { evenings: m ? Object.keys(m.days).length : 0, drinks: m ? m.drinks : 0, points: m ? round1(m.points) : 0 };
    }
    var evenings = Object.keys(days).length, next = null, last = 0;
    for (var i = 0; i < MARKS.length; i++) {
      if (MARKS[i] <= evenings) last = MARKS[i]; else { next = MARKS[i]; break; }
    }
    var dayNo = Number(String(today).slice(8, 10)) || 1, before = 0;
    if (months[cur]) Object.keys(months[cur].days).forEach(function (k) { if (k < today) before += 1; });
    return {
      evenings: evenings, places: Object.keys(spots).length, first: first,
      month: pickMonth(cur), prevMonth: pickMonth(prev),
      noDrinkDays: Math.max(0, dayNo - 1 - before),
      mark: { last: last, next: next, share: next ? (evenings - last) / (next - last) : 1 }
    };
  }

  /* goal: { kind: 'max' | 'min', n }, n: Abende in diesem Monat */
  function goalStatus(goal, n) {
    if (!goal || !(goal.n > 0)) return null;
    var left = goal.n - n, share = Math.min(1, n / goal.n);
    function abende(k) { return k + (k === 1 ? ' Abend' : ' Abende'); }
    if (goal.kind === 'min') return { share: share, done: left <= 0, text: left <= 0 ? 'Ziel erreicht' : 'Noch ' + abende(left) + ' bis zum Ziel' };
    return { share: share, done: n <= goal.n, text: n > goal.n ? 'Ziel überschritten' : (left === 0 ? 'Obergrenze erreicht' : 'Noch ' + abende(left) + ' bis zur Obergrenze') };
  }

  /* Glücksrad: Zeiger oben. Gibt den Winkel zurück, bei dem Feld pick unter dem Zeiger steht. jitter: -0.5 bis 0.5 */
  function wheelTarget(n, pick, from, turns, jitter) {
    var seg = 360 / n, base = 360 - (pick + 0.5 + (jitter || 0) * 0.7) * seg;
    var b = ((base % 360) + 360) % 360;
    return Math.ceil((from + 360 * turns - b) / 360) * 360 + b;
  }
  function wheelSlice(n, rot) {
    var seg = 360 / n, a = (360 - (((rot % 360) + 360) % 360)) % 360;
    return Math.min(n - 1, Math.floor(a / seg));
  }

  function periodStart(period, now) {
    if (period === 'heute') return partyDay(now);
    if (period === 'woche') return partyDay(new Date(now.getTime() - 6 * 24 * 3600 * 1000));
    if (period === 'monat') return partyDay(now).slice(0, 8) + '01';
    return null;
  }


  /* ---------- Muutze-Stimmung, Promille, Booster, Boxen ---------- */
  var MOODS = [
    { from: 0, tint: 0, name: 'Nüchtern', line: 'Noch ganz korallrot.' },
    { from: 1, tint: 0.2, name: 'Angestoßen', line: 'Die ersten Schlucke sind drin.' },
    { from: 30, tint: 0.45, name: 'Beschwipst', line: 'Er fängt an zu schaukeln.' },
    { from: 55, tint: 0.7, name: 'Betrunken', line: 'Geradeaus wird schwierig.' },
    { from: 80, tint: 1, name: 'Sternhagelblau', line: 'Wasser wäre jetzt eine Idee.' }
  ];
  /* Nach Gramm Alkohol, nicht nach Punkten: Booster und Streak ändern nichts. */
  function moodStage(grams) {
    var g = Number(grams) || 0, level = 0;
    for (var i = 1; i < MOODS.length; i++) if (g >= MOODS[i].from) level = i;
    return { level: level, tint: MOODS[level].tint, name: MOODS[level].name, line: MOODS[level].line };
  }

  /* Gesamtkörperwasser in Litern (Watson). sex: 'm' oder 'w'. */
  function bodyWater(body, sex) {
    var age = Number(body.age) || 25;
    return sex === 'w' ? -2.097 + 0.1069 * body.cm + 0.2466 * body.kg
      : 2.447 - 0.09516 * age + 0.1074 * body.cm + 0.3362 * body.kg;
  }

  function validBody(b) {
    return !!b && b.kg >= 35 && b.kg <= 250 && b.cm >= 130 && b.cm <= 230;
  }

  /* Spanne in Promille. Untere Grenze: 30 % kommen nicht an, Abbau 0,2 je Stunde.
     Obere Grenze: 10 % kommen nicht an, Abbau 0,1 je Stunde. Nur die letzten 24 Stunden. */
  function promille(drinks, body, nowMs) {
    if (!validBody(body)) return null;
    var list = (drinks || []).map(function (d) { return { g: Number(d.alcohol_g) || 0, at: Date.parse(d.created_at) }; })
      .filter(function (d) { return d.g > 0 && d.at <= nowMs + 300000 && d.at > nowMs - 86400000; })
      .sort(function (a, b) { return a.at - b.at; });
    if (!list.length) return null;
    function run(water, share, perHour) {
      var v = 0, last = list[0].at;
      list.forEach(function (d) {
        v = Math.max(0, v - perHour * (d.at - last) / 3600000);
        v += d.g * share * 0.8 / (1.055 * water);
        last = d.at;
      });
      return Math.max(0, v - perHour * Math.max(0, nowMs - last) / 3600000);
    }
    var big = bodyWater(body, body.sex === 'w' ? 'w' : 'm');
    var small = bodyWater(body, body.sex === 'm' ? 'm' : 'w');
    return { lo: Math.round(run(big, 0.7, 0.2) * 10) / 10, hi: Math.round(run(small, 0.9, 0.1) * 10) / 10 };
  }

  function boosted(raw) { return Math.round(raw * 15 + 1e-6) / 10; }

  /* Chance je Stufe in Prozent, nur über das, was noch fehlt (wie open_box in SQL). */
  function boxOdds(loot) {
    var weight = { g: 70, s: 25, e: 5 }, open = {}, sum = 0;
    (loot || []).forEach(function (i) { if (!i.owned) open[i.rarity] = true; });
    ['g', 's', 'e'].forEach(function (r) { if (open[r]) sum += weight[r]; });
    var out = {};
    ['g', 's', 'e'].forEach(function (r) { out[r] = open[r] ? Math.round(weight[r] / sum * 100) : 0; });
    return out;
  }

  /* ---------- Credits und Ränge (Preise kommen vom Server) ---------- */
  var RANKS = [
    { id: 'r1a', tier: 1, step: 1, name: 'Gast' }, { id: 'r1b', tier: 1, step: 2, name: 'Stammgast' }, { id: 'r1c', tier: 1, step: 3, name: 'Stammtisch' },
    { id: 'r2a', tier: 2, step: 1, name: 'Zapfer' }, { id: 'r2b', tier: 2, step: 2, name: 'Schankmeister' }, { id: 'r2c', tier: 2, step: 3, name: 'Kellermeister' },
    { id: 'r3a', tier: 3, step: 1, name: 'Wirt' }, { id: 'r3b', tier: 3, step: 2, name: 'Oberwirt' }, { id: 'r3c', tier: 3, step: 3, name: 'Hauptwirt' },
    { id: 'r4a', tier: 4, step: 1, name: 'Zunftmeister' }, { id: 'r4b', tier: 4, step: 2, name: 'Ehrenwirt' }, { id: 'r4c', tier: 4, step: 3, name: 'Legende' }
  ];
  var TIER_NAMES = ['Winkel', 'Winkel mit Balken', 'Sterne', 'Gold mit Kranz'];
  var TIER_ROMAN = ['I', 'II', 'III', 'IV'];

  function rankInfo(id) {
    for (var i = 0; i < RANKS.length; i++) if (RANKS[i].id === id) return RANKS[i];
    return null;
  }

  function nextRank(owned) {
    var have = {};
    (owned || []).forEach(function (x) { have[x] = true; });
    for (var i = 0; i < RANKS.length; i++) if (!have[RANKS[i].id]) return RANKS[i];
    return null;
  }

  function money(n) {
    var v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function creditLabel(a) {
    var ref = String(a.ref || '');
    if (a.kind === 'monat_sieg') {
      var mi = parseInt(ref.slice(5, 7), 10) - 1;
      return 'Monatswertung ' + (MONTH_NAMES[mi] || '') + ' ' + ref.slice(0, 4);
    }
    var day = ref.slice(8, 10) + '.' + ref.slice(5, 7) + '.';
    return (a.kind === 'abend_sieg' ? 'Abendsieg ' : 'Punkte am Abend ') + day;
  }

  function fmt(n) {
    var v = Math.round(Number(n) * 10) / 10;
    if (!isFinite(v)) v = 0;
    return String(v).replace('.', ',');
  }

  /* Maßgeblich ist die angezeigte, gerundete Zahl: 0,96 steht als 1 da. */
  function pointWord(n) { return fmt(n) === '1' ? 'Punkt' : 'Punkte'; }
  function points(n) { return fmt(n) + ' ' + pointWord(n); }

  function describeSize(ml) {
    if (ml < 100) return fmt(ml / 10) + ' cl';
    return String(Math.round(ml / 10) / 100).replace('.', ',') + ' l';
  }

  function drinkLabel(d) {
    return d.name + ' ' + describeSize(d.volume_ml);
  }

  function timeAgo(iso, now) {
    var t = new Date(iso).getTime();
    var diff = Math.max(0, (now.getTime() - t) / 1000);
    if (diff < 90) return 'gerade eben';
    if (diff < 3600) return 'vor ' + Math.round(diff / 60) + ' Min.';
    if (diff < 86400) return 'vor ' + Math.round(diff / 3600) + ' Std.';
    if (diff < 172800) return 'gestern';
    var d = new Date(t);
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.';
  }

  function rankRows(rows) {
    var list = rows.map(function (r) {
      return { user_id: r.user_id, display_name: r.display_name, points: Number(r.points) || 0, drinks: Number(r.drinks) || 0 };
    });
    list.sort(function (a, b) {
      return (b.points - a.points) || (b.drinks - a.drinks) || a.display_name.localeCompare(b.display_name, 'de');
    });
    list.forEach(function (r) {
      var better = 0;
      list.forEach(function (o) { if (o.points > r.points + 1e-9) better++; });
      r.rank = better + 1;
    });
    return list;
  }

  function flagThreshold(memberCount) {
    return Math.max(1, Math.min(2, memberCount - 1));
  }

  function isDisputed(flagCount, memberCount) {
    return flagCount >= flagThreshold(memberCount);
  }

  function undisputed(drinks, memberCount) {
    return (drinks || []).filter(function (d) { return !isDisputed((d.drink_flags || []).length, memberCount || 1); });
  }

  function usageToday(drinks, userId, day) {
    var points = 0, grams = 0, count = 0;
    (drinks || []).forEach(function (d) {
      if (d.user_id === userId && d.party_day === day) {
        points += Number(d.points) || 0;
        grams += Number(d.alcohol_g) || 0;
        count++;
      }
    });
    return { points: round1(points), grams: round1(grams), count: count };
  }

  function validateDrink(d) {
    var name = String(d.name || '').trim();
    if (name.length < 1 || name.length > 40) return 'Name: 1 bis 40 Zeichen.';
    if (!categoryByKey(d.category)) return 'Kategorie wählen.';
    var abv = Number(d.abv);
    if (!isFinite(abv) || abv < 0.5 || abv > 96) return 'Alkoholgehalt: 0,5 bis 96 %.';
    if (Math.abs(abv * 10 - Math.round(abv * 10)) > 1e-9) return 'Alkoholgehalt: höchstens eine Nachkommastelle.';
    var ml = Number(d.volumeMl);
    if (!isFinite(ml) || ml < 10 || ml > 2000 || Math.round(ml) !== ml) return 'Menge: 10 bis 2000 ml.';
    var tooBig = volumeTooBigMessage(d.category, ml);
    if (tooBig) return tooBig;
    return null;
  }


  /* ---------- Song-Ausschnitt (Apple iTunes Vorschau, 30 s, ohne Anmeldung) ---------- */
  var SONG_CLIP_S = 10;
  var SONG_LEN_MIN = 10;
  var SONG_LEN_MAX = 30;
  var SONG_TOTAL = 30;
  var SONG_AUDIO_RE = /^https:\/\/(audio-ssl\.itunes\.apple\.com|audio\.itunes\.apple\.com|[a-z0-9-]+\.mzstatic\.com)\/[^\s<>"']+$/;
  var SONG_ART_RE = /^https:\/\/[a-z0-9-]+\.mzstatic\.com\/[^\s<>"']+$/;

  function isSongUrl(u) { return typeof u === 'string' && u.length <= 300 && SONG_AUDIO_RE.test(u); }
  function isSongArt(u) { return typeof u === 'string' && u.length <= 300 && SONG_ART_RE.test(u); }

  function clampSongLen(v) {
    if (v === null || v === undefined || v === '') return SONG_CLIP_S;
    var n = Math.round(Number(v));
    if (!isFinite(n)) return SONG_CLIP_S;
    return n < SONG_LEN_MIN ? SONG_LEN_MIN : (n > SONG_LEN_MAX ? SONG_LEN_MAX : n);
  }

  function clampSongStart(v, len) {
    var max = SONG_TOTAL - clampSongLen(len);
    var n = Math.round(Number(v));
    if (!isFinite(n) || n < 0) return 0;
    return n > max ? max : n;
  }

  function songClip(start, len) {
    var l = clampSongLen(len);
    var s = clampSongStart(start, l);
    return { start: s, len: l, end: s + l };
  }

  function itunesSearchUrl(term) {
    return 'https://itunes.apple.com/search?media=music&entity=song&limit=12&country=DE&term=' + encodeURIComponent(String(term || '').trim().slice(0, 80));
  }

  function parseItunes(json) {
    var out = [];
    var list = json && Array.isArray(json.results) ? json.results : [];
    list.forEach(function (r) {
      if (!r || !isSongUrl(r.previewUrl)) return;
      var title = String(r.trackName || '').trim().slice(0, 80);
      if (!title) return;
      var art = isSongArt(r.artworkUrl100) ? r.artworkUrl100 : null;
      out.push({ title: title, artist: String(r.artistName || '').trim().slice(0, 80), url: r.previewUrl, art: art });
    });
    return out;
  }

  function songFromDrink(d) {
    if (!d || !isSongUrl(d.song_url) || !d.song_title) return null;
    return {
      title: String(d.song_title), artist: d.song_artist ? String(d.song_artist) : '',
      url: d.song_url, art: isSongArt(d.song_art) ? d.song_art : null,
      start: songClip(d.song_start, d.song_len).start, len: songClip(d.song_start, d.song_len).len
    };
  }

  function songArg(song) {
    if (!song || !isSongUrl(song.url) || !song.title) return null;
    return {
      title: String(song.title).slice(0, 80), artist: String(song.artist || '').slice(0, 80),
      url: song.url, art: isSongArt(song.art) ? song.art : null,
      start: songClip(song.start, song.len).start, len: songClip(song.start, song.len).len
    };
  }

  function songLabel(song) {
    if (!song) return '';
    return song.artist ? song.title + ' · ' + song.artist : song.title;
  }

  function songTime(sec) {
    var n = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(n / 60) + ':' + (n % 60 < 10 ? '0' : '') + (n % 60);
  }

  function maxVolumeMl(cat) {
    var c = categoryByKey(cat);
    return c && c.maxMl ? c.maxMl : 2000;
  }

  function volumeTooBigMessage(cat, ml) {
    var c = categoryByKey(cat);
    if (!c || !isFinite(Number(ml)) || Number(ml) <= maxVolumeMl(cat)) return null;
    if (cat === 'spirituose') return 'Spirituose: höchstens 10 cl. Mischgetränke wie Vodka-Sprite oder Gin Tonic bitte als Cocktail eintragen.';
    return c.label + ': höchstens ' + maxVolumeMl(cat) + ' ml pro Eintrag.';
  }

  function normalizeInviteCode(s) {
    return String(s || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function colorFor(id) {
    var h = 0, s = String(id || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return COLORS[h % COLORS.length];
  }

  function initial(name) {
    var s = String(name || '?').trim();
    return s ? s.charAt(0).toUpperCase() : '?';
  }

  function canDelete(drink, userId, now) {
    if (drink.user_id !== userId) return false;
    return (now.getTime() - new Date(drink.created_at).getTime()) < DELETE_WINDOW_MIN * 60 * 1000;
  }

  function canEdit(drink, userId, now) {
    return drink.user_id === userId && drink.party_day === berlinDay(now);
  }

  function sameDrink(a, b) {
    return a.category === b.category && String(a.name).trim() === String(b.name).trim() &&
      Math.round(Number(a.abv) * 10) === Math.round(Number(b.abv) * 10) && Number(a.sizeMl) === Number(b.sizeMl);
  }

  /* Beim zweiten Senden derselben Werte nennt der Server keinen Grund für gekürzte Punkte. */
  function editedText(res) {
    var why = { alkohol: 'Alkohol-Obergrenze', punkte: 'Punkte-Limit' }[res.reason] || 'Limit';
    return 'Geändert. Zählt jetzt ' + points(res.points) + (res.capped ? ' (' + why + ' erreicht).' : '.');
  }

  /* Vorschau beim Ändern: gerechnet wie auf dem Server, ohne den Eintrag selbst und zu seiner Uhrzeit. */
  function editBase(drinks, drink, usage) {
    var at = new Date(drink.created_at).getTime();
    return {
      lastMs: lastDrinkMs((drinks || []).filter(function (d) { return d.id !== drink.id && new Date(d.created_at).getTime() <= at; }), [], drink.user_id),
      nowMs: at,
      usage: { points: Math.max(0, usage.points - (Number(drink.points) || 0)), grams: Math.max(0, usage.grams - (Number(drink.alcohol_g) || 0)) }
    };
  }

  /* Drinks mit Standort nach ca. 11 m Raster bündeln (z. B. alle Getränke an einem Tisch). */
  function clusterDrinks(drinks) {
    var map = {};
    var order = [];
    drinks.forEach(function (d) {
      if (d.lat == null || d.lng == null) return;
      var key = Number(d.lat).toFixed(4) + ',' + Number(d.lng).toFixed(4);
      if (!map[key]) {
        map[key] = { key: key, lat: Number(d.lat), lng: Number(d.lng), drinks: [] };
        order.push(key);
      }
      map[key].drinks.push(d);
    });
    return order.map(function (k) { return map[k]; });
  }

  /* Schnell-Log: die zuletzt getrunkenen Getränke (Name, Art, Prozent, Menge), neueste zuerst, ohne Doppelte. */
  var RECENT_MAX = 8;
  var RECENT_SHOWN = 4;

  function recentKey(d) {
    return [d.category, String(d.name || '').trim().toLowerCase(), Math.round(Number(d.abv) * 10), Number(d.volume_ml)].join('|');
  }

  function rememberDrink(list, drink) {
    var entry = { name: String(drink.name || '').trim(), category: drink.category, abv: Number(drink.abv), volume_ml: Number(drink.volume_ml) };
    var key = recentKey(entry);
    var out = [entry];
    (list || []).forEach(function (d) {
      if (out.length < RECENT_MAX && recentKey(d) !== key) out.push(d);
    });
    return out;
  }

  function sanitizeRecent(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (d) {
      return d && !validateDrink({ name: d.name, category: d.category, abv: d.abv, volumeMl: d.volume_ml });
    }).slice(0, RECENT_MAX).map(function (d) {
      return { name: String(d.name).trim(), category: d.category, abv: Number(d.abv), volume_ml: Number(d.volume_ml) };
    });
  }

  /* Wandelt einen Eintrag in Felder des Log-Fensters um. Passt er genau auf eine Voreinstellung
     und eine Standardgröße, bleibt es Standard, sonst wird "Eigenes" befüllt. */
  function logFromRecent(entry) {
    var cat = entry ? categoryByKey(entry.category) : null;
    if (!cat) return null;
    var abvT = Math.round(Number(entry.abv) * 10);
    var preset = null;
    presetsOf(cat.key).forEach(function (p) {
      if (!preset && p.name.toLowerCase() === String(entry.name).toLowerCase() && Math.round(p.abv * 10) === abvT) preset = p;
    });
    var standard = !!preset && sizesOf(cat, preset).indexOf(Number(entry.volume_ml)) !== -1;
    return {
      category: cat.key, custom: !standard, presetKey: standard ? preset.key : null,
      name: standard ? preset.name : String(entry.name), abv: standard ? preset.abv : Number(entry.abv), sizeMl: Number(entry.volume_ml)
    };
  }

  /* Beschriftung eines Abends im Verlauf: Heute, Gestern oder Wochentag mit Datum. */
  function dayLabel(day, today) {
    if (day === today) return 'Heute';
    if (day === dayShift(today, -1)) return 'Gestern';
    var p = String(day).split('-');
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return WEEKDAY_NAMES[d.getUTCDay()] + ', ' + pad(Number(p[2])) + '.' + pad(Number(p[1])) + '.';
  }

  function dayLabelShort(day, today) {
    var l = dayLabel(day, today);
    if (l === 'Heute' || l === 'Gestern') return l;
    return l.replace(/^(\w{2})\w*,\s*/, '$1 ');
  }

  function clock(iso) {
    var d = new Date(iso);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* Abend-Galerie: nur Getränke mit Foto, angezweifelte fehlen. */
  function galleryVisible(drinks, memberCount) {
    return undisputed(drinks, memberCount).filter(function (d) { return d.photo_path; });
  }

  function galleryDays(drinks, memberCount) {
    var counts = {};
    galleryVisible(drinks, memberCount).forEach(function (d) { counts[d.party_day] = (counts[d.party_day] || 0) + 1; });
    return Object.keys(counts).sort().reverse().map(function (day) { return { day: day, count: counts[day] }; });
  }

  function galleryPick(days, selected) {
    for (var i = 0; i < days.length; i++) { if (days[i].day === selected) return selected; }
    return days.length ? days[0].day : null;
  }

  function galleryItems(drinks, day, memberCount) {
    return galleryVisible(drinks, memberCount)
      .filter(function (d) { return d.party_day === day; })
      .sort(function (a, b) { return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0; });
  }

  function validGroupName(s) {
    var n = String(s == null ? '' : s).trim();
    return n.length >= 2 && n.length <= 40 ? n : null;
  }

  /* Eigener Platz aus bereits sortierten Zeilen (rankRows). */
  function favoriteDrink(drinks) {
    var cats = {};
    (drinks || []).forEach(function (d) {
      var c = d && d.category;
      if (!c) return;
      var o = cats[c] || (cats[c] = { key: c, n: 0, pts: 0, names: {} });
      o.n++;
      o.pts += Number(d.points) || 0;
      var nm = String(d.name || '').trim();
      if (nm) o.names[nm] = (o.names[nm] || 0) + 1;
    });
    var best = null;
    Object.keys(cats).sort().forEach(function (k) {
      var o = cats[k];
      if (!best || o.n > best.n || (o.n === best.n && o.pts > best.pts)) best = o;
    });
    if (!best) return null;
    var name = '', top = 0;
    Object.keys(best.names).sort().forEach(function (n) { if (best.names[n] > top) { top = best.names[n]; name = n; } });
    return { category: best.key, name: name, count: best.n };
  }

  function myRank(rows, uid) {
    for (var i = 0; i < (rows || []).length; i++) {
      if (rows[i].user_id === uid) return { rank: rows[i].rank, total: rows.length, points: rows[i].points };
    }
    return null;
  }

  function isNetworkError(e) {
    if (!e) return false;
    // Anmeldedienst kurz gestört (5xx): die Sitzung gilt weiter.
    if (e.name === 'AuthRetryableFetchError') return true;
    var m = String(e.message || e);
    if (/failed to fetch|networkerror|load failed|network request failed|network connection|could not connect|fetch failed|timed? ?out|offline/i.test(m)) return true;
    return typeof navigator !== 'undefined' && navigator.onLine === false && !e.code;
  }

  /* Der Server selbst ist gestört (5xx), egal welcher Teil von Supabase antwortet.
     Der Foto-Speicher meldet das auch als HTTP 400 mit statusCode '503'. Genau drei Ziffern: '42501' wäre ein Datenbank-Code. */
  function storeFault(e) { return /^5\d\d$/.test(String(e.statusCode)); }
  function serverFault(e) { return !!e && (e.server === true || Number(e.status) >= 500 || storeFault(e)); }

  /* Kein Netz oder Server gestört: Eintrag behalten und später nochmal senden. */
  function canWait(e) { return isNetworkError(e) || serverFault(e); }

  /* Kam eine Antwort? Nur für die Texte, das Verhalten richtet sich nach isNetworkError. */
  function serverAnswered(e) {
    if (!e) return false;
    if (serverFault(e) || Number(e.status) >= 400) return true;
    return !isNetworkError(e) || /^(PGRST\d+|[0-9A-Z]{5})$/.test(String(e.code || ''));
  }

  /* Bei Datenabfragen steht der Status nur in der Antwort, nicht im Fehler. */
  function answerError(r) {
    return r.status >= 500 ? Object.assign(new Error('HTTP ' + r.status), r.error, { server: true, status: r.status }) : r.error;
  }

  function serverDown(s) {
    return !!s.server && !(typeof navigator !== 'undefined' && navigator.onLine === false);
  }

  function offlineError(s) { return Object.assign(new Error('offline'), { server: serverDown(s) }); }

  function netText(s, text, serverText) {
    return serverDown(s) ? serverText || 'Server gerade nicht erreichbar.' : text;
  }

  /* ---------- Letzter Stand für ohne Netz ---------- */
  function pickKeys(o, keys) {
    var out = {};
    keys.forEach(function (k) { if (o[k] !== undefined) out[k] = o[k]; });
    return out;
  }
  function personName(x) { return { display_name: String((x.profiles && x.profiles.display_name) || '?') }; }
  function asList(x) { return Array.isArray(x) ? x : []; }

  /* Nur was Rangliste und Verlauf zeigen. Orte, Songs und alles Unbekannte bleiben draußen. Prüft zugleich gelesene Daten. */
  function packStand(s) {
    if (!s || !(Number(s.at) > 0)) return null;
    var boards = {};
    Object.keys(s.boards || {}).forEach(function (p) {
      var b = s.boards[p];
      if (!b || !Array.isArray(b.rows) || !(Number(b.at) > 0)) return;
      boards[p] = {
        from: b.from || null, at: Number(b.at),
        rows: b.rows.filter(function (r) { return r && r.user_id && typeof r.display_name === 'string'; })
          .map(function (r) { return pickKeys(r, ['user_id', 'display_name', 'points', 'drinks']); })
      };
    });
    return {
      at: Number(s.at),
      drinks: asList(s.drinks).filter(function (d) { return d && d.user_id && d.party_day && d.created_at; }).map(function (d) {
        var o = pickKeys(d, ['id', 'user_id', 'category', 'name', 'abv', 'volume_ml', 'alcohol_g', 'points', 'points_raw', 'party_day', 'photo_path', 'created_at', 'streak_x', 'boost_p', 'edited_at']);
        o.profiles = personName(d);
        o.drink_flags = asList(d.drink_flags).filter(Boolean).map(function (f) { return { user_id: f.user_id }; });
        return o;
      }),
      members: asList(s.members).filter(function (m) { return m && m.user_id; }).map(function (m) {
        return { user_id: m.user_id, role: m.role, profiles: personName(m) };
      }),
      boards: boards,
      today: s.today && s.today.day ? { day: s.today.day, points: Number(s.today.points) || 0, grams: Number(s.today.grams) || 0, count: Number(s.today.count) || 0 } : null,
      days: asList(s.days).filter(function (x) { return x && x.day && x.n > 0; }).map(function (x) { return { day: x.day, n: x.n }; })
    };
  }

  function parseStand(raw) {
    try { return packStand(JSON.parse(raw)); } catch (e) { return null; }
  }

  /* Eine Rangliste gilt nur, solange ihr Zeitraum noch derselbe ist: „Heute“ von gestern zählt nicht. */
  function standBoard(boards, period, now) {
    var b = boards && boards[period];
    return b && b.from === periodStart(period, now) ? b : null;
  }

  function standLabel(at, now) {
    var d = new Date(at);
    var sameDay = d.toDateString() === now.toDateString();
    return 'Stand: ' + (sameDay ? '' : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '., ') + clock(at) + ' Uhr';
  }

  /* Getränke eines älteren Abends, aber nur wenn der Abend vollständig vorliegt. */
  function standDay(drinks, day, n) {
    var rows = (drinks || []).filter(function (d) { return d.party_day === day; });
    return rows.length && rows.length >= n ? rows : null;
  }

  function pendingGrams(pending, uid, day) {
    return (pending || []).reduce(function (g, i) {
      return i.userId === uid && i.partyDay === day && !i.failed ? g + alcoholGrams(i.drink.abv, i.drink.volume_ml) : g;
    }, 0);
  }

  /* Wartende, die schon auf dem Server stehen, weil nur die Antwort verloren ging. */
  function sentPending(pending, rows) {
    var paths = {};
    (rows || []).forEach(function (d) { if (d.photo_path) paths[d.photo_path] = true; });
    return (pending || []).filter(function (i) { return !!paths[i.path]; });
  }

  function haversineKm(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  var BADGE_DEFS = [
    { key: 'erster', label: 'Erster Schluck', desc: 'Das erste Getränk eintragen.', target: 1 },
    { key: 'zehner', label: 'Zehnerpack', desc: '10 Getränke insgesamt.', target: 10 },
    { key: 'hundert', label: 'Hundert', desc: '100 Punkte insgesamt.', target: 100 },
    { key: 'allrounder', label: 'Allrounder', desc: '4 verschiedene Getränkearten.', target: 4 },
    { key: 'serie', label: 'Dranbleiber', desc: '3 Abende hintereinander dabei.', target: 3 },
    { key: 'nachteule', label: 'Nachteule', desc: 'Ein Getränk zwischen 2 und 5 Uhr nachts.', target: 1 },
    { key: 'weltenbummler', label: 'Weltenbummler', desc: 'Getränke an Orten mindestens 5 km auseinander.', target: 5, unit: 'km' },
    { key: 'sieger', label: 'Abendsieger', desc: 'Einen Abend mit den meisten Punkten der Gruppe gewinnen.', target: 1 }
  ];

  function computeBadges(drinks, uid, memberCount, now) {
    var today = partyDay(now || new Date());
    var valid = undisputed(drinks, memberCount);
    var mine = valid.filter(function (d) { return d.user_id === uid; });
    var points = 0, cats = {}, days = {}, owl = false, spots = [];
    mine.forEach(function (d) {
      points += Number(d.points) || 0;
      cats[d.category] = true;
      days[d.party_day] = true;
      if (d.created_at) {
        var h = new Date(d.created_at).getHours();
        if (h >= 2 && h < 5) owl = true;
      }
      if (d.lat != null && d.lng != null && isFinite(d.lat) && isFinite(d.lng) && spots.length < 300) spots.push({ lat: Number(d.lat), lng: Number(d.lng) });
    });
    var dayList = Object.keys(days).sort();
    var best = 0, run = 0;
    for (var i = 0; i < dayList.length; i++) {
      run = (i > 0 && dayShift(dayList[i - 1], 1) === dayList[i]) ? run + 1 : 1;
      if (run > best) best = run;
    }
    var far = 0;
    for (var a = 0; a < spots.length; a++) {
      for (var b = a + 1; b < spots.length; b++) {
        var km = haversineKm(spots[a], spots[b]);
        if (km > far) far = km;
      }
    }
    var perDay = {};
    valid.forEach(function (d) {
      if (d.party_day >= today) return;
      var o = perDay[d.party_day] || (perDay[d.party_day] = {});
      o[d.user_id] = (o[d.user_id] || 0) + (Number(d.points) || 0);
    });
    var wins = 0;
    Object.keys(perDay).forEach(function (day) {
      var users = Object.keys(perDay[day]);
      if (users.length < 2) return;
      var top = 0;
      users.forEach(function (u) { if (perDay[day][u] > top) top = perDay[day][u]; });
      if (top > 0 && perDay[day][uid] === top) wins++;
    });
    var values = {
      erster: mine.length ? 1 : 0, zehner: mine.length, hundert: round1(points), allrounder: Object.keys(cats).length,
      serie: best, nachteule: owl ? 1 : 0, weltenbummler: round1(far), sieger: wins
    };
    return BADGE_DEFS.map(function (def) {
      var v = values[def.key];
      return { key: def.key, label: def.label, desc: def.desc, unit: def.unit || '', target: def.target, value: Math.min(v, def.target), earned: v >= def.target };
    });
  }

  function isIos(env) {
    if (!env) return false;
    return /iPhone|iPad|iPod/i.test(String(env.ua || '')) || (env.platform === 'MacIntel' && Number(env.touchPoints) > 1);
  }

  function installMode(env) {
    if (!env || env.standalone) return 'none';
    if (env.hasPrompt) return 'prompt';
    return isIos(env) ? 'ios' : 'none';
  }

  function heimwegLevel(grams, limitG) {
    var g = Number(grams) || 0;
    var lim = limitG == null || limitG === '' ? null : Number(limitG);
    var base = lim && lim > 0 ? Math.min(80, lim * 0.7) : 80;
    if (g >= base * 1.75) return 2;
    if (g >= base) return 1;
    return 0;
  }

  var COMMON_PW = ['12345678', '123456789', '1234567890', '87654321', '12341234', '11111111', '00000000', 'password', 'passwort',
    'password1', 'passwort1', 'qwertyui', 'qwertzui', 'qwerty123', 'qwertz123', 'abcd1234', 'abc12345', 'test1234', 'iloveyou',
    'letmein1', 'admin123', 'welcome1', 'runde123', 'sommer123'];

  function weakPassword(pw, email, name) {
    var p = String(pw == null ? '' : pw).toLowerCase();
    if (!p) return false;
    if (COMMON_PW.indexOf(p) >= 0) return true;
    if (/^(.)\1+$/.test(p)) return true;
    if (/^\d+$/.test(p)) return true;
    var local = String(email || '').split('@')[0].toLowerCase();
    if (local.length >= 4 && p.indexOf(local) >= 0) return true;
    var n = String(name || '').toLowerCase().trim();
    if (n.length >= 4 && p.indexOf(n) >= 0) return true;
    return false;
  }

  /* Zähler: Kippe und Snus je 0,1 Punkt, Kotzen ohne Punkte. Höchstens 2 Punkte pro Abend aus Zählern. */
  var COUNTER_KINDS = [
    { key: 'kippe', label: 'Zigarette', points: 0.1, photo: true },
    { key: 'snus', label: 'Snus', points: 0.1, photo: true },
    { key: 'kotz', label: 'Kotzen', points: 0, photo: false }
  ];
  var COUNTER_DAY_CAP = 2;

  function counterDef(key) {
    for (var i = 0; i < COUNTER_KINDS.length; i++) if (COUNTER_KINDS[i].key === key) return COUNTER_KINDS[i];
    return null;
  }

  function countersSummary(rows, day) {
    var today = { kippe: 0, snus: 0, kotz: 0 }, total = { kippe: 0, snus: 0, kotz: 0 }, pts = 0;
    (rows || []).forEach(function (r) {
      if (!r || !Object.prototype.hasOwnProperty.call(total, r.kind)) return;
      total[r.kind]++;
      if (r.party_day === day) { today[r.kind]++; pts += Number(r.points) || 0; }
    });
    return { today: today, total: total, pointsToday: round1(pts) };
  }


  /* Streak-Bonus (nur wenn der Admin ihn einschaltet): Je kürzer der Abstand zum vorigen Getränk,
     desto größer der Aufschlag auf die Punkte des Getränks. Bis 20 Min. x1,3 | bis 45 Min. x1,2 |
     bis 90 Min. x1,1 | darüber x1,0. Der Aufschlag wächst mit den Punkten: schnelle Spirituosen bringen
     mehr Bonus als Bier. Getränke unter 1 Punkt lösen keinen Bonus aus und bekommen keinen.
     Ganzzahl-Rechnung wie in SQL (streak_tenths). */
  var STREAK_MIN_POINTS = 1;
  var STREAK_WINDOW_S = 5400;

  function streakTenths(gapSeconds) {
    if (gapSeconds == null) return 10;
    var s = Number(gapSeconds);
    if (!isFinite(s)) return 10;
    if (s <= 1200) return 13;
    if (s <= 2700) return 12;
    if (s <= 5400) return 11;
    return 10;
  }

  function streakApply(raw, mt) {
    return Math.floor((Math.round(raw * 10) * mt + 5) / 10) / 10;
  }

  /* Zeitpunkt (ms) des letzten eigenen Getränks, das als Vorgänger zählt (mindestens 1 Punkt). */
  function lastDrinkMs(drinks, pending, uid) {
    var best = null;
    (drinks || []).forEach(function (d) {
      if (!d || d.user_id !== uid || !(Number(d.points_raw) >= STREAK_MIN_POINTS)) return;
      var t = new Date(d.created_at).getTime();
      if (isFinite(t) && (best === null || t > best)) best = t;
    });
    (pending || []).forEach(function (p) {
      if (!p || !p.drink || !p.takenAt) return;
      var cat = categoryByKey(p.drink.category);
      if (!cat) return;
      if (pointsRaw(Number(p.drink.abv), Number(p.drink.volume_ml), cat.refMl, cat.key) < STREAK_MIN_POINTS) return;
      var t = new Date(p.takenAt).getTime();
      if (isFinite(t) && (best === null || t > best)) best = t;
    });
    return best;
  }

  /* Vorschau: welcher Faktor würde jetzt gelten? o = { on, lastMs, nowMs, rawPoints } */
  function streakPreview(o) {
    var none = { x: 1, mt: 10, gapMin: null };
    if (!o || !o.on || o.lastMs == null || !(o.rawPoints >= STREAK_MIN_POINTS)) return none;
    var gap = (o.nowMs - o.lastMs) / 1000;
    if (!isFinite(gap) || gap < 0 || gap > STREAK_WINDOW_S) return none;
    var mt = streakTenths(gap);
    return { x: mt / 10, mt: mt, gapMin: Math.max(1, Math.round(gap / 60)) };
  }

  /* ---------- Monatsrückblick ---------- */
  var MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var WRAPPED_DAYS_AFTER = 7;

  function monthWindow(now) {
    var y = now.getFullYear(), m = now.getMonth();
    var ny = m === 11 ? y + 1 : y, nm = m === 11 ? 0 : m + 1;
    return { year: y, monthIndex: m, label: MONTH_NAMES[m], from: y + '-' + pad(m + 1) + '-01', to: ny + '-' + pad(nm + 1) + '-01' };
  }

  /* Der Rückblick gibt es nur am letzten Tag des Monats und in den 7 Tagen danach. */
  function wrappedWindow(now) {
    var d = now.getDate();
    var last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    var w;
    if (d === last) {
      w = monthWindow(now);
      var nxt = new Date(now.getFullYear(), now.getMonth() + 1, WRAPPED_DAYS_AFTER);
      w.untilLabel = WRAPPED_DAYS_AFTER + '. ' + MONTH_NAMES[nxt.getMonth()];
      return w;
    }
    if (d <= WRAPPED_DAYS_AFTER) {
      w = monthWindow(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      w.untilLabel = WRAPPED_DAYS_AFTER + '. ' + MONTH_NAMES[now.getMonth()];
      return w;
    }
    return null;
  }

  function recapKey(s, w) { return [s.uid, s.group.id, w.from].join('|'); }

  /* Gibt es Einträge im Monat des Rückblicks? Nur true, wenn das bekannt ist. */
  function recapKnown(s, w) {
    var inside = function (day) { return day >= w.from && day < w.to; };
    var rows = (s.drinks || []).filter(function (d) { return inside(d.party_day); });
    var asked = s.recap && s.recap[recapKey(s, w)];
    var mine = rows.some(function (d) { return d.user_id === s.uid; }) || !!asked && asked.has === true;
    var days = s.feed && s.feed.gid === s.group.id ? s.feed.days : [];
    return { mine: mine, any: mine || rows.length > 0 || days.some(function (x) { return inside(x.day); }) };
  }

  function parseDay(day) {
    var p = String(day).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function nightOrder(h) { return h < 6 ? h + 24 : h; }

  /* Eigene Getränke eines Monats (ohne angezweifelte) zu Zahlen für die Karten. */
  function computeWrapped(drinks, memberCount) {
    var valid = undisputed(drinks, memberCount);
    var nights = {}, names = {}, cats = {}, hours = {}, wdays = {}, perNight = {};
    var points = 0, streakCount = 0;
    valid.forEach(function (d) {
      var pts = Number(d.points) || 0;
      points += pts;
      if (Number(d.streak_x) > 1) streakCount++;
      nights[d.party_day] = true;
      var key = String(d.name || '').trim().toLowerCase();
      if (key) { names[key] = names[key] || { name: String(d.name).trim(), count: 0 }; names[key].count++; }
      cats[d.category] = (cats[d.category] || 0) + 1;
      var h = new Date(d.created_at).getHours();
      if (isFinite(h)) hours[h] = (hours[h] || 0) + 1;
      var wd = parseDay(d.party_day).getDay();
      wdays[wd] = (wdays[wd] || 0) + 1;
      var n = perNight[d.party_day] || (perNight[d.party_day] = { day: d.party_day, count: 0, points: 0 });
      n.count++; n.points += pts;
    });
    var top = Object.keys(names).map(function (k) { return names[k]; }).sort(function (a, b) {
      return (b.count - a.count) || a.name.localeCompare(b.name, 'de');
    }).slice(0, 5);
    var categories = CATEGORIES.map(function (c) {
      return { key: c.key, label: c.label, count: cats[c.key] || 0, share: valid.length ? (cats[c.key] || 0) / valid.length : 0 };
    }).filter(function (c) { return c.count > 0; }).sort(function (a, b) { return b.count - a.count; });
    var bestNight = null;
    Object.keys(perNight).sort().forEach(function (k) {
      var n = perNight[k];
      n.points = round1(n.points);
      if (!bestNight || n.count > bestNight.count || (n.count === bestNight.count && n.points > bestNight.points)) bestNight = n;
    });
    var weekday = null;
    [1, 2, 3, 4, 5, 6, 0].forEach(function (i) {
      if (wdays[i] && (!weekday || wdays[i] > weekday.count)) weekday = { idx: i, label: WEEKDAY_NAMES[i], count: wdays[i] };
    });
    var hour = null;
    Object.keys(hours).map(Number).sort(function (a, b) { return nightOrder(a) - nightOrder(b); }).forEach(function (h) {
      if (!hour || hours[h] > hour.count) hour = { h: h, count: hours[h] };
    });
    var type = null;
    if (hour) type = (hour.h >= 23 || hour.h < 6) ? 'Nachteule' : (hour.h >= 20 ? 'Abendmensch' : 'Früh dabei');
    return {
      count: valid.length, nights: Object.keys(nights).length, points: round1(points),
      top: top, categories: categories, favoriteCategory: categories[0] || null,
      bestNight: bestNight, weekday: weekday, hour: hour, type: type, streakCount: streakCount
    };
  }

  /* Abende, an denen mindestens zwei Mitglieder etwas eingetragen haben (ohne angezweifelte). */
  function sharedNights(drinks, memberCount) {
    var first = {}, shared = {};
    (drinks || []).forEach(function (d) {
      if (isDisputed((d.drink_flags || []).length, memberCount || 1)) return;
      if (!first[d.party_day]) first[d.party_day] = d.user_id;
      else if (first[d.party_day] !== d.user_id) shared[d.party_day] = true;
    });
    return Object.keys(shared).length;
  }

  /* Alle Zeilen seitenweise laden (Supabase liefert höchstens 1000). Ein Fehler bricht ab, damit nie Teilzahlen entstehen. */
  async function loadAllRows(fetchPage) {
    var all = [];
    for (var from = 0; ; from += 1000) {
      var r = await fetchPage(from, from + 999);
      if (r.error) throw r.error;
      all = all.concat(r.data || []);
      if ((r.data || []).length < 1000) return all;
    }
  }

  var KNOWN_MSG = /^(Unbekannter Zähler|Nichts zum Rückgängigmachen|Zu viele Einträge|Nicht angemeldet|Dieser Rang|Diesen Rang|Erst der Rang|Zu wenig Credits|Du bist nicht|Du kannst dich nicht|Der Admin kann|Die Gruppe ist voll|Diese Person|Eigene Getränke|Foto fehlt|Foto konnte nicht|Getränk nicht|Gruppenname|Kein Zugriff|Löschen geht|Ändern geht|Menge ungültig|Menge zu groß|Song ungültig|Song braucht|Nachricht|Zu viele Nachrichten|Name des Getränks|Nur (der )?Admins?|Streak: |Punkte-Limit|Alkohol-Obergrenze|Alkoholgehalt ungültig|Code unbekannt|Datum ungültig|Standort ungültig|Unbekannte Kategorie|Zu viele falsche Codes|Profil nicht gefunden)/;

  function knownServerMessage(m) {
    return KNOWN_MSG.test(String(m == null ? '' : m));
  }

  /* ---------- Fehlerüberwachung ---------- */
  var ERR_KINDS = 20, ERR_COUNT = 1000;
  var OWN_JS = /^[a-z][a-z-]{0,30}\.js$/;
  var UNCAUGHT = /^(Skriptfehler|Unbehandelter Fehler)$/;
  var CRASH = /^(Type|Reference|Range)Error$/;
  var DB_CODE = /^(PGRST\d+|[0-9A-Z]{5})$/;
  /* Hier heißt „nicht erlaubt“, dass die Person oder das Gerät abgelehnt hat. Anderswo ist es ein echter Fehler, etwa ein gesperrter Speicher. */
  var ASKS = /^(Kamera$|Video starten|Standort|Push |Erinnerung ändern|Zahl am Symbol|Song |Ton vorbereiten|Klirr-Ton|Rad-Ton)/;
  /* Was isNetworkError nicht kennt: abgebrochene Antworten, Safari, Hilfsdienst, Service Worker, nachgeladene Dateien. */
  var NO_NET = /network error|error in (input|body) stream|hostname|secure connection|sichere verbindung|kein netz|keine verbindung|internetverbindung|netzwerkverbindung|verbindung zum server|zeitüberschreitung|failed to send a request|fetching the script|^nicht geladen|^(typeerror: )?(cancelled|abgebrochen)\.?$/i;
  var FOREIGN = /(chrome|moz|safari|safari-web)-extension|webkit-masked-url/i;
  var NOISE = /ResizeObserver loop|transition (was|is) |^Script error/i;
  var REFUSED = /^Foto abgelehnt|jwt expired|rate limit|too many requests/i;
  /* Nur Texte, die Programmcode zeigen. Andere Formen drucken Werte mit, zum Beispiel „Cannot create property 'x' on string '…'“. */
  var CODE_MSG = [
    /^Cannot (read|set) propert(y|ies) ('[a-z_$][\w$]*' )?of (undefined|null)( \((reading|setting) '[a-z_$][\w$]*'\))?$/,
    /^(undefined|null) is not an object \(evaluating '.*'\)$/,
    /^(\(intermediate value\))?[\w$.()[\]]{1,80} is (not (a function|a constructor|iterable|defined)|undefined|null)$/,
    /^can't access property "[a-z_$][\w$]*", [\w$.()[\]]{1,80} is (undefined|null)$/,
    /^Can't find variable: [\w$]+$/,
    /^Cannot access '[\w$]+' before initialization\.?$/,
    /^Assignment to constant variable\.$/
  ];

  function cleanErrorText(s, max) {
    return String(s == null ? '' : s)
      .replace(/\b(blob|data|file|mailto):[^\s"')]+/gi, '…')
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"')]+/gi, '…')
      .replace(/[^\s"'<>()]+@[^\s"'<>()]+/g, '…')
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]+/gi, '…')
      .replace(/[^\s"'()]*\/[^\s"'()]+/g, '…')
      .replace(/[\w-]{32,}/g, '…')
      .replace(/\d+[.,]\d{3,}|\d{5,}/g, '…')
      .replace(/[@/]/g, '…').replace(/[\ud800-\udfff]/g, '')
      .replace(/[\s\x00-\x1f\x7f]+/g, ' ').trim().slice(0, max);
  }

  function crashText(m) {
    var t = m.replace(/\s+/g, ' ').replace(/\.? \((In|near|cannot read) .*$/, '').trim();
    return CODE_MSG.some(function (r) { return r.test(t); }) ? cleanErrorText(t, 120) : '';
  }

  /* Eigene Datei mit Zeile aus dem Stack, ohne Adresse und Parameter. Die Bibliothek zählt nur, wenn sonst nichts da ist. */
  function ownSource(stack, base) {
    var frames = String(stack || '').match(/[a-z-]+:\/\/[^\s()]+:\d+/gi) || [];
    var own = frames.map(function (f) {
      var m = base && f.indexOf(base + '/') === 0 && f.match(/\/([^/?#:]+)(?:[?#][^:]*)?:(\d{1,6})(?::\d+)?$/);
      return m && OWN_JS.test(m[1]) ? m[1] + ':' + m[2] : '';
    }).filter(Boolean);
    return {
      foreign: frames.length > 0 && !own.length,
      file: own.filter(function (f) { return !/^(supabase|leaflet)\.js/.test(f); })[0] || own[0] || ''
    };
  }

  /* Aus einem Fehler wird eine Meldung ohne Nutzerdaten, oder null, wenn er nicht gemeldet wird.
     o: base (eigene Adresse), version, offline, status (letzte 5xx-Antwort), file und line vom Skriptfehler */
  function errorEntry(where, e, o) {
    var obj = e && typeof e === 'object' ? e : {};
    var msg = String((e && e.message) || (typeof e === 'string' ? e : '')).replace(/^Uncaught /, '');
    var name = String((/(Error|Exception)$/.test(obj.name) && obj.name) || (msg.match(/^([A-Z]\w*(?:Error|Exception))(?=: )/) || [])[1] || Object.prototype.toString.call(e).slice(8, -1));
    var text = msg.replace(/^[A-Z]\w*Error: /, '');
    var loose = UNCAUGHT.test(where);
    var code = DB_CODE.test(String(obj.code || '')) ? String(obj.code) : '';
    var status = Number(storeFault(obj) ? obj.statusCode : obj.status || obj.http || (obj.context && obj.context.status)) || 0;
    // Antwort ohne JSON, etwa vom vorgeschalteten Server: nur { message }. Ohne Netz ist code immer gesetzt.
    var bare = !loose && !obj.name && 'message' in obj && obj.code === undefined && !/^\w*Error: /.test(msg);
    if ((bare || obj.server === true) && !status && msg !== 'offline') status = Number(o.status) || 0;
    var fault = status >= 500 || (obj.server === true && msg !== 'offline');
    var answered = fault || !!code || status >= 400 || bare;

    // Zeigt der Text Programmcode, ist es kein Netzabbruch, auch wenn „offline“ oder „timeout“ darin steht.
    var shown = !answered && CRASH.test(name) ? crashText(text) : '';

    if (name === 'AbortError' || (ASKS.test(where) && /^(NotAllowed|PermissionDenied|Security)Error$/.test(name))) return null;
    // Standort: abgelehnt, nicht verfügbar oder zu langsam. Ton: Netz beim Laden weg.
    if ('PERMISSION_DENIED' in obj || (obj.code && obj.code === obj.MEDIA_ERR_NETWORK)) return null;
    if (FOREIGN.test(msg + ' ' + obj.stack)) return null;
    if (!fault && !shown) {
      // P0001: raise exception in unseren SQL-Funktionen, immer eine gewollte Ablehnung
      if (NOISE.test(msg) || REFUSED.test(msg) || code === 'P0001' || status === 429) return null;
      // Anmeldedienst: falsches Passwort, schwaches Passwort, abgelaufene Sitzung
      if (/^Auth/.test(name) && (status >= 400 || name === 'AuthSessionMissingError')) return null;
      // Speicher: 40 Fotos am Tag erreicht oder nicht mehr in der Gruppe
      if (/^Storage/.test(name) && /row-level security/i.test(msg)) return null;
      if (!answered && (NO_NET.test(msg) || isNetworkError({ message: msg || name, name: name, code: 1 }))) return null;
      if (!answered && o.offline && !CRASH.test(name)) return null;
    }
    var src = ownSource(obj.stack, o.base);
    if (o.file !== undefined) {
      var at = ownSource(o.file + ':' + (Number(o.line) || 0), o.base);
      src.file = src.file || at.file;
      if (!src.file) return null;
    } else if (loose && src.foreign) return null;

    return {
      version: Number(o.version) || 0,
      place: cleanErrorText(where, 80).replace(/[^\wäöüÄÖÜß .:,()…-]/g, '') || 'Unbekannt',
      kind: answered ? 'server' : loose || CRASH.test(name) ? 'absturz' : 'fehler',
      code: code || (status >= 400 ? 'HTTP ' + status : fault ? 'HTTP 5xx' : bare ? 'HTTP' : /^[A-Za-z]\w{0,39}$/.test(name) ? name : ''),
      source: answered ? '' : src.file, // beim Serverfehler stünde hier nur, wo er verpackt wurde
      message: name === 'RangeError' ? '' : shown,
      count: 1
    };
  }

  function errorKey(x) { return JSON.stringify([x.version, x.place, x.kind, x.code, x.source, x.message]); }

  /* Gelesene Warteliste: nur brauchbare Einträge. */
  function errorList(raw) {
    return asList(raw).filter(function (x) { return x && typeof x.place === 'string' && typeof x.count === 'number' && x.count > 0; }).slice(0, ERR_KINDS);
  }

  /* Gleiche zusammenzählen. Ist die Liste voll, bleiben die ersten: Sie sind meist die Ursache. */
  function addError(list, entry) {
    var key = errorKey(entry), known = false;
    var out = list.map(function (x) {
      if (errorKey(x) !== key) return x;
      known = true;
      return Object.assign({}, x, { count: Math.min(ERR_COUNT, x.count + entry.count) });
    });
    return known || out.length >= ERR_KINDS ? out : out.concat(entry);
  }

  /* Gesendetes abziehen. Was währenddessen dazukam, bleibt. */
  function dropSent(list, sent) {
    var done = {};
    sent.forEach(function (x) { done[errorKey(x)] = x.count; });
    return list.map(function (x) { return Object.assign({}, x, { count: x.count - (done[errorKey(x)] || 0) }); })
      .filter(function (x) { return x.count > 0; });
  }

  function csvCell(v) {
    var t = v == null ? '' : String(v);
    if (/^[=+@\t\r]/.test(t) || /^-[^0-9.,]/.test(t)) t = "'" + t;
    if (/[";\r\n]/.test(t)) t = '"' + t.replace(/"/g, '""') + '"';
    return t;
  }

  function num(v) {
    return v == null || v === '' ? '' : String(v).replace('.', ',');
  }

  function drinksCsv(list) {
    var head = ['Datum', 'Uhrzeit', 'Person', 'Getränk', 'Kategorie', 'Alkohol %', 'Menge ml', 'Alkohol g', 'Punkte'];
    var lines = [head.map(csvCell).join(';')];
    (list || []).forEach(function (d) {
      var who = d.profiles && d.profiles.display_name ? d.profiles.display_name : '';
      lines.push([d.party_day, clock(d.created_at), who, d.name, d.category, num(d.abv), d.volume_ml, num(d.alcohol_g), num(d.points)]
        .map(csvCell).join(';'));
    });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  function fileSlug(name) {
    var t = String(name == null ? '' : name).toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return t || 'gruppe';
  }

  function limitUrgency(used, limit) {
    var lim = limit == null || limit === '' ? null : Number(limit);
    if (!(lim > 0)) return 'none';
    var u = Number(used) || 0;
    if (u >= lim) return 'full';
    if (u >= lim * 0.8) return 'warn';
    return 'none';
  }

  function dayShift(day, n) {
    var p = String(day).split('-');
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function computeStats(drinks, uid, period, now, memberCount) {
    var from = periodStart(period, now);
    var today = partyDay(now);
    var valid = undisputed(drinks, memberCount);
    var inPeriod = valid.filter(function (d) { return !from || d.party_day >= from; });

    function summarize(list) {
      var points = 0, grams = 0, nights = {}, names = {}, cats = {};
      list.forEach(function (d) {
        points += Number(d.points) || 0;
        grams += Number(d.alcohol_g) || 0;
        nights[d.party_day] = true;
        var key = String(d.name || '').trim().toLowerCase();
        if (key) { names[key] = names[key] || { name: d.name, count: 0 }; names[key].count++; }
        cats[d.category] = (cats[d.category] || 0) + 1;
      });
      var fav = null;
      Object.keys(names).forEach(function (k) { if (!fav || names[k].count > fav.count) fav = names[k]; });
      var nightCount = Object.keys(nights).length;
      var byCategory = CATEGORIES.map(function (c) {
        return { key: c.key, label: c.label, count: cats[c.key] || 0, share: list.length ? (cats[c.key] || 0) / list.length : 0 };
      }).filter(function (c) { return c.count > 0; }).sort(function (a, b) { return b.count - a.count; });
      return {
        count: list.length, points: round1(points), grams: round1(grams), nights: nightCount,
        avgPointsPerNight: nightCount ? round1(points / nightCount) : 0,
        favorite: fav ? { name: fav.name, count: fav.count } : null,
        byCategory: byCategory
      };
    }

    var mine = inPeriod.filter(function (d) { return d.user_id === uid; });
    var me = summarize(mine);

    var perNight = [];
    for (var i = 13; i >= 0; i--) {
      var day = dayShift(today, -i);
      var pts = 0, g = 0, c = 0;
      valid.forEach(function (d) {
        if (d.user_id === uid && d.party_day === day) { pts += Number(d.points) || 0; g += Number(d.alcohol_g) || 0; c++; }
      });
      perNight.push({ day: day, points: round1(pts), grams: round1(g), count: c });
    }

    var perUserNight = {};
    inPeriod.forEach(function (d) {
      var k = d.user_id + '|' + d.party_day;
      var o = perUserNight[k] || (perUserNight[k] = { user_id: d.user_id, day: d.party_day, count: 0, points: 0, grams: 0 });
      o.count++; o.points += Number(d.points) || 0; o.grams += Number(d.alcohol_g) || 0;
    });
    var topCount = null, topPoints = null;
    Object.keys(perUserNight).forEach(function (k) {
      var o = perUserNight[k];
      o.points = round1(o.points); o.grams = round1(o.grams);
      if (!topCount || o.count > topCount.count) topCount = o;
      if (!topPoints || o.points > topPoints.points) topPoints = o;
    });

    return { me: me, group: summarize(inPeriod), perNight: perNight, records: { mostDrinks: topCount, mostPoints: topPoints } };
  }

  return {
    CATEGORIES: CATEGORIES,
    PRESETS: PRESETS,
    categoryByKey: categoryByKey,
    presetByKey: presetByKey,
    presetsOf: presetsOf,
    sizesOf: sizesOf,
    searchDrinks: searchDrinks,
    pointsRaw: pointsRaw,
    COUNTER_KINDS: COUNTER_KINDS,
    COUNTER_DAY_CAP: COUNTER_DAY_CAP,
    counterDef: counterDef,
    countersSummary: countersSummary,
    isNetworkError: isNetworkError,
    serverFault: serverFault, canWait: canWait,
    serverAnswered: serverAnswered,
    answerError: answerError,
    serverDown: serverDown,
    offlineError: offlineError,
    netText: netText,
    recapKey: recapKey,
    recapKnown: recapKnown,
    RECENT_SHOWN: RECENT_SHOWN,
    dayLabel: dayLabel,
    dayLabelShort: dayLabelShort,
    clock: clock,
    galleryDays: galleryDays,
    galleryPick: galleryPick,
    galleryItems: galleryItems,
    validGroupName: validGroupName,
    myRank: myRank,
    favoriteDrink: favoriteDrink,
    rememberDrink: rememberDrink,
    sanitizeRecent: sanitizeRecent,
    logFromRecent: logFromRecent,
    computeStats: computeStats,
    maxVolumeMl: maxVolumeMl,
    SONG_CLIP_S: SONG_CLIP_S,
    SONG_LEN_MIN: SONG_LEN_MIN,
    SONG_LEN_MAX: SONG_LEN_MAX,
    SONG_TOTAL: SONG_TOTAL,
    songClip: songClip,
    isSongUrl: isSongUrl,
    isSongArt: isSongArt,
    clampSongStart: clampSongStart,
    itunesSearchUrl: itunesSearchUrl,
    parseItunes: parseItunes,
    songFromDrink: songFromDrink,
    songArg: songArg,
    songLabel: songLabel,
    songTime: songTime,
    streakTenths: streakTenths,
    moodStage: moodStage, promille: promille, validBody: validBody, boosted: boosted, boxOdds: boxOdds,
    streakApply: streakApply,
    lastDrinkMs: lastDrinkMs,
    streakPreview: streakPreview,
    MONTH_NAMES: MONTH_NAMES,
    monthWindow: monthWindow,
    wrappedWindow: wrappedWindow,
    computeWrapped: computeWrapped,
    sharedNights: sharedNights,
    loadAllRows: loadAllRows,
    computeBadges: computeBadges,
    heimwegLevel: heimwegLevel,
    limitUrgency: limitUrgency,
    weakPassword: weakPassword,
    knownServerMessage: knownServerMessage,
    cleanErrorText: cleanErrorText, errorEntry: errorEntry, errorList: errorList, addError: addError, dropSent: dropSent,
    csvCell: csvCell,
    drinksCsv: drinksCsv,
    fileSlug: fileSlug,
    installMode: installMode,
    isIos: isIos,
    alcoholGrams: alcoholGrams,
    awardPoints: awardPoints,
    partyDay: partyDay,
    wayStats: wayStats,
    goalStatus: goalStatus,
    wheelTarget: wheelTarget,
    wheelSlice: wheelSlice,
    periodStart: periodStart,
    RANKS: RANKS,
    TIER_NAMES: TIER_NAMES,
    TIER_ROMAN: TIER_ROMAN,
    rankInfo: rankInfo,
    nextRank: nextRank,
    money: money,
    creditLabel: creditLabel,
    fmt: fmt,
    pointWord: pointWord,
    points: points,
    describeSize: describeSize,
    drinkLabel: drinkLabel,
    timeAgo: timeAgo,
    rankRows: rankRows,
    isDisputed: isDisputed,
    usageToday: usageToday,
    packStand: packStand, parseStand: parseStand, standBoard: standBoard, standLabel: standLabel, standDay: standDay,
    pendingGrams: pendingGrams, sentPending: sentPending,
    validateDrink: validateDrink,
    normalizeInviteCode: normalizeInviteCode,
    esc: esc,
    colorFor: colorFor,
    initial: initial,
    canDelete: canDelete,
    berlinDay: berlinDay, canEdit: canEdit, sameDrink: sameDrink, editBase: editBase, editedText: editedText,
    clusterDrinks: clusterDrinks
  };
});
