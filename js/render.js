// Renderer Three.js: dapur 3D bergaya clay / plastisin (bentuk membulat, matte, bergelombang halus).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAP, W, H, COLORS, targetTile, themeOf } from './shared.js';

// ---------- Helper material / mesh ----------
// Tekstur bump halus: kesan permukaan plastisin yang dibentuk tangan.
const clayBump = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#808080';
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 280; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, r = 3 + Math.random() * 10;
    const v = Math.random() > 0.5 ? 255 : 0;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v},0.10)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();

const clay = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, bumpMap: clayBump, bumpScale: 0.6, ...opts });
const matCache = new Map();
const mat = (color) => {
  if (!matCache.has(color)) matCache.set(color, clay({ color }));
  return matCache.get(color);
};

// Sedikit benjolan acak (deterministik per posisi, jadi tidak ada retak di jahitan UV).
function lump(geo, amp = 0.035) {
  geo.computeBoundingSphere();
  const rad = geo.boundingSphere.radius || 1, ph = Math.random() * 20;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / rad, y = pos.getY(i) / rad, z = pos.getZ(i) / rad;
    const n = (Math.sin(x * 2.6 + ph) * Math.cos(y * 2.3 + ph * 1.3) + Math.sin(z * 2.9 + ph * 0.7) * 0.5) / 1.5;
    const k = 1 + amp * n;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  return geo;
}

const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o; };
const box = (w, h, d, c) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.045, (Math.min(w, h, d) / 2) * 0.9)), mat(c));
const cyl = (rt, rb, h, c, _r, _m, seg = 20) => mesh(lump(new THREE.CylinderGeometry(rt, rb, h, Math.max(seg, 14)), 0.025), mat(c));
const sph = (rad, c, _r, sx = 1, sy = 1, sz = 1) => {
  const o = mesh(lump(new THREE.SphereGeometry(rad, 16, 12)), mat(c));
  o.scale.set(sx, sy, sz);
  return o;
};
const rng = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

const deliveryMat = clay({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.3 });

const COUNTER_H = 0.8;
const ITEM_Y = { K: 0.05, S: 0.06 };
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

// ---------- Tema: warna dekor per peta ----------
let THEME = 'indonesia';
const LOOK = {
  indonesia: { bg: 0x1f3a2e, floorA: 0xdca06a, floorB: 0xc98b56, slab: 0x8a5a36, top: 0x9b6a3c, cabinet: 0xd9b98a, plate: 0xf7f7f5 },
  western: { bg: 0x2b2540, floorA: 0xf2f2f2, floorB: 0x30343c, slab: 0x555a63, top: 0x3b4252, cabinet: 0xb53a3a, plate: 0xf7f7f5 },
  japan: { bg: 0x2a2038, floorA: 0xc9c27a, floorB: 0xbdb56c, slab: 0x8a844a, top: 0x5a3b28, cabinet: 0xe9dcc3, plate: 0x2d2d36 },
  india: { bg: 0x3a2230, floorA: 0xe4a23c, floorB: 0xb8452f, slab: 0x7a3b22, top: 0xc79a3b, cabinet: 0x2f6f6b, plate: 0xd8dbe0 },
};

// ---------- Item 3D (origin di dasar) ----------
// -- Western: burger, selada, patty --
function makeBun(part) {
  const g = new THREE.Group();
  if (part !== 'top') {
    const b = cyl(0.22, 0.2, 0.07, 0xd9a55a, 0.6); b.position.y = 0.035; g.add(b);
  }
  if (part !== 'bottom') {
    const y0 = part === 'top' ? 0 : 0.07;
    const d = mesh(lump(new THREE.SphereGeometry(0.23, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0xe0ac5e));
    d.scale.y = 0.75; d.position.y = y0; g.add(d);
    const r = rng(7);
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, rad = 0.04 + r() * 0.12;
      const s = sph(0.015, 0xfff1c9, 0.5, 1.4, 0.6, 1);
      s.position.set(Math.cos(a) * rad, y0 + 0.17 * (1 - rad * 2.2) + 0.02, Math.sin(a) * rad);
      s.rotation.y = a; g.add(s);
    }
  }
  return g;
}

function makeLettuce(s) {
  const g = new THREE.Group();
  const r = rng(s === 'raw' ? 3 : 11);
  if (s === 'raw') {
    const cols = [0x4f9d34, 0x68b845, 0x7fcf55, 0x5cae3c];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = sph(0.13, cols[i % 4], 0.8, 1, 0.8, 0.7);
      leaf.position.set(Math.cos(a) * 0.1, 0.16, Math.sin(a) * 0.1);
      leaf.rotation.y = -a; g.add(leaf);
    }
    const core = sph(0.12, 0xcfe8a0, 0.8); core.position.y = 0.2; g.add(core);
  } else {
    for (let i = 0; i < 9; i++) {
      const p = box(0.1 + r() * 0.08, 0.025, 0.07 + r() * 0.05, r() > 0.5 ? 0xa6e07a : 0x8fd05f, 0.8);
      p.position.set((r() - 0.5) * 0.24, 0.02 + (i % 3) * 0.03, (r() - 0.5) * 0.24);
      p.rotation.set((r() - 0.5) * 0.4, r() * 3, (r() - 0.5) * 0.4);
      g.add(p);
    }
  }
  return g;
}

function makePatty(s) {
  const g = new THREE.Group();
  const c = s === 'raw' ? 0xd9777a : s === 'cooked' ? 0x7a3f22 : 0x171717;
  const p = cyl(0.21, 0.2, 0.065, c, s === 'raw' ? 0.5 : 0.85); p.position.y = 0.033; g.add(p);
  if (s !== 'raw') {
    for (let i = -1; i <= 1; i++) {
      const st = box(0.36, 0.005, 0.025, s === 'cooked' ? 0x3b1d0e : 0x000000, 0.9);
      st.position.set(0, 0.067, i * 0.09); st.rotation.y = 0.5; g.add(st);
    }
  }
  return g;
}

// -- Indonesia: nasi, sate, sayur gado-gado --
// Nasi putih: gundukan di atas alas daun pisang (leaf=false saat di piring).
function makeRice(leaf = true) {
  const g = new THREE.Group();
  if (leaf) { const l = cyl(0.24, 0.24, 0.015, 0x3f9b3c, 0.8); l.position.y = 0.008; g.add(l); }
  const dome = mesh(lump(new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05), mat(0xfaf6e8));
  dome.scale.y = 0.7; dome.position.y = leaf ? 0.015 : 0; g.add(dome);
  const r = rng(5);
  for (let i = 0; i < 14; i++) { // butir nasi
    const a = r() * Math.PI * 2, rad = r() * 0.15;
    const gr = sph(0.018, 0xffffff, 0.5, 1.6, 0.6, 0.7);
    gr.position.set(Math.cos(a) * rad, (leaf ? 0.015 : 0) + 0.13 * (1 - (rad / 0.19) ** 2) + 0.005, Math.sin(a) * rad);
    gr.rotation.y = r() * 3; g.add(gr);
  }
  return g;
}

// Bahan karbo mentah dari peti: karung beras (Indonesia/Jepang) atau adonan (Western/India); dimasak dulu di alat masak 'R'.
function makeBeras() {
  const g = new THREE.Group();
  const body = sph(0.17, 0xd8b777, 0.9, 1, 1.15, 0.85); body.position.y = 0.19; g.add(body);
  const neck = cyl(0.07, 0.1, 0.07, 0xc4a05f); neck.position.y = 0.38; g.add(neck);
  const tie = cyl(0.075, 0.075, 0.02, 0xc0392b); tie.position.y = 0.4; g.add(tie);
  const top = sph(0.07, 0xc4a05f, 0, 1, 0.6, 1); top.position.y = 0.44; g.add(top);
  const label = box(0.13, 0.11, 0.01, 0xf8f4e8); label.position.set(0, 0.2, 0.15); g.add(label);
  const stripe = box(0.13, 0.03, 0.012, 0xc0392b); stripe.position.set(0, 0.2, 0.152); g.add(stripe);
  return g;
}

function makeDough() {
  const g = new THREE.Group();
  const ball = sph(0.14, 0xf3e3b8, 0.9, 1, 0.8, 1); ball.position.y = 0.11; g.add(ball);
  const r = rng(4);
  for (let i = 0; i < 6; i++) { const f = sph(0.02, 0xffffff, 0.9, 1.4, 0.4, 1); const a = r() * 6.28; f.position.set(Math.cos(a) * 0.1, 0.16 + r() * 0.03, Math.sin(a) * 0.1); g.add(f); }
  return g;
}
const makeRawCarb = () => (THEME === 'western' || THEME === 'india' ? makeDough() : makeBeras());

// Isi alat masak karbo saat matang: [pembuat, skala, tinggi dari permukaan meja].
const COOKED_IN = {
  indonesia: [() => makeRice(false), 1.25, 0.3],
  japan: [() => makeRice(false), 1.25, 0.3],
  western: [() => makeBun('whole'), 1.3, 0.3],
  india: [() => makeNaan(), 0.85, 0.52],
};

// Tusuk bambu dengan potongan daging, memanjang di sumbu x. cfg: warna mentah/matang, ukuran potongan, selang-seling.
const SATE = { raw: 0xe7a5a0, cooked: 0x8a4b22, size: 0.085, n: 4 };
const TIKKA = { raw: 0xf3d2a8, cooked: 0xcf4a1e, size: 0.1, n: 4, alt: 0x4a9a3a };
function makeSkewer(s, cfg) {
  const g = new THREE.Group();
  const c = s === 'raw' ? cfg.raw : s === 'cooked' ? cfg.cooked : 0x1b1b1b;
  const gap = cfg.size + 0.005, x0 = -((cfg.n - 1) * gap) / 2;
  const stick = cyl(0.012, 0.012, cfg.n * gap + 0.12, 0xd8b878, 0.9); stick.rotation.z = Math.PI / 2; stick.position.y = 0.035; g.add(stick);
  for (let i = 0; i < cfg.n; i++) {
    const alt = cfg.alt && i % 2 === 1 && s !== 'burnt';
    const m = box(cfg.size, 0.07, cfg.size, alt ? cfg.alt : c, s === 'raw' ? 0.5 : 0.9);
    m.position.set(x0 + i * gap, 0.04, 0); m.rotation.y = i * 0.3; g.add(m);
    if (s === 'cooked' && !alt) { const ch = box(cfg.size * 0.8, 0.01, 0.025, 0x3b1d0e, 0.9); ch.position.set(x0 + i * gap, 0.078, 0); g.add(ch); }
  }
  return g;
}

