'use strict';
/*
 * Duskturn rules engine.
 * Pure game logic: no networking, no timers. The server is the only thing that
 * creates a Game, so every shuffle, deal and move check happens there.
 */
const crypto = require('crypto');

const COLORS = {
  light: ['red', 'yellow', 'green', 'blue'],
  dark: ['pink', 'teal', 'orange', 'purple'],
};
const HAND_SIZE = 7;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 10;

const POINTS = {
  draw1: 10, draw5: 20, reverse: 20, skip: 20, skipall: 30, flip: 20,
  wild: 40, wild2: 50, wildcolor: 60,
};

class RuleError extends Error {}
const fail = (msg) => { throw new RuleError(msg); };

const secureInt = (n) => crypto.randomInt(n);

function shuffle(list, int) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// 56 distinct faces, two of each = 112 per side.
function facesFor(side) {
  const actions = side === 'light'
    ? ['draw1', 'reverse', 'skip', 'flip']
    : ['draw5', 'reverse', 'skipall', 'flip'];
  const wilds = side === 'light' ? ['wild', 'wild2'] : ['wild', 'wildcolor'];
  const out = [];
  for (const color of COLORS[side]) {
    for (let copy = 0; copy < 2; copy++) {
      for (let value = 1; value <= 9; value++) out.push({ kind: 'number', color, value });
      for (const kind of actions) out.push({ kind, color });
    }
  }
  for (const kind of wilds) for (let i = 0; i < 4; i++) out.push({ kind, color: null });
  return out;
}

function buildDeck(int) {
  const light = shuffle(facesFor('light'), int);
  const dark = shuffle(facesFor('dark'), int);
  const deck = light.map((face, i) => ({ light: face, dark: dark[i] }));
  shuffle(deck, int);
  // Ids are handed out after shuffling, so an id says nothing about its card.
  deck.forEach((card, i) => { card.id = i + 1; });
  return deck;
}

const isWild = (face) => face.kind.startsWith('wild');
const isDrawWild = (face) => face.kind === 'wild2' || face.kind === 'wildcolor';
const pointsFor = (face) => (face.kind === 'number' ? face.value : POINTS[face.kind]);

