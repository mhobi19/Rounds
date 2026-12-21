'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Logic = require('../logic.js');
const Views = require('../views.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f.endsWith('.sql') ? 'Supabase' : '', f), 'utf8');

test('Höchstmengen pro Art in der App', () => {
  const max = { spirituose: 100, bier: 1500, radler: 1500, wein: 500, sekt: 300, cocktail: 600 };
  Object.keys(max).forEach(k => {
    assert.strictEqual(Logic.maxVolumeMl(k), max[k], k);
    assert.strictEqual(Logic.validateDrink({ name: 'x', category: k, abv: 5, volumeMl: max[k] }), null, k + ' an der Grenze');
    assert.ok(Logic.validateDrink({ name: 'x', category: k, abv: 5, volumeMl: max[k] + 1 }), k + ' darüber');
  });
});

test('Vodka-Sprite: als Spirituose gesperrt, als Cocktail 2,2 Punkte', () => {
  const err = Logic.validateDrink({ name: 'Vodka Sprite', category: 'spirituose', abv: 10, volumeMl: 330 });
  assert.match(err, /höchstens 10 cl/);
  assert.match(err, /Cocktail/);
  assert.strictEqual(Logic.validateDrink({ name: 'Vodka Sprite', category: 'cocktail', abv: 10, volumeMl: 330 }), null);
  assert.strictEqual(Logic.pointsRaw(10, 330, 300, 'cocktail'), 2.2);
  assert.strictEqual(Logic.pointsRaw(40, 40, 40, 'spirituose'), 8);
});

test('Alle Voreinstellungen und Größen liegen unter den Höchstmengen', () => {
  Logic.CATEGORIES.forEach(c => c.sizes.forEach(ml => assert.ok(ml <= Logic.maxVolumeMl(c.key), c.key + ' ' + ml)));
});

test('Serverfehler zum Chat und zur Menge werden angezeigt', () => {
  ['Menge zu groß für diese Art. Spirituose höchstens 10 cl, Mischgetränke als Cocktail eintragen.',
   'Nachricht: 1 bis 500 Zeichen', 'Zu viele Nachrichten. Warte kurz.', 'Löschen geht nur bei eigenen Nachrichten']
    .forEach(m => assert.ok(Logic.knownServerMessage(m), m));
});

const cv = (msgs, extra) => Object.assign({
  loaded: true, error: null, uid: 'me', admin: false, names: { me: 'Max', a: 'Anna', b: 'Ben' },
  now: new Date(2026, 11, 19, 21, 0), msgs: msgs, hasMore: false, limit: 100, sel: null
}, extra || {});
const at = (h, m, d) => new Date(2026, 11, d || 19, h, m).toISOString();

test('Chat-Verlauf: HTML aus Nachrichten und Namen wird maskiert', () => {
  const html = Views.chatListView(cv([{ id: 'x1', user_id: 'a', body: '<img src=x onerror=alert(1)>"\'', created_at: at(20, 0) }], { names: { a: '<script>x</script>' } }));
  assert.ok(!/<img|<script/i.test(html));
  assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('Chat-Verlauf: eigene rechts, fremde links, Namen nur am Anfang eines Blocks', () => {
  const html = Views.chatListView(cv([
    { id: '1', user_id: 'a', body: 'eins', created_at: at(20, 0) },
    { id: '2', user_id: 'a', body: 'zwei', created_at: at(20, 1) },
    { id: '3', user_id: 'me', body: 'drei', created_at: at(20, 2) },
    { id: '4', user_id: 'a', body: 'vier', created_at: at(20, 30) }
  ]));
  assert.strictEqual((html.match(/class="cm me/g) || []).length, 1);
  assert.strictEqual((html.match(/class="cm ot/g) || []).length, 3);
  assert.strictEqual((html.match(/class="cm-name"/g) || []).length, 2);
  assert.strictEqual((html.match(/ cont/g) || []).length, 1);
});

test('Chat-Verlauf: Tagestrenner', () => {
  const html = Views.chatListView(cv([
    { id: '1', user_id: 'a', body: 'alt', created_at: at(12, 0, 10) },
    { id: '2', user_id: 'a', body: 'gestern', created_at: at(12, 0, 18) },
    { id: '3', user_id: 'a', body: 'heute', created_at: at(12, 0, 19) }
  ]));
  assert.ok(html.includes('Gestern') && html.includes('Heute'));
  assert.ok(/Do\. 10\.12\./.test(html));
  assert.strictEqual(Views.chatDay(at(1, 0, 19), new Date(2026, 11, 19, 21, 0)), 'Heute');
});

test('Chat-Verlauf: Löschen nur bei eigenen Nachrichten, Admin bei allen', () => {
  const msgs = [{ id: '1', user_id: 'a', body: 'x', created_at: at(20, 0) }, { id: '2', user_id: 'me', body: 'y', created_at: at(20, 1) }];
  assert.ok(!Views.chatListView(cv(msgs, { sel: '1' })).includes('chat-delete'));
  assert.ok(Views.chatListView(cv(msgs, { sel: '2' })).includes('chat-delete'));
  assert.ok(Views.chatListView(cv(msgs, { sel: '1', admin: true })).includes('chat-delete'));
});

test('Chat-Verlauf: Status senden und Fehler, leerer Zustand, Fehlertext', () => {
  const h = Views.chatListView(cv([{ id: '1', user_id: 'me', body: 'x', created_at: at(20, 0), status: 'failed', err: 'Kein Netz.' }]));
  assert.ok(h.includes('failed') && h.includes('chat-retry') && h.includes('Kein Netz.'));
  assert.ok(Views.chatListView(cv([{ id: '1', user_id: 'me', body: 'x', created_at: at(20, 0), status: 'sending' }])).includes('Wird gesendet'));
  assert.ok(Views.chatListView(cv([])).includes('Noch nichts geschrieben'));
  assert.ok(Views.chatListView(cv([], { error: 'Kein Netz.' })).includes('Kein Netz.'));
  assert.ok(Views.chatListView(cv([], { loaded: false })).includes('Lädt'));
});

test('Chat-Fenster: Eingabe begrenzt auf 500 Zeichen, Senden-Knopf', () => {
  const h = Views.chatSheetView(Object.assign(cv([]), { group: 'Crew <b>' }));
  assert.ok(h.includes('maxlength="500"') && h.includes('data-action="chat-send"'));
  assert.ok(h.includes('Crew &lt;b&gt;'));
});

test('Doppelfoto: Knöpfe erst nach dem Getränkefoto', () => {
  assert.ok(!Views.logPhoto({}).includes('add-selfie'));
  const a = Views.logPhoto({ previewUrl: 'blob:x' });
  assert.ok(a.includes('Selfie dazu') && !a.includes('remove-selfie'));
  const b = Views.logPhoto({ previewUrl: 'blob:x', selfieBlob: {} });
  assert.ok(b.includes('Selfie neu') && b.includes('remove-selfie'));
});

test('Eigenes: Hinweis zu Spirituose und Cocktail', () => {
  const h = Views.logSheetView({ category: 'bier', custom: true, name: '', abv: 5, sizeMl: 500, geo: {}, recent: [] },
    { usage: { points: 0, grams: 0 }, limits: { points: 15, grams: 100 }, recent: [] });
  assert.ok(h.includes('Spirituose nur pur') && h.includes('Cocktail'));
});

test('Dateien: Selfie-Eingabe, Symbole, Service-Worker-Version, Migration', () => {
  const idx = read('index.html');
  assert.ok(/<input id="selfie-file" type="file" accept="image\/\*" capture="user" hidden>/.test(idx));
  ['i-chat', 'i-send', 'i-selfie'].forEach(i => assert.ok(idx.includes('id="' + i + '"'), i));
  assert.ok(idx.includes('data-action="open-chat"'));
  assert.ok(/VERSION = 'runde-v\d+'/.test(read('sw.js')));
  const m = read('migration_paket17.sql');
  ['create table if not exists public.messages', 'enable row level security', 'function public.send_message', 'function public.delete_message',
   'Menge zu groß', 'delete from public.messages where group_id = p_group and user_id = p_user',
   'delete from public.messages where group_id = p_group and user_id = auth.uid()'].forEach(s => assert.ok(m.includes(s), s));
  assert.ok(!/grant (insert|update|delete)[^;]*messages/i.test(m));
  assert.ok(!/service_role/i.test(m + read('app.js')));
});

test('Chat ohne Netzdienste: kein Realtime, kein Push', () => {
  const app = read('app.js');
  assert.ok(!/\.channel\(|realtime|Notification\.requestPermission|pushManager/i.test(app));
});
