'use strict';
/* =====================================================================
   KAPITALIST — CONFIGURATION
   Villes, prix, loyers, lieux emblématiques et géométrie du plateau.
   Modifiez ce fichier pour personnaliser le jeu.
   ===================================================================== */

const START_MONEY = 1500;  // argent de départ
const GO_SALARY = 200;     // reçu en passant par la case Départ
const JAIL_FINE = 50;      // prix pour sortir de prison

const GROUPS = [
  { name: 'Marron',     color: '#8b5a2b', text: '#fff', house: 50 },
  { name: 'Bleu ciel',  color: '#9fd8f2', text: '#123', house: 50 },
  { name: 'Violet',     color: '#7b3fa0', text: '#fff', house: 100 },
  { name: 'Rose',       color: '#d63c96', text: '#fff', house: 100 },
  { name: 'Orange',     color: '#f39200', text: '#fff', house: 100 },
  { name: 'Rouge',      color: '#e2231a', text: '#fff', house: 150 },
  { name: 'Jaune',      color: '#ffd500', text: '#222', house: 150 },
  { name: 'Vert',       color: '#1fa055', text: '#fff', house: 200 },
  { name: 'Bleu foncé', color: '#1d3f94', text: '#fff', house: 200 },
];

// rent = [terrain nu, 1 maison, 2 maisons, 3 maisons, 4 maisons, hôtel]
const prop = (name, group, price, rent) => ({ type: 'prop', name, group, price, rent });
const CHANCE_SP = { type: 'chance', name: 'Coup de bol' };
const CHEST_SP = { type: 'chest', name: 'Caisse des dépôts' };

// 44 cases : 4 coins + 10 cases par côté — plateau Val-d'Oise
const SPACES_95 = [
  /* 0 */ { type: 'go', name: 'Départ' },
  /* 1 */ prop('Sarcelles', 0, 60, [2, 10, 30, 90, 160, 250]),
  /* 2 */ CHEST_SP,
  /* 3 */ prop('Garges-lès-Gonesse', 0, 60, [4, 20, 60, 180, 320, 450]),
  /* 4 */ { type: 'tax', name: 'Impôts locaux', amount: 200 },
  /* 5 */ { type: 'station', name: "Gare de Saint-Ouen-l'Aumône", price: 200 },
  /* 6 */ prop('Villiers-le-Bel', 1, 100, [6, 30, 90, 270, 400, 550]),
  /* 7 */ CHANCE_SP,
  /* 8 */ prop('Goussainville', 1, 100, [6, 30, 90, 270, 400, 550]),
  /* 9 */ prop('Gonesse', 1, 120, [8, 40, 100, 300, 450, 600]),
  /* 10 */ { type: 'utility', name: 'Électricité du 95', price: 150, icon: '💡' },
  /* 11 */ { type: 'jail', name: 'Prison' },
  /* 12 */ prop('Montmagny', 2, 130, [9, 45, 135, 400, 560, 700]),
  /* 13 */ CHEST_SP,
  /* 14 */ prop('Groslay', 2, 130, [9, 45, 135, 400, 560, 700]),
  /* 15 */ prop('Saint-Brice-sous-Forêt', 2, 150, [11, 55, 160, 470, 650, 800]),
  /* 16 */ { type: 'station', name: "Gare d'Argenteuil", price: 200 },
  /* 17 */ prop('Argenteuil', 3, 160, [12, 60, 180, 500, 700, 900]),
  /* 18 */ CHANCE_SP,
  /* 19 */ prop('Bezons', 3, 160, [12, 60, 180, 500, 700, 900]),
  /* 20 */ prop('Ermont', 3, 180, [14, 70, 200, 550, 750, 950]),
  /* 21 */ CHEST_SP,
  /* 22 */ { type: 'parking', name: 'Parking gratuit' },
  /* 23 */ prop('Cergy', 4, 200, [16, 80, 220, 600, 800, 1000]),
  /* 24 */ CHANCE_SP,
  /* 25 */ prop('Pontoise', 4, 200, [16, 80, 220, 600, 800, 1000]),
  /* 26 */ prop('Osny', 4, 220, [18, 90, 250, 700, 875, 1050]),
  /* 27 */ { type: 'station', name: "Gare d'Ermont-Eaubonne", price: 200 },
  /* 28 */ prop('Franconville', 5, 230, [19, 95, 275, 725, 900, 1075]),
  /* 29 */ prop('Sannois', 5, 230, [19, 95, 275, 725, 900, 1075]),
  /* 30 */ { type: 'utility', name: 'Eau du 95', price: 150, icon: '🚰' },
  /* 31 */ prop('Eaubonne', 5, 250, [21, 105, 315, 775, 950, 1125]),
  /* 32 */ { type: 'tax', name: 'Taxe de luxe', amount: 100 },
  /* 33 */ { type: 'gotojail', name: 'Allez en prison' },
  /* 34 */ prop('Taverny', 6, 260, [22, 110, 330, 800, 975, 1150]),
  /* 35 */ prop('Herblay', 6, 260, [22, 110, 330, 800, 975, 1150]),
  /* 36 */ prop("L'Isle-Adam", 6, 280, [24, 120, 360, 850, 1025, 1200]),
  /* 37 */ { type: 'station', name: 'Gare de Cergy-Préfecture', price: 200 },
  /* 38 */ prop('Saint-Gratien', 7, 300, [26, 130, 390, 900, 1100, 1275]),
  /* 39 */ prop('Soisy-sous-Montmorency', 7, 300, [26, 130, 390, 900, 1100, 1275]),
  /* 40 */ CHANCE_SP,
  /* 41 */ prop('Enghien-les-Bains', 7, 320, [28, 150, 450, 1000, 1200, 1400]),
  /* 42 */ prop('La Collégiale', 8, 350, [35, 175, 500, 1100, 1300, 1500]),
  /* 43 */ prop('Poinca', 8, 400, [50, 200, 600, 1400, 1700, 2000]),
];

