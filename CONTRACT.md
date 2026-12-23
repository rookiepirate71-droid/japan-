# CONTRACT — 「日本」The Tourist Line (project: C:/Users/pvish/japan-dither)

One self-contained static site, no build step, no network (no CDN, no web fonts, no image files).
Every visual is drawn procedurally (Canvas / SVG) in the browser. Japanese text must be real and correct.

## Visual world
1-bit/4-colour **Bayer-dithered** imagery (Game Boy / woodblock-print feel) + film-studio language (slates, hard cuts).
A visitor begins with the view from a train window, discovers that each **colourway** re-inks the whole country,
and finishes with a **dithered postcard** generated from their own colourway, destination and season.
Motion rule: scroll-driven motion is *smooth* (interpolated); scene changes are *hard cuts* (studio slate, no fades).

## File ownership (write ONLY your files; create nothing else; do not commit; do not edit skills)
| File | Owner |
|---|---|
| index.html, css/main.css, js/core.js, js/grain.css | CORE |
| js/hero.js | HERO |
| js/prefectures.js | PREF |
| js/torii.js | TORII |
| js/seasons.js | SEASON |
| js/postcard.js | POSTCARD |

## index.html skeleton (CORE reproduces exactly; others depend on these ids/classes)
```html
<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>日本 — The Tourist Line</title>
<link rel="stylesheet" href="css/main.css"><link rel="stylesheet" href="css/grain.css">
</head><body>
<div id="app" data-palette="sumi">
  <div class="grain" aria-hidden="true"></div>
  <div id="slate" aria-hidden="true"><div class="slate-card"><span class="slate-no"></span><span class="slate-label"></span></div></div>
  <section id="hero-track" class="track">
    <div id="mount-hero" class="sticky-stage"></div>
  </section>
  <section id="mount-palette" class="panel"></section>
  <section id="mount-prefectures" class="panel"></section>
  <section id="mount-torii" class="panel"></section>
  <section id="mount-seasons" class="panel"></section>
  <section id="mount-postcard" class="panel"></section>
  <footer id="mount-footer"></footer>
</div>
<script src="js/core.js" defer></script>
<script src="js/hero.js" defer></script>
<script src="js/prefectures.js" defer></script>
<script src="js/torii.js" defer></script>
<script src="js/seasons.js" defer></script>
<script src="js/postcard.js" defer></script>
</body></html>
```
All scripts are classic scripts (no `type="module"`, no imports). Deferred scripts execute in order, so when a
component script runs, `window.JP` is fully initialised and the DOM is parsed. **Components initialise immediately;
do NOT wait for any event to start.**

