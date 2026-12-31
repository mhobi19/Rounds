/* Rounds: nur Dateien der App zwischenspeichern, keine API- oder privaten Fotodaten. */
var VERSION = 'runde-v83';
var SCOPE = new URL(self.registration.scope).pathname;
var CACHE_NAME = VERSION + '@' + SCOPE;
var SHELL = [
  './', 'index.html', 'app.js', 'tutorial.js', 'fx.js', 'muutze.js', 'patchnotes.js', 'developer.js', 'drinks.js', 'logic.js', 'views.js', 'queue.js', 'dots.js', 'bg.js', 'push-key.js', 'supabase.js', 'leaflet.js',
  'stories-core.js', 'stories-ui.js', 'stories.css', 'extras.js', 'extras.css', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'og.jpg', 'datenschutz.html', 'impressum.html'
];
var LIBS = [
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.js',
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.css',
  'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE_NAME).then(function (c) {
    var optional = ['config.js'].concat(LIBS).map(function (u) {
      return fetch(u, { mode: u.indexOf('https:') === 0 ? 'no-cors' : 'same-origin', cache: 'reload' })
        .then(function (r) { if (r.ok || r.type === 'opaque') return c.put(u, r); })
        .catch(function () {});
    });
    return Promise.all([c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }))].concat(optional));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) {
      return k.endsWith('@' + SCOPE) && /^runde-v\d+@/.test(k) && k !== CACHE_NAME;
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// Gespeicherte App sofort liefern. Neues kommt über eine neue VERSION und gilt ab dem nächsten Öffnen.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var lib = LIBS.indexOf(url.href) !== -1;
  var local = url.origin === self.location.origin && url.pathname.indexOf(SCOPE) === 0;
  if (!lib && !local) return;
  var relative = local ? url.pathname.slice(SCOPE.length) : '';
  var shell = lib || relative === '' || relative === 'config.js' || SHELL.indexOf(relative) !== -1;
  if (!shell && req.mode !== 'navigate') return;
  e.respondWith(caches.open(CACHE_NAME).then(function (c) {
    function net() {
      return fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res.ok || res.type === 'opaque') c.put(req, res.clone()).catch(function () {});
        return res;
      });
    }
    if (shell) return c.match(req, { ignoreSearch: local }).then(function (hit) { return hit || net(); });
    return net().catch(function () {
      return c.match(req).then(function (hit) { return hit || c.match('index.html'); });
    });
  }));
});
// Zahl am App-Symbol: je Gruppe. Chat zählt bis der Chat geöffnet wird, Getränke (Schlüssel 'd:') bis die App geöffnet wird.
var BADGE_CACHE = 'runde-badge@' + SCOPE;
var BADGE_KEY = self.registration.scope + '__badge';
var badgeQueue = Promise.resolve();
function badgeUpdate(change) {
  badgeQueue = badgeQueue.then(function () {
    return caches.open(BADGE_CACHE).then(function (c) {
      return c.match(BADGE_KEY).then(function (hit) { return hit ? hit.json() : {}; }).then(function (counts) {
        change(counts);
        var total = Object.keys(counts).reduce(function (sum, gid) { return sum + counts[gid]; }, 0);
        return c.put(BADGE_KEY, new Response(JSON.stringify(counts))).then(function () {
          if (!self.navigator.setAppBadge) return;
          return total ? self.navigator.setAppBadge(total) : self.navigator.clearAppBadge();
        });
      });
    });
  }).catch(function (err) { console.error('Zahl am Symbol', err); });
  return badgeQueue;
}
self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type !== 'badge') return;
  e.waitUntil(badgeUpdate(function (counts) {
    Object.keys(counts).forEach(function (key) {
      var drink = key.indexOf('d:') === 0, gid = drink ? key.slice(2) : key;
      if (d.reset || (d.opened && drink) || gid === d.gid || (d.groups && d.groups.indexOf(gid) === -1)) delete counts[key];
    });
  }));
});
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data.json(); } catch (err) { console.error('Push lesen', err); }
  var jobs = [self.registration.showNotification(d.title || 'Rounds', { body: d.body || 'Neues in deiner Gruppe', tag: d.tag, icon: 'icon-192.png', badge: 'icon-192.png' })];
  var tag = String(d.tag || '');
  if (tag.indexOf('chat-') === 0) jobs.push(badgeUpdate(function (counts) { var gid = tag.slice(5); counts[gid] = (counts[gid] || 0) + 1; }));
  if (tag.indexOf('drink-') === 0) jobs.push(self.clients.matchAll({ type: 'window' }).then(function (list) {
    if (list.some(function (c) { return c.visibilityState === 'visible'; })) return;
    return badgeUpdate(function (counts) { var key = 'd:' + tag.slice(6); counts[key] = (counts[key] || 0) + 1; });
  }));
  e.waitUntil(Promise.all(jobs));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (list) {
    return list.length ? list[0].focus() : self.clients.openWindow(self.registration.scope);
  }));
});
