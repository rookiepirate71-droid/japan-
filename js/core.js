/* 「日本 — The Tourist Line」
   Core runtime: palettes, Bayer dithering, scroll progress, studio cuts, palette instrument.
   Classic deferred script — no modules, no network. */
(function () {
  'use strict';

  var root = document.documentElement;

  /* Colourways. c0 lightest → c3 darkest. kind: 'ink' (Japanese pigment) | 'crystal' (a real crystal's
     natural or crossed-polarizer colours). formation: the procedural crystal growth used for backgrounds. */
  var PALETTES = {
    sumi: { name: 'Sumi', jp: '墨', kind: 'ink', formation: 'plates', note: 'Thin hexagonal plates stack like graphite flakes. Look for their edges in the paper around your print.', colors: ['#f2e9d8', '#c9b99a', '#7a6a52', '#2b2420'] },
    beni: { name: 'Beni', jp: '紅', kind: 'ink', formation: 'needles', note: 'Fine red needles fan out from a handful of points. The colour comes from safflower ink.', colors: ['#f8ece6', '#e6a394', '#b04a48', '#3a1f24'] },
    asagi: { name: 'Asagi', jp: '浅葱', kind: 'ink', formation: 'blocks', note: 'Pale indigo blocks meet along straight edges. The lightest faces almost disappear into the sky.', colors: ['#e9f1f5', '#a9c9d9', '#4b7a99', '#1b2b3b'] },
    matcha: { name: 'Matcha', jp: '抹茶', kind: 'ink', formation: 'blocks', note: 'Overlapping blocks split the green of powdered tea into light and shadow.', colors: ['#eff3e2', '#b9cd8c', '#5b7b3b', '#1f2a18'] },
    yugure: { name: 'Yūgure', jp: '夕暮れ', kind: 'ink', formation: 'rhombohedra', note: 'Pairs of sloping facets pick up the last orange and purple light of dusk.', colors: ['#f6d9b9', '#d99262', '#7b3b4b', '#20141f'] },
    yuki: { name: 'Yuki', jp: '雪', kind: 'ink', formation: 'dendrites', note: 'Each snow crystal branches six ways. The smallest twigs repeat the angle of the main arms.', colors: ['#f4f6fb', '#c3cbe3', '#5a6390', '#171a2e'] },
    shu: { name: 'Cinnabar', jp: '朱', formula: 'HgS', kind: 'crystal', formation: 'rhombohedra', note: 'Scarlet crystals grow in pairs. Their broad faces catch the light like vermilion lacquer.', colors: ['#f8ebe4', '#e39a86', '#b3301f', '#3a1410'] },
    gunjo: { name: 'Azurite', jp: '群青', formula: 'Cu₃(CO₃)₂(OH)₂', kind: 'crystal', formation: 'prisms', note: 'Deep blue prisms grow in fans. A single bright edge separates each from its neighbours.', colors: ['#e9eef6', '#7f9fc6', '#2b4a8a', '#0e1830'] },
    rokusho: { name: 'Malachite', jp: '緑青', formula: 'Cu₂CO₃(OH)₂', kind: 'crystal', formation: 'botryoidal', note: 'Bands of green follow the curved surface of each cluster, like the rings in a slice of malachite.', colors: ['#eaf3ec', '#8cc3a4', '#1f7a5a', '#0a2e22'] },
    io: { name: 'Sulfur', jp: '硫黄', formula: 'S₈', kind: 'crystal', formation: 'dipyramids', note: 'Yellow faces meet at sharp tips, with a second pyramid mirrored underneath.', colors: ['#faf5dc', '#ecd45a', '#a88510', '#3a2d06'] },
    paracetamol: { name: 'Paracetamol', jp: 'C₈H₉NO₂', formula: 'C₈H₉NO₂', kind: 'crystal', formation: 'spherulite', note: 'Rings spread from dark centres. A cross cuts through the green and violet bands, as seen in polarised light.', colors: ['#f3f1f6', '#a9c9a4', '#6d4b8f', '#1a161e'] },
    caffeine: { name: 'Caffeine', jp: 'C₈H₁₀N₄O₂', formula: 'C₈H₁₀N₄O₂', kind: 'crystal', formation: 'sheets', note: 'Thin blue and amber sheets grow until their edges meet. Look for branching patterns inside each sheet.', colors: ['#f8f2dd', '#a7c0d8', '#9a6b3a', '#201b24'] }
  };

  var PREFECTURES = [
    { id: 'tokyo',     name: 'Tokyo',     jp: '東京', region: 'Kantō',  tagline: 'Neon and ramen at 2 a.m.',        fact: 'Tokyo Tower opened in 1958 and stayed Japan’s tallest structure until the Skytree topped it in 2012.', seed: 1 },
    { id: 'kyoto',     name: 'Kyoto',     jp: '京都', region: 'Kansai', tagline: 'Temples, tea and the last geisha.', fact: 'Kyoto has over 1,600 Buddhist temples and about 400 Shinto shrines packed into one city.', seed: 2 },
    { id: 'osaka',     name: 'Osaka',     jp: '大阪', region: 'Kansai', tagline: 'A keep that burned, rebuilt in concrete.', fact: 'Osaka Castle’s keep burned down after a lightning strike in 1665; the tower standing today is a 1931 concrete reconstruction.', seed: 3 },
    { id: 'hokkaido', name: 'Hokkaido', jp: '北海道', region: 'North', tagline: 'Snow fields and lavender in July.', fact: 'Sapporo gets about 5 metres of snow a winter — yet most of its houses keep flat, inward-draining “murakusetsu-yane” roofs with snow stops rather than steep pitches, so snow never avalanches onto the street.', seed: 4 },
    { id: 'hiroshima', name: 'Hiroshima', jp: '広島', region: 'Chūgoku', tagline: 'A torii standing in the sea.', fact: 'The floating torii of Itsukushima stands in the tide; at high tide it looks like it is floating.', seed: 5 },
    { id: 'okinawa', name: 'Okinawa', jp: '沖縄', region: 'Ryūkyū', tagline: 'Islands where time goes slower.', fact: 'Okinawa\'s diet and close-knit villages are studied worldwide for the islands\' remarkable longevity.', seed: 6 }
  ];

  var SEASONS = [
    { id: 'spring', name: 'Spring', jp: '春', months: 'Mar–May' },
    { id: 'summer', name: 'Summer', jp: '夏', months: 'Jun–Aug' },
    { id: 'autumn', name: 'Autumn', jp: '秋', months: 'Sep–Nov' },
    { id: 'winter', name: 'Winter', jp: '冬', months: 'Dec–Feb' }
  ];

  var state = {
    palette: 'sumi',
    prefecture: 'tokyo',
    month: 3,
    season: 0,
    stamps: [],
    filter: 'dither',
    reducedMotion: false
  };

  var FILTERS = {
    dither: { name: 'Dither', note: 'Raw 4-colour Bayer dither.' },
    cloudy: { name: 'Cloudy', note: 'Softened masses: blur before quantising, lower contrast.' },
    dreamy: { name: 'Dreamy', note: 'Bloom, vignette and a slow drift before quantising.' }
  };

  var rgbCache = Object.create(null);

  function hexToRgb(hex) {
    var h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function toRgb(c) {
    if (Array.isArray(c)) return [c[0], c[1], c[2]];
    return hexToRgb(c);
  }

  function applyPalette(id) {
    var p = PALETTES[id];
    if (!p) return null;
    root.style.setProperty('--c0', p.colors[0]);
    root.style.setProperty('--c1', p.colors[1]);
    root.style.setProperty('--c2', p.colors[2]);
    root.style.setProperty('--c3', p.colors[3]);
    root.style.setProperty('--paper', p.colors[0]);
    root.style.setProperty('--ink', p.colors[3]);
    var app = document.getElementById('app');
    if (app) app.setAttribute('data-palette', id);
    return p;
  }

  function prefectureById(id) {
    for (var i = 0; i < PREFECTURES.length; i++) {
      if (PREFECTURES[i].id === id) return PREFECTURES[i];
    }
    return null;
  }

  var JP = (window.JP = {
    state: state,
    palettes: PALETTES,
    bus: new EventTarget(),
    scenes: {},
    prefectures: PREFECTURES,
    seasons: SEASONS,
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  });

  JP.getPalette = function () {
    return PALETTES[state.palette] || PALETTES.sumi;
  };

  JP.setPalette = function (id) {
    if (!PALETTES[id]) return false;
    state.palette = id;
    applyPalette(id);
    JP.bus.dispatchEvent(new CustomEvent('palette', { detail: { id: id, palette: PALETTES[id] } }));
    return true;
  };

  JP.filters = FILTERS;

  JP.setFilter = function (id) {
    if (!FILTERS[id]) return false;
    state.filter = id;
    JP.bus.dispatchEvent(new CustomEvent('filter', { detail: { id: id, filter: FILTERS[id] } }));
    return true;
  };

  JP.setPrefecture = function (id) {
    var p = prefectureById(id);
    if (!p) return false;
    state.prefecture = id;
    JP.bus.dispatchEvent(new CustomEvent('prefecture', { detail: { id: id, prefecture: p } }));
    return true;
  };

  JP.setSeason = function (i) {
    var idx = Number(i);
    if (!isFinite(idx) || idx % 1 !== 0 || idx < 0 || idx > 3) return false;
    return JP.setMonth(idx === state.season ? state.month : [3, 6, 9, 0][idx]);
  };

  JP.setMonth = function (month) {
    if (!Number.isInteger(month) || month < 0 || month > 11) return false;
    state.month = month;
    state.season = Math.floor(((month + 10) % 12) / 3);
    JP.bus.dispatchEvent(new CustomEvent('season', {
      detail: { month: month, index: state.season, season: SEASONS[state.season] }
    }));
    return true;
  };

  JP.addStamp = function (id) {
    if (typeof id !== 'string' || id === '') return state.stamps;
    for (var i = 0; i < state.stamps.length; i++) {
      if (state.stamps[i] === id) return state.stamps;
    }
    state.stamps.push(id);
    JP.bus.dispatchEvent(new CustomEvent('stamp', { detail: { id: id, stamps: state.stamps } }));
    return state.stamps;
  };

  var bayer4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5
  ].map(function (v) { return v / 16; });

  // Precompute each ink's 16 Bayer thresholds for all 256 grey values.
  function levelFor(lum,cell,levels) {
    const level = Math.round(lum/255*levels + (bayer4[cell]-.5)*.9);
    return levels - Math.max(0,Math.min(levels,level));
  }

  function printTable(colors) {
    const key = colors.join('|');
    if (rgbCache[key]) return rgbCache[key];
    const rgba = new Uint8ClampedArray(colors.length*4);
    colors.forEach((c,i) => rgba.set([...toRgb(c),255],i*4));
    const inks = new Uint32Array(rgba.buffer);
    const grey = new Uint32Array(16*256);
    for (let cell=0;cell<16;cell++) {
      for (let i=0;i<256;i++) {
        const lum = .2126*i + .7152*i + .0722*i;
        grey[cell*256+i] = inks[levelFor(lum,cell,inks.length-1)];
      }
    }
    return rgbCache[key] = { inks, grey };
  }

  var dither = {
    bayer4: bayer4,

    quantize: function (imageData, colors) {
      const {width,height,data} = imageData;
      const {grey,inks} = printTable(colors);
      const pixels = new Uint32Array(data.buffer,data.byteOffset,width*height);
      for (let y=0, i=0; y<height; y++) {
        const row = (y&3)*4;
        for (let x=0; x<width; x++,i++) {
          const r = data[i*4], g = data[i*4+1], b = data[i*4+2];
          const cell = row + (x&3);
          pixels[i] = r===g && g===b ? grey[cell*256+r]
            : inks[levelFor(.2126*r+.7152*g+.0722*b,cell,inks.length-1)];
        }
      }
      return imageData;
    },

    renderScene: function (ctx, drawFn, w, h) {
      w = Math.max(1, Math.floor(w));
      h = Math.max(1, Math.floor(h));
      var off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      var octx = off.getContext('2d');
      octx.clearRect(0, 0, w, h);
      drawFn(octx, w, h);
      var image = octx.getImageData(0, 0, w, h);
      dither.quantize(image, JP.getPalette().colors);
      octx.putImageData(image, 0, 0);
      if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = false;
      if (ctx.canvas && ctx.canvas.width && ctx.canvas.height) {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.drawImage(off, 0, 0, w, h, 0, 0, ctx.canvas.width, ctx.canvas.height);
      } else {
        ctx.drawImage(off, 0, 0, w, h);
      }
      return ctx;
    }
  };

  JP.dither = dither;

  JP.scrollProgress = function (el) {
    if (!el) return 0;
    var rect = el.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top >= vh) return 0;
    if (rect.bottom <= 0) return 1;
    var p = (vh - rect.top) / (vh + rect.height);
    if (p < 0) p = 0;
    if (p > 1) p = 1;
    return p;
  };

  var scrollQueue = false;
  var scrollCallbacks = [];
  var scrollBound = false;
  function fireScroll() {
    scrollQueue = false;
    for (var i = 0; i < scrollCallbacks.length; i++) {
      try { scrollCallbacks[i](); } catch (e) { /* one component must not break the others */ }
    }
  }
  function queueScroll() {
    if (scrollQueue) return;
    scrollQueue = true;
    window.requestAnimationFrame(fireScroll);
  }
  JP.onScroll = function (cb) {
    if (typeof cb !== 'function') return;
    scrollCallbacks.push(cb);
    if (!scrollBound) {
      scrollBound = true;
      window.addEventListener('scroll', queueScroll, { passive: true });
      window.addEventListener('resize', queueScroll, { passive: true });
    }
    window.requestAnimationFrame(function () { try { cb(); } catch (e) { /* report nothing */ } });
  };

  var slate = document.getElementById('slate');
  var slateNo = slate ? slate.querySelector('.slate-no') : null;
  var slateLabel = slate ? slate.querySelector('.slate-label') : null;
  var cutTimer = 0;
  var cutShownAt = 0;
  var CUT_HOLD = 1100;   // the slate bar stays readable for ~1 s
  var CUT_MIN_GAP = 700; // rapid cuts never re-trigger the slide; they only relabel the bar

  /* Studio cut, gently: the slate bar eases up from the bottom edge and settles; it never
     flashes the screen. A cut requested while the bar is visible just updates its label. */
  JP.cut = function (label, no) {
    if (!slate) return;
    if (slateNo) slateNo.textContent = no || '';
    if (slateLabel) slateLabel.textContent = label || '';
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var visible = slate.classList.contains('is-on');
    var since = now - cutShownAt;
    if (!visible || since > CUT_MIN_GAP) {
      if (!visible) cutShownAt = now;
      slate.classList.add('is-on');
    }
    if (cutTimer) window.clearTimeout(cutTimer);
    cutTimer = window.setTimeout(function () {
      cutTimer = 0;
      slate.classList.remove('is-on');
    }, state.reducedMotion ? 1400 : CUT_HOLD);
  };

  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  function syncMotion() {
    state.reducedMotion = mq.matches;
  }
  syncMotion();
  if (mq.addEventListener) mq.addEventListener('change', syncMotion);
  else if (mq.addListener) mq.addListener(syncMotion);

  function renderSummary() {
    var el = document.getElementById('core-summary');
    var note = document.getElementById('core-palette-note');
    var p0 = PALETTES[state.palette] || PALETTES.sumi;
    if (note && p0) {
      note.textContent = p0.note;
    }
    if (!el) return;
    var p = PALETTES[state.palette] || PALETTES.sumi;
    var pref = prefectureById(state.prefecture) || { jp: '', name: '' };
    var s = SEASONS[state.season] || SEASONS[0];
    var f = FILTERS[state.filter] || FILTERS.dither;
    el.textContent = 'Your line · ' + p.name + (p.kind === 'crystal' ? ' crystal' : ' ink') +
      ' · ' + pref.jp + ' ' + pref.name +
      ' · ' + JP.months[state.month] + ' · ' + s.name + ' (' + s.jp + ') · ' + state.stamps.length + ' of 6 manhole stamps' +
      (state.filter === 'dither' ? '' : ' · ' + f.name + ' filter');
  }

  function initPaletteInstrument() {
    var group = document.querySelector('.core-swatches');
    if (!group) return;
    var buttons = Array.prototype.slice.call(group.querySelectorAll('button.core-swatch'));
    if (!buttons.length) return;

    function ids() {
      return buttons.map(function (b) { return b.getAttribute('data-palette'); });
    }

    function mark(id) {
      buttons.forEach(function (b) {
        var on = b.getAttribute('data-palette') === id;
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
    }

    function choose(id) {
      if (!PALETTES[id]) return;
      if (state.palette === id) {
        mark(id);
        return;
      }
      JP.setPalette(id);
      mark(id);
    }

    function step(dir) {
      var list = ids();
      var i = list.indexOf(state.palette);
      if (i < 0) i = 0;
      i = (i + dir + list.length) % list.length;
      buttons[i].focus();
      choose(list[i]);
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () { choose(b.getAttribute('data-palette')); });
      b.addEventListener('keydown', function (e) {
        var map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (Object.prototype.hasOwnProperty.call(map, e.key)) {
          e.preventDefault();
          step(map[e.key]);
        } else if (e.key === 'Home') {
          e.preventDefault();
          buttons[0].focus();
          choose(ids()[0]);
        } else if (e.key === 'End') {
          e.preventDefault();
          var last = buttons.length - 1;
          buttons[last].focus();
          choose(ids()[last]);
        }
      });
    });

    JP.bus.addEventListener('palette', function (e) {
      var id = e.detail && e.detail.id;
      if (id) mark(id);
    });

    mark(state.palette);
  }

  function init() {
    applyPalette(state.palette);
    initPaletteInstrument();
    ['palette', 'prefecture', 'season', 'stamp', 'filter'].forEach(function (name) {
      JP.bus.addEventListener(name, renderSummary);
    });
    renderSummary();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
