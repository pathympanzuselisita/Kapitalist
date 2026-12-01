'use strict';
/* =====================================================================
   KAPITALIST — serveur (Render) : sert le jeu et gère comptes + amis.
   Variables d'environnement :
     DATABASE_URL  adresse PostgreSQL (fournie par Render)
     PORT          port d'écoute (fourni par Render)
     NODE_ENV      "production" sur Render (cookies sécurisés)
     PGSSL         "1" pour forcer SSL vers la base (connexion externe)
   ===================================================================== */
const path = require('path');
const crypto = require('crypto');
const pgu = require('./pgu');
const express = require('express');
const { Pool } = require('pg');

const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';
const SESSION_DAYS = 30;
const COOKIE = 'kap_session';
const TOKENS = ['🚗', '🐕', '🎩', '🚲', '🥐', '⚽', '🛴', '🐈', '🚀', '🦊'];
const PSEUDO_RE = /^[\p{L}\p{N}_ .-]{3,16}$/u;

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL manquant : indiquez l\'adresse de la base PostgreSQL.');
  process.exit(1);
}
const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === '1' ? { rejectUnauthorized: false } : undefined,
  max: 5,
});

const SCHEMA = `
create table if not exists users (
  id text primary key,
  pseudo text not null,
  pseudo_lower text not null unique,
  pw_salt text not null,
  pw_hash text not null,
  avatar text not null default '🚗',
  code text not null unique,
  created_at timestamptz not null default now(),
  played integer not null default 0,
  wins integer not null default 0,
  best integer not null default 0
);
create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists friendships (
  a text not null references users(id) on delete cascade,
  b text not null references users(id) on delete cascade,
  status text not null check (status in ('pending', 'friends')),
  created_at timestamptz not null default now(),
  primary key (a, b)
);
create index if not exists friendships_b on friendships(b);
alter table users add column if not exists photo bytea;
alter table users add column if not exists photo_type text;
alter table users add column if not exists photo_v integer not null default 0;
alter table users add column if not exists pgu_id text;
alter table users add column if not exists pgu_av integer not null default 0;
create unique index if not exists users_pgu on users(pgu_id);
alter table friendships add column if not exists via_pgu boolean not null default false;
`;

/* ------------------------------- outils ------------------------------- */
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const norm = s => String(s || '').trim().toLowerCase();
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const randomId = () => crypto.randomBytes(9).toString('base64url');

function hashPw(pw, salt) {
  return new Promise((res, rej) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k.toString('hex'))));
}
async function checkPw(pw, u) {
  const h = await hashPw(pw, u.pw_salt);
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(u.pw_hash, 'hex'));
}
function validPseudo(p) {
  if (typeof p !== 'string' || !PSEUDO_RE.test(p.trim())) fail(400, 'Le pseudo doit faire de 3 à 16 caractères (lettres, chiffres, espace, - _ .).');
  return p.trim();
}
function validPw(pw) {
  if (typeof pw !== 'string' || pw.length < 6) fail(400, 'Le mot de passe doit faire au moins 6 caractères.');
  if (pw.length > 200) fail(400, 'Mot de passe trop long.');
  return pw;
}
const validAvatar = a => TOKENS.includes(a) ? a : '🚗';
async function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    const c = 'KAP-' + Array.from(crypto.randomBytes(4), x => A[x % A.length]).join('');
    const { rowCount } = await db.query('select 1 from users where code = $1', [c]);
    if (!rowCount) return c;
  }
}

