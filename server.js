'use strict';
/*
 * Duskturn server: serves the app and runs every game room over WebSockets.
 * Rooms live in memory, so restarting the server ends any games in progress.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const { Game, RuleError, botMove, MIN_PLAYERS, MAX_PLAYERS, HAND_SIZE, MIN_HAND, MAX_HAND } = require('./game');
const createSocial = require('./social');

const PORT = process.env.PORT || 3000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 500;
const BOT_DELAY = Number(process.env.BOT_DELAY_MS) || 1500;
const AWAY_TURN_MS = 12_000;          // only for someone who lost connection
const LOBBY_GRACE_MS = 60_000;        // how long a dropped player keeps a lobby seat
const HOST_GRACE_MS = 15_000;         // then someone else becomes host
const EMPTY_ROOM_MS = 10 * 60_000;    // delete a room after everyone has gone
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const BOT_NAMES = ['Robo Asha', 'Robo Kabir', 'Robo Mina', 'Robo Zed', 'Robo Tara', 'Robo Leo', 'Robo Nia', 'Robo Omar', 'Robo Pia'];
const TARGETS = [0, 200, 500];        // 0 = a single round
const AVATARS = 27;                   // pictures players can pick, 0 to 26
const BOT_AVATAR = 100;               // robots use 100 to 103
const TEASE_EMOJI = 12;               // how many of each the app offers
const TEASE_LINES = 12;
const CHAT_KEEP = 50;                 // messages a room remembers
const CHAT_LENGTH = 200;

// ---------- app files ----------
const MANIFEST = JSON.stringify({
  name: 'Duskturn', short_name: 'Duskturn', start_url: '/', display: 'standalone',
  orientation: 'portrait', background_color: '#cfe6ee', theme_color: '#cfe6ee',
  icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
});
const file = (name) => fs.readFileSync(path.join(__dirname, name));
const ROUTES = {
  '/': ['text/html; charset=utf-8', file('index.html')],
  '/icon.png': ['image/png', file('icon.png')],
  '/manifest.webmanifest': ['application/manifest+json', MANIFEST],
  '/health': ['text/plain', 'ok'],
};

const server = http.createServer((req, res) => {
  const route = ROUTES[req.url.split('?')[0]];
  if (!route || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  res.writeHead(200, {
    'Content-Type': route[0],
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  return res.end(req.method === 'HEAD' ? undefined : route[1]);
});

// ---------- rooms ----------
const rooms = new Map();
const humans = (room) => room.players.filter((p) => !p.bot);
const online = (p) => p.bot || (p.ws !== null && p.ws.readyState === WebSocket.OPEN);
const statusOf = (p) => (p.bot ? 'online' : !online(p) ? 'offline' : p.ws.away ? 'away' : 'online');
const isWaiting = (room, p) => room.phase === 'playing' && !room.game.order.includes(p.id);
const anyoneHere = (room) => humans(room).some(online);
const cleanAvatar = (n) => (Number.isInteger(n) && n >= 0 && n < AVATARS ? n : crypto.randomInt(AVATARS));
const newId = () => crypto.randomBytes(6).toString('hex');

function newCode() {
  let code;
  do {
    code = Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function cleanName(raw) {
  const name = String(raw ?? '').replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...name].slice(0, 14).join('') || 'Player';
}

function uniqueName(room, name) {
  const taken = new Set(room.players.map((p) => p.name));
  if (!taken.has(name)) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`)) return `${name} ${i}`;
}

function send(ws, msg) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room) {
  const events = room.game ? room.game.takeEvents() : [];
  const base = {
    t: 'state',
    code: room.code,
    phase: room.phase,
    host: room.host,
    settings: room.settings,
    round: room.round,
    max: MAX_PLAYERS,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, bot: p.bot, online: online(p), status: statusOf(p),
      waiting: isWaiting(room, p), uid: p.uid, score: p.score,
    })),
    results: room.results,
    events,
    msLeft: room.deadline ? Math.max(0, room.deadline - Date.now()) : null,
    msTotal: room.deadline ? room.turnMs : null,
  };
  for (const p of humans(room)) {
    if (online(p)) send(p.ws, { ...base, you: p.id, game: room.game ? room.game.view(p.id) : null });
  }
}

function clearTurn(room) {
  clearTimeout(room.timer);
  room.timer = null;
  room.deadline = null;
  room.turnKey = null;
}

// Decide who acts next. Turns have no time limit; the clock only runs for robots
// and for players who lost connection, so a game never gets stuck.
function schedule(room) {
  const { game } = room;
  if (room.phase !== 'playing' || !game || game.over || !anyoneHere(room)) return clearTurn(room);
  const actor = room.players.find((p) => p.id === game.current);
  const here = online(actor);
  const key = `${game.moves}:${here}:${game.choosing}`;
  if (key === room.turnKey) return undefined;
  clearTurn(room);
  room.turnKey = key;
  if (actor.bot) {
    room.timer = setTimeout(() => act(room, () => botMove(game, actor.id)), BOT_DELAY * (0.8 + Math.random() * 0.5));
    return undefined;
  }
  if (here) return undefined;
  room.turnMs = AWAY_TURN_MS;
  room.deadline = Date.now() + AWAY_TURN_MS;
  room.timer = setTimeout(() => act(room, () => {
    game.log({ t: 'timeout', who: actor.id });
    game.passFor(actor.id);
  }), AWAY_TURN_MS);
  return undefined;
}

function act(room, move) {
  try {
    move();
  } catch (err) {
    // A timer or bot move should never fail; log it rather than crash the server.
    console.error(`Room ${room.code}:`, err);
    clearTurn(room);
  }
  settle(room);
}

function settle(room) {
  if (room.phase === 'playing' && room.game.over) endRound(room);
  schedule(room);
  broadcast(room);
}

function startRound(room) {
  const ids = room.players.map((p) => p.id);
  room.game = new Game(ids, { first: room.round % ids.length, multi: !room.settings.single, hand: room.settings.hand });
  room.round++;
  room.results = null;
  room.phase = 'playing';
  clearTurn(room);
}

function endRound(room) {
  const { game } = room;
  const rows = game.results();
  const winner = room.players.find((p) => p.id === game.winner);
  const gained = rows.reduce((sum, r) => sum + r.points, 0);
  if (winner) winner.score += gained;
  const { target } = room.settings;
  const done = target === 0 || (winner && winner.score >= target) || room.players.length < MIN_PLAYERS;
  room.phase = done ? 'gameEnd' : 'roundEnd';
  room.results = { winner: game.winner, gained, rows };
  if (done) {
    const uids = rows.map((row) => room.players.find((p) => p.id === row.id)?.uid).filter(Boolean);
    social.record(uids, winner?.uid);
  }
  clearTurn(room);
}

function backToLobby(room) {
  room.phase = 'lobby';
  room.game = null;
  room.results = null;
  room.round = 0;
  room.players.forEach((p) => { p.score = 0; });
  // Free the seats of anyone who never came back.
  room.players = room.players.filter(online);
  clearTurn(room);
}

function deleteRoom(room) {
  clearTurn(room);
  clearTimeout(room.emptyTimer);
  room.players.forEach((p) => { clearTimeout(p.awayTimer); clearTimeout(p.hostTimer); });
  rooms.delete(room.code);
}

function pickHost(room) {
  const next = humans(room).find(online) || humans(room)[0];
  if (next) room.host = next.id;
}

function removePlayer(room, id) {
  const player = room.players.find((p) => p.id === id);
  if (!player) return;
  clearTimeout(player.awayTimer);
  clearTimeout(player.hostTimer);
  room.players = room.players.filter((p) => p !== player);
  if (player.ws) { player.ws.seat = null; player.ws = null; }
  if (!humans(room).length) { deleteRoom(room); return; }
  if (room.host === id) pickHost(room);
  if (room.phase === 'playing') {
    if (room.game.order.includes(id)) room.game.log({ t: 'left', name: player.name });
    room.game.removePlayer(id);
  }
  settle(room);
}

function addPlayer(room, { name, avatar, bot = false, ws = null }) {
  const player = {
    id: newId(), token: bot ? null : crypto.randomBytes(18).toString('base64url'),
    name: uniqueName(room, name), avatar, bot, uid: null, ws: null, score: 0, awayTimer: null, hostTimer: null,
  };
  room.players.push(player);
  if (ws) seat(room, player, ws);
  return player;
}

function seat(room, player, ws) {
  if (player.ws && player.ws !== ws) {
    const old = player.ws;
    old.seat = null;
    send(old, { t: 'gone', msg: 'This game was opened somewhere else.' });
    old.close();
  }
  clearTimeout(player.awayTimer);
  clearTimeout(player.hostTimer);
  clearTimeout(room.emptyTimer);
  player.ws = ws;
  ws.seat = { room, player };
  if (ws.user) player.uid = ws.user.id;
  social.changed(ws);
  send(ws, { t: 'joined', code: room.code, id: player.id, token: player.token });
  send(ws, { t: 'chat', all: true, messages: room.chat });
}

function onDisconnect(ws) {
  if (!ws.seat) return;
  const { room, player } = ws.seat;
  ws.seat = null;
  if (player.ws !== ws) return;
  player.ws = null;
  if (room.phase === 'playing') room.game.setChoosing(player.id, false);
  if (room.host === player.id) {
    player.hostTimer = setTimeout(() => { pickHost(room); broadcast(room); }, HOST_GRACE_MS);
  }
  if (room.phase === 'lobby') {
    player.awayTimer = setTimeout(() => {
      if (room.phase === 'lobby' && !player.ws) removePlayer(room, player.id);
    }, LOBBY_GRACE_MS);
  }
  if (!anyoneHere(room)) {
    clearTimeout(room.emptyTimer);
    room.emptyTimer = setTimeout(() => deleteRoom(room), EMPTY_ROOM_MS);
  }
  settle(room);
}

// ---------- messages ----------
const stop = (msg) => { throw new RuleError(msg); };

const outside = {
  create(ws, m) {
    if (rooms.size >= MAX_ROOMS) stop('The server is full right now. Try again in a few minutes.');
    const room = {
      code: newCode(), phase: 'lobby', host: null, players: [], game: null, results: null, round: 0,
      settings: { target: 0, single: true, hand: HAND_SIZE }, // single: one card per turn
      chat: [], timer: null, deadline: null, turnMs: 0, turnKey: null, emptyTimer: null,
    };
    rooms.set(room.code, room);
    room.host = addPlayer(room, { name: cleanName(m.name), avatar: cleanAvatar(m.avatar), ws }).id;
    broadcast(room);
  },
  join(ws, m) {
    const room = rooms.get(String(m.code ?? '').trim().toUpperCase());
    if (!room) stop('No room has that code. Check it with whoever invited you.');
    if (room.players.length >= MAX_PLAYERS) stop(`That room is full (${MAX_PLAYERS} players).`);
    const player = addPlayer(room, { name: cleanName(m.name), avatar: cleanAvatar(m.avatar), ws });
    // Mid-round joiners watch, and are dealt in when the next round starts.
    if (room.phase === 'playing') room.game.log({ t: 'joined', name: player.name });
    broadcast(room);
  },
  resume(ws, m) {
    const room = rooms.get(String(m.code ?? ''));
    const player = room && typeof m.token === 'string' && room.players.find((p) => p.token === m.token);
    if (!player) return send(ws, { t: 'gone', msg: 'That game has ended.' });
    seat(room, player, ws);
    return settle(room);
  },
};

const hostOnly = {
  addBot(room) {
    if (room.phase === 'playing') stop('Wait for the round to end.');
    if (room.players.length >= MAX_PLAYERS) stop(`A room holds ${MAX_PLAYERS} players.`);
    const used = new Set(room.players.map((p) => p.name));
    const worn = new Set(room.players.map((p) => p.avatar));
    const free = [0, 1, 2, 3].map((i) => BOT_AVATAR + i).find((n) => !worn.has(n));
    addPlayer(room, { name: BOT_NAMES.find((n) => !used.has(n)) || 'Robo', avatar: free ?? BOT_AVATAR, bot: true });
  },
  kick(room, m) {
    if (room.phase === 'playing') stop('Wait for the round to end.');
    const target = room.players.find((p) => p.id === m.id);
    if (!target || target.id === room.host) return;
    send(target.ws, { t: 'gone', msg: 'The host removed you from the room.' });
    removePlayer(room, target.id);
  },
  settings(room, m) {
    if (room.phase !== 'lobby') stop('Settings can only change in the lobby.');
    if (TARGETS.includes(m.target)) room.settings.target = m.target;
    if (Number.isInteger(m.hand) && m.hand >= MIN_HAND && m.hand <= MAX_HAND) room.settings.hand = m.hand;
    if (typeof m.single === 'boolean') room.settings.single = m.single;
  },
  start(room) {
    if (room.phase !== 'lobby') return;
    if (room.players.length < MIN_PLAYERS) stop('You need at least 2 players. Invite someone or add a robot.');
    startRound(room);
  },
  next(room) {
    if (room.phase !== 'roundEnd') return;
    if (room.players.length < MIN_PLAYERS) backToLobby(room);
    else startRound(room);
  },
  lobby(room) {
    if (room.phase === 'roundEnd' || room.phase === 'gameEnd') backToLobby(room);
  },
};

const moves = {
  play: (game, id, m) => game.play(id, m.card, m.color),
  draw: (game, id) => game.drawOne(id),
  keep: (game, id) => game.keep(id),
  done: (game, id) => game.done(id),
  accept: (game, id) => game.respond(id, false),
  challenge: (game, id) => game.respond(id, true),
  last: (game, id) => game.callLast(id),
  choosing: (game, id, m) => game.setChoosing(id, m.on === true),
};

// Chat stays inside its room: it is only sent to that room's players, and it is
// forgotten when the room closes.
function chat(room, player, ws, m) {
  const text = [...String(m.text ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim()].slice(0, CHAT_LENGTH).join('');
  if (!text) return;
  if (Date.now() - (ws.lastChat || 0) < 500) stop('Slow down a little.');
  ws.lastChat = Date.now();
  const message = { from: player.id, name: player.name, avatar: player.avatar, text };
  room.chat.push(message);
  if (room.chat.length > CHAT_KEEP) room.chat.shift();
  for (const p of humans(room)) send(p.ws, { t: 'chat', messages: [message] });
}

// Quick jokes: an emoji thrown at someone, or a ready-made line. Only numbers
// are sent, so nobody can slip in their own text.
function tease(room, player, ws, m) {
  const pick = (n, max) => (Number.isInteger(n) && n >= 0 && n < max ? n : null);
  const emoji = pick(m.emoji, TEASE_EMOJI), line = pick(m.line, TEASE_LINES);
  if ((emoji === null) === (line === null)) return;
  if (Date.now() - (ws.lastTease || 0) < 1200) stop('One at a time!');
  ws.lastTease = Date.now();
  const to = room.players.some((p) => p.id === m.to && p !== player) ? m.to : null;
  for (const p of humans(room)) send(p.ws, { t: 'tease', from: player.id, to, emoji, line });
}

const has = (table, key) => Object.prototype.hasOwnProperty.call(table, key);

function onMessage(ws, raw) {
  // Allow short bursts, then about 10 messages a second.
  const now = Date.now();
  ws.credit = Math.min(30, ws.credit + (now - ws.lastMsg) / 100);
  ws.lastMsg = now;
  if (ws.credit < 1) return;
  ws.credit--;

  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  if (m.t === 'ping') { send(ws, { t: 'pong' }); return; }
  if (m.t === 'away') { setAway(ws, m.on === true); return; }
  if (m.t === 'profile' && ws.seat && m.avatar !== undefined) {
    ws.seat.player.avatar = cleanAvatar(m.avatar);
    broadcast(ws.seat.room);
    if (!ws.user) return;
  }
  if (social.handles(m.t)) {
    try { social.handle(ws, m); } catch (err) {
      if (!(err instanceof RuleError)) console.error(err);
      send(ws, { t: 'error', soft: true, msg: err instanceof RuleError ? err.message : 'That did not work. Try again.' });
    }
    return;
  }

  try {
    if (!ws.seat) {
      if (has(outside, m.t)) outside[m.t](ws, m);
      return;
    }
    const { room, player } = ws.seat;
    if (m.t === 'leave') { removePlayer(room, player.id); social.changed(ws); return; }
    if (m.t === 'chat') { chat(room, player, ws, m); return; }
    if (m.t === 'tease') { tease(room, player, ws, m); return; }
    if (has(hostOnly, m.t)) {
      if (room.host !== player.id) stop('Only the host can do that.');
      hostOnly[m.t](room, m);
      if (rooms.has(room.code)) settle(room);
    } else if (has(moves, m.t)) {
      if (room.phase !== 'playing') return;
      moves[m.t](room.game, player.id, m);
      settle(room);
    }
  } catch (err) {
    if (err instanceof RuleError) send(ws, { t: 'error', msg: err.message });
    else { console.error(err); send(ws, { t: 'error', msg: 'That did not work. Try again.' }); }
  }
}

function setAway(ws, on) {
  if (ws.away === on) return;
  ws.away = on;
  social.changed(ws);
  if (ws.seat) broadcast(ws.seat.room);
}

// A profile finished loading or changed: link it to the seat this person is in.
function onIdentity(ws) {
  if (!ws.seat) return;
  const { room, player } = ws.seat;
  player.uid = ws.user.id;
  broadcast(room);
}

const social = createSocial({ send, cleanName, cleanAvatar, onIdentity });

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
wss.on('connection', (ws) => {
  ws.seat = null;
  ws.user = null;
  ws.away = false;
  ws.alive = true;
  ws.credit = 30;
  ws.lastMsg = Date.now();
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => { ws.alive = true; onMessage(ws, raw); });
  ws.on('close', () => { onDisconnect(ws); social.detach(ws); });
  ws.on('error', () => ws.terminate());
});

// Drop connections that have silently died (phone locked, train tunnel).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20_000).unref();

server.listen(PORT, () => console.log(`Duskturn is running on port ${PORT}`));
