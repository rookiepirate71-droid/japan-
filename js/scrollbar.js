/* 「日本」 The Tourist Line — seasonal crystallisation scrollbar.
   Hides the native bar and replaces it with a fixed crystal rail: a real crystal formation
   (drawn by the crystal engine, formation chosen by season) quantised in the active palette.
   Scrolling grows the crystal down the rail: grown above the growth front, faint below, with a
   grabbable thumb. Classic deferred script; no network; natural greyscale through JP.dither. */
(function () {
  'use strict';
  if (!window.JP || !JP.crystal || !JP.dither || !JP.bus) return;

  var FORM = ['spherulite', 'botryoidal', 'plates', 'dendrites']; // spring, summer, autumn, winter
  var THUMB = 72;      // css px, grabbable band at the growth front
  var TILE = 420;      // css px per texture tile (crystals drawn at their natural scale)

  var style = document.createElement('style');
  style.textContent = [
    'html{scrollbar-width:none;-ms-overflow-style:none}',
    'html::-webkit-scrollbar,body::-webkit-scrollbar{width:0;height:0;display:none}',
    '.jp-rail{position:fixed;top:0;right:0;bottom:0;width:28px;z-index:90;cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none}',
    '.jp-rail-canvas{display:block;width:100%;height:100%;image-rendering:pixelated}',
    '.jp-rail:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}',
    '@media (max-width:640px){.jp-rail{width:14px}}',
    '@media (prefers-reduced-motion:reduce){.jp-rail-canvas{image-rendering:auto}}',
    '@media print{.jp-rail{display:none}}'
  ].join('');
  document.head.appendChild(style);

  var rail = document.createElement('div');
  rail.className = 'jp-rail';
  rail.setAttribute('role', 'scrollbar');
  rail.setAttribute('aria-label', 'Page position');
  rail.setAttribute('aria-controls', 'document');
  rail.tabIndex = 0;
  var c = document.createElement('canvas');
  c.className = 'jp-rail-canvas';
  rail.appendChild(c);
  document.body.appendChild(rail);
  var ctx = c.getContext('2d');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  var W = 28, H = 0, dpr = 1;
  var shown = 0, target = 0, raf = 0;
  var texCanvas = null, texKey = '';
  var dragging = false, dragId = null;

  function measure() {
    W = innerWidth <= 640 ? 14 : 28;
    H = innerHeight;
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    texKey = '';
  }

  function maxScroll() {
    var m = document.documentElement.scrollHeight - innerHeight;
    return m > 0 ? m : 1;
  }

  /* Seasonal crystal texture for the rail, drawn at a scale above the dither cell so the
     structure survives quantisation: solid ink strokes for the skeleton, mid greys with
     dither for the body, halos for softness. One strip per season + palette + filter. */
  function seasonStrip(g, w, h, season, seed) {
    var rnd = mulberry(seed);
    // rail base: a touch darker than the page paper so the column reads as its own object
    g.fillStyle = 'rgb(196,196,196)';
    g.fillRect(0, 0, w, h);
    var ink = 'rgb(30,30,30)', mid = 'rgb(120,120,120)', halo = 'rgb(160,160,160)', soft = 'rgb(178,178,178)';
    var i, j, k;
    if (season === 3) {
      // WINTER — ice dendrites: a spine down the rail, feather branches both sides, sub-branches
      var cx = w * 0.5;
      g.lineCap = 'round';
      for (var y = 10; y < h; y += 9 + Math.floor(rnd() * 7)) {
        var side = (Math.floor(y / 9) % 2 === 0) ? 1 : -1;
        var len = w * (0.34 + rnd() * 0.14);
        var ang = side * (0.9 + rnd() * 0.3); // radians from vertical
        var ex = cx + Math.sin(ang) * len, ey = y + Math.cos(ang) * len * 0.7;
        stroke(g, halo, 3.4, cx, y, ex, ey);
        stroke(g, ink, 1.2, cx, y, ex, ey);
        // two sub-branches along each feather, tapering outward
        for (var sb = 0; sb < 2; sb++) {
          var f = 0.45 + sb * 0.3;
          var mx = cx + (ex - cx) * f, my = y + (ey - y) * f;
          var ang2 = ang + side * 0.85, len2 = len * (0.5 - sb * 0.12);
          stroke(g, ink, sb === 0 ? 1 : 0.8, mx, my, mx + Math.sin(ang2) * len2, my + Math.cos(ang2) * len2 * 0.7);
        }
        // a tiny plate at the tip
        g.fillStyle = mid; g.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2);
      }
      stroke(g, halo, 3.5, cx, 0, cx, h);
      stroke(g, ink, 1.3, cx, 0, cx, h);
    } else if (season === 0) {
      // SPRING — spherulite rosettes: five-petal blossoms clustered along the rail
      var n = Math.floor(h / 34);
      for (i = 0; i < n; i++) {
        var rx = w * (0.3 + rnd() * 0.4), ry = 18 + i * 34 + rnd() * 12, R = 4.5 + rnd() * 3;
        g.fillStyle = soft; g.beginPath(); g.arc(rx, ry, R + 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = mid; g.strokeStyle = ink; g.lineWidth = 0.9;
        for (k = 0; k < 5; k++) {
          var a = k * Math.PI * 2 / 5 + rnd() * 0.3;
          g.beginPath(); g.ellipse(rx + Math.cos(a) * R * 0.9, ry + Math.sin(a) * R * 0.9, R * 0.75, R * 0.55, a, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        g.fillStyle = ink; g.beginPath(); g.arc(rx, ry, 1.3, 0, Math.PI * 2); g.fill();
        // a loose petal drifting beside
        g.fillStyle = mid; g.beginPath(); g.ellipse(w * 0.15 + rnd() * w * 0.7, ry + 16, 2.2, 1.4, rnd() * 3, 0, Math.PI * 2); g.fill();
      }
    } else if (season === 1) {
      // SUMMER — banded domes: stacked botryoidal semicircles, concentric ink bands
      for (i = 0; i < Math.floor(h / 16); i++) {
        var dx = (i % 2 === 0) ? w * 0.35 : w * 0.65, dy = 14 + i * 16, R = 7 + rnd() * 3;
        g.fillStyle = soft; g.beginPath(); g.arc(dx, dy, R + 2.5, Math.PI, 0); g.fill();
        g.fillStyle = mid; g.beginPath(); g.arc(dx, dy, R, Math.PI, 0); g.fill();
        g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.arc(dx, dy, R, Math.PI, 0); g.stroke();
        g.strokeStyle = mid; g.beginPath(); g.arc(dx, dy, R * 0.6, Math.PI, 0); g.stroke();
        g.strokeStyle = ink; g.beginPath(); g.arc(dx, dy, R * 0.3, Math.PI, 0); g.stroke();
      }
    } else {
      // AUTUMN — layered plates: stacked rhombi outlines with mid fills, offset like schist
      for (i = 0; i < Math.floor(h / 11); i++) {
        var px = w * 0.5 + (i % 2 === 0 ? -w * 0.14 : w * 0.14) + (rnd() - 0.5) * 4, py = 8 + i * 11;
        var pw = 9 + rnd() * 4, ph = 4.5 + rnd() * 2;
        g.beginPath(); g.moveTo(px, py - ph); g.lineTo(px + pw, py); g.lineTo(px, py + ph); g.lineTo(px - pw, py); g.closePath();
        g.fillStyle = soft; g.fill();
        g.fillStyle = mid; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1;
        g.strokeStyle = ink; g.lineWidth = 0.9; g.stroke();
      }
    }
  }
  function stroke(g, colour, width, x0, y0, x1, y1) {
    g.strokeStyle = colour; g.lineWidth = width; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function texture() {
    var key = [JP.state.palette, JP.state.season, JP.state.filter, W, H, dpr].join('|');
    if (key === texKey && texCanvas) return;
    texKey = key;
    var w = c.width, h = c.height;
    texCanvas = document.createElement('canvas');
    texCanvas.width = w; texCanvas.height = h;
    var t = texCanvas.getContext('2d', { willReadFrequently: true });
    seasonStrip(t, w, h, JP.state.season || 0, 0x5ea50d + (JP.state.season || 0) * 7919);
    try {
      var img = t.getImageData(0, 0, w, h);
      if (JP.state.filter && JP.state.filter !== 'dither' && JP.crystal && JP.crystal.filterImage) {
        img = JP.crystal.filterImage(img, JP.state.filter);
      }
      JP.dither.quantize(img, JP.getPalette().colors);
      t.putImageData(img, 0, 0);
    } catch (e) { /* keep the greyscale strip */ }
  }

  function paint() {
    texture();
    var w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    if (!texCanvas) return;
    var p = Math.max(0, Math.min(1, shown));
    var front = Math.round(p * h);
    // grown crystal above the front
    if (front > 0) {
      ctx.globalAlpha = 1;
      ctx.drawImage(texCanvas, 0, 0, w, Math.min(front, texCanvas.height), 0, 0, w, Math.min(front, texCanvas.height));
    }
    // ungrown, faint below the front: a calm darker paper with only a hint of the crystal
    if (front < h) {
      var restH = h - front;
      ctx.fillStyle = 'rgb(190,190,190)';
      ctx.fillRect(0, front, w, restH);
      var srcY = Math.min(front, Math.max(0, texCanvas.height - restH));
      ctx.globalAlpha = 0.12;
      ctx.drawImage(texCanvas, 0, srcY, w, restH, 0, front, w, restH);
      ctx.globalAlpha = 1;
    }
    // the rail's own edge: a solid ink rule separating it from the page
    ctx.fillStyle = inkColor();
    ctx.fillRect(0, 0, Math.max(1, Math.round(1 * dpr)), h);
    // growth front: a crisp ink edge with a lighter line above it (the newest crystal layer)
    if (front > 0 && front < h) {
      var ink = inkColor();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(0, front - Math.round(3 * dpr), w, Math.round(2 * dpr));
      ctx.fillStyle = ink;
      ctx.fillRect(0, front - Math.round(1 * dpr), w, Math.round(1.5 * dpr));
    }
    // thumb: the grabbable band around the growth front, brighter, with ink edges
    var thumbH = Math.round(THUMB * dpr);
    var top = Math.max(0, Math.min(h - thumbH, front - Math.round(thumbH / 2)));
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(0, top, w, thumbH);
    ctx.fillStyle = inkColor();
    ctx.fillRect(0, top, w, Math.max(1, Math.round(1.5 * dpr)));
    ctx.fillRect(0, top + thumbH - Math.max(1, Math.round(1.5 * dpr)), w, Math.max(1, Math.round(1.5 * dpr)));
    // grip marks: three short ink ticks centred on the thumb
    var cx = Math.round(w / 2), tick = Math.round(8 * dpr);
    for (var k = -1; k <= 1; k++) {
      var y = top + Math.round(thumbH / 2) + k * Math.round(5 * dpr);
      ctx.fillRect(cx - Math.round(tick / 2), y, tick, Math.max(1, Math.round(1.4 * dpr)));
    }
  }

  var inkCache = null, inkKey = '';
  function inkColor() {
    var key = JP.state.palette + '|' + (JP.getPalette().colors || []).join('');
    if (key !== inkKey) {
      inkKey = key; inkCache = '#1a1a1a';
      var cols = JP.getPalette().colors || [];
      var best = null, bestLum = 2;
      for (var i = 0; i < cols.length; i++) {
        var col = cols[i], r, g, b;
        if (Array.isArray(col)) { r = col[0]; g = col[1]; b = col[2]; }
        else { var n = parseInt(String(col).replace('#', ''), 16); r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255; }
        var lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        if (lum < bestLum) { bestLum = lum; best = 'rgb(' + r + ',' + g + ',' + b + ')'; }
      }
      if (best) inkCache = best;
    }
    return inkCache;
  }

  function tick() {
    raf = 0;
    var d = target - shown;
    if (Math.abs(d) < 0.0005 || reduced.matches) shown = target;
    else shown += d * 0.16;
    paint();
    rail.setAttribute('aria-valuenow', String(Math.round(Math.max(0, Math.min(1, shown)) * 100)));
    if (shown !== target) raf = requestAnimationFrame(tick);
  }
  function schedule() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function updateTarget() {
    target = Math.max(0, Math.min(1, (window.scrollY || window.pageYOffset || 0) / maxScroll()));
    schedule();
  }

  window.addEventListener('scroll', updateTarget, { passive: true });
  window.addEventListener('resize', function () { measure(); paint(); updateTarget(); });
  window.addEventListener('load', updateTarget);
  ['palette', 'season', 'filter'].forEach(function (name) {
    JP.bus.addEventListener(name, function () { texKey = ''; paint(); });
  });

  // drag / tap on the rail scrolls the page; the native page scroll stays fully usable
  function scrollToClientY(y) {
    var f = Math.max(0, Math.min(1, y / H));
    window.scrollTo(0, f * maxScroll());
  }
  rail.addEventListener('pointerdown', function (e) {
    dragging = true; dragId = e.pointerId;
    rail.setPointerCapture(dragId);
    var r = rail.getBoundingClientRect();
    scrollToClientY(e.clientY - r.top - Math.round(THUMB / 2));
    e.preventDefault();
  });
  rail.addEventListener('pointermove', function (e) {
    if (!dragging || e.pointerId !== dragId) return;
    var r = rail.getBoundingClientRect();
    scrollToClientY(e.clientY - r.top - Math.round(THUMB / 2));
  });
  function endDrag(e) { if (e.pointerId === dragId) { dragging = false; dragId = null; } }
  rail.addEventListener('pointerup', endDrag);
  rail.addEventListener('pointercancel', endDrag);
  rail.addEventListener('keydown', function (e) {
    var step = { ArrowDown: innerHeight * 0.9, ArrowUp: -innerHeight * 0.9, PageDown: innerHeight * 0.9, PageUp: -innerHeight * 0.9 }[e.key];
    var to = { End: maxScroll(), Home: 0 }[e.key];
    if (step) { window.scrollBy(0, step); e.preventDefault(); }
    else if (to !== undefined) { window.scrollTo(0, to); e.preventDefault(); }
  });

  measure();
  updateTarget();
  shown = target;
  paint();
})();
