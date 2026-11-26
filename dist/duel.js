'use strict';

const canvas = document.querySelector('.combat');
const ctx = canvas.getContext('2d');
const byId = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-move]')];
const keyMoves = { KeyJ: 'normal', KeyQ: 'dash', KeyE: 'bolt', KeyR: 'seal' };
const skills = {
  normal: { duration: .63, trigger: .30, range: 132, damage: 8, cooldown: .66, clip: 'strike' },
  dash: { duration: .80, trigger: .44, range: 155, damage: 13, cooldown: 2.65, clip: 'strike' },
  bolt: { duration: .94, trigger: .40, range: 625, damage: 11, cooldown: 3.45, clip: 'cast' },
  seal: { duration: 1.30, trigger: .96, range: 570, damage: 19, cooldown: 5.8, clip: 'cast' },
};
const names = [
  { normal: 'Kiếm kích', dash: 'Xuyên Vân', bolt: 'Thanh Phong', seal: 'Thiên Kiếm' },
  { normal: 'Liên hoa trảm', dash: 'Ảnh Liên', bolt: 'Liên Hoa Phiến', seal: 'Nguyệt Ấn' },
];
const floor = 597;
const bounds = [102, 1178];
const held = new Set();
const touches = new Map();
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;
let sprites, actors, effects, bolts, now, lastTime;
let manual = false, paused = false, finished = false;
let announcement = '';
let frameRequest;

function actor(index) {
  return {
    index, x: index ? 906 : 374, facing: index ? -1 : 1,
    name: index ? 'Nguyệt Liên' : 'Vân Sơn', color: index ? '#ff9dda' : '#83ffd3',
    hp: 100, action: null, ready: {}, nextAI: .48 + index * .37,
    moving: false, walkTime: 0, hurtUntil: 0, combo: 0,
  };
}

function announce(message) {
  if (message === announcement) return;
  announcement = message;
  byId('event').textContent = message;
}

function reset() {
  actors = [actor(0), actor(1)];
  now = 0;
  effects = [];
  bolts = [];
  finished = false;
  paused = false;
  held.clear();
  touches.clear();
  byId('result').hidden = true;
  announce('Hai kiếm sĩ vào thế.');
  syncControls();
}

function syncControls() {
  byId('pause').textContent = paused ? 'Tiếp tục' : 'Tạm dừng';
  byId('mode').textContent = manual ? 'Xem tự đấu' : 'Tự điều khiển';
  byId('instructions').innerHTML = manual
    ? 'Bạn đang chơi <strong>Vân Sơn</strong>. Dùng A/D hoặc phím mũi tên để di chuyển. Dùng J, Q, E, R hoặc các nút trên màn hình để ra đòn.'
    : 'Hai nhân vật tự giao đấu. Chọn <strong>Tự điều khiển</strong> để chơi Vân Sơn.';
  paintHUD();
}

function paintHUD() {
  actors.forEach((fighter, index) => {
    const suffix = index === 0 ? 'a' : 'b';
    byId('life-' + suffix).value = fighter.hp;
    byId('hp-' + suffix).textContent = fighter.hp + ' / 100';
  });
  byId('pause').disabled = finished;
  for (const button of buttons) {
    const move = button.dataset.move;
    const wait = Math.max(0, (actors[0].ready[move] || 0) - now);
    button.disabled = !manual || paused || finished || !!actors[0].action || wait > 0;
    button.title = wait > 0 ? 'Hồi chiêu ' + wait.toFixed(1) + ' giây' : names[0][move];
  }
  for (const id of ['left', 'right']) byId(id).disabled = !manual || paused || finished;
}

function startMove(user, target, move) {
  if (paused || finished || user.action || now < (user.ready[move] || 0)) return false;
  const skill = skills[move];
  const facing = target.x >= user.x ? 1 : -1;
  user.facing = facing;
  user.action = { move, start: now, startX: user.x, mark: target.x, facing, fired: false };
  user.ready[move] = now + skill.cooldown;
  user.moving = false;
  announce(user.name + ' · ' + names[user.index][move]);
  if (move === 'seal') {
    fx('warning', target.x, floor - 3, user.color, skill.trigger, { index: user.index });
  }
  return true;
}

