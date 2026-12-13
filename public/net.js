'use strict';
/* =====================================================================
   KAPITALIST — partie en ligne (côté navigateur).
   L'hôte applique les règles et diffuse l'état ; les invités envoient
   leurs actions à l'hôte via le serveur et affichent l'état reçu.
   ===================================================================== */
const Net = (() => {
  let ws = null, retry = 0, room = null, pending = [], chat = [], invites = [];
  let active = false;   // une partie en ligne est affichée
  let lastTurnKey = '';
  const hostQueue = [];

  const myId = () => Accounts.currentId();
  const isHost = () => !!room && room.hostId === myId();
  const enabled = () => Accounts.mode === 'online' && !!myId();

  /* ------------------------------ connexion ------------------------------ */
  function connect() {
    if (!enabled() || (ws && ws.readyState <= 1)) return;
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { retry = 0; send({ t: 'hello' }); };
    ws.onmessage = e => { try { onMessage(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    ws.onclose = () => {
      ws = null;
      if (enabled()) setTimeout(connect, Math.min(10000, 800 * 2 ** retry++));
      refreshUi();
    };
  }
  function disconnect() { if (ws) { const w = ws; ws = null; w.onclose = null; w.close(); } room = null; active = false; refreshUi(); }
  function send(m) {
    if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; }
    toast('Connexion au serveur perdue… nouvelle tentative en cours.');
    connect();
    return false;
  }
  const connected = () => !!ws && ws.readyState === 1;

  /* ------------------------------ réception ------------------------------ */
  function onMessage(m) {
    switch (m.t) {
      case 'room': {
        const was = room;
        room = m.room;
        if (!room) { if (active) endOnline(); break; }
        // reprise d'une partie en cours (rechargement de la page, reconnexion…)
        if (m.state && (!active || !S)) enterGame(m.state);
        // l'hôte lance la partie dès que le serveur confirme
        if (room.status === 'playing' && was && was.status === 'lobby' && isHost() && !active) startAsHost();
        syncBoard();
        break;
      }
      case 'state':
        if (isHost()) break;
        if (!active) { enterGame(m.state, m.fx); break; }
        pending.push([m.state, m.fx || []]);
        pump();
        break;
      case 'action':
        if (isHost()) hostAction(m.from, m.act, m.arg);
        break;
      case 'left':
        if (isHost() && S) {
          const p = S.players.find(x => x.accountId === m.userId && !x.bot);
          if (p) { p.bot = true; p.name += ' (ordi)'; log(`${p.name.replace(' (ordi)', '')} a quitté la partie : un ordinateur prend sa place.`); render(); }
        }
        break;
      case 'closed':
        toast(m.reason || 'Le salon a été fermé.');
        room = null;
        if (active) endOnline();
        break;
      case 'invited':
        invites = invites.filter(i => i.code !== m.code);
        invites.push({ code: m.code, from: m.from });
        showInvites();
        break;
      case 'chat':
        chat.push(m); if (chat.length > 60) chat.shift();
        renderChat(true);
        break;
      case 'info': toast(m.text); break;
      case 'error': toast(m.text); break;
    }
    refreshUi();
  }
  function refreshUi() { Menu.refresh(); if (S && active) { renderPlayers(); renderChat(); } }

  /* ------------------------------ partie ------------------------------ */
  function enterGame(state, fx) {
    active = true;
    S = state; FX.length = 0;
    if (fx && fx.length && !isHost()) FX.push(...fx);
    closeModal(); Menu.hide();
    $('#chat').hidden = false;
    resetRenderer().then(() => render());
  }
  function startAsHost() {
    const used = room.members.map(x => x.token);
    const cfg = room.members.map(x => ({ name: x.pseudo, token: x.token, bot: false, accountId: x.id, photo: x.photo || null }));
    for (let k = 0; k < room.bots; k++) {
      const t = TOKENS.find(x => !used.includes(x)); used.push(t);
      cfg.push({ name: `Ordi ${k + 1}`, token: t, bot: true, accountId: null });
    }
    active = true;
    $('#chat').hidden = false;
    newGame(cfg, { freeParking: SET.freeParking !== false, board: SET.board || '95' });
  }
  function endOnline() {
    active = false; pending = []; hostQueue.length = 0;
    $('#chat').hidden = true;
    if (S && S.phase !== 'gameover') { S = null; FX.length = 0; resetRenderer(); Menu.open('home'); }
  }
  // Invité : applique les états reçus un par un (après chaque animation)
  function pump() {
    if (busy || !pending.length) return;
    const [st, fx] = pending.shift();
    S = st; FX.length = 0; FX.push(...fx);
    render();
  }
  // Hôte : diffuse l'état (et les animations à jouer) à chaque changement
  function pushState(fx) {
    if (!active || !isHost() || !S) return;
    send({ t: 'state', state: S, fx });
  }
  function notifyTurn() {
    if (!active || !S || S.phase === 'gameover') { document.title = 'Kapitalist'; return; }
    const a = actor();
    const mine = localHuman(a);
    const key = `${S.turn}:${S.phase}:${a.id}`;
    document.title = mine ? '▶ À vous de jouer ! — Kapitalist' : 'Kapitalist';
    if (mine && key !== lastTurnKey && !document.hasFocus()) toast('À vous de jouer !');
    lastTurnKey = key;
  }

  // Hôte : exécute une action envoyée par un joueur (après vérification)
  const OPS = () => ({ build, sell: sellHouse, mortgage, unmortgage });
  function hostAction(fromId, act, arg) {
    if (!S || S.phase === 'gameover') return;
    if (act === 'tdraft') return hostDraft(fromId, arg); // aperçu en direct : jamais mis en attente
    if (busy) { hostQueue.push([fromId, act, arg]); return; }
    const p = S.players.find(x => !x.bot && !x.bankrupt && x.accountId === fromId);
    if (!p) return;
    const myTurn = cur() === p && S.phase !== 'auction';
    switch (act) {
      case 'roll': case 'buy': case 'pass': case 'end': case 'payjail': case 'card':
        if (myTurn) ({ roll, buy, pass, end: endTurn, payjail: payJail, card: useJailCard })[act]();
        return;
      case 'bankrupt':
        declareBankrupt(p); // à tout moment, même hors de son tour
        return;
      case 'bid':
        if (S.phase === 'auction' && auctionBidder() === p) auctionBid(+arg);
        return;
      case 'fold':
        if (S.phase === 'auction' && auctionBidder() === p) auctionFold();
        return;
      case 'build': case 'sell': case 'mortgage': case 'unmortgage': {
        const i = +arg;
        if (S.phase !== 'auction' && S.props[i] && S.props[i].owner === p.id) { OPS()[act](p.id, i); render(); }
        return;
      }
      case 'propose':
        if (myTurn) hostPropose(p, arg);
        return;
      case 'counter': { // le destinataire renvoie une proposition modifiée
        const pt = S.pendingTrade;
        if (!pt || S.players[pt.b] !== p || (pt.round || 0) >= MAX_COUNTERS) return;
        const o = arg && arg.offer;
        if (!validOffer(p.id, pt.a, o)) return notice(p.id, 'Contre-offre impossible.');
        S.pendingTrade = null;
        o.giveA = o.giveA.map(Number); o.giveB = o.giveB.map(Number);
        log(`↩️ ${p.name} fait une contre-offre à ${S.players[pt.a].name}.`);
        deliverOffer(p, S.players[pt.a], o, (pt.round || 0) + 1, true);
        render();
        return;
      }
      case 'respond': {
        const pt = S.pendingTrade;
        if (!pt || S.players[pt.b] !== p) return;
        S.pendingTrade = null;
        const ok = arg && validOffer(pt.a, pt.b, pt.offer);
        S.tradeLive = { id: pt.id, a: pt.a, b: pt.b, offer: pt.offer, status: ok ? 'accepted' : 'refused' };
        if (ok) {
          trade = { a: pt.a, b: pt.b, offer: pt.offer }; execTrade();
          notice(pt.a, `✅ ${p.name} accepte votre échange.`);
        } else {
          log(`${p.name} refuse l'échange.`);
          notice(pt.a, `❌ ${p.name} refuse votre échange.`);
        }
        render();
        return;
      }
    }
  }
  function drainHost() { while (!busy && hostQueue.length) hostAction(...hostQueue.shift()); }

  function validOffer(a, b, o) {
    if (!o || !Array.isArray(o.giveA) || !Array.isArray(o.giveB)) return false;
    const A = S.players[a], B = S.players[b];
    if (!A || !B || A.bankrupt || B.bankrupt || a === b) return false;
    const ta = tradables(a), tb = tradables(b);
    return o.giveA.every(i => ta.includes(+i)) && o.giveB.every(i => tb.includes(+i))
      && Number.isFinite(o.ma) && Number.isFinite(o.mb) && o.ma >= 0 && o.mb >= 0 && o.ma <= Math.max(0, A.money) && o.mb <= Math.max(0, B.money)
      && (o.giveA.length || o.giveB.length || o.ma || o.mb);
  }
  function hostPropose(p, arg) {
    const b = +(arg && arg.b);
    const o = arg && arg.offer;
    if (!S.players[b] || !validOffer(p.id, b, o)) return notice(p.id, 'Échange impossible.');
    o.giveA = o.giveA.map(Number); o.giveB = o.giveB.map(Number);
    log(`🤝 ${p.name} propose un échange à ${S.players[b].name}…`);
    deliverOffer(p, S.players[b], o, 0, false);
    render();
  }
  // Transmet une proposition (ou une contre-offre) : l'ordinateur répond aussitôt,
  // un humain la reçoit sur son appareil.
  function deliverOffer(A, B, o, round, isCounter) {
    const id = Date.now() + Math.random();
    if (B.bot) {
      if (botAcceptsTrade(B, A, o)) {
        S.tradeLive = { id, a: A.id, b: B.id, offer: o, status: 'accepted', counter: isCounter };
        trade = { a: A.id, b: B.id, offer: o }; execTrade();
        notice(A.id, `✅ ${B.name} accepte ${isCounter ? 'votre contre-offre' : 'l\'échange'}.`);
        return;
      }
      const c = round < MAX_COUNTERS ? botCounter(B, A, o) : null;
      if (c) {
        log(`↩️ ${B.name} refuse et fait une contre-offre à ${A.name}.`);
        S.pendingTrade = { id, a: B.id, b: A.id, offer: c, round: round + 1, isCounter: true };
        S.tradeLive = { id, a: B.id, b: A.id, offer: c, status: 'pending', counter: true };
        return;
      }
      S.tradeLive = { id, a: A.id, b: B.id, offer: o, status: 'refused', counter: isCounter };
      log(`${B.name} refuse l'échange proposé par ${A.name}.`);
      notice(A.id, `❌ ${B.name} refuse l'échange.`);
      return;
    }
    S.pendingTrade = { id, a: A.id, b: B.id, offer: o, round, isCounter };
    S.tradeLive = { id, a: A.id, b: B.id, offer: o, status: 'pending', counter: isCounter };
  }
  // Échange en cours de préparation : diffusé à tous les joueurs
  function hostDraft(fromId, arg) {
    const p = S.players.find(x => !x.bot && !x.bankrupt && x.accountId === fromId);
    if (!p) return;
    const L = S.tradeLive;
    if (!arg) {
      if (!L || L.a !== p.id || L.status !== 'draft') return;
      S.tradeLive = null;
    } else {
      const b = +arg.b, o = arg.offer || {}, B = S.players[b];
      if (!B || B.bankrupt || b === p.id) return;
      const ta = tradables(p.id), tb = tradables(b);
      const num = v => Math.max(0, Math.floor(+v || 0));
      const offer = {
        giveA: (Array.isArray(o.giveA) ? o.giveA : []).map(Number).filter(i => ta.includes(i)).slice(0, 30),
        giveB: (Array.isArray(o.giveB) ? o.giveB : []).map(Number).filter(i => tb.includes(i)).slice(0, 30),
        ma: Math.min(num(o.ma), Math.max(0, p.money)), mb: Math.min(num(o.mb), Math.max(0, B.money)),
      };
      S.tradeLive = { id: L && L.a === p.id && L.status === 'draft' ? L.id : Date.now(), a: p.id, b, offer, status: 'draft' };
    }
    pushState([]);
    if (!busy) renderLiveTrade();
  }
  function notice(pid, text) {
    S.notices = (S.notices || []).slice(-10);
    S.notices.push({ id: Date.now() + Math.random(), pid, text });
  }

  // Affiche les messages et propositions qui me concernent
  let seenNotices = new Set(), seenTrade = null;
  function showPrivate() {
    if (!S) return;
    (S.notices || []).forEach(n => {
      if (seenNotices.has(n.id)) return;
      seenNotices.add(n.id);
      if (localHuman(S.players[n.pid])) toast(n.text);
    });
    const pt = S.pendingTrade;
    if (pt && pt.id !== seenTrade && localHuman(S.players[pt.b])) {
      seenTrade = pt.id;
      showTradeOffer(pt, false);
    }
  }

  /* ------------------------------ discussion ------------------------------ */
  let unread = 0;
  function renderChat(incoming) {
    const box = $('#chat');
    if (!box || !active) return;
    box.hidden = false;
    const list = box.querySelector('ul');
    list.innerHTML = chat.map(c => `<li><b>${c.token} ${esc(c.from)}</b> ${esc(c.text)}</li>`).join('') || '<li class="muted">Dites bonjour à vos amis !</li>';
    list.scrollTop = list.scrollHeight;
    if (incoming) { unread++; box.classList.add('ping'); setTimeout(() => box.classList.remove('ping'), 600); }
  }
  function sendChat() {
    const inp = $('#chat-input');
    const text = inp.value.trim();
    if (!text) return;
    if (send({ t: 'chat', text })) inp.value = '';
  }

  /* ------------------------------ invitations ------------------------------ */
  function showInvites() {
    let el = $('#invites');
    if (!el) { el = document.createElement('div'); el.id = 'invites'; document.body.appendChild(el); }
    el.innerHTML = invites.map(i => `<div class="invite">
      ${avatarFor(i.from)}
      <div><b>${esc(i.from.pseudo)}</b> vous invite à une partie !<small>Salon ${i.code}</small></div>
      <button class="btn ok sm" data-act="net-join" data-arg="${i.code}">Rejoindre</button>
      <button class="btn alt sm" data-act="net-dismiss" data-arg="${i.code}" aria-label="Ignorer">✕</button></div>`).join('');
  }

  const actions = {
    'net-create': () => { if (S && S.phase !== 'gameover' && !active && !confirm('Abandonner la partie en cours ?')) return; send({ t: 'create' }); Menu.open('lobby'); },
    'net-join': code => {
      invites = invites.filter(i => i.code !== code); showInvites();
      send({ t: 'join', code }); Menu.open('lobby');
    },
    'net-dismiss': code => { invites = invites.filter(i => i.code !== code); showInvites(); },
    'net-leave': () => {
      if (active && S && S.phase !== 'gameover' && !confirm(isHost() ? 'Quitter va arrêter la partie pour tout le monde. Continuer ?' : 'Quitter la partie ? Un ordinateur jouera à votre place.')) return;
      send({ t: 'leave' }); room = null;
      if (active) { active = false; $('#chat').hidden = true; S = null; FX.length = 0; resetRenderer(); }
      Menu.open('home');
    },
    'net-invite': id => send({ t: 'invite', userId: id }),
    'net-token': t => send({ t: 'token', token: t }),
    'net-bots': n => send({ t: 'bots', n: +n }),
    'net-kick': id => send({ t: 'kick', userId: id }),
    'net-start': () => send({ t: 'start' }),
    'net-chat': sendChat,
  };
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'chat-input') sendChat(); });

  // L'hôte annonce son choix de plateau au salon ; les invités le voient (et le plateau du fond change)
  function syncBoard() {
    if (!room || room.status !== 'lobby') return;
    const mine = BOARDS[SET.board] ? SET.board : '95';
    const fp = SET.freeParking !== false;
    if (isHost()) { if ((room.board || '95') !== mine || (room.freeParking !== false) !== fp) send({ t: 'board', board: mine, freeParking: fp }); }
    else if (!S && BOARDS[room.board] && room.board !== BOARD_ID) { useBoard(room.board); SET.board = room.board; resetRenderer(); }
  }

  // quitte le salon sans rien demander (nouvelle partie locale, déconnexion…)
  function leaveQuiet() {
    if (room) send({ t: 'leave' });
    room = null; active = false; pending = []; hostQueue.length = 0;
    const c = $('#chat'); if (c) c.hidden = true;
  }

  return {
    connect, disconnect, leaveQuiet, send, actions, connected,
    get room() { return room; },
    get active() { return active; },
    isHost, pushState, pump, drainHost, showPrivate, notifyTurn, syncBoard,
    // envoie une action de jeu à l'hôte (ou l'exécute si je suis l'hôte)
    act(act, arg) { if (isHost()) hostAction(myId(), act, arg); else send({ t: 'action', act, arg }); },
    endGame(winner, money) { if (isHost()) send({ t: 'end', winner, money }); },
  };
})();
