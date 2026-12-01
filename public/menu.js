'use strict';
/* =====================================================================
   KAPITALIST — menu principal : accueil, connexion, profil, amis,
   nouvelle partie, paramètres.
   ===================================================================== */
const Menu = (() => {
  let el = null, panel = null;
  let screen = 'home', msg = null, authTab = 'login', ngRows = [];
  const AUTH_SCREENS = ['newgame', 'profile', 'friends', 'lobby'];

  const isOpen = () => !!el && !el.hidden;
  const setMsg = (text, type = 'err') => { msg = { text, type }; };
  const msgHtml = () => msg ? `<div class="m-msg ${msg.type}">${esc(msg.text)}</div>` : '';
  const pct = s => s.played ? Math.round(100 * s.wins / s.played) : 0;
  const avatarHtml = (a, big) => `<span class="m-avatar ${big ? 'big' : ''}">${a}</span>`;

  function open(s = 'home') {
    if (!el) { el = $('#menu'); panel = $('#menu-panel'); }
    el.hidden = false;
    closeModal();
    go(s);
    if (R && R.setPaused) R.setPaused(true);
    Sound.setInGame(false);
    document.body.classList.add('in-menu');
    Accounts.refresh().then(() => { if (isOpen()) draw(); });
  }
  function hide() {
    if (!el) return;
    el.hidden = true;
    if (R && R.setPaused) R.setPaused(false);
    document.body.classList.remove('in-menu');
    if (S) render();
  }
  function go(s) {
    if (AUTH_SCREENS.includes(s) && !Accounts.current()) { s = 'auth'; setMsg('Connectez-vous ou créez un compte pour jouer.', 'info'); }
    else if (s !== screen) msg = null;
    if (s === 'newgame' && screen !== 'newgame') initNewGame();
    screen = s;
    draw();
  }

  function draw() {
    if (!panel) return;
    if (AUTH_SCREENS.includes(screen) && !Accounts.current()) screen = 'auth';
    const back = screen !== 'home' ? `<button class="m-back" data-act="m-go" data-arg="home" aria-label="Retour">←</button>` : '';
    const title = { home: '', auth: 'Compte', profile: 'Mon profil', friends: 'Mes amis', newgame: 'Nouvelle partie', lobby: 'Salon en ligne' }[screen];
    panel.innerHTML = `
      <div class="m-head">${back}
        <div class="m-logo ${screen === 'home' ? 'big' : ''}"><img src="img/logo.webp" alt="Kapitalist"><small>Édition Val-d'Oise</small></div>
        ${title ? `<h2 class="m-title">${title}</h2>` : ''}
      </div>
      <div class="m-body">${msgHtml()}${SCREENS[screen]()}</div>`;
    const f = panel.querySelector('[autofocus]');
    if (f) f.focus();
  }

  /* ------------------------------ écrans ------------------------------ */
  const SCREENS = {
    home() {
      const u = Accounts.current();
      const saved = u && !S ? loadSaved() : null;
      const inGame = S && S.phase !== 'gameover';
      const lock = u ? '' : '<span class="m-lock">🔒</span>';
      const badge = u && u.requestsIn.length ? `<span class="m-badge">${u.requestsIn.length}</span>` : '';
      return `
        ${u ? `<div class="m-user">${avatarHtml(u.avatar)}<div><b>${esc(u.pseudo)}</b>
            <small>${u.stats.wins} victoire${u.stats.wins > 1 ? 's' : ''} · ${u.stats.played} partie${u.stats.played > 1 ? 's' : ''}</small></div></div>`
          : `<p class="m-intro">Bienvenue dans le jeu de l'immobilier du Val-d'Oise ! Créez un compte pour jouer.</p>`}
        <nav class="m-nav">
          ${inGame ? `<button class="mbtn primary" data-act="m-close">▶ Retour à la partie</button>` : ''}
          ${Net.room && Net.room.status === 'lobby' ? `<button class="mbtn primary" data-act="m-go" data-arg="lobby">▶ Retour au salon ${Net.room.code}</button>` : ''}
          ${saved && saved.phase !== 'gameover' && !inGame ? `<button class="mbtn primary" data-act="m-resume">▶ Reprendre la partie</button>` : ''}
          ${u ? '' : `<button class="mbtn primary" data-act="m-go" data-arg="auth">🔐 Se connecter / Créer un compte</button>`}
          <button class="mbtn ${inGame || saved ? '' : u ? 'primary' : ''}" data-act="m-go" data-arg="newgame">🎲 Nouvelle partie ${lock}</button>
          <button class="mbtn" data-act="m-go" data-arg="profile">👤 Profil ${lock}</button>
          <button class="mbtn" data-act="m-go" data-arg="friends">👥 Amis ${badge}${lock}</button>
          <button class="mbtn" data-act="settings">⚙️ Paramètres</button>
        </nav>
        <div class="m-foot"><button class="link" data-act="rules">📜 Règles du jeu</button></div>`;
    },

    auth() {
      const tabs = `<div class="m-tabs">
        <button class="${authTab === 'login' ? 'on' : ''}" data-act="m-tab" data-arg="login">Connexion</button>
        <button class="${authTab === 'signup' ? 'on' : ''}" data-act="m-tab" data-arg="signup">Créer un compte</button></div>`;
      if (authTab === 'login') return tabs + `
        <form data-form="login" class="m-form">
          <label>Pseudo<input name="pseudo" autocomplete="username" maxlength="16" required autofocus></label>
          <label>Mot de passe<input name="pw" type="password" autocomplete="current-password" required></label>
          <button class="mbtn primary" type="submit">Se connecter</button>
        </form>
        <p class="m-note">Pas encore de compte ? <button class="link" data-act="m-tab" data-arg="signup">Créez-en un</button>, c'est gratuit.</p>`;
      return tabs + `
        <form data-form="signup" class="m-form">
          <label>Pseudo<input name="pseudo" autocomplete="username" maxlength="16" required autofocus placeholder="3 à 16 caractères"></label>
          <label>Mot de passe<input name="pw" type="password" autocomplete="new-password" required placeholder="6 caractères minimum"></label>
          <label>Confirmer le mot de passe<input name="pw2" type="password" autocomplete="new-password" required></label>
          <fieldset><legend>Votre pion</legend>${avatarPicker('🚗')}</fieldset>
          <button class="mbtn primary" type="submit">Créer mon compte</button>
        </form>
        <p class="m-note">🔒 ${Accounts.mode === 'online' ? 'Votre compte est enregistré en ligne : retrouvez-le sur tous vos appareils.' : 'Votre compte est enregistré sur cet appareil, dans ce navigateur.'}</p>`;
    },

    profile() {
      const u = Accounts.current();
      const since = new Date(u.created).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      return `
        <div class="m-profile">${avatarHtml(u.avatar, true)}<div><b>${esc(u.pseudo)}</b><small>Membre depuis le ${since}</small>
          <span class="m-code">Code ami : <b>${u.code}</b> <button class="link" data-act="m-copy" data-arg="${u.code}">Copier</button></span></div></div>
        <div class="m-stats">
          <div><b>${u.stats.played}</b><small>parties</small></div>
          <div><b>${u.stats.wins}</b><small>victoires</small></div>
          <div><b>${pct(u.stats)} %</b><small>de victoires</small></div>
          <div><b>${fmt(u.stats.best || 0)}</b><small>record de fortune</small></div>
        </div>
        <form data-form="profile" class="m-form">
          <h3>Modifier mon profil</h3>
          <label>Pseudo<input name="pseudo" value="${esc(u.pseudo)}" maxlength="16" required></label>
          <fieldset><legend>Pion préféré</legend>${avatarPicker(u.avatar)}</fieldset>
          <button class="mbtn" type="submit">Enregistrer</button>
        </form>
        <form data-form="password" class="m-form">
          <h3>Changer de mot de passe</h3>
          <label>Ancien mot de passe<input name="old" type="password" autocomplete="current-password" required></label>
          <label>Nouveau mot de passe<input name="pw" type="password" autocomplete="new-password" required></label>
          <button class="mbtn" type="submit">Changer</button>
        </form>
        <div class="m-row"><button class="mbtn" data-act="m-logout">🚪 Se déconnecter</button></div>
        <details class="m-danger"><summary>Supprimer mon compte</summary>
          <form data-form="delete" class="m-form">
            <p>Cette action est définitive : statistiques, amis et partie sauvegardée seront effacés.</p>
            <label>Mot de passe<input name="pw" type="password" autocomplete="current-password" required></label>
            <button class="mbtn danger" type="submit">Supprimer définitivement</button>
          </form></details>`;
    },

    friends() {
      const u = Accounts.current();
      const person = (f, actions) => `<li class="m-friend">${avatarHtml(f.avatar)}<div><b>${esc(f.pseudo)}${f.online ? ' <span class="m-online-dot" title="En ligne"></span>' : ''}</b>
        <small>${f.stats.wins} victoire${f.stats.wins > 1 ? 's' : ''} · ${f.stats.played} partie${f.stats.played > 1 ? 's' : ''}</small></div>
        <span class="m-actions">${actions}</span></li>`;
      return `
        <form data-form="addfriend" class="m-form m-inline">
          <label>Ajouter un ami<input name="q" placeholder="Pseudo ou code ami (KAP-XXXX)" maxlength="20" autofocus></label>
          <button class="mbtn primary" type="submit">Envoyer</button>
        </form>
        <p class="m-note">Votre code ami : <b>${u.code}</b> <button class="link" data-act="m-copy" data-arg="${u.code}">Copier</button></p>
        ${u.requestsIn.length ? `<h3>Demandes reçues</h3><ul class="m-list">${u.requestsIn.map(f => person(f,
          `<button class="btn ok sm" data-act="m-accept" data-arg="${f.id}">Accepter</button><button class="btn alt sm" data-act="m-decline" data-arg="${f.id}">Refuser</button>`)).join('')}</ul>` : ''}
        ${u.requestsOut.length ? `<h3>Demandes envoyées</h3><ul class="m-list">${u.requestsOut.map(f => person(f,
          `<span class="m-pending">en attente</span><button class="btn alt sm" data-act="m-cancel" data-arg="${f.id}">Annuler</button>`)).join('')}</ul>` : ''}
        <h3>Mes amis (${u.friends.length}) <button class="link" data-act="m-refresh">🔄 Actualiser</button></h3>
        ${u.friends.length ? `<ul class="m-list">${u.friends.map(f => person(f,
          `<button class="btn alt sm" data-act="m-remove" data-arg="${f.id}" title="Retirer de mes amis">Retirer</button>`)).join('')}</ul>`
          : '<p class="m-empty">Vous n\'avez pas encore d\'amis. Envoyez une demande avec leur pseudo ou leur code ami !</p>'}
        <p class="m-note">Vos amis peuvent ensuite rejoindre vos parties depuis « Nouvelle partie ».</p>`;
    },

    newgame() {
      const u = Accounts.current();
      const used = ngRows.map(r => r.accountId).filter(Boolean);
      const freeFriends = u.friends.filter(f => !used.includes(f.id));
      const rows = ngRows.map((r, k) => `
        <div class="ng-row">
          <select class="ng-tok" aria-label="Pion">${TOKENS.map(t => `<option ${t === r.token ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <span class="ng-name">${esc(r.name)}<small>${r.kind === 'me' ? 'Vous' : r.kind === 'friend' ? 'Ami(e)' : 'Ordinateur 🤖'}</small></span>
          ${r.kind === 'me' ? '<span></span>' : `<button class="btn alt sm" data-act="m-ngdel" data-arg="${k}" aria-label="Retirer">✕</button>`}
        </div>`).join('');
      const full = ngRows.length >= 6;
      const online = Accounts.mode === 'online' ? `
        <section class="m-card">
          <h3>🌐 En ligne avec des amis</h3>
          <p class="m-note">Chacun joue depuis son téléphone ou son ordinateur.</p>
          <button class="mbtn primary" data-act="net-create">Créer un salon</button>
          <form data-form="joinroom" class="m-form m-inline">
            <label>Rejoindre avec un code<input name="code" maxlength="5" placeholder="ABCDE" autocomplete="off" style="text-transform:uppercase"></label>
            <button class="mbtn" type="submit">Rejoindre</button>
          </form>
        </section>
        <h3>📺 Sur cet écran</h3>` : '';
      return `${online}
        <p class="m-note">De 2 à 6 joueurs sur le même écran. Les parties comptent dans les statistiques des comptes.</p>
        <div class="ng-rows">${rows}</div>
        <div class="m-row wrap">
          ${freeFriends.length ? `<select id="ng-friend" aria-label="Ami à ajouter">${freeFriends.map(f => `<option value="${f.id}">${f.avatar} ${esc(f.pseudo)}</option>`).join('')}</select>
            <button class="btn alt sm" data-act="m-ngfriend" ${full ? 'disabled' : ''}>+ Ajouter cet ami</button>`
          : `<button class="btn alt sm" data-act="m-go" data-arg="friends">👥 Ajouter des amis</button>`}
          <button class="btn alt sm" data-act="m-ngbot" ${full ? 'disabled' : ''}>+ Ordinateur</button>
        </div>
        <button class="mbtn primary" data-act="m-start" ${ngRows.length < 2 ? 'disabled' : ''}>🎲 Lancer la partie</button>`;
    },
  };

  SCREENS.lobby = () => {
    const r = Net.room, u = Accounts.current();
    if (!r) return `<p class="m-empty">${Net.connected() ? 'Préparation du salon…' : 'Connexion au serveur…'}</p>
      <button class="mbtn" data-act="m-go" data-arg="newgame">Retour</button>`;
    if (r.status !== 'lobby') return `<p class="m-empty">La partie a commencé !</p>
      <button class="mbtn primary" data-act="m-close">▶ Aller à la partie</button>`;
    const host = r.hostId === u.id;
    const total = r.members.length + r.bots;
    const others = r.members.filter(m => m.id !== u.id).map(m => m.token);
    const me = r.members.find(m => m.id === u.id) || {};
    const inRoom = r.members.map(m => m.id);
    const friends = u.friends.filter(f => !inRoom.includes(f.id));
    return `
      <div class="lobby-code"><small>Code du salon</small><b>${r.code}</b>
        <button class="link" data-act="m-copy" data-arg="${r.code}">Copier</button></div>
      <h3>Joueurs (${total}/6)</h3>
      <ul class="m-list">${r.members.map(m => `<li class="m-friend">
          <span class="m-avatar">${m.token}</span>
          <div><b>${esc(m.pseudo)} ${m.online ? '<span class="m-online-dot" title="En ligne"></span>' : '<small>(hors ligne)</small>'}</b>
            <small>${m.id === r.hostId ? '👑 Hôte' : 'Invité(e)'}${m.id === u.id ? ' · vous' : ''}</small></div>
          <span class="m-actions">${host && m.id !== u.id ? `<button class="btn alt sm" data-act="net-kick" data-arg="${m.id}">Retirer</button>` : ''}</span></li>`).join('')}
        ${r.bots ? `<li class="m-friend"><span class="m-avatar">🤖</span><div><b>${r.bots} ordinateur${r.bots > 1 ? 's' : ''}</b><small>Joués par l'hôte</small></div></li>` : ''}
      </ul>
      ${host ? `<div class="m-row"><span>Ordinateurs :</span>
          <button class="btn alt sm" data-act="net-bots" data-arg="${r.bots - 1}" ${r.bots <= 0 ? 'disabled' : ''}>−</button>
          <b>${r.bots}</b>
          <button class="btn alt sm" data-act="net-bots" data-arg="${r.bots + 1}" ${total >= 6 ? 'disabled' : ''}>+</button></div>` : ''}
      <h3>Mon pion</h3>
      <div class="m-avatars">${TOKENS.map(t => `<label><input type="radio" name="room-token" data-act="net-token" data-arg="${t}" ${t === me.token ? 'checked' : ''} ${others.includes(t) ? 'disabled' : ''}><span class="${others.includes(t) ? 'taken' : ''}">${t}</span></label>`).join('')}</div>
      ${r.status === 'lobby' ? `<h3>Inviter des amis</h3>
        ${friends.length ? `<ul class="m-list">${friends.map(f => `<li class="m-friend">${avatarHtml(f.avatar)}
            <div><b>${esc(f.pseudo)} ${f.online ? '<span class="m-online-dot"></span>' : ''}</b><small>${f.online ? 'En ligne' : 'Hors ligne : envoyez-lui le code'}</small></div>
            <span class="m-actions"><button class="btn ok sm" data-act="net-invite" data-arg="${f.id}" ${f.online ? '' : 'disabled'}>Inviter</button></span></li>`).join('')}</ul>`
          : `<p class="m-empty">Ajoutez des amis pour les inviter, ou partagez le code du salon.</p>`}` : ''}
      ${host ? `<button class="mbtn primary" data-act="net-start" ${total < 2 ? 'disabled' : ''}>🎲 Lancer la partie</button>`
        : '<p class="m-wait">⏳ En attente du lancement par l\'hôte…</p>'}
      <div class="m-row"><button class="mbtn" data-act="net-leave">🚪 Quitter le salon</button></div>`;
  };

  function avatarPicker(sel) {
    return `<div class="m-avatars">${TOKENS.map(t => `<label><input type="radio" name="avatar" value="${t}" ${t === sel ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  }

  /* ---------------------------- nouvelle partie ---------------------------- */
  function freeToken(pref) {
    const used = ngRows.map(r => r.token);
    return pref && !used.includes(pref) ? pref : TOKENS.find(t => !used.includes(t));
  }
  function initNewGame() {
    const u = Accounts.current();
    ngRows = [{ kind: 'me', accountId: u.id, name: u.pseudo, token: u.avatar }];
    ngRows.push({ kind: 'bot', name: 'Ordi 1', token: freeToken() });
  }
  function readNg() {
    document.querySelectorAll('.ng-tok').forEach((s, k) => { if (ngRows[k]) ngRows[k].token = s.value; });
  }
  function renameBots() { let n = 0; ngRows.forEach(r => { if (r.kind === 'bot') r.name = `Ordi ${++n}`; }); }

  /* -------------------------------- actions -------------------------------- */
  async function guard(fn) {
    try { await fn(); } catch (e) { setMsg(e.message || String(e)); }
    draw();
  }
  function afterLogin() {
    S = null; FX.length = 0;
    Net.connect();
    resetRenderer();
    msg = null; screen = 'home';
  }

  const actions = {
    menu: () => open('home'),
    'm-go': s => { msg = null; go(s); },
    'm-tab': t => { authTab = t; msg = null; draw(); },
    'm-close': hide,
    'm-refresh': () => guard(async () => { await Accounts.refresh(); msg = null; }),
    'm-resume': () => { S = loadSaved(); if (!S) return; hide(); if (R) R.sync(); render(); },
    'm-copy': code => { navigator.clipboard?.writeText(code).then(() => { setMsg('Code ami copié !', 'ok'); draw(); }, () => {}); },
    'm-logout': () => guard(async () => {
      if (S && !Net.active) save();
      Net.leaveQuiet();
      Net.disconnect();
      await Accounts.logout();
      S = null; FX.length = 0; await resetRenderer();
      screen = 'home'; setMsg('Vous êtes déconnecté(e).', 'ok');
    }),
    'm-accept': id => guard(async () => { await Accounts.accept(id); setMsg('Demande acceptée, vous êtes maintenant amis !', 'ok'); }),
    'm-decline': id => guard(async () => { await Accounts.decline(id); msg = null; }),
    'm-cancel': id => guard(async () => { await Accounts.cancel(id); msg = null; }),
    'm-remove': id => guard(async () => { if (confirm('Retirer cet ami de votre liste ?')) { await Accounts.removeFriend(id); msg = null; } }),
    'm-ngfriend': () => {
      readNg();
      const id = $('#ng-friend').value;
      const f = Accounts.current().friends.find(x => x.id === id);
      if (f && ngRows.length < 6) ngRows.push({ kind: 'friend', accountId: f.id, name: f.pseudo, token: freeToken(f.avatar) });
      draw();
    },
    'm-ngbot': () => { readNg(); if (ngRows.length < 6) ngRows.push({ kind: 'bot', name: '', token: freeToken() }); renameBots(); draw(); },
    'm-ngdel': k => { readNg(); ngRows.splice(+k, 1); renameBots(); draw(); },
    'm-start': () => {
      readNg();
      if (new Set(ngRows.map(r => r.token)).size !== ngRows.length) { setMsg('Chaque joueur doit avoir un pion différent.'); return draw(); }
      if (S && S.phase !== 'gameover' && !confirm('Abandonner la partie en cours ?')) return;
      Net.leaveQuiet();
      hide();
      newGame(ngRows.map(r => ({ name: r.name, token: r.token, bot: r.kind === 'bot', accountId: r.accountId || null })));
    },
  };

  const FORMS = {
    async login(f) {
      await Accounts.login(f.pseudo.value, f.pw.value);
      afterLogin();
    },
    async signup(f) {
      if (f.pw.value !== f.pw2.value) throw new Error('Les deux mots de passe ne sont pas identiques.');
      await Accounts.signup(f.pseudo.value, f.pw.value, (f.querySelector('[name=avatar]:checked') || {}).value);
      afterLogin();
      setMsg('Compte créé, bienvenue !', 'ok');
    },
    async profile(f) {
      await Accounts.updateProfile({ pseudo: f.pseudo.value, avatar: (f.querySelector('[name=avatar]:checked') || {}).value });
      setMsg('Profil enregistré.', 'ok');
    },
    async password(f) {
      await Accounts.changePassword(f.old.value, f.pw.value);
      setMsg('Mot de passe modifié.', 'ok');
    },
    async delete(f) {
      Net.leaveQuiet();
      const id = await Accounts.deleteAccount(f.pw.value);
      Net.disconnect();
      try { localStorage.removeItem(`${SAVE_KEY}:${id}`); } catch (e) { /* ignoré */ }
      S = null; FX.length = 0; await resetRenderer();
      screen = 'home'; setMsg('Votre compte a été supprimé.', 'ok');
    },
    async joinroom(f) {
      const code = f.code.value.trim().toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(code)) throw new Error('Le code d\'un salon fait 5 caractères.');
      Net.actions['net-join'](code);
    },
    async addfriend(f) {
      setMsg(await Accounts.sendRequest(f.q.value), 'ok');
    },
  };

  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]');
    if (!f || !FORMS[f.dataset.form]) return;
    e.preventDefault();
    const btn = f.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    guard(() => FORMS[f.dataset.form](f));
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !isOpen() || !$('#modal').classList.contains('hidden')) return;
    if (screen !== 'home') { msg = null; go('home'); } else if (S && S.phase !== 'gameover') hide();
  });

  return { open, hide, isOpen, refresh: () => isOpen() && draw(), actions };
})();
