'use strict';
/*
 * Profiles, friends, friend messages and invites. No database.
 *
 * The server keeps everything in memory while it runs. Each player's browser
 * keeps a copy of their own profile and friend list, and sends it back after the
 * server has restarted. A profile belongs to whoever holds its secret code: its
 * id is worked out from that code, so nobody can claim someone else's profile.
 * A friendship counts only when both players have each other on their list.
 */
const crypto = require('crypto');
const { RuleError, MAX_PLAYERS } = require('./game');

const stop = (msg) => { throw new RuleError(msg); };
const SECRET = /^[A-HJ-NP-Z2-9]{16}$/;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_FRIENDS = 50;
const MAX_REQUESTS = 30;
const MAX_PROFILES = 2000;
const KEEP_MESSAGES = 100;
const MESSAGE_LENGTH = 300;

const hash = (text) => crypto.createHash('sha256').update(text).digest('hex');
const idFor = (secret) => hash(`id:${secret}`).slice(0, 18);
const codeFor = (secret) => [...crypto.createHash('sha256').update(`code:${secret}`).digest().subarray(0, 7)]
  .map((n) => CODE_CHARS[n % CODE_CHARS.length]).join('');
const pairId = (a, b) => [a, b].sort().join('-');
const cleanSecret = (raw) => String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

