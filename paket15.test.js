'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Logic = require('../logic.js');
const Views = require('../views.js');

test('Bier nach Glasgröße: 0,33 l = 1, 0,5 l = 2 (bei 5 %)', () => {
  assert.strictEqual(Logic.pointsRaw(5, 330, 500, 'bier'), 1);
  assert.strictEqual(Logic.pointsRaw(5, 300, 500, 'bier'), 1);
  assert.strictEqual(Logic.pointsRaw(5, 500, 500, 'bier'), 2);
  assert.strictEqual(Logic.pointsRaw(5, 200, 500, 'bier'), 0.5);
  assert.strictEqual(Logic.pointsRaw(5, 1000, 500, 'bier'), 4);
});

test('Bier: stärkeres Bier zählt anteilig mehr, nie weniger bei größerem Glas', () => {
  assert.strictEqual(Logic.pointsRaw(7, 500, 500, 'bier'), 2.8);
  let last = -1;
  for (let ml = 10; ml <= 2000; ml += 10) {
    const p = Logic.pointsRaw(5, ml, 500, 'bier');
    assert.ok(p >= last, 'wächst mit der Menge: ' + ml);
    last = p;
  }
});

test('Andere Getränke bleiben unverändert', () => {
  assert.strictEqual(Logic.pointsRaw(40, 40, 40, 'spirituose'), 8);
  assert.strictEqual(Logic.pointsRaw(12, 200, 200, 'wein'), 2.4);
  assert.strictEqual(Logic.pointsRaw(2.5, 500, 2500, 'radler'), Logic.pointsRaw(2.5, 500, 2500));
  assert.strictEqual(Logic.pointsRaw(5, 500, 500), 1);
});

test('Zähler: Arten, Zusammenfassung', () => {
  assert.deepStrictEqual(Logic.COUNTER_KINDS.map(k => k.key), ['kippe', 'snus', 'kotz']);
  assert.strictEqual(Logic.counterDef('kippe').points, 0.1);
  assert.strictEqual(Logic.counterDef('kotz').points, 0);
  assert.strictEqual(Logic.counterDef('wasser'), null);
  const s = Logic.countersSummary([
    { kind: 'kippe', party_day: '2026-12-18', points: 0.1 },
    { kind: 'kippe', party_day: '2026-12-17', points: 0.1 },
    { kind: 'snus', party_day: '2026-12-18', points: 0.1 },
    { kind: 'kotz', party_day: '2026-12-18', points: 0 },
    { kind: '__proto__', party_day: '2026-12-18', points: 9 }
  ], '2026-12-18');
  assert.deepStrictEqual(s.today, { kippe: 1, snus: 1, kotz: 1 });
  assert.deepStrictEqual(s.total, { kippe: 2, snus: 1, kotz: 1 });
  assert.strictEqual(s.pointsToday, 0.2);
});

test('Zähler-Ansicht: Knöpfe, Hinweise, Fotos nur bei Kippe und Snus', () => {
  const html = Views.counterSheetView({ sum: Logic.countersSummary([], '2026-12-18'), busy: false, error: null, queued: 0, offline: false });
  ['kippe', 'snus', 'kotz'].forEach(k => assert.ok(html.indexOf('data-action="counter-add" data-kind="' + k + '"') !== -1, k));
  assert.strictEqual((html.match(/data-action="counter-photo"/g) || []).length, 2);
  assert.ok(html.indexOf('data-action="counter-photo" data-kind="kotz"') === -1);
  assert.ok(html.indexOf('+0,1 Punkte · Foto optional') !== -1);
  assert.ok(html.indexOf('Ohne Punkte') !== -1 && html.indexOf('112') !== -1);
  assert.ok(html.indexOf('data-action="open-log"') !== -1);
});

test('Zähler-Ansicht: gesperrt während des Sendens, Warteschlange sichtbar', () => {
  const html = Views.counterSheetView({ sum: Logic.countersSummary([], 'x'), busy: true, error: 'Fehler <b>', queued: 2, offline: true });
  assert.ok(html.indexOf(' disabled') !== -1);
  assert.ok(html.indexOf('2 Zähler warten') !== -1);
  assert.ok(html.indexOf('Fehler &lt;b&gt;') !== -1 && html.indexOf('Fehler <b>') === -1);
});

test('Getränk-Fenster hat den Umschalter zu den Zählern', () => {
  assert.ok(Views.logSheetView.length >= 1);
  const ls = { category: 'bier', presetKey: 'pils', custom: false, name: 'Pils', abv: 5, sizeMl: 330, blob: null, previewUrl: null, geo: { status: 'pending' }, saving: false, recent: [] };
  const ctx = { recent: [], usage: { points: 0, grams: 0, count: 0 }, limits: { points: 15, grams: 100 } };
  const html = Views.logSheetView(ls, ctx);
  assert.ok(html.indexOf('data-action="open-counters"') !== -1);
  assert.ok(html.indexOf('<b>1</b> Punkt') !== -1, 'Vorschau 0,33 l = 1 Punkt');
  ls.sizeMl = 500;
  assert.ok(Views.logSheetView(ls, ctx).indexOf('<b>2</b> Punkte') !== -1, 'Vorschau 0,5 l = 2 Punkte');
});

test('Server-Meldungen der Zähler werden angezeigt', () => {
  ['Unbekannter Zähler', 'Nichts zum Rückgängigmachen (nur die letzten 60 Minuten)', 'Zu viele Einträge heute'].forEach(m => assert.ok(Logic.knownServerMessage(m), m));
});
