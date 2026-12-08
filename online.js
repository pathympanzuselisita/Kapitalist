'use strict';
/* =====================================================================
   KAPITALIST — jeu en ligne : salons, invitations, relais de la partie.
   L'hôte fait tourner les règles dans son navigateur ; le serveur relaie
   les actions des invités vers l'hôte et l'état de la partie vers tous.
   ===================================================================== */
const { WebSocketServer } = require('ws');

const MAX_PLAYERS = 6;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

module.exports = function attachOnline({ server, db, sessionUser, meOf, TOKENS, PROD }) {
  const sockets = new Map();   // userId -> Set(ws)
  const rooms = new Map();     // code -> salon
  const userRoom = new Map();  // userId -> code
  const isOnline = id => sockets.has(id);

  /* ------------------------------ envois ------------------------------ */
  function sendTo(userId, msg) {
    const set = sockets.get(userId);
    if (!set) return;
    const data = JSON.stringify(msg);
    set.forEach(ws => { if (ws.readyState === 1) ws.send(data); });
  }
  const view = r => ({
    code: r.code, hostId: r.hostId, status: r.status, bots: r.bots, board: r.board || '95', freeParking: r.freeParking !== false,
    members: r.members.map(m => ({ id: m.id, pseudo: m.pseudo, photo: m.photo, token: m.token, online: isOnline(m.id) })),
  });
  function broadcastRoom(r, extra = {}) { const v = view(r); r.members.forEach(m => sendTo(m.id, { t: 'room', room: v, ...extra })); }
  function newCode() {
    let c;
    do { c = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); } while (rooms.has(c));
    return c;
  }
  function freeToken(r, pref) {
    const used = r.members.map(m => m.token);
    return pref && TOKENS.includes(pref) && !used.includes(pref) ? pref : TOKENS.find(t => !used.includes(t));
  }
  async function userInfo(id) {
    const { rows: [u] } = await db.query('select id, pseudo, photo_v from users where id = $1', [id]);
    if (u) u.photo = u.photo_v ? `/api/photo/${encodeURIComponent(u.id)}?v=${u.photo_v}` : null;
    return u;
  }
  async function areFriends(a, b) {
    const { rowCount } = await db.query(`select 1 from friendships where status = 'friends' and ((a = $1 and b = $2) or (a = $2 and b = $1))`, [a, b]);
    return rowCount > 0;
  }

  function closeRoom(r, reason) {
    r.members.forEach(m => { userRoom.delete(m.id); sendTo(m.id, { t: 'closed', reason }); });
    rooms.delete(r.code);
  }
  function leave(uid, explicit) {
    const r = rooms.get(userRoom.get(uid));
    if (!r) { userRoom.delete(uid); return; }
    if (uid === r.hostId && r.status !== 'ended') {
      closeRoom(r, r.status === 'playing' ? 'L\'hôte a quitté la partie.' : 'L\'hôte a fermé le salon.');
      sendTo(uid, { t: 'room', room: null });
      return;
    }
    r.members = r.members.filter(m => m.id !== uid);
    userRoom.delete(uid);
    sendTo(uid, { t: 'room', room: null });
    if (r.status === 'playing' && explicit) sendTo(r.hostId, { t: 'left', userId: uid });
    if (!r.members.length) rooms.delete(r.code); else broadcastRoom(r);
  }

  /* ----------------------------- messages ----------------------------- */
  const handlers = {
    async hello(uid) {
      const r = rooms.get(userRoom.get(uid));
      if (!r) return sendTo(uid, { t: 'room', room: null });
      sendTo(uid, { t: 'room', room: view(r), state: r.status !== 'lobby' ? r.state : null });
      broadcastRoom(r); // statut « en ligne » mis à jour
    },
    async create(uid) {
      if (userRoom.has(uid)) leave(uid, true);
      const u = await userInfo(uid);
      const r = { code: newCode(), hostId: uid, status: 'lobby', bots: 0, members: [], state: null, created: Date.now(), touched: Date.now() };
      r.members.push({ id: u.id, pseudo: u.pseudo, photo: u.photo, token: freeToken(r) });
      rooms.set(r.code, r); userRoom.set(uid, r.code);
      broadcastRoom(r);
    },
    async join(uid, m) {
      const code = String(m.code || '').trim().toUpperCase();
      const r = rooms.get(code);
      if (!r) return sendTo(uid, { t: 'error', text: `Aucun salon avec le code « ${code} ».` });
      if (r.members.some(x => x.id === uid)) { userRoom.set(uid, code); return handlers.hello(uid); }
      if (r.status !== 'lobby') return sendTo(uid, { t: 'error', text: 'Cette partie a déjà commencé.' });
      if (r.members.length + r.bots >= MAX_PLAYERS) return sendTo(uid, { t: 'error', text: 'Ce salon est complet.' });
      if (userRoom.has(uid)) leave(uid, true);
      const u = await userInfo(uid);
      r.members.push({ id: u.id, pseudo: u.pseudo, photo: u.photo, token: freeToken(r) });
      userRoom.set(uid, code);
      broadcastRoom(r);
    },
    async leave(uid) { leave(uid, true); },
    async invite(uid, m, r) {
      if (!r || r.status !== 'lobby') return;
      const target = String(m.userId || '');
      if (!(await areFriends(uid, target))) return sendTo(uid, { t: 'error', text: 'Vous ne pouvez inviter que vos amis.' });
      if (!isOnline(target)) return sendTo(uid, { t: 'error', text: 'Cet ami n\'est pas connecté pour le moment : envoyez-lui le code du salon.' });
      const me = r.members.find(x => x.id === uid);
      sendTo(target, { t: 'invited', code: r.code, from: { pseudo: me.pseudo, photo: me.photo } });
      sendTo(uid, { t: 'info', text: 'Invitation envoyée !' });
    },
    async token(uid, m, r) {
      if (!r || r.status !== 'lobby' || !TOKENS.includes(m.token)) return;
      if (r.members.some(x => x.id !== uid && x.token === m.token)) return sendTo(uid, { t: 'error', text: 'Ce pion est déjà pris.' });
      r.members.find(x => x.id === uid).token = m.token;
      broadcastRoom(r);
    },
    async bots(uid, m, r) {
      if (!r || r.hostId !== uid || r.status !== 'lobby') return;
      r.bots = Math.max(0, Math.min(MAX_PLAYERS - r.members.length, Math.floor(+m.n || 0)));
      broadcastRoom(r);
    },
    // plateau et règles choisis par l'hôte, affichés aux invités dans le salon
    async board(uid, m, r) {
      if (!r || r.hostId !== uid || r.status !== 'lobby') return;
      if (typeof m.board !== 'string' || !/^[a-z0-9]{1,12}$/.test(m.board)) return;
      const fp = m.freeParking !== false;
      if (r.board === m.board && (r.freeParking !== false) === fp) return;
      r.board = m.board; r.freeParking = fp;
      broadcastRoom(r);
    },
    async kick(uid, m, r) {
      if (!r || r.hostId !== uid || r.status !== 'lobby' || m.userId === uid) return;
      if (!r.members.some(x => x.id === m.userId)) return;
      r.members = r.members.filter(x => x.id !== m.userId);
      userRoom.delete(m.userId);
      sendTo(m.userId, { t: 'closed', reason: 'L\'hôte vous a retiré du salon.' });
      broadcastRoom(r);
    },
    async start(uid, m, r) {
      if (!r || r.hostId !== uid || r.status !== 'lobby') return;
      if (r.members.length + r.bots < 2) return sendTo(uid, { t: 'error', text: 'Il faut au moins 2 joueurs.' });
      r.status = 'playing';
      broadcastRoom(r);
    },
    async state(uid, m, r) {
      if (!r || r.hostId !== uid || r.status === 'lobby' || !m.state) return;
      r.state = m.state;
      const msg = { t: 'state', state: m.state, fx: Array.isArray(m.fx) ? m.fx : [] };
      r.members.forEach(x => { if (x.id !== uid) sendTo(x.id, msg); });
    },
    async action(uid, m, r) {
      if (!r || r.status !== 'playing' || uid === r.hostId) return;
      sendTo(r.hostId, { t: 'action', from: uid, act: String(m.act || ''), arg: m.arg ?? null });
    },
    async end(uid, m, r) {
      if (!r || r.hostId !== uid || r.status !== 'playing') return;
      r.status = 'ended';
      const ids = r.members.map(x => x.id);
      const winner = ids.includes(m.winner) ? m.winner : null;
      const money = Math.max(0, Math.min(1e7, Math.floor(+m.money || 0)));
      for (const id of ids) {
        await db.query('update users set played = played + 1, wins = wins + $2, best = greatest(best, $3) where id = $1',
          [id, id === winner ? 1 : 0, id === winner ? money : 0]);
      }
      broadcastRoom(r);
    },
    async chat(uid, m, r) {
      if (!r) return;
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!text) return;
      const me = r.members.find(x => x.id === uid);
      const msg = { t: 'chat', from: me.pseudo, token: me.token, text };
      r.members.forEach(x => sendTo(x.id, msg));
    },
  };

  /* ---------------------------- connexions ---------------------------- */
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });
  server.on('upgrade', async (req, socket, head) => {
    try {
      if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
      // n'accepte que les pages servies par ce même site
      const origin = req.headers.origin || '';
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (origin !== `https://${host}` && !(origin === `http://${host}` && !PROD)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return socket.destroy(); }
      const uid = await sessionUser(req);
      if (!uid) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
      wss.handleUpgrade(req, socket, head, ws => onConnect(ws, uid));
    } catch (e) { socket.destroy(); }
  });

  function notifyFriendsPresence(uid) {
    // met à jour l'indicateur « en ligne » dans les salons où se trouve ce joueur
    const r = rooms.get(userRoom.get(uid));
    if (r) broadcastRoom(r);
  }

  function onConnect(ws, uid) {
    const first = !sockets.has(uid);
    if (first) sockets.set(uid, new Set());
    sockets.get(uid).add(ws);
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    let bucket = [];
    ws.on('message', async data => {
      const now = Date.now();
      bucket = bucket.filter(t => now - t < 5000);
      if (bucket.length > 60) return; // anti-flood
      bucket.push(now);
      let m;
      try { m = JSON.parse(data); } catch (e) { return; }
      const h = handlers[m && m.t];
      if (!h) return;
      const r = rooms.get(userRoom.get(uid));
      if (r) r.touched = now;
      try { await h(uid, m, r); } catch (e) { console.error('ws', m.t, e); sendTo(uid, { t: 'error', text: 'Erreur du serveur.' }); }
    });
    ws.on('close', () => {
      const set = sockets.get(uid);
      if (set) { set.delete(ws); if (!set.size) { sockets.delete(uid); notifyFriendsPresence(uid); } }
    });
    if (first) notifyFriendsPresence(uid);
  }

  // battement de cœur + ménage des salons abandonnés
  setInterval(() => {
    wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); });
  }, 25000).unref();
  setInterval(() => {
    const now = Date.now();
    for (const r of rooms.values()) {
      const anyone = r.members.some(m => isOnline(m.id));
      if ((!anyone && now - r.touched > 3600e3) || (r.status === 'ended' && now - r.touched > 1800e3)) closeRoom(r, 'Salon fermé pour inactivité.');
    }
  }, 600e3).unref();

  return { isOnline };
};
