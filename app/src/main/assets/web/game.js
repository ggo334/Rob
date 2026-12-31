/* ROB · Realm of Blocks — versi 3D (Three.js, first-person).
 * Perbaikan inti:
 *  - Maju (W / joystick atas) bergerak searah hadap kamera, kecepatan
 *    dihitung tiap frame (bukan event sekali) → karakter benar-benar jalan.
 *  - Kamera first-person mengikuti kepala pemain; drag di layar kanan /
 *    mouse memutar pandangan (yaw + pitch).
 *  - Facecam overlay + perekam webm tetap jalan di atas WebGL.
 */
(() => {
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('game');

/* ================= Util UI ================= */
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
  } catch (e) {}
}
/* Efek suara paket Luanti (CC BY-SA 3.0) */
const SFX = {};
function sfx(name) {
  try {
    let a = SFX[name];
    if (!a) { a = SFX[name] = new Audio('sounds/' + name + '.ogg'); a.volume = 0.45; }
    a.currentTime = 0; a.play().catch(() => {});
  } catch (e) {}
}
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
function show(el, on) { $(el).classList.toggle('hidden', !on); }

/* ================= Pelaporan error (debug di layar) ================= */
const dbgBox = document.createElement('div');
dbgBox.id = 'dbg-err';
dbgBox.style.cssText = 'position:fixed;left:4px;right:4px;bottom:4px;z-index:99999;' +
  'background:rgba(120,0,0,.92);color:#fff;font:11px monospace;padding:6px;' +
  'white-space:pre-wrap;display:none;max-height:40%;overflow:auto';
document.addEventListener('DOMContentLoaded', () => document.body.appendChild(dbgBox));
function dbg(msg) {
  dbgBox.style.display = 'block';
  dbgBox.textContent += msg + '\n';
}
window.addEventListener('error', e => {
  const msg = e.message || '';
  /* Android WebView menutup detail error lintas-file dengan pesan kosong "Script error." — abaikan yang tanpa lokasi */
  if (msg === 'Script error.' && !e.filename && !(e.error && e.error.stack)) return;
  const st = e.error && e.error.stack ? ' | ' + String(e.error.stack).split('\n').slice(0, 2).join(' ') : '';
  dbg('JS: ' + msg + ' @ ' + (e.filename || '') + ':' + (e.lineno || '') + st);
});
window.addEventListener('unhandledrejection', e => {
  const m = e.reason && e.reason.message ? e.reason.message : String(e.reason || '');
  if (!m || m === 'Script error.') return;
  dbg('Promise: ' + m);
});

/* ================= Three.js ================= */
let renderer, scene, camera, raycaster;
if (typeof THREE === 'undefined') {
  dbg('Library 3D gagal dimuat (lib/three.min.js tidak terbaca) — HUD & facecam tetap berjalan.');
}
const boxGeo = typeof THREE !== 'undefined' ? new THREE.BoxGeometry(1, 1, 1) : null;

const texLoader = new THREE.TextureLoader();
texLoader.crossOrigin = null; /* null = TIDAK memakai atribut CORS; wajib untuk aset file:///android_asset */
function loadTex(texName, onOK) {
  const url = (window.ROB_TEX && ROB_TEX[texName]) || ('textures/' + texName + '.jpg');
  const t = texLoader.load(url,
    () => { if (onOK) onOK(t); },
    undefined,
    () => dbg('Tekstur gagal dimuat: ' + texName + ' (memakai warna cadangan)'));
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  return t;
}

