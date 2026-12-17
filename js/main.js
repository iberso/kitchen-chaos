// Penghubung UI, input, jaringan, simulasi, dan renderer.
import { Sim } from './game.js';
import { Net, randomCode } from './net.js';
import { Renderer } from './render.js';
import { THEMES, themeOf, recipesOf, MAX_PLAYERS, MAP } from './shared.js';
import { getHint } from './hints.js';
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const renderer = new Renderer($('view'));
renderer.initPortrait($('tipAv'));

let mode = null; // 'host' | 'guest'
let myId = null;
let sim = null;
let net = null;
let snap = { ph: 'lobby', time: 0, score: 0, msg: null, players: [], st: [], orders: [] };
let lastMsgId = 0;
let roomCode = '';

// ---------- Input ----------
const keys = new Set();
let lastSent = '';
let lastSentAt = 0;

function currentInput() {
  const k = (...n) => n.some((x) => keys.has(x));
  return {
    dx: (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0),
    dz: (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0),
    act: k('Space'),
    run: k('ShiftLeft', 'ShiftRight'),
  };
}

function pushInput(force) {
  if (!mode) return;
  const inp = currentInput();
  const sig = JSON.stringify(inp);
  const now = performance.now();
  if (!force && sig === lastSent && now - lastSentAt < 150) return;
  lastSent = sig; lastSentAt = now;
  if (mode === 'host') sim.setInput('host', inp); else net.sendHost({ t: 'in', ...inp });
}

function togglePause() {
  if (mode === 'host') sim.togglePause(); else if (mode) net.sendHost({ t: 'pause' });
}

function doInteract() {
  if (mode === 'host') sim.interact('host'); else net.sendHost({ t: 'use' });
}

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  audio.init();
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyM') { $('toast').textContent = audio.toggleMute() ? '🔇 Suara mati' : '🔊 Suara hidup'; $('toast').classList.add('show'); setTimeout(() => $('toast').classList.remove('show'), 1200); }
  keys.add(e.code);
  if (e.code === 'Space') doInteract();
  pushInput(true);
});
addEventListener('keyup', (e) => { keys.delete(e.code); pushInput(true); });
addEventListener('blur', () => { keys.clear(); pushInput(true); });

// ---------- Menu & room ----------
const playerName = () => $('name').value.trim() || 'Chef';

function showError(t) { $('error').textContent = t || ''; }

function enterRoom() {
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('code').textContent = roomCode;
  $('copy').onclick = () => navigator.clipboard && navigator.clipboard.writeText(roomCode);
  $('start').classList.toggle('hidden', mode !== 'host');
  $('waitHost').classList.toggle('hidden', mode === 'host');
}

$('create').onclick = async () => {
  showError('');
  $('create').disabled = true;
  net = new Net();
  let code;
  for (let tries = 0; tries < 3 && !code; tries++) {
    try { code = await net.startHost(randomCode()); } catch (e) { if (e.type !== 'unavailable-id') break; }
  }
  $('create').disabled = false;
  if (!code) { showError('Gagal membuat room. Cek koneksi internet.'); return; }

  mode = 'host'; myId = 'host'; roomCode = code;
  sim = new Sim();
  sim.addPlayer('host', playerName());
  net.onMsg = (from, m) => {
    if (m.t === 'hello') {
      if (!sim.addPlayer(from, m.name)) { net.sendTo(from, { t: 'full' }); setTimeout(() => net.kick(from), 300); return; }
      net.sendTo(from, { t: 'welcome', id: from, code });
    } else if (m.t === 'in') sim.setInput(from, m);
    else if (m.t === 'use') sim.interact(from);
    else if (m.t === 'pause') sim.togglePause();
  };
  net.onLeave = (id) => sim.removePlayer(id);
  enterRoom();
  setInterval(() => net.broadcast({ t: 'state', s: sim.snapshot() }), 50);
};

