// Konstanta & definisi yang dipakai simulasi dan renderer.
// Legenda peta: # tembok, . lantai, c meja, L/N/M peti (sayur/nasi/sate),
// K talenan, S kompor, R alat masak karbo (rice cooker / oven roti / tandoor), P tumpukan piring, T wadah kedua (pohon pisang / papan / nampan),
// X tong sampah, D loket saji.
const BASE = [
  '#############',
  '#LcNcMcPccXT#',
  '#...........#',
  '#...........#',
  '#c...cKKc..c#',
  '#...........#',
  '#...........#',
  '#cSSSRc...DD#',
  '#############',
];
// Lantai diperluas PAD tile ke semua sisi; tembok (tak terlihat) hanya di tepi terluar.
export const PAD = 2;
const inner = BASE.slice(1, -1).map((r) => r.slice(1, -1));
const floor = '.'.repeat(inner[0].length + PAD * 2);
const wall = '#'.repeat(floor.length + 2);
export const MAP = [
  wall,
  ...Array(PAD).fill(`#${floor}#`),
  ...inner.map((r) => `#${'.'.repeat(PAD)}${r}${'.'.repeat(PAD)}#`),
  ...Array(PAD).fill(`#${floor}#`),
  wall,
];
export const W = MAP[0].length;
export const H = MAP.length;

export const SPEED = 4.6;
export const SPRINT = 1.65; // pengali kecepatan saat Shift
export const R = 0.3; // setengah ukuran kotak tabrakan pemain
export const GAME_TIME = 180;
export const CHOP_TIME = 2.5;
export const COOK_TIME = 6;
export const CARB_TIME = 7; // beras/adonan di rice cooker / oven / tandoor (tidak gosong)
export const BURN_TIME = 8;
export const ORDER_TIME = 70;
export const ORDER_INTERVAL = 14;
export const MAX_ORDERS = 4;
export const MAX_PLAYERS = 5;

