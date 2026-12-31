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
    if (AC.state === 'suspended') AC.resume().catch(() => {});
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.value = vol || 0.05;
    o.connect(g); g.connect(AC.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.stop(AC.currentTime + dur);
  } catch (e) {}
}
/* Efek suara paket Luanti (CC BY-SA 3.0). File di folder sounds/ memakai
   prefiks s_ agar pemanggilan nama aksi tetap ringkas. */
const SFX = {};
let soundLevel = 0.8;
function unlockAudio() {
  try {
    if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
    Object.values(SFX).forEach(a => { try { a.volume = 0.45 * soundLevel; a.load(); } catch (e) {} });
  } catch (e) {}
}
function sfx(name) {
  try {
    unlockAudio();
    let a = SFX[name];
    if (!a) {
      a = SFX[name] = new Audio('sounds/s_' + name + '.ogg');
      a.volume = 0.45 * soundLevel;
      a.preload = 'auto';
    }
    a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);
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
  const msg = (e.message || '').trim();
  /* Android WebView menutup detail error lintas-file dengan pesan kosong "Script error." — abaikan total */
  if (!msg || msg === 'Script error.') return;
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
  raycaster.params.Sprite = raycaster.params.Sprite || {};
  raycaster.params.Sprite.threshold = 0.55;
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
let selPlant = null; /* benih/bibit aktif untuk tombol ＋ di tanah */
let meleeCd = 0, arrowCd = 0, jumpCd = 0, dashT = 0;
const WEAPONS = {
  pick_steel:   { kind: 'tool',  dmg: 0,  label: 'Beliung Baja' },
  sword_wood:   { kind: 'sword', dmg: 9,  label: 'Pedang Kayu' },
  sword_stone:  { kind: 'sword', dmg: 14, label: 'Pedang Batu' },
  sword_bronze: { kind: 'sword', dmg: 20, label: 'Pedang Perunggu' },
  sword_steel:  { kind: 'sword', dmg: 27, label: 'Pedang Baja' },
  sword_mese:   { kind: 'sword', dmg: 36, label: 'Pedang Mese' },
  sword_diamond:{ kind: 'sword', dmg: 46, label: 'Pedang Berlian' },
  bow:          { kind: 'bow',   dmg: 18, label: 'Busur Panah' },
  axe_wood:     { kind: 'tool',  dmg: 4,  label: 'Kapak Kayu' },
  axe_stone:    { kind: 'tool',  dmg: 7,  label: 'Kapak Batu' },
  axe_bronze:   { kind: 'tool',  dmg: 10, label: 'Kapak Perunggu' },
  axe_steel:    { kind: 'tool',  dmg: 14, label: 'Kapak Baja' },
  axe_mese:     { kind: 'tool',  dmg: 18, label: 'Kapak Mese' },
  axe_diamond:  { kind: 'tool',  dmg: 22, label: 'Kapak Berlian' },
  shovel_wood:  { kind: 'tool',  dmg: 3,  label: 'Sekop Kayu' },
  shovel_stone: { kind: 'tool',  dmg: 5,  label: 'Sekop Batu' },
  shovel_bronze:{ kind: 'tool',  dmg: 7,  label: 'Sekop Perunggu' },
  shovel_steel: { kind: 'tool',  dmg: 10, label: 'Sekop Baja' },
  shovel_mese:  { kind: 'tool',  dmg: 13, label: 'Sekop Mese' },
  shovel_diamond:{ kind:'tool',  dmg: 16, label: 'Sekop Berlian' }
};

/* ================= Tas (inventory) & barang ================= */
const BLOCK_INFO = {
  stone:  ['lu_stone',  'Batu'],
  dirt:   ['lu_dirt',   'Tanah'],
  wood:   ['lu_planks', 'Kayu'],
  leaves: ['lu_leaves', 'Daun'],
  sand:   ['lu_sand',   'Pasir'],
  brick:  ['lu_brick',  'Batu Bata'],
  mese:   ['lu_mese',   'Kristal Mese']
};
const WEAPON_INFO = {
  pick_steel:   ['lu_pick_steel',    'Beliung Baja'],
  sword_wood:   ['lu_sword_wood',    'Pedang Kayu'],
  sword_stone:  ['lu_sword_stone',   'Pedang Batu'],
  sword_bronze: ['lu_sword_bronze',  'Pedang Perunggu'],
  sword_steel:  ['lu_sword_steel',   'Pedang Baja'],
  sword_mese:   ['lu_sword_mese',    'Pedang Mese'],
  sword_diamond:['lu_sword_diamond', 'Pedang Berlian'],
  bow:          ['15_arrow_up',      'Busur Panah', 'jpg'],
  axe_wood:     ['lu_axe_wood',      'Kapak Kayu'],
  axe_stone:    ['lu_axe_stone',     'Kapak Batu'],
  axe_bronze:   ['lu_axe_bronze',    'Kapak Perunggu'],
  axe_steel:    ['lu_axe_steel',     'Kapak Baja'],
  axe_mese:     ['lu_axe_mese',      'Kapak Mese'],
  axe_diamond:  ['lu_axe_diamond',    'Kapak Berlian'],
  shovel_wood:  ['lu_shovel_wood',   'Sekop Kayu'],
  shovel_stone: ['lu_shovel_stone',  'Sekop Batu'],
  shovel_bronze:['lu_shovel_bronze', 'Sekop Perunggu'],
  shovel_steel: ['lu_shovel_steel',  'Sekop Baja'],
  shovel_mese:  ['lu_shovel_mese',   'Sekop Mese'],
  shovel_diamond:['lu_shovel_diamond','Sekop Berlian']
};
const MATERIAL_INFO = {
  coal:             ['lu_coal',              'Bata Bara'],
  iron:             ['lu_iron',              'Bijih Besi'],
  diamond:          ['lu_diamond',            'Berlian'],
  mese_crystal:     ['lu_mese_crystal',      'Kristal Mese'],
  stick:            ['lu_stick',              'Tongkat'],
  clay:             ['lu_clay',               'Tanah Liat'],
  bronze:           ['lu_bronze',             'Perunggu'],
  copper_lump:      ['lu_copper_lump',       'Biji Tembaga'],
  copper_ingot:     ['lu_copper_ingot',      'Ingot Tembaga'],
  tin_lump:         ['lu_tin_lump',          'Biji Timah'],
  tin_ingot:        ['lu_tin_ingot',         'Ingot Timah'],
  gold_lump:        ['lu_gold_lump',          'Biji Emas'],
  gold_ingot:       ['lu_gold_ingot',         'Ingot Emas'],
  steel_ingot:      ['lu_steel_ingot',        'Baja Batangan'],
  obsidian_shard:   ['lu_obsidian_shard',     'Pecahan Obsidian'],
  paper:            ['lu_paper',              'Kertas'],
  book:             ['lu_book',               'Buku'],
  book_written:     ['lu_book_written',       'Buku Tulis'],
  snowball:         ['lu_snowball',           'Bola Salju'],
  cactus_seedling:  ['lu_cactus_seedling',    'Biji Kaktus'],
  papyrus:          ['lu_papyrus',            'Enceng'],
  mese_crystal_full:['lu_mese_crystal_full',  'Kristal Mese Utuh']
};
const MATERIAL_TEX = {};
for (const mk in MATERIAL_INFO) MATERIAL_TEX[MATERIAL_INFO[mk][0]] = mk;
const DECOR_INFO = {
  bronze_block:           ['lu_bronze_block',           'Blok Perunggu'],
  copper_block:           ['lu_copper_block',           'Blok Tembaga'],
  gold_block:             ['lu_gold_block',             'Blok Emas'],
  tin_block:              ['lu_tin_block',             'Blok Timah'],
  meselamp:               ['lu_meselamp',               'Lampu Mese'],
  bookshelf:              ['lu_bookshelf',              'Rak Buku'],
  obsidian_glass:         ['lu_obsidian_glass',         'Kaca Obsidian'],
  desert_cobble:          ['lu_desert_cobble',          'Batu Cangkang Gurun'],
  desert_sandstone_brick: ['lu_desert_sandstone_brick','Batu Bata Pasir Gurun'],
  desert_stone_brick:     ['lu_desert_stone_brick',     'Batu Bata Gurun'],
  sandstone_brick:        ['lu_sandstone_brick',        'Batu Bata Pasir']
};
const FLOWER_TEXS = [
  'lu_flower_rose', 'lu_flower_tulip', 'lu_flower_tulip_black',
  'lu_flower_dandelion_yellow', 'lu_flower_dandelion_white',
  'lu_flower_viola', 'lu_flower_geranium'
];
const PLANT_INFO = {
  seed_flower: ['lu_flower_rose', 'Benih Bunga'],
  sapling:     ['lu_sapling',     'Bibit Pohon']
};
/* Resep penggabungan barang: cost = bahan yang dikurangi saat dibuat. */
const RECIPES = [
  { out: 'stick',             qty: 4, cost: { wood: 2 } },
  { out: 'copper_ingot',          cost: { copper_lump: 2 } },
  { out: 'tin_ingot',             cost: { tin_lump: 2 } },
  { out: 'gold_ingot',            cost: { gold_lump: 2 } },
  { out: 'bronze',            qty: 2, cost: { copper_ingot: 1, tin_ingot: 1 } },
  { out: 'steel_ingot',           cost: { iron: 2, coal: 1 } },
  { out: 'mese_crystal_full',     cost: { mese_crystal: 3 } },
  { out: 'paper',             qty: 3, cost: { papyrus: 3 } },
  { out: 'book',                  cost: { paper: 3, stick: 1 } },
  { out: 'book_written',          cost: { book: 1, mese_crystal: 1 } },
  { out: 'snowball',          qty: 2, cost: { sand: 2 } },
  { out: 'cactus_seedling',       cost: { papyrus: 2 } },
  { out: 'obsidian_shard',        cost: { stone: 4, coal: 2 } },
  { out: 'bronze_block',          cost: { bronze: 9 } },
  { out: 'copper_block',          cost: { copper_ingot: 9 } },
  { out: 'gold_block',            cost: { gold_ingot: 9 } },
  { out: 'tin_block',             cost: { tin_ingot: 9 } },
  { out: 'meselamp',              cost: { mese_crystal_full: 4, stick: 4 } },
  { out: 'bookshelf',             cost: { wood: 6, book: 2 } },
  { out: 'desert_cobble',         cost: { stone: 2 } },
  { out: 'desert_stone_brick',    cost: { stone: 4 } },
  { out: 'desert_sandstone_brick', cost: { sand: 4 } },
  { out: 'sandstone_brick',       cost: { sand: 4 } }
];
function itemInfo(key) {
  return WEAPON_INFO[key] || MATERIAL_INFO[key] || DECOR_INFO[key] || BLOCK_INFO[key] || PLANT_INFO[key] || null;
}
function itemLabel(key) { const i = itemInfo(key); return i ? i[1] : key; }
function itemIcon(key) { const i = itemInfo(key); return i ? i[0] : null; }
function itemExt(key) { const i = itemInfo(key); return (i && i[2]) || 'png'; }
function canCraftRecipe(r) {
  for (const k in r.cost) if ((bag[k] || 0) < r.cost[k]) return false;
  return true;
}
function craftRecipe(idx) {
  const r = RECIPES[idx];
  if (!r || !canCraftRecipe(r)) { toast('Bahan untuk resep ini belum cukup'); return; }
  for (const k in r.cost) bag[k] -= r.cost[k];
  bag[r.out] = (bag[r.out] || 0) + (r.qty || 1);
  G.items += r.qty || 1;
  sfx('place');
  renderHotbar();
  const inv = $('inv-screen');
  if (inv && !inv.classList.contains('hidden')) { toggleInv(); toggleInv(); }
  toast(itemLabel(r.out) + (r.qty > 1 ? ' ×' + r.qty : '') + ' dibuat!');
}
function resetBag() {
  const b = {
    stone: 16, dirt: 16, wood: 16, leaves: 12, sand: 12, brick: 8, mese: 4, apple: 3,
    seed_flower: 4, sapling: 2,
    coal: 0, iron: 0, diamond: 0, mese_crystal: 0, stick: 0, clay: 0, bronze: 0,
    copper_lump: 0, copper_ingot: 0, tin_lump: 0, tin_ingot: 0,
    gold_lump: 0, gold_ingot: 0, steel_ingot: 0, obsidian_shard: 0,
    paper: 0, book: 0, book_written: 0, snowball: 0, cactus_seedling: 0,
    papyrus: 0, mese_crystal_full: 0,
    pick_steel: 1, sword_wood: 1, sword_stone: 1, sword_bronze: 1,
    sword_steel: 1, sword_mese: 1, sword_diamond: 1, bow: 1,
    axe_wood: 1, axe_stone: 1, axe_bronze: 1, axe_steel: 1, axe_mese: 1, axe_diamond: 1,
    shovel_wood: 1, shovel_stone: 1, shovel_bronze: 1, shovel_steel: 1,
    shovel_mese: 1, shovel_diamond: 1
  };
  for (const k in DECOR_INFO) b[k] = 1;
  return b;
}
let bag = resetBag();
function bagKeyForPool(pool) {
  for (const k in BLOCK_INFO) if (pools[k] === pool) return k;
  return null;
}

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
  if (k === 'jump') doJump();
  else if (k === 'dash') doDash();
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
canvas.addEventListener('contextmenu', e => { e.preventDefault(); placeAction(); });

/* Tombol sentuh */
function hold(id, down, up) {
  const el = $(id); if (!el) return;
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); down && down(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
    el.addEventListener(ev, () => { el.classList.remove('on'); up && up(); }));
}
hold('tb-jump', doJump);
hold('tb-fire', fireAction);
hold('tb-place', placeAction);