## Shared API — `window.JP` (implemented by CORE in js/core.js)
```js
JP.state = { palette:'sumi', prefecture:'tokyo', season:0, stamps:[], reducedMotion:<matchMedia prefers-reduced-motion> }
JP.palettes = {            // colors[0] lightest … colors[3] darkest
  sumi:   { name:'Sumi',   jp:'墨',   colors:['#f2e9d8','#c9b99a','#7a6a52','#2b2420'] },
  beni:   { name:'Beni',   jp:'紅',   colors:['#f8ece6','#e6a394','#b04a48','#3a1f24'] },
  asagi:  { name:'Asagi',  jp:'浅葱', colors:['#e9f1f5','#a9c9d9','#4b7a99','#1b2b3b'] },
  matcha: { name:'Matcha', jp:'抹茶', colors:['#eff3e2','#b9cd8c','#5b7b3b','#1f2a18'] },
  yugure: { name:'Yūgure', jp:'黄昏', colors:['#f6d9b9','#d99262','#7b3b4b','#20141f'] },
  yuki:   { name:'Yuki',   jp:'雪',   colors:['#f4f6fb','#c3cbe3','#5a6390','#171a2e'] },
}
JP.getPalette()                 -> current palette object
JP.setPalette(id)               -> sets state, CSS vars, dispatches bus 'palette' {id, palette}
JP.setPrefecture(id)            -> dispatches 'prefecture' {id, prefecture}
JP.setSeason(i)                 -> i in 0..3, dispatches 'season' {index, season}
JP.addStamp(id)                 -> adds once, dispatches 'stamp' {id, stamps}
JP.bus                          -> EventTarget. Events: 'palette' | 'prefecture' | 'season' | 'stamp' (CustomEvent, see detail shapes above)
JP.dither = {
  bayer4: number[16]             // 4x4 Bayer matrix, values 0..1
  quantize(imageData, colors)   // in place: luminance -> 4 levels with Bayer threshold -> nearest of colors[0..3]
  renderScene(ctx, drawFn, w, h) // creates offscreen canvas w×h, drawFn(offCtx, w, h), getImageData, quantize with the
                                // CURRENT palette, putImageData into ctx at 0,0 (ctx must be w×h in backing pixels).
                                // Pattern: draw at small size (w≈360–480), upscale in CSS with image-rendering: pixelated.
}
`JP.scrollProgress(el)`           -> 0..1: 0 when el's top hits viewport bottom, 1 when el's bottom leaves viewport top (clamped).
                                   // For a pinned stage use the component's own mapping: p = clamp(scrollY / (trackHeight − viewportHeight)),
                                   // which is 0 while the stage is pinned at the top and 1 exactly when it un-pins.
JP.onScroll(cb)                 -> rAF-throttled scroll/resize listener; cb() receives nothing; fires once on load
JP.cut(label, no)               -> studio hard cut: shows #slate (label e.g. '京都 KYOTO', no e.g. 'CUT 03') for 140ms then hides.
                                // No fade. Reduced motion: shows the slate for 600ms instead.
JP.prefectures = [              // 6 entries; fields: id, name, jp, region, tagline (≤ 60 chars), fact (≤ 140 chars), seed (int)
  { id:'tokyo',     name:'Tokyo',     jp:'東京', region:'Kantō',  tagline:'Neon and ramen at 2 a.m.',        fact:'Shinjuku Station moves about 3.5 million riders a day — the busiest rail station on earth.', seed:1 },
  { id:'kyoto',     name:'Kyoto',     jp:'京都', region:'Kansai', tagline:'Temples, tea and the last geisha.', fact:'Kyoto has over 1,600 Buddhist temples and about 400 Shinto shrines packed into one city.',    seed:2 },
  { id:'osaka',     name:'Osaka',     jp:'大阪', region:'Kansai', tagline:'Japan’s kitchen, spoken loudly.',   fact:'Osaka is nicknamed "the nation\'s kitchen" (tenka no daidokoro) for feeding Japan since the Edo period.', seed:3 },
  { id:'hokkaido',  name:'Hokkaido',  jp:'北海道', region:'North', tagline:'Snow fields and lavender in July.',  fact:'Sapporo gets about 5 metres of snow a winter, which is why its buildings all have steep roofs.', seed:4 },
  { id:'hiroshima', name:'Hiroshima', jp:'広島', region:'Chūgoku', tagline:'A torii standing in the sea.',     fact:'The floating torii of Itsukushima stands in the tide; at high tide it looks like it is floating.', seed:5 },
  { id:'okinawa',   name:'Okinawa',   jp:'沖縄', region:'Ryūkyū', tagline:'Islands where time goes slower.',    fact:'Okinawa\'s diet and close-knit villages are studied worldwide for the islands\' remarkable longevity.', seed:6 },
]
JP.seasons = [ {id:'spring',name:'Spring',jp:'春',months:'Mar–May'}, {id:'summer',name:'Summer',jp:'夏',months:'Jun–Aug'},
               {id:'autumn',name:'Autumn',jp:'秋',months:'Sep–Nov'}, {id:'winter',name:'Winter',jp:'冬',months:'Dec–Feb'} ]
```
CSS variables set by CORE on `:root` and updated by `JP.setPalette`: `--c0 --c1 --c2 --c3 --paper(=c0) --ink(=c3)`.
Components style themselves **only** with these variables (plus transparent), inline in their own JS-created `<style>` element
or in classes they add (prefix every class you create with your component name: `.hero-*`, `.pref-*`, `.torii-*`, `.season-*`, `.post-*`).
Text-colour rule: all text uses `var(--ink)` (optionally with opacity ≥ 0.75 on paper) or `var(--paper)` on ink; `var(--c1)`/`var(--c2)`
are ornament/fill colours only (they fail 4.5:1 on paper in several palettes). Small text ≥ 11 px. Achromatic overlays
(`rgba(0,0,0,α)` grain, vignette, shadows) are allowed outside draw functions.

## Cross-component scene hooks
- PREF exposes `window.JP.scenes = window.JP.scenes || {}; JP.scenes.prefecture(ctx, w, h, id)` — draws the current
  prefecture's scene in GREYSCALE (no colours; the dither pass colours it) into ctx at w×h. HERO and POSTCARD may call it
  via `JP.scenes && JP.scenes.prefecture ? JP.scenes.prefecture(...) : fallbackDrawing(...)`.
