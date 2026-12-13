'use strict';
/* =====================================================================
   KAPITALIST — règles, enchères, ordinateurs, interface.
   Les villes et prix sont dans config.js, le plateau 3D dans board3d.js.
   ===================================================================== */

/* =============================== CARTES =============================== */
const CHANCE = [
  { t: 'Avancez jusqu\'à la case Départ.', f: p => moveTo(p, 0) },
  { t: 'Rendez-vous à Poinca.', idf: 'Rendez-vous à Paris.', f: p => moveTo(p, 43) },
  { t: 'Balade en forêt de Montmorency : avancez jusqu\'à La Collégiale. Si vous passez par la case Départ, recevez 200 €.', idf: 'Balade au bois de Boulogne : avancez jusqu\'à Neuilly-sur-Seine. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 42) },
  { t: 'Rendez-vous à Cergy. Si vous passez par la case Départ, recevez 200 €.', idf: 'Dégustation de brie : rendez-vous à Meaux. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 23) },
  { t: 'Cueillette de poires : rendez-vous à Groslay. Si vous passez par la case Départ, recevez 200 €.', idf: 'Shopping au centre commercial : rendez-vous à Créteil. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 14) },
  { t: 'Prenez le RER : avancez jusqu\'à la gare la plus proche. Si elle appartient à un joueur, payez-lui le double du loyer.',
    f: p => moveTo(p, STATIONS.find(x => x > p.pos) ?? STATIONS[0], { doubleRent: true }) },
  { t: 'Bouchon sur l\'A15 ! Reculez de 3 cases.', idf: 'Bouchon sur le périphérique ! Reculez de 3 cases.', f: p => moveBack(p, 3) },
  { t: 'Contrôle sans ticket dans le RER : allez directement en prison.', idf: 'Contrôle sans ticket dans le métro : allez directement en prison.', f: p => goJail(p) },
  { t: 'Libéré de prison ! Cette carte peut être conservée.', keep: true, f: () => {} },
  { t: 'Amende pour stationnement gênant à Enghien : payez 20 €.', idf: 'Amende pour stationnement gênant à Vincennes : payez 20 €.', f: p => charge(p, 20, POT) },
  { t: 'Excès de vitesse sur la N184 : payez 15 €.', idf: 'Excès de vitesse sur l\'A86 : payez 15 €.', f: p => charge(p, 15, POT) },
  { t: 'Vous gagnez le tournoi de pétanque de Taverny : recevez 100 €.', idf: 'Vous terminez le marathon de Paris : recevez 100 €.', f: p => gain(p, 100) },
  { t: 'Votre placement rapporte : recevez 50 €.', f: p => gain(p, 50) },
  { t: 'Ravalement de façade obligatoire : payez 25 € par maison et 100 € par hôtel.', f: p => repairs(p, 25, 100) },
  { t: 'Vous organisez la fête des voisins : payez 50 € à chaque joueur.', f: p => alive().filter(o => o !== p).forEach(o => charge(p, 50, o.id)) },
  // carte très rare : quand elle sort du paquet, elle n'est jouée qu'une fois sur 6 (sinon elle repart sous le paquet)
  { t: '🌪️ TEMPÊTE ! Une tempête ravage le Val-d\'Oise : toutes vos maisons et tous vos hôtels sont détruits. Vos villes redeviennent des terrains nus.',
    idf: '🌪️ TEMPÊTE ! Une tempête ravage l\'Île-de-France : toutes vos maisons et tous vos hôtels sont détruits. Vos villes redeviennent des terrains nus.',
    rare: 1 / 6, f: p => storm(p) },
];

const CHEST = [
  { t: 'Erreur de la banque en votre faveur : recevez 200 €.', f: p => gain(p, 200) },
  { t: 'Consultation chez le médecin : payez 50 €.', f: p => charge(p, 50) },
  { t: 'Vous vendez vos légumes au marché de Pontoise : recevez 50 €.', idf: 'Vous vendez vos légumes au marché de Rungis : recevez 50 €.', f: p => gain(p, 50) },
  { t: 'Libéré de prison ! Cette carte peut être conservée.', keep: true, f: () => {} },
  { t: 'Allez en prison. Ne passez pas par la case Départ.', f: p => goJail(p) },
  { t: 'C\'est votre anniversaire : chaque joueur vous offre 10 €.', f: p => alive().filter(o => o !== p).forEach(o => charge(o, 10, p.id)) },
  { t: 'Remboursement des impôts : recevez 20 €.', f: p => gain(p, 20) },
  { t: 'Votre assurance vie arrive à échéance : recevez 100 €.', f: p => gain(p, 100) },
  { t: 'Frais de scolarité : payez 50 €.', f: p => charge(p, 50) },
  { t: 'Vous héritez de 100 €.', f: p => gain(p, 100) },
  { t: '2e prix au concours de cuisine de Sannois : recevez 10 €.', idf: '2e prix au concours de cuisine de Melun : recevez 10 €.', f: p => gain(p, 10) },
  { t: 'Travaux de voirie : payez 40 € par maison et 115 € par hôtel.', f: p => repairs(p, 40, 115) },
  { t: 'Retournez à la case Départ et recevez 200 €.', f: p => moveTo(p, 0) },
  { t: 'Cotisation au club de foot d\'Argenteuil : payez 100 €.', idf: 'Cotisation au club de foot de Créteil : payez 100 €.', f: p => charge(p, 100) },
  { t: 'Vous vendez vos bibelots à la brocante de L\'Isle-Adam : recevez 25 €.', idf: 'Vous vendez vos bibelots aux puces de Saint-Ouen : recevez 25 €.', f: p => gain(p, 25) },
  { t: 'Vous gagnez au casino d\'Enghien : recevez 150 €.', idf: 'Vous gagnez au casino de Forges-les-Bains : recevez 150 €.', f: p => gain(p, 150) },
];

const TOKENS = ['🚗', '🐕', '🎩', '🚲', '🥐', '⚽', '🛴', '🐈', '🚀', '🦊'];
const PCOLORS = ['#e63946', '#1d70b8', '#2a9d8f', '#f39c12', '#8e44ad', '#34495e'];
const SAVE_KEY = 'kapitalist-partie';
const SETTINGS_KEY = 'grand-jeu-95-parametres';
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';

/* ============================== PARAMÈTRES ============================== */
function autoQuality() {
  try {
    const c = document.createElement('canvas');
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) return '2d';
  } catch (e) { return '2d'; }
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mobile || (navigator.hardwareConcurrency || 4) <= 4) return 'moyenne';
  return 'haute';
}
function loadSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; } }
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SET)); } catch (e) { /* ignoré */ } }
const SET = Object.assign({ quality: null, anim: true, animSpeed: 'normale', botSpeed: 'normale', music: 40, sfx: 60, muted: false, camFollow: true, freeParking: true }, loadSettings());
if (!QUALITY[SET.quality]) SET.quality = autoQuality();
if (new URLSearchParams(location.search).has('rapide')) { SET.botSpeed = 'rapide'; SET.animSpeed = 'rapide'; }

const botDelay = () => ({ lente: 1300, normale: 700, rapide: 60 }[SET.botSpeed] || 700);
const stepMs = len => Math.min(SET.animSpeed === 'rapide' ? 100 : 210, 3200 / Math.max(1, len));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ================================ OUTILS ================================ */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => `${Math.round(n).toLocaleString('fr-FR')} €`;
const rnd6 = () => 1 + Math.floor(Math.random() * 6);
const isOwnable = sp => sp.type === 'prop' || sp.type === 'station' || sp.type === 'utility';
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let S = null; // état de la partie
const cur = () => S.players[S.turn];
const alive = () => S.players.filter(p => !p.bankrupt);
const ownedBy = pid => Object.keys(S.props).map(Number).filter(i => S.props[i].owner === pid);
const countOwned = (pid, list) => list.filter(i => S.props[i].owner === pid).length;
const ownsGroup = (pid, g) => GROUP_MEMBERS[g].every(i => S.props[i].owner === pid);
const houseCost = i => GROUPS[SPACES[i].group].house;
const unmortgageCost = i => Math.ceil(SPACES[i].price / 2 * 1.1);
const colorOf = i => SPACES[i].type === 'prop' ? GROUPS[SPACES[i].group].color : (SPACES[i].type === 'station' ? '#222' : '#777');

function log(msg) { S.log.unshift(msg); if (S.log.length > 250) S.log.length = 250; }

/* File d'animations : la logique du jeu ajoute des effets, l'affichage les joue ensuite. */
const FX = [];
const fx = e => FX.push(e);

/* ============================ RÈGLES DU JEU ============================ */
function newGame(cfg, rules = {}) {
  S = {
    v: 2,
    board: useBoard(rules.board || '95'),
    rules: { freeParking: !!rules.freeParking }, pot: 0,
    players: cfg.map((c, k) => ({
      id: k, name: c.name, token: c.token, color: PCOLORS[k], bot: c.bot, accountId: c.accountId || null, photo: c.photo || null,
      money: START_MONEY, pos: 0, inJail: false, jailTurns: 0, jailCards: [], bankrupt: false, debtTo: -1,
    })),
    props: {}, turn: 0, phase: 'roll', dice: [0, 0], lastTotal: 0,
    doubles: 0, again: false, log: [], card: null, winner: null, auction: null,
    decks: { chance: shuffle(CHANCE.map((_, i) => i)), chest: shuffle(CHEST.map((_, i) => i)) },
  };
  SPACES.forEach((sp, i) => { if (isOwnable(sp)) S.props[i] = { owner: -1, houses: 0, mortgaged: false }; });
  log(`Nouvelle partie : ${S.players.map(p => `${p.token} ${p.name}`).join(', ')}.`);
  log(`— Au tour de ${cur().token} ${cur().name}`);
  FX.length = 0;
  closeModal();
  Menu.hide();
  resetRenderer().then(render);
}

function rentFor(i, opts = {}) {
  const sp = SPACES[i], st = S.props[i];
  if (sp.type === 'prop') {
    if (st.houses > 0) return sp.rent[st.houses];
    return ownsGroup(st.owner, sp.group) ? sp.rent[0] * 2 : sp.rent[0];
  }
  if (sp.type === 'station') {
    const r = 25 * 2 ** (countOwned(st.owner, STATIONS) - 1);
    return opts.doubleRent ? r * 2 : r;
  }
  if (sp.type === 'utility') return (countOwned(st.owner, UTILITIES) === 2 ? 10 : 4) * S.lastTotal;
  return 0;
}

let moneyReason = '';
// Mouvement d'argent visible : animation « +200 € » avec la raison
function moneyFx(pid, amount, reason, same) { if (amount) fx({ t: 'money', pid, amount, reason: reason || moneyReason || '', same: !!same }); }
function gain(p, amt, reason) { p.money += amt; moneyFx(p.id, amt, reason); }

// Option « Parc gratuit » : les taxes et les amendes vont dans une cagnotte,
// remportée en entier par le joueur qui s'arrête sur la case Parking gratuit.
const POT = -2; // destinataire « cagnotte » (sinon la banque si l'option est désactivée)
const fpOn = () => !!(S && S.rules && S.rules.freeParking);
function toBank(pid, amt, reason) {
  if (amt <= 0) return;
  if (fpOn()) { S.pot = (S.pot || 0) + amt; fx({ t: 'money', pid, amount: -amt, reason: `${reason ? reason + ' ' : ''}→ Parc gratuit`, pot: amt }); }
  else moneyFx(pid, -amt, reason);
}

// Fait payer un joueur (à la banque si toId = -1, taxe/amende si toId = POT). L'argent peut devenir négatif :
// le joueur doit alors vendre / hypothéquer, ou faire faillite.
function charge(p, amt, toId = -1, reason = '', reasonTo = '') {
  if (amt <= 0) return;
  p.money -= amt;
  if (toId === POT) toBank(p.id, amt, reason);
  else moneyFx(p.id, -amt, reason);
  if (toId >= 0) { S.players[toId].money += amt; moneyFx(toId, amt, reasonTo || reason, true); } // même instant que le paiement
  if (p.money < 0) {
    p.debtTo = Math.max(-1, toId);
    if (p !== cur()) { // un joueur qui paye hors de son tour règle sa dette tout de suite
      autoRaise(p);
      if (p.money < 0) bankrupt(p);
    }
  }
}

function repairs(p, perHouse, perHotel) {
  let total = 0;
  ownedBy(p.id).forEach(i => { const h = S.props[i].houses; total += h === 5 ? perHotel : h * perHouse; });
  if (total) { log(`${p.name} paye ${fmt(total)} de travaux.`); charge(p, total, -1, 'Travaux'); }
  else log(`${p.name} n'a aucun bâtiment : rien à payer.`);
}