/* Lieux emblématiques affichés en 3D à côté de chaque case.
   model = nom du modèle 3D (voir board3d.js), shift = décalage le long du côté. */
const LANDMARKS_95 = {
  1:  { name: 'Les grands ensembles', model: 'towers', shift: 0.8 },
  3:  { name: 'Église Saint-Martin', model: 'church', opts: { spire: 0.3 } },
  5:  { name: 'Le RER', model: 'train' },
  6:  { name: 'Église Saint-Didier', model: 'church', opts: { wall: '#ddd0b0', spire: 0.42 } },
  8:  { name: 'Le Vieux-Pays et ses avions', model: 'ruins' },
  9:  { name: 'Église Saint-Pierre-Saint-Paul', model: 'church', opts: { gothic: true, spire: 0.5, th: 0.6 } },
  10: { name: 'Ligne à haute tension', model: 'pylon' },
  12: { name: 'Église Sainte-Thérèse', model: 'church', shift: 0.8, opts: { wall: '#cfcfc8', roofC: '#8a8f94', th: 0.85, tw: 0.14, spire: 0.12, apse: false } },
  14: { name: 'Les vergers de poires', model: 'orchard' },
  15: { name: 'Saint-Brice et la forêt de Montmorency', model: 'forestChurch' },
  16: { name: 'Le RER', model: 'train' },
  17: { name: 'Basilique Saint-Denys', model: 'church', opts: { len: 0.85, wid: 0.44, h: 0.36, th: 0.62, spire: 0.55, gothic: true } },
  19: { name: 'Le pont de Bezons et la Seine', model: 'bridge' },
  20: { name: 'Église Saint-Flaive', model: 'church', opts: { len: 0.65, h: 0.26, th: 0.45, spire: 0.3 } },
  23: { name: "L'Axe majeur", model: 'axe' },
  25: { name: 'Cathédrale Saint-Maclou', model: 'cathedral' },
  26: { name: 'Château de Grouchy', model: 'chateau', opts: { wall: '#efe6d2' } },
  27: { name: 'Le RER', model: 'train' },
  28: { name: 'Château Cadet de Vaux', model: 'chateau', opts: { wall: '#f1ece0', pavilions: false } },
  29: { name: 'Le moulin de Sannois', model: 'windmill' },
  30: { name: "Le château d'eau", model: 'waterTower' },
  31: { name: 'Château de la Chesnaie', model: 'chateau', opts: { wall: '#e9dcc4', roofC: '#4f5862' } },
  34: { name: 'Église Notre-Dame', model: 'church', opts: { gothic: true, len: 0.8, th: 0.55, spire: 0.0 } },
  35: { name: 'Église Saint-Martin et les bords de Seine', model: 'riverChurch' },
  36: { name: "La plage de L'Isle-Adam", model: 'beach' },
  37: { name: 'Le RER', model: 'train' },
  38: { name: 'Château Catinat', model: 'chateau', opts: { wall: '#f3eee4', roofC: '#3f4a55' } },
  39: { name: "L'hippodrome d'Enghien-Soisy", model: 'hippodrome' },
  41: { name: 'Le lac et le casino', model: 'lake' },
  42: { name: 'La Collégiale Saint-Martin', model: 'collegiale' },
  43: { name: 'Poinca', model: 'poinca' },
};