function makeRenderer() {
  const common = { canvas, antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false };
  try { return new THREE.WebGLRenderer(common); }
  catch (e) { dbg('WebGL2 gagal: ' + e.message + ' — mencoba WebGL1'); }
  const ctx = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  if (ctx) return new THREE.WebGLRenderer(Object.assign({}, common, { context: ctx }));
  throw new Error('WebGL tidak tersedia di WebView perangkat ini');
}
function initThree() {
  try { renderer = makeRenderer(); }
  catch (e) { dbg('Renderer: ' + e.message); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x86b4e6);
  scene.fog = new THREE.Fog(0x86b4e6, 24, 90);
  renderer.setClearColor(0x86b4e6, 1);
  camera = new THREE.PerspectiveCamera(74, 1, 0.1, 240);
  camera.rotation.order = 'YXZ';
  raycaster = new THREE.Raycaster();
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4a6b3a, 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2cc, 1.8);
  sun.position.set(35, 60, 25);
  scene.add(sun);

  buildTerrain();
  spawnEntities();
  setupHand();
  onResize();
  window.addEventListener('resize', onResize);
}
function onResize() {
  if (!renderer) return;
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

/* ================= Dunia balok ================= */
const CS = 40, HALF = CS / 2;
const pools = {};
const colH = new Map();

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function smooth(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function groundH(x, z) {
  const n = smooth(x * 0.18, z * 0.18);
  return 2 + Math.floor(n * 7);
}
const key = (x, z) => x + ',' + z;

function makePool(name, texName, fallbackHex, cap, opts) {
  const mat = new THREE.MeshLambertMaterial(Object.assign({ color: fallbackHex }, opts || {}));
  loadTex(texName, t => { mat.map = t; mat.color.setHex(0xffffff); mat.needsUpdate = true; });
  const mesh = new THREE.InstancedMesh(boxGeo, mat, cap);
  mesh.frustumCulled = false;
  mesh.count = cap;
  scene.add(mesh);
  const rec = Array.from({ length: cap }, () => ({ x: 0, y: -999, z: 0, used: false }));
  pools[name] = { mesh, rec, cap, next: 0 };
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, zero);
  return pools[name];
}
const dummy = new THREE.Object3D();
function showBlock(pool, x, y, z) {
  for (let k = 0; k < pool.cap; k++) {
    const i = (pool.next + k) % pool.cap;
    if (!pool.rec[i].used) {
      pool.rec[i] = { x, y, z, used: true };
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pool.mesh.setMatrixAt(i, dummy.matrix);
      pool.mesh.instanceMatrix.needsUpdate = true;
      pool.next = (i + 1) % pool.cap;
      return i;
    }
  }
  return -1;
}
function hideBlock(pool, id) {
  pool.rec[id].used = false;
  pool.rec[id].y = -999;
  pool.mesh.setMatrixAt(id, new THREE.Matrix4().makeScale(0, 0, 0));
  pool.mesh.instanceMatrix.needsUpdate = true;
}

function buildTerrain() {
  makePool('top', 'lu_grass_side', 0x57a83c, 1800, { alphaTest: 0.68 });
  makePool('dirt', 'lu_dirt', 0x8a5a33, 5000);
  makePool('stone', 'lu_stone', 0x9099a4, 14000);
  /* balok yang bisa dipasang pemain (aset Luanti) */
  makePool('wood', 'lu_planks', 0xa8763a, 500);
  makePool('leaves', 'lu_leaves', 0x4f9e46, 600, { alphaTest: 0.68 });
  makePool('sand', 'lu_sand', 0xd8c27a, 400);
  makePool('brick', 'lu_brick', 0xb0553f, 400);
  makePool('mese', 'lu_mese', 0x8fd8d0, 250);
  for (let z = -HALF; z < HALF; z++) {
    for (let x = -HALF; x < HALF; x++) {
      const h = groundH(x, z);
      colH.set(key(x, z), h);
      for (let y = 0; y < h; y++) {
        const pool = y === h - 1 ? pools.top : (y >= h - 3 ? pools.dirt : pools.stone);
        showBlock(pool, x, y, z);
      }
    }
  }
  /* beberapa pohon dan dekorasi blok */
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(hash(i, 1) * (CS - 8)) - HALF + 4;
    const z = Math.floor(hash(i, 2) * (CS - 8)) - HALF + 4;
    const h = colH.get(key(x, z));
    showBlock(pools.wood, x, h, z);
    showBlock(pools.wood, x, h + 1, z);
    showBlock(pools.leaves, x, h + 2, z);
    showBlock(pools.leaves, x + 1, h + 2, z);
    showBlock(pools.leaves, x - 1, h + 2, z);
    showBlock(pools.leaves, x, h + 2, z + 1);
    showBlock(pools.leaves, x, h + 2, z - 1);
  }
}
function surfaceY(x, z) {
  const cx = Math.round(x), cz = Math.round(z);
  const h = colH.get(key(cx, cz));
  return h === undefined ? 0 : h;
}

/* ================= Pemain ================= */
const G = { running: false, dead: false, score: 0, kills: 0, items: 0, questDone: false, t: 0 };
let selBlock = 'stone'; /* balok aktif dari hotbar untuk tombol ＋ */
let selWeapon = 'pick_steel'; /* senjata/alat aktif dari hotbar */
let meleeCd = 0, arrowCd = 0;
const WEAPONS = {
  pick_steel:   { kind: 'tool',  dmg: 0,  label: 'Beliung Baja' },
  sword_wood:   { kind: 'sword', dmg: 9,  label: 'Pedang Kayu' },
  sword_stone:  { kind: 'sword', dmg: 14, label: 'Pedang Batu' },
  sword_bronze: { kind: 'sword', dmg: 20, label: 'Pedang Perunggu' },
  sword_steel:  { kind: 'sword', dmg: 27, label: 'Pedang Baja' },
  sword_mese:   { kind: 'sword', dmg: 36, label: 'Pedang Mese' },
  sword_diamond:{ kind: 'sword', dmg: 46, label: 'Pedang Berlian' },
  bow:          { kind: 'bow',   dmg: 18, label: 'Busur Panah' }
};
const player = {
  pos: new THREE.Vector3(0, 0, 0),
  vel: new THREE.Vector3(),
  yaw: 0, pitch: 0, onGround: true,
  hp: 100, maxhp: 100, invuln: 0,
  dashCd: 0, healCd: 0, shockCd: 0, dashT: 0, sprint: false, walkPhase: 0
};
function respawn() {
  /* cari kolom terendah di sekitar titik awal agar tidak muncul di dalam bukit */
  let bx = 0, bz = 0, best = Infinity;
  for (let r = 0; r <= 8; r += 2) {
    for (let a = 0; a < 24; a++) {
      const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
      const h = surfaceY(x, z);
      if (h < best) { best = h; bx = x; bz = z; }
    }
  }
  player.pos.set(bx, surfaceY(bx, bz) + 0.05, bz);
  player.vel.set(0, 0, 0);
  player.yaw = Math.PI * 0.25; player.pitch = 0;
  player.hp = player.maxhp; player.invuln = 1;
}