function goJail(p) {
  p.pos = JAIL_POS; p.inJail = true; p.jailTurns = 0; S.again = false;
  fx({ t: 'jump', pid: p.id, to: JAIL_POS });
  log(`🚔 ${p.name} va en prison !`);
}

function passGo(p, walk) {
  p.money += GO_SALARY;
  // affiché pile quand le pion arrive sur la case Départ pendant son déplacement
  const step = walk ? walk.path.indexOf(0) : -1;
  if (step >= 0) walk.money.push({ step, pid: p.id, amount: GO_SALARY, reason: 'Passage par Départ' });
  else moneyFx(p.id, GO_SALARY, 'Passage par Départ');
  log(`${p.name} passe par Départ et reçoit ${fmt(GO_SALARY)}.`);
}

function walkPath(from, steps, dir = 1) {
  const path = [];
  for (let k = 1; k <= steps; k++) path.push((from + dir * k + N_SPACES * 4) % N_SPACES);
  return path;
}

function moveBy(p, n) {
  const np = (p.pos + n) % N_SPACES;
  const walk = { t: 'walk', pid: p.id, path: walkPath(p.pos, n), money: [] };
  fx(walk);
  if (np < p.pos) passGo(p, walk);
  p.pos = np;
  land(p);
}

function moveTo(p, target, opts = {}) {
  const steps = (target - p.pos + N_SPACES) % N_SPACES || N_SPACES;
  const walk = { t: 'walk', pid: p.id, path: walkPath(p.pos, steps), money: [] };
  fx(walk);
  if (target < p.pos || target === 0) passGo(p, walk);
  p.pos = target;
  land(p, opts);
}

function moveBack(p, n) {
  fx({ t: 'walk', pid: p.id, path: walkPath(p.pos, n, -1) });
  p.pos = (p.pos - n + N_SPACES) % N_SPACES;
  land(p);
}

function land(p, opts = {}) {
  const i = p.pos, sp = SPACES[i];
  switch (sp.type) {
    case 'prop': case 'station': case 'utility': {
      const st = S.props[i];
      if (st.owner === -1) { S.phase = 'buy'; return; }
      if (st.owner === p.id) { log(`${p.name} est chez soi à ${sp.name}.`); return; }
      const owner = S.players[st.owner];
      if (st.mortgaged) { log(`${sp.name} est hypothéquée : pas de loyer.`); return; }
      const r = rentFor(i, opts);
      log(`${p.name} paye ${fmt(r)} de loyer à ${owner.name} (${sp.name}).`);
      charge(p, r, owner.id, `Loyer · ${sp.name}`, `Loyer de ${p.name} · ${sp.name}`);
      return;
    }
    case 'tax':
      log(`${p.name} paye ${fmt(sp.amount)} (${sp.name}).`);
      charge(p, sp.amount, POT, sp.name);
      return;
    case 'chance': drawCard('chance', p); return;
    case 'chest': drawCard('chest', p); return;
    case 'gotojail': goJail(p); return;
    case 'parking':
      if (fpOn() && S.pot > 0) {
        const pot = S.pot;
        S.pot = 0; p.money += pot;
        fx({ t: 'money', pid: p.id, amount: pot, reason: '🅿️ Cagnotte du Parc gratuit', potTake: true });
        fx({ t: 'sound', name: 'win' });
        log(`🅿️ ${p.name} s'arrête au Parc gratuit et remporte la cagnotte : ${fmt(pot)} !`);
      }
      return;
    default: return;
  }
}

// Tempête : tous les bâtiments du joueur sont détruits, sans remboursement
function storm(p) {
  let houses = 0, hotels = 0;
  ownedBy(p.id).forEach(i => {
    const st = S.props[i];
    if (st.houses === 5) hotels++; else houses += st.houses;
    st.houses = 0;
  });
  fx({ t: 'storm', pid: p.id });
  log(houses + hotels
    ? `🌪️ La tempête détruit ${houses ? `${houses} maison(s)` : ''}${houses && hotels ? ' et ' : ''}${hotels ? `${hotels} hôtel(s)` : ''} de ${p.name} !`
    : `🌪️ La tempête passe… mais ${p.name} n'avait aucune construction. Ouf !`);
}

function drawCard(type, p) {
  const deck = S.decks[type];
  const cards = type === 'chance' ? CHANCE : CHEST;
  // parties sauvegardées avant l'ajout d'une carte : on la glisse dans le paquet
  cards.forEach((_, i) => {
    if (!deck.includes(i) && !S.players.some(o => o.jailCards.some(c => c.type === type && c.idx === i))) deck.splice(Math.floor(Math.random() * (deck.length + 1)), 0, i);
  });
  let idx = deck.shift();
  // carte rare : le plus souvent, elle retourne sous le paquet et on pioche la suivante
  while (cards[idx].rare && Math.random() > cards[idx].rare) { deck.push(idx); idx = deck.shift(); }
  const card = cards[idx];
  if (card.keep) p.jailCards.push({ type, idx }); else deck.push(idx);
  const text = card[BOARD_ID] || card.t; // texte adapté au plateau
  S.card = { type, text };
  fx({ t: 'card', type, text, pid: p.id });
  log(`${type === 'chance' ? '🍀 Coup de bol' : '📦 Caisse des dépôts'} — ${p.name} : « ${text} »`);
  moneyReason = type === 'chance' ? 'Coup de bol' : 'Caisse des dépôts';
  card.f(p);
  moneyReason = '';
}

function roll() {
  if (S.phase !== 'roll') return;
  const p = cur();
  if (p.money < 0) return;
  const d1 = rnd6(), d2 = rnd6(), tot = d1 + d2, dbl = d1 === d2;
  S.dice = [d1, d2]; S.lastTotal = tot; S.card = null; S.phase = 'moving';
  fx({ t: 'dice', d: [d1, d2] });
  log(`🎲 ${p.name} fait ${d1} + ${d2} = ${tot}${dbl ? ' (double !)' : ''}`);

  if (p.inJail) {
    S.again = false;
    if (dbl) {
      p.inJail = false; p.jailTurns = 0;
      log(`${p.name} sort de prison grâce au double.`);
      moveBy(p, tot);
    } else if (++p.jailTurns >= 3) {
      log(`3e échec : ${p.name} paye ${fmt(JAIL_FINE)} et sort de prison.`);
      charge(p, JAIL_FINE, POT, 'Sortie de prison');
      p.inJail = false; p.jailTurns = 0;
      moveBy(p, tot);
    } else {
      log(`${p.name} reste en prison (essai ${p.jailTurns}/3).`);
    }
    return finish();
  }

  if (dbl) {
    S.doubles++;
    if (S.doubles === 3) { log('Trois doubles d\'affilée !'); goJail(p); return finish(); }
    S.again = true;
  } else S.again = false;
  moveBy(p, tot);
  finish();
}

function finish() {
  if (S.phase === 'gameover') return render();
  if (cur().bankrupt && S.phase !== 'auction') return nextTurn();
  if (S.phase !== 'buy' && S.phase !== 'auction') {
    const p = cur();
    S.phase = S.again && !p.inJail ? 'roll' : 'end';
  }
  render();
}

function buy() {
  if (S.phase !== 'buy') return;
  const p = cur(), i = p.pos, sp = SPACES[i];
  if (p.money < sp.price) return;
  p.money -= sp.price;
  moneyFx(p.id, -sp.price, `Achat · ${sp.name}`);
  S.props[i].owner = p.id;
  log(`🏷️ ${p.name} achète ${sp.name} pour ${fmt(sp.price)}.`);
  fx({ t: 'sound', name: 'buy' });
  S.phase = 'moving';
  finish();
}

function pass() {
  if (S.phase !== 'buy') return;
  log(`${cur().name} n'achète pas ${SPACES[cur().pos].name} : place aux enchères !`);
  startAuction(cur().pos);
}

/* ------------------------------- Enchères ------------------------------- */
function startAuction(i) {
  const n = S.players.length;
  const order = [];
  for (let k = 1; k <= n; k++) { const p = S.players[(S.turn + k) % n]; if (!p.bankrupt) order.push(p.id); }
  S.auction = { i, bid: 0, leader: -1, active: order, idx: 0 };
  S.phase = 'auction';
  log(`🔨 Enchères pour ${SPACES[i].name} (prix affiché ${fmt(SPACES[i].price)}).`);
  render();
}
const auctionBidder = () => S.players[S.auction.active[S.auction.idx]];
const minBid = () => S.auction.bid + (S.auction.bid ? 10 : 10);

function auctionBid(amount) {
  const A = S.auction; if (!A) return;
  const p = auctionBidder();
  amount = Math.floor(amount);
  if (amount < minBid() || amount > p.money) return;
  A.bid = amount; A.leader = p.id;
  log(`🔨 ${p.name} enchérit ${fmt(amount)}.`);
  A.idx++;
  advanceAuction();
}

function auctionFold() {
  const A = S.auction; if (!A) return;
  const p = auctionBidder();
  log(`${p.name} se retire des enchères.`);
  A.active.splice(A.idx, 1);
  advanceAuction();
}

function advanceAuction() {
  const A = S.auction;
  const others = A.active.filter(id => id !== A.leader);
  if (!A.active.length || (A.leader >= 0 && !others.length)) return endAuction();
  A.idx %= A.active.length;
  if (A.active[A.idx] === A.leader) A.idx = (A.idx + 1) % A.active.length;
  render();
}

function endAuction() {
  const A = S.auction, sp = SPACES[A.i];
  if (A.leader >= 0) {
    const w = S.players[A.leader];
    w.money -= A.bid;
    moneyFx(w.id, -A.bid, `Enchère gagnée · ${sp.name}`);
    S.props[A.i].owner = w.id;
    log(`🏷️ ${w.name} remporte ${sp.name} aux enchères pour ${fmt(A.bid)} !`);
    fx({ t: 'sound', name: 'buy' });
  } else log(`Personne n'a enchéri : ${sp.name} reste à vendre.`);
  S.auction = null;
  // vente des biens d'un joueur en faillite : propriété suivante
  if (S.auctionQueue && S.auctionQueue.length) { startAuction(S.auctionQueue.shift()); return; }
  S.auctionFrom = null;
  const after = S.auctionAfter; S.auctionAfter = null;
  if (after && after !== 'auction') { // on reprend le tour là où il en était
    S.phase = after;
    if (cur().bankrupt) return nextTurn();
    return render();
  }
  S.phase = 'moving';
  finish();
}

function endTurn() {
  if (S.phase !== 'end' || cur().money < 0) return;
  nextTurn();
}

function nextTurn() {
  if (S.phase === 'gameover') return render();
  S.doubles = 0; S.again = false;
  do { S.turn = (S.turn + 1) % S.players.length; } while (cur().bankrupt);
  S.phase = 'roll';
  log(`— Au tour de ${cur().token} ${cur().name}`);
  render();
}

function payJail() {
  const p = cur();
  if (S.phase !== 'roll' || !p.inJail || p.money < JAIL_FINE) return;
  p.money -= JAIL_FINE; p.inJail = false; p.jailTurns = 0;
  toBank(p.id, JAIL_FINE, 'Sortie de prison');
  log(`${p.name} paye ${fmt(JAIL_FINE)} pour sortir de prison.`);
  render();
}

function useJailCard() {
  const p = cur();
  if (S.phase !== 'roll' || !p.inJail || !p.jailCards.length) return;
  const c = p.jailCards.pop();
  S.decks[c.type].push(c.idx);
  p.inJail = false; p.jailTurns = 0;
  log(`${p.name} utilise sa carte « Libéré de prison ».`);
  render();
}

/* --- Constructions et hypothèques --- */
function canBuild(pid, i) {
  const sp = SPACES[i], st = S.props[i];
  if (sp.type !== 'prop' || st.owner !== pid || st.houses >= 5) return false;
  const g = GROUP_MEMBERS[sp.group];
  if (!ownsGroup(pid, sp.group) || g.some(j => S.props[j].mortgaged)) return false;
  if (st.houses > Math.min(...g.map(j => S.props[j].houses))) return false; // construction équilibrée
  return S.players[pid].money >= houseCost(i);
}
function canSell(pid, i) {
  const sp = SPACES[i], st = S.props[i];
  if (sp.type !== 'prop' || st.owner !== pid || st.houses === 0) return false;
  return st.houses >= Math.max(...GROUP_MEMBERS[sp.group].map(j => S.props[j].houses));
}
function canMortgage(pid, i) {
  const sp = SPACES[i], st = S.props[i];
  if (st.owner !== pid || st.mortgaged) return false;
  return sp.type !== 'prop' || GROUP_MEMBERS[sp.group].every(j => S.props[j].houses === 0);
}
function canUnmortgage(pid, i) {
  const st = S.props[i];
  return st.owner === pid && st.mortgaged && S.players[pid].money >= unmortgageCost(i);
}