$('join').onclick = async () => {
  showError('');
  const code = $('roomInput').value.trim().toUpperCase();
  if (code.length < 4) { showError('Masukkan kode room.'); return; }
  $('join').disabled = true;
  net = new Net();
  try {
    await net.join(code);
  } catch (e) {
    $('join').disabled = false;
    const why = {
      'peer-unavailable': 'Room tidak ditemukan.',
      'timeout-signaling': 'Server perantara (peerjs.com) tidak merespons. Coba lagi / ganti jaringan.',
      'timeout-p2p': 'Room ketemu, tapi koneksi langsung ke host gagal (firewall / Wi-Fi terisolasi / NAT).',
    }[e.type] || `Gagal terhubung ke room (${e.type || e.message}).`;
    showError(why);
    return;
  }
  $('join').disabled = false;
  mode = 'guest'; roomCode = code;
  net.onMsg = (_, m) => {
    if (m.t === 'welcome') myId = m.id;
    else if (m.t === 'state') snap = m.s;
    else if (m.t === 'full') { alert('Room penuh (maks 4 pemain).'); location.reload(); }
  };
  net.onClose = () => { alert('Koneksi ke host terputus.'); location.reload(); };
  net.sendHost({ t: 'hello', name: playerName() });
  enterRoom();
};

$('start').onclick = () => sim.start();
$('pauseBtn').onclick = togglePause;
$('resume').onclick = togglePause;

// Pilihan peta (tema): hanya host yang bisa mengganti.
$('themes').innerHTML = Object.entries(THEMES).map(([id, t]) => `<button class="chip" data-id="${id}">${t.recipes.combo.emoji} ${t.name}</button>`).join('');
$('themes').onclick = (e) => {
  const b = e.target.closest('.chip');
  if (b && mode === 'host') sim.setTheme(b.dataset.id);
};

// Opsi hama (host saja).
$('pestOpt').onclick = () => { if (mode === 'host') sim.setPests(!sim.pests); };

// ---------- HUD ----------
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let toastTimer = 0;

function updateHud() {
  $('time').textContent = fmt(snap.time);
  $('score').textContent = snap.score;
  $('pauseBtn').classList.toggle('hidden', snap.ph !== 'playing');
  $('pause').classList.toggle('hidden', !(snap.ph === 'playing' && snap.pa));
  const RECIPES = recipesOf(snap.th), th = themeOf(snap.th);
  const how = { 'lettuce:chopped': 'potong di talenan', 'meat:cooked': `${th.words.cook.toLowerCase()} di kompor`, 'bun:cooked': `masak di ${th.cooker}` };
  $('orders').innerHTML = snap.orders.map((o) => {
    const r = RECIPES[o.r];
    const pct = Math.max(0, (o.l / o.m) * 100);
    const ings = r.items.map((k) => `<div class="ing"><span>${th.items[k]}</span><b>${th.ing[k]}</b><small>${how[k]}</small></div>`).join('');
    return `<div class="order"><div class="oh"><b>${r.emoji} ${r.name}</b><u>⭐ +${20 + Math.floor(o.l / 4)}</u></div>`
      + `<div class="oi">${ings}</div>`
      + `<div class="of"><em>${th.dishIcons[o.d]} di ${th.dishes[o.d]}</em><s>⏱ ${Math.ceil(o.l)} dtk</s></div>`
      + `<i class="${pct < 25 ? 'low' : ''}" style="width:${pct}%"></i></div>`;
  }).join('');

  if (snap.msg && snap.msg.id !== lastMsgId) {
    lastMsgId = snap.msg.id;
    $('toast').textContent = snap.msg.text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2000);
  }

  const panel = $('panel');
  if (snap.ph === 'playing') { panel.classList.add('hidden'); return; }
  panel.classList.remove('hidden');
  $('panelTitle').textContent = snap.ph === 'ended'
    ? `Waktu habis! Skor: ${snap.score} ${snap.score >= 120 ? '⭐⭐⭐' : snap.score >= 80 ? '⭐⭐' : snap.score >= 40 ? '⭐' : ''}`
    : 'Lobby';
  $('players').innerHTML = snap.players.map((p) => `<li><span style="background:${p.c}"></span>🐭 ${p.n}${p.id === myId ? ' (kamu)' : ''}</li>`).join('')
    + `<li class="muted">${snap.players.length}/${MAX_PLAYERS} pemain</li>`;
  $('themes').classList.toggle('ro', mode !== 'host');
  for (const b of $('themes').children) b.classList.toggle('on', b.dataset.id === snap.th);
  $('pestOpt').classList.toggle('ro', mode !== 'host');
  $('pestOpt').classList.toggle('on', snap.pe);
  $('pestOpt').textContent = `${th.pest.emoji} Hama: ${snap.pe ? 'NYALA' : 'MATI'}`;
  $('themeLabel').textContent = mode === 'host' ? 'Pilih peta' : 'Peta (dipilih host)';
  $('start').textContent = snap.ph === 'ended' ? 'Main Lagi' : 'Mulai';
}

