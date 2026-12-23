/* 「日本」 — Myōjin torii. All seven assemblies share the same model for drawing and picking. */
(function () {
  'use strict';
  const JP = window.JP, mount = document.getElementById('mount-torii');
  if (!JP || !mount) return;
  const { PI, cos, sin, hypot } = Math;
  const TAU = PI * 2;
  const parts = [
    ['kasagi', '笠木', 'Top lintel', 'The broad cap curves upward at both ends. Look along the ridge to see the sloping faces of its roof.'],
    ['shimaki', '島木', 'Lower lintel', 'The second lintel follows the curve of the cap and rests on the tops of the pillars.'],
    ['gakuzuka', '額束', 'Tablet strut', 'A short upright joins the two beams. Turn the gate around to see the timber behind the framed inscription.'],
    ['kusabi', '楔', 'Wedges', 'Two wedges above the tie beam on each pillar lock the joint. Their narrow tips point into the slots.'],
    ['nuki', '貫', 'Tie beam', 'This straight beam passes through both pillars. Its two ends extend beyond the outside faces.'],
    ['hashira', '柱', 'Pillars', 'The round posts lean inward and taper as they rise. Turn the open gate sideways to look through the mortises.'],
    ['ne', '亀腹', 'Stone bases', 'The rounded footings are called kamebara. They support the timber posts above the ground.']
  ];

  // Mesh vertices are [x, y, z, u, v]. The grain runs along u, including on curved timbers.
  const model = [];
  function member(id, dx, dy, dz) {
    const group = { part: parts.findIndex(p => p[0] === id), shift: [dx,dy,dz], triangles: [] };
    model.push(group);
    return group;
  }

  function face(group, material, vertices) {
    const a = vertices[0];
    for (let i = 1; i < vertices.length-1; i++) {
      const b = vertices[i], c = vertices[i+1];
      const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2];
      const u = c[0]-a[0], v = c[1]-a[1], w = c[2]-a[2];
      const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u;
      const length = hypot(nx,ny,nz);
      if (length > 1e-8) group.triangles.push({ a, b, c, normal:[nx/length,ny/length,nz/length], material });
    }
  }

  function rail(group, material, x1, x2, section, curve = false, slope = 0) {
    const segments = curve ? Math.max(1,Math.ceil((x2-x1)*8)) : 1;
    let previous;
    for (let i = 0; i <= segments; i++) {
      const x = x1 + (x2-x1)*i/segments;
      const ring = section.map(([y,z]) => {
        const u = x + slope * (y - section[0][0]) * (x < 0 ? -1 : 1);
        const lift = curve ? 0.54 * Math.pow(Math.abs(u/5),3.65) : 0;
        return [u, y + lift, z, u/4.7 + 0.5, (y+z)*0.94];
      });
      if (i === 0) face(group,material,ring.map(([x,y,z]) => [x,y,z,y,z]));
      else for (let k = 0; k < ring.length; k++) {
        const j = (k+1) % ring.length;
        face(group,material,[previous[k],ring[k],ring[j],previous[j]]);
      }
      if (i === segments) face(group,material,ring.map(([x,y,z]) => [x,y,z,y,z]).reverse());
      previous = ring;
    }
  }

  function beam(group, material, x1, x2, y, height, depth, bevel, curve, slope, z = 0) {
    const a = z - depth/2, b = z + depth/2, t = y+height, k = bevel;
    rail(group,material,x1,x2,[[y,a+k],[y,b-k],[y+k,b],[t-k,b],[t,b-k],[t,a+k],[t-k,a],[y+k,a]],curve,slope);
  }

  function turn(group, material, center, profile, slot = false) {
    const sides = 64;
    let previous;
    profile.forEach(([y,r], index) => {
      const ring = Array.from({length:sides+1}, (_,i) => {
        const a = TAU*i/sides;
        return [center(y)+r*cos(a),y,r*sin(a),y/4.7,i/sides*2];
      });
      if (!slot && (index === 0 || index === profile.length-1)) {
        const cap = ring.slice(0,-1).map(([x,y,z]) => [x,y,z,x,z]);
        face(group,material,index ? cap.reverse() : cap);
      }
      if (previous) {
        for (let i = 0; i < sides; i++) {
          // The tie beam runs through the post. Leave two openings and line their inner walls.
          if (slot && Math.abs(sin(TAU*(i+0.5)/sides)) < 0.56) continue;
          face(group,material,[previous[i],ring[i],ring[i+1],previous[i+1]]);
        }
        if (slot) {
          for (const [i,j] of [[6,26],[38,58]]) face(group,'cut',[previous[i],previous[j],ring[j],ring[i]]);
        }
      }
      previous = ring;
    });
  }

  function buildGate() {
    const cap = member('kasagi',0,2.93,-0.18);
    rail(cap,'lacquer',-4.96,4.96,[[6.86,-0.38],[6.86,0.38],[6.91,0.44],[7.20,0.47],
      [7.28,0.45],[7.53,0],[7.28,-0.45],[7.20,-0.47],[6.91,-0.44]],true,0.27);
    beam(cap,'brass',-5.025,5.025,7.16,0.043,0.954,0.008,true,0.27);
    beam(cap,'lacquer',-5.12,5.12,7.49,0.078,0.135,0.027,true,0.22);
    const lintel = member('shimaki',0,2.06,-0.10);
    beam(lintel,'cedar',-4.44,4.44,6.38,0.485,0.637,0.046,true,0.32);
    beam(lintel,'cut',-4.59,4.59,6.812,0.062,0.683,0.015,true,0.27);
    const tie = member('nuki',0,0.68,0);
    beam(tie,'cedar',-3.94,3.94,4.755,0.495,0.34,0.028);

    for (const side of [-1,1]) {
      const foot = member('ne',side*1.93,0,0);
      const post = member('hashira',side*1.93,0.68,0);
      const axis = y => side*(2.69 - 0.035*(y-0.5));
      turn(foot,'granite',() => side*2.69,[[0,0.76],[0.07,0.78],[0.14,0.77],[0.25,0.71],
        [0.36,0.63],[0.42,0.54],[0.46,0.45],[0.48,0.43]]);
      turn(post,'lacquer',axis,[[0.48,0.39],[0.53,0.43],[0.63,0.42],[1.35,0.395],[1.39,0.385]]);
      turn(post,'brass',axis,[[1.27,0.403],[1.314,0.402]]);
      turn(post,'cedar',axis,[[1.39,0.38],[4.75,0.334]]);
      turn(post,'cedar',axis,[[4.75,0.334],[5.39,0.334]],true);
      turn(post,'cedar',axis,[[5.39,0.334],[6.30,0.32]]);
      turn(post,'lacquer',axis,[[6.24,0.33],[6.29,0.389],[6.38,0.397],[6.426,0.36]]);
      turn(post,'brass',axis,[[6.302,0.396],[6.33,0.397]]);

      const bands = (group, x, width, y, h, d, mat, curve, slope) =>
        beam(group,mat,side*x-width/2,side*x+width/2,y,h,d,0.014,curve,slope);
      bands(tie,3.84,0.232,4.755,0.501,0.36,'lacquer');
      bands(tie,3.726,0.043,4.751,0.512,0.368,'brass');
      bands(lintel,4.385,0.148,6.386,0.434,0.65,'lacquer',true,0.32);
      bands(lintel,4.287,0.036,6.39,0.426,0.656,'brass',true,0.32);
      for (const sign of [-1,1]) {
        const wedge = member('kusabi',sign*0.44 - side*0.16,1.50,0.62);
        const x = axis(5.32);
        const ring = (u,h) => [[5.25,-0.14],[5.25,0.14],[5.25+h,0.14],[5.25+h,-0.14]]
          .map(([y,z]) => [x+sign*u,y,z,u,z+y]);
        const lo = ring(0.006,0.072), hi = ring(0.689,0.208);
        const l = sign > 0 ? lo : hi, r = sign > 0 ? hi : lo;
        face(wedge,'cut',l);
        face(wedge,'cut',r.slice().reverse());
        for (let i = 0; i < 4; i++) {
          const j = (i+1)%4;
          face(wedge,'cedar',[l[i],r[i],r[j],l[j]]);
        }
      }
    }

    const tablet = member('gakuzuka',0,1.39,0.81);
    beam(tablet,'cedar',-0.269,0.269,5.25,1.13,0.33,0.022);
    beam(tablet,'lacquer',-0.429,0.429,5.245,1.183,0.139,0.028,false,0,0.23);
    for (const x of [-0.36,0.36]) beam(tablet,'brass',x-0.036,x+0.036,5.294,1.083,0.085,0.013,false,0,0.327);
    for (const y of [5.294,6.309]) beam(tablet,'brass',-0.368,0.368,y,0.068,0.085,0.013,false,0,0.327);
    face(tablet,'inscription',[[-0.328,5.35,0.305,0,1],[0.328,5.35,0.305,1,1],
      [0.328,6.32,0.305,1,0],[-0.328,6.32,0.305,0,0]]);
  }

  // Pull the wedges clear of the mortises before the pillars slide off the tie beam.
  function travel(t) {
    function stage(start,end) {
      const k = Math.min(1,Math.max(0,(t-start)/(end-start)));
      return k*k*(3-2*k);
    }
    return {
      cap:stage(0,.58), lintel:stage(.12,.65),
      tablet:stage(.28,.71), forward:stage(.15,.38),
      pull:stage(.20,.40), clear:stage(.40,.59), wedge:stage(.46,.75),
      lift:stage(.57,.87), split:stage(.66,1)
    };
  }

  function offset(group,p) {
    const [x,y,z] = group.shift;
    switch (parts[group.part][0]) {
      case 'kasagi': return [0,y*p.cap,z*p.cap];
      case 'shimaki': return [0,y*p.lintel,z*p.lintel];
      case 'gakuzuka': return [0,y*p.tablet,z*p.forward];
      case 'kusabi': {
        const pull = Math.sign(x)*.39;
        return [pull*p.pull + (x-pull)*p.wedge,y*p.wedge,z*p.clear];
      }
      default: return [x*p.split,y*p.lift,0];
    }
  }

  // Seamless maps are generated once. U follows the long axis of the timber.
  const maps = {};
  const size = 512;
  function makeMaps() {
    const pixels = size*size;
    for (const key of ['cedar','cut','granite','lacquer','brass']) maps[key] = new Uint8ClampedArray(pixels);
    let seed = 2719;
    function noise() {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return (seed >>> 8)/16777216 - 0.5;
    }
    const lattice = Float32Array.from({length:65536},noise);
    function grain(x,y) {
      const i = Math.floor(x), j = Math.floor(y);
      const a = x-i, b = y-j, p = (j&255)*256, q = ((j+1)&255)*256;
      const l = i&255, r = (i+1)&255;
      return (1-b)*(lattice[p+l]*(1-a) + lattice[p+r]*a) + b*(lattice[q+l]*(1-a) + lattice[q+r]*a);
    }
    for (let y = 0, i = 0; y < size; y++) {
      const v = y/size;
      for (let x = 0; x < size; x++, i++) {
        const u = x/size;
        const grainNoise = grain(u*6, v*22);
        const knot = hypot(4*(u-0.58),v-0.42);
        const warp = v*36 + 0.7*sin(TAU*u+2*sin(v*TAU)) + 0.40*grainNoise + 2.35*Math.exp(-knot*knot*43);
        const wave = sin(TAU*warp), fibre = grain(u*14,v*171 + wave*0.84);
        const fine = noise(), fleck = grain(x/4,y/4);
        const wood = 178 + 34*wave - 38*Math.pow(Math.max(0,wave),7) + 86*fibre + 22*fine + 42*grainNoise;
        maps.cedar[i] = wood - (knot < 0.061 ? 65 : 0);
        maps.cut[i] = 105 + 18*sin(TAU*hypot(x-237,y-281)/14 + grainNoise) + 44*fine;
        maps.granite[i] = 159 + 90*grain(x/32,y/32) + 118*fleck + 103*fine + (fine < -0.43 ? -67 : 0);
        maps.lacquer[i] = 47 + 0.20*(wood-150) + 13*fine + (fleck > 0.453 ? 40 : 0);
        maps.brass[i] = 214 + 26*grainNoise + 36*fleck + 34*fine;
      }
    }
    const label = document.createElement('canvas');
    label.width = label.height = size;
    const ink = label.getContext('2d');
    ink.fillStyle = '#191919';
    ink.fillRect(0,0,size,size);
    ink.strokeStyle = ink.fillStyle = '#fff';
    ink.lineWidth = 6;
    ink.strokeRect(21,17,470,478);
    ink.font = 'bold 204px "Yu Mincho","Hiragino Mincho ProN",serif';
    ink.textAlign = 'center';
    ink.scale(1.35,1);
    ink.fillText('日',190,218);
    ink.fillText('本',190,445);
    const image = ink.getImageData(0,0,size,size).data;
    maps.inscription = new Uint8Array(pixels);
    for (let i = 0; i < pixels; i++) maps.inscription[i] = image[i*4];
  }

  // Orthographic rasterisation keeps the model and the exact visible-part buffer in lockstep.
  const W = 960, H = 880;
  const depth = new Float32Array(W*H), ids = new Uint8Array(W*H);
  const width = 512;
  const shadow = new Float32Array(width*width);
  let selected = -1, hovered = -1;
  const defaultYaw = 0.43, defaultPitch = 0.205;
  let yaw = defaultYaw, pitch = defaultPitch, open = 0;
  let scale, cy, sy, cp, sp, middle;
  let castAt = -1;

  function project(x,y,z,q = []) {
    const front = z*cy - x*sy;
    q[0] = W/2 + (x*cy + z*sy)*scale;
    q[1] = H/2 - ((y-middle)*cp - front*sp)*scale;
    q[2] = (y-middle)*sp + front*cp;
    return q;
  }

  function raster(target, a, b, c, tri, part, illumination, shine) {
    const shadowPass = !target;
    const w = shadowPass ? width : W, h = shadowPass ? width : H;
    const x0 = Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])));
    const x1 = Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])));
    const y0 = Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])));
    const y1 = Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])));
    const bx = b[0]-a[0], by = b[1]-a[1], cx = c[0]-a[0], cy = c[1]-a[1];
    const det = bx*cy - by*cx;
    if (Math.abs(det) < 0.0001 || x0>x1 || y0>y1) return;
    const db = cy/det, dc = -by/det;
    const tex = maps[tri.material], buffer = shadowPass ? shadow : depth;
    const du = tri.b[3]-tri.a[3], dv = tri.c[3]-tri.a[3], eu = tri.b[4]-tri.a[4], ev = tri.c[4]-tri.a[4];
    for (let y = y0; y <= y1; y++) {
      let f = ((x0-a[0])*cy - (y-a[1])*cx) / det;
      let g = (bx*(y-a[1]) - by*(x0-a[0])) / det;
      for (let x = x0, i = y*w+x; x <= x1; x++,i++,f+=db,g+=dc) {
        if (f < -1e-5 || g < -1e-5 || f+g > 1.00001) continue;
        const z = a[2]+(b[2]-a[2])*f+(c[2]-a[2])*g;
        if (z <= buffer[i]) continue;
        buffer[i] = z;
        if (shadowPass) continue;
        const u = Math.floor((tri.a[3]+du*f+dv*g)*size) & (size-1);
        const v = Math.floor((tri.a[4]+eu*f+ev*g)*size) & (size-1);
        const lx = Math.floor(a[3]+(b[3]-a[3])*f+(c[3]-a[3])*g);
        const ly = Math.floor(a[4]+(b[4]-a[4])*f+(c[4]-a[4])*g);
        const height = a[5]+(b[5]-a[5])*f+(c[5]-a[5])*g;
        const shade = shadow[ly*width+lx] > height+0.078 ? 0.64 : 1;
        const color = tex[v*size+u];
        const pixel = (color*illumination + shine)*shade;
        ids[i] = part+1;
        const k = i*4;
        target[k] = target[k+1] = target[k+2] = pixel;
      }
    }
  }

  function pass(pixels, focus) {
    // Reuse one projected triangle for all the faces in this pass.
    const a = [], b = [], c = [];
    for (const group of model) {
      const [dx1,dy1,dz1] = group.position;
      function vertex(p,q) {
        const x = p[0]+dx1, y = p[1]+dy1, z = p[2]+dz1;
        const lx = (x+0.52*y+6.1)*28.2, lz = (z-0.48*y+9)*42;
        const start = pixels ? 3 : 0;
        if (pixels) project(x,y,z,q);
        q[start] = lx; q[start+1] = lz; q[start+2] = y;
        return q;
      }
      for (const tri of group.triangles) {
        let light = 0, glint = 0;
        const [nx,ny,nz] = tri.normal;
        const sun = -0.52*nx + ny + 0.48*nz;
        if (!pixels && sun <= 0) continue;
        if (pixels) {
          const facing = (nz*cy - nx*sy)*cp + ny*sp;
          if (facing <= 0) continue;
          const diffuse = Math.max(0,sun*0.816);
          const spec = Math.pow(Math.max(0, (diffuse+facing)/1.74), 13);
          const metal = tri.material === 'brass' || tri.material === 'lacquer';
          light = 0.37 + 0.68*diffuse + 0.14*facing;
          glint = Math.min(1,spec)*(metal ? 85 : 17) + 26*Math.pow(1-facing,3);
          if (tri.material === 'inscription') light = 1.05;
          if (tri.material === 'brass') light += 0.18;
          if (focus === group.part) { light *= 1.14; glint += 26; }
        }
        raster(pixels,vertex(tri.a,a),vertex(tri.b,b),vertex(tri.c,c),tri,group.part,light,glint);
      }
    }
  }

  mount.innerHTML = [
    '<div class="torii-track"><div class="torii-stage"><div class="torii-sheet">',
    '<header class="torii-head">',
    '<p class="torii-kicker">Myōjin torii · <span lang="ja">明神鳥居</span></p>',
    '<h2 class="torii-h2">Take the gate apart</h2></header>',
    '<div class="torii-art">',
    '<canvas class="torii-model" width="960" height="880" role="img" tabindex="0" aria-label="Three-dimensional Myōjin torii" aria-describedby="torii-help"></canvas>',
    '</div>',
    '<div class="torii-tools">',
    '<button type="button" class="torii-left" aria-label="Rotate gate left">↶</button>',
    '<button type="button" class="torii-reset">Reset view</button>',
    '<button type="button" class="torii-right" aria-label="Rotate gate right">↷</button>',
    '<button type="button" class="torii-toggle" aria-pressed="false">Open the joints</button>',
    '</div>',
    '<div class="torii-panel">',
    '<p class="torii-lede" id="torii-help">Drag to turn the gate or use the arrow keys. Select a part to see how it fits.</p>',
    '<ol class="torii-list"></ol>',
    '<p class="torii-detail" aria-live="polite"></p></div>',
    '<svg class="torii-leader" aria-hidden="true"><path/><circle r="4"/></svg>',
    '</div></div></div>'
  ].join('');

  const track = mount.querySelector('.torii-track'), stage = mount.querySelector('.torii-stage');
  const sheet = mount.querySelector('.torii-sheet'), list = mount.querySelector('.torii-list');
  const canvas = mount.querySelector('.torii-model'), ctx = canvas.getContext('2d', {willReadFrequently:true});
  const leader = mount.querySelector('.torii-leader'), toggle = mount.querySelector('.torii-toggle');
  const detail = mount.querySelector('.torii-detail');
  const rows = parts.map(([id,kanji,title], i) => {
    const li = document.createElement('li'), row = document.createElement('button');
    row.className = 'torii-row';
    row.type = 'button';
    row.dataset.part = id;
    row.setAttribute('aria-pressed','false');
    row.innerHTML = '<span lang="ja">' + kanji + '</span><span>' + (id === 'ne' ? 'Kamebara' : id) + '</span><span>' + title + '</span>';
    row.addEventListener('click', () => choose(i));
    row.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') highlight(i); });
    row.addEventListener('pointerleave', () => highlight(-1));
    li.append(row);
    list.append(li);
    return row;
  });
  const compact = matchMedia('(max-width: 820px), (max-height: 639px)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, animation = 0, target = 0, last = 0;
  let drag = null, travelFrame = 0;

  function choose(i) {
    selected = selected === i ? -1 : i;
    highlight(-1);
    rows.forEach((row, j) => row.setAttribute('aria-pressed',String(selected === j)));
    describe();
    redraw();
  }

  function describe() {
    if (selected >= 0) detail.textContent = parts[selected][3];
    else detail.textContent = compact.matches || motion.matches ?
      'Open the joints to follow the wedges out of the pillars. Close them to rebuild the gate.' :
      'Scroll to separate the joints. Keep scrolling to put the gate back together.';
  }

  function highlight(i) {
    if (i === hovered) return;
    hovered = i;
    rows.forEach((row, j) => row.classList.toggle('torii-hover',i === j));
    redraw();
  }

  function connect(focus) {
    leader.style.display = 'none';
    if (focus < 0 || compact.matches) return;
    const bounds = sheet.getBoundingClientRect(), rect = canvas.getBoundingClientRect();
    const row = rows[focus].getBoundingClientRect();
    const endX = row.left-bounds.left-6, endY = row.top-bounds.top+row.height/2;
    let best = -Infinity, ax, ay;
    for (let y = 1; y < H-1; y+=2) {
      for (let x = W-1; x > 0; x--) {
        if (ids[y*W+x] !== focus+1) continue;
        const h = rect.top-bounds.top + y*rect.height/H;
        const score = x - Math.abs(endY-h)*0.52;
        if (score > best) { best = score; ax = rect.left-bounds.left + x*rect.width/W; ay = h; }
        break;
      }
    }
    if (!Number.isFinite(best)) return;
    leader.style.display = 'block';
    leader.querySelector('path').setAttribute('d','M'+ax+' '+ay+' H'+(ax+12)+' L'+(endX-20)+' '+endY+' H'+endX);
    const dot = leader.querySelector('circle');
    dot.setAttribute('cx',ax); dot.setAttribute('cy',ay);
  }

  function ground(p) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,W,H);
    for (const side of [-1,1]) {
      const [x,y] = project((2.69+1.93*p.split)*side,0,0);
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(scale,scale*sp);
      const shade = ctx.createRadialGradient(0,0,0,0,0,1.45);
      shade.addColorStop(0,'#444');
      shade.addColorStop(0.55,'#999');
      shade.addColorStop(1,'white');
      ctx.fillStyle = shade;
      ctx.fillRect(-1.45,-1.45,2.9,2.9);
      ctx.restore();
    }
    if (p.cap > 0) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#909090';
      ctx.setLineDash([5,8]);
      const axis = 2.49+1.93*p.split;
      for (const [x,y0,y1] of [[0,5.25+0.68*p.lift,6.4+2.06*p.lintel],
        [-axis,6.43+0.68*p.lift,6.86+2.93*p.cap],[axis,6.43+0.68*p.lift,6.86+2.93*p.cap]]) {
        const a = project(x,y0,0), b = project(x,y1,0);
        ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }

  function render() {
    if (!model.length) { buildGate(); makeMaps(); }
    cy = cos(yaw); sy = sin(yaw); cp = cos(pitch); sp = sin(pitch);
    const p = travel(open);
    for (const group of model) group.position = offset(group,p);
    middle = 4.06 + 1.49*p.cap;
    scale = Math.min(W/11.45,(H-68)/(middle*2*cp + sp*(9.9*Math.abs(sy)+1.55)));
    if (castAt !== open) {
      shadow.fill(-Infinity);
      pass(null);
      castAt = open;
    }
    ground(p);
    const image = ctx.getImageData(0,0,W,H), data = image.data;
    ids.fill(0);
    depth.fill(-Infinity);
    const focus = hovered >= 0 ? hovered : selected;
    pass(data,focus);
    // Outline silhouettes, joints and occluding edges without outlining individual triangles.
    for (let i = W; i < ids.length-W; i++) {
      if (!ids[i]) continue;
      const edge = ids[i-1] !== ids[i] || ids[i+1] !== ids[i] || ids[i-W] !== ids[i] || ids[i+W] !== ids[i];
      const k = i*4;
      if (edge) data[k] = data[k+1] = data[k+2] = 6;
      else if (focus >= 0 && ids[i] !== focus+1) data[k] = data[k+1] = data[k+2] = 85 + data[k]*0.59;
    }
    ctx.putImageData(JP.dither.quantize(image,JP.getPalette().colors),0,0);
    connect(focus);
    const opened = target > 0.5;
    toggle.setAttribute('aria-pressed', String(opened));
    const text = opened ? 'Close the joints' : 'Open the joints';
    if (toggle.textContent !== text) toggle.textContent = text;
  }

  function tick(now) {
    animation = 0;
    if (!visible) return;
    const elapsed = Math.min(100, Math.max(0,now-last));
    last = now;
    open += Math.sign(target-open)*Math.min(Math.abs(target-open),elapsed/1850);
    if (JP.state.reducedMotion || Math.abs(open-target) < 0.002) open = target;
    render();
    if (open !== target) redraw();
  }

  function redraw() {
    if (!animation && visible) animation = requestAnimationFrame(tick);
  }

  function updateScroll() {
    const r = track.getBoundingClientRect();
    const shown = r.top < innerHeight + 160 && r.bottom > -160;
    if (!shown) {
      visible = false;
      return;
    }
    const initial = !visible;
    visible = true;
    const distance = r.height-stage.offsetHeight;
    if (!compact.matches && !motion.matches && distance > 0) {
      const p = -r.top / distance;
      const progress = Math.max(0,Math.min(1,(p-0.06)/0.34,(0.98-p)/0.26));
      target = progress*progress*(3-2*progress);
      // JP.onScroll already batches changes into one paint per frame.
      if (initial || open !== target) {
        open = target;
        render();
      }
      return;
    }
    if (initial || !last) last = performance.now();
    if (initial) open = target;
    if (initial || open !== target) redraw();
  }

  toggle.addEventListener('click', () => {
    const r = track.getBoundingClientRect();
    const distance = r.height-stage.offsetHeight;
    cancelAnimationFrame(travelFrame);
    if (!compact.matches && !motion.matches && distance > 0) {
      const p = -r.top/distance;
      const next = p < .56 ? (target > .5 ? .06 : .40) : (target > .5 ? .98 : .72);
      const start = scrollY, delta = r.top+next*distance, begin = performance.now();
      const duration = 1750*Math.min(1,Math.abs(next-p)/(p < .56 ? .34 : .26));
      let expected = start;
      // Native smooth scrolling can pass all seven joints in two frames. Drive the
      // same scroll track at assembly speed, yielding as soon as the reader scrolls.
      function move(now) {
        if (Math.abs(scrollY-expected)>1 || compact.matches || motion.matches || !visible) return;
        const t = Math.max(0,Math.min(1,(now-begin)/duration));
        window.scrollTo({top:start+delta*t,behavior:'instant'});
        expected = scrollY;
        updateScroll();
        if (t < 1) travelFrame = requestAnimationFrame(move);
      }
      travelFrame = requestAnimationFrame(move);
      return;
    }
    target = target > .5 ? 0 : 1;
    last = performance.now();
    redraw();
  });

  function rotate(turn, tilt = 0) {
    yaw += turn;
    pitch = Math.max(0.06,Math.min(0.65,pitch + tilt));
    highlight(-1);
    redraw();
  }
  function reset() {
    yaw = defaultYaw;
    pitch = defaultPitch;
    redraw();
  }
  mount.querySelector('.torii-left').addEventListener('click', () => rotate(-PI/8));
  mount.querySelector('.torii-right').addEventListener('click', () => rotate(PI/8));
  mount.querySelector('.torii-reset').addEventListener('click', reset);
  canvas.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') rotate(-PI/12);
    else if (e.key === 'ArrowRight') rotate(PI/12);
    else if (e.key === 'ArrowUp') rotate(0,0.08);
    else if (e.key === 'ArrowDown') rotate(0,-0.08);
    else if (e.key === 'Home') reset();
    else if (e.key === 'Enter' || e.key === ' ') toggle.click();
    else return;
    e.preventDefault();
  });

  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX-rect.left)*W/rect.width);
    const y = Math.floor((e.clientY-rect.top)*H/rect.height);
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : ids[y*W+x]-1;
  }
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, yaw, pitch, moved:false };
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) {
      if (e.pointerType === 'mouse') highlight(pick(e));
      return;
    }
    if (drag.id !== e.pointerId) return;
    const x = e.clientX-drag.x, y = e.clientY-drag.y;
    if (hypot(x,y) < 5 && !drag.moved) return;
    drag.moved = true;
    yaw = drag.yaw;
    pitch = drag.pitch;
    rotate(x*TAU/canvas.clientWidth, y*1.1/canvas.clientHeight);
  });
  canvas.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved) choose(pick(e));
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => highlight(-1));

  function layout() {
    cancelAnimationFrame(travelFrame);
    describe();
    updateScroll();
    redraw();
  }
  window.addEventListener('resize',layout);
  motion.addEventListener('change',layout);
  JP.bus.addEventListener('palette',redraw);
  JP.onScroll(updateScroll);
  layout();
})();