function build(pid, i) {
  if (!canBuild(pid, i)) return;
  const p = S.players[pid], st = S.props[i];
  p.money -= houseCost(i); st.houses++;
  moneyFx(pid, -houseCost(i), `${st.houses === 5 ? 'Hôtel' : 'Maison'} · ${SPACES[i].name}`);
  log(`🏠 ${p.name} construit ${st.houses === 5 ? 'un hôtel' : 'une maison'} à ${SPACES[i].name}.`);
}
function sellHouse(pid, i) {
  if (!canSell(pid, i)) return;
  const p = S.players[pid], st = S.props[i];
  st.houses--; p.money += houseCost(i) / 2;
  moneyFx(pid, houseCost(i) / 2, `Vente d'un bâtiment · ${SPACES[i].name}`);
  log(`${p.name} revend un bâtiment à ${SPACES[i].name} (+${fmt(houseCost(i) / 2)}).`);
}
function mortgage(pid, i) {
  if (!canMortgage(pid, i)) return;
  const p = S.players[pid];
  S.props[i].mortgaged = true; p.money += SPACES[i].price / 2;
  moneyFx(pid, SPACES[i].price / 2, `Hypothèque · ${SPACES[i].name}`);
  log(`${p.name} hypothèque ${SPACES[i].name} (+${fmt(SPACES[i].price / 2)}).`);
}
function unmortgage(pid, i) {
  if (!canUnmortgage(pid, i)) return;
  const p = S.players[pid];
  S.props[i].mortgaged = false; p.money -= unmortgageCost(i);
  moneyFx(pid, -unmortgageCost(i), `Fin d'hypothèque · ${SPACES[i].name}`);
  log(`${p.name} lève l'hypothèque de ${SPACES[i].name} (−${fmt(unmortgageCost(i))}).`);
}

/* --- Faillite --- */
function bankrupt(p) {
  if (p.bankrupt) return;
  // créancier : seulement si le joueur est endetté envers un autre joueur
  const cred = p.money < 0 && p.debtTo >= 0 && !S.players[p.debtTo].bankrupt ? S.players[p.debtTo] : null;
  for (const i of ownedBy(p.id)) { // les bâtiments sont revendus à la banque
    const st = S.props[i];
    if (st.houses) { p.money += st.houses * houseCost(i) / 2; st.houses = 0; }
  }
  // il quitte les enchères en cours
  const A = S.auction;
  if (A) {
    const k = A.active.indexOf(p.id);
    if (k >= 0) { A.active.splice(k, 1); if (k < A.idx) A.idx--; }
    if (A.leader === p.id) { A.leader = -1; A.bid = 0; }
  }
  const sale = cred ? [] : ownedBy(p.id);
  for (const i of ownedBy(p.id)) {
    if (cred) S.props[i].owner = cred.id;
    else Object.assign(S.props[i], { owner: -1, mortgaged: false });
  }
  for (const c of p.jailCards) { if (cred) cred.jailCards.push(c); else S.decks[c.type].push(c.idx); }
  if (cred) cred.money += p.money; // le créancier récupère ce qui reste (ou perd la part impayée)
  p.jailCards = []; p.money = 0; p.inJail = false; p.bankrupt = true;
  log(`💥 ${p.name} fait faillite${cred ? ` : ses biens vont à ${cred.name}` : ''}.`);
  const left = alive();
  if (left.length === 1) {
    S.winner = left[0].id; S.phase = 'gameover'; S.auction = null;
    recordStats();
    log(`🏆 ${left[0].name} remporte la partie !`);
    return;
  }
  if (A && S.auction === A) { // l'enchère en cours continue sans lui
    if (!A.active.length || (A.leader >= 0 && A.active.every(id => id === A.leader))) endAuction();
    else { A.idx = ((A.idx % A.active.length) + A.active.length) % A.active.length; if (A.active[A.idx] === A.leader) A.idx = (A.idx + 1) % A.active.length; }
  }
  // faillite face à la banque (ou volontaire) : ses propriétés sont mises aux enchères pour tout le monde
  if (sale.length) {
    log(`🔨 Les ${sale.length} propriété${sale.length > 1 ? 's' : ''} de ${p.name} sont mises aux enchères pour tous les joueurs.`);
    S.auctionQueue = (S.auctionQueue || []).concat(sale);
    S.auctionFrom = p.name;
    if (!S.auction) { S.auctionAfter = S.phase; startAuction(S.auctionQueue.shift()); }
  }
}

// Faillite déclarée par un joueur, à n'importe quel moment
function declareBankrupt(p) {
  if (!S || !p || p.bankrupt || S.phase === 'gameover') return;
  log(`🏳️ ${p.name} déclare faillite.`);
  bankrupt(p);
  if (S.phase === 'gameover' || S.phase === 'auction') return render();
  if (cur().bankrupt) return nextTurn();
  render();
}
// Fenêtre « Êtes-vous sûr ? »
function askBankrupt(pid) {
  const p = S && S.players[+pid];
  if (!p || !localHuman(p) || S.phase === 'gameover') return;
  const cred = p.money < 0 && p.debtTo >= 0 && !S.players[p.debtTo].bankrupt ? S.players[p.debtTo] : null;
  const n = ownedBy(p.id).length, left = alive().filter(o => o !== p);
  const what = !n ? 'Vous n\'avez aucune propriété.'
    : cred ? `Vos ${n} propriété${n > 1 ? 's' : ''} et votre argent iront à <b>${cred.token} ${esc(cred.name)}</b>, à qui vous devez de l'argent.`
    : `Vos ${n} propriété${n > 1 ? 's' : ''} seront <b>mises aux enchères pour tous les joueurs</b> (les maisons et hôtels sont revendus à la banque).`;
  openModal(`<h2>💥 Déclarer faillite ?</h2>
    <p><b>${esc(p.name)}</b>, êtes-vous sûr(e) ? Vous serez éliminé(e) de la partie et ne pourrez plus revenir.</p>
    <p>${what}</p>
    ${left.length === 1 ? `<p>🏆 <b>${esc(left[0].name)}</b> gagnera la partie.</p>` : ''}
    <div class="row end"><button class="btn alt" data-act="close">Non, je continue</button><button class="btn danger" data-act="quit-yes" data-arg="${p.id}">Oui, je fais faillite</button></div>`);
}
function confirmBankrupt(pid) {
  closeModal();
  const p = S && S.players[+pid];
  if (!p || !localHuman(p)) return;
  if (Net.active) return Net.act('bankrupt');
  const go = () => { if (busy) return setTimeout(go, 200); declareBankrupt(p); };
  go();
}


// Fin de partie : statistiques des joueurs qui ont un compte
function recordStats() {
  if (S.recorded) return;
  S.recorded = true;
  if (Net.active) { const w = S.players[S.winner]; Net.endGame(w && w.accountId, w ? w.money : 0); return; }
  const res = S.players.filter(p => p.accountId).map(p => ({ accountId: p.accountId, won: p.id === S.winner, money: p.id === S.winner ? p.money : 0 }));
  if (res.length) Accounts.recordGame(res).catch(e => console.warn('Statistiques non enregistrées :', e));
}

/* ============================== ÉCHANGES ============================== */
let trade = null;
const tradables = pid => ownedBy(pid).filter(i => SPACES[i].type !== 'prop' || GROUP_MEMBERS[SPACES[i].group].every(j => S.props[j].houses === 0));

// Étape 1 : choisir le joueur avec qui échanger
function pickTradePartner() {
  const p = cur();
  const others = alive().filter(o => o !== p);
  if (!others.length || !localHuman(p)) return;
  cancelDraft();
  const dots = o => {
    const own = ownedBy(o.id);
    return own.length ? own.map(i => `<span class="chip" style="--g:${colorOf(i)}"></span>`).join('') : '<small class="muted">aucune propriété</small>';
  };
  openModal(`
    <h2>🤝 Échanger avec qui ?</h2>
    <p class="muted">Choisissez un joueur, puis sélectionnez ce que vous donnez et ce que vous voulez recevoir.</p>
    <div class="tpick">${others.map(o => `<button class="tpick-card" data-act="trade-partner" data-arg="${o.id}" style="--c:${o.color}">
      ${whoHtml(o)}<span class="tpick-txt"><b>${esc(o.name)}${o.bot ? ' <small>· ordi</small>' : ''}</b>
      <small>💶 ${fmt(o.money)} · ${ownedBy(o.id).length} propriété${ownedBy(o.id).length > 1 ? 's' : ''}</small>
      <span class="tpick-dots">${dots(o)}</span></span><span class="tpick-go">›</span></button>`).join('')}</div>
    <div class="row end"><button class="btn alt" data-act="close">Annuler</button></div>`);
}

// Étape 2 : sélectionner les possessions échangées avec ce joueur
function openTrade(partnerId) {
  const p = cur();
  const others = alive().filter(o => o !== p);
  if (!others.length || !localHuman(p)) return;
  if (partnerId === undefined || !others.some(o => o.id === +partnerId)) return pickTradePartner();
  const b = +partnerId;
  if (!trade || trade.counter || trade.a !== p.id || trade.b !== b || !trade.giveA) trade = { a: p.id, b, giveA: [], giveB: [], ma: 0, mb: 0 };
  // on retire ce qui n'est plus échangeable (déjà échangé, maisons construites…)
  trade.giveA = trade.giveA.filter(i => tradables(trade.a).includes(i));
  trade.giveB = trade.giveB.filter(i => tradables(trade.b).includes(i));
  trade.ma = Math.min(trade.ma, Math.max(0, p.money)); trade.mb = Math.min(trade.mb, Math.max(0, S.players[b].money));
  drawTrade();
}

const whoHtml = P => P.photo ? avatarFor(P) : `<span class="tok" style="--c:${P.color}">${P.token}</span>`;
const propValue = i => S.props[i].mortgaged ? SPACES[i].price / 2 : SPACES[i].price;

// Une colonne de l'échange : propriétés rangées par groupe + argent
function tradeSide(key) {
  const pid = key === 'A' ? trade.a : trade.b, P = S.players[pid];
  const sel = key === 'A' ? trade.giveA : trade.giveB;
  const free = tradables(pid);
  const card = i => {
    const locked = !free.includes(i), st = S.props[i];
    return `<button class="tcard ${sel.includes(i) ? 'on' : ''} ${st.mortgaged ? 'mort' : ''}" style="--g:${colorOf(i)}"
      ${locked ? 'disabled title="Vendez d\'abord les maisons de ce groupe"' : `data-act="trade-pick" data-arg="${key}:${i}"`}>
      <span class="tc-bar"></span><b>${esc(SPACES[i].name)}</b>
      <small>${locked ? '🏠 bâti' : st.mortgaged ? `hypothéquée · ${fmt(SPACES[i].price / 2)}` : fmt(SPACES[i].price)}</small><span class="tc-check">✔</span></button>`;
  };
  let cats = '';
  GROUPS.forEach((g, gi) => {
    const mine = GROUP_MEMBERS[gi].filter(i => S.props[i].owner === pid);
    if (mine.length) cats += `<div class="tcat"><h5><span class="dot" style="--g:${g.color}"></span>${g.name} <small>${mine.length}/${GROUP_MEMBERS[gi].length}</small></h5><div class="tcards">${mine.map(card).join('')}</div></div>`;
  });
  [[STATIONS, '🚆 Gares'], [UTILITIES, '⚡ Services']].forEach(([list, title]) => {
    const mine = list.filter(i => S.props[i].owner === pid);
    if (mine.length) cats += `<div class="tcat"><h5>${title}</h5><div class="tcards">${mine.map(card).join('')}</div></div>`;
  });
  const m = key === 'A' ? trade.ma : trade.mb, max = Math.max(0, Math.floor(P.money / 10) * 10);
  return `
    <div class="tside-head">${whoHtml(P)}<div><b>${key === 'A' ? 'Vous donnez' : `${esc(P.name)} vous donne`}</b><small>${fmt(P.money)} en poche</small></div></div>
    <div class="tlist">${cats || '<p class="m-empty">Aucune propriété</p>'}</div>
    <div class="tmoney"><span>💶</span><input type="range" id="tr-r${key}" min="0" max="${max}" step="10" value="${m}" ${max ? '' : 'disabled'} aria-label="Argent">
      <input type="number" id="tr-n${key}" min="0" max="${max}" step="10" value="${m}" aria-label="Montant"><small>€</small></div>`;
}