function fx(kind, x, y, color, lifetime, details = {}) {
  effects.push({ kind, x, y, color, start: now, until: now + lifetime, ...details });
}

function hurt(target, user, damage) {
  if (target.hp <= 0) return;
  target.hp = Math.max(0, target.hp - damage);
  target.hurtUntil = now + .25;
  fx('impact', target.x, floor - 102, user.color, .45);
  fx('damage', target.x, floor - 166, '#fff8dd', .72, { label: '−' + damage });
}

function trigger(user, target, action) {
  const move = action.move;
  const { startX, facing, mark } = action;
  const { range, damage } = skills[move];
  const distance = Math.abs(target.x - user.x);
  if (move === 'bolt') {
    bolts.push({ user, target, facing, x: user.x + facing * 36, end: user.x + facing * range, color: user.color, born: now });
    return;
  }
  if (move === 'seal') {
    fx('seal', mark, floor - 2, user.color, .67, { index: user.index });
    if (Math.abs(target.x - mark) <= 103 && Math.abs(mark - startX) <= range) hurt(target, user, damage);
    return;
  }
  fx(move === 'dash' ? 'trail' : 'slash', user.x + facing * 38, floor - 108, user.color, .42, { facing, index: user.index });
  if (distance <= range && (target.x - user.x) * facing >= -30) hurt(target, user, damage);
}

function updateAction(user, target) {
  const action = user.action;
  const skill = skills[action.move];
  const elapsed = now - action.start;
  if (action.move === 'dash' && elapsed < skill.trigger + .05) {
    const amount = clamp((elapsed - .08) / .38, 0, 1);
    const maxTravel = clamp((action.mark - action.startX) * action.facing - 65, 0, 285);
    user.x = clamp(action.startX + action.facing * maxTravel * (1 - (1 - amount) ** 3), ...bounds);
  }
  if (!action.fired && elapsed >= skill.trigger) {
    action.fired = true;
    trigger(user, target, action);
  }
  if (elapsed >= skill.duration) user.action = null;
}

function chooseAI(user, target, distance) {
  if (now < user.nextAI) return false;
  const opening = user.index ? ['bolt', 'dash', 'normal', 'seal'] : ['dash', 'normal', 'bolt', 'seal'];
  for (let step = 0; step < opening.length; step++) {
    const move = opening[(user.combo + step) % opening.length];
    const usableRange = move === 'dash' ? 375 : skills[move].range * .92;
    if (distance <= usableRange && startMove(user, target, move)) {
      user.combo = (user.combo + step + 1) % opening.length;
      user.nextAI = now + skills[move].duration + .38 + (user.index ? .18 : 0);
      return true;
    }
  }
  return false;
}

function moveActor(user, target, dt) {
  user.moving = false;
  if (user.action) {
    updateAction(user, target);
    return;
  }
  user.facing = target.x >= user.x ? 1 : -1;
  const distance = Math.abs(target.x - user.x);
  let direction = 0;
  if (manual && !user.index) {
    const thumbs = [...touches.values()];
    const right = held.has('ArrowRight') || held.has('KeyD') || thumbs.includes(1);
    const left = held.has('ArrowLeft') || held.has('KeyA') || thumbs.includes(-1);
    direction = Number(right) - Number(left);
  } else if (!chooseAI(user, target, distance)) {
    if (distance > 112) direction = user.facing;
    else if (distance < 78) direction = -user.facing;
  }
  if (user.action || !direction) return;
  const speed = user.index ? 222 : 244;
  const candidate = clamp(user.x + direction * speed * dt, ...bounds);
  if (direction === user.facing && Math.abs(candidate - target.x) < 62) return;
  user.moving = Math.abs(candidate - user.x) > .01;
  user.x = candidate;
  if (user.moving) user.walkTime += dt;
}

function updateBolts(dt) {
  bolts = bolts.filter(bolt => {
    const before = bolt.x;
    bolt.x += bolt.facing * 720 * dt;
    const pastEnd = (bolt.x - bolt.end) * bolt.facing > 0;
    const crossed = bolt.target.x >= Math.min(before, bolt.x) - 26 && bolt.target.x <= Math.max(before, bolt.x) + 26;
    if (!pastEnd && crossed) {
      hurt(bolt.target, bolt.user, skills.bolt.damage);
      return false;
    }
    return !pastEnd && bolt.x >= -30 && bolt.x <= 1310;
  });
}

