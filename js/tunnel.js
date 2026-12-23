/* tunnel.js — TRAIN LAB P3 · the tunnel mouth.
 * The between-stations transition, drawn straight into the window landscape (never a pasted
 * rectangle): a stone-and-brick portal slides in from the right, a dark interior whose brick
 * wall streams at the near-layer speed, overhead lamps on a slow clock (one lamp a second at
 * most, long soft cosine glows), and an exit portal that frames the incoming station while
 * it brightens from the darkness — never faster than 500 ms.
 *
 * Everything is natural greyscale; the hero's single JP.dither pass prints it.
 * Reduced motion: no tunnel imagery at all, only a plain 400 ms fade.
 * Classic deferred script; hero.js supplies the stop positions via configure(). */
(function () {
  'use strict';

  var JP = window.JP;
  if (!JP || !JP.dither) return;

  var ENTER0 = 0.26, ENTER1 = 0.44;   // portal sweeps the glass over this slice of a segment
  var EXIT0 = 0.56, EXIT1 = 0.74;     // exit portal sweeps over this slice
  var FACE_W = 0.40;                  // portal face width, fraction of the glass width
  var FADE_MS = 400;                  // reduced motion: the plain fade
  var LAMP_PERIOD = 1400;            // ms between overhead lamps: 0.7 lamps/s (limit is 2/s)
  var LAMP_MARGIN = 0.30;              // lamps enter this far outside the glass (× glass width)
  var NEAR = 7.2;                     // near-layer speed, identical to hero.js poles (× backing width per unit progress)

  var stops = null;
  var faceCache = {};
  var tileCache = {};
  var light = 1, lastReduced = false, fadeAt = -1;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smoothstep(a, b, x) {
    if (b === a) return x < a ? 0 : 1;
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function gray(v) { var x = Math.round(clamp(v, 0, 255)); return 'rgb(' + x + ',' + x + ',' + x + ')'; }
  function hash1(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function stipple(g, x, y, w, h, n, lum, alpha, seed, size) {
    g.fillStyle = gray(lum);
    g.globalAlpha = alpha;
    for (var i = 0; i < n; i++) {
      g.fillRect(x + hash1(seed + i * 1.31) * w, y + hash1(seed + i * 2.93 + 7.1) * h, size || 1, size || 1);
    }
    g.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- phases */
  function segment(s) {
    if (!stops) return null;
    for (var i = 0; i < stops.length - 1; i++) {
      if (s >= stops[i] && s < stops[i + 1]) return { i: i, a: stops[i], b: stops[i + 1] };
    }
    return null;
  }

  function phaseAt(s) {
    var seg = segment(s);
    if (!seg) return { name: 'none', t: 0, u: 0, seg: null };
    var u = (s - seg.a) / (seg.b - seg.a);
    if (u < ENTER0 || u >= EXIT1) return { name: 'none', t: 0, u: u, seg: seg };
    if (u < ENTER1) return { name: 'enter', t: (u - ENTER0) / (ENTER1 - ENTER0), u: u, seg: seg };
    if (u < EXIT0) return { name: 'inside', t: 0, u: u, seg: seg };
    return { name: 'exit', t: (u - EXIT0) / (EXIT1 - EXIT0), u: u, seg: seg };
  }

  /* ---------------------------------------------------------------- portal face (pre-rendered) */
  function archPath(g, cx, springY, ri, bottom) {
    g.beginPath();
    g.moveTo(cx - ri, bottom);
    g.lineTo(cx - ri, springY);
    g.arc(cx, springY, ri, Math.PI, 0, false);
    g.lineTo(cx + ri, bottom);
    g.closePath();
  }

  function wedge(g, cx, cy, ri, ro, a0, a1, lum) {
    var n = 5, k, a;
    g.fillStyle = gray(lum);
    g.beginPath();
    g.moveTo(cx + ri * Math.cos(a0), cy + ri * Math.sin(a0));
    for (k = 1; k <= n; k++) { a = a0 + (a1 - a0) * k / n; g.lineTo(cx + ri * Math.cos(a), cy + ri * Math.sin(a)); }
    g.lineTo(cx + ro * Math.cos(a1), cy + ro * Math.sin(a1));
    for (k = n - 1; k >= 0; k--) { a = a0 + (a1 - a0) * k / n; g.lineTo(cx + ro * Math.cos(a), cy + ro * Math.sin(a)); }
    g.closePath();
    g.fill();
  }

  function buildFace(fw, fh, kind) {
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(fw));
    c.height = Math.max(2, Math.ceil(fh));
    var g = c.getContext('2d');
    function L(v) { return gray(v); }
    // Ink steps of the print are roughly 40 / 106 / 185 / 233. The lit face is laid in bricks
    // on the middle step with joints a step lighter; the ring, keystone and coping sit on the
    // lightest steps; the bore is the darkest step with joints one step up. Joints are 2 px
    // so the 4 px Bayer lattice cannot dissolve them.
    var cx = fw * 0.5, ri = fw * 0.19, ro = ri + fw * 0.095, springY = fh * 0.58;
    var quoinW = fw * 0.085;
    var r, x, i;
    var lit = kind !== 'exit';

    // mortar bed: the lit face shows light joints; the backlit face is near-black throughout
    g.fillStyle = L(lit ? 162 : 40);
    g.fillRect(0, 0, fw, fh);

    // brick courses, running bond; per-brick tone, lit top edge, stipple grain
    var bh = fh * 0.048, bw = fw * 0.085;
    for (r = 0; r * bh < fh; r++) {
      var y = r * bh, shift = (r % 2) * bw * 0.5;
      for (x = -shift; x < fw; x += bw) {
        var lum = (lit ? 86 : 7) + hash1(r * 17.3 + Math.round((x + shift) / bw) * 0.71) * (lit ? 7 : 4);
        g.fillStyle = L(lum);
        g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        g.fillStyle = lit ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.3)';
        g.fillRect(x + 1, y + 1, bw - 2, 1);
        stipple(g, x + 2, y + 2, bw - 4, bh - 4, 3, lum + 40, 0.5, r * 31 + x * 0.13, 1);
        stipple(g, x + 2, y + 2, bw - 4, bh - 4, 2, lum - 40, 0.45, r * 19 + x * 0.29 + 5, 1);
      }
    }

    // stone quoins down both edges, with dark joints and stippled grain
    var qh = fh * 0.085;
    for (r = 0; r * qh < fh; r++) {
      for (i = 0; i < 2; i++) {
        var qx = i ? fw - quoinW : 0;
        var ql = (lit ? 190 : 92) + hash1(r * 7.1 + i * 3.3) * (lit ? 16 : 12);
        g.fillStyle = L(50);
        g.fillRect(qx, r * qh, quoinW, qh);
        g.fillStyle = L(ql);
        g.fillRect(qx + 1, r * qh + 1, quoinW - 2, qh - 2);
        g.fillStyle = lit ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.25)';
        g.fillRect(qx + 1, r * qh + 1, quoinW - 2, 1);
        stipple(g, qx + 2, r * qh + 3, quoinW - 4, qh - 5, 7, ql - 60, 0.55, r * 11 + i * 5.7, 1);
        stipple(g, qx + 2, r * qh + 3, quoinW - 4, qh - 5, 4, ql + 40, 0.5, r * 13 + i * 2.9, 1);
      }
    }

    // impost bands at the spring line, from each quoin to the arch
    var impH = fh * 0.03;
    g.fillStyle = L(lit ? 178 : 104);
    g.fillRect(quoinW - 1, springY - impH * 0.5, cx - ri - quoinW + 2, impH);
    g.fillRect(cx + ri - 1, springY - impH * 0.5, fw - quoinW - cx - ri + 2, impH);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(quoinW - 1, springY + impH * 0.5 - 1, cx - ri - quoinW + 2, 1.5);
    g.fillRect(cx + ri - 1, springY + impH * 0.5 - 1, fw - quoinW - cx - ri + 2, 1.5);
    stipple(g, quoinW, springY - impH * 0.5, fw - 2 * quoinW, impH, 12, 118, 0.4, 3.3, 1);

    // voussoirs around the arch: pale stone wedges with a dark joint between every one
    var n = 15, step = Math.PI / n;
    for (i = 0; i < n; i++) {
      var a0 = Math.PI - i * step, a1 = a0 - step;
      wedge(g, cx, springY, ri, ro, a0, a1, lit ? (i % 2 ? 214 : 240) : (i % 2 ? 88 : 106));
      g.strokeStyle = lit ? 'rgba(20,20,20,0.8)' : 'rgba(20,20,20,0.6)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(cx + ri * Math.cos(a1), springY + ri * Math.sin(a1));
      g.lineTo(cx + ro * Math.cos(a1), springY + ro * Math.sin(a1));
      g.stroke();
    }
    // stone grain across the ring so every wedge reads as cut stone, not a flat blob
    stipple(g, cx - ro, springY - ro, ro * 2, ro, Math.round(fw / 2.5), lit ? 120 : 60, 0.6, 1.7, 1);
    stipple(g, cx - ro, springY - ro, ro * 2, ro, Math.round(fw / 4), lit ? 170 : 140, 0.55, 9.1, 1);
    // ring edges: dark outside, a lit inner lip catching the daylight
    g.strokeStyle = 'rgba(20,20,20,0.85)';
    g.lineWidth = 1.6;
    archPath(g, cx, springY, ro + 0.6, fh);
    g.stroke();
    g.strokeStyle = lit ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.25)';
    g.lineWidth = 1;
    archPath(g, cx, springY, ri - 0.5, fh);
    g.stroke();

    // the opening: darkness with a few receding courses when entering, a hole when leaving
    if (kind === 'enter') {
      var dark = g.createLinearGradient(0, springY - ri, 0, fh);
      dark.addColorStop(0, gray(5));
      dark.addColorStop(1, gray(22));
      g.fillStyle = dark;
      archPath(g, cx, springY, ri, fh);
      g.fill();
    }

    // keystone: a pale wedge keyed into the crown of the ring, rising past it
    var kTop = springY - ro - fw * 0.055, kBot = springY - ri + 5;
    var kb = ri * 0.42, kt = fw * 0.082;
    g.beginPath();
    g.moveTo(cx - kb, kBot);
    g.lineTo(cx + kb, kBot);
    g.lineTo(cx + kt, kTop);
    g.lineTo(cx - kt, kTop);
    g.closePath();
    g.fillStyle = L(lit ? 252 : 120);
    g.fill();
    g.strokeStyle = 'rgba(20,20,20,0.8)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(cx - kb + 1, kBot - 1.5, 2 * kb - 2, 1.5);
    stipple(g, cx - kt, kTop, 2 * kt, kBot - kTop, 16, lit ? 150 : 100, 0.7, 2.9, 1);
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.fillRect(cx - kb, kBot - 1, 2 * kb, 1);

    // soot: a haze over the crown and long streaks rising up the face
    var crownY = springY - ro;
    var haze = g.createRadialGradient(cx, crownY, fw * 0.02, cx, crownY, fw * 0.3);
    haze.addColorStop(0, 'rgba(6,6,6,' + (kind === 'exit' ? 0.34 : 0.5) + ')');
    haze.addColorStop(1, 'rgba(6,6,6,0)');
    g.fillStyle = haze;
    g.fillRect(cx - fw * 0.3, crownY - fw * 0.3, fw * 0.6, fw * 0.3 + 2);
    for (i = 0; i < 9; i++) {
      var sx = cx + (i - 4) * fw * 0.026 + (hash1(i * 3.1) - 0.5) * fw * 0.02;
      var dx = (hash1(i * 1.9 + 2) - 0.5) * fw * 0.1;
      for (var pass = 0; pass < 3; pass++) {
        g.strokeStyle = 'rgba(6,6,6,' + (0.46 - pass * 0.11) + ')';
        g.lineWidth = fw * (0.036 - pass * 0.009);
        g.beginPath();
        g.moveTo(sx, crownY + 4);
        g.bezierCurveTo(sx + dx * 0.3, crownY - fh * 0.12, sx + dx * 0.7, crownY - fh * 0.26, sx + dx, -4);
        g.stroke();
      }
    }

    // coping course along the top
    g.fillStyle = L(lit ? 200 : 104);
    g.fillRect(0, 0, fw, fh * 0.035);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(0, fh * 0.035, fw, 1.5);
    stipple(g, 0, 0, fw, fh * 0.035, Math.round(fw / 6), 120, 0.45, 4.4, 1);

    if (kind === 'exit') {
      g.globalCompositeOperation = 'destination-out';
      archPath(g, cx, springY, ri, fh);
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    return { canvas: c, cx: cx, ri: ri, ro: ro, springY: springY };
  }

  function getFace(fw, fh, kind) {
    var key = kind + ':' + Math.round(fw) + 'x' + Math.round(fh);
    if (!faceCache[key]) {
      faceCache = {};
      faceCache[key] = buildFace(fw, fh, kind);
    }
    return faceCache[key];
  }

  /* ---------------------------------------------------------------- interior wall (pre-rendered strip) */
  function buildTile(h) {
    // Input greys map to solid inks only inside narrow bands (≈ <10 → darkest, 81–94 → middle):
    // bricks and joints are placed exactly there so the Bayer lattice cannot blur the courses.
    var rowH = Math.max(7, Math.round(h * 0.04));
    var pitch = Math.max(12, Math.round(h * 0.072));
    var N = Math.max(24, Math.round(960 / pitch));
    var tw = pitch * N;
    var vaultH = Math.round(h * 0.19);
    var c = document.createElement('canvas');
    c.width = tw;
    c.height = Math.ceil(h);
    var g = c.getContext('2d');
    var r, k, x, y;

    // vault: the darkest band, its lower edge a shallow arch, with lengthwise streaks
    var vg = g.createLinearGradient(0, 0, 0, vaultH);
    vg.addColorStop(0, gray(6));
    vg.addColorStop(1, gray(20));
    g.fillStyle = vg;
    g.fillRect(0, 0, tw, vaultH + 10);
    for (k = 0; k < 40; k++) {
      var vy = hash1(k * 2.7) * vaultH;
      g.fillStyle = 'rgba(120,120,120,' + (0.1 + hash1(k * 1.3) * 0.22) + ')';
      g.fillRect(hash1(k * 5.9) * tw, vy, 20 + hash1(k * 7.1) * 80, 1);
    }
    // the wall begins under a shallow arch: the spring line rises in the middle of the tile
    var vaultEdge = new Array(tw + 1);
    for (x = 0; x <= tw; x++) vaultEdge[x] = vaultH - 14 * Math.cos((x / tw) * Math.PI * 2);
    g.fillStyle = gray(88);
    g.beginPath();
    g.moveTo(0, vaultEdge[0]);
    for (x = 1; x <= tw; x++) g.lineTo(x, vaultEdge[x]);
    g.lineTo(tw, vaultEdge[tw] + 2.5);
    for (x = tw; x >= 0; x--) g.lineTo(x, vaultEdge[x] + 2.5);
    g.closePath();
    g.fill();

    // mortar bed and brick courses: bricks on the darkest ink, joints a step lighter
    g.fillStyle = gray(88);
    g.fillRect(0, vaultH - 8, tw, h - vaultH + 8);
    for (r = 0, y = vaultH + 1; y < h; r++, y += rowH) {
      var shift = (r % 2) * pitch * 0.5;
      for (k = -1; k <= N; k++) {
        x = k * pitch + shift;
        if (x > tw) break;
        var kk = ((k % N) + N) % N;
        var lum = 4 + hash1(r * 13.7 + kk * 0.71) * 6;
        g.fillStyle = gray(lum);
        g.fillRect(x + 1, y + 1, pitch - 2, Math.min(rowH, h - y) - 2);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(x + 1, y + 1, pitch - 2, 1);
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.fillRect(x + 1 + hash1(r * 3.3 + kk * 1.9) * (pitch - 4), y + 2 + hash1(r * 5.1 + kk * 2.3) * (rowH - 5), 1.5, 1.5);
      }
    }
    // damp streaks: dark columns cut through the joints too
    for (k = 0; k < 26; k++) {
      var gx = hash1(k * 3.7) * tw, gt = vaultH + hash1(k * 1.1) * h * 0.2, gl = h * (0.25 + hash1(k * 2.3) * 0.5);
      g.fillStyle = 'rgba(0,0,0,' + (0.4 + hash1(k * 4.9) * 0.35) + ')';
      g.fillRect(gx, gt, 2 + hash1(k * 6.1) * 4, Math.min(gl, h - gt));
      g.fillRect(gx + 3, gt + 6, 1.5, Math.min(gl, h - gt) * 0.5);
    }
    // cable duct: a quiet conduit with brackets
    var dy = vaultH + (h - vaultH) * 0.42;
    g.fillStyle = gray(58);
    g.fillRect(0, dy, tw, Math.max(2, h * 0.009));
    g.fillStyle = gray(26);
    for (x = 0; x < tw; x += pitch * 3) g.fillRect(x, dy - 2, 2, Math.max(5, h * 0.022));
    // floor shadow
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.fillRect(0, h - h * 0.06, tw, h * 0.06);
    return c;
  }

  function getTile(h) {
    var key = Math.round(h);
    if (!tileCache[key]) {
      tileCache = {};
      tileCache[key] = buildTile(h);
    }
    return tileCache[key];
  }

  function drawGrime(g, w, h, s, W) {
    // A second, slower grime plane breaks the brick strip's period.
    var off = s * W * NEAR * 0.72;
    var span = w * 2;
    for (var k = 0; k < 9; k++) {
      var x = ((hash1(k * 3.3) * span - off) % span + span) % span - w * 0.5;
      if (x < -12 || x > w + 12) continue;
      var top = h * (0.2 + hash1(k * 1.7) * 0.3);
      var len = h * (0.3 + hash1(k * 2.9) * 0.5);
      var bend = (hash1(k * 5.1) - 0.5) * 16;
      g.strokeStyle = 'rgba(0,0,0,0.26)';
      g.lineWidth = 2 + hash1(k * 7.7) * 5;
      g.beginPath();
      g.moveTo(x, top);
      g.quadraticCurveTo(x + bend, top + len * 0.5, x + bend * 0.3, Math.min(h, top + len));
      g.stroke();
    }
  }

  /* ---------------------------------------------------------------- lamps */
  // One lamp crosses the glass every LAMP_PERIOD ms. Its glow follows a wide cosine
  // bell over the whole pass, so brightness rises and falls gently and never steps.
  function drawLamps(g, w, h, now) {
    var t = (now % LAMP_PERIOD) / LAMP_PERIOD;
    var margin = w * LAMP_MARGIN;
    var x = w + margin - t * (w + 2 * margin);
    var e = 0.2 + 0.8 * Math.pow(Math.sin(Math.PI * t), 0.5);   // never drops to dark between lamps
    var y = h * 0.055;
    var cy = y + h * 0.03;
    if (e > 0.01) {
      var R = h * 0.62;
      var halo = g.createRadialGradient(x, cy, h * 0.02, x, cy, R);
      // a fine falloff so the four inks step gently instead of in visible rings
      halo.addColorStop(0, 'rgba(255,255,255,' + (0.6 * e).toFixed(3) + ')');
      halo.addColorStop(0.1, 'rgba(255,255,255,' + (0.5 * e).toFixed(3) + ')');
      halo.addColorStop(0.2, 'rgba(255,255,255,' + (0.38 * e).toFixed(3) + ')');
      halo.addColorStop(0.32, 'rgba(255,255,255,' + (0.26 * e).toFixed(3) + ')');
      halo.addColorStop(0.46, 'rgba(255,255,255,' + (0.16 * e).toFixed(3) + ')');
      halo.addColorStop(0.62, 'rgba(255,255,255,' + (0.08 * e).toFixed(3) + ')');
      halo.addColorStop(0.8, 'rgba(255,255,255,' + (0.03 * e).toFixed(3) + ')');
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = halo;
      g.fillRect(x - R, cy - R, 2 * R, 2 * R);
      // a reflection of the tube on the vault above it
      g.fillStyle = 'rgba(255,255,255,' + (0.16 * e).toFixed(3) + ')';
      g.fillRect(x - h * 0.06, h * 0.012, h * 0.12, 1.5);
      g.fillStyle = 'rgba(255,255,255,' + (0.07 * e).toFixed(3) + ')';
      g.fillRect(x - h * 0.1, h * 0.03, h * 0.2, 1);
      // the wall wash below the lamp is elongated
      g.save();
      g.translate(x, cy);
      g.scale(1, 1.7);
      var wash = g.createRadialGradient(0, 0, h * 0.02, 0, 0, h * 0.33);
      wash.addColorStop(0, 'rgba(255,255,255,' + (0.2 * e).toFixed(3) + ')');
      wash.addColorStop(0.5, 'rgba(255,255,255,' + (0.08 * e).toFixed(3) + ')');
      wash.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = wash;
      g.fillRect(-h * 0.33, -h * 0.33, h * 0.66, h * 0.66);
      g.restore();
    }
    // fixture: bracket, housing, lit tube
    g.fillStyle = gray(64);
    g.fillRect(x - 1.2, 0, 2.4, y - 2);
    g.fillStyle = gray(56);
    g.fillRect(x - h * 0.05, y - h * 0.014, h * 0.1, h * 0.024);
    g.fillStyle = gray(30);
    g.fillRect(x - h * 0.05, y + h * 0.008, h * 0.1, h * 0.003);
    g.fillStyle = 'rgba(255,255,255,' + Math.min(1, 0.55 + e).toFixed(3) + ')';
    g.fillRect(x - h * 0.04, y + h * 0.005, h * 0.08, h * 0.007);
  }

  function drawWall(g, w, h, s, W, now, x0, x1) {
    g.save();
    g.beginPath();
    g.rect(x0, 0, x1 - x0, h);
    g.clip();
    var tile = getTile(h);
    var off = s * W * NEAR;
    var x = -(((off % tile.width) + tile.width) % tile.width);
    for (; x < w; x += tile.width) g.drawImage(tile, Math.round(x), 0);
    drawGrime(g, w, h, s, W);
    drawLamps(g, w, h, now);
    g.restore();
  }

  function drawFace(g, w, h, kind, left, fw) {
    var f = getFace(fw, h, kind);
    var lx = Math.round(left);
    g.drawImage(f.canvas, lx, 0);
    var lg = g.createLinearGradient(lx, 0, lx + fw, 0);
    if (kind === 'enter') {
      // lit from the open side; the edge toward the bore falls into shadow
      lg.addColorStop(0, 'rgba(255,255,255,0.10)');
      lg.addColorStop(0.55, 'rgba(255,255,255,0)');
      lg.addColorStop(0.86, 'rgba(0,0,0,0.16)');
      lg.addColorStop(1, 'rgba(0,0,0,0.58)');
    } else {
      lg.addColorStop(0, 'rgba(0,0,0,0.5)');
      lg.addColorStop(0.3, 'rgba(0,0,0,0.14)');
      lg.addColorStop(0.7, 'rgba(0,0,0,0)');
      lg.addColorStop(1, 'rgba(255,255,255,0.07)');
    }
    g.fillStyle = lg;
    g.fillRect(lx, 0, fw, h);
    if (kind === 'exit') {
      var cx = lx + f.cx;
      g.save();
      archPath(g, cx, f.springY, f.ri, h);
      g.clip();
      // The opening is the light at the end: it glows from the moment the portal appears,
      // so it always outshines the masonry; the landscape beside it catches up as `light` rises.
      var bloom = g.createRadialGradient(cx, f.springY - f.ri * 0.45, f.ri * 0.1, cx, f.springY - f.ri * 0.45, f.ri * 1.5);
      var ba = 0.6 * (0.35 + 0.65 * light);
      bloom.addColorStop(0, 'rgba(255,255,255,' + ba.toFixed(3) + ')');
      bloom.addColorStop(0.5, 'rgba(255,255,255,' + (ba * 0.45).toFixed(3) + ')');
      bloom.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = bloom;
      g.fillRect(lx, 0, fw, h);
      g.restore();
      // light spilling along the arch's inner edge
      g.strokeStyle = 'rgba(255,255,255,' + (0.78 * light).toFixed(3) + ')';
      g.lineWidth = 1.5;
      archPath(g, cx, f.springY, f.ri - 0.5, h);
      g.stroke();
    }
  }

  /* ---------------------------------------------------------------- light */
  /* The light is a pure function of scroll, so the picture is continuous at every phase
     boundary and runs exactly backwards when the visitor scrolls back. */
  function lightAtS(s, reduced) {
    if (reduced) return 1;
    var seg = segment(s);
    if (!seg) return 1;
    var u = (s - seg.a) / (seg.b - seg.a);
    if (u < ENTER1 - 0.08) return 1;                                              // bright approach
    if (u < ENTER1) return 1 - smoothstep(ENTER1 - 0.08, ENTER1, u);              // dims as the portal arrives
    if (u < EXIT0) return 0;                                                      // the bore
    if (u < EXIT1) return smoothstep(0.12, 0.9, (u - EXIT0) / (EXIT1 - EXIT0));   // brightens as the portal clears
    return 1;
  }

  function fadeAmount(now) {
    if (fadeAt < 0) return 0;
    var t = (now - fadeAt) / FADE_MS;
    if (t >= 1 || t < 0) return 0;
    var d = Math.sin(Math.PI * t);
    return d * d;
  }

  /* ---------------------------------------------------------------- public */
  var tunnel = {
    configure: function (stationS) { stops = stationS; },
    FADE_MS: FADE_MS,
    LAMP_PERIOD: LAMP_PERIOD,

    /* Called from drawLandscape, after every exterior layer and before the frame.
     * cxRatio: the main pane's centre as a fraction of the glass strip, so the arch
     * crosses it at the midpoint of each sweep. */
    draw: function (g, w, h, s, W, now, reduced, cxRatio) {
      if (!stops) return;
      light = lightAtS(s, reduced);
      lastReduced = !!reduced;
      if (reduced) {
        var f = fadeAmount(now);
        if (f > 0) {
          g.fillStyle = 'rgba(0,0,0,' + f.toFixed(3) + ')';
          g.fillRect(0, 0, w, h);
        }
        return;
      }
      var ph = phaseAt(s);
      if (ph.name === 'none') return;
      var fw = w * FACE_W;
      var center = clamp(typeof cxRatio === 'number' ? cxRatio * w : w * 0.5, 0.3 * w, 0.8 * w);
      var m0 = Math.max(0, 2 * center - w), m1 = Math.max(0, w - 2 * center);
      var left = (w + m0) - ph.t * (w + fw + m0 + m1);
      if (ph.name === 'enter') {
        if (left + fw < w) drawWall(g, w, h, s, W, now, left + fw, w);
        drawFace(g, w, h, 'enter', left, fw);
      } else if (ph.name === 'inside') {
        drawWall(g, w, h, s, W, now, 0, w);
      } else {
        if (light < 1) {
          var dk = g.createLinearGradient(0, 0, 0, h);
          dk.addColorStop(0, 'rgba(0,0,0,' + (1 - light).toFixed(3) + ')');
          dk.addColorStop(1, 'rgba(0,0,0,' + ((1 - light) * 0.9).toFixed(3) + ')');
          g.fillStyle = dk;
          g.fillRect(0, 0, w, h);
        }
        if (left > 0) drawWall(g, w, h, s, W, now, 0, Math.min(left, w));
        drawFace(g, w, h, 'exit', left, fw);
      }
    },

    /* Alpha for the station board: it goes dark with the light and is swept by the portal. */
    signAlpha: function (s, now) {
      var a = lightAtS(s, lastReduced) * (1 - fadeAmount(now));
      var ph = phaseAt(s);
      if (ph.name === 'enter') a *= 1 - smoothstep(0.0, 0.14, ph.t);
      return a;
    },

    /* hero.js keeps rendering while the tunnel is on screen (lamps) or the light is settling. */
    live: function (s, now, reduced) {
      if (reduced) return fadeAmount(now) > 0;
      return phaseAt(s).name !== 'none' || lightAtS(s, false) < 0.999;
    },

    /* Station index changed: under reduced motion that starts the plain 400 ms fade. */
    onChange: function (now, reduced) {
      fadeAt = reduced ? now : -1;
    },

    state: function () { return { light: light, fade: fadeAmount(performance.now()) }; },
    phase: phaseAt,
    lamp: function (now, w) {
      var t = (now % LAMP_PERIOD) / LAMP_PERIOD;
      return { t: t, x: w + w * LAMP_MARGIN - t * (w + 2 * w * LAMP_MARGIN), glow: Math.pow(Math.sin(Math.PI * t), 0.5) };
    },
    debugFace: function (fw, fh, kind) { return buildFace(fw, fh, kind).canvas; },
    debugTile: function (h) { return buildTile(h); }
  };
  JP.tunnel = tunnel;
})();
