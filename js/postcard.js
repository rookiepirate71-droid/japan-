/* 「日本」 — The same two canvas faces power the card and the PNG downloads. */
(function () {
  'use strict';
  const JP = window.JP, mount = document.getElementById('mount-postcard');
  if (!JP || !mount) return;

  mount.innerHTML = `
    <div class="post-block">
      <header class="post-head">
        <div class="post-headline">
          <p class="post-kicker">The Tourist Line · <span lang="ja">絵はがき</span></p>
          <h2 class="post-h2">A postcard from <span class="post-place"></span></h2>
        </div>
        <button type="button" class="post-return">↑ Change view</button>
      </header>
      <div class="post-layout">
        <div class="post-print">
          <div class="post-stage">
            <button type="button" class="post-card" aria-describedby="post-description">
              <span class="post-flipper">
                <canvas class="post-front" width="1200" height="848" aria-hidden="true"></canvas>
                <canvas class="post-back" width="1200" height="848" aria-hidden="true"></canvas>
              </span>
            </button>
          </div>
          <div class="post-controls">
            <p class="post-caption" id="post-description"></p>
            <div class="post-buttons" role="group" aria-label="Card controls">
              <button type="button" class="post-flip">Turn over</button>
              <button type="button" class="post-redraw">Redraw</button>
              <button type="button" class="post-download">Download PNG</button>
            </div>
          </div>
        </div>
        <div class="post-write">
          <div>
            <p class="post-kicker">The written side · <span lang="ja">裏面</span></p>
            <p class="post-lede">Write a note to see it on the back of your card.</p>
          </div>
          <div class="post-write-fields">
            <div class="post-address">
              <label>To<input type="text" class="post-to" maxlength="32" autocomplete="off" placeholder="Someone"></label>
              <label>From<input type="text" class="post-from" maxlength="32" autocomplete="off" placeholder="Your name"></label>
            </div>
            <label class="post-letter">Your note <span class="post-count"></span>
              <textarea rows="4" maxlength="150" aria-describedby="post-warning"></textarea>
            </label>
          </div>
          <p id="post-warning" role="status"></p>
        </div>
      </div>
      <p class="post-status post-lede" role="status"></p>
      <section class="post-sheet" aria-labelledby="post-sheet-title">
        <div class="post-sheet-head">
          <p class="post-kicker" id="post-sheet-title">Manhole stamp sheet</p>
          <p class="post-lede">Collect a different cover at each stop. Every stamp appears on the back of your card.</p>
        </div>
        <ol class="post-slots" aria-label="Six prefecture stamps"></ol>
        <div class="post-sheet-foot">
          <p class="post-progress post-lede" aria-live="polite"></p>
          <button type="button" class="post-manhole">
            <canvas width="160" height="160" aria-hidden="true"></canvas>
            <span class="post-manhole-text"></span>
          </button>
        </div>
      </section>
    </div>`;

  const find = s => mount.querySelector(s);
  const card = find('.post-card'), flipBtn = find('.post-flip'), redrawBtn = find('.post-redraw'), download = find('.post-download');
  const front = find('.post-front').getContext('2d'), back = find('.post-back').getContext('2d');
  const note = find('textarea'), to = find('.post-to'), from = find('.post-from');
  const trigger = find('.post-manhole'), icon = trigger.querySelector('canvas').getContext('2d');
  const slotsEl = find('.post-slots'), sheetEl = find('.post-sheet'), progressEl = find('.post-progress'), statusEl = find('.post-status');
  const serif = 'Georgia, "Yu Mincho", serif', mono = 'Consolas, monospace';
  const { PI } = Math;
  let reversed = false, custom = false, dirty = true, visible = false;
  let seed = 1, shownPlace = null, pressedNow = null, slotKey = '';
  let place, month, season, photo, paper, tint, accent, ink;

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  // Small deterministic generator: the redraw seed drives print flecks, postmark hand and edition.
  function rng(s) {
    let a = (s * 2654435761) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function type(g,word,x,y,font,color = ink,align = 'left',limit = 1120) {
    g.fillStyle = color;
    g.font = font;
    g.textAlign = align;
    g.fillText(word,x,y,limit);
  }

  function line(g,x,y,x2,y2,weight = 2,color = ink) {
    g.strokeStyle = color;
    g.lineWidth = weight;
    g.beginPath();
    g.moveTo(x,y);
    g.lineTo(x2,y2);
    g.stroke();
  }

  function ring(g,r,weight,color) {
    g.strokeStyle = color;
    g.lineWidth = weight;
    g.beginPath();
    g.arc(0,0,r,0,PI*2);
    g.stroke();
  }

  // A different cut-out in the iron cover for each stop.
  const motifs = {
    tokyo: 'M0 -47 L7 -11 L15 -7 L15 0 L10 1 L22 26 L11 26 Q0 1 -11 26 L-22 26 L-10 1 L-15 0 L-15 -7 L-7 -11 Z M-5 3 L5 3 L0 -8 Z',
    kyoto: 'M0 -48 L4 -35 L28 -24 L15 -23 L15 -15 L34 -5 L17 -4 L17 3 L40 14 L21 14 L21 24 L-21 24 L-21 14 L-40 14 L-17 3 L-17 -4 L-34 -5 L-15 -15 L-15 -23 L-28 -24 L-4 -35 Z M-5 13 V24 H5 V13 Z',
    osaka: 'M-39 24 L-30 10 L-24 9 V-5 L-39 -6 L-10 -25 L-10 -32 L-16 -37 L-5 -36 L0 -31 L5 -36 L16 -37 L10 -32 L10 -25 L39 -6 L24 -5 V9 L30 10 L39 24 Z M-14 -4 H-6 V6 H-14 Z M6 -4 H14 V6 H6 Z',
    hokkaido: 'M0 -44 L9 -18 L36 -18 L14 -2 L22 24 L0 8 L-22 24 L-14 -2 L-36 -18 L-9 -18 Z M0 -21 L-7 -7 L0 1 L7 -7 Z',
    hiroshima: 'M-42 -34 Q0 -26 42 -34 L37 -24 L24 -23 L23 -10 L35 -10 L35 -4 L23 -4 L26 24 L16 24 L14 -4 L-14 -4 L-16 24 L-26 24 L-23 -4 L-35 -4 L-35 -10 L-23 -10 L-24 -23 L-37 -24 Z M-14 -22 V-10 H-3 V-22 Z M3 -22 V-10 H14 V-22 Z',
    okinawa: 'M-45 4 Q-27 -27 -11 -16 Q4 -55 23 -31 L13 -29 Q22 -7 43 -10 Q26 13 0 -7 Q-12 -17 -45 4 Z M-40 16 Q-20 -5 -2 5 T40 6 Q24 25 2 16 T-40 16 Z'
  };

  function manhole(g,stop,x,y,r,color) {
    g.save();
    g.translate(x,y);
    g.scale(r/86,r/86);
    ring(g,83,5,color);
    ring(g,65,3,color);
    g.fillStyle = color;
    for (let i=0; i<48; i++) {
      g.fillRect(-2,-78,4,i%4 ? 5 : 9);
      g.rotate(PI/24);
    }
    g.fill(new Path2D(motifs[stop.id]),'evenodd');
    type(g,stop.jp,0,49,'bold 21px '+serif,color,'center');
    g.restore();
  }

  // Paper flecks: deterministic per redraw seed, drawn in the palette's ink at low alpha.
  function flecks(g) {
    const r = rng(seed * 7919 + 31);
    g.save();
    g.fillStyle = ink;
    for (let i=0; i<200; i++) {
      g.globalAlpha = .05 + r() * .08;
      g.fillRect(r()*1200, r()*848, 1 + r()*2.2, 1 + r()*1.4);
    }
    g.strokeStyle = ink;
    g.lineWidth = 1;
    g.globalAlpha = .07;
    for (let i=0; i<12; i++) {
      const x = r()*1200, y = r()*848, a = r()*PI, L = 5 + r()*14;
      g.beginPath();
      g.moveTo(x,y);
      g.lineTo(x+Math.cos(a)*L, y+Math.sin(a)*L*.5);
      g.stroke();
    }
    g.restore();
  }

  function stock(g) {
    g.fillStyle = paper;
    g.fillRect(0,0,1200,848);
    JP.crystal.imprint(g,1200,848,.065);
    flecks(g);
    g.strokeStyle = accent;
    g.lineWidth = 1;
    g.strokeRect(19.5,19.5,1161,809);
  }

  function picture(g) {
    stock(g);
    g.imageSmoothingEnabled = false;
    g.drawImage(photo.image,48,42,1104,690);
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.strokeRect(47,41,1106,692);
    type(g,place.name,48,801,'52px '+serif,ink,'left',245);
    const x = 48+Math.min(245,g.measureText(place.name).width)+23;
    type(g,place.jp,x,798,'34px '+serif,accent,'left',108);
    line(g,x+Math.min(108,g.measureText(place.jp).width)+18,783,452,783,1,accent);
    type(g,'THE TOURIST LINE · '+pad2(seed),598,791,'21px '+mono,ink,'center',250);
    line(g,742,783,805,783,1,accent);
    type(g,month.toUpperCase()+'  /  '+season.name.toUpperCase(),1076,791,'22px '+mono,ink,'right',250);
    g.save();
    g.translate(1122,781);
    g.rotate(-.065);
    g.fillStyle = accent;
    g.fillRect(-28,-28,56,56);
    type(g,season.jp,0,14,'bold 38px '+serif,paper,'center');
    g.restore();
  }

  function postage(g) {
    g.save();
    g.translate(966,52);
    g.fillStyle = accent;
    g.fillRect(0,0,176,204);
    g.setLineDash([5,5]);
    g.strokeStyle = paper;
    g.lineWidth = 10;
    g.strokeRect(0,0,176,204);
    g.setLineDash([]);
    g.drawImage(photo.image,502,36,408,401,12,12,152,148);
    type(g,'日本',14,190,'bold 23px '+serif,paper);
    type(g,'85',158,191,'bold 30px '+serif,paper,'right');
    g.restore();

    const r = rng(seed * 131 + 7);
    g.save();
    g.translate(896,190);
    g.rotate(-.19 + (r()-.5)*.12);
    g.globalAlpha = .85;
    ring(g,84,4,ink);
    ring(g,76,1.5,ink);
    type(g,place.jp,0,-29,'bold 32px '+serif,ink,'center');
    line(g,-71,-19,71,-19);
    type(g,month.slice(0,3).toUpperCase()+' · '+(JP.state.month+1)+'月',0,10,'23px '+mono,ink,'center');
    line(g,-71,20,71,20);
    type(g,'JAPAN',0,53,'22px '+serif,ink,'center');
    g.lineWidth = 3;
    for (let i=-2;i<=2;i++) {
      const y = i*14, ph = (r()-.5)*10;
      g.beginPath();
      g.moveTo(91,y);
      g.bezierCurveTo(129,y-28+ph,174,y+28-ph,220,y);
      g.stroke();
    }
    g.restore();
  }

  // Break on spaces when possible. A long word or Japanese line still has to fit the paper.
  function lines(g,value,width = 621) {
    const rows = [];
    for (const paragraph of value.split('\n')) {
      let row = '';
      for (const token of paragraph.split(/(\s+)/)) {
        if (g.measureText(row+token).width > width) {
          if (row.trim()) rows.push(row.trimEnd());
          row = '';
        }
        if (token.trim() || row) for (const c of token) {
          if (g.measureText(row+c).width > width) {
            rows.push(row);
            row = '';
          }
          row += c;
        }
      }
      rows.push(row);
    }
    return rows;
  }

  function letter(g) {
    stock(g);
    type(g,'郵 便 は が き',62,108,'42px '+serif,ink,'left',250);
    type(g,'POST CARD',67,151,'22px '+mono,accent);
    type(g,place.name+'   ·   '+month,681,106,'italic 30px '+serif,ink,'right',330);
    line(g,733,58,733,789,2,accent);
    postage(g);
    let rows;
    for (let size = 40;size >= 22;size-=2) {
      g.font = 'italic '+size+'px '+serif;
      rows = lines(g,note.value);
      if (rows.length <= 8) break;
    }
    const fits = rows.length <= 8;
    note.setCustomValidity(fits ? '' : 'Use at most eight lines on the card.');
    find('#post-warning').textContent = note.validationMessage;
    find('.post-count').textContent = note.value.length+' / 150';
    for (let i=0; i<8; i++) {
      const y = 235+i*56;
      line(g,65,y+12,683,y+12,1.4,tint);
      if (rows[i]) type(g,rows[i],68,y,g.font);
    }
    for (const [label,field,y] of [['TO',to,350],['FROM',from,550]]) {
      type(g,label,791,y,'22px '+mono,accent);
      for (let size = 38; size >= 22; size -= 2) {
        g.font = 'italic '+size+'px '+serif;
        rows = lines(g,field.value.trim(),342);
        if (rows.length <= (size > 32 ? 2 : 3)) break;
      }
      const first = rows.length === 1 ? 67 : 43;
      rows.forEach((row,i) => type(g,row,790,y+first+i*40,g.font));
      line(g,790,y+first+(rows.length-1)*40+14,1132,y+first+(rows.length-1)*40+14,2,accent);
    }
    type(g,'THE TOURIST LINE  /  '+pad2(seed),790,767,'22px '+mono,ink);
    let x = 111;
    for (const id of JP.state.stamps) {
      const stop = JP.prefectures.find(p => id === 'manhole-'+p.id);
      if (!stop) continue;
      manhole(g,stop,x,741,46,accent);
      x += 104;
    }
  }

  // Greyscale manhole cover for the dither pass: 224 px backing, shown as a 112 px circle.
  function stampArt(g,stop) {
    g.fillStyle = '#fbfbfb';
    g.fillRect(0,0,224,224);
    g.strokeStyle = '#1b1b1b';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(112,112,104,0,PI*2);
    g.stroke();
    manhole(g,stop,112,112,88,'#1b1b1b');
  }

  /* ---------- stamp sheet ---------- */
  for (const stop of JP.prefectures) {
    const li = document.createElement('li');
    li.className = 'post-slot';
    li.dataset.id = stop.id;
    li.innerHTML = '<span class="post-slot-disc"></span><span class="post-slot-kanji" lang="ja" aria-hidden="true"></span>';
    li.querySelector('.post-slot-kanji').textContent = stop.jp;
    slotsEl.append(li);
  }

  function buildDisc(li,stop,found) {
    const disc = li.querySelector('.post-slot-disc');
    disc.textContent = '';
    li.classList.toggle('is-found',found);
    if (found) {
      disc.removeAttribute('role');
      disc.removeAttribute('aria-label');
      const c = document.createElement('canvas');
      c.width = 224; c.height = 224;
      c.setAttribute('role','img');
      c.setAttribute('aria-label',stop.jp+' '+stop.name+' manhole stamp, pressed');
      disc.append(c);
      JP.dither.renderScene(c.getContext('2d'), g => stampArt(g,stop), 224, 224);
    } else {
      disc.setAttribute('role','img');
      disc.setAttribute('aria-label',stop.jp+' '+stop.name+': stamp not pressed yet');
      const q = document.createElement('span');
      q.className = 'post-slot-q';
      q.setAttribute('aria-hidden','true');
      q.textContent = '?';
      disc.append(q);
    }
  }

  function syncSheet() {
    const stamps = JP.state.stamps;
    const bits = JP.prefectures.map(p => stamps.indexOf('manhole-'+p.id) !== -1 ? '1' : '0').join('');
    let count = 0;
    for (const b of bits) if (b === '1') count++;
    const all = count === JP.prefectures.length;
    const key = bits + '|' + JP.state.palette;
    if (key !== slotKey) {
      slotKey = key;
      for (const li of slotsEl.children) {
        const stop = JP.prefectures.find(p => p.id === li.dataset.id);
        const found = stamps.indexOf('manhole-'+stop.id) !== -1;
        const wasFound = li.classList.contains('is-found');
        buildDisc(li,stop,found);
        if (found && !wasFound && pressedNow === 'manhole-'+stop.id && !JP.state.reducedMotion) {
          li.classList.remove('is-pressed');
          void li.offsetWidth;
          li.classList.add('is-pressed');
        }
      }
    }
    pressedNow = null;
    sheetEl.classList.toggle('is-complete',all);
    progressEl.textContent = all
      ? 'All six stamps collected'
      : 'Stamps · '+count+' of '+JP.prefectures.length;
  }

  slotsEl.addEventListener('animationend', e => {
    const li = e.target.closest && e.target.closest('.post-slot');
    if (li) li.classList.remove('is-pressed');
  });

  function syncTrigger() {
    const saved = JP.state.stamps.indexOf('manhole-'+place.id) !== -1;
    trigger.setAttribute('aria-disabled',String(saved));
    trigger.querySelector('.post-manhole-text').innerHTML = saved
      ? 'Stamped in <span lang="ja">'+place.jp+'</span> '+place.name
      : 'Add the <span lang="ja">'+place.jp+'</span> '+place.name+' stamp';
    icon.clearRect(0,0,160,160);
    manhole(icon,place,80,80,73,ink);
  }

  // Only the fixed JP.prefectures table (jp / name from core.js) is interpolated here — no user input.
  function syncStatus() {
    const mine = JP.state.stamps.indexOf('manhole-'+place.id) !== -1;
    statusEl.innerHTML = mine
      ? 'Stamped with the <span lang="ja">'+place.jp+'</span> '+place.name+' manhole'
      : 'Add the <span lang="ja">'+place.jp+'</span> '+place.name+' cover to your card below.';
  }

  /* ---------- the card ---------- */
  function face(isBack) {
    reversed = isBack;
    card.classList.toggle('is-back',isBack);
    card.setAttribute('aria-label',isBack ? 'Turn to the picture' : 'Turn to the written side');
    flipBtn.setAttribute('aria-label',isBack ? 'Turn over to the picture side' : 'Turn over to the written side');
    download.setAttribute('aria-label',isBack ? 'Download the written side as a PNG' : 'Download the picture side as a PNG');
    download.disabled = isBack && !note.validity.valid;
    find('#post-description').textContent = (isBack ? 'Note' : 'Picture')+' / '+month+' · '+place.jp+' '+place.name+' · Print '+pad2(seed);
  }

  function readState() {
    const state = JP.state;
    place = JP.prefectures.find(p => p.id === state.prefecture) || JP.prefectures[0];
    month = JP.months[state.month];
    season = JP.seasons[state.season];
    [paper,tint,accent,ink] = JP.getPalette().colors;
  }

  function draw() {
    if (!dirty) return;
    dirty = false;
    readState();
    if (place.id !== shownPlace) { shownPlace = place.id; seed = 1; }
    photo = JP.scenes.year();
    if (!custom) note.value = month+' in '+place.name+'.\n'+photo.caption+'\nWish you were here.';
    find('.post-place').textContent = place.name;
    picture(front);
    letter(back);
    face(reversed);
    syncTrigger();
    syncSheet();
    syncStatus();
  }

  function change() {
    find('.post-place').textContent = JP.prefectures.find(p => p.id === JP.state.prefecture).name;
    dirty = true;
    if (visible) draw();
  }

  function flip() { draw(); face(!reversed); }

  // First paint of the non-scene parts: the sheet never waits for the card to be on screen.
  readState();
  shownPlace = place.id;
  syncTrigger();
  syncSheet();
  syncStatus();

  card.addEventListener('click',flip);
  flipBtn.addEventListener('click',flip);
  redrawBtn.addEventListener('click',() => {
    seed = seed >= 99 ? 1 : seed + 1;
    dirty = true;
    draw();
  });
  for (const field of [note,to,from]) {
    field.addEventListener('focus',() => { draw(); face(true); });
    field.addEventListener('input',() => {
      if (field === note) custom = true;
      letter(back);
      face(true);
    });
  }
  trigger.addEventListener('click',() => {
    draw();
    JP.addStamp('manhole-'+place.id);
    face(true);
  });
  find('.post-return').addEventListener('click',() => {
    const section = document.getElementById('mount-seasons');
    section.scrollIntoView({block:'center',behavior:JP.state.reducedMotion?'instant':'smooth'});
    section.querySelector('input').focus({preventScroll:true});
  });

  download.addEventListener('click',() => {
    draw();
    if (reversed && !note.reportValidity()) return;
    const canvas = reversed ? back.canvas : front.canvas;
    const link = document.createElement('a');
    link.download = ['japan-postcard',place.id,month.toLowerCase(),JP.state.palette,reversed?'back':'front'].join('-')+'.png';
    function save(url) {
      link.href = url;
      document.body.append(link);
      link.click();
      link.remove();
    }
    if (!canvas.toBlob) return save(canvas.toDataURL('image/png'));
    canvas.toBlob(blob => {
      if (!blob) return save(canvas.toDataURL('image/png'));
      const url = URL.createObjectURL(blob);
      save(url);
      setTimeout(() => URL.revokeObjectURL(url),3000);
    },'image/png');
  });

  JP.bus.addEventListener('stamp', e => { pressedNow = e.detail.id; change(); });
  for (const event of ['prefecture','palette','filter','season']) JP.bus.addEventListener(event,change);
  JP.bus.addEventListener('picture',() => { reversed = false; dirty = true; draw(); });
  if (window.IntersectionObserver) {
    change();
    new IntersectionObserver(entries => {
      visible = entries[entries.length-1].isIntersecting;
      if (visible) draw();
    }).observe(mount);
  } else {
    visible = true;
    draw();
  }
})();
