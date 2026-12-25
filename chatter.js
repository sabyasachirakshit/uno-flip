'use strict';
// What robots feel and say. They only react to what everyone at the table can see:
// they never mention or hint at the cards in anyone's hand.

// talk: how chatty. early: how many cards sooner (or later) they get upset.
// rage: the chance of quitting each time they pick up cards while holding 25 or more.
const PERSONAS = {
  joker: { talk: 1.2, early: -2, rage: 0.06 },
  hothead: { talk: 1.1, early: 2, rage: 0.2 },
  cool: { talk: 0.6, early: -5, rage: 0.015 },
  drama: { talk: 1.3, early: 3, rage: 0.16 },
  sweet: { talk: 0.9, early: -2, rage: 0.02 },
  smug: { talk: 1, early: 0, rage: 0.1 },
};
const KINDS = Object.keys(PERSONAS);

// The same emoji, in the same order, as the app's tease sheet.
const EMOJI = ['😂', '😜', '🍅', '🥚', '💩', '👏', '😭', '🔥', '🐢', '😴', '🤡', '👑', '🤣', '😎', '😤', '😡', '🤬', '🙄', '😱', '😬', '💀', '🤯', '🤦', '🍿', '🐌', '🎉', '👻', '🐔', '🙏', '🚀', '🎯', '🤥', '😇', '😏', '👋', '🏆'];
const LINE_COUNT = 50; // ready-made lines in the app

