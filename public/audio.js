'use strict';
/* =====================================================================
   KAPITALIST — musique d'ambiance et bruitages.
   Tout est généré en direct avec la Web Audio API : pas de fichier audio,
   pas de droits d'auteur. Style inspiré des génériques de dessins animés
   des années 2000 : pop RnB / hip-hop entraînante, couplet « rappé » puis
   refrain accrocheur qui revient. Mélodie originale (98 BPM).
   ===================================================================== */
const Sound = (() => {
  let ctx = null, master, musicBus, sfxBus, reverb, delay;
  let playing = false, timer = null, step = 0, nextTime = 0, bar = 0;
  let wantMusic = false;

  const BPM = 98;
  const STEP = 60 / BPM / 4;          // double-croche
  const SWING = 0.2;                  // balancement hip-hop
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // Accords (la mineur) : Am9 – Dm9 – G13 – Cmaj9
  const CHORDS = [
    { root: 45, notes: [57, 60, 64, 67, 71] },  // Am9
    { root: 38, notes: [53, 57, 60, 64] },      // Dm9
    { root: 43, notes: [53, 59, 64, 65] },      // G13
    { root: 36, notes: [52, 55, 59, 62] },      // Cmaj9
  ];
  // Structure (en mesures) : intro 2 · couplet 8 · refrain 8 · pont 2  → 20 mesures
  const SECTION = b => { const m = b % 20; return m < 2 ? 'intro' : m < 10 ? 'verse' : m < 18 ? 'chorus' : 'bridge'; };
  const VERSE_GRID = [0, 0, 1, 1, 0, 0, 1, 2];
  const CHORUS_GRID = [0, 1, 2, 3, 0, 1, 2, 3];
  // Basse RnB (décalage depuis la fondamentale, null = silence)
  const BASS_VERSE = [0, null, null, 0, null, null, 7, null, 12, null, 10, null, 7, null, 3, 5];
  const BASS_CHORUS = [0, null, 12, 0, null, 0, 7, null, 0, null, 12, 10, null, 7, 5, 3];
  // Refrain : motif original question/réponse (pentatonique de la mineur), 2 mesures
  const HOOK = [
    [[0, 76], [3, 76], [6, 79], [8, 81], [11, 79], [14, 76]],
    [[0, 79], [2, 81], [4, 84], [8, 81], [10, 79], [12, 76]],
  ];
  const LEAD = [69, 72, 74, 76, 79, 81]; // pentatonique de la mineur
  const CLAV_CHORUS = [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0];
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

  function clap(t, vol) { // trois micro-claquements rapprochés
    [0, 0.011, 0.022].forEach((d, k) => {
      const n = noise(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.4;
      const g = ctx.createGain(); env(g, t + d, 0.001, vol * (k === 2 ? 1 : 0.6), k === 2 ? 0.05 : 0.004, k === 2 ? 0.07 : 0.004);
      n.connect(bp); bp.connect(g); g.connect(musicBus); g.connect(reverb); n.start(t + d, Math.random()); n.stop(t + d + 0.3);
    });
  }
  // Basse RnB ronde (sinus + dents de scie filtrées)
  function rnbBass(n, t, dur, vol) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(380, t + 0.18);
    const g = ctx.createGain(); env(g, t, 0.006, vol, dur, 0.06);
    [['sine', 0, 1], ['sawtooth', 0, 0.35]].forEach(([type, det, lv]) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = midi(n); o.detune.value = det; og.gain.value = lv;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.5);
    });
    lp.connect(g); g.connect(musicBus);
  }
  // Synthé du refrain : carré + dents de scie, léger glissé, très « générique télé »
  function hookLead(n, t, dur, vol) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 2;
    const g = ctx.createGain(); env(g, t, 0.01, vol, dur, 0.08);
    [['square', -6], ['sawtooth', 6]].forEach(([type, det]) => {
      const o = ctx.createOscillator(); o.type = type; o.detune.value = det;
      o.frequency.setValueAtTime(midi(n - 1), t); o.frequency.exponentialRampToValueAtTime(midi(n), t + 0.035);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.5; vg.gain.value = 4;
      vib.connect(vg); vg.connect(o.detune); vib.start(t + 0.12); vib.stop(t + dur + 0.4);
      o.connect(lp); o.start(t); o.stop(t + dur + 0.4);
    });
    lp.connect(g); g.connect(musicBus); g.connect(delay); g.connect(reverb);
  }
  // Chœur « Hé ! » : voix synthétique (deux formants sur une dent de scie)
  function hey(t, vol) {
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.16);
    const g = ctx.createGain(); env(g, t, 0.012, vol, 0.09, 0.05);
    [[730, 6], [1250, 8], [2600, 10]].forEach(([f, q]) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      o.connect(bp); bp.connect(g);
    });
    const n = noise(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const ng = ctx.createGain(); env(ng, t, 0.002, vol * 0.35, 0.03, 0.03);
    n.connect(hp); hp.connect(ng); ng.connect(musicBus); n.start(t, Math.random()); n.stop(t + 0.2);
    g.connect(musicBus); g.connect(reverb); o.start(t); o.stop(t + 0.5);
  }
  // Scratch de DJ (« wiki-wiki ») entre les parties
  function djScratch(t, vol) {
    const n = noise(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4;
    const pts = [[0, 400], [0.07, 2400], [0.12, 600], [0.2, 3000], [0.27, 500]];
    pts.forEach(([d, f]) => bp.frequency.linearRampToValueAtTime(f, t + d));
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    [[0, vol], [0.06, 0.02], [0.1, vol], [0.17, 0.02], [0.2, vol * 0.8], [0.3, 0.0001]].forEach(([d, v]) => g.gain.linearRampToValueAtTime(v, t + d));
    n.connect(bp); bp.connect(g); g.connect(musicBus); n.start(t, Math.random()); n.stop(t + 0.4);
  }

  /* ------------------------------ séquenceur ------------------------------ */
  function scheduleStep(s, t0) {
    const i = s % 16;
    if (i === 0) bar++;
    const b = bar - 1, m = b % 20, sec = SECTION(b);
    const t = t0 + (i % 2 ? STEP * SWING : 0);
    const chorus = sec === 'chorus';
    const chord = CHORDS[chorus ? CHORUS_GRID[(m - 10) % 8] : VERSE_GRID[Math.max(0, m - 2) % 8]];
    const lastBeat = (m === 9 || m === 17 || m === 19) && i >= 8; // transition vers la partie suivante

    // scratch de DJ au début de l'intro et du refrain
    if ((m === 0 || m === 10) && i === 0) djScratch(t, 0.18);
    if (m === 1 && i === 12) djScratch(t, 0.14);

    // batterie hip-hop
    if (sec !== 'intro' || i >= 0) {
      const kicks = chorus ? [0, 3, 7, 10] : sec === 'bridge' ? [0, 10] : [0, 7, 10];
      if (!lastBeat && kicks.includes(i)) kick(t, chorus ? 0.34 : 0.3);
      if (i === 4 || i === 12) { snare(t, 0.16); clap(t, 0.2); }
      if (lastBeat && i % 2 === 0 && i >= 8) snare(t, 0.06 + (i - 8) * 0.03); // roulement
      if (sec !== 'intro') {
        if (chorus && (i === 6 || i === 14)) hat(t, 0.05, true);
        else hat(t, [0.04, 0.018, 0.03, 0.018][i % 4]);
      }
    }

    // basse
    if (sec !== 'intro' && !lastBeat) {
      const v = (chorus ? BASS_CHORUS : BASS_VERSE)[i];
      if (v !== null) {
        if (chorus && v === 12) slapBass(chord.root + 12, t, 0.18, true);
        else rnbBass(chord.root + v, t, STEP * (v === 0 && i === 0 ? 3 : 1.6), i === 0 ? 0.32 : 0.24);
      }
    }

    // couplet « rappé » : guitare étouffée + accords de piano électrique sur les temps
    if (sec === 'verse' && !lastBeat) {
      if (i % 2 === 1) scratch(t, i % 4 === 3 ? 0.04 : 0.025);
      if (i === 0 || i === 6 || i === 10) chord.notes.slice(0, 4).forEach(n => keys(n, t, 0.025));
    }

    // refrain : motif accrocheur + cuivres en réponse + « Hé ! »
    if (chorus) {
      const half = (m - 10) % 2;
      HOOK[half].forEach(([st, n]) => { if (st === i) hookLead(n, t, STEP * 1.6, 0.07); });
      if (half === 1 && (i === 14 || i === 15)) brass(chord.notes.slice(1, 4).map(n => n + 12), t, 0.05);
      if ((m - 10) % 4 === 3 && i === 12) hey(t, 0.16);
      if (CLAV_CHORUS[i]) clav(chord.notes.slice(0, 4), t, 0.6, 0.035);
    }

    // pont : basse seule et petites notes de piano
    if (sec === 'bridge' && !lastBeat && rand() < (i % 2 ? 0.15 : 0.3)) keys(LEAD[Math.floor(rand() * LEAD.length)] + 12, t, 0.05);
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
    storm(t) { // coup de tonnerre : grondement grave filtré + craquement
      const n = noise(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.4);
      const g = ctx.createGain(); env(g, t, 0.01, 0.55, 0.3, 1.2); n.connect(lp); lp.connect(g); g.connect(sfxBus); n.start(t); n.stop(t + 2);
      const c = noise(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
      const g2 = ctx.createGain(); env(g2, t, 0.002, 0.3, 0.05, 0.1); c.connect(hp); hp.connect(g2); g2.connect(sfxBus); c.start(t); c.stop(t + 0.3);
    },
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