/* ================= Input ================= */
const keys = {};
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump',
  KeyQ: 'dash', KeyR: 'heal', KeyV: 'shock', KeyG: 'face', KeyM: 'rec',
  Escape: 'pause', KeyI: 'inv'
};
window.addEventListener('keydown', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!keys[k]) onPress(k);
  keys[k] = true;
});
window.addEventListener('keyup', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  keys[k] = false;
  if (k === 'sprint') player.sprint = false;
});
function onPress(k) {
  if (k === 'jump' || k === 'dash') doDash();
  else if (k === 'heal') doHeal();
  else if (k === 'shock') doShock();
  else if (k === 'face') toggleFacecam();
  else if (k === 'rec') toggleRecord();
  else if (k === 'pause') togglePause();
  else if (k === 'inv') toggleInv();
}

/* Joystick kiri */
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

/* Drag pandangan di kanvas (selain joystick/tombol) */
const look = { active: false, id: null, lx: 0, ly: 0, moved: false };
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45) return; // area joystick
  look.active = true; look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY; look.moved = false;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!look.active || e.pointerId !== look.id) return;
  const dx = e.clientX - look.lx, dy = e.clientY - look.ly;
  look.lx = e.clientX; look.ly = e.clientY;
  if (Math.abs(dx) + Math.abs(dy) > 3) look.moved = true;
  player.yaw -= dx * 0.0035;
  player.pitch -= dy * 0.0033;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});
function endLook(e) {
  if (!look.active || e.pointerId !== look.id) return;
  look.active = false;
  if (!look.moved && e.pointerType === 'mouse') fireAction();
}
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', () => { look.active = false; });
canvas.addEventListener('contextmenu', e => { e.preventDefault(); placeBlock(); });

/* Tombol sentuh */
function hold(id, down, up) {
  const el = $(id); if (!el) return;
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); down && down(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
    el.addEventListener(ev, () => { el.classList.remove('on'); up && up(); }));
}
hold('tb-jump', doDash);
hold('tb-fire', fireAction);
hold('tb-place', placeBlock);
hold('tb-sprint', () => player.sprint = true, () => player.sprint = false);

/* ================= Aksi ================= */
function doDash() {
  if (player.dashCd > 0 || !G.running) return;
  if (!player.onGround) return;
  player.dashCd = 1.2;
  player.vel.y = 7.6; player.onGround = false;
  beep(520, 0.09, 'square', 0.05);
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
    if (en.pos.distanceTo(player.pos) < 7) damageEnemy(en, 20);
  });
  toast('Gelombang kejut!');
}

/* Raycast blok tengah layar */
function castBlock() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const meshes = Object.values(pools).map(p => p.mesh);
  const hits = raycaster.intersectObjects(meshes, false);
  return hits.length ? hits[0] : null;
}
function poolOf(mesh) {
  for (const k in pools) if (pools[k].mesh === mesh) return pools[k];
  return pools.stone;
}
function breakBlock() {
  if (!G.running || G.dead) return;
  const hit = castBlock();
  if (!hit || hit.distance > 9) return;
  const pool = poolOf(hit.object);
  const rec = pool.rec[hit.instanceId];
  if (!rec || !rec.used) return;
  hideBlock(pool, hit.instanceId);
  if (rec.y === (colH.get(key(rec.x, rec.z)) | 0) - 1) colH.set(key(rec.x, rec.z), Math.max(1, (colH.get(key(rec.x, rec.z)) | 0) - 1));
  if (pool === pools.leaves) sfx('leaves');
  else if (pool === pools.wood) sfx('wood');
  else if (pool === pools.top || pool === pools.dirt) sfx('grass');
  else sfx('stone');
  handSwing = 0.12;
  floatText(rec.x, rec.y + 1, rec.z, '−1');
}
function placeBlock() {
  if (!G.running || G.dead) return;
  const hit = castBlock();
  if (!hit || hit.distance > 9) return;
  const n = hit.face.normal;
  const x = Math.round(hit.point.x - n.x * 0.5);
  const y = Math.round(hit.point.y - n.y * 0.5);
  const z = Math.round(hit.point.z - n.z * 0.5);
  /* jangan tempatkan di dalam tubuh pemain */
  const dx = x - player.pos.x, dz = z - player.pos.z;
  if (Math.abs(dx) < 0.9 && Math.abs(dz) < 0.9 && y >= player.pos.y - 1 && y <= player.pos.y + 2) return;
  const pool = pools[selBlock] || pools.stone;
  const id = showBlock(pool, x, y, z);
  if (id < 0) { toast('Persediaan balok penuh di dunia ini'); return; }
  sfx('place');
}