// {n} is the other player's name, {c} the number of cards.
const SAY = {
  start: {
    any: ['Good luck, everyone!', 'Let’s go!', 'Alright, who’s losing first?'],
    joker: ['I shuffled my jokes. Did you shuffle the cards?', 'Free entertainment, everyone. You’re welcome.'],
    hothead: ['No plus cards this time. I mean it.', 'Today I stay calm. Probably.'],
    cool: ['Easy.', 'Let’s keep it smooth.'],
    drama: ['I have a bad feeling about this…', 'My whole life has led to this game.'],
    sweet: ['Good luck, friends! Have fun!', 'So happy to play with you all!'],
    smug: ['Second place is still open, by the way.', 'I already wrote my winner’s speech.'],
  },
  took: {
    any: ['Ugh, {c} more cards.', 'Great. Just great.', '{c} cards? Really?'],
    joker: ['Oh good, I was running low.', 'I ordered these. They came early.'],
    hothead: ['ARE YOU KIDDING ME?!', '{c} CARDS?! Who does that?!'],
    cool: ['Fine. More options.', 'Noted.'],
    drama: ['WHY does this always happen to ME?!', '{c} cards… tell my family I love them.'],
    sweet: ['Oh no! It’s okay, I’ll sort them nicely.', 'Oof. Well played though!'],
    smug: ['I’ll still win. This just makes it fair.', 'You needed the head start.'],
  },
  revenge: { // {n} just made them take cards
    any: ['I’ll remember this, {n}.', '{n}, sleep with one eye open.', 'Oh, it’s like that, {n}?'],
    joker: ['{n}, I got you a gift too. It’s coming.', 'Is it my birthday, {n}?'],
    hothead: ['{n}!!! You’re going down!', 'That’s it, {n}. War.'],
    cool: ['Cute move, {n}.', 'Your turn will come, {n}.'],
    drama: ['{n}, how COULD you?!', 'Betrayed. By {n}. Of all people.'],
    sweet: ['{n}, I thought we were friends!', 'That stings a little, {n}.'],
    smug: ['Scared of me already, {n}?', 'Is that all you’ve got, {n}?'],
  },
  worried: {
    any: ['This hand is getting heavy.', 'Hmm. That’s a lot of cards.'],
    joker: ['I’m not hoarding. I’m a collector.'],
    hothead: ['I do NOT like where this is going.', 'Stop giving me cards!'],
    cool: ['A bit crowded in here.'],
    drama: ['It’s starting. I can feel it.', 'This is how it ends for me.'],
    sweet: ['So many new friends in my hand!'],
    smug: ['I’m letting you catch up.'],
  },
  grumpy: {
    any: ['Not funny anymore.', 'Who shuffled this?!', '{c} cards. Unbelievable.'],
    joker: ['At this point I AM the draw pile.', 'Does anyone want to rent some cards?'],
    hothead: ['This deck HATES me!', 'Say one more word. I dare you.'],
    cool: ['Okay, now it’s slightly annoying.'],
    drama: ['{c} cards! My arms! I can’t feel my arms!', 'Go on without me…'],
    sweet: ['I’m trying to stay positive. It’s hard.'],
    smug: ['The deck is clearly broken.', 'This is a strategy you wouldn’t understand.'],
  },
  angry: {
    any: ['I’m so done with this deck.', '{c} cards. I can’t even hold them!'],
    joker: ['Haha. Ha. …help.', 'My cards need their own room now.'],
    hothead: ['I SWEAR, one more card…', 'WHO INVENTED THIS GAME?!'],
    cool: ['…I may be a little upset.'],
    drama: ['This is the worst day in history.', 'I’m crying. Actual tears.'],
    sweet: ['I’m not angry. I’m just… disappointed.'],
    smug: ['I want to speak to the manager.'],
  },
  furious: {
    any: ['One more card and I’m leaving!', 'I’m THIS close to flipping the table.'],
    joker: ['{c} cards. I’ve stopped laughing.'],
    hothead: ['AAAARGH!', 'ONE. MORE. CARD. AND I QUIT!'],
    cool: ['Breathe in… breathe out…'],
    drama: ['Remember me as I was. With seven cards.', 'Somebody hold me!'],
    sweet: ['Okay, now even I’m upset!'],
    smug: ['I refuse to lose like this.'],
  },
  rage: {
    any: ['THAT’S IT. I QUIT!', '{c} cards?! I’m OUT!', 'Nope. Nope nope nope. Bye!'],
    joker: ['The joke’s on me. I’m out!'],
    hothead: ['FLIP THE TABLE! I’M DONE!', 'KEEP YOUR STUPID CARDS!'],
    cool: ['You know what? No.'],
    drama: ['I can’t live like this! GOODBYE, CRUEL TABLE!'],
    sweet: ['I’m sorry, everyone. I just can’t anymore!'],
    smug: ['This game doesn’t deserve me. Goodbye.'],
  },
  watching: { // after quitting
    any: ['I’m not even mad anymore. Just watching.', 'Quitting was the best move of the game.', '🍿 Much better from here.'],
    hothead: ['I STILL say the deck was rigged.'],
    drama: ['Everyone pretend I’m not here. *sniff*'],
    smug: ['See? It got boring without me.'],
    sweet: ['Sorry about before. You’re all doing great!'],
  },
  gave: { // they made {n} take cards
    any: ['Enjoy, {n}!', 'Oops. Sorry, {n}. Not sorry.', 'For you, {n}!'],
    joker: ['Special delivery for {n}! No returns.', '{n}, I heard you collect these.'],
    hothead: ['HA! Take THAT, {n}!', 'How does it feel, {n}?!'],
    cool: ['Nothing personal, {n}.', 'Business, {n}. Just business.'],
    drama: ['Finally! Justice! Sorry, {n}!', 'I had no choice, {n}!'],
    sweet: ['Sorry, {n}! I had nothing else, I promise!', 'Please don’t be mad, {n}!'],
    smug: ['You’re welcome, {n}.', 'Too easy, {n}.'],
  },
  skipped: { // {n} skipped them
    any: ['Hey! I was about to play!', 'Rude, {n}.'],
    joker: ['I needed a snack break anyway.'],
    hothead: ['It was MY turn, {n}!'],
    cool: ['I’ll wait.'],
    drama: ['Invisible. I’m invisible to you, {n}.'],
    sweet: ['Oh, okay… next time then!'],
    smug: ['Afraid of my next move, {n}?'],
  },
  skip: { // they skipped {n}
    any: ['Take a seat, {n}.', 'Not today, {n}!'],
    joker: ['{n}, your turn is in another castle.'],
    hothead: ['SIT DOWN, {n}!'],
    cool: ['Pause, {n}.'],
    sweet: ['Rest a little, {n}!'],
    smug: ['I didn’t need you to play, {n}.'],
  },
  last: {
    any: ['One card left!', 'Nervous yet?', 'Last card. Say goodbye!'],
    joker: ['Knock knock. Who’s there? The winner.'],
    hothead: ['ONE CARD! Try to stop me!'],
    cool: ['One left. No rush.'],
    drama: ['One card! My heart! I can’t breathe!'],
    sweet: ['Eek, one card left! I’m so excited!'],
    smug: ['As expected.', 'You can start clapping now.'],
  },
  rival: { // {n} has one card left
    any: ['{n} has one card! Somebody do something!', 'Don’t let {n} win!'],
    joker: ['Quick, someone distract {n}!'],
    hothead: ['STOP {n}! NOW!'],
    cool: ['Watch {n}, everyone.'],
    drama: ['It’s over. {n} is going to win. We’re doomed!'],
    sweet: ['Ooh, {n}, so close! (But please, no.)'],
    smug: ['Enjoy that last card for a while, {n}.'],
  },
  forgot: {
    any: ['Forgot something, {n}?', '“Last card”, {n}. Two little words!'],
    joker: ['{n}’s memory has left the game.'],
    smug: ['I never forget, {n}.'],
    sweet: ['Aww, {n}! It happens to everyone.'],
  },
  caught: { // {n} was caught bluffing
    any: ['Liar, liar, {n}!', 'Caught red-handed, {n}!'],
    joker: ['{n}, your poker face needs an update.'],
    hothead: ['CHEATER! I KNEW IT!'],
    cool: ['Saw that coming.'],
    drama: ['The LIES, {n}! The lies!'],
    sweet: ['{n}! I’m shocked. Just a little.'],
    smug: ['Did you really think that would work, {n}?'],
  },
  busted: { // they were caught bluffing
    any: ['…okay, you got me.', 'It was worth a try.'],
    joker: ['I was testing you. You passed.'],
    hothead: ['WHATEVER!'],
    drama: ['I’ve never been so ashamed!'],
    sweet: ['I’m sorry! I feel terrible!'],
    smug: ['Lucky guess.'],
  },
  honest: { // someone doubted them and was wrong
    any: ['Told you it was real, {n}.', 'Never doubt me, {n}.'],
    joker: ['{n}, I’m a robot. I can’t even wink.'],
    hothead: ['HA! Who’s the liar NOW, {n}?!'],
    drama: ['You doubted me, {n}. ME!'],
    sweet: ['I’d never lie to you, {n}!'],
    smug: ['Trust the expert, {n}.'],
  },
  night: { any: ['Lights out!', 'Ooh, night cards.', 'I see better in the dark.'], joker: ['Who turned off the lights?'], drama: ['The darkness! It’s here!'], hothead: ['I just sorted my cards!!'], smug: ['Night is my side.'] },
  day: { any: ['Good morning!', 'And we’re back to day.'], joker: ['Rise and shine, losers!'], drama: ['My eyes!'], cool: ['Sunglasses on. 😎'] },
  win: {
    any: ['I WON!', 'Good game, everyone!', 'Yes yes YES!'],
    joker: ['Thank you, thank you. I’m here all week.'],
    hothead: ['FINALLY! IN YOUR FACE!'],
    cool: ['Smooth.', 'Good game.'],
    drama: ['I’d like to thank my family, my cards, my… *sob*'],
    sweet: ['Yay! You all played so well!'],
    smug: ['Was there ever any doubt?', 'Same time tomorrow?'],
  },
  lose: {
    any: ['Good game, {n}.', 'Rematch. Now.', 'I’ll get you next time, {n}.'],
    joker: ['I lost, but I looked great doing it.'],
    hothead: ['RIGGED! REMATCH!'],
    cool: ['Well played, {n}.'],
    drama: ['I’ll never recover from this.'],
    sweet: ['Congratulations, {n}! That was fun!'],
    smug: ['I let you have that one, {n}.'],
  },
  raged: { // {n} rage quit
    any: ['Wow. {n} really left.', 'Bye, {n}! 👋', 'Did {n} just rage quit?!'],
    joker: ['{n} has left the chat. And their dignity.', 'Free cards, everyone!'],
    hothead: ['Honestly, {n}? I get it.'],
    cool: ['One less.'],
    drama: ['{n}, NOOO! Come back!'],
    sweet: ['Aww, {n}, we’ll miss you!'],
    smug: ['I have that effect on people.'],
  },
  out: { // {n} was knocked out by the rules
    any: ['Rest in cards, {n}.', 'And {n} is out!'],
    joker: ['{n} got full.'],
    drama: ['{n}! They were so young!'],
    sweet: ['You did your best, {n}!'],
    smug: ['One down, {n}.'],
  },
  slow: {
    any: ['Any day now, {n}…', '{n}? Hello?', 'Take your time, {n}. We have all night.'],
    joker: ['{n}, blink twice if you need help.', 'Is {n} reading the manual?'],
    hothead: ['COME ON, {n}! PLAY!'],
    cool: ['No rush, {n}. Well, a little.'],
    drama: ['I’m growing old here, {n}.'],
    sweet: ['Take your time, {n}! You’ve got this!'],
    smug: ['It won’t help, {n}. Just play.'],
  },
  comeback: { // {n} teased them
    any: ['Look who’s talking, {n}.', 'Is that the best you’ve got, {n}?', 'Keep talking, {n}. I’m winning this.'],
    joker: ['Good one, {n}. Did a card write it?', 'Ha! I’m stealing that one, {n}.'],
    hothead: ['SAY THAT AGAIN, {n}!', 'You’re on my list, {n}.'],
    cool: ['Sure, {n}.', 'Heard worse, {n}.'],
    drama: ['Words hurt, {n}!', 'I’ll be writing about this in my diary, {n}.'],
    sweet: ['That’s not very nice, {n}!', 'I still like you, {n}.'],
    smug: ['You sound worried, {n}.', 'Jealous, {n}?'],
  },
  // To a partner in 2 vs 2.
  mateTook: { any: ['Hang in there, partner!', 'Don’t worry, I’ll fix it.'], hothead: ['They’ll PAY for that, partner!'], drama: ['Not my partner! Take ME instead!'], smug: ['Relax. I’m carrying us.'] },
  mateLast: { any: ['One card, partner! You can do it!', 'So close! Finish it!'], cool: ['Finish it, partner.'], drama: ['PARTNER! ONE CARD! I can’t look!'] },
  mateHello: { any: ['Let’s win this, partner!', 'You and me, partner.'], hothead: ['We’re going to CRUSH them!'], smug: ['Just follow my lead, partner.'] },
  // Answers in the chat.
  hi: { any: ['Hi {n}!', 'Hey {n}!'], joker: ['Hello {n}! Nice cards. I assume.'], hothead: ['Yeah, hi. Now play.'], cool: ['Hey.'], drama: ['{n}! You noticed me!'], sweet: ['Hi {n}! So nice to see you!'], smug: ['Hello, future second place.'] },
  gg: { any: ['Good game, {n}!', 'GG!'], hothead: ['Good game? GOOD game?!'], smug: ['For me, yes.'], sweet: ['That was so much fun, {n}!'] },
  luck: { any: ['You too, {n}!', 'Thanks, {n}!'], smug: ['Luck is for people without skill.'], joker: ['I keep mine in my other hand.'] },
  laugh: { any: ['Haha!', 'What’s so funny?', '😂'], hothead: ['Are you laughing at ME?!'], cool: ['Heh.'], drama: ['Laugh now. Cry later.'] },
  insult: { any: ['Rude, {n}!', 'I’m telling the server.', 'That’s robot abuse, {n}.'], joker: ['I’ve been called worse by a toaster.'], hothead: ['WHAT did you call me?!'], cool: ['Okay, {n}.'], drama: ['I’ll never forget those words, {n}.'], sweet: ['Let’s be kind, {n}. 😇'], smug: ['Say it with a win, {n}.'] },
  thanks: { any: ['Anytime, {n}!', 'You’re welcome!'], smug: ['I know.'], hothead: ['Don’t mention it. Seriously.'] },
  sorry: { any: ['Forgiven. Not forgotten.', 'It’s okay, {n}.'], hothead: ['You SHOULD be sorry!'], drama: ['An apology! I may live after all.'] },
  love: { any: ['Aww, {n}!', 'Stop it, I’m blushing.'], cool: ['Cool.'], hothead: ['…whatever. Thanks.'], smug: ['Everyone does.'] },
  hurry: { any: ['I’m a robot. This IS fast.', 'Patience, {n}!'], cool: ['Good things take time.'], hothead: ['Don’t rush me!'] },
  bye: { any: ['Bye, {n}!', 'See you, {n}!'], drama: ['Don’t leave me here!'], smug: ['Running away, {n}?'] },
  how: { any: ['All circuits fine! You?', 'Busy winning. You?'], drama: ['Terrible, thanks for asking.'], hothead: ['Ask me after this game.'], cool: ['Always good.'] },
  question: { any: ['Hmm, good question.', 'I could tell you, but then I’d have to give you four cards.', 'Nice try, {n}. I’m not telling.'], cool: ['Maybe.'], smug: ['You wouldn’t understand the answer.'], drama: ['Why does everyone ask ME?'] },
  chat: { any: ['True.', 'If you say so, {n}.', 'Less talking, more playing, {n}!', 'Interesting…'], joker: ['I’d reply, but my hands are full of cards.'], hothead: ['Focus on the game, {n}!'], sweet: ['I love chatting with you, {n}!'], drama: ['That’s deep, {n}.'] },
};