// ---------- Tooltip petunjuk ----------
const NO_KEYS = new Set();
let tipText = '';
function updateTip(hint) {
  const tip = $('tip');
  if (!hint) { tip.classList.add('hidden'); renderer.setHints(NO_KEYS); return; }
  renderer.setHints(hint.keys);
  if (hint.text !== tipText) {
    tipText = hint.text;
    $('tipText').textContent = hint.text;
    tip.classList.remove('pop'); void tip.offsetWidth; tip.classList.add('pop'); // bubble muncul kembali
  }
  const me = snap.players.find((p) => p.id === myId);
  if (me) { $('tipAv').style.background = me.c; renderer.setPortrait(me.c); }
  tip.classList.remove('hidden');
}

// ---------- Efek suara ----------
let lastEv = null; // id event terakhir yang sudah diputar (null = belum sinkron)
let lastBeat = 0;
function updateAudio(dt) {
  // Event dari host: lempar, benturan, matang, gosong, antar.
  const evs = snap.ev || [];
  const maxId = evs.reduce((m, e) => Math.max(m, e.i), 0);
  if (lastEv === null) lastEv = maxId; // jangan putar ulang event lama saat baru bergabung
  for (const e of evs) {
    if (e.i <= lastEv) continue;
    if (e.k === 'throw') audio.throw();
    else if (e.k === 'thud') audio.thud();
    else if (e.k === 'leaf') { if (renderer.pickLeaf(e.x, e.z)) audio.rustle(); else audio.thud(); }
    else if (e.k === 'smash') { audio.smash(); renderer.smash(e.x, e.z); }
    else if (e.k === 'swing') audio.whack();
    else if (e.k === 'squash') { if (themeOf(snap.th).pest.kind === 'roach') audio.squish(); else audio.bonk(); renderer.squash(e.x, e.z); }
    else if (e.k === 'steal') audio.steal();
    else if (e.k === 'roach') { if (themeOf(snap.th).pest.kind === 'roach') audio.skitter(); else audio.thud(); }
    else if (e.k === 'cooked') audio.ding();
    else if (e.k === 'burnt') audio.burnt();
    else if (e.k === 'deliver') audio.deliver();
    else if (e.k === 'clean') audio.ding();
    else if (e.k === 'stink') audio.poison();
    else if (e.k === 'vomit') audio.vomit();
    else if (e.k === 'pts') renderer.scorePop(e.x, e.z, e.d, e.ic);
  }
  lastEv = Math.max(lastEv, maxId);

  // Memotong: ketukan tiap kali pisau menyentuh talenan (sinkron dengan animasi).
  const chopping = snap.ph === 'playing' && !snap.pa && snap.players.some((p) => p.k);
  const beat = Math.floor((renderer.t * 16) / Math.PI);
  if (beat !== lastBeat) { lastBeat = beat; if (chopping) audio.chop(); }

  // Memasak: desis sebanding jumlah kompor yang sedang memasak daging mentah.
  const cooking = snap.st.filter(([k, it]) => it.s === 'raw' && it.t === 'meat' && MAP[+k.split(',')[1]][+k.split(',')[0]] === 'S').length;
  audio.setSizzle(snap.ph === 'playing' && !snap.pa ? Math.min(1, cooking * 0.6) : 0);
  if (cooking && Math.random() < dt * 9 * cooking) audio.pop();
}

// ---------- Loop ----------
let last = performance.now();
let hudAt = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (mode === 'host') { sim.update(dt); snap = sim.snapshot(); }
  if (mode) pushInput(false);
  if (mode) updateTip(getHint(snap, myId));
  if (mode) updateAudio(dt);
  renderer.update(snap, myId, snap.pa ? 0 : dt);
  if (mode && now - hudAt > 100) { hudAt = now; updateHud(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
