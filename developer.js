/* Über den Entwickler. Die Fotos liegen im privaten Supabase-Speicher "entwickler", nicht auf GitHub. */
(function () {
  'use strict';
  var TEXT = 'Ich bin Max, 19, junger Entwickler und angehender Medizinstudent. Ich wollte eine App für die Freude am Leben erstellen.';
  var INFO = {
    me: { title: 'Max', text: TEXT },
    brille: { title: 'Alimoré „Luca, Crystal Blue“', text: 'Sonnenbrille, 49,95 €', url: 'https://alimore.eu/products/luca-crystal-blue' },
    hoodie: { title: 'TwoJeys „Icon Hoodie Anthracite“', text: '100 % Baumwolle, 130 €', url: 'https://twojeys.com/products/icon-washed-anthracite-hoodie' }
  };
  var W = 768, H = 1024, TW = 192, TH = 256;
  var root = null, stop = null;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* Welches Teil liegt an diesem Punkt? Koordinaten 0 bis 1 im Foto. */
  function hit(x, y) {
    if (x > 0.32 && x < 0.68 && y > 0.27 && y < 0.36) return 'brille';
    if (x > 0.33 && x < 0.67 && y > 0.17 && y < 0.50) return 'me';
    if (x > 0.08 && x < 0.92 && y > 0.53) return 'hoodie';
    return null;
  }

  function close() {
    if (!root) return;
    if (stop) stop();
    root.remove();
    root = null; stop = null;
  }

  function open(sb, log) {
    close();
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    root = el('div', 'dev', document.body);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Über den Entwickler');
    var me = root;
    var arm = el('div', 'dev-arm', root);
    var word = el('div', 'dev-word', root, 'MAX');
    var stage = el('div', 'dev-stage', root);
    var canvas = el('canvas', '', stage);
    canvas.width = W; canvas.height = H;
    var x = el('button', 'dev-x', root, '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Schließen');
    x.addEventListener('click', close);
    var card = el('div', 'dev-card', root);
    var load = el('div', 'dev-load', root);
    for (var i = 0; i < 10; i++) el('i', '', load);
    show(null);

    function show(key) {
      var d = key ? INFO[key] : { title: 'Wisch über mich', text: 'Oder tippe auf Brille, Gesicht oder Hoodie.' };
      card.textContent = '';
      el('h2', '', card, d.title);
      el('p', '', card, d.text);
      if (d.url) {
        var a = el('a', '', card, 'Zum Shop');
        a.href = d.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      }
    }

    function tag(label, key, left, top) {
      var b = el('button', 'dev-tag', stage, label);
      b.type = 'button';
      b.style.cssText = 'position:absolute;left:' + left + '%;top:' + top + '%';
      b.addEventListener('click', function () { show(key); });
    }
    tag('Brille', 'brille', 16, 30);
    tag('Hoodie', 'hoodie', 66, 60);

    function photo(name) {
      return sb.storage.from('entwickler').download(name).then(function (r) {
        if (r.error) throw r.error;
        return new Promise(function (resolve, reject) {
          var img = new Image();
          var url = URL.createObjectURL(r.data);
          img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
          img.onerror = reject;
          img.src = url;
        });
      });
    }

    Promise.all([photo('max-verdeckt.webp'), photo('max-offen.webp')]).then(function (imgs) {
      if (root !== me) return;
      run(imgs[0], imgs[1]);
      load.classList.add('go');
      setTimeout(function () { load.remove(); }, 400);
    }).catch(function (e) {
      if (log) log('Entwickler-Fotos laden', e);
      if (root !== me) return;
      load.remove();
      card.textContent = '';
      el('h2', '', card, 'Fotos fehlen');
      el('p', '', card, 'Grund: ' + ((e && e.message) || 'nicht gefunden') + '. Lade max-verdeckt.webp und max-offen.webp in den Supabase-Speicher „entwickler“.');
    });

    function run(under, over) {
      var gl = canvas.getContext('webgl', { premultipliedAlpha: true });
      var trail = el('canvas'); trail.width = TW; trail.height = TH;
      var t = trail.getContext('2d');
      t.fillStyle = '#000'; t.fillRect(0, 0, TW, TH);
      var last = null, energy = 0, raf = 0, then = 0, down = null, textures = [];

      /* Ohne WebGL bleibt das verdeckte Foto stehen. */
      if (!gl) {
        var flat = canvas.getContext('2d');
        if (flat) flat.drawImage(under, 0, 0, W, H);
        if (log) log('Entwickler-Seite', new Error('WebGL nicht verfügbar'));
      } else {
        var program = gl.createProgram();
        [[gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }'],
         [gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 v; uniform sampler2D a, b, m; uniform float time;' +
          'float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); }' +
          'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }' +
          'void main(){ float raw = texture2D(m, v).r;' +
          'float tr = raw + (n(v * vec2(14., 18.) + time * .35) - .5) * .18 * step(.02, raw);' +
          'vec4 c = mix(texture2D(a, v), texture2D(b, v), smoothstep(.40, .47, tr));' +
          'float line = smoothstep(.37, .42, tr) * (1. - smoothstep(.44, .49, tr));' +
          'c.rgb = mix(c.rgb, vec3(.95, .74, .35) * c.a, line * .9); gl_FragColor = c; }']
        ].forEach(function (src) {
          var shader = gl.createShader(src[0]);
          gl.shaderSource(shader, src[1]); gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && log) log('Entwickler-Shader', new Error(gl.getShaderInfoLog(shader)));
          gl.attachShader(program, shader);
        });
        gl.linkProgram(program); gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var pos = gl.getAttribLocation(program, 'p');
        gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        [['a', under], ['b', over], ['m', trail]].forEach(function (item, i) {
          var tex = gl.createTexture();
          gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex);
          [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          var small = el('canvas'); small.width = W; small.height = H;
          if (i < 2) small.getContext('2d').drawImage(item[1], 0, 0, W, H);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i < 2 ? small : item[1]);
          gl.uniform1i(gl.getUniformLocation(program, item[0]), i);
          textures.push(tex);
        });
      }

      function draw() {
        if (!gl) return;
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, trail);
        gl.uniform1f(gl.getUniformLocation(program, 'time'), (then || 0) / 1000 % 100);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      function frame(now) {
        var dt = Math.min(64, now - (then || now));
        then = now;
        t.globalCompositeOperation = 'source-over';
        t.fillStyle = 'rgba(0,0,0,' + (1 - Math.pow(0.05, dt / 850)) + ')';
        t.fillRect(0, 0, TW, TH);
        energy *= Math.pow(0.05, dt / 900);
        if (energy <= 0.004) { energy = 0; t.fillStyle = '#000'; t.fillRect(0, 0, TW, TH); }
        draw();
        raf = energy > 0 ? requestAnimationFrame(frame) : 0;
        if (!raf) then = 0;
      }

      function blob(px, py) {
        var g = t.createRadialGradient(px, py, 0, px, py, 22);
        g.addColorStop(0, 'rgba(255,255,255,.9)');
        g.addColorStop(0.6, 'rgba(255,255,255,.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        t.globalCompositeOperation = 'lighter';
        t.fillStyle = g;
        t.fillRect(px - 22, py - 22, 44, 44);
      }

      function at(e) {
        var r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      }

      function paint(p) {
        if (reduced) return;
        var q = { x: p.x * TW, y: p.y * TH };
        var from = last && Math.hypot(q.x - last.x, q.y - last.y) < 70 ? last : q;
        var steps = Math.max(1, Math.ceil(Math.hypot(q.x - from.x, q.y - from.y) / 7));
        for (var i = 1; i <= steps; i++) blob(from.x + (q.x - from.x) * i / steps, from.y + (q.y - from.y) * i / steps);
        last = q; energy = 1;
        if (!raf) raf = requestAnimationFrame(frame);
      }

      function drift(e) {
        if (reduced) return;
        var dx = e ? (e.clientX / window.innerWidth) * 2 - 1 : 0;
        word.style.translate = (-dx * 14) + 'px 0';
        arm.style.translate = (-dx * 24) + 'px 0';
      }

      me.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; last = null; if (e.target === canvas) paint(at(e)); });
      me.addEventListener('pointermove', function (e) {
        drift(e);
        if (e.pointerType === 'mouse' || down) paint(at(e));
      });
      me.addEventListener('pointerup', function (e) {
        var tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10;
        down = null; last = null;
        if (e.pointerType !== 'mouse') drift(null);
        if (tap && e.target === canvas) {
          var p = at(e), key = hit(p.x, p.y);
          if (key) show(key);
        }
      });
      me.addEventListener('pointercancel', function () { down = null; last = null; drift(null); });
      stop = function () { if (raf) cancelAnimationFrame(raf); };
      draw();
    }
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.RoundsDev = { open: open, close: close, hit: hit };
})();
