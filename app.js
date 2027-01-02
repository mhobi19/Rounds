/* Runde – App-Logik (Anmeldung, Daten laden, Kamera, Karte, Speichern). */
(function () {
  'use strict';

  var Logic = window.RundeLogic;
  var Views = window.RundeViews;
  var cfg = window.RUNDE_CONFIG || {};

  var BUCKET = 'drink-photos';
  var REFRESH_MS = 30000;
  var CONNECT_MS = 7000;
  var reconnecting = false;
  var PHOTO_TTL_MS = 50 * 60 * 1000;
  var TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  var DRINK_COLS = 'id,user_id,category,name,abv,volume_ml,alcohol_g,points,points_raw,party_day,photo_path,lat,lng,created_at,streak_x,song_title,song_artist,song_url,song_art,song_start,song_len,boost_p,edited_at,profiles!drinks_user_id_fkey(display_name),drink_flags(user_id)';

  var sb = null;
  var state = {
    session: null, uid: null, profile: null,
    groups: [], group: null, members: [], drinks: [], board: [], boards: {}, mapDrinks: [],
    loadedGroup: null, loadedAt: null, stale: false,
    today: { points: 0, grams: 0, count: 0 },
    tab: 'rank', period: 'heute', mapPeriod: 'woche', ranks: {}, credit: null, creditErr: null, creditBusy: false,
    now: new Date(), authMode: 'login', log: null, loadToken: 0, prefs: null, gsheet: null,
    pending: [], offline: false, server: false, recap: {}, rankMode: 'board', statsDrinks: null, statsError: null,
    feedMode: 'feed', galDrinks: null, galDay: null, galError: null, galMemories: null, wr: null, chat: null, unread: 0,
    person: null, pushHelp: false, platform: 'ios'
  };
  var CACHE_KEY = 'runde_cache';
  var flushing = false;
  var PREF_KEY = 'runde_device';
  var photoCache = {};
  var motionSnapshots = Object.create(null);
  var lastGeo = null;

  var KEEP_KEY = 'runde_keep';

  function keepFlag() {
    try { return localStorage.getItem(KEEP_KEY) !== '0'; } catch (e) { return true; }
  }

  var authStorage = {
    getItem: function (k) {
      try {
        var v = localStorage.getItem(k);
        return v !== null ? v : sessionStorage.getItem(k);
      } catch (e) { logError('Anmelde-Speicher lesen', e); return null; }
    },
    setItem: function (k, v) {
      try {
        if (keepFlag()) { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
        else { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
      } catch (e) { logError('Anmelde-Speicher schreiben', e); }
    },
    removeItem: function (k) {
      try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { logError('Anmelde-Speicher löschen', e); }
    }
  };

  function loadPrefs() {
    var d = { camera: 'auto', geo: 'ask', geoConsentVersion: 2, sound: 'on', songs: 'on', bg: window.RoundsBg ? window.RoundsBg.DEFAULT : 'aus' };
    try {
      if (!localStorage.getItem(PREF_KEY) && Logic.isIos({ ua: navigator.userAgent, platform: navigator.platform, touchPoints: navigator.maxTouchPoints })) d.camera = 'system';
    } catch (e) { logError('Standard-Kamera', e); }
    try {
      var raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o.camera === 'system') d.camera = 'system';
        if (o.geoConsentVersion === 2 && (o.geo === 'auto' || o.geo === 'off')) d.geo = o.geo;
        if (o.sound === 'off') d.sound = 'off';
        if (o.songs === 'off') d.songs = 'off';
        if (window.RoundsBg && window.RoundsBg.has(o.bg)) d.bg = o.bg;
      }
    } catch (e) { logError('Geräte-Einstellungen lesen', e); }
    return d;
  }

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(state.prefs)); }
    catch (e) { logError('Geräte-Einstellungen speichern', e); }
  }

  function permState(name) {
    if (!navigator.permissions || !navigator.permissions.query) return Promise.resolve('unknown');
    return navigator.permissions.query({ name: name }).then(function (r) { return r.state; }, function () { return 'unknown'; });
  }
  var map = null, mapEl = null, markerLayer = null, mapFitted = false;
  var cam = { stream: null, mode: 'drink' };
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  /* ---------- kleine Helfer ---------- */
  function bootMessage(text) {
    var b = $('boot');
    b.className = '';
    b.removeAttribute('aria-label');
    b.textContent = text;
    b.hidden = false;
  }

  function toast(msg, kind, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3200);
  }

  function setMsg(id, text, ok) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'msg' + (ok ? ' ok' : '');
    if (text && id === 'auth-msg') el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  function humanError(e) {
    var m = (e && e.message) ? String(e.message) : String(e || 'Unbekannter Fehler');
    if (Logic.serverFault(e)) return 'Server gerade nicht erreichbar. Bitte später nochmal versuchen.';
    if (/invalid login credentials/i.test(m)) return 'E-Mail oder Passwort falsch.';
    if (/email not confirmed/i.test(m)) return 'Bitte bestätige zuerst deine E-Mail über den Link, den wir dir geschickt haben.';
    if (/email signups are disabled/i.test(m)) return 'Registrieren mit E-Mail ist gerade nicht möglich.';
    if (/email logins are disabled/i.test(m)) return 'Anmelden mit E-Mail ist gerade nicht möglich.';
    if (/already registered|already been registered/i.test(m)) return 'Diese E-Mail ist schon registriert. Bitte anmelden.';
    if (/different from the old password/i.test(m)) return 'Das neue Passwort muss sich vom alten unterscheiden.';
    if (/password should be|weak password/i.test(m)) return 'Passwort zu schwach. Mindestens 8 Zeichen.';
    if (/email rate limit/i.test(m)) return 'Gerade gehen keine E-Mails mehr raus (Stundenlimit). Bitte in etwa einer Stunde noch einmal versuchen.';
    if (/only request this after/i.test(m)) return 'Bitte eine Minute warten und dann noch einmal versuchen.';
    if (/unable to validate email|invalid email/i.test(m)) return 'Diese E-Mail-Adresse ist ungültig.';
    if (/email rate limit|rate limit|too many/i.test(m)) return 'Zu viele Versuche. Bitte kurz warten.';
    if (/row-level security|violates row/i.test(m)) return 'Abgelehnt. Entweder 40 Fotos in 24 Stunden erreicht oder du bist nicht mehr in der Gruppe.';
    if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Keine Verbindung. Bitte Internet prüfen.';
    if (/jwt expired/i.test(m)) return 'Sitzung abgelaufen. Bitte neu anmelden.';
    if (/could not find the function|schema cache/i.test(m)) return 'Die Datenbank ist noch nicht aktualisiert. Die neueste migration_paket-Datei im Supabase SQL-Editor ausführen.';
    if (/maximum allowed size|payload too large/i.test(m)) return 'Das Foto ist zu groß.';
    if (/mime type/i.test(m)) return 'Nur Fotos (JPEG) sind erlaubt.';
    if (/^offline$/i.test(m)) return 'Keine Verbindung. Bitte Internet prüfen.';
    if (Logic.knownServerMessage(m)) return m;
    return 'Das hat nicht geklappt. Bitte später nochmal versuchen.';
  }

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    var b = new Uint8Array(16);
    window.crypto.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function configured() {
    return !!cfg.SUPABASE_URL && !!cfg.SUPABASE_ANON_KEY &&
      cfg.SUPABASE_URL.indexOf('DEIN-PROJEKT') === -1 && cfg.SUPABASE_ANON_KEY.indexOf('DEIN-') === -1;
  }

  function logError(where, e) {
    console.error('[Runde] ' + where + ':', e);
    noteError(where, e);
  }

  /* ---------- Fehlerüberwachung ---------- */
  /* Hier nie logError rufen und nichts anzeigen: Ein Fehler beim Melden endet still, sonst entsteht eine Schleife. */
  var ERR_KEY = 'runde_errors';
  var ERR_TICK_MS = 10000, ERR_GAP_MS = 60000, ERR_RETRY_MS = 300000;
  var errSeen = new WeakSet(), errMem = null, errBusy = false, errNext = 0;

  function readErrors() {
    if (errMem) return errMem;
    try { return Logic.errorList(JSON.parse(localStorage.getItem(ERR_KEY))); } catch (e) { return []; }
  }

  /* Speicher voll oder gesperrt: bis zum Schließen der App im Arbeitsspeicher. */
  function writeErrors(list) {
    try {
      if (list.length) localStorage.setItem(ERR_KEY, JSON.stringify(list));
      else localStorage.removeItem(ERR_KEY);
      errMem = null;
    } catch (e) { errMem = list; }
  }

  /* at: Datei und Zeile, nur bei Skriptfehlern. Derselbe Fehler zählt einmal, auch wenn ihn mehrere Stellen sehen. */
  function noteError(where, e, at) {
    try {
      if (e && typeof e === 'object') {
        if (errSeen.has(e)) return;
        errSeen.add(e);
      }
      var entry = Logic.errorEntry(where, e, Object.assign({
        base: location.origin, version: window.RoundsNotes.latest(), offline: navigator.onLine === false,
        status: justBad() ? state.badStatus : 0
      }, at));
      if (entry) writeErrors(Logic.addError(readErrors(), entry));
    } catch (err) { /* still */ }
  }

  async function sendErrors() {
    if (errBusy || !sb || !state.session || state.offline || navigator.onLine === false || Date.now() < errNext) return;
    // Läuft die Sitzung gleich ab, würde die Meldung sie erneuern. Das macht die Bibliothek selbst.
    if (state.session.expires_at * 1000 < Date.now() + 120000) return;
    var sent = readErrors();
    if (!sent.length) return;
    errBusy = true;
    try {
      var r = await sb.rpc('report_errors', { p_errors: sent });
      if (!r.error) writeErrors(Logic.dropSent(readErrors(), sent));
      // Funktion fehlt noch: erst nach dem nächsten Öffnen wieder versuchen.
      errNext = !r.error ? Date.now() + ERR_GAP_MS : r.error.code === 'PGRST202' ? Infinity : Date.now() + ERR_RETRY_MS;
    } catch (e) { errNext = Date.now() + ERR_RETRY_MS; }
    errBusy = false;
  }

  window.addEventListener('error', function (e) {
    noteError('Skriptfehler', e.error || e.message, { file: e.filename || '', line: e.lineno });
  });
  setInterval(sendErrors, ERR_TICK_MS);

  /* ---------- Start ---------- */
  var lastCsp = null;
  document.addEventListener('securitypolicyviolation', function (e) {
    lastCsp = { uri: String(e.blockedURI || ''), dir: String(e.violatedDirective || ''), pol: ((String(e.originalPolicy || '').match(/script-src[^;]*/) || [''])[0]).slice(0, 160), t: Date.now() };
    logError('Von der Sicherheitsregel blockiert', new Error(e.blockedURI + ' (' + e.violatedDirective + ')'));
  });

  async function init() {
    state.prefs = loadPrefs();
    startBackground();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(function (e) { logError('Service Worker', e); });
    }
    if (!configured()) {
      bootMessage('Einrichtung fehlt: Trage in config.js deine Supabase-URL und den Key ein (siehe SETUP.md).');
      return;
    }
    try {
      if (!keepFlag() && !sessionStorage.getItem('runde_alive')) clearCache();
      sessionStorage.setItem('runde_alive', '1');
    } catch (e) { logError('Sitzungsmarke', e); }
    var cache = readCache();
    var libOk = !!(window.supabase && window.supabase.createClient);
    if (!libOk && !cache) {
      bootMessage('Eine Bibliothek konnte nicht geladen werden. Bitte Internet prüfen und neu laden.');
      return;
    }
    bindEvents();
    if (libOk) {
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: authStorage },
        global: { fetch: watchedFetch }
      });
      sb.auth.onAuthStateChange(function (event, session) {
        state.session = session;
        if (event === 'SIGNED_OUT') { forgetAccount(); setTimeout(showAuth, 0); }
      });
    }
    var rec = readRecoveryLink();
    try {
      if (rec) {
        await handleRecovery(rec);
      } else if (cache && (!libOk || navigator.onLine === false)) {
        await enterOffline(cache);
      } else {
        await connect();
      }
    } catch (e) {
      logError('init', e);
      var c2 = readCache();
      if (c2 && Logic.isNetworkError(e)) { await enterOffline(c2, e); }
      else { showAuth(); setMsg('auth-msg', humanError(e)); }
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstall = e;
      if (state.group && state.tab === 'rank' && !state.log) render(true);
    });
    window.addEventListener('appinstalled', function () { deferredInstall = null; dismissInstall(); if (state.group) render(true); });
    window.addEventListener('online', function () {
      if (state.offline) leaveOffline().then(function () { flushQueue(false); });
      else {
        if (state.session && state.group && !state.log) refreshGroupData(true);
        flushQueue(false);
      }
    });
    window.addEventListener('offline', function () { noteFail(); if (state.uid && state.group) fallBack(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (state.offline) { render(true); if (navigator.onLine !== false) leaveOffline(); }
      else if (state.pending.length) flushQueue(false);
      else flushCounters();
    });
    $('boot').hidden = true;
    setInterval(function () {
      if (document.hidden || !state.session || !state.group || state.log || !$('camera').hidden) return;
      refreshGroupData(true);
    }, REFRESH_MS);
    setInterval(function () {
      if (state.offline) {
        if (document.hidden) return;
        render(true);
        if (navigator.onLine !== false) leaveOffline();
      }
      else if (state.pending.some(function (i) { return !i.failed; })) flushQueue(false);
      else flushCounters();
    }, 45000);
  }

  /* Merkt sich gestörte Antworten: Die Bibliothek versucht es still weiter, bis die Zeit um ist. Die Fehlermeldung zählt nicht mit. */
  function watchedFetch(url, opts) {
    if (/\/rpc\/report_errors$/.test(String(url))) return fetch(url, opts);
    return fetch(url, opts).then(function (r) {
      state.badAt = r.status >= 500 ? Date.now() : 0;
      state.badStatus = r.status;
      return r;
    }, function (e) { state.badAt = 0; throw e; });
  }

  function withTimeout(promise, ms) {
    var timer;
    return Promise.race([
      promise,
      new Promise(function (_, rej) { timer = setTimeout(function () { rej(Object.assign(new Error('Failed to fetch (Zeitüberschreitung)'), { server: justBad() })); }, ms); })
    ]).finally(function () { clearTimeout(timer); });
  }

  async function readSession() {
    var res = await withTimeout(sb.auth.getSession(), CONNECT_MS);
    if (res.error && Logic.isNetworkError(res.error)) throw res.error;
    return res.data && res.data.session;
  }

  /* Zwei Versuche, erst danach gilt die Verbindung als weg. */
  async function connect() {
    for (var attempt = 1; ; attempt++) {
      try {
        state.session = await readSession();
        if (state.session) await enterApp();
        else { clearCache(); showAuth(); }
        return;
      } catch (e) {
        if (attempt >= 2 || navigator.onLine === false || !Logic.isNetworkError(e)) throw e;
        logError('Verbinden, Versuch ' + attempt, e);
        await new Promise(function (done) { setTimeout(done, 3000); });
      }
    }
  }

  /* ---------- Anmeldung ---------- */
  function showAuth() {
    hideConsent();
    state.consentAsked = null;
    if (window.RoundsTutorial) window.RoundsTutorial.stop();
    $('screen-app').hidden = true;
    document.body.setAttribute('data-scene', 'auth');
    var a = $('screen-auth');
    var previous = a.hidden ? null : captureSegPositions(a);
    a.innerHTML = Views.authView(state.authMode);
    a.hidden = false;
    slideSegIndicators(a, previous);
    try { if (window.RoundsDots) window.RoundsDots.hero($('dots-hero')); } catch (e) { logError('Startseite Punkte', e); }
    closeSheet();
  }

  var authFails = 0;
  var authLockUntil = 0;
  var forgotLockUntil = 0;

  function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }

  function readRecoveryLink() {
    var h = location.hash || '';
    if (h.length < 2) return null;
    var p = new URLSearchParams(h.slice(1));
    var out = null;
    if (p.get('type') === 'recovery' && p.get('access_token') && p.get('refresh_token')) {
      out = { at: p.get('access_token'), rt: p.get('refresh_token') };
    } else if (p.get('error') || p.get('error_code')) {
      out = { error: p.get('error_code') || p.get('error') };
    }
    if (out) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { logError('Adresse bereinigen', e); }
    }
    return out;
  }

  async function handleRecovery(rec) {
    var expired = 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere hier einen neuen an.';
    if (rec.error || !sb) { state.authMode = 'forgot'; showAuth(); setMsg('auth-msg', expired); return; }
    try {
      var r = await sb.auth.setSession({ access_token: rec.at, refresh_token: rec.rt });
      if (r.error) throw r.error;
      state.session = r.data.session;
      state.authMode = 'recover';
      showAuth();
    } catch (e) {
      logError('Wiederherstellungs-Link', e);
      state.authMode = 'forgot';
      showAuth();
      setMsg('auth-msg', Logic.isNetworkError(e) ? humanError(e) : expired);
    }
  }

  async function onForgotSubmit(form) {
    var email = String(new FormData(form).get('email') || '').trim();
    var btn = form.querySelector('button[type=submit]');
    setMsg('auth-msg', '');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setMsg('auth-msg', 'Bitte eine gültige E-Mail eingeben.'); shake(form); return; }
    if (Date.now() < forgotLockUntil) { setMsg('auth-msg', 'Bitte ' + Math.ceil((forgotLockUntil - Date.now()) / 1000) + ' Sekunden warten, bevor du noch einen Link anforderst.'); return; }
    if (!sb || navigator.onLine === false) { setMsg('auth-msg', 'Keine Verbindung. Bitte Internet prüfen.'); return; }
    btn.disabled = true;
    try {
      var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
      if (r.error) throw r.error;
      forgotLockUntil = Date.now() + 60000;
      setMsg('auth-msg', 'Wenn es ein Konto mit dieser E-Mail gibt, ist ein Link unterwegs. Schau auch im Spam-Ordner nach. Öffne ihn auf dem Gerät, auf dem du Rounds nutzt.', true);
    } catch (e) {
      logError('Passwort vergessen', e);
      setMsg('auth-msg', humanError(e));
      shake(form);
    } finally {
      btn.disabled = false;
    }
  }

  async function onRecoverSubmit(form) {
    var fd = new FormData(form);
    var pw = String(fd.get('password') || ''), pw2 = String(fd.get('password2') || '');
    var btn = form.querySelector('button[type=submit]');
    setMsg('auth-msg', '');
    function fail(text, field) {
      setMsg('auth-msg', text);
      var f = field && form.querySelector('[name=' + field + ']');
      if (f) f.setAttribute('aria-invalid', 'true');
      shake(form);
    }
    form.querySelectorAll('[aria-invalid]').forEach(function (i) { i.removeAttribute('aria-invalid'); });
    var email = state.session && state.session.user ? String(state.session.user.email || '') : '';
    if (pw.length < 8) { fail('Passwort: mindestens 8 Zeichen.', 'password'); return; }
    if (pw !== pw2) { fail('Die beiden Passwörter sind nicht gleich.', 'password2'); return; }
    if (Logic.weakPassword(pw, email, '')) { fail('Dieses Passwort ist zu leicht zu erraten. Nimm etwas Längeres, ohne Zahlenreihe oder Namen.', 'password'); return; }
    if (!sb || !state.session) { fail('Der Link ist nicht mehr gültig. Bitte einen neuen anfordern.'); return; }
    btn.disabled = true;
    try {
      var r = await sb.auth.updateUser({ password: pw });
      if (r.error) throw r.error;
      state.authMode = 'login';
      toast('Passwort geändert.', 'good');
      await enterApp();
    } catch (e) {
      logError('Neues Passwort', e);
      fail(humanError(e), 'password');
    } finally {
      btn.disabled = false;
    }
  }

  /* Meldungen zur Adresse selbst gelten nicht mehr, sobald sie geändert wird. */
  var MAIL_MSG = /^Diese E-Mail/;
  function mailChanged(input) {
    var m = $('auth-msg');
    if (!m || !MAIL_MSG.test(m.textContent)) return;
    setMsg('auth-msg', '');
    input.removeAttribute('aria-invalid');
  }

  async function onAuthSubmit(form) {
    var mode = form.getAttribute('data-mode');
    var fd = new FormData(form);
    var email = String(fd.get('email') || '').trim();
    var pw = String(fd.get('password') || '');
    var btn = form.querySelector('button[type=submit]');
    setMsg('auth-msg', '');
    form.querySelectorAll('[aria-invalid]').forEach(function (i) { i.removeAttribute('aria-invalid'); });
    function fail(text, field) {
      setMsg('auth-msg', text);
      var f = field && form.querySelector('[name=' + field + ']');
      if (f) f.setAttribute('aria-invalid', 'true');
      shake(form);
    }
    if (!email || !pw) { fail('Bitte E-Mail und Passwort eingeben.', !email ? 'email' : 'password'); return; }
    if (mode === 'login' && Date.now() < authLockUntil) {
      fail('Zu viele Versuche. Bitte ' + Math.ceil((authLockUntil - Date.now()) / 1000) + ' Sekunden warten.', 'password');
      return;
    }
    if (mode === 'signup') {
      var name = String(fd.get('name') || '').trim();
      if (name.length < 2 || name.length > 24) { fail('Name: 2 bis 24 Zeichen.', 'name'); return; }
      if (pw.length < 8) { fail('Passwort: mindestens 8 Zeichen.', 'password'); return; }
      if (Logic.weakPassword(pw, email, name)) { fail('Dieses Passwort ist zu leicht zu erraten. Nimm etwas Längeres, ohne Zahlenreihe oder Namen.', 'password'); return; }
      if (!fd.get('adult')) { fail('Die App ist nur für Personen ab 18.', 'adult'); return; }
    }
    try { localStorage.setItem(KEEP_KEY, fd.get('keep') ? '1' : '0'); } catch (e) { logError('Angemeldet bleiben speichern', e); }
    btn.disabled = true;
    try {
      var r;
      if (mode === 'signup') {
        r = await sb.auth.signUp({ email: email, password: pw, options: { data: { display_name: String(fd.get('name')).trim() } } });
        if (r.error) throw r.error;
        if (!r.data.session) {
          setMsg('auth-msg', 'Fast geschafft: Bestätige deine E-Mail über den Link, den wir dir geschickt haben, und melde dich dann an.', true);
          return;
        }
      } else {
        r = await sb.auth.signInWithPassword({ email: email, password: pw });
        if (r.error) throw r.error;
        authFails = 0;
      }
      state.session = r.data.session;
      await enterApp();
    } catch (e) {
      logError('Anmeldung', e);
      if (mode === 'login') {
        authFails++;
        if (authFails >= 5) { authFails = 0; authLockUntil = Date.now() + 30000; }
      }
      var text = humanError(e);
      // Nur wenn die Anmeldung selbst abgelehnt wurde, kann es am Passwort liegen.
      var refused = r && r.error && !Logic.isNetworkError(e) && !Logic.serverFault(e);
      fail(text, MAIL_MSG.test(text) ? 'email' : mode === 'login' && refused ? 'password' : null);
    } finally {
      btn.disabled = false;
    }
  }

  async function enterApp() {
    var uid = state.session.user.id;
    if (state.uid !== uid) resetGroup();
    var known = readCache();
    if (known && known.uid !== uid) clearCache();
    state.uid = uid;
    var p = await withTimeout(sb.from('profiles').select('id,display_name').eq('id', state.uid).maybeSingle(), CONNECT_MS);
    if (state.uid !== uid) return;
    if (p.error) throw loadError(p);
    if (!p.data) throw new Error('Profil nicht gefunden. Prüfe, ob schema.sql komplett gelaufen ist.');
    state.profile = p.data;
    await withTimeout(loadGroups(), CONNECT_MS);
    if (state.uid !== uid) return;
    state.offline = false;
    var saved = null;
    try { saved = localStorage.getItem('runde_group'); } catch (e) { logError('localStorage lesen', e); }
    state.group = state.groups.filter(function (g) { return g.id === saved; })[0] || state.groups[0] || null;
    if ($('screen-app').hidden) state.tab = 'rank';
    $('screen-auth').hidden = true;
    $('screen-app').hidden = false;
    renderGroupSelect();
    await refreshPending();
    render(false);
    $('boot').hidden = true;
    await refreshGroupData(false);
    flushQueue(false);
  }

  /* Server kurz gestört (5xx) gilt wie kein Netz: Anmeldung und Stand bleiben. */
  function loadError(r) { return r.status >= 500 ? Object.assign(new Error('offline'), { server: true, status: r.status }) : r.error; }

  async function loadGroups() {
    var uid = state.uid;
    var cols = 'id,name,invite_code,daily_limit,alcohol_limit_g,streak_on';
    var r = await sb.from('group_members').select('role,groups(' + cols + ',image_path)').eq('user_id', state.uid);
    if (r.error && /image_path/.test(String(r.error.message))) {
      logError('Gruppenbild: migration_paket47.sql fehlt', r.error);
      r = await sb.from('group_members').select('role,groups(' + cols + ')').eq('user_id', state.uid);
    }
    if (r.error) throw loadError(r);
    if (state.uid !== uid) return;
    state.groups = (r.data || []).filter(function (x) { return x.groups; }).map(function (x) {
      var g = x.groups;
      return { id: g.id, name: g.name, invite_code: g.invite_code, daily_limit: g.daily_limit, alcohol_limit_g: g.alcohol_limit_g, streak_on: !!g.streak_on, image_path: g.image_path || null, role: x.role };
    });
    state.groups.sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });
    if (state.group) {
      state.group = state.groups.filter(function (g) { return g.id === state.group.id; })[0] || null;
    }
    saveCache();
    purgeStands(state.groups);
  }

  function saveCache() {
    if (!state.uid || !state.profile) return;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: state.uid, name: state.profile.display_name, groups: state.groups }));
    } catch (e) { logError('Cache speichern', e); }
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var c = JSON.parse(raw);
      return c && c.uid && Array.isArray(c.groups) ? c : null;
    } catch (e) { logError('Cache lesen', e); return null; }
  }

  function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch (e) { logError('Cache löschen', e); }
    purgeStands([]);
  }

  /* ---------- Letzter Stand je Gruppe für ohne Netz ---------- */
  /* localStorage wie runde_cache: Schreiben ist synchron, nach dem Abmelden läuft also nichts nach. */
  var STAND_PREFIX = 'runde_stand_';

  function standKey(gid) { return STAND_PREFIX + state.uid + '_' + gid; }

  function purgeStands(groups) {
    var keep = groups.map(function (g) { return standKey(g.id); });
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(STAND_PREFIX) === 0 && keep.indexOf(k) === -1) localStorage.removeItem(k);
      });
    } catch (e) { logError('Stand löschen', e); }
  }

  function readStand(gid) {
    try { return Logic.parseStand(localStorage.getItem(standKey(gid))); }
    catch (e) { logError('Stand lesen', e); return null; }
  }

  function saveStand() {
    if (!state.uid || !state.group || state.loadedGroup !== state.group.id || !state.loadedAt) return;
    try {
      localStorage.setItem(standKey(state.group.id), JSON.stringify(Logic.packStand({
        at: state.loadedAt, drinks: state.drinks, members: state.members, boards: state.boards, today: state.today,
        days: state.feed && state.feed.gid === state.group.id ? state.feed.days : []
      })));
    } catch (e) { logError('Stand speichern', e); }
  }

  /* Kein frischer Stand zu bekommen: Geladenes bleibt stehen, sonst gilt der gespeicherte Stand. */
  function showStand() {
    if (!state.group) return;
    var gid = state.group.id;
    state.stale = true;
    if (state.loadedGroup === gid) return;
    var s = readStand(gid);
    state.loadedGroup = gid;
    state.loadedAt = s ? s.at : null;
    state.drinks = s ? s.drinks : null;
    state.members = s ? s.members : [];
    state.boards = s ? s.boards : {};
    state.today = (s && s.today) || { points: 0, grams: 0, count: 0 };
    state.feed = s ? { gid: gid, days: s.days, open: {} } : null;
  }

  function fallBack() {
    var known = !!state.group && state.loadedGroup === state.group.id;
    showStand();
    render(known);
  }

  function justBad() { return Date.now() - (state.badAt || 0) < CONNECT_MS; }

  /* Woran der letzte Versuch gescheitert ist, steuert nur die Texte. Ohne e: Zeit abgelaufen. */
  function noteFail(e) {
    state.server = navigator.onLine !== false && (e ? Logic.serverAnswered(e) : justBad());
  }

  /* Meldung beim Laden: passt zum Hinweiskasten. Abgelaufene Sitzung geht vor, da muss man selbst etwas tun. */
  function loadText(e) {
    return Logic.netText({ server: Logic.serverAnswered(e) && !/jwt expired/i.test(String(e.message)) }, humanError(e));
  }

  /* Vor jeder Anzeige: Rangliste passend zum Zeitraum, „heute“ nie von einem früheren Abend. */
  function syncStand() {
    state.now = new Date();
    if (state.today.day && state.today.day !== Logic.partyDay(state.now)) state.today = { points: 0, grams: 0, count: 0 };
    var b = Logic.standBoard(state.boards, state.period, state.now);
    state.board = b ? b.rows : null;
    state.boardAt = b ? b.at : null;
  }

  function resetGroup() {
    state.members = []; state.drinks = []; state.board = []; state.boards = {}; state.mapDrinks = [];
    state.feed = null; state.loadedGroup = null; state.loadedAt = null; state.stale = false;
    state.statsDrinks = null; state.statsError = null;
    state.galDrinks = null; state.galMemories = null; state.galDay = null; state.galError = null;
    state.today = { points: 0, grams: 0, count: 0 };
    state.unread = 0;
    state.lastMsg = null;
  }

  function forgetAccount() {
    boardSpot = null;
    state.loadToken++;
    state.session = null; state.uid = null; state.profile = null; state.group = null; state.groups = []; state.pending = [];
    state.offline = false; state.server = false; state.recap = {}; state.night = null; state.credit = null; state.ranks = {}; state.extras = {};
    resetGroup();
    clearCache();
    $('view').innerHTML = '';
  }

  async function enterOffline(c, e) {
    state.uid = c.uid;
    state.profile = { id: c.uid, display_name: c.name };
    state.groups = c.groups;
    var saved = null;
    try { saved = localStorage.getItem('runde_group'); } catch (e) { logError('localStorage lesen', e); }
    state.group = state.groups.filter(function (g) { return g.id === saved; })[0] || state.groups[0] || null;
    state.tab = 'rank';
    state.offline = true;
    noteFail(e);
    showStand();
    $('screen-auth').hidden = true;
    $('screen-app').hidden = false;
    renderGroupSelect();
    await refreshPending();
    render(false);
    askConsent();
  }

  async function leaveOffline() {
    if (!sb) { state.offline = true; return; }
    if (reconnecting) return;
    reconnecting = true;
    var token = state.loadToken;
    try {
      var session = await readSession();
      // Inzwischen abgemeldet: die alte Sitzung nicht wieder aufnehmen.
      if (token !== state.loadToken) return;
      state.session = session;
      if (!state.session) { forgetAccount(); showAuth(); return; }
      await enterApp();
    } catch (e) {
      logError('Wieder online', e);
      var before = state.server;
      noteFail(e);
      if (state.uid) {
        state.offline = true;
        if (state.server !== before) render(true);
      }
    } finally {
      reconnecting = false;
    }
  }

  /* ---------- Offline-Warteschlange ---------- */
  async function refreshPending() {
    var list = [];
    try { list = await window.RundeQueue.all(); } catch (e) { logError('Warteschlange lesen', e); }
    (state.pending || []).forEach(function (i) { if (i.thumb) URL.revokeObjectURL(i.thumb); });
    state.pending = list.filter(function (i) { return i.userId === state.uid; }).map(function (i) {
      return { id: i.id, userId: i.userId, groupId: i.groupId, partyDay: i.partyDay, path: i.path, drink: i.drink, takenAt: i.takenAt || null, failed: i.failed || null, thumb: i.blob ? URL.createObjectURL(i.blob) : null };
    });
  }

  function dropPending(items) {
    items.forEach(function (i) { if (i.thumb) URL.revokeObjectURL(i.thumb); });
    state.pending = state.pending.filter(function (i) { return items.indexOf(i) === -1; });
  }

  /* Ging nur die Antwort verloren, steht das Getränk schon auf dem Server: dann wartet es nicht mehr. */
  function settleSent(rows) {
    var done = Logic.sentPending(state.pending, rows);
    dropPending(done);
    done.forEach(function (i) {
      window.RundeQueue.remove(i.id).catch(function (e) { logError('Warteschlange aufräumen', e); });
    });
  }

  async function sendDrink(item) {
    var up = await sb.storage.from(BUCKET).upload(item.path, item.blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '3600' });
    if (up.error && String(up.error.statusCode) !== '409' && !/already exists|duplicate/i.test(String(up.error.message))) {
      if (!Logic.serverFault(up.error) && /row-level security/i.test(String(up.error.message))) throw new Error('Foto abgelehnt: 40 Fotos in 24 Stunden erreicht, oder du bist nicht mehr in der Gruppe.');
      throw up.error;
    }
    var args = {
      p_group: item.groupId,
      p_category: item.drink.category,
      p_name: item.drink.name,
      p_abv: item.drink.abv,
      p_volume_ml: item.drink.volume_ml,
      p_party_day: item.partyDay,
      p_photo_path: item.path,
      p_lat: item.lat,
      p_lng: item.lng,
      p_taken_at: item.takenAt
    };
    if (item.song) args.p_song = item.song;
    // log_drink_once zählt dasselbe Foto nur einmal (migration_paket34.sql), sonst altes log_drink.
    var r = await sb.rpc('log_drink_once', args);
    if (r.error && r.error.code === 'PGRST202') {
      logError('Doppel-Schutz fehlt (migration_paket34.sql)', r.error);
      r = await sb.rpc('log_drink', args);
    }
    // Auch eine gestörte Datenbank (503) nennt den „schema cache“.
    if (r.error && !(r.status >= 500) && item.song && chatTableMissing(r.error)) {
      var se = new Error('Song braucht das Datenbank-Update (migration_paket18.sql). Song entfernen oder Update einspielen.');
      se.code = 'SONG_DB';
      throw se;
    }
    if (r.error) throw Logic.answerError(r);
    return r.data || {};
  }

  /* Nach einem 5xx endet der Durchlauf, und der Eintrag kommt beim nächsten Mal zuletzt dran. So hält er die anderen nicht auf. */
  var faultedAt = {};
  function faultedLast(a, b) { return (faultedAt[a.id] || 0) - (faultedAt[b.id] || 0); }

  /* Während des Sendens verworfen: nicht mehr senden und nicht wieder ablegen. */
  var discarded = {};

  async function flushQueue(manual) {
    flushCounters();
    if (manual && state.offline) { toast(Logic.netText(state, 'Noch kein Netz.'), 'bad'); return; }
    if (flushing || !sb || !state.session || state.offline) return;
    if (navigator.onLine === false) { if (manual) toast('Noch kein Netz.', 'bad'); return; }
    flushing = true;
    var sent = 0, pts = 0, capped = 0;
    try {
      var list = await window.RundeQueue.all();
      list.sort(faultedLast);
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (item.userId !== state.uid || item.failed || discarded[item.id]) continue;
        try {
          // Ohne gültige Anmeldung würde der Server ablehnen und das Getränk bliebe als Fehler liegen.
          if (!(await readSession()) || state.uid !== item.userId) break;
          if (discarded[item.id]) continue;
          var res = await sendDrink(item);
          dropPending(state.pending.filter(function (p) { return p.id === item.id; }));
          await window.RundeQueue.remove(item.id);
          sent++;
          pts += Number(res.points) || 0;
          if (res.capped) capped++;
        } catch (e) {
          if (state.uid !== item.userId) break;
          if (Logic.canWait(e)) {
            var fault = Logic.serverFault(e);
            if (fault) faultedAt[item.id] = Date.now();
            logError('Warteschlange: ' + (fault ? 'Server gestört' : 'kein Netz'), e);
            noteFail(e);
            break;
          }
          if (/could not find the function|schema cache|PGRST20/i.test(String((e && e.message) || '') + String((e && e.code) || ''))) {
            logError('Warteschlange: Datenbank-Update fehlt', e);
            if (manual) toast('Die Datenbank ist noch nicht aktualisiert (migration_paket3.sql). Das Getränk bleibt gespeichert.', 'bad', 6000);
            break;
          }
          logError('Warteschlange: Getränk abgelehnt', e);
          item.failed = humanError(e);
          await window.RundeQueue.update(item);
          if (discarded[item.id]) await window.RundeQueue.remove(item.id);
        }
      }
    } catch (e) {
      logError('Warteschlange', e);
    } finally {
      flushing = false;
    }
    await refreshPending();
    if (sent) {
      toast(sent + (sent === 1 ? ' Getränk' : ' Getränke') + ' hochgeladen, +' + Logic.points(pts) + (capped ? ' (Limit erreicht)' : ''), 'good', 4800);
      await refreshGroupData(false);
    } else {
      render(true);
    }
  }

  /* ---------- Zähler: Zigarette, Snus, Kotzen ---------- */
  var CQ_PREFIX = 'runde_counterq_';
  var flushingCounters = false;

  function readCounterQueue() {
    try {
      var raw = localStorage.getItem(CQ_PREFIX + state.uid);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { logError('Zähler-Warteschlange lesen', e); return []; }
  }

  function writeCounterQueue(list) {
    if (list.length) localStorage.setItem(CQ_PREFIX + state.uid, JSON.stringify(list));
    else localStorage.removeItem(CQ_PREFIX + state.uid);
  }

  function counterArgs(item) {
    return { p_group: item.groupId, p_kind: item.kind, p_party_day: item.partyDay, p_id: item.id, p_photo_path: item.path || null, p_taken_at: item.takenAt };
  }

  function counterViewData() {
    var cs = state.cs;
    var gid = cs.gid;
    return {
      sum: Logic.countersSummary(cs.rows, Logic.partyDay(new Date())),
      busy: cs.busy, error: cs.error,
      queued: readCounterQueue().filter(function (i) { return i.groupId === gid; }).length,
      offline: !!state.offline || navigator.onLine === false, server: state.server
    };
  }

  function renderCounters() {
    if (!state.cs) return;
    var s = $('sheet');
    var body = s.querySelector('.sheet-body');
    var scroll = body ? body.scrollTop : 0;
    s.innerHTML = Views.counterSheetView(counterViewData());
    showSheet(s);
    document.body.style.overflow = 'hidden';
    var nb = s.querySelector('.sheet-body');
    if (nb) nb.scrollTop = scroll;
  }

  async function loadCounters() {
    var cs = state.cs;
    if (!cs) return;
    var queued = readCounterQueue().filter(function (i) { return i.groupId === cs.gid; }).map(function (i) {
      return { kind: i.kind, party_day: i.partyDay, points: 0 };
    });
    if (!sb || state.offline || navigator.onLine === false) {
      cs.rows = queued; cs.loaded = true; renderCounters(); return;
    }
    var r = await sb.from('counters').select('kind,party_day,points').eq('group_id', cs.gid).eq('user_id', state.uid)
      .order('created_at', { ascending: false }).limit(5000);
    if (state.cs !== cs) return;
    if (r.error) { logError('Zähler laden', r.error); cs.error = humanError(r.error); cs.rows = queued; }
    else { cs.error = null; cs.rows = queued.concat(r.data || []); }
    cs.loaded = true;
    renderCounters();
  }

  async function openCounters() {
    if (state.health === 'off') { toast('Zähler sind aus. Einschalten unter Gruppe, Mein Profil & Gerät.'); return; }
    if (!state.group) { toast('Erst eine Gruppe erstellen oder beitreten.'); return; }
    var gid = state.group.id;
    closeSheet();
    state.cs = { gid: gid, rows: [], loaded: false, busy: false, error: null, kind: null };
    renderCounters();
    await loadCounters();
  }

  async function flushCounters() {
    if (flushingCounters || !sb || !state.session || state.offline || !state.uid) return;
    if (navigator.onLine === false) return;
    var uid = state.uid;
    // Nur die Reihenfolge beim Senden. Gespeichert bleibt sie, „Minus“ nimmt den neuesten.
    var list = readCounterQueue().sort(faultedLast);
    if (!list.length) return;
    flushingCounters = true;
    var done = {}, sent = 0, stop = false;
    try {
      for (var i = 0; i < list.length && !stop; i++) {
        var item = list[i];
        try {
          // Ohne gültige Anmeldung würde der Server ablehnen und der Zähler wäre weg.
          if (!(await readSession()) || state.uid !== uid) break;
          var r = await sb.rpc('log_counter', counterArgs(item));
          if (r.error) throw Logic.answerError(r);
          done[item.id] = true; sent++;
        } catch (e) {
          if (state.uid !== uid) break;
          if (Logic.canWait(e)) {
            var fault = Logic.serverFault(e);
            if (fault) faultedAt[item.id] = Date.now();
            logError('Zähler-Warteschlange: ' + (fault ? 'Server gestört' : 'kein Netz'), e);
            noteFail(e); stop = true;
          }
          else if (/could not find the function|schema cache|PGRST20/i.test(String((e && e.message) || '') + String((e && e.code) || ''))) {
            logError('Zähler-Warteschlange: Datenbank-Update fehlt (migration_paket15.sql)', e); stop = true;
          } else { logError('Zähler-Warteschlange: abgelehnt', e); done[item.id] = true; }
        }
      }
      // Konto gewechselt: Die Liste gehört jetzt jemand anderem. Schon Gesendetes erkennt der Server später an der ID.
      if (state.uid !== uid) return;
      writeCounterQueue(readCounterQueue().filter(function (i) { return !done[i.id]; }));
    } catch (e) {
      logError('Zähler-Warteschlange', e);
    } finally {
      flushingCounters = false;
    }
    if (sent) {
      if (state.cs) await loadCounters();
      refreshGroupData(true);
    }
  }

  async function addCounter(kind, file) {
    var cs = state.cs;
    if (!cs || cs.busy || !state.group || !Logic.counterDef(kind)) return;
    var gid = state.group.id;
    var item = { id: uuid(), kind: kind, groupId: gid, userId: state.uid, partyDay: Logic.partyDay(new Date()), takenAt: new Date().toISOString() };
    var offline = navigator.onLine === false || !!state.offline;
    if (file && offline) { toast(Logic.netText(state, 'Fotos brauchen Netz. Zähl ohne Foto oder versuch es später.', 'Server gerade nicht erreichbar. Zähl ohne Foto oder versuch es später.'), 'bad', 5000); return; }
    cs.busy = true; cs.error = null;
    renderCounters();
    try {
      if (offline) throw Logic.offlineError(state);
      await readSession(); // Anmeldedienst gestört: gilt wie kein Netz, sonst käme eine Ablehnung
      if (file) {
        var blob = await fileToBlob(file);
        item.path = gid + '/' + state.uid + '/' + uuid() + '.jpg';
        var up = await sb.storage.from(BUCKET).upload(item.path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '3600' });
        if (up.error && String(up.error.statusCode) !== '409' && !/already exists|duplicate/i.test(String(up.error.message))) throw up.error;
      }
      var r = await sb.rpc('log_counter', counterArgs(item));
      if (r.error) throw Logic.answerError(r);
      var res = r.data || {};
      var def = Logic.counterDef(kind);
      cs.rows.unshift({ kind: kind, party_day: item.partyDay, points: Number(res.points) || 0 });
      if (def.points > 0 && Number(res.points) <= 0) toast('Zähler-Limit für heute erreicht: gezählt, aber ohne Punkte.', null, 4200);
      else if (def.points > 0) toast('+' + Logic.points(res.points), 'good', 1800);
      else toast('Gezählt.', null, 1500);
      refreshGroupData(true);
    } catch (e) {
      if (Logic.canWait(e) && !file) {
        if (Logic.serverFault(e)) logError('Zähler speichern', e);
        try {
          var q = readCounterQueue(); q.push(item); writeCounterQueue(q);
          cs.rows.unshift({ kind: kind, party_day: item.partyDay, points: 0 });
          noteFail(e);
          toast(Logic.netText(state, 'Kein Netz. Gezählt, wird später gesendet.', 'Server gerade nicht erreichbar. Gezählt, wird später gesendet.'), 'good', 3600);
        } catch (qe) {
          logError('Zähler offline speichern', qe);
          toast('Konnte nicht gespeichert werden.', 'bad');
        }
      } else {
        logError('Zähler speichern', e);
        // Nach einem 5xx kann der Zähler samt Foto schon gespeichert sein.
        if (item.path && !Logic.serverFault(e)) sb.storage.from(BUCKET).remove([item.path]).then(function (x) { if (x.error) logError('Foto aufräumen', x.error); });
        toast(Logic.isNetworkError(e) ? 'Foto konnte nicht gesendet werden. ' + Logic.netText({ server: Logic.serverAnswered(e) }, 'Kein Netz.') : humanError(e), 'bad', 4200);
      }
    } finally {
      cs.busy = false;
      if (state.cs === cs) renderCounters();
    }
  }

  async function undoCounter(kind) {
    var cs = state.cs;
    if (!cs || cs.busy || !state.group || !Logic.counterDef(kind)) return;
    var gid = state.group.id;
    var q = readCounterQueue();
    var qi = -1;
    for (var i = q.length - 1; i >= 0; i--) { if (q[i].kind === kind && q[i].groupId === gid) { qi = i; break; } }
    var ri = -1;
    for (var j = 0; j < cs.rows.length; j++) { if (cs.rows[j].kind === kind) { ri = j; break; } }
    if (qi >= 0) {
      q.splice(qi, 1);
      try { writeCounterQueue(q); } catch (e) { logError('Zähler zurücknehmen', e); toast('Konnte nicht zurückgenommen werden.', 'bad'); return; }
      if (ri >= 0) cs.rows.splice(ri, 1);
      renderCounters();
      return;
    }
    if (navigator.onLine === false || state.offline) { toast(Logic.netText(state, 'Zurücknehmen geht nur mit Netz.'), 'bad'); return; }
    cs.busy = true; renderCounters();
    try {
      var r = await sb.rpc('undo_counter', { p_group: gid, p_kind: kind });
      if (r.error) throw r.error;
      var path = r.data && r.data.photo_path;
      if (path) sb.storage.from(BUCKET).remove([path]).then(function (x) { if (x.error) logError('Foto löschen', x.error); });
      if (ri >= 0) cs.rows.splice(ri, 1);
      toast('Zurückgenommen.', null, 1500);
      refreshGroupData(true);
    } catch (e) {
      logError('Zähler zurücknehmen', e);
      toast(humanError(e), 'bad', 4200);
    } finally {
      cs.busy = false;
      if (state.cs === cs) renderCounters();
    }
  }

  /* ---------- Heimweg-Check ---------- */
  var HEIMWEG_KEY = 'runde_heimweg';
  var INSTALL_KEY = 'runde_install';
  var deferredInstall = null;

  function refreshInstall() {
    var standalone = false;
    try { standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); }
    catch (e) { logError('Installations-Check', e); }
    state.installMode = Logic.installMode({
      standalone: standalone, ua: navigator.userAgent, platform: navigator.platform,
      touchPoints: navigator.maxTouchPoints, hasPrompt: !!deferredInstall
    });
    state.platform = Logic.isIos({ ua: navigator.userAgent, platform: navigator.platform, touchPoints: navigator.maxTouchPoints }) ? 'ios'
      : /Android/.test(navigator.userAgent) ? 'android' : /Mac/.test(navigator.platform) ? 'mac' : 'other';
    var dismissed = false;
    try { dismissed = localStorage.getItem(INSTALL_KEY) === 'dismissed'; } catch (e) { logError('Installations-Hinweis lesen', e); }
    state.installBanner = state.installMode !== 'none' && !dismissed;
  }

  function dismissInstall() {
    try { localStorage.setItem(INSTALL_KEY, 'dismissed'); } catch (e) { logError('Installations-Hinweis speichern', e); }
  }

  async function tonightGrams() {
    syncStand();
    var day = Logic.partyDay(new Date());
    var g = null;
    if (!state.offline && sb) {
      try {
        // Ohne gültige Anmeldung käme eine leere Antwort und damit ein zu niedriger Wert.
        if (!(await readSession())) throw new Error('offline');
        var r = await withTimeout(sb.from('drinks').select('alcohol_g,party_day,user_id,photo_path').eq('user_id', state.uid).eq('party_day', day), CONNECT_MS);
        if (r.error) throw r.error;
        settleSent(r.data);
        g = Logic.usageToday(r.data || [], state.uid, day).grams;
      } catch (e) { logError('Heimweg-Check: Alkohol heute', e); }
    }
    if (g == null) g = state.today ? state.today.grams : 0;
    return Math.round((g + Logic.pendingGrams(state.pending, state.uid, day)) * 10) / 10;
  }

  function showHeimweg(grams, level) {
    state.log = null;
    var s = $('sheet');
    s.innerHTML = Views.heimwegView({ grams: grams, level: level });
    showSheet(s);
    document.body.style.overflow = 'hidden';
  }

  async function maybeHeimweg() {
    if (!state.group || state.log) return;
    var grams = await tonightGrams();
    var level = Logic.heimwegLevel(grams, state.group.alcohol_limit_g);
    if (!level) return;
    var day = Logic.partyDay(new Date());
    var seen = 0;
    try {
      var raw = localStorage.getItem(HEIMWEG_KEY);
      var o = raw ? JSON.parse(raw) : null;
      if (o && o.day === day) seen = Number(o.level) || 0;
    } catch (e) { logError('Heimweg-Check lesen', e); }
    if (level <= seen) return;
    try { localStorage.setItem(HEIMWEG_KEY, JSON.stringify({ day: day, level: level })); }
    catch (e) { logError('Heimweg-Check speichern', e); }
    if (state.log) return;
    showHeimweg(grams, level);
  }

  async function openHeimweg() {
    var grams = await tonightGrams();
    showHeimweg(grams, Math.max(1, Logic.heimwegLevel(grams, state.group && state.group.alcohol_limit_g)));
  }

  /* ---------- Statistik ---------- */
  async function loadStats() {
    if (!state.group || state.offline) return;
    var gid = state.group.id;
    var all = [];
    state.statsError = null;
    try {
      for (var from = 0; from < 5000; from += 1000) {
        var r = await sb.from('drinks').select('user_id,party_day,category,name,points,alcohol_g,created_at,lat,lng,drink_flags(user_id)')
          .eq('group_id', gid).order('created_at', { ascending: false }).range(from, from + 999);
        if (r.error) throw r.error;
        all = all.concat(r.data || []);
        if ((r.data || []).length < 1000) break;
      }
      if (!state.group || state.group.id !== gid) return;
      state.statsDrinks = all;
    } catch (e) {
      logError('Statistik laden', e);
      state.statsError = humanError(e);
    }
    if (state.tab === 'rank' && state.rankMode === 'stats') render(true);
  }

  /* ---------- Abend-Galerie ---------- */
  var gal = { list: [], i: 0 };

  async function loadGallery() {
    if (!state.group || state.offline || !sb) return;
    var gid = state.group.id;
    state.galError = null;
    try {
      var r = await sb.from('drinks')
        .select('id,user_id,party_day,photo_path,name,volume_ml,points,created_at,song_title,song_artist,song_url,song_art,song_start,song_len,boost_p,profiles!drinks_user_id_fkey(display_name),drink_flags(user_id)')
        .eq('group_id', gid).order('created_at', { ascending: false }).limit(1000);
      if (r.error) throw r.error;
      if (!state.group || state.group.id !== gid) return;
      state.galDrinks = r.data || [];
      if (window.RoundsStories) {
        window.RoundsStories.galleryCovers(sb, gid).then(function (covers) {
          if (!state.group || state.group.id !== gid) return;
          state.galMemories = covers;
          if (state.tab === 'feed' && state.feedMode === 'gallery') render(true);
        }).catch(function () {});
      }
    } catch (e) {
      logError('Galerie laden', e);
      state.galError = humanError(e);
    }
    if (state.tab === 'feed' && state.feedMode === 'gallery') render(true);
  }

  function galItems() {
    var members = state.members.length || 1;
    var days = Logic.galleryDays(state.galDrinks || [], members);
    return Logic.galleryItems(state.galDrinks || [], Logic.galleryPick(days, state.galDay), members);
  }

  var rankSeen = {};
  /* Der Speicherpfad ist Gruppe/Person/Datei, daraus kommt die Person zum Foto. */
  function lightboxRank(path, replay) {
    var fx = window.RoundsFx;
    if (!fx) return;
    fx.stopRank();
    var uid = String(path || '').split('/')[1];
    var r = uid && state.ranks ? Logic.rankInfo(state.ranks[uid]) : null;
    if (!r) return;
    var first = replay || !rankSeen[path];
    rankSeen[path] = true;
    try {
      fx.rank($('lightbox'), { tier: r.tier, step: r.step, name: r.name, svg: Views.rankSvg(r.id, true), sealOnly: !first });
    } catch (e) { logError('Rang-Animation', e); }
  }

  var lightboxPath = null;

  function showLightbox(url, cap, nav, song, path) {
    var lb = $('lightbox');
    lb.querySelector('img').src = url;
    var c = $('lightbox-cap');
    c.textContent = cap || '';
    c.hidden = !cap;
    Array.prototype.forEach.call(lb.querySelectorAll('.lb-nav'), function (b) { b.hidden = !nav; });
    lb.hidden = false;
    lightboxPath = path || null;
    lightboxRank(lightboxPath, false);
    var pill = $('lightbox-song');
    if (song) {
      pill.querySelector('span').textContent = Logic.songLabel(song);
      pill.hidden = false;
      if (songsOn()) {
        playSong(song, 'lb');
      } else {
        stopSong();
        snd.song = song;
        snd.source = 'lb';
        sndStateChanged();
      }
    } else {
      pill.hidden = true;
      stopSong();
    }
  }

  function closeLightbox() {
    $('lightbox').hidden = true;
    if (window.RoundsFx) window.RoundsFx.stopRank();
    stopSong();
  }

  function findDrinkByPath(path) {
    var lists = [state.drinks, state.galDrinks, state.mapDrinks, state.person && state.person.drinks].concat(Object.values((state.feed && state.feed.open) || {}));
    for (var i = 0; i < lists.length; i++) {
      var l = lists[i] || [];
      for (var j = 0; j < l.length; j++) if (l[j].photo_path === path) return l[j];
    }
    return null;
  }

  function openGal(i) {
    var list = gal.list;
    if (!list.length) return;
    var idx = (i + list.length) % list.length;
    var d = list[idx];
    var c = photoCache[d.photo_path];
    if (!c) { toast('Foto lädt noch. Bitte kurz warten.'); return; }
    gal.i = idx;
    var name = d.profiles && d.profiles.display_name ? d.profiles.display_name : '?';
    showLightbox(c.url, name + ' · ' + Logic.drinkLabel(d) + ' · ' + Logic.clock(d.created_at) + ' Uhr · ' + (idx + 1) + ' von ' + list.length, list.length > 1, Logic.songFromDrink(d), d.photo_path);
  }

  function renderGroupSelect() {
    var sel = $('group-select');
    if (!state.groups.length) {
      sel.innerHTML = '<option>Rounds</option>';
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    sel.innerHTML = state.groups.map(function (g) {
      return '<option value="' + Logic.esc(g.id) + '"' + (state.group && g.id === state.group.id ? ' selected' : '') + '>' + Logic.esc(g.name) + '</option>';
    }).join('') + '<option value="__new">Gruppe beitreten oder erstellen…</option>';
    fitTitle();
  }

  // Breite nach dem gewählten Namen, damit der Pfeil direkt dahinter steht.
  var titleCanvas = null;
  function fitTitle() {
    var sel = $('group-select');
    var o = sel && sel.options && sel.options[sel.selectedIndex];
    if (!o || typeof getComputedStyle !== 'function') return;
    titleCanvas = titleCanvas || document.createElement('canvas');
    var c = titleCanvas.getContext && titleCanvas.getContext('2d');
    if (!c) return;
    var st = getComputedStyle(sel);
    c.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily;
    sel.style.width = Math.ceil(c.measureText(o.textContent).width) + 8 + 'px';
  }

  async function setGroup(id) {
    if (window.RoundsStories) window.RoundsStories.close();
    var g = state.groups.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    state.group = g;
    try { localStorage.setItem('runde_group', g.id); } catch (e) { logError('localStorage schreiben', e); }
    resetGroup();
    if (state.chat) closeSheet();
    if (state.offline) showStand();
    renderGroupSelect();
    render(false);
    await refreshGroupData(false);
  }

  /* ---------- Daten laden ---------- */
  /* ---------- Nutzungsstatistik, nur mit Zustimmung ---------- */
  var USAGE_KEY = 'rounds_usage_';

  /* ---------- Zustimmung beim ersten Einloggen ---------- */
  var HEALTH_KEY = 'rounds_health_';

  function readChoice(key) {
    try { var v = localStorage.getItem(key); return v === 'on' || v === 'off' ? v : null; }
    catch (e) { logError('Zustimmung lesen', e); return null; }
  }
  function writeChoice(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { logError('Zustimmung speichern', e); }
  }

  function askConsent() {
    if (!state.uid || state.consentAsked === state.uid) return;
    state.consentAsked = state.uid;
    var health = readChoice(HEALTH_KEY + state.uid);
    state.health = health || 'ask';
    var open = [];
    if (!readChoice(USAGE_KEY + state.uid)) open.push('usage');
    if (state.prefs.geo === 'ask') open.push('geo');
    if (!health) open.push('health');
    if (!open.length) return;
    state.consent = { uid: state.uid, open: open, pick: {} };
    if (window.RoundsTutorial) window.RoundsTutorial.stop();
    var el = $('consent');
    el.innerHTML = Views.consentView(state.consent);
    el.hidden = false;
    $('screen-app').inert = true;
    document.body.style.overflow = 'hidden';
    el.querySelector('h2').focus({ preventScroll: true });
  }

  function hideConsent() {
    var el = $('consent');
    state.consent = null;
    if (el.hidden) return;
    el.hidden = true;
    el.innerHTML = '';
    $('screen-app').inert = false;
    document.body.style.overflow = '';
  }

  function pickConsent(t) {
    var c = state.consent;
    if (!c) return;
    var key = t.getAttribute('data-key');
    c.pick[key] = t.getAttribute('data-value');
    Array.prototype.forEach.call($('consent').querySelectorAll('[data-key="' + key + '"]'), function (b) {
      b.setAttribute('aria-pressed', b === t ? 'true' : 'false');
    });
    $('consent-save').disabled = c.open.some(function (k) { return !c.pick[k]; });
    var pg = Views.consentProg(c.open.length, c.open.filter(function (k) { return c.pick[k]; }).length);
    var bar = $('consent-bar'), lab = $('consent-prog-l');
    if (bar) { bar.style.width = pg.pct + '%'; bar.parentNode.setAttribute('aria-valuenow', String(pg.pct)); }
    if (lab) lab.textContent = pg.label;
  }

  async function saveConsent() {
    var c = state.consent;
    if (!c || c.uid !== state.uid || c.open.some(function (k) { return !c.pick[k]; })) return;
    var p = c.pick;
    if (p.geo) { state.prefs.geo = p.geo === 'on' ? 'auto' : 'off'; savePrefs(); }
    if (p.health) { state.health = p.health; writeChoice(HEALTH_KEY + c.uid, p.health); }
    if (p.usage) {
      writeChoice(USAGE_KEY + c.uid, p.usage);
      /* Ist state.usage noch leer, zählt initUsage den Aufruf selbst. */
      if (state.usage) { state.usage = p.usage; trackOpen(); }
    }
    hideConsent();
    render(true);
    if (window.RoundsTutorial && state.group && state.tab === 'rank' && state.rankMode !== 'stats') window.RoundsTutorial.maybeStart(state.uid);
    maybeNotes();
    if (p.usage === 'off') {
      var r = await sb.rpc('forget_usage');
      if (r.error) logError('Nutzung löschen', r.error);
    }
  }

  function setHealth(value) {
    state.health = value;
    writeChoice(HEALTH_KEY + state.uid, value);
    render(true);
    toast('Gespeichert.', 'good');
  }

  async function initUsage() {
    var uid = state.uid;
    state.usage = null; state.isOwner = false; state.admin = null; state.errs = null; state.errsErr = null;
    var r = await sb.rpc('is_app_owner');
    if (r.error) { logError('Admin-Prüfung', r.error); state.usageAsked = null; return; }
    if (uid !== state.uid) return;
    state.isOwner = r.data === true;
    var saved = null;
    try { saved = localStorage.getItem(USAGE_KEY + uid); } catch (e) { logError('Nutzungs-Einstellung lesen', e); }
    state.usage = saved === 'on' || saved === 'off' ? saved : 'ask';
    trackOpen();
    render(true);
  }

  function trackOpen() {
    if (state.usage !== 'on' || state.offline || !state.session) return;
    var installed = false;
    try { installed = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches; }
    catch (e) { logError('Installations-Erkennung', e); }
    sb.rpc('track_open', { p_installed: installed }).then(function (r) { if (r.error) logError('Nutzung speichern', r.error); });
  }

  async function setUsage(value) {
    if (value === 'off') {
      var r = await sb.rpc('forget_usage');
      if (r.error) { logError('Nutzung löschen', r.error); toast(humanError(r.error), 'bad'); render(true); return; }
    }
    state.usage = value;
    try { localStorage.setItem(USAGE_KEY + state.uid, value); } catch (e) { logError('Nutzungs-Einstellung speichern', e); }
    trackOpen();
    render(true);
    toast('Gespeichert.', 'good');
  }

  async function loadErrors() {
    var uid = state.uid;
    var r = await sb.rpc('admin_errors');
    if (uid !== state.uid) return;
    if (r.error) { var err = Logic.answerError(r); logError('Fehlerliste laden', err); state.errsErr = humanError(err); }
    else { state.errs = r.data || []; state.errsErr = null; }
    if (state.tab === 'admin' && state.adminTab === 'errors') render(false);
  }

  async function loadAdmin() {
    loadErrors().catch(function (e) { logError('Fehlerliste laden', e); });
    var r = await sb.rpc('admin_stats');
    if (r.error) { var err = Logic.answerError(r); logError('Admin-Zahlen', err); state.adminErr = humanError(err); }
    else { state.admin = r.data; state.adminErr = null; }
    if (state.tab === 'admin' && state.adminTab !== 'errors') render(false);
  }

  /* keep: Seite bleibt an ihrer Stelle stehen, Fehler werden trotzdem gemeldet. */
  async function refreshGroupData(soft, keep) {
    askConsent();
    if (state.offline) return;
    if (!state.group) { render(false); return; }
    var token = ++state.loadToken;
    var gid = state.group.id, uid = state.uid, period = state.period;
    var now = new Date();
    var day = Logic.partyDay(now);
    // Totes Netz meldet sich oft lange nicht: bis dahin den letzten Stand zeigen.
    var slow = setTimeout(function () { if (token === state.loadToken) { noteFail(); fallBack(); } }, CONNECT_MS);
    // Überholt dieses Laden einen Zeitraum-Wechsel, hält es dessen Umschalter mit fest.
    var spot = boardSpot;
    if (spot) spot.loads++;
    var mapFrom = Logic.periodStart(state.mapPeriod, now);
    var mapQuery = sb.from('drinks').select(DRINK_COLS).eq('group_id', gid).not('lat', 'is', null)
      .order('created_at', { ascending: false }).limit(500);
    if (mapFrom) mapQuery = mapQuery.gte('party_day', mapFrom);
    try {
      var res = await Promise.all([
        sb.from('group_members').select('user_id,role,profiles!group_members_user_id_fkey(display_name)').eq('group_id', gid),
        sb.from('drinks').select(DRINK_COLS).eq('group_id', gid).order('created_at', { ascending: false }).limit(60),
        sb.rpc('leaderboard', { p_group: gid, p_from: Logic.periodStart(period, now) }),
        mapQuery,
        sb.from('drinks').select('points,alcohol_g,party_day,user_id').eq('group_id', gid).eq('user_id', state.uid).eq('party_day', day),
        sb.rpc('group_ranks', { p_group: gid }),
        sb.rpc('group_extras', { p_group: gid }),
        sb.from('drinks').select('alcohol_g,created_at').eq('user_id', state.uid).gte('created_at', new Date(Date.now() - 86400000).toISOString())
      ]);
      for (var i = 0; i < 5; i++) { if (res[i].error) throw Logic.answerError(res[i]); }
      if (token !== state.loadToken || !state.group || state.group.id !== gid) return;
      if (!(res[0].data || []).some(function (m) { return m.user_id === uid; })) { await leftGroup(gid); return; }
      var first = state.loadedGroup !== gid, wasStale = state.stale;
      if (first) { var old = readStand(gid); state.boards = old ? old.boards : {}; }
      state.loadedGroup = gid;
      state.loadedAt = now.getTime();
      state.stale = false;
      state.members = res[0].data;
      state.drinks = res[1].data || [];
      state.boards[period] = { from: Logic.periodStart(period, now), at: now.getTime(), rows: res[2].data || [] };
      state.mapDrinks = res[3].data || [];
      setToday(res[4].data, day);
      settleSent(state.drinks);
      saveStand();
      state.ranks = {};
      if (res[5].error) { logError('Ränge laden', res[5].error); } else { (res[5].data || []).forEach(function (x) { state.ranks[x.user_id] = x.rank_id; }); }
      state.extras = {};
      if (res[6].error) { logError('Shop-Extras laden', res[6].error); } else { (res[6].data || []).forEach(function (x) { state.extras[x.user_id] = x; }); }
      if (res[7].error) { logError('Promille: Getränke laden', res[7].error); state.night = []; } else { state.night = res[7].data || []; }
      if (state.usageAsked !== state.uid) { state.usageAsked = state.uid; initUsage().catch(function (e) { logError('Nutzung laden', e); }); }
      if (state.creditAsked !== state.uid) { state.creditAsked = state.uid; loadCredit().catch(function (e) { logError('Credits laden', e); }); }
      loadGroupImage().catch(function (e) { logError('Gruppenbild', e); });
      loadOtherBoards(first || wasStale).catch(function (e) { logError('Andere Zeiträume', e); });
      loadRecap().catch(function (e) { logError('Rückblick: Einträge suchen', e); });
      loadFeedDays(gid).catch(function (e) { logError('Verlauf: ältere Abende', e); });
      render((!!soft || !!keep) && !first);
      checkUnread().catch(function (e) { logError('Chat: ungelesen', e); });
      if (window.RoundsTutorial && state.tab === 'rank' && state.rankMode !== 'stats') window.RoundsTutorial.maybeStart(state.uid);
      if (state.tab === 'rank' && !state.consent) maybeNotes();
      if (state.rankMode === 'stats' && !soft) loadStats();
      if (state.tab === 'feed' && state.feedMode === 'gallery' && !soft) loadGallery();
    } catch (e) {
      logError('Daten laden', e);
      if (!soft) toast(loadText(e), 'bad');
      if (token === state.loadToken) { noteFail(e); fallBack(); }
    } finally {
      clearTimeout(slow);
      releaseSpot(spot);
    }
  }

  function cardY(id) {
    var view = $('view'), b = view.querySelector('.post [data-id="' + id + '"]');
    return b ? b.closest('.post').getBoundingClientRect().top + view.scrollTop : null;
  }

  /* Nach einer Aktion im Verlauf: Die Karte bleibt stehen, auch wenn darüber Neues dazukommt. */
  async function refreshAtCard(id) {
    var before = cardY(id);
    await refreshGroupData(false, true);
    var after = cardY(id);
    if (before !== null && after !== null) $('view').scrollTop += after - before;
  }

  function setToday(rows, day) {
    state.today = Logic.usageToday(rows || [], state.uid, day);
    state.today.day = day;
  }

  /* Entfernt oder Gruppe gelöscht. Ohne gültige Anmeldung kommt dieselbe leere Antwort, deshalb erst prüfen. */
  async function leftGroup(gid) {
    var uid = state.uid;
    if (!(await readSession())) throw new Error('offline');
    await loadGroups();
    if (state.uid !== uid) return;
    if (state.group && state.group.id === gid) throw new Error('Mitglieder nicht geladen');
    // Inzwischen eine andere Gruppe gewählt: nur die Auswahl auffrischen.
    if (state.group) { renderGroupSelect(); return; }
    resetGroup();
    state.group = state.groups[0] || null;
    renderGroupSelect();
    render(false);
    toast('Du bist nicht mehr in dieser Gruppe.');
    await refreshGroupData(false);
  }

  /* Die übrigen Zeiträume einmal je Gruppe mitladen, damit ohne Netz jeder umschaltbar ist. Danach nur, was fehlt oder abgelaufen ist. */
  async function loadOtherBoards(all) {
    var uid = state.uid, gid = state.group.id, now = new Date();
    await Promise.all(['heute', 'woche', 'monat', 'gesamt'].filter(function (p) {
      return p !== state.period && (all || !Logic.standBoard(state.boards, p, now));
    }).map(async function (p) {
      var from = Logic.periodStart(p, now);
      var r = await sb.rpc('leaderboard', { p_group: gid, p_from: from });
      if (r.error) throw r.error;
      if (state.uid !== uid || !state.group || state.group.id !== gid) return;
      state.boards[p] = { from: from, at: now.getTime(), rows: r.data || [] };
      saveStand();
    }));
  }

  /* Ältere Abende: erst nur Datum und Anzahl, Fotos beim Antippen */
  async function loadFeedDays(gid) {
    var count = {}, uid = state.uid;
    for (var from = 0; from < 20000; from += 1000) {
      var r = await sb.from('drinks').select('party_day').eq('group_id', gid).order('party_day', { ascending: false }).order('id').range(from, from + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (x) { count[x.party_day] = (count[x.party_day] || 0) + 1; });
      if ((r.data || []).length < 1000) break;
    }
    if (state.uid !== uid || !state.group || state.group.id !== gid) return;
    var open = state.feed && state.feed.gid === gid ? state.feed.open : {}, cards = recapCards();
    state.feed = { gid: gid, days: Object.keys(count).sort().reverse().map(function (d) { return { day: d, n: count[d] }; }), open: open };
    saveStand();
    recapChanged(cards);
    await Promise.all(Object.keys(open).map(loadFeedDay));
    if (state.tab === 'feed' && state.feedMode !== 'gallery') render(true);
  }

  async function loadFeedDay(day) {
    var feed = state.feed;
    var r = await sb.from('drinks').select(DRINK_COLS).eq('group_id', feed.gid).eq('party_day', day).order('created_at', { ascending: false }).limit(300);
    if (r.error) throw r.error;
    if (state.feed && state.feed.gid === feed.gid && day in state.feed.open) state.feed.open[day] = r.data || [];
  }

  async function toggleFeedDay(day) {
    var feed = state.feed;
    if (!feed) return;
    if (day in feed.open) { delete feed.open[day]; render(true); return; }
    var hit = feed.days.filter(function (x) { return x.day === day; })[0];
    var kept = Logic.standDay(state.drinks, day, hit ? hit.n : Infinity);
    if (state.offline && !kept) { toast(Logic.netText(state, 'Dieser Abend braucht Netz.')); return; }
    feed.open[day] = kept;
    render(true);
    if (state.offline) return;
    try { await loadFeedDay(day); } catch (e) {
      logError('Abend laden', e);
      if (!kept) { delete feed.open[day]; toast(humanError(e), 'bad'); }
    }
    if (state.tab === 'feed') render(true);
  }

  /* Zeitraum-Wechsel: Der Umschalter bleibt auf dem Bildschirm stehen, bis die Antwort da ist. */
  var boardSpot = null;
  function spotScope() { return [state.group && state.group.id, state.tab, state.rankMode].join(':'); }
  function periodTop() {
    var button = $('view').querySelector('[data-action="period"]');
    return button ? button.parentNode.getBoundingClientRect().top : null;
  }
  /* y ist die gewünschte Lage. top und at gelten seit dem letzten Zeichnen: Weichen beide ab, hat der Nutzer selbst gescrollt. */
  function readSpot() {
    var y = periodTop(), top = $('view').scrollTop;
    if (y !== null && Math.abs(top - boardSpot.top) > 1 && Math.abs(y - boardSpot.at) > 1) boardSpot.y = y;
  }
  function holdSpot() {
    var view = $('view'), y = periodTop();
    if (y !== null) view.scrollTop += y - boardSpot.y;
    boardSpot.top = view.scrollTop;
    boardSpot.at = periodTop();
  }
  async function switchPeriod(period) {
    var y = periodTop(), spot = boardSpot || { scope: spotScope(), y: y, at: y, top: $('view').scrollTop, loads: 0 };
    boardSpot = spot;
    spot.loads++;
    state.period = period;
    var load = loadBoard();
    render(false);
    try { await load; } finally { releaseSpot(spot); }
  }
  function releaseSpot(spot) { if (spot && !--spot.loads && boardSpot === spot) boardSpot = null; }

  /* ---------- Rückblick nur mit Einträgen ---------- */
  function recapCards() { return state.group ? Views.wrappedBanner(state) + Views.crewWrappedBanner(state) : ''; }

  /* Die Karte steht über der Liste: Wer schon weiter unten liest, bleibt an seiner Stelle. */
  function recapChanged(before) {
    if (state.tab !== 'rank' || state.rankMode === 'stats' || recapCards() === before) return;
    var view = $('view'), y = periodTop(), scrolled = view.scrollTop > 0;
    render(true);
    var after = periodTop();
    if (scrolled && y !== null && after !== null) view.scrollTop += after - y;
  }

  /* Die Gruppe ergibt sich aus Verlauf und Abenden. Für mich reicht eine Abfrage je Gruppe und Monat, außer nach dem Löschen. */
  async function loadRecap() {
    var w = Logic.wrappedWindow(new Date());
    if (!w || !state.group) return;
    var key = Logic.recapKey(state, w), e = state.recap[key] || (state.recap[key] = { has: null, done: false, busy: null });
    if ((state.drinks || []).some(function (d) { return d.user_id === state.uid && d.party_day >= w.from && d.party_day < w.to; })) {
      e.has = true; e.done = true; e.busy = null;
      return;
    }
    if (e.done || e.busy) return;
    var mark = e.busy = {};
    try {
      var r = await withTimeout(sb.from('drinks').select('id').eq('group_id', state.group.id).eq('user_id', state.uid)
        .gte('party_day', w.from).lt('party_day', w.to).limit(1), CONNECT_MS);
      if (r.error) throw Logic.answerError(r);
      if (e.busy !== mark) return;
      var cards = recapCards();
      e.has = (r.data || []).length > 0;
      e.done = true;
      recapChanged(cards);
    } finally {
      if (e.busy === mark) e.busy = null;
    }
  }

  function recheckRecap() {
    Object.keys(state.recap).forEach(function (k) { state.recap[k].done = false; state.recap[k].busy = null; });
  }

  async function loadBoard() {
    if (!state.group || state.offline || !sb) return;
    if (state.stale) return refreshGroupData(true);
    var gid = state.group.id, uid = state.uid, period = state.period, now = new Date(), from = Logic.periodStart(period, now);
    var current = function () { return state.uid === uid && !!state.group && state.group.id === gid; };
    var slow = setTimeout(function () { if (current()) { noteFail(); fallBack(); } }, CONNECT_MS);
    var r = await sb.rpc('leaderboard', { p_group: gid, p_from: from });
    clearTimeout(slow);
    if (!current()) return;
    if (r.error) { var err = Logic.answerError(r); logError('Rangliste', err); toast(loadText(err), 'bad'); noteFail(err); fallBack(); return; }
    state.boards[period] = { from: from, at: now.getTime(), rows: r.data || [] };
    saveStand();
    if (state.period === period) render(!boardSpot);
  }

  async function loadMapData() {
    if (!state.group) return;
    if (state.offline || !sb) { render(false); return; }
    var gid = state.group.id;
    var from = Logic.periodStart(state.mapPeriod, new Date());
    var q = sb.from('drinks').select(DRINK_COLS).eq('group_id', gid).not('lat', 'is', null)
      .order('created_at', { ascending: false }).limit(500);
    if (from) q = q.gte('party_day', from);
    var r = await q;
    if (r.error) { logError('Kartendaten', r.error); toast(humanError(r.error), 'bad'); return; }
    if (!state.group || state.group.id !== gid) return;
    state.mapDrinks = r.data || [];
    state.now = new Date();
    mapFitted = false;
    render(false);
  }

  async function loadToday() {
    if (!state.group) return;
    var day = Logic.partyDay(new Date());
    var r = await sb.from('drinks').select('points,alcohol_g,party_day,user_id')
      .eq('group_id', state.group.id).eq('user_id', state.uid).eq('party_day', day);
    if (r.error) { logError('Heute geladen', r.error); return; }
    setToday(r.data, day);
  }

  /* ---------- Anzeige ---------- */
  function captureSegPositions(root) {
    var positions = Object.create(null);
    if (!root) return positions;
    Array.prototype.forEach.call(root.querySelectorAll('.seg'), function (seg) {
      var buttons = seg.querySelectorAll('button[data-action]');
      var active = seg.querySelector('button.on[data-action]');
      if (!buttons.length || !active) return;
      var action = buttons[0].getAttribute('data-action');
      positions[action] = {
        index: Array.prototype.indexOf.call(buttons, active),
        x: active.offsetLeft,
        width: active.offsetWidth
      };
    });
    return positions;
  }

  function slideSegIndicators(root, previous) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.seg'), function (seg) {
      var buttons = seg.querySelectorAll('button[data-action]');
      var active = seg.querySelector('button.on[data-action]');
      var indicator = seg.querySelector('.seg-indicator');
      if (!buttons.length || !active || !indicator) return;
      var action = buttons[0].getAttribute('data-action');
      var targetX = active.offsetLeft;
      var targetWidth = active.offsetWidth;
      var old = previous && previous[action];
      var oldButton = old && buttons[old.index];
      var shouldSlide = old && oldButton && !reducedMotion() && (old.x !== targetX || old.width !== targetWidth);
      indicator.style.transition = 'none';
      indicator.style.width = (shouldSlide ? old.width : targetWidth) + 'px';
      indicator.style.transform = 'translateX(' + (shouldSlide ? old.x : targetX) + 'px)';
      indicator.getBoundingClientRect();
      if (shouldSlide) requestAnimationFrame(function () {
        indicator.style.transition = '';
        indicator.style.width = targetWidth + 'px';
        indicator.style.transform = 'translateX(' + targetX + 'px)';
      });
      else requestAnimationFrame(function () { indicator.style.transition = ''; });
    });
  }

  function initIndicatorPreview() {
    var finePointer = window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)');
    if (!finePointer || !finePointer.matches) return;
    function positionSeg(seg, button) {
      var indicator = seg && seg.querySelector('.seg-indicator');
      if (!indicator || !button) return;
      indicator.style.width = button.offsetWidth + 'px';
      indicator.style.transform = 'translateX(' + button.offsetLeft + 'px)';
    }
    document.addEventListener('pointerover', function (e) {
      var button = e.target.closest && e.target.closest('.tabs [data-tab],.seg button[data-action]');
      if (!button) return;
      var nav = button.closest('.tabs');
      if (nav) placeTabThumb(button);
      else positionSeg(button.closest('.seg'), button);
    });
    document.addEventListener('pointerout', function (e) {
      var button = e.target.closest && e.target.closest('.tabs [data-tab],.seg button[data-action]');
      if (!button) return;
      var nav = button.closest('.tabs');
      var seg = button.closest('.seg');
      var related = e.relatedTarget;
      if (nav) {
        var nextTab = related && related.closest && related.closest('.tabs [data-tab]');
        if (nextTab && nextTab.closest('.tabs') === nav) return;
        placeTabThumb();
      } else if (seg) {
        var nextSegButton = related && related.closest && related.closest('.seg button[data-action]');
        if (nextSegButton && nextSegButton.closest('.seg') === seg) return;
        positionSeg(seg, seg.querySelector('button.on[data-action]'));
      }
    });
  }

  function updateNav() {
    document.body.setAttribute('data-scene', state.group ? state.tab : 'group');
    Array.prototype.forEach.call(document.querySelectorAll('.tabs [data-tab]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === state.tab);
    });
    var nav = document.querySelector('.tabs');
    if (state.tab === 'admin' && !state.isOwner) state.tab = 'rank';
    if (nav) {
      nav.classList.toggle('adm', !!state.isOwner);
      var admin = nav.querySelector('[data-tab="admin"]');
      if (admin) { admin.hidden = !state.isOwner; admin.classList.toggle('on', state.tab === 'admin'); }
    }
    placeTabThumb();
    syncHead();
  }

  function placeTabThumb(target) {
    var thumb = document.querySelector('.tabs .tab-indicator');
    var on = target && target.nodeType === 1 ? target : document.querySelector('.tabs [data-tab].on');
    if (!thumb) return;
    if (!on || !on.offsetWidth) { thumb.style.opacity = '0'; return; }
    thumb.style.opacity = '1';
    thumb.style.width = on.offsetWidth + 'px';
    thumb.style.transform = 'translateX(' + on.offsetLeft + 'px)';
  }

  /* Seiten mit Gruppenbild: oben bleibt die Leiste leer, bis man am Bild vorbei ist. */
  function syncHead() {
    var app = $('screen-app'), view = $('view');
    if (!app || !view) return;
    app.classList.toggle('hero', !!state.group && (state.tab === 'group' || (state.tab === 'rank' && state.rankMode !== 'stats')));
    app.classList.toggle('scrolled', view.scrollTop > 120);
  }

  /* Bewegung beim Oeffnen eines Reiters: Zahlen zaehlen hoch, Ring und Balken fuellen sich */
  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  function motionIn(root) {
    var scope = (state.group ? state.group.id : 'none') + ':' + (state.tab === 'rank' ? state.rankMode + ':' + state.period : (state.tab === 'feed' ? state.feedMode : state.tab));
    var values = [];
    Array.prototype.forEach.call(root.querySelectorAll('.r-fg'), function (el) {
      values.push('r:' + el.getAttribute('stroke-dasharray') + ':' + el.getAttribute('stroke-dashoffset'));
    });
    Array.prototype.forEach.call(root.querySelectorAll('.bar i'), function (el) { values.push('b:' + el.style.width); });
    Array.prototype.forEach.call(root.querySelectorAll('.ring-num b,.stat-v,.pts,.pod-pts'), function (el) { values.push('n:' + el.textContent.trim()); });
    var signature = values.join('|');
    if (motionSnapshots[scope] === signature) return;
    motionSnapshots[scope] = signature;
    if (reducedMotion()) return;
    var rings = root.querySelectorAll('.r-fg');
    Array.prototype.forEach.call(rings, function (c) {
      var fin = c.getAttribute('stroke-dashoffset'), full = c.getAttribute('stroke-dasharray');
      if (fin == null || full == null) return;
      c.style.transition = 'none';
      c.setAttribute('stroke-dashoffset', full);
      c.getBoundingClientRect();
      c.style.transition = '';
      requestAnimationFrame(function () { c.setAttribute('stroke-dashoffset', fin); });
    });
    var bars = root.querySelectorAll('.bar i');
    Array.prototype.forEach.call(bars, function (b) {
      var w = b.style.width;
      if (!w) return;
      b.style.transition = 'none';
      b.style.width = '0%';
      b.getBoundingClientRect();
      b.style.transition = '';
      requestAnimationFrame(function () { b.style.width = w; });
    });
    var items = [];
    Array.prototype.forEach.call(root.querySelectorAll('.ring-num b, .stat-v, .pts, .pod-pts'), function (el) {
      if (el.children.length) return;
      var txt = el.textContent;
      var m = /^(\d+)(?:,(\d+))?(\s*g)?$/.exec(txt.trim());
      if (!m) return;
      var dec = m[2] ? m[2].length : 0;
      var val = parseFloat(m[1] + (m[2] ? '.' + m[2] : ''));
      if (!isFinite(val) || val <= 0) return;
      items.push({ el: el, txt: txt, val: val, dec: dec, suf: m[3] || '' });
    });
    if (!items.length) return;
    var t0 = performance.now(), dur = 480;
    function step(now) {
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      var live = false;
      items.forEach(function (it) {
        if (!it.el.isConnected) return;
        live = true;
        if (p >= 1) { it.el.textContent = it.txt; return; }
        var v = it.val * e;
        it.el.textContent = (it.dec ? v.toFixed(it.dec).replace('.', ',') : String(Math.round(v))) + it.suf;
      });
      if (p < 1 && live) requestAnimationFrame(step);
    }
    items.forEach(function (it) { it.el.textContent = it.dec ? (0).toFixed(it.dec).replace('.', ',') + it.suf : '0' + it.suf; });
    requestAnimationFrame(step);
  }

  var shownBar = '';
  function render(soft) {
    var view = $('view');
    if (boardSpot && boardSpot.scope !== spotScope()) boardSpot = null;
    refreshInstall();
    updateNav();
    updateChatBadge();
    updateHeaderImage();
    if (!soft) refreshGroupSheet();
    if (!state.group) {
      leaveMap();
      view.classList.remove('flush');
      if (!(soft && view.querySelector('#join-form'))) view.innerHTML = Views.noGroupView();
      return;
    }
    if (state.tab === 'map') {
      view.classList.add('flush');
      if (soft && map && mapEl && document.body.contains(mapEl)) {
        updateMarkers();
        return;
      }
      var animateMap = !soft && !skipAnim && !!slideDir;
      var mapDirection = slideDir;
      slideDir = null;
      skipAnim = false;
      view.classList.remove('anim');
      view.classList.toggle('map-enter', animateMap);
      if (animateMap) view.setAttribute('data-dir', mapDirection); else view.removeAttribute('data-dir');
      leaveMap();
      var mapSegments = soft ? null : captureSegPositions(view);
      view.innerHTML = Views.mapView(state);
      slideSegIndicators(view, mapSegments);
      initMap();
      return;
    }
    view.classList.remove('map-enter');
    leaveMap();
    view.classList.remove('flush');
    // Die Gruppen-Seite bleibt beim stillen Auffrischen stehen, außer der Netz-Hinweis ändert sich.
    var bar = Views.pendingBar(state), sameBar = bar === shownBar;
    if (soft && (state.tab === 'admin' || (state.tab === 'group' && sameBar))) return;
    shownBar = bar;
    var scroll = view.scrollTop;
    if (boardSpot) readSpot();
    var previousSegments = soft ? null : captureSegPositions(view);
    var html = tabHtml(state.tab);
    view.classList.toggle('anim', !soft && !skipAnim);
    if (!soft && !skipAnim && slideDir) view.setAttribute('data-dir', slideDir); else view.removeAttribute('data-dir');
    slideDir = null;
    skipAnim = false;
    view.innerHTML = html;
    paintMascots(view);
    slideSegIndicators(view, previousSegments);
    view.scrollTop = soft || boardSpot ? scroll : 0;
    if (boardSpot) holdSpot();
    syncHead();
    if (soft || reducedMotion()) {
      Array.prototype.forEach.call(view.querySelectorAll('.gal-grid.flip'), function (g) { g.classList.remove('flip'); });
    }
    hydratePhotos(view);
    if (window.RoundsStories) window.RoundsStories.hydrateGallery(view);
    paintBars(view, !soft && !reducedMotion());
    paintBgThumbs(view);
    if (!soft) motionIn(view);
    if (state.tab === 'feed' && state.feedMode === 'gallery') {
      var onChip = view.querySelector('.gal-days .chip.on');
      if (onChip && onChip.scrollIntoView) onChip.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }

  /* ---------- Credits und Ränge ---------- */
  function applyCredit(data) {
    state.credit = data;
    state.creditUid = state.uid;
    state.creditErr = null;
    if (state.uid) {
      if (data && data.equipped) state.ranks[state.uid] = data.equipped; else delete state.ranks[state.uid];
      if (data && data.loot) {
        state.extras = state.extras || {};
        state.extras[state.uid] = { user_id: state.uid, frame: data.frame, card: data.card, boost_until: data.boost_until };
      }
    }
  }

  async function loadCredit() {
    var uid = state.uid;
    var r = await sb.rpc('credit_state');
    if (uid !== state.uid) return;
    if (r.error) {
      logError('Credits', r.error);
      state.credit = null;
      state.creditErr = humanError(r.error);
    } else {
      applyCredit(r.data);
    }
    refreshGroupSheet();
    render(true);
  }

  function rankShow(id) {
    var r = Logic.rankInfo(id);
    if (!r || !window.RoundsFx) return;
    try {
      window.RoundsFx.rank(document.body, { tier: r.tier, step: r.step, name: r.name, svg: Views.rankSvg(r.id, true), preview: true });
    } catch (e) { logError('Rang-Vorschau', e); }
  }

  async function creditCall(fn, args, okMsg) {
    if (state.creditBusy) return;
    state.creditBusy = true;
    try {
      var r = await sb.rpc(fn, args);
      if (r.error) { logError('Credits: ' + fn, r.error); toast(humanError(r.error), 'bad'); return; }
      applyCredit(r.data);
      if (okMsg) toast(okMsg, 'good');
      refreshGroupSheet();
      render(true);
      if (fn === 'buy_rank') rankShow(args.p_item);
    } finally { state.creditBusy = false; }
  }

  var NOTES_KEY = 'rounds_notes_v';
  /* Einmal nach einem Update zeigen, aber nie über etwas anderes. */
  function maybeNotes() {
    var N = window.RoundsNotes;
    if (!N || !state.group || !state.uid) return;
    try {
      var seen = Number(localStorage.getItem(NOTES_KEY)) || 0;
      if (seen >= N.latest()) return;
      if (window.RoundsTutorial && !window.RoundsTutorial.isDone(state.uid)) { localStorage.setItem(NOTES_KEY, String(N.latest())); return; }
      var busy = ['consent', 'sheet', 'wrapped', 'camera', 'lightbox'].some(function (id) { var n = $(id); return n && !n.hidden; });
      if (busy) return;
      state.notes = N.unseen(seen);
      state.mzGreet = !localStorage.getItem('rounds_mz_met');
      localStorage.setItem('rounds_mz_met', '1');
      openGroupSheet('notes');
      localStorage.setItem(NOTES_KEY, String(N.latest()));
    } catch (e) { logError('Neuigkeiten', e); }
  }

  /* Maskottchen in allen Platzhaltern eines Fensters anzeigen. */
  function paintMascots(scope) {
    if (!window.RoundsMuutze || !scope) return;
    Array.prototype.forEach.call(scope.querySelectorAll('.mz-slot'), function (slot) {
      if (slot.firstChild) return;
      window.RoundsMuutze.mount(slot, { mode: slot.getAttribute('data-mz') || 'idle', loop: true, tint: Number(slot.getAttribute('data-tint')) || 0 });
    });
  }

  /* ---------- Glücksrad ---------- */
  function rand01() {
    try { var a = new Uint32Array(1); window.crypto.getRandomValues(a); return a[0] / 4294967296; }
    catch (e) { return Math.random(); }
  }
  function wheelInit() {
    state.wheel = { ids: (state.members || []).map(function (m) { return m.user_id; }), rot: 0, spinning: false, winner: null };
  }
  function wheelTick() {
    if (!soundOn() || !fxCtx) return;
    try {
      var c = fxCtx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1500, t);
      o.frequency.exponentialRampToValueAtTime(700, t + 0.03);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + 0.06);
    } catch (e) { logError('Rad-Ton', e); }
  }
  function wheelSpin() {
    var w = state.wheel, items = Views.wheelItems(state), n = items.length;
    if (!w || w.spinning || n < 2) return;
    fxPrime();
    var spinner = $('wheel-rot'), pt = $('wheel-pt'), go = $('wheel-go'), res = document.querySelector('#sheet .wheel-res');
    if (!spinner) return;
    var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var pick = Math.min(n - 1, Math.floor(rand01() * n)), seg = 360 / n, from = w.rot || 0;
    var target = Logic.wheelTarget(n, pick, from, calm ? 1 : 5 + Math.floor(rand01() * 3), rand01() - 0.5);
    var dur = calm ? 500 : 5200 + Math.floor(rand01() * 800), t0 = performance.now(), last = Math.floor(from / seg);
    w.spinning = true; w.winner = null;
    if (res) res.innerHTML = '';
    if (go) go.disabled = true;
    function step(now) {
      if (!spinner.isConnected) { w.spinning = false; return; }
      var u = Math.min(1, (now - t0) / dur), rot = from + (target - from) * (1 - Math.pow(1 - u, 4));
      spinner.setAttribute('transform', 'rotate(' + rot.toFixed(2) + ')');
      var idx = Math.floor(rot / seg);
      if (idx !== last) {
        last = idx;
        wheelTick();
        if (pt) { pt.classList.remove('tick'); void pt.getBoundingClientRect(); pt.classList.add('tick'); }
        if (navigator.vibrate) { try { navigator.vibrate(6); } catch (e) { /* kein Vibrieren auf diesem Gerät */ } }
      }
      if (u < 1) { requestAnimationFrame(step); return; }
      w.rot = target % 360;
      w.spinning = false;
      var win = items[Logic.wheelSlice(n, target)] || items[pick];
      w.winner = win.id;
      if (res) { res.innerHTML = Views.wheelResult(state); paintMascots(res); }
      if (go) { go.disabled = false; go.textContent = 'Nochmal drehen'; }
      fxClink();
    }
    requestAnimationFrame(step);
  }

  /* ---------- Mein Weg ---------- */
  var GOAL_KEY = 'rounds_goal_';
  function readGoal() {
    try {
      var g = JSON.parse(localStorage.getItem(GOAL_KEY + state.uid) || 'null');
      return g && g.n > 0 && (g.kind === 'max' || g.kind === 'min') ? { kind: g.kind, n: Math.min(31, Math.floor(g.n)) } : null;
    } catch (e) { logError('Ziel lesen', e); return null; }
  }
  function saveGoal(g) {
    try {
      if (g) localStorage.setItem(GOAL_KEY + state.uid, JSON.stringify(g));
      else localStorage.removeItem(GOAL_KEY + state.uid);
    } catch (e) { logError('Ziel speichern', e); }
  }
  async function loadWay() {
    var wy = state.way;
    if (!wy) return;
    try {
      if (!sb || !navigator.onLine) throw new Error('Kein Netz');
      var rows = [];
      for (var off = 0; off < 3000; off += 1000) {
        var r = await sb.from('drinks').select('party_day,points,lat,lng').eq('user_id', state.uid).order('party_day', { ascending: false }).range(off, off + 999);
        if (r.error) throw r.error;
        rows = rows.concat(r.data || []);
        if ((r.data || []).length < 1000) break;
      }
      if (state.way !== wy) return;
      wy.stats = Logic.wayStats(rows, Logic.partyDay(new Date()));
    } catch (e) {
      logError('Mein Weg laden', e);
      if (state.way !== wy) return;
      wy.error = !navigator.onLine ? 'Ohne Netz lässt sich Mein Weg nicht laden.' : humanError(e);
    }
    if (state.gsheet === 'way') refreshGroupSheet();
  }
  function goalChanged(sel) {
    refreshGroupSheet();
    var again = document.querySelector('#sheet ' + sel);
    if (again) again.focus({ preventScroll: true });
  }

  function openGroupSheet(kind) {
    if (!state.group) return;
    state.person = null;
    if (kind === 'shop') { state.credit = null; state.creditErr = null; loadCredit(); }
    if (kind === 'wheel') wheelInit();
    if (kind === 'way') { state.way = { stats: null, error: null, goal: readGoal() }; loadWay(); }
    var html = Views.groupSheetView(kind, state);
    if (!html) return;
    state.gsheet = kind;
    var s = $('sheet');
    s.innerHTML = html;
    showSheet(s);
    document.body.style.overflow = 'hidden';
    paintBgThumbs(s);
    paintMascots(s);
    if (kind === 'profile') loadPush().catch(function (e) { logError('Push laden', e); });
  }

  /* ---------- Getränke einer Person (Rangliste, Verlauf, Mitglieder) ---------- */
  function openPerson(uid) {
    if (!state.group || !uid) return;
    var hit = (state.members || []).filter(function (x) { return x.user_id === uid; })[0];
    var row = (state.board || []).filter(function (x) { return x.user_id === uid; })[0];
    var name = hit && hit.profiles ? hit.profiles.display_name : (row ? row.display_name : '?');
    state.gsheet = null;
    state.person = { gid: state.group.id, uid: uid, name: name, period: state.period, drinks: null, row: null, error: null, limit: 30, turn: 0 };
    var s = $('sheet');
    s.hidden = true;
    s.innerHTML = '';
    renderPerson();
    return loadPerson();
  }

  function renderPerson() {
    var p = state.person, s = $('sheet');
    if (!p) return;
    var body = s.querySelector('.sheet-body');
    var top = body && !s.hidden ? body.scrollTop : 0;
    var previous = s.hidden ? null : captureSegPositions(s);
    s.innerHTML = Views.personSheetView(p, state);
    showSheet(s);
    document.body.style.overflow = 'hidden';
    slideSegIndicators(s, previous);
    hydratePhotos(s);
    var nb = s.querySelector('.sheet-body');
    if (nb) nb.scrollTop = top;
  }

  async function loadPerson() {
    var p = state.person;
    if (!p) return;
    var turn = ++p.turn;
    var stale = function () { return state.person !== p || p.turn !== turn || !$('sheet').querySelector('.person-card'); };
    try {
      if (!sb || state.offline || !navigator.onLine) {
        p.error = Logic.netText(state, 'Ohne Netz sind die Getränke nicht abrufbar.');
      } else {
        var from = Logic.periodStart(p.period, new Date()), rows = [];
        for (var off = 0; off < 3000; off += 500) {
          var q = sb.from('drinks').select(DRINK_COLS).eq('group_id', p.gid).eq('user_id', p.uid);
          if (from) q = q.gte('party_day', from);
          var r = await q.order('created_at', { ascending: false }).range(off, off + 499);
          if (r.error) throw r.error;
          if (stale()) return;
          rows = rows.concat(r.data || []);
          if ((r.data || []).length < 500) break;
        }
        var b = await sb.rpc('leaderboard', { p_group: p.gid, p_from: from });
        if (b.error) throw b.error;
        if (stale()) return;
        p.row = (b.data || []).filter(function (x) { return x.user_id === p.uid; })[0] || null;
        p.drinks = rows;
      }
    } catch (e) {
      logError('Getränke der Person', e);
      if (stale()) return;
      p.error = humanError(e);
    }
    if (!stale()) renderPerson();
  }

  function refreshGroupSheet() {
    var s = $('sheet');
    if (!state.gsheet || s.hidden || !state.group) return;
    if (state.wheel && state.wheel.spinning) return;
    var ae = document.activeElement;
    if (ae && s.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return;
    var html = Views.groupSheetView(state.gsheet, state);
    if (!html) { closeSheet(); return; }
    var body = s.querySelector('.sheet-body');
    var top = body ? body.scrollTop : 0;
    s.innerHTML = html;
    paintBgThumbs(s);
    paintMascots(s);
    var nb = s.querySelector('.sheet-body');
    if (nb) nb.scrollTop = top;
  }

  var bgCtl = null;
  function startBackground() {
    try {
      var B = window.RoundsBg, wrap = $('bg'), cv = $('bg-art');
      if (!B || !wrap || !cv) return;
      bgCtl = B.mount(wrap, cv, B.has(state.prefs.bg) ? state.prefs.bg : B.DEFAULT);
    } catch (e) { logError('Hintergrund', e); }
  }

  function setBg(id) {
    var B = window.RoundsBg;
    if (!B || !B.has(id)) return;
    state.prefs.bg = id;
    savePrefs();
    try { if (bgCtl) bgCtl.set(id); } catch (e) { logError('Hintergrund wechseln', e); }
    Array.prototype.forEach.call(document.querySelectorAll('.bgp[data-bg]'), function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-bg') === id ? 'true' : 'false');
    });
  }

  function paintBgThumbs(root) {
    try {
      var B = window.RoundsBg;
      if (!B) return;
      Array.prototype.forEach.call(root.querySelectorAll('canvas[data-bgthumb]'), function (cv) { B.thumb(cv, cv.getAttribute('data-bgthumb')); });
    } catch (e) { logError('Hintergrund-Vorschau', e); }
  }

  function paintBars(root, animate) {
    try { if (window.RoundsDots) window.RoundsDots.bars(root, animate); } catch (e) { logError('Punktebalken', e); }
  }

  function flipOnLoad(img) {
    var t = img.closest && img.closest('.gal-tile');
    if (!t) return;
    var done = function () { t.classList.add('in'); };
    if (img.complete && img.naturalWidth) { done(); return; }
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }

  function softSwap(fn) {
    if (!document.startViewTransition || reducedMotion()) { fn(); return; }
    document.startViewTransition(function () { skipAnim = true; fn(); });
  }

  function tabHtml(tab) {
    if (tab === 'admin') return Views.adminView(state);
    syncStand();
    var html;
    var waiting = (tab === 'rank' || tab === 'feed' || tab === 'group') && !state.offline && state.group && state.loadedGroup !== state.group.id;
    if (waiting) return Views.pendingBar(state) + Views.skeletonView(tab);
    if (tab === 'feed') html = Views.feedView(state);
    else if (tab === 'group') html = Views.groupView(state);
    else html = Views.rankView(state);
    return Views.pendingBar(state) + (tab === 'rank' ? Views.installBanner(state) : '') + html;
  }

  function leaveMap() {
    if (map) {
      try { map.remove(); } catch (e) { logError('Karte entfernen', e); }
    }
    map = null; mapEl = null; markerLayer = null;
  }

  function switchTab(tab) {
    var from = TAB_ORDER.indexOf(state.tab), to = TAB_ORDER.indexOf(tab);
    slideDir = from === to || from < 0 || to < 0 ? null : (to > from ? 'next' : 'prev');
    state.tab = tab;
    boardSpot = null;
    render(false);
    if (tab === 'admin') loadAdmin();
  }


  /* ---------- Wischen zwischen den Reitern ---------- */
  var skipAnim = false;
  var swipeBlockUntil = 0;

  var MAP_GHOST = '<div class="swipe-ghost"><svg class="ic" aria-hidden="true"><use href="#i-map"></use></svg><b>Karte</b></div>';

  function initSwipe() {
    var view = $('view');
    var g = null;
    var busy = false;

    function overlayOpen() {
      return !$('sheet').hidden || !$('lightbox').hidden || !$('camera').hidden || !$('wrapped').hidden;
    }

    function eligible(t, x) {
      if (TAB_ORDER.indexOf(state.tab) < 0) return false;
      if (busy || !state.uid || !state.group || overlayOpen()) return false;
      var app = $('screen-app');
      if (!app || app.hidden) return false;
      if (x < 24 || x > window.innerWidth - 24) return false;
      if (!t || !t.closest) return false;
      if (t.closest('input,textarea,select,.gal-days,[data-noswipe]')) return false;
      var onTabs = !!t.closest('.tabs');
      if (!onTabs && !t.closest('#view')) return false;
      if (!onTabs && state.tab === 'map') return false;
      return true;
    }

    function makePane(dir) {
      var target = TAB_ORDER[TAB_ORDER.indexOf(state.tab) + dir];
      if (!target) return null;
      var r = view.getBoundingClientRect();
      var el = document.createElement('div');
      el.className = 'swipe-pane';
      el.setAttribute('aria-hidden', 'true');
      el.style.top = r.top + 'px';
      el.style.left = r.left + 'px';
      el.style.width = r.width + 'px';
      el.style.height = r.height + 'px';
      el.innerHTML = target === 'map' ? MAP_GHOST : tabHtml(target);
      Array.prototype.forEach.call(el.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
      view.parentNode.insertBefore(el, view.nextSibling);
      if (target !== 'map') { hydratePhotos(el); paintBars(el, false); paintBgThumbs(el); }
      return { el: el, target: target, dir: dir };
    }

    function dropPane() {
      if (g && g.pane) {
        if (g.pane.el.parentNode) g.pane.el.parentNode.removeChild(g.pane.el);
        g.pane = null;
      }
    }

    function rubber(dx, W) {
      var limit = W * 0.2;
      return (dx < 0 ? -1 : 1) * limit * (1 - Math.exp(-Math.abs(dx) / (W * 0.45)));
    }

    function place(dx) {
      var W = view.clientWidth || window.innerWidth;
      var dir = dx < 0 ? 1 : -1;
      var has = TAB_ORDER[TAB_ORDER.indexOf(state.tab) + dir] !== undefined;
      var off;
      if (has) {
        if (!g.pane || g.pane.dir !== dir) { dropPane(); g.pane = makePane(dir); }
        off = dx;
      } else {
        dropPane();
        off = rubber(dx, W);
      }
      view.style.willChange = 'transform';
      view.style.transition = 'none';
      view.style.transform = 'translate3d(' + off + 'px,0,0)';
      view.style.opacity = String(1 - 0.35 * Math.min(1, Math.abs(off) / W));
      if (g.pane) {
        g.pane.el.style.transition = 'none';
        g.pane.el.style.transform = 'translate3d(' + (off + (dir > 0 ? W : -W)) + 'px,0,0)';
      }
      g.off = off;
      g.dir = dir;
    }

    function settle(commit, velocity) {
      var W = view.clientWidth || window.innerWidth;
      var pane = g.pane;
      var dir = g.dir;
      var toView = commit ? -dir * W : 0;
      var remaining = Math.abs(toView - g.off);
      var dur = Math.max(200, Math.min(380, remaining / Math.max(Math.abs(velocity), 0.5)));
      var ease = commit ? 'cubic-bezier(.2,.85,.25,1)' : 'var(--spring)';
      if (!commit) dur = 480;
      var tr = 'transform ' + Math.round(dur) + 'ms ' + ease + ',opacity ' + Math.round(dur) + 'ms ease-out';
      view.style.transition = tr;
      view.style.transform = 'translate3d(' + toView + 'px,0,0)';
      view.style.opacity = commit ? '0.6' : '1';
      if (pane) {
        pane.el.style.transition = 'transform ' + Math.round(dur) + 'ms ' + ease;
        pane.el.style.transform = 'translate3d(' + (commit ? 0 : dir * W) + 'px,0,0)';
      }
      busy = true;
      var target = pane ? pane.target : null;
      g = null;
      setTimeout(function () {
        if (commit && target) {
          skipAnim = true;
          slideDir = null;
          state.tab = target;
          render(false);
        }
        view.style.transition = 'none';
        view.style.transform = '';
        view.style.opacity = '';
        view.style.willChange = '';
        if (pane && pane.el.parentNode) pane.el.parentNode.removeChild(pane.el);
        busy = false;
      }, Math.round(dur) + 40);
    }

    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { if (g && g.locked === 'h') settle(false, 0); g = null; return; }
      var t = e.touches[0];
      if (!eligible(e.target, t.clientX)) { g = null; return; }
      g = { x0: t.clientX, y0: t.clientY, locked: null, pane: null, off: 0, dir: 1, samples: [{ x: t.clientX, t: Date.now() }] };
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!g || g.locked === 'v') return;
      if (e.touches.length !== 1) { if (g.locked === 'h') settle(false, 0); else g = null; return; }
      var t = e.touches[0];
      var dx = t.clientX - g.x0;
      var dy = t.clientY - g.y0;
      if (!g.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        g.locked = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v';
        if (g.locked === 'v') return;
      }
      if (e.cancelable) e.preventDefault();
      g.samples.push({ x: t.clientX, t: Date.now() });
      if (g.samples.length > 6) g.samples.shift();
      place(dx);
    }, { passive: false });

    function release(cancelled) {
      if (!g) return;
      if (g.locked !== 'h') { g = null; return; }
      swipeBlockUntil = Date.now() + 400;
      var W = view.clientWidth || window.innerWidth;
      var b = g.samples[g.samples.length - 1];
      var a = g.samples[0];
      for (var i = 0; i < g.samples.length; i++) {
        if (b.t - g.samples[i].t <= 120) { a = g.samples[i]; break; }
      }
      var v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
      var commit = !cancelled && !!g.pane && (Math.abs(g.off) > W * 0.3 ||
        (Math.abs(v) > 0.45 && (v < 0) === (g.off < 0) && Math.abs(g.off) > 16));
      settle(commit, v);
    }
    document.addEventListener('touchend', function () { release(false); }, { passive: true });
    document.addEventListener('touchcancel', function () { release(true); }, { passive: true });
  }

  /* ---------- Fenster nach unten wegwischen (Griff oder Kopfzeile) ---------- */
  function initSheetSwipe() {
    var s = $('sheet');
    var d = null;
    function reset(card) {
      card.style.transition = 'transform 260ms var(--spring)';
      card.style.transform = '';
    }
    s.addEventListener('touchstart', function (e) {
      d = null;
      var t = e.target;
      if (e.touches.length !== 1 || !t.closest) return;
      var card = t.closest('.sheet-card');
      if (!card || t.closest('button,input,select,textarea,a,label')) return;
      if (t !== card && !t.closest('.sheet-head')) return;
      d = { card: card, y: e.touches[0].clientY, t: Date.now(), dy: 0 };
    }, { passive: true });
    s.addEventListener('touchmove', function (e) {
      if (!d) return;
      d.dy = Math.max(0, e.touches[0].clientY - d.y);
      if (e.cancelable) e.preventDefault();
      d.card.style.animation = 'none';
      d.card.style.transition = 'none';
      d.card.style.transform = 'translate3d(0,' + d.dy + 'px,0)';
    }, { passive: false });
    function end(cancelled) {
      if (!d) return;
      var x = d;
      d = null;
      var far = x.dy > 120 || (x.dy > 40 && x.dy / Math.max(1, Date.now() - x.t) > 0.6);
      // Ein Getränk mit Foto geht nicht durch eine Wischgeste verloren.
      var keep = state.log && (state.log.blob || state.log.saving);
      if (cancelled || !far || keep) { reset(x.card); return; }
      x.card.style.transition = 'transform 180ms ease-in';
      x.card.style.transform = 'translate3d(0,100%,0)';
      setTimeout(function () { if (x.card.isConnected) closeSheet(); }, reducedMotion() ? 0 : 180);
    }
    s.addEventListener('touchend', function () { end(false); }, { passive: true });
    s.addEventListener('touchcancel', function () { end(true); }, { passive: true });
  }

  /* ---------- Fotos (signierte Links) ---------- */
  async function hydratePhotos(root) {
    if (!root || !sb || state.offline) return;
    var imgs = Array.prototype.slice.call(root.querySelectorAll('img[data-path]'));
    var now = Date.now();
    var need = [];
    imgs.forEach(function (img) {
      var p = img.getAttribute('data-path');
      var c = photoCache[p];
      if ((!c || now - c.t > PHOTO_TTL_MS) && need.indexOf(p) === -1) need.push(p);
    });
    if (need.length) {
      try {
        var r = await sb.storage.from(BUCKET).createSignedUrls(need, 3600);
        if (r.error) throw r.error;
        (r.data || []).forEach(function (o) {
          if (o.signedUrl) photoCache[o.path] = { url: o.signedUrl, t: Date.now() };
        });
      } catch (e) {
        logError('Foto-Links', e);
      }
    }
    imgs.forEach(function (img) {
      var c = photoCache[img.getAttribute('data-path')];
      if (c && img.getAttribute('src') !== c.url) {
        flipOnLoad(img);
        // Ohne Netz lieber die ruhige Fläche als ein kaputtes Bild.
        img.addEventListener('error', function () { img.removeAttribute('src'); }, { once: true });
        img.src = c.url;
      }
    });
  }

  /* ---------- Bestätigen im Rounds-Design ---------- */
  // Antwort: null = abgebrochen, sonst der eingetippte Text (ohne Eingabefeld '').
  function ask(o) {
    var d = $('ask');
    if (!d || typeof d.showModal !== 'function') {
      logError('Bestätigungsfenster', new Error('dialog wird nicht unterstützt'));
      var plain = o.label ? window.prompt(o.text) : (window.confirm(o.text) ? '' : null);
      return Promise.resolve(plain);
    }
    if (d.open) return Promise.resolve(null);
    var input = $('ask-input'), ok = $('ask-ok');
    $('ask-title').textContent = o.title;
    $('ask-text').textContent = o.text;
    $('ask-label').textContent = o.label || '';
    $('ask-field').hidden = !o.label;
    input.value = '';
    ok.textContent = o.ok;
    ok.className = 'btn ' + (o.danger ? 'danger' : 'primary');
    return new Promise(function (resolve) {
      d.returnValue = '';
      d.addEventListener('close', function () {
        resolve(d.returnValue === 'ok' ? input.value : null);
      }, { once: true });
      d.showModal();
      (o.label ? input : $('ask-no')).focus();
    });
  }

  function initAsk() {
    var d = $('ask');
    if (!d) return;
    $('ask-form').addEventListener('submit', function (e) {
      e.preventDefault();
      e.stopPropagation();
      d.close('ok');
    });
    $('ask-no').addEventListener('click', function () { d.close(''); });
    d.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === d) d.close(''); });
    d.addEventListener('keydown', function (e) { e.stopPropagation(); });
  }

  /* ---------- Nach oben und Sprunglink ---------- */
  function initScrollAids() {
    var view = $('view'), up = $('to-top'), skip = $('skip');
    if (!view) return;
    view.addEventListener('scroll', syncHead, { passive: true });
    window.addEventListener('resize', placeTabThumb);
    window.addEventListener('resize', function () { if (!$('screen-auth').hidden) slideSegIndicators($('screen-auth')); });
    if (up) {
      view.addEventListener('scroll', function () { up.hidden = view.scrollTop < 600; }, { passive: true });
      up.addEventListener('click', function () {
        // Lädt gerade ein Zeitraum, würde sein Zeichnen weiches Scrollen auf halbem Weg anhalten.
        var jump = !!boardSpot || reducedMotion();
        boardSpot = null;
        view.scrollTo({ top: 0, behavior: jump ? 'auto' : 'smooth' });
        view.focus({ preventScroll: true });
      });
    }
    if (skip) skip.addEventListener('click', function (e) { e.preventDefault(); view.focus(); });
  }

  /* ---------- Auswahlfelder im Rounds-Design ---------- */
  function pickName(sel) {
    var l = sel.closest('label');
    var t = sel.getAttribute('aria-label') || (l && l.firstChild && l.firstChild.nodeType === 3 ? l.firstChild.textContent.trim() : '');
    return t || 'Auswählen';
  }

  function wrapSelect(sel) {
    if (sel.hasAttribute('data-pk') || !sel.parentNode) return;
    sel.setAttribute('data-pk', '1');
    sel.tabIndex = -1;
    var box = document.createElement('span'), hit = document.createElement('button');
    box.className = 'pk';
    hit.type = 'button';
    hit.className = 'pk-hit';
    hit.setAttribute('aria-haspopup', 'dialog');
    var name = pickName(sel);
    var label = function () {
      var o = sel.options[sel.selectedIndex];
      hit.setAttribute('aria-label', name + (o ? ': ' + o.textContent : ''));
    };
    sel.parentNode.insertBefore(box, sel);
    box.appendChild(sel);
    box.appendChild(hit);
    label();
    hit.addEventListener('focus', label);
    hit.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!sel.disabled) openPick(sel, name);
    });
  }

  function openPick(sel, name) {
    var d = $('pick'), list = $('pick-list');
    if (!d || typeof d.showModal !== 'function') { logError('Auswahlfenster', new Error('dialog wird nicht unterstützt')); return; }
    if (d.open) return;
    $('pick-title').textContent = name;
    list.textContent = '';
    Array.prototype.forEach.call(sel.options, function (o, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick-opt';
      b.textContent = o.textContent;
      b.disabled = o.disabled;
      if (i === sel.selectedIndex) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () {
        d.close();
        // Die Ansicht kann sich inzwischen neu aufgebaut haben.
        var live = sel.isConnected ? sel : (sel.id ? $(sel.id) : null);
        if (!live) { toast('Ansicht wurde aktualisiert. Bitte nochmal wählen.', 'bad'); return; }
        if (live.value === o.value) return;
        live.value = o.value;
        live.dispatchEvent(new Event('input', { bubbles: true }));
        live.dispatchEvent(new Event('change', { bubbles: true }));
      });
      list.appendChild(b);
    });
    d.showModal();
    placePick(d, sel.closest('.pk') || sel);
    var cur = list.querySelector('[aria-current]');
    if (cur) cur.focus();
  }

  // Wie das iOS-Menü: direkt am Feld, bei wenig Platz nach oben.
  function placePick(d, field) {
    var r = field.getBoundingClientRect(), edge = 10;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    d.style.width = Math.min(vw - 2 * edge, Math.max(250, r.width)) + 'px';
    var w = d.offsetWidth, h = d.offsetHeight;
    var left = Math.max(edge, Math.min(r.left, vw - w - edge));
    var up = r.top + h > vh - edge && r.bottom - h >= edge;
    var top = up ? r.bottom - h : Math.max(edge, Math.min(r.top, vh - h - edge));
    d.style.left = left + 'px';
    d.style.top = top + 'px';
    d.style.transformOrigin = (r.left + r.width / 2 - left) + 'px ' + (up ? '100%' : '0');
  }

  function initPick() {
    var d = $('pick');
    if (!d) return;
    d.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === d) d.close(); });
    d.addEventListener('keydown', function (e) { e.stopPropagation(); });
    window.addEventListener('resize', function () { if (d.open) d.close(); });
    var scan = function () { Array.prototype.forEach.call(document.querySelectorAll('select:not([data-pk])'), wrapSelect); };
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    scan();
  }

  /* ---------- Karte ---------- */
  var MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  var MAP_LIBS = [
    'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.js',
    'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js'
  ];
  var MAP_CSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.css';
  var mapLibs = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { s.remove(); reject(new Error('Nicht geladen: ' + src)); };
      document.head.appendChild(s);
    });
  }

  function loadMapLibs() {
    if (mapLibs) return mapLibs;
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = MAP_CSS;
    document.head.appendChild(css);
    mapLibs = loadScript(MAP_LIBS[0]).then(function () { return loadScript(MAP_LIBS[1]); });
    mapLibs.catch(function () { mapLibs = null; });
    return mapLibs;
  }

  // Helle Vektorkarte; wenn sie nicht geht, die einfache OpenStreetMap-Karte.
  function addBaseMap(m) {
    var done = false;
    function raster(e) {
      if (done || map !== m) return;
      done = true;
      logError('Vektorkarte, nutze Ersatzkarte', e);
      window.L.tileLayer(TILES, { maxZoom: 19, attribution: '&copy; OpenStreetMap-Mitwirkende' }).addTo(m);
    }
    loadMapLibs().then(function () {
      if (map !== m) return;
      var layer = window.L.maplibreGL({ style: MAP_STYLE });
      layer.addTo(m);
      var gl = layer.getMaplibreMap(), loaded = false;
      gl.once('load', function () { loaded = true; });
      gl.on('error', function (ev) {
        if (loaded) { logError('Vektorkarte', ev.error || ev); return; }
        if (done || map !== m) return;
        m.removeLayer(layer);
        raster(ev.error || ev);
      });
      m.attributionControl.addAttribution('<a href="https://openfreemap.org">OpenFreeMap</a> © OpenMapTiles · OSM');
    }).catch(raster);
  }

  function initMap() {
    var el = $('map');
    if (!el) return;
    if (!window.L) {
      el.innerHTML = '<div class="empty">Die Karte konnte nicht geladen werden.<br><span class="muted">Internet prüfen und neu laden.</span></div>';
      return;
    }
    mapEl = el;
    mapFitted = false;
    map = window.L.map(el, { zoomControl: false, worldCopyJump: true, maxZoom: 19 }).setView([51.1, 10.4], 5);
    window.L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.attributionControl.setPrefix(false);
    addBaseMap(map);
    markerLayer = window.L.layerGroup().addTo(map);
    updateMarkers();
    setTimeout(function () { if (map) map.invalidateSize(); }, 120);
  }

  var SPOT_ZOOM = 18, spotTurn = 0;

  // Erst nah heranfahren, dann die Bilder dieses Ortes auflisten.
  function zoomToSpot(c) {
    var m = map, turn = ++spotTurn;
    if (!m) return;
    m.closePopup();
    var open = function () { if (map === m && turn === spotTurn) openSpot(c); };
    if (m.getZoom() >= SPOT_ZOOM) { open(); return; }
    if (reducedMotion()) { m.setView([c.lat, c.lng], SPOT_ZOOM, { animate: false }); open(); return; }
    m.once('moveend', open);
    m.flyTo([c.lat, c.lng], SPOT_ZOOM, { duration: 0.9 });
  }

  function openSpot(c) {
    var popup = window.L.popup({
      maxWidth: 300, maxHeight: Math.max(180, Math.round(map.getSize().y * 0.5)),
      offset: [0, -30], autoPanPadding: [16, 24]
    }).setLatLng([c.lat, c.lng]).setContent(Views.mapPopup(c, state));
    popup.openOn(map);
    var el = popup.getElement();
    hydratePhotos(el);
    // Leaflet hält Klicks im Popup fest, deshalb hier direkt anhängen.
    Array.prototype.forEach.call(el.querySelectorAll('[data-spot]'), function (b) {
      b.addEventListener('click', function () {
        var path = b.getAttribute('data-spot'), photo = photoCache[path];
        if (!photo) { toast('Foto lädt noch. Bitte kurz warten.'); return; }
        var d = findDrinkByPath(path);
        var name = d && d.profiles && d.profiles.display_name ? d.profiles.display_name : '?';
        showLightbox(photo.url, d ? name + ' · ' + Logic.drinkLabel(d) + ' · ' + Logic.timeAgo(d.created_at, new Date()) : '', false, Logic.songFromDrink(d), path);
      });
    });
  }

  function updateMarkers() {
    if (!map || !markerLayer) return;
    markerLayer.clearLayers();
    var members = state.members.length || 1;
    var visible = state.mapDrinks.filter(function (d) {
      return d.lat != null && !Logic.isDisputed((d.drink_flags || []).length, members);
    });
    var points = [];
    Logic.clusterDrinks(visible).forEach(function (c) {
      var latest = c.drinks[0];
      var nm = latest.profiles && latest.profiles.display_name ? latest.profiles.display_name : '?';
      var html = '<div class="mk" style="--c:' + Logic.colorFor(latest.user_id) + '">' +
        '<img data-path="' + Logic.esc(latest.photo_path) + '" alt="">' +
        '<span class="mk-i">' + Logic.esc(Logic.initial(nm)) + '</span>' +
        (c.drinks.length > 1 ? '<i>' + c.drinks.length + '</i>' : '') + '</div>';
      var marker = window.L.marker([c.lat, c.lng], {
        icon: window.L.divIcon({ className: '', html: html, iconSize: [56, 56], iconAnchor: [28, 28], popupAnchor: [0, -30] })
      });
      marker.on('click', function () { zoomToSpot(c); });
      marker.addTo(markerLayer);
      points.push([c.lat, c.lng]);
    });
    if (mapEl) hydratePhotos(mapEl);
    if (!mapFitted && points.length) {
      map.fitBounds(points, { padding: [50, 50], maxZoom: 16 });
      mapFitted = true;
    }
  }

  /* ---------- Getränk loggen ---------- */
  var RECENT_KEY = 'runde_recent_';

  function loadRecent() {
    try {
      var raw = localStorage.getItem(RECENT_KEY + state.uid);
      return raw ? Logic.sanitizeRecent(JSON.parse(raw)) : [];
    } catch (e) { logError('Zuletzt-Liste lesen', e); return []; }
  }

  function rememberRecent(drink) {
    try { localStorage.setItem(RECENT_KEY + state.uid, JSON.stringify(Logic.rememberDrink(loadRecent(), drink))); }
    catch (e) { logError('Zuletzt-Liste speichern', e); }
  }

  function logCtx() {
    var gid = state.group.id;
    var d = state.log && state.log.edit ? state.log.edit.drink : null;
    var base = d ? Logic.editBase(state.drinks, d, state.today) : null;
    return {
      recent: state.log && state.log.recent ? state.log.recent : [],
      streak: {
        on: !!state.group.streak_on,
        lastMs: base ? base.lastMs : Logic.lastDrinkMs(state.drinks, (state.pending || []).filter(function (i) { return i.groupId === gid; }), state.uid),
        nowMs: base ? base.nowMs : Date.now()
      },
      usage: base ? base.usage : state.today,
      boost: d ? Number(d.boost_p) > 0 : !!(window.RoundsExtras && window.RoundsExtras.boostActive(state, state.uid)),
      noCounters: state.health === 'off',
      limits: { points: state.group.daily_limit == null ? null : Number(state.group.daily_limit), grams: state.group.alcohol_limit_g == null ? null : Number(state.group.alcohol_limit_g) }
    };
  }

  function openLog() {
    if (!state.group) { toast('Erst eine Gruppe erstellen oder beitreten.'); return; }
    var p = Logic.presetByKey('pils');
    state.log = {
      category: 'bier', presetKey: p.key, custom: false, name: p.name, abv: p.abv, sizeMl: 500,
      step: 'find', browse: null, q: '',
      blob: null, previewUrl: null, geo: { status: 'pending' }, saving: false, recent: loadRecent()
    };
    renderSheet();
    bindSheetViewport(true);
    startGeo();
    var ls = state.log;
    loadToday().then(function () { if (state.log === ls) updateLogUI(); });
  }

  function feedDrink(id) {
    return (state.drinks || []).concat(...Object.values((state.feed && state.feed.open) || {}).map(function (l) { return l || []; }))
      .filter(function (d) { return d.id === id; })[0] || null;
  }

  function openEdit(id) {
    var d = feedDrink(id), f = Logic.logFromRecent(d);
    if (!f) { toast('Dieses Getränk lässt sich gerade nicht ändern.', 'bad'); return; }
    if (!Logic.canEdit(d, state.uid, new Date())) { toast('Ändern geht nur am selben Abend, bis 6 Uhr morgens.', 'bad'); render(true); return; }
    var ls = Object.assign({ edit: { drink: d, start: f }, step: 'form', browse: null, q: '', typed: { abv: true, ml: true }, saving: false, recent: loadRecent() }, f);
    state.log = ls;
    renderSheet('#log-picked');
    bindSheetViewport(true);
    loadToday().then(function () { if (state.log === ls) updateLogUI(); });
  }

  function showSheet(s) {
    var opening = s.hidden;
    s.hidden = false;
    if (!opening) return;
    s.classList.add('enter');
    setTimeout(function () { s.classList.remove('enter'); }, 520);
  }

  function shake(el) {
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(function () { el.classList.remove('shake'); }, 600);
  }

  var TAB_ORDER = ['rank', 'feed', 'map', 'group'];
  var slideDir = null;

  /* focus: Selektor, der nach dem Neuzeichnen den Fokus bekommt (Tastatur, Screenreader). */
  function renderSheet(focus) {
    var s = $('sheet'), card = $('log-card');
    var body = s.querySelector('.sheet-body');
    var scroll = body && card && card.getAttribute('data-mode') === Views.logMode(state.log) ? body.scrollTop : 0;
    s.innerHTML = Views.logSheetView(state.log, logCtx());
    showSheet(s);
    document.body.style.overflow = 'hidden';
    var nb = s.querySelector('.sheet-body');
    if (nb) nb.scrollTop = scroll;
    var el = focus ? s.querySelector(focus) : null;
    if (el) el.focus({ preventScroll: true });
  }

  /* Beim Tippen nur Liste und Sichtbarkeit ändern: Das Suchfeld behält Fokus und Tastatur. */
  function updateFind() {
    var ls = state.log, card = $('log-card');
    if (!ls || !card) return;
    var mode = Views.logMode(ls);
    card.setAttribute('data-mode', mode);
    $('log-start').hidden = mode !== 'start';
    $('log-found').hidden = mode !== 'hits';
    $('log-form').hidden = $('log-foot').hidden = mode !== 'form';
    $('log-hits').innerHTML = Views.logHits(ls);
    $('log-hits-n').textContent = Views.logHitsTitle(ls);
    card.querySelector('.sheet-body').scrollTop = 0;
  }

  function closeSheet() {
    state.gsheet = null;
    state.person = null;
    state.pushHelp = false;
    stopChat();
    bindSheetViewport(false);
    if (snd.source === 'log' || snd.source === 'try') stopSong();
    if (state.log && state.log.previewUrl) URL.revokeObjectURL(state.log.previewUrl);
    state.log = null;
    state.cs = null;
    if (state.abend && state.abend.url) URL.revokeObjectURL(state.abend.url);
    state.abend = null;
    var s = $('sheet');
    s.hidden = true;
    s.innerHTML = '';
    document.body.style.overflow = '';
    closeCameraOverlay();
  }

  function updateLogUI() {
    if (!state.log) return;
    var pv = $('log-preview');
    if (pv) pv.innerHTML = Views.logPreview(state.log, logCtx());
    updateSaveBtn();
  }

  function updateSaveBtn() {
    var b = $('log-save');
    if (b && state.log) b.disabled = Views.logSaveDisabled(state.log);
  }

  function setGeo(ls, geo) {
    if (state.log !== ls) return;
    ls.geo = geo;
    var el = $('log-geo');
    if (el) {
      // Die offene Frage steht fest über Speichern, alles andere liegt unter Mehr.
      $(geo.status === 'ask' ? 'log-ask' : 'log-geo-home').appendChild(el);
      el.innerHTML = Views.geoLine(geo);
    }
    var sum = $('log-more-sum'); if (sum) sum.textContent = Views.moreLabel(ls);
  }

  async function startGeo() {
    var ls = state.log;
    if (!navigator.geolocation) { setGeo(ls, { status: 'unavailable' }); return; }
    if (state.prefs.geo === 'off') { setGeo(ls, { status: 'off' }); return; }
    if (state.prefs.geo !== 'auto') { setGeo(ls, { status: 'ask' }); return; }
    if (lastGeo && Date.now() - lastGeo.t < 120000) { setGeo(ls, { status: 'ok', lat: lastGeo.lat, lng: lastGeo.lng }); return; }
    var perm = await permState('geolocation');
    if (state.log !== ls) return;
    if (perm === 'denied') { setGeo(ls, { status: 'off' }); return; }
    navigator.geolocation.getCurrentPosition(function (pos) {
      lastGeo = { lat: pos.coords.latitude, lng: pos.coords.longitude, t: Date.now() };
      setGeo(ls, { status: 'ok', lat: lastGeo.lat, lng: lastGeo.lng });
    }, function (err) {
      logError('Standort', err);
      if (err && err.code === 1) {
        state.prefs.geo = 'off';
        savePrefs();
        setGeo(ls, { status: 'off' });
        return;
      }
      setGeo(ls, { status: 'error' });
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }

  /* Zurück zur Auswahl: browse zeigt die Liste einer Art, null den Einstieg. */
  function browseLog(key, focus) {
    var ls = state.log;
    if (!ls) return;
    ls.step = 'find'; ls.browse = key; ls.q = '';
    renderSheet(focus);
  }

  function showPicked() {
    var ls = state.log;
    ls.step = 'form'; ls.browse = null; ls.q = '';
    renderSheet('#log-picked');
  }

  function pickPreset(key, sizeMl) {
    var ls = state.log;
    var p = Logic.presetByKey(key);
    if (!ls || !p) return;
    var keep = !ls.custom && ls.presetKey === p.key && ls.category === p.category;
    ls.custom = false;
    ls.category = p.category;
    ls.presetKey = p.key; ls.name = p.name; ls.abv = p.abv;
    if (sizeMl || !keep) ls.sizeMl = sizeMl || p.ml || Logic.categoryByKey(p.category).defaultSize;
    showPicked();
  }

  function pickCustom(name) {
    var ls = state.log;
    if (!ls) return;
    var searched = !!String(ls.q || '').trim();
    // Nur „Menge oder Alkohol selbst eingeben“ behält die Werte. Suche und Einstieg beginnen wie openLog mit Bier.
    if (searched || ls.step === 'find') {
      ls.category = (!searched && ls.browse) || 'bier';
      ls.abv = Logic.presetsOf(ls.category)[0].abv;
      ls.sizeMl = Logic.categoryByKey(ls.category).defaultSize;
    }
    ls.custom = true; ls.presetKey = null; ls.name = name || '';
    ls.typed = {};
    showPicked();
  }

  /* Artwechsel bei Eigenes: Unberührte Felder bekommen die Startwerte der neuen Art, Eingetipptes bleibt. */
  function customCategory(key) {
    var ls = state.log;
    if (ls.category === key) return; // input und change melden denselben Wechsel
    var typed = ls.typed || {};
    ls.category = key;
    if (!typed.abv) { ls.abv = Logic.presetsOf(key)[0].abv; $('log-abv').value = Logic.fmt(ls.abv); }
    if (!typed.ml) { ls.sizeMl = Logic.categoryByKey(key).defaultSize; $('log-ml').value = ls.sizeMl; }
    $('log-art-hint').hidden = key !== 'spirituose';
    $('log-picked').outerHTML = Views.logPicked(ls);
  }

  /* ---------- Chat ---------- */
  var CHAT_PREFIX = 'runde_chat_';
  var CHAT_POLL_MS = 5000, CHAT_LIMIT = 100, UNREAD_POLL_MS = 45000;
  var chatTimer = null, chatLoading = false, chatErrLogged = false;

  function chatReadKey(gid) { return CHAT_PREFIX + state.uid + '_' + gid; }

  function chatLastRead(gid) {
    try { return Number(localStorage.getItem(chatReadKey(gid))) || 0; }
    catch (e) { logError('Chat: gelesen lesen', e); return 0; }
  }

  function chatMarkRead(gid, iso) {
    var ms = new Date(iso).getTime();
    if (!isFinite(ms)) return;
    try {
      if (ms + 1 > chatLastRead(gid)) localStorage.setItem(chatReadKey(gid), String(ms + 1));
    } catch (e) { logError('Chat: gelesen speichern', e); }
  }

  function chatTableMissing(e) {
    var m = String((e && e.message) || '') + ' ' + String((e && e.code) || '');
    return /PGRST205|PGRST202|42P01|schema cache|could not find the (table|function)|relation .*messages/i.test(m);
  }

  function updateChatBadge() {
    var b = document.querySelector('.chat-btn');
    if (!b) return;
    b.hidden = !state.group;
    var dot = b.querySelector('.unread');
    var n = state.unread || 0;
    if (dot) dot.hidden = n <= 0;
    b.setAttribute('aria-label', n > 0 ? 'Chat, ' + n + (n === 1 ? ' neue Nachricht' : ' neue Nachrichten') : 'Chat');
  }

  function sendBadge(msg) {
    if (!navigator.serviceWorker) return;
    msg.type = 'badge';
    navigator.serviceWorker.ready.then(function (r) { if (r.active) r.active.postMessage(msg); })
      .catch(function (e) { logError('Zahl am Symbol', e); });
  }

  function badgeRead(gid) {
    var ids = (state.groups || []).map(function (g) { return g.id; });
    sendBadge({ gid: gid, groups: ids.length ? ids : null });
  }

  async function checkUnread() {
    if (!sb || !state.session || !state.group || state.offline || navigator.onLine === false || state.chat) return;
    var gid = state.group.id;
    var since = chatLastRead(gid);
    var q = sb.from('messages').select('id', { count: 'exact', head: true }).eq('group_id', gid).neq('user_id', state.uid);
    if (since) q = q.gt('created_at', new Date(since).toISOString());
    var r = await q;
    if (!state.group || state.group.id !== gid || state.chat) return;
    if (r.error) {
      if (!chatErrLogged) { chatErrLogged = true; logError('Chat: ungelesen zählen', r.error); }
      state.unread = 0;
    } else {
      state.unread = r.count || 0;
    }
    updateChatBadge();
    var l = await sb.from('messages').select('user_id,body,created_at').eq('group_id', gid).order('created_at', { ascending: false }).limit(1);
    if (!state.group || state.group.id !== gid) return;
    if (l.error) { logError('Chat: letzte Nachricht', l.error); return; }
    var m = l.data && l.data[0];
    var who = m && (state.members || []).filter(function (x) { return x.user_id === m.user_id; })[0];
    var next = m ? { name: who && who.profiles ? who.profiles.display_name : 'Jemand', body: m.body } : null;
    var changed = JSON.stringify([state.lastMsg, state.shownUnread]) !== JSON.stringify([next, state.unread]);
    state.lastMsg = next;
    state.shownUnread = state.unread;
    if (changed && state.tab === 'rank') render(true);
  }

  async function loadGroupImage() {
    var g = state.group;
    if (!g || !g.image_path) return;
    state.groupImg = state.groupImg || {};
    var have = state.groupImg[g.image_path];
    if (have && Date.now() - have.t < PHOTO_TTL_MS) return;
    var r = await sb.storage.from(BUCKET).createSignedUrls([g.image_path, imageVariant(g.image_path, 'top')], 3600);
    if (r.error) throw r.error;
    if (!r.data[0] || !r.data[0].signedUrl) throw new Error('Gruppenbild nicht gefunden');
    state.groupImg[g.image_path] = { url: r.data[0].signedUrl, top: r.data[1] && r.data[1].signedUrl, t: Date.now() };
    render(true);
    refreshGroupSheet();
  }

  // Ausschnitt wählen (600 x h): ziehen verschiebt, Regler vergrößert.
  function cropImage(img, h, title) {
    var dlg = $('crop'), cv = $('crop-canvas'), zoom = $('crop-zoom'), ctx = cv.getContext('2d');
    cv.height = h;
    cv.style.aspectRatio = '600 / ' + h;
    $('crop-title').textContent = title;
    var base = Math.max(cv.width / img.width, cv.height / img.height);
    var x = 0.5, y = 0.5, last = null;
    // Ganz herausgezogen passt das ganze Bild hinein, der Rest wird dunkel gefüllt.
    zoom.min = Math.min(cv.width / img.width, cv.height / img.height) / base;
    zoom.value = 1;
    cv.classList.toggle('fade', h === 150);
    function frame(target, k) {
      var sc = base * Number(zoom.value);
      var w = img.width * sc, h = img.height * sc;
      var mx = Math.max(0, (w - cv.width) / 2), my = Math.max(0, (h - cv.height) / 2);
      var cx = Math.max(-mx, Math.min(mx, (x - 0.5) * w)), cy = Math.max(-my, Math.min(my, (y - 0.5) * h));
      x = 0.5 + cx / w; y = 0.5 + cy / h;
      target.fillStyle = '#2a0f1a';
      target.fillRect(0, 0, cv.width * k, cv.height * k);
      target.drawImage(img, ((cv.width - w) / 2 - cx) * k, ((cv.height - h) / 2 - cy) * k, w * k, h * k);
    }
    function draw() { frame(ctx, 1); }
    cv.onpointerdown = function (e) { last = e; cv.setPointerCapture(e.pointerId); };
    cv.onpointerup = cv.onpointercancel = function () { last = null; };
    cv.onpointermove = function (e) {
      if (!last) return;
      var f = cv.width / cv.getBoundingClientRect().width;
      var sc = base * Number(zoom.value);
      x -= (e.clientX - last.clientX) * f / (img.width * sc);
      y -= (e.clientY - last.clientY) * f / (img.height * sc);
      last = e;
      draw();
    };
    zoom.oninput = draw;
    // Eigene Klicks: der App-weite submit-Handler verhindert das Schließen per Formular.
    $('crop-ok').onclick = function () { dlg.close('ok'); };
    $('crop-no').onclick = function () { dlg.close(''); };
    dlg.onclick = function (e) { e.stopPropagation(); };
    draw();
    return new Promise(function (ok, no) {
      dlg.returnValue = '';
      dlg.onclose = function () {
        if (dlg.returnValue !== 'ok') { ok(null); return; }
        var out = document.createElement('canvas');
        out.width = 1200; out.height = h * 2;
        frame(out.getContext('2d'), out.width / cv.width);
        out.toBlob(function (b) { b ? ok(b) : no(new Error('Bild konnte nicht gelesen werden.')); }, 'image/jpeg', 0.82);
      };
      dlg.showModal();
    });
  }

  function groupImageUrl() {
    var g = state.group;
    var hit = g && g.image_path && state.groupImg && state.groupImg[g.image_path];
    return hit ? hit.top || hit.url : '';
  }

  function updateHeaderImage() {
    var el = $('top-img');
    if (!el) return;
    var url = groupImageUrl();
    el.hidden = !url;
    if (url && el.getAttribute('src') !== url) el.src = url;
    if (!url) el.removeAttribute('src');
  }

  function imageVariant(path, name) { return path.replace(/\.jpg$/, '-' + name + '.jpg'); }

  async function setGroupImage(file) {
    if (!state.group || !file) return;
    if (!navigator.onLine || state.offline) { toast(Logic.netText(state, 'Das Bild braucht Internet.'), 'bad'); return; }
    var img = await createImageBitmap(file);
    var k = Math.min(1, 1600 / Math.max(img.width, img.height));
    var c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    await saveGroupImage(c);
  }

  async function editGroupImage() {
    var g = state.group;
    if (!g || !g.image_path) return;
    if (!navigator.onLine || state.offline) { toast(Logic.netText(state, 'Das Bild braucht Internet.'), 'bad'); return; }
    var r = await sb.storage.from(BUCKET).download(imageVariant(g.image_path, 'orig'));
    if (r.error) {
      logError('Original fehlt, bearbeite den Ausschnitt', r.error);
      r = await sb.storage.from(BUCKET).download(g.image_path);
    }
    if (r.error) throw r.error;
    await saveGroupImage(await createImageBitmap(r.data));
  }

  async function saveGroupImage(source) {
    var g = state.group;
    var banner = await cropImage(source, 300, 'Ausschnitt für die große Karte');
    if (!banner) return;
    var top = await cropImage(source, 150, 'Ausschnitt für die Leiste oben');
    if (!top) return;
    var orig = document.createElement('canvas');
    orig.width = source.width; orig.height = source.height;
    orig.getContext('2d').drawImage(source, 0, 0);
    var full = await canvasBlob(orig, 'Bild konnte nicht gelesen werden.', 'image/jpeg', 0.85);
    var path = g.id + '/' + state.uid + '/group-' + Date.now() + '.jpg';
    var files = [[path, banner], [imageVariant(path, 'top'), top], [imageVariant(path, 'orig'), full]];
    for (var i = 0; i < files.length; i++) {
      var up = await sb.storage.from(BUCKET).upload(files[i][0], files[i][1], { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
    }
    var r = await sb.rpc('set_group_image', { p_group: g.id, p_path: path });
    if (r.error) throw r.error;
    var old = g.image_path;
    g.image_path = path;
    if (old) {
      var del = await sb.storage.from(BUCKET).remove([old, imageVariant(old, 'top'), imageVariant(old, 'orig')]);
      if (del.error) logError('Altes Gruppenbild löschen', del.error);
    }
    saveCache();
    toast('Gruppenbild gespeichert.', 'good');
    await loadGroupImage();
  }

  /* ---------- Push ---------- */
  function pushSupported() {
    return !!(window.ROUNDS_PUSH_KEY && 'serviceWorker' in navigator && 'PushManager' in window && window.Notification);
  }

  async function pushSubscription() {
    if (!pushSupported()) return null;
    var reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  }

  async function loadPush() {
    var next = { chat: false, drinks: false, remind: false, hour: 20 };
    var s = await pushSubscription();
    if (s && Notification.permission === 'granted') {
      var r = await sb.rpc('get_push', { p_endpoint: s.endpoint });
      if (r.error) throw r.error;
      if (r.data) next = Object.assign(next, r.data);
    }
    state.push = next;
    refreshGroupSheet();
    if (state.chat) renderChatList(false);
  }

  async function setPush(kind, on) {
    if (!pushSupported()) { toast('Push geht hier nicht. Am iPhone: Rounds vom Home-Bildschirm öffnen.', 'bad', 6000); return; }
    var next = { chat: !!(state.push && state.push.chat), drinks: !!(state.push && state.push.drinks), remind: !!(state.push && state.push.remind), hour: (state.push && state.push.hour) || 20 };
    next[kind] = on;
    if (on && (await Notification.requestPermission()) !== 'granted') {
      toast('Mitteilungen sind blockiert. In den Geräte-Einstellungen für Rounds erlauben.', 'bad', 6000);
      showPushHelp();
      return;
    }
    var reg = await navigator.serviceWorker.ready;
    var s = await reg.pushManager.getSubscription();
    if (!next.chat && !next.drinks && !next.remind) {
      if (s) {
        var d = await sb.rpc('drop_push', { p_endpoint: s.endpoint });
        if (d.error) throw d.error;
        await s.unsubscribe();
      }
    } else {
      if (!s) {
        var raw = atob(window.ROUNDS_PUSH_KEY.replace(/-/g, '+').replace(/_/g, '/'));
        var key = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i);
        s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      var j = s.toJSON();
      var r = await sb.rpc('save_push', { p_endpoint: s.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_chat: next.chat, p_drinks: next.drinks });
      if (r.error) throw r.error;
      if (next.remind || kind === 'remind') await saveReminder(s.endpoint, next.remind, next.hour);
    }
    state.push = next;
    var hourRow = $('sheet').querySelector('#remind-row');
    if (hourRow) hourRow.hidden = !next.remind;
    if (!on) toast('Gespeichert.', 'good');
    else if (showPushHelp()) toast('Gespeichert. Unten steht, wie Zahl und Banner angehen.', 'good', 5000);
    else toast('Gespeichert. Zahl und Banner: Gruppe → Mein Profil & Gerät.', 'good', 6000);
  }

  async function saveReminder(endpoint, on, hour) {
    var r = await sb.rpc('set_reminder', { p_endpoint: endpoint, p_on: on, p_hour: hour });
    if (r.error) throw r.error;
  }

  async function setReminderHour(hour) {
    var s = await pushSubscription();
    if (!s) { toast('Gerät nicht angemeldet. Schalter aus und wieder an.', 'bad', 6000); return; }
    await saveReminder(s.endpoint, true, hour);
    state.push.hour = hour;
    toast('Gespeichert.', 'good');
  }

  function showPushHelp() {
    state.pushHelp = true;
    var d = $('sheet').querySelector('#push-help');
    if (!d) return false;
    d.open = true;
    if (d.scrollIntoView) d.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    return true;
  }

  async function stopPush() {
    var s = await pushSubscription();
    if (!s) return;
    var r = await sb.rpc('drop_push', { p_endpoint: s.endpoint });
    if (r.error) logError('Push abmelden', r.error);
    await s.unsubscribe();
    state.push = null;
  }

  function firePush(group, kind, id) {
    if (!window.ROUNDS_PUSH_KEY) return;
    sb.functions.invoke('push-send', { body: { group: group, kind: kind, id: id || null } })
      .then(function (r) { if (r.error) logError('Push senden', r.error); })
      .catch(function (e) { logError('Push senden', e); });
  }

  async function loadChatEvents(c) {
    var since = c.msgs.length ? c.msgs[0].created_at : new Date(Date.now() - 86400000).toISOString();
    var r = await sb.from('drinks').select('id,user_id,name,volume_ml,created_at').eq('group_id', c.gid)
      .gte('created_at', since).order('created_at', { ascending: false }).limit(30);
    if (r.error) throw r.error;
    var drinks = (r.data || []).slice().reverse();
    var cheers = [];
    if (drinks.length) {
      var q = await sb.from('drink_cheers').select('drink_id,user_id').in('drink_id', drinks.map(function (d) { return d.id; }));
      if (q.error) logError('Prost laden: migration_paket47.sql', q.error); else cheers = q.data || [];
    }
    return { drinks: drinks, cheers: cheers };
  }

  function chatViewData() {
    var c = state.chat;
    var names = {}, admin = false;
    (state.members || []).forEach(function (m) {
      names[m.user_id] = m.profiles && m.profiles.display_name ? m.profiles.display_name : 'Jemand';
      if (m.user_id === state.uid && m.role === 'admin') admin = true;
    });
    return {
      group: state.group ? state.group.name : '', img: groupImageUrl(), uid: state.uid, admin: admin, names: names, now: new Date(),
      msgs: c.msgs, drinks: c.drinks, cheers: c.cheers, pushAsk: pushSupported() && !!state.push && !state.push.chat, loaded: c.loaded, error: c.error, hasMore: c.hasMore, limit: CHAT_LIMIT, sel: c.sel
    };
  }

  function renderChatList(forceBottom) {
    var c = state.chat;
    var el = $('chat-list');
    if (!c || !el) return;
    var nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    var top = el.scrollTop;
    el.innerHTML = Views.chatListView(chatViewData());
    el.scrollTop = (forceBottom || nearBottom) ? el.scrollHeight : top;
  }

  /* Chat und Getränk loggen: Das Blatt endet über der Bildschirmtastatur. */
  function fitSheet() {
    var s = $('sheet'), vv = window.visualViewport;
    if (!s || !(state.chat || state.log) || !vv) return;
    s.style.top = vv.offsetTop + 'px';
    s.style.height = vv.height + 'px';
    s.style.bottom = 'auto';
    var el = $('chat-list');
    if (el && vv.height < window.innerHeight - 100) el.scrollTop = el.scrollHeight;
  }

  function bindSheetViewport(on) {
    var vv = window.visualViewport;
    var s = $('sheet');
    if (vv) {
      vv.removeEventListener('resize', fitSheet);
      vv.removeEventListener('scroll', fitSheet);
      if (on) { vv.addEventListener('resize', fitSheet); vv.addEventListener('scroll', fitSheet); fitSheet(); }
    }
    if (!on && s) { s.style.top = ''; s.style.height = ''; s.style.bottom = ''; s.classList.remove('chat-sheet'); }
  }

  function stopChat() {
    if (chatTimer) { clearInterval(chatTimer); chatTimer = null; }
    if (!state.chat) return;
    var c = state.chat;
    var last = null;
    c.msgs.forEach(function (m) { if (!m.status && m.user_id !== state.uid) last = m.created_at; });
    if (last) chatMarkRead(c.gid, last);
    badgeRead(c.gid);
    state.chat = null;
    state.unread = 0;
    bindSheetViewport(false);
    updateChatBadge();
    checkUnread().catch(function (e) { logError('Chat: ungelesen', e); });
  }

  async function loadChat() {
    var c = state.chat;
    if (!c || chatLoading) return;
    if (!sb || state.offline || navigator.onLine === false) {
      if (!c.loaded) { c.loaded = true; c.error = Logic.netText(state, 'Kein Netz. Der Chat braucht eine Verbindung.'); renderChatList(true); }
      return;
    }
    chatLoading = true;
    try {
      var r = await sb.from('messages').select('id,user_id,body,created_at').eq('group_id', c.gid)
        .order('created_at', { ascending: false }).limit(CHAT_LIMIT);
      if (state.chat !== c) return;
      if (r.error) throw r.error;
      var rows = r.data || [];
      var server = rows.slice().reverse();
      var ids = {};
      server.forEach(function (m) { ids[m.id] = true; });
      var local = c.msgs.filter(function (m) { return m.status && !ids[m.id]; });
      var ev = { drinks: c.drinks || [], cheers: c.cheers || [] };
      try {
        ev = await loadChatEvents({ gid: c.gid, msgs: server });
      } catch (e) { logError('Chat: Getränke laden', e); }
      if (state.chat !== c) return;
      var sig = JSON.stringify(ev) + server.map(function (m) { return m.id; }).join(',') + '|' + local.map(function (m) { return m.id + m.status; }).join(',') + '|' + (c.error || '') + '|' + c.sel;
      var first = !c.loaded;
      c.hasMore = rows.length >= CHAT_LIMIT;
      c.msgs = server.concat(local);
      c.drinks = ev.drinks;
      c.cheers = ev.cheers;
      c.error = null;
      c.loaded = true;
      var last = null;
      server.forEach(function (m) { if (m.user_id !== state.uid) last = m.created_at; });
      if (last) chatMarkRead(c.gid, last);
      if (!document.hidden) badgeRead(c.gid);
      if (first || sig !== c.sig) renderChatList(first);
      c.sig = sig;
    } catch (e) {
      if (state.chat !== c) return;
      c.loaded = true;
      c.error = chatTableMissing(e)
        ? 'Der Chat braucht das Datenbank-Update (migration_paket17.sql im Supabase SQL-Editor ausführen).'
        : humanError(e);
      if (!chatErrLogged) { chatErrLogged = true; logError('Chat laden', e); }
      renderChatList(true);
    } finally {
      chatLoading = false;
    }
  }

  async function openChat() {
    if (!state.group) { toast('Erst eine Gruppe erstellen oder beitreten.'); return; }
    var gid = state.group.id;
    closeSheet();
    state.chat = { gid: gid, msgs: [], loaded: false, error: null, sel: null, hasMore: false, sig: '' };
    state.unread = 0;
    updateChatBadge();
    badgeRead(gid);
    var s = $('sheet');
    s.classList.add('chat-sheet');
    s.innerHTML = Views.chatSheetView(chatViewData());
    showSheet(s);
    document.body.style.overflow = 'hidden';
    bindSheetViewport(true);
    loadPush().catch(function (e) { logError('Push laden', e); });
    await loadChat();
    if (!state.chat || state.chat.gid !== gid) return;
    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(function () { if (!document.hidden) loadChat(); }, CHAT_POLL_MS);
  }

  async function deliverChat(c, m) {
    m.status = 'sending';
    m.err = null;
    if (state.chat === c) renderChatList(true);
    try {
      var r = await sb.rpc('send_message', { p_group: c.gid, p_body: m.body, p_id: m.id });
      if (r.error) throw Logic.answerError(r);
      if (r.data && r.data.created_at) m.created_at = r.data.created_at;
      delete m.status;
      firePush(c.gid, 'chat', m.id);
    } catch (e) {
      logError('Chat senden', e);
      m.status = 'failed';
      m.err = (Logic.isNetworkError(e) ? Logic.netText({ server: Logic.serverAnswered(e) }, 'Kein Netz.') : humanError(e)) + ' Zum Wiederholen unten tippen.';
    }
    if (state.chat === c) renderChatList(true);
  }

  function sendChat() {
    var c = state.chat, inp = $('chat-input');
    if (!c || !inp) return;
    var text = inp.value.trim();
    if (!text) return;
    var m = { id: uuid(), user_id: state.uid, body: text, created_at: new Date().toISOString(), status: 'sending' };
    c.msgs.push(m);
    inp.value = '';
    chatFieldChanged();
    inp.focus();
    return deliverChat(c, m);
  }

  function chatFieldChanged() {
    var inp = $('chat-input');
    if (!inp) return;
    inp.style.height = 'auto';
    inp.style.height = Math.min(inp.scrollHeight, 120) + 'px';
    var n = inp.value.length, el = $('chat-count');
    if (el) el.textContent = n >= 400 ? n + ' / 500' : '';
  }

  function chatFind(id) {
    var c = state.chat;
    if (!c) return null;
    for (var i = 0; i < c.msgs.length; i++) if (c.msgs[i].id === id) return c.msgs[i];
    return null;
  }

  async function deleteChat(id) {
    var c = state.chat, m = chatFind(id);
    if (!c || !m) return;
    if (m.status === 'failed' || m.status === 'sending') {
      c.msgs = c.msgs.filter(function (x) { return x.id !== id; });
      c.sel = null;
      renderChatList(false);
      return;
    }
    if (await ask({ title: 'Nachricht löschen?', text: 'Sie verschwindet für alle.', ok: 'Löschen', danger: true }) === null) return;
    if (state.chat !== c) return;
    var r = await sb.rpc('delete_message', { p_id: id });
    if (r.error) throw r.error;
    if (state.chat !== c) return;
    c.msgs = c.msgs.filter(function (x) { return x.id !== id; });
    c.sel = null;
    renderChatList(false);
  }

  /* ---------- Songs: Loop (10 bis 30 Sekunden) aus der Apple-Vorschau ---------- */
  var snd = { el: null, timer: null, token: 0, song: null, source: null, playing: false };

  function songsOn() { return !state.prefs || state.prefs.songs !== 'off'; }

  function setSongClip(start, len, restart) {
    var ls = state.log;
    if (!ls || !ls.song) return;
    var old = Logic.songClip(ls.song.start, ls.song.len);
    var c = Logic.songClip(start, len);
    var changed = c.start !== old.start || c.len !== old.len;
    ls.song.start = c.start;
    ls.song.len = c.len;
    var card = $('song-card');
    if (card) { card.style.setProperty('--s', c.start); card.style.setProperty('--l', c.len); }
    var set = function (id, txt) { var el = $(id); if (el) el.textContent = txt; };
    set('song-start-label', Logic.songTime(c.start));
    set('song-end-label', Logic.songTime(c.end));
    set('song-start-val', Logic.songTime(c.start));
    set('song-len-val', c.len + ' s');
    var lim = { 'start-1': c.start <= 0, 'start1': c.end >= Logic.SONG_TOTAL, 'len-1': c.len <= Logic.SONG_LEN_MIN, 'len1': c.len >= Logic.SONG_LEN_MAX };
    var btns = card ? card.querySelectorAll('[data-action="song-step"]') : [];
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = !!lim[btns[i].getAttribute('data-f') + btns[i].getAttribute('data-d')];
    }
    var w = $('song-wave');
    if (w) {
      w.setAttribute('aria-valuenow', c.start);
      w.setAttribute('aria-valuetext', Logic.songTime(c.start) + ' bis ' + Logic.songTime(c.end));
    }
    if (restart && changed && snd.playing && snd.source === 'log') playSong(ls.song, 'log');
  }

  function syncTry() {
    var ls = state.log;
    var list = document.querySelectorAll('.song-try');
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var r = ls && ls.songUi && ls.songUi.results ? ls.songUi.results[parseInt(b.getAttribute('data-i'), 10)] : null;
      var on = !!(snd.playing && snd.source === 'try' && snd.song && r && snd.song.url === r.url);
      b.classList.toggle('on', on);
      var u = b.querySelector('use');
      if (u) u.setAttribute('href', on ? '#i-pause' : '#i-play');
    }
  }

  function songUi(ls) {
    if (!ls.songUi) ls.songUi = { open: false, q: '', results: [], loading: false, error: null, searched: false, playing: false };
    return ls.songUi;
  }

  function renderSong() {
    var ls = state.log, el = $('log-song');
    if (!ls || !el) return;
    var ae = document.activeElement, key = null;
    if (ae && ae !== document.body && el.contains(ae)) {
      if (ae.id) key = '#' + ae.id;
      else if (ae.getAttribute('data-f')) key = '[data-action="song-step"][data-f="' + ae.getAttribute('data-f') + '"][data-d="' + ae.getAttribute('data-d') + '"]';
    }
    el.innerHTML = Views.logSong(ls);
    if (key) {
      var again = el.querySelector(key);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }
  }

  function sndStateChanged() {
    var b = $('lightbox-song');
    if (b && !$('lightbox').hidden && !b.hidden) {
      b.classList.toggle('on', snd.playing);
      b.setAttribute('aria-label', snd.playing ? 'Song pausieren' : 'Song abspielen');
      var u = b.querySelector('.lb-song-state use');
      if (u) u.setAttribute('href', snd.playing ? '#i-pause' : '#i-play');
    }
    syncTry();
    var ls = state.log;
    if (ls && ls.songUi) {
      var pl = snd.playing && snd.source === 'log';
      if (ls.songUi.playing !== pl) {
        ls.songUi.playing = pl;
        if (!ls.songUi.open) renderSong();
      }
    }
  }

  function clearSndTimer() {
    if (snd.timer) { clearInterval(snd.timer); snd.timer = null; }
  }

  function pauseSong() {
    snd.token++;
    clearSndTimer();
    if (snd.el) { try { snd.el.pause(); } catch (e) { logError('Song pausieren', e); } }
    snd.playing = false;
    sndStateChanged();
  }

  function stopSong() {
    pauseSong();
    snd.song = null;
    snd.source = null;
    sndStateChanged();
  }

  function playSong(song, source) {
    pauseSong();
    var token = snd.token;
    snd.song = song;
    snd.source = source;
    if (!song || !Logic.isSongUrl(song.url)) { stopSong(); return; }
    if (!snd.el) {
      snd.el = new Audio();
      snd.el.preload = 'auto';
      snd.el.addEventListener('error', function () {
        if (!snd.song) return;
        logError('Song abspielen', snd.el.error || new Error('Audio-Fehler'));
        stopSong();
        toast('Der Song lässt sich nicht abspielen.', 'bad');
      });
    }
    var el = snd.el;
    var clip = Logic.songClip(song.start, song.len);
    var start = clip.start, clipLen = clip.len;
    var unmute = function () { if (snd.token === token) el.muted = false; };
    var seek = function () {
      if (snd.token !== token) return;
      if (Math.abs(el.currentTime - start) < 0.25) { unmute(); return; }
      el.addEventListener('seeked', unmute, { once: true });
      try { el.currentTime = start; } catch (e) { logError('Song suchen', e); unmute(); }
      setTimeout(unmute, 900);
    };
    var failed = function (e) {
      if (snd.token !== token) return;
      snd.token++;
      clearSndTimer();
      snd.playing = false;
      sndStateChanged();
      if (e && e.name === 'NotAllowedError') return;
      logError('Song starten', e);
      toast('Der Song konnte nicht starten.', 'bad');
    };
    el.muted = true;
    if (el.src !== song.url) el.src = song.url;
    if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true });
    snd.playing = true;
    var pr = el.play();
    if (pr && pr.catch) pr.catch(failed);
    snd.timer = setInterval(function () {
      if (snd.token !== token) return;
      if (source === 'log') {
        var wv = $('song-wave');
        if (wv) wv.style.setProperty('--p', Math.max(0, Math.min(1, (el.currentTime - start) / clipLen)).toFixed(3));
      }
      if (el.currentTime >= start + clipLen - 0.05 || el.ended) {
        try { el.currentTime = start; } catch (e) { logError('Song Loop', e); }
        if (el.paused) { var p2 = el.play(); if (p2 && p2.catch) p2.catch(failed); }
      }
    }, 120);
    sndStateChanged();
  }

  function toggleSong() {
    if (snd.playing) { pauseSong(); return; }
    if (snd.song) playSong(snd.song, snd.source);
  }

  function updateSongResults() {
    var el = $('song-results');
    if (el && state.log) el.innerHTML = Views.songResults(songUi(state.log));
  }

  function songFailText(first, second) {
    var m = function (e) { return e && e.name === 'AbortError' ? 'Zeitüberschreitung' : String((e && e.message) || e || 'unbekannt').slice(0, 60); };
    var recent = lastCsp && Date.now() - lastCsp.t < 15000 ? lastCsp : null;
    var tech = 'Technik: ' + m(first) + (second ? ' / ' + m(second) : '') + (recent ? ' / ' + recent.dir + ' ' + recent.uri.slice(0, 60) + ' / ' + recent.pol : '');
    var head = recent && /itunes/.test(recent.uri)
      ? 'Die Suche wird von der App-Sicherheitsregel blockiert. App ganz schließen und neu öffnen, dann nochmal.'
      : 'Die Suche ist gerade nicht erreichbar.';
    return head + ' ' + tech;
  }

  async function itunesRequest(term) {
    var url = Logic.itunesSearchUrl(term);
    var first = null;
    var ctrl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
    try {
      var r = await fetch(url, ctrl ? { signal: ctrl.signal } : {});
      if (!r.ok) {
        var he = new Error('Apple-Suche HTTP ' + r.status);
        he.http = r.status;
        throw he;
      }
      return await r.json();
    } catch (e) {
      first = e;
      logError('Song-Suche', e);
      if (e && e.http) {
        e.userMsg = e.http === 403 || e.http === 429
          ? 'Apple lässt gerade keine Suche zu (Fehler ' + e.http + '). Kurz warten und nochmal.'
          : 'Die Suche ist gerade nicht erreichbar (Apple antwortet mit Fehler ' + e.http + ').';
        throw e;
      }
    } finally {
      clearTimeout(to);
    }
    try {
      var fr = await sb.functions.invoke('song-search', { body: { term: term } });
      if (fr.error) {
        var fe = new Error('Such-Dienst: ' + (fr.error.message || 'Fehler'));
        var st = fr.error.context && fr.error.context.status;
        if (st) fe.message = 'Such-Dienst HTTP ' + st;
        fe.status = st;
        throw fe;
      }
      var fd = fr.data;
      if (typeof fd === 'string') fd = JSON.parse(fd);
      return fd;
    } catch (e2) {
      logError('Song-Suche Such-Dienst', e2);
      e2.userMsg = e2.status === 404
        ? 'Der Such-Dienst ist noch nicht eingerichtet (Supabase-Funktion song-search fehlt). ' + songFailText(first, e2)
        : songFailText(first, e2);
      throw e2;
    }
  }

  async function songSearch() {
    var ls = state.log;
    if (!ls) return;
    var ui = songUi(ls);
    var inp = $('song-q');
    var term = (inp ? inp.value : ui.q || '').trim();
    ui.q = term;
    ui.results = [];
    ui.searched = false;
    if (term.length < 2) { ui.error = 'Mindestens 2 Zeichen eingeben.'; updateSongResults(); return; }
    if (navigator.onLine === false || state.offline) { ui.error = Logic.netText(state, 'Die Suche braucht Netz.'); updateSongResults(); return; }
    ui.loading = true;
    ui.error = null;
    updateSongResults();
    try {
      ui.results = Logic.parseItunes(await itunesRequest(term));
      ui.searched = true;
    } catch (e) {
      ui.error = e && e.userMsg ? e.userMsg : 'Die Suche ist gerade nicht erreichbar.';
    }
    ui.loading = false;
    if (state.log === ls) updateSongResults();
  }

  /* ---------- Kamera ---------- */
  function openCamera() { return startCamera('drink'); }
  function openSelfie() { return startCamera('selfie'); }

  function fallbackInput() {
    return $(cam.mode === 'selfie' ? 'selfie-file' : 'file-fallback');
  }

  async function startCamera(mode) {
    cam.mode = mode;
    if (state.prefs.camera === 'system') { fallbackInput().click(); return; }
    var perm = await permState('camera');
    if (perm === 'denied') {
      toast('Kamera im Browser gesperrt. Es wird die Systemkamera genutzt.');
      fallbackInput().click();
      return;
    }
    var overlay = $('camera'), video = $('cam-video'), msg = $('cam-msg');
    msg.hidden = true;
    overlay.classList.toggle('selfie', mode === 'selfie');
    overlay.hidden = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg.textContent = 'Live-Kamera nicht verfügbar. Tippe unten links auf „Systemkamera nutzen“.';
      msg.hidden = false;
      return;
    }
    try {
      cam.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode === 'selfie' ? 'user' : 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      });
      video.srcObject = cam.stream;
      video.play().catch(function (e) { logError('Video starten', e); });
    } catch (e) {
      logError('Kamera', e);
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
        state.prefs.camera = 'system';
        savePrefs();
        overlay.hidden = true;
        toast('Live-Kamera abgelehnt. Ab jetzt Systemkamera, ohne erneute Abfrage. Änderbar unter Gruppe.');
        fallbackInput().click();
        return;
      }
      msg.textContent = 'Kamera nicht verfügbar. Tippe unten links auf „Systemkamera nutzen“.';
      msg.hidden = false;
    }
  }

  function stopCamera() {
    if (cam.stream) {
      cam.stream.getTracks().forEach(function (t) { t.stop(); });
      cam.stream = null;
    }
    var v = $('cam-video');
    if (v) v.srcObject = null;
  }

  function closeCameraOverlay() {
    stopCamera();
    $('camera').hidden = true;
    $('camera').classList.remove('selfie');
  }

  function stamp(ctx, h) {
    var d = new Date();
    var txt = pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    var fs = Math.max(16, Math.round(h * 0.04));
    ctx.font = 'bold ' + fs + 'px sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = Math.max(3, fs / 6);
    ctx.strokeStyle = 'rgba(0,0,0,.75)';
    ctx.fillStyle = '#ffffff';
    ctx.strokeText(txt, fs * 0.6, h - fs * 0.5);
    ctx.fillText(txt, fs * 0.6, h - fs * 0.5);
  }

  function canvasBlob(c, failText, type, quality) {
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) { b ? resolve(b) : reject(new Error(failText)); }, type, quality);
    });
  }

  function drawToBlob(src, w, h) {
    var max = 1280;
    var scale = Math.min(1, max / Math.max(w, h));
    var cw = Math.round(w * scale), ch = Math.round(h * scale);
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var ctx = c.getContext('2d');
    ctx.drawImage(src, 0, 0, cw, ch);
    stamp(ctx, ch);
    return canvasBlob(c, 'Foto konnte nicht erstellt werden.', 'image/jpeg', 0.72);
  }

  function capture() {
    var v = $('cam-video');
    if (!v.videoWidth) { toast('Kamera ist noch nicht bereit.'); return; }
    if (cam.mode === 'selfie') {
      drawPlain(v, v.videoWidth, v.videoHeight, 960).then(setSelfie).catch(function (e) {
        logError('Selfie aufnehmen', e);
        toast(humanError(e), 'bad');
      });
      return;
    }
    drawToBlob(v, v.videoWidth, v.videoHeight).then(setPhoto).catch(function (e) {
      logError('Foto aufnehmen', e);
      toast(humanError(e), 'bad');
    });
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Das Bild konnte nicht gelesen werden.')); };
      img.src = url;
    });
  }

  async function fileToSource(file) {
    var src = null;
    if (window.createImageBitmap) {
      try {
        var bmp = await window.createImageBitmap(file, { imageOrientation: 'from-image' });
        src = { src: bmp, w: bmp.width, h: bmp.height };
      } catch (e) { logError('createImageBitmap', e); }
    }
    if (!src) src = await loadImage(file);
    return src;
  }

  async function fileToBlob(file) {
    var src = await fileToSource(file);
    return drawToBlob(src.src, src.w, src.h);
  }

  function drawPlain(src, w, h, max) {
    var scale = Math.min(1, max / Math.max(w, h));
    var cw = Math.round(w * scale), ch = Math.round(h * scale);
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(src, 0, 0, cw, ch);
    return canvasBlob(c, 'Foto konnte nicht erstellt werden.', 'image/jpeg', 0.8);
  }

  async function composeDouble(drinkBlob, selfieBlob) {
    var a = await fileToSource(drinkBlob);
    var b = await fileToSource(selfieBlob);
    var c = document.createElement('canvas');
    c.width = a.w; c.height = a.h;
    var ctx = c.getContext('2d');
    ctx.drawImage(a.src, 0, 0, a.w, a.h);
    var ih = Math.round(Math.min(a.w, a.h) * 0.42);
    var iw = Math.round(ih * 0.75);
    var m = Math.round(Math.min(a.w, a.h) * 0.035);
    var r = Math.round(ih * 0.12);
    var sr = iw / ih;
    var sw = b.w, sh = b.h;
    if (sw / sh > sr) sw = Math.round(sh * sr); else sh = Math.round(sw / sr);
    var sx = Math.round((b.w - sw) / 2), sy = Math.round((b.h - sh) / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = Math.round(m * 0.8);
    roundRect(ctx, m, m, iw, ih, r);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, m, m, iw, ih, r);
    ctx.clip();
    ctx.drawImage(b.src, sx, sy, sw, sh, m, m, iw, ih);
    ctx.restore();
    roundRect(ctx, m, m, iw, ih, r);
    ctx.lineWidth = Math.max(3, Math.round(ih * 0.025));
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.stroke();
    return canvasBlob(c, 'Foto konnte nicht erstellt werden.', 'image/jpeg', 0.72);
  }

  async function handleFile(file) {
    if (!file || !state.log) return;
    try {
      setPhoto(await fileToBlob(file));
    } catch (e) {
      logError('Foto-Datei', e);
      toast(humanError(e), 'bad');
    }
  }

  function showPhoto(ls, blob) {
    if (ls.previewUrl) URL.revokeObjectURL(ls.previewUrl);
    ls.blob = blob;
    ls.previewUrl = URL.createObjectURL(blob);
    closeCameraOverlay();
    var el = $('log-photo');
    if (el) el.innerHTML = Views.logPhoto(ls);
    renderSong();
    updateSaveBtn();
  }

  function setPhoto(blob) {
    var ls = state.log;
    if (!ls) return;
    ls.drinkBlob = blob;
    ls.selfieBlob = null;
    showPhoto(ls, blob);
  }

  async function setSelfie(blob) {
    var ls = state.log;
    if (!ls || !ls.drinkBlob) return;
    try {
      var out = await composeDouble(ls.drinkBlob, blob);
      if (state.log !== ls) return;
      ls.selfieBlob = blob;
      showPhoto(ls, out);
    } catch (e) {
      logError('Doppelfoto', e);
      closeCameraOverlay();
      toast('Selfie konnte nicht eingefügt werden. Das Getränkefoto bleibt.', 'bad');
    }
  }

  async function handleSelfieFile(file) {
    if (!file || !state.log) return;
    try {
      var src = await fileToSource(file);
      await setSelfie(await drawPlain(src.src, src.w, src.h, 960));
    } catch (e) {
      logError('Selfie-Datei', e);
      toast(humanError(e), 'bad');
    }
  }

  function removeSelfie() {
    var ls = state.log;
    if (!ls || !ls.drinkBlob) return;
    ls.selfieBlob = null;
    showPhoto(ls, ls.drinkBlob);
  }


  /* ---------- Effekte: Bläschen und Klirren ---------- */
  var fxCtx = null;
  function soundOn() { return !state.prefs || state.prefs.sound !== 'off'; }

  function fxPrime() {
    if (!soundOn()) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!fxCtx) fxCtx = new AC();
      if (fxCtx.state === 'suspended') fxCtx.resume();
    } catch (e) { logError('Ton vorbereiten', e); }
  }

  function fxClink() {
    if (!soundOn() || !fxCtx) return;
    try {
      var c = fxCtx;
      var t0 = c.currentTime + 0.01;
      var master = c.createGain();
      master.gain.value = 0.15;
      master.connect(c.destination);
      [[2093, 0, 1], [2794, 0.08, 0.8]].forEach(function (p) {
        [[1, 1, 0.5], [2.76, 0.32, 0.22]].forEach(function (h) {
          var o = c.createOscillator(), g = c.createGain();
          var st = t0 + p[1];
          o.type = 'sine';
          o.frequency.value = p[0] * h[0];
          g.gain.setValueAtTime(0.0001, st);
          g.gain.exponentialRampToValueAtTime(p[2] * h[1], st + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, st + h[2] + 0.1);
          o.connect(g);
          g.connect(master);
          o.start(st);
          o.stop(st + h[2] + 0.15);
        });
      });
    } catch (e) { logError('Klirr-Ton', e); }
  }

  function fxBubbles() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var plus = document.querySelector('.tabs .plus');
      if (!plus) return;
      var r = plus.getBoundingClientRect();
      var box = document.createElement('div');
      box.className = 'fx';
      box.setAttribute('aria-hidden', 'true');
      var ox = r.left + r.width / 2, oy = r.top + r.height * 0.3;
      for (var i = 0; i < 16; i++) {
        var b = document.createElement('i');
        var sz = 7 + Math.random() * 13;
        b.className = 'bub' + (i % 5 === 0 ? ' c' : '');
        b.style.cssText = 'left:' + (ox - sz / 2 + (Math.random() - 0.5) * 22).toFixed(1) + 'px;top:' + (oy - sz / 2).toFixed(1) + 'px;width:' + sz.toFixed(1) + 'px;height:' + sz.toFixed(1) + 'px;' +
          '--dx:' + ((Math.random() - 0.5) * 120).toFixed(0) + 'px;--dy:' + (-(150 + Math.random() * 200)).toFixed(0) + 'px;' +
          '--t:' + (1100 + Math.random() * 700).toFixed(0) + 'ms;--dl:' + (Math.random() * 260).toFixed(0) + 'ms';
        box.appendChild(b);
      }
      document.body.appendChild(box);
      plus.classList.remove('clink');
      void plus.offsetWidth;
      plus.classList.add('clink');
      setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); plus.classList.remove('clink'); }, 2300);
    } catch (e) { logError('Bläschen', e); }
  }

  function fxCelebrate(drink, res) {
    /* Ohne fx.js bleiben die Bläschen. */
    if (window.RoundsFx) {
      try {
        window.RoundsFx.drink({
          category: drink.category, name: drink.name,
          big: res ? '+' + Logic.fmt(res.points) : 'Prost',
          sub: res ? Logic.pointWord(res.points) + (Number(res.streak) > 1 ? ', Streak ×' + Logic.fmt(res.streak) : '') : 'auf dem Gerät gespeichert'
        });
      } catch (e) { logError('Getränk-Animation', e); }
    } else fxBubbles();
    fxClink();
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { logError('Vibration', e); }
  }

  /* ---------- Abend-Karte ---------- */
  function symbolSvg(id) {
    var sym = document.getElementById(id);
    if (!sym) throw new Error('Symbol fehlt: ' + id);
    var defs = '';
    if (id === 'd-logo') {
      var a = document.getElementById('lgbg'), b = document.getElementById('lgbr');
      if (a && b) defs = '<defs>' + a.outerHTML + b.outerHTML + '</defs>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + sym.getAttribute('viewBox') + '" width="512" height="512" stroke="none">' + defs + sym.innerHTML + '</svg>';
  }

  function svgImage(markup) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('SVG-Bild konnte nicht geladen werden')); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitText(ctx, text, maxW) {
    var t = String(text);
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  async function abendData() {
    var gid = state.group.id;
    var day = Logic.partyDay(new Date());
    var info = { day: day, group: state.group.name, points: state.today ? state.today.points : 0, count: state.today ? state.today.count : 0, rank: null, total: 0, fav: null };
    var mine = null;
    if (!state.offline && sb) {
      var rs = await Promise.all([
        sb.from('drinks').select('category,name,points,party_day,user_id').eq('group_id', gid).eq('user_id', state.uid).eq('party_day', day),
        sb.rpc('leaderboard', { p_group: gid, p_from: day })
      ]);
      if (rs[0].error) throw rs[0].error;
      mine = rs[0].data || [];
      if (rs[1].error) logError('Abend-Karte: Platz', rs[1].error);
      else {
        var mr = Logic.myRank(Logic.rankRows(rs[1].data || []), state.uid);
        if (mr) { info.rank = mr.rank; info.total = mr.total; }
      }
    } else {
      mine = (state.drinks || []).filter(function (d) { return d.user_id === state.uid && d.party_day === day; });
    }
    var u = Logic.usageToday(mine, state.uid, day);
    info.points = u.points;
    info.count = u.count;
    info.fav = Logic.favoriteDrink(mine);
    return info;
  }

  async function drawAbendCard(info) {
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    if (!ctx) throw new Error('Canvas nicht verfügbar');
    var FONT = '-apple-system, "SF Pro Display", system-ui, "Segoe UI", sans-serif';
    var imgs = await Promise.all([
      svgImage(symbolSvg('d-logo')),
      info.fav && document.getElementById('d-' + info.fav.category) ? svgImage(symbolSvg('d-' + info.fav.category)) : Promise.resolve(null)
    ]);
    var bg = ctx.createLinearGradient(160, 0, 920, H);
    bg.addColorStop(0, '#e0832e'); bg.addColorStop(0.48, '#b8244f'); bg.addColorStop(1, '#4a0f2c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    var spot = ctx.createRadialGradient(880, 170, 0, 880, 170, 620);
    spot.addColorStop(0, 'rgba(255,222,170,.42)'); spot.addColorStop(1, 'rgba(255,222,170,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);
    [[64, 800, 14], [1016, 470, 26], [992, 1292, 14], [112, 1286, 26], [972, 300, 12]].forEach(function (b) {
      ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(111,147,255,.9)'; ctx.stroke();
      ctx.fillStyle = 'rgba(111,147,255,.16)'; ctx.fill();
    });
    ctx.drawImage(imgs[0], 80, 80, 104, 104);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.font = '800 54px ' + FONT;
    ctx.fillText('Rounds', 206, 150);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.font = '600 38px ' + FONT;
    var dp = info.day.split('-');
    ctx.fillText(Number(dp[2]) + '. ' + Logic.MONTH_NAMES[Number(dp[1]) - 1], 1000, 146);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.font = '700 36px ' + FONT;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
    ctx.fillText('MEIN ABEND', W / 2 + 4, 400);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(40,5,20,.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
    ctx.font = '800 330px ' + FONT;
    ctx.fillText(Logic.fmt(info.points), W / 2, 700);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.font = '600 56px ' + FONT;
    ctx.fillText(Logic.pointWord(info.points), W / 2, 785);

    var px = 80, py = 860, pw = 920, ph = 330;
    roundRect(ctx, px, py, pw, ph, 44);
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke();
    var cw = pw / 3;
    function label(txt, cx) {
      ctx.fillStyle = 'rgba(255,255,255,.78)';
      ctx.font = '700 28px ' + FONT;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
      ctx.fillText(txt, cx + 2, py + 74);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    label('PLATZ', px + cw / 2);
    ctx.fillStyle = '#fff';
    ctx.font = '800 130px ' + FONT;
    ctx.fillText(info.rank != null ? String(info.rank) : '–', px + cw / 2, py + 210);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.font = '600 34px ' + FONT;
    ctx.fillText(info.rank != null && info.total > 1 ? 'von ' + info.total : ' ', px + cw / 2, py + 262);

    label('GETRÄNKE', px + cw * 1.5);
    ctx.fillStyle = '#fff';
    ctx.font = '800 130px ' + FONT;
    ctx.fillText(String(info.count), px + cw * 1.5, py + 210);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.font = '600 34px ' + FONT;
    ctx.fillText('heute', px + cw * 1.5, py + 262);

    label('LIEBLING', px + cw * 2.5);
    if (imgs[1]) {
      ctx.drawImage(imgs[1], px + cw * 2.5 - 70, py + 100, 140, 140);
      ctx.fillStyle = '#fff';
      ctx.font = '700 34px ' + FONT;
      ctx.fillText(fitText(ctx, info.fav.name || Logic.categoryByKey(info.fav.category).label, cw - 30), px + cw * 2.5, py + 284);
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = '800 130px ' + FONT;
      ctx.fillText('–', px + cw * 2.5, py + 210);
    }
    ctx.fillStyle = '#fff';
    ctx.font = '700 46px ' + FONT;
    ctx.fillText(fitText(ctx, 'mit ' + info.group, 900), W / 2, 1262);
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.font = '500 30px ' + FONT;
    ctx.fillText(location.host + location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, ''), W / 2, 1313);
    return canvasBlob(cv, 'Bild konnte nicht erzeugt werden', 'image/png');
  }

  async function openAbend() {
    if (!state.group) return;
    state.log = null;
    if (state.abend && state.abend.url) URL.revokeObjectURL(state.abend.url);
    var ab = { loading: true, url: null, file: null, canShare: false, error: null };
    state.abend = ab;
    var s = $('sheet');
    s.innerHTML = Views.abendView(ab);
    showSheet(s);
    document.body.style.overflow = 'hidden';
    try {
      var info = await abendData();
      var blob = await drawAbendCard(info);
      if (state.abend !== ab) return;
      ab.url = URL.createObjectURL(blob);
      ab.file = typeof File === 'function' ? new File([blob], 'rounds-abend.png', { type: 'image/png' }) : null;
      ab.blob = blob;
      ab.canShare = !!(ab.file && navigator.canShare && navigator.canShare({ files: [ab.file] }));
    } catch (e) {
      logError('Abend-Karte', e);
      ab.error = 'Die Karte konnte nicht erstellt werden.';
    }
    ab.loading = false;
    if (state.abend === ab) s.innerHTML = Views.abendView(ab);
  }

  async function shareAbend() {
    var ab = state.abend;
    if (!ab || !ab.blob) return;
    if (ab.canShare) {
      try {
        await navigator.share({ files: [ab.file], title: 'Rounds' });
      } catch (e) {
        if (e && e.name !== 'AbortError') { logError('Abend-Karte teilen', e); toast('Teilen nicht möglich.', 'bad'); }
      }
      return;
    }
    var a = document.createElement('a');
    var u = URL.createObjectURL(ab.blob);
    a.href = u;
    a.download = 'rounds-abend.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    toast('Karte gespeichert.', 'good');
  }

  /* ---------- Speichern ---------- */
  async function saveDrink() {
    var ls = state.log;
    if (!ls || ls.saving) return;
    fxPrime();
    var cat = Logic.categoryByKey(ls.category);
    var err = Logic.validateDrink({ name: ls.name, category: ls.category, abv: ls.abv, volumeMl: ls.sizeMl });
    if (err) { setMsg('log-msg', err); return; }
    if (!ls.blob) { setMsg('log-msg', 'Ohne Foto zählt das Getränk nicht.'); return; }
    ls.saving = true;
    var btn = $('log-save');
    btn.disabled = true;
    btn.textContent = 'Speichere…';
    setMsg('log-msg', '');
    var gid = state.group.id;
    var shareGeo = $('geo-share');
    var geo = ls.geo && ls.geo.status === 'ok' && shareGeo && shareGeo.checked ? ls.geo : null;
    var taken = new Date();
    var item = {
      id: uuid(),
      groupId: gid,
      userId: state.uid,
      path: gid + '/' + state.uid + '/' + uuid() + '.jpg',
      drink: { name: String(ls.name).trim(), category: cat.key, abv: Number(ls.abv), volume_ml: Number(ls.sizeMl) },
      partyDay: Logic.partyDay(taken),
      takenAt: taken.toISOString(),
      lat: geo ? geo.lat : null,
      lng: geo ? geo.lng : null,
      song: Logic.songArg(ls.song),
      blob: ls.blob
    };
    try {
      if (navigator.onLine === false || state.offline) throw Logic.offlineError(state);
      await readSession(); // Anmeldedienst gestört: gilt wie kein Netz, sonst käme eine Ablehnung
      var res = await sendDrink(item);
      firePush(item.groupId, 'drink');
      rememberRecent(item.drink);
      closeSheet();
      if (res.capped && Number(res.points) <= 0) {
        toast((res.reason === 'alkohol' ? 'Alkohol-Obergrenze erreicht' : 'Punkte-Limit erreicht') + ': keine Punkte mehr heute. Wasser, Essen, Pause.', 'bad', 5200);
      } else if (res.capped) {
        toast('+' + Logic.points(res.points) + ' gezählt (' + (res.reason === 'alkohol' ? 'Alkohol-Obergrenze' : 'Punkte-Limit') + ' erreicht).', 'good', 4600);
      } else if (Number(res.streak) > 1) {
        toast('+' + Logic.points(res.points) + ' · Streak ×' + Logic.fmt(res.streak), 'good', 4200);
      } else {
        toast('+' + Logic.points(res.points), 'good');
      }
      if (!(res.capped && Number(res.points) <= 0)) fxCelebrate(item.drink, res);
      await refreshGroupData(false);
      maybeHeimweg();
    } catch (e) {
      if (Logic.canWait(e)) {
        if (Logic.serverFault(e)) logError('Getränk speichern', e);
        try {
          await window.RundeQueue.add(item);
          rememberRecent(item.drink);
          closeSheet();
          await refreshPending();
          noteFail(e);
          render(false);
          toast(Logic.netText(state, 'Kein Netz. Das Getränk ist auf deinem Gerät gespeichert und wird gesendet, sobald du online bist.', 'Server gerade nicht erreichbar. Das Getränk ist auf deinem Gerät gespeichert und wird automatisch gesendet.'), 'good', 6000);
          fxCelebrate(item.drink, null);
          maybeHeimweg();
          return;
        } catch (qe) {
          logError('Offline speichern', qe);
          e = new Error('Offline-Speicher fehlgeschlagen: ' + (qe && qe.name ? qe.name + ' ' : '') + (qe && qe.message ? qe.message : 'unbekannt'));
        }
      } else if (e && e.code) {
        sb.storage.from(BUCKET).remove([item.path]).then(function (x) { if (x.error) logError('Foto aufräumen', x.error); });
      }
      logError('Getränk speichern', e);
      if (state.log === ls) {
        ls.saving = false;
        var b2 = $('log-save');
        if (b2) { b2.textContent = 'Speichern'; updateSaveBtn(); }
        setMsg('log-msg', humanError(e));
        // Wer schon weitersucht, sieht den Fuß mit der Meldung nicht.
        if ($('log-foot') && $('log-foot').hidden) toast(humanError(e), 'bad');
      } else {
        toast(humanError(e), 'bad');
      }
    }
  }

  /* Ändern geht nur mit Netz: nie in die Warteschlange. Nochmal senden ist ungefährlich, der Server rechnet Gleiches nicht neu. */
  async function saveEdit() {
    var ls = state.log;
    if (!ls || !ls.edit || Views.logSaveDisabled(ls)) return;
    ls.saving = true;
    var btn = $('log-save');
    btn.disabled = true;
    btn.textContent = 'Speichere…';
    setMsg('log-msg', '');
    try {
      if (!sb || navigator.onLine === false || state.offline) throw Logic.offlineError(state);
      var r = await withTimeout(sb.rpc('edit_drink', {
        p_id: ls.edit.drink.id, p_category: ls.category, p_name: String(ls.name).trim(), p_abv: Number(ls.abv), p_volume_ml: Number(ls.sizeMl)
      }), CONNECT_MS);
      if (r.error) throw Logic.answerError(r);
      var res = r.data || {};
      if (state.log === ls) closeSheet();
      toast(Logic.editedText(res), 'good');
      await refreshAtCard(ls.edit.drink.id);
      if (state.group && !state.stale) loadOtherBoards(true).catch(function (e) { logError('Andere Zeiträume', e); });
    } catch (e) {
      logError('Getränk ändern', e);
      var answered = { server: Logic.serverAnswered(e) };
      var text = Logic.isNetworkError(e) ? Logic.netText(answered, 'Keine Verbindung. Deine Auswahl bleibt hier, bitte mit Netz nochmal speichern.', 'Server gerade nicht erreichbar. Deine Auswahl bleibt hier, bitte später nochmal speichern.') : humanError(e);
      if (state.log !== ls) { toast(Logic.isNetworkError(e) ? Logic.netText(answered, 'Keine Verbindung.') + ' Bitte im Verlauf prüfen, ob die Änderung da ist.' : text, 'bad'); return; }
      ls.saving = false;
      // Vielleicht hat der Server doch gespeichert: Dann muss auch der Ausgangswert wieder gehen.
      if (Logic.isNetworkError(e)) ls.edit.unsure = true;
      var b = $('log-save');
      if (b) { b.textContent = 'Änderung speichern'; updateSaveBtn(); }
      setMsg('log-msg', text);
      if ($('log-foot') && $('log-foot').hidden) toast(text, 'bad');
    }
  }

  /* ---------- Monatsrückblick ---------- */
  var WR_DUR = 7000;
  var wrLoop = { raf: 0, last: 0, elapsed: 0, held: false, downAt: 0, downX: 0, counting: 0 };

  function wrReduced() { return reducedMotion(); }

  function wrStop() {
    if (wrLoop.raf) cancelAnimationFrame(wrLoop.raf);
    wrLoop.raf = 0;
    if (wrLoop.counting) cancelAnimationFrame(wrLoop.counting);
    wrLoop.counting = 0;
  }

  function wrCountUp() {
    if (wrLoop.counting) cancelAnimationFrame(wrLoop.counting);
    wrLoop.counting = 0;
    var el = document.querySelector('#wrapped .wr-num[data-count]');
    if (!el || wrReduced()) return;
    var target = Number(el.getAttribute('data-count'));
    if (!isFinite(target) || target <= 0) return;
    var t0 = performance.now();
    el.textContent = '0';
    function step(ts) {
      var k = Math.min(1, (ts - t0) / 900);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(target * e));
      if (k < 1) wrLoop.counting = requestAnimationFrame(step); else { el.textContent = String(target); wrLoop.counting = 0; }
    }
    wrLoop.counting = requestAnimationFrame(step);
  }

  function renderWrapped() {
    var el = $('wrapped');
    if (!el || !state.wr) return;
    el.innerHTML = Views.wrappedView(state.wr);
    wrCountUp();
  }

  function wrTick(ts) {
    var wr = state.wr;
    if (!wr) { wrLoop.raf = 0; return; }
    var dt = wrLoop.last ? Math.min(100, ts - wrLoop.last) : 0;
    wrLoop.last = ts;
    var total = Views.wrappedPageCount(wr);
    var onLast = (wr.i || 0) >= total - 1;
    var auto = !wr.loading && !onLast && !wrReduced();
    if (auto && !wrLoop.held) wrLoop.elapsed += dt;
    var now = document.querySelector('#wrapped .wr-seg.now i');
    if (now) now.style.width = (onLast || wr.loading ? 100 : Math.min(100, wrLoop.elapsed / WR_DUR * 100)) + '%';
    if (auto && wrLoop.elapsed >= WR_DUR) { wrGo((wr.i || 0) + 1); }
    wrLoop.raf = requestAnimationFrame(wrTick);
  }

  function wrStart() {
    wrStop();
    wrLoop.last = 0;
    wrLoop.raf = requestAnimationFrame(wrTick);
  }

  function wrGo(n) {
    var wr = state.wr;
    if (!wr) return;
    var total = Views.wrappedPageCount(wr);
    if (n < 0) n = 0;
    if (n > total - 1) n = total - 1;
    wrLoop.elapsed = 0;
    if (n === (wr.i || 0)) return;
    wr.i = n;
    renderWrapped();
  }

  function closeWrapped() {
    wrStop();
    var wr = state.wr;
    if (wr && wr.url) URL.revokeObjectURL(wr.url);
    state.wr = null;
    var el = $('wrapped');
    el.hidden = true;
    el.innerHTML = '';
    if ($('sheet').hidden) document.body.style.overflow = '';
  }

  async function drawWrappedCard(wr) {
    var W = 1080, H = 1920;
    var d = wr.data;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    if (!ctx) throw new Error('Canvas nicht verfügbar');
    var FONT = '-apple-system, "SF Pro Display", system-ui, "Segoe UI", sans-serif';
    var fav = d.favoriteCategory;
    var imgs = await Promise.all([
      svgImage(symbolSvg('d-logo')),
      fav && document.getElementById('d-' + fav.key) ? svgImage(symbolSvg('d-' + fav.key)) : Promise.resolve(null)
    ]);
    var bg = ctx.createLinearGradient(100, 0, 980, H);
    bg.addColorStop(0, '#e0832e'); bg.addColorStop(0.5, '#b8244f'); bg.addColorStop(1, '#3d0c25');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var spot = ctx.createRadialGradient(900, 220, 0, 900, 220, 760);
    spot.addColorStop(0, 'rgba(255,222,170,.4)'); spot.addColorStop(1, 'rgba(255,222,170,0)');
    ctx.fillStyle = spot; ctx.fillRect(0, 0, W, H);
    [[70, 980, 14], [1010, 620, 26], [990, 1840, 14], [110, 1810, 26], [960, 400, 12], [90, 560, 18]].forEach(function (b) {
      ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(111,147,255,.9)'; ctx.stroke();
      ctx.fillStyle = 'rgba(111,147,255,.16)'; ctx.fill();
    });
    ctx.drawImage(imgs[0], 80, 80, 104, 104);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = '800 54px ' + FONT;
    ctx.fillText('Rounds', 206, 150);
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 38px ' + FONT;
    ctx.fillText(wr.label + ' ' + wr.year, 1000, 146);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.font = '700 36px ' + FONT;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
    ctx.fillText('MEIN ' + wr.label.toUpperCase(), W / 2 + 4, 470);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(40,5,20,.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
    ctx.font = '800 380px ' + FONT;
    ctx.fillText(String(d.count), W / 2, 830);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.font = '600 54px ' + FONT;
    ctx.fillText((d.count === 1 ? 'Getränk' : 'Getränke') + ' an ' + d.nights + (d.nights === 1 ? ' Abend' : ' Abenden'), W / 2, 920);

    var px = 80, py = 1010, pw = 920, ph = 300;
    roundRect(ctx, px, py, pw, ph, 44);
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke();
    var cw = pw / 3;
    function label(txt, cx) {
      ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.font = '700 28px ' + FONT;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
      ctx.fillText(txt, cx + 2, py + 66);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    label('PLATZ', px + cw / 2);
    ctx.fillStyle = '#fff'; ctx.font = '800 120px ' + FONT;
    ctx.fillText(wr.rank ? String(wr.rank.rank) : '–', px + cw / 2, py + 192);
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '600 32px ' + FONT;
    ctx.fillText(wr.rank && wr.rank.total > 1 ? 'von ' + wr.rank.total : ' ', px + cw / 2, py + 244);
    label(Logic.pointWord(wr.rank ? wr.rank.points : d.points).toUpperCase(), px + cw * 1.5);
    ctx.fillStyle = '#fff'; ctx.font = '800 120px ' + FONT;
    ctx.fillText(Logic.fmt(wr.rank ? wr.rank.points : d.points), px + cw * 1.5, py + 192);
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '600 32px ' + FONT;
    ctx.fillText('im Monat', px + cw * 1.5, py + 244);
    label('SORTE', px + cw * 2.5);
    if (imgs[1]) {
      ctx.drawImage(imgs[1], px + cw * 2.5 - 62, py + 92, 124, 124);
      ctx.fillStyle = '#fff'; ctx.font = '700 32px ' + FONT;
      ctx.fillText(fav.label, px + cw * 2.5, py + 262);
    } else {
      ctx.fillStyle = '#fff'; ctx.font = '800 120px ' + FONT;
      ctx.fillText('–', px + cw * 2.5, py + 192);
    }

    ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.font = '700 30px ' + FONT;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
    ctx.fillText('MEINE TOP ' + Math.min(3, d.top.length), W / 2 + 3, 1424);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    d.top.slice(0, 3).forEach(function (t, i) {
      var y = 1508 + i * 84;
      ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '800 52px ' + FONT;
      ctx.fillText(String(i + 1), 150, y);
      ctx.fillStyle = '#fff'; ctx.font = '700 52px ' + FONT;
      ctx.fillText(fitText(ctx, t.name, 620), 230, y);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '700 46px ' + FONT;
      ctx.fillText(t.count + '×', 930, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.font = '700 44px ' + FONT;
    ctx.fillText(fitText(ctx, 'mit ' + wr.group, 900), W / 2, 1810);
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '500 30px ' + FONT;
    ctx.fillText(location.host + location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, ''), W / 2, 1860);
    return canvasBlob(cv, 'Bild konnte nicht erzeugt werden', 'image/png');
  }

  async function loadCrewWrapped(wr, gid, win) {
    /* Mitglieder frisch laden: state.members kann leer sein oder noch zur vorigen Gruppe gehören. */
    var res = await Promise.all([
      Logic.loadAllRows(function (from, to) {
        return sb.from('drinks').select('user_id,category,name,points,party_day,created_at,streak_x,drink_flags(user_id)')
          .eq('group_id', gid).gte('party_day', win.from).lt('party_day', win.to)
          .order('created_at', { ascending: true }).order('id').range(from, to);
      }),
      sb.from('group_members').select('user_id').eq('group_id', gid)
    ]);
    if (res[1].error) throw res[1].error;
    var rows = res[0], members = (res[1].data || []).length;
    if (!members) throw new Error('Mitgliederzahl fehlt');
    wr.sharedNights = Logic.sharedNights(rows, members);
    wr.data = Logic.computeWrapped(rows, members);
  }

  async function openWrapped(preview, crew) {
    if (!state.group) return;
    if (state.offline || !sb || navigator.onLine === false) { toast(Logic.netText(state, crew ? 'Für euren Rückblick braucht ihr Netz.' : 'Der Rückblick braucht Netz.')); return; }
    var now = new Date();
    var win = preview ? Logic.monthWindow(now) : Logic.wrappedWindow(now);
    if (!win) { toast('Den Rückblick gibt es am letzten Tag des Monats.'); return; }
    var gid = state.group.id;
    var wr = { crew: !!crew, loading: true, i: 0, label: win.label, year: win.year, preview: !!preview, group: state.group.name, data: null, rank: null, error: null, url: null, blob: null, file: null, canShare: false };
    if (state.wr) closeWrapped();
    state.wr = wr;
    wrLoop.elapsed = 0; wrLoop.held = false;
    var el = $('wrapped');
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    renderWrapped();
    wrStart();
    if (crew) {
      try {
        await loadCrewWrapped(wr, gid, win);
      } catch (ce) {
        logError('Gruppen-Rückblick laden', ce);
        wr.error = /^Keine Verbindung/.test(humanError(ce)) ? 'Keine Verbindung. Bitte prüft euer Internet.' : 'Bitte versucht es später noch einmal.';
      }
      if (state.wr !== wr) return;
      wr.loading = false;
      wrLoop.elapsed = 0;
      renderWrapped();
      return;
    }
    try {
      var rs = await Promise.all([
        sb.from('drinks').select('category,name,points,party_day,created_at,streak_x,drink_flags(user_id)')
          .eq('group_id', gid).eq('user_id', state.uid).gte('party_day', win.from).lt('party_day', win.to)
          .order('created_at', { ascending: true }).limit(3000),
        sb.rpc('month_board', { p_group: gid, p_from: win.from, p_to: win.to })
      ]);
      if (rs[0].error) throw rs[0].error;
      if (state.wr !== wr) return;
      wr.data = Logic.computeWrapped(rs[0].data || [], (state.members || []).length || 1);
      if (rs[1].error) logError('Rückblick: Platz', rs[1].error);
      else {
        var mr = Logic.myRank(Logic.rankRows(rs[1].data || []), state.uid);
        if (mr) wr.rank = { rank: mr.rank, total: mr.total, points: mr.points };
      }
    } catch (e) {
      logError('Rückblick laden', e);
      wr.error = humanError(e);
    }
    if (state.wr !== wr) return;
    wr.loading = false;
    wrLoop.elapsed = 0;
    renderWrapped();
    if (wr.data && wr.data.count > 0) {
      try {
        var blob = await drawWrappedCard(wr);
        if (state.wr !== wr) return;
        wr.blob = blob;
        wr.url = URL.createObjectURL(blob);
        wr.file = typeof File === 'function' ? new File([blob], 'rounds-' + String(win.label).toLowerCase() + '.png', { type: 'image/png' }) : null;
        wr.canShare = !!(wr.file && navigator.canShare && navigator.canShare({ files: [wr.file] }));
        if (Views.wrappedPageCount(wr) - 1 === (wr.i || 0)) renderWrapped();
      } catch (e2) {
        logError('Rückblick-Karte', e2);
      }
    }
  }

  async function shareWrapped() {
    var wr = state.wr;
    if (!wr || !wr.blob) return;
    if (wr.canShare) {
      try {
        await navigator.share({ files: [wr.file], title: 'Rounds' });
      } catch (e) {
        if (e && e.name !== 'AbortError') { logError('Rückblick teilen', e); toast('Teilen nicht möglich.', 'bad'); }
      }
      return;
    }
    var a = document.createElement('a');
    var u = URL.createObjectURL(wr.blob);
    a.href = u;
    a.download = 'rounds-' + String(wr.label).toLowerCase() + '.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    toast('Karte gespeichert.', 'good');
  }

  async function toggleStreak() {
    if (!state.group || state.group.role !== 'admin') return;
    if (state.offline || !sb) { toast(Logic.netText(state, 'Offline: Der Streak lässt sich nur mit Netz ändern.')); return; }
    var on = !state.group.streak_on;
    var r = await sb.rpc('set_streak', { p_group: state.group.id, p_on: on });
    if (r.error) { logError('set_streak', r.error); toast(humanError(r.error), 'bad'); return; }
    await loadGroups();
    renderGroupSelect();
    render(false);
    toast(on ? 'Streak-Bonus ist an.' : 'Streak-Bonus ist aus.', 'good');
  }

  /* ---------- Aktionen ---------- */
  function needsNet() {
    if (sb && !state.offline && navigator.onLine !== false) return false;
    toast(Logic.netText(state, 'Das geht nur mit Netz.'), 'bad');
    return true;
  }

  /* Nur für Aktionen an einer Karte im Verlauf: args.p_id ist das Getränk. */
  async function rpcAndRefresh(name, args, okMsg) {
    var r = await sb.rpc(name, args);
    if (r.error) { logError(name, r.error); toast(humanError(r.error), 'bad'); return null; }
    if (okMsg) toast(okMsg);
    // Erst jetzt: Ein stilles Laden während des Löschens hätte den Eintrag noch gesehen.
    if (name === 'delete_drink') recheckRecap();
    await refreshAtCard(args.p_id);
    return r;
  }

  async function listFilePaths(prefix) {
    var files = [], folders = [];
    for (var off = 0; ; off += 1000) {
      var l = await sb.storage.from(BUCKET).list(prefix, { limit: 1000, offset: off });
      if (l.error) throw l.error;
      var rows = l.data || [];
      rows.forEach(function (f) { if (f.id) files.push(prefix + '/' + f.name); else folders.push(prefix + '/' + f.name); });
      if (rows.length < 1000) break;
    }
    for (var i = 0; i < folders.length; i++) files = files.concat(await listFilePaths(folders[i]));
    return files;
  }

  async function removePhotos(gid, uid) {
    var paths = [];
    for (var from = 0; ; from += 1000) {
      var q = sb.from('drinks').select('photo_path').eq('group_id', gid);
      if (uid) q = q.eq('user_id', uid);
      var r = await q.range(from, from + 999);
      if (r.error) { logError('Fotos suchen', r.error); toast(humanError(r.error), 'bad'); return false; }
      (r.data || []).forEach(function (d) { if (d.photo_path) paths.push(d.photo_path); });
      if ((r.data || []).length < 1000) break;
    }
    try {
      var more = await listFilePaths(uid ? gid + '/' + uid : gid);
      var seen = {};
      paths.forEach(function (p) { seen[p] = true; });
      more.forEach(function (p) { if (!seen[p]) { seen[p] = true; paths.push(p); } });
    } catch (e) { logError('Foto-Ordner lesen', e); }
    for (var i = 0; i < paths.length; i += 100) {
      var x = await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100));
      if (x.error) { logError('Fotos löschen', x.error); toast('Fotos konnten nicht gelöscht werden. Nichts geändert.', 'bad'); return false; }
    }
    return true;
  }

  async function afterGroupGone(msg) {
    closeSheet();
    try { localStorage.removeItem('runde_group'); } catch (e) { logError('localStorage entfernen', e); }
    var gone = state.group;
    resetGroup();
    state.group = null;
    state.groups = state.groups.filter(function (g) { return !gone || g.id !== gone.id; });
    saveCache();
    purgeStands(state.groups);
    await loadGroups();
    state.group = state.groups[0] || null;
    state.tab = state.group ? 'rank' : 'group';
    renderGroupSelect();
    render(false);
    await refreshGroupData(false);
    toast(msg, 'good');
  }

  async function ownPhotoPaths(uid) {
    var seen = Object.create(null);
    for (var from = 0; ; from += 1000) {
      var r = await sb.from('drinks').select('photo_path').eq('user_id', uid).order('id').range(from, from + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (d) { if (d.photo_path) seen[d.photo_path] = true; });
      if ((r.data || []).length < 1000) break;
    }
    for (var g = 0; g < state.groups.length; g++) {
      var folder = state.groups[g].id + '/' + uid;
      for (var off = 0; ; off += 1000) {
        var l = await sb.storage.from(BUCKET).list(folder, { limit: 1000, offset: off });
        if (l.error) throw l.error;
        (l.data || []).forEach(function (f) { if (f.id) seen[folder + '/' + f.name] = true; });
        if ((l.data || []).length < 1000) break;
      }
    }
    return Object.keys(seen);
  }

  async function ownNightPhotoPaths(uid) {
    var seen = Object.create(null);
    for (var from = 0; ; from += 1000) {
      var r = await sb.from('night_entries').select('photo_path').eq('user_id', uid).order('id').range(from, from + 999);
      if (r.error && r.error.code === 'PGRST205') return [];
      if (r.error) throw r.error;
      (r.data || []).forEach(function (d) { if (d.photo_path) seen[d.photo_path] = true; });
      if ((r.data || []).length < 1000) break;
    }
    return Object.keys(seen);
  }

  async function forgetLocalAccount(uid) {
    try {
      var items = await window.RundeQueue.all();
      for (var i = 0; i < items.length; i++) {
        if (items[i].userId === uid) await window.RundeQueue.remove(items[i].id);
      }
    } catch (e) { logError('Warteschlange nach Kontolöschung leeren', e); }
    try {
      ['runde_group', RECENT_KEY + uid, HEIMWEG_KEY, CQ_PREFIX + uid].forEach(function (k) { localStorage.removeItem(k); });
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CHAT_PREFIX + uid + '_') === 0) localStorage.removeItem(k); });
    } catch (e) { logError('Gerätedaten nach Kontolöschung löschen', e); }
    clearCache();
  }

  function downloadText(name, text) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  function swapIcon(btn, to, back) {
    var use = btn && btn.querySelector ? btn.querySelector('use') : null;
    if (!use) return;
    var svg = use.parentNode;
    function put(name) {
      use.setAttribute('href', '#i-' + name);
      svg.classList.remove('swap');
      void svg.getBoundingClientRect();
      svg.classList.add('swap');
    }
    put(to);
    setTimeout(function () { if (btn.isConnected) put(back); }, 1600);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { toast(okMsg); return true; }, function (e) {
        logError('Kopieren', e);
        toast('Kopieren nicht möglich. Code: ' + text);
        return false;
      });
    }
    toast('Code: ' + text, null, 6000);
    return Promise.resolve(false);
  }

  var actions = {
    'auth-mode': function (t) {
      var m = t.getAttribute('data-mode');
      var dir = m === state.authMode ? null : (m === 'signup' ? 'next' : 'prev');
      state.authMode = m;
      showAuth();
      var a = $('screen-auth');
      if (dir && a) { a.setAttribute('data-dir', dir); setTimeout(function () { a.removeAttribute('data-dir'); }, 450); }
    },
    'auth-forgot': function () {
      var f = document.querySelector('#auth-form [name=email]');
      var typed = f ? f.value.trim() : '';
      state.authMode = 'forgot';
      showAuth();
      var a = $('screen-auth');
      if (a) { a.setAttribute('data-dir', 'next'); setTimeout(function () { a.removeAttribute('data-dir'); }, 450); }
      var nf = document.querySelector('#forgot-form [name=email]');
      if (nf && typed) nf.value = typed;
    },
    'refresh': async function () {
      if (navigator.onLine === false) { toast('Noch kein Netz.', 'bad'); return; }
      if (!state.offline) { toast('Aktualisiere…', null, 900); refreshGroupData(false); return; }
      if (reconnecting) { toast('Verbinde…'); return; }
      toast('Verbinde…', null, 15000);
      await leaveOffline();
      if (!state.uid) { $('toast').hidden = true; return; }
      if (state.offline || state.stale) { toast(Logic.netText(state, 'Keine Verbindung.') + ' Der letzte Stand bleibt.', 'bad'); return; }
      toast('Verbunden.', 'good', 900);
      flushQueue(false);
    },
    'rankmode': function (t) {
      state.rankMode = t.getAttribute('data-mode') === 'stats' ? 'stats' : 'board';
      render(false);
      if (state.rankMode === 'stats') loadStats();
    },
    'reload-stats': function () { state.statsError = null; state.statsDrinks = null; render(true); loadStats(); },
    'flush-queue': function () { flushQueue(true); },
    'open-heimweg': function () { openHeimweg(); },
    'toggle-streak': function (t) {
      var sync = function () { t.checked = !!(state.group && state.group.streak_on); };
      return toggleStreak().then(sync, function (err) { sync(); throw err; });
    },
    'open-wrapped': function () { return openWrapped(false); },
    'open-wrapped-preview': function () { return openWrapped(true); },
    'open-crew-wrapped': function () { return openWrapped(false, true); },
    'open-crew-wrapped-preview': function () { return openWrapped(true, true); },
    'wr-close': function () { closeWrapped(); },
    'wr-share': function () { return shareWrapped(); },
    'open-abend': function () { return openAbend(); },
    'abend-share': function () { return shareAbend(); },
    'open-install': async function () {
      if (deferredInstall) {
        var ev = deferredInstall;
        deferredInstall = null;
        try {
          ev.prompt();
          var choice = await ev.userChoice;
          if (choice && choice.outcome === 'accepted') dismissInstall();
        } catch (e) { logError('Installieren', e); toast('Installieren hat nicht geklappt.', 'bad'); }
        closeSheet();
        render(true);
        return;
      }
      state.log = null;
      var s = $('sheet');
      s.innerHTML = Views.installSheet(state.installMode);
      showSheet(s);
      document.body.style.overflow = 'hidden';
    },
    'dismiss-install': function () { dismissInstall(); render(true); },
    'retry-pending': async function (t) {
      var id = t.getAttribute('data-id');
      try {
        var all = await window.RundeQueue.all();
        var it = all.filter(function (x) { return x.id === id; })[0];
        if (it) { delete it.failed; await window.RundeQueue.update(it); }
      } catch (e) { logError('Erneut senden', e); toast('Konnte nicht erneut gesendet werden.', 'bad'); return; }
      await refreshPending();
      await flushQueue(true);
    },
    'discard-pending': async function (t) {
      if (await ask({ title: 'Getränk verwerfen?', text: 'Foto und Eintrag werden entfernt. Es zählt dann nicht.', ok: 'Verwerfen', danger: true }) === null) return;
      var id = t.getAttribute('data-id');
      discarded[id] = true;
      try { await window.RundeQueue.remove(id); }
      catch (e) { delete discarded[id]; logError('Verwerfen', e); toast('Konnte nicht verworfen werden.', 'bad'); return; }
      await refreshPending();
      render(true);
    },
    'period': function (t) { return switchPeriod(t.getAttribute('data-period')); },
    'map-period': function (t) { if (map) map.closePopup(); spotTurn++; state.mapPeriod = t.getAttribute('data-period'); loadMapData(); },
    'open-log': openLog,
    'open-counters': function () { return openCounters(); },
    'counter-add': function (t) { return addCounter(t.getAttribute('data-kind'), null); },
    'counter-photo': function (t) {
      if (!state.cs || state.cs.busy) return;
      state.cs.kind = t.getAttribute('data-kind');
      $('counter-file').click();
    },
    'counter-undo': function (t) { return undoCounter(t.getAttribute('data-kind')); },
    'close-sheet': closeSheet,
    'pw-toggle': function (t) {
      var input = t.parentNode.querySelector('input');
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      t.setAttribute('aria-pressed', String(show));
      t.setAttribute('aria-label', show ? 'Passwort verbergen' : 'Passwort anzeigen');
      var use = t.querySelector('use');
      if (use) use.setAttribute('href', show ? '#i-eye-off' : '#i-eye');
    },
    'consent-pick': pickConsent,
    'consent-save': function () { return saveConsent(); },
    'usage-yes': function () { return setUsage('on'); },
    'usage-no': function () { return setUsage('off'); },
    'admin-reload': function () { state.admin = null; state.adminErr = null; state.errs = null; state.errsErr = null; render(false); loadAdmin(); },
    'admintab': function (t) { var mode = t.getAttribute('data-mode'); softSwap(function () { state.adminTab = mode; render(false); }); },
    'tutorial-start': function () {
      closeSheet();
      state.rankMode = 'board';
      if (window.RoundsTutorial) window.RoundsTutorial.start(state.uid);
    },
    'geo-yes': function () {
      state.prefs.geo = 'auto';
      savePrefs();
      if (!state.log) return;
      setGeo(state.log, { status: 'pending' });
      startGeo();
    },
    'geo-no': function () {
      state.prefs.geo = 'off';
      savePrefs();
      if (state.log) setGeo(state.log, { status: 'off' });
    },
    'log-category': function (t) { browseLog(t.getAttribute('data-key'), '#log-all'); },
    'log-all': function () { browseLog(null, '.cat'); },
    'log-change': function () { browseLog(state.log.custom ? null : state.log.category, state.log.custom ? '.cat' : '#log-all'); },
    'log-preset': function (t) { pickPreset(t.getAttribute('data-key')); },
    'log-shot': function (t) { pickPreset(t.getAttribute('data-key'), 40); },
    'dev-open': function () {
      if (window.RoundsDev) window.RoundsDev.open(sb, logError);
    },
    'log-size': function (t) {
      state.log.sizeMl = parseInt(t.getAttribute('data-ml'), 10);
      renderSheet('[data-action="log-size"][data-ml="' + state.log.sizeMl + '"]');
    },
    'log-recent': function (t) {
      var ls = state.log;
      if (!ls) return;
      var f = Logic.logFromRecent((ls.recent || [])[parseInt(t.getAttribute('data-i'), 10)]);
      if (!f) return;
      ls.category = f.category; ls.custom = f.custom; ls.presetKey = f.presetKey;
      ls.name = f.name; ls.abv = f.abv; ls.sizeMl = f.sizeMl;
      ls.typed = { abv: true, ml: true }; // früher selbst eingetragen, bleibt beim Artwechsel
      showPicked();
    },
    'log-custom': function (t) { pickCustom(t.getAttribute('data-name')); },
    'open-camera': openCamera,
    'cam-capture': capture,
    'cam-close': closeCameraOverlay,
    'cam-file': function () { fallbackInput().click(); },
    'edit-group-image': function () { return editGroupImage(); },
    'open-chat': openChat,
    'chat-quick': function (t) {
      var c = state.chat; if (!c) return;
      var m = { id: uuid(), user_id: state.uid, body: t.getAttribute('data-text'), created_at: new Date().toISOString(), status: 'sending' };
      c.msgs.push(m);
      return deliverChat(c, m);
    },
    'chat-cheer': async function (t) {
      var r = await sb.rpc('toggle_cheer', { p_drink: t.getAttribute('data-id') });
      if (r.error) throw r.error;
      await loadChat();
    },
    'push-chat-on': async function () {
      await setPush('chat', true);
      if (state.chat) renderChatList(false);
    },
    'chat-send': sendChat,
    'chat-select': function (t) {
      var c = state.chat; if (!c) return;
      var id = t.getAttribute('data-id');
      c.sel = c.sel === id ? null : id;
      renderChatList(false);
    },
    'chat-retry': function (t) {
      var c = state.chat, m = c && chatFind(t.getAttribute('data-id'));
      if (m && m.status === 'failed') return deliverChat(c, m);
    },
    'chat-delete': function (t) { return deleteChat(t.getAttribute('data-id')); },
    'add-selfie': openSelfie,
    'remove-selfie': removeSelfie,
    'save-drink': saveDrink,
    'save-edit': saveEdit,
    'edit-drink': function (t) { if (!needsNet()) openEdit(t.getAttribute('data-id')); },
    'zoom': function (t) {
      var c = photoCache[t.getAttribute('data-path')];
      if (!c) { if (state.stale) toast(Logic.netText(state, 'Das Foto braucht Netz.')); return; }
      showLightbox(c.url, '', false, Logic.songFromDrink(findDrinkByPath(t.getAttribute('data-path'))), t.getAttribute('data-path'));
    },
    'feedmode': function (t) {
      var nextMode = t.getAttribute('data-mode') === 'gallery' ? 'gallery' : 'feed';
      slideDir = nextMode === state.feedMode ? null : (nextMode === 'gallery' ? 'next' : 'prev');
      state.feedMode = nextMode;
      render(false);
      if (state.feedMode === 'gallery') loadGallery();
    },
    'feed-day': function (t) { return toggleFeedDay(t.getAttribute('data-day')); },
    'reload-gallery': function () { state.galError = null; state.galDrinks = null; render(true); loadGallery(); },
    'gal-day': function (t) { state.galDay = t.getAttribute('data-day'); render(false); },
    'gal-open': function (t) { gal.list = galItems(); openGal(parseInt(t.getAttribute('data-i'), 10)); },
    'gal-prev': function () { openGal(gal.i - 1); },
    'gal-next': function () { openGal(gal.i + 1); },
    'zoom-close': closeLightbox,
    'rank-replay': function () { lightboxRank(lightboxPath, true); },
    'rank-preview': function (t) { rankShow(t.getAttribute('data-id')); },
    'song-toggle': toggleSong,
    'song-open': function () {
      var ls = state.log; if (!ls) return;
      if (snd.source === 'log') stopSong();
      songUi(ls).open = true;
      renderSong();
      var q = $('song-q'); if (q) q.focus();
    },
    'song-close': function () {
      var ls = state.log; if (!ls) return;
      if (snd.source === 'try') stopSong();
      songUi(ls).open = false;
      renderSong();
    },
    'song-try': function (t) {
      var ls = state.log; if (!ls) return;
      var r = songUi(ls).results[parseInt(t.getAttribute('data-i'), 10)];
      if (!r) return;
      if (snd.playing && snd.source === 'try' && snd.song && snd.song.url === r.url) { stopSong(); return; }
      playSong({ title: r.title, artist: r.artist, url: r.url, start: 0, len: Logic.SONG_LEN_MAX }, 'try');
    },
    'gsheet': function (t) {
      var kind = t.getAttribute('data-kind');
      if (kind === 'notes') { state.notes = null; state.mzGreet = false; }
      openGroupSheet(kind);
    },
    'wheel-toggle': function (t) {
      var w = state.wheel;
      if (!w || w.spinning) return;
      var id = t.getAttribute('data-id'), i = w.ids.indexOf(id);
      if (i === -1) w.ids.push(id); else w.ids.splice(i, 1);
      w.winner = null;
      goalChanged('[data-action="wheel-toggle"][data-id="' + id + '"]');
    },
    'wheel-spin': wheelSpin,
    'goal-start': function () {
      var wy = state.way;
      if (!wy || !wy.stats) return;
      wy.goal = { kind: 'max', n: Math.min(31, Math.max(4, wy.stats.month.evenings)) };
      saveGoal(wy.goal);
      goalChanged('[data-action="goal-step"][data-d="1"]');
    },
    'goal-kind': function (t) {
      var g = state.way && state.way.goal;
      if (!g) return;
      g.kind = t.getAttribute('data-kind') === 'min' ? 'min' : 'max';
      saveGoal(g);
      goalChanged('[data-action="goal-kind"][data-kind="' + g.kind + '"]');
    },
    'goal-step': function (t) {
      var g = state.way && state.way.goal;
      if (!g) return;
      var d = Number(t.getAttribute('data-d')) || 0;
      g.n = Math.max(1, Math.min(31, g.n + d));
      saveGoal(g);
      goalChanged('[data-action="goal-step"][data-d="' + d + '"]');
    },
    'goal-clear': function () {
      if (!state.way) return;
      state.way.goal = null;
      saveGoal(null);
      refreshGroupSheet();
    },
    'person': function (t) { return openPerson(t.getAttribute('data-user')); },
    'person-period': function (t) {
      var p = state.person;
      if (!p || p.period === t.getAttribute('data-period')) return;
      p.period = t.getAttribute('data-period');
      p.drinks = null; p.row = null; p.error = null; p.limit = 30;
      renderPerson();
      return loadPerson();
    },
    'person-reload': function () {
      var p = state.person;
      if (!p) return;
      p.error = null; p.drinks = null;
      renderPerson();
      return loadPerson();
    },
    'person-more': function () {
      if (!state.person) return;
      state.person.limit += 30;
      renderPerson();
    },
    'group-menu': function (t) {
      var sel = $('group-select');
      if (!sel) return;
      openPick(sel, 'Gruppe wählen');
      var d = $('pick');
      if (!d || !d.open) return;
      placePick(d, t);
      // Unter dem Titel öffnen, damit der Name nicht halb verdeckt wird.
      var r = t.getBoundingClientRect(), top = r.bottom + 8;
      if (top + d.offsetHeight <= window.innerHeight - 10) {
        d.style.top = top + 'px';
        d.style.transformOrigin = '24px 0';
      }
    },
    'credit-reload': function () { state.credit = null; state.creditErr = null; refreshGroupSheet(); loadCredit(); },
    'buy-rank': async function (t) {
      var id = t.getAttribute('data-id'), r = Logic.rankInfo(id);
      var it = state.credit && (state.credit.items || []).filter(function (x) { return x.id === id; })[0];
      if (!r || !it) return;
      if (await ask({ title: 'Rang „' + r.name + '“ kaufen?', text: 'Kostet ' + Logic.money(it.price) + ' Credits. Das lässt sich nicht rückgängig machen.', ok: 'Kaufen' }) === null) return;
      creditCall('buy_rank', { p_item: id }, 'Neuer Rang: ' + r.name);
    },
    'buy-boost': async function () {
      var c = state.credit;
      if (!c) return;
      if (await ask({ title: 'Booster starten?', text: 'Kostet ' + Logic.money(c.boost_price) + ' Credits und läuft ab sofort 60 Minuten.', ok: 'Starten' }) === null) return;
      return creditCall('buy_boost', {}, 'Booster läuft 60 Minuten');
    },
    'open-box': async function () {
      if (state.creditBusy || !state.credit) return;
      state.creditBusy = true;
      try {
        var r = await sb.rpc('open_box');
        if (r.error) { logError('Box öffnen', r.error); toast(humanError(r.error), 'bad'); return; }
        applyCredit(r.data.state);
        refreshGroupSheet();
        render(true);
        window.RoundsExtras.reveal(r.data.item);
      } catch (e) { logError('Box öffnen', e); toast(humanError(e), 'bad'); }
      finally { state.creditBusy = false; }
    },
    'equip-skin': function (t) {
      return creditCall('equip_skin', { p_kind: t.getAttribute('data-kind'), p_item: t.getAttribute('data-id') || null }, null);
    },
    'body-off': function () {
      window.RoundsExtras.saveBody(state.uid, { off: true });
      render(true);
      toast('Aus. Du findest es unter Gruppe, Mein Profil & Gerät.');
    },
    'body-delete': function () {
      window.RoundsExtras.saveBody(state.uid, null);
      closeSheet();
      render(true);
      toast('Angaben gelöscht.');
    },
    'equip-rank': function (t) {
      var id = t.getAttribute('data-id') || null;
      creditCall('equip_rank', { p_item: id }, null);
    },
    'bg-set': function (t) { setBg(t.getAttribute('data-bg')); },
    'song-search': songSearch,
    'song-pick': function (t) {
      var ls = state.log; if (!ls) return;
      var ui = songUi(ls), r = ui.results[parseInt(t.getAttribute('data-i'), 10)];
      if (!r) return;
      ls.song = { title: r.title, artist: r.artist, url: r.url, art: r.art, start: 0, len: Logic.SONG_CLIP_S };
      if (snd.source === 'try') stopSong();
      ui.open = false;
      playSong(ls.song, 'log');
      renderSong();
    },
    'song-step': function (t) {
      var ls = state.log; if (!ls || !ls.song) return;
      var c = Logic.songClip(ls.song.start, ls.song.len);
      var d = parseInt(t.getAttribute('data-d'), 10) || 0;
      if (t.getAttribute('data-f') === 'len') setSongClip(c.start, c.len + d, true);
      else setSongClip(c.start + d, c.len, true);
    },
    'song-preview': function () {
      var ls = state.log; if (!ls || !ls.song) return;
      if (snd.playing && snd.source === 'log') stopSong(); else playSong(ls.song, 'log');
    },
    'song-remove': function () {
      var ls = state.log; if (!ls) return;
      if (snd.source === 'log') stopSong();
      ls.song = null;
      songUi(ls).open = false;
      renderSong();
    },
    'flag': async function (t) {
      if (needsNet()) return;
      var id = t.getAttribute('data-id');
      if (await ask({ title: 'Getränk anzweifeln?', text: 'Mit genug Meldungen zählt es nicht mehr.', ok: 'Anzweifeln' }) === null) return;
      rpcAndRefresh('flag_drink', { p_id: id }, 'Gemeldet.');
    },
    'unflag': function (t) {
      if (needsNet()) return;
      rpcAndRefresh('unflag_drink', { p_id: t.getAttribute('data-id') }, 'Meldung zurückgenommen.');
    },
    'delete': async function (t) {
      if (needsNet()) return;
      var path = t.getAttribute('data-path'), id = t.getAttribute('data-id'), d = feedDrink(id);
      if (await ask({ title: 'Getränk löschen?', text: (d ? Logic.drinkLabel(d) : 'Der Eintrag') + ' wird endgültig entfernt.', ok: 'Löschen', danger: true }) === null) return;
      var r = await rpcAndRefresh('delete_drink', { p_id: id }, 'Gelöscht.');
      if (r && path) {
        sb.storage.from(BUCKET).remove([path]).then(function (x) { if (x.error) logError('Foto löschen', x.error); });
      }
    },
    'kick': async function (t) {
      var uid = t.getAttribute('data-user'), nm = t.getAttribute('data-name');
      var gid = state.group.id;
      if (await ask({ title: nm + ' entfernen?', text: 'Alle Getränke und Fotos von ' + nm + ' in dieser Gruppe werden gelöscht.', ok: 'Entfernen', danger: true }) === null) return;
      if (!(await removePhotos(gid, uid))) return;
      var r = await sb.rpc('kick_member', { p_group: gid, p_user: uid });
      if (r.error) { logError('kick_member', r.error); toast(humanError(r.error), 'bad'); return; }
      toast(nm + ' wurde entfernt.', 'good');
      await refreshGroupData(false);
    },
    'reset-code': async function () {
      var gid = state.group.id;
      if (await ask({ title: 'Neuen Code erzeugen?', text: 'Der alte Code funktioniert danach nicht mehr.', ok: 'Erzeugen' }) === null) return;
      var r = await sb.rpc('reset_invite_code', { p_group: gid });
      if (r.error) { logError('reset_invite_code', r.error); toast(humanError(r.error), 'bad'); return; }
      await loadGroups();
      toast('Neuer Code: ' + r.data, 'good');
      render(false);
    },
    'leave-group': async function () {
      var gid = state.group.id;
      if (await ask({ title: 'Gruppe verlassen?', text: 'Deine Getränke und Fotos in „' + state.group.name + '“ werden gelöscht.', ok: 'Verlassen', danger: true }) === null) return;
      if (!(await removePhotos(gid, state.uid))) return;
      var r = await sb.rpc('leave_group', { p_group: gid });
      if (r.error) { logError('leave_group', r.error); toast(humanError(r.error), 'bad'); return; }
      await afterGroupGone('Du hast die Gruppe verlassen.');
    },
    'delete-group': async function () {
      var name = state.group.name, gid = state.group.id;
      var typed = await ask({ title: 'Gruppe löschen?', text: '„' + name + '“ mit allen Getränken und Fotos wird endgültig gelöscht.', label: 'Zur Bestätigung den Gruppennamen eintippen', ok: 'Endgültig löschen', danger: true });
      if (typed === null) return;
      if (typed.trim() !== name) { toast('Name stimmt nicht. Nichts gelöscht.', 'bad'); return; }
      if (!(await removePhotos(gid, null))) return;
      var r = await sb.rpc('delete_group', { p_group: gid });
      if (r.error) { logError('delete_group', r.error); toast(humanError(r.error), 'bad'); return; }
      await afterGroupGone('Gruppe gelöscht.');
    },
    'export-csv': async function (t) {
      if (!state.group || state.group.role !== 'admin') return;
      if (navigator.onLine === false || state.offline) { toast(Logic.netText(state, 'Sicherung geht nur mit Internet.'), 'bad'); return; }
      t.disabled = true;
      try {
        var r = await sb.from('drinks')
          .select('party_day,created_at,name,category,abv,volume_ml,alcohol_g,points,profiles!drinks_user_id_fkey(display_name)')
          .eq('group_id', state.group.id).order('created_at', { ascending: true }).limit(20000);
        if (r.error) throw r.error;
        var rows = r.data || [];
        downloadText('runde-' + Logic.fileSlug(state.group.name) + '-' + new Date().toISOString().slice(0, 10) + '.csv', Logic.drinksCsv(rows));
        toast('Sicherung gespeichert: ' + rows.length + ' Getränke.', 'good');
      } catch (e) {
        logError('CSV-Sicherung', e);
        toast(humanError(e), 'bad');
      } finally {
        t.disabled = false;
      }
    },
    'copy-code': function (t) {
      return copyText(state.group.invite_code, 'Code kopiert.').then(function (ok) { if (ok) swapIcon(t, 'check', 'copy'); });
    },
    'share-code': function () {
      var url = location.origin + location.pathname.replace(/index\.html$/, '');
      var text = 'Tritt meiner Runde in Rounds bei. Code: ' + state.group.invite_code + ' – ' + url;
      if (navigator.share) {
        navigator.share({ title: 'Rounds', text: text }).catch(function (e) { if (e && e.name !== 'AbortError') logError('Teilen', e); });
      } else {
        copyText(text, 'Einladung kopiert.');
      }
    },
    'delete-account': async function (t) {
      if (!sb || !state.session || state.offline || navigator.onLine === false) { toast(Logic.netText(state, 'Konto löschen geht nur mit Internet.'), 'bad'); return; }
      if (flushing) { toast('Es wird gerade noch etwas hochgeladen. Versuch es gleich nochmal.', 'bad'); return; }
      var typed = await ask({ title: 'Konto löschen?', text: 'Dein Konto, deine Getränke, Fotos und Standorte werden endgültig gelöscht. Gruppen, in denen du allein bist, auch. Bist du Admin, übernimmt ein anderes Mitglied.', label: 'Zur Bestätigung LÖSCHEN eintippen', ok: 'Konto löschen', danger: true });
      if (typed === null) return;
      if (!state.session || flushing || state.offline || navigator.onLine === false) { toast(Logic.netText(state, 'Gerade nicht möglich. Internet prüfen und nochmal versuchen.'), 'bad'); return; }
      var word = typed.trim().normalize('NFC').toUpperCase();
      if (word !== 'LÖSCHEN' && word !== 'LOESCHEN') { toast('Wort stimmt nicht. Nichts gelöscht.', 'bad'); return; }
      var uid = state.uid;
      flushing = true;
      t.disabled = true;
      var photosGone = false;
      try {
        var check = await sb.rpc('delete_my_account', { p_dry: true });
        if (check.error) throw check.error;
        await loadGroups();
        var paths = await ownPhotoPaths(uid);
        for (var i = 0; i < paths.length; i += 100) {
          photosGone = true;
          var x = await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100));
          if (x.error) throw x.error;
        }
        var night = await ownNightPhotoPaths(uid);
        for (var n = 0; n < night.length; n += 100) {
          photosGone = true;
          var y = await sb.storage.from('night-photos').remove(night.slice(n, n + 100));
          if (y.error) throw y.error;
        }
        var r = await sb.rpc('delete_my_account', { p_dry: false });
        if (r.error) throw r.error;
      } catch (e) {
        logError('Konto löschen', e);
        toast(photosGone ? 'Löschen wurde unterbrochen. Bitte nochmal auf Konto löschen tippen.' : humanError(e) + ' Nichts gelöscht.', 'bad', 6000);
        t.disabled = false;
        flushing = false;
        return;
      }
      forgetAccount();
      await forgetLocalAccount(uid);
      sendBadge({ reset: true });
      var out = await sb.auth.signOut({ scope: 'local' });
      if (out.error) logError('Abmelden nach Kontolöschung', out.error);
      flushing = false;
      if (window.RoundsStories) window.RoundsStories.reset();
      state.authMode = 'login';
      showAuth();
      toast('Dein Konto wurde gelöscht.', 'good', 5000);
    },
    'logout': async function () {
      toast('Melde ab …', null, 15000);
      forgetAccount();
      try { await withTimeout(stopPush(), CONNECT_MS); } catch (e) { logError('Push abmelden', e); }
      try {
        var r = await withTimeout(sb.auth.signOut(), CONNECT_MS);
        if (r.error) throw r.error;
      } catch (e) {
        // Ohne Netz behält die Bibliothek die Anmeldung, der nächste Start wäre wieder angemeldet.
        logError('Abmelden', e);
        if (sb) authStorage.removeItem(sb.auth.storageKey);
      }
      // Nochmals, falls ein laufendes Verbinden inzwischen etwas eingetragen hat.
      forgetAccount();
      $('toast').hidden = true;
      if (window.RoundsStories) window.RoundsStories.reset();
      sendBadge({ reset: true });
      showAuth();
    }
  };

  async function onGroupForm(form, rpcName, argName, errId) {
    var fd = new FormData(form);
    var val = String(fd.get(argName === 'p_code' ? 'code' : 'name') || '').trim();
    if (!val) { setMsg(errId, argName === 'p_code' ? 'Bitte Code eingeben.' : 'Bitte Namen eingeben.'); return; }
    if (argName === 'p_code') val = Logic.normalizeInviteCode(val);
    var args = {}; args[argName] = val;
    setMsg(errId, '');
    var r = await sb.rpc(rpcName, args);
    if (r.error) { logError(rpcName, r.error); setMsg(errId, humanError(r.error)); return; }
    if (rpcName === 'join_group' && !r.data) { setMsg(errId, 'Code unbekannt. Prüfe die Schreibweise.'); shake(form); return; }
    var id = r.data;
    try {
      await loadGroups();
      state.tab = rpcName === 'create_group' ? 'group' : 'rank';
      try { localStorage.setItem('runde_group', id); } catch (e) { logError('localStorage schreiben', e); }
      state.group = state.groups.filter(function (g) { return g.id === id; })[0] || state.groups[0] || null;
      closeSheet();
      renderGroupSelect();
      render(false);
      await refreshGroupData(false);
      toast(rpcName === 'create_group' ? 'Gruppe erstellt. Schick deinen Freunden den Code.' : 'Du bist dabei.', 'good');
    } catch (e) {
      logError('Gruppen laden', e);
      setMsg(errId, humanError(e));
    }
  }

  function parseLimit(raw) {
    var t = String(raw == null ? '' : raw).trim().replace(',', '.');
    if (t === '') return null;
    var n = Number(t);
    if (!isFinite(n) || n <= 0) return NaN;
    return n;
  }

  async function onSubmit(form) {
    switch (form.id) {
      case 'auth-form': return onAuthSubmit(form);
      case 'forgot-form': return onForgotSubmit(form);
      case 'recover-form': return onRecoverSubmit(form);
      case 'join-form': return onGroupForm(form, 'join_group', 'p_code', 'group-msg');
      case 'create-form': return onGroupForm(form, 'create_group', 'p_name', 'group-msg');
      case 'limits-form': {
        var fd = new FormData(form);
        var pts = parseLimit(fd.get('points'));
        var gr = parseLimit(fd.get('grams'));
        if (Number.isNaN(pts) || Number.isNaN(gr)) { setMsg('group-msg', 'Bitte eine Zahl größer 0 eintragen oder das Feld leer lassen.'); return; }
        var r = await sb.rpc('set_limits', { p_group: state.group.id, p_points: pts, p_grams: gr });
        if (r.error) { logError('Limits', r.error); setMsg('group-msg', humanError(r.error)); return; }
        await loadGroups();
        renderGroupSelect();
        render(false);
        toast('Limits gespeichert.', 'good');
        return;
      }
      case 'groupname-form': {
        var gname = Logic.validGroupName(new FormData(form).get('name'));
        if (!gname) { setMsg('rename-msg', 'Gruppenname: 2 bis 40 Zeichen.'); return; }
        if (gname === state.group.name) { setMsg('rename-msg', 'Das ist schon der Name.'); return; }
        if (state.offline || !sb) { setMsg('rename-msg', Logic.netText(state, 'Offline: Der Name lässt sich nur mit Netz ändern.')); return; }
        var rn = await sb.rpc('rename_group', { p_group: state.group.id, p_name: gname });
        if (rn.error) { logError('rename_group', rn.error); setMsg('rename-msg', humanError(rn.error)); return; }
        await loadGroups();
        renderGroupSelect();
        render(false);
        toast('Gruppenname geändert.', 'good');
        return;
      }
      case 'body-form': {
        var bf = new FormData(form);
        var num = function (k) { return Number(String(bf.get(k) || '').trim().replace(',', '.')) || 0; };
        var body = { kg: num('kg'), cm: num('cm'), age: num('age') || null, sex: String(bf.get('sex') || '') };
        if (!Logic.validBody(body)) { setMsg('group-msg', 'Gewicht 35 bis 250 kg und Größe 130 bis 230 cm eintragen.'); return; }
        if (body.age !== null && (body.age < 16 || body.age > 100)) { setMsg('group-msg', 'Alter 16 bis 100 oder leer lassen.'); return; }
        if (!window.RoundsExtras.saveBody(state.uid, body)) { setMsg('group-msg', 'Speichern geht auf diesem Gerät nicht (privater Modus?).'); return; }
        closeSheet();
        render(true);
        toast('Gespeichert, nur auf diesem Gerät.', 'good');
        return;
      }
      case 'rename-form': {
        var name = String(new FormData(form).get('name') || '').trim();
        if (name.length < 2 || name.length > 24) { setMsg('group-msg', 'Name: 2 bis 24 Zeichen.'); return; }
        var u = await sb.from('profiles').update({ display_name: name }).eq('id', state.uid);
        if (u.error) { logError('Name ändern', u.error); setMsg('group-msg', humanError(u.error)); return; }
        state.profile.display_name = name;
        toast('Name geändert.', 'good');
        await refreshGroupData(false);
        return;
      }
    }
  }

  /* ---------- Ereignisse ---------- */
  function bindEvents() {
    document.addEventListener('toggle', function (e) {
      if (e.target && e.target.id === 'push-help') state.pushHelp = e.target.open;
    }, true);
    document.addEventListener('click', function (e) {
      if (Date.now() < swipeBlockUntil) { e.preventDefault(); return; }
      var t = e.target.closest ? e.target.closest('[data-action],[data-tab]') : null;
      if (!t) return;
      if (t.hasAttribute('data-tab')) { switchTab(t.getAttribute('data-tab')); return; }
      var fn = actions[t.getAttribute('data-action')];
      if (fn) {
        Promise.resolve(fn(t, e)).catch(function (err) {
          logError('Aktion ' + t.getAttribute('data-action'), err);
          toast(humanError(err), 'bad');
        });
      }
    });

    initAsk();
    initPick();
    initScrollAids();
    initSwipe();
    initSheetSwipe();
    initIndicatorPreview();

    var wrEl = $('wrapped');
    wrEl.addEventListener('pointerdown', function (e) {
      if (!state.wr || (e.target.closest && e.target.closest('button,a'))) return;
      wrLoop.held = true; wrLoop.downAt = performance.now(); wrLoop.downX = e.clientX;
    });
    function wrRelease(cancelled) {
      var wasHeld = wrLoop.held;
      wrLoop.held = false;
      if (!wasHeld || cancelled || !state.wr) return;
      if (performance.now() - wrLoop.downAt > 300) return;
      var w = wrEl.getBoundingClientRect().width || window.innerWidth;
      wrGo((state.wr.i || 0) + (wrLoop.downX < w / 3 ? -1 : 1));
    }
    wrEl.addEventListener('pointerup', function () { wrRelease(false); });
    wrEl.addEventListener('pointercancel', function () { wrRelease(true); });
    wrEl.addEventListener('pointerleave', function () { wrRelease(true); });
    document.addEventListener('keydown', function (e) {
      if (!state.wr) return;
      if (e.key === 'Escape') { closeWrapped(); }
      else if (e.key === 'ArrowRight') { wrGo((state.wr.i || 0) + 1); }
      else if (e.key === 'ArrowLeft') { wrGo((state.wr.i || 0) - 1); }
    });

    document.addEventListener('submit', function (e) {
      e.preventDefault();
      onSubmit(e.target).catch(function (err) {
        logError('Formular ' + e.target.id, err);
        toast(humanError(err), 'bad');
      });
    });

    function onLogField(e) {
      var ls = state.log;
      if (!ls || !ls.custom) return;
      var id = e.target.id;
      if (id === 'log-name') ls.name = e.target.value;
      else if (id === 'log-abv') { ls.abv = parseFloat(String(e.target.value).replace(',', '.')); ls.typed.abv = true; }
      else if (id === 'log-ml') { ls.sizeMl = parseInt(e.target.value, 10); ls.typed.ml = true; }
      else if (id === 'log-cat') customCategory(e.target.value);
      else return;
      updateLogUI();
    }
    document.addEventListener('input', onLogField);
    document.addEventListener('input', function (e) {
      if (!e.target) return;
      if (e.target.name === 'email') mailChanged(e.target);
      if (e.target.id === 'chat-input') chatFieldChanged();
      if (e.target.id === 'song-q' && state.log) songUi(state.log).q = e.target.value;
      if (e.target.id === 'log-q' && state.log) { state.log.q = e.target.value; updateFind(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.target && e.target.id === 'log-q' && e.key === 'Enter' && !e.isComposing) {
        // Fokus auf den ersten Treffer: Die Tastatur geht zu, die Liste ist ganz zu sehen.
        e.preventDefault();
        var hit = $('log-found').hidden ? null : $('log-hits').querySelector('.hit');
        if (hit) hit.focus({ preventScroll: true }); else e.target.blur();
      }
      if (e.target && e.target.id === 'song-q' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); songSearch(); }
    });
    var waveDrag = null;
    function waveT(e, w) {
      var rect = w.getBoundingClientRect();
      return Math.max(0, Math.min(Logic.SONG_TOTAL, (e.clientX - rect.left) / (rect.width || 1) * Logic.SONG_TOTAL));
    }
    function waveApply(e) {
      var d = waveDrag, t = waveT(e, d.w), min = Logic.SONG_LEN_MIN, max = Logic.SONG_LEN_MAX;
      if (d.mode === 'a') {
        var s = Math.max(d.end - max, Math.min(d.end - min, Math.round(t)));
        setSongClip(s, d.end - s, false);
      } else if (d.mode === 'b') {
        var en = Math.max(d.start + min, Math.min(d.start + max, Math.round(t)));
        setSongClip(d.start, en - d.start, false);
      } else {
        setSongClip(Math.round(t - d.grab), d.len, false);
      }
    }
    document.addEventListener('pointerdown', function (e) {
      var w = e.target && e.target.closest ? e.target.closest('#song-wave') : null;
      if (!w || !state.log || !state.log.song) return;
      var c = Logic.songClip(state.log.song.start, state.log.song.len);
      var rect = w.getBoundingClientRect(), pps = (rect.width || 1) / Logic.SONG_TOTAL;
      var x = e.clientX - rect.left, t = waveT(e, w);
      var da = Math.abs(x - c.start * pps), db = Math.abs(x - c.end * pps);
      var zone = e.pointerType === 'touch' ? 24 : 12;
      var mode = 'move', grab = c.len / 2;
      if (Math.min(da, db) <= zone) mode = da < db || (da === db && x < (c.start + c.end) / 2 * pps) ? 'a' : 'b';
      else if (t > c.start && t < c.end) grab = t - c.start;
      waveDrag = { w: w, id: e.pointerId, mode: mode, grab: grab, start: c.start, end: c.end, len: c.len, from: c };
      try { w.setPointerCapture(e.pointerId); } catch (err) { /* ältere Browser */ }
      waveApply(e);
    });
    document.addEventListener('pointermove', function (e) {
      if (waveDrag && e.pointerId === waveDrag.id) waveApply(e);
    });
    function waveEnd(e) {
      if (!waveDrag || e.pointerId !== waveDrag.id) return;
      var from = waveDrag.from;
      waveDrag = null;
      var ls = state.log;
      if (!ls || !ls.song) return;
      var now = Logic.songClip(ls.song.start, ls.song.len);
      if ((now.start !== from.start || now.len !== from.len) && snd.playing && snd.source === 'log') playSong(ls.song, 'log');
    }
    document.addEventListener('pointerup', waveEnd);
    document.addEventListener('pointercancel', waveEnd);
    document.addEventListener('keydown', function (e) {
      if (!e.target || e.target.id !== 'song-wave' || !state.log || !state.log.song) return;
      var d = e.key === 'ArrowLeft' ? -1 : (e.key === 'ArrowRight' ? 1 : 0);
      if (!d) return;
      e.preventDefault();
      var c = Logic.songClip(state.log.song.start, state.log.song.len);
      if (e.shiftKey) setSongClip(c.start, c.len + d, true);
      else setSongClip(c.start + d, c.len, true);
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden && snd.playing) pauseSong(); });
    document.addEventListener('toggle', function (e) { if (e.target.id === 'log-more' && state.log) state.log.moreOpen = e.target.open; }, true);
    /* Kein Zoomen: Pinch-Geste sperren, Doppeltippen fängt den Zoom ab, zählt aber weiter als zwei Klicks */
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) {
      document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
    });
    var lastTapAt = 0;
    document.addEventListener('touchend', function (e) {
      var now = Date.now(), t = e.target;
      var gap = now - lastTapAt;
      lastTapAt = now;
      if (gap > 350 || !e.cancelable || (e.touches && e.touches.length)) return;
      var tag = t && t.tagName ? t.tagName : '';
      if (/^(INPUT|TEXTAREA|SELECT|OPTION)$/.test(tag) || (t && t.isContentEditable)) return;
      e.preventDefault();
      var el = t && t.closest ? t.closest('button,a,summary,label,[data-action]') : null;
      if (el && typeof el.click === 'function' && !el.disabled) el.click();
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if (!e.target || e.target.id !== 'chat-input' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;
      e.preventDefault();
      sendChat();
    });
    setInterval(function () { if (!document.hidden) checkUnread().catch(function (e) { logError('Chat: ungelesen', e); }); }, UNREAD_POLL_MS);
    document.addEventListener('change', function (e) {
      if (e.target.id === 'group-select') {
        if (e.target.value === '__new') { renderGroupSelect(); openGroupSheet('groups'); return; }
        var gid = e.target.value; softSwap(function () { setGroup(gid); }); return;
      }
      if (e.target.id === 'usage-switch') {
        var us = e.target;
        setUsage(us.checked ? 'on' : 'off')
          .catch(function (err) { logError('Nutzung ändern', err); toast(humanError(err), 'bad'); })
          .then(function () { us.checked = state.usage === 'on'; });
        return;
      }
      if (e.target.id === 'group-image') {
        var picked = e.target.files && e.target.files[0];
        e.target.value = '';
        setGroupImage(picked).catch(function (err) { logError('Gruppenbild speichern', err); toast(humanError(err), 'bad', 6000); });
        return;
      }
      if (e.target.getAttribute && e.target.getAttribute('data-push')) {
        var sw = e.target;
        var kind = sw.getAttribute('data-push');
        setPush(kind, sw.checked)
          .catch(function (err) { logError('Push ändern', err); toast(humanError(err), 'bad', 6000); })
          .then(function () { sw.checked = !!(state.push && state.push[kind]); });
        return;
      }
      if (e.target.hasAttribute && e.target.hasAttribute('data-push-hour')) {
        var hs = e.target;
        setReminderHour(Number(hs.value))
          .catch(function (err) { logError('Erinnerung ändern', err); toast(humanError(err), 'bad', 6000); })
          .then(function () { if (state.push) hs.value = String(state.push.hour); });
        return;
      }
      if (e.target.id === 'health-switch') { setHealth(e.target.checked ? 'on' : 'off'); return; }
      if (e.target.id === 'geo-share') {
        if (state.log && state.log.geo) state.log.geo.share = e.target.checked;
        if (state.log && $('log-more-sum')) $('log-more-sum').textContent = Views.moreLabel(state.log);
        return;
      }
      if (e.target.getAttribute && e.target.getAttribute('data-pref')) {
        var k = e.target.getAttribute('data-pref');
        state.prefs[k] = e.target.type === 'checkbox' ? e.target.getAttribute(e.target.checked ? 'data-on' : 'data-off') : e.target.value;
        savePrefs();
        toast('Gespeichert.', 'good');
        return;
      }
      if (e.target.id === 'counter-file') {
        var cf = e.target.files && e.target.files[0];
        e.target.value = '';
        if (cf && state.cs && state.cs.kind) addCounter(state.cs.kind, cf);
        return;
      }
      if (e.target.id === 'file-fallback') {
        var f = e.target.files && e.target.files[0];
        e.target.value = '';
        handleFile(f);
        return;
      }
      if (e.target.id === 'selfie-file') {
        var sf = e.target.files && e.target.files[0];
        e.target.value = '';
        handleSelfieFile(sf);
        return;
      }
      onLogField(e);
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.session && state.group && !state.log) refreshGroupData(true);
      if (!document.hidden) { trackOpen(); sendBadge({ opened: true }); }
    });
    if (!document.hidden) sendBadge({ opened: true });

    window.addEventListener('unhandledrejection', function (e) {
      logError('Unbehandelter Fehler', e.reason);
    });
  }

  if (window.RoundsStories) window.RoundsStories.setContext(function () {
    return { sb: sb, uid: state.uid, group: state.group, groups: state.groups, offline: state.offline, toast: toast };
  });

  init().catch(function (e) {
    logError('Start', e);
    bootMessage('Start fehlgeschlagen: ' + humanError(e));
  });
})();
