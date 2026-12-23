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
const HAND_SIZE = 7;      // default starting cards; the host can change it
const MIN_HAND = 3;
const MAX_HAND = 15;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

const POINTS = {
  draw1: 10, draw5: 20, reverse: 20, skip: 20, skipall: 30, flip: 20,
  wild: 40, wild2: 50, wild4: 50, wildcolor: 60,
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

// 72 numbers, 32 action cards and 16 wilds = 120 per side.
function facesFor(side) {
  const actions = side === 'light'
    ? ['draw1', 'reverse', 'skip', 'flip']
    : ['draw5', 'reverse', 'skipall', 'flip'];
  const wilds = side === 'light'
    ? ['wild', 'wild2', 'wild4', 'wildcolor']
    : ['wild', 'wild', 'wild4', 'wildcolor'];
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
const pointsFor = (face) => (face.kind === 'number' ? face.value : POINTS[face.kind]);

class Game {
  constructor(playerIds, { int = secureInt, first = 0, multi = false, hand = HAND_SIZE } = {}) {
    if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
      fail(`A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
    }
    this.int = int;
    this.multi = multi;      // house rule: several matching cards in one turn
    this.side = 'light';
    this.order = [...playerIds];
    this.turn = first % playerIds.length;
    this.dir = 1;
    this.draw = buildDeck(int);
    this.discard = [];
    this.hands = new Map(this.order.map((id) => [id, []]));
    this.pending = null;     // a +4 waiting for accept / challenge
    this.drawn = null;       // id of a card just drawn that may still be played
    this.run = null;         // cards being laid together this turn (house rule)
    this.called = new Set(); // players who have called "last card"
    this.choosing = null;    // player who is picking a colour right now
    this.over = false;
    this.winner = null;
    this.moves = 0;
    this.emptyDraws = 0;     // turns in a row with nothing left to draw
    this.events = [];

    for (let i = 0; i < hand; i++) {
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

  // With the house rule on, a number or a +4 can be followed by more of the same.
  fitsRun(face) {
    const { kind, value } = this.run;
    return face.kind === kind && (kind !== 'number' || face.value === value);
  }

  // A +4 is only fair with no other card that matches the pile by colour,
  // number or symbol (wilds don't count). It can still be played as a bluff,
  // and that is what a challenge tests.
  isBluff(id, card) {
    if (card[this.side].kind !== 'wild4' || this.color === null) return false;
    return this.hands.get(id).some((c) => c.id !== card.id && !isWild(c[this.side]) && this.matches(c[this.side]));
  }

  // ---------- internals ----------
  log(event) { this.events.push(event); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  requireTurn(id) {
    if (this.over) fail('This round is over.');
    if (id !== this.current) fail("It isn't your turn.");
  }

  beginMove() { this.choosing = null; this.moves++; }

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

  penalize(id, count) { this.log({ t: 'penalty', who: id, n: this.give(id, count) }); }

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
    this.run = null;
    this.choosing = null;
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
    if (this.run) {
      if (!this.fitsRun(face)) fail('You can only add the same card again. Tap Done to finish.');
      this.addToRun(id, hand, index);
      return;
    }
    if (!this.matches(face)) fail("That card doesn't match.");
    if (isWild(face) && !COLORS[this.side].includes(color)) fail('Pick a color first.');

    const bluff = this.isBluff(id, card);
    const from = { color: this.color, face: this.top() }; // what had to be matched
    this.beginMove();
    hand.splice(index, 1);
    this.emptyDraws = 0;
    this.discard.push(card);
    this.color = isWild(face) ? color : face.color;
    this.drawn = null;
    this.log({ t: 'play', who: id, face, color: this.color });

    if (hand.length > 1) this.called.delete(id);
    if (face.kind === 'number' || face.kind === 'wild4') {
      this.run = { kind: face.kind, value: face.value, count: 1, color: this.color, from, bluff };
      this.continueRun(id);
      return;
    }
    this.checkLast(id);

    const next = this.order[this.seat(1)];
    const isLast = hand.length === 0;
    switch (face.kind) {
      case 'draw1':
      case 'draw5':
        this.penalize(next, face.kind === 'draw1' ? 1 : 5);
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
        this.penalize(next, 2);
        this.advance(2);
        break;
      case 'wildcolor':
        this.log({ t: 'penalty', who: next, n: this.giveUntilColor(next, color), until: color });
        this.advance(2);
        break;
      default:
        this.advance(1);
    }
    if (isLast) this.finish(id);
  }

  // Down to one card without calling it first: take 2 cards.
  checkLast(id) {
    if (this.hands.get(id).length === 1 && !this.called.has(id)) {
      this.log({ t: 'forgot', who: id, n: this.give(id, 2) });
    }
  }

  // Lets everyone else see that this player is picking a colour.
  setChoosing(id, on) {
    if (on) this.requireTurn(id);
    if (on && !this.pending) this.choosing = id;
    else if (!on && this.choosing === id) this.choosing = null;
  }

  addToRun(id, hand, index) {
    this.beginMove();
    const [card] = hand.splice(index, 1);
    const face = card[this.side];
    this.discard.push(card);
    if (face.color) this.color = face.color; // the last number down sets the colour
    this.run.count++;
    if (hand.length > 1) this.called.delete(id);
    this.log({ t: 'play', who: id, face, color: this.color });
    this.continueRun(id);
  }

  // Keep the turn open only while the player has another card that could be added.
  continueRun(id) {
    const more = this.multi && this.hands.get(id).some((c) => this.fitsRun(c[this.side]));
    if (!more) this.endRun(id);
  }

  endRun(id) {
    const { kind, count, color, from, bluff } = this.run;
    const next = this.order[this.seat(1)];
    const isLast = this.hands.get(id).length === 0;
    this.run = null;
    this.checkLast(id);
    if (kind === 'number') {
      this.advance(1);
    } else if (isLast || from.color === null) {
      // With no colour in force, or as a final card, a +4 cannot be a bluff.
      this.penalize(next, 4 * count);
      this.advance(2);
    } else {
      this.pending = { by: id, target: next, color, from, bluff, count };
      this.advance(1);
    }
    if (isLast) this.finish(id);
  }

  done(id) {
    this.requireTurn(id);
    if (!this.run) fail('Play a card first.');
    this.beginMove();
    this.endRun(id);
  }

  // The gentlest legal move, for someone who ran out of time.
  passFor(id) {
    if (this.pending) this.respond(id, false);
    else if (this.run) this.done(id);
    else {
      if (this.drawn === null) this.drawOne(id);
      if (this.drawn !== null) this.keep(id);
    }
  }

  drawOne(id) {
    this.requireTurn(id);
    if (this.pending) fail('Take the cards or challenge first.');
    if (this.run) fail('Tap Done to finish your turn.');
    if (this.drawn !== null) fail('You already drew. Play that card or keep it.');
    this.beginMove();
    const n = this.give(id, 1);
    this.log({ t: 'draw', who: id, n });
    const hand = this.hands.get(id);
    const card = hand[hand.length - 1];
    if (n && this.matches(card[this.side])) { this.drawn = card.id; return; }
    // Every card is in someone's hand and nobody can move: let any card be played.
    this.emptyDraws = n ? 0 : this.emptyDraws + 1;
    if (this.emptyDraws >= this.order.length) { this.color = null; this.log({ t: 'open' }); }
    this.advance(1);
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
    const { by, from, bluff, count } = this.pending;
    this.beginMove();
    this.pending = null;
    if (challenge) this.log({ t: 'challenge', who: id, by, caught: bluff, from });
    if (challenge && bluff) {
      this.penalize(by, 4 * count); // challenger keeps their turn
    } else {
      this.penalize(id, 4 * count + (challenge ? 2 : 0));
      this.advance(1);
    }
  }

  callLast(id) {
    if (this.over) fail('This round is over.');
    if (this.called.has(id)) return;
    if (this.hands.get(id)?.length !== 2 || id !== this.current || this.pending) {
      fail('Say it on your turn when you have 2 cards, before you play one.');
    }
    this.called.add(id);
    this.log({ t: 'last', who: id });
  }

  removePlayer(id) {
    const index = this.order.indexOf(id);
    if (index < 0) return;
    if (!this.over) this.draw.unshift(...shuffle(this.hands.get(id), this.int));
    this.hands.delete(id);
    this.called.delete(id);
    if (this.choosing === id) this.choosing = null;
    if (this.pending && (this.pending.by === id || this.pending.target === id)) this.pending = null;
    const wasCurrent = index === this.turn;
    this.order.splice(index, 1);
    if (!this.order.length) { this.over = true; return; }
    if (index < this.turn || (wasCurrent && this.dir === -1)) this.turn--;
    this.turn = ((this.turn % this.order.length) + this.order.length) % this.order.length;
    if (wasCurrent) { this.drawn = null; this.run = null; }
    this.moves++;
    if (!this.over && this.order.length < MIN_PLAYERS) this.finish(this.order[0]);
  }

  // ---------- what one player is allowed to see ----------
  view(id) {
    const mine = this.current === id && !this.over && !this.pending;
    return {
      side: this.side,
      top: this.top(),
      color: this.color,
      dir: this.dir,
      turn: this.over ? null : this.current,
      drawCount: this.draw.length,
      drawn: this.current === id ? this.drawn : null,
      hasDrawn: this.drawn !== null,
      run: this.run && { kind: this.run.kind, value: this.run.value, count: this.run.count },
      choosing: this.choosing,
      pending: this.pending && {
        by: this.pending.by, target: this.pending.target,
        color: this.pending.color, from: this.pending.from, count: this.pending.count,
      },
      hand: (this.hands.get(id) || []).map((c) => ({
        id: c.id,
        face: c[this.side],
        ok: mine && (this.run ? this.fitsRun(c[this.side])
          : (this.drawn === null || this.drawn === c.id) && this.matches(c[this.side])),
        bluff: mine && !this.run && this.isBluff(id, c),
      })),
      // Other players' cards stay secret: only how many they hold is sent.
      seats: this.order.map((pid) => ({
        id: pid,
        count: this.hands.get(pid).length,
        called: this.called.has(pid),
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
  if (game.pending) return game.respond(id, rnd() < 0.2);
  const hand = game.hands.get(id);
  if (game.run) {
    const more = hand.find((c) => game.fitsRun(c[game.side]));
    if (more && rnd() < 0.9) {
      if (hand.length === 2 && rnd() < 0.9) game.callLast(id);
      return game.play(id, more.id);
    }
    return game.done(id);
  }
  if (game.choosing === id && game.botPick) {
    const pick = game.botPick;
    game.botPick = null;
    return game.play(id, pick, botColor(game, id, pick));
  }
  const bold = rnd() < 0.25; // robots bluff now and then, so challenging can pay off
  const options = hand.filter((c) => (game.drawn === null || c.id === game.drawn)
    && game.matches(c[game.side]) && (bold || !game.isBluff(id, c)));
  if (!options.length) return game.drawn === null ? game.drawOne(id) : game.keep(id);
  const nextCount = game.hands.get(game.order[game.seat(1)]).length;
  const score = (c) => {
    const face = c[game.side];
    if (isWild(face)) return (nextCount <= 2 ? 25 : -20) + rnd();
    return (nextCount <= 2 && face.kind !== 'number' ? 40 : 0) + pointsFor(face) + rnd() * 8;
  };
  const card = options.map((c) => [score(c), c]).sort((a, b) => b[0] - a[0])[0][1];
  if (hand.length === 2 && rnd() < 0.9) game.callLast(id);
  if (isWild(card[game.side])) {
    // Pause on the colour, as a person would, and play it on the next call.
    game.botPick = card.id;
    return game.setChoosing(id, true);
  }
  return game.play(id, card.id, botColor(game, id, card.id));
}

module.exports = { Game, RuleError, botMove, COLORS, MIN_PLAYERS, MAX_PLAYERS, HAND_SIZE, MIN_HAND, MAX_HAND };
