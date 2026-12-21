'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Logic = require('../logic.js');
const Views = require('../views.js');

test('Streak-Faktor nach Abstand (Sekunden, Grenzen inklusive)', () => {
  assert.strictEqual(Logic.streakTenths(0), 13);
  assert.strictEqual(Logic.streakTenths(1200), 13);
  assert.strictEqual(Logic.streakTenths(1201), 12);
  assert.strictEqual(Logic.streakTenths(2700), 12);
  assert.strictEqual(Logic.streakTenths(2701), 11);
  assert.strictEqual(Logic.streakTenths(5400), 11);
  assert.strictEqual(Logic.streakTenths(5401), 10);
  assert.strictEqual(Logic.streakTenths(null), 10);
});

test('Streak-Aufschlag: Beispiel Pils 0,5 l und Spirituose', () => {
  assert.strictEqual(Logic.streakApply(2, 10), 2);
  assert.strictEqual(Logic.streakApply(2, 12), 2.4);
  assert.strictEqual(Logic.streakApply(2, 13), 2.6);
  assert.strictEqual(Logic.streakApply(8, 13), 10.4);
  assert.strictEqual(Logic.streakApply(0.1, 13), 0.1);
});

const NOW = Date.UTC(2026, 11, 19, 22, 0, 0);
const MIN = 60000;

test('Vorgänger: nur eigene Getränke ab 1 Punkt, auch aus der Warteschlange', () => {
  const drinks = [
    { user_id: 'me', created_at: new Date(NOW - 30 * MIN).toISOString(), points_raw: 0.1 },
    { user_id: 'other', created_at: new Date(NOW - 2 * MIN).toISOString(), points_raw: 2 },
    { user_id: 'me', created_at: new Date(NOW - 50 * MIN).toISOString(), points_raw: 2 }
  ];
  assert.strictEqual(Logic.lastDrinkMs(drinks, [], 'me'), NOW - 50 * MIN);
  const pending = [{ drink: { category: 'bier', abv: 5, volume_ml: 500 }, takenAt: new Date(NOW - 5 * MIN).toISOString() }];
  assert.strictEqual(Logic.lastDrinkMs(drinks, pending, 'me'), NOW - 5 * MIN);
  const small = [{ drink: { category: 'radler', abv: 2.5, volume_ml: 500 }, takenAt: new Date(NOW - 1 * MIN).toISOString() }];
  assert.strictEqual(Logic.lastDrinkMs(drinks, small, 'me'), NOW - 50 * MIN);
  assert.strictEqual(Logic.lastDrinkMs([], [], 'me'), null);
});

test('Streak-Vorschau: aus, ohne Vorgänger, zu klein, zu lange her', () => {
  const on = { on: true, lastMs: NOW - 15 * MIN, nowMs: NOW, rawPoints: 2 };
  assert.deepStrictEqual(Logic.streakPreview(on), { x: 1.3, mt: 13, gapMin: 15 });
  assert.strictEqual(Logic.streakPreview({ on: false, lastMs: NOW - MIN, nowMs: NOW, rawPoints: 2 }).x, 1);
  assert.strictEqual(Logic.streakPreview({ on: true, lastMs: null, nowMs: NOW, rawPoints: 2 }).x, 1);
  assert.strictEqual(Logic.streakPreview({ on: true, lastMs: NOW - MIN, nowMs: NOW, rawPoints: 0.5 }).x, 1);
  assert.strictEqual(Logic.streakPreview({ on: true, lastMs: NOW - 95 * MIN, nowMs: NOW, rawPoints: 2 }).x, 1);
});

const catBier = Logic.categoryByKey('bier');
function ctxWith(streak) {
  return { recent: [], usage: { points: 0, grams: 0, count: 0 }, limits: { points: null, grams: null }, streak: streak };
}
function ls(over) {
  return Object.assign({ category: 'bier', presetKey: 'pils', custom: false, name: 'Pils', abv: 4.9, sizeMl: 500, blob: null, geo: { status: 'pending' } }, over || {});
}