// Sayur gado-gado: utuh (timun + tomat) atau iris dengan saus kacang.
function makeVeg(s) {
  const g = new THREE.Group();
  const r = rng(s === 'raw' ? 3 : 11);
  if (s === 'raw') {
    const cu = cyl(0.055, 0.05, 0.3, 0x4f9d34, 0.9); cu.rotation.z = Math.PI / 2; cu.position.set(-0.03, 0.06, 0.06); cu.rotation.y = 0.3; g.add(cu);
    const cu2 = cyl(0.05, 0.045, 0.26, 0x68b845, 0.9); cu2.rotation.z = Math.PI / 2; cu2.position.set(0.02, 0.06, -0.08); cu2.rotation.y = -0.2; g.add(cu2);
    for (const [x, z] of [[0.12, 0.05], [0.14, -0.06]]) { const t = sph(0.075, 0xe2433a); t.position.set(x, 0.075, z); g.add(t); const l = sph(0.025, 0x3f8f2a, 0, 1, 0.4, 1); l.position.set(x, 0.145, z); g.add(l); }
  } else {
    const sauce = sph(0.13, 0xb9773a, 0, 1.2, 0.25, 1); sauce.position.set(0, 0.03, 0); g.add(sauce);
    for (let i = 0; i < 7; i++) { // irisan timun
      const d = cyl(0.045, 0.045, 0.016, i % 2 ? 0x8fd05f : 0x7ec04f, 0.9);
      d.position.set((r() - 0.5) * 0.26, 0.02 + (i % 3) * 0.02, (r() - 0.5) * 0.26); d.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5); g.add(d);
    }
    for (let i = 0; i < 4; i++) { // irisan tomat
      const w = box(0.07, 0.025, 0.04, 0xe2433a, 0.8);
      w.position.set((r() - 0.5) * 0.26, 0.05, (r() - 0.5) * 0.26); w.rotation.y = r() * 3; g.add(w);
    }
  }
  return g;
}

// -- Jepang: onigiri, ikan salmon, sunomono --
function makeOnigiri() {
  const g = new THREE.Group();
  const body = mesh(lump(new THREE.CylinderGeometry(0.1, 0.19, 0.14, 3), 0.03), mat(0xfaf6e8)); body.position.y = 0.07; body.rotation.y = Math.PI; g.add(body);
  const nori = mesh(new THREE.CylinderGeometry(0.104, 0.196, 0.065, 3), mat(0x16241b)); nori.position.y = 0.033; nori.rotation.y = Math.PI; g.add(nori);
  return g;
}

function makeFish(s) {
  const g = new THREE.Group();
  const c = s === 'raw' ? 0xf29c88 : s === 'cooked' ? 0xd98c4a : 0x1b1b1b;
  const body = ball(0.1, c, 2.2, 0.6, 1); body.position.y = 0.06; g.add(body);
  const tail = ball(0.07, c, 0.8, 0.25, 1.4); tail.position.set(-0.25, 0.05, 0); tail.rotation.y = 0.5; g.add(tail);
  const eye = ball(0.016, INK); eye.position.set(0.17, 0.1, 0.06); g.add(eye);
  if (s !== 'raw') for (let i = -1; i <= 1; i++) { const m = box(0.02, 0.01, 0.16, s === 'cooked' ? 0x4a2a14 : 0x000000, 0.9); m.position.set(i * 0.08, 0.112, 0); m.rotation.y = 0.5; g.add(m); }
  return g;
}

function makeSunomono(s) {
  const g = new THREE.Group();
  const r = rng(s === 'raw' ? 4 : 13);
  if (s === 'raw') {
    const cu = cyl(0.045, 0.04, 0.3, 0x5ea43e, 0.9); cu.rotation.z = Math.PI / 2; cu.position.set(0, 0.05, 0.08); g.add(cu);
    const dk = cyl(0.05, 0.035, 0.32, 0xf3f1ea, 0.9); dk.rotation.z = Math.PI / 2; dk.position.set(0, 0.055, -0.07); dk.rotation.y = 0.2; g.add(dk);
  } else {
    const wak = sph(0.1, 0x1f5a35, 0, 1.3, 0.3, 1); wak.position.y = 0.03; g.add(wak);
    for (let i = 0; i < 9; i++) {
      const d = cyl(0.04, 0.04, 0.012, i % 2 ? 0x7ec04f : 0xf3f1ea, 0.9);
      d.position.set((r() - 0.5) * 0.26, 0.03 + (i % 3) * 0.015, (r() - 0.5) * 0.24); d.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5); g.add(d);
    }
    for (let i = 0; i < 4; i++) { const sd = sph(0.008, 0xf6ecd2); sd.position.set((r() - 0.5) * 0.2, 0.075, (r() - 0.5) * 0.2); g.add(sd); }
  }
  return g;
}

// -- India: naan, tikka, kachumber --
function makeNaan() {
  const g = new THREE.Group();
  const b = sph(0.22, 0xe8c58a, 0, 1.25, 0.12, 0.92); b.position.y = 0.03; g.add(b);
  const r = rng(9);
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, rad = r() * 0.17;
    const sp = sph(0.022, 0x9a5a22, 0, 1.3, 0.4, 1); sp.position.set(Math.cos(a) * rad * 1.3, 0.054, Math.sin(a) * rad * 0.85); sp.rotation.y = r() * 3; g.add(sp);
  }
  return g;
}

function makeKachumber(s) {
  const g = new THREE.Group();
  const r = rng(s === 'raw' ? 6 : 17);
  if (s === 'raw') {
    for (const [x, z] of [[-0.1, 0.05], [0.0, -0.08]]) { const o = sph(0.075, 0x9c4a8a, 0, 1, 0.9, 1); o.position.set(x, 0.075, z); g.add(o); }
    const t = sph(0.08, 0xe2433a); t.position.set(0.12, 0.08, 0.04); g.add(t);
    const ch = cyl(0.012, 0.006, 0.18, 0x3f8f2a, 0.9); ch.rotation.z = Math.PI / 2; ch.position.set(0.02, 0.03, 0.12); g.add(ch);
  } else {
    const cols = [0xb4559e, 0xe2433a, 0x7ec04f, 0xe2433a, 0xb4559e];
    for (let i = 0; i < 14; i++) {
      const c = box(0.045, 0.035, 0.045, cols[i % cols.length], 0.8);
      c.position.set((r() - 0.5) * 0.26, 0.025 + (i % 3) * 0.025, (r() - 0.5) * 0.26); c.rotation.y = r() * 3; g.add(c);
    }
    for (let i = 0; i < 5; i++) { const l = sph(0.022, 0x2f8f3a, 0, 1, 0.4, 1); l.position.set((r() - 0.5) * 0.2, 0.1, (r() - 0.5) * 0.2); g.add(l); }
  }
  return g;
}

// Bahan per tema.
const makeCarb = (leaf = true) => (THEME === 'western' ? makeBun('whole') : THEME === 'japan' ? makeOnigiri() : THEME === 'india' ? makeNaan() : makeRice(leaf));
const makeMeat = (s) => (THEME === 'western' ? makePatty(s) : THEME === 'japan' ? makeFish(s) : THEME === 'india' ? makeSkewer(s, TIKKA) : makeSkewer(s, SATE));
const makeSayur = (s) => (THEME === 'western' ? makeLettuce(s) : THEME === 'japan' ? makeSunomono(s) : THEME === 'india' ? makeKachumber(s) : makeVeg(s));

// ---------- Wadah ----------
function makePlateBase() {
  const g = new THREE.Group();
  const pc = LOOK[THEME].plate;
  const base = cyl(0.3, 0.2, 0.045, pc, 0.15); base.position.y = 0.022; g.add(base);
  const well = cyl(0.2, 0.19, 0.01, THEME === 'japan' ? 0x24242c : 0xe9e9e6, 0.2); well.position.y = 0.046; g.add(well);
  return g;
}

// Daun pisang: lembar hijau lonjong dengan tulang daun.
function makeLeaf() {
  const g = new THREE.Group();
  const blade = sph(0.32, 0x4aa83f, 0, 1.2, 0.06, 0.85); blade.position.y = 0.02; g.add(blade);
  const vein = box(0.78, 0.012, 0.014, 0x2f7d2c, 0.8); vein.position.y = 0.045; g.add(vein);
  for (const s of [-1, 1]) for (const x of [-0.18, 0, 0.18]) {
    const v = box(0.012, 0.01, 0.16, 0x3a9034, 0.8); v.position.set(x, 0.042, s * 0.1); v.rotation.y = -s * 0.7; g.add(v);
  }
  return g;
}

function makeBoard() { // papan kayu (western)
  const g = new THREE.Group();
  const b = box(0.72, 0.035, 0.5, 0xb98652, 0.8); b.position.y = 0.018; g.add(b);
  const h = box(0.16, 0.035, 0.09, 0xa5743f, 0.8); h.position.set(0.44, 0.018, 0); g.add(h);
  return g;
}

function makeTray() { // nampan bento berlak (jepang)
  const g = new THREE.Group();
  const o = box(0.64, 0.05, 0.5, 0x1c1c22, 0.4); o.position.y = 0.025; g.add(o);
  const i = box(0.58, 0.012, 0.44, 0xb3262e, 0.4); i.position.y = 0.05; g.add(i);
  const d = box(0.012, 0.03, 0.44, 0x1c1c22, 0.4); d.position.set(0.1, 0.06, 0); g.add(d);
  return g;
}
const makeDish3 = () => (THEME === 'western' ? makeBoard() : THEME === 'japan' ? makeTray() : makeLeaf());

// Pohon pisang: batang pucat, daun lebar menjuntai, sesisir pisang.
function makeBananaTree() {
  const g = new THREE.Group();
  const trunk = cyl(0.09, 0.13, 0.55, 0x9bb862, 0.9); trunk.position.y = 0.275; g.add(trunk);
  for (let i = 0; i < 6; i++) {
    const pv = new THREE.Group(); pv.position.y = 0.55; pv.rotation.y = (i / 6) * Math.PI * 2;
    const lf = sph(0.3, i % 2 ? 0x3f9b3c : 0x4aa83f, 0, 1.15, 0.05, 0.42); lf.position.x = 0.3; lf.rotation.z = i % 2 ? 0.3 : -0.25; // sebagian terangkat, sebagian menjuntai
    const rib = box(0.6, 0.012, 0.014, 0x2f7d2c, 0.8); rib.position.y = 0.04; lf.add(rib);
    pv.add(lf); g.add(pv);
  }
  for (let i = 0; i < 5; i++) {
    const b = sph(0.035, 0xe6c349, 0, 1, 2.6, 1); b.position.set(0.13 + (i % 2) * 0.03, 0.42, (i - 2) * 0.04); b.rotation.z = 0.3; g.add(b);
  }
  g.scale.setScalar(1.5);
  return g;
}

// Pemukul per peta (pangkal/pegangan di origin, memanjang ke +y). Warna mencolok + berpendar agar mudah terlihat.
const glowMats = new Map();
const glow = (c) => {
  if (!glowMats.has(c)) glowMats.set(c, clay({ color: c, emissive: c, emissiveIntensity: 0.35 }));
  return glowMats.get(c);
};
const gcyl = (rt, rb, h, c) => mesh(new THREE.CylinderGeometry(rt, rb, h, 16), glow(c));
const gbox = (w, h, d, c) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.02, Math.min(w, h, d) / 2.2)), glow(c));
const at0 = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

function makeBat() { // bat baseball (western)
  const g = new THREE.Group();
  g.add(at0(gcyl(0.05, 0.05, 0.06, 0xffe600), 0, 0));
  g.add(at0(gcyl(0.032, 0.04, 0.32, 0xffffff), 0, 0.17));
  g.add(at0(gcyl(0.036, 0.036, 0.14, 0xffe600), 0, 0.12));
  g.add(at0(gcyl(0.085, 0.04, 0.46, 0xff3b2e), 0, 0.56));
  g.add(at0(gcyl(0.085, 0.085, 0.05, 0xffffff), 0, 0.8));
  return { g, len: 0.85 };
}