/* ================= Senjata ================= */
function fireAction() {
  if (!G.running || G.dead) return;
  const w = WEAPONS[selWeapon];
  if (w && w.kind === 'sword') meleeAttack(w.dmg);
  else if (w && w.kind === 'bow') shootArrow();
  else breakBlock();
}
function meleeAttack(dmg) {
  if (meleeCd > 0) return;
  meleeCd = 0.35;
  handSwing = 0.18;
  sfx('wood');
  let best = null, bd = 4.6;
  enemies.forEach(en => {
    if (en.dead) return;
    const d = en.obj.position.distanceTo(player.pos);
    if (d < bd) { bd = d; best = en; }
  });
  if (best) {
    damageEnemy(best, dmg);
    const dir = best.obj.position.clone().sub(player.pos).setY(0).normalize();
    best.obj.position.addScaledVector(dir, 0.7);
  } else {
    breakBlock(); /* tidak ada mob: pakai sebagai beliung */
  }
}
let arrows = [];
function shootArrow() {
  if (arrowCd > 0) return;
  arrowCd = 0.55;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const s = makeSprite('15_arrow_up', 0.55, 0xdddddd);
  s.position.copy(camera.position).addScaledVector(dir, 0.6);
  scene.add(s);
  arrows.push({ obj: s, vel: dir.clone().multiplyScalar(17), life: 2.4 });
  sfx('stone');
}
function eatFood(it) {
  if (!G.running) return;
  if (player.hp >= player.maxhp) { toast('HP sudah penuh'); return; }
  player.hp = Math.min(player.maxhp, player.hp + 20);
  toast(it.label + ' dimakan (+20 HP)');
  sfx('pickup');
}

/* ================= Mob & barang ================= */
let enemies = [], pickups = [], floaters = [];
function makeSprite(texName, scale, fallbackHex) {
  const mat = new THREE.SpriteMaterial({ color: fallbackHex, transparent: true, depthWrite: false });
  loadTex(texName, t => { mat.map = t; mat.color.setHex(0xffffff); mat.needsUpdate = true; });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, scale, 1);
  return s;
}
const ENEMY_TEX = [
  ['lu_coal', 'Golem Bara', 0x4a4a4a, 20, 1.35, 1.00],
  ['lu_iron', 'Golem Besi', 0xb08a6a, 32, 1.05, 1.15],
  ['lu_mese_crystal', 'Penjaga Mese', 0x66e0c8, 48, 0.85, 1.30],
  ['lu_diamond', 'Hantu Berlian', 0x7fd8e8, 60, 1.25, 1.25]
];
function makeEnemy(def, x, z) {
  const [tn, label, col, hp, sp, sc] = def;
  const s = makeSprite(tn, sc, col);
  s.position.set(x, surfaceY(x, z) + 0.7, z);
  const bgMat = new THREE.SpriteMaterial({ color: 0x1a1a1a, transparent: true, depthWrite: false, opacity: 0.85 });
  const fgMat = new THREE.SpriteMaterial({ color: 0xff5050, transparent: true, depthWrite: false });
  const bgS = new THREE.Sprite(bgMat); bgS.scale.set(0.95, 0.10, 1);
  const fgS = new THREE.Sprite(fgMat); fgS.center.set(0, 0.5); fgS.scale.set(0.88, 0.06, 1); fgS.position.x = -0.44;
  const bar = new THREE.Group(); bar.add(bgS); bar.add(fgS); bar.position.y = sc * 0.75 + 0.28;
  s.add(bar);
  scene.add(s);
  enemies.push({ obj: s, hp, maxHp: hp, speed: sp + Math.random() * 0.25, hit: 0, dead: false, name: label, barFg: fgS });
}
function spawnEnemyNear() {
  const def = ENEMY_TEX[Math.floor(Math.random() * ENEMY_TEX.length)];
  const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 10;
  let x = Math.round(player.pos.x + Math.cos(a) * r);
  let z = Math.round(player.pos.z + Math.sin(a) * r);
  x = Math.max(-HALF + 2, Math.min(HALF - 2, x));
  z = Math.max(-HALF + 2, Math.min(HALF - 2, z));
  makeEnemy(def, x, z);
}
function spawnEntities() {
  for (let i = 0; i < 14; i++) {
    const def = ENEMY_TEX[i % ENEMY_TEX.length];
    const a = hash(i, 31) * Math.PI * 2;
    const r = 6 + hash(i, 32) * 18;
    makeEnemy(def, Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r));
  }
  const pTex = [
    ['lu_apple', 'Apel', 0xe05545], ['lu_coal', 'Bata Bara', 0x4a4a4a],
    ['lu_iron', 'Bijih Besi', 0xb08a6a], ['lu_diamond', 'Berlian', 0x7fd8e8],
    ['lu_mese_crystal', 'Kristal Mese', 0x66e0c8], ['lu_stick', 'Tongkat', 0xa8763a],
    ['lu_clay', 'Tanah Liat', 0xc88a7a], ['lu_bronze', 'Perunggu', 0xd09050]
  ];
  for (let i = 0; i < 22; i++) {
    const [tn, label, col] = pTex[i % pTex.length];
    const s = makeSprite(tn, 0.8, col);
    const x = (hash(i, 21) - 0.5) * 36, z = (hash(i, 22) - 0.5) * 36;
    s.position.set(x, surfaceY(x, z) + 0.45, z);
    scene.add(s);
    pickups.push({ obj: s, name: label, taken: false, bob: hash(i, 23) * 6.28 });
  }
}
function damageEnemy(en, dmg) {
  en.hp -= dmg; en.hit = 0.25;
  if (en.barFg) en.barFg.scale.x = 0.88 * Math.max(0, en.hp / en.maxHp);
  floatText(en.obj.position.x, en.obj.position.y + 0.8, en.obj.position.z, String(dmg));
  if (en.hp <= 0) {
    en.dead = true; G.kills++; G.score += 10 + Math.floor(en.maxHp / 10);
    scene.remove(en.obj);
    toast(en.name + ' dikalahkan (+' + (10 + Math.floor(en.maxHp / 10)) + ')');
    beep(520, 0.12, 'triangle', 0.06);
  }
}
function floatText(x, y, z, txt) {
  floaters.push({ x, y, z, txt, t: 0.8 });
}