test('Vorschau im Plus-Fenster zeigt Streak', () => {
  const html = Views.logPreview(ls({ abv: 5 }), ctxWith({ on: true, lastMs: NOW - 15 * MIN, nowMs: NOW }));
  assert.match(html, /×1,3/);
  assert.match(html, /<b>2,6<\/b>/);
  assert.match(html, /vor 15 Min\./);
  const off = Views.logPreview(ls({ abv: 5 }), ctxWith({ on: false, lastMs: NOW - 15 * MIN, nowMs: NOW }));
  assert.doesNotMatch(off, /×1,3/);
  assert.match(off, /<b>2<\/b>/);
  const hint = Views.logPreview(ls({ abv: 5 }), ctxWith({ on: true, lastMs: null, nowMs: NOW }));
  assert.match(hint, /Streak an/);
  const noctx = Views.logPreview(ls({ abv: 5 }), { recent: [], usage: { points: 0, grams: 0, count: 0 }, limits: { points: null, grams: null } });
  assert.match(noctx, /<b>2<\/b>/);
});

test('Streak-Vorschau: Limit bleibt Deckel', () => {
  const ctx = { recent: [], usage: { points: 14.5, grams: 0, count: 5 }, limits: { points: 15, grams: null }, streak: { on: true, lastMs: NOW - 5 * MIN, nowMs: NOW } };
  const html = Views.logPreview(ls({ abv: 5 }), ctx);
  assert.match(html, /<b>0,5<\/b>/);
});

test('Gruppen-Ansicht: Streak-Abschnitt, Admin-Schalter, Vorschau-Knopf', () => {
  const base = { uid: 'u1', members: [], profile: { display_name: 'Max' }, prefs: {}, group: { id: 'g1', name: 'Crew', invite_code: 'ABCDEF', daily_limit: 15, alcohol_limit_g: 100, role: 'admin', streak_on: false } };
  const admin = Views.groupView(base);
  assert.match(admin, /Streak-Bonus ist <b>aus<\/b>/);
  assert.match(admin, /data-action="toggle-streak"/);
  assert.match(admin, /Streak-Bonus einschalten/);
  assert.match(admin, /data-action="open-wrapped-preview"/);
  const on = Views.groupView(Object.assign({}, base, { group: Object.assign({}, base.group, { streak_on: true }) }));
  assert.match(on, /Streak-Bonus ausschalten/);
  const member = Views.groupView(Object.assign({}, base, { group: Object.assign({}, base.group, { role: 'member', streak_on: true }) }));
  assert.doesNotMatch(member, /data-action="toggle-streak"/);
  assert.doesNotMatch(member, /open-wrapped-preview/);
  assert.match(member, /Nur Admins schalten den Streak um/);
});

test('Verlauf zeigt Streak-Faktor am Getränk', () => {
  const d = { id: 'd1', user_id: 'u1', category: 'bier', name: 'Pils', abv: 5, volume_ml: 500, alcohol_g: 19.7, points: 2.6, points_raw: 2.6, party_day: '2026-12-19', photo_path: 'g/u/x.jpg', created_at: new Date(NOW).toISOString(), streak_x: 1.3, drink_flags: [], profiles: { display_name: 'Max' } };
  const html = Views.feedView({ uid: 'u1', members: [], drinks: [d], pending: [], now: new Date(NOW), group: { id: 'g1' }, feedMode: 'feed' });
  assert.match(html, /Streak ×1,3/);
  d.streak_x = 1;
  const html2 = Views.feedView({ uid: 'u1', members: [], drinks: [d], pending: [], now: new Date(NOW), group: { id: 'g1' }, feedMode: 'feed' });
  assert.doesNotMatch(html2, /Streak ×/);
});