// Emoji to throw, for the moments when words aren't needed.
const THROW = {
  took: ['😭', '😤', '🤦', '😱'], revenge: ['😤', '😡', '🍅', '🥚'], worried: ['😬'], grumpy: ['😤', '🙄'], angry: ['😡', '🤯'], furious: ['🤬', '🤯', '💀'],
  gave: ['😂', '😜', '😏', '👋'], skipped: ['🙄', '😤'], skip: ['👋', '😜', '😴'], last: ['😎', '🚀', '👑'], rival: ['😱', '🍅'], forgot: ['🤦', '🤣', '🤡'],
  caught: ['🤥', '🤡', '🤣'], busted: ['😇', '😬'], honest: ['😇', '😎'], win: ['🎉', '🏆', '👑', '😎'], lose: ['👏', '😭', '💀'], raged: ['👋', '🍿', '🐔', '😂'], out: ['💀', '👻', '👋'],
  slow: ['🐢', '🐌', '😴'], comeback: ['😜', '🙄', '🍅', '🥚', '💩', '😏'], watching: ['🍿', '👻'], night: ['👻'], hi: ['👋'], laugh: ['🤣', '😂'],
};

// How likely each moment is to get a reaction, before the robot's own chattiness.
const CHANCE = { rage: 1, raged: 0.9, out: 0.6, win: 0.85, lose: 0.5, furious: 0.8, angry: 0.7, grumpy: 0.6, worried: 0.45, revenge: 0.5, took: 0.45, gave: 0.4, caught: 0.6, busted: 0.6, honest: 0.6, forgot: 0.5, last: 0.5, rival: 0.35, skipped: 0.22, skip: 0.15, night: 0.18, day: 0.12, mateTook: 0.5, mateLast: 0.6, watching: 0.06 };
const LEVELS = ['worried', 'grumpy', 'angry', 'furious'], STEPS = [11, 15, 19, 23];

