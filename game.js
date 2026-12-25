'use strict';
/*
 * DuskTurn rules engine.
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
const CHANCES = 3;        // timed games: missed turns before a player is out
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const ONE_DECK = 4;          // with more players than this, two decks are used

const POINTS = {
  draw1: 10, draw5: 20, reverse: 20, skip: 20, skipall: 30, flip: 20,
  wild: 40, wild2: 50, wild4: 50, wildcolor: 60, wild6: 60, wild10: 70,
};

// Cards that can be laid together in one turn when the house rule is on.
const STACKS = ['number', 'draw1', 'draw5', 'wild2', 'wild4', 'wild6', 'wild10', 'skip', 'flip'];
const DRAWS = { draw1: 1, draw5: 5, wild2: 2 };

// No Mercy: plus cards pile up. A player hit by one may answer with an equal or
// bigger plus card and pass the whole pile on. Sizes decide what can answer what.
const PLUS = { draw1: 1, draw5: 5, wild2: 2, wild4: 4, wild6: 6, wild10: 10 };
const MERCY_LIMIT = 25; // reach this many cards and you're out
const RAGE_CARDS = 25;       // from this many cards on, a player may rage quit
const BIG = ['wild4', 'wild6', 'wild10']; // everyone starts with at least one of these
const MERCY_EXTRA = { wild4: 4, wild6: 3, wild10: 2 }; // added to each side, for 8, 3 and 2 in all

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
function facesFor(side, mercy) {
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
  if (mercy) for (const [kind, n] of Object.entries(MERCY_EXTRA)) for (let i = 0; i < n; i++) out.push({ kind, color: null });
  return out;
}

// More than four players share two decks shuffled together.
function buildDeck(int, mercy, decks = 1) {
  const all = (side) => Array.from({ length: decks }, () => facesFor(side, mercy)).flat();
  const light = shuffle(all('light'), int);
  const dark = shuffle(all('dark'), int);
  const deck = light.map((face, i) => ({ light: face, dark: dark[i] }));
  shuffle(deck, int);
  // Ids are handed out after shuffling, so an id says nothing about its card.
  deck.forEach((card, i) => { card.id = i + 1; });
  return deck;
}

const isWild = (face) => face.kind.startsWith('wild');
const pointsFor = (face) => (face.kind === 'number' ? face.value : POINTS[face.kind]);

class Game {
  constructor(playerIds, { int = secureInt, first = 0, multi = false, hand = HAND_SIZE, hard = false, playOn = false, timed = false, mercy = false, teams = null } = {}) {
    if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
      fail(`A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
    }
    this.int = int;
    this.multi = multi;      // house rule: several matching cards in one turn
    this.hard = hard;        // no match: keep drawing until a card fits
    this.teams = teams;      // 2 vs 2: a Map of player id to side 0 or 1
    this.playOn = playOn && !teams;    // the round goes on until one player is left
    this.finished = [];      // players who are out of cards, first one first
    this.mercy = mercy;      // "No Mercy": plus cards pile up and are passed on
    this.stack = null;       // that pile, waiting for the current player: { total, value }
    this.timed = timed;      // turns are on a clock, kept by the server
    this.missed = new Map(); // turns each player let run out
    this.eliminated = [];    // players who missed too many or gave up, first one first
    this.quit = new Set();   // the ones who gave up
    this.side = 'light';
    this.order = [...playerIds];
    this.turn = first % playerIds.length;
    this.dir = 1;
    this.draw = buildDeck(int, mercy, playerIds.length > ONE_DECK ? 2 : 1);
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
    if (mercy) for (const side of ['light', 'dark']) for (const id of this.order) this.ensureBig(id, side);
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
  isOut(id) { return this.finished.includes(id) || this.eliminated.includes(id); }
  get playing() { return this.order.filter((id) => !this.isOut(id)); }
  // Nobody is left to play against.
  get decided() {
    const left = this.playing;
    return left.length < MIN_PLAYERS || (this.teams !== null && left.every((id) => this.teams.get(id) === this.teams.get(left[0])));
  }
  // Walk around the table, passing over anyone who has already finished.
  seat(steps) {
    const n = this.order.length;
    let at = this.turn;
    for (let i = 0; i < steps; i++) {
      do at = (at + this.dir + n) % n; while (this.isOut(this.order[at]));
    }
    return at;
  }

  matches(face) {
    if (this.stack && !this.run) return this.canPass(face);
    if (isWild(face)) return true;
    // A flip can leave a wild on top with no chosen colour: anything goes.
    if (this.color === null || face.color === this.color) return true;
    const top = this.top();
    return face.kind === top.kind && (face.kind !== 'number' || face.value === top.value);
  }

  // No Mercy: an equal or bigger plus card, of any color, passes the pile on.
  canPass(face) { return (PLUS[face.kind] || 0) >= this.stack.value; }

  // No Mercy: swap in a +4, +6 or +10 for a starting hand that has none.
  ensureBig(id, side) {
    const big = (card, s) => BIG.includes(card[s].kind), hand = this.hands.get(id);
    if (hand.some((c) => big(c, side))) return;
    const other = side === 'light' ? 'dark' : 'light', spare = hand.filter((c) => big(c, other)).length;
    const mine = hand.map((c, i) => i).filter((i) => !big(hand[i], other) || spare > 1);
    const theirs = this.draw.map((c, i) => i).filter((i) => big(this.draw[i], side));
    if (!mine.length || !theirs.length) return;
    const a = mine[this.int(mine.length)], b = theirs[this.int(theirs.length)];
    [hand[a], this.draw[b]] = [this.draw[b], hand[a]];
  }

  // With the house rule on, more of the same number or symbol can follow.
  fitsRun(face) {
    const { kind, value } = this.run;
    return face.kind === kind && (kind !== 'number' || face.value === value);
  }

  // A +4 is only fair with no other card that matches the pile by colour,
  // number or symbol (wilds don't count). It can still be played as a bluff,
  // and that is what a challenge tests.
  isBluff(id, card) {
    if (this.mercy || card[this.side].kind !== 'wild4' || this.color === null) return false;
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
      // No Mercy: a +4, +6 or +10 that has been played stays out, so games come to an end.
      this.draw = shuffle(this.discard.filter((c) => !c.spent), this.int);
      this.discard = [top];
      this.log({ t: 'reshuffle' });
    }
    return this.draw.pop() || null;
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

  // Whoever is still in comes next, then anyone eliminated, the last one out first.
  finish(rest = this.playing) {
    this.finished.push(...rest, ...[...this.eliminated].reverse());
    this.over = true;
    this.winner = this.finished[0];
    this.pending = null;
    this.stack = null;
    this.drawn = null;
    this.run = null;
    this.choosing = null;
    this.log({ t: 'win', who: this.winner });
  }

  handPoints(id) { return this.hands.get(id).reduce((sum, c) => sum + pointsFor(c[this.side]), 0); }

  results() {
    return this.order.map((id) => ({
      id, cards: this.hands.get(id).map((c) => c[this.side]), place: this.finished.indexOf(id) + 1,
      points: this.handPoints(id), eliminated: this.eliminated.includes(id), quit: this.quit.has(id),
    }));
  }

  // ---------- timed games ----------
  // This player's turn ran out. Cards already laid down count as a turn, and a +4
  // or a No Mercy pile left unanswered is taken. Anything else is a missed turn.
  missTurn(id) {
    this.requireTurn(id);
    if (this.pending || this.run || this.stack) {
      this.log({ t: 'timeout', who: id });
      this.passFor(id);
      return;
    }
    this.beginMove();
    const missed = (this.missed.get(id) || 0) + 1;
    this.missed.set(id, missed);
    this.log({ t: 'miss', who: id, left: CHANCES - missed });
    this.advance(1);
    if (missed >= CHANCES) this.eliminate(id);
  }

  // Someone with a mountain of cards may give up and watch the rest of the round.
  // (In No Mercy they are out by then anyway.)
  canQuit(id) {
    return !this.over && !this.mercy && this.order.includes(id) && !this.isOut(id) && this.hands.get(id).length >= RAGE_CARDS && !(this.pending && this.pending.by === id);
  }

  rageQuit(id) {
    if (this.over || !this.order.includes(id) || this.isOut(id)) fail('You’re not playing right now.');
    if (this.hands.get(id).length < RAGE_CARDS) fail(`You can only rage quit with ${RAGE_CARDS} cards or more.`);
    if (!this.canQuit(id)) fail('Wait until your +4 is settled.');
    this.moves++;
    if (id === this.current) {
      this.choosing = null;
      // Finish what was started, so nobody else has to pay for it.
      if (this.pending) this.respond(id, false); else if (this.run) this.done(id);
      if (this.over) return;
      if (id === this.current) this.advance(1);
    }
    this.quit.add(id);
    this.eliminate(id, this.hands.get(id).length);
  }

  eliminate(id, cards = 0) {
    this.eliminated.push(id);
    this.called.delete(id);
    this.log({ t: 'eliminated', who: id, cards, quit: this.quit.has(id) });
    // No Mercy in teams: lose one partner and the whole team loses, right away.
    if (this.mercy && this.teams) {
      const lost = (p) => this.teams.get(p) === this.teams.get(id);
      this.finish([...this.playing.filter((p) => !lost(p)), ...this.playing.filter(lost)]);
    } else if (this.decided) this.finish();
  }

  // The Mercy rule: in No Mercy, too many cards and you're out.
  knockOut() {
    if (!this.mercy) return;
    for (const id of this.playing) {
      if (this.over || this.hands.get(id).length < MERCY_LIMIT) continue;
      if (id === this.current) this.advance(1);
      this.eliminate(id, this.hands.get(id).length);
    }
  }

  // The whole game ran out of time: fewest cards wins, then fewest points in hand.
  // Partners count their cards together.
  timeUp() {
    if (this.over) return;
    this.moves++;
    this.log({ t: 'timeup' });
    const size = (id) => this.hands.get(id).length, points = (id) => this.handPoints(id);
    const side = (id, count) => (this.teams ? this.order.filter((p) => this.teams.get(p) === this.teams.get(id)).reduce((sum, p) => sum + count(p), 0) : 0);
    this.finish(this.playing.sort((a, b) => side(a, size) - side(b, size) || side(a, points) - side(b, points)
      || (this.teams ? this.teams.get(a) - this.teams.get(b) : 0) || size(a) - size(b) || points(a) - points(b)));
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
    if (!this.matches(face)) fail(this.stack ? `Play a +${this.stack.value} or higher, or take the cards.` : "That card doesn't match.");
    if (isWild(face) && !COLORS[this.side].includes(color)) fail('Pick a color first.');

    const bluff = this.isBluff(id, card);
    const from = { color: this.color, face: this.top() }; // what had to be matched
    this.beginMove();
    hand.splice(index, 1);
    this.emptyDraws = 0;
    this.discard.push(card);
    if (this.mercy && BIG.includes(face.kind)) card.spent = true;
    this.color = isWild(face) ? color : face.color;
    this.drawn = null;
    this.log({ t: 'play', who: id, face, color: this.color });

    if (hand.length > 1) this.called.delete(id);
    this.run = { kind: face.kind, value: face.value, count: 1, color: this.color, from, bluff };
    this.continueRun(id);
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
    if (this.mercy && BIG.includes(face.kind)) card.spent = true;
    if (face.color) this.color = face.color; // the last number down sets the colour
    this.run.count++;
    if (hand.length > 1) this.called.delete(id);
    this.log({ t: 'play', who: id, face, color: this.color });
    this.continueRun(id);
  }

  // Keep the turn open only while the player has another card that could be added.
  continueRun(id) {
    const more = this.multi && STACKS.includes(this.run.kind) && this.hands.get(id).some((c) => this.fitsRun(c[this.side]));
    if (!more) this.endRun(id);
  }

  // The turn's cards are all down: now they take effect.
  endRun(id) {
    const { kind, count, color, from, bluff } = this.run;
    if (count > 1) this.log({ t: 'combo', who: id, n: count });
    if (this.stack) this.log({ t: 'dodge', who: id, n: this.stack.total });
    this.run = null;
    this.drawn = null;
    this.checkLast(id);
    const out = this.hands.get(id).length === 0;
    if (out) {
      this.finished.push(id);
      if (this.playOn && this.playing.length > 1) this.log({ t: 'out', who: id, place: this.finished.length });
    }
    const next = this.order[this.seat(1)];
    if (this.mercy && PLUS[kind]) {
      this.stack = { total: (this.stack ? this.stack.total : 0) + PLUS[kind] * count, value: PLUS[kind] };
      this.advance(1);
      const ending = out && (!this.playOn || this.playing.length < 2);
      // Nothing to answer with means no choice, so the cards are taken right away.
      if (ending || !this.hands.get(this.current).some((c) => this.canPass(c[this.side]))) this.takeStack();
      else this.log({ t: 'stack', who: this.current, total: this.stack.total, value: this.stack.value });
    } else if (DRAWS[kind]) {
      this.penalize(next, DRAWS[kind] * count);
      this.advance(2);
    } else if (kind === 'wildcolor') {
      this.log({ t: 'penalty', who: next, n: this.giveUntilColor(next, color), until: color });
      this.advance(2);
    } else if (kind === 'skip') {
      this.skipPlayers(id, count);
    } else if (kind === 'skipall') {
      this.log({ t: 'skipall', who: id });
      if (out) this.advance(1);
    } else if (kind === 'reverse') {
      this.dir *= -1;
      // With two players left, a reverse gives the turn straight back.
      this.advance(!out && this.playing.length === 2 ? 2 : 1);
    } else if (kind === 'flip') {
      for (let i = 0; i < count; i++) this.flipTable();
      this.advance(1);
    } else if (kind === 'wild4' && !out && from.color !== null) {
      this.pending = { by: id, target: next, color, from, bluff, count };
      this.advance(1);
    } else if (kind === 'wild4') {
      // As a final card, or with no colour in force, a +4 cannot be a bluff.
      this.penalize(next, 4 * count);
      this.advance(2);
    } else {
      this.advance(1);
    }
    if (out && (!this.playOn || this.playing.length < 2)) this.finish();
    else this.knockOut();
  }

  takeStack() {
    const { total } = this.stack;
    this.stack = null;
    this.penalize(this.current, total);
    this.advance(1);
  }

  // S skip cards skip the next S turns one by one. The count goes right around
  // the table, so with enough cards it also passes over the player who laid them.
  skipPlayers(id, count) {
    const who = [];
    for (let i = 1; i <= count; i++) who.push(this.order[this.seat(i)]);
    const at = this.seat(count + 1);
    this.log({ t: 'skip', by: id, who, next: this.order[at] });
    this.turn = at;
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
    if (this.stack) { this.takeStack(); this.knockOut(); return; }
    const hand = this.hands.get(id);
    // In hard mode, someone with no match draws until a card fits.
    const until = this.hard && !hand.some((c) => this.matches(c[this.side]));
    let n = 0, got = 0, fits = false;
    do {
      got = this.give(id, 1);
      n += got;
      fits = got > 0 && this.matches(hand[hand.length - 1][this.side]);
    } while (until && got && !fits);
    this.log({ t: 'draw', who: id, n, until });
    if (fits) { this.drawn = hand[hand.length - 1].id; this.emptyDraws = 0; this.knockOut(); return; }
    // Every card is in someone's hand and nobody can move: let any card be played.
    this.emptyDraws = got ? 0 : this.emptyDraws + 1;
    if (this.emptyDraws >= this.playing.length) { this.color = null; this.log({ t: 'open' }); }
    this.advance(1);
    this.knockOut();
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
    const place = this.finished.indexOf(id);
    if (place >= 0) this.finished.splice(place, 1);
    this.eliminated = this.eliminated.filter((p) => p !== id);
    // Whoever should play once this seat is gone.
    const others = this.playing.some((p) => p !== id);
    const turnId = !wasCurrent ? this.current : others ? this.order[this.seat(1)] : null;
    this.order.splice(index, 1);
    if (!this.order.length) { this.over = true; return; }
    this.turn = Math.max(0, this.order.indexOf(turnId));
    if (wasCurrent) { this.drawn = null; this.run = null; this.stack = null; }
    this.moves++;
    if (!this.over && this.decided) this.finish();
  }

  // ---------- what one player is allowed to see ----------
  // Partners see each other's cards, but only the side that is up right now.
  partnerCards(id) { return this.mateCards(id)[0] || null; }
  mateCards(id) {
    if (!this.teams || this.over || !this.order.includes(id)) return [];
    return this.playing.filter((p) => p !== id && this.teams.get(p) === this.teams.get(id)).map((mate) => this.cardsOf(mate)).filter(Boolean);
  }
  cardsOf(mate) {
    return mate ? { id: mate, cards: this.hands.get(mate).map((c) => ({ id: c.id, face: c[this.side] })) } : null;
  }

  // watcher: someone who isn't playing at all and may see every hand.
  view(id, watcher = false) {
    const mine = this.current === id && !this.over && !this.pending;
    return {
      side: this.side,
      top: this.top(),
      color: this.color,
      dir: this.dir,
      turn: this.over ? null : this.current,
      next: this.over ? null : this.order[this.seat(this.run && this.run.kind === 'skip' ? this.run.count + 1 : 1)],
      hard: this.hard,
      moves: this.moves,
      drawCount: this.draw.length,
      drawn: this.current === id ? this.drawn : null,
      hasDrawn: this.drawn !== null,
      run: this.run && { kind: this.run.kind, value: this.run.value, count: this.run.count },
      stack: this.stack,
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
        place: this.finished.indexOf(pid) + 1, // 0 while still playing
        missed: this.missed.get(pid) || 0,
        eliminated: this.eliminated.includes(pid), quit: this.quit.has(pid),
      })),
      chances: this.timed ? CHANCES : 0,
      partner: this.partnerCards(id),
      partners: this.mateCards(id), // all of them, as a large room has bigger teams
      // Players who have finished, or are out, may watch everyone's cards. In teams
      // they only see their partner's, so nobody can pass on what the others hold.
      hands: watcher || (!this.over && this.order.includes(id) && this.isOut(id))
        ? Object.fromEntries((this.over ? this.order : this.playing).filter((pid) => watcher || !this.teams || this.teams.get(pid) === this.teams.get(id)).map((pid) => [pid, this.hands.get(pid).map((c) => ({ id: c.id, face: c[this.side] }))]))
        : null,
    };
  }
}

// ---------- computer players ----------
// How many cards of each color a robot wants to steer the game towards. In a team
// game that is its partners' hands, which partners can see anyway. Otherwise, and to
// settle ties, it is its own.
function botTally(game, id, exceptId) {
  const count = (cards) => {
    const tally = Object.fromEntries(COLORS[game.side].map((c) => [c, 0]));
    for (const { color } of cards) if (color) tally[color]++;
    return tally;
  };
  const own = count(game.hands.get(id).filter((c) => c.id !== exceptId).map((c) => c[game.side]));
  const mates = game.mateCards(id), theirs = mates.length ? count(mates.flatMap((m) => m.cards).map((c) => c.face)) : null;
  const helping = !!theirs && Object.values(theirs).some((n) => n > 0);
  return { helping, wanted: helping ? theirs : own, own };
}

function botColor(game, id, exceptId) {
  const { wanted, own } = botTally(game, id, exceptId);
  return [...COLORS[game.side]].sort((a, b) => wanted[b] - wanted[a] || own[b] - own[a])[0];
}

function botMove(game, id, rnd = Math.random) {
  if (game.pending) return game.respond(id, rnd() < 0.2);
  const hand = game.hands.get(id);
  if (game.run) {
    // The last card laid sets the color, so the most useful color goes last. With a
    // partner to help, stop rather than leave them a color they don't have.
    const { helping, wanted } = botTally(game, id), use = (c) => wanted[c[game.side].color] || 0;
    const fits = hand.filter((c) => game.fitsRun(c[game.side])).sort((a, b) => use(a) - use(b)), more = fits[0];
    const spoils = helping && more && more[game.side].color && wanted[game.color] > 0 && fits.every((c) => use(c) === 0) && fits.length < hand.length;
    if (more && !spoils && rnd() < 0.9) {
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
  const { helping } = botTally(game, id), nextCount = game.hands.get(game.order[game.seat(1)]).length;
  const score = (c) => {
    const face = c[game.side];
    const { wanted } = botTally(game, id, c.id), n = wanted[face.color] || 0;
    if (game.stack) return 100 - PLUS[face.kind] + n / 100; // answer a pile with the smallest card that works
    if (helping) {
      // Stopping an opponent who is nearly out comes first. Then a color the partner
      // holds, then a wild card to change to one, and anything else last.
      const stop = nextCount <= 2 && face.kind !== 'number' && face.kind !== 'wild' ? 100 : 0;
      if (isWild(face)) return stop + 40 + rnd();
      return stop + (n > 0 ? 60 + n * 6 : 0) + pointsFor(face) / 2 + rnd() * 4;
    }
    if (isWild(face)) return (nextCount <= 2 ? 25 : -20) + rnd();
    return (nextCount <= 2 && face.kind !== 'number' ? 40 : 0) + n * 6 + pointsFor(face) + rnd() * 8;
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
