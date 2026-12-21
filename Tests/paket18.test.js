'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Logic = require('../logic.js');
const Views = require('../views.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f.endsWith('.sql') ? 'Supabase' : '', f), 'utf8');

const PREV = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/aa/mzaf_1.plus.aac.p.m4a';
const ART = 'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/aa/100x100bb.jpg';

test('Song-Links: nur Apple-Vorschau-Server mit https', () => {
  assert.ok(Logic.isSongUrl(PREV));
  assert.ok(Logic.isSongUrl('https://audio.itunes.apple.com/a/b.m4a'));
  assert.ok(Logic.isSongUrl('https://a1.mzstatic.com/a/b.m4a'));
  ['http://audio-ssl.itunes.apple.com/a.m4a', 'https://evil.com/audio-ssl.itunes.apple.com/a.m4a',
   'https://audio-ssl.itunes.apple.com.evil.com/a.m4a', 'javascript:alert(1)', 'https://audio-ssl.itunes.apple.com/a b',
   'https://audio-ssl.itunes.apple.com/a"b', 'https://audio-ssl.itunes.apple.com/' + 'a'.repeat(300), '', null, undefined, 5]
    .forEach(u => assert.ok(!Logic.isSongUrl(u), String(u).slice(0, 50)));
  assert.ok(Logic.isSongArt(ART));
  assert.ok(!Logic.isSongArt(PREV));
});

test('Startzeit wird auf 0 bis 20 begrenzt', () => {
  assert.strictEqual(Logic.clampSongStart(7), 7);
  assert.strictEqual(Logic.clampSongStart('12'), 12);
  assert.strictEqual(Logic.clampSongStart(-3), 0);
  assert.strictEqual(Logic.clampSongStart(99), 20);
  assert.strictEqual(Logic.clampSongStart('x'), 0);
  assert.strictEqual(Logic.clampSongStart(null), 0);
  assert.strictEqual(Logic.songTime(7), '0:07');
  assert.strictEqual(Logic.songTime(20), '0:20');
});

test('Apple-Suche: URL und Treffer', () => {
  const u = Logic.itunesSearchUrl('Queen & Bowie ä');
  assert.ok(u.startsWith('https://itunes.apple.com/search?'));
  assert.ok(u.includes('entity=song') && u.includes('term=Queen%20%26%20Bowie%20%C3%A4'));
  assert.ok(Logic.itunesSearchUrl('x'.repeat(200)).length < 200);
  const r = Logic.parseItunes({ results: [
    { trackName: 'A', artistName: 'B', previewUrl: PREV, artworkUrl100: ART },
    { trackName: 'Falsch', artistName: 'B', previewUrl: 'https://evil.com/a.m4a' },
    { trackName: '', artistName: 'B', previewUrl: PREV },
    { trackName: 'Ohne Cover', artistName: 'B', previewUrl: PREV, artworkUrl100: 'https://evil.com/x.jpg' },
    null, { trackName: 'Ohne Vorschau' }
  ] });
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].art, ART);
  assert.strictEqual(r[1].art, null);
  assert.deepStrictEqual(Logic.parseItunes(null), []);
  assert.deepStrictEqual(Logic.parseItunes({ results: 'x' }), []);
  assert.strictEqual(Logic.parseItunes({ results: [{ trackName: 'x'.repeat(200), previewUrl: PREV }] })[0].title.length, 80);
});

test('Song aus Getränk lesen und für den Server aufbereiten', () => {
  const d = { song_title: 'T', song_artist: 'A', song_url: PREV, song_art: ART, song_start: 9 };
  assert.deepStrictEqual(Logic.songFromDrink(d), { title: 'T', artist: 'A', url: PREV, art: ART, start: 9 });
  assert.strictEqual(Logic.songFromDrink({ song_url: null }), null);
  assert.strictEqual(Logic.songFromDrink({ song_title: 'T', song_url: 'https://evil.com/a.m4a' }), null);
  assert.strictEqual(Logic.songFromDrink(null), null);
  assert.strictEqual(Logic.songFromDrink(Object.assign({}, d, { song_art: 'https://evil.com/x.jpg' })).art, null);
  assert.deepStrictEqual(Logic.songArg({ title: 'T', artist: 'A', url: PREV, art: ART, start: 99 }).start, 20);
  assert.strictEqual(Logic.songArg(null), null);
  assert.strictEqual(Logic.songArg({ title: 'T', url: 'https://evil.com/a' }), null);
  assert.strictEqual(Logic.songLabel({ title: 'T', artist: 'A' }), 'T · A');
  assert.strictEqual(Logic.songLabel({ title: 'T', artist: '' }), 'T');
});

