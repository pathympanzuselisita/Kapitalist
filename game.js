'use strict';
/* =====================================================================
   LE GRAND JEU DU 95 — jeu de plateau d'achat de propriétés (Val-d'Oise)
   Tout le jeu tient dans ce fichier : configuration, règles, affichage.
   Pour modifier les villes, les prix ou les cartes, éditez la section
   CONFIGURATION ci-dessous.
   ===================================================================== */

/* ============================ CONFIGURATION ============================ */
const START_MONEY = 1500;  // argent de départ
const GO_SALARY = 200;     // reçu en passant par la case Départ
const JAIL_FINE = 50;      // prix pour sortir de prison
const JAIL_POS = 10;

const GROUPS = [
  { name: 'Marron',     color: '#8b5a2b', text: '#fff', house: 50 },
  { name: 'Bleu ciel',  color: '#9fd8f2', text: '#123', house: 50 },
  { name: 'Rose',       color: '#d63c96', text: '#fff', house: 100 },
  { name: 'Orange',     color: '#f39200', text: '#fff', house: 100 },
  { name: 'Rouge',      color: '#e2231a', text: '#fff', house: 150 },
  { name: 'Jaune',      color: '#ffd500', text: '#222', house: 150 },
  { name: 'Vert',       color: '#1fa055', text: '#fff', house: 200 },
  { name: 'Bleu foncé', color: '#1d3f94', text: '#fff', house: 200 },
];

// rent = [terrain nu, 1 maison, 2 maisons, 3 maisons, 4 maisons, hôtel]
const prop = (name, group, price, rent) => ({ type: 'prop', name, group, price, rent });

const SPACES = [
  { type: 'go', name: 'Départ' },
  prop('Sarcelles', 0, 60, [2, 10, 30, 90, 160, 250]),
  { type: 'chest', name: 'Caisse du 95' },
  prop('Garges-lès-Gonesse', 0, 60, [4, 20, 60, 180, 320, 450]),
  { type: 'tax', name: 'Impôts locaux', amount: 200 },
  { type: 'station', name: "Gare de Saint-Ouen-l'Aumône", price: 200 },
  prop('Villiers-le-Bel', 1, 100, [6, 30, 90, 270, 400, 550]),
  { type: 'chance', name: 'Coup de bol' },
  prop('Goussainville', 1, 100, [6, 30, 90, 270, 400, 550]),
  prop('Gonesse', 1, 120, [8, 40, 100, 300, 450, 600]),
  { type: 'jail', name: 'Prison' },
  prop('Argenteuil', 2, 140, [10, 50, 150, 450, 625, 750]),
  { type: 'utility', name: 'Électricité du 95', price: 150, icon: '💡' },
  prop('Bezons', 2, 140, [10, 50, 150, 450, 625, 750]),
  prop('Ermont', 2, 160, [12, 60, 180, 500, 700, 900]),
  { type: 'station', name: "Gare d'Argenteuil", price: 200 },
  prop('Cergy', 3, 180, [14, 70, 200, 550, 750, 950]),
  { type: 'chest', name: 'Caisse du 95' },
  prop('Pontoise', 3, 180, [14, 70, 200, 550, 750, 950]),
  prop('Osny', 3, 200, [16, 80, 220, 600, 800, 1000]),
  { type: 'parking', name: 'Parking gratuit' },
  prop('Franconville', 4, 220, [18, 90, 250, 700, 875, 1050]),
  { type: 'chance', name: 'Coup de bol' },
  prop('Sannois', 4, 220, [18, 90, 250, 700, 875, 1050]),
  prop('Eaubonne', 4, 240, [20, 100, 300, 750, 925, 1100]),
  { type: 'station', name: "Gare d'Ermont-Eaubonne", price: 200 },
  prop('Taverny', 5, 260, [22, 110, 330, 800, 975, 1150]),
  prop('Herblay', 5, 260, [22, 110, 330, 800, 975, 1150]),
  { type: 'utility', name: 'Eau du 95', price: 150, icon: '🚰' },
  prop("L'Isle-Adam", 5, 280, [24, 120, 360, 850, 1025, 1200]),
  { type: 'gotojail', name: 'Allez en prison' },
  prop('Saint-Gratien', 6, 300, [26, 130, 390, 900, 1100, 1275]),
  prop('Soisy-sous-Montmorency', 6, 300, [26, 130, 390, 900, 1100, 1275]),
  { type: 'chest', name: 'Caisse du 95' },
  prop('Enghien-les-Bains', 6, 320, [28, 150, 450, 1000, 1200, 1400]),
  { type: 'station', name: 'Gare de Cergy-Préfecture', price: 200 },
  { type: 'chance', name: 'Coup de bol' },
  prop('La Collégiale', 7, 350, [35, 175, 500, 1100, 1300, 1500]),
  { type: 'tax', name: 'Taxe foncière', amount: 100 },
  prop('Poinca', 7, 400, [50, 200, 600, 1400, 1700, 2000]),
];

