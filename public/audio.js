'use strict';
/* =====================================================================
   KAPITALIST — musique d'ambiance et bruitages.
   Tout est généré en direct avec la Web Audio API : pas de fichier audio,
   pas de droits d'auteur. Musique « funk » à 100 BPM : basse slappée,
   clavinet wah, guitare grattée, cuivres et batterie syncopée.
   ===================================================================== */
const Sound = (() => {
  let ctx = null, master, musicBus, sfxBus, reverb, delay;
  let playing = false, timer = null, step = 0, nextTime = 0, bar = 0;
  let wantMusic = false;

  const BPM = 100;
  const STEP = 60 / BPM / 4;          // double-croche
  const SWING = 0.12;                 // léger swing sur les contretemps
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // Grille de 8 mesures : Mi m9 (2) – La 13 (2) – Mi m9 (2) – Sol maj7 – La 13
  const CHORDS = [
    { root: 40, notes: [55, 59, 62, 66], minor: true },   // Em9
    { root: 45, notes: [55, 61, 66, 71], minor: false },  // A13
    { root: 43, notes: [54, 57, 59, 62], minor: false },  // Gmaj7
  ];
  const GRID = [0, 0, 1, 1, 0, 0, 2, 1];
  // Basse (décalages en demi-tons depuis la fondamentale, null = silence, 'g' = note fantôme)
  const BASS_MIN = [0, null, 12, 0, null, 'g', 0, 3, null, 5, null, 7, 12, null, 10, 7];
  const BASS_DOM = [0, null, 12, 0, null, 'g', 0, 7, null, 9, null, 10, 12, null, 9, 7];
  const CLAV = [0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1];
  const KICK_A = [0, 6, 10], KICK_B = [0, 3, 10];
  const LEAD = [76, 79, 81, 83, 86, 88]; // pentatonique de mi mineur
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
    // petite réverbération de salle
    reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 1.4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4); }
    reverb.buffer = buf;
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    reverb.connect(wet); wet.connect(musicBus);
    // écho rythmé (croche pointée) pour la mélodie et les cuivres
    delay = ctx.createDelay(2); delay.delayTime.value = STEP * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const dl = ctx.createGain(); dl.gain.value = 0.2;
    delay.connect(fb); fb.connect(delay); delay.connect(dl); dl.connect(musicBus);
    applyVolumes();
    return true;
  }
  function applyVolumes() {
    if (!ctx) return;
    const v = x => Math.pow(Math.max(0, Math.min(100, x)) / 100, 2);
    musicBus.gain.setTargetAtTime(SET.muted ? 0 : v(SET.music) * 0.5, ctx.currentTime, 0.1);
    sfxBus.gain.setTargetAtTime(SET.muted ? 0 : v(SET.sfx) * 0.7, ctx.currentTime, 0.05);
  }

  /* ------------------------------ instruments ------------------------------ */
  function env(g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0.0001, t + dur, rel);
  }
  let noiseBuf = null;
  function noise() {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  // Basse slappée : dents de scie + carré, filtre qui se referme vite
  function slapBass(n, t, vol, pop) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = pop ? 9 : 6;
    lp.frequency.setValueAtTime(pop ? 3600 : 2200, t); lp.frequency.exponentialRampToValueAtTime(pop ? 700 : 320, t + 0.13);
    const g = ctx.createGain(); env(g, t, 0.004, vol, pop ? 0.07 : 0.12, 0.06);
    [['sawtooth', 0], ['square', -1200]].forEach(([type, det]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(n); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + 0.6);
    });
    lp.connect(g); g.connect(musicBus);
  }
  // Clavinet : accords piqués, filtre « wah » qui ondule
  function clav(notes, t, wah, vol) {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(700 + wah * 1800, t); bp.frequency.exponentialRampToValueAtTime(500 + wah * 900, t + 0.09);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
    const g = ctx.createGain(); env(g, t, 0.003, vol, 0.05, 0.035);
    notes.forEach(n => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = midi(n); o.connect(bp); o.start(t); o.stop(t + 0.3); });
    bp.connect(hp); hp.connect(g); g.connect(musicBus); g.connect(reverb);
  }
  // Guitare « chicken scratch » : cordes étouffées
  function scratch(t, vol) {
    const s = noise(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 2.5;
    const g = ctx.createGain(); env(g, t, 0.002, vol, 0.015, 0.02);
    s.connect(bp); bp.connect(g); g.connect(musicBus); s.start(t, Math.random()); s.stop(t + 0.08);
  }
  // Cuivres : accord en dents de scie qui gonfle puis tombe
  function brass(notes, t, vol) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
    lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(3200, t + 0.05); lp.frequency.setTargetAtTime(1200, t + 0.08, 0.08);
    const g = ctx.createGain(); env(g, t, 0.02, vol, 0.12, 0.09);
    notes.forEach(n => [-7, 7].forEach(det => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + 0.7); }));
    lp.connect(g); g.connect(musicBus); g.connect(delay); g.connect(reverb);
  }
  // Piano électrique (FM) pour la mélodie
  function keys(n, t, vol = 0.06) {
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = midi(n); mod.frequency.value = midi(n) * 2; mg.gain.value = midi(n) * 0.8;
    mg.gain.setTargetAtTime(0, t, 0.15);
    mod.connect(mg); mg.connect(car.frequency);
    const g = ctx.createGain(); env(g, t, 0.006, vol, 0.04, 0.22);
    car.connect(g); g.connect(musicBus); g.connect(delay); g.connect(reverb);
    car.start(t); mod.start(t); car.stop(t + 1.5); mod.stop(t + 1.5);
  }
  function hat(t, vol, open) {
    const s = noise(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = open ? 6500 : 8000;
    const g = ctx.createGain(); env(g, t, 0.002, vol, open ? 0.08 : 0.008, open ? 0.09 : 0.02);
    s.connect(hp); hp.connect(g); g.connect(musicBus); s.start(t, Math.random()); s.stop(t + 0.4);
  }
  function kick(t, vol = 0.32) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain(); env(g, t, 0.003, vol, 0.06, 0.07);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.5);
  }
  function snare(t, vol) {
    const s = noise(), bp = ctx.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = 1500;
    const g = ctx.createGain(); env(g, t, 0.002, vol, 0.04, 0.06);
    s.connect(bp); bp.connect(g); g.connect(musicBus); g.connect(reverb); s.start(t, Math.random()); s.stop(t + 0.3);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.05);
    const og = ctx.createGain(); env(og, t, 0.002, vol * 0.5, 0.02, 0.04);
    o.connect(og); og.connect(musicBus); o.start(t); o.stop(t + 0.2);
  }

  /* ------------------------------ séquenceur ------------------------------ */
  function scheduleStep(s, t0) {
    const i = s % 16;
    if (i === 0) bar++;
    const b = bar - 1;
    const t = t0 + (i % 2 ? STEP * SWING : 0);              // swing
    const chord = CHORDS[GRID[b % GRID.length]];
    const brk = b % 16 === 15 && i >= 8;                    // break toutes les 16 mesures
    const odd = b % 2 === 1;

    // batterie
    if (b >= 1 && !brk) {
      if ((odd ? KICK_B : KICK_A).includes(i)) kick(t);
      if (i === 4 || i === 12) snare(t, 0.22);
      else if ((i === 7 || i === 15) && rand() < 0.5) snare(t, 0.05);   // notes fantômes
      if (i === 14) hat(t, 0.06, true);
      else hat(t, i % 4 === 2 ? 0.05 : 0.025);
    }
    if (brk && i % 2 === 0) snare(t, 0.08 + (i - 8) * 0.025);        // roulement de caisse claire

    // basse slappée
    if (!brk) {
      const pat = chord.minor ? BASS_MIN : BASS_DOM;
      const v = pat[i];
      if (v === 'g') slapBass(chord.root, t, 0.07, false);
      else if (v !== null) slapBass(chord.root + v, t, v === 12 ? 0.24 : (i === 0 ? 0.3 : 0.2), v === 12);
    }

    // clavinet wah + guitare grattée
    if (b >= 2 && !brk) {
      const wah = 0.5 + 0.5 * Math.sin((b * 16 + i) / 16 * Math.PI);
      if (CLAV[i]) clav(chord.notes, t, wah, 0.05);
      else if (i % 2 === 1) scratch(t, 0.035);
    }

    // cuivres : ouverture de phrase et anticipation
    if (b >= 4 && ((b % 4 === 0 && i === 0) || (b % 4 === 3 && i === 14))) {
      const next = b % 4 === 3 ? CHORDS[GRID[(b + 1) % GRID.length]] : chord;
      brass(next.notes.map(n => n + 12).slice(0, 3), t, 0.06);
    }

    // mélodie : petites phrases pentatoniques une mesure sur deux
    if (b >= 8 && Math.floor(b / 2) % 2 === 1 && !brk && rand() < (i % 2 ? 0.18 : 0.32)) {
      keys(LEAD[Math.floor(rand() * LEAD.length)], t);
    }
  }
  function tick() {
    while (nextTime < ctx.currentTime + 0.4) { scheduleStep(step, nextTime); nextTime += STEP; step++; }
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