/* ================= Aksi ================= */
function doJump() {
  if (!G.running || G.dead || jumpCd > 0) return;
  if (!player.onGround) return;
  jumpCd = 0.28;
  player.vel.y = 7.4; player.onGround = false;
  beep(420, 0.08, 'square', 0.04);
}
function doDash() {
  if (player.dashCd > 0 || !G.running || G.dead) return;
  player.dashCd = 1.2; player.dashT = 0.22;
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
function castPlant(maxDist) {
  if (!plants.length) return null;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const alive = plants.filter(p => !p.done).map(p => p.obj);
  const hits = raycaster.intersectObjects(alive, false);
  if (!hits.length || hits[0].distance > (maxDist || 5)) return null;
  const plant = plants.find(p => p.obj === hits[0].object);
  return plant ? { plant, hit: hits[0] } : null;
}
function destroyPlant(p) {
  if (!p || p.done) return;
  p.done = true;
  scene.remove(p.obj);
  if (p.kind === 'seed_flower') {
    bag.seed_flower = (bag.seed_flower || 0) + 1;
    floatText(p.x, p.obj.position.y + 0.55, p.z, 'benih bunga +1');
  } else {
    bag.sapling = (bag.sapling || 0) + 1;
    floatText(p.x, p.obj.position.y + 0.55, p.z, 'bibit pohon +1');
  }
  sfx(p.kind === 'sapling' ? 'wood' : 'leaves');
  renderHotbar();
}
function breakBlock() {
  if (!G.running || G.dead) return;
  const ph = castPlant(4.8);
  if (ph) { destroyPlant(ph.plant); return; }
  const hit = castBlock();
  if (!hit || hit.distance > 9) return;
  const pool = poolOf(hit.object);
  const rec = pool.rec[hit.instanceId];
  if (!rec || !rec.used) return;
  hideBlock(pool, hit.instanceId);
  const bk = bagKeyForPool(pool);
  if (bk) bag[bk] = (bag[bk] || 0) + 1;
  else if (pool === pools.top) bag.dirt = (bag.dirt || 0) + 1;
  else if (pool === pools.stone && Math.random() < 0.14) {
    const drops = ['coal', 'copper_lump', 'tin_lump', 'iron'];
    const d = drops[Math.floor(Math.random() * drops.length)];
    bag[d] = (bag[d] || 0) + 1;
    toast(MATERIAL_INFO[d][1] + ' ditemukan!');
  }
  /* Drop bibit/barang dari balok yang dihancurkan */
  let dropped = null;
  if (pool === pools.top && Math.random() < 0.22) {
    bag.seed_flower = (bag.seed_flower || 0) + 1; dropped = 'benih bunga';
  } else if (pool === pools.dirt && Math.random() < 0.12) {
    bag.seed_flower = (bag.seed_flower || 0) + 1; dropped = 'benih bunga';
  } else if (pool === pools.wood && Math.random() < 0.30) {
    bag.sapling = (bag.sapling || 0) + 1; dropped = 'bibit pohon';
  } else if (pool === pools.leaves && Math.random() < 0.22) {
    const k = Math.random() < 0.55 ? 'seed_flower' : 'sapling';
    bag[k] = (bag[k] || 0) + 1; dropped = k === 'seed_flower' ? 'benih bunga' : 'bibit pohon';
  } else if (pool === pools.sand && Math.random() < 0.14) {
    bag.snowball = (bag.snowball || 0) + 1; dropped = 'bola salju';
  } else if (pool === pools.mese && Math.random() < 0.45) {
    bag.mese_crystal = (bag.mese_crystal || 0) + 1; dropped = 'kristal mese';
  }
  if (dropped) {
    floatText(rec.x, rec.y + 1.1, rec.z, dropped + ' +1');
    toast(dropped + ' didapat dari balok hancur');
  }
  renderHotbar();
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
  const bk = bagKeyForPool(pool);
  if (bk && !(bag[bk] > 0)) { toast('Stok ' + BLOCK_INFO[bk][1] + ' habis — gali atau ambil barang dulu'); return; }
  const id = showBlock(pool, x, y, z);
  if (id < 0) { toast('Persediaan balok penuh di dunia ini'); return; }
  if (bk) { bag[bk]--; renderHotbar(); }
  sfx('place');
}

/* Tanaman: benih bunga langsung tumbuh; bibit pohon tumbuh beberapa detik */
function placeAction() {
  if (!G.running || G.dead) return;
  if (selPlant) plantSelected(); else placeBlock();
}
function plantSelected() {
  const info = PLANT_INFO[selPlant];
  if (!info) return;
  if (!(bag[selPlant] > 0)) { toast(info[1] + ' habis'); return; }
  const hit = castBlock();
  if (!hit || hit.distance > 8) { toast('Arahkan ke tanah/rumput di dekatmu lalu tekan ＋'); return; }
  const x = Math.round(hit.point.x), z = Math.round(hit.point.z);
  const dx = x - player.pos.x, dz = z - player.pos.z;
  if (Math.abs(dx) < 0.8 && Math.abs(dz) < 0.8) { toast('Geser dulu sedikit dari titikmu'); return; }
  for (const p of plants) if (!p.done && Math.abs(p.x - x) < 0.7 && Math.abs(p.z - z) < 0.7) { toast('Sudah ada tanaman di sini'); return; }
  bag[selPlant]--;
  let tex = info[0], grow = 0, scale = 0.42;
  if (selPlant === 'seed_flower') {
    tex = FLOWER_TEXS[Math.floor(Math.random() * FLOWER_TEXS.length)];
  } else {
    grow = 12; scale = 0.45;
  }
  const s = makeSprite(tex, scale, 0x6abf4b);
  const gy = surfaceY(x, z);
  /* Sprite berada tepat di atas permukaan tanah (bukan mengambang setengah balok). */
  s.position.set(x, gy - 0.5 + scale * 0.5, z);
  scene.add(s);
  plants.push({ obj: s, kind: selPlant, tex, x, z, t: 0, grow, scale, done: false });
  sfx('place');
  renderHotbar();
  toast(info[1] + (grow ? ' ditanam — tunggu tumbuh' : ' ditanam!'));
}
function growTree(x, z) {
  const gy = surfaceY(x, z);
  /* Batang pertama duduk tepat di atas balok rumput/batu, tanpa celah. */
  showBlock(pools.wood, x, gy, z);
  showBlock(pools.wood, x, gy + 1, z);
  showBlock(pools.wood, x, gy + 2, z);
  const leaves = [
    [x + 1, gy + 2, z], [x - 1, gy + 2, z], [x, gy + 2, z + 1], [x, gy + 2, z - 1],
    [x + 1, gy + 2, z + 1], [x - 1, gy + 2, z - 1], [x + 1, gy + 2, z - 1], [x - 1, gy + 2, z + 1],
    [x, gy + 3, z], [x + 1, gy + 3, z], [x - 1, gy + 3, z], [x, gy + 3, z + 1], [x, gy + 3, z - 1]
  ];
  leaves.forEach(([lx, ly, lz]) => showBlock(pools.leaves, lx, ly, lz));
  sfx('wood');
}

/* ================= Senjata ================= */
function fireAction() {
  if (!G.running || G.dead) return;
  const w = WEAPONS[selWeapon];
  if (w && (w.kind === 'sword' || (w.kind === 'tool' && w.dmg > 0))) meleeAttack(w.dmg);
  else if (w && w.kind === 'bow') shootArrow();
  else breakBlock();
}
function meleeAttack(dmg) {
  if (meleeCd > 0) return;
  meleeCd = 0.35;
  handSwing = 0.18;
  sfx('wood');
  const ph = castPlant(3.4);
  if (ph) { destroyPlant(ph.plant); return; }
  /* utamakan hewan di dekat, jika tidak ada tambang balok di depan */
  let best = null, bd = 3.4;
  animals.forEach(en => {
    if (en.dead) return;
    const d = en.obj.position.distanceTo(player.pos);
    if (d < bd) { bd = d; best = en; }
  });
  if (best) {
    damageAnimal(best, dmg);
    const dir = best.obj.position.clone().sub(player.pos).setY(0).normalize();
    best.obj.position.addScaledVector(dir, 0.5);
    return;
  }
  const hit = castBlock();
  if (hit && hit.distance <= 4.6) breakBlock();
}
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
function eatFood(key, label) {
  if (!G.running) return;
  if (!(bag[key] > 0)) { toast(label + ' habis — cari apel yang melayang di dunia'); return; }
  if (player.hp >= player.maxhp) { toast('HP sudah penuh'); return; }
  bag[key]--;
  player.hp = Math.min(player.maxhp, player.hp + 20);
  toast(label + ' dimakan (+20 HP)');
  sfx('pickup');
  renderHotbar();
}

/* ================= Barang, panah, tanaman & hewan ================= */
let pickups = [], floaters = [], arrows = [], plants = [], animals = [];
let animalTimer = 0;
function makeSprite(texName, scale, fallbackHex) {
  const mat = new THREE.SpriteMaterial({ color: fallbackHex, transparent: true, depthWrite: false });
  loadTex(texName, t => { mat.map = t; mat.color.setHex(0xffffff); mat.needsUpdate = true; });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, scale, 1);
  return s;
}
/* Hewan pasif: sprite pixel digambar langsung di kanvas (tanpa aset eksternal) */
function animalCanvas(kind) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 24;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  if (kind === 'pig') {
    R(7, 10, 18, 9, '#f2a0b3'); R(23, 8, 8, 9, '#f2a0b3');
    R(23, 6, 3, 3, '#d97b93'); R(28, 6, 3, 3, '#d97b93');
    R(29, 11, 3, 4, '#e88aa2');
    R(8, 19, 3, 4, '#c9788c'); R(14, 19, 3, 4, '#c9788c');
    R(21, 19, 3, 4, '#c9788c'); R(26, 19, 3, 4, '#c9788c');
    R(27, 10, 1, 1, '#222222');
  } else if (kind === 'chicken') {
    R(8, 10, 15, 9, '#f4f4f0'); R(23, 6, 7, 8, '#f4f4f0');
    R(23, 4, 5, 2, '#e04848'); R(29, 9, 3, 2, '#f2c14b');
    R(11, 12, 8, 4, '#cfcfc8');
    R(12, 18, 2, 4, '#f2c14b'); R(20, 18, 2, 4, '#f2c14b');
    R(27, 8, 1, 1, '#222222');
  } else if (kind === 'cow') {
    R(5, 9, 21, 11, '#7a5230'); R(24, 7, 8, 11, '#5f3d22');
    R(26, 10, 4, 5, '#e8e0d2');
    R(24, 5, 2, 2, '#d8c9a8'); R(30, 5, 2, 2, '#d8c9a8');
    R(8, 20, 3, 4, '#3f2a18'); R(14, 20, 3, 4, '#3f2a18');
    R(20, 20, 3, 4, '#3f2a18'); R(26, 20, 3, 4, '#3f2a18');
    R(29, 9, 1, 1, '#111111');
  } else {
    R(6, 8, 18, 12, '#ecece6'); R(4, 10, 4, 8, '#e2e2da'); R(22, 9, 4, 9, '#e2e2da');
    R(24, 11, 7, 8, '#8a8a86'); R(25, 12, 1, 1, '#111111');
    R(10, 20, 3, 4, '#5a5a56'); R(21, 20, 3, 4, '#5a5a56');
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  return t;
}
const ANIMAL_DEFS = [
  { kind: 'pig',     name: 'Babi',  speed: 0.55, scale: 0.85, hp: 20 },
  { kind: 'chicken', name: 'Ayam',  speed: 0.85, scale: 0.55, hp: 8 },
  { kind: 'cow',     name: 'Sapi',  speed: 0.38, scale: 0.95, hp: 30 },
  { kind: 'sheep',   name: 'Domba', speed: 0.45, scale: 0.80, hp: 18 }
];
function spawnAnimal(def, x, z) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: animalCanvas(def.kind), transparent: true, depthWrite: false }));
  s.scale.set(def.scale, def.scale, 1);
  s.position.set(x, surfaceY(x, z) + def.scale * 0.55, z);
  scene.add(s);
  animals.push({ obj: s, def, hp: def.hp, maxHp: def.hp, dir: Math.random() * Math.PI * 2, wt: 0, hit: 0, dead: false, bob: Math.random() * 6.28 });
}
function damageAnimal(en, dmg) {
  en.hp -= dmg; en.hit = 0.25;
  floatText(en.obj.position.x, en.obj.position.y + 0.6, en.obj.position.z, String(dmg));
  if (en.hp <= 0) {
    en.dead = true; G.score += 10;
    scene.remove(en.obj);
    toast(en.def.name + ' ditangkap (+10)');
    beep(520, 0.12, 'triangle', 0.06);
    animalTimer = G.t;
  }
}

