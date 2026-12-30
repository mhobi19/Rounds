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
  var root = null, stop = null, unbind = null, turnKeys = null, mzStop = null;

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
    stop = null;
    if (unbind) unbind();
    unbind = null;
    if (turnKeys) document.removeEventListener('keydown', turnKeys);
    turnKeys = null;
    if (mzStop) mzStop();
    mzStop = null;
    root.remove();
    root = null;
  }

  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }

  /* Höhenlinien aus Rauschen (Marching Squares), zur Mitte hin ausgeblendet. */
  function contours() {
    var COLS = 72, ROWS = 72, STEP = 1000 / COLS;
    function rnd(x, y) { var v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
    function noise(x, y) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var a = rnd(ix, iy) + (rnd(ix + 1, iy) - rnd(ix, iy)) * fx;
      var b = rnd(ix, iy + 1) + (rnd(ix + 1, iy + 1) - rnd(ix, iy + 1)) * fx;
      return a + (b - a) * fy;
    }
    var v = [], d = '', x, y;
    for (y = 0; y <= ROWS; y++) {
      v.push([]);
      for (x = 0; x <= COLS; x++) v[y].push(noise(x / 16, y / 16) * 0.75 + noise(x / 6 + 9, y / 6 + 4) * 0.25);
    }
    function cut(a, b, level) { return (level - a) / (b - a); }
    for (var level = 0.2; level < 0.82; level += 0.06) {
      for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
        var a = v[y][x], b = v[y][x + 1], c = v[y + 1][x + 1], e = v[y + 1][x], p = [];
        if ((a < level) !== (b < level)) p.push([x + cut(a, b, level), y]);
        if ((b < level) !== (c < level)) p.push([x + 1, y + cut(b, c, level)]);
        if ((e < level) !== (c < level)) p.push([x + cut(e, c, level), y + 1]);
        if ((a < level) !== (e < level)) p.push([x, y + cut(a, e, level)]);
        for (var i = 0; i + 1 < p.length; i += 2) {
          d += 'M' + (p[i][0] * STEP).toFixed(1) + ' ' + (p[i][1] * STEP).toFixed(1) + 'L' + (p[i + 1][0] * STEP).toFixed(1) + ' ' + (p[i + 1][1] * STEP).toFixed(1);
        }
      }
    }
    return d;
  }

  var LETTERS = 'M0 300V0H95L180 140L265 0H360V300H270V140L205 245H155L90 140V300Z' +
    'M370 300L480 0H570L680 300H585L565 240H485L465 300ZM525 110L503 185H547Z' +
    'M690 0H800L845 85L890 0H1000L905 150L1000 300H890L845 215L800 300H690L785 150Z';

  function wordmark(parent, cls) {
    var s = svg('svg', { 'class': cls, viewBox: '0 0 1000 300', 'aria-hidden': 'true' }, parent);
    svg('path', { d: LETTERS, 'fill-rule': 'evenodd' }, s);
    return s;
  }

  /* Pixelschrift für den Ladebildschirm. */
  function pixels(parent) {
    var s = svg('svg', { 'class': 'dev-pix', viewBox: '0 0 17 5', 'aria-hidden': 'true' }, parent);
    [['10001', '11011', '10101', '10001', '10001'], ['01110', '10001', '11111', '10001', '10001'], ['10001', '01010', '00100', '01010', '10001']].forEach(function (rows, n) {
      var g = svg('g', { style: 'animation-delay:' + (n * 90) + 'ms' }, s);
      rows.forEach(function (row, y) {
        for (var x = 0; x < 5; x++) if (row[x] === '1') svg('rect', { x: n * 6 + x, y: y, width: 0.92, height: 0.92 }, g);
      });
    });
  }

  function open(sb, log) {
    close();
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    root = el('div', 'dev', document.body);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Über den Entwickler');
    var me = root;
    mzStop = window.RoundsMuutze ? window.RoundsMuutze.peekLoop(root) : null;

    el('div', 'dev-steps', root);
    var topo = svg('svg', { 'class': 'dev-topo', viewBox: '0 0 1000 1000', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }, root);
    svg('path', { d: contours() }, topo);
    var armTop = el('div', 'dev-arm top', root);
    var armLow = el('div', 'dev-arm low', root);
    var word = el('div', 'dev-word', root);
    wordmark(word, 'dev-solid');
    el('i', 'dev-glass g1', word);
    el('i', 'dev-glass g2', word);
    var stage = el('div', 'dev-stage', root);
    var canvas = el('canvas', '', stage);
    canvas.width = W; canvas.height = H;
    var lines = svg('svg', { 'class': 'dev-lines', 'aria-hidden': 'true' }, root);

    /* Teile: Ankerpunkt im Foto (0 bis 1) und Karte, die davon ausgeht. */
    var parts = [
      { key: 'brille', ax: 0.41, ay: 0.29, label: 'Brille', brand: 'Alimoré', name: 'Luca, Crystal Blue', price: '49,95 €' },
      { key: 'hoodie', ax: 0.66, ay: 0.66, label: 'Hoodie', brand: 'TwoJeys', name: 'Icon Hoodie Anthracite', price: '130 €' }
    ];
    parts.forEach(function (p) {
      p.card = el('a', 'dev-item', root);
      p.card.href = INFO[p.key].url; p.card.target = '_blank'; p.card.rel = 'noopener noreferrer';
      el('small', '', p.card, p.label);
      el('b', '', p.card, p.brand);
      el('span', '', p.card, p.name);
      var foot = el('em', '', p.card, p.price);
      el('u', '', foot, 'Zum Shop');
      p.path = svg('path', {}, lines);
      p.dot = svg('circle', { r: 5 }, lines);
    });

    var bio = el('div', 'dev-bio', root);
    el('h2', '', bio, 'Ich bin Max.');
    el('p', '', bio, TEXT.replace('Ich bin Max, ', ''));
    var hint = el('div', 'dev-hint', root, 'Wisch über mich');
    var x = el('button', 'dev-x', root, '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Schließen');
    x.addEventListener('click', close);
    /* Drehansicht: 36 Winkel in einer Datei (6 x 6), wird erst beim ersten Tippen geladen. */
    var turn = el('canvas', 'dev-turn', root);
    turn.width = 540; turn.height = 750;
    turn.setAttribute('role', 'img');
    turn.setAttribute('aria-label', 'Max von allen Seiten, mit den Pfeiltasten drehen');
    var turnBtn = el('button', 'dev-turnbtn', root, 'Drehen');
    turnBtn.type = 'button';
    turnBtn.setAttribute('aria-pressed', 'false');
    var sheet = null, loading = false, turning = false, angle = 0, grab = null, spin = 0;

    function drawTurn() {
      var n = ((Math.round(angle) % 36) + 36) % 36;
      var g = turn.getContext('2d');
      g.clearRect(0, 0, 540, 750);
      if (sheet) g.drawImage(sheet, (n % 6) * 540, Math.floor(n / 6) * 750, 540, 750, 0, 0, 540, 750);
    }
    function stopSpin() { if (spin) cancelAnimationFrame(spin); spin = 0; }
    function autoSpin() {
      if (reduced) return;
      var from = 0;
      spin = requestAnimationFrame(function step(now) {
        from = from || now;
        var k = Math.min(1, (now - from) / 2200);
        angle = 36 * (1 - Math.pow(1 - k, 3));
        drawTurn();
        spin = k < 1 && root === me && turning ? requestAnimationFrame(step) : 0;
      });
    }
    function setTurning(on) {
      turning = on;
      me.classList.toggle('turning', on);
      turnBtn.textContent = on ? 'Zurück' : 'Drehen';
      turnBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      hint.textContent = on ? 'Zieh zum Drehen' : 'Wisch über mich';
      stopSpin();
      angle = 0;
      if (on) { drawTurn(); autoSpin(); }
    }
    turnBtn.addEventListener('click', function () {
      if (turning) return setTurning(false);
      if (sheet) return setTurning(true);
      if (loading) return;
      loading = true;
      turnBtn.textContent = 'Lädt';
      photo('dreh.webp').then(function (img) {
        loading = false;
        if (root !== me) return;
        sheet = img;
        setTurning(true);
      }).catch(function (e) {
        loading = false;
        if (log) log('Drehansicht laden', e);
        if (root !== me) return;
        turnBtn.textContent = 'Drehen';
        hint.textContent = 'dreh.webp fehlt: ' + ((e && e.message) || 'nicht gefunden');
      });
    });
    me.addEventListener('pointerdown', function (e) {
      if (!turning || e.target.closest('button, a')) return;
      stopSpin();
      grab = { x: e.clientX, angle: angle };
    });
    me.addEventListener('pointermove', function (e) {
      if (!turning || !grab) return;
      angle = grab.angle - (e.clientX - grab.x) / Math.max(200, turn.clientWidth) * 40;
      drawTurn();
    });
    ['pointerup', 'pointercancel'].forEach(function (name) { me.addEventListener(name, function () { grab = null; }); });
    turnKeys = function (e) {
      if (!turning || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      stopSpin();
      angle += e.key === 'ArrowLeft' ? -1 : 1;
      drawTurn();
    };
    document.addEventListener('keydown', turnKeys);

    var load = el('div', 'dev-load', root);
    for (var i = 0; i < 10; i++) el('i', '', load);
    pixels(load);

    function box(e, left, top, width, height) {
      e.style.left = Math.round(left) + 'px'; e.style.top = Math.round(top) + 'px';
      if (width) e.style.width = Math.round(width) + 'px';
      if (height) e.style.height = Math.round(height) + 'px';
    }

    function layout() {
      var vw = me.clientWidth, vh = me.clientHeight;
      var portrait = vw < vh * 0.95;
      me.classList.toggle('wide', !portrait);
      var safeTop = parseFloat(getComputedStyle(x).top) - 10;
      var safeLow = parseFloat(getComputedStyle(me).paddingBottom) || 0;
      var fw, fh, fx, fy, ww, wy, cw, bw;
      if (portrait) {
        ww = vw - 20; wy = safeTop + 66;
        fy = wy - 12;
        fw = Math.min(vw * 1.12, (vh - fy) * 0.75); fh = fw / 0.75; fx = (vw - fw) / 2;
        cw = (vw - 34) / 2; bw = vw - 32;
      } else {
        fh = vh * 0.98; fw = fh * 0.75; fx = (vw - fw) / 2; fy = vh - fh;
        ww = Math.min(vw * 0.82, vh * 1.8); wy = vh * 0.14;
        cw = Math.max(170, Math.min(250, fx - 24));
        bw = Math.max(240, Math.min(360, fx + fw * 0.16));
      }
      box(stage, fx, fy, fw, fh);
      box(turn, (vw - fh * 0.72) / 2, fy, fh * 0.72, fh);
      box(word, (vw - ww) / 2, wy, ww, ww * 0.3);
      bio.style.width = bw + 'px';
      parts.forEach(function (p) { p.card.style.width = cw + 'px'; });
      var bioTop = vh - bio.offsetHeight - safeLow - (portrait ? 14 : 24);
      box(bio, portrait ? 16 : 32, bioTop);
      var rowH = Math.max(parts[0].card.offsetHeight, parts[1].card.offsetHeight);
      lines.setAttribute('viewBox', '0 0 ' + vw + ' ' + vh);
      parts.forEach(function (p, n) {
        var ax = fx + fw * p.ax, ay = fy + fh * p.ay, left, top, d;
        if (portrait) {
          left = n ? vw - cw - 12 : 12; top = bioTop - rowH - 12;
          ay = Math.min(ay, top - 18);
          var turn = n ? Math.max(ax + 20, left + cw * 0.6) : 28;
          d = 'M' + ax + ' ' + ay + 'H' + turn + 'V' + top;
        } else {
          left = n ? Math.min(vw - cw - 24, fx + fw * 0.88) : Math.max(24, fx + fw * 0.12 - cw);
          top = n ? fy + fh * 0.6 : Math.max(safeTop + 64, fy + fh * 0.2);
          var edge = n ? left : left + cw, mid = top + p.card.offsetHeight / 2;
          d = 'M' + ax + ' ' + ay + 'L' + ((ax + edge) / 2) + ' ' + mid + 'H' + edge;
        }
        box(p.card, left, top);
        p.card.style.height = portrait ? rowH + 'px' : '';
        p.path.setAttribute('d', d);
        p.dot.setAttribute('cx', ax); p.dot.setAttribute('cy', ay);
      });
    }
    layout();
    window.addEventListener('resize', layout);
    unbind = function () { window.removeEventListener('resize', layout); };

    function drift(e) {
      if (reduced) return;
      var dx = e ? (e.clientX / window.innerWidth) * 2 - 1 : 0;
      var dy = e ? (e.clientY / window.innerHeight) * 2 - 1 : 0;
      [[topo, 8], [armTop, 26], [armLow, 26], [word, 14]].forEach(function (l) {
        l[0].style.translate = (-dx * l[1]) + 'px ' + (-dy * l[1] * 0.7) + 'px';
      });
    }

    /* Schriftzug kommt in sechs verschobenen Streifen herein. */
    function glitch() {
      if (reduced || !word.animate) return;
      var solid = word.firstChild;
      solid.animate([{ opacity: 0 }, { opacity: 0, offset: 0.99 }, { opacity: 1 }], { duration: 520 });
      [-110, 80, -60, 130, -90, 50].forEach(function (shift, n) {
        var slice = wordmark(word, 'dev-slice');
        slice.style.clipPath = 'inset(' + (n * 100 / 6) + '% 0 ' + (100 - (n + 1) * 100 / 6) + '% 0)';
        slice.animate([{ translate: shift + 'px 0', opacity: 0 }, { translate: (-shift / 4) + 'px 0', opacity: 1, offset: 0.6 }, { translate: '0 0', opacity: 1 }],
          { duration: 440, delay: 60, easing: 'steps(5)', fill: 'both' });
        setTimeout(function () { slice.remove(); }, 540);
      });
    }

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
      me.classList.add('ready');
      layout();
      glitch();
      setTimeout(function () { load.remove(); }, 500);
    }).catch(function (e) {
      if (log) log('Entwickler-Fotos laden', e);
      if (root !== me) return;
      load.remove();
      me.classList.add('ready');
      hint.textContent = '';
      bio.textContent = '';
      el('h2', '', bio, 'Fotos fehlen');
      el('p', '', bio, 'Grund: ' + ((e && e.message) || 'nicht gefunden') + '. Lade max-verdeckt.webp und max-offen.webp in den Supabase-Speicher „entwickler“.');
      layout();
    });

    function run(under, over) {
      var touched = false;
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
          'vec2 dx = vec2(.009, 0.), dy = vec2(0., .007);' +
          'float edge = smoothstep(.012, .09, length(vec2(texture2D(m, v + dx).r - texture2D(m, v - dx).r, texture2D(m, v + dy).r - texture2D(m, v - dy).r)));' +
          'float glow = edge * (1. - smoothstep(0., .22, abs(tr - .43)));' +
          'float line = edge * smoothstep(.39, .43, tr) * (1. - smoothstep(.43, .47, tr));' +
          'c.rgb = mix(c.rgb, vec3(.86, .16, .26) * c.a, glow * .85);' +
          'c.rgb = mix(c.rgb, vec3(1., .88, .72) * c.a, line);' +
          'c.rgb += vec3(.86, .16, .26) * glow * glow * .3 * c.a; gl_FragColor = c; }']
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
        if (reduced || me.classList.contains('turning')) return;
        var q = { x: p.x * TW, y: p.y * TH };
        var from = last && Math.hypot(q.x - last.x, q.y - last.y) < 70 ? last : q;
        var steps = Math.max(1, Math.ceil(Math.hypot(q.x - from.x, q.y - from.y) / 7));
        for (var i = 1; i <= steps; i++) blob(from.x + (q.x - from.x) * i / steps, from.y + (q.y - from.y) * i / steps);
        last = q; energy = 1;
        if (!raf) raf = requestAnimationFrame(frame);
      }

      me.addEventListener('pointerdown', function (e) { touched = true; down = true; last = null; if (e.target === canvas) paint(at(e)); });
      me.addEventListener('pointermove', function (e) {
        drift(e);
        if (e.pointerType === 'mouse') touched = true;
        if (e.pointerType === 'mouse' || down) paint(at(e));
      });
      ['pointerup', 'pointercancel'].forEach(function (name) {
        me.addEventListener(name, function (e) { down = false; last = null; if (e.pointerType !== 'mouse') drift(null); });
      });
      /* Einmal selbst über das Gesicht wischen, damit man den Effekt am Handy entdeckt. */
      var demo = setTimeout(function () {
        var begin = 0;
        (function sweep(now) {
          if (root !== me || touched) return;
          begin = begin || now || 0;
          var k = now ? (now - begin) / 900 : 0;
          if (k < 1) {
            if (now) paint({ x: .34 + .32 * k, y: .24 + .12 * k + .05 * Math.sin(k * 9) });
            requestAnimationFrame(sweep);
          }
        })();
      }, 1500);
      stop = function () { clearTimeout(demo); if (raf) cancelAnimationFrame(raf); };
      draw();
    }
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.RoundsDev = { open: open, close: close, hit: hit };
})();