function drawTrade() {
  const A = S.players[trade.a];
  const others = alive().filter(o => o !== A);
  const C = !!trade.counter;
  openModal(`
    <div class="thead"><h2>${C ? `↩️ Contre-offre à ${esc(S.players[trade.b].name)}` : `🤝 Échange avec ${esc(S.players[trade.b].name)}`}</h2>
      ${C ? '' : '<button class="btn alt sm" data-act="trade-back">← Changer de joueur</button>'}</div>
    ${C ? `<p class="muted tcounter-hint">Modifiez la proposition : ajoutez ou retirez des propriétés et de l'argent, puis renvoyez-la à ${esc(S.players[trade.b].name)}.</p>` : ''}
    <div class="tgrid">
      <div class="tcol give">${tradeSide('A')}</div>
      <div class="tswap">⇄</div>
      <div class="tcol get">${tradeSide('B')}</div>
    </div>
    <div id="trade-summary"></div>
    <div class="row end">${C ? '<button class="btn alt" data-act="counter-back">← Retour à la proposition</button>' : '<button class="btn alt" data-act="close">Annuler</button>'}
      <button class="btn ok" id="tr-go" data-act="propose">${C ? 'Envoyer la contre-offre' : 'Proposer l\'échange'}</button></div>`, C, 'wide');
  updateTradeSummary();
}

function groupsCompletedBy(pid, gainProps, loseProps) {
  return GROUPS.map((g, gi) => gi).filter(gi => {
    const mem = GROUP_MEMBERS[gi];
    const before = mem.every(i => S.props[i].owner === pid);
    const after = mem.every(i => gainProps.includes(i) || (S.props[i].owner === pid && !loseProps.includes(i)));
    return after && !before;
  });
}

function updateTradeSummary() {
  const box = $('#trade-summary');
  if (!box || !trade) return;
  const A = S.players[trade.a], B = S.players[trade.b];
  const empty = !trade.giveA.length && !trade.giveB.length && !trade.ma && !trade.mb;
  const recap = (props, m) => {
    const parts = [];
    if (props.length) parts.push(`${props.length} propriété${props.length > 1 ? 's' : ''}`);
    if (m) parts.push(fmt(m));
    return parts.join(' + ') || 'rien';
  };
  const notes = [
    ...groupsCompletedBy(A.id, trade.giveB, trade.giveA).map(gi => `<span class="tnote">Vous complétez le groupe ${GROUPS[gi].name.toLowerCase()}</span>`),
    ...groupsCompletedBy(B.id, trade.giveA, trade.giveB).map(gi => `<span class="tnote">${esc(B.name)} complète le groupe ${GROUPS[gi].name.toLowerCase()}</span>`),
  ];
  box.innerHTML = empty ? '<p class="ts-verdict">Choisissez ce que chacun donne.</p>' : `
    <div class="tsum neutral">
      <div class="ts-side give"><small>Vous donnez</small><b>${recap(trade.giveA, trade.ma)}</b></div>
      <div class="ts-arrow">⇄</div>
      <div class="ts-side get"><small>Vous recevez</small><b>${recap(trade.giveB, trade.mb)}</b></div>
    </div>${notes.length ? `<div class="tnotes">${notes.join('')}</div>` : ''}`;
  const go = $('#tr-go');
  // un joueur en dette (argent négatif) peut quand même échanger, sans donner d'argent
  if (go) go.disabled = empty || trade.ma > Math.max(0, A.money) || trade.mb > Math.max(0, B.money);
  liveDraft();
}

function tradePick(arg) {
  const [key, i] = String(arg).split(':');
  const list = key === 'A' ? trade.giveA : trade.giveB, n = +i;
  const k = list.indexOf(n);
  if (k >= 0) list.splice(k, 1); else list.push(n);
  document.querySelectorAll(`[data-act="trade-pick"][data-arg="${key}:${n}"]`).forEach(b => b.classList.toggle('on', k < 0));
  Sound.sfx('coin');
  updateTradeSummary();
}
// curseurs et champs « argent » synchronisés
document.addEventListener('input', e => {
  const m = /^tr-([rn])([AB])$/.exec(e.target.id || '');
  if (!m || !trade) return;
  const key = m[2], P = S.players[key === 'A' ? trade.a : trade.b];
  const v = Math.max(0, Math.min(Math.floor(P.money), Math.floor(+e.target.value || 0)));
  if (key === 'A') trade.ma = v; else trade.mb = v;
  const other = $(`#tr-${m[1] === 'r' ? 'n' : 'r'}${key}`);
  if (other) other.value = v;
  updateTradeSummary();
});

/* --- Échanges en direct : en ligne, tout le monde voit l'échange se construire --- */
let tradeDrafting = false, draftTimer = null;
function liveDraft() {
  if (!Net.active || !trade || trade.counter) return;
  tradeDrafting = true;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { if (tradeDrafting && trade) Net.act('tdraft', { b: trade.b, offer: readOffer() }); }, 120);
}
function cancelDraft() {
  if (!tradeDrafting) return;
  tradeDrafting = false; clearTimeout(draftTimer);
  if (Net.active) Net.act('tdraft', null);
}
const liveSeen = {};
function renderLiveTrade() {
  let el = $('#live-trade');
  const L = S && Net.active ? S.tradeLive : null;
  let show = !!(L && S.players[L.a] && S.players[L.b]);
  if (show) {
    const A = S.players[L.a], B = S.players[L.b], key = `${L.id}:${L.status}`;
    if (!liveSeen[key]) liveSeen[key] = Date.now();
    const final = L.status === 'accepted' || L.status === 'refused';
    if (final && Date.now() - liveSeen[key] > 4500) show = false;
    if (final && !el.dataset.timer) el.dataset.timer = setTimeout(() => { el.dataset.timer = ''; renderLiveTrade(); }, 4600);
    if (!final && localHuman(A)) show = false;                       // le proposeur a déjà sa fenêtre d'échange
    if (L.status === 'pending' && localHuman(B)) show = false;       // le destinataire a la fenêtre pour répondre
    if (show) {
      const label = { draft: `<i class="lt-dot"></i> ${esc(A.name)} prépare un échange…`, pending: L.counter ? `↩️ Contre-offre de ${esc(A.name)} à ${esc(B.name)}` : `⏳ En attente de la réponse de ${esc(B.name)}`,
        accepted: '✅ Échange accepté !', refused: '❌ Échange refusé' }[L.status] || '';
      el.className = `live-trade ${L.status}`;
      el.innerHTML = `<div class="lt-h"><b>🤝 Échange en direct</b><span>${label}</span></div>${describeOffer(A, B, L.offer || { giveA: [], giveB: [], ma: 0, mb: 0 })}`;
    }
  }
  el.hidden = !show;
}

function proposeTrade() {
  tradeDrafting = false; clearTimeout(draftTimer);
  const A = S.players[trade.a], B = S.players[trade.b];
  const offer = readOffer();
  if (!offer.giveA.length && !offer.giveB.length && !offer.ma && !offer.mb) return alert('L\'échange est vide.');
  if (offer.ma > Math.max(0, A.money)) return alert(`${A.name} n'a pas assez d'argent.`);
  if (offer.mb > B.money) return alert(`${B.name} n'a pas assez d'argent.`);
  if (Net.active && trade.counter) {
    Net.act('counter', { offer });
    openModal(`<h2>↩️ Contre-offre envoyée</h2>${describeOffer(A, B, offer)}<p class="muted">${B.bot ? 'L\'ordinateur répond tout de suite.' : `En attente de la réponse de ${esc(B.name)}…`}</p>
      <div class="row end"><button class="btn" data-act="close">OK</button></div>`);
    return;
  }
  if (Net.active) { // en ligne : l'hôte vérifie, l'autre joueur répond sur son appareil
    Net.act('propose', { b: trade.b, offer });
    openModal(`<h2>🤝 Proposition envoyée</h2>${describeOffer(A, B, offer)}<p class="muted">${B.bot ? 'L\'ordinateur répond tout de suite.' : `En attente de la réponse de ${esc(B.name)}…`}</p>
      <div class="row end"><button class="btn" data-act="close">OK</button></div>`);
    return;
  }
  localTrade(A, B, offer);
}
function readOffer() {
  return { giveA: [...trade.giveA], giveB: [...trade.giveB], ma: trade.ma || 0, mb: trade.mb || 0 };
}
function localTrade(A, B, offer) {
  const round = trade.counter ? (trade.round || 0) + 1 : 0;
  trade = { a: A.id, b: B.id, offer, round, isCounter: !!trade.counter };
  const summary = describeOffer(A, B, offer);
  if (trade.isCounter) log(`↩️ ${A.name} fait une contre-offre à ${B.name}.`);
  if (B.bot) {
    const ok = botAcceptsTrade(B, A, offer);
    if (ok) execTrade();
    else {
      const c = round < MAX_COUNTERS ? botCounter(B, A, offer) : null;
      if (c) { // l'ordinateur refuse mais renvoie une contre-offre
        trade = { a: B.id, b: A.id, offer: c, round: round + 1, isCounter: true };
        log(`↩️ ${B.name} refuse et fait une contre-offre à ${A.name}.`);
        render();
        return showTradeOffer(trade, true);
      }
      log(`${B.name} refuse l'échange proposé par ${A.name}.`);
    }
    openModal(`<h2>${ok ? '✅ Échange accepté' : '❌ Échange refusé'}</h2>${summary}
      <div class="row end"><button class="btn" data-act="close">OK</button></div>`);
    render();
  } else showTradeOffer(trade, true);
}

