/* 「日本」 — Turn the year. One moving landscape is also the negative for the postcard. */
(function () {
  'use strict';
  const JP = window.JP, mount = document.getElementById('mount-seasons');
  if (!JP || !mount) return;
  const W = 960, H = 600, shoreY = 398;
  const { PI, sin, cos, sqrt, abs, floor, min, max } = Math;
  const TAU = PI * 2;
  const clamp = x => min(1,max(0,x));
  const wrap = (x,n) => ((x%n)+n)%n;
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = x => x*x*(3-2*x);
  const tones = Array.from({length:256}, (_,i) => 'rgb('+i+','+i+','+i+')');
  const gray = x => tones[min(255,max(0,Math.round(x)))];
  const destination = () => JP.prefectures.find(p => p.id === JP.state.prefecture);
  const months = JP.months;
  let month = JP.state.month, target = month, time = 4.65, playing = false, gust = 0;
  let inView = false, timer = 0, lastFrame = 0, internal = false;
  let scenery, printed, lastScene, lastMonth;

  function random(seed) {
    return (a = 0, b = 1) => {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return mix(a,b,seed/4294967296);
    };
  }

  function layer(w = W,h = H) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d',{willReadFrequently:true});
  }

  function rect(g,x,y,w,h,tone) {
    g.fillStyle = gray(tone);
    g.fillRect(x,y,w,h);
  }

  function path(g,pts,tone,width = 0) {
    g.beginPath();
    for (const [x,y] of pts) g.lineTo(x,y);
    if (width) {
      g.lineWidth = width;
      g.strokeStyle = gray(tone);
      g.stroke();
    } else {
      g.closePath();
      g.fillStyle = gray(tone);
      g.fill();
    }
  }

  function ellipse(g,x,y,rx,ry,tone,angle = 0) {
    g.beginPath();
    g.ellipse(x,y,rx,ry,angle,0,TAU);
    g.fillStyle = gray(tone);
    g.fill();
  }

  function atmospheric(g,x,y,r,alpha) {
    const halo = g.createRadialGradient(x,y,0,x,y,r);
    halo.addColorStop(0,'rgba(255,255,255,'+alpha+')');
    halo.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle = halo;
    g.fillRect(x-r,y-r,r*2,r*2);
  }

  // Interpolating each property separately keeps winter snow out of the flowering season.
  function climate(m,id) {
    const k = floor(m), u = smooth(m-k);
    const sample = values => mix(values[wrap(k,12)],values[wrap(k+1,12)],u);
    const north = id === 'hokkaido', islands = id === 'okinawa';
    const snow = islands ? 0 : north ? sample([1,1,.72,.22,0,0,0,0,0,.09,.66,.97]) :
      sample([.96,.52,.04,0,0,0,0,0,0,0,0,.69]);
    const rain = islands ? sample([0,.1,0,0,.7,1,0,0,.48,0,0,.15]) :
      sample([0,0,.13,0,0,1,.06,0,.67,.06,0,0]);
    const petals = islands ? 0 : north ? sample([0,0,0,.28,1,.12,0,0,0,0,0,0]) :
      sample([0,0,.43,1,.10,0,0,0,0,0,0,0]);
    const leaves = islands ? 1 : sample([0,0,.02,.12,.82,1,1,1,.98,.91,.50,.03]);
    const fall = islands ? 0 : sample([0,0,0,0,0,0,0,0,.14,.68,1,.16]);
    const night = sample([.05,.16,.04,0,.04,.28,.06,.91,.20,.12,.28,.77]);
    const warmth = (1-cos((m+0.1)*TAU/12))/2;
    const sunX = 435+73*warmth+270*night**3;
    return {snow,rain,petals,leaves,fall,night,warmth,sunX,wind:1+rain*.9+fall*.6+gust*4};
  }

  function observation(m,id) {
    if (id === 'okinawa') return [
      'The winter sun makes a silver path between the islands.',
      'A ferry slips past the palms on a quiet sea.',
      'A line of birds follows the boat out of the bay.',
      'The water is so clear that even the palms seem to float.',
      'The first showers break the reflections in the harbour.',
      'Rain blurs the far shore. Each drop draws a ring in the bay.',
      'The palms bend in the sea breeze as the ferry heads home.',
      'A firework opens twice, once above the island and once below.',
      'The boat keeps its course through a passing shower.',
      'The wind moves through the palm leaves one by one.',
      'The last light slides down the hill to the water.',
      'The ferry lights come on before the moon clears the palms.'
    ][m];
    const ferry = id === 'hiroshima';
    const north = id === 'hokkaido';
    return [
      'Snow gathers on the branches. The water keeps moving.',
      'Bare twigs catch the light along their upper edges.',
      north ? 'The last snow sits in the shade of the hills.' : 'The first buds show against the bare wood.',
      north ? 'Patches of snow linger above the first pink buds.' : 'A gust lifts the blossom. A few petals make it across the water.',
      north ? 'The blossom comes late here. Petals drift over the lake.' : 'New leaves close over the view, one branch at a time.',
      'Rain softens the far shore. Each drop draws a ring in the water.',
      'A summer breeze turns the leaves and shows their pale undersides.',
      'A firework opens twice, once in the sky and once in the water.',
      'A passing shower breaks the reflection into short bright lines.',
      'The first leaves turn at the tips of the branches.',
      north ? 'Snow catches in the last leaves along the shore.' : 'One last gust carries the autumn leaves out over the water.',
      ferry ? 'The ferry lights draw a line across the dark water.' : 'Through the bare branches, every window on the train shines.'
    ][m];
  }

  function clouds() {
    const g = layer(W,305), rnd = random(221);
    for (let j = 0; j < 15; j++) {
      const x = rnd(-55,860), y = rnd(28,243), span = rnd(142,435), tall = rnd(10,43);
      const top = [], base = [];
      for (let i = 0; i <= 128; i++) {
        const k = i/128;
        const puff = (0.74 + 0.21*sin(17*k+j) + 0.10*sin(38*k) + 0.055*cos(76*k+j) + rnd(-0.03,0.03))*sin(k*PI);
        top.push([x+k*span,y-puff*tall]);
        base.unshift([x+k*span,y+puff*tall*0.26]);
      }
      const alpha = rnd(0.22,0.68);
      const wisps = Array.from({length:6},()=>[x+rnd(0,span*.5),y+rnd(1,9),rnd(12,span*.64)]);
      for (const offset of [0,x<0 ? W : -W]) {
        g.save();
        g.translate(offset,0);
        g.globalAlpha = alpha;
        path(g,top.concat(base),247);
        path(g,top,255,1.5);
        g.globalAlpha = .30;
        for (const [u,v,w] of wisps) rect(g,u,v,w,1,245);
        g.restore();
      }
    }
    return g.canvas;
  }

  const vapour = clouds();
  function sky(g, weather, tick) {
    const {night,rain,warmth} = weather;
    const gradient = g.createLinearGradient(0,0,0,shoreY);
    gradient.addColorStop(0,gray(146-night*139-rain*59));
    gradient.addColorStop(0.67,gray(246-night*159-rain*79));
    gradient.addColorStop(1,gray(254-night*124-rain*51));
    g.fillStyle = gradient;
    g.fillRect(0,0,W,shoreY);
    const x = weather.sunX, y = 144 - 72*warmth;
    g.save();
    g.globalAlpha = clamp(1-rain*1.36);
    atmospheric(g,x,y,140-35*night,0.6);
    ellipse(g,x,y,42-21*night,42-21*night,255);
    g.restore();
    const rnd = random(163);
    g.globalAlpha = night;
    for (let i=0;i<115;i++) {
      const r = rnd(0.35,1.5);
      ellipse(g,rnd(0,W),rnd(0,252),r,r,194+61*sin(i+tick*2));
    }
    g.globalAlpha = 0.78-night*0.74;
    const drift = wrap(tick*6,W);
    g.drawImage(vapour,drift,0);
    g.drawImage(vapour,drift-W,0);
    g.globalAlpha = 1;
  }

  // A ridgeline with successively smaller displacements gives the far shore its depth.
  function ridge(g,rnd,row,base,shade,amplitude,snow) {
    const heights = [rnd(0.2,0.76),rnd(0.2,0.76)];
    for (let i = 0; i < 9; i++) {
      for (let j = heights.length-1; j > 0; j--) {
        heights.splice(j,0,(heights[j-1]+heights[j])*0.5 + rnd(-0.52,0.52)*Math.pow(.61,i));
      }
    }
    const points = heights.map((v,i) => [W*i/512,base-amplitude*v]);
    path(g,points.concat([[W,shoreY],[0,shoreY]]),shade);
    for (let i = 1; i < points.length-1; i++) {
      const [x,y] = points[i];
      const length = rnd(6,36);
      path(g,[[x,y],[x+2,y+2],[x+length*.71,y+length]],shade+rnd(-15,13));
      if (snow && row === 0 && y < base-0.62*amplitude) {
        path(g,[[x,y],[x+3,y+1],[x+length*.36,y+length*.53]],224);
      }
      if (row === 2) path(g,[[x-2,y+3],[x,y-rnd(1,11)],[x+2,y+2]],shade-rnd(0,19));
    }
  }

  function cedar(g,x,y,h,rnd,snow) {
    rect(g,x-h*0.013,y-h,h*0.026,h,39);
    for (let i=1; i<=16; i++) {
      const k = i/17, span = (0.05+k*0.29)*h*rnd(0.68,1);
      const ty = y-h + k*h*0.83;
      for (const side of [-1,1]) {
        const edge = [];
        for (let j=0; j<11; j++) edge.push([x+j/10*side*span,ty+(j/10)*span*0.46+rnd(-.045,.02)*h]);
        path(g,edge.concat([[x,ty+0.1*h]]),rnd(30,75));
        const cap = rnd(1,2.9);
        if (snow) path(g,edge,239,cap);
      }
    }
  }

  function palm(g,x,y,h,bend,tick,wind=1) {
    g.save();
    g.translate(x,y);
    g.scale(h/180,h/180);
    const front = h>100;
    const left = [], right = [], rim = [];
    for (let i=0;i<=36;i++) {
      const t = i/36, u = bend*(1-(1-t)**1.65)+6*sin(t*5+1)*(1-t);
      const w = 3.5+4.7*(1-t)**2+.48*sin(i*.97), v = -176*t;
      left.push([u-w,v]); right.push([u+w,v]); rim.push([u+w*.45,v]);
    }
    path(g,left.concat(right.slice().reverse()),35);
    if (front) {
      path(g,right.concat(rim.reverse()),89);
      for (let i=0;i<36;i++) {
        path(g,[left[i],right[i+1]],i%3 ? 9 : 73,.85);
        if (i%2) path(g,[[left[i][0]+2,left[i][1]-1],right[i+1]],121,.48);
      }
    }
    // Fronds arch out of the same crown. Their leaflets trail the central rib.
    for (let i=0;i<11;i++) {
      const dir = i%2 ? -1 : 1;
      const reach = dir*(33+64*abs(sin(i*2.8+1)));
      const rise = 36*sin(i*1.46)-21;
      const bow = 14+25*abs(cos(i*1.8));
      const wave = (sin(tick*1.33+i)*3.2+sin(tick*.63)*2.4)*wind;
      const spine = [];
      const n = front ? 32 : 10;
      for (let j=0;j<=n;j++) {
        const t = j/n, u = bend + t*reach + t*t*wave;
        const v = -174-rise*t-bow*sin(PI*t)+t*t*(16+wave*.49);
        spine.push([u,v]);
        if (j<3 || j===n) continue;
        const length = (8+13*sin(PI*t))*(.78+.23*cos(i+j*14.9))*(1-t**4);
        const curl = dir*length*(.15+.46*t)+wave*.52;
        path(g,[[u-dir*1.4,v],[u+dir*(front?1.4:3),v],[u+curl,v+length]],16+i*4);
        if (front && j%4) path(g,[[u,v+1],[u+dir*1.4,v],[u+dir*length*.44,v-length*.41]],62+i*5);
      }
      path(g,spine,21,front ? 1.4 : 2.7);
      if (front) path(g,spine.slice(0,n*.72),96,.52);
    }
    ellipse(g,bend,-173,6,4,22);
    g.restore();
  }

  function temple(g,x,base,castle,snow) {
    const count = 5;
    if (castle) {
      path(g,[[x-146,base],[x-110,base-71],[x+110,base-71],[x+146,base]],58);
      const rnd = random(394);
      for (let j = 0; j < 7; j++) {
        const width = 105+j*5;
        for (let k = -width; k < width-4; k+=14) rect(g,x+k,base-69+j*10,12,8,rnd(70,141));
      }
      base -= 70;
    }
    for (let i = 0; i < count; i++) {
      const half = castle ? 127 - i*17 : 102 - i*9;
      const y = base-i*(castle ? 39 : 43);
      const rise = i === count-1 ? 48 : 30;
      rect(g,x-half*.70,y-41,half*1.4,43,castle ? 230 : 122);
      rect(g,x+half*.31,y-41,half*.39,43,castle ? 161 : 62);
      for (let j = -6; j <= 6; j++) {
        const px = x+j*half*.105;
        rect(g,px-2,y-32,5,34,30);
        if (!(j%2)) rect(g,px-5,y-23,10,14,21);
      }
      rect(g,x-half*.80,y-8,half*1.6,4,30);
      rect(g,x-half*.74,y-2,half*1.48,2,202);
      const eave = [];
      for (let k = -64; k <= 64; k++) {
        const u = k/64;
        eave.push([x+u*half,y-23-13*Math.pow(abs(u),5)]);
      }
      const top = [x,y-rise-35];
      path(g,[top].concat(eave),26);
      for (let j=0; j<eave.length; j+=3) {
        const [u,v] = eave[j];
        path(g,[[x+(u-x)*0.34,top[1]+rise*.39],[u,v]],66,1.2);
        rect(g,u-1,v,2,2,159);
      }
      path(g,eave,12,5);
      path(g,eave,snow ? 250 : 148,snow ? 4.3 : 1.5);
      if (castle && (i === 0 || i === 2 || i === 4)) {
        const cx = x-half*0.13;
        path(g,[[cx-half*0.36,y-22],[cx,y-57],[cx+half*.36,y-22]],226);
        path(g,[[cx-half*.40,y-21],[cx,y-59],[cx+half*.40,y-21]],34,4);
        for (let j = -3; j<=3; j++) rect(g,cx+j*5-1,y-45+abs(j)*4,2,19-abs(j)*4,48);
      }
    }
    const tip = base-4*(castle ? 39 : 43)-81;
    rect(g,x-2,tip-(castle?38:54),4,castle?44:60,34);
    if (!castle) {
      for (let i=0;i<9;i++) ellipse(g,x,tip-5-i*4,9-i*.46,1.8,39);
      ellipse(g,x,tip-48,4,5,47);
    } else {
      rect(g,x-26,tip,52,4,22);
      path(g,[[x+2,tip-36],[x+24,tip-27],[x+2,tip-20]],45);
    }
  }

  function tower(g,x,y) {
    const span = k => 56*(1-k)**2.12 + 7;
    for (let i = 0; i < 22; i++) {
      const a = span(i/22), b = span((i+1)/22), h = y-i*10;
      for (const dir of [-1,1]) {
        const u = x+a*dir,v = x+b*dir;
        path(g,[[u,h],[v,h-10]],28,4.4);
        path(g,[[u,h],[x-b*dir,h-10]],62,1.55);
      }
      rect(g,x-a,h,a*2,2,37);
    }
    for (const [offset,w] of [[92,65],[188,35],[218,22]]) {
      rect(g,x-w/2,y-offset,w,13,25);
      rect(g,x-w/2+2,y-offset+2,w-4,4,210);
      for (let j = 0; j<w; j+=6) rect(g,x-w/2+j,y-offset,1,12,82);
    }
    path(g,[[x-7,y-218],[x,y-303],[x+7,y-218]],40);
    for (let i = 0; i<6; i++) rect(g,x-4,y-222-i*9,8,3,206);
    ellipse(g,x,y-302,3,3,238);
  }

  function village(g,rnd,id,lights,snow) {
    const city = id === 'tokyo' || id === 'osaka';
    for (let row = 0; row < 3; row++) {
      let x = -12;
      while (x < W) {
        const w = rnd(22,60) + row*7;
        const h = city ? rnd(38,152-row*31) : rnd(20,53);
        const y = 359+row*14 - h;
        const wall = rnd(70,175) - row*8;
        rect(g,x,y,w,h,wall);
        rect(g,x+w*.68,y,w*.32,h,wall-34);
        if (!city) {
          path(g,[[x-5,y+4],[x+w*.18,y-12],[x+w*.91,y-12],[x+w+6,y+4]],28);
          path(g,[[x-5,y+4],[x+w*.18,y-12],[x+w*.91,y-12],[x+w+6,y+4]],snow ? 245 : 85,snow ? 4 : 1.8);
        } else {
          rect(g,x+w*.32,y-5,w*.4,5,wall-8);
          rect(g,x+w*.46,y-15,1,13,60);
          rect(g,x-1,y,w+2,3,snow ? 232 : 46);
        }
        for (let k=6; k<w-5; k+=9) {
          for (let j=9; j<h-4; j+=13) {
            const lit = rnd() < 0.36;
            rect(g,x+k,y+j,5,7,lit ? 191 : 42);
            if (lit && row === 2 && y+j<349 && (id==='tokyo' || abs(x+k-651)>127)) {
              lights.push([x+k,y+j]);
            }
          }
        }
        x += w + rnd(-6,12);
      }
    }
  }

  function landscape(id,snow,station = false) {
    const g = layer(W,shoreY), rnd = random(1089+JP.prefectures.find(p => p.id === id).seed), lamps = [];
    const sea = id === 'okinawa' || id === 'hiroshima';
    if (id === 'okinawa') {
      rect(g,0,318,W,80,174);
      for (let i=0;i<230;i++) {
        const x = rnd(0,W), y = rnd(318,397);
        rect(g,x,y,rnd(2,35),rnd(.5,1.6),rnd(90,246));
      }
      for (let island=0; island<4; island++) {
        const x = [631,203,888,380][island], y = 345+island*16;
        const w = [294,233,117,132][island], h = [116,73,87,41][island];
        const coast = [];
        for (let i = -100; i <= 100; i++) {
          const u = i/100;
          coast.push([x+w*u, y-h*(1-u*u)*(0.94+0.13*sin(u*7)+0.05*sin(u*25)+rnd(-.04,.04))]);
        }
        path(g,coast,131-island*25);
        for (let i=0; i<9; i++) {
          const u = rnd(0.3,0.68), [px,py] = coast[floor(200*u)];
          palm(g,px,py+4,rnd(18,55),rnd(-40,40),i);
        }
      }
    } else {
      for (let i=0; i<3; i++) ridge(g,rnd,i,286+i*44,177-i*40,(id==='hokkaido'?159:114)-i*16,snow);
      if (!sea && id !== 'hokkaido') village(g,rnd,id,lamps,snow);
      if (id === 'tokyo') tower(g,667,363);
      if (id === 'kyoto' || id === 'osaka') temple(g,651,358,id === 'osaka',snow);
      if (id === 'hokkaido') {
        for (let i=0;i<88;i++) cedar(g,rnd(0,W),360,rnd(29,92),rnd,snow);
        for (let i=0;i<5;i++) {
          const x = 177+i*159+rnd(-16,9), y = 300+rnd(-12,19);
          const w = rnd(78,114), peak = x+w*.25, roof = y-rnd(25,43);
          const wall = rnd(116,184);
          rect(g,x,y,w,364-y,wall);
          rect(g,x+w*.5,y,w*.5,364-y,wall-46);
          for (let j=y+2;j<363;j+=6) rect(g,x,j,w,1,wall-67);
          rect(g,x+w*.72,roof-12,10,y-roof+12,47);
          rect(g,x+w*.72-2,roof-15,14,4,snow ? 247 : 26);
          path(g,[[x,y],[peak,roof],[x+w*.51,y]],wall);
          const cap = [[peak,roof],[x+w*.82,roof],[x+w+7,y+4],[x+w*.5,y+4]];
          path(g,cap,snow ? 229 : 50);
          path(g,[[x-6,y+4],[peak,roof],[x+w*.5,y+4],[x+w+7,y+4]],26,4);
          if (snow) path(g,[[x-7,y+2],[peak,roof-3],[x+w*.5,y],[x+w+7,y]],252,5);
          ellipse(g,peak,y-7,5,5,51);
          for (let k=0;k<4;k++) {
            const u = x+6+k*w*.23;
            rect(g,u,y+10,12,19,30);
            rect(g,u+1,y+11,10,15,k%2 ? 117 : 69);
            rect(g,u+6,y+11,1,16,15);
            rect(g,u-1,y+28,14,2,snow ? 239 : 37);
            lamps.push([u+1,y+12]);
          }
        }
      }
      for (let i = 0; i < 48; i++) {
        const x = rnd(0,W);
        if (abs(x-660) > 108 || sea) cedar(g,x,sea?387:379,rnd(22,sea?60:97),rnd,snow);
      }
    }
    if (sea && id === 'hiroshima') {
      rect(g,0,377,W,21,157);
      // The two braces behind each main post identify the tidal gate at Miyajima.
      for (const s of [-1,1]) {
        const x = 628+s*97;
        for (const k of [-1,1]) path(g,[[x+k*38,398],[x+k*33,311]],55,12);
        path(g,[[x-44,318],[x+44,318]],44,10);
        path(g,[[x-14,398],[x+14,398],[x+10-s*9,179],[x-10-s*9,179]],24);
        path(g,[[x-9,388],[x-6-s*9,182]],109,4);
      }
      rect(g,484,231,288,16,33);
      rect(g,611,178,34,55,41);
      rect(g,615,184,26,44,164);
      rect(g,619,187,18,37,31);
      const roof = [];
      for (let i=-80; i<=80; i++) roof.push([628+2.35*i,178-16*(i/80)**4]);
      path(g,roof,48,27);
      path(g,roof.map(([x,y])=>[x,y-7]),17,19);
      path(g,roof.map(([x,y])=>[x,y-16]),snow ? 247 : 115,3);
    }
    if (station) {
      if (sea) {
        rect(g,0,376,W,22,156);
        for (let i=0;i<240;i++) rect(g,rnd(0,W),rnd(377,397),rnd(3,32),1.6,rnd(71,244));
      } else if (snow) rect(g,0,369,W,29,235);
    } else if (!sea) {
      // Stone piers interrupt both the arches and their reflections at the waterline.
      rect(g,0,370,W,28,60);
      for (let x=-46;x<W+142;x+=142) {
        const a = [], rim = [];
        for (let j=-42;j<=42;j++) {
          const u = j/42, y = 20*(1-sqrt(1-u*u));
          a.push([x+u*60,381+y]);
          rim.push([x+u*64,378+y]);
        }
        path(g,rim,snow ? 208 : 142,2.6);
        path(g,a,154);
        path(g,a,20,3.5);
        for (let j=1;j<84;j+=4) path(g,[a[j],rim[j]],40,1);
        rect(g,x+63,379,16,19,42);
        rect(g,x+65,382,4,17,130);
        rect(g,x+59,388,24,4,25);
        rect(g,x+59,388,24,1,176);
        rect(g,x+57,395,28,3,16);
        for (let j=0;j<8;j++) rect(g,x+j*18,374,2,2,160);
      }
      rect(g,0,369,W,4,snow?253:120);
      rect(g,0,366,W,3,22);
      for (let x=0;x<W;x+=11) rect(g,x,356,1,12,28);
      rect(g,0,355,W,1.6,43);
    }
    return {canvas:g.canvas,lamps};
  }

  // The passing landmarks on the train use the same drawings as the calendar.
  const views = new Map();
  JP.scenes.skyline = function (id) {
    if (!views.has(id)) {
      const {canvas} = landscape(id,id==='hokkaido',true);
      const g = canvas.getContext('2d');
      const fade = g.createLinearGradient(0,0,W,0);
      fade.addColorStop(0,'transparent');
      fade.addColorStop(.32,'black');
      fade.addColorStop(.86,'black');
      fade.addColorStop(1,'transparent');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = fade;
      g.fillRect(0,0,W,shoreY);
      views.set(id,canvas);
    }
    return views.get(id);
  };

  function transport(g,tick,weather,sea) {
    const light = 150+104*max(weather.night,weather.rain);
    if (sea) {
      const x = wrap(tick*31+208,W+260)-130;
      g.save();
      g.translate(x,shoreY-1+sin(tick*2)*1.5);
      g.rotate(0.014*sin(tick*1.5));
      path(g,[[-77,-13],[84,-13],[67,2],[-63,2]],22);
      rect(g,-59,-33,111,20,241);
      rect(g,-38,-44,61,11,199);
      rect(g,-67,-35,122,4,44);
      rect(g,-24,-54,13,12,61);
      rect(g,10,-66,2,24,35);
      path(g,[[12,-65],[31,-61],[12,-57]],57);
      for (let k=0;k<12;k++) rect(g,k*9-56,-28,6,8,k%3 ? 42 : light);
      rect(g,-76,-10,151,2,232);
      g.restore();
      return;
    }

    const x = wrap(tick*108+242, W+728)-122;
    g.save();
    g.translate(x,366);
    for (let car=0;car<4;car++) {
      const left = -car*137-134;
      rect(g,left-4,-9,137,7,24);
      rect(g,left+7,-46,119,6,84);
      rect(g,left+23,-50,29,5,45);
      rect(g,left,-42,134,36,21);
      rect(g,left+2,-40,130,32,214);
      rect(g,left+1,-18,132,6,39);
      for (let i=0; i<10; i++) {
        const u = left+5+i*12.5, door = i===1||i===8;
        if (door) rect(g,u-1,-38,12,29,63);
        rect(g,u,-34,10,13,23);
        rect(g,u+1,-33,8,11,light);
        if ((i+car)%3 === 1) {
          ellipse(g,u+4,-27,2.35,2.8,55);
          rect(g,u+1,-25,6,4,55);
        }
      }
      for (const k of [15,23,110,118]) ellipse(g,left+k,-5,4.5,4.5,17);
      if (car%2) path(g,[[left+64,-46],[left+81,-58],[left+62,-69],[left+47,-58],[left+64,-46]],27,1.85);
    }
    rect(g,-2,-35,3,8,244);
    atmospheric(g,0,-30,17,0.66);
    g.restore();
    for (let x=78; x<W+213; x+=219) {
      rect(g,x,274,4,101,46);
      rect(g,x-12,277,29,4,25);
      rect(g,x-6,270,3,9,70);
      g.strokeStyle = gray(63);
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(x-219,278);
      g.quadraticCurveTo(x-110,312,x,278);
      g.stroke();
      rect(g,x-219,296,219,1,28);
    }
  }

  const reflection = layer(W,shoreY);
  function water(g,tick,weather) {
    reflection.drawImage(g.canvas,0,0,W,shoreY,0,0,W,shoreY);
    const strength = 1+weather.rain*2+gust*2;
    const grad = g.createLinearGradient(0,shoreY,0,H);
    grad.addColorStop(0,gray(167-weather.night*114));
    grad.addColorStop(1,gray(111-weather.night*95));
    g.fillStyle = grad;
    g.fillRect(0,shoreY,W,H-shoreY);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 0.65;
    for (let d=0;d<H-shoreY;d+=2) {
      const wave = sin(0.42*d+tick*2.1)+0.62*sin(0.93*d-tick*1.8)+0.4*sin(d*4+tick*3);
      const dx = wave*(1+d*0.058)*strength;
      const y = max(0,min(shoreY-1,floor(shoreY-1-d*(1.05+0.0041*d)+wave*d*0.044)));
      g.drawImage(reflection.canvas,0,y,W,1,dx,shoreY+d,W,2);
    }
    g.imageSmoothingEnabled = true;
    const rnd = random(982);
    g.globalAlpha = 0.50-weather.rain*.24;
    for (let i=0;i<680;i++) {
      const d = rnd(0,H-shoreY);
      const x = rnd(-26,W)+sin(i*1.32+tick*(1+d/250))*8;
      const w = (1+d/58)*rnd(2,12)*(1+0.38*sin(tick*2+i));
      rect(g,x,shoreY+d,w,0.6+d*0.006,rnd()>0.53?236:40);
    }
    // Broken highlights follow the light source as its height changes through the year.
    for (let i=0;i<180;i++) {
      const d = rnd(41,204), span = (d/4+7)*rnd(-1,1);
      const glint = sin(tick*2.2+i*1.8);
      const x = weather.sunX+span+rnd(-9,9)+glint*9;
      g.globalAlpha = (.42+.35*glint)*(1-weather.rain);
      rect(g,x,shoreY+d,rnd(1,d*.125),rnd(.76,2.3),255);
    }
    g.globalAlpha = 1;
  }

  function fireworks(g,tick,amount) {
    if (amount < 0.02) return;
    const rnd = random(331);
    for (const [x,y,r,offset] of [[507,135,116,-.47],[839,172,79,1.3],[601,61,56,2.1]]) {
      const t = wrap(tick + offset,3.6);
      if (t<1.6) {
        g.globalAlpha = amount*(1-t/1.6);
        atmospheric(g,x,y,r,0.34);
      }
      for (let i=0;i<92;i++) {
        const a = TAU*i/92, l = r*rnd(0.46,1.13);
        const dx = l*cos(a), dy = l*sin(a);
        if (t>1.98) continue;
        const radius = 1-Math.exp(-t*1.92), tail = 1-Math.exp(-max(0,t-.14)*1.92);
        g.globalAlpha = amount * clamp(1.6-t*.83);
        path(g,[[x+dx*tail,y+dy*tail+20*(t-.14)**2],[x+dx*radius,y+dy*radius+20*t*t]],247,1.9);
        ellipse(g,x+dx*radius,y+dy*radius+20*t*t,1.75,1.75,252);
      }
    }
    g.globalAlpha = 1;
  }

  function flight(g,tick,weather) {
    if (weather.rain > 0.3 || weather.night > 0.65) return;
    for (let i=0; i<5; i++) {
      const x = wrap(834-tick*39+i*51+sin(i*4)*10,W+130)-65;
      const y = 68+abs(i-2)*12+13*sin(i*.69+tick*.57);
      const spread = 5.2+i*1.33;
      const flap = sin(i*2+tick*4.3)*spread*.52;
      g.beginPath();
      g.moveTo(x-spread,y-4-flap);
      g.quadraticCurveTo(x-spread*.4,y-9-flap,x,y);
      g.quadraticCurveTo(x+spread*.4,y-9-flap,x+spread,y-4-flap);
      g.lineWidth = 1.8;
      g.strokeStyle = gray(35);
      g.stroke();
    }
  }

  // All forks start at knots on a parent. A stop keeps the same tree as its weather changes.
  function boughs(seed) {
    const rnd = random(6683+seed*846);
    const wood = layer(490,382), frost = layer(490,382), buds = [];
    const span = rnd(.91,1.07), tilt = rnd(-.06,.055);
    const warp = ([x,y,r]) => [span*x, y+tilt*x+7*sin(.036*x+seed)+.036*x*sin(.017*y+seed),r];

    // Interpolate centre and radius at once. The two edges share a tangent through each crotch.
    function limb(...knots) {
      const points = knots.map(warp), centre = [];
      for (let i=1; i<points.length; i++) {
        const a = points[max(0,i-2)], b = points[i-1], c = points[i], d = points[min(i+1,points.length-1)];
        const count = Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/3);
        for (let j=0;j<count;j++) {
          const t = j/count, u = 1-t;
          centre.push(b.map((v,k) => mix(v,c[k],smooth(t)) +
            .5*t*u*((c[k]-a[k])*u-(d[k]-v)*t)));
        }
      }
      centre.push(points[points.length-1]);
      const top = [], side = [], light = [], seam = [], drift = [];
      centre.forEach(([x,y,r],i) => {
        const prev = centre[max(0,i-1)], next = centre[min(i+1,centre.length-1)];
        const a = Math.atan2(next[1]-prev[1],next[0]-prev[0]);
        const nx = sin(a), ny = -cos(a);
        const rough = min(1,r*.23)*rnd(-.74,.74);
        const at = v => [x+nx*v,y+ny*v];
        top.push(at(r+rough));
        side.push(at(-r+rough));
        light.push(at(r*.54-rough));
        seam.push(at(-r*.46+rough));
        const snow = min(8.4,r*1.37)*clamp(-ny*1.4)*(.85+.24*sin(x*.2)+rnd(-.10,.24));
        drift.push(at(r+rough+snow));
      });
      path(wood,top.concat(side.reverse()),14);
      if (knots[0][2] < 1.7) return;
      path(wood,top.concat(seam.reverse()),38);
      path(wood,top.concat(light.reverse()),79);
      // Broken lenticels follow the curvature, with darker furrows between them.
      for (let i=2; i<centre.length-1; i++) {
        const [x,y,r] = centre[i], [u,v] = top[i];
        if (r<3 || rnd()<.31) continue;
        const k = rnd(-.83,.67), h = k+rnd(.12,.57);
        path(wood,[[mix(x,u,k),mix(y,v,k)],[mix(x,u,h)+1,mix(y,v,h)]],
          rnd()<.55 ? 10 : rnd(86,148),rnd(.7,1.65));
      }
      path(frost,drift.concat(top.slice().reverse()),245);
      path(frost,top,167,min(1.7,knots[0][2]*.14));
    }
    limb([-35,355,27],[-14,278,22],[8,223,19],[28,192,17],[35,162,14],[68,122,11],[84,95,9],[99,60,6],[128,38,5],[155,-19,2]);
    limb([8,223,14],[35,198,13],[83,166,9.5],[122,154,7.7],[158,151,6],[201,128,4.7],[240,122,3.2],[275,106,2],[316,105,.7]);
    limb([28,192,9],[13,150,7.4],[22,99,5],[16,68,4],[33,33,2.7],[60,-15,1]);
    limb([68,122,6.6],[115,92,5.3],[158,83,4.5],[192,56,3.5],[246,46,2.6],[277,25,1.8],[326,11,.8]);
    limb([122,154,4.5],[146,123,2.9],[156,98,1.8],[190,80,.45]);
    limb([158,151,4.3],[196,161,3.3],[227,179,2.5],[273,183,1.4],[308,204,.55]);
    limb([83,166,4.3],[110,181,3.1],[139,204,1.9],[175,210,.8]);
    limb([240,122,2.5],[258,142,1.8],[296,150,1],[330,139,.4]);
    limb([192,56,2.5],[195,27,2],[212,-14,.6]);
    limb([246,46,2.4],[296,59,1.8],[322,47,1.2],[361,55,.5]);
    limb([22,99,3],[52,72,2.4],[64,37,1.5],[94,16,.6]);
    limb([316,105,1.2],[343,88,.9],[385,85,.36]);

    function cluster(x,y,a,size) {
      const [u,v] = warp([x,y]);
      const born = rnd(), tone = rnd();
      for (let k=0;k<4;k++) {
        const dir = a+(k-1.5)*rnd(.7,1.3);
        const len = rnd(5,16)*size;
        const flex = rnd(.7,1.3);
        const bud = {x:u,y:v,dx:cos(dir)*len,dy:sin(dir)*len,flex,
          size:size*rnd(.60,1.2),phase:dir+rnd(-.41,.41),
          born:born*.76+rnd(0,.24),tone:tone*.4+rnd(0,.6)};
        if (k<3 || tone>.6) buds.push(bud);
      }
    }
    // Short fruiting spurs along the boughs leave openings for the sky.
    for (const [x,y,dir] of [[16,68,-2.3],[33,33,-.8],[64,37,.5],[99,60,-1.86],[128,38,-.35],
      [115,92,-.99],[158,83,-1.72],[192,56,.22],[195,27,-.6],[246,46,-1.72],[277,25,.30],
      [326,11,-.4],[322,47,.39],[361,55,-.56],[190,80,.2],[201,128,-.85],[240,122,-.61],
      [275,106,-1.32],[316,105,.41],[385,85,-.65],[258,142,.26],[296,150,.79],[330,139,.43],
      [196,161,1.37],[227,179,.79],[273,183,.28],[308,204,.66],[139,204,.97],[175,210,.51]]) {
      const scale = rnd(.72,1.10);
      for (const sign of [-1,1]) {
        const angle = dir+sign*rnd(.16,.82), reach = rnd(22,55)*scale;
        const mx = x+cos(angle)*reach*.58, my = y+sin(angle)*reach*.58;
        const a = angle + rnd(-.55,.55);
        const ex = mx + cos(a)*reach*.46, ey = my + sin(a)*reach*.46;
        limb([x,y,1.35],[mx,my,.90],[ex,ey,.32]);
        if (ex < 430 && ey > -17) cluster(ex,ey,a,scale);
        if (rnd()<.72) cluster(mx,my,angle+sign*.96,scale*.88);
      }
    }
    return {wood:wood.canvas,frost:frost.canvas,buds};
  }

  // Five notched petals, a star of stamens and three different viewing angles.
  const flowers = Array.from({length: 3},(_,j) => {
    const g = layer(40,40);
    g.translate(20,20);
    g.scale(1,1-j*.17);
    for (let i=0;i<5;i++) {
      g.rotate(TAU/5);
      g.beginPath();
      g.moveTo(-1,1);
      g.bezierCurveTo(-12,-6,-10,-20,-2,-17);
      g.lineTo(0,-14);
      g.bezierCurveTo(5,-22,13,-11,3,-2);
      g.closePath();
      g.lineWidth = 1.35;
      g.strokeStyle = gray(49);
      g.stroke();
      g.fillStyle = gray(254-9*((i+j)%4)-j*12);
      g.fill();
      path(g,[[0,0],[-3,-10],[1,-3]],175);
    }
    ellipse(g,0,0,4,4,62);
    for (let i=0;i<7;i++) {
      g.rotate(TAU/7);
      ellipse(g,0,5,1.2,1.2,102);
    }
    return g.canvas;
  });

  const leaves = Array.from({length:24},(_,i) => {
    const g = layer(44,28), shade = 17+i*8;
    g.beginPath();
    g.moveTo(1,14);
    g.bezierCurveTo(12,0,25,3,43,12);
    g.bezierCurveTo(24,17,18,32,1,14);
    g.strokeStyle = gray(20);
    g.lineWidth = 1.7;
    g.stroke();
    g.fillStyle = gray(shade);
    g.fill();
    g.clip();
    path(g,[[0,14],[22,12],[43,12],[40,28],[0,28]],shade*.65);
    path(g,[[0,14],[26,12],[43,12]],shade+81,1.5);
    for (let x=7;x<30;x+=6) path(g,[[x+7,4],[x,14],[x+8,22]],shade+39,1);
    return g.canvas;
  });

  function canopy(g,c,tick) {
    g.drawImage(scenery.wood,0,0);
    if (c.snow > .005) {
      g.globalAlpha = clamp(c.snow*1.28);
      g.drawImage(scenery.frost,0,0);
      g.globalAlpha = 1;
    }
    const gust = c.wind*(sin(tick*1.76)*.7+sin(tick*2.9)*.32);
    for (const bud of scenery.buds) {
      const leaf = clamp((c.leaves - bud.born*.88)*7);
      const flower = clamp((c.petals - bud.born*.78)*5);
      if (!leaf && !flower) continue;
      const flutter = sin(tick*2.4+bud.x*.03+bud.y*.01);
      const bend = (gust*.10+flutter*.105)*bud.flex;
      const a = bud.phase+bend*1.7;
      const x = bud.x + bud.dx*cos(bend) - bud.dy*sin(bend);
      const y = bud.y + bud.dy*cos(bend) + bud.dx*sin(bend);
      const dx = cos(a)*bud.size, dy = sin(a)*bud.size;
      path(g,[[bud.x,bud.y],[x,y]],48,1.2);
      if (leaf) {
        const shade = Math.round((9+bud.tone*92+72*c.fall+flutter*8)/8);
        const f = leaf*.81, tilt = f*(.86+.17*flutter);
        g.setTransform(dx*f,dy*f,-dy*tilt,dx*tilt,x,y);
        g.drawImage(leaves[shade],-1,-14);
        if (c.rain>.6 && bud.tone>.73) ellipse(g,37,13,2.4,2.4,255);
      }
      if (flower) {
        const f = (.13+.56*flower);
        g.setTransform(dx*f,dy*f,-dy*f,dx*f,x,y);
        g.drawImage(flowers[floor(3*bud.tone)],-20,-20);
      }
      g.resetTransform();
    }
  }

  // Depth controls both the projected fall speed and the size of the impact.
  function showers(g,tick,strength) {
    const rnd = random(8241);
    g.save();
    for (let i=0; i<590; i++) {
      const z = rnd(), impact = shoreY+z*z*(H-shoreY-3);
      const speed = 395+z*392, duration = (impact+64)/speed;
      const t = wrap(tick+rnd(0,3), duration+0.46);
      const landing = rnd(-72,W+20);
      if (rnd() > strength*1.25) continue;
      if (t < duration) {
        const h = (duration-t)*speed;
        const tilt = 0.21 + 0.054*sin(tick*1.9+z*3) + gust*.11;
        const x = landing+h*tilt, y = impact-h;
        const length = 10+z*z*40;
        g.globalAlpha = (0.29+z*.53)*strength;
        path(g,[[x,y],[x+tilt*length,y-length]],250,0.85+z*1.12);
        if (z>.73) ellipse(g,x,y,1.22,2.68,255,tilt);
      } else {
        const age = (t-duration)/0.46;
        const r = (3+20*z)*sqrt(age);
        g.globalAlpha = (1-age)*strength;
        g.lineWidth = 1+z;
        g.strokeStyle = gray(247);
        g.beginPath();
        g.ellipse(landing,impact,r,r*(.11+.22*z),0,0,TAU);
        g.stroke();
        if (z > .42) {
          g.strokeStyle = gray(32);
          g.beginPath();
          g.ellipse(landing,impact+1,r*.79,r*(.08+.16*z),0,0,PI);
          g.stroke();
        }
        if (age < 0.36) for (const s of [-1,1]) {
          ellipse(g,landing+age*s*16,impact-64*z*age*(0.36-age),0.9,1.6,249);
        }
      }
    }
    g.restore();
  }

  function air(g,c,tick) {
    const rnd = random(985);
    for (let i=0; i<214; i++) {
      const z = rnd(0.23,1), offset = rnd(0,1), phase = rnd(0,TAU);
      const start = rnd(0,670), across = rnd();
      const snow = offset < c.snow, petal = offset < c.petals*.53;
      if (!snow && !petal && offset > c.fall*.38) continue;
      const speed = snow ? 38 : petal ? 58 : 81;
      const h = wrap(start+tick*speed*(z+.55),664);
      const x = wrap(across*(snow ? W : 460)+h*.49+sin(phase+tick*1.41)*z*25+gust*84*z, W+60)-30;
      const y = h-32+z*8*sin(phase+tick*2.3);
      const r = (snow ? 3.3 : petal ? 5.1 : 7.4)*z;
      if (snow) {
        ellipse(g,x,y,r,r,254);
        if (z>1) ellipse(g,x-.6,y-1,r*1.55,r*1.65,249);
      } else {
        const angle = phase+tick*(1.15+z)+sin(2.7*tick+phase)*.57;
        const w = r*(.13+.61*abs(cos(angle*1.3)));
        const u = cos(angle), v = sin(angle);
        g.setTransform(u*r,v*r,-v*w,u*w,x,y);
        if (petal) {
          g.beginPath();
          g.moveTo(-1,0);
          g.bezierCurveTo(-.5,-1.28,1.85,-1.28,.63,-.03);
          g.bezierCurveTo(1.71,.89,-.36,1.55,-1,0);
          g.fillStyle = gray(253);
          g.fill();
          g.lineWidth=.14;
          g.strokeStyle=gray(111);
          g.stroke();
        } else {
          g.drawImage(leaves[i%7+12],-1,-1,2,2);
        }
        g.resetTransform();
      }
    }
  }

  // A few rooted clumps leave the middle of the reflection open. Seed heads bend with their stems.
  function nearBank(g,tick,c) {
    const rnd = random(426+destination().seed*2);
    const growth = .78+c.leaves*.31;
    const straw = max(c.fall,.52*c.snow);
    for (const side of [0,1]) {
      g.save();
      if (side) { g.translate(W,0); g.scale(-1,1); }
      const scale = (side ? .73 : 1)*(scenery.sea ? .68 : .98);
      const bank = [[-15,541],[39,553],[72,548],[124,569],[161,578],[186,578],[248,601]];
      const shore = bank.map(([x,y])=>[x*scale,H-(H-y)*scale]);
      path(g,shore.concat([[0,H]]),17);
      if (c.snow>.02) {
        g.globalAlpha = c.snow;
        path(g,shore,238,12);
        g.globalAlpha = 1;
      }
      for (let j=0;j<8;j++) {
        const base = (7+j*27+rnd(-7,7))*scale;
        const height = (144-j*11)*rnd(.74,1.21)*scale*growth;
        const breeze = (side ? -1 : 1)*(.6*sin(tick*1.56-base*.024)+.4*sin(tick*2+base*.03))*c.wind;
        for (let i=0;i<14;i++) {
          const x = base+rnd(-15,13), h = height*rnd(.32,1.07)+10;
          const fan = rnd(-.68,.76), tip = x+h*(fan+.065*breeze);
          const width = rnd(1.2,4.3), bend = x+(tip-x)*.22;
          const y = H+8-h+abs(fan)*h*.24, lum = rnd(11,86)+straw*19;
          g.beginPath();
          g.moveTo(x-width,H);
          g.quadraticCurveTo(bend-width,H-.78*h,tip,y);
          g.quadraticCurveTo(bend+width*.64,H-.7*h,x+width,H);
          g.fillStyle = gray(lum);
          g.fill();
          if (i%5 === 0) {
            g.strokeStyle=gray(c.snow>.55 ? 215 : lum+67);
            g.lineWidth=.9;
            g.stroke();
          }
        }
        if (j%2) continue;
        const dx = height*(.21+rnd(-.36,.20)+.105*breeze);
        const x = base+dx, y = H-height*1.13;
        g.beginPath();
        g.moveTo(base,H);
        g.quadraticCurveTo(base+dx*.12,H-height*.75,x,y);
        g.strokeStyle=gray(36);
        g.lineWidth = 1.7;
        g.stroke();
        g.save();
        g.translate(x,y);
        g.rotate(Math.atan2(dx*1.9,height*.44));
        if (straw>.05) {
          g.globalAlpha=clamp(straw*2.5);
          for (let k=0;k<24;k++) {
            const t = k/24, spread = (1-t)*(8+sin(17*k+j)*3)+2;
            const u = 9*t*t, v = -t*(23+height*.08);
            const dir = k%2 ? 1 : -1;
            path(g,[[u,v],[u+spread*dir*.6,v-4],[u+dir*spread+6*t,v-12]],k%3 ? 224 : 111,1.6);
          }
          path(g,[[0,0],[2,-16],[12,-29-height*.08]],170,1.3);
        } else {
          ellipse(g,0,-6,2.2,9,62);
          if (c.petals>.14) {
            g.globalAlpha=clamp(c.petals*1.85);
            g.drawImage(flowers[j%3],-9,-16,17,17);
            g.drawImage(flowers[1],-12,-7,12,12);
          }
          if (c.rain>.35) ellipse(g,-1,2,1.9,3.1,251);
        }
        g.restore();
      }
      g.restore();
    }
  }

  function prepare(id) {
    const sea = id === 'hiroshima' || id === 'okinawa';
    const land = landscape(id,false);
    const winter = id === 'okinawa' ? land : landscape(id,true);
    const tree = id === 'okinawa' ? null : boughs(destination().seed);
    return {id,sea,land,winter,...tree};
  }

  const film = layer();
  function render() {
    const id = JP.state.prefecture;
    if (scenery?.id !== id) scenery = prepare(id);
    const c = climate(month,id);
    const g = film;
    const tick = time;
    sky(g,c,tick);
    fireworks(g,tick,clamp((c.night-0.78)*8));
    flight(g,tick,c);
    g.drawImage(scenery.land.canvas,0,0);
    if (c.snow > 0.01) {
      g.globalAlpha = c.snow;
      g.drawImage(scenery.winter.canvas,0,0);
    }
    g.globalAlpha = 1;
    if (c.night > 0) {
      const shade = g.createLinearGradient(0,152,0,326);
      shade.addColorStop(0,'rgba(0,0,0,0)');
      shade.addColorStop(1,'rgba(0,0,0,' + c.night*0.60 + ')');
      g.fillStyle = shade;
      g.fillRect(0,152,W,shoreY-152);
      g.globalAlpha = c.night;
      for (const [x,y] of scenery.land.lamps) rect(g,x,y,5,6,248);
      g.globalAlpha = 1;
    }
    if (c.rain > 0) {
      const fog = g.createLinearGradient(0,68,0,shoreY);
      fog.addColorStop(0,'rgba(220,220,220,0)');
      fog.addColorStop(0.68,'rgba(175,175,175,'+c.rain*0.30+')');
      fog.addColorStop(1,'rgba(128,128,128,0)');
      g.fillStyle = fog;
      g.fillRect(0,0,W,shoreY);
    }
    transport(g,JP.state.reducedMotion ? tick+2.55*sin(month*2.2) : tick,c,scenery.sea);
    water(g,tick,c);
    if (c.rain > .02) showers(g,tick,c.rain);
    if (id === 'okinawa') {
      palm(g,-31,604,341,119,tick*.91,c.wind);
      palm(g,27,605,475,38,tick,c.wind);
    } else canopy(g,c,tick);
    nearBank(g,tick,c);
    air(g,c,tick);
    JP.crystal.imprint(g,W,H,0.068);
    const image = JP.crystal.filterImage(g.getImageData(0,0,W,H),JP.state.filter);
    screen.putImageData(JP.dither.quantize(image,JP.getPalette().colors),0,0);
    lastScene = id;
    lastMonth = JP.state.month;
  }

  mount.innerHTML = [
    '<div class="season-block">',
    ' <header class="season-head"><div>',
    '   <p class="season-kicker">Four seasons · <span lang="ja">四季</span></p>',
    '   <h2 class="season-h2">Turn the year</h2></div>',
    '   <label class="season-station">Your stop <select aria-label="Destination for the year and postcard"></select></label>',
    ' </header>',
    ' <div class="season-layout">',
    '   <figure class="season-picture">',
    '     <button type="button" class="season-shake" aria-label="Send a gust through the scene" title="Tap for a gust of wind">',
    '       <canvas class="season-canvas" role="img" width="960" height="600"></canvas>',
    '     </button>',
    '     <figcaption class="season-caption"></figcaption>',
    '   </figure>',
    '   <div class="season-side">',
    '     <p class="season-lede" id="season-help"></p>',
    '     <div class="season-dial">',
    '       <input type="range" class="season-range" id="season-month" aria-label="Month" aria-describedby="season-help" min="0" max="11" step="1">',
    '       <div class="season-ticks" aria-hidden="true"></div>',
    '       <div class="season-hand" aria-hidden="true"></div>',
    '       <div class="season-readout" aria-hidden="true">',
    '         <span class="season-kanji" lang="ja"></span>',
    '         <span class="season-name"></span><span class="season-months"></span>',
    '       </div>',
    '     </div>',
    '     <div class="season-actions"><button type="button" class="season-play">Play the year</button>',
    '       <button type="button" class="season-save">Make postcard ↓</button></div>',
    '   </div>',
    ' </div>',
    '</div>'
  ].join('');

  const find = selector => mount.querySelector(selector);
  const canvas = find('canvas'), screen = canvas.getContext('2d');
  const dial = find('.season-dial'), input = find('input'), ticks = find('.season-ticks');
  const play = find('.season-play'), station = find('select');
  const playhead = find('.season-hand');
  const monthLabels = months.map((name,i) => {
    const label = document.createElement('span');
    label.className = 'season-month';
    label.style.left = (50+43*sin(i*PI/6))+'%';
    label.style.top = (50-43*cos(i*PI/6))+'%';
    label.textContent = name.slice(0,3);
    ticks.append(label);
    return label;
  });
  for (const place of JP.prefectures) station.add(new Option(place.name+' · '+place.jp,place.id));
  station.addEventListener('change',() => JP.setPrefecture(station.value));

  function sync() {
    const i = JP.state.month;
    const place = destination();
    station.value = place.id;
    const crossing = place.id==='okinawa' || place.id==='hiroshima' ? 'The ferry crosses this bay' : 'The train crosses this bridge';
    find('.season-lede').textContent = crossing+' every day. Turn the dial to see what changes between visits.';
    const season = JP.seasons[JP.state.season];
    find('.season-kanji').textContent = season.jp;
    find('.season-name').textContent = months[i];
    find('.season-months').textContent = season.name+' · '+(i+1)+'月';
    const line = observation(i,place.id);
    find('.season-caption').textContent = line;
    canvas.setAttribute('aria-label',months[i]+' in '+place.name+'. '+line);
    input.value = String(i);
    input.setAttribute('aria-valuetext',months[i]+', '+season.name);
    monthLabels.forEach((label,k) => label.classList.toggle('season-current', k===i));
    playhead.style.transform = 'rotate('+target*30+'deg)';
    play.textContent = JP.state.reducedMotion ? 'Next month' : playing ? 'Pause' : 'Play the year';
    play.setAttribute('aria-pressed',String(playing));
  }

  function invalidate() {
    printed = null;
    lastScene = null;
    sync();
    request();
  }

  function select(m) {
    const i = wrap(Math.round(m),12);
    if (i === JP.state.month) return;
    internal = true;
    JP.setMonth(i);
    internal = false;
  }

  function setMonth(i) {
    playing = false;
    target = month + wrap(i-month+6,12)-6;
    if (JP.state.reducedMotion) month = target;
    select(i);
    sync();
    request();
  }

  function tick(now) {
    timer = 0;
    if (!inView || document.hidden) return;
    const dt = lastFrame ? min((now-lastFrame)/1000,0.16) : 0;
    if (!JP.state.reducedMotion && lastFrame && dt < 1/39) { request(); return; }
    lastFrame = now;
    if (JP.state.reducedMotion) month = target;
    else {
      time += dt;
      gust *= Math.exp(-dt*1.95);
      if (playing) {
        month += dt/2.15;
        target = month;
        select(month);
        playhead.style.transform = 'rotate('+month*30+'deg)';
      } else {
        month = mix(month,target,1-Math.exp(-dt*6));
        if (abs(month-target)<0.002) month = target;
      }
    }
    render();
    if (!JP.state.reducedMotion) request();
  }

  function request() {
    if (!timer && inView && !document.hidden) timer = requestAnimationFrame(tick);
  }

  function pause() {
    playing = false;
    target = Math.round(target);
    sync();
  }

  function capture() {
    if (lastScene !== JP.state.prefecture || lastMonth !== JP.state.month || abs(target-month) > .5) {
      month = target;
      render();
    }
    const copy = layer();
    copy.drawImage(canvas,0,0);
    printed = copy.canvas;
  }

  JP.scenes.year = function () {
    if (!printed) capture();
    return { image:printed, caption:observation(JP.state.month,JP.state.prefecture) };
  };

  function takePicture() {
    pause();
    capture();
    JP.bus.dispatchEvent(new Event('picture'));
    const card = document.querySelector('#mount-postcard .post-block');
    card.scrollIntoView({behavior: JP.state.reducedMotion ? 'instant' : 'smooth', block:'start'});
    card.querySelector('.post-card').focus({preventScroll:true});
  }

  let pointer = null;
  function turnDial(e) {
    const r = dial.getBoundingClientRect();
    const x = e.clientX-r.left-r.width/2, y = e.clientY-r.top-r.height/2;
    if (Math.hypot(x,y) < r.width*0.18) return;
    const i = wrap(Math.round(Math.atan2(x,-y)*6/PI),12);
    if (i !== JP.state.month || playing) setMonth(i);
  }
  dial.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    input.focus({preventScroll:true});
    pointer = e.pointerId;
    dial.setPointerCapture(pointer);
    turnDial(e);
  });
  dial.addEventListener('pointermove',e => { if (pointer === e.pointerId) turnDial(e); });
  dial.addEventListener('lostpointercapture',() => { pointer = null; });
  input.addEventListener('input',() => setMonth(Number(input.value)));
  play.addEventListener('click',() => {
    if (JP.state.reducedMotion) setMonth(wrap(JP.state.month+1,12));
    else if (playing) pause();
    else { playing=true; sync(); request(); }
  });
  find('.season-shake').addEventListener('click',() => {
    if (JP.state.reducedMotion) time += 1.8;
    else gust = 1;
    request();
  });
  find('.season-save').addEventListener('click',takePicture);
  JP.bus.addEventListener('season',() => {
    if (!internal) {
      playing = false;
      month = target = JP.state.month;
    }
    invalidate();
  });
  for (const event of ['palette','prefecture','filter']) JP.bus.addEventListener(event,invalidate);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',() => { pause(); request(); });
  document.addEventListener('visibilitychange',() => { lastFrame = 0; request(); });
  function visible(state) {
    inView = state;
    lastFrame = 0;
    if (state) request();
    else {
      if (playing) pause();
      cancelAnimationFrame(timer);
      timer = 0;
    }
  }
  sync();
  if (window.IntersectionObserver) {
    new IntersectionObserver(entries => visible(entries[entries.length-1].isIntersecting)).observe(mount);
  } else visible(true);
})();