class Game {
  constructor(playerIds, { int = secureInt, first = 0 } = {}) {
    if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
      fail(`A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
    }
    this.int = int;
    this.side = 'light';
    this.order = [...playerIds];
    this.turn = first % playerIds.length;
    this.dir = 1;
    this.draw = buildDeck(int);
    this.discard = [];
    this.hands = new Map(this.order.map((id) => [id, []]));
    this.pending = null;     // a draw wild waiting for accept / challenge
    this.drawn = null;       // id of a card just drawn that may still be played
    this.called = new Set(); // players who have called "last card"
    this.exposed = null;     // player with one card who forgot to call
    this.over = false;
    this.winner = null;
    this.moves = 0;
    this.events = [];

    for (let i = 0; i < HAND_SIZE; i++) {
      for (const id of this.order) this.hands.get(id).push(this.draw.pop());
    }
    // Start on a number card so nobody is penalised before the first move.
    let i = this.draw.length - 1;
    while (this.draw[i].light.kind !== 'number') i--;
    this.discard.push(this.draw.splice(i, 1)[0]);
    this.color = this.top().color;
  }

  // ---------- reading the table ----------
  get current() { return this.order[this.turn]; }
  get backSide() { return this.side === 'light' ? 'dark' : 'light'; }
  top() { return this.discard[this.discard.length - 1][this.side]; }
  seat(steps) {
    const n = this.order.length;
    return (((this.turn + this.dir * steps) % n) + n) % n;
  }

  matches(face) {
    if (isWild(face)) return true;
    // A flip can leave a wild on top with no chosen colour: anything goes.
    if (this.color === null || face.color === this.color) return true;
    const top = this.top();
    return face.kind === top.kind && (face.kind !== 'number' || face.value === top.value);
  }

  // A draw wild is only legal with no card of the current colour. It can still
  // be played as a bluff, and that is what a challenge tests.
  isBluff(id, card) {
    if (!isDrawWild(card[this.side]) || this.color === null) return false;
    return this.hands.get(id).some((c) => c.id !== card.id && c[this.side].color === this.color);
  }

  // ---------- internals ----------
  log(event) { this.events.push(event); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  requireTurn(id) {
    if (this.over) fail('This round is over.');
    if (id !== this.current) fail("It isn't your turn.");
  }

  // Once anyone takes their next action, the chance to catch someone is gone.
  beginMove() { this.exposed = null; this.moves++; }

  advance(steps) { this.turn = this.seat(steps); this.drawn = null; }

  takeCard() {
    if (!this.draw.length) {
      if (this.discard.length < 2) return null;
      const top = this.discard.pop();
      this.draw = shuffle(this.discard, this.int);
      this.discard = [top];
      this.log({ t: 'reshuffle' });
    }
    return this.draw.pop();
  }

  give(id, count) {
    let n = 0;
    while (n < count) {
      const card = this.takeCard();
      if (!card) break;
      this.hands.get(id).push(card);
      n++;
    }
    if (n) this.called.delete(id);
    return n;
  }

  giveUntilColor(id, color) {
    let n = 0;
    for (;;) {
      const card = this.takeCard();
      if (!card) break;
      this.hands.get(id).push(card);
      n++;
      if (card[this.side].color === color) break;
    }
    if (n) this.called.delete(id);
    return n;
  }

  applyWildPenalty(id, kind, color, extra) {
    let n = kind === 'wild2' ? this.give(id, 2) : this.giveUntilColor(id, color);
    if (extra) n += this.give(id, extra);
    this.log({ t: 'penalty', who: id, n });
  }

  flipTable() {
    this.side = this.backSide;
    // Turning a pile over puts its bottom card on top.
    this.discard.reverse();
    this.draw.reverse();
    this.color = this.top().color;
    this.log({ t: 'flip', side: this.side });
  }

  finish(id) {
    this.over = true;
    this.winner = id;
    this.pending = null;
    this.drawn = null;
    this.exposed = null;
    this.log({ t: 'win', who: id });
  }

  results() {
    return this.order.map((id) => {
      const cards = this.hands.get(id).map((c) => c[this.side]);
      return { id, cards, points: cards.reduce((sum, f) => sum + pointsFor(f), 0) };
    });
  }

  // ---------- moves ----------
  play(id, cardId, color) {
    this.requireTurn(id);
    if (this.pending) fail('Take the cards or challenge first.');
    const hand = this.hands.get(id);
    const index = hand.findIndex((c) => c.id === cardId);
    if (index < 0) fail("That card isn't in your hand.");
    if (this.drawn !== null && this.drawn !== cardId) fail('You can only play the card you just drew.');
    const card = hand[index];
    const face = card[this.side];
    if (!this.matches(face)) fail("That card doesn't match.");
    if (isWild(face) && !COLORS[this.side].includes(color)) fail('Pick a color first.');

    const bluff = this.isBluff(id, card);
    const from = this.color;
    this.beginMove();
    hand.splice(index, 1);
    this.discard.push(card);
    this.color = isWild(face) ? color : face.color;
    this.drawn = null;
    this.log({ t: 'play', who: id, face, color: this.color });

    if (hand.length === 1 && !this.called.has(id)) this.exposed = id;
    if (hand.length > 1) this.called.delete(id);

    const next = this.order[this.seat(1)];
    const isLast = hand.length === 0;
    switch (face.kind) {
      case 'draw1':
      case 'draw5':
        this.log({ t: 'penalty', who: next, n: this.give(next, face.kind === 'draw1' ? 1 : 5) });
        this.advance(2);
        break;
      case 'reverse':
        this.dir *= -1;
        this.advance(this.order.length === 2 ? 2 : 1);
        break;
      case 'skip':
        this.log({ t: 'skip', who: next });
        this.advance(2);
        break;
      case 'skipall':
        this.log({ t: 'skipall', who: id });
        break;
      case 'flip':
        this.flipTable();
        this.advance(1);
        break;
      case 'wild2':
      case 'wildcolor':
        if (isLast) {
          this.applyWildPenalty(next, face.kind, color, 0);
        } else {
          this.pending = { by: id, target: next, kind: face.kind, color, from, bluff };
        }
        this.advance(1);
        break;
      default:
        this.advance(1);
    }
    if (isLast) this.finish(id);
  }

  drawOne(id) {
    this.requireTurn(id);
    if (this.pending) fail('Take the cards or challenge first.');
    if (this.drawn !== null) fail('You already drew. Play that card or keep it.');
    this.beginMove();
    const n = this.give(id, 1);
    this.log({ t: 'draw', who: id, n });
    const hand = this.hands.get(id);
    const card = hand[hand.length - 1];
    if (n && this.matches(card[this.side])) this.drawn = card.id;
    else this.advance(1);
  }

  keep(id) {
    this.requireTurn(id);
    if (this.drawn === null) fail('Draw a card first.');
    this.beginMove();
    this.advance(1);
  }

  respond(id, challenge) {
    this.requireTurn(id);
    if (!this.pending) fail('There is nothing to answer.');
    const { by, kind, color, bluff } = this.pending;
    this.beginMove();
    this.pending = null;
    if (challenge) this.log({ t: 'challenge', who: id, by, caught: bluff });
    if (challenge && bluff) {
      this.applyWildPenalty(by, kind, color, 0); // challenger keeps their turn
    } else {
      this.applyWildPenalty(id, kind, color, challenge ? 2 : 0);
      this.advance(1);
    }
  }

  callLast(id) {
    if (this.over) fail('This round is over.');
    const count = this.hands.get(id)?.length;
    const early = count === 2 && id === this.current && !this.pending;
    if (!(early || count === 1)) fail('Call it when you are down to your last card.');
    if (this.called.has(id)) return;
    this.called.add(id);
    if (this.exposed === id) this.exposed = null;
    this.log({ t: 'last', who: id });
  }

  catchPlayer(id, target) {
    if (this.over || !this.hands.has(id)) fail('This round is over.');
    if (target === id || this.exposed !== target) fail('Too late to catch them.');
    this.exposed = null;
    this.give(target, 2);
    this.log({ t: 'caught', who: target, by: id });
  }

  removePlayer(id) {
    const index = this.order.indexOf(id);
    if (index < 0) return;
    if (!this.over) this.draw.unshift(...shuffle(this.hands.get(id), this.int));
    this.hands.delete(id);
    this.called.delete(id);
    if (this.exposed === id) this.exposed = null;
    if (this.pending && (this.pending.by === id || this.pending.target === id)) this.pending = null;
    const wasCurrent = index === this.turn;
    this.order.splice(index, 1);
    if (!this.order.length) { this.over = true; return; }
    if (index < this.turn || (wasCurrent && this.dir === -1)) this.turn--;
    this.turn = ((this.turn % this.order.length) + this.order.length) % this.order.length;
    if (wasCurrent) this.drawn = null;
    this.moves++;
    if (!this.over && this.order.length < MIN_PLAYERS) this.finish(this.order[0]);
  }

  // ---------- what one player is allowed to see ----------
  view(id) {
    const mine = this.current === id && !this.over && !this.pending;
    const back = this.backSide;
    return {
      side: this.side,
      top: this.top(),
      color: this.color,
      dir: this.dir,
      turn: this.over ? null : this.current,
      drawCount: this.draw.length,
      drawBack: this.draw.length ? this.draw[this.draw.length - 1][back] : null,
      drawn: this.current === id ? this.drawn : null,
      hasDrawn: this.drawn !== null,
      exposed: this.exposed,
      pending: this.pending && {
        by: this.pending.by, target: this.pending.target,
        kind: this.pending.kind, color: this.pending.color, from: this.pending.from,
      },
      hand: (this.hands.get(id) || []).map((c) => ({
        id: c.id,
        face: c[this.side],
        ok: mine && (this.drawn === null || this.drawn === c.id) && this.matches(c[this.side]),
        bluff: mine && this.isBluff(id, c),
      })),
      // Rivals hold their cards up, so you see the side facing you: the back.
      seats: this.order.map((pid) => ({
        id: pid,
        count: this.hands.get(pid).length,
        called: this.called.has(pid),
        backs: pid === id ? [] : this.hands.get(pid).map((c) => c[back]),
      })),
    };
  }
}

// ---------- computer players ----------
function botColor(game, id, exceptId) {
  const tally = Object.fromEntries(COLORS[game.side].map((c) => [c, 0]));
  for (const c of game.hands.get(id)) {
    const { color } = c[game.side];
    if (c.id !== exceptId && color) tally[color]++;
  }
  return Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
}

function botMove(game, id, rnd = Math.random) {
  if (game.exposed && game.exposed !== id && rnd() < 0.5) game.catchPlayer(id, game.exposed);
  if (game.pending) return game.respond(id, rnd() < 0.2);
  const hand = game.hands.get(id);
  const options = hand.filter((c) => (game.drawn === null || c.id === game.drawn)
    && game.matches(c[game.side]) && !game.isBluff(id, c));
  if (!options.length) return game.drawn === null ? game.drawOne(id) : game.keep(id);
  const nextCount = game.hands.get(game.order[game.seat(1)]).length;
  const score = (c) => {
    const face = c[game.side];
    if (isWild(face)) return (nextCount <= 2 ? 25 : -20) + rnd();
    return (nextCount <= 2 && face.kind !== 'number' ? 40 : 0) + pointsFor(face) + rnd() * 8;
  };
  const card = options.map((c) => [score(c), c]).sort((a, b) => b[0] - a[0])[0][1];
  if (hand.length === 2 && rnd() < 0.85) game.callLast(id);
  return game.play(id, card.id, botColor(game, id, card.id));
}

module.exports = { Game, RuleError, botMove, COLORS, MIN_PLAYERS, MAX_PLAYERS };