module.exports = function createSocial({ send, cleanName, cleanAvatar, onIdentity }) {
  const online = new Map(); // profile id -> open connections
  const users = new Map();  // profile id -> profile
  const codes = new Map();  // friend code -> profile id
  const talks = new Map();  // pair of ids -> their messages

  // ---------- presence ----------
  function statusOf(id) {
    const all = online.get(id);
    if (!all || !all.size) return 'offline';
    return [...all].some((ws) => !ws.away) ? 'online' : 'away';
  }
  const inRoom = (id) => [...(online.get(id) || [])].some((ws) => ws.seat);

  function sendTo(id, msg) { for (const ws of online.get(id) || []) send(ws, msg); }

  function me(user) {
    return { t: 'me', id: user.id, name: user.name, avatar: user.avatar, code: user.code, games: user.games, wins: user.wins };
  }
  const card = (u) => ({ id: u.id, name: u.name, avatar: u.avatar });

  // Friends who haven't been back since the server restarted are shown from the
  // copy this player's browser kept.
  const show = (user, id) => users.get(id) || user.known[id];

  function pushFriends(user) {
    if (!user || !online.has(user.id)) return;
    sendTo(user.id, {
      t: 'friends',
      friends: user.friends.filter((id) => show(user, id)).map((id) => {
        const f = show(user, id);
        return { ...card(f), status: statusOf(id), inRoom: inRoom(id), lastSeen: f.lastSeen, unread: user.unread[id] || 0 };
      }),
      requests: user.requests.filter((id) => show(user, id)).map((id) => card(show(user, id))),
      sent: user.sent,
    });
  }
  // Tell this player's friends that something about them changed.
  function announce(user) { for (const id of user.friends) pushFriends(users.get(id)); }

  // ---------- profiles ----------
  function attach(ws, user) {
    if (ws.user && ws.user.id !== user.id) detach(ws);
    if (ws.readyState !== 1) return;
    ws.user = user;
    if (!online.has(user.id)) online.set(user.id, new Set());
    online.get(user.id).add(ws);
    user.lastSeen = Date.now();
    send(ws, me(user));
    onIdentity(ws);
    pushFriends(user);
    announce(user);
  }
  function detach(ws) {
    const { user } = ws;
    if (!user) return;
    ws.user = null;
    const all = online.get(user.id);
    if (all) { all.delete(ws); if (!all.size) online.delete(user.id); }
    user.lastSeen = Date.now();
    announce(user);
  }

  // Read the copy a browser kept. It is only a claim, so everything is checked.
  function readBackup(raw, id) {
    const b = raw && typeof raw === 'object' ? raw : {};
    const number = (n) => (Number.isInteger(n) && n >= 0 && n < 100_000 ? n : 0);
    const known = {};
    const ids = (list, max) => [...new Set((Array.isArray(list) ? list : []).slice(0, max).map((f) => {
      const fid = f && typeof f === 'object' ? f.id : f;
      if (typeof fid !== 'string' || !/^[0-9a-f]{18}$/.test(fid) || fid === id) return null;
      if (typeof f === 'object') known[fid] = { id: fid, name: cleanName(f.name), avatar: cleanAvatar(f.avatar), lastSeen: Math.min(Date.now(), Number(f.lastSeen) || 0) };
      return fid;
    }).filter(Boolean))];
    const games = number(b.games);
    return { games, wins: Math.min(games, number(b.wins)), friends: ids(b.friends, MAX_FRIENDS), requests: ids(b.requests, MAX_REQUESTS), sent: ids(b.sent, MAX_REQUESTS), known };
  }

  // Compare this player's list with everyone else's, and keep only what both agree on.
  function reconcile(user) {
    for (const id of [...user.sent]) {
      const other = users.get(id);
      if (!other) continue;
      if (other.friends.includes(user.id)) { forget(user.sent, id); if (!user.friends.includes(id)) user.friends.push(id); }
      else if (!other.requests.includes(user.id) && other.requests.length < MAX_REQUESTS) other.requests.push(user.id);
    }
    for (const id of [...user.requests]) {
      const other = users.get(id);
      if (other && !other.sent.includes(user.id)) forget(user.requests, id);
    }
    for (const id of [...user.friends]) {
      const other = users.get(id);
      if (!other || other.friends.includes(user.id)) continue;
      // They accepted while this player was away, or it was never a friendship.
      if (other.sent.includes(user.id)) { forget(other.sent, user.id); other.friends.push(user.id); } else forget(user.friends, id);
    }
    for (const other of users.values()) {
      if (other.friends.includes(user.id) && !user.friends.includes(other.id)) { forget(other.friends, user.id); pushFriends(other); }
    }
  }

  function findOrCreate(secret, m) {
    const id = idFor(secret);
    if (users.has(id)) return users.get(id);
    if (users.size >= MAX_PROFILES) {
      const idle = [...users.values()].filter((u) => !online.has(u.id)).sort((x, y) => x.lastSeen - y.lastSeen)[0];
      if (!idle) stop('The server is full right now.');
      users.delete(idle.id); codes.delete(idle.code);
    }
    const user = { id, code: codeFor(secret), name: cleanName(m.name), avatar: cleanAvatar(m.avatar), lastSeen: Date.now(), unread: {}, ...readBackup(m.backup, id) };
    users.set(id, user); codes.set(user.code, id);
    reconcile(user);
    return user;
  }

  // ---------- friends ----------
  const forget = (list, id) => { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); };

  function befriend(a, b) {
    if (a.friends.length >= MAX_FRIENDS || b.friends.length >= MAX_FRIENDS) stop('That friend list is full.');
    for (const [x, y] of [[a, b], [b, a]]) {
      forget(x.requests, y.id); forget(x.sent, y.id);
      if (!x.friends.includes(y.id)) x.friends.push(y.id);
    }
    sendTo(b.id, { t: 'note', msg: `${a.name} is now your friend.` });
    sendTo(a.id, { t: 'note', msg: `${b.name} is now your friend.` });
  }

  function addFriend(user, targetId) {
    const other = targetId && users.get(targetId);
    if (!other) stop('No player with that code has been here lately. Check the code, and ask them to open the game.');
    if (other.id === user.id) stop('That’s your own code. Send it to a friend.');
    if (user.friends.includes(other.id)) stop(`${other.name} is already your friend.`);
    if (user.requests.includes(other.id)) {
      befriend(user, other);
    } else {
      if (user.sent.includes(other.id)) stop(`You already asked ${other.name}. They need to accept.`);
      if (other.requests.length >= MAX_REQUESTS) stop(`${other.name} has too many requests right now.`);
      user.sent.push(other.id); other.requests.push(user.id);
     
      sendTo(user.id, { t: 'note', msg: `Friend request sent to ${other.name}.` });
      sendTo(other.id, { t: 'note', msg: `${user.name} wants to be your friend.` });
    }
    pushFriends(user); pushFriends(other);
  }

  function limit(ws, name, max, ms) {
    const now = Date.now();
    ws.limits = ws.limits || {};
    const recent = (ws.limits[name] || []).filter((t) => now - t < ms);
    if (recent.length >= max) stop('Too many tries. Wait a minute.');
    recent.push(now);
    ws.limits[name] = recent;
  }

  function friendOf(user, id) {
    if (typeof id !== 'string' || !user.friends.includes(id)) stop('You can only do that with a friend.');
    const other = users.get(id);
    if (other && !other.friends.includes(user.id)) stop('You can only do that with a friend.');
    return other;
  }

  // ---------- messages from the app ----------
  const open = {
    hello(ws, m) {
      const secret = cleanSecret(m.secret);
      if (!SECRET.test(secret)) return;
      limit(ws, 'hello', 10, 60_000);
      attach(ws, findOrCreate(secret, m));
    },
    // Bring an existing profile to this device.
    signin(ws, m) {
      limit(ws, 'signin', 5, 60_000);
      const secret = cleanSecret(m.secret);
      const user = SECRET.test(secret) && users.get(idFor(secret));
      if (!user) stop('That code isn’t known right now. Open the game on your old device first, then try again.');
      send(ws, { t: 'signedin', secret });
      attach(ws, user);
    },
  };

  const signedIn = {
    profile(ws, m) {
      const { user } = ws;
      if (typeof m.name === 'string' && m.name.trim()) user.name = cleanName(m.name);
      if (m.avatar !== undefined) user.avatar = cleanAvatar(m.avatar);
      sendTo(user.id, me(user));
      onIdentity(ws);
      announce(user);
    },
    friendAdd(ws, m) {
      limit(ws, 'add', 10, 60_000);
      let id = null;
      if (typeof m.player === 'string' && ws.seat) {
        const player = ws.seat.room.players.find((p) => p.id === m.player);
        id = player && player.uid;
        if (!id) stop('That player doesn’t have a profile yet.');
      } else {
        id = codes.get(cleanSecret(m.code));
      }
      addFriend(ws.user, id);
    },
    friendAnswer(ws, m) {
      const { user } = ws;
      if (typeof m.id !== 'string' || !user.requests.includes(m.id)) return;
      const other = users.get(m.id);
      if (m.ok === true && other) befriend(user, other);
      else if (m.ok === true) { // they get the good news when they come back
        forget(user.requests, m.id); user.friends.push(m.id);
      } else { forget(user.requests, m.id); if (other) { forget(other.sent, user.id); } }
      pushFriends(user); pushFriends(other);
    },
    friendRemove(ws, m) {
      const { user } = ws, other = friendOf(user, m.id);
      forget(user.friends, m.id); delete user.unread[m.id];
      if (other) { forget(other.friends, user.id); delete other.unread[user.id]; }
      pushFriends(user); pushFriends(other);
    },
    dmOpen(ws, m) {
      const { user } = ws;
      friendOf(user, m.with);
      const chat = talks.get(pairId(user.id, m.with));
      if (user.unread[m.with]) { delete user.unread[m.with]; pushFriends(user); }
      send(ws, { t: 'dm', with: m.with, all: true, messages: chat ? chat.messages : [] });
    },
    dm(ws, m) {
      const { user } = ws;
      const text = [...String(m.text ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim()].slice(0, MESSAGE_LENGTH).join('');
      if (!text) return;
      limit(ws, 'dm', 30, 60_000);
      const other = friendOf(user, m.to);
      if (!other) stop('They haven’t been online since the server restarted. Try when they’re back.');
      const id = pairId(user.id, other.id);
      const chat = talks.get(id) || { messages: [] };
      const message = { from: user.id, text, at: Date.now() };
      chat.messages.push(message);
      if (chat.messages.length > KEEP_MESSAGES) chat.messages.shift();
      talks.set(id, chat);
      other.unread[user.id] = Math.min(99, (other.unread[user.id] || 0) + 1);
      sendTo(user.id, { t: 'dm', with: other.id, messages: [message] });
      sendTo(other.id, { t: 'dm', with: user.id, name: user.name, messages: [message] });
      pushFriends(other);
    },
    invite(ws, m) {
      const { user } = ws, other = friendOf(user, m.to);
      if (!ws.seat) stop('Create or join a room first.');
      const { room } = ws.seat;
      if (!other || !online.has(other.id)) stop(`${other ? other.name : 'That player'} is offline right now.`);
      if (room.players.some((p) => p.uid === other.id)) stop(`${other.name} is already in this room.`);
      if (room.players.length >= MAX_PLAYERS) stop('This room is full.');
      limit(ws, `invite-${other.id}`, 3, 60_000);
      sendTo(other.id, { t: 'invite', from: card(user), code: room.code, playing: room.phase === 'playing' });
      send(ws, { t: 'note', msg: `Invite sent to ${other.name}.` });
    },
    inviteNo(ws, m) {
      friendOf(ws.user, m.to);
      limit(ws, 'inviteNo', 10, 60_000);
      sendTo(m.to, { t: 'note', msg: `${ws.user.name} can’t join right now.` });
    },
  };

  return {
    statusOf,
    detach,
    handles: (t) => Object.hasOwn(open, t) || Object.hasOwn(signedIn, t),
    handle(ws, m) {
      if (Object.hasOwn(open, m.t)) return open[m.t](ws, m);
      if (!ws.user) return stop('Your profile is still loading. Try again in a moment.');
      return signedIn[m.t](ws, m);
    },
    changed(ws) { if (ws.user) announce(ws.user); },
    record(ids, winners) {
      for (const id of new Set(ids)) {
        const user = users.get(id);
        if (!user) continue;
        user.games++;
        if (winners.includes(id)) user.wins++;
        sendTo(id, me(user));
      }
    },
  };
};