// Proposition reçue : accepter, refuser ou faire une contre-offre.
// pt = { a: proposeur, b: destinataire, offer, round, isCounter }
const MAX_COUNTERS = 6;
function showTradeOffer(pt, local) {
  const A = S.players[pt.a], B = S.players[pt.b];
  const title = pt.isCounter
    ? `↩️ ${A.token} ${esc(A.name)} ${A.bot ? 'refuse et vous fait' : 'vous fait'} une contre-offre`
    : local ? `🤝 ${B.token} ${esc(B.name)}, acceptez-vous ?` : `🤝 ${A.token} ${esc(A.name)} vous propose un échange`;
  const canCounter = (pt.round || 0) < MAX_COUNTERS;
  openModal(`<h2>${title}</h2>${describeOffer(A, B, pt.offer)}
    ${local && !A.bot && !B.bot ? `<p class="muted">Passez l'appareil à ${esc(B.name)}.</p>` : ''}
    ${canCounter ? '' : '<p class="muted">Dernière proposition : plus de contre-offre possible.</p>'}
    <div class="row end"><button class="btn danger" data-act="trej">Refuser</button>
      ${canCounter ? '<button class="btn alt" data-act="tcounter">↩️ Contre-offre</button>' : ''}
      <button class="btn ok" data-act="tacc">Accepter</button></div>`, !local);
}
// Ouvre l'éditeur d'échange du point de vue du destinataire, pré-rempli avec la proposition
function openCounter(pt) {
  const o = pt.offer;
  trade = { a: pt.b, b: pt.a, giveA: o.giveB.filter(i => tradables(pt.b).includes(i)), giveB: o.giveA.filter(i => tradables(pt.a).includes(i)),
    ma: Math.min(o.mb || 0, Math.max(0, S.players[pt.b].money)), mb: Math.min(o.ma || 0, Math.max(0, S.players[pt.a].money)),
    counter: true, round: pt.round || 0, from: pt };
  drawTrade();
}

// L'ordinateur ajuste une proposition jusqu'à ce qu'elle lui convienne (ou abandonne)
function botCounter(bot, other, o) {
  const c = { giveA: [...o.giveA], giveB: [...o.giveB], ma: o.ma || 0, mb: o.mb || 0 };
  const evalC = () => {
    let get = c.ma, give = c.mb;
    c.giveA.forEach(i => { get += botValue(bot, i, true); });
    c.giveB.forEach(i => {
      give += botValue(bot, i, false);
      const sp = SPACES[i];
      if (sp.type === 'prop' && GROUP_MEMBERS[sp.group].every(j => j === i || S.props[j].owner === other.id || c.giveB.includes(j))) give += sp.price * 2;
    });
    return give * 1.15 + 10 - get; // ce qui manque pour que l'ordi accepte
  };
  const ceil10 = v => Math.ceil(v / 10) * 10;
  for (let k = 0; k < 8; k++) {
    const miss = evalC();
    if (miss <= 0) break;
    if (c.mb > 0) { c.mb = Math.max(0, c.mb - ceil10(miss)); continue; }           // l'ordi donne moins d'argent
    const room = Math.floor((Math.max(0, other.money) - c.ma) / 10) * 10;
    if (room >= ceil10(miss)) { c.ma += ceil10(miss); continue; } // il demande un complément
    if (c.giveB.length > 1 || (c.giveB.length && (c.giveA.length || c.ma))) {       // il garde son bien le plus précieux
      const best = c.giveB.slice().sort((x, y) => botValue(bot, y, false) - botValue(bot, x, false))[0];
      c.giveB = c.giveB.filter(i => i !== best);
      continue;
    }
    return null;
  }
  if (evalC() > 0 || (!c.giveB.length && !c.mb) || (!c.giveA.length && !c.ma)) return null;
  if (c.ma > Math.max(0, other.money)) return null;
  const same = c.ma === (o.ma || 0) && c.mb === (o.mb || 0) && c.giveA.length === o.giveA.length && c.giveB.length === o.giveB.length;
  if (same) return null;
  // vue du proposeur (l'ordi) : il donne giveB et reçoit giveA
  return { giveA: c.giveB, giveB: c.giveA, ma: c.mb, mb: c.ma };
}

function describeOffer(A, B, o) {
  const side = (P, props, m) => `<div class="do-side"><div class="do-who">${whoHtml(P)}<b>${esc(P.name)}</b><small>donne</small></div>
    ${props.map(i => `<div class="do-item"><span class="chip" style="--g:${colorOf(i)}"></span>${esc(SPACES[i].name)}${S.props[i].mortgaged ? ' <small>(hyp.)</small>' : ''}</div>`).join('')}
    ${m ? `<div class="do-item money">💶 ${fmt(m)}</div>` : ''}${!props.length && !m ? '<div class="do-item muted">rien</div>' : ''}</div>`;
  return `<div class="do">${side(A, o.giveA, o.ma)}<div class="do-swap">⇄</div>${side(B, o.giveB, o.mb)}</div>`;
}

function execTrade() {
  const { a, b, offer: o } = trade;
  const A = S.players[a], B = S.players[b];
  o.giveA.forEach(i => { S.props[i].owner = b; });
  o.giveB.forEach(i => { S.props[i].owner = a; });
  A.money += o.mb - o.ma; B.money += o.ma - o.mb;
  moneyFx(a, o.mb - o.ma, `Échange avec ${B.name}`); moneyFx(b, o.ma - o.mb, `Échange avec ${A.name}`, true);
  const items = (props, m) => [...props.map(i => SPACES[i].name), m ? fmt(m) : ''].filter(Boolean).join(', ') || 'rien';
  log(`🤝 Échange entre ${A.name} et ${B.name} : ${A.name} donne ${items(o.giveA, o.ma)} ; ${B.name} donne ${items(o.giveB, o.mb)}.`);
}

/* ======================== INTELLIGENCE DES ORDIS ======================== */
function botValue(bot, i, receiving) {
  const sp = SPACES[i];
  let v = sp.price * (S.props[i].mortgaged ? 0.5 : 1);
  if (sp.type === 'prop') {
    const g = GROUP_MEMBERS[sp.group];
    const mine = g.filter(j => j !== i && S.props[j].owner === bot.id).length;
    if (receiving && mine === g.length - 1) v *= 2.5;        // complète un groupe
    if (!receiving && ownsGroup(bot.id, sp.group)) v *= 3;   // casse son groupe
  }
  if (sp.type === 'station') v *= 1 + 0.25 * countOwned(bot.id, STATIONS);
  return v;
}

function botAcceptsTrade(bot, other, o) {
  let get = o.ma, give = o.mb;
  o.giveA.forEach(i => { get += botValue(bot, i, true); });
  o.giveB.forEach(i => {
    give += botValue(bot, i, false);
    const sp = SPACES[i];
    if (sp.type === 'prop') { // ne pas offrir un groupe complet à l'adversaire
      const g = GROUP_MEMBERS[sp.group];
      if (g.every(j => j === i || S.props[j].owner === other.id || o.giveB.includes(j))) give += sp.price * 2;
    }
  });
  return get >= give * 1.15 + 10;
}

// Prix maximum qu'un ordinateur accepte de payer aux enchères
function botMaxBid(bot, i) {
  const sp = SPACES[i];
  let f = 0.85;
  if (sp.type === 'prop') {
    const g = GROUP_MEMBERS[sp.group];
    const mine = g.filter(j => j !== i && S.props[j].owner === bot.id).length;
    const theirs = alive().some(o => o !== bot && g.filter(j => j !== i && S.props[j].owner === o.id).length === g.length - 1);
    if (mine === g.length - 1) f = 1.7; else if (theirs) f = 1.3; else if (mine) f = 1.1;
  } else if (sp.type === 'station') f = 0.9 + 0.2 * countOwned(bot.id, STATIONS);
  return Math.min(Math.floor(sp.price * f), bot.money - 60);
}

function autoRaise(p) {
  let guard = 200;
  while (p.money < 0 && guard--) {
    const own = ownedBy(p.id);
    const score = i => (SPACES[i].type === 'prop' && ownsGroup(p.id, SPACES[i].group) ? 1000 : 0) + SPACES[i].price;
    const m = own.filter(i => canMortgage(p.id, i)).sort((a, b) => score(a) - score(b))[0];
    if (m !== undefined && !(SPACES[m].type === 'prop' && ownsGroup(p.id, SPACES[m].group))) { mortgage(p.id, m); continue; }
    const s = own.filter(i => canSell(p.id, i))[0];
    if (s !== undefined) { sellHouse(p.id, s); continue; }
    if (m !== undefined) { mortgage(p.id, m); continue; }
    break;
  }
}

function botManage(p) {
  for (const i of ownedBy(p.id)) if (S.props[i].mortgaged && p.money - unmortgageCost(i) > 600) unmortgage(p.id, i);
  for (let n = 0; n < 30; n++) {
    const c = ownedBy(p.id).filter(i => canBuild(p.id, i) && p.money - houseCost(i) >= 250)
      .sort((a, b) => S.props[a].houses - S.props[b].houses || SPACES[b].price - SPACES[a].price)[0];
    if (c === undefined) break;
    build(p.id, c);
  }
}

// Joueur qui doit agir maintenant (l'enchérisseur pendant une enchère)
const actor = () => S.phase === 'auction' && S.auction ? auctionBidder() : cur();
// joueur contrôlé depuis cet appareil (en ligne : mon compte ; sinon : tout humain)
const localHuman = p => !!p && !p.bot && !p.bankrupt && (!Net.active || p.accountId === Accounts.currentId());

function botStep() {
  if (!S || S.phase === 'gameover' || busy) return;
  const p = actor();
  if (!p.bot) return;
  if (S.phase === 'auction') {
    const max = botMaxBid(p, S.auction.i);
    const step = S.auction.bid < 100 ? 10 : S.auction.bid < 300 ? 20 : 50;
    const next = Math.max(minBid(), S.auction.bid + step);
    return next <= max ? auctionBid(next) : auctionFold();
  }
  if (p.money < 0) {
    autoRaise(p);
    if (p.money < 0) { bankrupt(p); return finish(); }
    return render();
  }
  switch (S.phase) {
    case 'roll':
      if (p.inJail && p.jailCards.length) return useJailCard();
      if (p.inJail && p.money >= 500) return payJail();
      return roll();
    case 'buy': {
      const i = p.pos, sp = SPACES[i];
      const completes = sp.type === 'prop' && GROUP_MEMBERS[sp.group].every(j => j === i || S.props[j].owner === p.id);
      const reserve = completes ? 0 : sp.type === 'prop' ? 100 : 150;
      return p.money - sp.price >= reserve ? buy() : pass();
    }
    case 'end':
      botManage(p);
      return endTurn();
  }
}

let botTimer = null;
function scheduleBot() {
  if (Net.active && !Net.isHost()) return; // seul l'hôte fait jouer les ordinateurs
  if (botTimer || !S || busy || S.phase === 'gameover' || (!Net.active && Menu.isOpen()) || !actor().bot) return;
  botTimer = setTimeout(() => { botTimer = null; botStep(); }, botDelay());
}

/* ============================== AFFICHAGE ============================== */
let R = null;        // plateau courant (Board2D ou Board3D)
let busy = false;    // animations en cours
let threeLoading = null;

function loadThree() {
  if (window.THREE && window.OrbitControls) return Promise.resolve(true);
  if (!threeLoading) {
    threeLoading = (async () => {
      const THREE = await import(`${THREE_URL}build/three.module.js`);
      const { OrbitControls } = await import(`${THREE_URL}examples/jsm/controls/OrbitControls.js`);
      window.THREE = THREE; window.OrbitControls = OrbitControls;
      return true;
    })().catch(e => { console.warn('3D indisponible :', e); threeLoading = null; return false; });
  }
  return threeLoading;
}

// Les (re)chargements du plateau s'enchaînent l'un après l'autre, jamais en même temps
let resetChain = Promise.resolve();
function resetRenderer() {
  resetChain = resetChain.then(doResetRenderer, doResetRenderer);
  return resetChain;
}
async function doResetRenderer() {
  useBoard(S ? S.board || '95' : SET.board || '95');
  const el = $('#board');
  if (R) R.dispose();
  R = null;
  el.innerHTML = '';
  let use3D = SET.quality !== '2d';
  if (use3D) {
    el.innerHTML = '<div class="loading3d"><img src="img/logo-t.webp" alt=""><span>Chargement du plateau 3D…</span></div>';
    use3D = await loadThree();
    el.innerHTML = '';
    if (!use3D) toast('La 3D n\'a pas pu être chargée : affichage en 2D.');
  }
  // le plateau n'est utilisé (R) qu'une fois complètement prêt
  let next = use3D ? Board3D : Board2D;
  try {
    await next.init(el, SET.quality);
  } catch (e) {
    console.warn(e);
    try { next.dispose(); } catch (e2) { /* ignoré */ }
    el.innerHTML = '';
    next = Board2D; await next.init(el);
    toast('Le plateau 3D n\'est pas disponible sur cet appareil : affichage en 2D.');
  }
  R = next;
  $('#view-btns').hidden = !R.is3D;
  if (R.setCinematic) R.setCinematic(document.body.classList.contains('in-menu'));
  updateInsets();
  if (S) R.sync();
}

// Plein écran : on mesure la place prise par les panneaux flottants pour que le plateau
// (et les animations) se centrent dans la zone restée libre.
function updateInsets() {
  const root = document.documentElement.style;
  let right = 0, bottom = 0;
  if (!document.body.classList.contains('in-menu')) {
    const r = $('#side').getBoundingClientRect(), W = innerWidth, H = innerHeight;
    if (r.width && r.height > H * 0.5 && r.left > W * 0.35) right = Math.round(W - r.left + 6);
    else if (r.height && r.top > H * 0.25) bottom = Math.round(H - r.top + 4);
  }
  root.setProperty('--inset-r', right + 'px');
  root.setProperty('--inset-b', bottom + 'px');
  if (R && R.setInsets) R.setInsets(right, bottom);
}
addEventListener('resize', () => requestAnimationFrame(updateInsets));
if (window.ResizeObserver) new ResizeObserver(() => updateInsets()).observe($('#side'));

function render() {
  if (!S) return;
  if (busy) return;
  // partie sur un autre plateau que celui affiché (reprise, partie en ligne) : on reconstruit
  if ((S.board || '95') !== BOARD_ID) { useBoard(S.board || '95'); resetRenderer().then(render); return; }
  if (Net.active && Net.isHost()) Net.pushState(FX.slice());
  if (FX.length && SET.anim && R) { playFX(); return; }
  FX.forEach(e => { if (e.t === 'sound') Sound.sfx(e.name); else if (e.t === 'dice') Sound.sfx('dice'); else if (e.t === 'money') floatMoney(e.pid, e.amount, e.reason); else if (e.t === 'walk') (e.money || []).forEach(m => floatMoney(m.pid, m.amount, m.reason)); });
  FX.length = 0;
  fullRender();
}

let lastTurnSound = '';
function turnSounds() {
  if (S.phase === 'gameover') { if (lastTurnSound !== 'end') Sound.sfx('win'); lastTurnSound = 'end'; return; }
  const a = actor();
  const key = `${S.turn}:${S.phase === 'auction' ? 'a' + (S.auction && S.auction.idx) : ''}`;
  if (key !== lastTurnSound && localHuman(a) && (S.phase === 'roll' || S.phase === 'auction')) Sound.sfx('turn');
  lastTurnSound = key;
}

function fullRender() {
  if (R) R.sync();
  shownPot = S.pot || 0;
  if (R && R.setPot) R.setPot(fpOn() ? shownPot : null);
  if (R && R.follow) R.follow(S.phase === 'gameover' ? S.winner : S.turn);
  renderPlayers(); renderControls(); renderLog(); renderLiveTrade();
  if (!Net.active || Net.isHost()) save();
  scheduleBot();
  Sound.setInGame(S.phase !== 'gameover' && !Menu.isOpen());
  turnSounds();
  if (Net.active) { Net.showPrivate(); Net.notifyTurn(); if (Net.isHost()) Net.drainHost(); else Net.pump(); }
}

async function playFX() {
  busy = true;
  renderControls();
  try {
    while (FX.length) {
      const e = FX.shift();
      if (e.t === 'dice') await showDice(e.d);
      else if (e.t === 'walk') {
        if (R.follow) R.follow(e.pid);
        // à chaque case atteinte : on montre l'argent gagné à cet endroit précis
        await R.walk(e.pid, e.path, k => (e.money || []).forEach(m => { if (m.step === k) moneyNow(m); }));
      }
      else if (e.t === 'jump') { if (R.follow) R.follow(e.pid); Sound.sfx(e.to === JAIL_POS ? 'jail' : 'card'); await R.jump(e.pid, e.to); }
      else if (e.t === 'card') {
        const shown = showCard(e.type, e.text, !localHuman(S.players[e.pid]));
        // l'argent gagné ou payé avec la carte s'affiche dès qu'elle est retournée et lisible
        if (FX[0] && FX[0].t === 'money') {
          await sleep(1150);
          while (FX[0] && FX[0].t === 'money') {
            moneyNow(FX.shift());
            while (FX[0] && FX[0].t === 'money' && FX[0].same) moneyNow(FX.shift());
            if (FX[0] && FX[0].t === 'money') await sleep(SET.animSpeed === 'rapide' ? 200 : 350);
          }
        }
        await shown;
      }
      else if (e.t === 'money') {
        moneyNow(e);
        // l'autre côté d'un même paiement (celui qui reçoit) s'affiche au même instant
        while (FX[0] && FX[0].t === 'money' && FX[0].same) moneyNow(FX.shift());
        await sleep(SET.animSpeed === 'rapide' ? 220 : 420);
      }
      else if (e.t === 'sound') Sound.sfx(e.name);
      else if (e.t === 'storm') await playStorm();
    }
  } catch (err) { console.error(err); FX.length = 0; }
  busy = false;
  fullRender();
}

/* --- Tempête : éclairs, pluie, puis les constructions disparaissent --- */
async function playStorm() {
  Sound.sfx('storm');
  const el = document.createElement('div');
  el.className = 'storm-fx';
  el.innerHTML = '<div class="storm-rain"></div><div class="storm-flash"></div><div class="storm-title">🌪️ TEMPÊTE !</div>';
  document.body.appendChild(el);
  await sleep(SET.animSpeed === 'rapide' ? 700 : 1300);
  if (R && R.sync) R.sync(S); // les maisons et hôtels s'effondrent pendant l'orage
  Sound.sfx('storm');
  await sleep(SET.animSpeed === 'rapide' ? 600 : 1200);
  el.classList.add('out');
  await sleep(400);
  el.remove();
}

/* --- Dés en 3D (CSS) --- */
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const faceHtml = v => `<div class="face f${v}">${[...Array(9)].map((_, k) => `<span class="${PIPS[v].includes(k) ? 'pip' : ''}"></span>`).join('')}</div>`;
const cubeHtml = () => `<div class="cube">${[1, 2, 3, 4, 5, 6].map(faceHtml).join('')}</div>`;

async function showDice(d) {
  Sound.sfx('dice');
  const layer = $('#fx-layer');
  const wrap = document.createElement('div');
  wrap.className = 'dice-fx';
  wrap.innerHTML = cubeHtml() + cubeHtml();
  layer.appendChild(wrap);
  const dur = SET.animSpeed === 'rapide' ? 550 : 1000;
  const cubes = wrap.querySelectorAll('.cube');
  const anims = [...cubes].map((c, k) => {
    const [rx, ry] = FACE_ROT[d[k]];
    const sx = 720 + (k ? 360 : 0), sy = 540 + (k ? 0 : 360);
    return c.animate([
      { transform: `translate3d(${k ? 120 : -120}px,-160px,0) rotateX(${rx + sx}deg) rotateY(${ry + sy}deg) rotateZ(90deg)` },
      { transform: `translate3d(0,0,0) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)` },
    ], { duration: dur, easing: 'cubic-bezier(.15,.75,.3,1)', fill: 'forwards' }).finished;
  });
  await Promise.all(anims);
  await sleep(SET.animSpeed === 'rapide' ? 200 : 450);
  wrap.classList.add('out');
  setTimeout(() => wrap.remove(), 300);
}

/* --- Carte qui se retourne --- */
function showCard(type, text, auto) {
  Sound.sfx('card');
  return new Promise(res => {
    const layer = $('#fx-layer');
    const el = document.createElement('div');
    el.className = `card-fx ${type}`;
    el.innerHTML = `<div class="card-inner">
        <div class="card-face card-back"><span>${type === 'chance' ? '🍀' : '📦'}</span><b>${type === 'chance' ? 'COUP DE BOL' : 'CAISSE DES DÉPÔTS'}</b></div>
        <div class="card-face card-front"><div class="card-h">${type === 'chance' ? '🍀 Coup de bol' : '📦 Caisse des dépôts'}</div><p>${esc(text)}</p><small>${auto ? '' : 'Touchez pour continuer'}</small></div>
      </div>`;
    layer.appendChild(el);
    let done = false;
    const close = () => {
      if (done) return; done = true;
      el.classList.add('out');
      setTimeout(() => { el.remove(); res(); }, 280);
    };
    requestAnimationFrame(() => el.classList.add('show'));
    const hold = SET.animSpeed === 'rapide' ? 1400 : (auto ? 2600 : 6000);
    setTimeout(close, hold);
    el.addEventListener('click', () => setTimeout(close, 0));
  });
}

// Grande pastille « +200 € » au-dessus du plateau, avec pluie de pièces pour les gains
function floatMoney(pid, amount, reason) {
  const p = S && S.players[pid];
  if (!p || !amount) return;
  let stack = $('#money-stack');
  if (!stack) { stack = document.createElement('div'); stack.id = 'money-stack'; $('#board-wrap').appendChild(stack); }
  const up = amount > 0;
  const el = document.createElement('div');
  el.className = `money-pill ${up ? 'up' : 'down'}${localHuman(p) ? ' mine' : ''}`;
  el.style.setProperty('--c', p.color);
  el.innerHTML = `<span class="mp-who">${p.photo ? avatarFor(p) : `<span class="tok">${p.token}</span>`}</span>
    <span class="mp-txt"><b>${up ? '+' : '−'}${fmt(Math.abs(amount))}</b><small>${esc(p.name)}${reason ? ` · ${esc(reason)}` : ''}</small></span>
    ${up ? '<span class="mp-coins">' + '<i>🪙</i>'.repeat(6) + '</span>' : ''}`;
  stack.appendChild(el);
  while (stack.children.length > 4) stack.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 2300);
  setTimeout(() => el.remove(), 2800);
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

const miniDie = v => `<span class="mini-die">${[...Array(9)].map((_, k) => `<i class="${(PIPS[v] || []).includes(k) ? 'pip' : ''}"></i>`).join('')}</span>`;

// Inventaire rangé par catégorie : groupes de couleur (avec les cases manquantes en pointillé), gares, services
function inventoryHtml(pid) {
  const chip = i => `<span class="chip ${S.props[i].mortgaged ? 'mort' : ''}" style="--g:${colorOf(i)}" data-i="${i}" title="${esc(SPACES[i].name)}${S.props[i].mortgaged ? ' (hypothéquée)' : ''}">${S.props[i].houses ? (S.props[i].houses === 5 ? 'H' : S.props[i].houses) : ''}</span>`;
  const out = [];
  GROUPS.forEach((g, gi) => {
    const mem = GROUP_MEMBERS[gi], mine = mem.filter(i => S.props[i].owner === pid);
    if (!mine.length) return;
    const full = mine.length === mem.length;
    out.push(`<span class="grp ${full ? 'full' : ''}" style="--g:${g.color}" title="${g.name} : ${mine.length}/${mem.length}${full ? ' — groupe complet' : ''}">${mem.map(i => S.props[i].owner === pid ? chip(i) : '<span class="chip ghost"></span>').join('')}</span>`);
  });
  [[STATIONS, '🚆'], [UTILITIES, '⚡']].forEach(([list, icon]) => {
    const mine = list.filter(i => S.props[i].owner === pid);
    if (mine.length) out.push(`<span class="grp other" title="${icon === '🚆' ? 'Gares' : 'Services'} : ${mine.length}/${list.length}"><span class="grp-ico">${icon}</span>${mine.map(i => `<span class="chip ${S.props[i].mortgaged ? 'mort' : ''}" style="--g:${colorOf(i)}" data-i="${i}" title="${esc(SPACES[i].name)}"></span>`).join('')}</span>`);
  });
  return out.join('');
}

const lastMoney = {}, moneyDelta = {};
// Pendant les animations, le solde affiché suit chaque mouvement d'argent en direct
function bumpMoney(pid, amount) {
  if (lastMoney[pid] === undefined) return;
  const now = Date.now(), md = moneyDelta[pid];
  lastMoney[pid] += amount;
  moneyDelta[pid] = { d: amount + (md && md.until > now ? md.d : 0), until: now + 2600 };
  renderPlayers(true);
}
// Un mouvement d'argent, au moment exact où il se produit : pastille, son et solde
let shownPot = 0;
function moneyNow(m) {
  Sound.sfx(m.amount < 0 ? 'pay' : 'cash');
  floatMoney(m.pid, m.amount, m.reason);
  bumpMoney(m.pid, m.amount);
  if (m.pot) setPotShown(shownPot + m.pot);
  if (m.potTake) setPotShown(0);
}
function setPotShown(v) {
  shownPot = v;
  if (R && R.setPot) R.setPot(fpOn() ? v : null);
  const tag = $('#pot-tag b'); if (tag) tag.textContent = fmt(v);
  if (tag) { tag.parentNode.classList.remove('bump'); void tag.offsetWidth; tag.parentNode.classList.add('bump'); }
}

function renderPlayers(live) {
  if (busy && !live && S.players.every(p => lastMoney[p.id] !== undefined)) live = true; // pas d'avance pendant les animations
  const now = Date.now();
  if (!live) S.players.forEach(p => {
    const before = lastMoney[p.id];
    if (before !== undefined && before !== p.money) moneyDelta[p.id] = { d: p.money - before + ((moneyDelta[p.id] && moneyDelta[p.id].until > now) ? moneyDelta[p.id].d : 0), until: now + 2600 };
    lastMoney[p.id] = p.money;
  });
  $('#players').innerHTML = `<h2>Joueurs</h2>` + S.players.map(p => {
    const md = moneyDelta[p.id] && moneyDelta[p.id].until > now ? moneyDelta[p.id] : null;
    const delay = md ? -(2600 - (md.until - now)) : 0;
    return `
    <div class="pl ${p.id === S.turn && S.phase !== 'gameover' ? 'active' : ''} ${p.bankrupt ? 'out' : ''} ${S.winner === p.id ? 'winner' : ''}" style="--c:${p.color}">
      <div class="pl-head">
        <span class="tok">${p.token}</span>${p.photo ? avatarFor(p, 'pl-photo') : ''}
        <b class="pl-name">${esc(p.name)}</b>${p.bot ? '<span class="tag">🤖 ordi</span>' : ''}${netTags(p)}
        <span class="money-box">
          ${md ? `<span class="money-delta ${md.d > 0 ? 'up' : 'down'}" style="animation-delay:${delay}ms">${md.d > 0 ? '+' : '−'}${fmt(Math.abs(md.d))}</span>` : ''}
          <span class="money ${p.money < 0 ? 'neg' : ''} ${md ? (md.d > 0 ? 'flash-up' : 'flash-down') : ''}" style="animation-delay:${delay}ms">${p.bankrupt ? 'faillite' : fmt(live ? lastMoney[p.id] : p.money)}</span>
        </span>
      </div>
      <div class="pl-props">
        ${inventoryHtml(p.id)}
        ${p.inJail ? '<span class="tag">🔒 en prison</span>' : ''}
        ${p.jailCards.length ? `<span class="tag">🎫 libéré ×${p.jailCards.length}</span>` : ''}
        ${!p.bankrupt ? `<button class="link inv-open" data-act="inventory" data-arg="${p.id}" title="Inventaire"><span class="lk-i">🎒 </span><span class="lk-t">Inventaire</span></button>` : ''}
        ${localHuman(p) && S.phase !== 'gameover' ? `<button class="link quit-link" data-act="quit" data-arg="${p.id}" title="Déclarer faillite">🏳️<span class="lk-t"> Faillite</span></button>` : ''}
      </div>
    </div>`;
  }).join('');
}

// Fenêtre « Inventaire » d'un joueur : tout son patrimoine, rangé par catégorie
function showInventory(pid) {
  const p = S.players[+pid];
  if (!p) return;
  let worth = p.money, h = '';
  const row = i => {
    const st = S.props[i], sp = SPACES[i];
    worth += st.mortgaged ? 0 : sp.price / 2 + (sp.type === 'prop' ? st.houses * houseCost(i) / 2 : 0);
    const bld = sp.type === 'prop' && st.houses ? (st.houses === 5 ? '<i class="hotel"></i>' : '<i class="house"></i>'.repeat(st.houses)) : '';
    const rent = st.mortgaged ? '<span class="tag off">hypothéquée</span>' : sp.type === 'utility' ? '<small>4× / 10× les dés</small>' : `<small>loyer ${fmt(rentFor(i))}</small>`;
    return `<li class="inv-row" data-i="${i}"><span class="chip" style="--g:${colorOf(i)}"></span><b>${esc(sp.name)}</b><span class="inv-bld">${bld}</span>${rent}</li>`;
  };
  GROUPS.forEach((g, gi) => {
    const mem = GROUP_MEMBERS[gi], mine = mem.filter(i => S.props[i].owner === p.id);
    if (!mine.length) return;
    h += `<section class="inv-grp" style="--g:${g.color}"><h4><span class="dot"></span>${g.name} <small>${mine.length}/${mem.length}${mine.length === mem.length ? ' · groupe complet ✔' : ''}</small></h4><ul>${mine.map(row).join('')}</ul></section>`;
  });
  [[STATIONS, '🚆 Gares'], [UTILITIES, '⚡ Services publics']].forEach(([list, title]) => {
    const mine = list.filter(i => S.props[i].owner === p.id);
    if (mine.length) h += `<section class="inv-grp other"><h4>${title} <small>${mine.length}/${list.length}</small></h4><ul>${mine.map(row).join('')}</ul></section>`;
  });
  openModal(`<div class="inv-head">${p.photo ? avatarFor(p, 'big') : `<span class="tok big" style="--c:${p.color}">${p.token}</span>`}
      <div><h2>Inventaire de ${esc(p.name)}</h2><small>${fmt(p.money)} en poche · valeur totale estimée ${fmt(worth)}</small></div></div>
    ${h || '<p class="m-empty">Aucune propriété pour le moment.</p>'}
    ${p.jailCards.length ? `<p class="tag">🎫 Carte « Libéré de prison » ×${p.jailCards.length}</p>` : ''}
    <div class="row end"><button class="btn alt" data-act="close">Fermer</button></div>`);
}

function netTags(p) {
  if (!Net.active || p.bot) return '';
  if (p.accountId === Accounts.currentId()) return '<span class="tag you">vous</span>';
  const m = Net.room && Net.room.members.find(x => x.id === p.accountId);
  return m && !m.online ? '<span class="tag off">📴 hors ligne</span>' : '';
}

function renderAuction(el) {
  const A = S.auction, sp = SPACES[A.i], b = auctionBidder();
  const leader = A.leader >= 0 ? S.players[A.leader] : null;
  let h = `<div class="auction">
    <div class="auction-head"><span class="chip big" style="--g:${colorOf(A.i)}"></span>
      <div><small>🔨 Enchères${S.auctionFrom ? ` · biens de ${esc(S.auctionFrom)}${S.auctionQueue && S.auctionQueue.length ? ` (encore ${S.auctionQueue.length})` : ''}` : ''}</small><b>${esc(sp.name)}</b><small>Prix affiché ${fmt(sp.price)}</small></div></div>
    <div class="auction-bid">${A.bid ? fmt(A.bid) : '—'}<small>${leader ? `par ${leader.token} ${esc(leader.name)}` : 'aucune offre'}</small></div>
    <div class="auction-who">Encore en lice : ${A.active.map(id => `<span style="color:${S.players[id].color}">${S.players[id].token}</span>`).join(' ')}</div>`;
  if (!localHuman(b)) h += `<p class="muted">${b.token} ${esc(b.name)} ${b.bot ? 'réfléchit' : 'enchérit'}…</p>`;
  else {
    const m = minBid();
    const opts = [m, m + 40, m + 90, Math.max(m, Math.round(sp.price / 10) * 10)].filter((v, k, a) => a.indexOf(v) === k).sort((x, y) => x - y);
    h += `<p>À <b style="color:${b.color}">${b.token} ${esc(b.name)}</b> d'enchérir (vous avez ${fmt(b.money)}).</p>
      <div class="row">${opts.map(v => `<button class="btn ok sm" data-act="bid" data-arg="${v}" ${v > b.money ? 'disabled' : ''}>${fmt(v)}</button>`).join('')}</div>
      <div class="row"><input type="number" id="bid-custom" min="${m}" max="${b.money}" step="10" value="${m}" aria-label="Montant">
        <button class="btn sm" data-act="bidcustom">Enchérir</button>
        <button class="btn danger sm" data-act="fold">Se retirer</button></div>`;
  }
  el.innerHTML = h + '</div>';
}

function renderControls() {
  const el = $('#controls');
  if (!S) { el.innerHTML = ''; return; }
  const p = cur();
  if (S.phase === 'gameover') {
    const w = S.players[S.winner];
    el.innerHTML = `<div class="turn-title">🏆 ${w.token} ${esc(w.name)} a gagné !</div>
      <div class="row"><button class="btn ok" data-act="newgame">Nouvelle partie</button></div>`;
    return;
  }
  if (busy) {
    el.innerHTML = `<div class="turn-title" style="--c:${p.color}"><span class="tok">${p.token}</span> Au tour de <b>${esc(p.name)}</b></div><p class="muted">…</p>`;
    return;
  }
  if (S.phase === 'auction') return renderAuction(el);
  let h = `<div class="turn-title" style="--c:${p.color}"><span class="tok">${p.token}</span> Au tour de <b>${esc(p.name)}</b>
    ${S.dice[0] ? `<span class="last-dice">${miniDie(S.dice[0])}${miniDie(S.dice[1])}</span>` : ''}</div>`;
  if (fpOn()) h += `<div class="pot-tag" id="pot-tag" title="Parc gratuit">🅿️ <span class="pt-l">Parc gratuit : </span><b>${fmt(busy ? shownPot : (S.pot || 0))}</b></div>`;
  if (S.card) h += `<div class="last-card ${S.card.type}">${S.card.type === 'chance' ? '🍀' : '📦'} ${esc(S.card.text)}</div>`;
  if (!localHuman(p)) { el.innerHTML = h + `<p class="muted">${p.bot ? 'L\'ordinateur joue…' : `En attente de ${p.token} ${esc(p.name)}…`}</p>`; return; }
  const B = [];
  if (p.money < 0) {
    h += `<p class="warn">⚠️ Vous devez ${fmt(-p.money)}. Échangez des propriétés, vendez des maisons ou hypothéquez (cliquez sur vos propriétés), sinon déclarez faillite.</p>`;
    B.push(`<button class="btn ok" data-act="trade" ${alive().length < 2 ? 'disabled' : ''}>🤝 Échanger pour rembourser</button>`);
    B.push(`<button class="btn danger" data-act="quit" data-arg="${p.id}">Déclarer faillite</button>`);
  } else if (S.phase === 'roll') {
    if (p.inJail) {
      h += `<p>🔒 Vous êtes en prison (essai ${p.jailTurns + 1}/3).</p>`;
      B.push(`<button class="btn" data-act="roll">Tenter un double</button>`);
      B.push(`<button class="btn alt" data-act="payjail" ${p.money < JAIL_FINE ? 'disabled' : ''}>Payer ${fmt(JAIL_FINE)}</button>`);
      if (p.jailCards.length) B.push(`<button class="btn alt" data-act="card">Utiliser la carte</button>`);
    } else {
      if (S.again) h += `<p>Double ! Vous rejouez.</p>`;
      B.push(`<button class="btn big" data-act="roll">🎲 Lancer les dés</button>`);
    }
  } else if (S.phase === 'buy') {
    const sp = SPACES[p.pos];
    const lm = LANDMARKS[p.pos];
    h += `<p>Vous êtes sur <b>${esc(sp.name)}</b>${lm ? ` <span class="muted">(${esc(lm.name)})</span>` : ''}, libre. Prix : <b>${fmt(sp.price)}</b>.</p>`;
    B.push(`<button class="btn ok" data-act="buy" ${p.money < sp.price ? 'disabled' : ''}>Acheter</button>`);
    B.push(`<button class="btn alt" data-act="pass">Mettre aux enchères</button>`);
    B.push(`<button class="btn alt" data-act="deed" data-arg="${p.pos}">Voir la carte</button>`);
  } else if (S.phase === 'end') {
    B.push(`<button class="btn big" data-act="end">Fin du tour ➜</button>`);
  }
  el.innerHTML = h + `<div class="row">${B.join('')}</div>
    <div class="row sub">
      ${p.money < 0 ? '' : `<button class="btn alt sm" data-act="trade" ${alive().length < 2 ? 'disabled' : ''}>🤝 Échanger</button>`}
      <span class="muted small">Cliquez sur une case pour construire ou hypothéquer.</span>
    </div>`;
}

function renderLog() {
  $('#log').innerHTML = `<h2>Journal</h2><ul>${S.log.slice(0, 80).map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
}

/* =============================== FENÊTRES =============================== */
function openModal(html, locked = false, cls = '') {
  $('#modal-box').innerHTML = html;
  $('#modal-box').className = `modal-box ${cls}`;
  $('#modal').classList.remove('hidden');
  $('#modal').dataset.locked = locked ? '1' : '';
}
function closeModal() { $('#modal').classList.add('hidden'); cancelDraft(); }

function showDeed(i) {
  const sp = SPACES[i];
  if (!isOwnable(sp)) return showInfo(i);
  const st = S.props[i], owner = st.owner >= 0 ? S.players[st.owner] : null;
  const lm = LANDMARKS[i];
  let head, rows;
  if (sp.type === 'prop') {
    const g = GROUPS[sp.group];
    head = `<div class="deed-head" style="background:${g.color};color:${g.text}"><small>Titre de propriété</small><b>${esc(sp.name)}</b></div>`;
    const lvl = owner ? (st.houses ? st.houses + 1 : ownsGroup(owner.id, sp.group) ? 1 : 0) : -1;
    rows = [
      ['Loyer terrain nu', sp.rent[0]], ['Groupe complet, terrain nu', sp.rent[0] * 2],
      ['Avec 1 maison', sp.rent[1]], ['Avec 2 maisons', sp.rent[2]], ['Avec 3 maisons', sp.rent[3]],
      ['Avec 4 maisons', sp.rent[4]], ['Avec un hôtel', sp.rent[5]],
    ].map((r, k) => `<tr class="${k === lvl ? 'hl' : ''}"><td>${r[0]}</td><td>${fmt(r[1])}</td></tr>`).join('')
      + `<tr class="sep"><td>Prix d'une maison</td><td>${fmt(g.house)}</td></tr><tr><td>Prix de l'hôtel</td><td>${fmt(g.house)} + 4 maisons</td></tr>`;
  } else if (sp.type === 'station') {
    head = `<div class="deed-head dark"><small>🚆 Gare</small><b>${esc(sp.name)}</b></div>`;
    rows = [1, 2, 3, 4].map(n => `<tr><td>Avec ${n} gare${n > 1 ? 's' : ''}</td><td>${fmt(25 * 2 ** (n - 1))}</td></tr>`).join('');
  } else {
    head = `<div class="deed-head dark"><small>${sp.icon} Service public</small><b>${esc(sp.name)}</b></div>`;
    rows = `<tr><td>Avec 1 service</td><td>4 × les dés</td></tr><tr><td>Avec les 2 services</td><td>10 × les dés</td></tr>`;
  }
  rows += `<tr class="sep"><td>Prix d'achat</td><td>${fmt(sp.price)}</td></tr><tr><td>Valeur hypothécaire</td><td>${fmt(sp.price / 2)}</td></tr>`;

  const status = owner
    ? `Propriétaire : <b style="color:${owner.color}">${owner.token} ${esc(owner.name)}</b>${st.mortgaged ? ' — <b>hypothéquée</b>' : ''}${st.houses ? ` — ${st.houses === 5 ? '1 hôtel' : `${st.houses} maison(s)`}` : ''}`
    : 'Pas encore de propriétaire.';

  let actions = '';
  const me = owner;
  if (owner && localHuman(owner) && S.phase !== 'gameover' && S.phase !== 'auction' && !busy) {
    const a = [];
    if (sp.type === 'prop') {
      a.push(`<button class="btn ok sm" data-act="build" data-arg="${i}" ${canBuild(me.id, i) ? '' : 'disabled'}>Construire (${fmt(houseCost(i))})</button>`);
      a.push(`<button class="btn alt sm" data-act="sell" data-arg="${i}" ${canSell(me.id, i) ? '' : 'disabled'}>Vendre un bâtiment (+${fmt(houseCost(i) / 2)})</button>`);
    }
    if (!st.mortgaged) a.push(`<button class="btn alt sm" data-act="mortgage" data-arg="${i}" ${canMortgage(me.id, i) ? '' : 'disabled'}>Hypothéquer (+${fmt(sp.price / 2)})</button>`);
    else a.push(`<button class="btn alt sm" data-act="unmortgage" data-arg="${i}" ${canUnmortgage(me.id, i) ? '' : 'disabled'}>Lever l'hypothèque (−${fmt(unmortgageCost(i))})</button>`);
    actions = `<div class="row wrap">${a.join('')}</div>`;
    if (sp.type === 'prop' && !ownsGroup(me.id, sp.group)) actions += `<p class="muted small">Pour construire, il faut posséder tout le groupe ${GROUPS[sp.group].name.toLowerCase()}.</p>`;
  }
  openModal(`<div class="deed">${head}<table>${rows}</table></div>
    ${lm ? `<p class="landmark">📍 Lieu emblématique : <b>${esc(lm.name)}</b></p>` : ''}
    <p>${status}</p>${actions}
    <div class="row end"><button class="btn alt" data-act="close">Fermer</button></div>`);
}

function showInfo(i) {
  const sp = SPACES[i];
  const txt = {
    go: `Chaque fois que vous passez ou vous arrêtez ici, vous recevez ${fmt(GO_SALARY)}.`,
    jail: `Pour sortir : faire un double, payer ${fmt(JAIL_FINE)} ou utiliser une carte « Libéré de prison ». Après 3 essais ratés, vous payez et sortez.`,
    parking: 'Une pause bien méritée : il ne se passe rien.',
    gotojail: 'Direction la prison, sans passer par Départ.',
    chance: 'Tirez une carte Coup de bol.',
    chest: 'Tirez une carte Caisse des dépôts.',
    tax: `Payez ${fmt(sp.amount || 0)} à la banque.`,
  }[sp.type] || '';
  openModal(`<h2>${esc(sp.name)}</h2><p>${txt}</p><div class="row end"><button class="btn alt" data-act="close">Fermer</button></div>`);
}

function showRules() {
  openModal(`<h2>📜 Règles</h2>
    <ul class="rules">
      <li>Chaque joueur commence avec ${fmt(START_MONEY)}. Lancez les dés et avancez.</li>
      <li>Sur une propriété libre, vous pouvez l'acheter. Si vous refusez, elle est <b>mise aux enchères</b> : chacun à son tour surenchérit ou se retire, le dernier en lice l'emporte.</li>
      <li>Sur la propriété d'un autre joueur, payez-lui le loyer.</li>
      <li>Possédez <b>tout un groupe de couleur</b> pour doubler le loyer du terrain nu et construire des maisons puis un hôtel (construction équilibrée).</li>
      <li>Les gares : plus vous en avez, plus le loyer monte. Les services : 4× ou 10× le résultat des dés.</li>
      <li>Un double = vous rejouez. Trois doubles d'affilée = prison.</li>
      <li>Passer par Départ rapporte ${fmt(GO_SALARY)}.</li>
      <li>Si vous ne pouvez pas payer : vendez des bâtiments (moitié prix) ou hypothéquez. Sinon c'est la faillite.</li>
      <li>${S && fpOn() ? '<b>Parc gratuit (activé)</b> : les taxes et les amendes (impôts, taxe de luxe, sortie de prison, contraventions) vont dans une cagnotte ; le joueur qui s\'arrête sur Parking gratuit la remporte en entier.</li><li>' : ''}Le dernier joueur encore en jeu gagne. Les propriétés les plus chères : <b>${esc(SPACES[42].name)}</b> et <b>${esc(SPACES[43].name)}</b> !</li>
    </ul>
    <p class="muted small">En 3D : faites glisser pour tourner autour du plateau, molette ou pincement pour zoomer, survolez une case pour voir son monument. La partie est sauvegardée automatiquement.</p>
    <div class="row end"><button class="btn" data-act="close">Compris</button></div>`);
}

function showSettings() {
  const radio = (name, val, label, desc) => `
    <label class="opt"><input type="radio" name="${name}" value="${val}" ${SET[name] === val ? 'checked' : ''}>
      <span><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</span></label>`;
  openModal(`<h2>⚙️ Paramètres</h2>
    <h3>Graphismes</h3>
    <div class="opts">${Object.entries(QUALITY).map(([k, v]) => radio('quality', k, v.label, v.desc)).join('')}</div>
    <h3>Caméra</h3>
    <label class="opt"><input type="checkbox" id="set-follow" ${SET.camFollow ? 'checked' : ''}><span><b>Suivre le pion du joueur actif</b><small>La caméra se centre sur le joueur dont c'est le tour et l'accompagne pendant ses déplacements</small></span></label>
    <h3>Son</h3>
    <label class="slider"><span>🎵 Musique d'ambiance</span><input type="range" id="set-music" min="0" max="100" step="5" value="${SET.music}"><output>${SET.music} %</output></label>
    <label class="slider"><span>🔔 Effets sonores</span><input type="range" id="set-sfx" min="0" max="100" step="5" value="${SET.sfx}"><output>${SET.sfx} %</output></label>
    <label class="opt"><input type="checkbox" id="set-muted" ${SET.muted ? 'checked' : ''}><span><b>Couper tous les sons</b></span></label>
    <h3>Animations</h3>
    <label class="opt"><input type="checkbox" id="set-anim" ${SET.anim ? 'checked' : ''}><span><b>Activer les animations</b><small>Dés, déplacements des pions, cartes, monuments animés</small></span></label>
    <div class="opts row2">${radio('animSpeed', 'normale', 'Vitesse normale')}${radio('animSpeed', 'rapide', 'Rapide')}</div>
    <h3>Vitesse des ordinateurs</h3>
    <div class="opts row3">${radio('botSpeed', 'lente', 'Lente')}${radio('botSpeed', 'normale', 'Normale')}${radio('botSpeed', 'rapide', 'Rapide')}</div>
    <p class="muted small">Si le jeu rame, choisissez « Basse » ou « Plateau 2D » et désactivez les animations.</p>
    <div class="row end"><button class="btn alt" data-act="close">Annuler</button><button class="btn ok" data-act="savesettings">Enregistrer</button></div>`);
}

// les réglages du son s'appliquent immédiatement
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id !== 'set-music' && id !== 'set-sfx') return;
  SET[id === 'set-music' ? 'music' : 'sfx'] = +e.target.value;
  e.target.nextElementSibling.textContent = `${e.target.value} %`;
  saveSettings(); Sound.refresh();
  if (id === 'set-sfx') Sound.sfx('coin');
});
document.addEventListener('change', e => {
  if (e.target.id === 'opt-fp') { SET.freeParking = e.target.checked; saveSettings(); Net.syncBoard(); return; }
  if (e.target.name === 'opt-board') { SET.board = e.target.value; saveSettings(); if (!S) resetRenderer(); Net.syncBoard(); Menu.refresh(); return; }
  if (e.target.id !== 'set-muted') return;
  SET.muted = e.target.checked; saveSettings(); Sound.refresh(); updateSoundBtn();
});
function updateSoundBtn() { const b = $('#btn-sound'); if (b) b.textContent = SET.muted || !SET.music ? '🔇' : '🔊'; }
function updateFollowBtn() { const b = $('#btn-follow'); if (b) { b.classList.toggle('on', !!SET.camFollow); b.title = SET.camFollow ? 'La caméra suit le joueur actif (cliquer pour arrêter)' : 'Suivre le pion du joueur actif'; } }
function toggleMute() { SET.muted = !SET.muted; saveSettings(); Sound.refresh(); updateSoundBtn(); toast(SET.muted ? 'Son coupé' : 'Son activé'); }