export const SPAWNS = [[5.5, 3.5], [7.5, 3.5], [5.5, 5.5], [7.5, 5.5], [6.5, 5.5]].map(([x, z]) => [x + PAD, z + PAD]);
export const COLORS = ['#ff5a5f', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7'];

// Id internal: lettuce = sayur (timun+tomat), bun = nasi, meat = sate.
// Wadah saji (alas): piring, dan wadah khas peta (daun pisang / papan kayu / nampan bento). Dari stasiun P / T.
export const DISHES = ['plate', 'leaf'];
export const DISH_OF = { P: 'plate', T: 'leaf' };
export const isDish = (it) => !!it && DISHES.includes(it.t);
export const CRATE = { L: 'lettuce', N: 'bun', M: 'meat' };

// Resep sama di semua tema (item internal tetap), hanya nama/tampilan yang beda per tema.
// Id internal bahan: lettuce = sayur (dipotong), meat = lauk (dimasak), bun = karbo (nasi/roti/onigiri/naan).
const RECIPE_ITEMS = {
  veg: ['lettuce:chopped'],
  meat: ['meat:cooked'],
  combo: ['bun:cooked', 'meat:cooked', 'lettuce:chopped'],
};
export const PLATEABLE = new Set(['lettuce:chopped', 'meat:cooked', 'bun:cooked']);

// Tema peta: makanan, wadah, dan hewan pengganggu. (Dekor 3D ada di render.js.)
export const THEMES = {
  indonesia: {
    weapon: 'sapu', cooker: 'rice cooker', rawBun: 'beras', // bahan karbo dari peti harus dimasak dulu di alat ini
    ing: { 'lettuce:chopped': 'Timun & tomat', 'meat:cooked': 'Sate', 'bun:cooked': 'Nasi' },
    name: 'Indonesia', flag: '🇮🇩',
    recipes: { veg: { name: 'Gado-gado', emoji: '🥗' }, meat: { name: 'Sate Ayam', emoji: '🍢' }, combo: { name: 'Nasi Campur', emoji: '🍛' } },
    items: { 'lettuce:chopped': '🥒', 'meat:cooked': '🍢', 'bun:cooked': '🍚' },
    words: { meat: 'Sate', cook: 'Bakar' },
    dishes: { plate: 'piring', leaf: 'daun pisang' }, dishIcons: { plate: '🍽️', leaf: '🍃' },
    pest: { kind: 'roach', name: 'kecoak', emoji: '🪳', speed: 2.6, flee: 3.8 },
  },
  western: {
    weapon: 'bat', cooker: 'oven', rawBun: 'adonan roti',
    ing: { 'lettuce:chopped': 'Selada', 'meat:cooked': 'Patty', 'bun:cooked': 'Roti' },
    name: 'Western', flag: '🇺🇸',
    recipes: { veg: { name: 'Salad', emoji: '🥗' }, meat: { name: 'Steak', emoji: '🥩' }, combo: { name: 'Burger', emoji: '🍔' } },
    items: { 'lettuce:chopped': '🥬', 'meat:cooked': '🥩', 'bun:cooked': '🍞' },
    words: { meat: 'Steak', cook: 'Panggang' },
    dishes: { plate: 'piring', leaf: 'papan kayu' }, dishIcons: { plate: '🍽️', leaf: '🪵' },
    pest: { kind: 'raccoon', name: 'rakun', emoji: '🦝', speed: 2.8, flee: 4.0 },
  },
  japan: {
    weapon: 'bokken', cooker: 'rice cooker', rawBun: 'beras',
    ing: { 'lettuce:chopped': 'Timun & lobak', 'meat:cooked': 'Ikan salmon', 'bun:cooked': 'Onigiri' },
    name: 'Jepang', flag: '🇯🇵',
    recipes: { veg: { name: 'Sunomono', emoji: '🥗' }, meat: { name: 'Ikan Bakar', emoji: '🐟' }, combo: { name: 'Bento', emoji: '🍱' } },
    items: { 'lettuce:chopped': '🥒', 'meat:cooked': '🐟', 'bun:cooked': '🍙' },
    words: { meat: 'Ikan', cook: 'Bakar' },
    dishes: { plate: 'piring', leaf: 'nampan bento' }, dishIcons: { plate: '🍽️', leaf: '🍱' },
    pest: { kind: 'cat', name: 'kucing', emoji: '🐱', speed: 3.0, flee: 4.2 },
  },
  india: {
    weapon: 'belan', cooker: 'tandoor', rawBun: 'adonan naan',
    ing: { 'lettuce:chopped': 'Bawang & tomat', 'meat:cooked': 'Tikka', 'bun:cooked': 'Naan' },
    name: 'India', flag: '🇮🇳',
    recipes: { veg: { name: 'Kachumber', emoji: '🥗' }, meat: { name: 'Chicken Tikka', emoji: '🍗' }, combo: { name: 'Thali Tikka', emoji: '🍛' } },
    items: { 'lettuce:chopped': '🧅', 'meat:cooked': '🍗', 'bun:cooked': '🫓' },
    words: { meat: 'Tikka', cook: 'Panggang' },
    dishes: { plate: 'piring', leaf: 'daun pisang' }, dishIcons: { plate: '🍽️', leaf: '🍃' },
    pest: { kind: 'monkey', name: 'monyet', emoji: '🐒', speed: 3.2, flee: 4.4 },
  },
};
export const themeOf = (id) => THEMES[id] || THEMES.indonesia;
export const recipesOf = (id) => {
  const t = themeOf(id);
  return Object.fromEntries(Object.entries(RECIPE_ITEMS).map(([k, items]) => [k, { ...t.recipes[k], items }]));
};

// Fisika benda lepas (rigid body 2.5D: x/z di lantai + tinggi y)
export const COUNTER_H = 0.8;
export const GRAVITY = 16;
export const THROW_SPEED = 8.5;
export const THROW_VY = 3.2;
export const ITEM_R = 0.2;
export const ITEM_BOUNCE = 0.45; // pantulan horizontal
export const ITEM_RESTITUTION = 0.3; // pantulan vertikal
export const MAX_LOOSE = 16;

// Hama pencuri & bat pemukul
export const MAX_ROACHES = 2;
export const CARCASS_POINTS = 5; // poin tiap bangkai hama dibuang ke tong sampah
export const STINK_DELAY = 8; // detik sebelum bangkai yang dibiarkan mulai bau (racun)
export const VOMIT_AFTER = 8; // detik setelah mulai bau, pemain di dekat bangkai mulai muntah
export const VOMIT_RADIUS = 4; // jarak (tile) dari bangkai
export const HOLD_NAUSEA = 6; // detik memegang bangkai sebelum pemain muntah
export const STINK_EVERY = 5; // lalu tiap sekian detik, skor berkurang 1 per bangkai
export const SWING_CD = 0.45;
export const SWING_RANGE = 1.3;

export const itemKey = (it) => `${it.t}:${it.s}`;

export function isSolid(i, j) {
  if (i < 0 || j < 0 || i >= W || j >= H) return true;
  return MAP[j][i] !== '.';
}

// Tile yang sedang dihadap pemain (dipakai server & client untuk highlight).
export function targetTile(p) {
  return [Math.floor(p.x + p.fx * 0.7), Math.floor(p.z + p.fz * 0.7)];
}

// Tinggi permukaan tile: lantai 0, stasiun setinggi meja, tembok tak terlewati.
export function tileTop(i, j) {
  if (i < 0 || j < 0 || i >= W || j >= H) return 99;
  const ch = MAP[j][i];
  return ch === '#' ? 99 : ch === '.' ? 0 : COUNTER_H;
}