/* Tangan senjata first-person (model di kamera) */
let hand = null, handMat = null, handSwing = 0, handBob = 0, enemyTimer = 0;
const HAND_TEX = {
  pick_steel: 'lu_pick_steel', sword_wood: 'lu_sword_wood', sword_stone: 'lu_sword_stone',
  sword_bronze: 'lu_sword_bronze', sword_steel: 'lu_sword_steel', sword_mese: 'lu_sword_mese',
  sword_diamond: 'lu_sword_diamond', bow: '15_arrow_up'
};
function setupHand() {
  handMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, color: 0xcccccc });
  hand = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), handMat);
  hand.position.set(0.36, -0.30, -0.66);
  hand.rotation.z = -0.55;
  hand.renderOrder = 999;
  camera.add(hand);
  updateHandTexture();
}
function updateHandTexture() {
  if (!handMat) return;
  const name = HAND_TEX[selWeapon] || 'lu_pick_steel';
  handMat.color.setHex(0xcccccc);
  loadTex(name, tex => { handMat.map = tex; handMat.color.setHex(0xffffff); handMat.needsUpdate = true; });
}

/* ================= Update ================= */
function update(dt) {
  G.t += dt;
  player.invuln = Math.max(0, player.invuln - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.healCd = Math.max(0, player.healCd - dt);
  player.shockCd = Math.max(0, player.shockCd - dt);
  meleeCd = Math.max(0, meleeCd - dt);
  arrowCd = Math.max(0, arrowCd - dt);

  /* Arah gerak relatif yaw kamera (W = maju menghadap kamera) */
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.dx;
  let iz = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.dy;
  /* joy.dy negatif = dorong atas = maju (sama dengan W) */
  const fwd = new THREE.Vector3(-sin, 0, -cos);
  const right = new THREE.Vector3(cos, 0, -sin);
  const wish = new THREE.Vector3()
    .addScaledVector(fwd, -iz)
    .addScaledVector(right, ix);
  if (wish.lengthSq() > 0.001) wish.normalize();
  const speed = player.sprint ? 6.2 : 4.2;
  player.vel.x = wish.x * speed;
  player.vel.z = wish.z * speed;

  /* Gravitasi & lompat */
  player.vel.y -= 22 * dt;
  player.pos.addScaledVector(player.vel, dt);
  const gy = surfaceY(player.pos.x, player.pos.z);
  if (player.pos.y <= gy) {
    player.pos.y = gy;
    player.vel.y = 0;
    player.onGround = true;
  } else if (player.pos.y > gy + 0.05) {
    player.onGround = false;
  }
  /* Batas dunia */
  player.pos.x = Math.max(-HALF + 1, Math.min(HALF - 1, player.pos.x));
  player.pos.z = Math.max(-HALF + 1, Math.min(HALF - 1, player.pos.z));

  /* Kepala kamera */
  camera.position.set(player.pos.x, player.pos.y + 1.55, player.pos.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  /* Animasi tangan senjata */
  if (hand) {
    handSwing = Math.max(0, handSwing - dt);
    const moving = wish.lengthSq() > 0.001;
    handBob += dt * (moving ? 9 : 2);
    hand.position.y = -0.30 + Math.sin(handBob) * 0.018;
    hand.position.x = 0.36 + Math.cos(handBob * 0.5) * 0.006;
    hand.rotation.x = handSwing > 0 ? -0.95 * (handSwing / 0.18) : 0;
  }

  /* Mob */
  enemies.forEach(en => {
    if (en.dead) return;
    en.hit = Math.max(0, en.hit - dt);
    const d = en.obj.position.distanceTo(player.pos);
    if (d < 16) {
      const dir = player.pos.clone().sub(en.obj.position).setY(0).normalize();
      en.obj.position.addScaledVector(dir, en.speed * dt);
    } else {
      en.obj.position.x += Math.sin(G.t + en.speed * 10) * dt * 0.4;
    }
    en.obj.position.y = surfaceY(en.obj.position.x, en.obj.position.z) + 0.7;
    if (en.hit > 0) en.obj.material.opacity = 0.6; else en.obj.material.opacity = 1;
    if (d < 1.5 && player.invuln <= 0) {
      player.hp -= 8; player.invuln = 1;
      $('vignette').classList.add('on');
      setTimeout(() => $('vignette').classList.remove('on'), 220);
      sfx('hurt');
      floatText(player.pos.x, player.pos.y + 1.6, player.pos.z, '-8');
      if (player.hp <= 0) die();
    }
  });
  enemies = enemies.filter(e => !e.dead);
  if (G.running && enemies.length < 9 && G.t - enemyTimer > 3) {
    enemyTimer = G.t;
    spawnEnemyNear();
  }

  /* Barang */
  pickups.forEach(p => {
    if (p.taken) return;
    p.bob += dt * 3;
    p.obj.position.y = surfaceY(p.obj.position.x, p.obj.position.z) + 0.45 + Math.sin(p.bob) * 0.08;
    if (p.obj.position.distanceTo(player.pos) < 1.4) {
      p.taken = true; G.items++; G.score += 5;
      scene.remove(p.obj);
      toast(p.name + ' diambil (+5)');
      sfx('pickup');
      updateQuest();
    }
  });
  pickups = pickups.filter(p => !p.taken);

  /* Panah busur */
  arrows.forEach(a => {
    a.vel.y -= 6 * dt;
    a.obj.position.addScaledVector(a.vel, dt);
    a.life -= dt;
    const hit = enemies.find(en => !en.dead && en.obj.position.distanceTo(a.obj.position) < 1.25);
    if (hit) { damageEnemy(hit, WEAPONS.bow.dmg); scene.remove(a.obj); a.life = 0; }
    if (a.life <= 0) scene.remove(a.obj);
  });
  arrows = arrows.filter(a => a.life > 0);

  /* Floating text ke atas (visual di HUD) */
  floaters.forEach(f => f.t -= dt);
  floaters = floaters.filter(f => f.t > 0);

  updateHud();
}

function die() {
  G.dead = true; G.running = false;
  $('death-score').textContent = G.score;
  $('death-kills').textContent = G.kills;
  show('death-screen', true);
}

/* ================= HUD ================= */
function updateHud() {
  $('bar-hp').style.width = Math.max(0, player.hp / player.maxhp * 100) + '%';
  $('hp-txt').textContent = Math.ceil(Math.max(0, player.hp)) + '/' + player.maxhp;
  $('bar-mp').style.width = '70%';
  $('bar-sp').style.width = (player.sprint ? 90 : 45) + '%';
  $('bar-xp').style.width = (G.score % 100) + '%';
  $('lvl-num').textContent = 1 + Math.floor(G.score / 100);
  $('coords').textContent = Math.round(player.pos.x) + ', ' + Math.round(player.pos.z) + ', ' + Math.round(player.pos.y);
  const biome = ['Hutan', 'Rimba', 'Sabana', 'Taiga', 'Gurun'][Math.floor(smooth(player.pos.x * 0.18, player.pos.z * 0.18) * 5)];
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

(function buildHotbar() {
  const bar = $('hotbar');
  const items = [
    { f: 'lu_pick_steel', e: 'png', label: 'Beliung Baja', kind: 'tool', weapon: 'pick_steel' },
    { f: 'lu_sword_wood', e: 'png', label: 'Pedang Kayu', kind: 'weapon', weapon: 'sword_wood' },
    { f: 'lu_sword_stone', e: 'png', label: 'Pedang Batu', kind: 'weapon', weapon: 'sword_stone' },
    { f: 'lu_sword_bronze', e: 'png', label: 'Pedang Perunggu', kind: 'weapon', weapon: 'sword_bronze' },
    { f: 'lu_sword_steel', e: 'png', label: 'Pedang Baja', kind: 'weapon', weapon: 'sword_steel' },
    { f: 'lu_sword_mese', e: 'png', label: 'Pedang Mese', kind: 'weapon', weapon: 'sword_mese' },
    { f: '15_arrow_up', e: 'jpg', label: 'Busur Panah', kind: 'weapon', weapon: 'bow' },
    { f: 'lu_apple', e: 'png', label: 'Apel (+20 HP)', kind: 'food' },
    { f: 'lu_planks', e: 'png', label: 'Balok Kayu (＋)', kind: 'block', block: 'wood' }
  ];
  items.forEach((it, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot' + (i === 0 ? ' sel' : '');
    const img = document.createElement('img');
    img.src = 'textures/' + it.f + '.' + it.e; img.alt = it.label;
    const n = document.createElement('span'); n.className = 'n'; n.textContent = i + 1;
    slot.appendChild(img); slot.appendChild(n);
    slot.addEventListener('click', () => {
      bar.querySelectorAll('.slot').forEach(s => s.classList.remove('sel'));
      slot.classList.add('sel');
      let extra = '';
      if (it.kind === 'weapon' || it.kind === 'tool') { selWeapon = it.weapon; updateHandTexture(); extra = ' · tekan 🔫 untuk pakai'; }
      else if (it.kind === 'block') { selBlock = it.block; extra = ' · tekan ＋ untuk pasang'; }
      else if (it.kind === 'food') { eatFood(it); }
      const lab = $('slot-label');
      lab.textContent = it.label + extra;
      lab.classList.add('show');
      setTimeout(() => lab.classList.remove('show'), 900);
    });
    bar.appendChild(slot);
  });
})();

/* ================= Facecam + rekam ================= */
const fc = { open: false, stream: null, recording: false, rec: null, chunks: [], mirror: false, big: false };
const FC_POS_KEY = 'rob_fc_pos';
const fcEl = $('facecam'), fcVideo = $('fc-video'), fcBadge = $('fc-rec-badge');

async function toggleFacecam() {
  if (fc.open) { stopCam(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Facecam tidak didukung WebView/browser ini'); return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false
    });
    fc.stream = stream; fc.open = true;
    fcVideo.srcObject = stream;
    if (fcVideo.play) fcVideo.play().catch(() => {});
    fcEl.classList.remove('hidden');
    try {
      const p = JSON.parse(localStorage.getItem(FC_POS_KEY) || 'null');
      if (p && p.l) { fcEl.style.right = 'auto'; fcEl.style.bottom = 'auto'; fcEl.style.left = p.l; fcEl.style.top = p.t; }
    } catch (err) {}
    $('btn-facecam').classList.add('on');
    toast('Facecam aktif — geser, ⇄ mirror, dobel-klik ubah ukuran');
  } catch (err) {
    toast('Kamera ditolak/tidak tersedia — izinkan kamera saat diminta');
  }
}
function stopCam() {
  if (fc.recording) toggleRecord();
  if (fc.stream) { fc.stream.getTracks().forEach(t => t.stop()); fc.stream = null; }
  fc.open = false; fcVideo.srcObject = null;
  fcEl.classList.add('hidden');
  $('btn-facecam').classList.remove('on');
}
let drag = null;
fcEl.addEventListener('pointerdown', e => {
  if (e.target.id === 'fc-mirror') return;
  e.preventDefault();
  drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: fcEl.offsetLeft, oy: fcEl.offsetTop };
  fcEl.classList.add('dragging');
  try { fcEl.setPointerCapture(e.pointerId); } catch (err) {}
});
fcEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  fcEl.style.right = 'auto'; fcEl.style.bottom = 'auto';
  fcEl.style.left = Math.max(4, drag.ox + e.clientX - drag.sx) + 'px';
  fcEl.style.top = Math.max(4, drag.oy + e.clientY - drag.sy) + 'px';
});
['pointerup', 'pointercancel'].forEach(ev => fcEl.addEventListener(ev, () => {
  if (drag && fcEl.style.left) {
    try { localStorage.setItem(FC_POS_KEY, JSON.stringify({ l: fcEl.style.left, t: fcEl.style.top })); } catch (err) {}
  }
  drag = null; fcEl.classList.remove('dragging');
}));
fcEl.addEventListener('dblclick', () => { fc.big = !fc.big; fcEl.classList.toggle('big', fc.big); });
$('fc-mirror').addEventListener('click', e => { e.stopPropagation(); fc.mirror = !fc.mirror; fcEl.classList.toggle('mirror', fc.mirror); });

