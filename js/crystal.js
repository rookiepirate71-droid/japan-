/* 「日本」 — Crystal colourways. Grow in greyscale, then print through the active ink. */
(function () {
  'use strict';
  const JP = window.JP;
  const mount = document.getElementById('mount-palette');
  if (!JP || !mount) return;

  const W = 960, H = 600, TAU = Math.PI * 2;
  const { sin, cos, PI, hypot } = Math;
  const clamp = x => Math.min(1, Math.max(0, x));
  const gray = v => 'hsl(0 0% ' + Math.round(clamp(v) * 100) + '%)';
  const labels = {
    plates: 'Layered plates', needles: 'Needle sprays', blocks: 'Rhombic prisms',
    rhombohedra: 'Twinned rhombohedra', dendrites: 'Ice dendrites', prisms: 'Prism sprays',
    botryoidal: 'Banded domes', dipyramids: 'Dipyramids', spherulite: 'Banded spherulites',
    sheets: 'Polygonal sheets'
  };

  function surface(w = W, h = H) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext('2d', { willReadFrequently: true });
  }

  function random(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function seedFor(id) {
    let h = 2166136261;
    for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  }

  function polygon(c, points, fill, edge, width = 1) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    if (fill != null) { c.fillStyle = gray(fill); c.fill(); }
    if (edge != null) { c.strokeStyle = gray(edge); c.lineWidth = width; c.stroke(); }
  }

  function line(c, a, b, shade, width) {
    c.strokeStyle = gray(shade);
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.stroke();
  }

  function hexagon(r, x = 0, y = 0) {
    return Array.from({ length: 6 }, (_, i) => [x + r * cos(i * PI / 3), y + r * sin(i * PI / 3)]);
  }

  // Each growing grain has a fixed origin, habit and start time. No new randomness on redraw.
  function specimen(name, seed, density = 1, id = '') {
    const rng = random(seed);
    const range = (a, b) => a + (b - a) * rng();
    const pieces = [];
    const count = n => Math.max(1, Math.round(density * n));
    const add = (x, y, delay, draw) => pieces.push({ x, y, delay, draw });
    const dark = name === 'rhombohedra' || name === 'spherulite' || name === 'dendrites';
    const matrix = dark ? 0.115 : name === 'prisms' ? 0.76 : name === 'dipyramids' ? 0.84 : 0.965;

    if (name === 'spherulite') {
      // The growing fronts stop where neighbouring spherulites meet.
      const sites = [[0, 0], [-412, -248], [433, -185], [-435, 192], [397, 292]];
      const r = 355;
      const texture = polarised(r, rng, density);
      sites.forEach(([x, y], i) => {
        const cell = voronoi(sites, x, y, r);
        const phase = range(0, TAU);
        add(x, y, i * 0.035, (c, t) => {
          polygon(c, cell);
          c.clip();
          const front = [];
          for (let j = 0; j < 180; j++) {
            const a = j * TAU / 180;
            const d = r * t * (0.97 + 0.018 * sin(9 * a + phase) + 0.01 * cos(33 * a - phase));
            front.push([d * cos(a), d * sin(a)]);
          }
          polygon(c, front);
          c.clip();
          c.rotate(i * PI / 2);
          c.drawImage(texture, -r, -r);
        });
      });
    } else if (name === 'sheets') {
      const gap = W / Math.round(18 + 5 * density);
      const cols = Math.ceil(W / gap / 2) + 1;
      const rows = Math.ceil(H / gap / 2) + 1;
      const sites = [];
      for (let y = -rows; y <= rows; y++) {
        for (let x = -cols; x <= cols; x++) {
          sites.push([x || y ? (x + range(-0.39, 0.39)) * gap : 0,
            x || y ? (y + range(-0.39, 0.39)) * gap : 0]);
        }
      }
      for (const [x, y] of sites) {
        const cell = voronoi(sites, x, y, gap);
        const q = rng(), tint = q < 0.60 ? 0.88 : q < 0.85 ? 0.50 : 0.30;
        const snow = rng() < 0.30, angle = range(0, PI), spacing = range(3, 6);
        const delay = Math.min(0.78, hypot(x, y) / 730);
        add(x, y, delay, (c, t) => {
          const size = Math.min(1, t * 2.8);
          c.scale(size, size);
          polygon(c, cell, tint, 0.18, 4);
          c.clip();
          c.save();
          c.rotate(angle);
          for (let j = -gap; j < gap; j += spacing) line(c, [-gap, j], [gap, j], tint - 0.13, 0.8);
          if (snow) ice(c, gap * 0.44, t, tint < 0.65, true);
          c.restore();
          polygon(c, cell, null, 0.22, 4.8);
          polygon(c, cell, null, 0.98, 2.9);
          // The same fracture continues on the next sheet, even during growth.
          for (let k = -3; k <= 3; k++) {
            const y0 = x * 0.268 + k * 121 + 28 - y;
            if (Math.abs(y0) > gap * 1.5) continue;
            const a = [-gap, y0 - gap * 0.268], b = [gap, y0 + gap * 0.268];
            line(c, a, b, 0.16, 3);
            line(c, a, b, 0.97, 1);
          }
        });
      }
    } else if (name === 'botryoidal') {
      const sites = [
        [-392,-222,208],[-89,-236,189],[222,-245,222],[482,-90,175],
        [-455,87,210],[-218,41,178],[235,26,211],[53,193,193],
        [-362,305,196],[446,300,228],[-44,-38,136],[-192,275,96],[261,278,86]
      ];
      sites.forEach(([x, y, r], i) => {
        const phase = range(0, TAU), band = range(18, 28), stretch = range(0.78, 1);
        const contour = Array.from({ length: 144 }, (_, j) => {
          const a = j / 144 * TAU;
          const k = 1 + 0.07 * sin(3 * a + phase) + 0.032 * sin(7 * a - phase) + 0.014 * cos(13 * a);
          return [cos(a) * k, sin(a) * stretch * k];
        });
        const texture = surface(2 * r + 4, 2 * r + 4);
        texture.translate(r + 2, r + 2);
        for (let d = r * 1.15; d > 0; d -= band) {
          const ring = v => contour.map(([u, w]) => [u * v, w * v]);
          polygon(texture, ring(d), 0.24, 0.09, 2);
          polygon(texture, ring(d - band * 0.38), 0.85, 0.94, 2);
          polygon(texture, ring(d - band * 0.58), null, 0.52, 2.5);
          polygon(texture, ring(d - band * 0.83), null, 0.36);
        }
        texture.globalAlpha = 0.32;
        for (let j = 0; j < count(620); j++) {
          const a = range(0, TAU);
          line(texture, [0, 0], [cos(a) * r * 1.1, sin(a) * r * 1.1], rng() > 0.6 ? 1 : 0, range(0.4, 1.15));
        }
        texture.globalAlpha = 1;
        if (i % 3 !== 1) {
          const shade = texture.createRadialGradient(-0.3*r, -0.32*r, 0, 0, 0, r);
          shade.addColorStop(0, 'rgba(255,255,255,.55)');
          shade.addColorStop(0.39, 'rgba(255,255,255,0)');
          shade.addColorStop(1, 'rgba(0,0,0,.57)');
          texture.fillStyle = shade;
          texture.fillRect(-r-2, -r-2, 2*r+4, 2*r+4);
        }
        add(x, y, Math.min(0.5, hypot(x, y) / 1050), (c, t) => {
          const pts = contour.map(([u, v]) => [u * t * r * 0.94, v * t * r * 0.94]);
          polygon(c, pts, 0.19, 0.08, 5);
          c.clip();
          c.drawImage(texture.canvas, -r - 2, -r - 2);
          polygon(c, pts, null, 0.94, 3);
        });
      });
    } else if (name === 'dendrites') {
      const flakes = [[0,0,246],[-347,-146,141],[342,140,152],[-297,166,104],
        [313,-142,118],[-463,73,70],[96,265,55],[468,-79,58],[-116,-279,68]];
      flakes.forEach(([x, y, r], i) => {
        const angle = range(0, PI / 3);
        add(x, y, i * 0.064, (c, t) => {
          c.rotate(angle);
          ice(c, r, t, true, false);
        });
      });
      for (let i = 0; i < count(460); i++) {
        const x = range(-480, 480), y = range(-300, 300), size = range(0.8, 3);
        add(x, y, rng() * 0.8, (c, t) => {
          c.fillStyle = gray(0.66);
          c.fillRect(0, 0, t * size, t * size);
        });
      }
    } else if (name === 'needles' || name === 'prisms') {
      const needles = name === 'needles';
      const roots = [[0,0,-1.42],[-256,68,-2.15],[230,85,-0.67],
        [-204,-66,1.44],[378,-270,1.79],[-403,-278,1.45],[53,150,1.18]];
      roots.forEach(([x, y, dir], i) => {
        const width = i ? 1.65 : 2.7;
        const n = count(needles ? 47 : 15);
        for (let j = 0; j < n; j++) {
          const angle = dir + width * ((j + rng()) / n - 0.5);
          const length = range(0.42, 1) * (needles ? 344 : 279);
          const r = needles ? range(1, 2.7) : range(9, 24);
          const skew = range(0.25, 1.02);
          const delay = j || i ? range(0, 0.38) : 0;
          add(x, y, delay, (c, t) => {
            c.rotate(angle);
            const l = length * t, w = r * Math.min(1, t * 4);
            if (needles) {
              polygon(c, [[0,0],[l*0.12,-w],[l*0.96,-w*0.68],[l,0],[l*0.96,w*0.68],[l*0.12,w]], 0.20);
              line(c, [0,0], [l*0.98,0], 0.78, w*0.7);
            } else {
              const end = l - w * skew;
              polygon(c, [[0,-w*0.42],[end,-w],[l,0],[end-w,w],[0,w*0.5]], 0.24, 0.1);
              polygon(c, [[0,-w*0.42],[end,-w],[end-w*0.25,w*0.16],[0,0]], 0.44, 0.16);
              polygon(c, [[end,-w],[l,0],[end-w,w],[end-w*0.25,w*0.16]], 0.74, 0.14);
              line(c, [l*0.09,0],[end-w*0.25,w*0.16],0.85,1.5);
              line(c, [l*0.33,-w*0.45],[end,-w*0.77],0.27,1.3);
              line(c, [end,-w],[l,0],1,2.8);
            }
          });
        }
      });
    } else {
      minerals(name, id, add, range, count);
    }

    return function grow(c, progress = 1) {
      c.fillStyle = gray(matrix);
      c.fillRect(-W / 2, -H / 2, W, H);
      c.lineJoin = 'round';
      for (const part of pieces) {
        const t = clamp((progress - part.delay) / (1 - part.delay));
        if (t <= 0) continue;
        c.save();
        c.translate(part.x, part.y);
        part.draw(c, t);
        c.restore();
      }
    };
  }

  // A Voronoi cell in seed-local coordinates, clipped to the nearer side of each bisector.
  function voronoi(sites, x, y, extent) {
    let cell = [[-extent,-extent],[extent,-extent],[extent,extent],[-extent,extent]];
    for (const [u, v] of sites) {
      const dx = u - x, dy = v - y;
      if ((!dx && !dy) || Math.abs(dx) > extent * 2.83 || Math.abs(dy) > extent * 2.83) continue;
      const mid = (dx * dx + dy * dy) / 2;
      const next = [];
      cell.forEach((a, i) => {
        const b = cell[(i + 1) % cell.length];
        const da = a[0] * dx + a[1] * dy - mid, db = b[0] * dx + b[1] * dy - mid;
        if (da <= 0) next.push(a);
        if ((da > 0) !== (db > 0)) {
          const t = da / (da - db);
          next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      });
      cell = next;
    }
    return cell;
  }

  // Intensity between crossed polarisers varies with both the twist phase and the fibre axis.
  function polarised(r, rng, density) {
    const c = surface(2*r, 2*r), image = c.createImageData(2*r,2*r);
    const n = Math.round(180 + density * 65);
    const fibres = Array.from({length:n}, () => ({
      offset: rng() * 0.46, gain: 0.78 + rng()*0.32, drift: rng() - 0.5
    }));
    const phase = rng()*TAU;
    for (let y = -r, i = 0; y < r; y++) {
      for (let x = -r; x < r; x++, i += 4) {
        const d2 = x*x + y*y, u = Math.sqrt(d2) / r;
        if (u > 1) continue;
        const a = Math.atan2(y,x);
        const axis = 2*x*y/(d2 || 1);
        const extinction = Math.pow(Math.abs(axis),0.77);
        const index = (a + 0.029*sin(6*u + 4*a) + 0.006*sin(13*u - 9*a)) * n / TAU + n;
        const f = fibres[Math.floor(index) % n];
        const twist = u * TAU / 0.127 + 0.68*sin(7*a + 9*u) + f.offset + phase;
        const k = sin(twist);
        const width = (u < 0.4 ? 0.61 : u < 0.7 ? 0.76 : 0.90) - 0.1*k;
        const pos = Math.abs((index % 1) - 0.5 + f.drift*0.09*sin(u*39));
        const ribbon = 0.65 + 0.35*clamp(0.5 + (width/2 - pos)*12);
        const zone = 0.89 - 0.24*clamp((u-0.22)*7) - 0.2*clamp((u-0.64)*6);
        const light = (zone + 0.31*k + 0.05*sin(twist*2)) * f.gain * ribbon;
        const value = 255 * (0.046 + clamp((u - 0.092)*35) * extinction * light);
        image.data[i] = image.data[i+1] = image.data[i+2] = value;
        image.data[i+3] = 255;
      }
    }
    c.putImageData(image,0,0);
    return c.canvas;
  }

  function ice(c, r, t, light, small) {
    const reach = r * t;
    const w = (small ? 1.3 : Math.max(2, r * 0.038));
    const bright = light ? 0.98 : 0.10;
    const edge = light ? 0.56 : 0.72;
    for (let i = 0; i < 6; i++) {
      c.rotate(PI / 3);
      line(c, [0, 0], [reach, 0], edge, w);
      line(c, [0, 0], [reach, 0], bright, w * 0.48);
      const start = r * (small ? 0.27 : 0.17);
      for (let j = 0, d = start; d < Math.min(r * 0.92, reach); j++, d += small ? r / 4 : Math.max(6, 10 - j * 0.29)) {
        const limit = (r - d) * (small ? 0.45 : j % 4 ? 0.22 : 0.44);
        const length = Math.min(limit, reach - d);
        for (const side of [-1, 1]) {
          const tip = [d + length / 2, side * length * 0.866];
          line(c, [d, 0], tip, bright, Math.max(1, w * (j % 4 ? 0.32 : 0.65)));
          if (!small && j % 4 === 0) polygon(c, hexagon(w * 0.68, ...tip), edge, bright, 1.4);
        }
      }
      if (!small) polygon(c, hexagon(w * 1.6, reach, 0), 0.35, bright, w * 0.38);
    }
    polygon(c, hexagon(Math.min(reach, r * 0.17)), 0.46, bright, w * 0.55);
    if (!small) polygon(c, hexagon(Math.min(reach, r * 0.105)), 0.17, bright, w * 0.28);
  }

  // Project a convex crystal along +z. Only outward faces can reflect the light.
  function crystalMesh(section, top, tilt, yaw, spin, pyramid) {
    const points = section.concat(top).map(([x, y, z]) => {
      const a = x * cos(yaw) + z * sin(yaw), b = z * cos(yaw) - x * sin(yaw);
      const v = y * cos(tilt) - b * sin(tilt);
      return [a * cos(spin) - v * sin(spin), v * cos(spin) + a * sin(spin), y * sin(tilt) + b * cos(tilt)];
    });
    const n = section.length, faces = [];
    function face(indices) {
      const vertices = indices.map(i => points[i]);
      const [a, b, c] = vertices;
      const [x,y,z] = b.map((v, i) => v - a[i]);
      const [u,v,w] = c.map((k, i) => k - a[i]);
      const nx = y*w - z*v, ny = z*u - x*w, nz = x*v - y*u;
      if (nz <= 0) return;
      const light = (0.66*nz - 0.44*nx - 0.61*ny) / hypot(nx, ny, nz);
      faces.push({ vertices, light: clamp(light * 0.85 + 0.15) });
    }
    const ring = section.map((_, i) => i);
    for (const i of ring) {
      const j = (i + 1) % n;
      if (pyramid) { face([i,j,n]); face([i,n+1,j]); }
      else face([i,j,j+n,i+n]);
    }
    if (!pyramid) { face(ring.slice().reverse()); face(ring.map(i => i+n)); }
    return faces.sort((a, b) => a.light - b.light);
  }

  function minerals(name, id, add, range, count) {
    const plates = name === 'plates', sulfur = name === 'dipyramids', twin = name === 'rhombohedra';
    const rows = 3, cols = 5;
    for (let j = 0; j < rows * cols; j++) {
      const center = j === Math.floor(rows * cols / 2);
      const x = center ? 0 : (j % cols - 2) * 195 + range(-66,66);
      const y = center ? 0 : (Math.floor(j / cols) - 1) * 187 + range(-43,43);
      const delay = Math.min(0.54, hypot(x, y) / 960);
      const spin = range(-PI, PI), yaw = range(0.33,0.74), tilt = range(0.52,1.06);
      if (plates) {
        const length = (center ? 164 : range(76,146));
        const countPlates = count(range(3, 7)), lean = range(0.46,0.78);
        const contour = hexagon(1).map(([u, v]) => [u * range(0.87,1.11), v * range(0.91,1.08)]);
        for (let i = 0; i < countPlates; i++) {
          const size = length * (1 - 0.048 * i) * range(0.95,1.03);
          const pts = contour.map(([u,v]) => [size * (u*cos(spin)-v*sin(spin)), size * lean * (v*cos(spin)+u*sin(spin))]);
          add(x + i * 2, y - i * 10, delay + 0.25 * i / countPlates, (c, t) => {
            c.scale(t, t);
            polygon(c, pts.map(([u,v]) => [u, v+10]), 0.07, 0.045, 2.5);
            polygon(c, pts, [0.15,0.25,0.35][i % 3], 0.9, 1.8);
            polygon(c, pts.map(([u,v]) => [u*0.93,v*0.93]), null, 0.13, 1.6);
            for (let k = 0; k < 3; k++) {
              const f = 0.75 - k * 0.06;
              const [a,b] = pts.slice(1,3);
              line(c, [a[0]*f,a[1]*f],[b[0]*f,b[1]*f],0.46,1);
            }
          });
        }
        continue;
      }

      const grains = count(sulfur ? 3 : 5);
      const radius = center ? 129 : range(72,128);
      for (let i = 0; i < grains; i++) {
        const s = radius * (i ? range(0.24,0.69) : 1);
        const angle = spin + i * 2.4;
        const ox = i ? cos(angle) * radius * 0.87 : 0;
        const oy = i ? sin(angle) * radius * 0.7 : 0;
        const thin = i > 1 && range(0,1) < 0.32;
        const a = twin ? 0.32 : 0;
        const base = sulfur ? [[1,0,0],[0,0.79,0],[-1,0,0],[0,-0.79,0]] :
          [[-0.65-a,-0.62,0],[0.65-a,-0.62,0],[0.65+a,0.62,0],[-0.65+a,0.62,0]];
        const top = sulfur ? [[0,0,thin ? 0.28 : 0.88],[0,0,-0.74]] :
          base.map(([u,v]) => [u+a, v+a*0.67, thin ? 0.38 : twin ? 1.12 : 1.56]);
        const faces = crystalMesh(base, top, sulfur ? tilt*0.56 : tilt, sulfur ? yaw*0.55 : yaw,
          i ? angle : spin, sulfur);
        function draw(c, t) {
          c.scale(s*t, s*t);
          for (const { vertices, light } of faces) {
            const tone = sulfur ? 0.46 + 0.52*light : twin ? (id === 'yugure' ? 0.21 : 0.31) + 0.54*light : 0.37 + 0.53*light;
            polygon(c, vertices, tone, tone * 0.46, 1.65 / s);
            const [u,v,w] = vertices;
            const mix = (a,b,k) => [a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])];
            for (const k of [0.08,0.14,0.22,0.59,0.62]) {
              line(c, mix(u,v,k), mix(vertices.at(-1),w,k), tone - 0.11, 0.95 / s);
            }
            if (light > 0.48) line(c, u, v, 0.99, 2.6 / s);
          }
        }
        const birth = delay + (i ? range(0.08, 0.39) : 0);
        add(x + ox, y + oy, birth, draw);
        if (twin && i === 0) {
          // Reflect in a real projected edge so that the two crystals remain in contact.
          const [u,v] = faces.at(-1).vertices;
          const axis = Math.atan2(v[1] - u[1], v[0] - u[0]);
          add(x, y, birth, (c, t) => {
            c.translate(u[0]*s*t,u[1]*s*t);
            c.rotate(axis*2);
            c.scale(1,-1);
            c.translate(-u[0]*s*t,-u[1]*s*t);
            draw(c,t);
          });
        }
      }
    }
  }

  // One greyscale channel is enough for both passes of the separable blur.
  function filterImage(image, filter) {
    if (filter !== 'cloudy' && filter !== 'dreamy') return image;
    const { width: w, height: h, data } = image;
    const bloom = filter === 'dreamy';
    const r = bloom ? 6 : 3, diameter = r*2 + 1;
    const a = new Uint8ClampedArray(w*h), b = new Uint8ClampedArray(w*h);
    for (let i = 0; i < a.length; i++) a[i] = bloom ? (data[i*4] - 178.5) / 0.3 : data[i*4];
    function pass(src, dst, size, lines, step, stride) {
      for (let i = 0; i < lines; i++) {
        const base = i * stride;
        let sum = src[base] * r;
        for (let j = 0; j <= r; j++) sum += src[base + Math.min(j,size-1)*step];
        for (let j = 0; j < size; j++) {
          dst[base + j*step] = sum / diameter;
          sum += src[base + Math.min(size-1,j+r+1)*step] - src[base + Math.max(0,j-r)*step];
        }
      }
    }
    pass(a,b,w,h,1,w);
    pass(b,a,h,w,w,1);
    for (let y = 0, i = 0; y < h; y++) {
      const dy = y*2/h - 1;
      for (let x = 0; x < w; x++, i++) {
        const dx = x*2/w - 1;
        const value = bloom ? Math.min(255, data[i*4] + 0.35*a[i]) * (1-0.125*(dx*dx+dy*dy)) : a[i]*0.7 + 38.25;
        data[i*4] = data[i*4+1] = data[i*4+2] = value;
      }
    }
    return image;
  }

  function draw(c, w, h, options = {}) {
    const name = Object.hasOwn(labels, options.formation) ? options.formation : 'spherulite';
    const grow = specimen(name, options.seed ?? 0x9e3779b1, Math.max(0.25, Math.min(2, options.density ?? 1)), options.id);
    const temp = surface(w, h);
    const scale = Math.max(w/W, h/H);
    temp.translate(w/2, h/2);
    temp.scale(scale, scale);
    grow(temp);
    const image = filterImage(temp.getImageData(0, 0, w, h), options.filter);
    temp.putImageData(image,0,0);
    c.drawImage(temp.canvas,0,0);
  }

  const swatches = mount.querySelectorAll('.core-swatch');
  const filters = document.createElement('fieldset');
  filters.className = 'crystal-filters';
  filters.innerHTML = '<legend>Print filter</legend>';
  mount.querySelector('.core-intro').after(filters);
  for (const [id, filter] of Object.entries(JP.filters)) {
    const label = document.createElement('label');
    label.className = 'crystal-filter';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'crystal-filter';
    input.value = id;
    input.addEventListener('change', () => { if (input.checked) JP.setFilter(id); });
    const span = document.createElement('span');
    span.textContent = filter.name;
    label.append(input,span);
    filters.append(label);
  }

  const background = surface(), slide = surface(), frame = surface(), snapshot = surface();
  background.canvas.className = 'crystal-bg';
  background.canvas.setAttribute('aria-hidden','true');
  mount.prepend(background.canvas);
  let grow, animation;
  function onFilter() {
    const filter = JP.state.filter;
    for (const input of filters.elements) input.checked = input.value === filter;
    mount.classList.toggle('crystal-drift', filter === 'dreamy');
    const image = filterImage(slide.getImageData(0,0,W,H),filter);
    snapshot.putImageData(image,0,0);
    const printed = JP.dither.quantize(image, JP.getPalette().colors);
    cancelAnimationFrame(animation);
    const bounds = mount.getBoundingClientRect();
    const animate = !JP.state.reducedMotion && bounds.top < innerHeight && bounds.bottom > 0;
    const start = performance.now();
    function step(now) {
      const t = (now - start)/1200;
      const rect = mount.getBoundingClientRect();
      if (t >= 1 || !animate || JP.state.reducedMotion || rect.top >= innerHeight || rect.bottom <= 0) {
        background.putImageData(printed,0,0);
        return;
      }
      frame.setTransform(1,0,0,1,W/2,H/2);
      grow(frame, 1 - (1-t)*(1-t));
      const ink = filterImage(frame.getImageData(0,0,W,H),filter);
      background.putImageData(JP.dither.quantize(ink,JP.getPalette().colors),0,0);
      animation = requestAnimationFrame(step);
    }
    step(start);
  }

  function onPalette() {
    const id = JP.state.palette;
    grow = specimen(JP.getPalette().formation, seedFor(id), 1, id);
    slide.setTransform(1,0,0,1,W/2,H/2);
    grow(slide);
    onFilter();
  }

  for (const button of swatches) {
    const preview = surface(240,150);
    preview.canvas.className = 'crystal-sample';
    preview.canvas.setAttribute('aria-hidden','true');
    button.prepend(preview.canvas);
  }
  let next = 0;
  function previews() {
    const button = swatches[next++];
    const id = button.dataset.palette, palette = JP.palettes[id];
    const preview = button.querySelector('canvas').getContext('2d');
    if (id === JP.state.palette) preview.drawImage(slide.canvas,0,0,240,150);
    else draw(preview,240,150,{ formation:palette.formation,seed:seedFor(id),id });
    preview.putImageData(JP.dither.quantize(preview.getImageData(0,0,240,150),palette.colors),0,0);
    if (next < swatches.length) requestAnimationFrame(previews);
  }

  function imprint(c, w, h, strength = 0.085) {
    const scale = Math.max(w / W, h / H);
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = strength;
    c.drawImage(slide.canvas,(w-W*scale)/2,(h-H*scale)/2,W*scale,H*scale);
    c.restore();
  }

  JP.crystal = { draw, imprint, filterImage, snapshot: () => snapshot.canvas, formations: Object.keys(labels) };
  JP.bus.addEventListener('palette', onPalette);
  JP.bus.addEventListener('filter', onFilter);
  onPalette();
  requestAnimationFrame(previews);
})();