async function applySettings() {
  const pick = n => (document.querySelector(`input[name="${n}"]:checked`) || {}).value;
  const oldQ = SET.quality;
  SET.quality = pick('quality') || SET.quality;
  SET.animSpeed = pick('animSpeed') || SET.animSpeed;
  SET.botSpeed = pick('botSpeed') || SET.botSpeed;
  SET.anim = $('#set-anim').checked;
  if ($('#set-follow') && $('#set-follow').checked !== !!SET.camFollow && R && R.setFollow) { R.setFollow($('#set-follow').checked); updateFollowBtn(); }
  if ($('#set-follow')) SET.camFollow = $('#set-follow').checked;
  saveSettings();
  closeModal();
  if (SET.quality !== oldQ && !busy) await resetRenderer();
  else if (SET.quality !== oldQ) { const wait = setInterval(async () => { if (!busy) { clearInterval(wait); await resetRenderer(); render(); } }, 200); }
  render();
}

/* ============================== SAUVEGARDE ============================== */
// une partie sauvegardée par compte
const saveKey = () => `${SAVE_KEY}:${Accounts.currentId() || 'invite'}`;
function save() { try { localStorage.setItem(saveKey(), JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } }
function loadSaved() {
  try { const s = JSON.parse(localStorage.getItem(saveKey())); return s && s.v === 2 && s.players ? s : null; } catch (e) { return null; }
}

/* ============================== ÉVÉNEMENTS ============================== */
const TURN_ACTS = ['roll', 'buy', 'pass', 'end', 'payjail', 'card', 'trade'];
const AUCTION_ACTS = ['bid', 'bidcustom', 'fold'];
const ACTIONS = {
  roll, buy, pass, end: endTurn, payjail: payJail, card: useJailCard,
  quit: askBankrupt, 'quit-yes': confirmBankrupt,
  bid: v => auctionBid(+v),
  bidcustom: () => auctionBid(+$('#bid-custom').value),
  fold: auctionFold,
  trade: () => openTrade(),
  propose: proposeTrade,
  'trade-pick': tradePick,
  'trade-partner': id => openTrade(+id),
  'trade-back': pickTradePartner,
  tacc: () => { closeModal(); if (Net.active) return Net.act('respond', true); execTrade(); render(); },
  tcounter: () => {
    if (Net.active) { const pt = S.pendingTrade; if (pt) openCounter(pt); return; }
    if (trade && trade.offer) openCounter(trade);
  },
  'counter-back': () => {
    const pt = Net.active ? S.pendingTrade : trade && trade.from;
    if (!pt) return closeModal();
    if (!Net.active) trade = { a: pt.a, b: pt.b, offer: pt.offer, round: pt.round, isCounter: pt.isCounter };
    showTradeOffer(pt, !Net.active);
  },
  trej: () => { closeModal(); if (Net.active) return Net.act('respond', false); log(`${S.players[trade.b].name} refuse l'échange.`); render(); },
  deed: i => showDeed(+i),
  inventory: showInventory,
  build: i => propertyOp('build', build, +i),
  sell: i => propertyOp('sell', sellHouse, +i),
  mortgage: i => propertyOp('mortgage', mortgage, +i),
  unmortgage: i => propertyOp('unmortgage', unmortgage, +i),
  rules: showRules,
  settings: showSettings,
  savesettings: applySettings,
  newgame: () => Menu.open('newgame'),
  close: closeModal,
  resetview: () => R && R.resetView && R.resetView(),
  mute: toggleMute,
  sheet: () => { $('#side').classList.toggle('expanded'); },
  follow: () => { if (R && R.setFollow) { R.setFollow(!SET.camFollow); saveSettings(); updateFollowBtn(); if (S) R.follow(S.turn); } },
  topview: () => R && R.topView && R.topView(),
};

function propertyOp(name, fn, i) {
  const owner = S.players[S.props[i].owner];
  if (!localHuman(owner)) return;
  if (Net.active && !Net.isHost()) { Net.act(name, i); closeModal(); return; }
  if (Net.active) Net.act(name, i); else { fn(owner.id, i); render(); }
  showDeed(i);
}

// En ligne, les actions de jeu passent par l'hôte
const NET_SIMPLE = ['roll', 'buy', 'pass', 'end', 'payjail', 'card', 'fold'];
function netRoute(act, arg) {
  if (NET_SIMPLE.includes(act)) { Net.act(act); return true; }
  if (act === 'bid') { Net.act('bid', +arg); return true; }
  if (act === 'bidcustom') { Net.act('bid', +$('#bid-custom').value); return true; }
  return false;
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) {
    if (b.disabled) return;
    const act = b.dataset.act;
    if (TURN_ACTS.includes(act) && (!S || busy || !localHuman(cur()) || S.phase === 'auction')) return;
    if (AUCTION_ACTS.includes(act) && (!S || busy || S.phase !== 'auction' || !localHuman(auctionBidder()))) return;
    if (Net.active && netRoute(act, b.dataset.arg)) return;
    ACTIONS[act]?.(b.dataset.arg);
    return;
  }
  if (e.target.id === 'modal' && !$('#modal').dataset.locked) return closeModal();
  const t = e.target.closest('[data-i]');
  if (t && S) showDeed(+t.dataset.i);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#modal').dataset.locked) closeModal();
  if (e.key === 'Enter' && e.target.id === 'bid-custom' && S && S.phase === 'auction' && localHuman(auctionBidder())) { if (!(Net.active && netRoute('bidcustom'))) ACTIONS.bidcustom(); }
});

/* =============================== DÉMARRAGE =============================== */
Object.assign(ACTIONS, Menu.actions, Net.actions);
updateSoundBtn();
updateFollowBtn();
resetRenderer();
initAccounts().then(() => { Net.connect(); Menu.splash(); });
