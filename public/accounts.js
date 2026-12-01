'use strict';
/* =====================================================================
   KAPITALIST — comptes joueurs et amis.
   Version « locale » : les comptes sont enregistrés dans ce navigateur
   (mots de passe protégés par PBKDF2). Toutes les fonctions sont
   asynchrones pour pouvoir brancher plus tard un service en ligne
   (Supabase, Firebase…) sans changer le reste du jeu.
   ===================================================================== */
const AccountsLocal = (() => {
  const KEY = 'kapitalist-comptes';
  const SESSION = 'kapitalist-session';
  const PSEUDO_RE = /^[\p{L}\p{N}_ .-]{3,16}$/u;

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { users: {} }; } catch (e) { return { users: {} }; } };
  function store(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw new Error('Impossible d\'enregistrer : le stockage du navigateur est bloqué ou plein.'); }
  }
  const sessionId = () => { try { return localStorage.getItem(SESSION); } catch (e) { return null; } };
  const setSession = id => { try { id ? localStorage.setItem(SESSION, id) : localStorage.removeItem(SESSION); } catch (e) { /* ignoré */ } };

  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function hashPw(pw, salt) {
    if (!window.crypto || !crypto.subtle) throw new Error('Les comptes nécessitent une connexion sécurisée (https ou localhost).');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
    return b64(bits);
  }
  const randomId = (n = 12) => b64(crypto.getRandomValues(new Uint8Array(n))).replace(/[+/=]/g, '').slice(0, n);
  function newCode(db) {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c;
    do { c = 'KAP-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), x => A[x % A.length]).join(''); }
    while (Object.values(db.users).some(u => u.code === c));
    return c;
  }
  const norm = s => s.trim().toLowerCase();

  const pub = u => u && { id: u.id, pseudo: u.pseudo, avatar: u.avatar, photo: u.photo || null, code: u.code, created: u.created, stats: { ...u.stats } };
  function me(db) {
    const u = db.users[sessionId()];
    if (!u) return null;
    const list = ids => ids.map(id => pub(db.users[id])).filter(Boolean).sort((a, b) => a.pseudo.localeCompare(b.pseudo, 'fr'));
    return { ...pub(u), friends: list(u.friends), requestsIn: list(u.requestsIn), requestsOut: list(u.requestsOut) };
  }
  function requireMe(db) {
    const u = db.users[sessionId()];
    if (!u) throw new Error('Vous n\'êtes plus connecté(e).');
    return u;
  }
  function checkPseudo(db, pseudo, exceptId) {
    if (!PSEUDO_RE.test(pseudo.trim())) throw new Error('Le pseudo doit faire de 3 à 16 caractères (lettres, chiffres, espace, - _ .).');
    if (Object.values(db.users).some(u => u.id !== exceptId && u.pseudoLower === norm(pseudo))) throw new Error('Ce pseudo est déjà pris.');
  }
  const checkPw = pw => { if (pw.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.'); };
  const remove = (arr, id) => { const k = arr.indexOf(id); if (k >= 0) arr.splice(k, 1); };

  return {
    mode: 'local',
    refresh: async () => me(load()),
    currentId: () => { const id = sessionId(); return id && load().users[id] ? id : null; },
    current: () => me(load()),

    async signup(pseudo, pw, avatar) {
      const db = load();
      checkPseudo(db, pseudo); checkPw(pw);
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      const id = randomId();
      db.users[id] = {
        id, pseudo: pseudo.trim(), pseudoLower: norm(pseudo), salt, hash: await hashPw(pw, salt),
        avatar: avatar || '🚗', code: newCode(db), created: Date.now(),
        stats: { played: 0, wins: 0, best: 0 }, friends: [], requestsIn: [], requestsOut: [],
      };
      store(db); setSession(id);
      return me(db);
    },

    async login(pseudo, pw) {
      const db = load();
      const u = Object.values(db.users).find(x => x.pseudoLower === norm(pseudo));
      if (!u || await hashPw(pw, u.salt) !== u.hash) throw new Error('Pseudo ou mot de passe incorrect.');
      setSession(u.id);
      return me(db);
    },

    async logout() { setSession(null); },

    async updateProfile({ pseudo, avatar }) {
      const db = load(), u = requireMe(db);
      if (pseudo !== undefined && pseudo.trim() !== u.pseudo) { checkPseudo(db, pseudo, u.id); u.pseudo = pseudo.trim(); u.pseudoLower = norm(pseudo); }
      if (avatar) u.avatar = avatar;
      store(db);
      return me(db);
    },

    async setPhoto(dataUrl) {
      const db = load(), u = requireMe(db);
      u.photo = dataUrl; store(db);
      return me(db);
    },
    async removePhoto() {
      const db = load(), u = requireMe(db);
      delete u.photo; store(db);
      return me(db);
    },

    async changePassword(oldPw, newPw) {
      const db = load(), u = requireMe(db);
      if (await hashPw(oldPw, u.salt) !== u.hash) throw new Error('Ancien mot de passe incorrect.');
      checkPw(newPw);
      u.salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      u.hash = await hashPw(newPw, u.salt);
      store(db);
    },

    async deleteAccount(pw) {
      const db = load(), u = requireMe(db);
      if (await hashPw(pw, u.salt) !== u.hash) throw new Error('Mot de passe incorrect.');
      Object.values(db.users).forEach(o => { remove(o.friends, u.id); remove(o.requestsIn, u.id); remove(o.requestsOut, u.id); });
      delete db.users[u.id];
      store(db); setSession(null);
      return u.id;
    },

    // Envoie une demande d'ami (par pseudo ou par code ami)
    async sendRequest(query) {
      const db = load(), u = requireMe(db);
      const q = query.trim();
      if (!q) throw new Error('Entrez un pseudo ou un code ami.');
      const t = Object.values(db.users).find(x => x.code === q.toUpperCase() || x.pseudoLower === norm(q));
      if (!t) throw new Error(`Aucun joueur trouvé pour « ${q} ».`);
      if (t.id === u.id) throw new Error('C\'est vous !');
      if (u.friends.includes(t.id)) throw new Error(`${t.pseudo} est déjà votre ami(e).`);
      if (u.requestsOut.includes(t.id)) throw new Error(`Demande déjà envoyée à ${t.pseudo}.`);
      if (u.requestsIn.includes(t.id)) { // il/elle nous avait déjà demandé : on accepte directement
        remove(u.requestsIn, t.id); remove(t.requestsOut, u.id);
        u.friends.push(t.id); t.friends.push(u.id);
        store(db);
        return `${t.pseudo} et vous êtes maintenant amis !`;
      }
      u.requestsOut.push(t.id); t.requestsIn.push(u.id);
      store(db);
      return `Demande envoyée à ${t.pseudo}.`;
    },
    async accept(id) {
      const db = load(), u = requireMe(db), t = db.users[id];
      if (!t || !u.requestsIn.includes(id)) throw new Error('Cette demande n\'existe plus.');
      remove(u.requestsIn, id); remove(t.requestsOut, u.id);
      u.friends.push(id); t.friends.push(u.id);
      store(db);
    },
    async decline(id) {
      const db = load(), u = requireMe(db), t = db.users[id];
      remove(u.requestsIn, id); if (t) remove(t.requestsOut, u.id);
      store(db);
    },
    async cancel(id) {
      const db = load(), u = requireMe(db), t = db.users[id];
      remove(u.requestsOut, id); if (t) remove(t.requestsIn, u.id);
      store(db);
    },
    async removeFriend(id) {
      const db = load(), u = requireMe(db), t = db.users[id];
      remove(u.friends, id); if (t) remove(t.friends, u.id);
      store(db);
    },

    // Fin de partie : met à jour les statistiques des joueurs qui ont un compte
    async recordGame(results) {
      const db = load();
      results.forEach(r => {
        const u = db.users[r.accountId];
        if (!u) return;
        u.stats.played++;
        if (r.won) u.stats.wins++;
        u.stats.best = Math.max(u.stats.best || 0, r.money || 0);
      });
      store(db);
    },
  };
})();

/* ---------------------------------------------------------------------
   Version « en ligne » : comptes et amis sur le serveur (Render).
   --------------------------------------------------------------------- */
const AccountsOnline = (() => {
  let me = null;
  async function api(method, path, body) {
    let r;
    try {
      r = await fetch(`/api${path}`, {
        method, credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw new Error('Serveur injoignable. Vérifiez votre connexion internet.'); }
    let data = {};
    try { data = await r.json(); } catch (e) { /* réponse vide */ }
    if ('me' in data) me = data.me;
    if (!r.ok) throw new Error(data.error || `Erreur du serveur (${r.status}).`);
    return data;
  }
  const post = (path, body = {}) => api('POST', path, body);
  const fid = id => encodeURIComponent(id);
  return {
    mode: 'online',
    currentId: () => me && me.id,
    current: () => me,
    refresh: async () => { try { await api('GET', '/me'); } catch (e) { /* hors ligne : on garde le cache */ } return me; },
    signup: (pseudo, pw, avatar) => post('/signup', { pseudo, pw, avatar }).then(d => d.me),
    login: (pseudo, pw) => post('/login', { pseudo, pw }).then(d => d.me),
    pguLogin: token => post('/pgu-login', { token }).then(d => d.me),
    pguConfig: () => api('GET', '/pgu'),
    logout: async () => { try { await post('/logout'); } finally { me = null; } },
    updateProfile: o => api('PATCH', '/me', o).then(d => d.me),
    changePassword: (old, pw) => post('/me/password', { old, pw }),
    setPhoto: data => post('/me/photo', { data }).then(d => d.me),
    removePhoto: () => api('DELETE', '/me/photo').then(d => d.me),
    deleteAccount: async confirm => { const id = me && me.id; await api('DELETE', '/me', { confirm }); me = null; return id; },
    sendRequest: q => post('/friends/request', { q }).then(d => d.message),
    accept: id => post(`/friends/${fid(id)}/accept`),
    decline: id => post(`/friends/${fid(id)}/decline`),
    cancel: id => post(`/friends/${fid(id)}/cancel`),
    removeFriend: id => post(`/friends/${fid(id)}/remove`),
    recordGame: results => post('/games', { results }),
  };
})();

// Choix automatique : serveur en ligne s'il répond, sinon comptes locaux.
let Accounts = AccountsLocal;
async function initAccounts() {
  try {
    const r = await fetch('api/health', { cache: 'no-store' });
    if (r.ok && (await r.json()).ok) {
      Accounts = AccountsOnline;
      // Arrivée depuis le launcher PGU avec un badge signé (#pgu=…) : connexion directe au profil
      const m = /[#&]pgu=([A-Za-z0-9_\-.]+)/.exec(location.hash);
      if (m) {
        history.replaceState(null, '', location.pathname + location.search);
        try { await Accounts.pguLogin(m[1]); } catch (e) { window.PGU_ERROR = e.message; }
      }
      await Accounts.refresh();
    }
  } catch (e) { /* pas de serveur : mode local */ }
}

/* ---------------- avatar : photo de profil, ou initiale sur fond coloré ---------------- */
function avatarFor(person, cls = '') {
  const name = (person && (person.pseudo || person.name)) || '?';
  const photo = person && person.photo;
  if (photo) return `<span class="m-avatar photo ${cls}"><img src="${esc(photo)}" alt="" loading="lazy"></span>`;
  let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) % 360;
  return `<span class="m-avatar initial ${cls}" style="--h:${h}">${esc([...name.trim()][0] || '?').toUpperCase()}</span>`;
}
// Photo choisie par l'utilisateur : recadrée en carré et réduite à 256 px (JPEG léger)
function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Choisissez une image (JPEG, PNG, WebP…).'));
    if (file.size > 15 * 1024 * 1024) return reject(new Error('Image trop lourde (15 Mo maximum).'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight), S = 256;
      const c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, S, S);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Impossible de lire cette image.')); };
    img.src = url;
  });
}