- CORE exposes nothing else. Components never call each other's internals; they only use `window.JP` + `JP.scenes`.

## Accessibility & responsive (every component)
- Works at 360px wide, one hand, touch. Hover is enhancement only; every action has a real `<button>` or native control.
- Respect `JP.state.reducedMotion`: no continuous drift/parallax; show a composed static frame; keep all content.
- Canvases: set `aria-label`/`role="img"`; keyboard-operable controls; visible focus ring using `--ink`.
- English UI voice: second person, concrete, no marketing filler, no lorem ipsum, no invented statistics.

## Acceptance (each child runs before replying)
1. `node --check C:/Users/pvish/japan-dither/js/<your>.js` passes (node is on PATH; if not, `python -c "import ast"` is NOT applicable — use node).
2. Your file references only ids/classes in this contract and names prefixed with your component.
3. Your final reply lists files written, what the component does, how it responds to palette changes, and any deviation.

---

# ADDENDUM v2 — fidelity standard, crystal colourways, filters

## Fidelity standard (binding for every canvas/SVG component — replaces the "≈360–480 px" guidance)
- **2× backing.** Hero 960 wide (height by stage aspect, clamp 360–1000); section canvases 960×600; postcard 1200×848;
  crystal surfaces 960 wide. The Bayer 4×4 grain must be half the previous size — finer grain is the point.
- **High-poly geometry.** No primitive stand-ins. Large silhouettes ≥ 60 segments; mountains/ridges from fractal
  midpoint displacement (≥ 6 octaves); Fuji with concave flanks `h(r) = H·(1 − r/R)^1.7` and a flattened crater rim
  (~6 % of R); towns with ≥ 50 structures showing windows and rooflines; trees from recursive branching (depth ≥ 5)
  with ≥ 150 leaf marks placed along branches, tapered trunks; telegraph poles with crossarm, two insulators and the
  occasional transformer; wires as 24-segment catenaries; clouds as closed bumpy multi-segment silhouettes
  (summed sines), never clusters of circles; the sun is a disc but carries a soft radial halo, never a flat fill on a line.
- **Projected polyhedra** (crystals, stamp): a tiny orthographic projection with rotation; faces sorted by depth,
  per-face Lambert luminance from a fixed light direction, crisp darker edges.
- Draw greyscale with anti-aliasing on, then `JP.dither.renderScene`. Re-render only on change; pause offscreen.
- Reduced motion keeps the same frame quality (static frame at the current progress).
- **Composition — no dead space.** Every section is one composed frame: the union bounding box of its content must
  cover ≥ 55 % of the viewport when the section is scrolled into view at 1280×800; headings live inside the frame they
  introduce (no band of empty paper between a heading and its scene); side panels are anchored to their object by
  leader lines or shared alignment; canvases fill their column at natural aspect; nothing floats unanchored.

## Palette table (12): see `JP.palettes` in js/core.js — six inks (sumi, beni, asagi, matcha, yugure, yuki) and six crystals
(shu = cinnabar, gunjo = azurite, rokusho = malachite, io = sulfur, paracetamol, caffeine). Each entry has
`kind`, `formation` (the growth pattern used for crystal surfaces), `note`, optional `formula`, and `colors[4]`.

## Filters — `JP.state.filter` ('dither' | 'cloudy' | 'dreamy'), `JP.filters`, `JP.setFilter(id)` → bus event 'filter'
`{id, filter}`. Semantics (applied to the greyscale BEFORE quantising): **dither** = as drawn; **cloudy** = box blur
radius ≈ 3 px at 2× backing + contrast × 0.7; **dreamy** = bright-pass bloom (threshold 0.7, blur radius 6, add 0.35)
+ vignette 0.25 + a slow drift (sinusoidal offset, 8 s period; no drift under reduced motion).

## Crystal component — `js/crystal.js` (owner: CRYSTAL), mount `#mount-crystal` (already in index.html, after the palette
section; script tag after postcard.js)
1. **Palette-section background**: append `<canvas class="crystal-bg" aria-hidden="true">` as the first child of
   `#mount-palette` (position absolute inset 0, width/height 100%, pointer-events none, image-rendering pixelated);
   set `.core-palette { position: relative; z-index: 1 }` from your injected style. It grows the current palette's
   `formation` (see specs) with the current filter; regrow on bus 'palette'/'filter' with a growth animation (~1.2 s,
   instant under reduced motion). Keep the swatch area readable: luminance of the formation stays ≥ 0.55 within the
   central 70 % of the section (fade the pattern toward the edges) — the background participates, it never fights text.