function makeBroom() { // sapu lidi (indonesia)
  const g = new THREE.Group();
  g.add(at0(gcyl(0.028, 0.032, 0.7, 0xffd23a), 0, 0.35));
  g.add(at0(gcyl(0.05, 0.05, 0.05, 0xff3b2e), 0, 0.62));
  g.add(at0(gcyl(0.2, 0.05, 0.4, 0xff8a1a), 0, 0.84)); // lidi mekar ke ujung
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = gbox(0.012, 0.32, 0.012, 0xffb347); l.position.set(Math.cos(a) * 0.15, 0.86, Math.sin(a) * 0.15); l.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18); g.add(l); }
  return { g, len: 1.05 };
}

function makeBokken() { // pedang kayu (jepang)
  const g = new THREE.Group();
  g.add(at0(gcyl(0.03, 0.03, 0.26, 0xff3b2e), 0, 0.13));
  g.add(at0(gcyl(0.075, 0.075, 0.025, 0x2b2b30), 0, 0.28));
  g.add(at0(gbox(0.07, 0.62, 0.03, 0x36e0ff), 0, 0.6));
  g.add(at0(gbox(0.075, 0.07, 0.034, 0xffffff), 0, 0.93));
  return { g, len: 0.97 };
}

function makeBelan() { // rolling pin (india)
  const g = new THREE.Group();
  g.add(at0(gcyl(0.026, 0.026, 0.2, 0xffe600), 0, 0.1));
  g.add(at0(gcyl(0.065, 0.065, 0.5, 0xff4fd8), 0, 0.46));
  g.add(at0(gcyl(0.026, 0.026, 0.2, 0xffe600), 0, 0.81));
  for (const y of [0.25, 0.67]) g.add(at0(gcyl(0.07, 0.07, 0.03, 0xffffff), 0, y));
  return { g, len: 0.92 };
}

const WEAPONS = { indonesia: makeBroom, western: makeBat, japan: makeBokken, india: makeBelan };

// Penanda kuning (cincin + panah melayang) agar pemukul yang tergeletak langsung terlihat.
function makeBeacon() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.9 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), new THREE.MeshBasicMaterial({ color: 0xffe600 }));
  arrow.rotation.x = Math.PI; arrow.position.y = 1.25; g.add(arrow);
  g.userData = { ring, arrow };
  return g;
}

// ---------- Hama pencuri (menyesuaikan peta) ----------
function makeRoach() {
  const g = new THREE.Group();
  const dark = 0x2e1a0c;
  const body = sph(0.1, 0x4b2a12, 0, 1, 0.5, 1.7); body.position.y = 0.07; g.add(body);
  const shell = sph(0.085, 0x6b3a18, 0, 0.95, 0.35, 1.5); shell.position.set(0, 0.1, -0.02); g.add(shell);
  const head = sph(0.055, dark); head.position.set(0, 0.07, 0.19); g.add(head);
  for (const s of [-1, 1]) {
    const ant = box(0.008, 0.008, 0.22, dark); ant.position.set(s * 0.04, 0.1, 0.3); ant.rotation.y = s * 0.4; g.add(ant);
  }
  const legs = [];
  for (const s of [-1, 1]) for (const zz of [0.09, 0, -0.09]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.07, 0.06, zz);
    const leg = box(0.16, 0.012, 0.012, dark); leg.position.x = s * 0.08; pivot.add(leg);
    g.add(pivot); legs.push(pivot);
  }
  g.scale.setScalar(1.15);
  return { g, legs, anim: 'y', carryY: 0.15 };
}

// Hewan berkaki empat: rakun, kucing, monyet.
const CRITTERS = {
  raccoon: { fur: 0x8a8f99, belly: 0xcdd1d8, ear: 'round', tail: 'ring', mask: true, nose: 0x222226, scale: 0.9 },
  cat: { fur: 0xe8913a, belly: 0xf8e2c0, ear: 'point', tail: 'long', nose: 0xf5a3b5, scale: 0.85, stripes: true },
  monkey: { fur: 0x7a4a2b, belly: 0xe6c7a0, ear: 'round', tail: 'curl', nose: 0x3a2417, scale: 0.9, face: 0xe6c7a0 },
};
function makeCritter(kind) {
  const P = CRITTERS[kind];
  const g = new THREE.Group();
  const at = (o, x, y, z, parent = g) => { o.position.set(x, y, z); parent.add(o); return o; };
  at(ball(0.23, P.fur, 0.85, 0.8, 1.35), 0, 0.3, 0);
  at(ball(0.19, P.belly, 0.8, 0.5, 1.15), 0, 0.2, 0.02);
  at(ball(0.18, P.fur, 1, 0.95, 1.05), 0, 0.4, 0.34); // kepala
  if (P.face) at(ball(0.13, P.face, 1, 0.9, 0.6), 0, 0.38, 0.45); // wajah monyet
  at(ball(0.085, P.belly, 1, 0.8, 1.1), 0, 0.35, 0.5); // moncong
  at(ball(0.035, P.nose), 0, 0.37, 0.58);
  if (P.mask) at(ball(0.09, 0x2b2b30, 1.9, 0.45, 0.5), 0, 0.45, 0.45); // topeng rakun
  for (const s of [-1, 1]) {
    at(ball(0.028, INK), s * 0.08, 0.45, 0.5);
    if (P.ear === 'point') at(cone(0.065, 0.14, P.fur), s * 0.1, 0.6, 0.3);
    else at(ball(0.07, P.fur, 1, 1, 0.5), s * 0.13, 0.56, 0.3);
    if (P.ear === 'round') at(ball(0.045, P.face || PINK, 1, 1, 0.4), s * 0.13, 0.56, 0.33);
    if (kind === 'cat') { const w = box(0.2, 0.006, 0.006, 0xeeeeee); w.rotation.z = s * 0.15; at(w, s * 0.14, 0.34, 0.56); }
  }
  if (P.stripes) for (let i = 0; i < 3; i++) at(box(0.2, 0.01, 0.03, 0xb86a1c), 0, 0.455 - Math.abs(i - 1) * 0.02, -0.12 + i * 0.12).rotation.z = 0;
  const tail = new THREE.Group(); at(tail, 0, 0.3, -0.3, g);
  if (P.tail === 'ring') {
    for (let i = 0; i < 5; i++) { const t = cyl(0.055, 0.05, 0.1, i % 2 ? 0x2b2b30 : P.fur); t.rotation.x = Math.PI / 2; t.position.z = -0.06 - i * 0.1; tail.add(t); }
    tail.rotation.x = 0.2;
  } else {
    const len = P.tail === 'long' ? 0.5 : 0.55;
    const t = cyl(0.022, 0.035, len, P.fur, 0.8, 0, 12); t.position.set(0, len / 2 * 0.8, -0.05); t.rotation.x = -0.35; tail.add(t);
    if (P.tail === 'curl') { const tip = ball(0.04, P.fur); tip.position.set(0, len * 0.85, -0.2); tail.add(tip); }
  }
  const legs = [];
  const leg = (x, z) => {
    const pv = new THREE.Group(); pv.position.set(x, 0.2, z);
    const l = cyl(0.055, 0.05, 0.2, P.fur); l.position.y = -0.1; pv.add(l);
    const paw = ball(0.06, P.face || P.belly, 1, 0.7, 1.3); paw.position.set(0, -0.19, 0.03); pv.add(paw);
    g.add(pv); legs.push(pv);
  };
  leg(-0.14, 0.2); leg(0.14, 0.2); leg(-0.15, -0.17); leg(0.15, -0.17);
  g.scale.setScalar(P.scale);
  return { g, legs, tail, anim: 'x', carryY: 0.62 };
}
const makePest = (kind) => (kind === 'roach' ? makeRoach() : makeCritter(kind));

// ---------- Isi wadah & item ----------
const DISH_LAYOUT = { // posisi relatif di wadah (nasi/naan/onigiri, lauk, sayur)
  indonesia: { carb: [-0.07, 0.04], carbH: 0.09, meat: [0, 0.04], meatSolo: [0, 0.06], veg: [0.1, -0.1] },
  japan: { carb: [-0.1, 0.02], carbH: 0, meat: [0.08, 0.06], meatSolo: [0, 0.04], veg: [0.1, -0.12] },
  india: { carb: [0, 0], carbH: 0.04, meat: [0, 0], meatSolo: [0, 0.05], veg: [0.1, -0.12] },
};

function makeItem(item, held = false) {
  if (item.t === 'bat') {
    const w = WEAPONS[THEME]();
    const g = new THREE.Group(); g.add(w.g);
    if (!held) { // tergeletak di lantai/meja, dengan penanda kuning
      w.g.rotation.z = Math.PI / 2; w.g.position.set(w.len / 2, 0.07, 0);
      const bc = makeBeacon(); g.add(bc); g.userData.beacon = bc;
    }
    return g;
  }
  if (item.t === 'carcass') { // bangkai hama: kecoak telentang, hewan lain tergeletak miring
    const m = makePest(item.k).g;
    const g = new THREE.Group(); g.add(m);
    // Pose akhir (diputar oleh syncLoose: animasi 'jadi bangkai' saat baru mati).
    g.userData = { pest: m, fin: item.k === 'roach' ? { rx: Math.PI, rz: 0, px: 0, py: 0.14 } : { rx: 0, rz: Math.PI / 2, px: 0.27, py: 0.2 } };
    m.rotation.x = g.userData.fin.rx; m.rotation.z = g.userData.fin.rz; m.position.set(g.userData.fin.px, g.userData.fin.py, 0);
    return g;
  }
  if (item.t === 'plate' || item.t === 'leaf') {
    const g = new THREE.Group();
    let y0 = 0.05, sc = 1;
    if (item.t === 'plate') g.add(makePlateBase());
    else { g.add(makeDish3()); y0 = THEME === 'western' || THEME === 'japan' ? 0.04 : 0.045; if (THEME === 'western') sc = 0.9; }
    const has = (t) => item.c.some((k) => k.startsWith(`${t}:`));
    const many = item.c.length > 1;
    if (THEME === 'western') { // burger: roti bawah, patty, selada, roti atas bertumpuk
      let y = y0;
      const order = { bun: 0, meat: 1, lettuce: 2 };
      [...item.c].sort((a, b) => order[a.split(':')[0]] - order[b.split(':')[0]]).forEach((k) => {
        const [t, s] = k.split(':');
        let m, h;
        if (t === 'bun') { m = makeBun('bottom'); h = 0.07; }
        else if (t === 'meat') { m = makePatty(s); h = 0.065; }
        else { m = makeLettuce(s); h = 0.07; }
        m.scale.setScalar(sc); m.position.y = y; y += h * sc; g.add(m);
      });
      if (has('bun')) { const top = makeBun('top'); top.scale.setScalar(sc); top.position.y = y; g.add(top); }
      return g;
    }
    const L = DISH_LAYOUT[THEME];
    for (const k of item.c) {
      const [t, s] = k.split(':');
      let m;
      if (t === 'bun') {
        m = makeCarb(false); m.scale.setScalar(sc);
        const [cx, cz] = many ? L.carb : [0, 0]; m.position.set(cx * sc, y0, cz * sc);
      } else if (t === 'meat') {
        m = makeMeat(s); m.scale.setScalar(sc); m.rotation.y = 0.5;
        const [mx, mz] = has('bun') ? L.meat : L.meatSolo;
        m.position.set(mx * sc, y0 + (has('bun') ? L.carbH * sc : 0), mz * sc);
      } else {
        m = makeSayur(s); m.scale.setScalar((many ? 0.8 : 1) * sc);
        m.position.set(many ? L.veg[0] * sc : 0, y0, many ? L.veg[1] * sc : 0);
      }
      g.add(m);
    }
    return g;
  }
  if (item.t === 'lettuce') return makeSayur(item.s);
  if (item.t === 'meat') return makeMeat(item.s);
  if (item.t === 'bun') return item.s === 'raw' ? makeRawCarb() : makeCarb(true);
  return new THREE.Group();
}

