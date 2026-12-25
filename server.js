'use strict';
/*
 * DuskTurn server: serves the app and runs every game room over WebSockets.
 * Rooms live in memory, so restarting the server ends any games in progress.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const { Game, RuleError, botMove, MIN_PLAYERS, MAX_PLAYERS, HAND_SIZE, MIN_HAND, MAX_HAND } = require('./game');
const { makeChatter, personaFor, KINDS, EMOJI: TEASES, LINE_COUNT } = require('./chatter');
const createSocial = require('./social');

const PORT = process.env.PORT || 3000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 500;
const BOT_DELAY = Number(process.env.BOT_DELAY_MS) || 1500;
const TURN_MS = Number(process.env.TURN_MS) || 5000; // timed games: to play a card
const ANSWER_MS = 2 * TURN_MS;         // timed games: to decide on a +4
const READY_WAIT_MS = 4000;          // extra time for a slow phone to finish its animations
const MINUTE_MS = Number(process.env.MINUTE_MS) || 60_000;
const MAX_MINUTES = 120;              // longest time limit a host can set
const AWAY_TURN_MS = 12_000;          // only for someone who lost connection
const LOBBY_GRACE_MS = 60_000;        // how long a dropped player keeps a lobby seat
const HOST_GRACE_MS = 15_000;         // then someone else becomes host
const EMPTY_ROOM_MS = 10 * 60_000;    // delete a room after everyone has gone
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const BOT_NAMES = ['Ayesha', 'Omar', 'Michelle', 'Daniel', 'Sarah', 'Kabir']; // if the app doesn't pick one
const TARGETS = [0, 200, 500];        // 0 = a single round
const BEST_OF = [0, 3, 5];            // or: the first to win this many rounds
// Pictures players can pick: 0 to 99, then on from 200 (100 to 103 are the robots).
const AVATARS = 223;
const isAvatar = (n) => Number.isInteger(n) && ((n >= 0 && n < 100) || (n >= 200 && n < 100 + AVATARS));
const BOT_AVATAR = 100;               // robots use 100 to 103
const APP_VERSION = 2;                // apps older than this can't show these rules
const FAST = Boolean(process.env.FAST_STAGES); // tests skip the waiting below
const READ_RULES_MS = FAST ? 0 : 5000; // time to read the points rules before it can stop
const SMALL_ROOM = 4;                 // a normal room; the host can switch to a large one
const MAX_WATCHERS = 10;              // people in a room where only robots play
const GATHER_MS = 2300;               // cards gather after the shuffle
const DEAL_STEP_MS = (total) => (total > 60 ? 62 : total > 48 ? 80 : total > 32 ? 105 : 125); // one card at a time
const CHAT_KEEP = 100;                // messages a room remembers
const CHAT_LENGTH = 200;

// ---------- app files ----------
const MANIFEST = JSON.stringify({
  name: 'DuskTurn', short_name: 'DuskTurn', start_url: '/', display: 'standalone',
  orientation: 'portrait', background_color: '#cfe6ee', theme_color: '#cfe6ee',
  icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
});
const page = fs.readFileSync(path.join(__dirname, 'index.html'));
const BUILD = crypto.createHash('sha256').update(page).digest('hex').slice(0, 12); // so open pages notice an update
const file = (name) => fs.readFileSync(path.join(__dirname, name));
const ROUTES = {
  '/': ['text/html; charset=utf-8', page],
  '/icon.png': ['image/png', file('icon.png')],
  '/faces.woff2': ['font/woff2', file('faces.woff2'), true], // the avatar pictures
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
    // The pictures' address changes when they do, so browsers can keep them.
    'Cache-Control': route[2] ? 'public, max-age=31536000, immutable' : 'no-cache',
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
const inRound = (room) => room.phase === 'dealing' || room.phase === 'playing';
const isBusy = (room) => room.phase === 'shuffling' || inRound(room);
// In a "watch robots" room the people only watch: they never get a seat or cards.
const seated = (room) => room.players.filter((p) => !p.watch);
const isWaiting = (room, p) => !p.watch && inRound(room) && !room.game.order.includes(p.id);
const anyoneHere = (room) => humans(room).some(online);
const cleanAvatar = (n) => (isAvatar(n) ? n : crypto.randomInt(27));
// Robots may wear any player picture, or one of the four robot faces.
const cleanPersona = (x) => (KINDS.includes(x) ? x : null);
const cleanBotAvatar = (n) => (Number.isInteger(n) && n >= BOT_AVATAR && n < BOT_AVATAR + 4 ? n : cleanAvatar(n));
const cleanRid = (raw) => String(raw ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 12) || null;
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

// Games won in this room. Kept by person, so leaving and coming back doesn't lose them.
const winKey = (p) => (p.bot ? `robot:${p.rid || p.id}` : p.uid ? `user:${p.uid}` : p.id);

function broadcast(room) {
  const events = room.game ? room.game.takeEvents() : [];
  const base = {
    t: 'state',
    code: room.code,
    phase: room.phase,
    host: room.host,
    watch: room.watch,
    settings: room.settings,
    round: room.round,
    max: maxOf(room),
    players: room.players.map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, bot: p.bot, online: online(p), status: statusOf(p),
      waiting: isWaiting(room, p), uid: p.uid, rid: p.rid, score: p.score, team: p.team,
      persona: p.persona, mood: chatter.moodOf(room, p), watch: p.watch, rounds: p.rounds, wins: room.wins.get(winKey(p)) || 0,
    })),
    results: room.results,
    shuffle: room.phase === 'shuffling' ? { seed: room.shuffle.seed, ms: Date.now() - room.shuffle.at, hold: room.shuffle.hold } : null,
    events,
    clock: room.clockLeft === null ? null : { left: clockLeft(room), on: room.clockEnd !== null },
    msLeft: room.deadline ? Math.max(0, room.deadline - Date.now()) : null,
    msTotal: room.deadline ? room.turnMs : null,
  };
  for (const p of humans(room)) {
    if (online(p)) send(p.ws, { ...base, you: p.id, game: room.game ? room.game.view(p.id, p.watch) : null });
  }
}

// Roughly how long the app takes to show these events, so robots don't rush ahead.
function showTime(events) {
  let ms = 0;
  for (const e of events) {
    if (e.t === 'play') ms += 650;
    else if (e.t === 'draw' || e.t === 'penalty') ms += 480 + 90 * Math.min(e.n, 12);
    else if (e.t === 'skip') ms += 520 * (e.who.length + 1);
    else if (e.t === 'forgot' || e.t === 'out' || e.t === 'eliminated') ms += 2300;
    else if (e.t === 'miss' || e.t === 'stack') ms += 700;
    else if (e.t === 'challenge') ms += 1800;
    else if (e.t === 'last') ms += 950;
    else if (e.t === 'flip') ms += 1300;
  }
  return Math.min(ms, 12_000);
}

// ---------- awards ----------
// Small things worth teasing people about, counted while the cards are played.
const newStats = () => ({ taken: 0, gave: 0, dodged: 0, combo: 0, skips: 0, quit: 0, time: 0, turns: 0 });
function statsOf(room, id) {
  if (!room.stats.has(id)) room.stats.set(id, newStats());
  return room.stats.get(id);
}

function count(room) {
  const { events } = room.game, dare = events.find((e) => e.t === 'challenge');
  for (const e of events) {
    if (e.t === 'play') room.lastPlay = e.who;
    else if (e.t === 'draw' || e.t === 'forgot') statsOf(room, e.who).taken += e.n;
    else if (e.t === 'penalty') {
      statsOf(room, e.who).taken += e.n;
      const by = dare ? (dare.caught ? dare.who : dare.by) : room.lastPlay;
      if (by && by !== e.who) statsOf(room, by).gave += e.n;
    } else if (e.t === 'dodge') statsOf(room, e.who).dodged = Math.max(statsOf(room, e.who).dodged, e.n);
    else if (e.t === 'combo') statsOf(room, e.who).combo = Math.max(statsOf(room, e.who).combo, e.n);
    else if (e.t === 'eliminated' && e.quit) statsOf(room, e.who).quit = e.cards;
    else if (e.t === 'skip') statsOf(room, e.by).skips += e.who.filter((id) => id !== e.by).length;
  }
}

// How long people think, measured from when the last move has been shown.
function timeTurn(room) {
  const { game } = room, now = room.phase === 'playing' && !game.over ? game.current : null;
  if (now === room.thinking) return;
  if (room.thinking) {
    const s = statsOf(room, room.thinking);
    s.time += Math.max(0, Date.now() - room.thinkingSince); s.turns++;
  }
  room.thinking = now;
  room.thinkingSince = Math.max(Date.now(), room.shownAt || 0);
}

function awards(room) {
  const all = room.players.filter((p) => room.stats.has(p.id)).map((p) => ({ p, ...room.stats.get(p.id) }));
  const list = [];
  const give = (kind, least, value, people = all) => {
    const best = [...people].sort((a, b) => value(b) - value(a))[0];
    if (best && value(best) >= least) list.push({ kind, who: best.p.id, n: Math.round(value(best) * 10) / 10 });
  };
  give('taken', 6, (x) => x.taken);
  give('dodged', 4, (x) => x.dodged);
  give('gave', 5, (x) => x.gave);
  give('combo', 3, (x) => x.combo);
  give('skips', 3, (x) => x.skips);
  // Robots all think for the same time, so this one is only for people.
  const people = all.filter((x) => !x.p.bot && x.turns >= 3);
  if (people.length > 1) give('slow', 2, (x) => x.time / x.turns / 1000, people);
  return list;
}

function clearTurn(room) {
  clearTimeout(room.timer);
  room.timer = null;
  room.deadline = null;
  room.turnKey = null;
}

// ---------- the game clock ----------
// It runs only while cards are being played, not between rounds.
const clockLeft = (room) => (room.clockEnd === null ? room.clockLeft : Math.max(0, room.clockEnd - Date.now()));

function runClock(room) {
  if (room.clockLeft === null || room.clockEnd !== null) return;
  room.clockEnd = Date.now() + room.clockLeft;
  room.clockTimer = setTimeout(() => {
    if (room.phase !== 'playing') return;
    room.timeUp = true;
    act(room, () => room.game.timeUp());
  }, room.clockLeft);
}

function pauseClock(room) {
  clearTimeout(room.clockTimer);
  room.clockLeft = clockLeft(room);
  room.clockEnd = null;
}

function resetClock(room) {
  clearTimeout(room.clockTimer);
  room.clockLeft = room.settings.time ? room.settings.time * MINUTE_MS : null;
  room.clockEnd = null;
  room.timeUp = false;
}

// In a timed game every turn is short. Each real move restarts it, and so does
// opening the color choice, but only once per move.
function scheduleTimed(room, actor) {
  const { game } = room;
  if (room.pickMoves !== game.moves) { room.pickMoves = game.moves; room.picked = false; }
  if (game.choosing === actor.id) room.picked = true;
  const key = `timed:${game.moves}:${room.picked}`;
  if (key === room.turnKey) return;
  clearTurn(room);
  room.turnKey = key;
  room.turnMs = game.pending ? ANSWER_MS : TURN_MS;
  // Cards may still be flying on this player's screen. Their app says when it has
  // finished (see ready), and only then do the seconds start. This is the latest
  // it can be, in case that message never comes. Older apps don't send it at all.
  const showing = room.readyMoves !== game.moves;
  room.deadline = (showing ? Math.max(Date.now(), room.shownAt) + (online(actor) && actor.ws.tellsReady ? READY_WAIT_MS : 0) : Date.now()) + room.turnMs;
  setTurnTimer(room, actor.id);
}

function setTurnTimer(room, id) {
  clearTimeout(room.timer);
  room.timer = setTimeout(() => act(room, () => room.game.missTurn(id)), room.deadline - Date.now() + 300);
}

// The player whose turn it is can now see the table: give them their full time.
function ready(room, player, m) {
  player.ws.tellsReady = true;
  const { game } = room;
  if (room.phase !== 'playing' || !room.settings.time || game.over || game.current !== player.id) return;
  if (m.moves !== game.moves || room.readyMoves === game.moves || !room.deadline) return;
  room.readyMoves = game.moves;
  room.deadline = Math.min(room.deadline, Date.now() + room.turnMs);
  setTurnTimer(room, player.id);
  broadcast(room);
}

// Decide who acts next. Without a time limit, the clock only runs for robots and
// for players who lost connection, so a game never gets stuck.
function schedule(room) {
  const { game } = room;
  if (room.phase !== 'playing' || !game || game.over || !anyoneHere(room)) return clearTurn(room);
  const actor = room.players.find((p) => p.id === game.current);
  if (room.settings.time && !actor.bot) return scheduleTimed(room, actor);
  const here = online(actor);
  const key = `${game.moves}:${here}:${game.choosing}`;
  if (key === room.turnKey) return undefined;
  clearTurn(room);
  room.turnKey = key;
  if (actor.bot) {
    room.timer = setTimeout(() => act(room, () => botMove(game, actor.id)), Math.max(BOT_DELAY * (0.8 + Math.random() * 0.5), process.env.BOT_DELAY_MS ? 0 : room.shownAt - Date.now() + 500));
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
  if (room.game) {
    count(room);
    timeTurn(room);
    room.shownAt = Math.max(Date.now(), room.shownAt || 0) + showTime(room.game.events);
    if (room.thinking) room.thinkingSince = Math.max(room.thinkingSince, room.shownAt);
    if (room.phase === 'playing') chatter.react(room, room.game.events, process.env.BOT_DELAY_MS ? 0 : room.shownAt - Date.now());
  }
  if (inRound(room) && room.game.over) endRound(room);
  if (room.phase === 'shuffling' && (seated(room).length < MIN_PLAYERS || !teamsReady(room))) backToLobby(room);
  schedule(room);
  broadcast(room);
}

// ---------- room size and teams ----------
const maxOf = (room) => (room.settings.big ? MAX_PLAYERS : SMALL_ROOM);
const sideOf = (room, team) => seated(room).filter((p) => p.team === team);
// Equal sides of at least two: 2 vs 2, and in a large room also 3 vs 3 or 4 vs 4.
const teamsReady = (room) => {
  const [a, b] = [sideOf(room, 0).length, sideOf(room, 1).length];
  return !room.settings.teams || (a === b && a >= 2);
};
// The two teams take turns. In 2 vs 2 that puts partners opposite each other.
function seating(room) {
  if (!room.settings.teams) return seated(room);
  const [a, b] = [sideOf(room, 0), sideOf(room, 1)];
  return a.flatMap((p, i) => [p, b[i]]);
}

const cantStart = (room) => (seated(room).length < MIN_PLAYERS ? (room.watch ? 'Choose at least 2 robots to watch.' : 'You need at least 2 players. Invite someone or add a robot.')
  : !teamsReady(room) ? `Teams need the same number of ${room.watch ? 'robots' : 'players'} on each side, and at least 2.` : null);

function startGame(room) {
  room.games++;
  room.stats = new Map();
  room.lastPlay = null;
  room.thinking = null;
  resetClock(room);
  startRound(room);
}

// A round starts with the shuffle, which everyone watches until the host stops it,
// however long that takes.
// The cards are not dealt until then, so nothing about them is known early.
function startRound(room) {
  clearTurn(room);
  clearTimeout(room.stageTimer);
  room.game = null;
  room.results = null;
  room.phase = 'shuffling';
  const firstOfMatch = room.round === 0 && room.settings.target > 0;
  room.shuffle = { seed: crypto.randomInt(2 ** 31), at: Date.now(), hold: firstOfMatch ? READ_RULES_MS : 0 };
}

function dealCards(room, by) {
  if (room.phase !== 'shuffling') return;
  clearTimeout(room.stageTimer);
  const ids = seating(room).map((p) => p.id), { single, hand, hard, playOn, target, bestOf, mercy } = room.settings;
  room.game = new Game(ids, {
    // The host starts the first game, and a rematch passes the first turn on.
    first: (room.round + room.games - 1) % ids.length, multi: !single, hand, hard, playOn: playOn && target === 0 && bestOf === 0, // rounds of a longer match always end at once
    timed: room.settings.time > 0, mercy,
    teams: room.settings.teams ? new Map(seated(room).map((p) => [p.id, p.team])) : null,
  });
  room.pickMoves = null;
  room.readyMoves = null;
  room.round++;
  room.phase = 'dealing';
  room.shownAt = 0;
  chatter.reset(room);
  room.game.log({ t: 'stopShuffle', by });
  const total = ids.length * hand;
  room.stageTimer = setTimeout(() => {
    if (room.phase !== 'dealing') return;
    room.phase = 'playing';
    runClock(room);
    settle(room);
    if (room.round === 1) chatter.greet(room, 700);
  }, FAST ? 20 : GATHER_MS + total * DEAL_STEP_MS(total) + 1200);
  settle(room);
}

function endRound(room) {
  clearTimeout(room.stageTimer);
  pauseClock(room);
  const { game } = room;
  const rows = game.results();
  const winner = room.players.find((p) => p.id === game.winner);
  // The winner scores the cards left in the other hands. Partners win and score together.
  const { teams } = game, team = teams ? teams.get(game.winner) : null;
  const won = (id) => (teams ? teams.get(id) === team : id === game.winner);
  const gained = rows.filter((r) => !won(r.id)).reduce((sum, r) => sum + r.points, 0);
  room.players.filter((p) => won(p.id)).forEach((p) => { p.score += gained; p.rounds++; });
  const { target, bestOf } = room.settings, match = target > 0 || bestOf > 0;
  const done = !match || room.timeUp || (winner && (target > 0 ? winner.score >= target : winner.rounds >= bestOf)) || seated(room).length < MIN_PLAYERS;
  room.phase = done ? 'gameEnd' : 'roundEnd';
  // Out of time in a longer match: whoever is ahead wins. In a best-of match that is
  // the most rounds, then the most points.
  const standing = (p) => (target > 0 ? p.score : p.rounds * 1e6 + p.score);
  const best = Math.max(...seated(room).map(standing));
  const champion = room.timeUp && match && winner && standing(winner) < best ? seated(room).find((p) => standing(p) === best) : winner;
  const top = champion ? champion.id : game.winner, topTeam = teams ? teams.get(top) : null;
  room.results = {
    winner: top, gained, playOn: game.playOn, timeUp: room.timeUp, team: topTeam,
    rows: teams ? rows.map((r) => ({ ...r, team: teams.get(r.id) })) : rows,
    awards: done ? awards(room) : null,
    // Kept apart from the awards, because older apps don't know this one.
    quitters: done ? room.players.filter((p) => room.stats.get(p.id)?.quit).map((p) => ({ kind: 'quit', who: p.id, n: room.stats.get(p.id).quit })) : null,
  };
  if (done) {
    const uids = rows.map((row) => room.players.find((p) => p.id === row.id)?.uid).filter(Boolean);
    const champions = room.players.filter((p) => (teams ? teams.get(p.id) === topTeam : p === champion));
    for (const p of champions) if (p) room.wins.set(winKey(p), (room.wins.get(winKey(p)) || 0) + 1);
    social.record(uids, champions.map((p) => p.uid).filter(Boolean));
  }
  clearTurn(room);
  chatter.ended(room, done, process.env.BOT_DELAY_MS ? 0 : room.shownAt - Date.now());
}

function backToLobby(room) {
  clearTimeout(room.stageTimer);
  room.phase = 'lobby';
  room.game = null;
  chatter.reset(room);
  room.results = null;
  room.round = 0;
  room.players.forEach((p) => { p.score = 0; p.rounds = 0; });
  resetClock(room);
  room.clockLeft = null;
  // Free the seats of anyone who never came back.
  room.players = room.players.filter(online);
  clearTurn(room);
}

function deleteRoom(room) {
  chatter.reset(room);
  clearTimeout(room.clockTimer);
  clearTimeout(room.stageTimer);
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
  if (inRound(room)) {
    if (room.game.order.includes(id)) room.game.log({ t: 'left', name: player.name });
    room.game.removePlayer(id);
  }
  settle(room);
}

function addPlayer(room, { name, avatar, bot = false, rid = null, persona = null, she = undefined, ws = null }) {
  const player = {
    id: newId(), token: bot ? null : crypto.randomBytes(18).toString('base64url'),
    name: uniqueName(room, name), avatar, bot, rid, persona: bot ? persona || personaFor(rid || name) : null, she: bot ? she : undefined, watch: room.watch && !bot, uid: null, ws: null, score: 0, rounds: 0, team: sideOf(room, 0).length > sideOf(room, 1).length ? 1 : 0, awayTimer: null, hostTimer: null,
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
  send(ws, { t: 'chat', all: true, messages: room.chat.map((x) => chatFor(x, player.id)) });
}

function onDisconnect(ws) {
  if (!ws.seat) return;
  const { room, player } = ws.seat;
  ws.seat = null;
  if (player.ws !== ws) return;
  player.ws = null;
  if (inRound(room)) room.game.setChoosing(player.id, false);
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
const OLD_APP = 'This version is too old for the new rules. Install the latest app, or refresh the page.';

const outside = {
  create(ws, m) {
    if (m.v !== APP_VERSION) stop(OLD_APP);
    if (rooms.size >= MAX_ROOMS) stop('The server is full right now. Try again in a few minutes.');
    const room = {
      code: newCode(), phase: 'lobby', watch: m.watch === true, host: null, players: [], game: null, results: null, round: 0,
      // time: minutes until the game ends, 0 for no limit.
      // mercy: "No Mercy", with +6 and +10 cards and plus cards that pile up.
      // teams: two sides chosen by the host. big: a large room, for up to 8 players.
      // single: one card per turn. hard: draw until a card fits. playOn: go on after someone wins.
      settings: { target: 0, bestOf: 0, single: false, hand: HAND_SIZE, hard: false, playOn: true, time: 0, mercy: false, teams: false, big: false, lively: true, tongue: 'hinglish' },
      chat: [], shuffle: null, stageTimer: null, shownAt: 0, timer: null, deadline: null, turnMs: 0, turnKey: null, emptyTimer: null,
      clockLeft: null, clockEnd: null, clockTimer: null, timeUp: false, games: 0, wins: new Map(), stats: new Map(), lastPlay: null, thinking: null, thinkingSince: 0, picked: false, pickMoves: null, readyMoves: null,
    };
    if (Number.isInteger(m.tz) && Math.abs(m.tz) <= 900) room.tz = m.tz; // so robots know when it is late
    rooms.set(room.code, room);
    room.host = addPlayer(room, { name: cleanName(m.name), avatar: cleanAvatar(m.avatar), ws }).id;
    broadcast(room);
  },
  join(ws, m) {
    if (m.v !== APP_VERSION) stop(OLD_APP);
    const room = rooms.get(String(m.code ?? '').trim().toUpperCase());
    if (!room) stop('No room has that code. Check it with whoever invited you.');
    if (room.watch) {
      if (!ws.knowsWatch) stop('In this room people watch robots play. Install the latest app, or refresh the page, to join.');
      if (humans(room).length >= MAX_WATCHERS) stop(`That room is full (${MAX_WATCHERS} people watching).`);
    } else if (room.players.length >= maxOf(room)) stop(`That room is full (${maxOf(room)} players).${room.settings.big ? '' : ' The host can turn on Large room in the lobby.'}`);
    if (room.settings.big && !ws.knowsLarge) stop('This is a large room. Install the latest app, or refresh the page, to join.');
    if (room.settings.mercy && !ws.knowsMercy) stop('This room plays No Mercy. Install the latest app, or refresh the page, to join.');
    if (room.settings.teams && !ws.knowsTeams) stop('This room plays in teams. Install the latest app, or refresh the page, to join.');
    const player = addPlayer(room, { name: cleanName(m.name), avatar: cleanAvatar(m.avatar), ws });
    // Mid-round joiners watch, and are dealt in when the next round starts.
    if (inRound(room)) room.game.log({ t: 'joined', name: player.name, watch: player.watch });
    broadcast(room);
  },
  resume(ws, m) {
    const room = rooms.get(String(m.code ?? ''));
    const player = room && typeof m.token === 'string' && room.players.find((p) => p.token === m.token);
    if (!player || m.v !== APP_VERSION) return send(ws, { t: 'gone', msg: player ? OLD_APP : 'That game has ended.' });
    seat(room, player, ws);
    return settle(room);
  },
};

const hostOnly = {
  addBot(room, m) {
    if (isBusy(room)) stop('Wait for the round to end.');
    if (seated(room).length >= maxOf(room)) stop(`This room holds ${maxOf(room)} ${room.watch ? 'robots' : 'players'}.${room.settings.big ? '' : ' Turn on Large room for up to 8.'}`);
    // The host picks robots from a list kept on their own device; rid is its place there.
    const rid = cleanRid(m.rid);
    if (rid && room.players.some((p) => p.rid === rid)) return;
    if (typeof m.name === 'string' && m.name.trim()) {
      addPlayer(room, { name: cleanName(m.name), avatar: cleanBotAvatar(m.avatar), bot: true, rid, persona: cleanPersona(m.persona), she: typeof m.she === 'boolean' ? m.she : undefined });
      return;
    }
    const used = new Set(room.players.map((p) => p.name));
    const worn = new Set(room.players.map((p) => p.avatar));
    const free = [0, 1, 2, 3].map((i) => BOT_AVATAR + i).find((n) => !worn.has(n));
    addPlayer(room, { name: BOT_NAMES.find((n) => !used.has(n)) || 'Robo', avatar: free ?? BOT_AVATAR, bot: true });
  },
  editBot(room, m) {
    const robot = room.players.find((p) => p.bot && p.rid && p.rid === cleanRid(m.rid));
    if (!robot) return;
    if (typeof m.name === 'string' && m.name.trim() && cleanName(m.name) !== robot.name) {
      robot.name = '';
      robot.name = uniqueName(room, cleanName(m.name));
    }
    if (m.avatar !== undefined) robot.avatar = cleanBotAvatar(m.avatar);
    robot.persona = cleanPersona(m.persona) || robot.persona;
    if (typeof m.she === 'boolean') robot.she = m.she;
  },
  kick(room, m) {
    if (isBusy(room)) stop('Wait for the round to end.');
    const target = room.players.find((p) => p.id === m.id);
    if (!target || target.id === room.host) return;
    send(target.ws, { t: 'gone', msg: 'The host removed you from the room.' });
    removePlayer(room, target.id);
  },
  settings(room, m) {
    if (room.phase !== 'lobby') stop('Settings can only change in the lobby.');
    if (BEST_OF.includes(m.bestOf)) room.settings.bestOf = m.bestOf;
    if (TARGETS.includes(m.target)) room.settings.target = m.target;
    if (m.target > 0 && room.settings.target > 0) room.settings.bestOf = 0;
    else if (room.settings.bestOf > 0) room.settings.target = 0;
    if (Number.isInteger(m.hand) && m.hand >= MIN_HAND && m.hand <= MAX_HAND) room.settings.hand = m.hand;
    if (Number.isInteger(m.time) && m.time >= 0 && m.time <= MAX_MINUTES) room.settings.time = m.time;
    if (m.mercy === true && !room.settings.mercy) {
      const old = humans(room).find((p) => p.ws && !p.ws.knowsMercy);
      if (old) stop(`${old.name} needs the latest app before you can turn on No Mercy.`);
    }
    if (m.teams === true && !room.settings.teams) {
      const old = humans(room).find((p) => p.ws && !p.ws.knowsTeams);
      if (old) stop(`${old.name} needs the latest app before you can play in teams.`);
    }
    if (m.big === true && !room.settings.big) {
      const old = humans(room).find((p) => p.ws && !p.ws.knowsLarge);
      if (old) stop(`${old.name} needs the latest app before you can turn on Large room.`);
    }
    if (m.big === false && room.settings.big && (room.watch ? seated(room) : room.players).length > SMALL_ROOM) stop(`Remove ${room.watch ? 'robots' : 'players'} until ${SMALL_ROOM} are left, then turn off Large room.`);
    for (const key of ['single', 'hard', 'playOn', 'mercy', 'teams', 'big', 'lively']) if (typeof m[key] === 'boolean') room.settings[key] = m[key];
    if (m.tongue === 'hinglish' || m.tongue === 'english') room.settings.tongue = m.tongue;
  },
  team(room, m) {
    if (room.phase !== 'lobby') stop('Teams can only change in the lobby.');
    const player = room.players.find((p) => p.id === m.id);
    if (player && !player.watch && (m.team === 0 || m.team === 1)) player.team = m.team;
  },
  start(room) {
    if (room.phase !== 'lobby') return;
    const why = cantStart(room);
    if (why) stop(why);
    startGame(room);
  },
  // Same people, same settings, straight into the next game.
  rematch(room) {
    if (room.phase !== 'gameEnd') return;
    backToLobby(room);
    const why = cantStart(room);
    if (why) send(room.players.find((p) => p.id === room.host)?.ws, { t: 'error', soft: true, msg: why });
    else startGame(room);
  },
  stopShuffle(room) {
    if (room.phase !== 'shuffling') return;
    if (Date.now() - room.shuffle.at < room.shuffle.hold) stop('Give everyone a moment to read the rules.');
    dealCards(room, room.host);
  },
  next(room) {
    if (room.phase !== 'roundEnd') return;
    if (cantStart(room)) backToLobby(room);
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
  rageQuit: (game, id) => game.rageQuit(id),
};

// Chat stays inside its room: it is only sent to that room's players, and it is
// forgotten when the room closes.
// In a 2 vs 2 game, chat goes to your partner only. The other team gets made-up
// characters: the real words never leave the server, so there is nothing to crack.
const CIPHER = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789#$%&@*+=?!<>';
function scramble() {
  const word = () => Array.from({ length: crypto.randomInt(3, 9) }, () => CIPHER[crypto.randomInt(CIPHER.length)]).join('');
  return Array.from({ length: crypto.randomInt(2, 6) }, word).join(' ');
}
function chatFor({ to, code, ...message }, id) {
  if (!to) return message;
  return to.includes(id) ? { ...message, team: true } : { ...message, text: code, secret: true };
}

function chat(room, player, ws, m) {
  const text = [...String(m.text ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim()].slice(0, CHAT_LENGTH).join('');
  if (!text) return;
  if (Date.now() - (ws.lastChat || 0) < 500) stop('Slow down a little.');
  ws.lastChat = Date.now();
  // m.team: the app was showing team chat, so keep it private whatever has changed since.
  // Nobody in a robots-only room has a partner, so everyone reads the chat there.
  const mateOnly = room.settings.teams && !room.watch && (room.phase !== 'lobby' || m.team === true);
  post(room, player, text, mateOnly);
  chatter.answer(room, player, text, mateOnly);
}

function post(room, player, text, mateOnly) {
  const message = { from: player.id, name: player.name, avatar: player.avatar, text, bot: player.bot };
  if (mateOnly) {
    message.to = sideOf(room, player.team).map((p) => p.id);
    message.code = scramble();
  }
  room.chat.push(message);
  if (room.chat.length > CHAT_KEEP) room.chat.shift();
  for (const p of humans(room)) send(p.ws, { t: 'chat', messages: [chatFor(message, p.id)] });
}

// Quick jokes: an emoji thrown at someone, or a ready-made line. Only numbers
// are sent, so nobody can slip in their own text.
function tease(room, player, ws, m) {
  const pick = (n, max) => (Number.isInteger(n) && n >= 0 && n < max ? n : null);
  const emoji = pick(m.emoji, TEASES.length), line = pick(m.line, LINE_COUNT);
  if ((emoji === null) === (line === null)) return;
  if (Date.now() - (ws.lastTease || 0) < 1200) stop('One at a time!');
  ws.lastTease = Date.now();
  const to = room.players.some((p) => p.id === m.to && p !== player) ? m.to : null;
  for (const p of humans(room)) send(p.ws, { t: 'tease', from: player.id, to, emoji, line });
  chatter.teased(room, player, to);
}

// ---------- robots with feelings ----------
const teamTalk = (room) => room.settings.teams && !room.watch && room.phase !== 'lobby';
const chatter = makeChatter({
  alive: (room, bot) => rooms.get(room.code) === room && room.players.includes(bot),
  // Robots write in the room chat like anyone else. In a 2 vs 2 game the chat is for
  // partners, so what they say to the whole table is shown but not kept.
  send(room, bot, { text = null, emoji = null, to = null, mate = false }) {
    if (text === null || (teamTalk(room) && !mate)) {
      for (const p of humans(room)) send(p.ws, { t: 'tease', from: bot.id, to, emoji, line: null, text });
      return;
    }
    post(room, bot, text, teamTalk(room));
  },
  typing(room, bot, on, mate) {
    for (const p of humans(room)) if (!mate || !teamTalk(room) || p.team === bot.team) send(p.ws, { t: 'typing', from: bot.id, on });
  },
  clock: (room) => clockLeft(room),
  now: (room) => (Number.isInteger(room.tz) ? new Date(Date.now() - room.tz * 60_000) : null),
  quit(room, bot) {
    if (room.phase !== 'playing') return false;
    act(room, () => room.game.rageQuit(bot.id));
    return room.game.quit.has(bot.id);
  },
}, { pace: Number(process.env.TALK_PACE) || 1 });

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

  if (m.rd === true) ws.tellsReady = true;
  if (m.nm === true) ws.knowsMercy = true;
  if (m.tm === true) ws.knowsTeams = true;
  if (m.wr === true) ws.knowsWatch = true;
  if (m.lg === true) ws.knowsLarge = true;
  try {
    if (!ws.seat) {
      if (has(outside, m.t)) outside[m.t](ws, m);
      return;
    }
    const { room, player } = ws.seat;
    if (m.t === 'leave') { removePlayer(room, player.id); social.changed(ws); return; }
    if (m.t === 'ready') { ready(room, player, m); return; }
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

const social = createSocial({ send, maxOf, cleanName, cleanAvatar, onIdentity });

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
wss.on('connection', (ws) => {
  ws.seat = null;
  ws.user = null;
  ws.away = false;
  ws.knowsTeams = false; // and 2 vs 2
  ws.knowsWatch = false; // and rooms where only robots play
  ws.knowsLarge = false; // and large rooms, with up to 8 players
  ws.knowsMercy = false; // this app can show the +6 and +10 cards
  ws.tellsReady = false; // this app reports when its animations are done
  ws.alive = true;
  ws.credit = 30;
  ws.lastMsg = Date.now();
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => { ws.alive = true; onMessage(ws, raw); });
  ws.on('close', () => { onDisconnect(ws); social.detach(ws); });
  ws.on('error', () => ws.terminate());
  send(ws, { t: 'build', id: BUILD });
});

// Drop connections that have silently died (phone locked, train tunnel).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20_000).unref();

server.listen(PORT, () => console.log(`DuskTurn is running on port ${PORT}`));
