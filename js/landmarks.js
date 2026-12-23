/* landmarks.js — TRAIN LAB P3 · one procedural landmark per stop.
 * With the rectangular skyline pass gone from hero.js, each stop keeps its identity through
 * a landmark drawn straight into the landscape at a slow mid-distance parallax, behind the
 * town. Every surface carries its own texture (courses, grain, stipple, wisps); nothing is a
 * flat fill or a bare silhouette. Natural greyscale only; the hero quantises once.
 * hero.js supplies the stop positions via configure(). */
(function () {
  'use strict';

  var JP = window.JP;
  if (!JP || !JP.dither) return;

  var stops = null;
  var SPEED = 1.9;       // × backing width per unit progress: slower than the town, faster than Fuji

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function gray(v) { var x = Math.round(clamp(v, 0, 255)); return 'rgb(' + x + ',' + x + ',' + x + ')'; }
  function hash1(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  /* ---- texture kit: grain, rows, courses, stipple, wisps ---------------------- */
  function stipple(g, x, y, w, h, n, lum, alpha, seed, size) {
    g.fillStyle = gray(lum);
    g.globalAlpha = alpha;
    for (var i = 0; i < n; i++) {
      g.fillRect(x + hash1(seed + i * 1.31) * w, y + hash1(seed + i * 2.93 + 7.1) * h, size || 1, size || 1);
    }
    g.globalAlpha = 1;
  }

  // Rows of blocks (a stone course or a tiled roof), clipped by the current path.
  function courses(g, x, y, w, h, rowH, blockW, base, jitter, seed) {
    var rows = Math.ceil(h / rowH);
    for (var r = 0; r < rows; r++) {
      var yy = y + r * rowH;
      var shift = (r % 2) * blockW * 0.5;
      for (var xx = x - shift; xx < x + w; xx += blockW) {
        g.fillStyle = gray(base + (hash1(seed + r * 17.3 + Math.round((xx + shift) / blockW) * 0.71) - 0.5) * jitter);
        g.fillRect(xx + 0.6, yy + 0.6, blockW - 1.2, Math.min(rowH, y + h - yy) - 1.2);
      }
    }
  }

  function rows(g, x, y, w, h, pitch, lum, alpha, seed) {
    g.strokeStyle = gray(lum);
    g.globalAlpha = alpha;
    g.lineWidth = 1;
    g.beginPath();
    for (var yy = y; yy < y + h; yy += pitch) {
      var wob = (hash1(seed + Math.round(yy)) - 0.5) * pitch * 0.4;
      g.moveTo(x, yy + wob);
      g.lineTo(x + w, yy - wob);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  function grain(g, x, y, w, h, n, lum, alpha, seed) {
    // short vertical threads: wood, rock, cloth
    g.strokeStyle = gray(lum);
    g.globalAlpha = alpha;
    g.lineWidth = 0.8;
    g.beginPath();
    for (var i = 0; i < n; i++) {
      var px = x + hash1(seed + i * 1.7) * w;
      var py = y + hash1(seed + i * 3.9 + 1) * h;
      var len = 3 + hash1(seed + i * 2.1 + 9) * Math.min(14, h * 0.5);
      g.moveTo(px, py);
      g.lineTo(px + (hash1(seed + i * 5.3) - 0.5) * 1.5, py + len);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  /* ---- landmarks: drawn with the foot at (0,0), y negative upward, h = 276 reference */
  function tokyo(g) {
    // A lattice broadcast tower: four legs tapering to a mast, two decks, X-bracing.
    var H = 98, baseHW = 34, midY = -50, midHW = 13;
    function hw(y) { // outer half-width along the lower lattice
      var t = clamp(y / midY, 0, 1);
      return baseHW + (midHW - baseHW) * Math.pow(t, 0.72);
    }
    // inner pair of legs, seen through the outer pair
    g.fillStyle = gray(120);
    g.beginPath();
    g.moveTo(-baseHW * 0.5, 0); g.lineTo(-midHW * 0.5, midY); g.lineTo(-midHW * 0.5 + 4, midY); g.lineTo(-baseHW * 0.5 + 4, 0); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(baseHW * 0.5, 0); g.lineTo(midHW * 0.5, midY); g.lineTo(midHW * 0.5 - 4, midY); g.lineTo(baseHW * 0.5 - 4, 0); g.closePath(); g.fill();
    // outer legs
    g.fillStyle = gray(92);
    g.beginPath();
    g.moveTo(-baseHW, 0); g.lineTo(-midHW, midY); g.lineTo(-midHW + 5, midY); g.lineTo(-baseHW + 5, 0); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(baseHW, 0); g.lineTo(midHW, midY); g.lineTo(midHW - 5, midY); g.lineTo(baseHW - 5, 0); g.closePath(); g.fill();
    grain(g, -baseHW, midY, baseHW * 2, -midY, 40, 70, 0.5, 1.1);
    stipple(g, -baseHW, midY, baseHW * 2, -midY, 40, 140, 0.4, 2.2, 1);
    // X-bracing and struts between the outer legs
    g.strokeStyle = gray(128);
    g.lineWidth = 0.9;
    g.globalAlpha = 0.75;
    g.beginPath();
    for (var y = 0; y > midY; y -= 7) {
      var a = hw(y), b = hw(Math.max(midY, y - 7));
      g.moveTo(-a + 2, y); g.lineTo(b - 2, Math.max(midY, y - 7));
      g.moveTo(a - 2, y); g.lineTo(-b + 2, Math.max(midY, y - 7));
      g.moveTo(-a + 2, y); g.lineTo(a - 2, y);
    }
    g.stroke();
    g.globalAlpha = 1;
    // main observatory
    g.fillStyle = gray(206);
    g.fillRect(-15, -57, 30, 7);
    g.fillStyle = gray(58);
    g.fillRect(-13, -55.5, 26, 3.5);
    stipple(g, -15, -57, 30, 7, 8, 160, 0.5, 3.1, 1);
    g.strokeStyle = gray(70);
    g.lineWidth = 1;
    g.strokeRect(-15, -57, 30, 7);
    // upper lattice shaft
    g.fillStyle = gray(100);
    g.beginPath();
    g.moveTo(-9, -57); g.lineTo(-5.5, -74); g.lineTo(5.5, -74); g.lineTo(9, -57); g.closePath(); g.fill();
    g.strokeStyle = gray(130);
    g.globalAlpha = 0.7;
    g.beginPath();
    for (y = -57; y > -74; y -= 5) { g.moveTo(-8, y); g.lineTo(7, y - 5); g.moveTo(8, y); g.lineTo(-7, y - 5); }
    g.stroke();
    g.globalAlpha = 1;
    // top deck and mast
    g.fillStyle = gray(200);
    g.fillRect(-7, -78, 14, 4);
    g.fillStyle = gray(150);
    g.fillRect(-1.4, -H, 2.8, 20);
    g.fillStyle = gray(235);
    g.fillRect(-2.6, -H - 1, 5.2, 1.6);
    grain(g, -7, -78, 14, 4, 6, 150, 0.5, 4.4);
  }

  function kyoto(g) {
    // A five-storey pagoda: tile rows on every roof, bays on every storey, a finial.
    var bodies = [30, 26, 22, 18, 14], bodyH = [11, 10, 9, 8, 7], roofH = [9, 8, 7, 6, 5];
    var y = 0;
    for (var i = 0; i < 5; i++) {
      var bw = bodies[i], bh = bodyH[i], rh = roofH[i];
      var top = y - bh;
      // storey body
      g.fillStyle = gray(156);
      g.fillRect(-bw / 2, top, bw, bh);
      grain(g, -bw / 2, top, bw, bh, 10, 120, 0.45, i * 3.3);
      stipple(g, -bw / 2, top, bw, bh, 12, 190, 0.45, i * 7.1, 1);
      // window bays and corner posts
      g.fillStyle = gray(56);
      var bays = Math.max(2, Math.round(bw / 9));
      for (var b = 0; b < bays; b++) g.fillRect(-bw / 2 + 3 + b * (bw - 6) / bays, top + 2.5, Math.max(2.5, (bw - 6) / bays - 2.5), bh - 5);
      g.fillStyle = gray(72);
      g.fillRect(-bw / 2, top, 1.6, bh);
      g.fillRect(bw / 2 - 1.6, top, 1.6, bh);
      // balcony band
      g.fillStyle = gray(112);
      g.fillRect(-bw / 2 - 2, y - 1.5, bw + 4, 2.5);
      // roof: concave flanks, upturned tips, tile rows clipped inside
      var ew = bw + 16, ridge = bw * 0.5, ry = top - rh;
      g.beginPath();
      g.moveTo(-ridge / 2, ry);
      g.lineTo(ridge / 2, ry);
      g.quadraticCurveTo(bw * 0.42, ry + rh * 0.5, ew / 2, top - rh * 0.18);
      g.quadraticCurveTo(ew * 0.3, top + 1.5, 0, top + 1);
      g.quadraticCurveTo(-ew * 0.3, top + 1.5, -ew / 2, top - rh * 0.18);
      g.quadraticCurveTo(-bw * 0.42, ry + rh * 0.5, -ridge / 2, ry);
      g.closePath();
      g.fillStyle = gray(66);
      g.fill();
      g.save();
      g.clip();
      rows(g, -ew / 2, ry, ew, rh + 2, 2.6, 118, 0.55, i * 5.9);
      stipple(g, -ew / 2, ry, ew, rh + 2, 14, 36, 0.45, i * 11.3, 1);
      g.restore();
      // lit eave edge and ridge
      g.strokeStyle = gray(196);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-ew / 2, top - rh * 0.18);
      g.quadraticCurveTo(-ew * 0.3, top + 1.5, 0, top + 1);
      g.quadraticCurveTo(ew * 0.3, top + 1.5, ew / 2, top - rh * 0.18);
      g.stroke();
      g.strokeStyle = gray(150);
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(-ridge / 2, ry + 0.5); g.lineTo(ridge / 2, ry + 0.5); g.stroke();
      y = ry;
    }
    // finial: rings and a ball
    g.fillStyle = gray(46);
    g.fillRect(-1, y - 16, 2, 16);
    for (var k = 0; k < 5; k++) g.fillRect(-(3 + k * 0.6), y - 4 - k * 2.4, (3 + k * 0.6) * 2, 1.2);
    g.beginPath(); g.arc(0, y - 17, 1.8, 0, Math.PI * 2); g.fill();
    stipple(g, -6, y - 16, 12, 16, 6, 150, 0.5, 8.8, 1);
  }

  function osaka(g) {
    // A castle keep on a sloped stone base: three white tiers under dark tiled roofs.
    g.beginPath();
    g.moveTo(-38, 0); g.lineTo(-30, -18); g.lineTo(30, -18); g.lineTo(38, 0); g.closePath();
    g.fillStyle = gray(96);
    g.fill();
    g.save();
    g.clip();
    courses(g, -38, -18, 76, 18, 4.5, 11, 92, 46, 2.7);
    stipple(g, -38, -18, 76, 18, 30, 150, 0.4, 4.1, 1);
    g.restore();
    g.strokeStyle = gray(60);
    g.lineWidth = 1;
    g.stroke();
    function tier(top, y0, halfW, roofHalfW, roofH) {
      // white plaster walls with dark bays
      g.fillStyle = gray(214);
      g.fillRect(-halfW, top, halfW * 2, y0 - top);
      stipple(g, -halfW, top, halfW * 2, y0 - top, Math.round(halfW), 176, 0.4, top * 1.7, 1);
      grain(g, -halfW, top, halfW * 2, y0 - top, 8, 190, 0.35, top * 0.3);
      g.fillStyle = gray(62);
      var n = Math.max(2, Math.round(halfW / 7));
      for (var b = 0; b < n; b++) g.fillRect(-halfW + 3 + b * (halfW * 2 - 6) / n, top + 3, Math.max(2.5, (halfW * 2 - 6) / n - 2.5), Math.min(6, y0 - top - 5));
      g.strokeStyle = gray(96);
      g.lineWidth = 1;
      g.strokeRect(-halfW, top, halfW * 2, y0 - top);
      // roof
      var ry = top - roofH;
      g.beginPath();
      g.moveTo(-roofHalfW, top + 0.5);
      g.quadraticCurveTo(-roofHalfW * 0.6, top - roofH * 0.55, -halfW * 0.62, ry);
      g.lineTo(halfW * 0.62, ry);
      g.quadraticCurveTo(roofHalfW * 0.6, top - roofH * 0.55, roofHalfW, top + 0.5);
      g.quadraticCurveTo(0, top + 2.5, -roofHalfW, top + 0.5);
      g.closePath();
      g.fillStyle = gray(58);
      g.fill();
      g.save();
      g.clip();
      rows(g, -roofHalfW, ry, roofHalfW * 2, roofH + 3, 2.4, 110, 0.5, top * 0.9);
      stipple(g, -roofHalfW, ry, roofHalfW * 2, roofH + 3, 12, 30, 0.45, top * 1.3, 1);
      g.restore();
      g.strokeStyle = gray(190);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-roofHalfW, top + 0.5);
      g.quadraticCurveTo(0, top + 2.5, roofHalfW, top + 0.5);
      g.stroke();
      // gilded ridge-end ornaments
      g.fillStyle = gray(250);
      g.fillRect(-halfW * 0.62 - 1.5, ry - 3, 2.5, 3.5);
      g.fillRect(halfW * 0.62 - 1, ry - 3, 2.5, 3.5);
      stipple(g, -halfW * 0.62, ry, halfW * 1.24, 2, 5, 240, 0.7, top * 2.1, 1);
    }
    tier(-36, -18, 24, 32, 8);
    tier(-58, -44, 17, 24, 7);
    tier(-74, -65, 11, 17, 6);
    // top ridge and shachi
    g.fillStyle = gray(48);
    g.fillRect(-8, -78, 16, 2);
    g.strokeStyle = gray(240);
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-8, -78); g.quadraticCurveTo(-11, -82, -9, -84); g.stroke();
    g.beginPath(); g.moveTo(8, -78); g.quadraticCurveTo(11, -82, 9, -84); g.stroke();
  }

  function hokkaido(g) {
    // Snow country: a drift-covered mound with conifers and a banded lighthouse.
    g.beginPath();
    g.moveTo(-74, 0);
    g.bezierCurveTo(-58, -14, -30, -22, 0, -22);
    g.bezierCurveTo(30, -22, 58, -12, 74, 0);
    g.closePath();
    g.fillStyle = gray(232);
    g.fill();
    g.save();
    g.clip();
    rows(g, -74, -22, 148, 22, 3.2, 206, 0.55, 7.7);
    stipple(g, -74, -22, 148, 22, 70, 200, 0.5, 5.5, 1);
    stipple(g, -74, -22, 148, 22, 30, 248, 0.6, 9.9, 1);
    g.restore();
    g.strokeStyle = gray(170);
    g.lineWidth = 1;
    g.stroke();
    // conifers: three dark spruces with stippled foliage
    var trees = [[-48, 22], [-36, 17], [-27, 26]];
    for (var i = 0; i < trees.length; i++) {
      var tx = trees[i][0], th = trees[i][1], ty = -20;
      g.fillStyle = gray(50);
      g.fillRect(tx - 1, ty - 4, 2, 5);
      g.fillStyle = gray(76);
      g.beginPath();
      g.moveTo(tx, ty - th);
      g.lineTo(tx + th * 0.34, ty - 1);
      g.lineTo(tx - th * 0.34, ty - 1);
      g.closePath();
      g.fill();
      g.save();
      g.clip();
      rows(g, tx - th * 0.34, ty - th, th * 0.68, th, 3, 48, 0.6, i * 3.1);
      stipple(g, tx - th * 0.34, ty - th, th * 0.68, th, 14, 130, 0.4, i * 2.3, 1);
      stipple(g, tx - th * 0.34, ty - th, th * 0.68, th, 6, 236, 0.6, i * 4.7, 1);
      g.restore();
    }
    // lighthouse
    var bx = 14, by = -20;
    g.beginPath();
    g.moveTo(bx - 9, by); g.lineTo(bx - 6, by - 38); g.lineTo(bx + 6, by - 38); g.lineTo(bx + 9, by); g.closePath();
    g.fillStyle = gray(236);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = gray(84);
    g.fillRect(bx - 10, by - 30, 20, 6);
    g.fillRect(bx - 10, by - 16, 20, 5);
    rows(g, bx - 10, by - 38, 20, 38, 2.4, 200, 0.5, 3.3);
    stipple(g, bx - 10, by - 38, 20, 38, 16, 180, 0.45, 6.6, 1);
    g.restore();
    g.strokeStyle = gray(96);
    g.lineWidth = 1;
    g.stroke();
    // lantern room, glazing and cap
    g.fillStyle = gray(48);
    g.fillRect(bx - 7, by - 47, 14, 9);
    g.fillStyle = gray(232);
    g.fillRect(bx - 5, by - 45.5, 10, 6);
    g.fillStyle = gray(60);
    g.fillRect(bx - 0.8, by - 45.5, 1.6, 6);
    stipple(g, bx - 5, by - 45.5, 10, 6, 4, 255, 0.8, 1.3, 1);
    g.beginPath();
    g.moveTo(bx - 8, by - 47); g.lineTo(bx + 8, by - 47); g.lineTo(bx, by - 53); g.closePath();
    g.fillStyle = gray(58);
    g.fill();
    grain(g, bx - 7, by - 47, 14, 9, 5, 120, 0.4, 7.2);
  }

  function hiroshima(g) {
    // The floating torii: two legs in the tide, a curved lintel, ripples and reflections.
    // water
    g.fillStyle = gray(170);
    g.fillRect(-84, -3, 168, 14);
    rows(g, -84, -3, 168, 14, 2.6, 146, 0.6, 2.2);
    stipple(g, -84, -3, 168, 14, 50, 226, 0.55, 8.1, 1);
    // reflections
    g.fillStyle = 'rgba(40,40,40,0.22)';
    g.fillRect(-25, 0, 10, 10);
    g.fillRect(15, 0, 10, 10);
    // pillars, slightly inward-leaning
    function pillar(x0, x1) {
      g.beginPath();
      g.moveTo(x0 - 5, 0); g.lineTo(x1 - 4.5, -52); g.lineTo(x1 + 4.5, -52); g.lineTo(x0 + 5, 0); g.closePath();
      g.fillStyle = gray(74);
      g.fill();
      grain(g, x0 - 5, -52, 10, 52, 14, 96, 0.5, x0);
      grain(g, x0 - 5, -52, 10, 52, 8, 52, 0.45, x0 + 3);
      stipple(g, x0 - 5, -52, 10, 52, 10, 150, 0.3, x0 * 0.7, 1);
    }
    pillar(-22, -20);
    pillar(22, 20);
    // nuki (lower tie beam)
    g.fillStyle = gray(82);
    g.fillRect(-34, -40, 68, 5);
    grain(g, -34, -40, 68, 5, 20, 110, 0.5, 1.9);
    // shimaki and the curved kasagi above it
    g.fillStyle = gray(88);
    g.beginPath();
    g.moveTo(-36, -49); g.lineTo(36, -49); g.lineTo(37, -52.5); g.lineTo(-37, -52.5); g.closePath();
    g.fill();
    grain(g, -36, -52.5, 72, 3.5, 16, 120, 0.45, 2.3);
    g.beginPath();
    g.moveTo(-41, -52);
    g.quadraticCurveTo(-20, -56, 0, -57);
    g.quadraticCurveTo(20, -56, 41, -52);
    g.lineTo(42, -60);
    g.quadraticCurveTo(20, -64.5, 0, -65);
    g.quadraticCurveTo(-20, -64.5, -42, -60);
    g.closePath();
    g.fillStyle = gray(58);
    g.fill();
    g.save();
    g.clip();
    grain(g, -42, -65, 84, 13, 30, 86, 0.5, 4.1);
    stipple(g, -42, -65, 84, 13, 20, 130, 0.3, 5.7, 1);
    g.restore();
    // plaque at the centre of the lintel
    g.fillStyle = gray(214);
    g.fillRect(-4, -60.5, 8, 7);
    g.strokeStyle = gray(50);
    g.lineWidth = 0.8;
    g.strokeRect(-4, -60.5, 8, 7);
    stipple(g, -4, -60.5, 8, 7, 4, 150, 0.5, 6.1, 1);
  }

  function okinawa(g) {
    // Subtropic shore: three curved palms with ringed trunks and fronds, over a coral shallows.
    g.fillStyle = gray(168);
    g.fillRect(-84, -4, 168, 14);
    rows(g, -84, -4, 168, 14, 2.8, 144, 0.55, 3.4);
    stipple(g, -84, -4, 168, 14, 44, 224, 0.5, 7.3, 1);
    // coral rock
    g.beginPath();
    g.moveTo(-40, 0); g.quadraticCurveTo(-30, -14, -10, -9); g.quadraticCurveTo(6, -13, 14, 0); g.closePath();
    g.fillStyle = gray(138);
    g.fill();
    stipple(g, -40, -14, 54, 14, 36, 86, 0.5, 2.6, 1);
    stipple(g, -40, -14, 54, 14, 20, 190, 0.45, 4.9, 1);
    function palm(x0, hgt, lean, seed) {
      // trunk: tapered segments, alternating ring ticks
      var steps = 10;
      for (var i = 0; i < steps; i++) {
        var t0 = i / steps, t1 = (i + 1) / steps;
        var xa = x0 + lean * t0 * t0, xb = x0 + lean * t1 * t1;
        var ya = -hgt * t0, yb = -hgt * t1;
        var wa = 5.5 - 3 * t0, wb = 5.5 - 3 * t1;
        g.fillStyle = gray(i % 2 ? 112 : 96);
        g.beginPath();
        g.moveTo(xa - wa / 2, ya); g.lineTo(xb - wb / 2, yb); g.lineTo(xb + wb / 2, yb); g.lineTo(xa + wa / 2, ya); g.closePath();
        g.fill();
        g.fillStyle = gray(146);
        g.fillRect(xa - wa / 2, ya - 0.8, wa, 0.9);
      }
      grain(g, x0 - 3, -hgt, 6 + Math.abs(lean), hgt, 16, 70, 0.4, seed);
      // crown
      var cx = x0 + lean, cy = -hgt;
      g.fillStyle = gray(60);
      g.beginPath(); g.arc(cx - 2, cy + 1.5, 1.6, 0, Math.PI * 2); g.arc(cx + 2, cy + 1, 1.6, 0, Math.PI * 2); g.fill();
      for (var f = 0; f < 8; f++) {
        var ang = -Math.PI * 0.92 + f * (Math.PI * 0.84 / 7) + (hash1(seed + f) - 0.5) * 0.2;
        var len = 24 + hash1(seed + f * 2.1) * 12;
        var ex = cx + Math.cos(ang) * len, ey = cy + Math.sin(ang) * len * 0.55 + len * 0.42;
        var mx = cx + Math.cos(ang) * len * 0.55, my = cy + Math.sin(ang) * len * 0.3;
        // frond: a curved spine with leaf ticks
        g.strokeStyle = gray(78);
        g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
        g.strokeStyle = gray(108);
        g.lineWidth = 0.9;
        g.globalAlpha = 0.6;
        g.beginPath();
        for (var q = 1; q < 7; q++) {
          var tt = q / 7;
          var px = (1 - tt) * (1 - tt) * cx + 2 * (1 - tt) * tt * mx + tt * tt * ex;
          var py = (1 - tt) * (1 - tt) * cy + 2 * (1 - tt) * tt * my + tt * tt * ey;
          g.moveTo(px, py); g.lineTo(px + (hash1(seed + f * 7 + q) - 0.5) * 6 - 2, py + 5 + hash1(seed + q + f) * 4);
        }
        g.stroke();
        g.globalAlpha = 1;
      }
      stipple(g, cx - 30, cy - 8, 60, 30, 14, 150, 0.3, seed + 5, 1);
    }
    palm(-22, 58, -7, 1.3);
    palm(8, 78, 6, 2.9);
    palm(34, 48, 9, 4.7);
  }

  var DRAW = { tokyo: tokyo, kyoto: kyoto, osaka: osaka, hokkaido: hokkaido, hiroshima: hiroshima, okinawa: okinawa };

  /* Draw every landmark near the glass. Positions are continuous in progress, so a landmark
   * is simply there, sliding with the land; the tunnel covers it between stops. */
  function draw(g, w, horizon, h, s, W, ids) {
    if (!stops) return;
    var u = h / 276;
    var baseY = horizon + h * 0.105;
    for (var i = 0; i < stops.length; i++) {
      var fn = DRAW[ids[i]];
      if (!fn) continue;
      var x = w * 0.5 + (stops[i] - s) * W * SPEED;
      if (x < -w * 0.35 || x > w * 1.35) continue;
      g.save();
      g.translate(x, baseY);
      g.scale(u, u);
      fn(g);
      g.restore();
    }
  }

  JP.landmarks = {
    configure: function (stationS, ids) { stops = stationS; drawIds = ids; },
    draw: function (g, w, horizon, h, s, W) { draw(g, w, horizon, h, s, W, drawIds); },
    SPEED: SPEED
  };
  var drawIds = null;
})();
