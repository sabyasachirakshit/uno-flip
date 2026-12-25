'use strict';
// What robots feel and say. They only react to what everyone at the table can see:
// they never mention or hint at the cards in anyone's hand.
// The words live in talk/: common.txt (anyone), people.txt (each personality),
// replies.txt (answers in the chat), banter.txt (small talk) and asks.txt (questions).
// Philosophers have their own: philosophers.txt, and what they share in philosophy*.txt.
// So do the anime personalities, in anime*.txt.
const fs = require('fs');
const path = require('path');
const ENGLISH = require('./talk/english.js');

const read = (name) => fs.readFileSync(path.join(__dirname, 'talk', name), 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('# '));
const list = (text) => text.split(' / ').map((x) => x.trim()).filter(Boolean);

function moments(lines) {
  const out = {};
  for (const line of lines) { const at = line.indexOf(':'); out[line.slice(0, at)] = list(line.slice(at + 1)); }
  return out;
}
const COMMON = moments(read('common.txt'));

// talk: how chatty. early: how many cards sooner (or later) they get upset.
// rage: the chance of quitting each time they pick up cards while holding 25 or more.
const PERSONAS = {};
{
  let block = null, school = null;
  const close = () => { if (block) { const { oh, yaar, lol, ...lines } = moments(block.body); PERSONAS[block.id] = { ...block.head, oh, yaar, lol, lines }; } };
  for (const line of [...read('people.txt'), '@@philosophy', ...read('philosophers.txt'), '@@anime', ...read('anime.txt')]) {
    if (line.startsWith('@@')) { close(); block = null; school = line.slice(2); continue; }
    if (!line.startsWith('@')) { block.body.push(line); continue; }
    close();
    const [id, name, rates, habits, gender = ''] = line.slice(1).split(' | '), [talk, early, rage] = rates.split(',').map(Number), words = habits.split(' '), habit = {};
    for (let i = 0; i < words.length; i += 2) habit[words[i]] = Number(words[i + 1]);
    block = { id, body: [], head: { name, school, talk, early, rage, habit, she: gender === 'she' ? true : gender === 'he' ? false : null, fan: gender === 'fan' } };
  }
  close();
}
const KINDS = Object.keys(PERSONAS);

const REPLIES = [];
{
  const lines = read('replies.txt');
  for (let i = 0; i < lines.length; i += 2) {
    const at = lines[i].indexOf('|'), id = lines[i].slice(1, at), words = lines[i].slice(at + 1).trim();
    REPLIES.push({ id, re: id === 'chat' ? /[^]/ : id === 'question' ? /\?\s*$/ : new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'iu'), lines: list(lines[i + 1]) });
  }
}
const talks = (name) => read(name).map((x) => { const both = x.startsWith('>> '), turns = (both ? x.slice(3) : x).split(' > '); turns.both = both; return turns; });
const questions = (name) => { const out = []; for (const line of read(name)) { const at = line.indexOf(':'), key = line.slice(0, at); if (key === 'ask') out.push({}); out[out.length - 1][key] = list(line.slice(at + 1)); } return out; };
const BANTER = talks('banter.txt'), ASKS = questions('asks.txt');
// What a group of personalities shares.
const SCHOOLS = { philosophy: { lines: moments(read('philosophy.txt')), banter: talks('philosophy-talk.txt'), asks: questions('philosophy-asks.txt') }, anime: { lines: moments(read('anime-shared.txt')), banter: talks('anime-talk.txt'), asks: questions('anime-asks.txt') } };
const PHILOSOPHY = ['ponens', 'tollens', 'deduct', 'induct', 'abduct', 'fallacy', 'paradox', 'freewill', 'meaning', 'egg', 'trolley', 'logic', 'philo']; // things to ask a philosopher

// The same emoji, in the same order, as the app's tease sheet.
const EMOJI = ['😂', '😜', '🍅', '🥚', '💩', '👏', '😭', '🔥', '🐢', '😴', '🤡', '👑', '🤣', '😎', '😤', '😡', '🤬', '🙄', '😱', '😬', '💀', '🤯', '🤦', '🍿', '🐌', '🎉', '👻', '🐔', '🙏', '🚀', '🎯', '🤥', '😇', '😏', '👋', '🏆'];
const LINE_COUNT = 90; // ready-made lines in the app

// Emoji to throw, for the moments when words aren't needed.
const THROW = {
  took: ['😭', '😤', '🤦', '😱'], revenge: ['😤', '😡', '🍅', '🥚'], grudge: ['😡', '🍅', '🤬'], worried: ['😬'], grumpy: ['😤', '🙄'], angry: ['😡', '🤯'], furious: ['🤬', '🤯', '💀'],
  gave: ['😂', '😜', '😏', '👋'], karma: ['😏', '😂', '🍿'], skipped: ['🙄', '😤'], skip: ['👋', '😜', '😴'], last: ['😎', '🚀', '👑'], rival: ['😱', '🍅'], forgot: ['🤦', '🤣', '🤡'],
  denied: ['😭', '😱', '💀', '🤬'], deniedDraw: ['😭', '🤦', '💀'], denier: ['😜', '👋', '😏', '😂'], deniedOther: ['💀', '😂', '🍿', '🙏'], bigpile: ['💀', '😂', '🤯'],
  caught: ['🤥', '🤡', '🤣'], busted: ['😇', '😬'], honest: ['😇', '😎'], win: ['🎉', '🏆', '👑', '😎'], lose: ['👏', '😭', '💀'], raged: ['👋', '🍿', '🐔', '😂'], out: ['💀', '👻', '👋'],
  slow: ['🐢', '🐌', '😴'], miss: ['😴', '🐌', '😂'], comeback: ['😜', '🙄', '🍅', '🥚', '💩', '😏'], watching: ['🍿', '👻'], night: ['👻'], wow: ['🤯', '👏', '😱'],
};
// An emoji to end a message with, by how the moment feels.
const TAILS = {
  love: ['💕', '😍', '😊', '😘', '💖'],
  bad: ['😭', '😤', '🤦', '😩', '💀', '😒', '😫'], mad: ['😡', '😤', '🤬', '😠'], fun: ['😂', '😜', '😏', '🤣', '😈'], good: ['😎', '🔥', '🎉', '💪', '😁', '🙌'], soft: ['🙏', '😇', '😅', '😊', '👀'], any: ['😂', '😅', '👀', '🙄', '😬', '🤔', '😁'],
};
const FEEL = { took: 'bad', revenge: 'mad', grudge: 'mad', denied: 'bad', deniedDraw: 'bad', worried: 'bad', grumpy: 'mad', angry: 'mad', furious: 'mad', rage: 'mad', skipped: 'bad', busted: 'soft', forgotMe: 'bad', lose: 'bad', loseLast: 'bad', roundLose: 'bad', teamLose: 'bad', mateDenied: 'bad', outMe: 'bad', danger: 'bad', insult: 'mad',
  gave: 'fun', karma: 'fun', denier: 'fun', deniedOther: 'fun', deniedDrawOther: 'fun', skip: 'fun', caught: 'fun', forgot: 'fun', comeback: 'fun', bigpile: 'fun', out: 'fun', raged: 'fun', dodge: 'fun', slow: 'any', rival: 'bad', last: 'good', win: 'good', roundWin: 'good', finished: 'good', combo: 'good', teamWin: 'good', teamLast: 'good', mateGave: 'good', matePlay: 'good', mateLast: 'good', start: 'good', wow: 'any', thanks: 'soft', sorry: 'soft', love: 'soft', hi: 'soft', mateHello: 'good' };