function makeLabel(text, color = '#fff') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, 128, 44);
  ctx.fillStyle = color; ctx.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  s.scale.set(1.6, 0.4, 1);
  s.renderOrder = 10;
  return s;
}

// ---------- Karakter hewan ----------
const ball = (r, c, sx = 1, sy = 1, sz = 1) => {
  const o = mesh(lump(new THREE.SphereGeometry(r, 20, 14)), mat(c));
  o.scale.set(sx, sy, sz);
  return o;
};
const cone = (r, h, c, seg = 14) => mesh(lump(new THREE.ConeGeometry(r, h, Math.max(seg, 14), 3), 0.025), mat(c));
const INK = 0x16161a, PINK = 0xf5b5c8;
// Warna bulu per pemain (urut sama dengan COLORS); pembeda utama: syal warna pemain.
const FURS = [0x9ca3af, 0xf3efe6, 0xc89b6d, 0x58606e, 0xe8a76b];
const BELLIES = [0xe5e7eb, 0xffffff, 0xf0dcc0, 0xa3a9b5, 0xf6d9b8];

// Tikus berkaki empat (menghadap +z). legs = [KiriDepan, KananDepan, KiriBelakang, KananBelakang].
function makeMouse(color, idx) {
  const fur = FURS[idx % FURS.length], belly = BELLIES[idx % BELLIES.length];
  const g = new THREE.Group();
  const rig = new THREE.Group(); // badan + kaki depan: bisa miring/berdiri saat memotong
  g.add(rig);
  const at = (o, x, y, z, parent = rig) => { o.position.set(x, y, z); parent.add(o); return o; };

  const ring = cyl(0.34, 0.34, 0.02, color, 1, 0, 16); // penanda warna pemain di lantai
  ring.castShadow = false;
  at(ring, 0, 0.012, 0, g);

  at(ball(0.25, fur, 0.82, 0.78, 1.3), 0, 0.3, 0); // badan
  at(ball(0.2, belly, 0.78, 0.5, 1.15), 0, 0.2, 0.02);
  at(ball(0.19, fur, 1, 0.95, 1.05), 0, 0.4, 0.36); // kepala
  const sn = cone(0.085, 0.22, fur); sn.rotation.x = Math.PI / 2; at(sn, 0, 0.35, 0.55);
  at(ball(0.04, PINK), 0, 0.35, 0.67);
  for (const s of [-1, 1]) {
    at(ball(0.03, INK), s * 0.1, 0.45, 0.5);
    at(ball(0.13, fur, 1, 1, 0.35), s * 0.15, 0.57, 0.3).rotation.y = s * 0.35;
    at(ball(0.09, PINK, 1, 1, 0.3), s * 0.15, 0.57, 0.33).rotation.y = s * 0.35;
    const w = box(0.2, 0.008, 0.008, 0x555555); w.rotation.z = s * 0.15; at(w, s * 0.14, 0.34, 0.6);
  }
  const scarf = mesh(new THREE.TorusGeometry(0.17, 0.045, 10, 22), mat(color)); // syal warna pemain
  at(scarf, 0, 0.34, 0.2);

  const tail = new THREE.Group(); // ekor pink melengkung ke atas
  at(tail, 0, 0.28, -0.32);
  const t = cyl(0.018, 0.04, 0.55, PINK, 0.8, 0, 12); t.rotation.x = Math.PI / 2; t.position.z = -0.27; tail.add(t);
  tail.rotation.x = 0.3;

  const leg = (x, z, parent, big) => {
    const pv = new THREE.Group();
    pv.position.set(x, 0.2, z);
    const l = cyl(big ? 0.065 : 0.055, 0.05, 0.2, fur);
    l.position.y = -0.1; pv.add(l);
    const paw = ball(big ? 0.07 : 0.06, PINK, 1, 0.7, big ? 1.4 : 1.2);
    paw.position.set(0, -0.19, 0.03); pv.add(paw);
    parent.add(pv);
    return pv;
  };
  const legs = [leg(-0.14, 0.2, rig, false), leg(0.14, 0.2, rig, false), leg(-0.15, -0.17, g, true), leg(0.15, -0.17, g, true)];
  // Pisau di kaki depan kanan: hanya tampak saat memotong (bilah mengarah ke -z lokal = ke bawah saat dihentak).
  const knife = new THREE.Group();
  knife.add(box(0.05, 0.055, 0.13, 0x5b3a1a));
  const blade = box(0.024, 0.11, 0.32, 0xeef1f6);
  blade.position.set(0, 0.015, -0.21);
  knife.add(blade);
  knife.position.set(0, -0.19, 0.03);
  knife.scale.setScalar(1.6);
  knife.visible = false;
  legs[1].add(knife);
  return { g, rig, legs, tail, knife };
}

// ---------- Dekor peta (properti di tepi lantai) ----------
const emissiveMat = (color, glow) => clay({ color, emissive: glow, emissiveIntensity: 0.9 });
const PROPS = {
  pot() {
    const g = new THREE.Group();
    const p = cyl(0.17, 0.12, 0.22, 0xb5651d); p.position.y = 0.11; g.add(p);
    for (const [x, y, z, r] of [[0, 0.38, 0, 0.2], [0.12, 0.3, 0.08, 0.14], [-0.12, 0.32, -0.06, 0.15]]) { const b = sph(r, 0x3f9b3c, 0, 1, 0.85, 1); b.position.set(x, y, z); g.add(b); }
    return g;
  },
  jar() { // gentong tanah liat
    const g = new THREE.Group();
    const b = sph(0.3, 0x8a4f2b, 0, 1, 1.1, 1); b.position.y = 0.32; g.add(b);
    const n = cyl(0.14, 0.18, 0.14, 0x8a4f2b); n.position.y = 0.66; g.add(n);
    const r = cyl(0.17, 0.17, 0.04, 0x6e3b1d); r.position.y = 0.74; g.add(r);
    return g;
  },
  bamboo() {
    const g = new THREE.Group();
    [[0, 0, 1.7], [0.14, 0.06, 1.35], [-0.12, -0.05, 1.5]].forEach(([x, z, h], k) => {
      const s = cyl(0.04, 0.045, h, 0x6fae3c, 0.9, 0, 12); s.position.set(x, h / 2, z); g.add(s);
      for (let j = 1; j < 5; j++) { const r = cyl(0.05, 0.05, 0.025, 0x4f8a2a, 0.9, 0, 12); r.position.set(x, (h * j) / 5, z); g.add(r); }
      const lf = sph(0.16, 0x4aa83f, 0, 1.6, 0.12, 0.5); lf.position.set(x + 0.1, h - 0.1 - k * 0.05, z); lf.rotation.z = 0.4; g.add(lf);
    });
    return g;
  },
  barrel() {
    const g = new THREE.Group();
    const b = cyl(0.27, 0.24, 0.62, 0x8a5a2b); b.position.y = 0.31; g.add(b);
    for (const y of [0.15, 0.47]) { const r = cyl(0.275, 0.275, 0.035, 0x2f2f35); r.position.y = y; g.add(r); }
    return g;
  },
  lamp() { // tiang lampu
    const g = new THREE.Group();
    const p = cyl(0.035, 0.05, 1.5, 0x2b2b30); p.position.y = 0.75; g.add(p);
    const l = mesh(new THREE.SphereGeometry(0.15, 14, 10), emissiveMat(0xfff1b0, 0xffd45a)); l.position.y = 1.58; g.add(l);
    return g;
  },
  lantern() { // lampion kertas merah di atas tiang pendek
    const g = new THREE.Group();
    const p = cyl(0.03, 0.04, 0.5, 0x3a2a1c); p.position.y = 0.25; g.add(p);
    const l = mesh(new THREE.SphereGeometry(0.2, 14, 10), emissiveMat(0xd62d20, 0xff5a3a)); l.scale.y = 1.25; l.position.y = 0.78; g.add(l);
    for (const y of [0.55, 1.01]) { const c = cyl(0.1, 0.1, 0.04, 0x1c1c1c); c.position.y = y; g.add(c); }
    return g;
  },
  bonsai() {
    const g = new THREE.Group();
    const p = box(0.4, 0.14, 0.3, 0x5a3b28); p.position.y = 0.07; g.add(p);
    const t = cyl(0.03, 0.05, 0.3, 0x4a3320); t.position.set(0, 0.28, 0); t.rotation.z = 0.2; g.add(t);
    for (const [x, y, z, r] of [[0.05, 0.5, 0, 0.17], [-0.12, 0.42, 0.04, 0.13], [0.14, 0.4, -0.05, 0.12]]) { const b = sph(r, 0x2f7d3a, 0, 1.2, 0.8, 1); b.position.set(x, y, z); g.add(b); }
    return g;
  },
  brass() { // kendi kuningan
    const g = new THREE.Group();
    const m = clay({ color: 0xd4a84b, roughness: 0.35, metalness: 0.7 });
    const b = mesh(lump(new THREE.SphereGeometry(0.26, 16, 12), 0.02), m); b.scale.y = 0.9; b.position.y = 0.26; g.add(b);
    const n = mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.16, 16), m); n.position.y = 0.55; g.add(n);
    const r = mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.05, 16), m); r.position.y = 0.66; g.add(r);
    return g;
  },
  marigold() {
    const g = new THREE.Group();
    const p = cyl(0.18, 0.13, 0.22, 0xa23a22); p.position.y = 0.11; g.add(p);
    const r = rng(3);
    for (let i = 0; i < 9; i++) { const f = sph(0.07, i % 2 ? 0xff9f1a : 0xffc233); f.position.set((r() - 0.5) * 0.26, 0.28 + r() * 0.1, (r() - 0.5) * 0.26); g.add(f); }
    return g;
  },
  torii() { // gerbang torii besar
    const g = new THREE.Group();
    for (const s of [-1, 1]) { const p = cyl(0.09, 0.11, 1.9, 0xd62d20); p.position.set(s * 0.75, 0.95, 0); g.add(p); }
    const k = box(2.3, 0.12, 0.22, 0x1c1c1c); k.position.y = 1.95; g.add(k);
    const t = box(1.85, 0.09, 0.12, 0xd62d20); t.position.y = 1.65; g.add(t);
    return g;
  },
  rangoli() { // pola bunga di lantai
    const g = new THREE.Group();
    [[0.95, 0xfff4e0], [0.78, 0xe2433a], [0.6, 0xffc233], [0.42, 0x8a3ab9], [0.24, 0xffffff]].forEach(([r, c], i) => {
      const d = mesh(new THREE.CylinderGeometry(r, r, 0.01, 20), mat(c)); d.position.y = 0.012 + i * 0.004; d.castShadow = false; g.add(d);
    });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const p = sph(0.1, 0xff9f1a, 0, 1, 0.1, 1); p.position.set(Math.cos(a) * 0.68, 0.035, Math.sin(a) * 0.68); g.add(p); }
    return g;
  },
};
const DECOR = {
  indonesia: { rim: ['bamboo', 'pot', 'jar', 'pot'] },
  western: { rim: ['barrel', 'lamp', 'barrel', 'pot'] },
  japan: { rim: ['lantern', 'bonsai', 'lantern', 'bonsai'], gate: true },
  india: { rim: ['brass', 'marigold', 'brass', 'marigold'], rangoli: true },
};