function spawnEntities() {
  const pTex = [
    ['lu_apple', 'Apel', 0xe05545], ['lu_coal', 'Bata Bara', 0x4a4a4a],
    ['lu_iron', 'Bijih Besi', 0xb08a6a], ['lu_diamond', 'Berlian', 0x7fd8e8],
    ['lu_mese_crystal', 'Kristal Mese', 0x66e0c8], ['lu_stick', 'Tongkat', 0xa8763a],
    ['lu_clay', 'Tanah Liat', 0xc88a7a], ['lu_bronze', 'Perunggu', 0xd09050],
    ['lu_copper_lump', 'Biji Tembaga', 0xd08a50], ['lu_tin_lump', 'Biji Timah', 0xb8c0c8],
    ['lu_gold_lump', 'Biji Emas', 0xe8c24a], ['lu_steel_ingot', 'Baja', 0xc8ccd4],
    ['lu_obsidian_shard', 'Obsidian', 0x5a4a80], ['lu_paper', 'Kertas', 0xf0ead8],
    ['lu_book', 'Buku', 0xc85a4a], ['lu_snowball', 'Salju', 0xffffff],
    ['lu_papyrus', 'Enceng', 0x9ac86a]
  ];
  for (let i = 0; i < 22; i++) {
    const [tn, label, col] = pTex[i % pTex.length];
    const s = makeSprite(tn, 0.8, col);
    const x = (hash(i, 21) - 0.5) * 36, z = (hash(i, 22) - 0.5) * 36;
    s.position.set(x, surfaceY(x, z) + 0.45, z);
    scene.add(s);
    pickups.push({ obj: s, tex: tn, name: label, taken: false, bob: hash(i, 23) * 6.28 });
  }
  const kinds = ['pig', 'chicken', 'cow', 'sheep', 'pig', 'sheep', 'chicken'];
  kinds.forEach((k, i) => {
    const def = ANIMAL_DEFS.find(a => a.kind === k);
    const a = hash(i, 41) * Math.PI * 2, r = 8 + hash(i, 42) * 14;
    spawnAnimal(def, Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r));
  });
}
function floatText(x, y, z, txt) {
  floaters.push({ x, y, z, txt, t: 0.8 });
}