2. **Crystal lab** in `#mount-crystal`: heading "Grow a crystal" + mono kicker "CRYSTAL LAB · 結晶" + the palette's `note`
   (live: updates on palette) and `formula` when present. `<canvas class="crystal-canvas" role="img" aria-label="…">`
   backing 960×600. Growth is interactive: pointer down = nucleate at that point; hold = feed (growth rate ×3, thicker);
   drag = stir (growth direction bends along pointer velocity, momentum after release, 0.5–2 s decay); release = growth
   decelerates to a stop. Controls: filter radiogroup (Dither / Cloudy / Dreamy → `JP.setFilter`), "Clear" button,
   "Nucleate" button (keyboard: seeds a crystal at the centre; Space on the canvas also nucleates). Same formation
   algorithms as the background. Reduced motion: instant growth to a composed state; buttons still work.
3. **Expose** `window.JP.crystal = { draw(ctx, w, h, opts), snapshot() }` where `opts = { formation, filter, seed, density }`
   draws a greyscale formation into any ctx (no quantise — the caller dithers), and `snapshot()` returns the lab
   canvas (greyscale offscreen) or null. POSTCARD uses `snapshot()`/`draw()` as a faint backdrop.
4. **Formation specs** (faithful to the sources in the contract notes; use the projected-polyhedron helper where relevant):
   - `spherulite` (paracetamol III): dark nucleation centre r ≈ 6 % of min-dim; 180–260 radial fibrils, each a helicoidal
     ribbon whose luminance oscillates along the radius with twist period P ≈ 7 % of min-dim (bright edge-on, dark flat-on)
     → concentric bull's-eye bands; fibrils curve (random walk ± 6°/step) and thicken in stages at ~40 % and ~70 % radius;
     a black Maltese extinction cross along the axes (horizontal/vertical darker); green-toned (mid-luminance) fibrils
     in the mid zone, purple-toned (lower-luminance) outer band, grey/white inner zone.
   - `sheets` (caffeine melt): Voronoi cells, 18–30 across the width; bright borders (lum ~0.95, 2–3 px) with a darker halo;
     per-cell fields: pale (lum ~0.88) ≈ 60 %, grey-blue (~0.5) ≈ 25 %, orange-brown (~0.3) ≈ 15 %; 30 % of cells carry
     a thin six-fold snowflake dendrite at their centre; long fault lines cross several cells at ~15°.
   - `rhombohedra` (cinnabar; also yugure/hematite, darker + specular streaks): stout rhombohedra/thick tabular crystals as
     projected polyhedra (3 visible faces: lum 0.75 / 0.55 / 0.40), contact twins sharing an edge, a few slender prisms;
     sizes 8–28 % of min-dim on a dark matrix (lum ~0.15); crisp edges with a specular highlight line.
   - `prisms` (azurite): elongated monoclinic prisms with inclined terminations (slanted end faces), dark (lum 0.25–0.40)
     on a lighter matrix (lum ~0.75), in radiating sprays and stalactitic clusters; 3 visible faces with luminance steps;
     small bright specular facets; a few tabular plates.
   - `botryoidal` (malachite): hemispherical masses of radiating fibres (fine radial striations) with concentric agate-like
     bands following the dome contour — alternating lum 0.85 / 0.25, band width 3–5 % of min-dim; several overlapping
     domes; on a cut face, "bulls-eye" ring patterns.
   - `dipyramids` (sulfur): orthorhombic blocky dipyramids as projected polyhedra (4 upper faces visible, lum by orientation
     0.95 / 0.8 / 0.65 / 0.5), large (10–35 % of min-dim), intergrown clusters, some thick tabular plates; crisp edges.
   - `plates` (graphite/sumi): flat hexagonal plates in layered stacks (irregular hexagons, small offsets), per-layer
     luminance steps 0.15 / 0.25 / 0.35 with bright metallic edge highlights (0.9); sizes 6–30 %.
   - `needles` (beni): fine straight needles, aspect ≥ 15:1, lengths 20–60 % of min-dim, in radiating sprays from several
     points, crossing; bright cores (0.7) with dark edges (0.2).
   - `blocks` (indigo/asagi, matcha): blocky prisms with rhombic sections, random rotations, 3 visible faces lum 0.85 / 0.65
     / 0.45, sizes 5–18 %, interlocking.
   - `dendrites` (ice/yuki): six-fold snowflakes: central hexagon, 6 primary branches at 60°, side branches at 60° every
     6–10 px (decreasing spacing outward), hexagonal tips; several flakes of varying size; fine frost dots between.