let presence = () => false; // remplacé par le module en ligne
const photoUrl = u => u.photo_v ? `/api/photo/${encodeURIComponent(u.id)}?v=${u.photo_v}` : null;
const pub = u => ({
  id: u.id, pseudo: u.pseudo, avatar: u.avatar, code: u.code, created: new Date(u.created_at).getTime(),
  stats: { played: u.played, wins: u.wins, best: u.best }, online: presence(u.id),
  photo: photoUrl(u),
});
const COLS = 'u.id, u.pseudo, u.avatar, u.code, u.created_at, u.played, u.wins, u.best, u.photo_v';
async function meOf(userId) {
  const { rows: [u] } = await db.query(`select ${COLS} from users u where u.id = $1`, [userId]);
  if (!u) return null;
  const list = async (sql) => (await db.query(sql, [userId])).rows.map(pub).sort((x, y) => x.pseudo.localeCompare(y.pseudo, 'fr'));
  return {
    ...pub(u),
    friends: await list(`select ${COLS} from friendships f join users u on u.id = case when f.a = $1 then f.b else f.a end
                         where f.status = 'friends' and (f.a = $1 or f.b = $1)`),
    requestsIn: await list(`select ${COLS} from friendships f join users u on u.id = f.a where f.status = 'pending' and f.b = $1`),
    requestsOut: await list(`select ${COLS} from friendships f join users u on u.id = f.b where f.status = 'pending' and f.a = $1`),
  };
}

