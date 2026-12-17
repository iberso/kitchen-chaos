// Efek suara sintetis (Web Audio), tanpa file audio.
let ctx = null, master = null, noise = null, sizzleGain = null;
let muted = false;

function burst({ freq, type = 'noise', dur = 0.08, vol = 0.5, q = 1, bandpass = true, sweepTo }) {
  const t = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  g.connect(master);
  if (type === 'noise') {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = bandpass ? 'bandpass' : 'highpass';
    f.frequency.value = freq; f.Q.value = q;
    src.connect(f); f.connect(g);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  } else {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    o.connect(g);
    o.start(t); o.stop(t + dur + 0.02);
  }
}

export const audio = {
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Desis memasak: noise loop -> highpass -> gain (diatur setSizzle)
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 3200;
    sizzleGain = ctx.createGain(); sizzleGain.gain.value = 0;
    src.connect(hp); hp.connect(sizzleGain); sizzleGain.connect(master);
    src.start();
  },
  toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.6;
    return muted;
  },
  chop() { if (!ctx) return; burst({ freq: 2200, dur: 0.05, vol: 0.55, q: 0.8 }); burst({ type: 'sine', freq: 190, sweepTo: 60, dur: 0.09, vol: 0.6 }); },
  setSizzle(level) { if (sizzleGain) sizzleGain.gain.setTargetAtTime(level * 0.16, ctx.currentTime, 0.12); },
  pop() { if (ctx) burst({ freq: 3500 + Math.random() * 3000, dur: 0.025, vol: 0.35, q: 2 }); },
  ding() { if (!ctx) return; burst({ type: 'sine', freq: 1320, dur: 0.35, vol: 0.35 }); setTimeout(() => ctx && burst({ type: 'sine', freq: 1760, dur: 0.4, vol: 0.3 }), 90); },
  burnt() { if (ctx) burst({ type: 'sawtooth', freq: 140, sweepTo: 90, dur: 0.4, vol: 0.3 }); },
  throw() { if (ctx) burst({ freq: 900, sweepTo: 0, dur: 0.18, vol: 0.4, q: 0.6 }); },
  thud() { if (ctx) burst({ type: 'sine', freq: 130, sweepTo: 50, dur: 0.12, vol: 0.55 }); },
  whack() { if (!ctx) return; burst({ freq: 700, sweepTo: 150, dur: 0.15, vol: 0.4, q: 0.7 }); setTimeout(() => ctx && burst({ type: 'sine', freq: 120, sweepTo: 55, dur: 0.1, vol: 0.45 }), 90); },
  squish() { if (!ctx) return; burst({ type: 'sine', freq: 260, sweepTo: 70, dur: 0.18, vol: 0.5 }); burst({ freq: 900, dur: 0.12, vol: 0.3, q: 0.8 }); },
  bonk() { if (!ctx) return; burst({ type: 'sine', freq: 200, sweepTo: 520, dur: 0.2, vol: 0.4 }); burst({ type: 'sine', freq: 110, sweepTo: 60, dur: 0.1, vol: 0.45 }); },
  poison() { if (!ctx) return; burst({ type: 'sine', freq: 170, sweepTo: 80, dur: 0.28, vol: 0.3 }); burst({ freq: 400, dur: 0.2, vol: 0.12, q: 0.6 }); },
  vomit() { if (!ctx) return; burst({ type: 'sawtooth', freq: 260, sweepTo: 90, dur: 0.45, vol: 0.18 }); [120, 220, 320, 420].forEach((t) => setTimeout(() => ctx && burst({ freq: 500 + Math.random() * 400, dur: 0.07, vol: 0.28, q: 0.5 }), t)); },
  steal() { if (!ctx) return; burst({ type: 'triangle', freq: 1500, dur: 0.06, vol: 0.3 }); setTimeout(() => ctx && burst({ type: 'triangle', freq: 1100, dur: 0.08, vol: 0.3 }), 70); },
  skitter() { if (!ctx) return; for (let i = 0; i < 7; i++) setTimeout(() => ctx && burst({ freq: 3500 + Math.random() * 2500, dur: 0.02, vol: 0.25, q: 2 }), i * 45); },
  rustle() { if (!ctx) return; for (let i = 0; i < 4; i++) setTimeout(() => ctx && burst({ freq: 2500 + Math.random() * 1500, dur: 0.12, vol: 0.18, q: 0.5 }), i * 70); },
  smash() { if (!ctx) return; burst({ freq: 5000, dur: 0.25, vol: 0.6, q: 0.5 }); burst({ type: 'sine', freq: 160, sweepTo: 60, dur: 0.1, vol: 0.5 }); [0, 60, 130].forEach((t) => setTimeout(() => ctx && burst({ freq: 3000 + Math.random() * 4000, dur: 0.04, vol: 0.4, q: 2 }), t)); },
  deliver() { if (!ctx) return; [660, 880, 1320].forEach((f, i) => setTimeout(() => ctx && burst({ type: 'triangle', freq: f, dur: 0.25, vol: 0.35 }), i * 90)); },
};
