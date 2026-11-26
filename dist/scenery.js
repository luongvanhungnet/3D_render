'use strict';

(() => {
  const canvas = document.querySelector('.scenery');
  const ctx = canvas.getContext('2d');
  const toggle = document.getElementById('scenery-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const width = canvas.width;
  const height = canvas.height;
  const cycle = (x, span) => ((x % span) + span) % span;
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const tau = Math.PI * 2;

  let seed = 1729;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function image(src) {
    const asset = new Image();
    asset.src = src;
    return asset.decode().then(() => asset);
  }

  function surface(w, h) {
    const tile = document.createElement('canvas');
    tile.width = w;
    tile.height = h;
    return tile;
  }

  function createMist() {
    const tile = surface(280, 90);
    const local = tile.getContext('2d');
    for (let i = 0; i < 21; i++) {
      const x = 30 + i * 11;
      const y = 42 + (random() - .5) * 24;
      const r = 19 + random() * 14;
      const glow = local.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, 'rgba(195,224,227,.24)');
      glow.addColorStop(.45, 'rgba(188,218,222,.11)');
      glow.addColorStop(1, 'rgba(183,217,225,0)');
      local.fillStyle = glow;
      local.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return tile;
  }

  const mist = createMist();
  const clouds = [
    { x: -85, y: 160, w: 310, h: 52, speed: 7, alpha: .52 },
    { x: 292, y: 155, w: 240, h: 39, speed: 8, alpha: .49 },
    { x: 754, y: 146, w: 246, h: 45, speed: 6, alpha: .46 },
    { x: 181, y: 229, w: 270, h: 50, speed: 12, alpha: .62 },
    { x: 471, y: 235, w: 302, h: 64, speed: 14, alpha: .65 },
    { x: 812, y: 252, w: 328, h: 52, speed: 10, alpha: .55 },
  ];

  const falls = [
    { x: 111, y: 149, bottom: 275, lean: 29, start: 15, end: 38, rate: 1, count: 23 },
    { x: 803, y: 210, bottom: 287, lean: -18, start: 10, end: 25, rate: .95, count: 14 },
    { x: 735, y: 251, bottom: 298, lean: -13, start: 7, end: 12, rate: .8, count: 8 },
  ].map(fall => ({
    ...fall,
    threads: Array.from({length: fall.count}, () => ({
      offset: random(), strand: random() - .5, speed: .55 + random() * .65,
      length: 8 + random() * 24, alpha: .12 + random() * .18,
    })),
  }));

  const leaves = Array.from({length: 22}, (_, index) => ({
    x: 704 + random() * 257,
    y: 56 + random() * 102,
    age: index * .49 + random(),
    life: 5.2 + random() * 4,
    speed: 12 + random() * 15,
    drift: 19 + random() * 12,
    phase: random() * tau,
    size: 1.6 + random() * 3.4,
    hue: random() > .27 ? '#eda9b6' : '#8fae88',
  }));

  function drawClouds(t) {
    for (const cloud of clouds) {
      const x = cycle(cloud.x + t * cloud.speed + cloud.w, width + cloud.w) - cloud.w;
      ctx.globalAlpha = cloud.alpha;
      ctx.drawImage(mist, x, cloud.y + 3 * Math.sin(t * .35 + cloud.x), cloud.w, cloud.h);
    }
    ctx.globalAlpha = 1;
  }

  function drawWater(t) {
    for (const fall of falls) {
      const h = fall.bottom - fall.y;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fall.x - fall.start / 2, fall.y);
      ctx.lineTo(fall.x + fall.start / 2, fall.y);
      ctx.lineTo(fall.x + fall.lean + fall.end / 2, fall.bottom);
      ctx.lineTo(fall.x + fall.lean - fall.end / 2, fall.bottom);
      ctx.closePath();
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      for (const thread of fall.threads) {
        const p = cycle(t * fall.rate * thread.speed + thread.offset, 1);
        const x = fall.x + fall.lean * p + (fall.start + (fall.end - fall.start) * p) * thread.strand;
        const y = fall.y + h * p;
        const streak = ctx.createLinearGradient(x, y, x, y + thread.length);
        streak.addColorStop(0, 'rgba(174,232,242,0)');
        streak.addColorStop(.62, 'rgba(210,242,246,1)');
        streak.addColorStop(1, 'rgba(174,232,242,0)');
        ctx.globalAlpha = thread.alpha * Math.sin(Math.PI * p);
        ctx.strokeStyle = streak;
        ctx.lineWidth = 1.1 + thread.speed * 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + fall.lean * .055, y + thread.length * .36, x + fall.lean * thread.length / h, y + thread.length);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = .59;
      ctx.drawImage(mist, fall.x + fall.lean - 46 + 12 * Math.sin(t * .9), fall.bottom - 28, 105, 49);
      ctx.globalAlpha = 1;
    }
  }

  function crownLayers(backdrop) {
    const patches = [
      [682, 19, 186, 96, 4.2, .6],
      [783, 1, 112, 63, 2.6, 2.1],
      [838, 92, 99, 81, 3.4, 3.4],
    ];
    return patches.map(([x, y, w, h, sway, phase]) => {
      const tile = surface(w, h);
      const local = tile.getContext('2d');
      local.drawImage(backdrop, -x, -y, width, height);
      local.globalCompositeOperation = 'destination-in';
      local.translate(w / 2, h / 2);
      local.scale(w / 2, h / 2);
      const mask = local.createRadialGradient(0, 0, .28, 0, 0, 1);
      mask.addColorStop(0, '#000');
      mask.addColorStop(.68, '#000');
      mask.addColorStop(1, 'transparent');
      local.fillStyle = mask;
      local.fillRect(-1, -1, 2, 2);
      return { tile, x, y, sway, phase };
    });
  }

  function drawCrowns(layers, t) {
    for (const layer of layers) {
      const breeze = t * 1.25 + layer.phase;
      const dx = Math.sin(breeze) * layer.sway + Math.sin(breeze * .42) * 1.5;
      const dy = Math.sin(breeze * .91 + 1.3) * layer.sway * .53;
      ctx.drawImage(layer.tile, layer.x + dx, layer.y + dy);
    }
  }

  function drawLeaves(t) {
    for (const leaf of leaves) {
      const age = cycle(t + leaf.age, leaf.life);
      const x = leaf.x - age * leaf.drift + Math.sin(age * 2.05 + leaf.phase) * (8 + age * 1.8);
      const y = leaf.y + age * leaf.speed + age * age * 1.95;
      const fade = Math.min(1, age * 3, (leaf.life - age) * 2, (height - y) / 25);
      if (fade <= 0) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(age * 2.2 + leaf.phase);
      ctx.scale(.27 + Math.abs(Math.cos(age * 3.1 + leaf.phase)) * .73, 1);
      ctx.globalAlpha = .72 * fade;
      ctx.fillStyle = leaf.hue;
      ctx.beginPath();
      ctx.moveTo(-leaf.size, 0);
      ctx.quadraticCurveTo(-leaf.size * .04, -leaf.size * 1.55, leaf.size, -.4);
      ctx.quadraticCurveTo(.8, leaf.size * .85, -leaf.size, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBird(t, x, y, size, phase) {
    const flap = Math.sin(t * 8.7 + phase);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillStyle = '#203a43';
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.quadraticCurveTo(-5, -2 - flap * 6, -10, -1 - flap * 5);
    ctx.quadraticCurveTo(-7, 1 - flap * 4, -3, 3);
    ctx.lineTo(0, 2);
    ctx.quadraticCurveTo(5, 3 - flap * 4, 11, -2 - flap * 6);
    ctx.quadraticCurveTo(4, -.7 - flap * 6, 1, -.8);
    ctx.lineTo(-.1, 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFlocks(t) {
    for (let flock = 0; flock < 2; flock++) {
      const phase = t * (flock ? 22 : 28);
      const x = cycle(phase + (flock ? 518 : 328), width + 218) - 90;
      for (let bird = 0; bird < 5; bird++) {
        const angle = phase * .018 + bird * .43;
        const dx = x - bird * (flock ? 13 : 16);
        const dy = (flock ? 185 : 117) + Math.sin(angle) * 10 + (bird % 2 ? 1 : -1) * bird * 4;
        drawBird(t, dx, dy, (flock ? .53 : .74) + bird * .055, bird * 1.05 + flock);
      }
    }
  }

  const flyers = [
    { start: 443, speed: 41, y: 225, size: .28, facing: 1, color: '135,238,205' },
    { start: 294, speed: 34, y: 184, size: .24, facing: -1, color: '247,176,225' },
  ];

  function flightHeight(flight, t) {
    return flight.y + Math.sin(t * .47 + flight.start) * 16 + 3 * Math.sin(t * .19);
  }

  function drawFlyers(t, flyersSprites) {
    flyers.forEach((flight, index) => {
      const track = cycle(flight.start + t * flight.speed, width + 370) - 185;
      const x = flight.facing > 0 ? track : width - track;
      const y = flightHeight(flight, t);
      const tail = x - flight.facing * (index ? 126 : 152);
      const trail = ctx.createLinearGradient(tail, y, x, y);
      trail.addColorStop(0, 'transparent');
      trail.addColorStop(.8, 'rgba(' + flight.color + ',.53)');
      trail.addColorStop(1, 'rgba(' + flight.color + ',.88)');
      ctx.save();
      ctx.strokeStyle = trail;
      ctx.lineWidth = index ? 1.4 : 1.85;
      for (let ribbon = 0; ribbon < 2; ribbon++) {
        ctx.beginPath();
        ctx.moveTo(tail + ribbon * 15 * flight.facing, y + Math.sin(t * 3) * 9 + 7 + ribbon * 5);
        ctx.quadraticCurveTo(x - 54 * flight.facing, y + Math.sin(t * 3 + ribbon) * 7 + 6, x, y + ribbon * 2);
        ctx.stroke();
      }
      ctx.translate(x, y);
      ctx.rotate(flight.facing * (.09 + Math.cos(t * .47 + flight.start) * .08));
      ctx.shadowColor = 'rgba(' + flight.color + ',.82)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#d8f1ee';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(21, -1);
      ctx.lineTo(29 * flight.facing, 0);
      ctx.lineTo(19, 2.5);
      ctx.lineTo(-21, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      const { clip, right, atlas } = flyersSprites[index];
      const frame = Math.floor(t * 3.6 + index * 2) % clip.count;
      const side = flight.facing > 0 ? right : 1 - right;
      const size = flight.size * clip.scale;
      ctx.drawImage(atlas, frame * 256, side * 256, 256, 256, -128 * size, -clip.pivotY * size, 256 * size, 256 * size);
      ctx.restore();
    });
  }

  async function loadFlyers() {
    const response = await fetch('combat.json');
    if (!response.ok) throw new Error('combat metadata');
    const data = await response.json();
    return Promise.all(data.map(async ({ right, clips: { idle: clip } }) => ({
      right, clip, atlas: await image(clip.file),
    })));
  }

  Promise.all([image('linh-van.webp'), loadFlyers()]).then(([backdrop, sprites]) => {
    const crowns = crownLayers(backdrop);
    let active = !reduced.matches;
    let elapsed = 0;
    let frame = 0;
    let last;

    function draw(t) {
      ctx.clearRect(0, 0, width, height);
      drawWater(t);
      drawClouds(t);
      drawFlocks(t);
      drawFlyers(t, sprites);
      drawCrowns(crowns, t);
      drawLeaves(t);
    }

    function animate(timestamp) {
      if (!active || document.hidden) return;
      if (last === undefined || timestamp - last >= 32) {
        if (last !== undefined) elapsed += clamp((timestamp - last) / 1000, 0, .125);
        last = timestamp;
        draw(elapsed);
      }
      frame = requestAnimationFrame(animate);
    }

    function sync() {
      cancelAnimationFrame(frame);
      last = undefined;
      toggle.setAttribute('aria-pressed', String(active));
      if (active && !document.hidden) frame = requestAnimationFrame(animate);
      else ctx.clearRect(0, 0, width, height);
    }

    toggle.disabled = false;
    toggle.addEventListener('click', () => { active = !active; sync(); });
    reduced.addEventListener('change', event => { active = !event.matches; sync(); });
    document.addEventListener('visibilitychange', sync);
    sync();
  }).catch(() => {
    ctx.clearRect(0, 0, width, height);
  });
})();
