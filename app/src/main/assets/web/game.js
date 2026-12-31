/* ROB · Realm of Blocks — demo 2D canvas.
 * Perbaikan yang diminta:
 *  - Gerak maju: input (W / stick atas) memutar vektor kecepatan SETIAP frame,
 *    bukan hanya saat tombol ditekan, sehingga karakter benar-benar jalan terus.
 *  - Kamera: mengikuti pemain halus (smooth lerp) dan di-clamp ke batas dunia.
 *  - Facecam: overlay kamera depan (getUserMedia), geser / mirror / resize,
 *    tombol 📷 (G) dan rekam ⏺ (M) jadi file webm.
 */
(() => {
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = canvas.clientWidth || window.innerWidth;
  H = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

/* ---------------- Aset tekstur ---------------- */
const TEX = {};
const TEX_FILES = [
  '00_bone','01_red_item','02_green_figure','03_dark_planks','04_checker_ball',
  '05_dark_block','06_white_block','07_slime','08_stick','09_tnt',
  '10_black_block','11_cobweb','12_hotbar_slots','13_honey_drip','14_fire',
  '15_arrow_up','16_mushroom','17_bars_a','18_bars_b','19_pickaxe'
];
TEX_FILES.forEach(n => {
  const img = new Image();
  img.onload = () => { TEX[n] = img; };
  img.src = 'textures/' + n + '.jpg';
});
const tex = n => TEX[n] || null;

/* ---------------- Dunia ---------------- */
const WORLD_W = 2400, WORLD_H = 1600, TILE = 48;
const BIOMES = ['Hutan','Rimba','Sabana','Taiga','Gurun','Pantai','Padang Salju'];

const G = { running: false, dead: false, score: 0, kills: 0, items: 0, t: 0, questDone: false };
const player = {
  x: 260, y: 300, vx: 0, vy: 0, face: 1,
  hp: 100, maxhp: 100, invuln: 0, walk: 0,
  dashCd: 0, healCd: 0, shockCd: 0, dashT: 0
};
const cam = { x: 0, y: 0 };
let enemies = [], pickups = [], decor = [], floaters = [];

const PICKUP_DEFS = [
  ['16_mushroom','Jamur'], ['07_slime','Slime'], ['00_bone','Tulang'],
  ['08_stick','Tongkat'], ['19_pickaxe','Beliung'], ['09_tnt','TNT'],
  ['15_arrow_up','Panah'], ['01_red_item','Batu Merah']
];
const ENEMY_DEFS = [
  ['01_red_item','Imp Merah'], ['14_fire','Api'], ['07_slime','Slime Gelap'], ['10_black_block','Bayangan']
];

function rnd(a, b) { return a + Math.random() * (b - a); }

function seedWorld() {
  pickups = []; enemies = []; decor = []; floaters = [];
  for (let i = 0; i < 26; i++) {
    const d = PICKUP_DEFS[i % PICKUP_DEFS.length];
    pickups.push({ x: rnd(90, WORLD_W - 90), y: rnd(90, WORLD_H - 90), t: d[0], name: d[1], bob: rnd(0, 6.28) });
  }
  for (let i = 0; i < 12; i++) {
    const d = ENEMY_DEFS[i % ENEMY_DEFS.length];
    enemies.push({
      x: rnd(260, WORLD_W - 260), y: rnd(260, WORLD_H - 260),
      vx: 0, vy: 0, hp: 30, maxhp: 30, t: d[0], name: d[1],
      face: 1, hit: 0, wander: rnd(0, 6.28), speed: rnd(0.7, 1.3)
    });
  }
  const decorTex = ['09_tnt', '13_honey_drip', '03_dark_planks', '17_bars_a'];
  for (let i = 0; i < 42; i++) {
    decor.push({ x: rnd(50, WORLD_W - 50), y: rnd(50, WORLD_H - 50), t: decorTex[i % decorTex.length], s: 44 });
  }
}
seedWorld();

/* ---------------- Input keyboard ---------------- */
const keys = {};
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'dash',
  KeyQ: 'dash', KeyR: 'heal', KeyV: 'shock', KeyG: 'face', KeyM: 'rec',
  KeyE: 'interact', Escape: 'pause', KeyI: 'inv'
};
window.addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  if (!keys[k]) onPress(k);
  keys[k] = true;
});
window.addEventListener('keyup', e => {
  const k = KEYMAP[e.code];
  if (!k) return;
  keys[k] = false;
  if (k === 'sprint') player.sprint = false;
});
function onPress(k) {
  if (k === 'dash') doDash();
  else if (k === 'heal') doHeal();
  else if (k === 'shock') doShock();
  else if (k === 'face') toggleFacecam();
  else if (k === 'rec') toggleRecord();
  else if (k === 'pause') togglePause();
  else if (k === 'inv') toggleInv();
}

