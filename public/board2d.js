'use strict';
/* Plateau 2D (mode léger, pour les ordinateurs peu puissants). */
const Board2D = (() => {
  let el = null;
  const shown = {}; // position affichée de chaque pion

  function sideClass(i) {
    if (isCorner(i)) return 'corner';
    return ['bottom', 'left', 'top', 'right'][sideIdx(i)];
  }

  function tileBody(sp) {
    const name = `<div class="t-name">${esc(sp.name)}</div>`;
    switch (sp.type) {
      case 'prop': return `${name}<div class="t-price">${fmt(sp.price)}</div>`;
      case 'station': return `<div class="t-icon">🚆</div>${name}<div class="t-price">${fmt(sp.price)}</div>`;
      case 'utility': return `<div class="t-icon">${sp.icon}</div>${name}<div class="t-price">${fmt(sp.price)}</div>`;
      case 'chance': return `${name}<div class="t-icon">🍀</div>`;
      case 'chest': return `${name}<div class="t-icon">📦</div>`;
      case 'tax': return `${name}<div class="t-icon">💸</div><div class="t-price">Payez ${fmt(sp.amount)}</div>`;
      case 'go': return `<div class="t-sub">Recevez ${fmt(GO_SALARY)} en passant</div><div class="t-big">DÉPART</div><div class="t-icon">⬅️</div>`;
      case 'jail': return `<div class="t-icon">🔒</div><div class="t-big">PRISON</div><div class="t-sub">Simple visite</div>`;
      case 'parking': return `<div class="t-icon">🅿️</div><div class="t-big">PARKING</div><div class="t-sub">${S && S.rules && S.rules.freeParking ? `💰 ${fmt(S.pot || 0)}` : 'gratuit'}</div>`;
      case 'gotojail': return `<div class="t-icon">👮</div><div class="t-big">ALLEZ EN PRISON</div>`;
    }
    return name;
  }

  function draw() {
    if (!el) return;
    let h = '';
    SPACES.forEach((sp, i) => {
      const [r, c] = gridPos(i);
      const st = S && S.props[i];
      const owner = st && st.owner >= 0 ? S.players[st.owner] : null;
      let cls = `tile ${sideClass(i)} t-${sp.type}`;
      let style = `grid-row:${r};grid-column:${c};`;
      if (owner) { cls += ' owned'; style += `--owner:${owner.color};`; }
      if (st && st.mortgaged) cls += ' mortgaged';
      if (S && S.phase !== 'gameover' && shown[S.turn] === i) cls += ' here';
      let inner = '';
      if (sp.type === 'prop') {
        const hs = st ? st.houses : 0;
        inner += `<div class="bar" style="background:${GROUPS[sp.group].color}">${hs === 5 ? '<i class="hotel"></i>' : '<i class="house"></i>'.repeat(hs)}</div>`;
      }
      inner += `<div class="t-body">${tileBody(sp)}</div>`;
      if (S) {
        const toks = S.players.filter(p => !p.bankrupt && shown[p.id] === i);
        if (toks.length) inner += `<div class="tokens">${toks.map(p => `<span class="tok ${p.inJail ? 'jailed' : ''} ${p.id === S.turn ? 'cur' : ''}" style="--c:${p.color}" title="${esc(p.name)}">${p.token}</span>`).join('')}</div>`;
      }
      const lm = LANDMARKS[i];
      h += `<div class="${cls}" style="${style}" data-i="${i}" title="${esc(sp.name)}${lm ? ' — ' + esc(lm.name) : ''}">${inner}</div>`;
    });
    h += `<div id="center2d"><img class="logo2d" src="img/logo-t.webp" alt="Kapitalist"></div>`;
    el.innerHTML = h;
  }

  return {
    is3D: false,
    async init(container) { el = container; el.classList.add('board2d'); draw(); },
    sync() { if (S) S.players.forEach(p => { shown[p.id] = p.pos; }); draw(); },
    async walk(pid, path, onStep) {
      const ms = stepMs(path.length);
      for (let k = 0; k < path.length; k++) { shown[pid] = path[k]; draw(); if (onStep) onStep(k, path[k]); await sleep(ms); }
    },
    async jump(pid, to) { shown[pid] = to; draw(); await sleep(stepMs(1) * 2); },
    dispose() { if (el) { el.innerHTML = ''; el.classList.remove('board2d'); } el = null; },
  };
})();