/* ======================= PLATEAU ÎLE-DE-FRANCE =======================
   Même disposition que le plateau du Val-d'Oise (mêmes prix et loyers),
   avec les villes d'Île-de-France. Paris remplace Poinca. */
const IDF_NAMES = {
  1: 'Clichy-sous-Bois', 3: 'Grigny', 5: 'Gare du Nord',
  6: 'Aubervilliers', 8: 'Bobigny', 9: 'Saint-Denis', 10: { name: "Électricité d'Île-de-France", icon: '💡' },
  12: 'Évry-Courcouronnes', 14: 'Créteil', 15: 'Nanterre', 16: 'Gare de Lyon',
  17: 'Vitry-sur-Seine', 19: 'Ivry-sur-Seine', 20: 'Montreuil',
  23: 'Meaux', 25: 'Melun', 26: 'Fontainebleau', 27: 'Gare Saint-Lazare',
  28: 'Rambouillet', 29: 'Provins', 30: { name: 'Eau de Paris', icon: '🚰' }, 31: 'Saint-Germain-en-Laye',
  34: 'Vincennes', 35: 'Boulogne-Billancourt', 36: 'Issy-les-Moulineaux', 37: 'Gare Montparnasse',
  38: 'Saint-Cloud', 39: 'Rueil-Malmaison', 41: 'Versailles', 42: 'Neuilly-sur-Seine', 43: 'Paris',
};
const SPACES_IDF = SPACES_95.map((sp, i) => {
  const n = IDF_NAMES[i];
  return n ? Object.assign({}, sp, typeof n === 'string' ? { name: n } : n) : sp;
});
const LANDMARKS_IDF = {
  1:  { name: 'Les tours du plateau', model: 'towers', shift: 0.8 },
  3:  { name: 'La Grande Borne', model: 'towers' },
  5:  { name: 'Le RER', model: 'train' },
  6:  { name: 'Notre-Dame-des-Vertus', model: 'church', opts: { wall: '#ddd0b0', spire: 0.42 } },
  8:  { name: 'La préfecture et ses tours', model: 'towers' },
  9:  { name: 'Le Stade de France', model: 'stadium' },
  10: { name: 'Ligne à haute tension', model: 'pylon' },
  12: { name: 'La cathédrale de la Résurrection', model: 'church', shift: 0.8, opts: { wall: '#b5654a', roofC: '#8a8f94', th: 0.5, tw: 0.3, spire: 0, apse: true } },
  14: { name: 'Les Choux de Créteil', model: 'towers' },
  15: { name: 'La Grande Arche de La Défense', model: 'arche' },
  16: { name: 'Le RER', model: 'train' },
  17: { name: 'Les bords de Seine', model: 'bridge' },
  19: { name: 'Église Saint-Pierre-Saint-Paul', model: 'church', opts: { len: 0.65, h: 0.26, th: 0.45, spire: 0.3 } },
  20: { name: 'Les murs à pêches', model: 'orchard' },
  23: { name: 'Cathédrale Saint-Étienne', model: 'cathedral' },
  25: { name: 'La collégiale Notre-Dame sur la Seine', model: 'riverChurch' },
  26: { name: 'Château de Fontainebleau', model: 'chateau', opts: { wall: '#efe6d2' } },
  27: { name: 'Le RER', model: 'train' },
  28: { name: 'Château de Rambouillet', model: 'chateau', opts: { wall: '#e3cfa8', pavilions: false } },
  29: { name: 'La tour César', model: 'donjon', opts: { wall: '#d8c9a8' } },
  30: { name: "Le château d'eau", model: 'waterTower' },
  31: { name: 'Château de Saint-Germain', model: 'chateau', opts: { wall: '#d9a983', roofC: '#4f5862' } },
  34: { name: 'Château de Vincennes', model: 'donjon' },
  35: { name: "L'hippodrome de Longchamp", model: 'hippodrome' },
  36: { name: 'Les tours du quartier d\'affaires', model: 'towers' },
  37: { name: 'Le RER', model: 'train' },
  38: { name: 'Le domaine de Saint-Cloud', model: 'lake' },
  39: { name: 'Château de Malmaison', model: 'chateau', opts: { wall: '#f3eee4', roofC: '#3f4a55' } },
  41: { name: 'Château de Versailles', model: 'versailles' },
  42: { name: 'Église Saint-Jean-Baptiste', model: 'church', opts: { wall: '#ece3cf', gothic: true, spire: 0.45 } },
  43: { name: 'La tour Eiffel', model: 'eiffel' },
};