/* ---------------- Input joystick sentuh ---------------- */
const stick = $('stick'), knob = $('stick-knob');
const joy = { active: false, id: null, dx: 0, dy: 0, cx: 0, cy: 0 };
function stickCenter() {
  const r = stick.getBoundingClientRect();
  joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2;
}
stick.addEventListener('pointerdown', e => {
  joy.active = true; joy.id = e.pointerId; stickCenter();
  stick.setPointerCapture(e.pointerId);
  moveStick(e);
});
stick.addEventListener('pointermove', e => { if (joy.active && e.pointerId === joy.id) moveStick(e); });
function endStick(e) {
  if (e.pointerId !== joy.id) return;
  joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
  knob.style.transform = 'translate(0px,0px)';
}
stick.addEventListener('pointerup', endStick);
stick.addEventListener('pointercancel', endStick);
function moveStick(e) {
  let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
  const max = 42, len = Math.hypot(dx, dy);
  if (len > max) { dx = dx / len * max; dy = dy / len * max; }
  joy.dx = dx / max; joy.dy = dy / max;
  knob.style.transform = `translate(${dx}px,${dy}px)`;
}

/* Tombol sentuh */
const hold = id => {
  const el = $(id); if (!el) return;
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); touchAction(id, true); });
  ['pointerup','pointercancel','pointerleave'].forEach(ev =>
    el.addEventListener(ev, () => { el.classList.remove('on'); touchAction(id, false); }));
};
function touchAction(id, down) {
  if (id === 'tb-sprint') player.sprint = down;
  else if (down && id === 'tb-jump') doDash();
  else if (down && id === 'tb-fire') attack();
  else if (down && id === 'tb-place') toast('Tidak ada blok untuk dipasang di demo ini');
}
hold('tb-jump'); hold('tb-fire'); hold('tb-place'); hold('tb-sprint');

/* Klik kanvas = serang (mouse) */
canvas.addEventListener('pointerdown', e => { if (G.running && !G.dead && e.pointerType === 'mouse') attack(); });

/* ---------------- Aksi pemain ---------------- */
let attackCd = 0;
function attack() {
  if (attackCd > 0) return;
  attackCd = 0.35;
  const hm = $('hitmarker');
  hm.classList.add('on'); setTimeout(() => hm.classList.remove('on'), 90);
  beep(320, 0.06, 'square', 0.04);
  enemies.forEach(en => {
    if (en.hp <= 0) return;
    const d = Math.hypot(en.x - player.x, en.y - player.y);
    if (d < 80) damageEnemy(en, 12);
  });
}
function damageEnemy(en, dmg) {
  en.hp -= dmg; en.hit = 0.25;
  floaters.push({ x: en.x, y: en.y - 24, txt: String(dmg), t: 0.8, crit: false });
  if (en.hp <= 0) {
    G.kills++; G.score += 10;
    toast(en.name + ' dikalahkan (+10)');
    beep(520, 0.12, 'triangle', 0.06);
    en.dead = true;
  }
}
function doDash() {
  if (player.dashCd > 0 || !G.running) return;
  player.dashCd = 1.2; player.dashT = 0.18;
  let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.dx;
  let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.dy;
  const l = Math.hypot(dx, dy) || 1;
  player.vx = dx / l * 9; player.vy = dy / l * 9;
  beep(700, 0.08, 'sawtooth', 0.05);
}
function doHeal() {
  if (player.healCd > 0 || !G.running) return;
  if (player.hp >= player.maxhp) { toast('HP sudah penuh'); return; }
  player.healCd = 6;
  player.hp = Math.min(player.maxhp, player.hp + 25);
  toast('Pulih +25 HP'); beep(880, 0.15, 'sine', 0.07);
}
function doShock() {
  if (player.shockCd > 0 || !G.running) return;
  player.shockCd = 4;
  beep(180, 0.25, 'sawtooth', 0.08);
  enemies.forEach(en => {
    if (en.hp <= 0) return;
    if (Math.hypot(en.x - player.x, en.y - player.y) < 150) damageEnemy(en, 20);
  });
  floaters.push({ x: player.x, y: player.y - 40, txt: 'Gelombang!', t: 0.7, crit: true });
}

