/* Rounds: nur Dateien der App zwischenspeichern, keine API- oder privaten Fotodaten. */
var VERSION = 'runde-v71';
var SCOPE = new URL(self.registration.scope).pathname;
var CACHE_NAME = VERSION + '@' + SCOPE;
var SHELL = [
  './', 'index.html', 'app.js', 'tutorial.js', 'developer.js', 'logic.js', 'views.js', 'queue.js', 'dots.js', 'bg.js', 'push-key.js',
  'stories-core.js', 'stories-ui.js', 'stories.css', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'og.jpg', 'datenschutz.html', 'impressum.html'
];
var LIBS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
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
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data.json(); } catch (err) { console.error('Push lesen', err); }
  e.waitUntil(self.registration.showNotification(d.title || 'Rounds', { body: d.body || 'Neues in deiner Gruppe', tag: d.tag, icon: 'icon-192.png', badge: 'icon-192.png' }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (list) {
    return list.length ? list[0].focus() : self.clients.openWindow(self.registration.scope);
  }));
});