/* ------------------------------ sessions ------------------------------ */
function readCookie(req) {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : null;
}
function setCookie(res, token, maxAgeSec) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${PROD ? '; Secure' : ''}`);
}
async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [sha(token), userId]);
  setCookie(res, token, SESSION_DAYS * 86400);
}
async function sessionUser(req) {
  const token = readCookie(req);
  if (!token) return null;
  const { rows: [s] } = await db.query('select user_id from sessions where token_hash = $1 and expires_at > now()', [sha(token)]);
  return s ? s.user_id : null;
}
const auth = async (req) => (await sessionUser(req)) || fail(401, 'Vous n\'êtes plus connecté(e). Reconnectez-vous.');

// Limite les tentatives de connexion (anti force brute)
const attempts = new Map();
function rateLimit(req, key, max = 10, windowMs = 15 * 60 * 1000) {
  const k = `${key}:${req.ip}`, now = Date.now();
  const a = (attempts.get(k) || []).filter(t => now - t < windowMs);
  if (a.length >= max) fail(429, 'Trop de tentatives. Réessayez dans quelques minutes.');
  a.push(now); attempts.set(k, a);
}
setInterval(() => { const now = Date.now(); for (const [k, a] of attempts) if (!a.some(t => now - t < 15 * 60 * 1000)) attempts.delete(k); }, 10 * 60 * 1000).unref();
setInterval(() => db.query('delete from sessions where expires_at < now()').catch(() => {}), 6 * 3600 * 1000).unref();

/* -------------------------------- API -------------------------------- */
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use('/api/me/photo', express.json({ limit: '400kb' }));
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => { // les requêtes qui modifient doivent être en JSON (protection CSRF)
  if (req.path.startsWith('/api/') && !['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) return res.status(415).json({ error: 'Format attendu : JSON.' });
  next();
});
const route = fn => (req, res) => fn(req, res).catch(e => {
  if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
  console.error(e);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});
const sendMe = async (res, userId, extra = {}) => res.json({ ...extra, me: await meOf(userId) });

app.get('/api/health', route(async (req, res) => { await db.query('select 1'); res.json({ ok: true, mode: 'online' }); }));

app.get('/api/me', route(async (req, res) => {
  const id = await sessionUser(req);
  res.json({ me: id ? await meOf(id) : null });
}));

// Les comptes se créent et se connectent sur le launcher PGU (un seul profil pour tous les jeux)
const PGU_ONLY = 'Les comptes se créent maintenant sur Pathy\'s Gaming Universe : utilisez « Se connecter avec PGU ».';
app.post('/api/signup', route(async () => fail(410, PGU_ONLY)));
app.post('/api/login', route(async () => fail(410, PGU_ONLY)));
app.get('/api/pgu', (req, res) => res.json({ url: pgu.PGU_URL, game: pgu.GAME }));
app.post('/api/pgu-login', route(async (req, res) => {
  rateLimit(req, 'pgu', 30);
  let c;
  try { c = await pgu.verify(req.body.token); }
  catch (e) { console.error('PGU :', e.message); fail(503, 'Le service PGU ne répond pas, réessayez dans un instant.'); }
  if (!c) fail(401, 'Lien de connexion PGU invalide ou expiré : relancez le jeu depuis le launcher.');
  let { rows: [u] } = await db.query('select id, pseudo, pgu_av from users where pgu_id = $1', [c.sub]);
  if (u && u.pseudo !== c.name && PSEUDO_RE.test(c.name)) {
    // Pseudo changé sur PGU : repris ici (avec un chiffre s'il est déjà pris par quelqu'un d'autre)
    for (let i = 1; i <= 50; i++) {
      const n = i === 1 ? '' : String(i), pseudo = c.name.slice(0, 16 - n.length) + n;
      if (pseudo === u.pseudo) break;
      try { await db.query('update users set pseudo = $1, pseudo_lower = $2 where id = $3', [pseudo, norm(pseudo), u.id]); break; }
      catch (e) { if (e.code !== '23505') throw e; }
    }
  }
  if (!u) {
    // Compte créé au premier passage, avec le pseudo du profil PGU (Pathy -> Pathy2 s'il est déjà pris ici)
    const base = PSEUDO_RE.test(c.name) ? c.name : 'Joueur';
    for (let i = 1; !u; i++) {
      const n = i === 1 ? '' : String(i), pseudo = base.slice(0, 16 - n.length) + n, id = randomId(), salt = crypto.randomBytes(16).toString('hex');
      try {
        await db.query(`insert into users (id, pseudo, pseudo_lower, pw_salt, pw_hash, code, pgu_id) values ($1,$2,$3,$4,$5,$6,$7)`,
          [id, pseudo, norm(pseudo), salt, await hashPw(crypto.randomBytes(24).toString('hex'), salt), await newCode(), c.sub]);
        u = { id, pgu_av: 0 };
      } catch (e) {
        if (e.code !== '23505') throw e;
        ({ rows: [u] } = await db.query('select id, pgu_av from users where pgu_id = $1', [c.sub])); // créé entre-temps ?
        if (i > 50) throw e;
      }
    }
  }
  if (c.av && c.av !== u.pgu_av) { // photo du profil PGU, recopiée quand elle change
    const a = await pgu.fetchAvatar(c.avatar).catch(() => null);
    if (a) await db.query('update users set photo = $1, photo_type = $2, photo_v = photo_v + 1, pgu_av = $3 where id = $4', [a.buf, a.type, c.av, u.id]);
  } else if (!c.av && u.pgu_av) { // photo retirée sur PGU
    await db.query('update users set photo = null, photo_type = null, photo_v = photo_v + 1, pgu_av = 0 where id = $1', [u.id]);
  }
  // Amis PGU : ceux qui ont déjà un compte Kapitalist deviennent amis ici (et les amitiés PGU retirées disparaissent)
  if (Array.isArray(c.friends)) {
    const ids = c.friends.filter(x => typeof x === 'string' && x.length <= 64).slice(0, 300);
    const { rows: mates } = await db.query('select id from users where pgu_id = any($1::text[]) and id <> $2', [ids, u.id]);
    for (const m of mates) {
      const { rowCount } = await db.query(`update friendships set status = 'friends', via_pgu = true where (a = $1 and b = $2) or (a = $2 and b = $1)`, [u.id, m.id]);
      if (!rowCount) await db.query(`insert into friendships (a, b, status, via_pgu) values ($1, $2, 'friends', true) on conflict do nothing`, [u.id, m.id]);
    }
    await db.query(`delete from friendships f using users o
      where f.via_pgu and (f.a = $1 or f.b = $1) and o.id = case when f.a = $1 then f.b else f.a end
        and (o.pgu_id is null or not (o.pgu_id = any($2::text[])))`, [u.id, ids]);
  }
  await startSession(res, u.id);
  await sendMe(res, u.id);
}));
app.post('/api/logout', route(async (req, res) => {
  const token = readCookie(req);
  if (token) await db.query('delete from sessions where token_hash = $1', [sha(token)]);
  setCookie(res, '', 0);
  res.json({ me: null });
}));

app.patch('/api/me', route(async (req, res) => {
  const id = await auth(req);
  if (req.body.pseudo !== undefined) {
    fail(410, 'Le pseudo est celui de votre profil PGU.');
    const pseudo = validPseudo(req.body.pseudo);
    const { rowCount } = await db.query('select 1 from users where pseudo_lower = $1 and id <> $2', [norm(pseudo), id]);
    if (rowCount) fail(409, 'Ce pseudo est déjà pris.');
    await db.query('update users set pseudo = $1, pseudo_lower = $2 where id = $3', [pseudo, norm(pseudo), id]);
  }
  if (req.body.avatar) await db.query('update users set avatar = $1 where id = $2', [validAvatar(req.body.avatar), id]);
  await sendMe(res, id);
}));

/* ---------------------------- photo de profil ---------------------------- */
const PHOTO_TYPES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1 };
app.post('/api/me/photo', route(async (req, res) => {
  const id = await auth(req);
  rateLimit(req, 'photo', 30, 60 * 60 * 1000);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.data || ''));
  if (!m || !PHOTO_TYPES[m[1]]) fail(400, 'Format d\'image non reconnu (JPEG, PNG ou WebP).');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 250 * 1024) fail(413, 'Image trop lourde.');
  // vérifie la signature du fichier (pas seulement ce qu'annonce le navigateur)
  const sig = buf.subarray(0, 12);
  const ok = (m[1] === 'image/jpeg' && sig[0] === 0xff && sig[1] === 0xd8)
    || (m[1] === 'image/png' && sig.toString('hex', 0, 4) === '89504e47')
    || (m[1] === 'image/webp' && sig.toString('ascii', 0, 4) === 'RIFF' && sig.toString('ascii', 8, 12) === 'WEBP');
  if (!ok) fail(400, 'Ce fichier n\'est pas une image valide.');
  await db.query('update users set photo = $1, photo_type = $2, photo_v = photo_v + 1 where id = $3', [buf, m[1], id]);
  await sendMe(res, id);
}));
app.delete('/api/me/photo', route(async (req, res) => {
  const id = await auth(req);
  await db.query('update users set photo = null, photo_type = null, photo_v = 0 where id = $1', [id]);
  await sendMe(res, id);
}));
app.get('/api/photo/:id', route(async (req, res) => {
  const { rows: [u] } = await db.query('select photo, photo_type from users where id = $1', [req.params.id]);
  if (!u || !u.photo) return res.status(404).end();
  res.setHeader('Content-Type', u.photo_type);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(u.photo);
}));

app.post('/api/me/password', route(async (req, res) => {
  fail(410, 'Le mot de passe est celui de votre profil PGU.');
  const id = await auth(req);
  rateLimit(req, 'password');
  const { rows: [u] } = await db.query('select * from users where id = $1', [id]);
  if (typeof req.body.old !== 'string' || !(await checkPw(req.body.old, u))) fail(403, 'Ancien mot de passe incorrect.');
  const pw = validPw(req.body.pw), salt = crypto.randomBytes(16).toString('hex');
  await db.query('update users set pw_salt = $1, pw_hash = $2 where id = $3', [salt, await hashPw(pw, salt), id]);
  // déconnecte les autres appareils
  await db.query('delete from sessions where user_id = $1 and token_hash <> $2', [id, sha(readCookie(req))]);
  await sendMe(res, id);
}));

app.delete('/api/me', route(async (req, res) => {
  const id = await auth(req);
  rateLimit(req, 'delete');
  const { rows: [u] } = await db.query('select * from users where id = $1', [id]);
  // Compte relié à PGU (sans mot de passe propre au jeu) : confirmation en retapant son pseudo
  if (norm(req.body.confirm) !== u.pseudo_lower) fail(403, 'Tapez votre pseudo exactement pour confirmer.');
  await db.query('delete from users where id = $1', [id]); // sessions et amitiés supprimées en cascade
  setCookie(res, '', 0);
  res.json({ me: null });
}));

/* -------------------------------- amis -------------------------------- */
app.post('/api/friends/request', route(async (req, res) => {
  const id = await auth(req);
  rateLimit(req, 'friend', 60, 60 * 60 * 1000);
  const q = String(req.body.q || '').trim();
  if (!q) fail(400, 'Entrez un pseudo ou un code ami.');
  const { rows: [t] } = await db.query('select * from users where code = $1 or pseudo_lower = $2', [q.toUpperCase(), norm(q)]);
  if (!t) fail(404, `Aucun joueur trouvé pour « ${q} ».`);
  if (t.id === id) fail(400, 'C\'est vous !');
  const { rows } = await db.query('select * from friendships where (a = $1 and b = $2) or (a = $2 and b = $1)', [id, t.id]);
  const f = rows[0];
  let message;
  if (f && f.status === 'friends') fail(409, `${t.pseudo} est déjà votre ami(e).`);
  else if (f && f.a === id) fail(409, `Demande déjà envoyée à ${t.pseudo}.`);
  else if (f) { // il/elle nous avait déjà fait une demande : on accepte
    await db.query(`update friendships set status = 'friends' where a = $1 and b = $2`, [t.id, id]);
    message = `${t.pseudo} et vous êtes maintenant amis !`;
  } else {
    await db.query(`insert into friendships (a, b, status) values ($1, $2, 'pending')`, [id, t.id]);
    message = `Demande envoyée à ${t.pseudo}.`;
  }
  await sendMe(res, id, { message });
}));

app.post('/api/friends/:other/:action', route(async (req, res) => {
  const id = await auth(req), other = req.params.other;
  switch (req.params.action) {
    case 'accept': {
      const r = await db.query(`update friendships set status = 'friends' where a = $1 and b = $2 and status = 'pending'`, [other, id]);
      if (!r.rowCount) fail(404, 'Cette demande n\'existe plus.');
      break;
    }
    case 'decline': await db.query(`delete from friendships where a = $1 and b = $2 and status = 'pending'`, [other, id]); break;
    case 'cancel': await db.query(`delete from friendships where a = $1 and b = $2 and status = 'pending'`, [id, other]); break;
    case 'remove': await db.query(`delete from friendships where status = 'friends' and ((a = $1 and b = $2) or (a = $2 and b = $1))`, [id, other]); break;
    default: fail(404, 'Action inconnue.');
  }
  await sendMe(res, id);
}));

/* ------------------------- statistiques de partie ------------------------- */
app.post('/api/games', route(async (req, res) => {
  const id = await auth(req);
  rateLimit(req, 'games', 30, 60 * 60 * 1000);
  const results = Array.isArray(req.body.results) ? req.body.results.slice(0, 6) : [];
  // seuls le joueur connecté et ses amis peuvent être comptés
  const me = await meOf(id);
  const allowed = new Set([id, ...me.friends.map(f => f.id)]);
  const seen = new Set();
  for (const r of results) {
    if (!r || !allowed.has(r.accountId) || seen.has(r.accountId)) continue;
    seen.add(r.accountId);
    const money = Math.max(0, Math.min(1e7, Math.floor(+r.money || 0)));
    await db.query('update users set played = played + 1, wins = wins + $2, best = greatest(best, $3) where id = $1', [r.accountId, r.won ? 1 : 0, money]);
  }
  await sendMe(res, id);
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));

/* ---------------------------- fichiers du jeu ---------------------------- */
// Page d'accueil : chaque fichier du jeu reçoit un numéro de version (le commit déployé),
// ce qui oblige les navigateurs à télécharger la nouvelle version après chaque mise en ligne.
const fs = require('fs');
const BUILD = (process.env.RENDER_GIT_COMMIT || String(Date.now())).slice(0, 10);
const INDEX = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8')
  .replace(/(src|href)="(?!https?:|\/\/)([^"?#]+\.(?:js|css|webp|png))"/g, `$1="$2?v=${BUILD}"`);
app.get(['/', '/index.html'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(INDEX);
});

// HTML, JS et CSS sont toujours revalidés : une mise à jour est visible tout de suite
app.use(express.static(path.join(__dirname, 'public'), {
  extensions: ['html'],
  setHeaders(res, file) {
    if (/\.(html|js|css)$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=86400');
  },
}));

db.query(SCHEMA)
  .then(() => {
    const server = app.listen(PORT, () => console.log(`Kapitalist en ligne sur le port ${PORT}`));
    const online = require('./online')({ server, db, sessionUser, meOf, TOKENS, PROD });
    presence = online.isOnline;
  })
  .catch(e => { console.error('Impossible de préparer la base de données :', e.message); process.exit(1); });