/* ---------------- Audio kecil ---------------- */
let AC = null;
function beep(freq, dur, type, vol) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.value = vol || 0.05;
    o.connect(g); g.connect(AC.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.stop(AC.currentTime + dur);
  } catch (e) { /* audio tak tersedia */ }
}

/* ---------------- Update ---------------- */
function update(dt) {
  G.t += dt;
  attackCd = Math.max(0, attackCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.healCd = Math.max(0, player.healCd - dt);
  player.shockCd = Math.max(0, player.shockCd - dt);
  player.dashT = Math.max(0, player.dashT - dt);

  /* Vektor input: keyboard + joystick. Ini inti perbaikan "karakter maju":
     kecepatan dihitung ulang tiap frame dari state tombol, bukan event sekali. */
  let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.dx;
  let iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.dy;
  const il = Math.hypot(ix, iy);
  if (il > 1) { ix /= il; iy /= il; }
  const speed = player.sprint ? 4.6 : 3.0;
  if (player.dashT <= 0) {
    player.vx += (ix * speed - player.vx) * Math.min(1, dt * 10);
    player.vy += (iy * speed - player.vy) * Math.min(1, dt * 10);
  }
  player.x += player.vx;
  player.y += player.vy;
  player.x = Math.max(24, Math.min(WORLD_W - 24, player.x));
  player.y = Math.max(24, Math.min(WORLD_H - 24, player.y));
  if (Math.abs(ix) > 0.15) player.face = ix > 0 ? 1 : -1;
  if (il > 0.2) player.walk += dt * 10;

  /* Mob: kejar pemain saat dekat, kalau tidak berkeliaran */
  enemies.forEach(en => {
    if (en.dead) return;
    en.hit = Math.max(0, en.hit - dt);
    const d = Math.hypot(en.x - player.x, en.y - player.y);
    let dx = 0, dy = 0;
    if (d < 230) { dx = (player.x - en.x) / d; dy = (player.y - en.y) / d; }
    else { en.wander += dt; dx = Math.cos(en.wander * 0.7); dy = Math.sin(en.wander * 0.7); }
    en.vx += (dx * en.speed - en.vx) * Math.min(1, dt * 4);
    en.vy += (dy * en.speed - en.vy) * Math.min(1, dt * 4);
    en.x += en.vx; en.y += en.vy;
    en.x = Math.max(20, Math.min(WORLD_W - 20, en.x));
    en.y = Math.max(20, Math.min(WORLD_H - 20, en.y));
    if (Math.abs(en.vx) > 0.1) en.face = en.vx > 0 ? 1 : -1;
    if (d < 30 && player.invuln <= 0) {
      player.hp -= 8; player.invuln = 1.0;
      $('vignette').classList.add('on');
      setTimeout(() => $('vignette').classList.remove('on'), 220);
      beep(140, 0.15, 'sawtooth', 0.08);
      floaters.push({ x: player.x, y: player.y - 30, txt: '-8', t: 0.8, crit: true });
      if (player.hp <= 0) die();
    }
  });
  enemies = enemies.filter(en => !en.dead);

  /* Ambil barang */
  pickups.forEach(p => {
    p.bob += dt * 3;
    if (p.taken) return;
    if (Math.hypot(p.x - player.x, p.y - player.y) < 30) {
      p.taken = true; G.items++; G.score += 5;
      toast(p.name + ' diambil (+5)');
      beep(660, 0.09, 'sine', 0.06);
      updateQuest();
    }
  });
  pickups = pickups.filter(p => !p.taken);

  /* Floaters */
  floaters.forEach(f => { f.t -= dt; f.y -= dt * 22; });
  floaters = floaters.filter(f => f.t > 0);

  /* Kamera mengikuti pemain (smooth) + clamp */
  const tx = Math.max(0, Math.min(WORLD_W - W, player.x - W / 2));
  const ty = Math.max(0, Math.min(WORLD_H - H, player.y - H / 2));
  cam.x += (tx - cam.x) * Math.min(1, dt * 6);
  cam.y += (ty - cam.y) * Math.min(1, dt * 6);

  updateHud();
}

function die() {
  G.dead = true; G.running = false;
  $('death-score').textContent = G.score;
  $('death-kills').textContent = G.kills;
  $('death-screen').classList.remove('hidden');
}

/* ---------------- Render ---------------- */
function render() {
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(0, 0, W, H);

  /* Tanah */
  const x0 = Math.floor(cam.x / TILE), y0 = Math.floor(cam.y / TILE);
  const x1 = Math.ceil((cam.x + W) / TILE), y1 = Math.ceil((cam.y + H) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const gx = tx * TILE - cam.x, gy = ty * TILE - cam.y;
      const even = (tx + ty) & 1;
      ctx.fillStyle = even ? '#12202a' : '#0f1a23';
      ctx.fillRect(gx, gy, TILE, TILE);
    }
  }
  /* Batas dunia */
  ctx.strokeStyle = 'rgba(255,207,77,.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-cam.x, -cam.y, WORLD_W, WORLD_H);

  /* Dekorasi */
  decor.forEach(d => {
    const img = tex(d.t);
    const sx = d.x - cam.x, sy = d.y - cam.y;
    if (sx < -60 || sy < -60 || sx > W + 60 || sy > H + 60) return;
    if (img) ctx.drawImage(img, sx - d.s / 2, sy - d.s / 2, d.s, d.s);
    else { ctx.fillStyle = '#33414f'; ctx.fillRect(sx - 18, sy - 18, 36, 36); }
  });

  /* Barang */
  pickups.forEach(p => {
    const sx = p.x - cam.x, sy = p.y - cam.y + Math.sin(p.bob) * 4;
    if (sx < -50 || sy < -50 || sx > W + 50 || sy > H + 50) return;
    const img = tex(p.t);
    if (img) ctx.drawImage(img, sx - 15, sy - 15, 30, 30);
    else { ctx.fillStyle = '#ffcf4d'; ctx.fillRect(sx - 10, sy - 10, 20, 20); }
  });

  /* Musuh */
  enemies.forEach(en => {
    const sx = en.x - cam.x, sy = en.y - cam.y;
    if (sx < -60 || sy < -60 || sx > W + 60 || sy > H + 60) return;
    const img = tex(en.t);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(en.face, 1);
    if (img) ctx.drawImage(img, -18, -18, 36, 36);
    else { ctx.fillStyle = '#e04a4a'; ctx.fillRect(-14, -14, 28, 28); }
    ctx.restore();
    if (en.hit > 0) {
      ctx.fillStyle = 'rgba(224,74,74,.25)';
      ctx.fillRect(sx - 18, sy - 18, 36, 36);
    }
    if (en.hp < en.maxhp) {
      ctx.fillStyle = '#000'; ctx.fillRect(sx - 16, sy - 28, 32, 5);
      ctx.fillStyle = '#e04a4a'; ctx.fillRect(sx - 16, sy - 28, 32 * (en.hp / en.maxhp), 5);
    }
  });

  /* Pemain (flip mengikuti arah hadap) */
  const px = player.x - cam.x, py = player.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(px, py + 26, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  const pImg = tex('02_green_figure');
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(player.face, 1);
  const bob = Math.sin(player.walk) * 2;
  if (pImg) ctx.drawImage(pImg, -18, -34 + bob, 36, 68);
  else { ctx.fillStyle = '#57d072'; ctx.fillRect(-14, -30, 28, 56); }
  ctx.restore();
  if (player.invuln > 0) {
    ctx.strokeStyle = 'rgba(255,91,91,.7)';
    ctx.strokeRect(px - 20, py - 38, 40, 76);
  }

  /* Angka damage melayang */
  floaters.forEach(f => {
    ctx.font = f.crit ? 'bold 16px monospace' : '13px monospace';
    ctx.fillStyle = f.crit ? '#ff6b6b' : '#ffde59';
    ctx.textAlign = 'center';
    ctx.fillText(f.txt, f.x - cam.x, f.y - cam.y);
  });

  drawMinimap();
}

function drawMinimap() {
  const mm = $('minimap'); if (!mm) return;
  const m = mm.getContext('2d');
  m.fillStyle = '#101820'; m.fillRect(0, 0, 128, 128);
  const sx = 128 / WORLD_W, sy = 128 / WORLD_H;
  pickups.forEach(p => { m.fillStyle = '#ffcf4d'; m.fillRect(p.x * sx - 1, p.y * sy - 1, 2, 2); });
  enemies.forEach(en => { m.fillStyle = '#ff5b5b'; m.fillRect(en.x * sx - 1.5, en.y * sy - 1.5, 3, 3); });
  m.fillStyle = '#ffffff';
  m.beginPath();
  m.arc(player.x * sx, player.y * sy, 2.5, 0, Math.PI * 2);
  m.fill();
}

/* ---------------- HUD ---------------- */
function updateHud() {
  const hpPct = Math.max(0, player.hp / player.maxhp) * 100;
  $('bar-hp').style.width = hpPct + '%';
  $('hp-txt').textContent = Math.ceil(Math.max(0, player.hp)) + '/' + player.maxhp;
  $('bar-mp').style.width = '70%';
  $('bar-sp').style.width = (player.sprint ? 90 : 45) + '%';
  $('bar-xp').style.width = (G.score % 100) + '%';
  $('lvl-num').textContent = 1 + Math.floor(G.score / 100);
  $('coords').textContent = Math.round(player.x) + ', ' + Math.round(player.y);
  const biome = BIOMES[Math.floor(player.x / WORLD_W * BIOMES.length)];
  $('biome').textContent = biome;

  $('skills').querySelectorAll('.skill').forEach(el => {
    const k = el.dataset.skill;
    const cd = k === 'dash' ? player.dashCd : k === 'heal' ? player.healCd : player.shockCd;
    const max = k === 'dash' ? 1.2 : k === 'heal' ? 6 : 4;
    el.querySelector('i').style.height = (cd > 0 ? (cd / max) * 100 : 0) + '%';
  });
}

function updateQuest() {
  const q = $('quest-text');
  if (!G.questDone && G.items >= 10) {
    G.questDone = true;
    q.textContent = 'Misi selesai: 10 barang terkumpul!';
    q.classList.add('done');
    banner('MISI SELESAI');
  } else if (!G.questDone) {
    q.textContent = 'Kumpulkan 10 barang (' + G.items + '/10)';
  }
}

/* Hotbar */
(function buildHotbar() {
  const bar = $('hotbar');
  const items = ['19_pickaxe','09_tnt','16_mushroom','07_slime','00_bone','08_stick','15_arrow_up','01_red_item','14_fire'];
  items.forEach((t, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot' + (i === 0 ? ' sel' : '');
    const img = document.createElement('img');
    img.src = 'textures/' + t + '.jpg'; img.alt = t;
    const n = document.createElement('span'); n.className = 'n'; n.textContent = i + 1;
    slot.appendChild(img); slot.appendChild(n);
    slot.addEventListener('click', () => {
      bar.querySelectorAll('.slot').forEach(s => s.classList.remove('sel'));
      slot.classList.add('sel');
      const lab = $('slot-label');
      lab.textContent = t.replace(/_/g, ' ');
      lab.classList.add('show');
      setTimeout(() => lab.classList.remove('show'), 900);
    });
    bar.appendChild(slot);
  });
})();

/* ---------------- Toast & banner ---------------- */
function toast(msg) {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}
function banner(txt) {
  const b = $('banner');
  b.textContent = txt; b.classList.add('on');
  setTimeout(() => b.classList.remove('on'), 1600);
}

/* ---------------- Facecam + rekam ---------------- */
const fc = { open: false, stream: null, recording: false, rec: null, chunks: [], mirror: false, big: false, offX: 0, offY: 0 };
const fcEl = $('facecam'), fcVideo = $('fc-video'), fcBadge = $('fc-rec-badge');

async function toggleFacecam() {
  if (fc.open) { stopCam(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Facecam tidak didukung WebView/browser ini');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    fc.stream = stream; fc.open = true;
    fcVideo.srcObject = stream;
    fcEl.classList.remove('hidden');
    $('btn-facecam').classList.add('on');
    toast('Facecam aktif — geser, klik ⇄ untuk mirror, dobel-klik untuk ubah ukuran');
  } catch (err) {
    toast('Kamera ditolak/tidak tersedia: izinkan kamera saat diminta');
  }
}
function stopCam() {
  if (fc.recording) toggleRecord();
  if (fc.stream) { fc.stream.getTracks().forEach(t => t.stop()); fc.stream = null; }
  fc.open = false;
  fcVideo.srcObject = null;
  fcEl.classList.add('hidden');
  $('btn-facecam').classList.remove('on');
}

/* Geser panel facecam */
let drag = null;
fcEl.addEventListener('pointerdown', e => {
  if (e.target.id === 'fc-mirror') return;
  drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: fcEl.offsetLeft, oy: fcEl.offsetTop };
  fcEl.classList.add('dragging');
  fcEl.setPointerCapture(e.pointerId);
});
fcEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  fcEl.style.right = 'auto'; fcEl.style.bottom = 'auto';
  fcEl.style.left = Math.max(4, drag.ox + e.clientX - drag.sx) + 'px';
  fcEl.style.top = Math.max(4, drag.oy + e.clientY - drag.sy) + 'px';
});
['pointerup','pointercancel'].forEach(ev => fcEl.addEventListener(ev, () => {
  drag = null; fcEl.classList.remove('dragging');
}));
fcEl.addEventListener('dblclick', () => {
  fc.big = !fc.big;
  fcEl.classList.toggle('big', fc.big);
});
$('fc-mirror').addEventListener('click', e => {
  e.stopPropagation();
  fc.mirror = !fc.mirror;
  fcEl.classList.toggle('mirror', fc.mirror);
});