const CHANCE = [
  { t: 'Avancez jusqu\'à la case Départ.', f: p => moveTo(p, 0) },
  { t: 'Rendez-vous à Poinca.', f: p => moveTo(p, 39) },
  { t: 'Balade en forêt de Montmorency : avancez jusqu\'à La Collégiale. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 37) },
  { t: 'Rendez-vous à Cergy. Si vous passez par la case Départ, recevez 200 €.', f: p => moveTo(p, 16) },
  { t: 'Prenez le train : avancez jusqu\'à la gare la plus proche. Si elle appartient à un joueur, payez-lui le double du loyer.',
    f: p => moveTo(p, STATIONS.find(x => x > p.pos) ?? STATIONS[0], { doubleRent: true }) },
  { t: 'Bouchon sur l\'A15 ! Reculez de 3 cases.', f: p => { p.pos = (p.pos + 37) % 40; land(p); } },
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
];

const TOKENS = ['🚗', '🐕', '🎩', '🚲', '🥐', '⚽', '🛴', '🐈', '🚀', '🦊'];
const PCOLORS = ['#e63946', '#1d70b8', '#2a9d8f', '#f39c12', '#8e44ad', '#34495e'];
const BOT_DELAY = new URLSearchParams(location.search).has('rapide') ? 40 : 750;
const SAVE_KEY = 'grand-jeu-95-sauvegarde';

/* ============================== OUTILS ============================== */
const STATIONS = [5, 15, 25, 35];
const UTILITIES = [12, 28];
const GROUP_MEMBERS = GROUPS.map((_, g) => SPACES.map((s, i) => i).filter(i => SPACES[i].type === 'prop' && SPACES[i].group === g));

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => `${n.toLocaleString('fr-FR')} €`;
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

/* ============================ RÈGLES DU JEU ============================ */
function newGame(cfg) {
  S = {
    players: cfg.map((c, k) => ({
      id: k, name: c.name, token: c.token, color: PCOLORS[k], bot: c.bot,
      money: START_MONEY, pos: 0, inJail: false, jailTurns: 0, jailCards: [], bankrupt: false, debtTo: -1,
    })),
    props: {}, turn: 0, phase: 'roll', dice: [0, 0], lastTotal: 0, rollId: 0,
    doubles: 0, again: false, log: [], card: null, winner: null,
    decks: { chance: shuffle(CHANCE.map((_, i) => i)), chest: shuffle(CHEST.map((_, i) => i)) },
  };
  SPACES.forEach((sp, i) => { if (isOwnable(sp)) S.props[i] = { owner: -1, houses: 0, mortgaged: false }; });
  log(`Nouvelle partie : ${S.players.map(p => `${p.token} ${p.name}`).join(', ')}.`);
  log(`— Au tour de ${cur().token} ${cur().name}`);
  closeModal();
  render();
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

// Fait payer un joueur (à la banque si toId = -1). L'argent peut passer en négatif :
// le joueur doit alors vendre / hypothéquer, ou faire faillite.
function charge(p, amt, toId = -1) {
  if (amt <= 0) return;
  p.money -= amt;
  if (toId >= 0) S.players[toId].money += amt;
  if (p.money < 0) {
    p.debtTo = toId;
    if (p !== cur()) { // un joueur qui paye hors de son tour règle sa dette immédiatement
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
  log(`🚔 ${p.name} va en prison !`);
}

function passGo(p) { p.money += GO_SALARY; log(`${p.name} passe par Départ et reçoit ${fmt(GO_SALARY)}.`); }

function moveBy(p, n) {
  const np = (p.pos + n) % 40;
  if (np < p.pos) passGo(p);
  p.pos = np;
  land(p);
}

function moveTo(p, target, opts = {}) {
  if (target < p.pos || target === 0) passGo(p);
  p.pos = target;
  land(p, opts);
}

function land(p, opts = {}) {
  const i = p.pos, sp = SPACES[i];
  switch (sp.type) {
    case 'prop': case 'station': case 'utility': {
      const st = S.props[i];
      if (st.owner === -1) { S.phase = 'buy'; return; }
      if (st.owner === p.id) { log(`${p.name} est chez lui/elle à ${sp.name}.`); return; }
      const owner = S.players[st.owner];
      if (st.mortgaged) { log(`${sp.name} est hypothéquée : pas de loyer.`); return; }
      const r = rentFor(i, opts);
      log(`${p.name} paye ${fmt(r)} de loyer à ${owner.name} (${sp.name}).`);
      charge(p, r, owner.id);
      return;
    }
    case 'tax':
      log(`${p.name} paye ${fmt(sp.amount)} (${sp.name}).`);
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
  log(`${type === 'chance' ? '🍀 Coup de bol' : '📦 Caisse du 95'} — ${p.name} : « ${card.t} »`);
  card.f(p);
}

function roll() {
  if (S.phase !== 'roll') return;
  const p = cur();
  if (p.money < 0) return;
  const d1 = rnd6(), d2 = rnd6(), tot = d1 + d2, dbl = d1 === d2;
  S.dice = [d1, d2]; S.lastTotal = tot; S.rollId++; S.card = null; S.phase = 'moving';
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
  if (S.phase !== 'buy') {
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
  S.phase = 'moving';
  finish();
}

function pass() {
  if (S.phase !== 'buy') return;
  log(`${cur().name} n'achète pas ${SPACES[cur().pos].name}.`);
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
    S.winner = left[0].id; S.phase = 'gameover';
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

/* ============================ ÉCHANGES ============================ */
let trade = null;
const tradables = pid => ownedBy(pid).filter(i => SPACES[i].type !== 'prop' || GROUP_MEMBERS[SPACES[i].group].every(j => S.props[j].houses === 0));

function openTrade(partnerId) {
  const p = cur();
  const others = alive().filter(o => o !== p);
  if (!others.length || p.bot) return;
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
  const offer = {
    giveA: [...document.querySelectorAll('.tr-a:checked')].map(x => +x.value),
    giveB: [...document.querySelectorAll('.tr-b:checked')].map(x => +x.value),
    ma: Math.max(0, Math.floor(+$('#tr-ma').value || 0)),
    mb: Math.max(0, Math.floor(+$('#tr-mb').value || 0)),
  };
  if (!offer.giveA.length && !offer.giveB.length && !offer.ma && !offer.mb) return alert('L\'échange est vide.');
  if (offer.ma > A.money) return alert(`${A.name} n'a pas assez d'argent.`);
  if (offer.mb > B.money) return alert(`${B.name} n'a pas assez d'argent.`);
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
  log(`🤝 Échange entre ${A.name} et ${B.name} : ${A.name} donne ${[...o.giveA.map(i => SPACES[i].name), o.ma ? fmt(o.ma) : ''].filter(Boolean).join(', ') || 'rien'} ; ${B.name} donne ${[...o.giveB.map(i => SPACES[i].name), o.mb ? fmt(o.mb) : ''].filter(Boolean).join(', ') || 'rien'}.`);
}

/* ======================= INTELLIGENCE DES ORDIS ======================= */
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

function autoRaise(p) {
  let guard = 200;
  while (p.money < 0 && guard--) {
    const own = ownedBy(p.id);
    const m = own.filter(i => canMortgage(p.id, i))
      .sort((a, b) => (SPACES[a].type === 'prop' && ownsGroup(p.id, SPACES[a].group) ? 1000 : 0) + SPACES[a].price
                    - ((SPACES[b].type === 'prop' && ownsGroup(p.id, SPACES[b].group) ? 1000 : 0) + SPACES[b].price))[0];
    if (m !== undefined && !(SPACES[m].type === 'prop' && ownsGroup(p.id, SPACES[m].group))) { mortgage(p.id, m); continue; }
    const s = own.filter(i => canSell(p.id, i))[0];
    if (s !== undefined) { sellHouse(p.id, s); continue; }
    if (m !== undefined) { mortgage(p.id, m); continue; }
    break;
  }
}

function botManage(p) {
  // lever les hypothèques si riche
  for (const i of ownedBy(p.id)) if (S.props[i].mortgaged && p.money - unmortgageCost(i) > 600) unmortgage(p.id, i);
  // construire en gardant une réserve
  for (let n = 0; n < 30; n++) {
    const c = ownedBy(p.id).filter(i => canBuild(p.id, i) && p.money - houseCost(i) >= 250)
      .sort((a, b) => S.props[a].houses - S.props[b].houses || SPACES[b].price - SPACES[a].price)[0];
    if (c === undefined) break;
    build(p.id, c);
  }
}

function botStep() {
  if (!S || S.phase === 'gameover') return;
  const p = cur();
  if (!p.bot) return;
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
  if (botTimer || !S || S.phase === 'gameover' || !cur().bot) return;
  botTimer = setTimeout(() => { botTimer = null; botStep(); }, BOT_DELAY);
}

/* ============================== AFFICHAGE ============================== */
function gridPos(i) {
  if (i <= 10) return [11, 11 - i];
  if (i < 20) return [11 - (i - 10), 1];
  if (i <= 30) return [1, 1 + (i - 20)];
  return [1 + (i - 30), 11];
}
function sideOf(i) {
  if (i % 10 === 0) return 'corner';
  return i < 10 ? 'bottom' : i < 20 ? 'left' : i < 30 ? 'top' : 'right';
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
    case 'parking': return `<div class="t-icon">🅿️</div><div class="t-big">PARKING</div><div class="t-sub">gratuit</div>`;
    case 'gotojail': return `<div class="t-icon">👮</div><div class="t-big">ALLEZ EN PRISON</div>`;
  }
  return name;
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieHtml = (v, anim) => `<div class="die ${anim ? 'rolling' : ''}">${[...Array(9)].map((_, k) => `<span class="${(PIPS[v] || []).includes(k) ? 'pip' : ''}"></span>`).join('')}</div>`;
let lastAnimRoll = -1;

function renderBoard() {
  let h = '';
  SPACES.forEach((sp, i) => {
    const [r, c] = gridPos(i);
    const st = S && S.props[i];
    const owner = st && st.owner >= 0 ? S.players[st.owner] : null;
    let cls = `tile ${sideOf(i)} t-${sp.type}`;
    let style = `grid-row:${r};grid-column:${c};`;
    if (owner) { cls += ' owned'; style += `--owner:${owner.color};`; }
    if (st && st.mortgaged) cls += ' mortgaged';
    if (S && cur().pos === i && S.phase !== 'gameover') cls += ' here';
    let inner = '';
    if (sp.type === 'prop') {
      const hs = st ? st.houses : 0;
      inner += `<div class="bar" style="background:${GROUPS[sp.group].color}">${hs === 5 ? '<i class="hotel"></i>' : '<i class="house"></i>'.repeat(hs)}</div>`;
    }
    inner += `<div class="t-body">${tileBody(sp)}</div>`;
    if (S) {
      const toks = S.players.filter(p => !p.bankrupt && p.pos === i);
      if (toks.length) inner += `<div class="tokens">${toks.map(p => `<span class="tok ${p.inJail ? 'jailed' : ''} ${p.id === S.turn ? 'cur' : ''}" style="--c:${p.color}" title="${esc(p.name)}">${p.token}</span>`).join('')}</div>`;
    }
    h += `<div class="${cls}" style="${style}" data-i="${i}" title="${esc(sp.name)}">${inner}</div>`;
  });

  const anim = S && S.rollId !== lastAnimRoll;
  if (S) lastAnimRoll = S.rollId;
  const dice = S && S.dice[0] ? `<div class="dice">${dieHtml(S.dice[0], anim)}${dieHtml(S.dice[1], anim)}</div>` : '';
  const card = S && S.card ? `<div class="card ${S.card.type}"><div class="card-h">${S.card.type === 'chance' ? '🍀 Coup de bol' : '📦 Caisse du 95'}</div><p>${esc(S.card.text)}</p></div>` : '';
  h += `<div id="center">
    <div class="logo"><span class="l1">Le Grand Jeu</span><span class="l2">du 95</span><span class="l3">Val-d'Oise</span></div>
    ${dice}${card}
  </div>`;
  $('#board').innerHTML = h;
}

function renderPlayers() {
  $('#players').innerHTML = `<h2>Joueurs</h2>` + S.players.map(p => `
    <div class="pl ${p.id === S.turn && S.phase !== 'gameover' ? 'active' : ''} ${p.bankrupt ? 'out' : ''} ${S.winner === p.id ? 'winner' : ''}" style="--c:${p.color}">
      <div class="pl-head">
        <span class="tok">${p.token}</span>
        <b class="pl-name">${esc(p.name)}</b>${p.bot ? '<span class="tag">🤖 ordi</span>' : ''}
        <span class="money ${p.money < 0 ? 'neg' : ''}">${p.bankrupt ? 'faillite' : fmt(p.money)}</span>
      </div>
      <div class="pl-props">
        ${ownedBy(p.id).map(i => `<span class="chip ${S.props[i].mortgaged ? 'mort' : ''}" style="--g:${colorOf(i)}" data-i="${i}" title="${esc(SPACES[i].name)}">${S.props[i].houses ? (S.props[i].houses === 5 ? 'H' : S.props[i].houses) : ''}</span>`).join('')}
        ${p.inJail ? '<span class="tag">🔒 en prison</span>' : ''}
        ${p.jailCards.length ? `<span class="tag">🎫 libéré ×${p.jailCards.length}</span>` : ''}
      </div>
    </div>`).join('');
}

function renderControls() {
  const p = cur(), el = $('#controls');
  if (S.phase === 'gameover') {
    const w = S.players[S.winner];
    el.innerHTML = `<div class="turn-title">🏆 ${w.token} ${esc(w.name)} a gagné !</div>
      <div class="row"><button class="btn ok" data-act="newgame">Nouvelle partie</button></div>`;
    return;
  }
  let h = `<div class="turn-title" style="--c:${p.color}"><span class="tok">${p.token}</span> Au tour de <b>${esc(p.name)}</b></div>`;
  if (p.bot) {
    el.innerHTML = h + `<p class="muted">L'ordinateur joue…</p>`;
    return;
  }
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
    h += `<p>Vous êtes sur <b>${esc(sp.name)}</b>, libre. Prix : <b>${fmt(sp.price)}</b>.</p>`;
    B.push(`<button class="btn ok" data-act="buy" ${p.money < sp.price ? 'disabled' : ''}>Acheter</button>`);
    B.push(`<button class="btn alt" data-act="pass">Ne pas acheter</button>`);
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

function render() {
  renderBoard();
  if (S) { renderPlayers(); renderControls(); renderLog(); save(); scheduleBot(); }
}

/* ============================== FENÊTRES ============================== */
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
  const me = cur();
  if (owner && owner === me && !me.bot && S.phase !== 'gameover') {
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
    chest: 'Tirez une carte Caisse du 95.',
    tax: `Payez ${fmt(sp.amount || 0)} à la banque.`,
  }[sp.type] || '';
  openModal(`<h2>${esc(sp.name)}</h2><p>${txt}</p><div class="row end"><button class="btn alt" data-act="close">Fermer</button></div>`);
}

function showRules() {
  openModal(`<h2>📜 Règles</h2>
    <ul class="rules">
      <li>Chaque joueur commence avec ${fmt(START_MONEY)}. Lancez les dés et avancez.</li>
      <li>Sur une propriété libre, vous pouvez l'acheter. Sinon, payez le loyer à son propriétaire.</li>
      <li>Possédez <b>tout un groupe de couleur</b> pour doubler le loyer du terrain nu et pouvoir construire des maisons puis un hôtel (construction équilibrée).</li>
      <li>Les gares : plus vous en avez, plus le loyer monte. Les services : 4× ou 10× le résultat des dés.</li>
      <li>Un double = vous rejouez. Trois doubles d'affilée = prison.</li>
      <li>Passer par Départ rapporte ${fmt(GO_SALARY)}.</li>
      <li>Si vous ne pouvez pas payer : vendez des bâtiments (moitié prix) ou hypothéquez. Sinon c'est la faillite.</li>
      <li>Le dernier joueur encore en jeu gagne.</li>
      <li>Les propriétés les plus chères : <b>La Collégiale</b> et <b>Poinca</b> !</li>
    </ul>
    <p class="muted small">La partie est sauvegardée automatiquement dans ce navigateur.</p>
    <div class="row end"><button class="btn" data-act="close">Compris</button></div>`);
}

/* --- Écran de création de partie --- */
let setupRows = [
  { name: 'Joueur 1', token: TOKENS[0], bot: false },
  { name: 'Ordi 1', token: TOKENS[1], bot: true },
];
function readSetup() {
  setupRows = [...document.querySelectorAll('.srow')].map(r => ({
    token: r.querySelector('.s-tok').value,
    name: r.querySelector('.s-name').value.trim() || 'Joueur',
    bot: r.querySelector('.s-type').value === 'b',
  }));
}
function openSetup() {
  const saved = !S ? loadSaved() : null;
  const resume = saved && saved.phase !== 'gameover';
  openModal(`
    <h2>🎲 Nouvelle partie</h2>
    <p class="muted">De 2 à 6 joueurs, humains ou ordinateurs, sur le même écran.</p>
    <div id="setup-rows">${setupRows.map((r, k) => `
      <div class="srow">
        <select class="s-tok" aria-label="Pion">${TOKENS.map(t => `<option ${t === r.token ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <input class="s-name" maxlength="16" value="${esc(r.name)}" aria-label="Nom">
        <select class="s-type" aria-label="Type"><option value="h">Humain</option><option value="b" ${r.bot ? 'selected' : ''}>Ordinateur</option></select>
        <button class="btn alt sm" data-act="delrow" data-arg="${k}" ${setupRows.length <= 2 ? 'disabled' : ''} aria-label="Retirer">✕</button>
      </div>`).join('')}
    </div>
    <div class="row"><button class="btn alt sm" data-act="addrow" ${setupRows.length >= 6 ? 'disabled' : ''}>+ Ajouter un joueur</button></div>
    <div class="row end">
      ${S ? '<button class="btn alt" data-act="close">Annuler</button>' : ''}
      ${resume ? '<button class="btn alt" data-act="resume">Reprendre la partie sauvegardée</button>' : ''}
      <button class="btn ok" data-act="start">Commencer</button>
    </div>`, !S);
}

/* ============================ SAUVEGARDE ============================ */
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } }
function loadSaved() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.players ? s : null; } catch (e) { return null; }
}

/* ============================ ÉVÉNEMENTS ============================ */
const HUMAN_TURN_ACTS = ['roll', 'buy', 'pass', 'end', 'payjail', 'card', 'trade', 'bankrupt'];
const ACTIONS = {
  roll, buy, pass, end: endTurn, payjail: payJail, card: useJailCard, bankrupt: humanBankrupt,
  trade: () => openTrade(),
  propose: proposeTrade,
  tacc: () => { execTrade(); closeModal(); render(); },
  trej: () => { log(`${S.players[trade.b].name} refuse l'échange.`); closeModal(); render(); },
  deed: i => showDeed(+i),
  build: i => { build(cur().id, +i); render(); showDeed(+i); },
  sell: i => { sellHouse(cur().id, +i); render(); showDeed(+i); },
  mortgage: i => { mortgage(cur().id, +i); render(); showDeed(+i); },
  unmortgage: i => { unmortgage(cur().id, +i); render(); showDeed(+i); },
  rules: showRules,
  newgame: openSetup,
  close: closeModal,
  addrow: () => {
    readSetup();
    const used = setupRows.map(r => r.token);
    setupRows.push({ name: `Joueur ${setupRows.length + 1}`, token: TOKENS.find(t => !used.includes(t)), bot: false });
    openSetup();
  },
  delrow: k => { readSetup(); setupRows.splice(+k, 1); openSetup(); },
  start: () => {
    readSetup();
    if (new Set(setupRows.map(r => r.token)).size !== setupRows.length) return alert('Chaque joueur doit avoir un pion différent.');
    if (S && S.phase !== 'gameover' && !confirm('Abandonner la partie en cours ?')) return;
    newGame(setupRows);
  },
  resume: () => { S = loadSaved(); closeModal(); render(); },
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) {
    if (b.disabled) return;
    const act = b.dataset.act;
    if (HUMAN_TURN_ACTS.includes(act) && (!S || cur().bot)) return;
    ACTIONS[act]?.(b.dataset.arg);
    return;
  }
  if (e.target.id === 'modal' && !$('#modal').dataset.locked) return closeModal();
  const t = e.target.closest('[data-i]');
  if (t && S) showDeed(+t.dataset.i);
});
document.addEventListener('change', e => { if (e.target.id === 'tr-partner') openTrade(e.target.value); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').dataset.locked) closeModal(); });

/* ============================== DÉMARRAGE ============================== */
renderBoard();
openSetup();