function step(dt) {
  now += dt;
  moveActor(actors[0], actors[1], dt);
  if (actors[1].hp > 0) moveActor(actors[1], actors[0], dt);
  updateBolts(dt);
  effects = effects.filter(effect => now < effect.until);
  paintHUD();
  if (actors.every(fighter => fighter.hp > 0)) return;
  finished = true;
  paintHUD();
  const victor = actors.find(fighter => fighter.hp > 0);
  byId('winner').textContent = victor ? victor.name + ' thắng trận' : 'Hai bên hòa';
  byId('result').hidden = false;
  announce('Trận đấu kết thúc.');
}

function ellipse(x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function line(points, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function arc(x, y, rx, ry, rotation, start, end, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, start, end);
  ctx.stroke();
}

function drawEffect(effect) {
  const { kind, x, y, color, facing = 1, index = 0 } = effect;
  const phase = clamp((now - effect.start) / (effect.until - effect.start), 0, 1);
  ctx.save();
  ctx.globalAlpha = kind === 'warning' ? .35 + .6 * phase : 1 - phase;
  ctx.shadowBlur = 20;
  ctx.shadowColor = color;
  if (kind === 'warning' || kind === 'seal') {
    const width = kind === 'seal' ? 90 + phase * 55 : 87 + phase * 12;
    arc(x, y, width, width * .26, 0, 0, Math.PI * 2, color, 3.5);
    arc(x, y, width * .80, width * .19, 0, 0, Math.PI * 2, '#fff8dd', 1.4);
    for (let ray = 0; ray < 8; ray++) {
      const a = ray * Math.PI / 4 + phase * .85;
      const b = a + Math.PI / 2;
      line([[x + Math.cos(a) * width, y + Math.sin(a) * width * .24], [x + Math.cos(b) * width, y + Math.sin(b) * width * .24]], color, 1.3);
    }
    if (kind === 'seal') {
      for (let j = -2; j <= 2; j++) {
        const px = x + j * 31;
        const lift = 55 + phase * 135 + Math.abs(j) * 12;
        if (index) {
          arc(px, y - lift * .44, 20 + phase * 19, lift * .62, j * .25, 0, Math.PI * 2, color, 4);
        } else {
          line([[px - j * 12, y - lift], [px, y - 10], [px + 7, y - 56]], color, 5);
          line([[px - 11 - j * 7, y - lift + 20], [px + 12 - j * 7, y - lift + 14]], '#fff8dd', 2);
        }
      }
    }
  } else if (kind === 'slash' || kind === 'trail') {
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    const wide = kind === 'trail' ? 115 : 64;
    for (let layer = 0; layer < 3; layer++) {
      arc(phase * 24 - layer * 13, layer * 6, wide + phase * 41, 43 - layer * 8, index ? .52 : -.5, -1.38, 1.25, layer ? color : '#fff8e4', 6 - layer * 1.8);
    }
  } else if (kind === 'impact') {
    ellipse(x, y, 18 * (1 - phase) + 2, 10 * (1 - phase) + 2, '#fff9e4');
    for (let j = 0; j < 10; j++) {
      const a = j * Math.PI * .73;
      const reach = (phase + .16) * (38 + (j % 3) * 19);
      const dx = Math.cos(a), dy = Math.sin(a);
      line([[x + dx * reach, y + dy * reach], [x + dx * (reach + 13), y + dy * (reach + 13)]], color, 2.5);
    }
  } else if (kind === 'damage') {
    ctx.font = '700 31px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.shadowColor = '#120e16';
    ctx.shadowBlur = 5;
    ctx.fillText(effect.label, x, y - phase * 50);
  }
  ctx.restore();
}

function drawBolt(bolt) {
  const y = floor - 109 + Math.sin(now * 26) * 9;
  ctx.save();
  ctx.translate(bolt.x, y);
  ctx.scale(bolt.facing, 1);
  const glow = ctx.createLinearGradient(-150, 0, 20, 0);
  glow.addColorStop(0, 'transparent');
  glow.addColorStop(.73, bolt.color);
  glow.addColorStop(1, '#fff9e9');
  ctx.shadowBlur = 22;
  ctx.shadowColor = bolt.color;
  line([[-143, 6], [-64, -7], [13, 0]], glow, 8);
  line([[-104, 19], [-35, 6], [20, 0]], glow, 3);
  ellipse(5, 0, 13, 6, '#fff9e9');
  ctx.restore();
}

function drawActor(fighter) {
  const { action, facing, index, x } = fighter;
  let clip = fighter.moving ? 'walk' : 'idle';
  let frame = fighter.moving ? Math.floor(fighter.walkTime * 12) : Math.floor(now * 5);
  let lean = 0;
  if (action) {
    const skill = skills[action.move];
    const phase = clamp((now - action.start) / skill.duration, 0, .999);
    clip = skill.clip;
    frame = Math.floor(phase * sprites[index].clips[clip].count);
    lean = action.move === 'dash' ? facing * Math.sin(phase * Math.PI) * .12 : 0;
  }
  const sprite = sprites[index].clips[clip];
  const side = facing > 0 ? sprites[index].right : 1 - sprites[index].right;
  const scale = (index ? 1.23 : 1.29) * sprite.scale;
  ellipse(x, floor + 4, 65, 14, '#0a151ac4');
  ellipse(x, floor + 4, 43, 10, '#0a1014a0');
  ctx.save();
  ctx.translate(x, floor);
  ctx.rotate(lean);
  if (fighter.hurtUntil > now) ctx.filter = 'brightness(1.42) saturate(.73)';
  ctx.drawImage(sprite.image, (frame % sprite.count) * 256, side * 256, 256, 256,
    -128 * scale, -sprite.pivotY * scale, 256 * scale, 256 * scale);
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, 1280, 720);
  for (const effect of effects) if (effect.kind === 'warning') drawEffect(effect);
  for (const fighter of actors) drawActor(fighter);
  for (const bolt of bolts) drawBolt(bolt);
  for (const effect of effects) if (effect.kind !== 'warning') drawEffect(effect);
}