test('Rückblick-Fenster: nur am letzten Tag des Monats und 7 Tage danach', () => {
  assert.strictEqual(Logic.wrappedWindow(new Date(2026, 11, 19)), null);
  assert.strictEqual(Logic.wrappedWindow(new Date(2026, 11, 30)), null);
  const w = Logic.wrappedWindow(new Date(2026, 11, 31, 8, 0));
  assert.strictEqual(w.label, 'Dezember');
  assert.strictEqual(w.from, '2026-12-01');
  assert.strictEqual(w.to, '2027-01-01');
  assert.strictEqual(w.untilLabel, '7. Januar');
  const j = Logic.wrappedWindow(new Date(2027, 0, 1));
  assert.strictEqual(j.label, 'Dezember');
  assert.strictEqual(Logic.wrappedWindow(new Date(2027, 0, 7, 23, 59)).label, 'Dezember');
  assert.strictEqual(Logic.wrappedWindow(new Date(2027, 0, 8)), null);
  const f = Logic.wrappedWindow(new Date(2027, 1, 28));
  assert.strictEqual(f.label, 'Februar');
  assert.strictEqual(f.to, '2027-03-01');
  const schalt = Logic.wrappedWindow(new Date(2028, 1, 29));
  assert.strictEqual(schalt.label, 'Februar');
  assert.strictEqual(Logic.wrappedWindow(new Date(2028, 1, 28)), null);
  const m = Logic.wrappedWindow(new Date(2027, 2, 3));
  assert.strictEqual(m.label, 'Februar');
});

function drink(day, hh, name, cat, pts, extra) {
  const p = day.split('-').map(Number);
  return Object.assign({ party_day: day, created_at: new Date(p[0], p[1] - 1, p[2], hh, 15).toISOString(), name: name, category: cat, points: pts, streak_x: 1, drink_flags: [] }, extra || {});
}

test('Rückblick-Zahlen: Anzahl, Abende, Top 5, Sorte, stärkster Abend, Rhythmus', () => {
  const list = [
    drink('2026-12-05', 21, 'Pils', 'bier', 2), drink('2026-12-05', 22, 'Pils', 'bier', 2.6, { streak_x: 1.3 }), drink('2026-12-05', 23, 'Vodka', 'spirituose', 8),
    drink('2026-12-12', 22, 'Pils', 'bier', 2), drink('2026-12-12', 23, 'Helles', 'bier', 2), drink('2026-12-12', 23, 'pils', 'bier', 2),
    drink('2026-12-12', 23, 'Aperol', 'cocktail', 3), drink('2026-12-12', 23, 'Aperol', 'cocktail', 3),
    drink('2026-12-19', 20, 'Wein', 'wein', 2.4, { drink_flags: [{ user_id: 'a' }, { user_id: 'b' }] })
  ];
  const d = Logic.computeWrapped(list, 4);
  assert.strictEqual(d.count, 8, 'angezweifelte (2 von 4 Mitgliedern) zählen nicht');
  assert.strictEqual(d.nights, 2);
  assert.strictEqual(d.points, 24.6);
  assert.strictEqual(d.top[0].name, 'Pils');
  assert.strictEqual(d.top[0].count, 4);
  assert.strictEqual(d.top[1].name, 'Aperol');
  assert.ok(d.top.length <= 5);
  assert.strictEqual(d.favoriteCategory.key, 'bier');
  assert.strictEqual(d.favoriteCategory.count, 5);
  assert.strictEqual(d.bestNight.day, '2026-12-12');
  assert.strictEqual(d.bestNight.count, 5);
  assert.strictEqual(d.weekday.label, 'Samstag');
  assert.strictEqual(d.hour.h, 23);
  assert.strictEqual(d.type, 'Nachteule');
  assert.strictEqual(d.streakCount, 1);
});

test('Rückblick-Zahlen: leerer Monat und Ein-Getränk-Monat', () => {
  const e = Logic.computeWrapped([], 3);
  assert.strictEqual(e.count, 0);
  assert.strictEqual(e.bestNight, null);
  assert.deepStrictEqual(e.top, []);
  const one = Logic.computeWrapped([drink('2026-12-05', 19, 'Pils', 'bier', 2)], 3);
  assert.strictEqual(one.count, 1);
  assert.strictEqual(one.type, 'Früh dabei');
});

const wrBase = { loading: false, i: 0, label: 'Dezember', year: 2026, preview: false, group: 'Crew <b>', error: null, rank: { rank: 2, total: 5, points: 31.4 }, url: null, canShare: false };

