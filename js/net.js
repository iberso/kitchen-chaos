// Wrapper PeerJS (WebRTC). Host = peer id "kc-<KODE>", guest terhubung ke id itu.
const PREFIX = 'kc-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const randomCode = () =>
  Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export class Net {
  constructor() {
    this.peer = null;
    this.conn = null; // guest -> host
    this.conns = new Map(); // host -> guests
    this.onMsg = null; // (fromId, msg)
    this.onLeave = null; // (id)
    this.onClose = null; // guest: koneksi ke host putus
  }

  startHost(code) {
    return new Promise((resolve, reject) => {
      let opened = false;
      this.peer = new Peer(PREFIX + code);
      this.peer.on('open', () => { opened = true; resolve(code); });
      this.peer.on('error', (e) => { if (!opened) reject(e); else console.warn(e); });
      this.peer.on('connection', (c) => {
        c.on('open', () => this.conns.set(c.peer, c));
        c.on('data', (d) => this.onMsg && this.onMsg(c.peer, d));
        c.on('close', () => { if (this.conns.delete(c.peer) && this.onLeave) this.onLeave(c.peer); });
      });
    });
  }

  join(code) {
    return new Promise((resolve, reject) => {
      let stage = 'signaling'; // tahap terakhir yang tercapai, untuk diagnosis
      const timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { type: `timeout-${stage}` })), 12000);
      this.peer = new Peer();
      this.peer.on('error', (e) => { clearTimeout(timer); reject(e); });
      this.peer.on('open', () => {
        stage = 'p2p';
        this.conn = this.peer.connect(PREFIX + code);
        this.conn.on('open', () => { clearTimeout(timer); resolve(); });
        this.conn.on('data', (d) => this.onMsg && this.onMsg('host', d));
        this.conn.on('close', () => this.onClose && this.onClose());
      });
    });
  }

  broadcast(msg) { for (const c of this.conns.values()) c.send(msg); }
  sendTo(id, msg) { const c = this.conns.get(id); if (c) c.send(msg); }
  sendHost(msg) { if (this.conn && this.conn.open) this.conn.send(msg); }
  kick(id) { const c = this.conns.get(id); if (c) c.close(); }
}
