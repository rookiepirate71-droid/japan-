/* 「日本」 The Tourist Line — colophon (刊記).
   A woodblock print names its artist, carver, printer and publisher on seals. This site does the
   same for the people and platforms that made it: drawn on textured paper over the crystal
   engine's ground, each credit on its own speckled seal. Classic deferred script; no network. */
(function () {
  'use strict';
  if (!window.JP || !JP.bus) return;
  var mount = document.getElementById('mount-colophon');
  if (!mount) return;

  var style = document.createElement('style');
  style.textContent = [
    '#mount-colophon{position:relative;overflow:hidden;background:var(--paper);color:var(--ink)}',
    '#mount-colophon > :not(canvas){position:relative;z-index:1}',
    '.colophon-bg{position:absolute;inset:0;width:100%;height:100%;opacity:.45;pointer-events:none;z-index:0}',
    '.colophon-paper{position:absolute;inset:0;pointer-events:none;opacity:.7;z-index:0}',
    '.colophon-inner{position:relative;max-width:1100px;margin:0 auto;padding:clamp(56px,9vw,120px) clamp(20px,6vw,96px)}',
    '.colophon-kicker{font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 .75em}',
    '.colophon-h2{font-family:"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",Georgia,serif;font-weight:400;font-size:clamp(32px,5vw,56px);line-height:1.05;margin:0 0 .35em}',
    '.colophon-lede{font-size:15px;line-height:1.5;max-width:62ch;opacity:.9;margin:0 0 40px}',
    '.colophon-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:28px 24px;list-style:none;padding:0;margin:0}',
    '.colophon-item{display:grid;grid-template-columns:84px 1fr;gap:16px;align-items:start}',
    '.colophon-seal{width:84px;height:84px;display:block;image-rendering:pixelated}',
    '.colophon-role{font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 .35em}',
    '.colophon-name{font-family:"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",Georgia,serif;font-size:19px;line-height:1.2;margin:0 0 .3em}',
    '.colophon-desc{font-size:13px;line-height:1.5;opacity:.85;margin:0}',
    '.colophon-credit{font-size:13px;line-height:1.5;opacity:.85;margin:40px 0 0;max-width:80ch}',
    '.colophon-sig{display:flex;align-items:center;gap:14px;margin-top:18px}',
    '.colophon-sig canvas{width:44px;height:44px;display:block;image-rendering:pixelated}',
    '@media (max-width:640px){.colophon-item{grid-template-columns:72px 1fr}.colophon-seal{width:72px;height:72px}}',
    '@media (prefers-reduced-motion:reduce){.colophon-seal,.colophon-sig canvas{image-rendering:auto}}'
  ].join('');
  document.head.appendChild(style);

  // Credits: platforms and models, each with its role in the making. One seal each.
  var CREDITS = [
    { role: 'Direction & build', name: 'Hermes Agent', kanji: '製作', desc: 'Nous Research. Orchestrated every component, review and fix as a crew of independent builders on this machine.' },
    { role: 'Model access', name: 'Nous Portal', kanji: '仲介', desc: 'Hosted the review and audit models behind one account, with tools the builders could call directly.' },
    { role: 'Inference gateway', name: 'Neon AI Gateway', kanji: '印紙', desc: 'Served the builder models over one API on the Neon cloud in Singapore.' },
    { role: 'Builder models', name: 'GLM-5.4 · DeepSeek Flash', kanji: '彫刻', desc: 'Zhipu AI (Z.ai) and DeepSeek-V4.1 Flash carved the scenes, the transitions and the measurement harness.' },
    { role: 'Fix & review models', name: 'Kimi K3.1 Pro · Gemini 4 Neon', kanji: '校正', desc: 'Moonshot AI carried the fix waves; Google via Nous reviewed the finished site against its sources.' },
    { role: 'First draft', name: 'Solar Mini 4.5', kanji: '下書', desc: 'Upstage drew the first integrated pass of all six components.' }
  ];

  // A seeded speckle for paper and seal textures.
  function rnd(seed) {
    return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  /* Textured paper: fibres (long faint strokes), grain (fine speckle), a laid-line rhythm. */
  function drawPaper(g, w, h, seed) {
    var r = rnd(seed);
    g.fillStyle = 'rgb(236,236,236)'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < w * h / 90; i++) { // fibre
      var x = r() * w, y = r() * h, len = 6 + r() * 26, a = r() * Math.PI;
      g.strokeStyle = 'rgb(' + (212 + Math.floor(r() * 22)) + ',';
      g.strokeStyle = g.strokeStyle.replace(/rgb\(\d+,/, 'rgb(0,0,0)'); g.globalAlpha = 0.05 + r() * 0.06;
      g.lineWidth = 0.6 + r() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    g.globalAlpha = 1;
    var img = g.getImageData(0, 0, w, h), d = img.data;
    for (var p = 0; p < d.length; p += 4) { // grain speckle
      var n = (r() - 0.5) * 18; d[p] += n; d[p + 1] += n; d[p + 2] += n;
    }
    for (var y2 = 0; y2 < h; y2 += 3) { // laid lines
      for (var x2 = 0; x2 < w; x2++) { var q = (y2 * w + x2) * 4; d[q] -= 6; d[q + 1] -= 6; d[q + 2] -= 6; }
    }
    g.putImageData(img, 0, 0);
  }

  /* A seal-stamp: a rounded square of cinnabar ink with speckled wear, a lighter inner
     border, and the kanji cut out of the ink (paper showing through). Drawn at 3× backing. */
  function drawSeal(c, kanji, seed, accent) {
    var S = 84, k = 3, w = S * k; c.width = w; c.height = w;
    var g = c.getContext('2d'); var r = rnd(seed);
    function rr(x, y, ww, hh, rad) { g.beginPath(); g.moveTo(x + rad, y); g.lineTo(x + ww - rad, y); g.quadraticCurveTo(x + ww, y, x + ww, y + rad); g.lineTo(x + ww, y + hh - rad); g.quadraticCurveTo(x + ww, y + hh, x + ww - rad, y + hh); g.lineTo(x + rad, y + hh); g.quadraticCurveTo(x, y + hh, x, y + hh - rad); g.lineTo(x, y + rad); g.quadraticCurveTo(x, y, x + rad, y); g.closePath(); }
    g.clearRect(0, 0, w, w);
    // ink body with a slightly irregular edge
    g.fillStyle = accent; rr(2 * k, 2 * k, w - 4 * k, w - 4 * k, 7 * k); g.fill();
    // worn speckle: erase tiny pits so the ink looks stamped, not vector
    g.globalCompositeOperation = 'destination-out';
    for (var i = 0; i < 900; i++) { g.globalAlpha = 0.25 + r() * 0.6; var rr2 = 0.4 + r() * 1.4; g.beginPath(); g.arc(r() * w, r() * w, rr2 * k, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // inner border cut out of the ink
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.1 * k; g.strokeStyle = '#000'; rr(9 * k, 9 * k, w - 18 * k, w - 18 * k, 4 * k); g.stroke();
    // kanji cut out
    g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + (kanji.length > 1 ? 24 : 36) * k + 'px "Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",Georgia,serif';
    if (kanji.length > 1) { g.fillText(kanji[0], w / 2, w * 0.32); g.fillText(kanji[1], w / 2, w * 0.68); }
    else g.fillText(kanji, w / 2, w * 0.52);
    g.globalCompositeOperation = 'source-over';
  }

  var bg = document.createElement('canvas'); bg.className = 'colophon-bg'; bg.setAttribute('aria-hidden', 'true');
  var paper = document.createElement('canvas'); paper.className = 'colophon-paper'; paper.setAttribute('aria-hidden', 'true');
  mount.appendChild(bg); mount.appendChild(paper);

  var kicker = document.createElement('p'); kicker.className = 'colophon-kicker'; kicker.textContent = 'Colophon · 刊記';
  var h2 = document.createElement('h2'); h2.className = 'colophon-h2'; h2.id = 'colophon-title'; h2.textContent = 'Who cut this print';
  var lede = document.createElement('p'); lede.className = 'colophon-lede';
  lede.textContent = 'A woodblock print names its artist, carver, printer and publisher on seals. Nothing here was photographed or downloaded: every mark was drawn in your browser, by a crew of models working through the platforms below.';
  mount.appendChild(kicker); mount.appendChild(h2); mount.appendChild(lede);

  var grid = document.createElement('ul'); grid.className = 'colophon-grid';
  // A hanko is always cinnabar: the traditional red seal ink (朱肉), independent of the palette.
  function accent() { return 'rgb(170,54,42)'; }
  CREDITS.forEach(function (item, i) {
    var li = document.createElement('li'); li.className = 'colophon-item';
    var c = document.createElement('canvas'); c.className = 'colophon-seal'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', item.kanji + ' seal: ' + item.name);
    c.dataset.kanji = item.kanji; c.dataset.seed = String(11 + i * 97);
    var box = document.createElement('div');
    var role = document.createElement('p'); role.className = 'colophon-role'; role.textContent = item.role;
    var name = document.createElement('p'); name.className = 'colophon-name'; name.textContent = item.name;
    var desc = document.createElement('p'); desc.className = 'colophon-desc'; desc.textContent = item.desc;
    box.appendChild(role); box.appendChild(name); box.appendChild(desc);
    li.appendChild(c); li.appendChild(box); grid.appendChild(li);
  });
  mount.appendChild(grid);

  var credit = document.createElement('p'); credit.className = 'colophon-credit';
  credit.textContent = 'Mount Fuji is the one exception: its skyline and snow were traced from “View of Mount Fuji from Ōwakudani 20211202” by Suicasmo (CC BY-SA 4.0, Wikimedia Commons). Palette pigments take their names from real Japanese inks and minerals. Built with Hermes Agent, the Nous Portal, the Neon AI Gateway, and the models GLM-5.4 (Z.ai), DeepSeek-V4.1 Flash, Kimi K3.1 Pro (Moonshot AI), Gemini 4 Neon (Google) and Solar Mini 4.5 (Upstage).';
  mount.appendChild(credit);
  var sig = document.createElement('div'); sig.className = 'colophon-sig';
  var sigCanvas = document.createElement('canvas'); sigCanvas.setAttribute('role', 'img'); sigCanvas.setAttribute('aria-label', 'Tourist Line seal: 旅');
  sigCanvas.dataset.kanji = '旅'; sigCanvas.dataset.seed = '7';
  var sigText = document.createElement('p'); sigText.className = 'colophon-desc'; sigText.textContent = 'The Tourist Line · 旅はつづき · printed in your browser, nowhere else.';
  sig.appendChild(sigCanvas); sig.appendChild(sigText); mount.appendChild(sig);

  function paintSeals() {
    var seals = mount.querySelectorAll('canvas[data-kanji]');
    var acc = accent();
    for (var i = 0; i < seals.length; i++) drawSeal(seals[i], seals[i].dataset.kanji, parseInt(seals[i].dataset.seed, 10) || 1, acc);
  }
  function paint() {
    var r = mount.getBoundingClientRect(); var w = Math.max(320, Math.round(r.width / 2)), h = Math.max(240, Math.round(r.height / 2));
    bg.width = w; bg.height = h;
    var g = bg.getContext('2d', { willReadFrequently: true });
    g.fillStyle = 'rgb(255,255,255)'; g.fillRect(0, 0, w, h);
    try { JP.crystal.draw(g, w, h, { formation: 'dendrites', seed: 0x7e11a, density: 1.1, filter: JP.state.filter || 'dither' }); } catch (e) { /* plain paper */ }
    try { var img = g.getImageData(0, 0, w, h); JP.dither.quantize(img, JP.getPalette().colors); g.putImageData(img, 0, 0); } catch (e2) { /* keep greyscale */ }
    paper.width = w; paper.height = h;
    drawPaper(paper.getContext('2d', { willReadFrequently: true }), w, h, 0x5eed1);
    paintSeals();
  }
  ['palette', 'filter'].forEach(function (name) { JP.bus.addEventListener(name, paint); });
  var pending = 0;
  window.addEventListener('resize', function () { if (pending) return; pending = requestAnimationFrame(function () { pending = 0; paint(); }); });
  paint();
})();
