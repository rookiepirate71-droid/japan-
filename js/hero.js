/* hero.js — 「日本」The Tourist Line · the opening film (v2, fidelity standard)
 * Classic deferred script (no modules, no network). Mounts into #mount-hero and drives
 * itself from the scroll progress of #hero-track (320vh track, sticky 100vh stage).
 *
 * Render: greyscale at the responsive backing (clamp(round(cssW × min(dpr, 2)), 360, 960)
 * wide, height by stage aspect, 360–1000) → optional filter (cloudy / dreamy) →
 * glass and foreground → JP.dither.quantize → putImageData. Paused offscreen/hidden.
 */
(function () {
  'use strict';

  var mount = document.getElementById('mount-hero');
  if (!mount) return;
  var JP = window.JP;
  if (!JP || !JP.dither || typeof JP.dither.quantize !== 'function') return;

  var SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Songti SC",Times,serif';
  var SANS = 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
  var MONO = 'ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,monospace';

  var BACKING_W = 960;
  var MIN_H = 360;
  var MAX_H = 1000;
  var STATION_S = [0.10, 0.26, 0.42, 0.58, 0.74, 0.90];
  var stations = JP.prefectures;
  var stationIndex = 0, routeDirty = false, travel = 0;
  var signIndex = 0, pendingSign = -1, signSwapAt = 0;   // the board may lag one index under reduced motion
  // The between-stops transition is the tunnel (js/tunnel.js); each stop keeps a landmark (js/landmarks.js).
  if (JP.tunnel) JP.tunnel.configure(STATION_S);
  if (JP.landmarks) JP.landmarks.configure(STATION_S, stations.map(function (p) { return p.id; }));

  /* ---------------------------------------------------------------- styles */
  var css = [
    '#mount-hero{position:sticky;top:0;left:0;width:100%;height:100vh;height:100svh;overflow:hidden;background:var(--paper);}',
    '.hero-canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;pointer-events:none;}',
    '.hero-title,.hero-weather,.hero-route{background:var(--paper);color:var(--ink);border:1px solid var(--ink);box-shadow:0 3px 0 var(--ink);}',
    '.hero-title{position:absolute;top:15.5%;left:4%;transform:translateY(-50%);display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:clamp(12px,1.3vw,24px);align-items:center;max-width:54%;padding:1.2vh 1.6vw;pointer-events:none;}',
    '.hero-title-jp{grid-row:1 / span 2;margin:0;font-family:' + SERIF + ';font-size:clamp(36px,min(6.5vw,8.5vh),84px);line-height:1.05;letter-spacing:0.04em;font-weight:400;}',
    '.hero-title-en{align-self:end;margin:0 0 .42em;font:600 clamp(12px,1.1vw,16px)/1.2 ' + MONO + ';letter-spacing:0.20em;text-transform:uppercase;}',
    '.hero-title-line{text-wrap:balance;align-self:start;margin:0;font:clamp(12px,1.2vw,15px)/1.35 ' + SANS + ';max-width:34ch;}',
    '.hero-weather{position:absolute;top:15.5%;right:5%;transform:translateY(-50%);display:flex;gap:10px;align-items:center;justify-content:center;min-height:46px;padding:8px 16px;font:13px/1 ' + MONO + ';text-transform:uppercase;letter-spacing:.09em;}',
    '.hero-weather span{font:22px/1 ' + SERIF + ';}',
    '.hero-weather[aria-pressed=true]{background:var(--ink);color:var(--paper);border-color:var(--paper);}',
    '.hero-weather:hover{outline:1px solid var(--ink);outline-offset:3px;}',
    '.hero-route{position:absolute;left:4%;bottom:4.2%;width:min(67%,760px);}',
    '.hero-stops{display:flex;position:relative;padding-top:24px;}',
    '.hero-progress{position:absolute;left:8.3333%;right:8.3333%;top:11px;height:2px;background:var(--c1);pointer-events:none;}',
    '.hero-progress::before{content:"";display:block;width:var(--journey,0%);height:100%;background:var(--ink);}',
    '.hero-progress::after{content:"";position:absolute;left:var(--journey,0%);top:50%;transform:translate(-50%,-50%);width:12px;height:12px;border-radius:50%;background:var(--ink);border:2px solid var(--paper);outline:1px solid var(--ink);z-index:2;}',
    '.hero-route-row{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--ink);}',
    '.hero-dest,.hero-keep{margin:0;font:12px/1.3 '+MONO+';letter-spacing:.075em;}',
    '.hero-dest{padding:0 14px;}',
    '.hero-keep{flex:none;min-height:44px;padding:0 16px;border-left:1px solid var(--ink);text-transform:uppercase;}',
    '.hero-keep:hover{background:var(--ink);color:var(--paper);}',
    '.hero-stop{position:relative;flex:1;min-width:0;min-height:46px;display:grid;align-content:center;justify-items:center;gap:5px;padding:clamp(8px,1.3vh,16px) 2px;border-top:1px solid var(--ink);}',
    '.hero-stop+.hero-stop{border-left:1px solid var(--ink);}',
    '.hero-stop .jp{font:clamp(18px,1.65vw,25px)/1 ' + SERIF + ';}',
    '.hero-stop .nm{font:clamp(11px,.96vw,14px)/1.1 ' + MONO + ';letter-spacing:.065em;text-transform:uppercase;}',
    '.hero-stop:hover{background:var(--c1);}',
    '.hero-stop::before{content:"";position:absolute;top:-13px;left:50%;width:6px;height:6px;border-radius:50%;background:var(--paper);border:1.5px solid var(--ink);transform:translate(-50%,-50%);}',
    '.hero-stop.is-current{background:var(--ink);color:var(--paper);}',
    '.hero-stop:focus-visible,.hero-keep:focus-visible{outline:2px solid currentColor;outline-offset:-4px;}',
    '.hero-blind{position:absolute;inset:0;background:var(--ink);color:var(--paper);z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:0 6%;transform:translateY(-100%);will-change:transform;pointer-events:none;}',
    '.hero-blind-en{font-family:' + MONO + ';font-size:clamp(12px,2vw,16px);letter-spacing:0.18em;}',
    '.hero-blind-jp{font-family:' + SERIF + ';font-size:clamp(22px,4.5vw,40px);line-height:1.2;}',
    '@media (max-width:900px){.hero-route{width:80%}.hero-stop .nm{letter-spacing:0}.hero-title-line{font-size:12px}}',
    '@media (max-width:670px){',
    '.hero-canvas{image-rendering:auto;}',
    '.hero-title{padding:9px 10px;column-gap:8px;max-width:58%;}',
    '.hero-title-jp{font-size:clamp(28px,8vw,45px);letter-spacing:0;}',
    '.hero-title-en{font-size:11px;letter-spacing:.06em;}',
    '.hero-title-line{font-size:12px;line-height:1.22;}',
    '.hero-weather{right:3.5%;padding:5px 9px;gap:5px;font-size:11px;letter-spacing:0;}',
    '.hero-weather span{font-size:17px;}',
    '.hero-route{width:92%;bottom:3.8%;}',
    '.hero-stop{gap:4px;padding:9px 0;}',
    '.hero-stop .jp{font-size:clamp(14px,4vw,16px);white-space:nowrap;}',
    '.hero-stop .nm{font-size:clamp(9px,2.7vw,12px);letter-spacing:-.04em;}',
    '.hero-dest,.hero-keep{font-size:11px;letter-spacing:0;padding:0 9px;}',
    '}',
    '@media (max-width:360px){.hero-title{column-gap:6px;padding:7px}.hero-title-en{font-size:10px;letter-spacing:.01em;white-space:nowrap}.hero-title-jp{font-size:25px}.hero-title-line{font-size:11px}}',
    '@media (max-height:550px){.hero-title-line{display:none}.hero-title{padding:4px 10px}.hero-title-en{grid-row:1/3;align-self:center;margin:0}.hero-title-jp{font-size:32px}.hero-weather{min-height:40px}.hero-route{bottom:2%}.hero-dest,.hero-keep{font-size:11px;padding:2px 8px}.hero-keep{min-height:32px}.hero-stop{padding:5px 0;gap:2px;min-height:42px}.hero-stops{padding-top:16px}.hero-stop::before{top:-9px}.hero-progress{top:7px}}',
    '@media (max-height:365px){.hero-route{bottom:1px}.hero-title-jp{font-size:26px}.hero-title{padding-block:2px}.hero-keep{min-height:27px}.hero-stop .jp{font-size:15px}.hero-stop{min-height:37px}}'
  ].join('\n');

  var styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ---------------------------------------------------------------- state */
  var track = document.getElementById('hero-track');

  var canvas = document.createElement('canvas');
  canvas.className = 'hero-canvas';
  canvas.setAttribute('role', 'img');
  mount.appendChild(canvas);

  var ctx = canvas.getContext('2d');
  var W = BACKING_W;
  var H = 600;
  var progress = 0;           // exact scroll progress
  var dirty = true;
  var lastRender = 0;
  var rafId = 0;
  var inView = true;
  var lastY = 0;
  var lastT = 0;
  var vel = 0;
  var strapDeg = 0;
  var filterId = JP.state && JP.state.filter ? JP.state.filter : 'dither';

  function reducedMotion() {
    if (JP.state && typeof JP.state.reducedMotion === 'boolean') return JP.state.reducedMotion;
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ---------------------------------------------------------------- dom */
  // All carriage art, including the swinging strap, is painted in the canvas.
  // DOM is reserved for readable copy and the native, clickable stop buttons.
  var title = document.createElement('div');
  title.className = 'hero-title';
  var titleJp = document.createElement('h1');
  titleJp.className = 'hero-title-jp';
  titleJp.setAttribute('lang', 'ja');
  titleJp.textContent = '日本';
  var titleEn = document.createElement('p');
  titleEn.className = 'hero-title-en';
  titleEn.textContent = 'THE TOURIST LINE';
  var titleLine = document.createElement('p');
  titleLine.className = 'hero-title-line';
  titleLine.textContent = 'Scroll through six stops. Keep one as a postcard.';
  title.appendChild(titleJp);
  title.appendChild(titleEn);
  title.appendChild(titleLine);
  mount.appendChild(title);

  var route = document.createElement('div');
  route.className = 'hero-route';
  var stopsRow = document.createElement('div');
  stopsRow.className = 'hero-stops';
  stopsRow.setAttribute('role','group');
  stopsRow.setAttribute('aria-label','Stops along the line');
  var rail = document.createElement('div');
  rail.className = 'hero-progress';
  rail.setAttribute('aria-hidden','true');
  stopsRow.append(rail);
  var stopBtns = stations.map(function (pref,i) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'hero-stop';
    button.dataset.id = pref.id;
    button.setAttribute('aria-label','Stop '+(i+1)+' of '+stations.length+', '+pref.name);
    var jp = document.createElement('span');
    jp.className = 'jp';
    jp.lang = 'ja';
    jp.textContent = pref.jp;
    var name = document.createElement('span');
    name.className = 'nm';
    name.textContent = pref.name;
    button.append(jp,name);
    button.addEventListener('click',function () { goToStop(i); });
    stopsRow.append(button);
    return button;
  });
  var routeRow = document.createElement('div');
  routeRow.className = 'hero-route-row';
  var dest = document.createElement('p');
  dest.className = 'hero-dest';
  dest.setAttribute('role','status');
  var keep = document.createElement('button');
  keep.type = 'button';
  keep.className = 'hero-keep';
  keep.textContent = 'Keep stop ↓';
  keep.addEventListener('click',function () {
    var palette = document.getElementById('mount-palette');
    palette.scrollIntoView({behavior:'instant',block:'start'});
    palette.querySelector('[aria-checked=true]').focus({preventScroll:true});
  });
  routeRow.append(dest,keep);
  route.append(stopsRow,routeRow);
  mount.append(route);

  function markStop(i) {
    var place = stations[i];
    if (dest.dataset.id === place.id) return;
    dest.dataset.id = place.id;
    dest.textContent = '0'+(i+1)+' / 06  ·  '+place.jp+' '+place.name;
    keep.setAttribute('aria-label','Keep '+place.name+' and choose an ink');
    stopBtns.forEach(function (button,j) {
      button.classList.toggle('is-current',i===j);
      button.setAttribute('aria-pressed',String(i===j));
      if (i===j) button.setAttribute('aria-current','location');
      else button.removeAttribute('aria-current');
    });
    weatherLabel();
  }

  var raining = true;
  var weather = document.createElement('button');
  weather.type = 'button';
  weather.className = 'hero-weather';
  weather.setAttribute('aria-label','Rain on the train window');
  function weatherLabel() {
    weather.setAttribute('aria-pressed',String(raining));
    weather.innerHTML = '<span lang="ja" aria-hidden="true">雨</span> Rain ' + (raining ? 'on' : 'off');
    canvas.dataset.station = stations[stationIndex].id;
    canvas.setAttribute('aria-label',stations[stationIndex].name+' station seen from the train' +
      (raining ? ', with rain running down the glass.' : '.'));
  }
  weather.addEventListener('click',function () {
    raining = !raining;
    weatherLabel();
    dirty = true;
    schedule();
  });
  weatherLabel();
  mount.appendChild(weather);

  var blind = document.createElement('div');
  blind.className = 'hero-blind';
  var blindEn = document.createElement('span');
  blindEn.className = 'hero-blind-en';
  blindEn.textContent = 'Choose your ink ↓';
  var blindJp = document.createElement('span');
  blindJp.className = 'hero-blind-jp';
  blindJp.textContent = '次は、色を選ぶ';
  blind.appendChild(blindEn);
  blind.appendChild(blindJp);
  mount.appendChild(blind);

  /* ---------------------------------------------------------------- geometry */
  function measure() {
    var r = mount.getBoundingClientRect();
    var sw = Math.max(1, r.width || 1);
    var sh = Math.max(1, r.height || 1);
    // Backing follows the displayed width: clamp(round(cssW × min(dpr, 2)), 360, 960).
    // A 960-wide backing squeezed onto a 360 px phone made a plaid downscale moiré;
    // matching the device width keeps the Bayer grain at (or near) 1:1.
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bw = clamp(Math.round(sw * Math.min(dpr, MAX_H / sh)), 360, BACKING_W);
    var nh = Math.round((bw * sh) / sw);
    var h = Math.max(MIN_H, Math.min(MAX_H, nh));
    return { w: bw, h: h };
  }

  function resize() {
    var span = Math.max(1,track.offsetHeight-mount.offsetHeight);
    if (travel && span!==travel && progress>0 && progress<.985 &&
        Math.abs(track.getBoundingClientRect().top+travel*progress)<2) {
      window.scrollTo({top:scrollForProgress(progress),behavior:'instant'});
    }
    travel = span;
    var m = measure();
    W = m.w;
    H = m.h;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      dirty = true;
    }
  }

  /* ---------------------------------------------------------------- progress */
  function trackProgress() {
    return clamp(-track.getBoundingClientRect().top / Math.max(1,track.offsetHeight-mount.offsetHeight),0,1);
  }

  function scrollForProgress(p) {
    return window.scrollY + track.getBoundingClientRect().top + p*(track.offsetHeight-mount.offsetHeight);
  }

  /* ---------------------------------------------------------------- random / fractal */
  function hash1(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Periodic 1-D midpoint displacement: returns u in [0,1) → height in [0,1].
  // `octaves` ≥ 6 gives 2^octaves + 1 control points (≥ 129).
  function makeRidge(seed, octaves) {
    var n = Math.pow(2, octaves);
    var pts = new Array(n + 1);
    pts[0] = 0.28 + hash1(seed * 1.7) * 0.44;
    pts[n] = pts[0];
    var amp = 0.5;
    for (var step = n; step > 1; step >>= 1) {
      for (var i = 0; i < n; i += step) {
        var a = pts[i];
        var b = pts[i + step];
        pts[i + step / 2] = (a + b) / 2 + (hash1(seed * 3.1 + i * 0.73 + step) - 0.5) * 2 * amp;
      }
      amp *= 0.5;
    }
    return function (u) {
      var xx = u - Math.floor(u);
      var f = xx * n;
      var i = Math.floor(f) % n;
      var t = f - Math.floor(f);
      var a = pts[i];
      var b = pts[i + 1];
      return a + (b - a) * t;
    };
  }

  var ridgeFar1 = makeRidge(11.7, 7);   // 129 control points
  var ridgeFar2 = makeRidge(47.3, 7);
  var ridgeSnow = makeRidge(91.9, 7);   // irregular Fuji snowline

  function gray(v) {
      var x = Math.round(clamp(v, 0, 255));
      return 'rgb(' + x + ',' + x + ',' + x + ')';
    }

    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function smoothstep(a, b, x) {
    if (b === a) return x < a ? 0 : 1;
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /* ---------------------------------------------------------------- sky */
  function drawSky(g, W, H, horizon) {
    var grd = g.createLinearGradient(0, 0, 0, horizon);
    grd.addColorStop(0, gray(115));
    grd.addColorStop(0.55, gray(190));
    grd.addColorStop(1, gray(241));
    g.fillStyle = grd;
    g.fillRect(-200, -H * 0.3, W + 400, horizon + H * 0.35);
  }

  function drawSun(g, W, horizon, H, s) {
    var R = Math.max(9, Math.min(W*.039,H*.17));
    var tt = clamp(s, 0, 1);
    var x = W * (.82 + .055 * Math.sin(tt*Math.PI));
    var y = horizon - H * (.31 + .07*Math.sin(tt*Math.PI));

    // soft radial halo, drawn first (two shells for a visible falloff)
        var haloR = R * 3.6;
        var halo = g.createRadialGradient(x, y, R * 0.55, x, y, haloR);
        halo.addColorStop(0, 'rgba(255,255,255,1)');
        halo.addColorStop(0.22, 'rgba(255,255,255,0.62)');
        halo.addColorStop(0.5, 'rgba(255,255,255,0.24)');
        halo.addColorStop(0.78, 'rgba(255,255,255,0.07)');
        halo.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = halo;
        g.fillRect(x - haloR, y - haloR, haloR * 2, haloR * 2);

        var tightR = R * 2.1;
        var tight = g.createRadialGradient(x, y, R * 0.8, x, y, tightR);
        tight.addColorStop(0, 'rgba(255,255,255,0.85)');
        tight.addColorStop(0.45, 'rgba(255,255,255,0.3)');
        tight.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = tight;
        g.fillRect(x - tightR, y - tightR, tightR * 2, tightR * 2);

    // crisp disc, with a thin ink rim so it reads at dithered scale
        g.fillStyle = gray(255);
        g.beginPath();
        g.arc(x, y, R, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(40,36,30,0.55)';
            g.lineWidth = 2.0;
            g.stroke();

    // a few thin cloud bands crossing the sky (closed, bumpy silhouettes)
    drawClouds(g, W, horizon, H, s);
  }

  function drawClouds(g, W, horizon, H, s) {
    var blobs = [
      { u: 0.16, y: 0.16, sp: 0.55, sc: 1.0, ph: 0.3 },
      { u: 0.62, y: 0.24, sp: 0.8, sc: 0.72, ph: 1.9 },
      { u: 0.86, y: 0.11, sp: 0.65, sc: 0.5, ph: 3.4 }
    ];
    // Each cloud is one closed silhouette of 72 points: four summed sines shape an
    // irregular crown, the lower half is squashed to a gently curved underside.
    var N = 72;
    var px = new Array(N);
    var py = new Array(N);
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      var cx = W * ((b.u + s * 0.02 * b.sp) % 1.02) - W * 0.01;
      var cy = horizon - H * b.y;
      var rw = W * 0.105 * b.sc;
      var rh = H * 0.066 * b.sc;
      for (var k = 0; k < N; k++) {
        var th = (k / N) * Math.PI * 2;
        var rr = 1
          + 0.20 * Math.sin(th * 3 + b.ph)
          + 0.12 * Math.sin(th * 5 + b.ph * 1.7 + 0.8)
          + 0.065 * Math.sin(th * 8 + b.ph * 2.3 + 2.1)
          + 0.035 * Math.sin(th * 13 + b.ph * 3.1 + 0.4);
        var st = Math.sin(th);
        var ct = Math.cos(th);
        px[k] = cx + rw * rr * ct;
        if (st <= 0) {
          py[k] = cy + rh * rr * st;                                   // bumpy crown
        } else {
          py[k] = cy + rh * 0.52 * Math.pow(st, 0.72) * (1 + 0.16 * Math.sin(ct * 2.6 + b.ph));
        }
      }

      g.fillStyle = gray(250);
      g.beginPath();
      g.moveTo(px[0], py[0]);
      for (var j = 1; j < N; j++) g.lineTo(px[j], py[j]);
      g.closePath();
      g.fill();

      // thin crown outline (upper half only)
      g.strokeStyle = 'rgba(52,48,42,0.38)';
      g.lineWidth = 1.1;
      g.beginPath();
      var started = false;
      for (var c = 0; c < N; c++) {
        if (py[c] <= cy + 0.4) {
          if (!started) { g.moveTo(px[c], py[c]); started = true; } else g.lineTo(px[c], py[c]);
        } else started = false;
      }
      g.stroke();

      // darker underside line along the curved base
      g.strokeStyle = gray(92);
      g.lineWidth = 1.8;
      g.beginPath();
      var under = false;
      for (var d = 0; d < N; d++) {
        if (py[d] > cy + 0.4) {
          if (!under) { g.moveTo(px[d], py[d]); under = true; } else g.lineTo(px[d], py[d]);
        } else under = false;
      }
      g.stroke();
    }
  }

  /* ---------------------------------------------------------------- ridges (fractal, 0.15 parallax) */
  function drawRidge(g, W, horizon, amp, par, lum, s, ridgeFn, phase) {
    var period = W * 1.9;
    var off = (s * 1500) * par;
    var x0 = -60;
    g.fillStyle = gray(lum);
    g.beginPath();
    g.moveTo(x0, horizon + 8);
    for (var x = x0; x <= W + 60; x += 5) {
      var u = ((x - off) / period + phase) % 1;
      if (u < 0) u += 1;
      g.lineTo(x, horizon - amp * ridgeFn(u));
    }
    g.lineTo(W + 60, horizon + 8);
    g.closePath();
    g.fill();
  }

  /* ---------------------------------------------------------------- Fuji */
  function drawFuji(g, W, horizon, H, s) {
    var traced = window.JP_FUJI;
    if (traced && traced.profile && traced.profile.length === 128 &&
        traced.inside && traced.snow && traced.lum && traced.gx && traced.gy) {
      drawTracedFuji(g, W, horizon, H, s, traced);
      return;
    }
    drawAnalyticFuji(g, W, horizon, H, s);
  }

  function tracedFujiPath(g, xs, ys, baseY) {
    var n = xs.length;
    var closed = typeof baseY === 'number';
    g.beginPath();
    if (closed) {
      g.moveTo(xs[0], baseY);
      g.lineTo(xs[0], ys[0]);
    } else {
      g.moveTo(xs[0], ys[0]);
    }
    // Quadratic midpoint joins soften the sampling facets without replacing the
    // photographed rim, shoulders and small skyline irregularities.
    for (var i = 1; i < n - 1; i++) {
      g.quadraticCurveTo(xs[i], ys[i], (xs[i] + xs[i + 1]) * 0.5, (ys[i] + ys[i + 1]) * 0.5);
    }
    g.lineTo(xs[n - 1], ys[n - 1]);
    if (closed) {
      g.lineTo(xs[n - 1], baseY);
      g.closePath();
    }
  }

  function drawTracedFuji(g, W, horizon, H, s, data) {
    // Keep Fuji in the distance while nearby wires and roofs cross the glass.
    var scale = 1 - .19*smoothstep(.78,.97,s);
    var cx = W * (.51 - .1*s);
    var baseY = horizon - H * 0.085;
    var fh = Math.min(H*.363,W*.268)*scale;
    var R = Math.min(W*.35,Math.max(W*.235,H*.78))*scale;
    if (fh < 24 || R < 14) return;

    var profile = data.profile;
    var n = profile.length;
    var cut = Number(data.cut) || 0.70;
    var summit = profile[0];
    for (var m = 1; m < n; m++) summit = Math.min(summit, profile[m]);
    var sourceSpan = Math.max(0.001, cut - summit);
    var topY = baseY - fh;
    var left = cx - R;
    var xs = new Array(n);
    var ys = new Array(n);

    for (var i = 0; i < n; i++) {
      xs[i] = left + (2 * R * i) / (n - 1);
      var height = clamp((cut - profile[i]) / sourceSpan, 0, 1);
      ys[i] = baseY - fh * height;
    }

    // A uniform rock underpaint closes the traced silhouette. The photograph's
    // empty sky rows above the summit are cropped: summit -> top, cut -> base.
    g.fillStyle = gray(0.24 * 255);
    tracedFujiPath(g, xs, ys, baseY);
    g.fill();

    var gx = data.gx | 0;
    var gy = data.gy | 0;
    var xEdges = new Array(gx + 1);
    var yEdges = new Array(gy + 1);
    for (var x = 0; x <= gx; x++) xEdges[x] = Math.round(left + (2 * R * x) / gx);
    for (var y = 0; y <= gy; y++) {
      var sourceY = cut * y / gy;
      yEdges[y] = Math.round(topY + ((sourceY - summit) / sourceSpan) * fh);
    }

    // Clip the 96 × 40 sampled photograph to the skyline. Integer backing-pixel
    // edges keep every cell crisp; only the shared Bayer pass supplies texture.
    g.save();
    tracedFujiPath(g, xs, ys, baseY);
    g.clip();
    for (var row = 0; row < gy; row++) {
      var cellY = yEdges[row];
      var cellH = yEdges[row + 1] - cellY;
      if (cellH <= 0 || !data.inside[row]) continue;
      for (var col = 0; col < gx; col++) {
        if (data.inside[row].charAt(col) !== '1') continue;
        var cellX = xEdges[col];
        var cellW = xEdges[col + 1] - cellX;
        if (cellW <= 0) continue;
        var snowNibble = parseInt(data.snow[row].charAt(col), 16);
        var lumNibble = parseInt(data.lum[row].charAt(col), 16);
        var snow = isFinite(snowNibble) ? snowNibble / 15 : 0;
        var rockLum = 0.16 + ((isFinite(lumNibble) ? lumNibble : 0) / 15) * 0.16;
        var lum = rockLum + (0.93 - rockLum) * snow;
        g.fillStyle = gray(lum * 255);
        g.fillRect(cellX, cellY, cellW, cellH);
      }
    }
    g.restore();

    // The photograph's foot disappears into atmospheric haze rather than ending
    // as a dark horizontal cutout. This affects only the lowest rock rows.
    g.save();
    tracedFujiPath(g, xs, ys, baseY);
    g.clip();
    var footHaze = g.createLinearGradient(0, baseY - H * 0.11, 0, baseY);
    footHaze.addColorStop(0, 'rgba(190,190,190,0)');
    footHaze.addColorStop(1, 'rgba(190,190,190,1)');
    g.fillStyle = footHaze;
    g.fillRect(left - 1, baseY - H * 0.11, 2 * R + 2, H * 0.11 + 1);
    g.restore();

    g.strokeStyle = gray(0.18 * 255);
    g.lineWidth = 1;
    tracedFujiPath(g, xs, ys);
    g.stroke();
  }

  function drawAnalyticFuji(g, W, horizon, H, s) {
    // Keep Fuji in the distance while nearby wires and roofs cross the glass.
    var scale = 1 - .19*smoothstep(.78,.97,s);
    var cx = W * (.51 - .1*s);
    var baseY = horizon + H * 0.012;
    var fh = Math.min(H*.46,W*.33)*scale;
    var R = Math.min(W*.35,Math.max(W*.235,H*.78))*scale;
    if (fh < 24 || R < 14) return;

    var N = 192;                       // 96 samples per flank
    var rim = R * 0.06;                // flattened crater rim ≈ 6% of R
    var xs = new Array(N + 1);
    var hs = new Array(N + 1);
    var heights = new Array(N + 1);

    for (var i = 0; i <= N; i++) {
      var r = -R + (2 * R * i) / N;
      var ar = Math.abs(r);
      var h = fh * Math.pow(Math.max(0, 1 - ar / R), 1.7);
      // A level rim with a shallow central crater, rather than a pointed summit.
      if (ar < rim) {
        var t = 1 - ar / rim;
        h = fh - fh * 0.025 * (1 - t * t);
      }
      xs[i] = cx + r;
      heights[i] = h;
      hs[i] = baseY - h;
    }

    // Ink-dark body, lit from the left. Even the lightest body value remains at
    // least 0.25 below the local sky; the darker end still dithers into detail.
    var bodyGrad = g.createLinearGradient(cx - R, 0, cx + R, 0);
    bodyGrad.addColorStop(0, gray(78));
    bodyGrad.addColorStop(0.45, gray(64));
    bodyGrad.addColorStop(1, gray(62));
    g.fillStyle = bodyGrad;
    g.beginPath();
    g.moveTo(xs[0], hs[0]);
    for (var p = 1; p <= N; p++) g.lineTo(xs[p], hs[p]);
    g.lineTo(xs[N], horizon + H * 0.02);
    g.lineTo(xs[0], horizon + H * 0.02);
    g.closePath();
    g.fill();

    // Fine erosion contours follow the same concave flank equation.
    g.strokeStyle = 'rgba(220,220,220,0.34)';
    g.lineWidth = 1.25;
    for (var c = 0; c < 3; c++) {
      g.beginPath();
      var started = false;
      for (var q = 0; q <= N; q++) {
        var rr = Math.abs(xs[q] - cx);
        if (rr > R * 0.84) continue;
        var hh = heights[q];
        var down = fh * (0.11 + c * 0.065);
        if (down > hh * 0.72) { started = false; continue; }
        var yy = hs[q] + down;
        if (!started) { g.moveTo(xs[q], yy); started = true; } else g.lineTo(xs[q], yy);
      }
      g.stroke();
    }

    // Bright snow: a cap on the upper ~28 % of the cone only. Its lower edge is an
    // irregular seven-octave fractal line that meets the flanks well above the base;
    // nothing is painted down the flanks to the foot.
    var snowBase = baseY - fh * 0.72;
    var lower = new Array(N + 1);
    var kFirst = -1, kLast = -1;
    for (var k = 0; k <= N; k++) {
      var jag = (ridgeSnow((xs[k] - cx) / R * 1.9 + 0.37) - 0.5) * fh * 0.11;
      var sl = snowBase + jag;
      if (hs[k] < sl - 0.5) {
        lower[k] = Math.min(sl, baseY);
        if (kFirst < 0) kFirst = k;
        kLast = k;
      } else {
        lower[k] = hs[k];
      }
    }
    if (kFirst >= 0 && kLast > kFirst) {
      g.fillStyle = gray(255);
      g.beginPath();
      g.moveTo(xs[kFirst], hs[kFirst]);
      for (var m = kFirst + 1; m <= kLast; m++) g.lineTo(xs[m], hs[m]);
      for (var d2 = kLast; d2 >= kFirst; d2--) g.lineTo(xs[d2], lower[d2]);
      g.closePath();
      g.fill();

      // The broken snowline stays separate from the crater rim.
      g.strokeStyle = gray(108);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(xs[kFirst], lower[kFirst]);
      for (var z = kFirst + 1; z <= kLast; z++) g.lineTo(xs[z], lower[z]);
      g.stroke();
    }

    // Thin 1 px body outline: a continuous silhouette, never a fat dark band
    // swallowing the snow cap.
    g.strokeStyle = gray(76);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(xs[0], hs[0]);
    for (var q0 = 1; q0 <= N; q0++) g.lineTo(xs[q0], hs[q0]);
    g.stroke();

    g.strokeStyle = gray(72);
    g.lineWidth = 2;
    g.beginPath();
    var rimStarted = false;
    for (var cr = 0; cr <= N; cr++) {
      if (Math.abs(xs[cr] - cx) > rim) continue;
      var cy = hs[cr] + Math.min(5, heights[cr] * 0.08);
      if (!rimStarted) { g.moveTo(xs[cr], cy); rimStarted = true; } else g.lineTo(xs[cr], cy);
    }
    g.stroke();
  }

  /* ---------------------------------------------------------------- ground */
  function drawGround(g, W, horizon, H, s) {
    var grd = g.createLinearGradient(0, horizon, 0, H);
    grd.addColorStop(0, gray(198));
    grd.addColorStop(1, gray(226));
    g.fillStyle = grd;
    g.fillRect(-100, horizon, W + 200, H - horizon + 100);

    // field furrows scrolling at 0.7
    var band = H * 0.052;
    var off = (s * 1500) * 0.7;
    var y0 = horizon - (off % band);
    g.strokeStyle = 'rgba(30,30,30,0.16)';
    g.lineWidth = 1.2;
    g.beginPath();
    for (var y = y0; y < H + 40; y += band * 0.42) {
      g.moveTo(-100, y);
      g.lineTo(W + 100, y);
    }
    g.stroke();

    // short furrow ticks, broken by parallax
    g.strokeStyle = 'rgba(30,30,30,0.13)';
    g.lineWidth = 1.4;
    g.beginPath();
    var row0 = Math.floor(y0 / (band * 0.42));
    for (var r2 = row0; r2 < row0 + 40; r2++) {
      var yy = horizon + r2 * band * 0.42 - (off % band);
      if (yy < horizon || yy > H) continue;
      for (var xx = -100 + hash1(r2 * 3.1) * 120; xx < W + 100; xx += 90 + hash1(r2 * 7.7 + xx) * 80) {
        g.moveTo(xx, yy);
        g.lineTo(xx + 26 + hash1(xx * 0.7) * 40, yy + 3 + hash1(r2) * 6);
      }
    }
    g.stroke();
  }

  /* ---------------------------------------------------------------- town (parallax 0.45) */
  var TOWN_PERIOD = 700;
  var TOWN_SLOTS = 18;
    var TOWN_ITEMS = (function () {
      var items = [];
      var gap = 9;
      var slotW = (TOWN_PERIOD - gap * (TOWN_SLOTS - 1)) / TOWN_SLOTS;
      for (var i = 0; i < TOWN_SLOTS; i++) {
        var r = hash1(i * 3.31 + 0.7);
        var roll = hash1(i * 7.13 + 2.1);
        var type;
              var w;
              if (i % 7 === 3 || i % 11 === 8) { type = 'pagoda'; w = slotW * 1.75; }
              else if (roll < 0.40) { type = 'apartment'; w = slotW * (1.05 + r * 0.5); }
              else { type = 'machiya'; w = slotW * (0.82 + r * 0.62); }
        var x = i * slotW + i * gap;
        items.push({
          x: x,
          w: Math.max(26, Math.min(w, TOWN_PERIOD - x - gap)),
          type: type,
          r: r,
          h: 0.72 + hash1(i * 5.77 + 4) * 0.5
        });
      }
      return items;
    })();

  function drawTown(g, W, horizon, H, s) {
    var off = -s*W*2.8;
    // Raised town layer: the ground line sits just behind the platform's top rail
    // (rail top = 0.838 H − 0.115 H = 0.723 H), so every roof clears the railing and
    // the feet are tucked behind the platform edge instead of buried.
    var baseY = horizon + H * 0.105;
    var hMax = H * 0.165;

    // rice-field strips with texture lines (same 0.45 layer), drawn BEHIND the town
    var bandH = H * 0.052;
    var roff = -off;
    for (var b = 0; b < 3; b++) {
      var y = horizon + H * 0.045 + b * bandH;
      if (y < horizon + H * 0.03 || y > H * 0.90) continue;
      g.fillStyle = gray(b % 2 === 0 ? 206 : 196);
      g.fillRect(-100, y, W + 200, bandH * 0.92);
      g.strokeStyle = 'rgba(30,30,30,0.18)';
      g.lineWidth = 1.3;
      g.beginPath();
      var startX = -((roff * 0.7) % 150);
      for (var xx2 = startX; xx2 < W + 200; xx2 += 150) {
        g.moveTo(xx2, y + 4);
        g.lineTo(xx2 + 60 + hash1(Math.round((xx2+roff*.7)/150)+b) * 90, y + 4);
        g.moveTo(xx2 + 40, y + bandH * 0.45);
        g.lineTo(xx2 + 110, y + bandH * 0.45);
      }
      g.stroke();
    }

    var first = Math.floor((-off - 260) / TOWN_PERIOD) - 1;
    var last = Math.floor((W - off + 260) / TOWN_PERIOD) + 1;
    for (var tile = first; tile <= last; tile++) {
      var ox = tile * TOWN_PERIOD + off;
      for (var i = 0; i < TOWN_ITEMS.length; i++) {
        var it = TOWN_ITEMS[i];
        var x = ox + it.x;
        if (x < -260 || x > W + 260) continue;
        drawStructure(g, x, baseY, it.w, hMax * it.h, it.type, it.r);
      }
    }
  }

  function drawStructure(g, x, baseY, w, hMax, type, r) {
    if (type === 'pagoda') drawPagoda(g, x, baseY, w, hMax, r);
    else if (type === 'apartment') drawApartment(g, x, baseY, w, hMax, r);
    else drawMachiya(g, x, baseY, w, hMax, r);
  }

  function drawMachiya(g, x, baseY, w, hMax, r) {
    var bw = w * 0.9;
    var bx = x - bw / 2;
    var bh = hMax * (0.20 + r * 0.18);
    var roofY = baseY - bh;
    var roofH = Math.max(4, hMax * (0.10 + r * 0.05));
    var over = w * 0.16;

    // body
    g.fillStyle = gray(150);
    g.fillRect(bx, roofY, bw, bh);

    // upper-floor windows: dark panes, a few lit
    var cols = Math.max(2, Math.floor(bw / 24));
    var pad = Math.max(3, bw * 0.09);
    var gw = (bw - pad * 2 - (cols - 1) * 3) / cols;
    var gh = Math.max(5, bh * 0.34);
    for (var cx = 0; cx < cols; cx++) {
      for (var cy = 0; cy < 2; cy++) {
        var wx = bx + pad + cx * (gw + 3);
        var wy = roofY + pad * 1.4 + cy * (gh + pad * 0.7);
        g.fillStyle = gray(46);
        g.fillRect(wx, wy, gw, gh);
        if (hash1(cx * 3.7 + cy * 9.1 + r * 13) > 0.55) {
          g.fillStyle = gray(238);
          g.fillRect(wx + 1.6, wy + 1.6, gw - 3.2, gh - 3.2);
        }
      }
    }

    // trapezoid roof with a deep overhang
    g.fillStyle = gray(64);
    g.beginPath();
    g.moveTo(bx - over, roofY + 1);
    g.lineTo(bx + bw + over, roofY + 1);
    g.lineTo(bx + bw * 0.74 + over * 0.30, roofY - roofH);
    g.lineTo(bx + bw * 0.26 - over * 0.30, roofY - roofH);
    g.closePath();
    g.fill();

    // visible eave line along the lower edge, past the corners
    g.strokeStyle = gray(236);
    g.lineWidth = Math.max(1.6, w * 0.045);
    g.beginPath();
    g.moveTo(bx - over - w * 0.04, roofY + 1.5);
    g.lineTo(bx + bw + over + w * 0.04, roofY + 1.5);
    g.stroke();

    // fascia line under the eave
    g.strokeStyle = gray(176);
    g.lineWidth = Math.max(1, w * 0.02);
    g.beginPath();
    g.moveTo(bx - over * 0.55, roofY - roofH * 0.30);
    g.lineTo(bx + bw + over * 0.55, roofY - roofH * 0.30);
    g.stroke();

    // lit shopfront band with mullions
    g.fillStyle = gray(232);
    g.fillRect(bx + bw * 0.10, baseY - bh * 0.46, bw * 0.80, bh * 0.36);
    g.fillStyle = gray(52);
    var bars = 4;
    for (var b2 = 1; b2 < bars; b2++) {
      g.fillRect(bx + bw * (0.10 + 0.80 * b2 / bars), baseY - bh * 0.46, Math.max(1.2, bw * 0.014), bh * 0.36);
    }
    // a lantern hanging on the eave
    g.fillStyle = gray(246);
    g.fillRect(bx + bw * 0.60, roofY - roofH - 4, Math.max(4, w * 0.075), 6);
  }

  function drawPagoda(g, x, baseY, w, hMax, r) {
    // Built DOWNWARD from the spire: the spire sits on top, roofs widen from the
    // top tier (narrowest) to the fifth (widest), and the lowest body's foot rests
    // on the town ground line (baseY).
    function pagodaGeo(tw) {
      var tiers = [];
      var spire = tw * 0.66;
      var total = spire;
      for (var i = 0; i < 5; i++) {
        var bw = tw * (0.56 + 0.11 * i);
        var bh = bw * 0.40;
        var rh = bw * 0.34;
        tiers.push({ bw: bw, bh: bh, rh: rh });
        total += bh + rh;
      }
      return { tiers: tiers, total: total, spire: spire };
    }
    var tierW = Math.min(w * 0.80, hMax * 0.30);
    var cap = hMax * 0.92;
    var geo = pagodaGeo(tierW);
    if (geo.total > cap) {
      tierW *= cap / geo.total;
      geo = pagodaGeo(tierW);
    }
    if (tierW < 6) return;
    var sp = geo.spire;
    var topY = baseY - geo.total;          // finial tip
    var sB = topY + sp;                    // foot of spire = ridge of the top roof

    // ---- spire: finial ball, tapered shaft, rings, water-flame collar ----
    g.fillStyle = gray(46);
    g.beginPath();
    g.arc(x, topY + sp * 0.09, Math.max(1.2, tierW * 0.055), 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x - Math.max(0.8, tierW * 0.032), sB);
    g.lineTo(x - Math.max(0.5, tierW * 0.016), topY + sp * 0.05);
    g.lineTo(x + Math.max(0.5, tierW * 0.016), topY + sp * 0.05);
    g.lineTo(x + Math.max(0.8, tierW * 0.032), sB);
    g.closePath();
    g.fill();
    for (var rr = 0; rr < 5; rr++) {
      var rw = tierW * (0.075 + rr * 0.018);
      var ry = topY + sp * (0.24 + rr * 0.095);
      g.fillRect(x - rw, ry, rw * 2, Math.max(1, sp * 0.032));
    }
    g.fillStyle = gray(60);
    g.beginPath();
    g.moveTo(x - tierW * 0.17, sB);
    g.quadraticCurveTo(x - tierW * 0.09, sB - sp * 0.16, x, sB - sp * 0.24);
    g.quadraticCurveTo(x + tierW * 0.09, sB - sp * 0.16, x + tierW * 0.17, sB);
    g.closePath();
    g.fill();
    g.fillStyle = gray(182);
    g.fillRect(x - tierW * 0.10, sB - sp * 0.06, tierW * 0.20, Math.max(1, sp * 0.035));

    // ---- five tiers, top to bottom; each roof's ridge starts at `ty` ----
    var ty = sB;
    for (var i = 0; i < 5; i++) {
      var t = geo.tiers[i];
      var bw2 = t.bw;
      var bh2 = t.bh;
      var rh2 = t.rh;
      var ew = bw2 * 1.34;                 // eave width with overhang
      var ridgeW = bw2 * 0.72;
      var eaveY = ty + rh2;                // roof's lower edge = body top
      var bodyBottom = eaveY + bh2;
      var lift = rh2 * 0.20;               // upturned eave tips

      // body wall, shaded right third, dark corner posts and window bays
      g.fillStyle = gray(156);
      g.fillRect(x - bw2 / 2, eaveY - 1, bw2, bh2 + 1);
      g.fillStyle = 'rgba(18,18,18,0.22)';
      g.fillRect(x + bw2 * 0.16, eaveY - 1, bw2 * 0.34, bh2 + 1);
      g.fillStyle = gray(60);
      var winY = eaveY + bh2 * 0.24;
      var winH = Math.max(1.5, bh2 * 0.44);
      for (var wb = 0; wb < 3; wb++) {
        g.fillRect(x - bw2 * 0.36 + wb * bw2 * 0.255, winY, bw2 * 0.16, winH);
      }
      g.fillStyle = gray(74);
      var postW = Math.max(1.1, bw2 * 0.09);
      g.fillRect(x - bw2 / 2, eaveY - 1, postW, bh2 + 1);
      g.fillRect(x + bw2 / 2 - postW, eaveY - 1, postW, bh2 + 1);
      // base beam / balcony band at the foot of the body
      g.fillRect(x - bw2 * 0.52, bodyBottom - Math.max(1.1, bh2 * 0.15), bw2 * 1.04, Math.max(1.1, bh2 * 0.15));

      // roof: concave flanks flaring out to upturned eave tips
      g.fillStyle = gray(54);
      g.beginPath();
      g.moveTo(x - ridgeW / 2, ty);
      g.lineTo(x + ridgeW / 2, ty);
      g.bezierCurveTo(x + ridgeW / 2 + ew * 0.07, ty + rh2 * 0.44,
                      x + ew * 0.40, ty + rh2 * 0.76,
                      x + ew / 2, eaveY - lift);
      g.quadraticCurveTo(x + ew * 0.34, eaveY + rh2 * 0.10, x, eaveY + rh2 * 0.07);
      g.quadraticCurveTo(x - ew * 0.34, eaveY + rh2 * 0.10, x - ew / 2, eaveY - lift);
      g.bezierCurveTo(x - ew * 0.40, ty + rh2 * 0.76,
                      x - ridgeW / 2 - ew * 0.07, ty + rh2 * 0.44,
                      x - ridgeW / 2, ty);
      g.closePath();
      g.fill();

      // lit eave edge following the curved underside
      g.strokeStyle = gray(238);
      g.lineWidth = Math.max(1.1, bw2 * 0.06);
      g.beginPath();
      g.moveTo(x - ew / 2, eaveY - lift);
      g.quadraticCurveTo(x - ew * 0.34, eaveY + rh2 * 0.10, x, eaveY + rh2 * 0.07);
      g.quadraticCurveTo(x + ew * 0.34, eaveY + rh2 * 0.10, x + ew / 2, eaveY - lift);
      g.stroke();

      // ridge highlight
      g.strokeStyle = gray(196);
      g.lineWidth = Math.max(1, bh2 * 0.05);
      g.beginPath();
      g.moveTo(x - ridgeW / 2, ty + 0.6);
      g.lineTo(x + ridgeW / 2, ty + 0.6);
      g.stroke();

      // corner wind-bell drop on the lower tiers
      if (i > 1) {
        g.fillStyle = gray(70);
        g.fillRect(x + ew / 2 - Math.max(1, bw2 * 0.06), eaveY - lift, Math.max(1, bw2 * 0.07), Math.max(1.5, rh2 * 0.26));
      }

      ty = bodyBottom;
    }
  }

  function drawApartment(g, x, baseY, w, hMax, r) {
    var bw = w * 0.94;
    var bh = hMax * (0.36 + r * 0.30);
    var bx = x - bw / 2;
    g.fillStyle = gray(162);
    g.fillRect(bx, baseY - bh, bw, bh);
    // shaded right face
    g.fillStyle = 'rgba(20,20,20,0.20)';
    g.fillRect(bx + bw * 0.88, baseY - bh, bw * 0.12, bh);

    // window grid with lit dots
    var cols = Math.max(2, Math.floor(bw / 26));
    var rows = Math.max(3, Math.floor(bh / 32));
    var pad = Math.max(4, bw * 0.08);
    var gap = Math.max(3, bw * 0.045);
    var gw = (bw - pad * 2 - gap * (cols - 1)) / cols;
    var gh = (bh - pad * 2 - gap * (rows - 1)) / rows;
    for (var cx = 0; cx < cols; cx++) {
      for (var cy = 0; cy < rows; cy++) {
        var wx = bx + pad + cx * (gw + gap);
        var wy = baseY - bh + pad + cy * (gh + gap);
        var lit = hash1(cx * 7.3 + cy * 13.1 + r * 29) > 0.40;
        g.fillStyle = gray(lit ? 244 : 52);
        g.fillRect(wx, wy, gw, gh);
      }
    }

    // rooftop penthouse and antenna
    g.fillStyle = gray(112);
    g.fillRect(bx + bw * 0.10, baseY - bh - bh * 0.11, bw * 0.32, bh * 0.11);
    g.strokeStyle = gray(70);
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(bx + bw * 0.74, baseY - bh - bh * 0.11);
    g.lineTo(bx + bw * 0.74, baseY - bh - bh * 0.30);
    g.stroke();
  }

  /* ---------------------------------------------------------------- platform (0.7) */
  function drawPlatform(g, W, H, s) {
    var off = -s*W*6.4;
    var platY = H * 0.838;

    // deck
    g.fillStyle = gray(176);
    g.fillRect(-100, platY, W + 200, H - platY + 100);
    // top edge
    g.fillStyle = gray(238);
    g.fillRect(-100, platY, W + 200, 3);

    // tactile paving strip: a row of dabs along the edge
    var dabH = Math.max(4, H * 0.012);
    var gap = Math.max(7, W * 0.013);
    var off2 = off % gap;
    g.fillStyle = gray(96);
    for (var x = -100 + off2; x < W + 100; x += gap) {
      var ww = Math.max(4, gap * 0.42);
      g.fillRect(x, platY + 7, ww, dabH);
    }
    // a second, brighter line of tactile bars
    g.fillStyle = gray(226);
    for (var x2 = -100 + off2; x2 < W + 100; x2 += gap) {
      g.fillRect(x2 + 1, platY + 7 + dabH + 3, Math.max(3, gap * 0.24), Math.max(2, dabH * 0.5));
    }

    // railing: posts, top rail, mid rail
    var postGap = Math.max(38, W * 0.062);
    var postOff = off % postGap;
    var railTop = platY - H * 0.115;
    g.strokeStyle = gray(78);
    g.lineWidth = Math.max(2, H * 0.006);
    g.beginPath();
    g.moveTo(-100, railTop);
    g.lineTo(W + 100, railTop);
    g.stroke();
    g.beginPath();
    g.moveTo(-100, railTop + (platY - railTop) * 0.45);
    g.lineTo(W + 100, railTop + (platY - railTop) * 0.45);
    g.stroke();
    g.lineWidth = Math.max(2.4, H * 0.008);
    g.beginPath();
    for (var px = -100 + postOff; px < W + 100; px += postGap) {
      g.moveTo(px, platY);
      g.lineTo(px, railTop);
    }
    g.stroke();
  }

  /* ---------------------------------------------------------------- telegraph poles (parallax 1.0) */
  function drawPoles(g, W, horizon, H, s) {
    var span = 152;
    var off = s*W*7.2;
    var topY = H * 0.68;
    var baseY = H * 0.995;

    var k0 = Math.floor((off - 260) / span);
    var xs = [];
    for (var k = k0; k * span - off < W + 260; k++) xs.push(k * span - off);

    // wires first: four catenaries, each 24 segments
    g.strokeStyle = gray(42);
    g.lineWidth = Math.max(1, H * 0.0026);
    for (var wire = 0; wire < 4; wire++) {
      var wy = topY + 3 + wire * 12;
      g.beginPath();
      for (var i = 0; i < xs.length - 1; i++) {
        var x0 = xs[i];
        var x1 = xs[i + 1];
        var sagBase = 7 + wire * 3.2;
        for (var seg = 0; seg <= 24; seg++) {
          var t = seg / 24;
          var xx = x0 + (x1 - x0) * t;
          var sag = Math.sin(Math.PI * t) * sagBase * (0.85 + 0.3 * hash1(i * 13.7 + wire * 3.1));
          var yy = wy + sag;
          if (seg === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
        }
      }
      g.stroke();
    }

    // poles
    for (var p = 0; p < xs.length; p++) {
      drawPole(g, xs[p], topY, baseY, p);
    }
  }

  function drawPole(g, x, topY, baseY, idx) {
    // tapered pole
    g.fillStyle = gray(52);
    g.beginPath();
    g.moveTo(x - 3.4, baseY);
    g.lineTo(x - 2.1, topY);
    g.lineTo(x + 2.1, topY);
    g.lineTo(x + 3.4, baseY);
    g.closePath();
    g.fill();

    // crossarm
    g.fillRect(x - 16, topY + 5, 32, 4.4);

    // two insulators on the crossarm ends (knuckle + body)
    for (var side = -1; side <= 1; side += 2) {
      var ix = x + side * 14;
      g.fillRect(ix - 1.6, topY - 2, 3.2, 11);
      g.beginPath();
      g.arc(ix, topY - 2, 2.9, Math.PI, Math.PI * 2);
      g.fill();
    }

    // transformer every third pole: tank, bushings, stay wire
    if (idx % 3 === 0) {
      var tx = x - 13;
      var ty = topY + 44;
      g.fillStyle = gray(74);
      g.fillRect(tx, ty, 26, 30);
      g.fillStyle = gray(128);
      g.fillRect(tx, ty, 26, 6);
      g.fillStyle = gray(46);
      g.fillRect(tx + 5, ty + 12, 4, 8);
      g.fillRect(tx + 17, ty + 12, 4, 8);
      g.fillRect(tx - 3, ty + 26, 32, 4);
      g.strokeStyle = gray(60);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(tx + 13, ty + 30);
      g.lineTo(tx + 13, baseY);
      g.stroke();
    }
  }

  /* ---------------------------------------------------------------- station signs */
  // The board and the route share the frame's one stop index. Reserve independent
  // ink bounds for the number, Japanese name and Latin name at every aspect ratio.
  function drawStationSigns(g,w,h,s) {
    var place = stations[signIndex];
    var width = clamp(w*.212,122,212);
    var height = clamp(h*.195,52,66);
    var phase = clamp((s-STATION_S[signIndex])/.08,-1,1);
    var x = Math.round(w*(.893-.079*phase)-width);
    var y = Math.round(h*.81-height);
    var number = Math.round(width*.228);
    var mid = x+(number+width)*.5;
    glass.sign = {x:glass.left.x+x, y:glass.left.y+y, w:width, h:height};
    g.save();
    g.fillStyle = gray(45);
    for (var side of [.13,.87]) g.fillRect(x+width*side,y+height,3,h*.105);
    g.fillStyle = 'rgba(22,22,22,.22)';
    g.fillRect(x+3,y+4,width,height);
    g.fillStyle = gray(23);
    g.fillRect(x,y,width,height);
    g.fillStyle = gray(253);
    g.fillRect(x+number,y+2,width-number-2,height-4);

    function label(text,cx,cy,room,size,family,tone) {
      g.font = 'bold '+size+'px '+family;
      var metrics = g.measureText(text);
      var up = metrics.actualBoundingBoxAscent, down = metrics.actualBoundingBoxDescent;
      g.fillStyle = gray(tone);
      g.fillText(text,Math.round(cx),Math.round(cy+(up-down)/2),room);
    }
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    label('0'+(signIndex+1),x+number*.5,y+height*.5,number-7,Math.floor(height*.30),MONO,252);
    label(place.jp,mid,y+height*.35,width-number-13,Math.floor(height*.425),SERIF,12);
    label(place.name.toUpperCase(),mid,y+height*.758,width-number-13,Math.floor(height*.218),SANS,22);
    g.restore();
  }

  /* ---------------------------------------------------------------- compose */
  function drawLandscape(g, w, h, s) {
    var horizon = h * 0.62;

    drawSky(g, w, h, horizon);
    g.save();
    if (raining) g.globalAlpha = .48;
    drawSun(g, w, horizon, h, s);
    g.restore();
    drawRidge(g, w, horizon, h * 0.105, 0.15, 190, s, ridgeFar1, 0.0);
    drawRidge(g, w, horizon, h * 0.165, 0.15, 182, s, ridgeFar2, 0.37);
    g.save();
    g.globalAlpha = 1-smoothstep(.11,.23,s);
    if (s<.23) drawFuji(g,w,horizon,h,s);
    g.restore();

    // Atmospheric haze at the base of the far layer.
    var haze = g.createLinearGradient(0, horizon - h * 0.10, 0, horizon + h * 0.075);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    haze.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = haze;
    g.fillRect(-200, horizon - h * 0.11, w + 400, h * 0.19);

    drawGround(g, w, horizon, h, s);
    // Each stop's landmark stands behind the town and slides with the land.
    if (JP.landmarks) JP.landmarks.draw(g, w, horizon, h, s, W);
    drawTown(g, w, horizon, h, s);
    drawPlatform(g, w, h, s);
    drawPoles(g, w, horizon, h, s);
    // The tunnel is the station change itself: portal, streaming bore, lamps, the lit exit.
    if (JP.tunnel) JP.tunnel.draw(g, w, h, s, W, performance.now(), reducedMotion(), glass.cx);
  }

  function roundedRectPath(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  // Sampled rather than a single primitive: 16 steps per corner give the large
  // foreground seat a 64-segment curved silhouette at every backing size.
  function roundedPolyRectPath(g, x, y, w, h, r, steps) {
    r = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    var i, a;
    for (i = 0; i <= steps; i++) {
      a = -Math.PI * 0.5 + (Math.PI * 0.5 * i) / steps;
      g.lineTo(x + w - r + Math.cos(a) * r, y + r + Math.sin(a) * r);
    }
    g.lineTo(x + w, y + h - r);
    for (i = 0; i <= steps; i++) {
      a = (Math.PI * 0.5 * i) / steps;
      g.lineTo(x + w - r + Math.cos(a) * r, y + h - r + Math.sin(a) * r);
    }
    g.lineTo(x + r, y + h);
    for (i = 0; i <= steps; i++) {
      a = Math.PI * 0.5 + (Math.PI * 0.5 * i) / steps;
      g.lineTo(x + r + Math.cos(a) * r, y + h - r + Math.sin(a) * r);
    }
    g.lineTo(x, y + r);
    for (i = 0; i <= steps; i++) {
      a = Math.PI + (Math.PI * 0.5 * i) / steps;
      g.lineTo(x + r + Math.cos(a) * r, y + r + Math.sin(a) * r);
    }
    g.closePath();
  }

  function drawWall(g, w, h) {
    // Mid-grey laminated panelling, with a quiet vertical grain rather than a
    // flat colour field. Everything is still natural greyscale before quantising.
    var wall = g.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, gray(126));
    wall.addColorStop(0.55, gray(116));
    wall.addColorStop(1, gray(106));
    g.fillStyle = wall;
    g.fillRect(-12, -12, w + 24, h + 24);

    var shine = g.createLinearGradient(0,h*.064,0,h*.25);
    shine.addColorStop(0,'rgba(0,0,0,.46)');
    shine.addColorStop(.37,'rgba(255,255,255,.14)');
    shine.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.fillRect(0,h*.06,w,h*.19);
    g.lineWidth = 0.65;
    var light = [], dark = [];
    for (var i = 0; i < Math.ceil(w / 4) + 5; i++) {
      var x = i * 4 - 8 + hash1(i * 2.73) * 1.8;
      (i % 3 === 0 ? dark : light).push(x);
    }
    g.strokeStyle = 'rgba(235,235,235,0.18)';
    g.beginPath();
    for (var a = 0; a < light.length; a++) {
      g.moveTo(light[a], -4);
      g.lineTo(light[a] + hash1(a * 8.1) * 1.2, h + 4);
    }
    g.stroke();
    g.strokeStyle = 'rgba(24,24,24,0.14)';
    g.beginPath();
    for (var b = 0; b < dark.length; b++) {
      g.moveTo(dark[b], -4);
      g.lineTo(dark[b] - hash1(b * 4.7) * 1.1, h + 4);
    }
    g.stroke();

    // Panel joints and their narrow lit edges establish the carriage wall.
    g.strokeStyle = gray(82);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, h * 0.724);
    g.lineTo(w, h * 0.724);
    g.moveTo(w * 0.025, h * 0.07);
    g.lineTo(w * 0.025, h * 0.76);
    g.moveTo(w * 0.974, h * 0.07);
    g.lineTo(w * 0.974, h * 0.76);
    g.stroke();
    g.strokeStyle = 'rgba(225,225,225,0.38)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, h * 0.724 + 2);
    g.lineTo(w, h * 0.724 + 2);
    g.stroke();
  }

  function drawWindowFrame(g, win, seal) {
    var bevel = Math.max(3, seal * 0.82);
    g.beginPath();
    roundedRectPath(g, win.x - bevel, win.y - bevel, win.w + bevel * 2, win.h + bevel * 2, win.r + bevel);
    var metal = g.createLinearGradient(0,win.y,0,win.y+win.h);
    metal.addColorStop(0,gray(245));
    metal.addColorStop(.2,gray(146));
    metal.addColorStop(.78,gray(106));
    metal.addColorStop(1,gray(221));
    g.fillStyle = metal;
    g.fill();
    g.strokeStyle = gray(68);
    g.lineWidth = 1.5;
    g.stroke();

    // The dark rubber gasket is exactly the band between this outer shape and
    // the inset glass: 2% of the window height.
    g.beginPath();
    roundedRectPath(g, win.x, win.y, win.w, win.h, win.r);
    g.fillStyle = gray(19);
    g.fill();
    g.strokeStyle = gray(71);
    g.lineWidth = 1;
    g.stroke();
  }

  function glassRect(win, seal) {
    return {
      x: win.x + seal,
      y: win.y + seal,
      w: win.w - seal * 2,
      h: win.h - seal * 2,
      r: Math.max(2, win.r - seal * 0.55)
    };
  }

  function clipTwoWindows(g, left, main) {
    g.beginPath();
    roundedRectPath(g, left.x, left.y, left.w, left.h, left.r);
    roundedRectPath(g, main.x, main.y, main.w, main.h, main.r);
    g.clip();
  }

  function drawShade(g, win) {
    // A roller blind pulled down just 4% into the glass, with a weighted bar.
    var sh = win.h * 0.04;
    var bar = Math.max(2, win.h * 0.012);
    g.fillStyle = gray(91);
    g.fillRect(win.x - 1, win.y - 1, win.w + 2, sh + 1);
    g.fillStyle = gray(48);
    g.fillRect(win.x - 1, win.y + sh, win.w + 2, bar);
    g.fillStyle = gray(174);
    g.fillRect(win.x, win.y + sh + bar, win.w, 1);
  }

  function drawSeat(g, w, h) {
    var sy = h * 0.76;
    var wide = w / h > 1.25;
    var sx = w * (wide ? 0.48 : 0.24);
    var sw = w * (wide ? 0.57 : 0.81);
    var seatMid = w * (wide ? 0.77 : 0.62);
    var sh = h * 0.30;
    var radius = h * 0.035;

    g.beginPath();
    roundedPolyRectPath(g, sx, sy + 3, sw, sh, radius, 16);
    g.fillStyle = gray(35);
    g.fill();

    var fabric = g.createLinearGradient(0, sy, 0, h);
    fabric.addColorStop(0, gray(86));
    fabric.addColorStop(0.45, gray(70));
    fabric.addColorStop(1, gray(52));
    g.beginPath();
    roundedPolyRectPath(g, sx, sy, sw, sh, radius, 16);
    g.fillStyle = fabric;
    g.fill();

    // Upholstery weave, clipped to the foreground seat rather than printed on
    // the wall. The controls remain separate DOM buttons above this artwork.
    g.save();
    g.beginPath();
    roundedPolyRectPath(g, sx, sy, sw, sh, radius, 16);
    g.clip();
    g.strokeStyle = 'rgba(225,225,225,0.10)';
    g.lineWidth = 0.7;
    g.beginPath();
    for (var x = -4; x < w + 5; x += 5) {
      g.moveTo(x, sy);
      g.lineTo(x + 2, h + 4);
    }
    g.stroke();
    g.strokeStyle = 'rgba(18,18,18,0.13)';
    g.beginPath();
    for (var yy = sy + 5; yy < h + 4; yy += 6) {
      g.moveTo(0, yy);
      g.lineTo(w, yy + 1);
    }
    g.stroke();
    g.restore();

    // Padded headrest and stitched side bolsters.
    g.beginPath();
    roundedRectPath(g, sx + sw * 0.035, sy + h * 0.009, sw * 0.93, h * 0.105, h * 0.027);
    g.fillStyle = 'rgba(180,180,180,0.13)';
    g.fill();
    g.strokeStyle = gray(119);
    g.lineWidth = 1.1;
    g.stroke();
    g.strokeStyle = gray(42);
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(sx + sw * 0.06, sy + h * 0.11);
    g.lineTo(sx + sw * 0.045, h);
    g.moveTo(sx + sw * 0.94, sy + h * 0.11);
    g.lineTo(sx + sw * 0.96, h);
    g.stroke();

    // White antimacassar draped over the headrest, with a folded crown and a
    // gently scalloped lower hem. Lum 0.90 keeps it paper-white after dithering.
    var cw = w * (wide ? 0.28 : 0.31);
    var cx = seatMid - cw * 0.5;
    var cy = sy - h * 0.006;
    var ch = h * 0.065;
    var cloth = g.createLinearGradient(0, cy, 0, cy + ch);
    cloth.addColorStop(0, gray(246));
    cloth.addColorStop(0.35, gray(232));
    cloth.addColorStop(1, gray(222));
    g.beginPath();
    g.moveTo(cx + h * 0.012, cy);
    g.lineTo(cx + cw - h * 0.012, cy);
    g.quadraticCurveTo(cx + cw, cy, cx + cw, cy + h * 0.012);
    g.lineTo(cx + cw - 2, cy + ch * 0.84);
    g.bezierCurveTo(cx + cw * 0.79, cy + ch * 0.91,
                    cx + cw * 0.69, cy + ch * 1.02,
                    cx + cw * 0.51, cy + ch * 0.95);
    g.bezierCurveTo(cx + cw * 0.31, cy + ch * 1.04,
                    cx + cw * 0.18, cy + ch * 0.91,
                    cx + 2, cy + ch * 0.86);
    g.lineTo(cx, cy + h * 0.012);
    g.quadraticCurveTo(cx, cy, cx + h * 0.012, cy);
    g.closePath();
    g.fillStyle = cloth;
    g.fill();
    g.strokeStyle = gray(154);
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.52)';
    g.fillRect(cx + 3, cy + 3, cw - 6, h * 0.012);
    g.strokeStyle = 'rgba(140,140,140,0.38)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(cx + cw * 0.22, cy + ch * 0.15);
    g.quadraticCurveTo(cx + cw * 0.18, cy + ch * 0.50, cx + cw * 0.23, cy + ch * 0.79);
    g.moveTo(cx + cw * 0.76, cy + ch * 0.12);
    g.quadraticCurveTo(cx + cw * 0.82, cy + ch * 0.48, cx + cw * 0.75, cy + ch * 0.80);
    g.stroke();
    g.save();
    g.setLineDash([3, 3]);
    g.strokeStyle = gray(165);
    g.beginPath();
    g.moveTo(cx + 6, cy + ch * 0.79);
    g.quadraticCurveTo(cx + cw * 0.5, cy + ch * 0.90, cx + cw - 6, cy + ch * 0.78);
    g.stroke();
    g.restore();

    // Latched tray table: 30% of the stage/seat width, rounded and bevelled.
    var tw = w * 0.30;
    var tx = seatMid - tw * 0.5;
    var ty = h * 0.845;
    var th = h * 0.078;
    g.beginPath();
    roundedRectPath(g, tx + 2, ty + 3, tw, th, h * 0.012);
    g.fillStyle = gray(32);
    g.fill();
    var tray = g.createLinearGradient(0, ty, 0, ty + th);
    tray.addColorStop(0, gray(193));
    tray.addColorStop(1, gray(157));
    g.beginPath();
    roundedRectPath(g, tx, ty, tw, th, h * 0.012);
    g.fillStyle = tray;
    g.fill();
    g.strokeStyle = gray(222);
    g.lineWidth = 1.5;
    g.stroke();
    g.beginPath();
    roundedRectPath(g, tx + 4, ty + 4, tw - 8, th - 8, h * 0.008);
    g.strokeStyle = gray(125);
    g.lineWidth = 0.8;
    g.stroke();

    var latchW = Math.max(10, tw * 0.13);
    var latchH = Math.max(6, h * 0.017);
    g.beginPath();
    roundedRectPath(g, tx + tw * 0.5 - latchW * 0.5, ty - 3, latchW, latchH, 3);
    g.fillStyle = gray(48);
    g.fill();
    g.beginPath();
    roundedRectPath(g, tx + tw * 0.5 - latchW * 0.24, ty, latchW * 0.48, latchH * 0.52, 2);
    g.fillStyle = gray(211);
    g.fill();
    g.fillStyle = gray(67);
    g.fillRect(tx + tw * 0.15, ty + th - 3, tw * 0.12, 3);
    g.fillRect(tx + tw * 0.73, ty + th - 3, tw * 0.12, 3);

    // A magazine corner rises out of the seat pocket; the pocket then occludes
    // its lower half, so it reads as an inserted object rather than a loose tile.
    g.save();
    g.translate(seatMid + w * 0.085, h * 0.924);
    g.rotate(-0.13);
    g.fillStyle = gray(225);
    g.fillRect(-w * 0.035, -h * 0.034, w * 0.075, h * 0.092);
    g.strokeStyle = gray(63);
    g.lineWidth = 1;
    g.strokeRect(-w * 0.035, -h * 0.034, w * 0.075, h * 0.092);
    g.fillStyle = gray(92);
    g.fillRect(-w * 0.027, -h * 0.023, w * 0.054, h * 0.008);
    g.fillStyle = gray(142);
    for (var ml = 0; ml < 4; ml++) {
      g.fillRect(-w * 0.027, -h * 0.006 + ml * h * 0.010, w * (0.045 - ml * 0.004), 1);
    }
    g.restore();

    var pw = w * 0.25;
    var px = seatMid - pw * 0.5;
    var py = h * 0.929;
    g.beginPath();
    g.moveTo(px, py + 3);
    g.quadraticCurveTo(px + pw * 0.5, py - 3, px + pw, py + 3);
    g.lineTo(px + pw - 4, h + 5);
    g.lineTo(px + 4, h + 5);
    g.closePath();
    g.fillStyle = gray(53);
    g.fill();
    g.strokeStyle = gray(145);
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(px + 2, py + 3);
    g.quadraticCurveTo(px + pw * 0.5, py - 2, px + pw - 2, py + 3);
    g.stroke();
  }

  function drawRack(g, w, h) {
    var rh = h * 0.07;
    var rack = g.createLinearGradient(0, 0, 0, rh);
    rack.addColorStop(0, gray(59));
    rack.addColorStop(0.72, gray(42));
    rack.addColorStop(1, gray(28));
    g.fillStyle = rack;
    g.fillRect(-12, -12, w + 24, rh + 12);

    // Long rack-edge slots and a lit underside make the top strip read as
    // luggage furniture, not the old abstract valance.
    g.strokeStyle = gray(86);
    g.lineWidth = 1;
    g.beginPath();
    for (var x = -rh; x < w + rh; x += Math.max(22, w * 0.036)) {
      g.moveTo(x, rh * 0.20);
      g.lineTo(x + rh * 0.48, rh * 0.64);
    }
    g.stroke();
    g.fillStyle = gray(34);
    g.fillRect(-4, rh * 0.57, w + 8, rh * 0.16);
    g.fillStyle = gray(119);
    g.fillRect(-4, rh * 0.57, w + 8, 1);
    for (var b = 0; b < 3; b++) {
      var bx = w * (0.18 + b * 0.32);
      g.beginPath();
      g.moveTo(bx - 3, rh * 0.64);
      g.lineTo(bx + 3, rh * 0.64);
      g.lineTo(bx + 3, rh * 1.08);
      g.lineTo(bx + 11, rh * 1.20);
      g.lineTo(bx + 7, rh * 1.20);
      g.lineTo(bx - 3, rh * 1.08);
      g.closePath();
      g.fillStyle = gray(49);
      g.fill();
      g.strokeStyle = gray(137);
      g.lineWidth = 0.8;
      g.stroke();
    }
    g.fillStyle = gray(127);
    g.fillRect(-4, 1, w + 8, 1.2);
    g.fillStyle = gray(214);
    g.fillRect(-4, rh - 4, w + 8, Math.max(1.4, h * 0.0025));
    g.fillStyle = gray(83);
    g.fillRect(-4, rh - 1.6, w + 8, 1.6);
  }

  function drawHangingStrap(g, w, h) {
    // The original tsurumaki geometry, now in the same greyscale/dither pass as
    // the carriage. Rotation still comes from scroll velocity in updateStrap().
    var wide = w / h > 1.25;
    var sw = clamp(w * 0.034, 24, 46);
    var sh = Math.min(h * .262, sw * 6.8);
    var cx = w * (wide ? .645 : .635) + sw * 0.5;
    var top = h * 0.07;
    g.save();
    g.translate(cx, top);
    g.rotate(strapDeg * Math.PI / 180);
    g.scale(sw / 40, sh / 220);
    g.translate(-20, 0);

    g.fillStyle = gray(31);
    g.beginPath();
    roundedRectPath(g, 7, 0, 26, 122, 4);
    g.fill();
    g.strokeStyle = 'rgba(235,235,235,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(13, 8);
    g.lineTo(13, 112);
    g.stroke();

    g.strokeStyle = gray(31);
    g.lineWidth = 3.4;
    g.beginPath();
    roundedRectPath(g, 9, 122, 22, 30, 3);
    g.stroke();
    g.lineWidth = 2;
    g.beginPath();
    roundedRectPath(g, 13.5, 127, 13, 19, 1.5);
    g.stroke();
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(20, 126);
    g.lineTo(20, 144);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(20, 151);
    g.lineTo(20, 164);
    g.stroke();

    g.lineWidth = 4;
    g.beginPath();
    g.arc(20, 183, 21, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(20, 183, 13, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  function drawTrainInterior(g, w, h, s) {
    drawWall(g, w, h);

    var main = { x: w * 0.19, y: h * 0.245, w: w * 0.76, h: h * 0.46 };
    main.r = Math.min(main.h * 0.096,w*.044);
    var side = { x: -w * 0.04, y: main.y, w: w * 0.15, h: main.h, r: main.r };
    var seal = main.h * 0.02;
    var leftGlass = glassRect(side, seal);
    var mainGlass = glassRect(main, seal);
    var ew = mainGlass.x + mainGlass.w - leftGlass.x;
    var eh = mainGlass.h;
    glass = {left:leftGlass, main:mainGlass, cx:(mainGlass.x + mainGlass.w*0.5 - leftGlass.x) / ew};

    drawWindowFrame(g, side, seal);
    drawWindowFrame(g, main, seal);

    // One continuous panorama crosses both panes. The clip is the sole source
    // of exterior pixels: Fuji, town, poles, wires and signs cannot reach the wall.
    g.save();
    clipTwoWindows(g, leftGlass, mainGlass);
    var ex = leftGlass.x;
    var ey = leftGlass.y;
    g.translate(ex, ey);
    drawLandscape(g, ew, eh, s);
    g.restore();

    g.save();
    clipTwoWindows(g, leftGlass, mainGlass);
    var reflection = g.createLinearGradient(mainGlass.x, 0, mainGlass.x + mainGlass.w, 0);
    var refl = .25 + .75 * (JP.tunnel ? JP.tunnel.state().light : 1);
    reflection.addColorStop(0, 'rgba(255,255,255,' + (0.10 * refl) + ')');
    reflection.addColorStop(0.24, 'rgba(255,255,255,0)');
    reflection.addColorStop(0.78, 'rgba(255,255,255,' + (0.025 * refl) + ')');
    reflection.addColorStop(1, 'rgba(255,255,255,' + (0.10 * refl) + ')');
    g.fillStyle = reflection;
    g.fillRect(leftGlass.x, leftGlass.y, ew, eh);
    drawShade(g, leftGlass);
    drawShade(g, mainGlass);
    g.restore();

    // A small seat-number plate sits in the 8%-wide column between the panes.
    var plateX = w * 0.121;
    var plateY = h * 0.50;
    var plateW = w * 0.058;
    var plateH = clamp(h*.037,15,plateW*.68);
    g.beginPath();
    roundedRectPath(g, plateX, plateY, plateW, plateH, Math.min(4, plateH * 0.16));
    g.fillStyle = gray(39);
    g.fill();
    g.strokeStyle = gray(154);
    g.lineWidth = 0.9;
    g.stroke();
    g.fillStyle = gray(224);
    g.save();
    g.font = 'bold '+Math.max(10,plateH*.61)+'px '+MONO;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('12A',plateX+plateW*.5,plateY+plateH*.54,plateW*.61);
    g.restore();
    g.fillStyle = gray(174);
    g.fillRect(plateX + plateW * 0.10, plateY + plateH * 0.47, 1.4, 1.4);
    g.fillRect(plateX + plateW * 0.88, plateY + plateH * 0.47, 1.4, 1.4);

    drawRack(g, w, h);
    drawSeat(g, w, h);
  }

  // The wall and window frames are opaque and depend only on the canvas size, so they are
  // rasterised once per size and composited each frame. The landscape and everything in front
  // of it are drawn live, in the original order, so the output stays pixel-identical.
  // The layer is drawn with no translate: a translated context rounds gradient and
  // anti-aliasing coordinates differently, which flips a few dither decisions.
  var layerBack = null, layerState = null, layerKey = '';

  function interiorGeometry(w, h) {
    var main = { x: w * 0.19, y: h * 0.245, w: w * 0.76, h: h * 0.46 };
    main.r = Math.min(main.h * 0.096, w * .044);
    var side = { x: -w * 0.04, y: main.y, w: w * 0.15, h: main.h, r: main.r };
    var seal = main.h * 0.02;
    return { main: main, side: side, seal: seal, left: glassRect(side, seal), mainGlass: glassRect(main, seal) };
  }

  function drawSeatPlate(g, w, h) {
    // A small seat-number plate sits in the 8%-wide column between the panes.
    var plateX = w * 0.121;
    var plateY = h * 0.50;
    var plateW = w * 0.058;
    var plateH = clamp(h*.037,15,plateW*.68);
    g.beginPath();
    roundedRectPath(g, plateX, plateY, plateW, plateH, Math.min(4, plateH * 0.16));
    g.fillStyle = gray(39);
    g.fill();
    g.strokeStyle = gray(154);
    g.lineWidth = 0.9;
    g.stroke();
    g.fillStyle = gray(224);
    g.save();
    g.font = 'bold '+Math.max(10,plateH*.61)+'px '+MONO;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('12A',plateX+plateW*.5,plateY+plateH*.54,plateW*.61);
    g.restore();
    g.fillStyle = gray(174);
    g.fillRect(plateX + plateW * 0.10, plateY + plateH * 0.47, 1.4, 1.4);
    g.fillRect(plateX + plateW * 0.88, plateY + plateH * 0.47, 1.4, 1.4);
  }

  function layerContext(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: true });
  }

  // Style the wall and window-frame draws leave set. The single-pass code carried it into the
  // landscape, shades, plate, rack and seat, so the cached path reapplies it before those draws.
  function captureState(c) {
    return {
      fillStyle: c.fillStyle, strokeStyle: c.strokeStyle, lineWidth: c.lineWidth,
      lineCap: c.lineCap, lineJoin: c.lineJoin, miterLimit: c.miterLimit,
      lineDash: c.getLineDash(), lineDashOffset: c.lineDashOffset,
      globalAlpha: c.globalAlpha, globalCompositeOperation: c.globalCompositeOperation,
      font: c.font, textAlign: c.textAlign, textBaseline: c.textBaseline
    };
  }

  function applyState(c, st) {
    c.fillStyle = st.fillStyle; c.strokeStyle = st.strokeStyle; c.lineWidth = st.lineWidth;
    c.lineCap = st.lineCap; c.lineJoin = st.lineJoin; c.miterLimit = st.miterLimit;
    c.setLineDash(st.lineDash); c.lineDashOffset = st.lineDashOffset;
    c.globalAlpha = st.globalAlpha; c.globalCompositeOperation = st.globalCompositeOperation;
    c.font = st.font; c.textAlign = st.textAlign; c.textBaseline = st.textBaseline;
  }

  function buildStaticBack(w, h) {
    var key = w + 'x' + h;
    if (layerBack && layerKey === key) return;
    layerKey = key;
    var geo = interiorGeometry(w, h);
    var back = layerContext(w, h);
    drawWall(back, w, h);
    drawWindowFrame(back, geo.side, geo.seal);
    drawWindowFrame(back, geo.main, geo.seal);
    layerBack = back;
    layerState = captureState(back);
  }

  function drawTrainInteriorCached(g, w, h, s) {
    var t = g.getTransform();
    if (t.a !== 1 || t.b !== 0 || t.c !== 0 || t.d !== 1 || t.e !== 0 || t.f !== 0) {
      // Off the pixel grid (dreamy drift): a cached layer cannot be placed exactly, so draw live.
      drawTrainInterior(g, w, h, s);
      return;
    }
    buildStaticBack(w, h);
    var geo = interiorGeometry(w, h);
    var L = geo.left, M = geo.mainGlass;
    var ew = M.x + M.w - L.x;
    glass = { left: L, main: M, cx: (M.x + M.w * 0.5 - L.x) / ew }; // cx: the tunnel arch centre
    g.globalCompositeOperation = 'copy'; // the layer is opaque and covers the whole canvas
    g.drawImage(layerBack.canvas, 0, 0);
    applyState(g, layerState);
    g.save();
    clipTwoWindows(g, L, M);
    g.translate(L.x, L.y);
    drawLandscape(g, M.x + M.w - L.x, M.h, s);
    g.restore();
    // Same order as drawTrainInterior: reflection, shades, plate, rack, seat.
    // The tunnel dims the glass reflection as the bore darkens (same factor as drawTrainInterior).
    var k = .25 + .75 * (JP.tunnel ? JP.tunnel.state().light : 1);
    var reflection = g.createLinearGradient(M.x, 0, M.x + M.w, 0);
    reflection.addColorStop(0, 'rgba(255,255,255,' + (0.10 * k) + ')');
    reflection.addColorStop(0.24, 'rgba(255,255,255,0)');
    reflection.addColorStop(0.78, 'rgba(255,255,255,' + (0.025 * k) + ')');
    reflection.addColorStop(1, 'rgba(255,255,255,' + (0.10 * k) + ')');
    g.save();
    clipTwoWindows(g, L, M);
    g.fillStyle = reflection;
    g.fillRect(L.x, L.y, M.x + M.w - L.x, M.h);
    drawShade(g, L);
    drawShade(g, M);
    g.restore();
    drawSeatPlate(g, w, h);
    drawRack(g, w, h);
    drawSeat(g, w, h);
  }

  function drawScene(g, w, h, dx, dy) {
    var s = progress;
    g.save();
    g.translate(dx, dy);
    drawTrainInteriorCached(g, w, h, s);
    g.restore();
  }

  // Keep a dry negative. Only the window band needs another dither pass between scrolls.
  var dry = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  var wet = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  var glass, lastWet = 0, weatherTime = 0;
  var drops = [], spawn = 0;

  function bead(seed,initial) {
    var radius = 0.55 + 3.55 * Math.pow(hash1(seed+1.71),3.4);
    var falling = radius>3.4 && hash1(seed+6)>0.35;
    return {
      x: hash1(seed+.53)*W, y: hash1(seed+1.38)*glass.main.h,
      r: radius, speed: falling ? 30 : 0, trace: 0,
      wait: (initial ? 0 : .45) + hash1(seed+.47)*5.5, seed:seed, growth:.087+.28*hash1(seed+7)
    };
  }

  function advanceRain(dt) {
    var h = glass.main.h;
    if (!drops.length) {
      for (var n=0;n<W*h/945;n++) drops.push(bead(++spawn,true));
    }
    if (!dt) return;
    var distance = Math.min(1, Math.abs(vel)/1400);
    weatherTime += dt;
    for (var i=0;i<drops.length;i++) {
      var d = drops[i];
      d.wait -= dt;
      if (!d.speed && d.wait<0 && d.r<3.4) d.r += dt*d.growth;
      // Surface tension holds small beads still. Contact with a running drop releases them.
      if (!d.speed && (d.r<3.4 || d.wait>0)) continue;
      d.speed += (clamp((d.r-2.4)*34,28,145) - d.speed) * dt*4;
      var step = d.speed*dt;
      d.y += step;
      d.x += step*(.12*Math.sin(.082*d.y+d.seed)-.09-distance*.17);
      d.trace = Math.min(d.trace+step, d.r*12);
      d.r -= step*.003;
      for (var j=0;j<drops.length;j++) {
        var other = drops[j];
        if (other===d || Math.abs(d.x-other.x)>d.r+other.r || Math.abs(d.y-other.y)>d.r+other.r) continue;
        if (Math.hypot(d.x-other.x,d.y-other.y)>d.r+other.r) continue;
        d.r = Math.min(6.8,Math.cbrt(d.r**3 + other.r**3));
        drops[j] = bead(++spawn,false);
      }
      if (d.y>h+d.trace || d.x<0) drops[i] = bead(++spawn,false);
    }
  }

  function rainOnGlass(g) {
    var win = glass.main, h = win.h;
    g.save();
    clipTwoWindows(g,glass.left,win);
    g.beginPath();
    g.rect(0,win.y+h*.04+Math.max(2,h*.012)+1,W,h);
    g.clip();
    var sign = glass.sign;
    g.beginPath();
    g.rect(0,0,W,H);
    g.rect(sign.x+2,sign.y+2,sign.w-4,sign.h-4);
    g.clip('evenodd');

    var shower = .81 + .19*Math.sin(progress*Math.PI);
    // The glass reflects the daylight outside: inside the bore there is little to reflect,
    // so the lightening haze and highlights follow the tunnel light.
    var lit = JP.tunnel ? JP.tunnel.state().light : 1;
    var litHaze = .35 + .65*lit;
    var haze = g.createLinearGradient(0,win.y,0,win.y+h);
    haze.addColorStop(0,'rgba(36,36,36,' + shower*.40 + ')');
    haze.addColorStop(.58,'rgba(135,135,135,'+shower*.17*litHaze+')');
    haze.addColorStop(1,'rgba(229,229,229,'+shower*.18*litHaze+')');
    g.fillStyle = haze;
    g.fillRect(0,win.y,W,h);
    var wind = .34 + .072*Math.sin(weatherTime*1.2)+clamp(vel*.00007,-.26,.42);
    g.strokeStyle = 'rgba(255,255,255,.85)';
    for (var k=0;k<3;k++) {
      g.lineWidth = .71 + .36*k;
      g.globalAlpha = (.48+.19*k)*shower;
      g.beginPath();
      for (var i=k; i<W*h/980; i+=3) {
        var z = hash1(20+i), length = 7+z*24;
        var y = (hash1(i+.9)*(h+32)+weatherTime*(220+220*z))%(h+32);
        var x = hash1(i+1.8)*(W+h*.7) - y*wind;
        g.moveTo(x,y+win.y);
        g.lineTo(x+wind*length,y+win.y-length);
      }
      g.stroke();
    }
    g.globalAlpha = 1;

    for (var d of drops) {
      var x = d.x, y = win.y+d.y, r = d.r;
      if (x>sign.x && x<sign.x+sign.w && y>sign.y && y<sign.y+sign.h) continue;
      if (r<1.65) {
        g.fillStyle = 'rgba(12,12,12,.55)';
        g.fillRect(x-r*.7,y-r*.4,r*1.5,r*1.6);
        g.fillStyle = 'rgba(255,255,255,.94)';
        g.fillRect(x-r*.5,y-r,r*1.15,r);
        continue;
      }
      var stretch = 1.10+Math.min(.55,d.speed*.006);
      if (d.trace>1) {
        g.lineWidth = Math.min(3,r*.6);
        g.strokeStyle = 'rgba(238,238,238,.37)';
        g.beginPath();
        g.moveTo(x,y);
        g.bezierCurveTo(x+3,y-d.trace*.3,x-1,y-d.trace*.5,x+d.trace*.11,y-d.trace);
        g.stroke();
      }
      g.beginPath();
      var hDrop = r*stretch;
      g.moveTo(x+r*.24,y-hDrop);
      g.bezierCurveTo(x+r*1.36,y-hDrop*.32,x+r,y+hDrop,x,y+hDrop);
      g.bezierCurveTo(x-r*1.51,y+hDrop,x-r*.89,y-hDrop,x+r*.24,y-hDrop);
      g.save();
      g.clip();
      // The water lens inverts a wider sample of the passing scenery.
      g.translate(x,y);
      g.scale(-1,-1);
      g.drawImage(dry.canvas,x+glass.dx-r*2,y+glass.dy-r*1.6,4*r,5*r,-r,-r*stretch,2*r,2*r*stretch);
      g.restore();
      g.strokeStyle = 'rgba(12,12,12,.79)';
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.98)';
      g.beginPath();
      g.ellipse(x-r*.36,y-hDrop*.48,r*.42,r*.25,-.7,0,Math.PI*2);
      g.fill();
      g.beginPath();
      g.ellipse(x,y,r*.8,hDrop*.86,.1,.41,2.22);
      g.strokeStyle = 'rgba(253,253,253,.94)';
      g.stroke();
    }
    g.restore();
  }

  function renderGlass(now,full) {
    var delta = lastWet && !reducedMotion() ? clamp((now-lastWet)/1000,0,.08) : 0;
    lastWet = now;
    // Offset by whole Bayer cells so the pattern never jumps at the two seams.
    var top = full ? 0 : 4*Math.floor((glass.main.y+glass.dy-2)/4);
    var end = full ? H : Math.ceil(glass.main.y+glass.main.h+glass.dy+2);
    wet.drawImage(dry.canvas,0,top,W,end-top,0,top,W,end-top);
    wet.save();
    wet.translate(glass.dx,glass.dy);
    if (raining) {
      advanceRain(delta);
      rainOnGlass(wet);
    }
    drawHangingStrap(wet,W,H);
    wet.restore();
    var print = wet.getImageData(0,top,W,end-top);
    ctx.putImageData(JP.dither.quantize(print,JP.getPalette().colors),0,top);
  }

  function render() {
    if (!canvas.width || !canvas.height) return;
    if (dry.canvas.width !== W || dry.canvas.height !== H) {
      dry.canvas.width = wet.canvas.width = W;
      dry.canvas.height = wet.canvas.height = H;
      drops.length = 0;
    }
    var t = performance.now()/1000;
    var drift = filterId==='dreamy' && !reducedMotion();
    var dx = drift ? Math.sin(t*Math.PI/4)*3 : 0;
    var dy = drift ? Math.cos(t*Math.PI/4)*2 : 0;
    drawScene(dry,W,H,dx,dy);
    JP.crystal.imprint(dry,W,H);
    if (filterId !== 'dither') {
      dry.putImageData(JP.crystal.filterImage(dry.getImageData(0,0,W,H),filterId),0,0);
    }
    // Leave the station lettering sharp even under the two soft print filters. The board
    // dims with the tunnel light so it never shows over the bore or through the fade.
    var signNow = performance.now();
    if (pendingSign >= 0 && signNow >= signSwapAt) { signIndex = pendingSign; pendingSign = -1; }
    var signA = JP.tunnel ? JP.tunnel.signAlpha(progress, signNow) : 1;
    dry.save();
    dry.translate(dx,dy);
    clipTwoWindows(dry,glass.left,glass.main);
    dry.translate(glass.left.x,glass.left.y);
    dry.globalAlpha = Math.max(0, Math.min(1, signA));
    drawStationSigns(dry,glass.main.x+glass.main.w-glass.left.x,glass.main.h,progress);
    dry.globalAlpha = 1;
    dry.restore();
    glass.dx = dx;
    glass.dy = dy;
    renderGlass(performance.now(),true);
    lastRender = performance.now();
  }

  /* ---------------------------------------------------------------- chrome */
  // Read the physical sticky travel once per frame. Painting a different, eased
  // progress made the sign trail the buttons when scrolling or reversing direction.
  function syncRoute() {
    var p = trackProgress();
    if (p !== progress) {
      progress = p;
      dirty = true;
    }
    var t = clamp((p-.91)/.075,0,1);
    blind.style.transform = 'translateY(' + (-100*(1-t)) + '%)';
    blindEn.style.opacity = blindJp.style.opacity = smoothstep(.50,.74,t);
    route.inert = weather.inert = t>=.95;
    if (p >= .985) return;
    var position = clamp((p-STATION_S[0])/(STATION_S[stations.length-1]-STATION_S[0]),0,1);
    rail.style.setProperty('--journey',position*100+'%');
    var next = Math.round(position*(stations.length-1));
    if (next !== stationIndex) {
      stationIndex = next;
      onStationChanged();
    }
    var id = stations[stationIndex].id;
    markStop(stationIndex);
    if (JP.state.prefecture !== id) JP.setPrefecture(id);
  }

  // A stop change is the tunnel's business: in motion the swap happens inside the bore,
  // under reduced motion it waits for the darkest point of the plain 400 ms fade.
  function onStationChanged() {
    var now = performance.now();
    var fadeMs = JP.tunnel ? JP.tunnel.FADE_MS : 400;
    if (JP.tunnel) JP.tunnel.onChange(now, reducedMotion());
    if (reducedMotion()) {
      pendingSign = stationIndex;
      signSwapAt = now + fadeMs * 0.5;
    } else {
      signIndex = stationIndex;
      pendingSign = -1;
    }
  }

  function updateStrap() {
    var y = window.scrollY || window.pageYOffset || 0;
    var now = performance.now();
    if (lastT) {
      var dt = Math.max(0.001, (now - lastT) / 1000);
      var v = (y - lastY) / dt;
      vel += (v - vel) * 0.35;
    }
    lastY = y;
    lastT = now;
    if (reducedMotion()) vel = 0;
    strapDeg = clamp(vel * 0.004, -6, 6);
  }

  /* ---------------------------------------------------------------- loop */
  function schedule() {
    if (rafId || !inView || document.hidden) return;
    rafId = window.requestAnimationFrame(tick);
  }

  function tick() {
    rafId = 0;
    if (document.hidden || !inView) return;
    if (routeDirty) {
      routeDirty = false;
      syncRoute();
    }
    // A swinging handle and running drops share the same foreground pass.
    var swing = !!(vel || strapDeg);
    if (swing) {
      vel *= .9;
      if (Math.abs(vel) < .25 || reducedMotion()) vel = 0;
      strapDeg = clamp(vel*.004,-6,6);
    }
    var drift = filterId === 'dreamy' && !reducedMotion() && progress < .985;
    var shower = raining && !reducedMotion() && progress < .985;
    var now = performance.now();
    // The lamps and the brightening run on the clock, so the window keeps rendering
    // while the tunnel is on screen or its light is still settling.
    var tunnelLive = !!(JP.tunnel && JP.tunnel.live(progress, now, reducedMotion()));
    if (dirty || (drift && now-lastRender > 420) || (tunnelLive && now-lastRender > 40)) {
      render();
      dirty = false;
    } else if (swing || (shower && now-lastWet >= 29)) {
      renderGlass(now,swing);
    }
    if (drift || shower || vel || strapDeg || tunnelLive) schedule();
  }

  function onScroll() {
    routeDirty = true;
    if (!inView) return;
    updateStrap();
    schedule();
  }

  function onResize() {
    resize();
    dirty = routeDirty = true;
    schedule();
  }

  function goToStop(i) {
    window.scrollTo({
      top: scrollForProgress(STATION_S[i]),
      behavior: reducedMotion() ? 'instant' : 'smooth'
    });
    onScroll();
  }

  resize();
  markStop(stationIndex);
  syncRoute();
  render();
  dirty = false;
  JP.bus.addEventListener('prefecture',function (e) {
    var i = stations.findIndex(p => p.id===e.detail.id);
    if (i < 0 || i===stationIndex) return;
    // A change made below the track updates the ticket without pulling the reader back.
    if (trackProgress()<.985) {
      window.scrollTo({top:scrollForProgress(STATION_S[i]),behavior:'instant'});
      onScroll();
    } else {
      if (i !== stationIndex) {
        stationIndex = i;
        onStationChanged();
      }
      markStop(i);
      rail.style.setProperty('--journey',i*100/(stations.length-1)+'%');
      dirty = true;
    }
  });
  JP.bus.addEventListener('palette', function () {
    dirty = true;
    schedule();
  });
  JP.bus.addEventListener('filter', function () {
    filterId = JP.state.filter;
    dirty = true;
    schedule();
  });
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onResize,{passive:true});

  /* ---------------------------------------------------------------- sideways input
     A sideways trackpad swipe or a horizontal touch/pen drag moves the journey exactly like a
     vertical scroll. Content moving left is forward, right is back. A full-width move covers the
     whole route at any screen height. Vertical gestures stay native. */
  function journeyPxPerX() {
    return Math.max(1, track.offsetHeight - mount.offsetHeight) / Math.max(1, window.innerWidth);
  }
  track.addEventListener('wheel', function (e) {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;     // pinch, or a vertical gesture
    e.preventDefault();
    var px = e.deltaX * (e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? window.innerHeight : 1));
    window.scrollBy({ top: px * journeyPxPerX(), left: 0, behavior: 'instant' });
  }, { passive: false });

  var drag = null;
  mount.style.touchAction = 'pan-y pinch-zoom';
  mount.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') return;
    drag = { id: e.pointerId, x: e.clientX };
    try { mount.setPointerCapture(e.pointerId); } catch (err) { /* capture is best effort */ }
  });
  mount.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    drag.x = e.clientX;
    if (dx) window.scrollBy({ top: -dx * journeyPxPerX(), left: 0, behavior: 'instant' });
  });
  function endDrag(e) { if (drag && e.pointerId === drag.id) drag = null; }
  mount.addEventListener('pointerup', endDrag);
  mount.addEventListener('pointercancel', endDrag);

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      lastY = window.scrollY || window.pageYOffset || 0;
      lastWet = 0;
      lastT = performance.now();
      schedule();
    }
  });

  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function () {
    dirty = true;
    lastWet = 0;
    schedule();
  });
  if (window.ResizeObserver) {
    try {
      new window.ResizeObserver(onResize).observe(mount);
    } catch (err) { /* Window resize still updates the stage. */ }
  }

  if ('IntersectionObserver' in window) {
    var io = new window.IntersectionObserver(function (entries) {
      if (entries && entries[0]) {
        inView = entries[entries.length-1].isIntersecting;
        if (inView) {
          routeDirty = true;
          lastWet = 0;
          lastY = window.scrollY || window.pageYOffset || 0;
          lastT = performance.now();
          schedule();
        }
      }
    }, { threshold: 0 });
    io.observe(mount);
  }
})();