function tick(timestamp) {
  const dt = lastTime === undefined ? 0 : Math.min(.035, (timestamp - lastTime) / 1000);
  lastTime = timestamp;
  if (!paused && !finished) step(dt);
  draw();
  frameRequest = requestAnimationFrame(tick);
}

function playerMove(move) {
  if (manual) startMove(actors[0], actors[1], move);
}

function bindControls() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  byId('mode').addEventListener('click', () => {
    manual = !manual;
    held.clear();
    touches.clear();
    if (paused && !finished) paused = false;
    syncControls();
  });
  byId('pause').addEventListener('click', () => {
    paused = !paused;
    held.clear();
    touches.clear();
    syncControls();
  });
  byId('reset').addEventListener('click', reset);
  byId('rematch').addEventListener('click', reset);
  for (const button of buttons) button.addEventListener('click', () => playerMove(button.dataset.move));
  for (const [id, direction] of [['left', -1], ['right', 1]]) {
    const button = byId(id);
    button.addEventListener('pointerdown', event => {
      button.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, direction);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => touches.delete(event.pointerId));
    }
  }
  window.addEventListener('keydown', event => {
    if (!manual || paused || finished || event.altKey || event.ctrlKey || event.metaKey) return;
    const move = keyMoves[event.code];
    if (move) {
      event.preventDefault();
      if (!event.repeat) playerMove(move);
    } else if (['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(event.code)) {
      event.preventDefault();
      held.add(event.code);
    }
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', () => { held.clear(); touches.clear(); });
  byId('mode').disabled = false;
  byId('reset').disabled = false;
  reset();
  if (reduced.matches) { paused = true; syncControls(); }
}

async function loadSprites() {
  const response = await fetch('combat.json');
  if (!response.ok) throw new Error('combat metadata');
  const data = await response.json();
  await Promise.all(data.flatMap(fighter => Object.values(fighter.clips).map(async clip => {
    const image = new Image();
    image.src = clip.file;
    await image.decode();
    clip.image = image;
  })));
  return data;
}

loadSprites().then(data => {
  sprites = data;
  bindControls();
  frameRequest = requestAnimationFrame(tick);
}).catch(error => {
  cancelAnimationFrame(frameRequest);
  announce('Không tải được sprite giao đấu. Hãy tải lại trang.');
  console.error(error);
});
