'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Logic = require('../logic.js');
const Views = require('../views.js');

const EVIL = '"><img src=x onerror=alert(1)><script>alert(2)</script>';


function attrNames(html) {
  const names = [];
  const tag = /<([a-zA-Z][^\s>\/]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g;
  let m;
  while ((m = tag.exec(html))) {
    const attr = /\s+([^\s=>\/]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g;
    let a;
    while ((a = attr.exec(m[2]))) names.push(a[1].toLowerCase());
  }
  return names;
}
function noInjection(html, where) {
  assert.ok(attrNames(html).every(n => n.indexOf('on') !== 0), where + ': Ereignis-Attribut als echtes Attribut');
  assert.ok(!/<script/i.test(html), where + ': script-Tag');
  assert.ok(html.indexOf('<img src=x') === -1, where + ': ungefiltertes img');
}

function clean(html, where) {
  assert.ok(html.indexOf('&lt;img src=x') !== -1, where + ': böser Text wird nicht angezeigt (Test wirkungslos?)');
  noInjection(html, where);
}

const members = [
  { user_id: 'u1', role: 'admin', profiles: { display_name: 'Max' } },
  { user_id: 'u2', role: 'member', profiles: { display_name: EVIL } }
];
const drink = {
  id: 'd1', user_id: 'u2', category: 'bier', name: EVIL, abv: 4.9, volume_ml: 500, alcohol_g: 19.3, points: 1, points_raw: 1,
  party_day: '2026-11-27', photo_path: 'g1/u2/' + EVIL + '.jpg', lat: 51, lng: 7, created_at: '2026-11-27T10:00:00Z',
  profiles: { display_name: EVIL }, drink_flags: []
};
const now = new Date('2026-11-27T12:00:00Z');

test('XSS: Verlauf escaped Namen, Getränke und Foto-Pfade', () => {
  const html = Views.feedView({ feedMode: 'feed', uid: 'u1', members, drinks: [drink], now, pending: [], group: { id: 'g1' } });
  clean(html, 'Verlauf');
});
test('XSS: Galerie escaped Fehlertext und Namen', () => {
  const html = Views.feedView({ feedMode: 'gallery', uid: 'u1', members, galDrinks: [drink], now, group: { id: 'g1' } });
  noInjection(html, 'Galerie');
  const err = Views.feedView({ feedMode: 'gallery', uid: 'u1', members, galError: EVIL, now, group: { id: 'g1' } });
  clean(err, 'Galerie-Fehler');
});
test('XSS: Gruppen-Seite escaped Gruppenname, Mitglieder und Code', () => {
  const html = Views.groupView({
    group: { id: 'g1', name: EVIL, invite_code: 'K7X2QP', daily_limit: 15, alcohol_limit_g: 100, role: 'admin' },
    members, uid: 'u1', prefs: { camera: 'auto', geo: 'auto' }, profile: { display_name: EVIL }, installMode: 'none'
  });
  clean(html, 'Gruppe');
});
test('XSS: Karten-Popup escaped Name und Getränk', () => {
  const html = Views.mapPopup({ drinks: [drink] }, { now });
  clean(html, 'Popup');
});
test('XSS: Rangliste escaped Anzeigenamen', () => {
  const html = Views.rankView({
    rankMode: 'board', period: 'day', uid: 'u1', members, today: { points: 1, grams: 5, count: 1 },
    group: { id: 'g1', name: EVIL, daily_limit: 15, alcohol_limit_g: 100 },
    board: [{ user_id: 'u2', display_name: EVIL, points: 3, drinks: 2 }, { user_id: 'u1', display_name: 'Max', points: 1, drinks: 1 }]
  });
  clean(html, 'Rangliste');
});

test('weakPassword: bekannte, kurze Muster und Namen werden abgelehnt', () => {
  ['12345678', 'Passwort', 'PASSWORD1', 'aaaaaaaa', '00000000', '20102000', 'qwertz123'].forEach(p => assert.strictEqual(Logic.weakPassword(p, 'a@b.de', 'Max'), true, p));
  assert.strictEqual(Logic.weakPassword('maximilian99x', 'maximilian@b.de', 'Max'), true);
  assert.strictEqual(Logic.weakPassword('MeinPilsIstKalt7', 'a@b.de', 'Max'), false);
  assert.strictEqual(Logic.weakPassword('Sommerwind-42', 'x@y.de', 'Lena'), false);
  assert.strictEqual(Logic.weakPassword('', 'x@y.de', 'Lena'), false);
});

test('knownServerMessage: eigene Meldungen ja, technische Texte nein', () => {
  ['Code unbekannt', 'Nur der Admin darf die Gruppe löschen', 'Zu viele falsche Codes. Bitte 15 Minuten warten.', 'Du bist nicht in dieser Gruppe',
    'Gruppenname: 2 bis 40 Zeichen', 'Die Gruppe ist voll (maximal 30 Personen)', 'Löschen geht nur bei eigenen Getränken in den ersten 60 Minuten'
  ].forEach(m => assert.strictEqual(Logic.knownServerMessage(m), true, m));
  ['permission denied for table drinks', 'duplicate key value violates unique constraint "groups_pkey"', 'relation "x" does not exist', 'JWT expired', ''
  ].forEach(m => assert.strictEqual(Logic.knownServerMessage(m), false, m));
  assert.strictEqual(Logic.knownServerMessage(null), false);
});

test('CSV: Trennzeichen, Anführungszeichen und Formel-Schutz', () => {
  assert.strictEqual(Logic.csvCell('Pils'), 'Pils');
  assert.strictEqual(Logic.csvCell('a;b'), '"a;b"');
  assert.strictEqual(Logic.csvCell('sagt "hi"'), '"sagt ""hi"""');
  assert.strictEqual(Logic.csvCell('=1+1'), "'=1+1");
  assert.strictEqual(Logic.csvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.strictEqual(Logic.csvCell('+49'), "'+49");
  assert.strictEqual(Logic.csvCell('-cmd'), "'-cmd");
  assert.strictEqual(Logic.csvCell('-3,5'), '-3,5');
  assert.strictEqual(Logic.csvCell(null), '');
  assert.strictEqual(Logic.csvCell('zeile\nzwei'), '"zeile\nzwei"');
});
test('CSV: Kopfzeile, Zahlen mit Komma, BOM, Böses wird entschärft', () => {
  const csv = Logic.drinksCsv([
    { party_day: '2026-11-27', created_at: '2026-11-27T19:30:00Z', name: 'Pils', category: 'bier', abv: 4.9, volume_ml: 500, alcohol_g: 19.3, points: 1, profiles: { display_name: 'Max' } },
    { party_day: '2026-11-27', created_at: '2026-11-27T20:00:00Z', name: '=HYPERLINK("x")', category: 'bier', abv: 5, volume_ml: 500, alcohol_g: 19.7, points: 1, profiles: { display_name: '@evil' } }
  ]);
  assert.strictEqual(csv.charCodeAt(0), 0xfeff);
  const lines = csv.slice(1).trim().split('\r\n');
  assert.strictEqual(lines[0], 'Datum;Uhrzeit;Person;Getränk;Kategorie;Alkohol %;Menge ml;Alkohol g;Punkte');
  assert.ok(/;Max;Pils;bier;4,9;500;19,3;1$/.test(lines[1]), lines[1]);
  assert.ok(lines[2].indexOf(";'@evil;") !== -1);
  assert.ok(lines[2].indexOf('\'=HYPERLINK') !== -1);
  assert.strictEqual(Logic.drinksCsv([]).slice(1).trim().split('\r\n').length, 1);
  assert.strictEqual(Logic.drinksCsv(undefined).slice(1).trim().split('\r\n').length, 1);
});
test('fileSlug: sicherer Dateiname', () => {
  assert.strictEqual(Logic.fileSlug('Malle 2027'), 'malle-2027');
  assert.strictEqual(Logic.fileSlug('Größe ß/../x'), 'groesse-ss-x');
  assert.strictEqual(Logic.fileSlug('???'), 'gruppe');
  assert.strictEqual(Logic.fileSlug(null), 'gruppe');
});

test('Prüfer: erkennt echte Einschleusung (Gegenprobe)', () => {
  assert.throws(() => noInjection('<div><img src=x onerror=alert(1)></div>', 'x'));
  assert.throws(() => noInjection('<p>hi</p><script>alert(1)</script>', 'x'));
  assert.throws(() => noInjection('<a href="#" onclick="x()">a</a>', 'x'));
  assert.doesNotThrow(() => noInjection('<img data-path="a&quot;&gt;&lt;img src=x onerror=alert(1)" alt="">', 'x'));
});