function toggleRecord() {
  if (!fc.open) { toast('Nyalakan facecam (📷 / G) dulu sebelum merekam'); return; }
  if (fc.recording) { fc.rec.stop(); return; }
  if (typeof MediaRecorder === 'undefined') { toast('Perekaman tidak tersedia di perangkat ini'); return; }
  const mime = ['video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  try {
    fc.rec = new MediaRecorder(fc.stream, mime ? { mimeType: mime } : undefined);
  } catch (e) { toast('Perekaman gagal dimulai'); return; }
  fc.chunks = [];
  fc.rec.ondataavailable = e => { if (e.data && e.data.size) fc.chunks.push(e.data); };
  fc.rec.onstop = async () => {
    fc.recording = false;
    fcBadge.classList.remove('on');
    $('btn-rec').classList.remove('on');
    const blob = new Blob(fc.chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    $('rec-video').src = url;
    $('rec-download').href = url;
    $('rec-screen').classList.remove('hidden');
    /* Di APK: serahkan byte ke MainActivity agar tersimpan ke Movies/ROB */
    try {
      const buf = await blob.arrayBuffer();
      if (window.RobBridge && RobBridge.saveWebm) RobBridge.saveWebm(new Uint8Array(buf));
    } catch (e) { /* di browser cukup pakai tombol Simpan Video */ }
  };
  fc.rec.start(250);
  fc.recording = true;
  fcBadge.classList.add('on');
  $('btn-rec').classList.add('on');
  toast('Merekam… tekan ⏺ lagi untuk berhenti');
}

/* Hook tombol HUD */
$('btn-facecam').addEventListener('click', toggleFacecam);
$('btn-rec').addEventListener('click', toggleRecord);
$('btn-menu').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('rec-close').addEventListener('click', () => $('rec-screen').classList.add('hidden'));
$('btn-inv').addEventListener('click', toggleInv);
$('btn-inv-close').addEventListener('click', () => $('inv-screen').classList.add('hidden'));
document.querySelectorAll('#skills .skill').forEach(el => {
  el.addEventListener('click', () => {
    const k = el.dataset.skill;
    if (k === 'dash') doDash(); else if (k === 'heal') doHeal(); else doShock();
  });
});

function togglePause() {
  if (!G.running && !G.dead) return;
  const scr = $('pause-screen');
  const open = scr.classList.contains('hidden');
  scr.classList.toggle('hidden', !open);
  G.running = open;
}
function toggleInv() {
  const scr = $('inv-screen');
  const open = scr.classList.contains('hidden');
  scr.classList.toggle('hidden', !open);
  if (open) {
    $('inv-grid').innerHTML = '';
    PICKUP_DEFS.forEach(d => {
      const el = document.createElement('div'); el.className = 'ig';
      const img = document.createElement('img'); img.src = 'textures/' + d[0] + '.jpg';
      const n = document.createElement('span'); n.className = 'n'; n.textContent = '×' + Math.floor(Math.random() * 3);
      el.appendChild(img); el.appendChild(n);
      $('inv-grid').appendChild(el);
    });
    $('craft-list').innerHTML =
      '<div class="stat-row"><span>Skor</span><b>' + G.score + '</b></div>' +
      '<div class="stat-row"><span>Barang</span><b>' + G.items + '</b></div>' +
      '<div class="stat-row"><span>Mob dikalahkan</span><b>' + G.kills + '</b></div>' +
      '<div class="stat-row"><span>Level</span><b>' + (1 + Math.floor(G.score / 100)) + '</b></div>';
  }
}

/* ---------------- Layar mulai / simpan ---------------- */
function show(el, on) { $(el).classList.toggle('hidden', !on); }
function startGame(load) {
  if (load) {
    try {
      const s = JSON.parse(localStorage.getItem('rob_save') || 'null');
      if (s) {
        player.x = s.x; player.y = s.y; player.hp = s.hp;
        G.score = s.score || 0; G.kills = s.kills || 0; G.items = s.items || 0;
      }
    } catch (e) {}
  }
  show('start-screen', false);
  show('pause-screen', false);
  show('death-screen', false);
  $('hud').classList.remove('hidden');
  if (matchMedia('(pointer:coarse)').matches) $('touch').classList.remove('hidden');
  G.dead = false; G.running = true;
  banner('ROB · Realm of Blocks');
  updateQuest();
}
$('btn-new').addEventListener('click', () => { seedWorld(); Object.assign(player, { x: 260, y: 300, hp: 100 }); G.score = 0; G.kills = 0; G.items = 0; G.questDone = false; startGame(false); });
$('btn-continue').addEventListener('click', () => startGame(true));
$('btn-howto').addEventListener('click', () => $('howto').classList.toggle('hidden'));
$('btn-credits').addEventListener('click', () => $('credits').classList.toggle('hidden'));
$('btn-quit').addEventListener('click', () => {
  G.running = false;
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  show('pause-screen', false);
  show('start-screen', true);
});
$('btn-save').addEventListener('click', () => {
  localStorage.setItem('rob_save', JSON.stringify({
    x: player.x, y: player.y, hp: player.hp, score: G.score, kills: G.kills, items: G.items
  }));
  toast('Permainan disimpan');
});
$('btn-respawn').addEventListener('click', () => {
  player.hp = player.maxhp; player.x = 260; player.y = 300; player.invuln = 1;
  show('death-screen', false);
  G.dead = false; G.running = true;
});

/* ---------------- Loading ---------------- */
let prog = 0;
const loadTimer = setInterval(() => {
  prog += Math.random() * 18;
  if (prog >= 100) {
    prog = 100; clearInterval(loadTimer);
    setTimeout(() => { show('loading', false); show('start-screen', true); }, 250);
  }
  $('load-fill').style.width = prog + '%';
}, 120);

/* ---------------- Loop utama ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (G.running && !G.dead) update(dt);
  render();
}
requestAnimationFrame(frame);

})();
