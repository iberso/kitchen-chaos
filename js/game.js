// Simulasi game (dijalankan oleh host saja).
import {
  MAP, SPEED, SPRINT, R, GAME_TIME, CHOP_TIME, COOK_TIME, CARB_TIME, BURN_TIME, ORDER_TIME, ORDER_INTERVAL,
  MAX_ORDERS, MAX_PLAYERS, SPAWNS, COLORS, CRATE, DISH_OF, isDish, THEMES, themeOf, recipesOf, PLATEABLE, itemKey, isSolid, targetTile,
  tileTop, GRAVITY, THROW_SPEED, THROW_VY, ITEM_R, ITEM_BOUNCE, ITEM_RESTITUTION, MAX_LOOSE,
  W, H, PAD, MAX_ROACHES, CARCASS_POINTS, STINK_DELAY, STINK_EVERY, VOMIT_AFTER, VOMIT_RADIUS, HOLD_NAUSEA, SWING_CD, SWING_RANGE,
} from './shared.js';

const r2 = (n) => Math.round(n * 100) / 100;
const rand = (a, b) => a + Math.random() * (b - a);
const isFloor = (i, j) => !!MAP[j] && MAP[j][i] === '.';
const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

export class Sim {
  constructor() {
    this.players = new Map();
    this.stations = new Map();
    this.orders = [];
    this.loose = []; // benda lepas (rigid body)
    this.roaches = [];
    this.roachId = 1;
    this.nextRoach = 0;
    this.pests = true; // opsi lobby: hama aktif / mati
    this.paused = false;
    this.looseId = 1;
    this.phase = 'lobby';
    this.theme = 'indonesia';
    this.time = GAME_TIME;
    this.score = 0;
    this.nextOrder = 0;
    this.orderId = 1;
    this.msgId = 0;
    this.msg = null;
    this.evId = 0;
    this.events = []; // efek suara untuk client
    this.buildStations();
  }