/* =========================== CHOIX DU PLATEAU =========================== */
const BOARDS = {
  '95': { name: "Val-d'Oise", emoji: '🌳', desc: 'Sarcelles, Cergy, Enghien… jusqu\'à Poinca !', spaces: SPACES_95, landmarks: LANDMARKS_95, rivers: ["l'Oise", 'la Seine'] },
  idf: { name: 'Île-de-France', emoji: '🗼', desc: 'Saint-Denis, Versailles, Fontainebleau… jusqu\'à Paris !', spaces: SPACES_IDF, landmarks: LANDMARKS_IDF, rivers: ['la Marne', 'la Seine'], road: 'A86', boat: 'mouche', balloon: '#2b5fd9' },
};
let BOARD_ID = '95';
const SPACES = SPACES_95.slice();
const LANDMARKS = Object.assign({}, LANDMARKS_95);

/* ============================ GÉOMÉTRIE ============================ */
const N_SPACES = SPACES.length;   // 44
const SIDE = N_SPACES / 4;        // 11 (coin + 10 cases)
const JAIL_POS = SIDE;
const CORNER = 1.6;               // taille d'un coin (une case normale = 1)
const BOARD_L = 2 * CORNER + (SIDE - 1); // 13.2
const GRID = SIDE + 1;            // 12 cellules par côté
const STATIONS = SPACES.map((s, i) => i).filter(i => SPACES[i].type === 'station');
const UTILITIES = SPACES.map((s, i) => i).filter(i => SPACES[i].type === 'utility');
const GROUP_MEMBERS = GROUPS.map((_, g) => SPACES.map((s, i) => i).filter(i => SPACES[i].type === 'prop' && SPACES[i].group === g));

// Change de plateau (les tableaux sont modifiés sur place : le reste du jeu les lit directement)
function useBoard(id) {
  if (!BOARDS[id]) id = '95';
  const B = BOARDS[id];
  BOARD_ID = id;
  SPACES.splice(0, SPACES.length, ...B.spaces);
  Object.keys(LANDMARKS).forEach(k => delete LANDMARKS[k]);
  Object.assign(LANDMARKS, B.landmarks);
  const idx = t => SPACES.map((s, i) => i).filter(i => SPACES[i].type === t);
  STATIONS.splice(0, STATIONS.length, ...idx('station'));
  UTILITIES.splice(0, UTILITIES.length, ...idx('utility'));
  GROUPS.forEach((_, g) => GROUP_MEMBERS[g].splice(0, GROUP_MEMBERS[g].length, ...idx('prop').filter(i => SPACES[i].group === g)));
  return id;
}

// [ligne, colonne] de 1 à GRID ; Départ en bas à droite
function gridPos(i) {
  const s = Math.floor(i / SIDE), k = i % SIDE;
  if (s === 0) return [GRID, GRID - k];
  if (s === 1) return [GRID - k, 1];
  if (s === 2) return [1, 1 + k];
  return [1 + k, GRID];
}
const sideIdx = i => Math.floor(i / SIDE);
const isCorner = i => i % SIDE === 0;
function cellCenter(n) {
  if (n === 1) return -BOARD_L / 2 + CORNER / 2;
  if (n === GRID) return BOARD_L / 2 - CORNER / 2;
  return -BOARD_L / 2 + CORNER + (n - 2) + 0.5;
}
// centre d'une case en coordonnées plateau (x vers la droite, z vers le joueur)
function tileXZ(i) { const [r, c] = gridPos(i); return [cellCenter(c), cellCenter(r)]; }