function toggleRecord() {
  if (!fc.open) { toast('Nyalakan facecam (📷 / G) dulu sebelum merekam'); return; }
  if (fc.recording) { fc.rec.stop(); return; }
  if (typeof MediaRecorder === 'undefined') { toast('Perekaman tidak tersedia di perangkat ini'); return; }
  const mime = ['video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  try { fc.rec = new MediaRecorder(fc.stream, mime ? { mimeType: mime } : undefined); }
  catch (e) { toast('Perekaman gagal dimulai'); return; }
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
    show('rec-screen', true);
    try {
      const buf = await blob.arrayBuffer();
      if (window.RobBridge && RobBridge.saveWebm) RobBridge.saveWebm(new Uint8Array(buf));
    } catch (e) {}
  };
  fc.rec.start(250);
  fc.recording = true;
  fcBadge.classList.add('on');
  $('btn-rec').classList.add('on');
  toast('Merekam… tekan ⏺ lagi untuk berhenti');
}

/* ================= Hook UI ================= */
$('btn-facecam').addEventListener('click', toggleFacecam);
$('btn-rec').addEventListener('click', toggleRecord);
$('btn-menu').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('rec-close').addEventListener('click', () => show('rec-screen', false));
$('btn-inv').addEventListener('click', toggleInv);
$('btn-inv-close').addEventListener('click', () => show('inv-screen', false));
document.querySelectorAll('#skills .skill').forEach(el => {
  el.addEventListener('click', () => {
    const k = el.dataset.skill;
    if (k === 'dash') doDash(); else if (k === 'heal') doHeal(); else doShock();
  });
});
function togglePause() {
  if (!G.running && !G.dead) return;
  const open = $('pause-screen').classList.contains('hidden');
  show('pause-screen', open);
  G.running = open;
}
function toggleInv() {
  const open = $('inv-screen').classList.contains('hidden');
  show('inv-screen', open);
  if (open) {
    $('inv-grid').innerHTML = '';
    const pTex = [
      ['lu_apple', 'Apel'], ['lu_coal', 'Bara'], ['lu_iron', 'Besi'],
      ['lu_bronze', 'Perunggu'], ['lu_diamond', 'Berlian'], ['lu_mese_crystal', 'Mese'],
      ['lu_sword_steel', 'Pedang Baja'], ['lu_pick_steel', 'Beliung']
    ];
    pTex.forEach(d => {
      const el = document.createElement('div'); el.className = 'ig';
      const img = document.createElement('img'); img.src = 'textures/' + d[0] + '.png';
      const n = document.createElement('span'); n.className = 'n'; n.textContent = '×1';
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

/* ================= Layar & simpan ================= */
function startGame(load) {
  let restored = false;
  if (load) {
    try {
      const s = JSON.parse(localStorage.getItem('rob_save') || 'null');
      if (s) {
        player.pos.set(s.x, s.y, s.z); player.yaw = s.yaw || 0;
        player.hp = s.hp; G.score = s.score || 0; G.kills = s.kills || 0; G.items = s.items || 0;
        restored = true;
      }
    } catch (e) {}
  }
  if (!restored) respawn();
  show('start-screen', false);
  show('pause-screen', false);
  show('death-screen', false);
  $('hud').classList.remove('hidden');
  if (matchMedia('(pointer:coarse)').matches) $('touch').classList.remove('hidden');
  G.dead = false; G.running = true;
  banner('ROB · Realm of Blocks 3D');
  updateQuest();
}
$('btn-new').addEventListener('click', () => { G.score = 0; G.kills = 0; G.items = 0; G.questDone = false; startGame(false); });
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
    x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw,
    hp: player.hp, score: G.score, kills: G.kills, items: G.items
  }));
  toast('Permainan disimpan');
});
$('btn-respawn').addEventListener('click', () => {
  respawn();
  show('death-screen', false);
  G.dead = false; G.running = true;
});

/* ================= Loading ================= */
let prog = 0;
const loadTimer = setInterval(() => {
  prog += Math.random() * 18;
  if (prog >= 100) {
    prog = 100; clearInterval(loadTimer);
    setTimeout(() => { show('loading', false); show('start-screen', true); }, 250);
  }
  $('load-fill').style.width = prog + '%';
}, 120);

/* ================= Loop ================= */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (renderer && G.running && !G.dead) {
    try { update(dt); } catch (e) { dbg('Update: ' + e.message); }
  }
  if (renderer && scene && camera) {
    try { renderer.render(scene, camera); } catch (e) {}
  }
}
try { initThree(); } catch (e) { dbg('Init: ' + e.message); }
requestAnimationFrame(frame);

})();
