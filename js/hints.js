// Petunjuk langkah berikutnya untuk pemain lokal (murni client, dari snapshot).
import { MAP, themeOf, recipesOf, itemKey, isDish } from './shared.js';

const POS = {};
MAP.forEach((row, j) => [...row].forEach((ch, i) => { (POS[ch] ||= []).push(`${i},${j}`); }));
const at = (...types) => new Set(types.flatMap((c) => POS[c] || []));
const CRATE_OF = { 'lettuce:chopped': 'L', 'meat:cooked': 'M', 'bun:cooked': 'N' };

export function getHint(snap, myId) {
  const me = snap.players.find((p) => p.id === myId);
  if (!me || snap.ph !== 'playing') return null;

  const placed = new Map(snap.st.map(([k, it]) => [k, it]));
  const readyKeys = (pred) => new Set([...placed].filter(([, it]) => pred(it)).map(([k]) => k));
  const out = (text, keys) => ({ text, keys });
  const h = me.h;
  const theme = themeOf(snap.th), RECIPES = recipesOf(snap.th), ITEM_EMOJI = theme.items, pest = theme.pest;

  if ((snap.rc || []).length) {
    if (h && h.t === 'bat') return out(`${pest.emoji} Dekati ${pest.name} lalu tekan Space untuk memukul!`, new Set());
    if (!h) return out(`${pest.emoji} Ada ${pest.name}! Ambil ${theme.weapon} (pemukul) yang bersinar kuning, dengan Space`, new Set());
  }

  if (h && h.t === 'carcass') return out(`🗑️ Buang bangkai ${pest.name}: Space di tong sampah, atau lempar ke tong`, at('X'));
  if (!h && (snap.lo || []).some((l) => l[1].t === 'carcass')) return out(`${pest.emoji} Pungut bangkai ${pest.name} di lantai (Space), lalu buang ke tong sampah`, at('X'));

  const order = snap.orders[0];
  const crateHint = (items) => at(...items.map((k) => CRATE_OF[k]).filter(Boolean));

  if (!h) {
    const burnt = readyKeys((it) => it.s === 'burnt');
    if (burnt.size) return out(`🔥 ${theme.words.meat} gosong! Ambil lalu buang ke tong sampah`, burnt);
    const ready = readyKeys((it) => !isDish(it) && (it.s === 'chopped' || it.s === 'cooked'));
    if (ready.size) return out('✅ Sudah siap! Ambil dengan Space', ready);
    if (order) return out(`Pesanan ${RECIPES[order.r].emoji} (${theme.dishes[order.d]}): ambil bahan dari peti`, crateHint(RECIPES[order.r].items));
    return null;
  }

  if (isDish(h)) {
    if (!h.c.length) {
      const ready = readyKeys((it) => !isDish(it) && (it.s === 'chopped' || it.s === 'cooked'));
      if (ready.size) return out('Wadah kosong: ambil bahan yang sudah siap', ready);
      return out('Wadah kosong: siapkan bahan dulu', order ? crateHint(RECIPES[order.r].items) : new Set());
    }
    const exact = snap.orders.find((o) => o.d === h.t && sameSet(RECIPES[o.r].items, h.c));
    if (exact) return out(`🛎️ ${RECIPES[exact.r].name} siap! Antar ke loket`, at('D'));
    const wrong = snap.orders.find((o) => sameSet(RECIPES[o.r].items, h.c));
    if (wrong) return out(`Wadah salah! ${RECIPES[wrong.r].name} harus di ${theme.dishes[wrong.d]}. Buang isinya di tong sampah`, at('X'));
    const cand = snap.orders.find((o) => o.d === h.t && h.c.every((k) => RECIPES[o.r].items.includes(k)));
    if (cand) {
      const missing = RECIPES[cand.r].items.filter((k) => !h.c.includes(k));
      const ready = readyKeys((it) => missing.includes(itemKey(it)));
      return out(`Butuh lagi: ${missing.map((k) => ITEM_EMOJI[k]).join(' ')}`, ready.size ? ready : crateHint(missing));
    }
    return out('Isi wadah tidak cocok pesanan. Buang di tong sampah', at('X'));
  }

  const toPlate = (text) => {
    const plates = readyKeys((it) => isDish(it));
    return plates.size
      ? out(text, plates)
      : out(`Belum ada wadah: ambil ${theme.dishes.plate} atau ${theme.dishes.leaf}, taruh di meja, lalu gabungkan`, at('P', 'T'));
  };
  if (h.t === 'lettuce') {
    return h.s === 'raw'
      ? out('🔪 Taruh di talenan (Space), lalu TAHAN Space untuk memotong', at('K'))
      : toPlate('🍽️ Taruh ke wadah (sesuai pesanan)');
  }
  if (h.t === 'meat') {
    if (h.s === 'raw') return out(`🔥 ${theme.words.cook} di kompor`, at('S'));
    if (h.s === 'burnt') return out('Gosong! Buang ke tong sampah', at('X'));
    return toPlate('🍽️ Taruh ke wadah (sesuai pesanan)');
  }
  if (h.t === 'bun' && h.s === 'raw') return out(`🔥 Masak ${theme.rawBun} di ${theme.cooker} dulu (Space)`, at('R'));
  if (h.t === 'bun') return toPlate('🍽️ Taruh ke wadah (sesuai pesanan)');
  return null;
}

function sameSet(a, b) {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}