  buildStations() {
    this.stations.clear();
    MAP.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch !== '.' && ch !== '#') this.stations.set(`${i},${j}`, { type: ch, x: i, z: j, item: null, p: 0 });
    }));
  }

  // Tema peta hanya bisa diganti di lobby / setelah ronde.
  setTheme(id) {
    if (this.phase !== 'playing' && THEMES[id]) this.theme = id;
  }

  setPests(on) {
    if (this.phase !== 'playing') this.pests = !!on;
  }

  // Ubah skor dan beri tahu client: pop-up angka ala Mario di posisi sumbernya (ic = ikon sumber).
  points(d, x, z, ic) {
    this.score = Math.max(0, this.score + d);
    this.event('pts', r2(x), r2(z), { d, ic });
  }

  say(text) { this.msg = { id: ++this.msgId, text }; }

  event(k, x, z, extra) {
    this.events.push({ i: ++this.evId, k, x, z, ...extra });
    if (this.events.length > 10) this.events.shift();
  }

  addPlayer(id, name) {
    if (this.players.size >= MAX_PLAYERS) return false;
    const used = new Set([...this.players.values()].map((p) => p.idx));
    let idx = 0;
    while (used.has(idx)) idx++;
    this.players.set(id, {
      id, idx, name: String(name || 'Chef').slice(0, 12), color: COLORS[idx],
      x: SPAWNS[idx][0], z: SPAWNS[idx][1], fx: 0, fz: 1, vx: 0, vz: 0, hold: null, chop: false, swingCd: 0, swingT: 0, vomitT: 0, vomitCd: 3, carryT: 0,
      inp: { dx: 0, dz: 0, act: false, run: false },
    });
    return true;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (p && p.hold) this.spawnLoose(p.hold, p.x, p.z, 0.9, 0, 0, 0);
    this.players.delete(id);
  }

  setInput(id, inp) {
    const p = this.players.get(id);
    if (!p) return;
    const c = (v) => Math.max(-1, Math.min(1, Number(v) || 0));
    p.inp = { dx: c(inp.dx), dz: c(inp.dz), act: !!inp.act, run: !!inp.run };
  }

  start() {
    this.buildStations();
    this.orders = [];
    this.loose = [];
    this.roaches = [];
    this.nextRoach = rand(12, 20);
    this.spawnLoose({ t: 'bat' }, 6.5 + PAD, 2.5 + PAD, 0, 0, 0, 0);
    this.score = 0;
    this.time = GAME_TIME;
    this.nextOrder = 0;
    for (const p of this.players.values()) {
      [p.x, p.z] = SPAWNS[p.idx];
      p.hold = null;
    }
    this.phase = 'playing';
    this.paused = false;
    this.say('Mulai! Selesaikan pesanan!');
  }

  // ---------- Pemain ----------
  collides(x, z) {
    for (let i = Math.floor(x - R); i <= Math.floor(x + R); i++) {
      for (let j = Math.floor(z - R); j <= Math.floor(z + R); j++) if (isSolid(i, j)) return true;
    }
    return false;
  }

  move(p, dt) {
    const { dx, dz, run } = p.inp;
    const len = Math.hypot(dx, dz);
    const ox = p.x, oz = p.z;
    if (len && p.vomitT <= 0) { // sedang muntah: tidak bisa bergerak
      if (Math.abs(dx) > Math.abs(dz)) { p.fx = Math.sign(dx); p.fz = 0; } else { p.fx = 0; p.fz = Math.sign(dz); }
      const sp = SPEED * (run ? SPRINT : 1);
      const nx = p.x + (dx / len) * sp * dt;
      if (!this.collides(nx, p.z)) p.x = nx;
      const nz = p.z + (dz / len) * sp * dt;
      if (!this.collides(p.x, nz)) p.z = nz;
    }
    p.vx = dt > 0 ? (p.x - ox) / dt : 0;
    p.vz = dt > 0 ? (p.z - oz) / dt : 0;
  }

  // Pemain saling tolak (tabrakan lingkaran).
  separatePlayers() {
    const ps = [...this.players.values()];
    for (let a = 0; a < ps.length; a++) {
      for (let b = a + 1; b < ps.length; b++) {
        const A = ps[a], B = ps[b];
        const dx = B.x - A.x, dz = B.z - A.z;
        const d = Math.hypot(dx, dz);
        const min = R * 2;
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2, nx = dx / d, nz = dz / d;
        if (!this.collides(A.x - nx * push, A.z)) A.x -= nx * push;
        if (!this.collides(A.x, A.z - nz * push)) A.z -= nz * push;
        if (!this.collides(B.x + nx * push, B.z)) B.x += nx * push;
        if (!this.collides(B.x, B.z + nz * push)) B.z += nz * push;
      }
    }
  }

  facing(p) {
    const [i, j] = targetTile(p);
    return this.stations.get(`${i},${j}`);
  }

  // ---------- Interaksi (satu tombol: Space) ----------
  canAdd(plate, item) {
    if (isDish(item)) return false;
    const k = itemKey(item);
    return PLATEABLE.has(k) && !plate.c.includes(k);
  }

  interact(id) {
    if (this.phase !== 'playing' || this.paused) return;
    const p = this.players.get(id);
    if (!p) return;
    const st = this.facing(p);
    if (st && this.useStation(p, st)) return;
    if (!p.hold) this.pickLoose(p);
    else if (p.hold.t === 'bat') this.swing(p); // bat tidak dilempar, dipakai memukul
    else if (!st) this.throwItem(p); // menghadap lantai kosong = lempar
  }

  // true jika aksi menyentuh stasiun (berhasil atau sengaja ditelan).
  useStation(p, st) {
    const h = p.hold;
    switch (st.type) {
      case 'L': case 'N': case 'M':
        if (h) return false;
        p.hold = { t: CRATE[st.type], s: 'raw' };
        return true;
      case 'P': case 'T': // piring, atau wadah khas peta (mis. daun dari pohon pisang)
        if (h) return false;
        p.hold = { t: DISH_OF[st.type], c: [] };
        if (st.type === 'T') this.event('leaf', st.x, st.z); // pohon bergoyang
        return true;
      case 'X':
        if (!h || h.t === 'bat') return false;
        this.trashed(h, st.x + 0.5, st.z + 0.5);
        p.hold = isDish(h) && h.c.length ? { t: h.t, c: [] } : null; // isi dibuang dulu; wadah kosong ikut dibuang
        return true;
      case 'D':
        return this.deliver(p, h);
      default: return this.useSlot(p, st);
    }
  }

  useSlot(p, st) {
    const h = p.hold;
    const it = st.item;
    if (!h && it) {
      if (st.type === 'K' && it.s === 'raw') return true; // sayur mentah: tahan Space untuk memotong
      p.hold = it; st.item = null; st.p = 0;
      return true;
    }
    if (h && !it) {
      if (st.type === 'K' && !(h.t === 'lettuce' && h.s === 'raw')) return false;
      if (st.type === 'S' && !(h.t === 'meat' && h.s === 'raw')) return false;
      if (st.type === 'R' && !(h.t === 'bun' && h.s === 'raw')) return false;
      st.item = h; p.hold = null; st.p = 0;
      return true;
    }
    if (h && it) {
      if (isDish(h) && this.canAdd(h, it)) { h.c.push(itemKey(it)); st.item = null; st.p = 0; return true; }
      if (isDish(it) && this.canAdd(it, h)) { it.c.push(itemKey(h)); p.hold = null; return true; }
    }
    return false;
  }

  tryDeliver(plate, x, z) {
    if (!isDish(plate) || !plate.c.length) return null;
    const idx = this.orders.findIndex((o) => o.d === plate.t && sameSet(recipesOf(this.theme)[o.r].items, plate.c));
    if (idx < 0) return null;
    const [o] = this.orders.splice(idx, 1);
    const pts = 20 + Math.floor(o.l / 4);
    this.points(pts, x, z, recipesOf(this.theme)[o.r].emoji);
    this.say(`${recipesOf(this.theme)[o.r].name} terkirim! +${pts}`);
    this.event('deliver');
    return o;
  }

  deliver(p, h) {
    if (!isDish(h) || !h.c.length) return false;
    const st = this.facing(p);
    if (this.tryDeliver(h, st.x + 0.5, st.z + 0.5)) p.hold = null;
    else {
      const wrong = this.orders.find((o) => o.d !== h.t && sameSet(recipesOf(this.theme)[o.r].items, h.c));
      this.say(wrong ? `Pesanan itu harus di ${themeOf(this.theme).dishes[wrong.d]}!` : 'Itu bukan pesanan yang diminta!');
    }
    return true;
  }

  // ---------- Rigid body benda lepas ----------
  spawnLoose(item, x, z, y, vx, vz, vy) {
    this.loose.push({ id: this.looseId++, item, x, z, y, vx, vz, vy, cd: 0, dead: false });
    if (this.loose.length > MAX_LOOSE) {
      const k = this.loose.findIndex((l) => l.item.t !== 'bat'); // bat jangan sampai terhapus
      if (k >= 0) this.loose.splice(k, 1);
    }
  }

  blockedTile(x, z, y) {
    for (let i = Math.floor(x - ITEM_R); i <= Math.floor(x + ITEM_R); i++) {
      for (let j = Math.floor(z - ITEM_R); j <= Math.floor(z + ITEM_R); j++) {
        if (tileTop(i, j) > y + 0.05) return [i, j];
      }
    }
    return null;
  }

  throwItem(p) {
    let sx = p.x + p.fx * 0.5, sz = p.z + p.fz * 0.5;
    if (this.blockedTile(sx, sz, 0.9)) { sx = p.x; sz = p.z; }
    this.spawnLoose(p.hold, sx, sz, 0.9, p.fx * THROW_SPEED + p.vx * 0.4, p.fz * THROW_SPEED + p.vz * 0.4, THROW_VY);
    p.hold = null;
    this.event('throw');
  }

  pickLoose(p) {
    let best = null, bestScore = Infinity;
    for (const it of this.loose) {
      const dx = it.x - p.x, dz = it.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.15) continue;
      const score = d - (d ? ((dx * p.fx + dz * p.fz) / d) * 0.25 : 0); // utamakan yang di depan
      if (score < bestScore) { best = it; bestScore = score; }
    }
    if (!best) return;
    this.loose.splice(this.loose.indexOf(best), 1);
    p.hold = best.item;
  }

  // Barang masuk tong sampah: bangkai hama memberi poin.
  trashed(item, x, z) {
    if (item.t !== 'carcass') return;
    this.points(CARCASS_POINTS, x, z, themeOf(this.theme).pest.emoji);
    this.say(`Bangkai ${themeOf(this.theme).pest.name} dibuang! +${CARCASS_POINTS}`);
    this.event('clean');
  }

  thud(it) {
    if (it.cd > 0) return;
    it.cd = 0.15;
    this.event('thud');
  }

  // Item mengenai sisi tile: tong sampah menelan, loket menerima piring, selain itu memantul.
  hitTile(it, i, j, speed) {
    const ch = MAP[j][i];
    if (ch === 'X') { this.trashed(it.item, i + 0.5, j + 0.5); it.dead = true; this.event('thud'); return; }
    if (ch === 'D' && isDish(it.item) && this.tryDeliver(it.item, i + 0.5, j + 0.5)) { it.dead = true; return; }
    if (speed > 1.5) this.thud(it);
  }

  stepItem(it, h) {
    let b = this.blockedTile(it.x + it.vx * h, it.z, it.y);
    if (b) { this.hitTile(it, b[0], b[1], Math.abs(it.vx)); it.vx *= -ITEM_BOUNCE; } else it.x += it.vx * h;
    if (it.dead) return;
    b = this.blockedTile(it.x, it.z + it.vz * h, it.y);
    if (b) { this.hitTile(it, b[0], b[1], Math.abs(it.vz)); it.vz *= -ITEM_BOUNCE; } else it.z += it.vz * h;
    if (it.dead) return;

    it.vy -= GRAVITY * h;
    it.y += it.vy * h;
    const ti = Math.floor(it.x), tj = Math.floor(it.z);
    let ground = tileTop(ti, tj);
    if (ground >= 99) ground = 0;
    if (it.y <= ground) {
      it.y = ground;
      if (it.vy < -1.5) {
        const ch = MAP[tj] && MAP[tj][ti];
        if (ch === 'X') { this.trashed(it.item, ti + 0.5, tj + 0.5); it.dead = true; this.event('thud'); return; }
        if (ch === 'D' && isDish(it.item) && this.tryDeliver(it.item, ti + 0.5, tj + 0.5)) { it.dead = true; return; }
        if (it.item.t === 'plate' && !it.item.c.length && tileTop(ti, tj) === 0) { it.dead = true; this.event('smash', r2(it.x), r2(it.z)); return; } // piring kosong jatuh ke lantai: pecah (wadah khas peta tidak)
        this.thud(it);
        it.vy = -it.vy * ITEM_RESTITUTION;
      } else it.vy = 0;
    }
    if (it.y <= ground + 0.001) { // bergesekan dengan permukaan
      const damp = Math.exp(-5 * h);
      it.vx *= damp; it.vz *= damp;
      if (Math.hypot(it.vx, it.vz) < 0.08) { it.vx = 0; it.vz = 0; }
    }
  }

  stepLoose(dt) {
    for (const it of this.loose) {
      it.cd = Math.max(0, it.cd - dt);
      const n = Math.max(1, Math.ceil((Math.hypot(it.vx, it.vz) * dt) / 0.12));
      for (let k = 0; k < n && !it.dead; k++) this.stepItem(it, dt / n);
    }
    // Pemain mendorong/menendang benda di lantai.
    for (const p of this.players.values()) {
      for (const it of this.loose) {
        if (it.dead || it.y > 0.5) continue;
        const dx = it.x - p.x, dz = it.z - p.z;
        const d = Math.hypot(dx, dz), min = R + ITEM_R;
        if (d >= min || d === 0) continue;
        const nx = dx / d, nz = dz / d;
        const nxp = p.x + nx * min, nzp = p.z + nz * min;
        if (!this.blockedTile(nxp, nzp, it.y)) { it.x = nxp; it.z = nzp; }
        const rel = (it.vx - p.vx) * nx + (it.vz - p.vz) * nz;
        if (rel < 0) { it.vx -= 1.3 * rel * nx; it.vz -= 1.3 * rel * nz; this.thud(it); }
      }
    }
    // Benda saling bertabrakan.
    for (let a = 0; a < this.loose.length; a++) {
      for (let b = a + 1; b < this.loose.length; b++) {
        const A = this.loose[a], B = this.loose[b];
        if (A.dead || B.dead || Math.abs(A.y - B.y) > 0.25) continue;
        const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz), min = ITEM_R * 2;
        if (d >= min || d === 0) continue;
        const nx = dx / d, nz = dz / d, push = (min - d) / 2;
        if (!this.blockedTile(A.x - nx * push, A.z - nz * push, A.y)) { A.x -= nx * push; A.z -= nz * push; }
        if (!this.blockedTile(B.x + nx * push, B.z + nz * push, B.y)) { B.x += nx * push; B.z += nz * push; }
        const rel = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
        if (rel < 0) {
          const j = (-(1 + 0.5) * rel) / 2;
          A.vx -= j * nx; A.vz -= j * nz; B.vx += j * nx; B.vz += j * nz;
          this.thud(A);
        }
      }
    }
    this.loose = this.loose.filter((it) => !it.dead);
  }

  // ---------- Hama & pemukul (item 'bat', rupanya menyesuaikan peta) ----------
  swing(p) {
    if (p.swingCd > 0) return;
    p.swingCd = SWING_CD; p.swingT = 0.3;
    this.event('swing');
    for (const r of [...this.roaches]) {
      const dx = r.x - p.x, dz = r.z - p.z, d = Math.hypot(dx, dz);
      if (d > SWING_RANGE || (d > 0.6 && dx * p.fx + dz * p.fz <= 0)) continue; // harus di depan
      this.roaches.splice(this.roaches.indexOf(r), 1);
      if (r.carry) this.spawnLoose(r.carry, r.x, r.z, 0.3, 0, 0, 2);
      this.spawnLoose({ t: 'carcass', k: themeOf(this.theme).pest.kind }, r.x, r.z, 0.3, 0, 0, 1.2); // bangkai tertinggal: harus dibuang
      this.event('squash', r2(r.x), r2(r.z));
    }
  }

  // Hanya barang di meja biasa (bukan talenan/kompor) yang bisa dicuri.
  stealable(st) { return st.type === 'c' && st.item && st.item.t !== 'bat' && st.item.t !== 'carcass'; }

  // BFS di lantai: tile berikutnya menuju tujuan.
  nextTile(from, goal) {
    if (from[0] === goal[0] && from[1] === goal[1]) return from;
    const prev = new Map([[from.join(), null]]);
    const q = [from];
    while (q.length) {
      const c = q.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = [c[0] + dx, c[1] + dz], k = n.join();
        if (prev.has(k) || !isFloor(n[0], n[1])) continue;
        prev.set(k, c);
        if (n[0] === goal[0] && n[1] === goal[1]) {
          let cur = n;
          for (;;) { const pv = prev.get(cur.join()); if (pv === from) return cur; cur = pv; }
        }
        q.push(n);
      }
    }
    return from;
  }

  // Tile lantai tempat kecoak berdiri untuk mengambil barang di tile (i,j): tile itu sendiri bila lantai, selain itu tetangganya.
  standTiles(i, j) {
    if (isFloor(i, j)) return [[i, j]];
    return [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => [i + a, j + b]).filter(([x, z]) => isFloor(x, z));
  }

  // Barang lepas yang diam di lantai atau di atas meja juga bisa dicuri.
  stealableLoose(it) {
    if (it.item.t === 'bat' || it.item.t === 'carcass' || Math.hypot(it.vx, it.vz) > 1) return false;
    const i = Math.floor(it.x), j = Math.floor(it.z);
    const onFloor = it.y < 0.3, onTable = it.y > 0.5 && tileTop(i, j) > 0 && tileTop(i, j) < 99;
    return (onFloor || onTable) && this.standTiles(i, j).length > 0;
  }

  nearestStand(i, j, r) {
    const d = ([a, b]) => Math.hypot(a + 0.5 - r.x, b + 0.5 - r.z);
    return this.standTiles(i, j).sort((a, b) => d(a) - d(b))[0];
  }

  // Cari barang terdekat (di meja atau di lantai) yang belum diincar kecoak lain.
  pickTarget(r) {
    const taken = new Set(this.roaches.filter((o) => o !== r && o.key).map((o) => o.key));
    let best = null, bd = Infinity;
    const consider = (key, x, z, goal) => {
      const d = Math.hypot(x - r.x, z - r.z);
      if (!taken.has(key) && d < bd) { bd = d; best = { key, goal }; }
    };
    for (const [k, st] of this.stations) {
      if (!this.stealable(st)) continue;
      const stand = this.nearestStand(st.x, st.z, r);
      if (stand) consider(`s:${k}`, st.x + 0.5, st.z + 0.5, stand);
    }
    for (const it of this.loose) if (this.stealableLoose(it)) consider(`l:${it.id}`, it.x, it.z, this.nearestStand(Math.floor(it.x), Math.floor(it.z), r));
    r.nt = null;
    if (!best) { r.key = null; r.mode = 'flee'; r.exit = r.x < W / 2 ? W - 2 : 1; return; }
    r.key = best.key; r.goal = best.goal; r.mode = 'seek';
  }

  spawnRoach() {
    const left = Math.random() < 0.5;
    const r = { id: this.roachId++, x: left ? 0.4 : W - 0.4, z: Math.floor(rand(1, H - 1)) + 0.5, a: left ? 1.57 : -1.57, mode: 'seek', t: 0, carry: null, key: null, goal: null, nt: null };
    r.cur = [left ? 1 : W - 2, Math.floor(r.z)];
    this.roaches.push(r);
    this.pickTarget(r);
    this.event('roach');
    this.say(`Ada ${themeOf(this.theme).pest.name}! Ambil ${themeOf(this.theme).weapon} dan pukul!`);
  }

  // Jalan menuju titik tengah tile berikutnya; true bila sampai di tile tujuan.
  walkRoach(r, goal, speed, dt) {
    if (!r.nt) r.nt = this.nextTile(r.cur, goal);
    const tx = r.nt[0] + 0.5, tz = r.nt[1] + 0.5;
    const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d > 0.01) r.a = Math.atan2(dx, dz);
    if (d <= step) { r.x = tx; r.z = tz; r.cur = r.nt; r.nt = null; return r.cur[0] === goal[0] && r.cur[1] === goal[1]; }
    r.x += (dx / d) * step; r.z += (dz / d) * step;
    return false;
  }

  updateRoaches(dt) {
    this.nextRoach -= dt;
    if (this.nextRoach <= 0) {
      const free = [...this.stations.values()].some((st) => this.stealable(st)) || this.loose.some((it) => this.stealableLoose(it));
      if (this.pests && this.roaches.length < MAX_ROACHES && free) { this.spawnRoach(); this.nextRoach = rand(18, 32); } else this.nextRoach = 4;
    }
    for (const r of [...this.roaches]) {
      if (r.mode === 'seek') {
        let take = null; // fungsi pengambil barang incarannya; null bila sudah tidak ada
        if (r.key.startsWith('s:')) {
          const st = this.stations.get(r.key.slice(2));
          if (st && this.stealable(st)) take = () => { const it = st.item; st.item = null; st.p = 0; return it; };
        } else {
          const lo = this.loose.find((l) => l.id === +r.key.slice(2));
          if (lo && this.stealableLoose(lo)) {
            const g = this.nearestStand(Math.floor(lo.x), Math.floor(lo.z), r);
            if (g[0] !== r.goal[0] || g[1] !== r.goal[1]) { r.goal = g; r.nt = null; } // barangnya tergeser
            take = () => { this.loose.splice(this.loose.indexOf(lo), 1); return lo.item; };
          }
        }
        if (!take) { this.pickTarget(r); continue; }
        if (this.walkRoach(r, r.goal, themeOf(this.theme).pest.speed, dt)) { // sampai: langsung sambar lalu kabur
          r.carry = take();
          this.event('steal', r2(r.x), r2(r.z));
          const pn = themeOf(this.theme).pest.name;
          this.say(`${pn[0].toUpperCase()}${pn.slice(1)} mencuri makanan! Kejar!`);
          r.mode = 'flee'; r.exit = r.x < W / 2 ? W - 2 : 1; r.nt = null; // kabur lewat sisi seberang, melintasi ruangan
        }
      } else if (r.mode === 'flee') {
        const col = r.exit;
        if (r.cur[0] === col && !r.nt) r.mode = 'out';
        else {
          let row = r.cur[1]; // baris terdekat yang lantai di kolom tepi
          for (let d = 0; d < H; d++) { if (isFloor(col, row + d)) { row += d; break; } if (isFloor(col, row - d)) { row -= d; break; } }
          this.walkRoach(r, [col, row], themeOf(this.theme).pest.flee, dt);
        }
      } else { // keluar lewat tepi, lenyap
        const dir = r.exit === 1 ? -1 : 1;
        r.x += dir * themeOf(this.theme).pest.flee * dt; r.a = dir * 1.57;
        if (r.x < 0.1 || r.x > W - 0.1) this.roaches.splice(this.roaches.indexOf(r), 1);
      }
    }
  }

  // Bangkai yang dibiarkan di lantai/meja mulai bau, lalu pelan-pelan mengurangi skor (seperti racun).
  updateStink(dt) {
    for (const it of this.loose) {
      if (it.item.t !== 'carcass') continue;
      it.age = (it.age || 0) + dt;
      if (it.age <= STINK_DELAY) continue;
      if (!it.stinks) { it.stinks = true; it.acc = 0; this.say(`Bangkai ${themeOf(this.theme).pest.name} mulai bau! Cepat buang!`); }
      it.acc += dt;
      if (it.acc >= STINK_EVERY) {
        it.acc -= STINK_EVERY;
        if (this.score > 0) { this.points(-1, it.x, it.z, '☠'); this.event('stink'); }
      }
    }
    // Mual: pemain yang lama memegang bangkai, atau berdekatan dengan bangkai yang sudah lama dibiarkan, muntah berkala.
    for (const p of this.players.values()) {
      p.carryT = p.hold && p.hold.t === 'carcass' ? p.carryT + dt : 0;
      const sick = p.carryT > HOLD_NAUSEA || this.loose.some((it) => it.item.t === 'carcass' && it.age > STINK_DELAY + VOMIT_AFTER && Math.hypot(it.x - p.x, it.z - p.z) < VOMIT_RADIUS);
      if (!sick) { p.vomitCd = Math.max(p.vomitCd, 2); continue; }
      p.vomitCd -= dt;
      if (p.vomitCd <= 0 && p.vomitT <= 0) { p.vomitCd = rand(6, 9); p.vomitT = 1; this.event('vomit', r2(p.x), r2(p.z)); }
    }
  }

  // ---------- Loop ----------
  pickRecipe() {
    const v = Math.random();
    return v < 0.4 ? 'combo' : v < 0.7 ? 'meat' : 'veg';
  }

  // Jeda / lanjut (hanya saat ronde berjalan). Semua pemain bisa meminta.
  togglePause() {
    if (this.phase !== 'playing') return;
    this.paused = !this.paused;
    for (const p of this.players.values()) { p.vx = p.vz = 0; p.chop = false; }
  }

  update(dt) {
    if (this.paused) return;
    for (const p of this.players.values()) { this.move(p, dt); p.chop = false; p.swingCd = Math.max(0, p.swingCd - dt); p.swingT = Math.max(0, p.swingT - dt); p.vomitT = Math.max(0, p.vomitT - dt); }
    this.separatePlayers();
    if (this.phase !== 'playing') return;
    this.stepLoose(dt);
    this.updateRoaches(dt);
    this.updateStink(dt);

    this.time -= dt;
    if (this.time <= 0) { this.time = 0; this.phase = 'ended'; this.say('Waktu habis!'); return; }

    this.nextOrder -= dt;
    if (this.nextOrder <= 0 && this.orders.length < MAX_ORDERS) {
      this.orders.push({ id: this.orderId++, r: this.pickRecipe(), d: Math.random() < 0.5 ? 'plate' : 'leaf', l: ORDER_TIME, m: ORDER_TIME });
      this.nextOrder = ORDER_INTERVAL;
    }
    for (const o of this.orders) o.l -= dt;
    const expired = this.orders.filter((o) => o.l <= 0);
    if (expired.length) {
      this.orders = this.orders.filter((o) => o.l > 0);
      const d = [...this.stations.values()].find((st) => st.type === 'D'); // pesanan hangus: pop-up di loket saji
      for (const o of expired) this.points(-5, d.x + 0.5, d.z + 0.5, `⏰${recipesOf(this.theme)[o.r].emoji}`);
      this.say('Pesanan hangus! -5');
    }

    // Memotong: hanya saat pemain menahan Space menghadap talenan.
    for (const p of this.players.values()) {
      if (!p.inp.act) continue;
      const st = this.facing(p);
      if (st && st.type === 'K' && st.item && st.item.s === 'raw') {
        p.chop = true;
        st.p += dt / CHOP_TIME;
        if (st.p >= 1) { st.item = { t: 'lettuce', s: 'chopped' }; st.p = 0; this.event('cooked'); }
      }
    }
    // Memasak karbo: otomatis di rice cooker / oven / tandoor, tidak gosong.
    for (const st of this.stations.values()) {
      if (st.type !== 'R' || !st.item || st.item.t !== 'bun' || st.item.s !== 'raw') continue;
      st.p += dt / CARB_TIME;
      if (st.p >= 1) { st.item = { t: 'bun', s: 'cooked' }; st.p = 0; this.event('cooked'); }
    }
    // Memasak: otomatis di kompor.
    for (const st of this.stations.values()) {
      if (st.type !== 'S' || !st.item) continue;
      if (st.item.s === 'raw') {
        st.p += dt / COOK_TIME;
        if (st.p >= 1) { st.item = { t: 'meat', s: 'cooked' }; st.p = 0; this.event('cooked'); }
      } else if (st.item.s === 'cooked') {
        st.p += dt / BURN_TIME;
        if (st.p >= 1) { st.item = { t: 'meat', s: 'burnt' }; st.p = 0; this.event('burnt'); }
      }
    }
  }

  snapshot() {
    const st = [];
    for (const [k, s] of this.stations) if (s.item) st.push([k, s.item, r2(s.p)]);
    return {
      ph: this.phase, th: this.theme, pe: this.pests, pa: this.paused, time: r2(this.time), score: this.score, msg: this.msg, ev: this.events,
      players: [...this.players.values()].map((p) => ({
        id: p.id, n: p.name, c: p.color, x: r2(p.x), z: r2(p.z), fx: p.fx, fz: p.fz, h: p.hold, k: p.chop ? 1 : 0, w: p.swingT > 0 ? 1 : 0, v: p.vomitT > 0 ? 1 : 0,
      })),
      st,
      rc: this.roaches.map((r) => [r.id, r2(r.x), r2(r.z), r2(r.a), r.carry]),
      lo: this.loose.map((it) => [it.id, it.item, r2(it.x), r2(it.z), r2(it.y), it.stinks ? 1 : 0]),
      orders: this.orders.map((o) => ({ id: o.id, r: o.r, d: o.d, l: r2(o.l), m: o.m })),
    };
  }
}