// ---------- Renderer ----------
export class Renderer {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2b2540);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.playerObjs = new Map();
    this.stationObjs = new Map();
    this.burners = new Map();
    this.flames = new Map();
    this.knives = new Map();
    this.chopping = new Set();
    this.hintObjs = new Map();
    this.looseObjs = new Map();
    this.hintKeys = new Set();
    this.t = 0;
    this.shards = []; // pecahan piring
    this.roachObjs = new Map();
    this.floaters = []; // teks melayang
    this.trees = new Map(); // pohon pisang (bergoyang saat daun diambil)
    this.cookers = new Map(); // alat masak karbo: tutup + lampu
    this.themeId = null;
    this.pestKind = 'roach';
    this.setTheme('indonesia');
    this.addLights();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  // Foto kepala tikus 3D (canvas kecil terpisah) untuk panel tooltip.
  initPortrait(canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(1);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8c8199, 1.8));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 2, 3); scene.add(key);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    cam.position.set(0.3, 0.62, 1.45);
    cam.lookAt(0, 0.46, 0.4);
    this.portrait = { r, scene, cam, mouse: null, color: null, canvas };
  }

  setPortrait(color) {
    const P = this.portrait;
    if (!P || P.color === color) return;
    P.color = color;
    if (P.mouse) P.scene.remove(P.mouse);
    const m = makeMouse(color, Math.max(0, COLORS.indexOf(color)));
    m.g.children[1].visible = false; // cincin lantai (anak ke-2 setelah rig)
    P.mouse = m.g;
    P.scene.add(P.mouse);
  }

  drawPortrait() {
    const P = this.portrait;
    if (!P || !P.mouse || !P.canvas.offsetParent) return; // lewati bila panel tersembunyi
    P.mouse.rotation.y = Math.sin(this.t * 1.6) * 0.3; // menoleh pelan
    P.mouse.position.y = Math.sin(this.t * 2.4) * 0.01;
    P.r.render(P.scene, P.cam);
  }

  addLights() {
    this.scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8c8199, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
    sun.position.set(W / 2 - 4, 13, H / 2 + 6);
    sun.target.position.set(W / 2, 0, H / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -W * 0.6, right: W * 0.6, top: H * 0.7, bottom: -H * 0.7, near: 1, far: 50 });
    this.scene.add(sun, sun.target);
  }

  // Ganti peta: bangun ulang dunia (lantai, stasiun, dekor) sesuai tema.
  setTheme(id) {
    if (this.themeId === id) return;
    this.themeId = id; THEME = id;
    this.pestKind = themeOf(id).pest.kind;
    this.scene.background = new THREE.Color(LOOK[id].bg);
    if (this.world) this.scene.remove(this.world);
    this.world = new THREE.Group();
    this.scene.add(this.world);
    for (const m of [this.knives, this.burners, this.flames, this.trees, this.cookers]) m.clear();
    for (const m of [this.stationObjs, this.looseObjs, this.roachObjs]) { for (const o of m.values()) this.scene.remove(o.g); m.clear(); }
    this.buildWorld();
  }

  buildWorld() {
    const L = LOOK[THEME];
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const ch = MAP[j][i];
        if (ch !== '#') { // tembok tidak digambar (tetap jadi penghalang tak terlihat)
          const tile = box(1, 0.1, 1, (i + j) % 2 ? L.floorA : L.floorB);
          tile.scale.set(0.97, 1, 0.97); tile.position.set(i + 0.5, -0.05, j + 0.5); tile.castShadow = false;
          this.world.add(tile);
          if (ch !== '.') this.buildStation(ch, i, j);
        }
      }
    }
    const slab = box(W - 2, 0.1, H - 2, L.slab);
    slab.scale.set(1, 1, 1); slab.position.set(W / 2, -0.12, H / 2); slab.castShadow = false;
    this.world.add(slab);
    this.buildDecor();
    if (!this.highlight) {
      const hl = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, COUNTER_H + 0.05, 1.03)),
        new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true }),
      );
      hl.visible = false;
      this.highlight = hl;
      this.scene.add(hl);
    }
  }

  // Properti di jalur tembok tak terlihat (tepi luar), plus hiasan lantai khas tiap peta.
  buildDecor() {
    const D = DECOR[THEME];
    const put = (kind, x, z, rot = 0) => { const o = PROPS[kind](); o.position.set(x, 0, z); o.rotation.y = rot; this.world.add(o); return o; };
    let k = 0;
    for (let x = 2.5; x < W - 1; x += 2) { put(D.rim[k % D.rim.length], x, 0.5); put(D.rim[(k + 2) % D.rim.length], x, H - 0.5, Math.PI); k++; }
    for (let z = 3.5; z < H - 2; z += 2) { put(D.rim[k % D.rim.length], 0.5, z, Math.PI / 2); put(D.rim[(k + 2) % D.rim.length], W - 0.5, z, -Math.PI / 2); k++; }
    if (D.gate) put('torii', W / 2, 0.5);
    if (D.rangoli) for (const [x, z] of [[2, 2], [W - 2, 2], [2, H - 2], [W - 2, H - 2]]) put('rangoli', x, z);
  }

  buildStation(ch, i, j) {
    const x = i + 0.5, z = j + 0.5;
    const add = (o, px = 0, py = 0, pz = 0) => { o.position.set(x + px, py, z + pz); this.world.add(o); return o; };
    const open = DIRS.filter(([dx, dz]) => MAP[j + dz] && MAP[j + dz][i + dx] === '.');

    if (ch === 'X') { // tong sampah
      add(cyl(0.4, 0.35, 0.8, 0x4b5563, 0.4, 0.6), 0, 0.4);
      add(cyl(0.43, 0.43, 0.05, 0x1f2937, 0.4, 0.5), 0, 0.82);
      add(box(0.16, 0.04, 0.06, 0x9ca3af, 0.3, 0.9), 0, 0.87);
      return;
    }

    if (ch === 'S') { // kompor
      add(box(1, 0.8, 1, 0xaab0ba, 0.35, 0.85), 0, 0.4);
      add(box(0.96, 0.02, 0.96, 0x0f1216, 0.12, 0.5), 0, 0.81);
      const burnMat = clay({ color: 0x22262c, emissive: 0xff4a1a, emissiveIntensity: 0 });
      const ring = mesh(new THREE.TorusGeometry(0.27, 0.035, 10, 28), burnMat);
      ring.rotation.x = Math.PI / 2; add(ring, 0, 0.83);
      this.burners.set(`${i},${j}`, burnMat);
      const flames = new THREE.Group();
      flames.position.set(x, 0.83, z);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 10), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffa31a : 0xff5a1a }));
        cone.position.set(Math.cos(a) * 0.27, 0.06, Math.sin(a) * 0.27);
        flames.add(cone);
      }
      flames.visible = false;
      this.world.add(flames);
      this.flames.set(`${i},${j}`, flames);
      add(cyl(0.3, 0.26, 0.06, 0x2b2f36, 0.4, 0.7), 0, 0.85);
      add(box(0.28, 0.03, 0.06, 0x2b2f36, 0.5, 0.5), 0.44, 0.87);
      for (const [dx, dz] of open) {
        const k = cyl(0.045, 0.045, 0.05, 0x111418, 0.4, 0.5, 6);
        if (dz) k.rotation.x = Math.PI / 2; else k.rotation.z = Math.PI / 2;
        add(k, dx * 0.52, 0.62, dz * 0.52);
      }
      return;
    }

    // Kabinet dasar (meja, talenan, peti, piring, loket, alat masak)
    add(box(0.9, 0.08, 0.9, 0x24262b, 0.8), 0, 0.04);
    add(box(1, 0.66, 1, LOOK[THEME].cabinet, 0.5), 0, 0.41);
    const top = new THREE.Mesh(new RoundedBoxGeometry(1, 0.06, 1, 3, 0.025), ch === 'D' ? deliveryMat : mat(LOOK[THEME].top));
    top.castShadow = top.receiveShadow = true;
    add(top, 0, 0.77);
    for (const [dx, dz] of open) {
      add(box(dx ? 0.02 : 0.8, 0.5, dz ? 0.02 : 0.8, 0xd5cfbf, 0.6), dx * 0.505, 0.42, dz * 0.505);
      add(box(dx ? 0.03 : 0.22, 0.05, dz ? 0.03 : 0.22, 0xc0c4cc, 0.25, 0.95), dx * 0.525, 0.62, dz * 0.525);
    }

    const T = COUNTER_H;
    if (ch === 'K') {
      add(box(0.72, 0.05, 0.56, 0xc58a4f, 0.65), 0, T + 0.025);
      const knife = new THREE.Group();
      knife.add(box(0.3, 0.012, 0.06, 0xd9dde3, 0.2, 1));
      const grip = box(0.13, 0.03, 0.045, 0x1c1c1c, 0.6); grip.position.set(-0.21, 0.004, 0); knife.add(grip);
      add(knife, 0.2, T + 0.056, -0.2).rotation.y = 0.3;
      this.knives.set(`${i},${j}`, { g: knife, x: x + 0.2, y: T + 0.056, z: z - 0.2, x2: x, z2: z });
    }
    if (ch === 'R') { // alat masak karbo: rice cooker / oven roti / tandoor (tutup berengsel di belakang)
      const lampMat = new THREE.MeshBasicMaterial({ color: 0x555555 });
      const lamp = (y, z, px = 0) => add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), lampMat), px, T + y, z);
      const lid = new THREE.Group();
      let hingeY;
      if (THEME === 'western') { // oven roti: badan logam, jendela gelap, penutup datar
        add(box(0.82, 0.3, 0.64, 0x9aa3ad), 0, T + 0.15);
        add(box(0.54, 0.16, 0.02, 0x1f2937), 0, T + 0.15, 0.325);
        for (const sx of [-0.3, 0.3]) add(sph(0.035, 0x30343c), sx, T + 0.22, 0.33);
        lamp(0.1, 0.33);
        const hatch = box(0.74, 0.03, 0.52, 0x7b838d); hatch.position.set(0, 0.015, 0.27);
        const handle = box(0.3, 0.03, 0.04, 0x30343c); handle.position.set(0, 0.05, 0.5);
        lid.add(hatch, handle); hingeY = 0.3;
      } else if (THEME === 'india') { // tandoor: guci tanah liat, mulut berbara, tutup bundar
        add(cyl(0.28, 0.34, 0.5, 0xb5562b), 0, T + 0.25);
        add(cyl(0.3, 0.32, 0.05, 0x7a3b22), 0, T + 0.12);
        add(cyl(0.27, 0.28, 0.04, 0x3a2a22), 0, T + 0.5);
        add(cyl(0.21, 0.21, 0.01, 0xff7a1a), 0, T + 0.52);
        lamp(0.2, 0.31);
        const cap = cyl(0.27, 0.27, 0.04, 0x7a3b22); cap.position.set(0, 0.02, 0.27);
        const knob = sph(0.04, 0x30343c); knob.position.set(0, 0.07, 0.27);
        lid.add(cap, knob); hingeY = 0.52;
      } else { // rice cooker
        add(cyl(0.33, 0.33, 0.04, 0x30343c), 0, T + 0.02);
        add(cyl(0.3, 0.32, 0.32, 0xf4f4f0), 0, T + 0.18);
        add(cyl(0.305, 0.325, 0.05, 0xe8453c), 0, T + 0.1);
        for (const sx of [-1, 1]) add(box(0.06, 0.08, 0.1, 0x30343c), sx * 0.33, T + 0.28);
        add(box(0.12, 0.07, 0.03, 0x30343c), 0, T + 0.19, 0.315);
        lamp(0.19, 0.335);
        const rim = cyl(0.31, 0.31, 0.03, 0xf4f4f0); rim.position.set(0, 0.01, 0.27);
        const dome = mesh(lump(new THREE.SphereGeometry(0.31, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.02), mat(0xf4f4f0)); dome.scale.y = 0.5; dome.position.set(0, 0.02, 0.27);
        const knob = sph(0.04, 0x30343c); knob.position.set(0, 0.19, 0.27);
        lid.add(rim, dome, knob); hingeY = 0.34;
      }
      add(lid, 0, T + hingeY, -0.27);
      this.cookers.set(`${i},${j}`, { lid, lampMat, open: false, cooking: false });
    }
    if (ch === 'D') {
      add(cyl(0.12, 0.14, 0.03, 0xc9a227, 0.3, 0.9), 0.3, T + 0.015);
      const dome = mesh(lump(new THREE.SphereGeometry(0.1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0xe6c349));
      add(dome, 0.3, T + 0.03);
    }
    if (ch === 'P') {
      for (let k = 0; k < 6; k++) add(cyl(0.3, 0.22, 0.04, LOOK[THEME].plate, 0.15), 0, T + 0.02 + k * 0.045);
    }
    if (ch === 'T') {
      if (THEME === 'indonesia' || THEME === 'india') { const tree = makeBananaTree(); add(tree, 0, T); this.trees.set(`${i},${j}`, tree); }
      else for (let k = 0; k < 4; k++) { const d = makeDish3(); add(d, 0, T + k * (THEME === 'japan' ? 0.055 : 0.04)).rotation.y = (k % 2 ? 0.1 : -0.07); } // tumpukan papan / nampan
    }
    if (ch === 'L' || ch === 'N' || ch === 'M') this.buildCrate(ch, x, z);
  }

  buildCrate(ch, x, z) {
    const T = COUNTER_H, wood = 0xa87b4a;
    const put = (o, px, py, pz) => { o.position.set(x + px, py, z + pz); this.world.add(o); return o; };
    put(box(0.8, 0.03, 0.8, wood, 0.85), 0, T + 0.015, 0);
    for (const [px, pz, w, d] of [[0, -0.39, 0.8, 0.03], [0, 0.39, 0.8, 0.03], [-0.39, 0, 0.03, 0.8], [0.39, 0, 0.03, 0.8]]) {
      put(box(w, 0.2, d, wood, 0.85), px, T + 0.1, pz);
      put(box(w ? w + 0.001 : 0.04, 0.025, d ? d + 0.001 : 0.04, 0x8a6338, 0.9), px, T + 0.1, pz);
    }
    const r = rng(ch.charCodeAt(0));
    const spots = [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19], [0, 0]];
    if (ch === 'L') {
      const sc = { western: 1.35, indonesia: 0.9, japan: 1, india: 1 }[THEME];
      spots.forEach(([px, pz], k) => {
        const m = makeSayur('raw'); m.scale.setScalar(sc);
        put(m, px, T + 0.05 + (k === 4 ? 0.1 : 0), pz).rotation.y = r() * 6;
      });
    } else if (ch === 'N') {
      const sack = THEME === 'indonesia' || THEME === 'japan'; // peti berisi karung beras / adonan mentah
      spots.slice(0, sack ? 3 : 5).forEach(([px, pz], k) => {
        const m = makeRawCarb(); m.scale.setScalar(sack ? 0.6 : 1.3);
        put(m, px * (sack ? 0.8 : 1), T + 0.04 + (!sack && k === 4 ? 0.1 : 0), pz * (sack ? 0.8 : 1)).rotation.y = r() * 6;
      });
    } else {
      const sc = { western: 1.3, indonesia: 1.2, japan: 1.3, india: 1.2 }[THEME];
      for (let k = 0; k < 4; k++) {
        const m = makeMeat('raw'); m.scale.setScalar(sc);
        put(m, (r() - 0.5) * 0.06, T + 0.04 + k * 0.08, (r() - 0.5) * 0.06).rotation.y = r() * 6;
      }
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    const a = w / h;
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const dist = Math.max(H * 0.5 / t, W * 0.5 / (t * a)) * 1.05;
    const center = new THREE.Vector3(W / 2, 0, H / 2 + 0.4);
    this.camera.position.copy(center).add(new THREE.Vector3(0, 0.85, 0.52).normalize().multiplyScalar(dist));
    this.camera.lookAt(center);
  }

  syncPlayer(p, dt) {
    let o = this.playerObjs.get(p.id);
    if (!o) {
      const chef = makeMouse(p.c, Math.max(0, COLORS.indexOf(p.c)));
      const label = makeLabel(p.n); label.position.y = 1.0; chef.g.add(label);
      chef.g.position.set(p.x, 0, p.z);
      this.scene.add(chef.g);
      o = { ...chef, hold: null, sig: '', rise: 0, swingT: 0, wPrev: 0, vomitT: 0, vPrev: 0, puddled: false, phase: Math.random() * 6 };
      this.playerObjs.set(p.id, o);
    }
    const px = o.g.position.x, pz = o.g.position.z;
    const k = 1 - Math.exp(-18 * dt);
    o.g.position.x += (p.x - px) * k;
    o.g.position.z += (p.z - pz) * k;
    const speed = Math.hypot(o.g.position.x - px, o.g.position.z - pz) / Math.max(dt, 1e-4);
    const moving = speed > 0.6;

    if (p.fx || p.fz) {
      const target = Math.atan2(p.fx, p.fz);
      let d = target - o.g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      o.g.rotation.y += d * (1 - Math.exp(-16 * dt));
    }
    const sprint = speed > 5.6;
    if (moving) o.phase += dt * 13 * Math.min(1.8, Math.max(0.7, speed / 4.6));
    const sw = moving ? Math.sin(o.phase) : 0;
    o.tail.rotation.y = Math.sin(this.t * (moving ? 12 : 3) + o.phase) * (moving ? 0.5 : 0.25);
    const [fl, fr, bl, br] = o.legs;
    // Gerak 4 kaki: kaki diagonal berayun bersamaan.
    bl.rotation.x = -sw * 0.8; br.rotation.x = sw * 0.8;
    if (o.vomitT > 0) { // muntah: badan membungkuk, perut bergejolak, kaki depan menapak
      o.vomitT -= dt;
      const u = Math.min(1, 1 - o.vomitT);
      o.rig.rotation.x += (0.6 - o.rig.rotation.x) * 0.4;
      o.rig.position.y = 0.01 + Math.abs(Math.sin(this.t * 32)) * 0.025;
      fl.rotation.x = fr.rotation.x = 0.15;
      this.puke(o, dt, u);
    } else if (p.k) { // memotong: berdiri di kaki belakang, kaki depan mengetuk
      // a = 0 saat pisau menghantam (sinkron dengan bunyi), 1 saat terangkat tinggi.
      const a = Math.abs(Math.sin(this.t * 16));
      o.rig.rotation.x += (-0.8 - o.rig.rotation.x) * 0.3;
      fl.rotation.x += (-0.7 - fl.rotation.x) * 0.3;
      fr.rotation.x += (-0.9 - a * 1.5 - fr.rotation.x) * 0.85;
      o.rig.position.y = a * 0.03;
    } else if (o.swingT > 0) { // memukul dengan bat
      o.swingT -= dt;
      const u = Math.min(1, 1 - o.swingT / 0.3);
      const down = u < 0.25 ? 0 : Math.min(1, (u - 0.25) / 0.45);
      o.rig.rotation.x += (-0.8 + 0.8 * down - o.rig.rotation.x) * 0.5;
      fl.rotation.x = fr.rotation.x = -2.4 + 1.5 * down;
      o.rig.position.y = 0.03;
    } else if (o.rise > 0) { // ambil/taruh: berdiri di 2 kaki, kedua kaki depan terangkat
      o.rise -= dt;
      const up = Math.sin(Math.min(1, o.rise / 0.45) * Math.PI); // naik cepat, turun halus
      o.rig.rotation.x += (-0.9 * up - o.rig.rotation.x) * 0.5;
      fl.rotation.x = fr.rotation.x = -2.2 * up;
      o.rig.position.y = 0.04 * up;
    } else {
      o.rig.rotation.x += ((sprint ? 0.1 : 0) - o.rig.rotation.x) * 0.3; // merunduk saat lari
      fl.rotation.x = sw * 0.8; fr.rotation.x = -sw * 0.8;
      o.rig.position.y = moving ? Math.abs(Math.sin(o.phase)) * 0.03 : 0;
    }

    o.knife.visible = !!p.k;
    if (p.w && !o.wPrev) o.swingT = 0.3;
    o.wPrev = p.w;
    if (p.v && !o.vPrev) { o.vomitT = 1; o.puddled = false; this.popLabel('🤢', '#fff', o.g.position.x, 1.0, o.g.position.z); }
    o.vPrev = p.v;
    const sig = JSON.stringify(p.h);
    if (sig !== o.sig) {
      if (o.sig !== '') o.rise = 0.45; // bukan spawn pertama: pose ambil/taruh
      o.sig = sig;
      if (o.hold) o.g.remove(o.hold);
      o.hold = p.h ? makeItem(p.h, true) : null;
      if (o.hold) { o.hold.position.set(0, 0.6, 0.02); o.g.add(o.hold); } // dibawa di punggung
    }
    if (o.hold && p.h && p.h.t === 'bat') { // bat digenggam di depan, diayun ke arah hadap
      const u = o.swingT > 0 ? Math.min(1, 1 - o.swingT / 0.3) : -1;
      const ang = u < 0 ? -0.5 : u < 0.25 ? -0.5 - 1.3 * (u / 0.25) : -1.8 + 3.4 * Math.pow(Math.min(1, (u - 0.25) / 0.45), 0.6);
      o.hold.position.set(0.13, 0.28, 0.12);
      o.hold.rotation.x = ang;
    }
  }

  syncStations(list) {
    const seen = new Set();
    for (const [key, item, prog] of list) {
      seen.add(key);
      const [i, j] = key.split(',').map(Number);
      const type = MAP[j][i];
      let o = this.stationObjs.get(key);
      const sig = JSON.stringify(item);
      if (!o) {
        const g = new THREE.Group();
        g.position.set(i + 0.5, COUNTER_H, j + 0.5);
        const bg = box(0.8, 0.07, 0.07, 0x111111, 0.8);
        const fg = box(0.76, 0.09, 0.09, 0x22c55e, 0.6);
        bg.position.set(0, 0.62, 0.42); fg.position.set(0, 0.62, 0.42);
        g.add(bg, fg);
        let puffs = null;
        if (type === 'S' || type === 'R') {
          puffs = [0, 1, 2, 3].map(() => {
            const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
            g.add(m);
            return m;
          });
        }
        let sparks = null, bits = null;
        if (type === 'S') {
          sparks = [0, 1, 2, 3].map(() => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
            g.add(m);
            return m;
          });
        }
        if (type === 'K') {
          bits = [0, 1, 2, 3, 4, 5].map((k) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.05), new THREE.MeshBasicMaterial({ color: k % 2 ? 0x8fd05f : 0xa6e07a }));
            g.add(m);
            return m;
          });
        }
        this.scene.add(g);
        o = { g, fg, bg, mesh: null, sig: '', puffs, sparks, bits, type };
        this.stationObjs.set(key, o);
      }
      if (o.sig !== sig) {
        o.sig = sig;
        if (o.mesh) o.g.remove(o.mesh);
        const [make, sc, y] = COOKED_IN[THEME]; // alat masak karbo: hanya isi matang yang terlihat
        o.mesh = type === 'R' ? (item.s === 'cooked' ? make() : new THREE.Group()) : makeItem(item);
        if (type === 'R') o.mesh.scale.setScalar(sc);
        o.mesh.position.y = type === 'R' ? y : ITEM_Y[type] || 0;
        o.g.add(o.mesh);
      }
      o.item = item;
      const show = prog > 0;
      o.bg.visible = o.fg.visible = show;
      o.fg.scale.x = Math.max(prog, 0.001);
      o.fg.position.x = -0.38 * (1 - prog);
      o.fg.material = mat(item.s === 'cooked' ? 0xef4444 : 0x22c55e, 0.6);
    }
    for (const [key, o] of this.stationObjs) {
      if (!seen.has(key)) { this.scene.remove(o.g); this.stationObjs.delete(key); }
    }
    for (const [key, c] of this.cookers) {
      const it = this.stationObjs.get(key)?.item;
      c.cooking = !!it && it.s === 'raw'; c.open = !!it && it.s === 'cooked';
      c.lampMat.color.setHex(c.cooking ? 0xff3b30 : c.open ? 0x34d399 : 0x555555);
    }
    for (const [key, m] of this.burners) m.emissiveIntensity = seen.has(key) ? 1.6 : 0;
    for (const [key, f] of this.flames) f.visible = seen.has(key);
  }

  // Benda lepas (rigid body dari host): posisi dihaluskan, berputar saat bergerak.
  syncLoose(list, dt) {
    const seen = new Set();
    const k = 1 - Math.exp(-24 * dt);
    for (const [id, item, x, z, y, stink] of list) {
      seen.add(id);
      const sig = JSON.stringify(item);
      let o = this.looseObjs.get(id);
      if (!o) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        const m = makeItem(item);
        g.add(m);
        this.scene.add(g);
        o = { g, m, sig, born: this.t, fumes: null };
        this.looseObjs.set(id, o);
      }
      if (o.sig !== sig) { o.g.remove(o.m); o.m = makeItem(item); o.g.add(o.m); o.sig = sig; }
      const dx = x - o.g.position.x, dz = z - o.g.position.z;
      o.g.position.x += dx * k;
      o.g.position.z += dz * k;
      o.g.position.y += (y - o.g.position.y) * Math.min(1, k * 1.4);
      o.g.rotation.y += Math.hypot(dx, dz) * 5;
      if (item.t === 'carcass') this.animateCarcass(o, !!stink);
    }
    for (const [id, o] of this.looseObjs) {
      if (!seen.has(id)) { this.scene.remove(o.g); this.looseObjs.delete(id); }
    }
  }

  // Kecoak dari host: posisi dihaluskan, kaki berlari, membawa curiannya.
  syncRoaches(list, dt) {
    const seen = new Set();
    const k = 1 - Math.exp(-20 * dt);
    for (const [id, x, z, a, carry] of list) {
      seen.add(id);
      let o = this.roachObjs.get(id);
      if (!o) {
        const r = makePest(this.pestKind);
        r.g.position.set(x, 0, z); r.g.rotation.y = a;
        this.scene.add(r.g);
        o = { ...r, carry: null, sig: '' };
        this.roachObjs.set(id, o);
      }
      const px = o.g.position.x, pz = o.g.position.z;
      o.g.position.x += (x - px) * k; o.g.position.z += (z - pz) * k;
      const moving = Math.hypot(o.g.position.x - px, o.g.position.z - pz) / Math.max(dt, 1e-4) > 0.3;
      let d = a - o.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      o.g.rotation.y += d * (1 - Math.exp(-14 * dt));
      if (o.anim === 'y') { // kecoak: kaki mengais
        o.legs.forEach((l, i) => { l.rotation.y = moving ? Math.sin(this.t * 38 + i * 2.1) * 0.55 : 0; });
        o.g.position.y = moving ? Math.abs(Math.sin(this.t * 38)) * 0.008 : 0;
      } else { // hewan berkaki empat: kaki diagonal berayun bersamaan
        o.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(this.t * 16 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.8 : 0; });
        o.g.position.y = moving ? Math.abs(Math.sin(this.t * 16)) * 0.03 : 0;
        if (o.tail) o.tail.rotation.y = Math.sin(this.t * (moving ? 10 : 3)) * 0.4;
      }
      const sig = JSON.stringify(carry);
      if (sig !== o.sig) {
        o.sig = sig;
        if (o.carry) o.g.remove(o.carry);
        o.carry = carry ? makeItem(carry) : null;
        if (o.carry) { o.carry.scale.setScalar(0.5); o.carry.position.set(0, o.carryY, -0.02); o.g.add(o.carry); }
      }
    }
    for (const [id, o] of this.roachObjs) {
      if (!seen.has(id)) { this.scene.remove(o.g); this.roachObjs.delete(id); }
    }
  }

  // Daun diambil dari pohon: pohon bergetar, dua lembar daun melayang jatuh ke meja.
  pickLeaf(i, j) {
    const tr = this.trees.get(`${i},${j}`);
    if (!tr) return false; // peta tanpa pohon (papan/nampan): tidak ada animasi daun
    tr.userData.shake = 0.7;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: k % 2 ? 0x3f9b3c : 0x4aa83f, roughness: 0.7, transparent: true }));
      m.scale.set(0.3, 0.012, 0.16); m.position.set(i + 0.5, COUNTER_H + 1.0, j + 0.5); m.rotation.y = Math.random() * 6;
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, v = 0.3 + Math.random() * 0.4;
      this.shards.push({ m, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0.8 + Math.random(), spin: (Math.random() - 0.5) * 8, life: 2.6, fade: 1.4, s0: m.scale.clone(), floor: COUNTER_H + 0.02, drag: 2.5 });
    }
    return true;
  }

  // Hewan berbulu kena pukul: kepulan debu dan bintang (tanpa darah).
  bonk(x, z) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 16; i++) {
      const star = i % 3 === 0;
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: star ? 0xffd84a : i % 2 ? 0xffffff : 0xd7dbe2, roughness: 0.7, transparent: true, emissive: star ? 0x886600 : 0x000000 }));
      const sz = star ? 0.07 : 0.06 + Math.random() * 0.05;
      m.scale.set(sz, star ? 0.02 : sz, sz); m.position.set(x, 0.35, z); m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 1.8;
      this.shards.push({ m, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.5 + Math.random() * 2, spin: (Math.random() - 0.5) * 14, life: 1.6, fade: 1.1, s0: m.scale.clone() });
    }
  }

  // Kecoak gepeng: bercak + serpihan, memudar perlahan (memakai sistem shards).
  squash(x, z) {
    if (this.pestKind !== 'roach') { this.bonk(x, z); return; }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const add = (color, sx, sz, vx, vz, vy, life) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true }));
      m.scale.set(sx, 0.012, sz); m.position.set(x, vy ? 0.1 : 0.015, z); m.rotation.y = Math.random() * 6;
      this.scene.add(m);
      this.shards.push({ m, vx, vz, vy, spin: (Math.random() - 0.5) * 12, life, fade: 1.8, s0: m.scale.clone() });
    };
    add(0x6b7d2a, 0.32, 0.26, 0, 0, 0, 4);
    add(0x4b2a12, 0.18, 0.14, 0, 0, 0, 4);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 1.6, s = 0.02 + Math.random() * 0.03;
      add(i % 2 ? 0x4b2a12 : 0x6b7d2a, s, s, Math.cos(a) * v, Math.sin(a) * v, 1.5 + Math.random() * 2, 3);
    }
  }

  // Bangkai: animasi 'jadi bangkai' (terguling dari berdiri), lalu kepulan racun hijau bila dibiarkan.
  animateCarcass(o, stink) {
    const ud = o.m.userData, m = ud.pest, f = ud.fin;
    const u = Math.min(1, (this.t - o.born) / 0.7), e = 1 - (1 - u) ** 3;
    m.rotation.x = f.rx * e; m.rotation.z = f.rz * e; m.rotation.y = (1 - e) * Math.sin(u * 22) * 0.35;
    m.position.set(f.px * e, f.py * e + Math.sin(u * Math.PI) * 0.22, 0);
    if (stink && !o.fumes) {
      const mk = (geo, color, op) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
      const disc = mk(new THREE.CylinderGeometry(0.5, 0.5, 0.01, 24), 0x6bd424, 0.28); disc.position.y = 0.02;
      o.g.add(disc);
      const puffs = [0, 1, 2, 3, 4].map(() => { const p = mk(new THREE.SphereGeometry(0.12, 10, 8), 0x9be33a, 0.5); o.g.add(p); return p; });
      o.fumes = { disc, puffs };
    }
    if (o.fumes) {
      o.fumes.disc.material.opacity = 0.2 + 0.1 * Math.sin(this.t * 3);
      o.fumes.puffs.forEach((p, i) => {
        const w = (this.t * 0.45 + i / 5) % 1;
        p.position.set(Math.sin(w * 6 + i * 2) * 0.18, 0.2 + w * 0.9, Math.cos(w * 5 + i) * 0.18);
        p.scale.setScalar(0.6 + w * 1.6);
        p.material.opacity = 0.5 * (1 - w);
      });
    }
  }

  // Pop-up skor ala Mario: muncul membal, melesat naik, lalu memudar. Ikon di depan angka = sumber poinnya.
  scorePop(x, z, d, icon) {
    const up = d > 0;
    this.popLabel(`${icon || ''} ${up ? '+' : '−'}${Math.abs(d)}`.trim(), up ? '#ffe14a' : '#ff6a5a', x, COUNTER_H + 0.5, z);
    if (up) { // kilau koin
      const geo = new THREE.BoxGeometry(1, 1, 1);
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe14a : 0xffffff, transparent: true }));
        m.scale.set(0.07, 0.07, 0.02); m.position.set(x, COUNTER_H + 0.6, z); this.scene.add(m);
        const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 0.9;
        this.shards.push({ m, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.6 + Math.random() * 1.2, spin: 10, life: 1.0, fade: 0.6, s0: m.scale.clone(), floor: COUNTER_H - 0.3 });
      }
    }
  }

  popLabel(text, color, x, y0, z) {
    const s = makeLabel(text, color);
    s.material.transparent = true;
    s.position.set(x, y0, z);
    this.scene.add(s);
    this.floaters.push({ s, t: 0, y0 });
  }

  // Muntahan: percikan dari mulut tikus ke depan, jatuh ke lantai, lalu genangan.
  puke(o, dt, u) {
    const ry = o.g.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry);
    const geo = this.pukeGeo || (this.pukeGeo = new THREE.BoxGeometry(1, 1, 1));
    const cols = [0xb7c94a, 0xd9d46a, 0x8fb339, 0xe8c07a];
    if (u > 0.2 && u < 0.85) {
      for (let i = 0, n = Math.ceil(dt * 90); i < n; i++) {
        const s = 0.04 + Math.random() * 0.05;
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cols[i % 4], roughness: 0.4, transparent: true }));
        m.scale.set(s, s, s); m.position.set(o.g.position.x + fx * 0.5, 0.22, o.g.position.z + fz * 0.5);
        this.scene.add(m);
        const v = 1.3 + Math.random() * 1.2;
        this.shards.push({ m, vx: fx * v + (Math.random() - 0.5) * 0.7, vz: fz * v + (Math.random() - 0.5) * 0.7, vy: 0.6 + Math.random() * 0.8, spin: 6, life: 3.2, fade: 2, s0: m.scale.clone() });
      }
    }
    if (u > 0.5 && !o.puddled) { // genangan di lantai di depan mulut
      o.puddled = true;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), new THREE.MeshStandardMaterial({ color: 0xb7c94a, roughness: 0.3, transparent: true }));
      m.scale.set(0.34, 0.012, 0.26); m.position.set(o.g.position.x + fx * 0.85, 0.016, o.g.position.z + fz * 0.85); m.rotation.y = ry;
      this.scene.add(m);
      this.shards.push({ m, vx: 0, vz: 0, vy: 0, spin: 0, life: 5, fade: 3, s0: m.scale.clone() });
    }
  }

  animateFloaters(dt) {
    this.floaters = this.floaters.filter((f) => {
      f.t += dt;
      if (f.t >= 1.7) { this.scene.remove(f.s); f.s.material.map.dispose(); f.s.material.dispose(); return false; }
      const pop = Math.min(1, f.t / 0.22), rise = Math.min(1, f.t / 0.6);
      const k = 1 + 0.55 * Math.sin(pop * Math.PI) * (1 - f.t / 1.7); // membal saat muncul
      f.s.scale.set(2.2 * k * Math.min(1, pop * 1.6), 0.55 * k * Math.min(1, pop * 1.6), 1);
      f.s.position.y = f.y0 + 1.1 * (1 - (1 - rise) ** 3) + (f.t > 0.6 ? (f.t - 0.6) * 0.15 : 0);
      f.s.material.opacity = Math.min(1, (1.7 - f.t) / 0.5);
      return true;
    });
  }

  setHints(keys) { this.hintKeys = keys; }

  syncHints() {
    for (const key of this.hintKeys) {
      if (this.hintObjs.has(key)) continue;
      const [i, j] = key.split(',').map(Number);
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(1.04, COUNTER_H + 0.06, 1.04),
        new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.25, depthWrite: false }),
      );
      glow.position.set(i + 0.5, (COUNTER_H + 0.06) / 2, j + 0.5);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 4), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
      arrow.rotation.x = Math.PI;
      this.scene.add(glow, arrow);
      this.hintObjs.set(key, { glow, arrow, i, j });
    }
    for (const [key, o] of this.hintObjs) {
      if (!this.hintKeys.has(key)) { this.scene.remove(o.glow, o.arrow); this.hintObjs.delete(key); continue; }
      const s = Math.sin(this.t * 5);
      o.glow.material.opacity = 0.2 + 0.12 * s;
      o.arrow.position.set(o.i + 0.5, COUNTER_H + 0.8 + s * 0.1, o.j + 0.5);
      o.arrow.rotation.y = this.t * 2;
    }
  }

  animateFx(dt) {
    const t = this.t;
    // Penanda pemukul: cincin berdenyut, panah naik-turun
    const beacon = (m) => {
      const bc = m && m.userData && m.userData.beacon;
      if (!bc) return;
      bc.userData.arrow.position.y = 1.2 + Math.sin(t * 5) * 0.1;
      bc.userData.ring.scale.setScalar(1 + 0.1 * Math.sin(t * 5));
    };
    for (const o of this.looseObjs.values()) beacon(o.m);
    for (const o of this.stationObjs.values()) beacon(o.mesh);
    // Pohon pisang: goyang pelan, bergetar kuat sesaat setelah daunnya diambil
    for (const tr of this.trees.values()) {
      const sh = tr.userData.shake || 0;
      tr.userData.shake = Math.max(0, sh - dt);
      const a = Math.min(1, sh / 0.7);
      tr.rotation.z = Math.sin(t * 1.3) * 0.02 + Math.sin(t * 34) * 0.07 * a * a;
      tr.rotation.x = Math.cos(t * 29) * 0.05 * a;
    }
    // Tutup alat masak karbo: bergetar saat memasak, terbuka saat nasi matang
    for (const c of this.cookers.values()) {
      const target = c.open ? -1.35 : c.cooking ? Math.abs(Math.sin(t * 18)) * -0.05 : 0;
      c.lid.rotation.x += (target - c.lid.rotation.x) * 0.25;
    }
    // Api kompor berkedip
    for (const f of this.flames.values()) {
      if (!f.visible) continue;
      f.children.forEach((c, k) => { c.scale.y = 0.7 + 0.6 * Math.abs(Math.sin(t * 14 + k * 1.7)); c.scale.x = c.scale.z = 0.9 + 0.2 * Math.sin(t * 20 + k); });
    }
    // Pisau mengetuk talenan
    for (const [key, k] of this.knives) {
      const on = this.chopping.has(key);
      k.g.visible = !on; // dipinjam tikus selama memotong
      const tx = on ? k.x2 : k.x, tz = on ? k.z2 : k.z;
      const ty = on ? k.y + 0.03 + Math.abs(Math.sin(t * 16)) * 0.2 : k.y;
      k.g.position.x += (tx - k.g.position.x) * 0.4;
      k.g.position.z += (tz - k.g.position.z) * 0.4;
      k.g.position.y += (ty - k.g.position.y) * (on ? 0.7 : 0.4);
      k.g.rotation.y += ((on ? 0 : 0.3) - k.g.rotation.y) * 0.3;
      k.g.rotation.z += ((on ? Math.sin(t * 16) * 0.15 : 0) - k.g.rotation.z) * 0.5;
    }
    for (const [key, o] of this.stationObjs) {
      if (o.type === 'K') {
        const on = this.chopping.has(key);
        o.bits.forEach((m, k) => {
          m.visible = on;
          if (!on) return;
          const u = (t * 3.2 + k / o.bits.length) % 1, a = k * 1.05, r = u * 0.32;
          m.position.set(Math.cos(a) * r, 0.1 + Math.sin(u * Math.PI) * 0.22, Math.sin(a) * r);
          m.scale.setScalar(1 - u * 0.7);
          m.rotation.set(u * 9, u * 7, 0);
        });
        if (o.mesh) {
          o.mesh.scale.y = on ? 1 - Math.abs(Math.sin(t * 16)) * 0.15 : 1;
          o.mesh.position.x = on ? Math.sin(t * 32) * 0.012 : 0;
        }
      } else if (o.type === 'S') {
        const raw = o.item && o.item.s === 'raw';
        o.sparks.forEach((m, k) => {
          m.visible = raw;
          if (!raw) return;
          const u = (t * 2.6 + k / o.sparks.length) % 1, a = k * 1.7 + 0.5;
          m.position.set(Math.cos(a) * u * 0.26, 0.1 + Math.sin(u * Math.PI) * 0.25, Math.sin(a) * u * 0.26);
          m.scale.setScalar(1 - u * 0.6);
        });
        if (o.mesh) {
          o.mesh.position.y = 0.06 + (raw ? Math.abs(Math.sin(t * 24)) * 0.012 : 0);
          o.mesh.rotation.z = raw ? Math.sin(t * 28) * 0.05 : 0;
        }
      }
    }
    this.animateSteam();
  }

  // Piring pecah: serpihan keramik terlempar, jatuh, lalu menghilang.
  smash(x, z) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const cols = [0xf6f7fb, 0xf6f7fb, 0xe3e8f2, 0xcfd6e4, 0xb9c4d8];
    for (let k = 0; k < 30; k++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cols[k % cols.length], roughness: 0.4, transparent: true }));
      const s = Math.random() < 0.2 ? 0.05 + Math.random() * 0.04 : 0.015 + Math.random() * 0.035; // sedikit besar, kebanyakan serpihan kecil
      m.scale.set(s * (0.5 + Math.random() * 1.6), 0.01 + Math.random() * 0.015, s * (0.4 + Math.random() * 1.4));
      const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 2.6;
      m.position.set(x, 0.1, z);
      m.rotation.y = Math.random() * 6;
      this.scene.add(m);
      const life = 3.5 + Math.random() * 1.5;
      this.shards.push({ m, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.5 + Math.random() * 3, spin: (Math.random() - 0.5) * 22, life, fade: 2.2, s0: m.scale.clone() });
    }
  }

  animateShards(dt) {
    this.shards = this.shards.filter((s) => {
      s.life -= dt;
      const m = s.m;
      if (s.life <= 0) { this.scene.remove(m); m.material.dispose(); return false; }
      const fl = s.floor ?? 0.02;
      if (m.position.y > fl) {
        s.vy -= (s.drag ? 4 : 16) * dt; // daun jatuh melayang (gravitasi kecil)
        if (s.drag) s.vy = Math.max(s.vy, -0.9);
        m.position.x += s.vx * dt; m.position.z += s.vz * dt; m.position.y = Math.max(fl, m.position.y + s.vy * dt);
        m.rotation.y += s.spin * dt; m.rotation.x += s.spin * 0.5 * dt;
        if (m.position.y <= fl) m.rotation.x = 0;
      }
      if (s.life < s.fade) { // larut perlahan: transparan sambil menyusut
        const u = s.life / s.fade;
        m.material.opacity = u;
        m.scale.copy(s.s0).multiplyScalar(0.4 + 0.6 * u);
      }
      return true;
    });
  }

  animateSteam() {
    for (const o of this.stationObjs.values()) {
      if (!o.puffs) continue;
      const burnt = o.item && o.item.s === 'burnt';
      const idle = o.type === 'R' && !(o.item && o.item.s === 'raw'); // alat masak karbo hanya berasap saat memasak
      o.puffs.forEach((m, k) => {
        m.visible = !idle;
        const u = (this.t * 0.55 + k / o.puffs.length) % 1;
        m.position.set(Math.sin(u * 6 + k) * 0.06, 0.2 + u * 0.8, Math.cos(u * 5 + k) * 0.06);
        m.scale.setScalar(0.6 + u * 1.6);
        m.material.opacity = (burnt ? 0.5 : 0.3) * (1 - u);
        m.material.color.setHex(burnt ? 0x2a2a2a : 0xffffff);
      });
    }
  }

  update(snap, myId, dt) {
    if (snap.th) this.setTheme(snap.th);
    this.t += dt;
    const ids = new Set();
    this.chopping = new Set();
    for (const p of snap.players) {
      ids.add(p.id);
      if (p.k) { const [i, j] = targetTile(p); this.chopping.add(`${i},${j}`); }
      this.syncPlayer(p, dt);
    }
    for (const [id, o] of this.playerObjs) {
      if (!ids.has(id)) { this.scene.remove(o.g); this.playerObjs.delete(id); }
    }
    this.syncStations(snap.st);
    this.syncLoose(snap.lo || [], dt);
    this.syncRoaches(snap.rc || [], dt);
    this.animateFx(dt);
    this.animateShards(dt);
    this.animateFloaters(dt);
    this.syncHints();

    const me = snap.players.find((p) => p.id === myId);
    const hl = this.highlight;
    hl.visible = false;
    if (me && snap.ph === 'playing') {
      const [i, j] = targetTile(me);
      if (MAP[j] && MAP[j][i] && MAP[j][i] !== '.' && MAP[j][i] !== '#') {
        hl.visible = true;
        hl.position.set(i + 0.5, COUNTER_H / 2, j + 0.5);
        hl.material.opacity = 0.65 + Math.sin(this.t * 6) * 0.35;
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.drawPortrait();
  }
}
