'use strict';
/* =====================================================================
   Plateau 3D (Three.js) : plateau, monuments, pions, maisons, animations.
   THREE est chargé dynamiquement par game.js (window.THREE).
   ===================================================================== */
const QUALITY = {
  haute:   { label: 'Élevée',  desc: 'Ombres, lissage, détails maximum', tex: 4096, aa: true,  shadows: true,  shadowMap: 2048, pr: 2,    seg: 16, deco: true,  standard: true,  live: true,  damping: true },
  moyenne: { label: 'Moyenne', desc: 'Sans ombres, bon compromis',       tex: 2048, aa: true,  shadows: false, shadowMap: 0,    pr: 1.5,  seg: 10, deco: true,  standard: true,  live: true,  damping: true },
  basse:   { label: 'Basse',   desc: 'Pour les ordinateurs modestes',    tex: 1536, aa: false, shadows: false, shadowMap: 0,    pr: 1,    seg: 6,  deco: false, standard: false, live: false, damping: false },
  '2d':    { label: 'Plateau 2D', desc: 'Le plus léger, sans 3D' },
};

const Board3D = (() => {
  let T, q, container, renderer, scene, camera, controls, ro, raf = 0;
  let dirty = true, logoImg = null;
  let cinematic = false, cineT = 0, lastNow = 0;
  let followPid = -1, zoomOnFollow = false;  // caméra qui suit le pion du joueur actif
  const followWant = { v: null };
  let boardTexture;
  const tweens = new Set();
  const animators = new Set();
  const tokens = {};       // pid -> { obj, ring }
  const shown = {};        // pid -> position affichée
  const tileDyn = {};      // i -> { frame, owner, houses: [], mort }
  let prev = {};           // état précédent (pour les animations d'apparition)
  let tooltip, downXY = null, hoverIdx = -1;
  const ray = { caster: null, plane: null, v: null };
  const matCache = new Map();
  const disposables = [];

  const TOP = 0.15; // hauteur du dessus du plateau
  const ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2];        // orientation des cases par côté
  const INWARD = [[0, -1], [1, 0], [0, 1], [-1, 0]];          // vers le centre du plateau
  const DIR = [[-1, 0], [0, -1], [1, 0], [0, 1]];             // sens de la marche
  const COL = {
    stone: '#e7dcc2', slate: '#5b6672', tile: '#b4533c', white: '#f3f1ea', concrete: '#c8c7c0',
    gold: '#d9b43a', glass: '#8fc1e3', leaf: '#3f8f4a', leaf2: '#2f7a3c', dark: '#2f3a34',
    water: '#3a8fd6', sand: '#ecd9a0', wood: '#8a5a33', red: '#d23b2f', grass: '#7cc46f',
  };

  /* ---------------------------- primitives ---------------------------- */
  function M(color, extra) {
    const key = color + (extra ? JSON.stringify(extra) : '');
    if (!matCache.has(key)) {
      const o = Object.assign({ color }, extra || {});
      let m;
      if (q.standard) m = new T.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0 }, o));
      else { delete o.roughness; delete o.metalness; m = new T.MeshLambertMaterial(o); }
      matCache.set(key, m);
    }
    return matCache.get(key);
  }
  function mesh(geo, color, x = 0, y = 0, z = 0, extra) {
    const m = new T.Mesh(geo, M(color, extra));
    m.position.set(x, y, z);
    return m;
  }
  const box = (w, h, d, c, x = 0, y = 0, z = 0, ex) => mesh(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z, ex);
  const cyl = (rt, rb, h, c, x = 0, y = 0, z = 0, seg, ex) => mesh(new T.CylinderGeometry(rt, rb, h, seg || q.seg), c, x, y + h / 2, z, ex);
  const cone = (r, h, c, x = 0, y = 0, z = 0, seg) => mesh(new T.ConeGeometry(r, h, seg || q.seg), c, x, y + h / 2, z);
  const sphere = (r, c, x = 0, y = 0, z = 0, ex) => mesh(new T.SphereGeometry(r, q.seg, Math.max(4, (q.seg * 0.6) | 0)), c, x, y, z, ex);
  function pyramid(w, h, c, x = 0, y = 0, z = 0) { const m = cone(w * 0.7071, h, c, x, y, z, 4); m.rotation.y = Math.PI / 4; return m; }
  function roof(w, h, d, c, x = 0, y = 0, z = 0) { // toit à deux pans, faîtage selon z
    const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    return mesh(g, c, x, y, z);
  }
  function grp(...children) { const g = new T.Group(); children.flat().forEach(c => c && g.add(c)); return g; }
  function flat(w, d, c, x = 0, y = 0.005, z = 0, ex) { const m = mesh(new T.PlaneGeometry(w, d), c, x, y, z, ex); m.rotation.x = -Math.PI / 2; return m; }
  function tree(x, z, s = 1, conifer = false) {
    const g = grp(cyl(0.018 * s, 0.026 * s, 0.12 * s, COL.wood, 0, 0, 0, 6));
    if (conifer) g.add(cone(0.09 * s, 0.26 * s, COL.leaf2, 0, 0.08 * s, 0, 7));
    else g.add(sphere(0.095 * s, COL.leaf, 0, 0.19 * s, 0));
    g.position.set(x, 0, z);
    return g;
  }
  function textSprite(text, color = '#fff', bg = 'rgba(0,0,0,0)', size = 0.5, font = 'italic 900 72px "Saira", system-ui, sans-serif') {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 512, 128);
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.55)'; x.strokeText(text, 256, 66);
    x.fillStyle = color; x.fillText(text, 256, 66);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; disposables.push(tex);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true }));
    sp.scale.set(size * 4, size, 1);
    return sp;
  }
  let windowTex = null;
  function windowsMaterial(base = '#e8e3d6') {
    if (!windowTex) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = base; x.fillRect(0, 0, 64, 128);
      for (let r = 0; r < 16; r++) for (let k = 0; k < 6; k++) {
        x.fillStyle = Math.random() < 0.25 ? '#ffd86b' : '#4a6a86';
        x.fillRect(4 + k * 10, 4 + r * 8, 6, 4);
      }
      windowTex = new T.CanvasTexture(c); windowTex.colorSpace = T.SRGBColorSpace; disposables.push(windowTex);
    }
    const o = { map: windowTex };
    const m = q.standard ? new T.MeshStandardMaterial(Object.assign({ roughness: 0.7 }, o)) : new T.MeshLambertMaterial(o);
    disposables.push(m);
    return m;
  }

  /* ----------------------- monuments (repère local) -----------------------
     x = le long du côté (largeur ≤ 0,85), z = profondeur (≤ 0,9),
     l'avant (+z) regarde la case correspondante. */
  function church(o = {}) {
    const { len = 0.8, wid = 0.4, h = 0.3, wall = COL.stone, roofC = COL.slate, tw = 0.2, th = 0.55, spire = 0.35, gothic = false, apse = true } = o;
    const zc = -0.05;
    const g = grp(box(wid, h, len, wall, 0, 0, zc), roof(wid * 1.08, h * 0.7, len, roofC, 0, h, zc));
    if (apse) g.add(cyl(wid / 2, wid / 2, h * 0.9, wall, 0, 0, zc - len / 2, q.seg));
    const tz = zc + len / 2 + tw / 2 - 0.03;
    g.add(box(tw, th, tw, wall, 0, 0, tz));
    if (spire > 0) g.add(pyramid(tw * 1.05, spire, roofC, 0, th, tz));
    else { g.add(box(tw * 1.12, 0.04, tw * 1.12, wall, 0, th, tz)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cone(0.025, 0.1, wall, sx * tw / 2, th + 0.04, tz + sz * tw / 2, 4)); }
    if (gothic) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.add(box(0.05, h * 0.85, 0.06, wall, s * (wid / 2 + 0.025), 0, zc - len / 2 + 0.18 + k * (len - 0.3) / 2));
    return g;
  }
  const MODELS = {
    church,
    towers() {
      const g = grp();
      const mat = windowsMaterial();
      [[-0.25, 0.85, -0.15], [0.05, 1.05, 0.1], [0.28, 0.65, -0.2], [-0.05, 0.5, -0.35]].forEach(([x, h, z]) => {
        const m = new T.Mesh(new T.BoxGeometry(0.2, h, 0.16), mat); m.position.set(x, h / 2, z); g.add(m);
        g.add(box(0.21, 0.02, 0.17, '#9a9a94', x, h, z));
      });
      if (q.deco) g.add(tree(0.3, 0.25), tree(-0.3, 0.25, 0.8));
      return g;
    },
    ruins() {
      const ruin = church({ len: 0.55, wid: 0.32, h: 0.22, wall: '#c9bea4', th: 0.4, spire: 0, apse: false });
      ruin.children[1].visible = false; // toit effondré
      const g = grp(ruin);
      g.add(box(0.18, 0.12, 0.16, '#bfb39a', 0.3, 0, 0.2), box(0.14, 0.09, 0.14, '#b8ab90', -0.3, 0, 0.25));
      const plane = grp(
        cyl(0.035, 0.035, 0.42, COL.white, 0, -0.21, 0, 8),
        box(0.46, 0.012, 0.09, COL.white, 0, 0, 0),
        box(0.16, 0.01, 0.05, COL.white, 0, 0, -0.18),
        box(0.01, 0.08, 0.06, '#d33', 0, 0, -0.19));
      plane.children[0].rotation.x = Math.PI / 2; plane.children[0].position.set(0, 0, 0);
      plane.position.set(0, 1.15, 0); plane.rotation.set(0.15, 0.6, 0.12);
      g.add(plane);
      animators.add(t => { plane.position.y = 1.15 + Math.sin(t / 700) * 0.05; plane.rotation.z = 0.12 + Math.sin(t / 900) * 0.05; });
      return g;
    },
    orchard() {
      const g = grp(flat(0.85, 0.85, '#8fcf7c'));
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const x = -0.28 + c * 0.28, z = -0.28 + r * 0.28;
        g.add(tree(x, z, 1.1));
        if (q.deco) for (let k = 0; k < 3; k++) g.add(sphere(0.022, '#d8c23a', x + Math.cos(k * 2.1) * 0.08, 0.2, z + Math.sin(k * 2.1) * 0.08));
      }
      return g;
    },
    forestChurch() {
      const g = grp(church({ len: 0.5, wid: 0.3, h: 0.22, th: 0.42, spire: 0.28 }));
      g.children.forEach(c => { c.position.x += 0.18; });
      [[-0.3, -0.3], [-0.15, -0.38], [-0.32, 0], [-0.2, 0.25], [0.3, -0.38], [-0.38, 0.32]].forEach(([x, z], k) => g.add(tree(x, z, 1.2, k % 2 === 0)));
      return g;
    },
    bridge() {
      const g = grp(flat(0.95, 0.42, COL.water, 0, 0.004, -0.05, { roughness: 0.2 }));
      const deck = box(0.95, 0.04, 0.16, '#d9d6cf', 0, 0.2, -0.05);
      g.add(deck);
      for (const x of [-0.25, 0.25]) g.add(box(0.06, 0.2, 0.12, '#bdb8ad', x, 0, -0.05));
      for (const x of [-0.42, -0.14, 0.14, 0.42]) g.add(cyl(0.008, 0.008, 0.14, '#555', x, 0.24, 0.02, 5));
      g.add(box(0.3, 0.08, 0.08, COL.white, 0.1, 0.24, -0.08), box(0.3, 0.02, 0.081, '#2c9f4b', 0.1, 0.27, -0.08)); // tramway
      g.add(flat(0.95, 0.2, '#b9d99b', 0, 0.003, 0.33));
      return g;
    },
    axe() {
      const g = grp(flat(0.85, 0.85, '#e9e6de'));
      g.add(box(0.2, 1.2, 0.2, COL.white, -0.2, 0, -0.1), box(0.22, 0.03, 0.22, '#d0cdc4', -0.2, 1.2, -0.1));
      for (let k = 0; k < 6; k++) for (let r = 0; r < 2; r++) g.add(cyl(0.025, 0.025, 0.32, COL.white, 0.06 + k * 0.065, 0, -0.25 + r * 0.12, 8));
      g.add(box(0.06, 0.03, 0.5, '#d23b2f', 0.25, 0.12, 0.2)); // passerelle rouge
      return g;
    },
    cathedral() {
      const g = church({ len: 0.85, wid: 0.44, h: 0.36, wall: '#e3d6b5', th: 0.72, tw: 0.26, spire: 0, gothic: true });
      return g;
    },
    chateau(o = {}) {
      const { wall = COL.stone, roofC = COL.slate, pavilions = true } = o;
      const g = grp(flat(0.85, 0.4, '#8fcf7c', 0, 0.004, 0.22));
      g.add(box(0.6, 0.28, 0.3, wall, 0, 0, -0.15), roof(0.32, 0.18, 0.62, roofC, 0, 0.28, -0.15));
      g.children[g.children.length - 1].rotation.y = Math.PI / 2;
      if (pavilions) for (const s of [-1, 1]) { g.add(box(0.18, 0.36, 0.36, wall, s * 0.33, 0, -0.15)); g.add(pyramid(0.22, 0.2, roofC, s * 0.33, 0.36, -0.15)); }
      g.add(cyl(0.08, 0.09, 0.03, '#ccc', 0, 0, 0.22, 12), cyl(0.012, 0.012, 0.09, '#9cd3f5', 0, 0.03, 0.22, 6));
      if (q.deco) g.add(tree(-0.33, 0.3, 0.8, true), tree(0.33, 0.3, 0.8, true));
      return g;
    },
    windmill() {
      const g = grp(flat(0.6, 0.6, '#9fd38a'), cyl(0.12, 0.18, 0.55, COL.white, 0, 0, -0.05), cone(0.15, 0.18, COL.wood, 0, 0.55, -0.05));
      const sails = grp();
      for (let k = 0; k < 4; k++) {
        const arm = grp(box(0.05, 0.36, 0.008, '#efe7d4', 0, 0.02, 0)); arm.rotation.z = k * Math.PI / 2; sails.add(arm);
      }
      sails.position.set(0, 0.52, 0.12);
      g.add(sails);
      animators.add(t => { sails.rotation.z = -t / 900; });
      return g;
    },
    beach() {
      const g = grp(flat(0.9, 0.42, COL.water, 0, 0.004, -0.22, { roughness: 0.2 }), flat(0.9, 0.46, COL.sand, 0, 0.005, 0.22));
      [[-0.28, 0.18, '#e74c3c'], [0, 0.25, '#f1c40f'], [0.28, 0.15, '#3498db']].forEach(([x, z, c]) => {
        g.add(cyl(0.006, 0.006, 0.17, '#eee', x, 0, z, 5), cone(0.09, 0.05, c, x, 0.15, z, 8));
      });
      for (let k = 0; k < 4; k++) g.add(box(0.07, 0.09, 0.07, k % 2 ? '#2e86de' : COL.white, -0.3 + k * 0.2, 0, 0.38));
      return g;
    },
    hippodrome() {
      const g = grp();
      const track = cyl(0.42, 0.42, 0.01, '#b98a5c', 0, 0, 0, 24); track.scale.set(1, 1, 0.85); g.add(track);
      const inner = cyl(0.33, 0.33, 0.015, '#5fb35a', 0, 0, 0, 24); inner.scale.set(1, 1, 0.8); g.add(inner);
      g.add(box(0.4, 0.14, 0.08, COL.white, 0, 0, 0.32), box(0.44, 0.02, 0.12, COL.red, 0, 0.16, 0.3));
      const horse = grp(box(0.07, 0.04, 0.02, '#6b3d1f', 0, 0.03, 0), box(0.02, 0.03, 0.02, '#6b3d1f', 0.04, 0.06, 0));
      g.add(horse);
      animators.add(t => { const a = t / 1500; horse.position.set(Math.cos(a) * 0.375, 0, Math.sin(a) * 0.31); horse.rotation.y = -a - Math.PI / 2; });
      return g;
    },
    lake() {
      const g = grp();
      const water = cyl(0.42, 0.42, 0.01, COL.water, 0, 0, -0.12, 24, { roughness: 0.15 }); water.scale.set(1, 1, 0.75); g.add(water);
      g.add(box(0.5, 0.18, 0.2, COL.white, 0, 0, 0.3), sphere(0.08, '#c9d6e2', 0, 0.2, 0.3), box(0.52, 0.03, 0.22, '#c9b27a', 0, 0.18, 0.3));
      const jet = cyl(0.01, 0.015, 0.35, '#e8f6ff', 0, 0, -0.15, 6, { transparent: true, opacity: 0.85 });
      g.add(jet);
      animators.add(t => { jet.scale.y = 0.85 + Math.sin(t / 180) * 0.15; jet.position.y = jet.scale.y * 0.175; });
      return g;
    },
    collegiale() {
      const g = church({ len: 0.92, wid: 0.5, h: 0.42, wall: '#e9dfc6', roofC: '#4e5964', th: 0.8, tw: 0.26, spire: 0, gothic: true });
      g.add(flat(0.85, 0.2, '#d8d2c4', 0, 0.004, 0.38));
      return g;
    },
    poinca() {
      const g = grp(flat(0.85, 0.85, '#ded6c3'));
      g.add(box(0.3, 1.15, 0.3, COL.glass, 0, 0, -0.12, { metalness: 0.3, roughness: 0.25 }));
      g.add(box(0.34, 0.06, 0.34, COL.gold, 0, 1.15, -0.12, { metalness: 0.7, roughness: 0.3 }));
      g.add(pyramid(0.24, 0.22, COL.gold, 0, 1.21, -0.12));
      for (const s of [-1, 1]) g.add(box(0.18, 0.4, 0.22, '#f0e6cf', s * 0.3, 0, -0.1), box(0.2, 0.03, 0.24, COL.gold, s * 0.3, 0.4, -0.1));
      g.add(cyl(0.1, 0.11, 0.04, '#cfc8b8', 0, 0, 0.27, 14), cyl(0.015, 0.015, 0.12, '#9cd3f5', 0, 0.04, 0.27, 6));
      const label = textSprite('POINCA', '#00f177', 'rgba(0,0,0,0)', 0.22); label.position.set(0, 1.62, -0.12); g.add(label);
      return g;
    },
    riverChurch() {
      const g = grp(flat(0.9, 0.3, COL.water, 0, 0.004, 0.3, { roughness: 0.2 }));
      const c = church({ len: 0.55, wid: 0.32, h: 0.24, th: 0.46, spire: 0.32 });
      c.position.z = -0.12; g.add(c);
      return g;
    },
    train() {
      const g = grp(box(0.9, 0.015, 0.03, '#777', 0, 0, -0.05), box(0.9, 0.015, 0.03, '#777', 0, 0, 0.09));
      for (let k = 0; k < 7; k++) g.add(box(0.03, 0.01, 0.22, COL.wood, -0.42 + k * 0.14, 0, 0.02));
      for (const x of [-0.2, 0.2]) {
        g.add(box(0.38, 0.17, 0.17, COL.white, x, 0.02, 0.02));
        g.add(box(0.385, 0.035, 0.175, '#1d3f94', x, 0.09, 0.02), box(0.385, 0.015, 0.175, '#d23b2f', x, 0.06, 0.02));
      }
      return g;
    },
    pylon() {
      const g = grp();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = cyl(0.012, 0.012, 0.95, '#8d9399', 0, 0, 0, 4);
        leg.position.set(sx * 0.07, 0.47, sz * 0.07); leg.rotation.set(sz * -0.08, 0, sx * 0.08); g.add(leg);
      }
      g.add(box(0.6, 0.02, 0.03, '#8d9399', 0, 0.82, 0), box(0.45, 0.02, 0.03, '#8d9399', 0, 0.65, 0));
      g.add(cone(0.03, 0.12, '#8d9399', 0, 0.92, 0, 4));
      return g;
    },
    waterTower() {
      return grp(cyl(0.06, 0.08, 0.55, COL.concrete, 0, 0, 0), cyl(0.26, 0.08, 0.2, '#eef3f7', 0, 0.5, 0), cyl(0.26, 0.26, 0.06, '#3a8fd6', 0, 0.7, 0), cone(0.27, 0.06, '#d9e2ea', 0, 0.76, 0));
    },
    trees() {
      const g = grp();
      for (let k = 0; k < 4; k++) g.add(tree(-0.3 + Math.random() * 0.6, -0.3 + Math.random() * 0.6, 0.8 + Math.random() * 0.4, Math.random() < 0.4));
      return g;
    },
  };

  /* --------------------------- texture du plateau --------------------------- */
  function wrapLines(ctx, text, maxW) {
    const words = text.replace(/-/g, '-\u0001').split(/[ \u0001]/);
    const lines = []; let line = '';
    for (const w of words) {
      const sep = line && !line.endsWith('-') ? ' ' : '';
      const test = line + sep + w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }
  function drawText(ctx, text, y, size, px, maxW, weight = 700, color = '#01090b') {
    ctx.font = `${weight} ${size * px}px "Saira", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = wrapLines(ctx, text, maxW * px);
    lines.forEach((l, k) => ctx.fillText(l, 0, (y + (k - (lines.length - 1) / 2) * size * 1.12) * px));
  }
  function emoji(ctx, e, y, size, px) {
    ctx.font = `${size * px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, 0, y * px);
  }

  function drawBoardTexture(size, logo) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    const px = size / BOARD_L;
    ctx.fillStyle = '#f3e7c8'; ctx.fillRect(0, 0, size, size);

    // centre : écran rétro noir quadrillé de vert, comme le logo
    ctx.save();
    ctx.translate(size / 2, size / 2);
    const inner = BOARD_L / 2 - CORNER;
    ctx.fillStyle = '#01090b'; ctx.fillRect(-inner * px, -inner * px, 2 * inner * px, 2 * inner * px);
    ctx.strokeStyle = '#0d3a24'; ctx.lineWidth = 0.025 * px;
    for (let v = -inner + 0.5; v < inner; v += 0.5) {
      ctx.beginPath(); ctx.moveTo(v * px, -inner * px); ctx.lineTo(v * px, inner * px); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-inner * px, v * px); ctx.lineTo(inner * px, v * px); ctx.stroke();
    }
    // l'Oise et la Seine en vert doux
    ctx.strokeStyle = '#53a56c'; ctx.lineCap = 'round'; ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.3 * px;
    ctx.beginPath(); ctx.moveTo(-3.6 * px, -1.2 * px); ctx.bezierCurveTo(-2 * px, -2.8 * px, 0.5 * px, -0.6 * px, 3.6 * px, -3.0 * px); ctx.stroke();
    ctx.lineWidth = 0.24 * px;
    ctx.beginPath(); ctx.moveTo(-3.6 * px, 2.6 * px); ctx.bezierCurveTo(-1.5 * px, 3.6 * px, -0.5 * px, 1.6 * px, 1.4 * px, 3.6 * px); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#53a56c'; ctx.font = `italic 700 ${0.24 * px}px "Saira", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText("l'Oise", 2.4 * px, -2.15 * px); ctx.fillText('la Seine', -2.1 * px, 3.45 * px);
    // pioches de cartes
    [[-2.35, -2.35, '#00f177', '#01090b', '🍀', 'COUP DE BOL'], [2.35, 2.35, '#fcf2da', '#01090b', '📦', 'CAISSE DES DÉPÔTS']].forEach(([x, y, col, ink, e, t]) => {
      ctx.save(); ctx.translate(x * px, y * px); ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = col; ctx.strokeStyle = '#01090b'; ctx.lineWidth = 0.04 * px;
      roundRect(ctx, -0.8 * px, -0.5 * px, 1.6 * px, 1.0 * px, 0.1 * px); ctx.fill(); ctx.stroke();
      if (logo) ctx.drawImage(logo, 190, 150, 840, 730, -0.26 * px, -0.42 * px, 0.52 * px, 0.45 * px); else emoji(ctx, e, -0.13, 0.34, px);
      drawText(ctx, t, 0.27, 0.15, px, 1.5, 900, ink);
      ctx.restore();
    });
    // logo du jeu
    if (logo) {
      const L = 4.3;
      ctx.drawImage(logo, -L / 2 * px, -L / 2 * px, L * px, L * px);
    } else drawText(ctx, 'KAPITALIST', 0, 0.8, px, 6, 900, '#fcf2da');
    ctx.restore();

    for (let i = 0; i < N_SPACES; i++) drawTile(ctx, i, px);
    ctx.strokeStyle = '#01090b'; ctx.lineWidth = 0.04 * px; ctx.strokeRect(0, 0, size, size);
    ctx.strokeRect(CORNER * px, CORNER * px, (BOARD_L - 2 * CORNER) * px, (BOARD_L - 2 * CORNER) * px);
    return c;
  }
  function drawEdge(logo) {
    const W = 2048, Hh = 46, c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const x = c.getContext('2d');
    x.fillStyle = '#01090b'; x.fillRect(0, 0, W, Hh);
    x.fillStyle = '#00f177'; x.fillRect(0, Hh - 5, W, 3);
    x.font = 'italic 900 30px "Saira", system-ui, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
    for (let k = 0; k < 3; k++) {
      const cx = W / 6 + k * W / 3;
      if (logo) x.drawImage(logo, 190, 150, 840, 730, cx - 125, 4, 40, 35);
      x.fillStyle = '#fcf2da'; x.fillText('KAPITALIST', cx + 20, 22);
    }
    return c;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawTile(ctx, i, px) {
    const sp = SPACES[i];
    const [x, z] = tileXZ(i);
    ctx.save();
    ctx.translate((x + BOARD_L / 2) * px, (z + BOARD_L / 2) * px);
    if (isCorner(i)) {
      const w = CORNER;
      ctx.fillStyle = '#f3e7c8'; ctx.fillRect(-w / 2 * px, -w / 2 * px, w * px, w * px);
      ctx.strokeStyle = '#01090b'; ctx.lineWidth = 0.02 * px; ctx.strokeRect(-w / 2 * px, -w / 2 * px, w * px, w * px);
      if (sp.type === 'jail') {
        ctx.fillStyle = '#53a56c'; ctx.fillRect(-0.35 * px, -0.8 * px, 1.15 * px, 1.15 * px);
        ctx.strokeRect(-0.35 * px, -0.8 * px, 1.15 * px, 1.15 * px);
        ctx.save(); ctx.translate(0.22 * px, -0.22 * px); ctx.rotate(-Math.PI / 4);
        drawText(ctx, 'PRISON', 0.32, 0.17, px, 1.2, 900);
        ctx.restore();
        ctx.save(); ctx.translate(-0.58 * px, -0.2 * px); ctx.rotate(Math.PI / 2); drawText(ctx, 'SIMPLE', 0, 0.15, px, 1.2, 800); ctx.restore();
        drawText(ctx, 'VISITE', 0.58, 0.15, px, 1.2, 800);
      } else {
        const rot = { go: -Math.PI / 4, parking: 3 * Math.PI / 4, gotojail: -3 * Math.PI / 4 }[sp.type] || 0;
        ctx.rotate(rot);
        if (sp.type === 'go') {
          drawText(ctx, `Recevez ${GO_SALARY} € en passant`, -0.45, 0.13, px, 1.6, 600);
          drawText(ctx, 'DÉPART', 0.0, 0.36, px, 2, 900, '#00a85a');
          if (logoImg) ctx.drawImage(logoImg, 190, 150, 840, 730, -0.62 * px, 0.25 * px, 0.5 * px, 0.43 * px);
          emoji(ctx, '⬅️', 0.47, 0.34, px);
        } else if (sp.type === 'parking') {
          emoji(ctx, '🅿️', -0.3, 0.55, px); drawText(ctx, 'PARKING', 0.25, 0.24, px, 2, 900); drawText(ctx, 'gratuit', 0.5, 0.15, px, 2, 500);
        } else {
          emoji(ctx, '👮', -0.3, 0.55, px); drawText(ctx, 'ALLEZ EN', 0.22, 0.2, px, 2, 900); drawText(ctx, 'PRISON', 0.45, 0.2, px, 2, 900);
        }
      }
      ctx.restore();
      return;
    }
    ctx.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][sideIdx(i)]);
    const w = 1, d = CORNER;
    ctx.fillStyle = '#fcf2da'; ctx.fillRect(-w / 2 * px, -d / 2 * px, w * px, d * px);
    if (sp.type === 'prop') ctx.fillStyle = GROUPS[sp.group].color, ctx.fillRect(-w / 2 * px, -d / 2 * px, w * px, 0.38 * px);
    ctx.strokeStyle = '#01090b'; ctx.lineWidth = 0.02 * px; ctx.strokeRect(-w / 2 * px, -d / 2 * px, w * px, d * px);
    if (sp.type === 'prop') ctx.beginPath(), ctx.moveTo(-w / 2 * px, (-d / 2 + 0.38) * px), ctx.lineTo(w / 2 * px, (-d / 2 + 0.38) * px), ctx.stroke();
    const name = sp.name.toUpperCase();
    switch (sp.type) {
      case 'prop': drawText(ctx, name, -0.12, 0.13, px, 0.9); drawText(ctx, fmt(sp.price), 0.6, 0.13, px, 0.9, 500); break;
      case 'station': drawText(ctx, name, -0.5, 0.11, px, 0.92); emoji(ctx, '🚆', 0.12, 0.38, px); drawText(ctx, fmt(sp.price), 0.6, 0.13, px, 0.9, 500); break;
      case 'utility': drawText(ctx, name, -0.5, 0.12, px, 0.9); emoji(ctx, sp.icon, 0.1, 0.4, px); drawText(ctx, fmt(sp.price), 0.6, 0.13, px, 0.9, 500); break;
      case 'chance': drawText(ctx, name, -0.45, 0.14, px, 0.9, 900, '#00a85a'); emoji(ctx, '🍀', 0.25, 0.48, px); break;
      case 'chest': drawText(ctx, name, -0.45, 0.14, px, 0.9, 900, '#3d7a52'); emoji(ctx, '📦', 0.25, 0.48, px); break;
      case 'tax': drawText(ctx, name, -0.5, 0.13, px, 0.9); emoji(ctx, '💸', 0.1, 0.4, px); drawText(ctx, `Payez ${fmt(sp.amount)}`, 0.6, 0.12, px, 0.9, 500); break;
    }
    ctx.restore();
  }

  /* ------------------------------- pions ------------------------------- */
  function tokenOffset(pid, n = 0.24) { const a = pid * Math.PI / 3 + Math.PI / 6; return [Math.cos(a) * n, Math.sin(a) * n]; }
  function tokenSpot(pid, pos, jailed) {
    if (pos === JAIL_POS) {
      const [ox, oz] = tokenOffset(pid, jailed ? 0.22 : 0.2);
      // cellule = coin intérieur de la case prison ; visiteurs = bord extérieur
      return jailed ? new T.Vector3(-5.5 + ox, TOP, 5.5 + oz) : new T.Vector3(-6.38 + ox * 0.6, TOP, 6.38 + oz * 0.6);
    }
    const [x, z] = tileXZ(pos), [ox, oz] = tokenOffset(pid);
    return new T.Vector3(x + ox, TOP, z + oz);
  }
  function makeToken(p) {
    const pawnMat = { roughness: 0.35, metalness: 0.1 };
    const obj = grp(
      cyl(0.14, 0.155, 0.05, p.color, 0, 0, 0, q.seg, pawnMat),
      cyl(0.05, 0.11, 0.26, p.color, 0, 0.05, 0, q.seg, pawnMat),
      cyl(0.085, 0.085, 0.025, p.color, 0, 0.3, 0, q.seg, pawnMat),
      sphere(0.085, p.color, 0, 0.4, 0, pawnMat));
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
    x.lineWidth = 8; x.strokeStyle = p.color; x.stroke();
    x.font = '76px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(p.token, 64, 70);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; disposables.push(tex);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex })); sp.scale.set(0.34, 0.34, 1); sp.position.y = 0.72;
    obj.add(sp);
    const ringMat = new T.MeshBasicMaterial({ color: '#ffd500', transparent: true, opacity: 0.9, side: T.DoubleSide });
    disposables.push(ringMat);
    const ring = new T.Mesh(new T.RingGeometry(0.18, 0.24, 28), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; ring.visible = false;
    obj.add(ring);
    shadowify(obj);
    scene.add(obj);
    return { obj, ring };
  }

  /* --------------------------- éléments dynamiques --------------------------- */
  function tileFrame(i) {
    const [x, z] = tileXZ(i);
    const f = new T.Group(); f.position.set(x, TOP, z); f.rotation.y = ROT[sideIdx(i)];
    scene.add(f);
    return f;
  }
  function houseMesh(hotel) {
    if (hotel) return grp(box(0.36, 0.16, 0.18, '#d63b2f'), roof(0.2, 0.08, 0.38, '#9e261d', 0, 0.16, 0)).rotateY(Math.PI / 2);
    return grp(box(0.13, 0.1, 0.13, '#27ae60'), roof(0.15, 0.07, 0.14, '#1e8449', 0, 0.1, 0));
  }
  function popIn(obj, delay = 0) {
    if (!SET.anim) return;
    obj.scale.setScalar(0.001);
    setTimeout(() => tween(320, k => { const e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); obj.scale.setScalar(Math.max(0.001, e)); }), delay);
  }
  function syncTile(i) {
    const st = S.props[i];
    if (!st) return;
    const d = tileDyn[i] || (tileDyn[i] = { frame: tileFrame(i), owner: null, houses: [], mort: null, ownerId: -1 });
    const p = prev[i] || { owner: -1, houses: 0, mortgaged: false };
    // propriétaire : bande colorée sur le bord extérieur
    if (st.owner !== d.ownerId) {
      if (d.owner) { d.frame.remove(d.owner); d.owner = null; }
      if (st.owner >= 0) {
        d.owner = box(0.94, 0.035, 0.12, S.players[st.owner].color, 0, 0, CORNER / 2 - 0.08, { roughness: 0.4 });
        d.frame.add(d.owner); shadowify(d.owner);
        if (p.owner !== st.owner) popIn(d.owner);
      }
      d.ownerId = st.owner;
    }
    // maisons / hôtel sur la bande de couleur
    if (d.houses.length !== (st.houses === 5 ? 1 : st.houses) || d.hotel !== (st.houses === 5)) {
      d.houses.forEach(h => d.frame.remove(h)); d.houses = [];
      d.hotel = st.houses === 5;
      const zz = -(CORNER / 2 - 0.19);
      if (d.hotel) { const h = houseMesh(true); h.position.set(0, 0, zz); d.frame.add(h); d.houses.push(h); }
      else for (let k = 0; k < st.houses; k++) { const h = houseMesh(false); h.position.set(-0.33 + k * 0.22, 0, zz); d.frame.add(h); d.houses.push(h); }
      d.houses.forEach(shadowify);
      if (st.houses > p.houses || (st.houses === 5 && p.houses !== 5)) popIn(d.houses[d.houses.length - 1]);
    }
    // hypothèque
    if (st.mortgaged && !d.mort) {
      d.mort = flat(0.98, CORNER - 0.02, '#333', 0, 0.006, 0, { transparent: true, opacity: 0.45 });
      d.frame.add(d.mort);
    } else if (!st.mortgaged && d.mort) { d.frame.remove(d.mort); d.mort = null; }
  }

  function shadowify(o) {
    if (!q.shadows) return;
    o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  }

  /* ------------------------------- animation ------------------------------- */
  function tween(ms, fn) {
    return new Promise(res => {
      const t0 = performance.now();
      const tw = { step(now) { const k = Math.min(1, (now - t0) / ms); fn(k); if (k >= 1) { tweens.delete(tw); res(); } } };
      tweens.add(tw);
    });
  }
  const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  function hop(obj, from, to, ms, height) {
    return tween(ms, k => {
      const e = ease(k);
      obj.position.lerpVectors(from, to, e);
      obj.position.y = TOP + Math.sin(Math.PI * k) * height;
      obj.rotation.y = Math.sin(Math.PI * k) * 0.3;
    });
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now;
    let need = dirty;
    if (tweens.size) { tweens.forEach(t => t.step(now)); need = true; }
    if (q.live && SET.anim && animators.size) { animators.forEach(a => a(now)); need = true; }
    if (cinematic) { if (q.live && SET.anim) cineT += dt; cineShot(); need = need || q.live; }
    else {
      if (followStep(dt)) need = true;
      if (controls.update()) need = true;
    }
    if (need) { renderer.render(scene, camera); dirty = false; }
  }

  /* ------------------------------- caméra ------------------------------- */
  // Plan « cinéma » du menu : la caméra tourne lentement au ras des monuments,
  // le plateau est décalé vers la droite pour laisser la place au menu à gauche.
  function cineShot() {
    const a = 0.75 + cineT * 0.045;
    const R = 9.2 + Math.sin(cineT * 0.11) * 1.2, H = 3.1 + Math.sin(cineT * 0.17) * 0.5;
    camera.position.set(Math.cos(a) * R, H, Math.sin(a) * R);
    const dir = new T.Vector3(-camera.position.x, 0, -camera.position.z).normalize();
    const right = new T.Vector3(-dir.z, 0, dir.x);
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    const k = aspect > 1.15 ? 2.4 : 0;
    camera.lookAt(new T.Vector3(0, 0.4, 0).addScaledVector(right, -k));
  }

  // Suivi du pion : la cible de la caméra glisse vers le pion, la caméra garde son angle et son zoom
  function followStep(dt) {
    if (!SET.camFollow || followPid < 0 || !tokens[followPid] || !tokens[followPid].obj.visible) return false;
    const p = tokens[followPid].obj.position;
    if (!followWant.v) followWant.v = new T.Vector3();
    followWant.v.set(p.x * 0.62, 0, p.z * 0.62 + 0.3); // le pion, légèrement ramené vers le centre du plateau
    const k = SET.anim ? 1 - Math.exp(-dt * 4) : 1;
    const delta = followWant.v.sub(controls.target).multiplyScalar(k);
    if (delta.lengthSq() < 1e-7 && !zoomOnFollow) return false;
    controls.target.add(delta); camera.position.add(delta);
    if (zoomOnFollow) { // on se rapproche une fois, puis le joueur garde son zoom
      const off = camera.position.clone().sub(controls.target);
      const want = followDistance();
      const d = off.length() + (want - off.length()) * (SET.anim ? 1 - Math.exp(-dt * 3) : 1);
      camera.position.copy(controls.target).add(off.setLength(d));
      if (Math.abs(d - want) < 0.05) zoomOnFollow = false;
    }
    return true;
  }
  function followDistance() {
    const a = container.clientWidth / Math.max(1, container.clientHeight);
    return 11.5 * Math.max(1, 1.05 / a);
  }

  function defaultCam(top = false) {
    const a = container.clientWidth / Math.max(1, container.clientHeight);
    const f = Math.max(1, 1.05 / a);
    return top ? new T.Vector3(0, 23 * f, 0.01) : new T.Vector3(0, 15.5 * f, 14 * f);
  }
  function moveCamera(top) {
    const from = camera.position.clone(), to = defaultCam(top);
    const t0 = controls.target.clone(), tgt = new T.Vector3(0, 0, top ? 0 : 0.8);
    return tween(SET.anim ? 600 : 1, k => { camera.position.lerpVectors(from, to, ease(k)); controls.target.lerpVectors(t0, tgt, ease(k)); camera.lookAt(controls.target); });
  }

  /* ---------------------------- interaction ---------------------------- */
  function tileAt(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    const ndc = new T.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.caster.setFromCamera(ndc, camera);
    if (!ray.caster.ray.intersectPlane(ray.plane, ray.v)) return -1;
    const toCell = v => {
      if (v < -BOARD_L / 2 || v > BOARD_L / 2) return -1;
      if (v < -BOARD_L / 2 + CORNER) return 1;
      if (v > BOARD_L / 2 - CORNER) return GRID;
      return 2 + Math.floor(v + BOARD_L / 2 - CORNER);
    };
    const c = toCell(ray.v.x), rr = toCell(ray.v.z);
    if (c < 0 || rr < 0) return -1;
    for (let i = 0; i < N_SPACES; i++) { const [a, b] = gridPos(i); if (a === rr && b === c) return i; }
    return -1;
  }
  function onDown(ev) { downXY = [ev.clientX, ev.clientY]; }
  function onUp(ev) {
    if (!downXY) return;
    const moved = Math.hypot(ev.clientX - downXY[0], ev.clientY - downXY[1]);
    downXY = null;
    if (moved > 6) return;
    const i = tileAt(ev);
    if (i >= 0 && S) showDeed(i);
  }
  function onMove(ev) {
    if (ev.pointerType !== 'mouse' || ev.buttons) { tooltip.hidden = true; return; }
    const i = tileAt(ev);
    if (i < 0) { tooltip.hidden = true; hoverIdx = -1; renderer.domElement.style.cursor = ''; return; }
    if (i !== hoverIdx) {
      hoverIdx = i;
      const sp = SPACES[i], lm = LANDMARKS[i], st = S && S.props[i];
      const owner = st && st.owner >= 0 ? S.players[st.owner] : null;
      tooltip.innerHTML = `<b>${esc(sp.name)}</b>${sp.price ? ` · ${fmt(sp.price)}` : ''}${lm ? `<br>📍 ${esc(lm.name)}` : ''}${owner ? `<br><span style="color:${owner.color}">●</span> ${esc(owner.name)}` : ''}`;
    }
    const r = container.getBoundingClientRect();
    tooltip.style.left = `${ev.clientX - r.left + 14}px`;
    tooltip.style.top = `${ev.clientY - r.top + 14}px`;
    tooltip.hidden = false;
    renderer.domElement.style.cursor = 'pointer';
  }

  /* ---------------------------- construction ---------------------------- */
  function buildScene() {
    scene = new T.Scene();
    scene.background = new T.Color('#01090b');
    camera = new T.PerspectiveCamera(38, 1, 0.1, 200);

    scene.add(new T.HemisphereLight('#ffffff', '#4a5e50', q.standard ? 1.1 : 1.3));
    const sun = new T.DirectionalLight('#fff6e8', q.standard ? 2.0 : 1.2);
    sun.position.set(7, 15, 9);
    if (q.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
      Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    // table + plateau
    const table = flat(60, 60, '#03130d', 0, -0.16, 0); table.receiveShadow = q.shadows; scene.add(table);
    const base = box(BOARD_L + 0.3, 0.3, BOARD_L + 0.3, '#1d5c3a', 0, -0.15, 0); base.receiveShadow = true; base.castShadow = q.shadows; scene.add(base);
    // bandeau aux couleurs du logo sur les quatre bords du plateau
    const edgeTex = new T.CanvasTexture(drawEdge(logoImg)); edgeTex.colorSpace = T.SRGBColorSpace; disposables.push(edgeTex);
    const edgeMat = q.standard ? new T.MeshStandardMaterial({ map: edgeTex, roughness: 0.6 }) : new T.MeshLambertMaterial({ map: edgeTex });
    disposables.push(edgeMat);
    const capMat = M('#0b2a1b');
    base.material = [edgeMat, edgeMat, capMat, capMat, edgeMat, edgeMat];
    boardTexture = new T.CanvasTexture(drawBoardTexture(q.tex, logoImg));
    boardTexture.colorSpace = T.SRGBColorSpace;
    boardTexture.anisotropy = q.standard ? renderer.capabilities.getMaxAnisotropy() : 1;
    disposables.push(boardTexture);
    const topMat = q.standard ? new T.MeshStandardMaterial({ map: boardTexture, roughness: 0.9 }) : new T.MeshLambertMaterial({ map: boardTexture });
    disposables.push(topMat);
    const top = new T.Mesh(new T.PlaneGeometry(BOARD_L, BOARD_L), topMat);
    top.rotation.x = -Math.PI / 2; top.position.y = TOP + 0.001; top.receiveShadow = q.shadows;
    scene.add(top);

    // barreaux de la prison
    // cellule : x de -6,15 à -5,0 ; z de 5,0 à 6,15 (coin intérieur de la case)
    const bars = grp();
    for (let k = 0; k <= 8; k++) {
      bars.add(cyl(0.014, 0.014, 0.32, '#333', -6.15 + k * 1.15 / 8, TOP, 6.15, 5));
      if (k < 8) bars.add(cyl(0.014, 0.014, 0.32, '#333', -6.15, TOP, 5.0 + k * 1.15 / 8, 5));
    }
    bars.add(box(1.15, 0.025, 0.03, '#333', -5.575, TOP + 0.32, 6.15), box(0.03, 0.025, 1.15, '#333', -6.15, TOP + 0.32, 5.575));
    shadowify(bars); scene.add(bars);

    // monuments
    for (let i = 0; i < N_SPACES; i++) {
      let lm = LANDMARKS[i];
      if (!lm && q.deco && ['chance', 'chest', 'tax'].includes(SPACES[i].type) && ![2, 13, 21, 32].includes(i)) lm = { model: 'trees' };
      if (!lm || !MODELS[lm.model]) continue;
      const obj = MODELS[lm.model](lm.opts || {});
      const s = sideIdx(i), [x, z] = tileXZ(i);
      const dist = CORNER / 2 + 0.06 + 0.5; // de la case vers l'intérieur
      const shift = lm.shift || 0;
      obj.position.set(x + INWARD[s][0] * dist + DIR[s][0] * shift, TOP, z + INWARD[s][1] * dist + DIR[s][1] * shift);
      obj.rotation.y = ROT[s];
      obj.userData.idx = i;
      shadowify(obj);
      scene.add(obj);
    }

    ray.caster = new T.Raycaster();
    ray.plane = new T.Plane(new T.Vector3(0, 1, 0), -TOP);
    ray.v = new T.Vector3();
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    dirty = true;
  }

  return {
    is3D: true,
    async init(el, qualityName) {
      // police et logo doivent être chargés avant de dessiner le plateau
      try { await Promise.all([document.fonts.load('700 20px Saira'), document.fonts.load('italic 900 20px Saira')]); } catch (e) { /* police de secours */ }
      logoImg = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo.webp'; });
      T = window.THREE;
      q = QUALITY[qualityName];
      container = el;
      container.classList.add('board3d');
      renderer = new T.WebGLRenderer({ antialias: q.aa, powerPreference: q.standard ? 'high-performance' : 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
      renderer.shadowMap.enabled = q.shadows;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);
      tooltip = document.createElement('div'); tooltip.className = 'tooltip3d'; tooltip.hidden = true;
      container.appendChild(tooltip);
      buildScene();
      controls = new window.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = q.damping; controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 6; controls.maxDistance = 32;
      controls.maxPolarAngle = 1.3;
      controls.addEventListener('change', () => { dirty = true; });
      resize();
      camera.position.copy(defaultCam()); controls.target.set(0, 0, 0.8); controls.update();
      ro = new ResizeObserver(resize); ro.observe(container);
      const cv = renderer.domElement;
      cv.addEventListener('pointerdown', onDown);
      cv.addEventListener('pointerup', onUp);
      cv.addEventListener('pointermove', onMove);
      cv.addEventListener('pointerleave', () => { tooltip.hidden = true; });
      raf = requestAnimationFrame(loop);
    },
    sync() {
      if (!S || !scene) return;
      S.players.forEach(p => {
        if (!tokens[p.id]) tokens[p.id] = makeToken(p);
        const t = tokens[p.id];
        t.obj.visible = !p.bankrupt;
        shown[p.id] = p.pos;
        t.obj.position.copy(tokenSpot(p.id, p.pos, p.inJail));
        t.ring.visible = p.id === S.turn && S.phase !== 'gameover';
      });
      for (const i in S.props) syncTile(+i);
      prev = JSON.parse(JSON.stringify(S.props));
      dirty = true;
    },
    async walk(pid, path) {
      const t = tokens[pid]; if (!t) return;
      const ms = stepMs(path.length);
      for (const pos of path) {
        const from = t.obj.position.clone();
        const to = tokenSpot(pid, pos, false);
        await hop(t.obj, from, to, ms, 0.35);
        shown[pid] = pos;
      }
    },
    async jump(pid, to) {
      const t = tokens[pid]; if (!t) return;
      const from = t.obj.position.clone();
      await hop(t.obj, from, tokenSpot(pid, to, to === JAIL_POS), stepMs(1) * 4, 2.2);
      shown[pid] = to;
    },
    // le plateau ne se redessine plus quand le menu le recouvre (économise la batterie)
    setCinematic(on) {
      if (!controls || cinematic === !!on) return;
      cinematic = !!on;
      controls.enabled = !cinematic;
      if (!cinematic) { camera.position.copy(defaultCam()); controls.target.set(0, 0, 0.8); camera.lookAt(controls.target); controls.update(); zoomOnFollow = !!SET.camFollow; }
      dirty = true;
    },
    // le joueur dont c'est le tour (appelé à chaque changement de tour et pendant les déplacements)
    follow(pid) {
      if (pid !== followPid) { followPid = pid; if (SET.camFollow) zoomOnFollow = true; dirty = true; }
    },
    setFollow(on) {
      SET.camFollow = !!on;
      if (on) { zoomOnFollow = true; dirty = true; } else moveCamera(false);
    },
    resetView: () => { SET.camFollow = false; saveSettings(); updateFollowBtn(); return moveCamera(false); },
    topView: () => { SET.camFollow = false; saveSettings(); updateFollowBtn(); return moveCamera(true); },
    dispose() {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      tweens.clear(); animators.clear();
      if (scene) scene.traverse(o => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach(m => { if (m.map && m.map.isTexture) m.map.dispose(); }); });
      matCache.forEach(m => m.dispose()); matCache.clear();
      disposables.forEach(d => d.dispose()); disposables.length = 0;
      windowTex = null;
      if (controls) controls.dispose();
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); }
      if (tooltip) tooltip.remove();
      for (const k in tokens) delete tokens[k];
      for (const k in tileDyn) delete tileDyn[k];
      prev = {};
      if (container) container.classList.remove('board3d');
      renderer = scene = camera = controls = null;
    },
  };
})();