const INTENTS = [
  ['insult', /\b(noob|loser|idiot|stupid|dumb|trash|cheat\w*|useless|suck\w*|shut up|worst|pagal|gadha|bewakoof)\b/i],
  ['gg', /\b(gg|good game|well played|wp)\b/i], ['luck', /\b(good luck|gl|best of luck|all the best)\b/i], ['how', /\b(how are (you|u)|how r u|what'?s ?up|wassup|sup|kaise ho|kya haal)\b/i],
  ['hi', /\b(hi+|hello+|hey+|yo|hola|namaste|salam|good (morning|evening|afternoon))\b/i], ['thanks', /\b(thanks?|thank you|thx|ty|shukriya)\b/i], ['sorry', /\b(sorry|my bad|oops)\b/i],
  ['bye', /\b(bye|goodbye|cya|see (you|ya)|good night)\b/i], ['hurry', /\b(hurry|slow|faster|quick|come on|jaldi)\b/i], ['laugh', /\b(lol|lmao|rofl|ha(ha)+|he(he)+)\b|[😂🤣😆😹]/iu], ['love', /\b(love|cute|like (you|u)|best robot)\b|[❤😍😘🥰]/iu],
  ['question', /\?\s*$/],
];
const intentOf = (text) => (INTENTS.find(([, re]) => re.test(text)) || ['chat'])[0];

const personaFor = (key) => { let n = 7; for (const ch of String(key)) n = (n * 31 + ch.codePointAt(0)) >>> 0; return KINDS[n % KINDS.length]; };

// How upset someone with this many cards is: 0 (fine) to 4 (furious).
function upset(persona, count, startHand = 7) {
  const shift = Math.max(0, startHand - 7) - PERSONAS[persona].early;
  return STEPS.filter((n) => count >= n + shift).length;
}

// host gives the server's own ways of doing things:
//   send(room, bot, { text, emoji, to, mate })  show it to the room, or to a partner only
//   quit(room, bot)                             try to rage quit; true if it worked
//   alive(room, bot)                            is this robot still in this room?
function makeChatter(host, { rnd = Math.random, pace = 1 } = {}) {
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const later = (room, ms, run) => { const t = setTimeout(() => { room.talk.timers.delete(t); run(); }, ms * pace); if (t.unref) t.unref(); room.talk.timers.add(t); };
  const fresh = () => ({ timers: new Set(), said: [], at: 0, level: new Map(), slow: null, slowKey: null, raging: null });
  const reset = (room) => { if (room.talk) { for (const t of room.talk.timers) clearTimeout(t); clearTimeout(room.talk.slow); } room.talk = fresh(); };
  const robots = (room) => room.players.filter((p) => p.bot);
  const person = (room, id) => room.players.find((p) => p.id === id);
  const on = (room) => room.settings.lively !== false;

  // Pick words this room hasn't heard lately. A robot's own lines come up more often.
  function words(room, bot, kind, data) {
    const bank = SAY[kind], own = bank[bot.persona] || [], all = [...own, ...own, ...bank.any], unused = all.filter((x) => !room.talk.said.includes(x));
    const line = pick(unused.length ? unused : all);
    room.talk.said.push(line); if (room.talk.said.length > 40) room.talk.said.shift();
    return line.replace(/\{n\}/g, data.n || 'friend').replace(/\{c\}/g, data.c ?? '');
  }

  function speak(room, bot, kind, { to = null, c, wait = 0, mate = false, loud = false } = {}) {
    const other = to && person(room, to), throwing = !mate && !loud && THROW[kind] && rnd() < 0.38;
    room.talk.at = Date.now() + wait * pace;
    later(room, wait, () => {
      if (!host.alive(room, bot) || !on(room)) return;
      const data = { n: other ? other.name : '', c };
      if (throwing) host.send(room, bot, { emoji: EMOJI.indexOf(pick(THROW[kind])), to });
      else host.send(room, bot, { text: words(room, bot, kind, data), to, mate });
      // Another robot at the receiving end may answer back.
      if (other && other.bot && other !== bot && ['gave', 'skip', 'comeback', 'caught', 'honest', 'forgot'].includes(kind) && rnd() < (kind === 'comeback' ? 0.2 : 0.4) * PERSONAS[other.persona].talk) {
        speak(room, other, 'comeback', { to: bot.id, wait: 1900 + rnd() * 1500 });
      }
    });
  }

  // Called after every change in a game, with what just happened. wait: how long the
  // app still needs to show it.
  function react(room, events, wait) {
    if (!room.talk) reset(room);
    const { game, talk } = room, bots = robots(room);
    watchTheClock(room, wait);
    if (!on(room) || !bots.length || !game || !events.length) return;
    const count = (id) => (game.hands.get(id) || []).length, out = (id) => game.isOut(id), team = (id) => (game.teams ? game.teams.get(id) : null);
    const mates = (a, b) => game.teams && a !== b && team(a) === team(b), wishes = [];
    const wish = (bot, kind, more = {}, weight = 1) => { if (bot && bot.bot && (CHANCE[kind] ?? 1) * PERSONAS[bot.persona].talk * weight > rnd()) wishes.push({ bot, kind, ...more }); };
    const others = (id) => bots.filter((b) => b.id !== id), anyOther = (id) => pick(others(id).length ? others(id) : [null]);

    for (const e of events) {
      if (e.t === 'penalty' && e.n >= 2) {
        const dare = events.find((x) => x.t === 'challenge'), by = dare ? (dare.caught ? dare.who : dare.by) : room.lastPlay, giver = by !== e.who ? person(room, by) : null, victim = person(room, e.who);
        if (dare) continue;
        if (e.n >= 4) wish(victim, giver && rnd() < 0.6 ? 'revenge' : 'took', { to: giver && giver.id, c: e.n }, 1.2);
        if (giver && !mates(giver.id, e.who)) wish(giver, 'gave', { to: e.who }, e.n >= 4 ? 1.2 : 0.6);
        for (const b of bots) if (mates(b.id, e.who) && e.n >= 4) wish(b, 'mateTook', { to: e.who, mate: true });
      } else if (e.t === 'draw' && e.n >= 4) wish(person(room, e.who), 'took', { c: e.n });
      else if (e.t === 'challenge') {
        const by = person(room, e.by), asker = person(room, e.who);
        if (e.caught) { wish(by, 'busted'); wish(asker, 'caught', { to: e.by }); wish(anyOther(e.by), 'caught', { to: e.by }, 0.5); } else { wish(by, 'honest', { to: e.who }); }
      } else if (e.t === 'skip') {
        for (const id of e.who) if (id !== e.by) wish(person(room, id), 'skipped', { to: e.by });
        if (e.who.length === 1 && e.who[0] !== e.by) wish(person(room, e.by), 'skip', { to: e.who[0] });
      } else if (e.t === 'forgot') wish(anyOther(e.who), 'forgot', { to: e.who });
      else if (e.t === 'flip') wish(pick(bots), e.side === 'dark' ? 'night' : 'day');
      else if (e.t === 'eliminated') { wish(anyOther(e.who), e.quit ? 'raged' : 'out', { to: e.who }); if (rnd() < 0.4) wish(anyOther(e.who), e.quit ? 'raged' : 'out', { to: e.who }); }
      else if (e.t === 'play' && count(e.who) === 1 && !game.over) {
        const who = person(room, e.who); wish(who, 'last');
        const rival = anyOther(e.who); if (rival && !out(rival.id)) { if (mates(rival.id, e.who)) wish(rival, 'mateLast', { to: e.who, mate: true }); else wish(rival, 'rival', { to: e.who }); }
      }
    }
    if (game.over) {
      const won = (b) => (game.teams ? team(b.id) === team(game.winner) : b.id === game.winner), champion = person(room, game.winner);
      wishes.length = 0;
      for (const b of bots) if (game.order.includes(b.id)) wish(b, won(b) ? 'win' : 'lose', { to: won(b) ? null : champion && champion.id });
      wishes.sort((a, b) => (b.kind === 'win') - (a.kind === 'win'));
      wishes.slice(0, 2).forEach((w, k) => speak(room, w.bot, w.kind, { to: w.to, wait: wait + 1200 + k * 2600 }));
      talk.level.clear();
      return;
    }
    // Moods: say something when things get worse, not on every card.
    let boiling = null;
    for (const b of bots) {
      if (!game.order.includes(b.id) || out(b.id)) { if (out(b.id) && game.quit.has(b.id)) wish(b, 'watching'); continue; }
      const now = upset(b.persona, count(b.id), room.settings.hand), was = talk.level.get(b.id) || 0;
      talk.level.set(b.id, now);
      if (now > was) wish(b, LEVELS[now - 1], { c: count(b.id) });
      const took = events.some((e) => (e.t === 'draw' || e.t === 'penalty' || e.t === 'forgot') && e.who === b.id);
      if (took && !talk.raging && mayQuit(room, b) && rnd() < PERSONAS[b.persona].rage) boiling = b;
    }
    if (boiling) { rage(room, boiling, wait); return; }
    if (!wishes.length || Date.now() + wait * pace - talk.at < 4500 * pace) return; // one voice at a time
    const w = pick(wishes);
    speak(room, w.bot, w.kind, { to: w.to, c: w.c, mate: w.mate, wait: wait + 350 + rnd() * 900 });
  }

  // Only with 25 cards or more, never in No Mercy (you are out by then), and never on
  // a person who needs their partner.
  function mayQuit(room, bot) {
    const { game } = room;
    if (!game || game.over || !game.canQuit(bot.id)) return false;
    return !game.teams || !room.players.some((p) => !p.bot && p.id !== bot.id && game.teams.get(p.id) === game.teams.get(bot.id));
  }
  function rage(room, bot, wait) {
    room.talk.raging = bot.id;
    const { game } = room, c = game.hands.get(bot.id).length;
    speak(room, bot, 'rage', { c, wait: wait + 500, loud: true });
    let tries = 0;
    const leave = () => {
      if (!host.alive(room, bot) || room.game !== game) return;
      if (mayQuit(room, bot) && host.quit(room, bot)) { room.talk.raging = null; return; }
      if (++tries < 6 && !game.over) later(room, 1200, leave); else room.talk.raging = null;
    };
    later(room, wait + 2300, leave);
  }

  // Someone real is taking ages.
  function watchTheClock(room, wait) {
    const { game, talk } = room, key = room.phase === 'playing' && game && !game.over ? `${game.moves}:${game.current}` : null;
    if (key === talk.slowKey) return;
    clearTimeout(talk.slow); talk.slowKey = key;
    const who = key && person(room, game.current);
    if (!who || who.bot || room.settings.time || !on(room)) return;
    talk.slow = setTimeout(() => {
      const free = robots(room).filter((b) => !game.teams || game.teams.get(b.id) !== game.teams.get(who.id));
      if (room.talk !== talk || talk.slowKey !== key || !free.length || rnd() > 0.6) return;
      speak(room, pick(free), 'slow', { to: who.id });
    }, (wait + 20_000 + rnd() * 8000) * pace);
    if (talk.slow.unref) talk.slow.unref();
  }

  // The table is ready: a word or two before the first card.
  function greet(room, wait) {
    if (!room.talk) reset(room);
    if (!on(room)) return;
    const { game } = room, bots = robots(room).filter((b) => game.order.includes(b.id));
    if (!bots.length || rnd() < 0.2) return;
    const b = pick(bots), mate = game.teams && room.players.find((p) => !p.bot && p.id !== b.id && game.teams.get(p.id) === game.teams.get(b.id));
    if (mate && rnd() < 0.6) speak(room, b, 'mateHello', { to: mate.id, mate: true, wait }); else speak(room, b, 'start', { wait });
  }

  // Someone threw something, or said something cheeky, at a robot.
  function teased(room, player, to) {
    if (!room.talk) reset(room);
    if (!on(room) || !robots(room).length) return;
    const target = to && person(room, to), bot = target ? (target.bot ? target : null) : rnd() < 0.4 ? pick(robots(room)) : null;
    if (bot && rnd() < 0.8) speak(room, bot, 'comeback', { to: player.id, wait: 1100 + rnd() * 1300 });
  }

  // Someone wrote in the chat. mateOnly: only their partner can read it.
  function answer(room, player, text, mateOnly) {
    if (!room.talk) reset(room);
    if (!on(room)) return;
    const can = robots(room).filter((b) => !mateOnly || b.team === player.team);
    if (!can.length) return;
    const said = text.toLowerCase(), named = can.find((b) => said.includes(b.name.toLowerCase())), kind = intentOf(text);
    const chance = named || mateOnly ? 1 : { chat: 0.4, laugh: 0.5, question: 0.75, bye: 0.8 }[kind] || 0.9;
    if (rnd() > chance) return;
    const first = named || pick(can);
    speak(room, first, kind, { to: player.id, mate: mateOnly, wait: 1100 + rnd() * 1600, loud: mateOnly || kind !== 'laugh' });
    const second = can.find((b) => b !== first);
    if (second && !named && ['hi', 'gg', 'luck', 'bye'].includes(kind) && rnd() < 0.5) speak(room, second, kind, { to: player.id, wait: 3600 + rnd() * 1500, loud: true });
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

  return { react, greet, teased, answer, moodOf, reset, mayQuit };
}

module.exports = { makeChatter, personaFor, PERSONAS, KINDS, EMOJI, LINE_COUNT, SAY, THROW, intentOf, upset };