// How likely each moment is to get a reaction, before the robot's own chattiness.
const CHANCE = {
  raged: 0.9, out: 0.6, outMe: 0.8, mateOut: 0.8, furious: 0.85, angry: 0.75, grumpy: 0.65, worried: 0.5, danger: 0.6, dangerOther: 0.35,
  denied: 0.95, deniedDraw: 0.85, denier: 0.8, deniedOther: 0.55, deniedDrawOther: 0.45, grudge: 0.8, karma: 0.6, revenge: 0.6, took: 0.5, gave: 0.45, bigpile: 0.6, stack: 0.4, dodge: 0.55,
  caught: 0.65, busted: 0.65, honest: 0.65, forgot: 0.55, forgotMe: 0.75, last: 0.6, two: 0.15, rival: 0.45, skipped: 0.28, skip: 0.18, night: 0.2, day: 0.15, wow: 0.6, combo: 0.45, miss: 0.5, clock: 0.9, finished: 0.85, finisher: 0.6,
  hostHit: 0.95, hostGave: 0.95, hostTook: 0.6, hostDenied: 1, hostSkip: 0.55, hostLast: 0.85, hostDone: 0.95, hostOut: 0.95,
  mateTook: 0.65, mateDenied: 0.95, mateLast: 0.75, mateGave: 0.6, matePlay: 0.05, teamHit: 0.4, teamLast: 0.85, selfPity: 0.4, watching: 0.08,
};
// A fan (the yandere) adores whoever made the room. What it would say to anyone else turns
// into something for the host. Only words: it plays the same cards as every other robot.
const FOR_HOST = {
  gave: 'hostGave', denier: 'hostGave', teamHit: 'hostGave', karma: 'hostTook', bigpile: 'hostTook', dangerOther: 'hostTook', mateTook: 'hostTook', revenge: 'hostHitMe', took: 'hostHitMe', grudge: 'hostHitMe', denied: 'hostHitMe',
  skipped: 'hostSkipMe', rival: 'hostLast', mateLast: 'hostLast', deniedOther: 'hostTook', mateDenied: 'hostTook', deniedDrawOther: 'hostTook', caught: 'hostSorry', honest: 'hostWow', skip: 'hostSkipped', forgot: 'hostTook', wow: 'hostWow', matePlay: 'hostWow', mateGave: 'hostWow', finisher: 'hostDone',
  out: 'hostOut', raged: 'hostOut', mateOut: 'hostOut', slow: 'hostSlow', mateSlow: 'hostSlow', miss: 'hostSlow', comeback: 'hostChat', lose: 'hostWin', roundLose: 'hostWin', loseLast: 'hostWin', champ: 'hostWin', streak: 'hostWin', mateHello: 'hostMate', teamWin: 'hostWin', teamLose: 'hostLose',
};
// The same for what the host writes in the chat.
const HOST_SAYS = { hi: 'hostHi', morning: 'hostHi', bye: 'hostBye', sleep: 'hostBye', love: 'hostLove', marry: 'hostLove', age: 'hostChat', praise: 'hostPraise', thanks: 'hostPraise', gg: 'hostPraise', sorry: 'hostSorry', sad: 'hostSad', insult: 'hostInsult' };
for (const kind of [...Object.values(FOR_HOST), ...Object.values(HOST_SAYS), 'hostStart', 'hostIdle', 'hostMate']) FEEL[kind] = 'love';
Object.assign(FEEL, { hostGave: 'bad', hostTook: 'bad', hostOut: 'bad', hostDenied: 'bad', hostFoe: 'bad', hostLose: 'bad', hostHit: 'mad', hostSkip: 'mad', hostRival: 'mad', hostJealous: 'mad', hostSad: 'soft', hostSorry: 'soft' });
const LEVELS = ['worried', 'grumpy', 'angry', 'furious'], STEPS = [11, 15, 19, 23];
const ORDINAL = { hinglish: ['', 'pehli', 'doosri', 'teesri', 'chauthi', 'paanchvi', 'chhathi', 'saatvi'], english: ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'] };

// Said in earnest, so answered in earnest and never with a joke.
const SERIOUS = /\b(suicid\w*|kill(ing)? my ?self|end my life|want to die|wanna die|marna chaht[ai]|mar jana chaht[ai]|khud ?kushi|jeena nahi chaht[ai]|self ?harm)\b/i;
const CARE = {
  hinglish: ['{n}, yeh game se zyada zaroori hai. please abhi kisi apne se baat karo.', 'India mein 14416 (Tele MANAS) pe free mein, din raat, kisi se baat kar sakte ho. akele mat raho.'],
  english: ['{n}, this matters more than any game. Please talk to someone you trust right now.', 'In India you can call Tele MANAS on 14416, free, day or night. Elsewhere, please call your local helpline. You don’t have to be alone with this.'],
};

const intentOf = (text) => (SERIOUS.test(text) ? 'serious' : REPLIES.find((x) => x.re.test(text)).id);
const ANSWER = { yes: REPLIES.find((x) => x.id === 'yes').re, no: REPLIES.find((x) => x.id === 'no').re };
const EN_REPLY = { insult: 'insult', gg: 'gg', luck: 'luck', how: 'how', doing: 'how', hi: 'hi', morning: 'hi', bye: 'bye', sleep: 'bye', thanks: 'thanks', sorry: 'sorry', laugh: 'laugh', love: 'love', praise: 'thanks', hurry: 'hurry', question: 'question' };
for (const id of PHILOSOPHY) EN_REPLY[id] = 'philo';

const personaFor = (key) => { let n = 7; for (const ch of String(key)) n = (n * 31 + ch.codePointAt(0)) >>> 0; return KINDS[n % KINDS.length]; };
// Hinglish verbs depend on who is speaking. The app says so; this is a guess for older ones.
const soundsShe = (name) => /(a|i|ee|elle|ah)$/i.test(String(name).trim()) && !/^(aditya|krishna|rishi|ravi|hari|ali|joshua|luca)$/i.test(String(name).trim());

// How upset someone with this many cards is: 0 (fine) to 4 (furious).
function upset(persona, count, startHand = 7) {
  const shift = Math.max(0, startHand - 7) - PERSONAS[persona].early;
  return STEPS.filter((n) => count >= n + shift).length;
}

// host gives the server's own ways of doing things:
//   send(room, bot, { text, emoji, to, mate })  show it to the room, or to a partner only
//   typing(room, bot, on, mate)                 the three dots
//   quit(room, bot)                             try to rage quit; true if it worked
//   alive(room, bot)                            is this robot still in this room?
//   clock(room)                                 milliseconds left in a timed game, or null
//   now(room)                                   the host's own date and time, or null
function makeChatter(host, { rnd = Math.random, pace = 1 } = {}) {
  const pick = (from) => from[Math.floor(rnd() * from.length)], maybe = (p) => rnd() < (p || 0);
  const later = (room, ms, run) => { const { talk } = room, t = setTimeout(() => { talk.timers.delete(t); try { run(); } catch (err) { console.error('Robot talk:', err); } }, ms * pace); if (t.unref) t.unref(); talk.timers.add(t); };
  const fresh = () => ({ timers: new Set(), at: 0, gap: 4000, quietTill: 0, level: new Map(), count: new Map(), slow: null, slowKey: null, raging: null, clockSaid: false, asked: null, chatting: null, seen: 0 });
  const reset = (room) => { if (room.talk) { for (const t of room.talk.timers) clearTimeout(t); clearTimeout(room.talk.slow); } room.talk = fresh(); };
  // What a room remembers from game to game: who won, who hit whom, and what has been said.
  const story = (room) => room.story || (room.story = { said: new Map(), n: 0, champ: null, streak: 0, hits: new Map(), last: new Map() });
  const ready = (room) => { if (!room.talk) reset(room); return room.talk; };
  const robots = (room) => room.players.filter((p) => p.bot);
  const person = (room, id) => room.players.find((p) => p.id === id);
  const on = (room) => room.settings.lively !== false;
  const tongue = (room) => (room.settings.tongue === 'english' ? 'english' : 'hinglish');
  const she = (bot) => PERSONAS[bot.persona].she ?? bot.she ?? soundsShe(bot.name);
  // The partner a robot talks to. Bigger teams have several, and a person comes first.
  const matesOf = (room, id) => (room.game && room.game.teams ? room.players.filter((p) => p.id !== id && room.game.teams.has(p.id) && room.game.teams.get(p.id) === room.game.teams.get(id)) : []);
  const fan = (bot) => !!bot && bot.bot && PERSONAS[bot.persona].fan, hostOf = (room) => person(room, room.host);
  const partnerOf = (room, id) => { const all = matesOf(room, id); return all.find((p) => !p.bot) || all[0]; };

  // ---------- choosing words ----------
  // The line this room heard longest ago, or never. A robot's own lines come up more often.
  function choose(room, own, all, data, shared = null) {
    const s = story(room), fits = (x) => [...x.matchAll(/\{(\w+)\}/g)].every(([, key]) => ['oh', 'yaar', 'lol'].includes(key) || (data[key] !== undefined && data[key] !== ''));
    const group = (shared || []).filter(fits), live = (from) => (maybe(0.5) ? from.filter((x) => /\{(lead|most)/.test(x)) : []); // arguments about this very table
    const now = live([...group, ...(own || []).filter(fits)]), mine = now.length ? now : maybe(0.35) && group.length ? group : (own || []).filter(fits), any = (all || []).filter(fits), old = (x) => s.said.get(x) || 0, unheard = (from) => from.filter((x) => !old(x));
    let from = maybe(shared ? 0.85 : 0.6) && unheard(mine).length ? unheard(mine) : unheard(any).length ? unheard(any) : unheard(mine);
    if (!from.length) { from = [...mine, ...any].sort((a, b) => old(a) - old(b)); from = from.slice(0, Math.max(1, Math.ceil(from.length / 3))); }
    if (!from.length) return null;
    const line = pick(from); s.said.set(line, ++s.n); return line;
  }
  function fill(room, bot, line, data) {
    const p = PERSONAS[bot.persona], female = she(bot), last = story(room).last;
    const word = (kind) => { const key = `${bot.id}${kind}`, from = p[kind].filter((x) => x !== last.get(key)), x = pick(from.length ? from : p[kind]); last.set(key, x); return x; };
    return line.replace(/\{(oh|yaar|lol)\}/g, (_, kind) => word(kind)).replace(/([\p{L}\p{N}-]+)~([\p{L}\p{N}-]+)/gu, (_, he, her) => (female ? her : he))
      .replace(/([:,.?!…])\s*,/g, '$1').replace(/\{(n|a|c|h|k|q|lead|leadc|most|mostc)\}/g, (_, key) => String(data[key] ?? ''));
  }
  // Who has the fewest cards and who has the most, if one player clearly does. Everyone can
  // see these numbers. A robot doesn't talk about itself this way.
  function table(room, bot) {
    const { game } = room; if (!game || game.over || room.phase !== 'playing') return {};
    const seats = game.order.filter((id) => !game.isOut(id)).map((id) => [person(room, id), (game.hands.get(id) || []).length]).filter(([p]) => p).sort((x, y) => x[1] - y[1]), out = {};
    if (seats.length < 2) return out;
    const [low, second] = seats, high = seats[seats.length - 1], next = seats[seats.length - 2];
    if (low[1] < second[1] && low[0] !== bot) { out.lead = low[0].name; out.leadc = low[1]; }
    if (high[1] > next[1] && high[1] >= 8 && high[0] !== bot) { out.most = high[0].name; out.mostc = high[1]; }
    return out;
  }

  // People don't type like books: small letters, stretched words, slips, two messages in a row.
  const HAS_EMOJI = /[\u2600-\u27bf\u{1f300}-\u{1faff}]/u;
  function asTyped(bot, text, kind, heat) {
    const h = PERSONAS[bot.persona].habit, loud = text === text.toUpperCase() && /[A-Z]{4}/.test(text);
    let out = text;
    if (!loud) out = maybe(h.low ?? 0.3) ? out.toLowerCase() : out.charAt(0).toUpperCase() + out.slice(1);
    if (!loud && heat > 1 && maybe((h.caps || 0) + 0.05 * heat)) out = out.toUpperCase();
    if (maybe(h.long ?? 0.05)) { let done = false; out = out.replace(/\b(yaa?r|nahi|bhai|haan|please|arre|kyu|sach|bas|no|yes|bro|beta|haaye|uff|oye|nah)\b/i, (w) => { if (done) return w; done = true; const at = w.search(/[aeiou](?=[^aeiou]*$)/i); return at < 0 ? w : w.slice(0, at) + w[at].repeat(3 + Math.floor(rnd() * 3)) + w.slice(at + 1); }); }
    const parts = [];
    // Two short messages instead of one long one.
    const cut = maybe(h.split ?? 0.1) && out.length > 20 ? out.slice(6, -5).search(/[,.?!…] /) : -1;
    if (cut >= 0) parts.push(out.slice(0, cut + 7).replace(/[,.]$/, ''), out.slice(cut + 8)); else parts.push(out);
    // A slip of the thumb, sometimes put right.
    let fixed = false;
    if (maybe(h.typo)) {
      const k = parts.length - 1, words = parts[k].split(' '), at = words.findIndex((w, i) => i > 0 && /^[a-z]{5,}$/.test(w));
      if (at > 0) { const w = words[at], i = 1 + Math.floor(rnd() * (w.length - 3)), bad = maybe(0.5) ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : w.slice(0, i) + w.slice(i + 1); if (bad !== w) { words[at] = bad; parts[k] = words.join(' '); if (maybe(0.6)) { parts.push(`*${w}`); fixed = true; } } }
    }
    const tail = parts.length - (fixed ? 2 : 1);
    if (!HAS_EMOJI.test(text) && maybe((h.emo ?? 0.2) * 0.8)) parts[tail] = `${parts[tail].replace(/\.$/, '')} ${pick(TAILS[FEEL[kind] || 'any'])}`;
    return parts;
  }

  // Send messages the way a person would: think, type, send, and maybe type again.
  function type(room, bot, parts, { to = null, mate = false, wait = 0, then = null } = {}) {
    let at = wait;
    parts.forEach((text, k) => {
      const takes = Math.min(3200, 550 + text.length * 42);
      if (k) at += 700 + parts[k - 1].length * 22; // time to read the one before
      later(room, at, () => { if (host.alive(room, bot) && on(room) && host.typing) host.typing(room, bot, true, mate); });
      at += takes;
      later(room, at, () => { if (host.alive(room, bot) && on(room)) host.send(room, bot, { text, to: k ? null : to, mate }); });
    });
    room.talk.at = Date.now() + at * pace;
    if (then) later(room, at, then);
    return at;
  }

  function compose(room, bot, kind, given) {
    const data = { ...table(room, bot), ...(fan(bot) && hostOf(room) ? { h: hostOf(room).name } : {}), ...given }, { school } = PERSONAS[bot.persona];
    if (tongue(room) === 'english') {
      const bank = ENGLISH[kind]; if (!bank) return null;
      const line = choose(room, bank[bot.persona], bank.any, data);
      return line && [line.replace(/\{(\w+)\}/g, (_, key) => String(data[key] ?? ''))];
    }
    let line = choose(room, PERSONAS[bot.persona].lines[kind], COMMON[kind], data, school && !kind.startsWith('host') && SCHOOLS[school].lines[kind]);
    if (!line) return null;
    // Now and then they start or end with their own pet word, even in a plain line.
    if (!/\{(oh|yaar|lol)\}/.test(line) && line.length < 90) { const roll = rnd(); if (roll < 0.22) line = `{oh} ${line}`; else if (roll < 0.36 && /[a-z]$/.test(line)) line += ' {yaar}'; }
    const heat = room.game && room.game.hands.has(bot.id) ? upset(bot.persona, room.game.hands.get(bot.id).length, room.settings.hand) : 0;
    return asTyped(bot, fill(room, bot, line, data), kind, heat);
  }

  function speak(room, bot, kind, { to = null, c, k, q, wait = 0, mate = false, loud = false } = {}) {
    const other = to && person(room, to);
    if (fan(bot) && to === room.host && FOR_HOST[kind]) { kind = FOR_HOST[kind]; loud = true; }
    // Words for a partner only make sense privately when that partner is a person.
    const secret = mate && !!other && !other.bot;
    if (!mate && !loud && THROW[kind] && maybe(0.26)) {
      room.talk.at = Date.now() + wait * pace;
      later(room, wait, () => { if (host.alive(room, bot) && on(room)) host.send(room, bot, { emoji: EMOJI.indexOf(pick(THROW[kind])), to }); });
      return wait;
    }
    const parts = compose(room, bot, kind, { n: other && !(to === room.host && kind.startsWith('host')) ? other.name : '', c, ...(q ? { q } : {}), k: k ? ORDINAL[tongue(room)][k] || (tongue(room) === 'english' ? `${k}th` : `${k}vi`) : '' });
    if (!parts) return wait;
    // Another robot at the receiving end may answer back.
    const then = other && other.bot && other !== bot && ['gave', 'skip', 'comeback', 'caught', 'honest', 'forgot', 'denier', 'revenge', 'grudge', 'karma', 'deniedOther'].includes(kind) && maybe((kind === 'comeback' ? 0.25 : 0.45) * PERSONAS[other.persona].talk)
      ? () => { if (host.alive(room, other)) speak(room, other, 'comeback', { to: bot.id, wait: 700 + rnd() * 1200 }); } : null;
    return type(room, bot, parts, { to, mate: secret, wait, then });
  }

  // ---------- reacting to the game ----------
  // Called after every change in a game, with what just happened. wait: how long the
  // app still needs to show it.
  function react(room, events, wait) {
    const talk = ready(room), { game } = room, bots = robots(room), s = story(room);
    watchTheClock(room, wait);
    if (!on(room) || !bots.length || !game || !events.length) return;
    const count = (id) => (game.hands.get(id) || []).length, had = (id) => talk.count.get(id), out = (id) => game.isOut(id), team = (id) => (game.teams ? game.teams.get(id) : null);
    const mates = (a, b) => !!game.teams && a !== b && team(a) === team(b), wishes = [], own = room.settings.teams;
    const wish = (bot, kind, more = {}, weight = 1) => { if (bot && bot.bot && maybe((CHANCE[kind] ?? 1) * PERSONAS[bot.persona].talk * weight)) wishes.push({ bot, kind, weight: CHANCE[kind] ?? 1, ...more }); };
    const others = (...ids) => bots.filter((b) => !ids.includes(b.id)), anyOther = (...ids) => { const free = others(...ids); return free.length ? pick(free) : null; };
    const hits = (victim, giver) => s.hits.get(`${victim}<${giver}`) || 0;

    for (const e of events) {
      const who = e.who && !Array.isArray(e.who) ? person(room, e.who) : null, dare = events.find((x) => x.t === 'challenge');
      if (e.t === 'penalty' && e.n >= 2) {
        const by = dare ? (dare.caught ? dare.who : dare.by) : room.lastPlay, giver = by && by !== e.who ? person(room, by) : null, ally = giver && mates(giver.id, e.who), wasLast = had(e.who) === 1;
        if (giver && !ally) s.hits.set(`${e.who}<${giver.id}`, hits(e.who, giver.id) + 1);
        const times = giver ? hits(e.who, giver.id) : 0;
        if (wasLast) {
          // One card from winning, and then this.
          wish(who, 'denied', { to: giver && giver.id, c: e.n }, 1.4);
          if (giver && !ally) wish(giver, 'denier', { to: e.who, c: e.n });
          for (const b of others(e.who, giver && giver.id)) wish(b, mates(b.id, e.who) ? 'mateDenied' : 'deniedOther', { to: e.who, c: e.n, mate: mates(b.id, e.who) });
          continue;
        }
        if (dare) continue;
        if (room.settings.mercy && e.n >= 8) wish(anyOther(e.who, giver && giver.id), 'bigpile', { to: e.who, c: e.n });
        if (times >= 2) wish(who, 'grudge', { to: giver.id, c: e.n, k: Math.min(times, 20) }); else if (e.n >= 4 || maybe(0.4)) wish(who, giver && maybe(0.6) ? 'revenge' : 'took', { to: giver && giver.id, c: e.n }, e.n >= 4 ? 1.2 : 0.7);
        if (own && who && who.bot) { const m = partnerOf(room, who.id); if (m && e.n >= 4) wish(who, 'selfPity', { to: m.id, mate: true }); }
        if (giver && !ally) {
          const m = own && partnerOf(room, giver.id);
          if (m && maybe(0.35)) wish(giver, 'teamHit', { to: e.who, c: e.n }); else wish(giver, 'gave', { to: e.who, c: e.n }, e.n >= 4 ? 1.2 : 0.6);
          for (const b of others(giver.id, e.who)) { if (mates(b.id, giver.id)) wish(b, 'mateGave', { to: giver.id, c: e.n, mate: true }); else if (mates(b.id, e.who)) { if (e.n >= 4) wish(b, 'mateTook', { to: e.who, c: e.n, mate: true }); } else if (hits(b.id, e.who) && e.n >= 4) wish(b, 'karma', { to: e.who }); }
        }
      } else if (e.t === 'draw') {
        if (had(e.who) === 1) {
          wish(who, 'deniedDraw', { c: e.n }, 1.2);
          for (const b of others(e.who)) if (!out(b.id)) wish(b, mates(b.id, e.who) ? 'mateDenied' : 'deniedDrawOther', { to: e.who, mate: mates(b.id, e.who) }, 0.7);
        } else if (e.n >= 4) wish(who, 'took', { c: e.n });
      } else if (e.t === 'challenge') {
        if (e.caught) { wish(person(room, e.by), 'busted'); wish(who, 'caught', { to: e.by }); wish(anyOther(e.by, e.who), 'caught', { to: e.by }, 0.5); } else wish(person(room, e.by), 'honest', { to: e.who });
      } else if (e.t === 'skip') {
        for (const id of e.who) if (id !== e.by) wish(person(room, id), 'skipped', { to: e.by });
        if (e.who.length === 1 && e.who[0] !== e.by && !mates(e.by, e.who[0])) wish(person(room, e.by), 'skip', { to: e.who[0] });
      } else if (e.t === 'forgot') { wish(who, 'forgotMe'); wish(anyOther(e.who), 'forgot', { to: e.who }); }
      else if (e.t === 'flip') wish(pick(bots), e.side === 'dark' ? 'night' : 'day');
      else if (e.t === 'combo' && e.n >= 3) { wish(who, 'combo', { c: e.n }); wish(anyOther(e.who), 'wow', { to: e.who, c: e.n }); } else if (e.t === 'stack' && e.total >= 6) wish(pick(bots), 'stack', { c: e.total });
      else if (e.t === 'dodge') wish(who, 'dodge', { c: e.n });
      else if (e.t === 'miss') wish(anyOther(e.who), 'miss', { to: e.who });
      else if (e.t === 'out') { wish(who, 'finished'); wish(anyOther(e.who), 'finisher', { to: e.who }); } else if (e.t === 'eliminated') {
        if (!e.quit) wish(who, 'outMe', { c: e.cards });
        for (const b of others(e.who).slice(0, 2)) wish(b, mates(b.id, e.who) ? 'mateOut' : e.quit ? 'raged' : 'out', { to: e.who, c: e.cards || count(e.who), mate: mates(b.id, e.who) });
      } else if (e.t === 'play' && !game.over) {
        const n = count(e.who);
        if (n === 1) {
          const m = own && who && who.bot && partnerOf(room, e.who);
          if (m && maybe(0.6)) wish(who, 'teamLast', { to: m.id, mate: true }); else wish(who, 'last');
          for (const b of others(e.who)) if (!out(b.id)) { if (mates(b.id, e.who)) wish(b, 'mateLast', { to: e.who, mate: true }); else wish(b, 'rival', { to: e.who }, 0.7); }
        } else if (n === 2) wish(who, 'two');
        for (const b of others(e.who)) if (mates(b.id, e.who)) wish(b, 'matePlay', { to: e.who, mate: true });
      }
    }
    // Fans never miss anything that happens to the host.
    const star = room.host, fans = bots.filter(fan);
    if (fans.length && game.order.includes(star)) {
      const b = pick(fans), dare = events.find((x) => x.t === 'challenge');
      for (const e of events) {
        if (e.t === 'penalty' && e.who === star && e.n >= 2) {
          const by = dare ? (dare.caught ? null : dare.by) : room.lastPlay, giver = by && by !== star && person(room, by);
          if (giver && giver !== b) wish(b, had(star) === 1 ? 'hostDenied' : 'hostHit', { to: giver.id, c: e.n });
          else if (giver) wish(b, 'hostGave', { to: star, c: e.n });
          else wish(b, 'hostTook', { to: star, c: e.n });
        } else if (e.t === 'draw' && e.who === star && e.n >= 3) wish(b, 'hostTook', { to: star, c: e.n });
        else if (e.t === 'skip' && e.by !== star && e.by !== b.id && e.who.length === 1 && e.who[0] === star) wish(b, 'hostSkip', { to: e.by });
        else if (e.t === 'play' && e.who === star && !game.over && count(star) === 1) wish(b, 'hostLast', { to: star });
        else if (e.t === 'out' && e.who === star) wish(b, 'hostDone', { to: star });
        else if (e.t === 'eliminated' && e.who === star) wish(b, 'hostOut', { to: star });
      }
    }
    for (const id of game.order) talk.count.set(id, count(id));
    if (game.over) return; // ended() takes it from here

    const left = host.clock ? host.clock(room) : null;
    if (left !== null && left < 62_000 && !talk.clockSaid) { talk.clockSaid = true; wish(pick(bots), 'clock'); }
    // Moods: say something when things get worse, not on every card.
    let boiling = null;
    for (const b of bots) {
      if (!game.order.includes(b.id) || out(b.id)) { if (out(b.id) && game.quit.has(b.id)) wish(b, 'watching'); continue; }
      const c = count(b.id), now = upset(b.persona, c, room.settings.hand), was = talk.level.get(b.id) || 0;
      talk.level.set(b.id, now);
      if (now > was) wish(b, room.settings.mercy && c >= 18 ? 'danger' : LEVELS[now - 1], { c });
      const took = events.some((e) => (e.t === 'draw' || e.t === 'penalty' || e.t === 'forgot') && e.who === b.id);
      if (took && !talk.raging && mayQuit(room, b) && maybe(PERSONAS[b.persona].rage)) boiling = b;
    }
    if (room.settings.mercy) { const near = game.order.find((id) => !out(id) && count(id) >= 21 && events.some((e) => e.who === id)); if (near) wish(anyOther(near), 'dangerOther', { to: near, c: count(near) }); }
    if (boiling) { rage(room, boiling, wait); return; }

    const quiet = Date.now() + wait * pace - talk.at;
    if (!wishes.length) { if (quiet > Math.max(talk.quietTill, 15_000 * pace)) smallTalk(room, wait); return; }
    // One voice at a time, unless it really matters.
    const big = wishes.filter((w) => w.weight >= 0.8), w = big.length ? pick(big) : pick(wishes);
    if (quiet < (big.length ? 900 : talk.gap) * pace) return;
    talk.gap = 2500 + rnd() * 6000;
    const ends = speak(room, w.bot, w.kind, { ...w, wait: wait + 250 + rnd() * 1100 });
    // Big moments get a second voice.
    const next = big.length && wishes.find((x) => x.bot !== w.bot && x.kind !== w.kind);
    if (next && maybe(0.6)) speak(room, next.bot, next.kind, { ...next, wait: ends + 500 + rnd() * 900 });
  }

  // The round is over. final: the whole game is.
  function ended(room, final, wait) {
    const talk = ready(room), { game } = room, s = story(room), won = (id) => (game.teams ? game.teams.get(id) === game.teams.get(game.winner) : id === game.winner);
    const champion = person(room, game.winner);
    if (final && champion) { s.streak = s.champ === champion.id ? s.streak + 1 : 1; s.champ = champion.id; s.hits.clear(); }
    if (!on(room)) return;
    const list_ = robots(room).filter((b) => game.order.includes(b.id)).sort((a, b) => won(b.id) - won(a.id) || rnd() - 0.5), bottom = game.finished[game.finished.length - 1], star = game.order.includes(room.host);
    let at = wait + 900;
    // A fan always has something to say about how it went for the host.
    if (star) { const k = list_.findIndex(fan); if (k > 1) list_.splice(1, 0, ...list_.splice(k, 1)); }
    list_.slice(0, final ? 3 : 2).forEach((b, i) => {
      if (i && !fan(b) && !maybe(0.7)) return;
      const m = partnerOf(room, b.id), up = won(b.id), more = { to: up || !champion ? null : champion.id };
      let kind = up ? (final ? 'win' : 'roundWin') : final ? (b.id === bottom && !game.teams && maybe(0.5) ? 'loseLast' : 'lose') : 'roundLose';
      if (m && final) { kind = up ? 'teamWin' : 'teamLose'; more.to = m.id; more.mate = !m.bot; }
      if (star && fan(b) && !up) { kind = won(room.host) ? 'hostWin' : 'hostLose'; more.to = won(room.host) ? room.host : champion ? champion.id : null; more.mate = false; }
      at = speak(room, b, kind, { ...more, wait: at + 400 + rnd() * 900 });
    });
    talk.level.clear(); talk.count.clear();
  }

  // ---------- when nothing much is happening ----------
  function smallTalk(room, wait) {
    const { talk, game } = room, free = robots(room), thinkers = free.filter((x) => PERSONAS[x.persona].school === 'philosophy');
    const fans = free.filter(fan);
    talk.quietTill = (14_000 + rnd() * (thinkers.length ? 14_000 : 26_000)) * pace; // philosophers can't stay quiet
    if (fans.length && hostOf(room) && maybe(0.4)) {
      const [one, two] = [...fans].sort(() => rnd() - 0.5);
      if (two && maybe(0.45)) speak(room, one, 'hostRival', { to: two.id, wait: wait + 500, loud: true }); else speak(room, one, 'hostIdle', { to: room.host, wait: wait + 500, loud: true });
      return;
    }
    const a = pick(thinkers.length && maybe(0.6) ? thinkers : free), club = SCHOOLS[PERSONAS[a.persona].school], b = pick(free.filter((x) => x !== a).concat(null)), roll = rnd();
    if (tongue(room) === 'english') { if (roll < 0.4) speak(room, a, 'idle', { wait: wait + 500, loud: true }); return; }
    // In teams only a partner can write back, so only a partner is asked.
    const people = room.players.filter((p) => !p.bot && p.ws && (!game || !game.teams || room.watch || game.teams.get(p.id) === game.teams.get(a.id)));
    if (b && roll < (club ? 0.36 : 0.45)) { banter(room, a, b, wait); return; }
    if (people.length && roll < (club ? 0.52 : 0.68)) {
      const to = pick(people), ask = pick(club && maybe(0.7) ? club.asks : ASKS), line = choose(room, null, ask.ask, { n: to.name });
      type(room, a, asTyped(a, fill(room, a, line, { n: to.name }), 'ask', 0), { to: to.id, mate: !!(game && game.teams), wait: wait + 500 });
      talk.asked = { bot: a.id, to: to.id, ask, until: Date.now() + 75_000 * pace }; return;
    }
    speak(room, a, roll < 0.92 ? pick(['idle', 'idle', dayKind(room) || 'idle']) : 'quiet', { wait: wait + 500, loud: true });
  }
  function banter(room, a, b, wait) {
    const s = story(room), old = (x) => s.said.get(x[0]) || 0, club = SCHOOLS[PERSONAS[a.persona].school], own = club && maybe(0.7) && club.banter.filter((x) => !x.both || PERSONAS[b.persona].school === PERSONAS[a.persona].school);
    const from = [...(own || BANTER)].sort((x, y) => old(x) - old(y) || rnd() - 0.5), turns = pick(from.slice(0, 12));
    s.said.set(turns[0], ++s.n);
    let at = wait + 400;
    turns.forEach((line, i) => { const bot = i % 2 ? b : a, other = i % 2 ? a : b; at = type(room, bot, asTyped(bot, fill(room, bot, line, { a: other.name }), 'banter', 0), { wait: at + (i ? 500 + rnd() * 1100 : 0) }); });
  }
  // The kind of day it is where the host lives.
  function dayKind(room) {
    const d = host.now ? host.now(room) : null; if (!d) return null;
    const day = d.getUTCDate(), month = d.getUTCMonth() + 1, hour = d.getUTCHours(), week = d.getUTCDay(), can = [];
    if (month === 12 && (day === 24 || day === 25)) can.push('xmas', 'xmas'); if ((month === 1 && day === 1) || (month === 12 && day === 31)) can.push('newyear', 'newyear');
    if (hour < 4 || hour === 23) can.push('latenight'); else if (hour >= 5 && hour < 9) can.push('earlymorning');
    if (week === 1) can.push('monday'); else if (week === 0 || week === 6) can.push('weekend');
    return can.length ? pick(can) : null;
  }

  // ---------- rage quit ----------
  // Only with 25 cards or more, never in No Mercy (you are out by then), and never on
  // a person who needs their partner.
  function mayQuit(room, bot) {
    const { game } = room;
    if (!game || game.over || !game.canQuit(bot.id)) return false;
    return !game.teams || !room.players.some((p) => !p.bot && p.id !== bot.id && game.teams.get(p.id) === game.teams.get(bot.id));
  }
  function rage(room, bot, wait) {
    room.talk.raging = bot.id;
    const { game } = room, c = game.hands.get(bot.id).length, said = speak(room, bot, 'rage', { c, wait: wait + 400, loud: true });
    let tries = 0;
    const leave = () => {
      if (!host.alive(room, bot) || room.game !== game) return;
      if (mayQuit(room, bot) && host.quit(room, bot)) { room.talk.raging = null; return; }
      if (++tries < 6 && !game.over) later(room, 1200, leave); else room.talk.raging = null;
    };
    later(room, said + 900, leave);
  }

  // Someone real is taking ages.
  function watchTheClock(room, wait) {
    const { game, talk } = room, key = room.phase === 'playing' && game && !game.over ? `${game.moves}:${game.current}` : null;
    if (key === talk.slowKey) return;
    clearTimeout(talk.slow); talk.slowKey = key;
    const who = key && person(room, game.current);
    if (!who || who.bot || room.settings.time || !on(room)) return;
    talk.slow = setTimeout(() => {
      const free = robots(room); if (room.talk !== talk || talk.slowKey !== key || !free.length) return;
      if (maybe(0.45)) { smallTalk(room, 0); return; }
      if (maybe(0.7)) { const b = pick(free), mate = game.teams && game.teams.get(b.id) === game.teams.get(who.id); speak(room, b, mate ? 'mateSlow' : 'slow', { to: who.id, mate }); }
    }, (wait + 17_000 + rnd() * 9000) * pace);
    if (talk.slow.unref) talk.slow.unref();
  }

  // ---------- the start of a game ----------
  function greet(room, wait) {
    const talk = ready(room), { game, settings: set } = room, s = story(room);
    if (!on(room)) return;
    const bots = robots(room).filter((b) => game.order.includes(b.id)); if (!bots.length || maybe(0.12)) return;
    const b = pick(bots), m = partnerOf(room, b.id), champ = s.champ && s.champ !== b.id && person(room, s.champ), kinds = ['start'];
    if (set.hard) kinds.push('startHard'); if (set.mercy) kinds.push('startMercy', 'startMercy'); if (set.time) kinds.push('startTime'); if (set.teams) kinds.push('startTeam');
    if (set.hand >= 12) kinds.push('startBig'); if (set.hand <= 4) kinds.push('startSmall'); if (set.bestOf || set.target) kinds.push('startBest'); if (room.watch) kinds.push('startWatch');
    const today = dayKind(room); if (today && tongue(room) === 'hinglish') kinds.push(today);
    const star = bots.find(fan), host_ = hostOf(room), teams = game.teams && game.teams.has(room.host);
    let at;
    // Fans greet the host first.
    if (star && host_ && maybe(0.85)) at = speak(room, star, !teams || maybe(0.3) ? 'hostStart' : game.teams.get(star.id) === game.teams.get(room.host) ? 'hostMate' : 'hostFoe', { to: room.host, wait, loud: true });
    else if (m && !m.bot && maybe(0.5)) at = speak(room, b, 'mateHello', { to: m.id, mate: true, wait });
    else if (champ && maybe(0.45)) at = speak(room, b, s.streak >= 2 ? 'streak' : 'champ', { to: champ.id, k: s.streak >= 2 ? Math.min(s.streak, 20) : 0, wait });
    else at = speak(room, b, pick(kinds), { wait });
    const two = bots.filter((x) => x !== b && x !== star); if (two.length && maybe(0.5)) speak(room, pick(two), pick(kinds), { wait: at + 700 + rnd() * 900 });
    talk.seen = Date.now();
  }

  // ---------- people talking to robots ----------
  function teased(room, player, to) {
    ready(room);
    if (!on(room) || !robots(room).length) return;
    const target = to && person(room, to), bot = target ? (target.bot ? target : null) : maybe(0.45) ? pick(robots(room)) : null;
    // The host is teasing somebody else, and a fan sees it.
    const hurt = player.id === room.host && target && !fan(target) && pick(robots(room).filter(fan));
    if (hurt && maybe(0.6)) { speak(room, hurt, 'hostJealous', { to: target.id, wait: 900 + rnd() * 1200, loud: true }); return; }
    if (bot && maybe(0.85)) speak(room, bot, 'comeback', { to: player.id, wait: 600 + rnd() * 1000 });
  }

  // Someone wrote in the chat. mateOnly: only their partner can read it.
  function answer(room, player, text, mateOnly) {
    const talk = ready(room); if (!on(room)) return;
    const can = robots(room).filter((b) => !mateOnly || b.team === player.team); if (!can.length) return;
    const kind = intentOf(text), said = text.toLowerCase(), named = can.find((b) => said.includes(b.name.toLowerCase())), reply = { to: player.id, mate: mateOnly, wait: 500 + rnd() * 1300 };
    if (kind === 'serious') { const b = named || pick(can); type(room, b, CARE[tongue(room)].map((x) => x.replace('{n}', player.name)), { mate: mateOnly, wait: 400 }); return; }
    // An answer to something a robot asked a moment ago.
    const { asked } = talk, asker = asked && asked.to === player.id && Date.now() < asked.until && can.find((b) => b.id === asked.bot);
    if (asker && (!named || named === asker)) {
      talk.asked = null; talk.chatting = { bot: asker.id, until: Date.now() + 45_000 * pace };
      const { ask } = asked, how = ANSWER.no.test(text) ? 'no' : ANSWER.yes.test(text) ? 'yes' : 'any', line = choose(room, null, [...ask[how], ...(how === 'any' ? [] : ask.any.slice(0, 1))], { n: player.name });
      type(room, asker, asTyped(asker, fill(room, asker, line, { n: player.name }), 'soft', 0), reply); return;
    }
    // Whoever is in the conversation already keeps answering.
    const before = talk.chatting && Date.now() < talk.chatting.until && can.find((b) => b.id === talk.chatting.bot);
    const chance = named || mateOnly ? 1 : before ? 0.85 : { chat: 0.45, yes: 0.3, no: 0.35, laugh: 0.45, question: 0.8, bye: 0.85 }[kind] || 0.92;
    const wise = PHILOSOPHY.includes(kind) ? can.filter((b) => PERSONAS[b.persona].school === 'philosophy') : [];
    // Fans answer the host almost every time.
    const star = player.id === room.host && !wise.length && (!named || fan(named)) && maybe(0.8) ? (fan(named) ? named : pick(can.filter(fan))) : null;
    if (!wise.length && !star && !maybe(chance)) return; // no philosopher ever let that go
    const first = named || star || (wise.length ? (wise.includes(before) ? before : pick(wise)) : before && maybe(0.8) ? before : pick(can)); talk.chatting = { bot: first.id, until: Date.now() + 45_000 * pace };
    const quote = text.trim().replace(/[{}"“”]/g, ''), about = { n: player.name, ...(quote.length > 3 && quote.length <= 42 ? { q: quote } : {}) };
    const say = (bot, wait) => {
      if (fan(bot) && player.id === room.host) return speak(room, bot, HOST_SAYS[kind] || 'hostChat', { ...reply, q: about.q, wait, loud: true });
      if (tongue(room) === 'english') return speak(room, bot, EN_REPLY[kind] || 'chat', { ...reply, wait, loud: true });
      const own = PERSONAS[bot.persona].lines[kind === 'insult' ? 'comeback' : kind], line = choose(room, own, REPLIES.find((x) => x.id === kind).lines, about);
      return type(room, bot, asTyped(bot, fill(room, bot, line, about), kind, 0), { ...reply, wait });
    };
    const ends = say(first, reply.wait), second = can.find((b) => b !== first);
    // Somebody else's name out of the host's mouth?
    const hurt = named && !fan(named) && player.id === room.host && pick(can.filter(fan));
    if (hurt && maybe(0.7)) { speak(room, hurt, 'hostJealous', { to: named.id, wait: ends + 600 + rnd() * 1000, loud: true }); return; }
    if (second && !named && ['hi', 'gg', 'luck', 'bye', 'xmas', 'food', 'joke', 'whowin', 'insult', 'happy', ...PHILOSOPHY].includes(kind) && maybe(0.5)) say(second, ends + 600 + rnd() * 1200);
  }

  // The little face next to a robot's name.
  function moodOf(room, p) {
    const { game } = room;
    if (!p.bot || !on(room) || !game || !game.order.includes(p.id)) return null;
    if (game.over) return (game.teams ? game.teams.get(p.id) === game.teams.get(game.winner) : p.id === game.winner) ? 'happy' : 'sad';
    if (game.quit.has(p.id)) return 'quit';
    if (game.isOut(p.id)) return game.eliminated.includes(p.id) ? 'sad' : 'happy';
    const n = game.hands.get(p.id).length;
    return LEVELS[upset(p.persona, n, room.settings.hand) - 1] || (n <= 2 ? 'smug' : null);
  }

  // Talking is only for fun: if it ever goes wrong, the game must not notice.
  const safe = (run) => (...args) => { try { return run(...args); } catch (err) { console.error('Robot talk:', err); return undefined; } };
  return { react: safe(react), ended: safe(ended), greet: safe(greet), teased: safe(teased), answer: safe(answer), moodOf, reset, mayQuit, fill, asTyped };
}

module.exports = { FOR_HOST, HOST_SAYS, SCHOOLS, PHILOSOPHY, makeChatter, personaFor, PERSONAS, KINDS, EMOJI, LINE_COUNT, COMMON, REPLIES, BANTER, ASKS, ENGLISH, THROW, CHANCE, intentOf, upset };
