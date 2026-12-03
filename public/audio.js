'use strict';
/* =====================================================================
   KAPITALIST — musique d'ambiance et bruitages.
   Tout est généré en direct avec la Web Audio API : pas de fichier audio,
   pas de droits d'auteur. Musique « lo-fi détente » à 74 BPM.
   ===================================================================== */
const Sound = (() => {
  let ctx = null, master, musicBus, sfxBus, reverb, delay;
  let playing = false, timer = null, step = 0, nextTime = 0, bar = 0;
  let wantMusic = false;

  const BPM = 74;
  const EIGHTH = 60 / BPM / 2;
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // Fmaj7 – Em7 – Dm7 – Cmaj7 (accords descendants, très doux)
  const CHORDS = [
    { root: 41, notes: [53, 57, 60, 64] },
    { root: 40, notes: [52, 55, 59, 62] },
    { root: 38, notes: [50, 53, 57, 60] },
    { root: 36, notes: [48, 52, 55, 59] },
  ];
  const SCALE = [72, 74, 76, 79, 81, 84, 86]; // pentatonique de do
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    musicBus = ctx.createGain(); sfxBus = ctx.createGain();
    musicBus.connect(master); sfxBus.connect(master);
    // réverbération : impulsion de bruit qui décroît
    reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    reverb.buffer = buf;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    reverb.connect(wet); wet.connect(musicBus);
    // écho pour la mélodie
    delay = ctx.createDelay(2); delay.delayTime.value = EIGHTH * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dl = ctx.createGain(); dl.gain.value = 0.25;
    delay.connect(fb); fb.connect(delay); delay.connect(dl); dl.connect(musicBus);
    applyVolumes();
    return true;
  }
  function applyVolumes() {
    if (!ctx) return;
    const v = x => Math.pow(Math.max(0, Math.min(100, x)) / 100, 2);
    musicBus.gain.setTargetAtTime(SET.muted ? 0 : v(SET.music) * 0.55, ctx.currentTime, 0.1);
    sfxBus.gain.setTargetAtTime(SET.muted ? 0 : v(SET.sfx) * 0.7, ctx.currentTime, 0.05);
  }

  /* ------------------------------ instruments ------------------------------ */
  function env(g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0.0001, t + dur, rel);
  }
  function pad(notes, t, dur) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4;
    const g = ctx.createGain(); env(g, t, 0.9, 0.05, dur - 0.4, 0.6);
    lp.connect(g); g.connect(musicBus); g.connect(reverb);
    notes.forEach(n => {
      [-6, 6].forEach(det => {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(n); o.detune.value = det;
        o.connect(lp); o.start(t); o.stop(t + dur + 2.5);
      });
    });
  }
  function bass(n, t, dur) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(n);
    const g = ctx.createGain(); env(g, t, 0.02, 0.22, dur * 0.7, 0.12);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 1);
  }
  function keys(n, t) { // piano électrique (FM douce)
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = midi(n); mod.frequency.value = midi(n) * 2; mg.gain.value = midi(n) * 0.6;
    mg.gain.setTargetAtTime(0, t, 0.25);
    mod.connect(mg); mg.connect(car.frequency);
    const g = ctx.createGain(); env(g, t, 0.01, 0.07, 0.05, 0.45);
    car.connect(g); g.connect(musicBus); g.connect(delay); g.connect(reverb);
    car.start(t); mod.start(t); car.stop(t + 2.5); mod.stop(t + 2.5);
  }
  let noiseBuf = null;
  function noise() {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  function hat(t, vol) {
    const s = noise(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = ctx.createGain(); env(g, t, 0.003, vol, 0.01, 0.03);
    s.connect(hp); hp.connect(g); g.connect(musicBus); s.start(t); s.stop(t + 0.2);
  }
  function kick(t) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const g = ctx.createGain(); env(g, t, 0.005, 0.22, 0.05, 0.08);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.5);
  }

  /* ------------------------------ séquenceur ------------------------------ */
  function scheduleStep(s, t) {
    const inBar = s % 8;
    const chord = CHORDS[Math.floor(s / 8) % CHORDS.length];
    if (inBar === 0) {
      bar++;
      pad(chord.notes, t, EIGHTH * 8);
      bass(chord.root, t, EIGHTH * 3);
    }
    if (inBar === 5) bass(chord.root + 12, t, EIGHTH * 2);
    if (bar > 2) { // la rythmique arrive doucement
      if (inBar === 0 || inBar === 4) kick(t);
      if (inBar % 2 === 1) hat(t, inBar === 3 || inBar === 7 ? 0.035 : 0.02);
    }
    // mélodie : notes de la gamme proches de l'accord, rythme aéré
    if (bar > 1 && rand() < (inBar % 2 ? 0.22 : 0.42)) {
      const pool = SCALE.filter(n => chord.notes.some(c => (n - c) % 12 === 0) || rand() < 0.35);
      keys(pool[Math.floor(rand() * pool.length)] || 76, t + (inBar % 2 ? 0.02 : 0));
    }
  }
  function tick() {
    while (nextTime < ctx.currentTime + 0.5) { scheduleStep(step, nextTime); nextTime += EIGHTH; step++; }
  }
  function start() {
    if (playing || !init()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    playing = true; step = 0; bar = 0; seed = 7 + Math.floor(Math.random() * 1000);
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    applyVolumes();
    nextTime = ctx.currentTime + 0.15;
    timer = setInterval(tick, 120);
    tick();
  }
  function stop() {
    if (!playing) return;
    playing = false;
    clearInterval(timer);
    musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.4); // fondu
  }

  /* ------------------------------ bruitages ------------------------------ */
  function blip(freq, t, dur, vol, type = 'sine') {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain(); env(g, t, 0.005, vol, dur, dur / 2);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur * 4);
  }
  const SFX = {
    dice(t) { for (let k = 0; k < 6; k++) { const s = noise(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200 + Math.random() * 1500; const g = ctx.createGain(); const tt = t + k * 0.07 + Math.random() * 0.03; env(g, tt, 0.002, 0.35, 0.015, 0.02); s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(tt); s.stop(tt + 0.1); } },
    buy(t) { blip(midi(76), t, 0.12, 0.25, 'triangle'); blip(midi(83), t + 0.1, 0.25, 0.25, 'triangle'); },
    cash(t) { // tiroir-caisse : clic + deux notes claires
      const n = noise(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
      const g = ctx.createGain(); env(g, t, 0.002, 0.25, 0.02, 0.03); n.connect(hp); hp.connect(g); g.connect(sfxBus); n.start(t); n.stop(t + 0.1);
      blip(midi(91), t + 0.05, 0.08, 0.18, 'triangle'); blip(midi(96), t + 0.13, 0.35, 0.2, 'triangle');
    },
    coin(t) { blip(midi(88), t, 0.06, 0.15, 'square'); blip(midi(93), t + 0.06, 0.18, 0.12, 'square'); },
    pay(t) { blip(midi(64), t, 0.1, 0.2, 'triangle'); blip(midi(57), t + 0.09, 0.2, 0.2, 'triangle'); },
    card(t) { const s = noise(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(800, t); bp.frequency.exponentialRampToValueAtTime(4000, t + 0.25); const g = ctx.createGain(); env(g, t, 0.05, 0.25, 0.15, 0.08); s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 0.6); },
    turn(t) { blip(midi(79), t, 0.15, 0.2); blip(midi(84), t + 0.12, 0.35, 0.2); },
    jail(t) { blip(midi(50), t, 0.25, 0.25, 'sawtooth'); blip(midi(45), t + 0.22, 0.4, 0.25, 'sawtooth'); },
    win(t) { [72, 76, 79, 84].forEach((n, k) => blip(midi(n), t + k * 0.12, 0.3, 0.2, 'triangle')); },
  };
  function sfx(name) {
    if (!SFX[name] || SET.muted || !SET.sfx || !init()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    SFX[name](ctx.currentTime + 0.01);
  }

  // Les navigateurs exigent un geste de l'utilisateur avant de jouer du son
  const unlock = () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); if (wantMusic && !playing) start(); };
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });

  let inGame = false;
  return {
    // musique uniquement pendant une partie
    setInGame(on) {
      inGame = on;
      wantMusic = on && SET.music > 0 && !SET.muted;
      if (wantMusic) start(); else stop();
    },
    refresh() { applyVolumes(); this.setInGame(inGame); },
    sfx,
    get playing() { return playing; },
  };
})();
