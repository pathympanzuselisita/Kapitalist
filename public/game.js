'use strict';
/* =====================================================================
   KAPITALIST — règles, enchères, ordinateurs, interface.
   Les villes et prix sont dans config.js, le plateau 3D dans board3d.js.
   ===================================================================== */

/* =============================== CARTES =============================== */
const CHANCE = [
  { t: 'Avancez jusqu\'à la case Départ.', f: p => moveTo(p, 0) },
  { t: 'Rendez-vous à Poinca.', f: p => moveTo(p, 43) },
  { t: 'Balade en forêt de Montmorency : avancez jusqu\'à La Collégiale. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 42) },
  { t: 'Rendez-vous à Cergy. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 23) },
  { t: 'Cueillette de poires : rendez-vous à Groslay. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 14) },
  { t: 'Prenez le RER : avancez jusqu\'à la gare la plus proche. Si elle appartient à un joueur, payez-lui le double du loyer.',
    f: p => moveTo(p, STATIONS.find(x => x > p.pos) ?? STATIONS[0], { doubleRent: true }) },
  { t: 'Bouchon sur l\'A15 ! Reculez de 3 cases.', f: p => moveBack(p, 3) },
  { t: 'Contrôle sans ticket dans le RER : allez directement en prison.', f: p => goJail(p) },
  { t: 'Libéré de prison ! Cette carte peut être conservée.', keep: true, f: () => {} },
  { t: 'Amende pour stationnement gênant à Enghien : payez 20 €.', f: p => charge(p, 20) },
  { t: 'Excès de vitesse sur la N184 : payez 15 €.', f: p => charge(p, 15) },
  { t: 'Vous gagnez le tournoi de pétanque de Taverny : recevez 100 €.', f: p => gain(p, 100) },
  { t: 'Votre placement rapporte : recevez 50 €.', f: p => gain(p, 50) },
  { t: 'Ravalement de façade obligatoire : payez 25 € par maison et 100 € par hôtel.', f: p => repairs(p, 25, 100) },
  { t: 'Vous organisez la fête des voisins : payez 50 € à chaque joueur.', f: p => alive().filter(o => o !== p).forEach(o => charge(p, 50, o.id)) },
];

const CHEST = [
  { t: 'Erreur de la banque en votre faveur : recevez 200 €.', f: p => gain(p, 200) },
  { t: 'Consultation chez le médecin : payez 50 €.', f: p => charge(p, 50) },
  { t: 'Vous vendez vos légumes au marché de Pontoise : recevez 50 €.', f: p => gain(p, 50) },
  { t: 'Libéré de prison ! Cette carte peut être conservée.', keep: true, f: () => {} },
  { t: 'Allez en prison. Ne passez pas par la case Départ.', f: p => goJail(p) },
  { t: 'C\'est votre anniversaire : chaque joueur vous offre 10 €.', f: p => alive().filter(o => o !== p).forEach(o => charge(o, 10, p.id)) },
  { t: 'Remboursement des impôts : recevez 20 €.', f: p => gain(p, 20) },
  { t: 'Votre assurance vie arrive à échéance : recevez 100 €.', f: p => gain(p, 100) },
  { t: 'Frais de scolarité : payez 50 €.', f: p => charge(p, 50) },
  { t: 'Vous héritez de 100 €.', f: p => gain(p, 100) },
  { t: '2e prix au concours de cuisine de Sannois : recevez 10 €.', f: p => gain(p, 10) },
  { t: 'Travaux de voirie : payez 40 € par maison et 115 € par hôtel.', f: p => repairs(p, 40, 115) },
  { t: 'Retournez à la case Départ et recevez 200 €.', f: p => moveTo(p, 0) },
  { t: 'Cotisation au club de foot d\'Argenteuil : payez 100 €.', f: p => charge(p, 100) },
  { t: 'Vous vendez vos bibelots à la brocante de L\'Isle-Adam : recevez 25 €.', f: p => gain(p, 25) },
  { t: 'Vous gagnez au casino d\'Enghien : recevez 150 €.', f: p => gain(p, 150) },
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
const SET = Object.assign({ quality: null, anim: true, animSpeed: 'normale', botSpeed: 'normale', music: 40, sfx: 60, muted: false }, loadSettings());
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
function newGame(cfg) {
  S = {
    v: 2,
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

function gain(p, amt) { p.money += amt; }

// Fait payer un joueur (à la banque si toId = -1). L'argent peut devenir négatif :
// le joueur doit alors vendre / hypothéquer, ou faire faillite.
function charge(p, amt, toId = -1) {
  if (amt <= 0) return;
  p.money -= amt;
  if (toId >= 0) S.players[toId].money += amt;
  if (p.money < 0) {
    p.debtTo = toId;
    if (p !== cur()) { // un joueur qui paye hors de son tour règle sa dette tout de suite
      autoRaise(p);
      if (p.money < 0) bankrupt(p);
    }
  }
}

function repairs(p, perHouse, perHotel) {
  let total = 0;
  ownedBy(p.id).forEach(i => { const h = S.props[i].houses; total += h === 5 ? perHotel : h * perHouse; });
  if (total) { log(`${p.name} paye ${fmt(total)} de travaux.`); charge(p, total); }
  else log(`${p.name} n'a aucun bâtiment : rien à payer.`);
}

function goJail(p) {
  p.pos = JAIL_POS; p.inJail = true; p.jailTurns = 0; S.again = false;
  fx({ t: 'jump', pid: p.id, to: JAIL_POS });
  log(`🚔 ${p.name} va en prison !`);
}

function passGo(p) { p.money += GO_SALARY; log(`${p.name} passe par Départ et reçoit ${fmt(GO_SALARY)}.`); }

function walkPath(from, steps, dir = 1) {
  const path = [];
  for (let k = 1; k <= steps; k++) path.push((from + dir * k + N_SPACES * 4) % N_SPACES);
  return path;
}

function moveBy(p, n) {
  const np = (p.pos + n) % N_SPACES;
  fx({ t: 'walk', pid: p.id, path: walkPath(p.pos, n) });
  if (np < p.pos) passGo(p);
  p.pos = np;
  land(p);
}

function moveTo(p, target, opts = {}) {
  const steps = (target - p.pos + N_SPACES) % N_SPACES || N_SPACES;
  fx({ t: 'walk', pid: p.id, path: walkPath(p.pos, steps) });
  if (target < p.pos || target === 0) passGo(p);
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
      fx({ t: 'money', pid: p.id, amount: -r });
      charge(p, r, owner.id);
      return;
    }
    case 'tax':
      log(`${p.name} paye ${fmt(sp.amount)} (${sp.name}).`);
      fx({ t: 'money', pid: p.id, amount: -sp.amount });
      charge(p, sp.amount);
      return;
    case 'chance': drawCard('chance', p); return;
    case 'chest': drawCard('chest', p); return;
    case 'gotojail': goJail(p); return;
    default: return;
  }
}

function drawCard(type, p) {
  const deck = S.decks[type];
  const idx = deck.shift();
  const card = (type === 'chance' ? CHANCE : CHEST)[idx];
  if (card.keep) p.jailCards.push({ type, idx }); else deck.push(idx);
  S.card = { type, text: card.t };
  fx({ t: 'card', type, text: card.t, pid: p.id });
  log(`${type === 'chance' ? '🍀 Coup de bol' : '📦 Caisse des dépôts'} — ${p.name} : « ${card.t} »`);
  card.f(p);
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
      charge(p, JAIL_FINE);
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
  if (cur().bankrupt) return nextTurn();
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
    S.props[A.i].owner = w.id;
    log(`🏷️ ${w.name} remporte ${sp.name} aux enchères pour ${fmt(A.bid)} !`);
    fx({ t: 'sound', name: 'buy' });
  } else log(`Personne n'a enchéri : ${sp.name} reste à vendre.`);
  S.auction = null;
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
  log(`🏠 ${p.name} construit ${st.houses === 5 ? 'un hôtel' : 'une maison'} à ${SPACES[i].name}.`);
}
function sellHouse(pid, i) {
  if (!canSell(pid, i)) return;
  const p = S.players[pid], st = S.props[i];
  st.houses--; p.money += houseCost(i) / 2;
  log(`${p.name} revend un bâtiment à ${SPACES[i].name} (+${fmt(houseCost(i) / 2)}).`);
}
function mortgage(pid, i) {
  if (!canMortgage(pid, i)) return;
  const p = S.players[pid];
  S.props[i].mortgaged = true; p.money += SPACES[i].price / 2;
  log(`${p.name} hypothèque ${SPACES[i].name} (+${fmt(SPACES[i].price / 2)}).`);
}
function unmortgage(pid, i) {
  if (!canUnmortgage(pid, i)) return;
  const p = S.players[pid];
  S.props[i].mortgaged = false; p.money -= unmortgageCost(i);
  log(`${p.name} lève l'hypothèque de ${SPACES[i].name} (−${fmt(unmortgageCost(i))}).`);
}

/* --- Faillite --- */
function bankrupt(p) {
  if (p.bankrupt) return;
  for (const i of ownedBy(p.id)) { // les bâtiments sont revendus à la banque
    const st = S.props[i];
    if (st.houses) { p.money += st.houses * houseCost(i) / 2; st.houses = 0; }
  }
  const cred = p.debtTo >= 0 && !S.players[p.debtTo].bankrupt ? S.players[p.debtTo] : null;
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
  }
}

function humanBankrupt() {
  const p = cur();
  if (p.money >= 0) return;
  if (!confirm(`${p.name}, déclarer faillite ? Vous serez éliminé(e) de la partie.`)) return;
  bankrupt(p);
  finish();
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

function openTrade(partnerId) {
  const p = cur();
  const others = alive().filter(o => o !== p);
  if (!others.length || !localHuman(p)) return;
  const b = partnerId !== undefined ? +partnerId : (trade && trade.a === p.id && others.some(o => o.id === trade.b) ? trade.b : others[0].id);
  trade = { a: p.id, b };
  const A = p, B = S.players[b];
  const list = (pid, cls) => tradables(pid).map(i => `
    <label class="tr-item"><input type="checkbox" class="${cls}" value="${i}">
      <span class="chip" style="--g:${colorOf(i)}"></span>${esc(SPACES[i].name)}${S.props[i].mortgaged ? ' <small>(hyp.)</small>' : ''}</label>`).join('') || '<p class="muted">Aucune propriété échangeable.</p>';
  openModal(`
    <h2>🤝 Proposer un échange</h2>
    <label class="field">Avec : <select id="tr-partner">${others.map(o => `<option value="${o.id}" ${o.id === b ? 'selected' : ''}>${o.token} ${esc(o.name)}${o.bot ? ' 🤖' : ''}</option>`).join('')}</select></label>
    <div class="trade-cols">
      <div><h3>${A.token} ${esc(A.name)} donne</h3>${list(A.id, 'tr-a')}
        <label class="field">Argent : <input type="number" id="tr-ma" min="0" max="${Math.max(0, A.money)}" value="0" step="10"></label></div>
      <div><h3>${B.token} ${esc(B.name)} donne</h3>${list(B.id, 'tr-b')}
        <label class="field">Argent : <input type="number" id="tr-mb" min="0" max="${Math.max(0, B.money)}" value="0" step="10"></label></div>
    </div>
    <p class="muted small">Les terrains d'un groupe avec des maisons ne peuvent pas être échangés.</p>
    <div class="row end"><button class="btn alt" data-act="close">Annuler</button><button class="btn ok" data-act="propose">Proposer</button></div>`);
}

function proposeTrade() {
  const A = S.players[trade.a], B = S.players[trade.b];
  const offer = readOffer();
  if (!offer.giveA.length && !offer.giveB.length && !offer.ma && !offer.mb) return alert('L\'échange est vide.');
  if (offer.ma > A.money) return alert(`${A.name} n'a pas assez d'argent.`);
  if (offer.mb > B.money) return alert(`${B.name} n'a pas assez d'argent.`);
  if (Net.active) { // en ligne : l'hôte vérifie, l'autre joueur répond sur son appareil
    Net.act('propose', { b: trade.b, offer });
    openModal(`<h2>🤝 Proposition envoyée</h2>${describeOffer(A, B, offer)}<p class="muted">${B.bot ? 'L\'ordinateur répond tout de suite.' : `En attente de la réponse de ${esc(B.name)}…`}</p>
      <div class="row end"><button class="btn" data-act="close">OK</button></div>`);
    return;
  }
  localTrade(A, B, offer);
}
function readOffer() {
  return {
    giveA: [...document.querySelectorAll('.tr-a:checked')].map(x => +x.value),
    giveB: [...document.querySelectorAll('.tr-b:checked')].map(x => +x.value),
    ma: Math.max(0, Math.floor(+$('#tr-ma').value || 0)),
    mb: Math.max(0, Math.floor(+$('#tr-mb').value || 0)),
  };
}
function localTrade(A, B, offer) {
  trade.offer = offer;
  const summary = describeOffer(A, B, offer);
  if (B.bot) {
    const ok = botAcceptsTrade(B, A, offer);
    if (ok) execTrade();
    else log(`${B.name} refuse l'échange proposé par ${A.name}.`);
    openModal(`<h2>${ok ? '✅ Échange accepté' : '❌ Échange refusé'}</h2>${summary}
      <div class="row end"><button class="btn" data-act="close">OK</button></div>`);
    render();
  } else {
    openModal(`<h2>🤝 ${B.token} ${esc(B.name)}, acceptez-vous ?</h2>${summary}
      <p class="muted">Passez l'appareil à ${esc(B.name)}.</p>
      <div class="row end"><button class="btn danger" data-act="trej">Refuser</button><button class="btn ok" data-act="tacc">Accepter</button></div>`);
  }
}

function describeOffer(A, B, o) {
  const items = (props, m) => [...props.map(i => esc(SPACES[i].name)), m ? fmt(m) : null].filter(Boolean).join(', ') || 'rien';
  return `<p><b>${esc(A.name)}</b> donne : ${items(o.giveA, o.ma)}<br><b>${esc(B.name)}</b> donne : ${items(o.giveB, o.mb)}</p>`;
}

function execTrade() {
  const { a, b, offer: o } = trade;
  const A = S.players[a], B = S.players[b];
  o.giveA.forEach(i => { S.props[i].owner = b; });
  o.giveB.forEach(i => { S.props[i].owner = a; });
  A.money += o.mb - o.ma; B.money += o.ma - o.mb;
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

async function resetRenderer() {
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
  try {
    R = use3D ? Board3D : Board2D;
    await R.init(el, SET.quality);
  } catch (e) {
    console.warn(e);
    if (R) try { R.dispose(); } catch (e2) { /* ignoré */ }
    el.innerHTML = '';
    R = Board2D; await R.init(el);
    toast('Le plateau 3D n\'est pas disponible sur cet appareil : affichage en 2D.');
  }
  $('#view-btns').hidden = !R.is3D;
  if (R.setCinematic) R.setCinematic(document.body.classList.contains('in-menu'));
  if (S) R.sync();
}

function render() {
  if (!S) return;
  if (busy) return;
  if (Net.active && Net.isHost()) Net.pushState(FX.slice());
  if (FX.length && SET.anim && R) { playFX(); return; }
  FX.forEach(e => { if (e.t === 'sound') Sound.sfx(e.name); else if (e.t === 'dice') Sound.sfx('dice'); });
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
  renderPlayers(); renderControls(); renderLog();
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
      else if (e.t === 'walk') await R.walk(e.pid, e.path);
      else if (e.t === 'jump') { Sound.sfx(e.to === JAIL_POS ? 'jail' : 'card'); await R.jump(e.pid, e.to); }
      else if (e.t === 'card') await showCard(e.type, e.text, !localHuman(S.players[e.pid]));
      else if (e.t === 'money') { Sound.sfx(e.amount < 0 ? 'pay' : 'coin'); floatMoney(e.pid, e.amount); }
      else if (e.t === 'sound') Sound.sfx(e.name);
    }
  } catch (err) { console.error(err); FX.length = 0; }
  busy = false;
  fullRender();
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

function floatMoney(pid, amount) {
  const p = S.players[pid];
  const el = document.createElement('div');
  el.className = `money-fx ${amount < 0 ? 'neg' : ''}`;
  el.style.setProperty('--c', p.color);
  el.textContent = `${p.token} ${amount > 0 ? '+' : '−'}${fmt(Math.abs(amount))}`;
  $('#fx-layer').appendChild(el);
  setTimeout(() => el.remove(), 1600);
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

const miniDie = v => `<span class="mini-die">${[...Array(9)].map((_, k) => `<i class="${(PIPS[v] || []).includes(k) ? 'pip' : ''}"></i>`).join('')}</span>`;

function renderPlayers() {
  $('#players').innerHTML = `<h2>Joueurs</h2>` + S.players.map(p => `
    <div class="pl ${p.id === S.turn && S.phase !== 'gameover' ? 'active' : ''} ${p.bankrupt ? 'out' : ''} ${S.winner === p.id ? 'winner' : ''}" style="--c:${p.color}">
      <div class="pl-head">
        <span class="tok">${p.token}</span>${p.photo ? avatarFor(p, 'pl-photo') : ''}
        <b class="pl-name">${esc(p.name)}</b>${p.bot ? '<span class="tag">🤖 ordi</span>' : ''}${netTags(p)}
        <span class="money ${p.money < 0 ? 'neg' : ''}">${p.bankrupt ? 'faillite' : fmt(p.money)}</span>
      </div>
      <div class="pl-props">
        ${ownedBy(p.id).map(i => `<span class="chip ${S.props[i].mortgaged ? 'mort' : ''}" style="--g:${colorOf(i)}" data-i="${i}" title="${esc(SPACES[i].name)}">${S.props[i].houses ? (S.props[i].houses === 5 ? 'H' : S.props[i].houses) : ''}</span>`).join('')}
        ${p.inJail ? '<span class="tag">🔒 en prison</span>' : ''}
        ${p.jailCards.length ? `<span class="tag">🎫 libéré ×${p.jailCards.length}</span>` : ''}
      </div>
    </div>`).join('');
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
      <div><small>🔨 Enchères</small><b>${esc(sp.name)}</b><small>Prix affiché ${fmt(sp.price)}</small></div></div>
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
  if (S.card) h += `<div class="last-card ${S.card.type}">${S.card.type === 'chance' ? '🍀' : '📦'} ${esc(S.card.text)}</div>`;
  if (!localHuman(p)) { el.innerHTML = h + `<p class="muted">${p.bot ? 'L\'ordinateur joue…' : `En attente de ${p.token} ${esc(p.name)}…`}</p>`; return; }
  const B = [];
  if (p.money < 0) {
    h += `<p class="warn">⚠️ Vous devez ${fmt(-p.money)}. Vendez des maisons ou hypothéquez (cliquez sur vos propriétés), sinon déclarez faillite.</p>`;
    B.push(`<button class="btn danger" data-act="bankrupt">Déclarer faillite</button>`);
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
      <button class="btn alt sm" data-act="trade" ${alive().length < 2 ? 'disabled' : ''}>🤝 Échanger</button>
      <span class="muted small">Cliquez sur une case pour construire ou hypothéquer.</span>
    </div>`;
}

function renderLog() {
  $('#log').innerHTML = `<h2>Journal</h2><ul>${S.log.slice(0, 80).map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
}

/* =============================== FENÊTRES =============================== */
function openModal(html, locked = false) {
  $('#modal-box').innerHTML = html;
  $('#modal').classList.remove('hidden');
  $('#modal').dataset.locked = locked ? '1' : '';
}
function closeModal() { $('#modal').classList.add('hidden'); }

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
      <li>Le dernier joueur encore en jeu gagne. Les propriétés les plus chères : <b>La Collégiale</b> et <b>Poinca</b> !</li>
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
  if (e.target.id !== 'set-muted') return;
  SET.muted = e.target.checked; saveSettings(); Sound.refresh(); updateSoundBtn();
});
function updateSoundBtn() { const b = $('#btn-sound'); if (b) b.textContent = SET.muted || !SET.music ? '🔇' : '🔊'; }
function toggleMute() { SET.muted = !SET.muted; saveSettings(); Sound.refresh(); updateSoundBtn(); toast(SET.muted ? 'Son coupé' : 'Son activé'); }

async function applySettings() {
  const pick = n => (document.querySelector(`input[name="${n}"]:checked`) || {}).value;
  const oldQ = SET.quality;
  SET.quality = pick('quality') || SET.quality;
  SET.animSpeed = pick('animSpeed') || SET.animSpeed;
  SET.botSpeed = pick('botSpeed') || SET.botSpeed;
  SET.anim = $('#set-anim').checked;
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
const TURN_ACTS = ['roll', 'buy', 'pass', 'end', 'payjail', 'card', 'trade', 'bankrupt'];
const AUCTION_ACTS = ['bid', 'bidcustom', 'fold'];
const ACTIONS = {
  roll, buy, pass, end: endTurn, payjail: payJail, card: useJailCard, bankrupt: humanBankrupt,
  bid: v => auctionBid(+v),
  bidcustom: () => auctionBid(+$('#bid-custom').value),
  fold: auctionFold,
  trade: () => openTrade(),
  propose: proposeTrade,
  tacc: () => { closeModal(); if (Net.active) return Net.act('respond', true); execTrade(); render(); },
  trej: () => { closeModal(); if (Net.active) return Net.act('respond', false); log(`${S.players[trade.b].name} refuse l'échange.`); render(); },
  deed: i => showDeed(+i),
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
  if (act === 'bankrupt') { if (confirm('Déclarer faillite ? Vous serez éliminé(e) de la partie.')) Net.act('bankrupt'); return true; }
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
document.addEventListener('change', e => { if (e.target.id === 'tr-partner') openTrade(e.target.value); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#modal').dataset.locked) closeModal();
  if (e.key === 'Enter' && e.target.id === 'bid-custom' && S && S.phase === 'auction' && localHuman(auctionBidder())) { if (!(Net.active && netRoute('bidcustom'))) ACTIONS.bidcustom(); }
});

/* =============================== DÉMARRAGE =============================== */
Object.assign(ACTIONS, Menu.actions, Net.actions);
updateSoundBtn();
resetRenderer();
initAccounts().then(() => { Net.connect(); Menu.splash(); });