test('Serverfehler zum Song werden angezeigt', () => {
  assert.ok(Logic.knownServerMessage('Song ungültig'));
  assert.ok(Logic.knownServerMessage('Song braucht das Datenbank-Update (migration_paket18.sql). Song entfernen oder Update einspielen.'));
});

test('Song-Bereich beim Loggen: erst nach dem Foto, alles maskiert', () => {
  assert.strictEqual(Views.logSong({}), '');
  assert.ok(Views.logSong({ blob: {} }).includes('Song dazu'));
  const sel = Views.logSong({ blob: {}, song: { title: '<b>x</b>', artist: '"y"', url: PREV, art: ART, start: 5 }, songUi: { playing: true } });
  assert.ok(!/<b>x<\/b>/.test(sel) && sel.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(sel.includes('Stopp') && sel.includes('0:05') && sel.includes('max="20"'));
  assert.ok(Views.logSong({ blob: {}, song: { title: 't', artist: '', url: PREV, start: 0 }, songUi: {} }).includes('Anhören'));
  const open = Views.logSong({ blob: {}, songUi: { open: true, q: '"><script>', results: [] } });
  assert.ok(!/<script>/.test(open) && open.includes('Apple sieht deinen Suchbegriff'));
  const res = Views.songResults({ results: [{ title: '<i>t</i>', artist: 'a', url: PREV, art: ART }] });
  assert.ok(res.includes('&lt;i&gt;t') && res.includes('data-i="0"'));
  assert.ok(Views.songResults({ loading: true }).includes('Suche läuft'));
  assert.ok(Views.songResults({ error: 'Fehler!' }).includes('Fehler!'));
  assert.ok(Views.songResults({ searched: true, results: [] }).includes('Nichts gefunden'));
  assert.strictEqual(Views.songResults({}), '');
});

test('Dateien: Pille im Foto, Symbole, CSP, Service-Worker-Version, Migration', () => {
  const idx = read('index.html');
  assert.ok(idx.includes('id="lightbox-song"') && idx.includes('data-action="song-toggle"'));
  ['i-note', 'i-play', 'i-pause'].forEach(i => assert.ok(idx.includes('id="' + i + '"'), i));
  const csp = idx.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(/connect-src[^;]*https:\/\/itunes\.apple\.com/.test(csp), 'connect-src Apple');
  assert.ok(/media-src[^;]*https:\/\/audio-ssl\.itunes\.apple\.com/.test(csp), 'media-src Apple');
  assert.ok(/img-src[^;]*https:\/\/\*\.mzstatic\.com/.test(csp), 'img-src Cover');
  assert.ok(/script-src[^;]*https:\/\/itunes\.apple\.com/.test(csp) && !/unsafe-eval/.test(csp), 'Skript nur von Apple-Suche, kein eval');
  assert.ok(/default-src 'self'/.test(csp));
  assert.ok(/VERSION = 'runde-v30'/.test(read('sw.js')));
  const m = read('migration_paket18.sql');
  ['song_title', 'song_artist', 'song_url', 'song_art', 'song_start', 'drinks_song_chk', 'p_song jsonb default null', 'Song ungültig',
   'drop function if exists public.log_drink(uuid, text, text, numeric, integer, date, text, double precision, double precision, timestamptz)',
   'Menge zu groß'].forEach(s => assert.ok(m.includes(s), s));
  assert.ok(!/service_role/i.test(m + read('app.js')));
});

test('App: Song nur bei Bedarf mitsenden, keine Dauerabfragen, Skript nur als Such-Ersatzweg', () => {
  const app = read('app.js');
  assert.ok(/if \(item\.song\) args\.p_song = item\.song;/.test(app));
  assert.ok(/songs: 'on'/.test(app));
  assert.strictEqual((app.match(/createElement\('script'\)/g) || []).length, 1, 'nur der eine Ersatzweg legt ein Skript an');
  assert.ok(/src = url \+ '&callback='/.test(app) && /itunesSearchUrl/.test(app), 'Skript nur mit der Apple-Such-URL');
  assert.ok(/song_title,song_artist,song_url,song_art,song_start/.test(app));
});