/* Tangan senjata first-person (model di kamera) */
let hand = null, handMat = null, handSwing = 0, handBob = 0;
const HAND_TEX = {
  pick_steel: 'lu_pick_steel', sword_wood: 'lu_sword_wood', sword_stone: 'lu_sword_stone',
  sword_bronze: 'lu_sword_bronze', sword_steel: 'lu_sword_steel', sword_mese: 'lu_sword_mese',
  sword_diamond: 'lu_sword_diamond', bow: '15_arrow_up',
  axe_wood: 'lu_axe_wood', axe_stone: 'lu_axe_stone', axe_bronze: 'lu_axe_bronze',
  axe_steel: 'lu_axe_steel', axe_mese: 'lu_axe_mese', axe_diamond: 'lu_axe_diamond',
  shovel_wood: 'lu_shovel_wood', shovel_stone: 'lu_shovel_stone', shovel_bronze: 'lu_shovel_bronze',
  shovel_steel: 'lu_shovel_steel', shovel_mese: 'lu_shovel_mese', shovel_diamond: 'lu_shovel_diamond'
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
  player.dashT = Math.max(0, player.dashT - dt);
  if (player.dashT > 0) { player.vel.x += wish.x * 9; player.vel.z += wish.z * 9; }
  jumpCd = Math.max(0, jumpCd - dt);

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

  /* Tanaman tumbuh */
  plants.forEach(p => {
    p.t += dt;
    const gy = surfaceY(p.x, p.z);
    p.obj.position.y = gy - 0.5 + p.scale * 0.5 + Math.sin(G.t * 2 + p.x) * 0.02;
    if (p.grow > 0 && p.t >= p.grow) {
      p.done = true;
      scene.remove(p.obj);
      growTree(p.x, p.z);
      toast('Pohon tumbuh!');
    }
  });
  plants = plants.filter(p => !p.done);

  /* Hewan pasif berkeliaran (tidak menyerang pemain) */
  animals.forEach(en => {
    if (en.dead) return;
    en.hit = Math.max(0, en.hit - dt);
    en.wt -= dt;
    if (en.wt <= 0) { en.dir = Math.random() * Math.PI * 2; en.wt = 2 + Math.random() * 3; }
    en.obj.position.x += Math.cos(en.dir) * en.def.speed * dt;
    en.obj.position.z += Math.sin(en.dir) * en.def.speed * dt;
    if (Math.abs(en.obj.position.x) > HALF - 3 || Math.abs(en.obj.position.z) > HALF - 3) en.dir += Math.PI;
    en.obj.position.y = surfaceY(en.obj.position.x, en.obj.position.z) + en.def.scale * 0.55
      + Math.sin(G.t * 3 + en.bob) * 0.03;
    en.obj.material.opacity = en.hit > 0 ? 0.55 : 1;
  });
  animals = animals.filter(a => !a.dead);
  if (G.running && animals.length < 5 && G.t - animalTimer > 5) {
    animalTimer = G.t;
    const def = ANIMAL_DEFS[Math.floor(Math.random() * ANIMAL_DEFS.length)];
    const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 9;
    spawnAnimal(def, Math.round(player.pos.x + Math.cos(a) * r), Math.round(player.pos.z + Math.sin(a) * r));
  }

  /* Barang */
  pickups.forEach(p => {
    if (p.taken) return;
    p.bob += dt * 3;
    p.obj.position.y = surfaceY(p.obj.position.x, p.obj.position.z) + 0.45 + Math.sin(p.bob) * 0.08;
    if (p.obj.position.distanceTo(player.pos) < 1.4) {
      p.taken = true; G.items++; G.score += 5;
      if (p.tex === 'lu_apple') bag.apple = (bag.apple || 0) + 1;
      else if (MATERIAL_TEX[p.tex]) { const mk = MATERIAL_TEX[p.tex]; bag[mk] = (bag[mk] || 0) + 1; }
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
    const hit = animals.find(en => !en.dead && en.obj.position.distanceTo(a.obj.position) < 0.95);
    if (hit) { damageAnimal(hit, WEAPONS.bow.dmg); scene.remove(a.obj); a.life = 0; }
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
  $('death-items').textContent = G.items;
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

function renderHotbar() {
  const bar = $('hotbar');
  bar.innerHTML = '';
  const defs = [
    { key: 'pick_steel', kind: 'tool' },
    { key: 'sword_wood', kind: 'weapon' },
    { key: 'sword_stone', kind: 'weapon' },
    { key: 'sword_bronze', kind: 'weapon' },
    { key: 'sword_steel', kind: 'weapon' },
    { key: 'sword_mese', kind: 'weapon' },
    { key: 'bow', kind: 'weapon' },
    { key: 'apple', kind: 'food' },
    { key: selBlock, kind: 'block' },
    { key: 'seed_flower', kind: 'plant' },
    { key: 'sapling', kind: 'plant' }
  ];
  defs.forEach((d, i) => {
    let icon, ext = 'png', label, count = null, active = false;
    if (d.kind === 'weapon' || d.kind === 'tool') {
      const info = WEAPON_INFO[d.key]; icon = info[0]; ext = info[2] || 'png'; label = info[1];
      active = selWeapon === d.key;
    } else if (d.kind === 'food') {
      icon = 'lu_apple'; label = 'Apel (+20 HP)'; count = bag.apple || 0;
    } else if (d.kind === 'plant') {
      const info = PLANT_INFO[d.key]; icon = info[0]; label = info[1] + ' (＋)';
      count = bag[d.key] || 0; active = selPlant === d.key;
    } else {
      const info = BLOCK_INFO[d.key] || BLOCK_INFO.stone; icon = info[0]; label = info[1] + ' (＋)';
      count = bag[d.key] || 0; active = true;
    }
    const slot = document.createElement('div');
    slot.className = 'slot' + (active ? ' sel' : '');
    const img = document.createElement('img');
    img.src = 'textures/' + icon + '.' + ext; img.alt = label;
    const n = document.createElement('span'); n.className = 'n';
    n.textContent = count !== null ? count : (i + 1);
    slot.appendChild(img); slot.appendChild(n);
    slot.addEventListener('click', () => {
      let extra = '';
      if (d.kind === 'weapon' || d.kind === 'tool') {
        selPlant = null; selWeapon = d.key; updateHandTexture(); extra = ' · tekan 🔫 untuk pakai';
      } else if (d.kind === 'food') {
        selPlant = null; eatFood('apple', 'Apel');
      } else if (d.kind === 'plant') {
        selPlant = d.key; extra = ' · arahkan ke tanah lalu tekan ＋';
      } else {
        selPlant = null; extra = ' · tekan ＋ untuk pasang';
      }
      const lab = $('slot-label');
      lab.textContent = label + extra;
      lab.classList.add('show');
      setTimeout(() => lab.classList.remove('show'), 900);
      renderHotbar();
    });
    bar.appendChild(slot);
  });
}
renderHotbar();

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
  if (!open) return;
  const grid = $('inv-grid');
  grid.innerHTML = '';
  const head = t => { const h = document.createElement('h3'); h.className = 'inv-h'; h.textContent = t; grid.appendChild(h); };
  const cell = (icon, ext, label, count, active, onTap) => {
    const el = document.createElement('div');
    el.className = 'ig' + (active ? ' on' : '');
    const img = document.createElement('img'); img.src = 'textures/' + icon + '.' + ext; img.alt = label;
    const n = document.createElement('span'); n.className = 'n'; n.textContent = count > 0 ? '×' + count : '';
    el.appendChild(img); el.appendChild(n); el.title = label;
    el.addEventListener('click', () => { onTap(); renderHotbar(); });
    grid.appendChild(el);
  };
  head('Senjata & Alat — ketuk untuk memakai');
  for (const k in WEAPON_INFO) {
    if (!(bag[k] > 0)) continue;
    const info = WEAPON_INFO[k];
    cell(info[0], info[2] || 'png', info[1], bag[k], selWeapon === k, () => {
      selPlant = null; selWeapon = k; updateHandTexture(); toast(info[1] + ' dipakai — tekan 🔫');
    });
  }
  head('Balok — ketuk lalu tekan ＋ untuk memasang');
  for (const k in BLOCK_INFO) {
    if (!(bag[k] > 0)) continue;
    cell(BLOCK_INFO[k][0], 'png', BLOCK_INFO[k][1], bag[k], selBlock === k, () => {
      selPlant = null; selBlock = k; toast(BLOCK_INFO[k][1] + ' dipilih untuk ＋');
    });
  }
  head('Tanaman — ketuk benih, lalu tekan ＋ di atas tanah/rumput');
  for (const k in PLANT_INFO) {
    if (!(bag[k] > 0)) continue;
    cell(PLANT_INFO[k][0], 'png', PLANT_INFO[k][1], bag[k], selPlant === k, () => {
      selPlant = k; toast(PLANT_INFO[k][1] + ' dipilih — arahkan ke tanah lalu tekan ＋');
    });
  }
  head('Makanan');
  cell('lu_apple', 'png', 'Apel (+20 HP)', bag.apple || 0, false, () => eatFood('apple', 'Apel'));
  head('Bahan & Tambang — diambil dari tanah dan benda melayang');
  let matAny = false;
  for (const k in MATERIAL_INFO) {
    if (!(bag[k] > 0)) continue;
    matAny = true;
    cell(MATERIAL_INFO[k][0], 'png', MATERIAL_INFO[k][1], bag[k], false, () =>
      toast(MATERIAL_INFO[k][1] + ' terkumpul ×' + bag[k]));
  }
  if (!matAny) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = 'Belum ada bahan — tambang batu atau dekati benda melayang di tanah.';
    grid.appendChild(p);
  }
  head('Blok Koleksi');
  for (const k in DECOR_INFO) {
    cell(DECOR_INFO[k][0], 'png', DECOR_INFO[k][1], bag[k] || 0, false, () =>
      toast('Koleksi: ' + DECOR_INFO[k][1]));
  }
  const list = $('craft-list');
  list.innerHTML = '';
  const craftHead = document.createElement('h3');
  craftHead.textContent = 'Gabung Item — ketuk Buat bila bahan cukup';
  list.appendChild(craftHead);
  RECIPES.forEach((r, idx) => {
    const ok = canCraftRecipe(r);
    const row = document.createElement('div');
    row.className = 'craft-row' + (ok ? ' ready' : ' no');
    const icon = document.createElement('img');
    const ic = itemIcon(r.out);
    icon.src = ic ? 'textures/' + ic + '.' + itemExt(r.out) : '';
    icon.alt = itemLabel(r.out);
    const meta = document.createElement('div');
    meta.className = 'craft-meta';
    const name = document.createElement('b');
    name.textContent = itemLabel(r.out) + (r.qty > 1 ? ' ×' + r.qty : '');
    const cost = document.createElement('small');
    cost.textContent = Object.keys(r.cost).map(k => itemLabel(k) + ' ×' + r.cost[k]).join(' + ');
    meta.appendChild(name); meta.appendChild(cost);
    const btn = document.createElement('button');
    btn.className = 'craft-btn'; btn.textContent = ok ? 'Buat' : 'Kurang';
    btn.disabled = !ok;
    btn.addEventListener('click', () => craftRecipe(idx));
    row.appendChild(icon); row.appendChild(meta); row.appendChild(btn);
    list.appendChild(row);
  });
  list.insertAdjacentHTML('beforeend',
    '<div class="stat-row"><span>Skor</span><b>' + G.score + '</b></div>' +
    '<div class="stat-row"><span>Barang terkumpul</span><b>' + G.items + '</b></div>' +
    '<div class="stat-row"><span>Balok tersisa</span><b>' +
      Object.keys(BLOCK_INFO).reduce((a, k) => a + (bag[k] || 0), 0) + '</b></div>' +
    '<div class="stat-row"><span>Hewan di sekitar</span><b>' + animals.length + '</b></div>' +
    '<div class="stat-row"><span>Level</span><b>' + (1 + Math.floor(G.score / 100)) + '</b></div>');
}

/* ================= Layar & simpan ================= */
function startGame(load) {
  let restored = false;
  if (load) {
    try {
      const s = JSON.parse(localStorage.getItem('rob_save') || 'null');
      if (s) {
        const p = s.player || s;
        player.pos.set(p.x || 0, p.y || 0, p.z || 0);
        player.yaw = p.yaw || 0; player.pitch = p.pitch || 0;
        player.hp = p.hp || player.maxhp;
        G.score = s.score || 0; G.items = s.items || 0; G.questDone = !!s.questDone;
        if (s.bag) Object.assign(bag, s.bag);
        if (s.selBlock) selBlock = s.selBlock;
        if (s.selWeapon) selWeapon = s.selWeapon;
        if (s.selPlant) selPlant = s.selPlant;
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
$('btn-new').addEventListener('click', () => {
  G.score = 0; G.items = 0; G.questDone = false;
  bag = resetBag(); selWeapon = 'pick_steel'; selBlock = 'stone'; selPlant = null;
  plants.forEach(p => scene.remove(p.obj)); plants = [];
  animals.forEach(a => scene.remove(a.obj)); animals = [];
  renderHotbar(); updateHandTexture();
  startGame(false);
});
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
function savePayload() {
  return {
    app: 'ROB Realm of Blocks', version: 1, savedAt: new Date().toISOString(),
    player: {
      x: player.pos.x, y: player.pos.y, z: player.pos.z,
      yaw: player.yaw, pitch: player.pitch, hp: player.hp, maxhp: player.maxhp
    },
    score: G.score, items: G.items, questDone: G.questDone,
    bag, selBlock, selWeapon, selPlant
  };
}
function persistSave() {
  try { localStorage.setItem('rob_save', JSON.stringify(savePayload())); } catch (e) {}
}
function backupAccount() {
  persistSave();
  const txt = JSON.stringify(savePayload(), null, 2);
  if (window.RobBridge && typeof window.RobBridge.sendBackupEmail === 'function') {
    window.RobBridge.sendBackupEmail(txt);
    toast('Backup dibuka di aplikasi email — kirim ke emailmu sendiri');
  } else {
    const a = document.createElement('a');
    a.href = 'mailto:?subject=' + encodeURIComponent('ROB backup ' + new Date().toISOString()) +
      '&body=' + encodeURIComponent(txt);
    document.body.appendChild(a); a.click(); a.remove();
    toast('Backup dibuka di aplikasi email');
  }
}
$('btn-save').addEventListener('click', () => {
  persistSave();
  toast('Permainan disimpan di perangkat');
});
$('btn-backup').addEventListener('click', backupAccount);
const volEl = $('opt-vol');
if (volEl) volEl.addEventListener('input', () => {
  soundLevel = Number(volEl.value || 80) / 100;
  Object.values(SFX).forEach(a => { a.volume = 0.45 * soundLevel; });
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
