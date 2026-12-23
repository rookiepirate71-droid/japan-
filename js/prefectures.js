/* 「日本 — The Tourist Line」
   PREF — six stops on one monitor, printed in the current colourway.

   Classic deferred script; mounts into #mount-prefectures. No modules, no network.
   Only the opening train moves the shared destination automatically. */
(function () {
  'use strict';

  var W = 960;
  var H = 600;
  var TAU = Math.PI * 2;
  var JP = window.JP;

  if (!JP) return; // core owns window.JP and runs before every deferred component

  /* ------------------------------------------------------------------ *
   * Helpers. Greyscale is drawn with NATURAL polarity: light draws light,
   * dark draws dark. JP.dither.quantize maps luminance 1 → colors[0]
   * (lightest) and 0 → colors[3] (darkest).
   * ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Deterministic stream: a scene must never shimmer between re-inks.
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function rgbaLum(v, a) {
    var n = Math.round(clamp(v, 0, 255));
    return 'rgba(' + n + ',' + n + ',' + n + ',' + a + ')';
  }

  function grey(v) {
    var n = Math.round(clamp(v, 0, 255));
    return 'rgb(' + n + ',' + n + ',' + n + ')';
  }

  /* ------------------------------------------------------------------ *
   * Primitives
   * ------------------------------------------------------------------ */
  function fill(ctx, x, y, w, h, lum) {
    ctx.fillStyle = grey(lum);
    ctx.fillRect(x, y, w, h);
  }

  function line(ctx, x1, y1, x2, y2, lum, width) {
    ctx.strokeStyle = grey(lum);
    ctx.lineWidth = width || 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function disc(ctx, cx, cy, r, lum) {
    if (!(r > 0)) return;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = grey(lum);
    ctx.fill();
  }

  function ring(ctx, cx, cy, r, lum, width) {
    if (!(r > 0)) return;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.strokeStyle = grey(lum);
    ctx.lineWidth = width || 1;
    ctx.stroke();
  }

  function ellipse(ctx, cx, cy, rx, ry, rot, lum) {
    if (!(rx > 0 && ry > 0)) return;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
    ctx.fillStyle = grey(lum);
    ctx.fill();
  }

  function poly(ctx, pts, lum) {
    if (!pts || pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = grey(lum);
    ctx.fill();
  }

  // Catmull-Rom through the points: curved silhouettes (eaves, ridges, fronds).
  function smoothPath(ctx, pts, closed) {
    var n = pts.length;
    if (n < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    if (closed) {
      for (var i = 0; i < n; i += 1) {
        var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        ctx.bezierCurveTo(
          p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
          p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
          p2[0], p2[1]
        );
      }
      ctx.closePath();
      return;
    }
    for (var j = 1; j < n - 1; j += 1) {
      var q0 = pts[j - 1], q1 = pts[j], q2 = pts[j + 1], q3 = pts[j + 2] || pts[j + 1];
      ctx.bezierCurveTo(
        q1[0] + (q2[0] - q0[0]) / 6, q1[1] + (q2[1] - q0[1]) / 6,
        q2[0] - (q3[0] - q1[0]) / 6, q2[1] - (q3[1] - q1[1]) / 6,
        q2[0], q2[1]
      );
    }
    ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
  }

  function smoothFill(ctx, pts, lum, closed) {
    smoothPath(ctx, pts, closed);
    ctx.fillStyle = grey(lum);
    ctx.fill();
  }

  function smoothStroke(ctx, pts, lum, width, closed) {
    smoothPath(ctx, pts, closed);
    ctx.strokeStyle = grey(lum);
    ctx.lineWidth = width || 1;
    ctx.stroke();
  }

  /* ------------------------------------------------------------------ *
   * Landforms: midpoint-displacement ridges (6–7 octaves → 65–129 points)
   * and the soft hills/clouds built from them.
   * ------------------------------------------------------------------ */
  function ridge(x0, x1, yBase, amp, octaves, seed) {
    var r = rng(seed);
    var pts = [[x0, yBase], [x1, yBase]];
    var ampCur = amp;
    for (var o = 0; o < octaves; o += 1) {
      var next = [];
      for (var i = 0; i < pts.length - 1; i += 1) {
        var a = pts[i], b = pts[i + 1];
        next.push(a);
        next.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (r() * 2 - 1) * ampCur]);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
      ampCur *= 0.5;
    }
    return pts;
  }

  function hill(ctx, pts, bottomY, lum) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], bottomY);
    for (var i = 0; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[pts.length - 1][0], bottomY);
    ctx.closePath();
    ctx.fillStyle = grey(lum);
    ctx.fill();
  }

  // Closed, bumpy silhouette from summed sines — never a cluster of circles.
  function cloud(ctx, x, y, w, h, lum, seed) {
    var r = rng(seed);
    var n = 22;
    var pts = [];
    for (var i = 0; i <= n; i += 1) {
      var t = i / n;
      var bump = Math.sin(t * TAU * 1.5 + seed * 1.7) * 0.42 +
        Math.sin(t * TAU * 4.0 + seed * 2.3) * 0.22 +
        (r() - 0.5) * 0.22;
      pts.push([x + w * t, y - h * (0.30 + 0.55 * (0.5 + bump * 0.5))]);
    }
    pts.push([x + w, y + h]);
    pts.push([x, y + h]);
    smoothFill(ctx, pts, lum, true);
  }

  // Soft radial halo for sun/moon (the disc carries its glow, not a flat fill).
  function halo(ctx, x, y, r, innerLum, outerLum) {
    var g = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
    g.addColorStop(0, rgbaLum(innerLum, 0.85));
    g.addColorStop(0.35, rgbaLum(outerLum, 0.42));
    g.addColorStop(1, rgbaLum(outerLum, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function sun(ctx, x, y, r, lum, haloLum) {
    halo(ctx, x, y, r * 4.4, haloLum == null ? 235 : haloLum, 255);
    disc(ctx, x, y, r, lum);
    // a few quiet mottlings so the disc is not a flat fill
    disc(ctx, x - r * 0.3, y - r * 0.22, r * 0.22, lum - 14);
    disc(ctx, x + r * 0.28, y + r * 0.18, r * 0.16, lum - 10);
  }

  /* ------------------------------------------------------------------ *
   * Trees. Recursive branching (depth ≥ 5) with tapered limbs and
   * hundreds of small needle ellipses placed along the branches.
   * ------------------------------------------------------------------ */
  function branchShape(ctx, x0, y0, cx0, cy0, x1, y1, width, lum) {
    var left = [], right = [];
    var segs = 6;
    for (var i = 0; i <= segs; i += 1) {
      var t = i / segs;
      var px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx0 + t * t * x1;
      var py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy0 + t * t * y1;
      var dx = 2 * (1 - t) * (cx0 - x0) + 2 * t * (x1 - cx0);
      var dy = 2 * (1 - t) * (cy0 - y0) + 2 * t * (y1 - cy0);
      var L = Math.hypot(dx, dy) || 1;
      dx /= L; dy /= L;
      var wd = width * (1 - t) * (1 - t) + 0.4;
      left.push([px - dy * wd, py + dx * wd]);
      right.push([px + dy * wd, py - dx * wd]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (i = 1; i <= segs; i += 1) ctx.lineTo(left[i][0], left[i][1]);
    for (i = segs; i >= 0; i -= 1) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = grey(lum);
    ctx.fill();
  }

  // Conifer: a tapered trunk, whorled branches that droop, and needle masses.
  function conifer(ctx, x, baseY, hgt, opts) {
    opts = opts || {};
    var r = rng(opts.seed || 7);
    var tiers = opts.tiers || 7;
    var leafLum = opts.leafLum == null ? 82 : opts.leafLum;
    var trunkLum = opts.trunkLum == null ? 96 : opts.trunkLum;
    var spread = opts.spread == null ? 0.40 : opts.spread;
    var droop = opts.droop == null ? 0.35 : opts.droop;
    var needle = opts.needle == null ? 1 : opts.needle;

    ctx.strokeStyle = grey(trunkLum);
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, hgt * 0.05);
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + hgt * 0.03, baseY - hgt * 0.55, x + hgt * 0.06, baseY - hgt * 0.82);
    ctx.stroke();

    var placed = 0;
    for (var t = 0; t < tiers; t += 1) {
      var f = (t + 0.7) / tiers;
      var by = baseY - hgt * (0.10 + 0.74 * f);
      var half = hgt * spread * (1 - 0.72 * f) * (0.8 + r() * 0.4);
      var count = 5 + Math.floor(r() * 3);
      for (var i = 0; i < count; i += 1) {
        var a = Math.PI - (i / (count - 1)) * Math.PI;
        var len = half * (0.55 + r() * 0.75);
        var ex = x + Math.cos(a) * len;
        var ey = by + Math.sin(a) * len * 0.55 + hgt * droop * (0.4 + r() * 0.6);
        var cxp = x + Math.cos(a) * len * 0.5;
        var cyp = by + Math.sin(a) * len * 0.2 - hgt * 0.02;
        branchShape(ctx, x, by, cxp, cyp, ex, ey, Math.max(1, hgt * 0.012 * (1 - f)), leafLum - 30);

        var n = Math.round(6 + 10 * needle);
        for (var k = 1; k <= n; k += 1) {
          var tt = 0.35 + 0.65 * (k / n);
          var px = (1 - tt) * (1 - tt) * x + 2 * (1 - tt) * tt * cxp + tt * tt * ex;
          var py = (1 - tt) * (1 - tt) * by + 2 * (1 - tt) * tt * cyp + tt * tt * ey;
          var aa = a + (r() - 0.5) * 0.9;
          var rr = len * (0.06 + r() * 0.10);
          ellipse(
            ctx,
            px + Math.cos(aa) * rr,
            py + Math.sin(aa) * rr,
            Math.max(1, hgt * 0.022 * (0.6 + r() * 0.8)),
            Math.max(0.8, hgt * 0.008),
            aa,
            leafLum + (r() - 0.5) * 30
          );
          placed += 1;
        }
      }
    }
    return placed;
  }

  // A palm: a curved, tapered trunk and 9 bezier fronds (8–10 per palm).
  function frond(ctx, x, y, angle, len, width, lum, droop) {
    var mx = x + Math.cos(angle) * len * 0.55;
    var my = y + Math.sin(angle) * len * 0.55 + droop * 0.4;
    var tx = x + Math.cos(angle) * len;
    var ty = y + Math.sin(angle) * len + droop;
    var left = [], right = [], spine = [];
    var segs = 10;
    for (var i = 0; i <= segs; i += 1) {
      var t = i / segs;
      var px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * mx + t * t * tx;
      var py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * my + t * t * ty;
      spine.push([px, py]);
      var dx = 2 * (1 - t) * (mx - x) + 2 * t * (tx - mx);
      var dy = 2 * (1 - t) * (my - y) + 2 * t * (ty - my);
      var L = Math.hypot(dx, dy) || 1;
      dx /= L; dy /= L;
      var wd = width * (1 - t) * (1 - t) + 0.5;
      left.push([px - dy * wd, py + dx * wd]);
      right.push([px + dy * wd, py - dx * wd]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (i = 1; i <= segs; i += 1) ctx.lineTo(left[i][0], left[i][1]);
    for (i = segs; i >= 0; i -= 1) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = grey(lum);
    ctx.fill();
    ctx.strokeStyle = grey(lum - 35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(spine[0][0], spine[0][1]);
    for (i = 1; i < spine.length; i += 1) ctx.lineTo(spine[i][0], spine[i][1]);
    ctx.stroke();
  }

  function palm(ctx, x, baseY, hgt, lum, seed) {
    var r = rng(seed);
    var bend = (r() - 0.5) * hgt * 0.22;
    var segs = 12;
    var wBase = Math.max(2, hgt * 0.038);
    var wTop = wBase * 0.45;
    var left = [], right = [];
    for (var i = 0; i <= segs; i += 1) {
      var t = i / segs;
      var px = x + bend * t * t;
      var py = baseY - hgt * t;
      var tx = 2 * bend * t;
      var ty = -hgt;
      var L = Math.hypot(tx, ty) || 1;
      tx /= L; ty /= L;
      var wd = lerp(wBase, wTop, t) * 0.5;
      left.push([px - ty * wd, py + tx * wd]);
      right.push([px + ty * wd, py - tx * wd]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (i = 1; i <= segs; i += 1) ctx.lineTo(left[i][0], left[i][1]);
    for (i = segs; i >= 0; i -= 1) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = grey(lum);
    ctx.fill();

    // trunk segmentation
    ctx.strokeStyle = grey(lum - 35);
    ctx.lineWidth = 1;
    for (i = 1; i < segs; i += 1) {
      var t = i / segs;
      var px = x + bend * t * t;
      var py = baseY - hgt * t;
      var tx = 2 * bend * t;
      var ty = -hgt;
      var L2 = Math.hypot(tx, ty) || 1;
      tx /= L2; ty /= L2;
      var wd2 = lerp(wBase, wTop, t) * 0.5;
      line(ctx, px - ty * wd2, py + tx * wd2, px + ty * wd2, py - tx * wd2, lum - 35, 1);
    }

    var cx = x + bend;
    var cy = baseY - hgt;
    var n = 9;
    for (var f = 0; f < n; f += 1) {
      var a = -Math.PI * 0.85 + (f / (n - 1)) * Math.PI * 0.85;
      var len = hgt * (0.19 + 0.13 * Math.sin(((f + 0.5) / n) * Math.PI)) * (0.85 + r() * 0.3);
      frond(ctx, cx, cy, a, len, Math.max(2, hgt * 0.024), lum + 22, hgt * (0.10 + r() * 0.10));
    }
    for (var c = 0; c < 3; c += 1) {
      disc(ctx, cx + (r() - 0.5) * hgt * 0.06, cy + hgt * 0.02 + r() * hgt * 0.03, Math.max(1.5, hgt * 0.012), lum - 45);
    }
  }

  /* ------------------------------------------------------------------ *
   * Architecture bits shared by several scenes.
   * ------------------------------------------------------------------ */
  /* Hard budgets. Every scene loop is bounded by data, but a step counter
     turns a stalled loop into a catchable error instead of a frozen tab. */
  var steps = 0;
  var STEP_LIMIT = 200000;
  function step() {
    steps += 1;
    if (steps > STEP_LIMIT) throw new Error('scene step budget exhausted');
    return true;
  }

  function windows(ctx, x, y, w, h, cols, rows, seed, litProb, litLum) {
    cols = Math.max(1, Math.min(240, Math.round(cols) || 1));
    rows = Math.max(1, Math.min(240, Math.round(rows) || 1));
    var r = rng(seed);
    var cw = w / cols;
    var chh = h / rows;
    var pad = Math.min(cw, chh) * 0.24;
    for (var i = 0; i < cols; i += 1) {
      for (var j = 0; j < rows; j += 1) {
        step();
        if (r() > litProb) continue;
        var ww = Math.max(1, cw * pad);
        var wh = Math.max(1, chh * pad);
        fill(
          ctx,
          x + i * cw + (cw - ww) / 2,
          y + j * chh + (chh - wh) / 2,
          ww,
          wh,
          litLum + (r() - 0.5) * 26
        );
      }
    }
  }

  // A roof with concave flanks and upturned eave tips (bezier).
  // The horn grows out of the roof corner and returns inside the eave, so it
  // stays attached. Every offset scales with the backing w/h (reach 0.010·w,
  // rise 0.022·h), preserving the same curl at monitor and postcard sizes.
  function eaveTip(ctx, x, y, dir, lum, edge, w, h) {
    ctx.beginPath();
    ctx.moveTo(x - dir * 0.004 * w, y + 0.002 * h);
    ctx.lineTo(x, y);
    ctx.bezierCurveTo(
      x + dir * 0.002 * w, y - 0.002 * h,
      x + dir * 0.010 * w, y - 0.010 * h,
      x + dir * 0.008 * w, y - 0.022 * h
    );
    ctx.bezierCurveTo(
      x + dir * 0.004 * w, y - 0.014 * h,
      x + dir * 0.002 * w, y - 0.004 * h,
      x - dir * 0.004 * w, y + 0.002 * h
    );
    ctx.closePath();
    ctx.fillStyle = grey(lum);
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = grey(edge);
      ctx.lineWidth = Math.max(0.65, 1.0 * (w / 960));
      ctx.stroke();
    }
  }

  function drawRoof(ctx, cx, yEave, bw, roofW, roofH, roofLum, ridgeLum, w, h) {
    var halfE = roofW / 2;
    var halfB = bw / 2;
    ctx.beginPath();
    ctx.moveTo(cx - halfE, yEave);
    ctx.bezierCurveTo(
      cx - halfE * 0.95, yEave - roofH * 0.35,
      cx - halfB * 1.15, yEave - roofH * 0.75,
      cx - halfB * 0.62, yEave - roofH * 0.95
    );
    ctx.lineTo(cx + halfB * 0.62, yEave - roofH * 0.95);
    ctx.bezierCurveTo(
      cx + halfB * 1.15, yEave - roofH * 0.75,
      cx + halfE * 0.95, yEave - roofH * 0.35,
      cx + halfE, yEave
    );
    ctx.bezierCurveTo(
      cx + halfE * 0.60, yEave + roofH * 0.12,
      cx - halfE * 0.60, yEave + roofH * 0.12,
      cx - halfE, yEave
    );
    ctx.closePath();
    ctx.fillStyle = grey(roofLum);
    ctx.fill();
    if (ridgeLum) line(ctx, cx - halfB * 0.62, yEave - roofH * 0.95, cx + halfB * 0.62, yEave - roofH * 0.95, ridgeLum, 2);
    eaveTip(ctx, cx - halfE, yEave, -1, roofLum - 6, 140, w, h);
    eaveTip(ctx, cx + halfE, yEave, 1, roofLum - 6, 140, w, h);
  }

  function fish(ctx, x, y, len, dir, lum) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.5, len * 0.22, 0, 0, TAU);
    ctx.fillStyle = grey(lum);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(len * 0.45, 0);
    ctx.lineTo(len * 0.78, -len * 0.24);
    ctx.lineTo(len * 0.78, len * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   * TOKYO — night skyline, lattice tower, moon.
   * ------------------------------------------------------------------ */
  function sceneTokyo(ctx, w, h) {
    var X = function (v) { return v * w; };
    var Y = function (v) { return v * h; };

    // night sky, lighter at the horizon (city glow)
    var sky = ctx.createLinearGradient(0, 0, 0, Y(0.82));
    sky.addColorStop(0, grey(16));
    sky.addColorStop(0.55, grey(28));
    sky.addColorStop(1, grey(54));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Y(0.84));

    // moon with halo
    var mx = X(0.80), my = Y(0.145), mr = Math.min(w, h) * 0.052;
    halo(ctx, mx, my, mr * 4.6, 150, 255);
    disc(ctx, mx, my, mr, 246);
    disc(ctx, mx - mr * 0.30, my - mr * 0.20, mr * 0.22, 226);
    disc(ctx, mx + mr * 0.26, my + mr * 0.16, mr * 0.15, 230);
    disc(ctx, mx + mr * 0.04, my - mr * 0.46, mr * 0.11, 232);

    // a few stars
    var sr = rng(901);
    for (var s = 0; s < 46; s += 1) {
      var sx = sr() * w;
      var sy = sr() * Y(0.55);
      if (Math.hypot(sx - mx, sy - my) < mr * 2.6) continue;
      disc(ctx, sx, sy, 0.7 + sr() * 1.2, 190 + sr() * 50);
    }

    // far skyline — low towers, sparse windows
    var fr = rng(11);
    var bx = -0.02 * w;
    var far = [];
    while (bx < w * 1.02) {
      step();
      var bw = (0.026 + fr() * 0.042) * w;
      var bh = (0.05 + fr() * 0.20) * h;
      far.push({ x: bx, w: bw, h: bh, top: Y(0.70) - bh, lum: 34 + fr() * 12 });
      bx += bw + (0.004 + fr() * 0.010) * w;
    }
    for (var f = 0; f < far.length; f += 1) {
      var b = far[f];
      fill(ctx, b.x, b.top, b.w, Y(0.70) - b.top, b.lum);
      windows(ctx, b.x + b.w * 0.12, b.top + b.h * 0.10, b.w * 0.76, b.h * 0.80,
        Math.max(2, Math.round(b.w / (0.011 * w))), Math.max(3, Math.round(b.h / (0.030 * h))),
        700 + f, 0.20, 205);
      if (f % 7 === 0) { // antenna or vent on a far roof
        line(ctx, b.x + b.w * 0.5, b.top, b.x + b.w * 0.5, b.top - 0.02 * h, 120, 1);
        line(ctx, b.x + b.w * 0.44, b.top - 0.014 * h, b.x + b.w * 0.56, b.top - 0.014 * h, 120, 1);
      }
    }

    // ---- Tokyo Tower: two legs converging, X cross-bracing, decks, antenna
    var tx = X(0.47);
    var baseY = Y(0.80);
    var topY = Y(0.135);
    var baseHalf = 0.062 * w;
    var topHalf = 0.006 * w;
    var legIn = 0.42;

    function halfAt(t) { return lerp(baseHalf, topHalf, Math.pow(t, 1.12)); }
    function yAt(t) { return lerp(baseY, topY, t); }

    // outer silhouette and inner chords
    ctx.strokeStyle = grey(150);
    ctx.lineWidth = Math.max(1, w * 0.0018);
    ctx.beginPath();
    ctx.moveTo(tx - baseHalf, baseY);
    for (var s = 0; s <= 40; s += 1) ctx.lineTo(tx - halfAt(s / 40), yAt(s / 40));
    for (s = 40; s >= 0; s -= 1) ctx.lineTo(tx + halfAt(s / 40), yAt(s / 40));
    ctx.stroke();

    ctx.lineWidth = Math.max(0.8, w * 0.0012);
    ctx.beginPath();
    ctx.moveTo(tx - baseHalf * legIn, baseY);
    for (s = 0; s <= 40; s += 1) ctx.lineTo(tx - halfAt(s / 40) * legIn, yAt(s / 40));
    for (s = 40; s >= 0; s -= 1) ctx.lineTo(tx + halfAt(s / 40) * legIn, yAt(s / 40));
    ctx.stroke();

    // X cross-bracing + horizontal chords, 30 stations
    var lw = Math.max(0.7, w * 0.0011);
    for (var k = 0; k < 30; k += 1) {
      var t0 = k / 30, t1 = (k + 1) / 30;
      var y0 = yAt(t0), y1 = yAt(t1);
      var hw0 = halfAt(t0), hw1 = halfAt(t1);
      line(ctx, tx - hw0, y0, tx - hw0 * legIn, y0, 150, lw);
      line(ctx, tx + hw0 * legIn, y0, tx + hw0, y0, 150, lw);
      if (k % 2 === 0) {
        line(ctx, tx - hw0, y0, tx + hw1, y1, 150, lw);
        line(ctx, tx + hw0, y0, tx - hw1, y1, 150, lw);
      } else {
        line(ctx, tx - hw0, y0, tx - hw1, y1, 150, lw);
        line(ctx, tx + hw0, y0, tx + hw1, y1, 150, lw);
      }
    }

    // observation decks with railings
    var decks = [0.30, 0.55, 0.86];
    for (var d = 0; d < decks.length; d += 1) {
      var t = decks[d];
      var dw = halfAt(t) * 1.5 + 0.006 * w;
      var dy = yAt(t);
      fill(ctx, tx - dw, dy - 0.008 * h, dw * 2, 0.016 * h, 196);
      line(ctx, tx - dw, dy - 0.011 * h, tx + dw, dy - 0.011 * h, 214, 1.4);
      line(ctx, tx - dw, dy - 0.018 * h, tx + dw, dy - 0.018 * h, 214, 1.4);
      for (var px = -1; px <= 1; px += 1) {
        var xx = tx + px * dw * 0.8;
        line(ctx, xx, dy - 0.018 * h, xx, dy - 0.011 * h, 170, 1);
      }
    }

    // antenna mast with cross-bars and a lit tip
    line(ctx, tx, topY, tx, topY - 0.10 * h, 176, Math.max(1.4, w * 0.0018));
    for (var ab = 1; ab <= 3; ab += 1) {
      var ay = topY - ab * 0.028 * h;
      line(ctx, tx - 0.013 * w, ay, tx + 0.013 * w, ay, 176, 1.4);
    }
    disc(ctx, tx, topY - 0.108 * h, 0.007 * w, 250);

    // tower base plaza
    fill(ctx, tx - 0.10 * w, baseY - 0.012 * h, 0.20 * w, 0.024 * h, 58);

    // near skyline — taller, denser lights, drawn in front of the tower base
    var nr = rng(77);
    var nx = -0.02 * w;
    var near = [];
    while (nx < w * 1.02) {
      step();
      var nw = (0.045 + nr() * 0.060) * w;
      var nh = (0.10 + nr() * 0.24) * h;
      near.push({ x: nx, w: nw, h: nh, top: Y(0.90) - nh });
      nx += nw + 0.006 * w;
    }
    for (var g = 0; g < near.length; g += 1) {
      var b2 = near[g];
      fill(ctx, b2.x, b2.top, b2.w, Y(0.90) - b2.top, 20 + nr() * 8);
      windows(ctx, b2.x + b2.w * 0.10, b2.top + b2.h * 0.08, b2.w * 0.80, b2.h * 0.84,
        Math.max(3, Math.round(b2.w / (0.012 * w))), Math.max(4, Math.round(b2.h / (0.026 * h))),
        1200 + g, 0.46, 240);
      if (g % 5 === 0) { // rooftop tank
        ctx.save();
        ctx.translate(b2.x + b2.w * 0.5, b2.top);
        ctx.fillStyle = grey(34);
        ctx.fillRect(-0.012 * w, -0.030 * h, 0.024 * w, 0.030 * h);
        ctx.beginPath();
        ctx.ellipse(0, -0.030 * h, 0.012 * w, 0.006 * h, 0, 0, TAU);
        ctx.fillStyle = grey(48);
        ctx.fill();
        ctx.restore();
      } else if (g % 4 === 0) { // antenna mast
        line(ctx, b2.x + b2.w * 0.5, b2.top, b2.x + b2.w * 0.5, b2.top - 0.05 * h, 90, 1.4);
        line(ctx, b2.x + b2.w * 0.44, b2.top - 0.035 * h, b2.x + b2.w * 0.56, b2.top - 0.035 * h, 90, 1.2);
      }
    }

    // street level and scattered lights
    fill(ctx, 0, Y(0.945), w, h * 0.055, 12);
    line(ctx, 0, Y(0.938), w, Y(0.938), 110, 1.6);
    var lt = rng(555);
    for (var li = 0; li < 60; li += 1) {
      var lx2 = lt() * w;
      var ly2 = Y(0.940) + lt() * h * 0.045;
      disc(ctx, lx2, ly2, 0.8 + lt() * 1.8, 220 + lt() * 35);
    }
    // a few aircraft/stray lights above the rooftops
    for (var ai = 0; ai < 14; ai += 1) {
      disc(ctx, lt() * w, lt() * Y(0.60), 1.0 + lt() * 1.6, 230);
    }
  }

  /* ------------------------------------------------------------------ *
   * KYOTO — five-tier Yasaka pagoda, stone lantern, pines.
   * ------------------------------------------------------------------ */
  function sceneKyoto(ctx, w, h) {
    var X = function (v) { return v * w; };
    var Y = function (v) { return v * h; };

    // pale morning sky
    var sky = ctx.createLinearGradient(0, 0, 0, Y(0.86));
    sky.addColorStop(0, grey(250));
    sky.addColorStop(1, grey(231));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Y(0.90));

    cloud(ctx, X(0.05), Y(0.10), w * 0.34, h * 0.11, 226, 31);
    cloud(ctx, X(0.60), Y(0.18), w * 0.30, h * 0.09, 232, 32);

    // three ridges behind the temple
    hill(ctx, ridge(-0.05 * w, 1.05 * w, Y(0.72), 0.09 * h, 7, 41), Y(1.02), 206);
    hill(ctx, ridge(-0.05 * w, 1.05 * w, Y(0.82), 0.07 * h, 7, 42), Y(1.04), 182);
    hill(ctx, ridge(-0.05 * w, 1.05 * w, Y(0.90), 0.05 * h, 7, 43), Y(1.06), 158);

    // ---- Yasaka-style five-tier pagoda
    var cx = X(0.50);
    var y = Y(0.985);
    var tiers = 5;
    // bottom tier first, so the widest story sits at the stone forecourt
    for (var i = 0; i < tiers; i += 1) {
      var f = 1 - i * 0.145;
      var bw = 0.235 * w * f;
      var bodyH = 0.050 * h;
      var roofH = 0.072 * h;
      var bodyTop = y - bodyH;

      // body: dark timber with plank lines
      fill(ctx, cx - bw / 2, bodyTop, bw, bodyH, 92);
      for (var px = 1; px < 8; px += 1) {
        line(ctx, cx - bw / 2 + (bw * px) / 8, bodyTop + 1, cx - bw / 2 + (bw * px) / 8, bodyTop + bodyH - 1, 70, 1);
      }
      // balcony railing under the eave
      line(ctx, cx - bw / 2 - 0.012 * w, y - 0.014 * h, cx + bw / 2 + 0.012 * w, y - 0.014 * h, 58, 2);
      for (var post = 0; post < 9; post += 1) {
        var pxx = cx - bw / 2 + (bw * post) / 8;
        line(ctx, pxx, y - 0.014 * h, pxx, y - 0.002 * h, 58, 1.2);
      }

      // roof: curved, upturned eaves, ridge highlight
      drawRoof(ctx, cx, bodyTop, bw, bw * 1.42, roofH, 44, 132, w, h);

      y = bodyTop - roofH;
    }

    // sōrin: pole, rings, flame
    line(ctx, cx, y, cx, y - 0.088 * h, 72, 3);
    for (var r2 = 0; r2 < 6; r2 += 1) {
      ring(ctx, cx, y - 0.014 * h - r2 * 0.011 * h, 0.010 * w * (1 - r2 * 0.12), 205, 2.4);
    }
    // flame finial
    ctx.beginPath();
    ctx.moveTo(cx, y - 0.104 * h);
    ctx.bezierCurveTo(cx + 0.014 * w, y - 0.088 * h, cx + 0.010 * w, y - 0.074 * h, cx, y - 0.066 * h);
    ctx.bezierCurveTo(cx - 0.012 * w, y - 0.078 * h, cx - 0.012 * w, y - 0.092 * h, cx, y - 0.104 * h);
    ctx.closePath();
    ctx.fillStyle = grey(232);
    ctx.fill();

    // ---- stone lantern with a curved roof and a light window
    var lx = X(0.80), ly = Y(0.985);
    fill(ctx, lx - 0.048 * w, ly - 0.022 * h, 0.096 * w, 0.022 * h, 168);
    fill(ctx, lx - 0.016 * w, ly - 0.112 * h, 0.032 * w, 0.090 * h, 206);
    fill(ctx, lx - 0.032 * w, ly - 0.158 * h, 0.064 * w, 0.046 * h, 192);
    fill(ctx, lx - 0.018 * w, ly - 0.146 * h, 0.036 * w, 0.026 * h, 252);
    // curved roof
    ctx.beginPath();
    ctx.moveTo(lx - 0.046 * w, ly - 0.158 * h);
    ctx.bezierCurveTo(lx - 0.030 * w, ly - 0.205 * h, lx + 0.030 * w, ly - 0.205 * h, lx + 0.046 * w, ly - 0.158 * h);
    ctx.lineTo(lx + 0.036 * w, ly - 0.150 * h);
    ctx.bezierCurveTo(lx + 0.018 * w, ly - 0.182 * h, lx - 0.018 * w, ly - 0.182 * h, lx - 0.036 * w, ly - 0.150 * h);
    ctx.closePath();
    ctx.fillStyle = grey(168);
    ctx.fill();
    line(ctx, lx - 0.040 * w, ly - 0.176 * h, lx + 0.040 * w, ly - 0.176 * h, 224, 1.6);
    disc(ctx, lx, ly - 0.212 * h, 0.011 * w, 196);

    // ---- pines with clustered needle masses
    conifer(ctx, X(0.045), Y(1.00), 0.30 * h, { seed: 5, tiers: 7, spread: 0.42, droop: 0.30, leafLum: 88, trunkLum: 104 });
    conifer(ctx, X(0.935), Y(1.01), 0.24 * h, { seed: 6, tiers: 6, spread: 0.40, droop: 0.28, leafLum: 96, trunkLum: 110 });
    conifer(ctx, X(0.115), Y(1.04), 0.18 * h, { seed: 7, tiers: 5, spread: 0.46, droop: 0.32, leafLum: 92, trunkLum: 108 });

    // ---- stone path across the foreground
    poly(ctx, [
      [0, Y(1.05)], [X(0.10), Y(0.975)], [X(0.21), Y(0.955)], [X(0.33), Y(0.985)],
      [X(0.42), Y(1.05)]
    ], 222);
    for (var jt = 0; jt < 5; jt += 1) {
      var t0 = jt / 5;
      line(
        ctx,
        lerp(0, X(0.42), t0) - 0.02 * w,
        lerp(Y(1.05), Y(0.975), t0),
        lerp(0, X(0.42), t0) + 0.02 * w,
        lerp(Y(1.05), Y(0.955), t0),
        196,
        1.4
      );
    }
    poly(ctx, [
      [X(0.58), Y(1.05)], [X(0.66), Y(1.00)], [X(0.80), Y(1.015)], [X(0.90), Y(1.06)]
    ], 214);
  }

  /* ------------------------------------------------------------------ *
   * OSAKA — five-tier keep, white walls, dark curved roofs, moat.
   * ------------------------------------------------------------------ */
  function sceneOsaka(ctx, w, h) {
    var X = function (v) { return v * w; };
    var Y = function (v) { return v * h; };

    // Sky: pale along the very top edge, then a deep cloud bank drops the sky
    // behind the keep to 198→164 so the white plaster faces (240–248), their
    // grey shading and ink outlines read as one connected building.
    var sky = ctx.createLinearGradient(0, 0, 0, Y(0.86));
    sky.addColorStop(0, grey(242));
    sky.addColorStop(0.045, grey(226));
    sky.addColorStop(0.10, grey(198));
    sky.addColorStop(0.22, grey(188));
    sky.addColorStop(0.45, grey(180));
    sky.addColorStop(0.70, grey(172));
    sky.addColorStop(1, grey(164));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Y(0.86));

    // Cloud banks: closed bumpy silhouettes (summed sines, never circle
    // clusters). Each layer's flat underside is tucked behind the layer below;
    // the lowest bank meets the moat, so no straight cloud base is left showing.
    cloud(ctx, -0.05 * w, Y(0.294), w * 0.62, h * 0.126, 199, 21);
    cloud(ctx, X(0.44), Y(0.294), w * 0.62, h * 0.126, 197, 22);
    cloud(ctx, -0.06 * w, Y(0.516), w * 0.62, h * 0.234, 171, 23);
    cloud(ctx, X(0.44), Y(0.516), w * 0.62, h * 0.234, 167, 24);

    sun(ctx, X(0.80), Y(0.14), Math.min(w, h) * 0.048, 252, 238);

    // distant low city at the foot of the keep
    var dr = rng(31);
    var dx = -0.03 * w;
    while (dx < w * 1.02) {
      step();
      var dw = (0.035 + dr() * 0.050) * w;
      var dh = (0.04 + dr() * 0.10) * h;
      fill(ctx, dx, Y(0.70) - dh, dw, dh, 112);
      windows(ctx, dx + dw * 0.15, Y(0.70) - dh + dh * 0.15, dw * 0.70, dh * 0.70,
        Math.max(2, Math.round(dw / (0.020 * w))), Math.max(2, Math.round(dh / (0.040 * h))),
        2100 + Math.round(dx), 0.30, 200);
      dx += dw + 0.008 * w;
    }

    // ---- castle
    var cx = w / 2;

    function drawTier(bodyTop, bodyH, bw, roofW, roofH) {
      var x0 = cx - bw / 2;
      // white plaster, lit from the left and turning to a restrained grey at
      // the right. Keep most of each wall above 0.8 luminance: the silhouette
      // must remain a connected white keep after the Bayer pass.
      var grad = ctx.createLinearGradient(x0, 0, x0 + bw, 0);
      grad.addColorStop(0, grey(248));
      grad.addColorStop(0.48, grey(246));
      grad.addColorStop(0.78, grey(240));
      grad.addColorStop(1, grey(224));
      ctx.fillStyle = grad;
      ctx.fillRect(x0, bodyTop, bw, bodyH);
      // A short mid-grey eave-shadow band gives the plaster depth without
      // darkening the whole storey; the long walls remain visibly white.
      var band = ctx.createLinearGradient(0, bodyTop, 0, bodyTop + bodyH * 0.28);
      band.addColorStop(0, rgbaLum(112, 0.46));
      band.addColorStop(0.50, rgbaLum(112, 0.20));
      band.addColorStop(1, rgbaLum(112, 0));
      ctx.fillStyle = band;
      ctx.fillRect(x0, bodyTop, bw, bodyH * 0.28);
      // Slit windows (loop-hole openings) across the otherwise unbroken plaster;
      // omit full-width floor stripes here so each tier reads as a white wall,
      // not another dark roof band after quantisation.
      var wn = Math.max(3, Math.round(bw / (0.046 * w)));
      for (var wi = 0; wi < wn; wi += 1) {
        var ww2 = bw * 0.044;
        var wx = x0 + bw * (0.13 + 0.74 * (wi / (wn - 1))) - ww2 / 2;
        fill(ctx, wx, bodyTop + bodyH * 0.58, ww2, bodyH * 0.26, 62);
      }
      // ink outline: the keep reads as a drawn building against the dark sky
      ctx.strokeStyle = grey(38);
      ctx.lineWidth = Math.max(1.4, w * 0.0022);
      ctx.strokeRect(x0, bodyTop, bw, bodyH);
      // railing shadow under the eave
      line(ctx, x0 - 0.012 * w, bodyTop, x0 + bw + 0.012 * w, bodyTop, 96, 2.4);
      drawRoof(ctx, cx, bodyTop, bw, roofW, roofH, 42, 128, w, h);
      // ridge-end fish ornaments
      fish(ctx, cx - roofW / 2 + 0.006 * w, bodyTop - roofH * 0.58, 0.020 * w, -1, 246);
      fish(ctx, cx + roofW / 2 - 0.006 * w, bodyTop - roofH * 0.58, 0.020 * w, 1, 246);
    }

    // sloped stone base with visible block courses
    var baseTop = Y(0.615);
    var baseBot = Y(0.745);
    var baseHalf = 0.26 * w;
    var basePts = [
      [cx - baseHalf * 0.86, baseTop + 0.018 * h],
      [cx - baseHalf * 0.45, baseTop - 0.010 * h],
      [cx, baseTop - 0.014 * h],
      [cx + baseHalf * 0.45, baseTop - 0.010 * h],
      [cx + baseHalf * 0.86, baseTop + 0.018 * h],
      [cx + baseHalf * 1.00, baseBot],
      [cx - baseHalf * 1.00, baseBot]
    ];
    var baseGrad = ctx.createLinearGradient(0, baseTop - 0.014 * h, 0, baseBot);
    baseGrad.addColorStop(0, grey(156));
    baseGrad.addColorStop(1, grey(130));
    ctx.beginPath();
    ctx.moveTo(basePts[0][0], basePts[0][1]);
    for (var b0 = 1; b0 < basePts.length; b0 += 1) ctx.lineTo(basePts[b0][0], basePts[b0][1]);
    ctx.closePath();
    ctx.fillStyle = baseGrad;
    ctx.fill();
    // block courses, clipped to the sloped face so no joint leaks onto the sky
    ctx.save();
    ctx.clip();
    var row = 0;
    for (var yy = baseTop + 0.02 * h; yy < baseBot; yy += 0.016 * h) {
      line(ctx, cx - baseHalf * 1.02, yy, cx + baseHalf * 1.02, yy, 100, Math.max(1, 1.4 * (w / 960)));
      var off = (row % 2) * 0.030 * w;
      for (var xx = -baseHalf * 0.98 + off; xx < baseHalf * 0.98; xx += 0.075 * w) {
        line(ctx, cx + xx, yy - 0.016 * h, cx + xx, yy + 0.016 * h, 110, Math.max(1, 1.0 * (w / 960)));
      }
      row += 1;
    }
    ctx.restore();
    // stone coping along the top of the base, and the ink edge of the plinth
    smoothStroke(ctx, basePts.slice(0, 5), 198, Math.max(1.4, 2.2 * (w / 960)), false);
    ctx.beginPath();
    ctx.moveTo(basePts[0][0], basePts[0][1]);
    for (var b1 = 1; b1 < basePts.length; b1 += 1) ctx.lineTo(basePts[b1][0], basePts[b1][1]);
    ctx.closePath();
    ctx.strokeStyle = grey(40);
    ctx.lineWidth = Math.max(1.6, w * 0.0024);
    ctx.stroke();

    // five tiers, bottom to top
    drawTier(Y(0.560), 0.055 * h, 0.36 * w, 0.46 * w, 0.055 * h);
    drawTier(Y(0.445), 0.055 * h, 0.29 * w, 0.39 * w, 0.055 * h);
    drawTier(Y(0.330), 0.055 * h, 0.23 * w, 0.33 * w, 0.055 * h);
    drawTier(Y(0.215), 0.055 * h, 0.18 * w, 0.26 * w, 0.055 * h);
    drawTier(Y(0.100), 0.055 * h, 0.13 * w, 0.20 * w, 0.055 * h);

    // finial: mast and a dark shachihoko knob standing against the pale top sky
    line(ctx, cx, Y(0.050), cx, Y(0.024), 58, 3);
    disc(ctx, cx, Y(0.024), 0.0115 * w, 52);
    disc(ctx, cx - 0.0038 * w, Y(0.024) - 0.0038 * w, 0.0038 * w, 196);

    // ---- moat and inverted reflection (water starts at the foot of the base)
    var waterY = baseBot;
    var wg = ctx.createLinearGradient(0, waterY, 0, h);
    wg.addColorStop(0, grey(152));
    wg.addColorStop(0.40, grey(120));
    wg.addColorStop(1, grey(84));
    ctx.fillStyle = wg;
    ctx.fillRect(0, waterY, w, h - waterY);

    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(0, waterY * 2);
    ctx.scale(1, -1);
    poly(ctx, basePts, 138);
    drawTier(Y(0.560), 0.055 * h, 0.36 * w, 0.46 * w, 0.055 * h);
    drawTier(Y(0.445), 0.055 * h, 0.29 * w, 0.39 * w, 0.055 * h);
    drawTier(Y(0.330), 0.055 * h, 0.23 * w, 0.33 * w, 0.055 * h);
    drawTier(Y(0.215), 0.055 * h, 0.18 * w, 0.26 * w, 0.055 * h);
    drawTier(Y(0.100), 0.055 * h, 0.13 * w, 0.20 * w, 0.055 * h);
    ctx.restore();

    // ripples break the reflection up
    var rr = rng(5);
    for (var i = 0; i < 30; i += 1) {
      var yy2 = waterY + (h - waterY) * (0.04 + rr() * 0.92);
      var len2 = (0.10 + rr() * 0.55) * w;
      var xx2 = rr() * (w - len2);
      var amp = 1.5 + rr() * 4;
      var pts = [];
      var segs = 6;
      for (var s2 = 0; s2 <= segs; s2 += 1) {
        var t2 = s2 / segs;
        pts.push([
          xx2 + len2 * t2,
          yy2 + Math.sin(t2 * TAU * 1.5 + rr() * 6) * amp + Math.sin(t2 * TAU * 4 + 1.7) * amp * 0.4
        ]);
      }
      smoothStroke(ctx, pts, rr() > 0.45 ? 196 : 150, Math.max(1, 1.6 * (w / 960)), false);
    }
    line(ctx, 0, waterY, w, waterY, 206, 2.4);
  }

  /* ------------------------------------------------------------------ *
   * HIROSHIMA — Itsukushima Myōjin torii in the sea.
   * ------------------------------------------------------------------ */
  function sceneHiroshima(ctx, w, h) {
    var X = function (v) { return v * w; };
    var Y = function (v) { return v * h; };

    var sky = ctx.createLinearGradient(0, 0, 0, Y(0.70));
    sky.addColorStop(0, grey(240));
    sky.addColorStop(1, grey(224));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Y(0.78));

    sun(ctx, X(0.74), Y(0.16), Math.min(w, h) * 0.050, 252, 236);

    // distant Misen ridge, two faded layers
    hill(ctx, ridge(-0.10 * w, 1.10 * w, Y(0.56), 0.10 * h, 7, 61), Y(0.90), 190);
    hill(ctx, ridge(-0.10 * w, 1.10 * w, Y(0.60), 0.08 * h, 7, 62), Y(0.95), 168);

    // sea
    var waterY = Y(0.60);
    var wg = ctx.createLinearGradient(0, waterY, 0, h);
    wg.addColorStop(0, grey(168));
    wg.addColorStop(0.45, grey(140));
    wg.addColorStop(1, grey(104));
    ctx.fillStyle = wg;
    ctx.fillRect(0, waterY, w, h - waterY);

    // far tide lines on the horizon, behind the gate
    line(ctx, 0, waterY, w, waterY, 214, Math.max(1.4, 2.6 * (w / 960)));
    line(ctx, 0, Y(0.588), w, Y(0.588), 186, Math.max(1, 1.4 * (w / 960)));
    line(ctx, 0, Y(0.614), w, Y(0.614), 186, Math.max(1, 1.4 * (w / 960)));

    // ---- the torii: the pillars are planted in the sea at baseY, which is the
    // water line every reflection below is mirrored about (not the horizon)
    var baseY = Y(0.705);
    var pxTop = Y(0.205);
    var xP = [X(0.360), X(0.640)];
    var xT = [X(0.410), X(0.590)];
    var wB = 0.052 * w;
    var wT = 0.022 * w;

    function pillar(i) {
      var xb = xP[i], xt = xT[i];
      poly(ctx, [
        [xb - wB / 2, baseY], [xt - wT / 2, pxTop],
        [xt + wT / 2, pxTop], [xb + wB / 2, baseY]
      ], 48);
      // lit edge and shadow edge
      line(ctx, xb - wB / 2, baseY, xt - wT / 2, pxTop, 120, Math.max(1.2, 2.4 * (w / 960)));
      line(ctx, xb + wB / 2, baseY, xt + wT / 2, pxTop, 24, Math.max(1.2, 2.4 * (w / 960)));
      // wet foot band where the pillar enters the tide
      fill(ctx, xb - wB / 2 - 0.003 * w, baseY - 0.018 * h, wB + 0.006 * w, 0.018 * h, 30);
    }
    pillar(0);
    pillar(1);

    // kasagi: the top lintel in Myōjin form — a "smile" curve whose ends sweep
    // UP above the centre (top edge rises from 0.165 mid-span to 0.130 at the
    // ends, the bottom edge from 0.221 to 0.176), slanted end faces, oversailing
    // both pillars.
    function kasagi() {
      ctx.beginPath();
      ctx.moveTo(X(0.246), Y(0.130));
      ctx.bezierCurveTo(X(0.370), Y(0.176), X(0.630), Y(0.176), X(0.754), Y(0.130));
      ctx.lineTo(X(0.766), Y(0.176));
      ctx.bezierCurveTo(X(0.640), Y(0.236), X(0.360), Y(0.236), X(0.234), Y(0.176));
      ctx.closePath();
      ctx.fillStyle = grey(50);
      ctx.fill();
      // rim light riding the top curve
      ctx.beginPath();
      ctx.moveTo(X(0.268), Y(0.143));
      ctx.bezierCurveTo(X(0.388), Y(0.191), X(0.612), Y(0.191), X(0.732), Y(0.143));
      ctx.strokeStyle = grey(152);
      ctx.lineWidth = Math.max(1.4, 2.2 * (w / 960));
      ctx.stroke();
    }

    // shimaki: the second lintel, seated flush under the kasagi's curve
    function shimaki() {
      ctx.beginPath();
      ctx.moveTo(X(0.312), Y(0.203));
      ctx.quadraticCurveTo(X(0.500), Y(0.240), X(0.688), Y(0.203));
      ctx.lineTo(X(0.688), Y(0.226));
      ctx.quadraticCurveTo(X(0.500), Y(0.262), X(0.312), Y(0.226));
      ctx.closePath();
      ctx.fillStyle = grey(54);
      ctx.fill();
    }
    kasagi();
    shimaki();

    // nuki: the tie beam between the pillars
    ctx.beginPath();
    ctx.moveTo(X(0.330), Y(0.352));
    ctx.quadraticCurveTo(X(0.500), Y(0.336), X(0.670), Y(0.352));
    ctx.lineTo(X(0.670), Y(0.374));
    ctx.quadraticCurveTo(X(0.500), Y(0.358), X(0.330), Y(0.374));
    ctx.closePath();
    ctx.fillStyle = grey(56);
    ctx.fill();

    // gakuzuka: the central strut between nuki and the shimaki
    poly(ctx, [
      [X(0.484), Y(0.374)], [X(0.516), Y(0.374)],
      [X(0.516), Y(0.238)], [X(0.484), Y(0.238)]
    ], 62);
    line(ctx, X(0.484), Y(0.238), X(0.516), Y(0.238), 140, Math.max(1.2, 2 * (w / 960)));

    // ---- reflection: mirrored about the water line at the pillar bases, so the
    // legs enter the sea and their image starts exactly where they meet it.
    // (The lintels sit above 0.41h, so their mirrored image lies below the
    // frame at every aspect; only the shafts are in view.)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, baseY, w, h - baseY);
    ctx.clip();
    ctx.globalAlpha = 0.50;
    ctx.translate(0, baseY * 2);
    ctx.scale(1, -1);
    pillar(0);
    pillar(1);
    ctx.restore();

    // water tone at any depth, so ripple cuts match the sea behind them
    function waterTone(y) {
      var t = clamp((y - waterY) / (h - waterY), 0, 1);
      return t < 0.45 ? lerp(168, 140, t / 0.45) : lerp(140, 104, (t - 0.45) / 0.55);
    }

    // ripples break the reflection into short bands from the water line down
    var rr = rng(71);
    for (var rc = 0; rc < 30; rc += 1) {
      var kk = (rc + 0.2 + rr() * 0.6) / 30;
      var yc = baseY + (h - baseY) * kk;
      var ccx = xP[rc % 2] + (rr() - 0.5) * wB * 0.7;
      var chalf = wB * (0.80 + rr() * 0.55);
      var cpts = [];
      for (var cs = 0; cs <= 6; cs += 1) {
        var ct = cs / 6;
        cpts.push([
          ccx - chalf + chalf * 2 * ct,
          yc + Math.sin(ct * TAU * 1.5 + rc * 1.9) * (0.003 + rr() * 0.004) * h
        ]);
      }
      smoothStroke(ctx, cpts, waterTone(yc) + 3, Math.max(1.8, 0.0085 * h) * (0.65 + rr() * 0.9), false);
    }

    // rings where each pillar breaks the surface
    for (var pi = 0; pi < 2; pi += 1) {
      for (var rg = 0; rg < 3; rg += 1) {
        ctx.beginPath();
        ctx.ellipse(
          xP[pi],
          baseY + 0.010 * h + rg * 0.014 * h,
          wB * (0.60 + rg * 0.30),
          h * (0.006 + rg * 0.0035),
          0, 0, TAU
        );
        ctx.strokeStyle = rgbaLum(218 - rg * 12, 0.95 - rg * 0.25);
        ctx.lineWidth = Math.max(1, 1.8 * (w / 960));
        ctx.stroke();
      }
    }

    // scattered wave strokes across the whole sea
    for (var i = 0; i < 34; i += 1) {
      var yy = waterY + (h - waterY) * (0.04 + rr() * 0.92);
      var len = (0.08 + rr() * 0.55) * w;
      var xx = rr() * (w - len);
      var pts = [];
      var segs = 7;
      for (var s2 = 0; s2 <= segs; s2 += 1) {
        var t2 = s2 / segs;
        pts.push([
          xx + len * t2,
          yy + Math.sin(t2 * TAU * 1.7 + rr() * 9) * (1.5 + rr() * 3.5)
        ]);
      }
      smoothStroke(ctx, pts, rr() > 0.45 ? 210 : 160, Math.max(1, 1.8 * (w / 960)), false);
    }
  }

  /* ------------------------------------------------------------------ *
   * HOKKAIDO — snow fields, larches, farm shed.
   * ------------------------------------------------------------------ */
  function sceneHokkaido(ctx, w, h) {
    var X = function (v) { return v * w; };
    var Y = function (v) { return v * h; };

    var sky = ctx.createLinearGradient(0, 0, 0, Y(0.80));
    sky.addColorStop(0, grey(246));
    sky.addColorStop(1, grey(234));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Y(0.88));

    sun(ctx, X(0.76), Y(0.17), Math.min(w, h) * 0.050, 254, 240);
    cloud(ctx, X(0.06), Y(0.12), w * 0.30, h * 0.08, 238, 81);
    cloud(ctx, X(0.62), Y(0.22), w * 0.24, h * 0.07, 240, 82);

    // two overlapping snow hills from fractal ridges
    hill(ctx, ridge(-0.05 * w, 1.05 * w, Y(0.64), 0.10 * h, 7, 71), Y(1.02), 208);
    hill(ctx, ridge(-0.05 * w, 1.05 * w, Y(0.76), 0.12 * h, 7, 72), Y(1.06), 236);

    // snow-lit ridge highlight on the near hill
    var nearRidge = ridge(-0.05 * w, 1.05 * w, Y(0.76), 0.12 * h, 7, 72);
    smoothStroke(ctx, nearRidge, 248, Math.max(1.5, 2 * (w / 960)), false);

    // foreground snowfield
    fill(ctx, 0, Y(0.90), w, h * 0.10, 250);
    // drift lines following the ground
    for (var d = 0; d < 4; d += 1) {
      var pts = [];
      for (var s = 0; s <= 24; s += 1) {
        var t = s / 24;
        pts.push([
          X(-0.02 + t * 1.04),
          Y(0.90 + 0.035 * Math.sin(t * 5 + d * 1.7) + 0.010 * Math.sin(t * 11 + d))
        ]);
      }
      smoothStroke(ctx, pts, 236, 2.2, false);
    }

    // ---- larches: tall, conical, layered drooping branches
    conifer(ctx, X(0.130), Y(0.985), 0.30 * h, { seed: 91, tiers: 8, spread: 0.36, droop: 0.42, leafLum: 74, trunkLum: 104 });
    conifer(ctx, X(0.245), Y(0.955), 0.22 * h, { seed: 92, tiers: 7, spread: 0.40, droop: 0.40, leafLum: 80, trunkLum: 108 });
    conifer(ctx, X(0.640), Y(0.965), 0.26 * h, { seed: 93, tiers: 7, spread: 0.38, droop: 0.42, leafLum: 78, trunkLum: 106 });
    conifer(ctx, X(0.830), Y(0.995), 0.19 * h, { seed: 94, tiers: 6, spread: 0.42, droop: 0.40, leafLum: 84, trunkLum: 110 });

    // ---- farm shed with a steep snow-shedding roof and a chimney
    var sx = X(0.700), sy = Y(0.985);
    var sw = 0.150 * w, sh = 0.085 * h;
    fill(ctx, sx - sw / 2, sy - sh, sw, sh, 196);
    // door and window
    fill(ctx, sx - sw * 0.30, sy - sh * 0.72, sw * 0.22, sh * 0.72, 110);
    fill(ctx, sx + sw * 0.10, sy - sh * 0.86, sw * 0.22, sh * 0.30, 120);
    line(ctx, sx - sw * 0.40, sy, sx + sw * 0.40, sy, 120, 2);
    // steep roof, snow on top
    var roofH = 0.135 * h;
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.62, sy - sh);
    ctx.lineTo(sx, sy - sh - roofH);
    ctx.lineTo(sx + sw * 0.62, sy - sh);
    ctx.closePath();
    ctx.fillStyle = grey(140);
    ctx.fill();
    // snow layer on the roof slopes
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.60, sy - sh);
    ctx.lineTo(sx, sy - sh - roofH * 0.86);
    ctx.lineTo(sx - sw * 0.10, sy - sh - roofH * 0.72);
    ctx.lineTo(sx - sw * 0.44, sy - sh - roofH * 0.30);
    ctx.closePath();
    ctx.fillStyle = grey(252);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.60, sy - sh);
    ctx.lineTo(sx, sy - sh - roofH * 0.86);
    ctx.lineTo(sx + sw * 0.10, sy - sh - roofH * 0.72);
    ctx.lineTo(sx + sw * 0.44, sy - sh - roofH * 0.30);
    ctx.closePath();
    ctx.fillStyle = grey(252);
    ctx.fill();
    // eaves line
    line(ctx, sx - sw * 0.62, sy - sh, sx + sw * 0.62, sy - sh, 96, 2.4);
    // chimney with a cap
    fill(ctx, sx + sw * 0.24, sy - sh - roofH * 0.72, sw * 0.075, 0.055 * h, 140);
    fill(ctx, sx + sw * 0.22, sy - sh - roofH * 0.78, sw * 0.115, 0.016 * h, 110);
    // small silo
    fill(ctx, sx + sw * 0.72, sy - sh * 1.35, sw * 0.10, sh * 1.35, 206);
    ctx.beginPath();
    ctx.ellipse(sx + sw * 0.77, sy - sh * 1.35, sw * 0.05, sw * 0.035, 0, 0, TAU);
    ctx.fillStyle = grey(222);
    ctx.fill();
    line(ctx, sx + sw * 0.72, sy - sh * 1.35, sx + sw * 0.82, sy - sh * 1.35, 170, 2);

    // falling snow
    var sr = rng(121);
    for (var i = 0; i < 150; i += 1) {
      var sz = 0.8 + sr() * 2.4;
      disc(ctx, sr() * w, sr() * h, Math.max(0.8, sz * (w / 960)), 252);
    }
  }

  /* ------------------------------------------------------------------ *
   * OKINAWA — sea, island, palms, sun.
   * ------------------------------------------------------------------ */
  function sceneOkinawa(ctx, w, h) {
    var X = function (v) { return v * w; };
    var Y = function (v) { return v * h; };

    var sky = ctx.createLinearGradient(0, 0, 0, Y(0.60));
    sky.addColorStop(0, grey(248));
    sky.addColorStop(1, grey(236));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Y(0.66));

    sun(ctx, X(0.78), Y(0.14), Math.min(w, h) * 0.050, 254, 242);

    // sea
    var seaY = Y(0.46);
    var wg = ctx.createLinearGradient(0, seaY, 0, h);
    wg.addColorStop(0, grey(196));
    wg.addColorStop(0.40, grey(168));
    wg.addColorStop(1, grey(128));
    ctx.fillStyle = wg;
    ctx.fillRect(0, seaY, w, h - seaY);

    // horizon line where sky meets sea
    line(ctx, 0, seaY, w, seaY, 228, Math.max(1, 1.6 * (w / 960)));

    // Distant island on the horizon: 8 octaves of midpoint displacement give
    // 257 ridge vertices. A broad sine envelope makes those fractal points a
    // legible hill rather than another flat bar at monitor scale.
    var farX0 = X(0.500), farX1 = X(0.840);
    var farIsl = ridge(farX0, farX1, seaY - 0.006 * h, 0.040 * h, 8, 742);
    for (var fi = 0; fi < farIsl.length; fi += 1) {
      var ft = fi / (farIsl.length - 1);
      farIsl[fi][1] -= Math.sin(ft * Math.PI) * 0.075 * h;
    }
    hill(ctx, farIsl, seaY + 0.006 * h, 54);
    // the crest catches a thin rim so the silhouette is drawn, not flat
    smoothStroke(ctx, farIsl, 104, Math.max(1, 1.5 * (w / 960)), false);

    // distant islet further off to the left of the main island (lighter, lower)
    var farIsl2 = ridge(X(0.400), X(0.480), seaY - 0.004 * h, 0.014 * h, 7, 743);
    hill(ctx, farIsl2, seaY + 0.004 * h, 132);

    // Interpolate the actual displaced surface so every palm root meets its
    // hill, including between vertices and at non-monitor aspect ratios.
    function ridgeSurface(pts, px) {
      var last = pts.length - 1;
      var f = clamp((px - pts[0][0]) / (pts[last][0] - pts[0][0]), 0, 1) * last;
      var i0 = Math.floor(f);
      var i1 = Math.min(last, i0 + 1);
      return lerp(pts[i0][1], pts[i1][1], f - i0);
    }

    // palms standing on the far island's crest (distant dark silhouettes)
    var farPalms = [[0.560, 0.092, 611], [0.610, 0.074, 612], [0.665, 0.062, 613], [0.725, 0.050, 614], [0.785, 0.042, 615]];
    for (var fp = 0; fp < farPalms.length; fp += 1) {
      var pfx = X(farPalms[fp][0]);
      palm(ctx, pfx, ridgeSurface(farIsl, pfx) + 0.002 * h, farPalms[fp][1] * h, 46 + fp * 3, farPalms[fp][2]);
    }

    // multi-segment wavy ripple lines
    var rr = rng(4242);
    for (var i = 0; i < 46; i += 1) {
      var yy = seaY + (h - seaY) * (0.02 + rr() * 0.96);
      var len = (0.10 + rr() * 0.70) * w;
      var xx = rr() * (w - len);
      var amp = 1.5 + rr() * 4;
      var pts = [];
      var segs = 8;
      for (var s = 0; s <= segs; s += 1) {
        var t = s / segs;
        pts.push([
          xx + len * t,
          yy + Math.sin(t * TAU * 2.0 + rr() * 12) * amp + Math.sin(t * TAU * 5 + 2.1) * amp * 0.35
        ]);
      }
      smoothStroke(ctx, pts, rr() > 0.45 ? 226 : 188, Math.max(1, 1.8 * (w / 960)), false);
    }

    // reef dots below the waterline
    var dr = rng(313);
    for (var d2 = 0; d2 < 70; d2 += 1) {
      var rx2 = dr() * w;
      var ry2 = seaY + 0.06 * h + dr() * (h - seaY - 0.10 * h);
      var rz = 1 + dr() * 3.2;
      disc(ctx, rx2, ry2, Math.max(1, rz * (w / 960) * 0.8), 96 + dr() * 70);
      if (dr() > 0.72) disc(ctx, rx2, ry2, Math.max(1, rz * 0.45), 210);
    }

    // ---- small island with a fractal hill
    var isl = ridge(X(0.020), X(0.300), seaY + 0.10 * h, 0.11 * h, 7, 515);
    hill(ctx, isl, seaY + 0.125 * h, 104);
    // shoreline light along the base
    smoothStroke(ctx, isl, 214, 2.4, false);
    // hill highlight
    smoothStroke(ctx, isl, 132, 1.6, false);

    // palms on the island, rooted by the same surface interpolation as the
    // distant stand (no hovering trunks over a displaced ridge)
    palm(ctx, X(0.075), ridgeSurface(isl, X(0.075)) + 0.003 * h, 0.155 * h, 96, 601);
    palm(ctx, X(0.150), ridgeSurface(isl, X(0.150)) + 0.003 * h, 0.125 * h, 104, 602);
    palm(ctx, X(0.225), ridgeSurface(isl, X(0.225)) + 0.003 * h, 0.105 * h, 90, 603);

    // sun glitter on the water
    for (var g = 0; g < 22; g += 1) {
      disc(ctx, X(0.55 + rr() * 0.40), seaY + 0.04 * h + rr() * (h - seaY) * 0.45, Math.max(1, 1.4 * (w / 960)), 236);
    }
  }

  var SCENES = {
    tokyo: sceneTokyo,
    kyoto: sceneKyoto,
    osaka: sceneOsaka,
    hokkaido: sceneHokkaido,
    hiroshima: sceneHiroshima,
    okinawa: sceneOkinawa
  };

  JP.scenes = JP.scenes || {};
  JP.scenes.prefecture = function (ctx, w, h, id) {
    if (!ctx) return;
    w = w || W;
    h = h || H;
    var fn = SCENES[id] || sceneTokyo;
    steps = 0;
    fn(ctx, w, h);
  };

  // Cut the image and caption together. Blending two stops left a ghost of the previous selection.
  function reink() {
    pending = !showing;
    if (pending || !canvas) return;
    var p = PREFS[currentIndex];
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !p) return;
    canvas.width = W;
    try {
      JP.scenes.prefecture(ctx, W, H, p.id);
      JP.crystal.imprint(ctx, W, H);
      var image = JP.crystal.filterImage(ctx.getImageData(0, 0, W, H), JP.state.filter);
      ctx.putImageData(JP.dither.quantize(image, JP.getPalette().colors), 0, 0);
      canvas.setAttribute('aria-label', 'Dithered scene of ' + p.jp + ' ' + p.name);
    } catch (err) {
      canvas.width = W;
      ctx.fillStyle = JP.getPalette().colors[1];
      ctx.fillRect(0, 0, W, H);
      canvas.setAttribute('aria-label', 'Scene unavailable for this stop.');
    }
  }
  /* ------------------------------------------------------------------ *
   * Silhouettes for the cut list. Static literals written in this file
   * (no user data), so innerHTML is safe here. Stroke currentColor so
   * they invert with the selected row.
   * ------------------------------------------------------------------ */
  var SILHOUETTES = {
    tokyo: '<svg viewBox="0 0 44 30" aria-hidden="true" focusable="false"><path d="M1 27h7M13 27V13l4-5 4 5v14M25 27V10l4-5 4 5v17M35 27h7M20 27V7l4-5 4 5v20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="24" cy="6.5" r="1.1" fill="currentColor" stroke="none"/></svg>',
    kyoto: '<svg viewBox="0 0 44 30" aria-hidden="true" focusable="false"><path d="M7 27h30M11 27V19l6-5 6 5v8M23 27V13l5-5 5 5v14M33 19l5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M17 19l6-7 6 7M28 13l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    osaka: '<svg viewBox="0 0 44 30" aria-hidden="true" focusable="false"><path d="M7 27h30M11 27V15h8v12M25 27V15h8v12M15 15l7-6 7 6M22 9l5-5 5 5M22 4v3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="22" cy="2.5" r="1.1" fill="currentColor" stroke="none"/></svg>',
    hokkaido: '<svg viewBox="0 0 44 30" aria-hidden="true" focusable="false"><path d="M1 27l9-12 7 9 6-8 12 11M1 27h42M29 27v-7h7v7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    hiroshima: '<svg viewBox="0 0 44 30" aria-hidden="true" focusable="false"><path d="M8 25V9h8v16M28 25V9h8v16M5 9h34M14 15h16M6 25h32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    okinawa: '<svg viewBox="0 0 44 30" aria-hidden="true" focusable="false"><path d="M1 22c6-4 11-4 16 0s10 4 15 0 6-3 9 1" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M15 22V10l5 4 5-4v12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M20 10c-2-4-6-5-9-4M20 10c3-4 7-5 10-3" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'
  };

  var PREFS = JP.prefectures || [];
  if (!PREFS.length) return;

  var currentIndex = 0;
  var showing = false, pending = true;
  var buttons = [];
  var mountEl = null;
  var canvas = null;
  var factEl = null;
  var statusEl = null;
  var tcEl = null;
  var stopEl = null;
  var monitorEl = null;

  function indexOf(id) {
    for (var i = 0; i < PREFS.length; i += 1) if (PREFS[i].id === id) return i;
    return -1;
  }

  function syncUI(i) {
    for (var k = 0; k < buttons.length; k += 1) {
      var on = k === i;
      buttons[k].classList.toggle('is-current', on);
      buttons[k].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (tcEl) tcEl.textContent = PREFS[i].name;
    if (stopEl) stopEl.textContent = 'STOP 0' + (i + 1) + ' / 06';
    if (factEl) factEl.textContent = PREFS[i].fact;
    if (statusEl) {
      statusEl.textContent = 'Your postcard · ' + PREFS[i].jp + ' ' + PREFS[i].name;
    }
  }

  var STYLE = [
    '#mount-prefectures { padding-top: clamp(24px, 4vw, 56px); padding-bottom: clamp(24px, 4vw, 56px); }',
    '.pref-wrap { max-width: 1180px; margin: 0 auto; }',
    '.pref-head { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 6px clamp(20px, 4vw, 56px); align-items: end; padding: 0 0 clamp(14px, 2vw, 22px); margin: 0 0 clamp(14px, 2vw, 22px); border-bottom: 1px solid var(--ink); }',
    '.pref-kicker { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.4; letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink); }',
    '.pref-h2 { margin: 2px 0 0; font-size: clamp(28px, 4.6vw, 52px); line-height: 1.05; letter-spacing: -0.01em; }',
    '.pref-note { margin: 0 0 4px; justify-self: end; max-width: 44ch; font-size: 13px; line-height: 1.5; }',
    '.pref-grid { display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr); gap: clamp(14px, 2vw, 26px); align-items: stretch; }',
    '.pref-list { display: flex; flex-direction: column; gap: clamp(6px, 1vw, 10px); min-width: 0; }',
    '.pref-cut { flex: 1 1 0; min-width: 0; display: grid; grid-template-columns: 36px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 10px; padding: 9px 12px; font: inherit; color: var(--ink); background: transparent; border: 1px solid var(--ink); border-radius: 0; text-align: left; cursor: pointer; }',
    '.pref-ic { grid-row: 1 / span 2; grid-column: 1; align-self: center; width: 34px; height: 26px; }',
    '.pref-ic svg { display: block; width: 100%; height: 100%; }',
    '.pref-body { grid-column: 2; grid-row: 1 / span 2; display: flex; flex-direction: column; gap: 1px; min-width: 0; }',
    '.pref-top { display: flex; align-items: baseline; flex-wrap: wrap; gap: 1px 7px; min-width: 0; }',
    '.pref-no { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.4; letter-spacing: 0.12em; opacity: 0.85; }',
    '.pref-kanji { font-family: "Hiragino Mincho ProN", "Yu Mincho", "YuMincho", "Noto Serif JP", Georgia, serif; font-size: clamp(18px, 2.2vw, 24px); line-height: 1; }',
    '.pref-name { font-size: 14px; font-weight: 700; line-height: 1.2; }',
    '.pref-region { font-size: 11px; font-weight: 400; opacity: 0.78; }',
    '.pref-tag { font-size: 11.5px; line-height: 1.3; opacity: 0.92; }',
    '.pref-cut:hover, .pref-cut:focus-visible { background: var(--ink); color: var(--paper); }',
    '.pref-cut:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }',
    '.pref-cut.is-current { background: var(--ink); color: var(--paper); border-color: var(--ink); }',
    '.pref-cut.is-current:focus-visible { outline-color: var(--paper); }',
    '.pref-monitor { min-width: 0; display: flex; flex-direction: column; border: 1px solid var(--ink); }',
    '.pref-monbar { flex: 0 0 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 7px 10px; border-bottom: 1px solid var(--ink); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.2; letter-spacing: 0.1em; text-transform: uppercase; }',
    '.pref-rec { display: inline-flex; align-items: center; gap: 5px; }',
    '.pref-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ink); }',
    '.pref-monitor.is-motion .pref-dot { animation: pref-pulse 1.4s ease-in-out infinite; }',
    '@keyframes pref-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.25; transform: scale(0.8); } }',
    '.pref-canvas { display: block; width: 100%; height: auto; aspect-ratio: 8 / 5; image-rendering: pixelated; background: var(--c0); }',
    '.pref-monitor.is-dreamy .pref-canvas { animation: pref-drift 8s ease-in-out infinite; }',
    '@keyframes pref-drift { 0%, 100% { transform: translate3d(-1px, 0, 0); } 50% { transform: translate3d(1px, 0, 0); } }',
    '.pref-fact { margin: 0; padding: 10px 12px 0; font-size: 13px; line-height: 1.45; display: grid; }',
    '.pref-status { margin: 0; padding: 8px 12px 12px; border-top: 1px solid var(--ink); font-size: 12.5px; line-height: 1.45; display: grid; }',
    '@media (max-width: 1023px) {',
    '.pref-grid { grid-template-columns: 1fr; align-items: start; }',
    '.pref-head { grid-template-columns: 1fr; align-items: start; }',
    '.pref-note { justify-self: start; margin-top: 8px; }',
    '}',
    '@media (max-width: 420px) {',
    '.pref-cut { padding: 8px 10px; column-gap: 8px; }',
    '.pref-ic { width: 28px; height: 22px; }',
    '.pref-kanji { font-size: 20px; }',
    '.pref-name { font-size: 13px; }',
    '.pref-tag { font-size: 11px; }',
    '}',
    '@media (prefers-reduced-motion: reduce) {',
    '.pref-monitor.is-motion .pref-dot, .pref-monitor.is-dreamy .pref-canvas { animation: none; }',
    '}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById('pref-styles')) return;
    var style = document.createElement('style');
    style.id = 'pref-styles';
    style.className = 'pref-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  function build() {
    injectStyle();
    var mount = document.getElementById('mount-prefectures');
    if (!mount) return false;
    mountEl = mount;

    var wrap = document.createElement('div');
    wrap.className = 'pref-wrap';

    var head = document.createElement('header');
    head.className = 'pref-head';

    var left = document.createElement('div');
    var kicker = document.createElement('p');
    kicker.className = 'pref-kicker';
    kicker.textContent = 'THE CUT LIST';
    var h2 = document.createElement('h2');
    h2.className = 'pref-h2';
    h2.textContent = 'Pick your stop';
    left.appendChild(kicker);
    left.appendChild(h2);

    var note = document.createElement('p');
    note.className = 'pref-note';
    note.textContent = 'Your stop on the train is selected here. Pick another to change the view on your postcard.';

    head.appendChild(left);
    head.appendChild(note);
    wrap.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'pref-grid';

    var list = document.createElement('div');
    list.className = 'pref-list';

    PREFS.forEach(function (p, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pref-cut';
      btn.dataset.id = p.id;
      btn.setAttribute('aria-pressed', i === currentIndex ? 'true' : 'false');
      btn.setAttribute('aria-label', 'Stop ' + (i + 1) + ' of ' + PREFS.length + ': ' + p.jp + ' ' + p.name + ', ' + p.region + '. ' + p.tagline);

      var ic = document.createElement('span');
      ic.className = 'pref-ic';
      // Static SVG literal from this file (see SILHOUETTES); no user data.
      ic.innerHTML = SILHOUETTES[p.id] || '';

      var body = document.createElement('span');
      body.className = 'pref-body';

      var top = document.createElement('span');
      top.className = 'pref-top';

      var no = document.createElement('span');
      no.className = 'pref-no';
      no.textContent = 'CUT 0' + (i + 1);

      var kanji = document.createElement('span');
      kanji.className = 'pref-kanji';
      kanji.textContent = p.jp;

      var name = document.createElement('span');
      name.className = 'pref-name';
      name.textContent = p.name;

      var region = document.createElement('span');
      region.className = 'pref-region';
      region.textContent = p.region;

      top.appendChild(no);
      top.appendChild(kanji);
      top.appendChild(name);
      top.appendChild(region);

      var tag = document.createElement('span');
      tag.className = 'pref-tag';
      tag.textContent = p.tagline;

      body.appendChild(top);
      body.appendChild(tag);

      btn.appendChild(ic);
      btn.appendChild(body);
      btn.addEventListener('click', function () {
        JP.setPrefecture(p.id);
        JP.cut(p.jp+' '+p.name.toUpperCase(), 'STOP 0'+(i+1));
      });
      list.appendChild(btn);
      buttons.push(btn);
    });

    grid.appendChild(list);

    monitorEl = document.createElement('div');
    monitorEl.className = 'pref-monitor';

    var bar = document.createElement('div');
    bar.className = 'pref-monbar';

    var rec = document.createElement('span');
    rec.className = 'pref-rec';
    rec.innerHTML = '<span class="pref-dot" aria-hidden="true"></span>REC';

    tcEl = document.createElement('span');
    tcEl.className = 'pref-tc';

    stopEl = document.createElement('span');
    stopEl.className = 'pref-stop';

    bar.appendChild(rec);
    bar.appendChild(tcEl);
    bar.appendChild(stopEl);
    monitorEl.appendChild(bar);

    canvas = document.createElement('canvas');
    canvas.className = 'pref-canvas';
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Dithered scene of ' + PREFS[currentIndex].jp + ' ' + PREFS[currentIndex].name);
    monitorEl.appendChild(canvas);

    factEl = document.createElement('p');
    factEl.className = 'pref-fact';

    statusEl = document.createElement('p');
    statusEl.className = 'pref-status';
    statusEl.setAttribute('aria-live', 'polite');

    monitorEl.appendChild(factEl);
    monitorEl.appendChild(statusEl);
    grid.appendChild(monitorEl);
    wrap.appendChild(grid);

    mount.appendChild(wrap);
    return true;
  }

  function init() {
    if (!build()) return;

    var start = indexOf(JP.state.prefecture);
    currentIndex = start < 0 ? 0 : start;

    syncUI(currentIndex);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        showing = entries[entries.length-1].isIntersecting;
        if (showing && pending) reink();
      }, {rootMargin:'160px 0px'}).observe(mountEl);
    } else {
      showing = true;
      reink();
    }

    if (!JP.state.reducedMotion && monitorEl) monitorEl.classList.add('is-motion');

    JP.bus.addEventListener('palette', reink);

    JP.bus.addEventListener('prefecture', function (ev) {
      var i = indexOf(ev.detail.id);
      if (i < 0 || i === currentIndex) return;
      currentIndex = i;
      syncUI(i);
      // Don't paint every intermediate stop below the fold while the train is moving.
      reink();
    });

    JP.bus.addEventListener('filter', function () {
      monitorEl.classList.toggle('is-dreamy', JP.state.filter === 'dreamy');
      reink();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
