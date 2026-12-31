/* Rounds: Einführung. Speichert nichts auf dem Server, das Übungsgetränk ist nur Anzeige. */
(function (root) {
  var KEY = 'rounds_tutorial_done_';

  /* target: erklärtes Element, tab: Reiter davor öffnen, tap: nur Antippen des Ziels geht weiter */
  var STEPS = [
    { title: 'Willkommen bei Rounds', text: 'Kurze Runde durch die App. Sie dauert etwa eine Minute.' },
    { target: '.tabs .plus', tab: 'rank', tap: true, title: 'Getränk loggen', text: 'Tippe auf das Plus.' },
    { practice: true, title: 'Übungsgetränk', text: 'Wähle ein Getränk und speichere. Das ist nur zur Übung und zählt nicht.' },
    { title: 'So läuft es in echt', text: 'Such dein Getränk oder wähle eine Art, dann die Menge. Mit Foto kannst du speichern. Den Song wählst du direkt beim Foto, der Standort steht unter Mehr. Unter dem Plus gibt es auch die Zähler.' },
    { target: '.tabs [data-tab="rank"]', tab: 'rank', title: 'Rangliste', text: 'Punkte deiner Gruppe. Über der Liste wählst du den Zeitraum. Tippe auf einen Namen, um seine Getränke zu sehen.' },
    { target: '.shopc', tab: 'rank', title: 'Shop', text: 'Für Punkte und gewonnene Abende bekommst du Credits. Damit kaufst du Booster, Boxen und Ränge, die an deinem Namen stehen.' },
    { target: '.tabs [data-tab="feed"]', tab: 'feed', title: 'Verlauf', text: 'Alle Getränke mit Foto. Hier findest du auch die Galerie und die Night Memories.' },
    { target: '.tabs [data-tab="map"]', tab: 'map', title: 'Karte', text: 'Zeigt, wo getrunken wurde, sofern der Standort geteilt ist.' },
    { target: '.chat-btn', title: 'Chat', text: 'Nachrichten an deine Gruppe.' },
    { target: '.tabs [data-tab="group"]', tab: 'group', title: 'Gruppe', text: 'Einladungscode, Mitglieder, Limits und dein Profil. Dort liegen auch Mein Weg und das Glücksrad. Weitere Gruppen findest du oben beim Gruppennamen.' },
    { target: '[data-kind="help"]', tab: 'group', title: 'Nochmal ansehen', text: 'Unter Erklärungen kannst du diese Einführung jederzeit neu starten.' }
  ];

  function isDone(uid) {
    try { return localStorage.getItem(KEY + uid) === '1'; }
    catch (e) { console.warn('Einführung lesen', e); return true; }
  }
  function markDone(uid) {
    try { localStorage.setItem(KEY + uid, '1'); }
    catch (e) { console.warn('Einführung speichern', e); }
  }

  var el = null, index = 0, user = null, timer = null, mz = null;

  function $(sel) { return el.querySelector(sel); }
  function visible(node) { return !!node && !node.hidden && node.getBoundingClientRect().width > 0; }

  function build() {
    el = document.createElement('div');
    el.className = 'tut';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'tut-title');
    el.innerHTML = '<div class="tut-hole" hidden></div><button type="button" class="tut-tap" aria-label="Hier tippen" hidden></button>' +
      '<div class="tut-card"><div class="tut-mz" aria-hidden="true"></div><div class="prog" role="progressbar" aria-label="Fortschritt" aria-valuemin="0" aria-valuemax="100"><i></i></div><small class="tut-count"></small><h2 id="tut-title"></h2><p class="tut-text"></p>' +
      '<div class="tut-practice" hidden><div class="tut-drinks">' +
        '<button type="button" data-drink="Bier" aria-pressed="false">Bier</button>' +
        '<button type="button" data-drink="Wein" aria-pressed="false">Wein</button>' +
        '<button type="button" data-drink="Cocktail" aria-pressed="false">Cocktail</button>' +
      '</div></div>' +
      '<div class="tut-row"><button type="button" class="tut-skip">Überspringen</button><button type="button" class="btn primary tut-next">Weiter</button></div></div>';
    ['click', 'pointerdown', 'pointerover', 'pointerout', 'touchstart', 'touchmove', 'touchend'].forEach(function (type) {
      el.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: true });
    });
    $('.tut-skip').addEventListener('click', stop.bind(null, true));
    $('.tut-next').addEventListener('click', next);
    $('.tut-tap').addEventListener('click', next);
    Array.prototype.forEach.call(el.querySelectorAll('[data-drink]'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(el.querySelectorAll('[data-drink]'), function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        $('.tut-next').disabled = false;
      });
    });
    document.body.appendChild(el);
    if (root.RoundsMuutze) {
      mz = root.RoundsMuutze.mount($('.tut-mz'), { mode: 'wave', loop: true });
      try { localStorage.setItem('rounds_mz_met', '1'); } catch (e) { console.warn('Muutze merken', e); }
    }
  }

  function place() {
    if (!el) return;
    var step = STEPS[index];
    var hole = $('.tut-hole'), tap = $('.tut-tap'), card = $('.tut-card');
    var node = step.target ? document.querySelector(step.target) : null;
    if (!visible(node)) {
      hole.hidden = true; tap.hidden = true;
      el.classList.add('plain');
      card.className = 'tut-card mid';
      if (step.tap) { $('.tut-next').hidden = false; }
      return;
    }
    el.classList.remove('plain');
    node.scrollIntoView({ block: 'nearest' });
    var r = node.getBoundingClientRect();
    [hole, step.tap ? tap : null].forEach(function (x) {
      if (!x) return;
      x.style.left = (r.left - 4) + 'px'; x.style.top = (r.top - 4) + 'px';
      x.style.width = (r.width + 8) + 'px'; x.style.height = (r.height + 8) + 'px';
      x.hidden = false;
    });
    if (!step.tap) tap.hidden = true;
    card.className = 'tut-card ' + (r.top + r.height / 2 > window.innerHeight / 2 ? 'high' : 'low');
  }

  function show() {
    var step = STEPS[index];
    if (step.tab) {
      var tabButton = document.querySelector('.tabs [data-tab="' + step.tab + '"]');
      if (tabButton && !tabButton.classList.contains('on')) tabButton.click();
    }
    var target = step.target ? document.querySelector(step.target) : null;
    if (step.target && !step.tap && !visible(target)) { next(); return; }
    if (mz) mz.play(index === 0 || index === STEPS.length - 1 ? 'wave' : 'idle', true);
    var left = STEPS.length - 1 - index;
    $('.tut-count').textContent = left === 0 ? 'Letzter Schritt' : (left <= 2 ? 'Noch ' + left : (index + 1) + ' von ' + STEPS.length);
    var pct = Math.round((index + 2) / (STEPS.length + 1) * 100);
    $('.tut-card .prog i').style.width = pct + '%';
    $('.tut-card .prog').setAttribute('aria-valuenow', String(pct));
    $('h2').textContent = step.title;
    $('.tut-text').textContent = step.text;
    $('.tut-practice').hidden = !step.practice;
    var button = $('.tut-next');
    button.hidden = !!step.tap;
    button.disabled = !!step.practice;
    button.textContent = step.practice ? 'Übung speichern' : (index === STEPS.length - 1 ? 'Fertig' : 'Weiter');
    place();
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!el) return;
      place();
      (step.tap && !$('.tut-tap').hidden ? $('.tut-tap') : $('.tut-skip')).focus({ preventScroll: true });
    }, 350);
  }

  function next() {
    if (!el) return;
    if (index >= STEPS.length - 1) { stop(true); return; }
    index++;
    show();
  }

  function start(uid) {
    if (el) return;
    user = uid; index = 0;
    var app = document.getElementById('screen-app');
    if (!app || app.hidden) return;
    build();
    app.inert = true;
    window.addEventListener('resize', place);
    show();
  }

  function stop(done) {
    if (!el) return;
    clearTimeout(timer);
    window.removeEventListener('resize', place);
    if (mz) { mz.destroy(); mz = null; }
    el.remove(); el = null;
    var app = document.getElementById('screen-app');
    if (app) app.inert = false;
    if (done === true) {
      markDone(user);
      var home = document.querySelector('.tabs [data-tab="rank"]');
      if (home) home.click();
    }
  }

  function maybeStart(uid) {
    if (!uid || el || isDone(uid)) return;
    var busy = ['consent', 'sheet', 'wrapped', 'camera', 'lightbox'].some(function (id) {
      var n = document.getElementById(id);
      return n && !n.hidden;
    });
    if (!busy) start(uid);
  }

  root.RoundsTutorial = { STEPS: STEPS, start: start, stop: stop, maybeStart: maybeStart, isDone: isDone };
  if (typeof module === 'object' && module.exports) module.exports = root.RoundsTutorial;
})(typeof window !== 'undefined' ? window : globalThis);