test('Rückblick-Ansicht: Seiten, Reihenfolge, Escaping, keine fremden Namen', () => {
  const data = Logic.computeWrapped([
    drink('2026-12-05', 21, 'Pils <i>', 'bier', 2), drink('2026-12-05', 22, 'Pils <i>', 'bier', 2.6, { streak_x: 1.3 }), drink('2026-12-12', 23, 'Vodka', 'spirituose', 8)
  ], 3);
  const wr = Object.assign({}, wrBase, { data: data });
  const n = Views.wrappedPageCount(wr);
  assert.ok(n >= 7, 'Intro, Zahl, Top, Sorte, Abend, Rhythmus, Streak, Platz, Teilen: ' + n);
  const html = Views.wrappedView(wr);
  assert.match(html, /Dezember/);
  assert.match(html, /Crew &lt;b&gt;/);
  assert.doesNotMatch(html, /Crew <b>/);
  assert.match(html, /wr-seg now/);
  const seen = [];
  for (let i = 0; i < n; i++) seen.push(Views.wrappedView(Object.assign({}, wr, { i: i })));
  assert.match(seen[1], /data-count="3"/);
  assert.match(seen[2], /Pils &lt;i&gt;/);
  assert.doesNotMatch(seen.join(''), /Pils <i>/);
  assert.match(seen.join(''), /Dein Platz/);
  assert.match(seen[n - 1], /data-action="wr-share"/);
  assert.match(seen[n - 1], /Die Karte zeigt nur dich/);
  assert.doesNotMatch(seen.join(''), /\d g Alkohol|Reinalkohol/);
});

test('Rückblick-Ansicht: leer, Fehler, Laden, Vorschau-Marke', () => {
  const empty = Object.assign({}, wrBase, { data: Logic.computeWrapped([], 3), i: 1 });
  assert.strictEqual(Views.wrappedPageCount(empty), 2);
  assert.match(Views.wrappedView(empty), /Nichts getrackt/);
  const err = Object.assign({}, wrBase, { data: null, error: 'Kein Netz', i: 1 });
  assert.match(Views.wrappedView(err), /Kein Netz/);
  const load = Object.assign({}, wrBase, { data: null, loading: true });
  assert.strictEqual(Views.wrappedPageCount(load), 2);
  const prev = Object.assign({}, wrBase, { data: Logic.computeWrapped([], 3), preview: true });
  assert.match(Views.wrappedView(prev), /Vorschau/);
  const norank = Object.assign({}, wrBase, { rank: null, data: Logic.computeWrapped([drink('2026-12-05', 21, 'Pils', 'bier', 2)], 3) });
  const all = [];
  for (let i = 0; i < Views.wrappedPageCount(norank); i++) all.push(Views.wrappedView(Object.assign({}, norank, { i: i })));
  assert.doesNotMatch(all.join(''), /Dein Platz/);
});

test('Rückblick-Banner nur im Zeitfenster und nicht offline', () => {
  const st = { uid: 'u', members: [], board: [], period: 'heute', rankMode: 'board', today: { points: 0, grams: 0, count: 0 }, group: { id: 'g', name: 'Crew', daily_limit: 15, alcohol_limit_g: 100 } };
  assert.strictEqual(Views.wrappedBanner(Object.assign({}, st, { now: new Date(2026, 11, 19) })), '');
  const b = Views.wrappedBanner(Object.assign({}, st, { now: new Date(2026, 11, 31) }));
  assert.match(b, /Dein Dezember ist da/);
  assert.match(b, /7\. Januar/);
  assert.match(b, /data-action="open-wrapped"/);
  assert.strictEqual(Views.wrappedBanner(Object.assign({}, st, { now: new Date(2026, 11, 31), offline: true })), '');
  assert.match(Views.rankView(Object.assign({}, st, { now: new Date(2027, 0, 3) })), /wr-banner/);
  assert.doesNotMatch(Views.rankView(Object.assign({}, st, { now: new Date(2026, 11, 19) })), /wr-banner/);
});

test('Server-Meldung Streak gilt als bekannt', () => {
  assert.ok(Logic.knownServerMessage('Streak: an oder aus'));
  assert.ok(Logic.knownServerMessage('Nur Admins dürfen den Streak ändern'));
});
