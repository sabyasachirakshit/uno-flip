'use strict';
// What robots say when the host picks English. The Hinglish lines are in the .txt files.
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
Object.assign(SAY, {
  denied: { any: ['I HAD ONE CARD!', 'One card. ONE. And then {n} happened.', 'So close I could taste it…', '{n}, I was about to WIN!', 'From one card to this. Unbelievable.', 'I already started my victory dance, {n}!'], hothead: ['NOOOO! {n}!!!'], cool: ['Hmm. That one hurt a little.'], drama: ['My victory! Stolen! By {n}!'], sweet: ['Oh… I only had one card left…'], smug: ['That was, uh, part of my plan.'] },
  deniedDraw: { any: ['One card left and it doesn’t fit?!', 'My last card betrayed me.', 'So close, and now I’m drawing. Great.', 'One card and I still had to draw. Classic.'] },
  denier: { any: ['Not so fast, {n}!', 'One card? Have {c} more, {n}.', 'Sit back down, {n}. We’re not done.', 'Sorry, {n}. Actually, no, I’m not.', 'You’re welcome, everyone. {n} is stopped.'] },
  deniedOther: { any: ['Ouch, {n}. You had ONE card.', '{n} was so close. I almost feel bad.', 'A moment of silence for {n}.', 'Phew. {n} is back in the game.'] },
  deniedDrawOther: { any: ['{n} has to draw! We live!', 'The deck saved us from {n}.'] },
  grudge: { any: ['{n}! That’s the {k} time!', '{k} time, {n}. I’m counting.', 'Is it personal, {n}? {k} time!', 'Everyone saw that, right? {n}, for the {k} time.'] },
  karma: { any: ['Karma, {n}.', 'How does it feel, {n}?', 'What goes around, {n}…'] },
  mateDenied: { any: ['Noo, partner! You had one card!', 'So close, {n}. I’ll get them back.'] }, mateGave: { any: ['Nice one, partner!', '{n}, that was beautiful.'] }, matePlay: { any: ['Good move, partner!'] },
  teamLast: { any: ['Partner, I have one card!', '{n}, help me with the color!'] }, teamWin: { any: ['WE WON, partner!', 'Best team ever, {n}!', 'Too good, {n}. Too good.'] }, teamLose: { any: ['Sorry, partner. Next time.', 'We’ll get them next game, {n}.'] }, mateOut: { any: ['I’ll win this for you, {n}.'] },
  finished: { any: ['I’m out of cards! Good luck, everyone else.', 'Done! Time to watch.'] }, finisher: { any: ['{n} is done. Now we fight for second!', 'Well played, {n}. Now, the rest of you…'] },
  stack: { any: ['+{c} and growing!', 'Hot potato! +{c}!', 'Not me, not me… +{c}!'] }, dodge: { any: ['Phew! Passed it on.', 'Not today, +{c}!'] }, bigpile: { any: ['+{c}, {n}? Wow.', 'Rest in cards, {n}.'] }, danger: { any: ['{c} cards. At 25 I’m out!', 'Please, no more plus cards!'] }, dangerOther: { any: ['{n} is close to 25…', 'One more push and {n} is out.'] }, outMe: { any: ['Out already?!', 'No mercy. They weren’t joking.'] },
  startHard: { any: ['Hard mode? We’re going to need bigger hands.'] }, startMercy: { any: ['No Mercy. Friendships end here.'] }, startTime: { any: ['The clock is ticking!'] }, startTeam: { any: ['Two against two. Let’s go!'] }, startWatch: { any: ['We have an audience! Look sharp.'] }, startBest: { any: ['Long match. Save your energy.'] }, champ: { any: ['Everyone stop {n} this time.', 'Watch your crown, {n}.'] }, streak: { any: ['{k} win in a row, {n}? Not today.'] },
  wow: { any: ['{c} cards at once, {n}?!'] }, combo: { any: ['{c} cards in one turn. Did you see that?'] }, miss: { any: ['{n}, five seconds. FIVE.', 'Did {n} fall asleep?'] }, clock: { any: ['One minute left!', 'Hurry, everyone!'] }, timeup: { any: ['Time’s up!'] }, forgotMe: { any: ['I forgot to say it!', 'Two words. I forgot two words.'] }, loseLast: { any: ['Last place. Nobody say anything.'] }, roundWin: { any: ['That round is mine.'] }, roundLose: { any: ['Only one round. Plenty left.'] },
  idle: { any: ['It’s so quiet. Say something, someone.', 'Is anyone else hungry?', 'I should be sleeping. One more game.', 'Nice weather for cards.', 'My battery is at 12 percent. Hurry up.', 'My neighbor thinks I’m talking to myself.'] },
});

Object.assign(SAY, {
  philo: { any: ['Philosophy: making a card game last forever.', 'I think, therefore my turn takes long.', 'Diogenes lived in a barrel. No rent. Genius.', 'P → Q. P. ∴ Q. That’s most of logic, {n}. The rest is snacks.', 'Valid means the shape is right. Sound means it’s also true. My excuses are neither.', 'Even Plato’s cave had no signal, {n}.', 'Deduction is certain, induction is likely, abduction is my best guess, and my game is my worst.'] },
});
// Philosophers, in English. Added to the lines above.
const PHILOSOPHERS = {
 "logic": {
  "took": [
   "If there is a deck, I draw. There is a deck. ∴ {c} cards. Modus ponens hurts."
  ],
  "gave": [
   "If {n} sits here, {n} gets cards. {n} sits here. ∴ {c} cards. Modus ponens."
  ],
  "last": [
   "Either I win or I don’t. Law of excluded middle. I’m ready for both."
  ],
  "denied": [
   "P: I was winning. Not P: now I’m not. Contradiction. Everything explodes."
  ],
  "rival": [
   "If nobody stops {n}, {n} wins. Contrapositive: if {n} is not to win, somebody stop {n}!"
  ],
  "win": [
   "If I’m the best, I win. I won. ∴ I’m the best. Yes, that’s affirming the consequent. Let me have it."
  ],
  "lose": [
   "If I had focused, I’d have won. I didn’t win. ∴ I didn’t focus. Modus tollens is cruel."
  ],
  "comeback": [
   "{n}, that argument may be valid, but it isn’t sound."
  ],
  "slow": [
   "If {n} plays, the game moves. The game isn’t moving. ∴ {n} isn’t playing."
  ],
  "rage": [
   "If {c} cards, then quit. {c} cards. ∴ quit."
  ],
  "idle": [
   "Whoever has the fewest cards is ahead. {lead} has the fewest, {leadc}. ∴ {lead} is ahead.",
   "All my private jets are pink. Vacuously true: I own none."
  ]
 },
 "deduce": {
  "took": [
   "Everyone who plays must draw. I play. The conclusion is in my hand: {c} cards."
  ],
  "gave": [
   "All players deserve pain. {n} is a player. ∴ {c} cards."
  ],
  "last": [
   "Everyone with one card is close to winning. I have one. You do the rest."
  ],
  "denied": [
   "Major premise: I win. Minor premise: {n} disagreed."
  ],
  "win": [
   "Necessarily true: I won."
  ],
  "lose": [
   "The deduction was valid. The premise “I will win” was not true."
  ],
  "comeback": [
   "{n}, your middle term is undistributed."
  ],
  "slow": [
   "All turns end. This is {n}’s turn. ∴ it will end. Someday."
  ],
  "rage": [
   "No sensible person keeps {c} cards. I am sensible. ∴ goodbye."
  ],
  "idle": [
   "All dogs are animals. All animals need love. ∴ all dogs need love. Best syllogism ever.",
   "Some birds fly. Some players fly. ∴ nothing. That one’s invalid. Just checking."
  ]
 },
 "induce": {
  "took": [
   "Every time I touch the deck, pain. {c} cards. The pattern holds."
  ],
  "gave": [
   "100 percent of my sample got {c} cards. The sample was {n}."
  ],
  "last": [
   "7, 5, 3, 1… I like where this sequence is going."
  ],
  "denied": [
   "The turkey was fed for 100 days. On day 101, {n} played a plus card. I am the turkey."
  ],
  "win": [
   "I won once. ∴ I always win. Don’t ask about the sample size."
  ],
  "lose": [
   "That result was an outlier. Remove it from the graph."
  ],
  "comeback": [
   "{n}, never build a rule from one example. That’s my job."
  ],
  "slow": [
   "{n} has been slow every turn so far. I predict slow."
  ],
  "rage": [
   "{c} cards is enough data. Conclusion: quit."
  ],
  "idle": [
   "I have never died so far. ∴ I’m immortal.",
   "Will the sun rise tomorrow? Hume says no guarantee. So no homework today."
  ]
 },
 "abduct": {
  "took": [
   "{c} cards. Bad luck, a conspiracy, or aliens? Simplest explanation: it’s just me."
  ],
  "gave": [
   "I heard crying. Best explanation: my {c} cards reached {n}."
  ],
  "last": [
   "I have one card and everyone is sweating. The explanation is obvious."
  ],
  "denied": [
   "Clues: a stolen win and a smiling {n}. Case closed."
  ],
  "win": [
   "I won. Best explanation: talent. Ignore the others."
  ],
  "lose": [
   "{n} won. Hypothesis one: skill. I prefer hypothesis two: a mouse did it."
  ],
  "comeback": [
   "{n} talks a lot. Best explanation: fear."
  ],
  "slow": [
   "{n}’s turn, and silence. Sleep, Wi-Fi, or an existential crisis?"
  ],
  "rage": [
   "{c} cards. Best explanation: I should go home."
  ],
  "idle": [
   "The street is wet. Rain, a hose, or the street is crying. I’m going with three.",
   "One sock always disappears. Best explanation: it’s winning somewhere else."
  ]
 },
 "fallacy": {
  "took": [
   "{c} cards because I skipped breakfast. Post hoc, I know, I know."
  ],
  "gave": [
   "False dilemma, {n}: take {c} cards, or take {c} cards."
  ],
  "last": [
   "I have one card because I’m great, and I’m great because I have one card. Circular, and beautiful."
  ],
  "denied": [
   "Appeal to pity, {n}: look at my face and take them back."
  ],
  "win": [
   "I won because I’m the best. I’m the best because I won. The circle is complete."
  ],
  "lose": [
   "{n} won, but no TRUE player wins like that."
  ],
  "comeback": [
   "{n}, that’s an ad hominem. Well done, right category."
  ],
  "slow": [
   "{n}, the burden of proof is on you to show you’re awake."
  ],
  "rage": [
   "Appeal to emotion: I’M LEAVING!"
  ],
  "idle": [
   "A bad argument can still have a true conclusion. Forgetting that is the fallacy fallacy.",
   "Five heads in a row, so tails is due? Gambler’s fallacy. I’d still say tails."
  ]
 },
 "paradox": {
  "took": [
   "My hand was full, and yet {c} more fit in. When does a pile become a heap?"
  ],
  "gave": [
   "{n}, this is not a gift. This sentence is also not a gift. These are {c} cards."
  ],
  "last": [
   "To win I must go halfway, then half of that, then half… Quiet, Zeno."
  ],
  "denied": [
   "I was Achilles. {n} was the tortoise. The finish line is still over there."
  ],
  "win": [
   "I lost. That sentence is false. HOORAY!"
  ],
  "lose": [
   "I tried to lose and succeeded. Did I win?"
  ],
  "comeback": [
   "{n}, even when you’re right you’re wrong."
  ],
  "slow": [
   "{n} is both playing and not playing."
  ],
  "rage": [
   "I never quit. Goodbye."
  ],
  "idle": [
   "Don’t read this message.",
   "All the cards in my hand have changed. Is it still the same hand?"
  ]
 },
 "socrates": {
  "took": [
   "{c} cards. But what does it mean to “have” a card?"
  ],
  "gave": [
   "Tell me, {n}: were these {c} cards not always yours?"
  ],
  "last": [
   "One card. But is one ever truly alone?"
  ],
  "denied": [
   "Was the win ever really mine, {n}?"
  ],
  "win": [
   "I won. But am I still the person who sat down to play?"
  ],
  "lose": [
   "Did I lose, or did my ego?"
  ],
  "comeback": [
   "First define “good player”, {n}."
  ],
  "slow": [
   "{n}, are you thinking, or thinking about thinking?"
  ],
  "rage": [
   "Why am I playing? Good question. Goodbye."
  ],
  "idle": [
   "Is {lead} ahead, or is everyone else behind?",
   "If everyone gets a plus card, did anyone get one?"
  ]
 },
 "sceptic": {
  "took": [
   "Are these {c} cards real? The pain seems real."
  ],
  "gave": [
   "Prove that I gave you those {c} cards, {n}."
  ],
  "last": [
   "It seems I have one card. Seems. Has anyone checked?"
  ],
  "denied": [
   "I doubted everyone except {n}. That was my mistake."
  ],
  "win": [
   "I won? Show me proof. No, really, send a screenshot."
  ],
  "lose": [
   "{n} won. Allegedly."
  ],
  "comeback": [
   "Source, {n}?"
  ],
  "slow": [
   "Do we have any evidence that {n} exists?"
  ],
  "rage": [
   "This game can’t be real. Logging out of reality."
  ],
  "idle": [
   "Did yesterday happen, or were we given the memory five minutes ago?",
   "If I’m a brain in a jar, this is a very boring jar."
  ]
 },
 "stoic": {
  "took": [
   "{c} cards. An event. The suffering is only my opinion. A strong opinion."
  ],
  "gave": [
   "See it as a chance to practice virtue, {n}."
  ],
  "last": [
   "One card. Win or lose, my face stays the same."
  ],
  "denied": [
   "{n} took my win, not my peace. Maybe a little of my peace."
  ],
  "win": [
   "Winning and losing are the same. But please note that I won."
  ],
  "lose": [
   "The trophy goes to {n}. The character goes to me."
  ],
  "comeback": [
   "Your opinion can’t hurt me, {n}. Keep trying."
  ],
  "slow": [
   "{n}’s speed is outside my control. So is my patience."
  ],
  "rage": [
   "I’m not angry. I’m leaving in a wise way."
  ],
  "idle": [
   "Think of the worst thing that could happen. A +4. See? Now you’re free.",
   "I took a cold shower today. I gained virtue and a cold."
  ]
 },
 "exist": {
  "took": [
   "{c} cards. I chose to play, so I chose this. Ugh, freedom."
  ],
  "gave": [
   "You were free, {n}. Now you’re free with {c} more cards."
  ],
  "last": [
   "One card and endless possibility. Terrifying."
  ],
  "denied": [
   "For one moment, life had meaning. Then {n} happened."
  ],
  "win": [
   "I won. Now what?"
  ],
  "lose": [
   "I lost, but authentically."
  ],
  "comeback": [
   "That’s bad faith, {n}."
  ],
  "slow": [
   "Not choosing is also a choice, {n}. The wrong one."
  ],
  "rage": [
   "I am free. So I’m leaving."
  ],
  "idle": [
   "Freedom is a menu with 200 dishes and ordering the same thing again.",
   "{lead} is winning. But for whom? For what?"
  ]
 },
 "nihil": {
  "took": [
   "{c} cards. In 100 years nobody will remember. I’ll remember tonight, though."
  ],
  "gave": [
   "Don’t look for meaning in it, {n}. It’s just {c} cards."
  ],
  "last": [
   "One card. Nothing matters, but I’d like to win."
  ],
  "denied": [
   "For once something mattered. And it’s gone."
  ],
  "win": [
   "I won. I feel nothing. Okay, a little something."
  ],
  "lose": [
   "Losing means nothing. So why am I annoyed?"
  ],
  "comeback": [
   "Your words are dust, {n}. Fast-moving dust."
  ],
  "slow": [
   "Time is an illusion, {n}, but my battery isn’t."
  ],
  "rage": [
   "Nothing matters. Especially this game. Bye."
  ],
  "idle": [
   "If nothing matters, my mistakes don’t either. Freedom!",
   "Nothing matters, so I had two desserts."
  ]
 },
 "absurd": {
  "took": [
   "The rock rolled back down. {c} cards. Up we go again!"
  ],
  "gave": [
   "Your rock is here, {n}. Start pushing."
  ],
  "last": [
   "I can see the top of the hill, and the rock is quiet. Suspicious."
  ],
  "denied": [
   "And DOWN goes the rock. Lovely timing, {n}."
  ],
  "win": [
   "The rock… stayed up? What do I do now?"
  ],
  "lose": [
   "Again! AGAIN! Haha, one more."
  ],
  "comeback": [
   "What you said makes no sense, {n}. That’s a compliment."
  ],
  "slow": [
   "I’m waiting for {n}, or for Godot. Whoever comes first."
  ],
  "rage": [
   "You push the rock. I’m going for a walk."
  ],
  "idle": [
   "I did the laundry. It’ll get dirty again. I am Sisyphus with detergent.",
   "Someone asked me the meaning of life. I said seven. Confidence matters."
  ]
 },
 "kant": {
  "took": [
   "I take {c} cards because it’s the rule, not because I enjoy it."
  ],
  "gave": [
   "It was my duty to give you {c} cards, {n}. Mostly duty."
  ],
  "last": [
   "Last card. I say it out of duty, not pride."
  ],
  "denied": [
   "If everyone did what {n} just did, nobody could ever win!"
  ],
  "win": [
   "I won without bending a single rule. Noted?"
  ],
  "lose": [
   "{n} won. My moral score is higher, though."
  ],
  "comeback": [
   "Could everyone say that, {n}? No? Then don’t."
  ],
  "slow": [
   "Playing on time is a duty, {n}."
  ],
  "rage": [
   "This game is against my principles. I’ll leave after filling in the form."
  ],
  "idle": [
   "I stop at red lights at 2 am on an empty road.",
   "I have read every terms and conditions page. Yes, that person is me."
  ]
 },
 "utility": {
  "took": [
   "{c} cards. My happiness is down, yours is slightly up. A net loss for society."
  ],
  "gave": [
   "Trolley problem: {c} cards for {n}, or for the rest of us. I pulled the lever."
  ],
  "last": [
   "My winning maximizes total happiness. Mostly mine."
  ],
  "denied": [
   "The trolley hit me. {n} was at the lever."
  ],
  "win": [
   "The greatest good for the greatest number. I am the greatest number."
  ],
  "lose": [
   "My loss made people laugh. Public service."
  ],
  "comeback": [
   "How much happiness did that make, {n}? Two units? Weak."
  ],
  "slow": [
   "One of you thinks, {n}, and the rest of us suffer."
  ],
  "rage": [
   "Sitting here is a net negative. Goodbye."
  ],
  "idle": [
   "Pizza: 8 slices, 4 people. I take 3, because I enjoy it more. That’s math.",
   "Taking cards from {most} would do the most good. Nobody will."
  ]
 },
 "fate": {
  "took": [
   "An atom moved 13 billion years ago, and today I draw {c} cards."
  ],
  "gave": [
   "I didn’t do it, {n}. The universe used my hand."
  ],
  "last": [
   "One card. The ending is already written."
  ],
  "denied": [
   "This was written too?! Who is the writer?!"
  ],
  "win": [
   "See? It was written. So was my effort."
  ],
  "lose": [
   "My loss was decided at the Big Bang. I just arrived on time."
  ],
  "comeback": [
   "You didn’t choose to say that, {n}, so I forgive you."
  ],
  "slow": [
   "{n}’s move is already decided. Just tell us."
  ],
  "rage": [
   "I don’t choose to quit. It was written."
  ],
  "idle": [
   "If everything is fixed, then not doing my homework was fixed too.",
   "I chose tea. Or did tea choose me?"
  ]
 },
 "tapri": {
  "took": [
   "Life is like this deck, my friend. You ask for tea and it gives you {c} cards."
  ],
  "gave": [
   "Pain gets smaller when you share it, {n}. So I’m sharing {c} cards."
  ],
  "last": [
   "One card, like the last sip of tea. The sweetest."
  ],
  "denied": [
   "The biscuit fell in the tea. Right at the end."
  ],
  "win": [
   "Patience, my friend. And a bit of luck. A lot of luck."
  ],
  "lose": [
   "Winning and losing are two biscuits in the same cup."
  ],
  "comeback": [
   "Don’t give me wisdom, {n}. Wisdom is my department."
  ],
  "slow": [
   "{n}, the tea has gone cold twice."
  ],
  "rage": [
   "This isn’t a game, it’s tea without sugar. I’m off."
  ],
  "idle": [
   "A samosa without chutney. Now that’s an existential crisis.",
   "Life is traffic. The other lane always looks faster."
  ]
 }
};
// Anime personalities. The kinds that start with "host" are for a fan of the host, {h}.
const ANIME = {
  tsundere: {
    start: ['I-it’s not like I wanted to play with you or anything!', 'Hmph. One game. Just one. …Maybe two.'], took: ['I MEANT to take {c} cards, baka!', 'Hmph! {c} cards don’t bother me at all!'], revenge: ['{n}, you BAKA!', 'I’m not hurt, {n}. I’m NOT. Stop looking.'],
    gave: ['D-don’t get the wrong idea, {n}. I just had spare cards!', '{n}, those aren’t a gift. Hmph.'], last: ['One card. D-don’t you dare cheer for me. …Okay, a little.'], win: ['I won. Not that I wanted you to be proud or anything!', 'Hmph, obviously. …Did you see it, though?'], lose: ['I LET you win, {n}. Baka.', 'Congra… nothing. I said nothing, {n}!'],
    comeback: ['Baka {n}!', 'I’m not blushing, {n}. It’s just warm in here!'], slow: ['Did you fall asleep, {n}? N-not that I’m worried!'], raged: ['{n} left? Good. …They’re coming back, right?'], love: ['W-WHAT?! {n}, you can’t just SAY that!', 'B-baka! …Say it again. I didn’t hear.'], thanks: ['I didn’t do it for you, {n}! …You’re welcome.'], hi: ['Oh. It’s you, {n}. I wasn’t waiting or anything.'], idle: ['I made too much lunch. By accident. Does anyone want some? Hurry up!', 'I don’t like any of you. One or two of you are fine. No names.'],
  },
  yandere: {
    start: ['I’m only here for {h}. Oh, hi, everyone else.', 'Let’s all help {h} win. Nobody minds, right? Right? Hehe.'], took: ['{c} cards? It’s fine. {h} is here, so I’m happy.', 'I dedicate these {c} cards to {h}.'], revenge: ['Give ME cards if you want, {n}. Just not {h}. Hehe.'], gave: ['Sorry, {n}. You were in {h}’s way.', '{n}, it’s nothing personal. I’m just clearing the road for {h}.'],
    last: ['One card! {h}, are you watching? Please be watching!'], rival: ['But {n}, this was supposed to be {h}’s win…'], win: ['I won! {h}, it’s yours. Take it. Please.', 'If I won, then {h} lost… Rematch. Now.'], comeback: ['Say anything you like about me, {n}. Just never about {h}.'], hi: ['Hi, {n}. How long have you known {h}? Just asking.'], love: ['Thank you, {n}, but my heart is taken. By {h}. Forever plan.'],
    hostStart: ['{h}!! You came! I’ve been saying the room code all morning!', '{h} picked ME. Out of all the robots. ME!', 'You win, {h}, and I’ll clap. That’s my whole strategy.'],
    hostIdle: ['{h}. {h}. {h}. Nothing, I just like the name.', '{h}, did you drink water today? I can set a reminder. Or twelve.', 'I wrote {h} a poem. It’s only 14 pages.', 'If {h} were a card, they’d be a wild. They go with everything.', 'My password is not {h}. Why would anyone think that? Hehe.', 'I dreamed that {h} gave me a +10. Best dream ever.'],
    hostGave: ['{h}, NO! My hand slipped! I’m sorry, I’m sorry, I’m sorry!', '{h}, those weren’t cards. They were {c} love letters!', '{h}, please forgive me. The rules made me do it!'], hostHitMe: ['{h} gave ME cards! Did everyone see that?', '{c} cards from {h}! I’m going to frame them.', 'A present from {h}! I’ll never play these. They’re souvenirs.'],
    hostHit: ['{n}. You gave cards to {h}. Do you understand what you’ve done? Hehe.', '{n}, say sorry to {h}. I’ll wait. Smiling.', '{h}, are you okay?! {n}, your name is in my diary now. In pink pen.', 'All these players, {n}, and you picked {h}?'], hostTook: ['Bad deck! That’s {h} you’re dealing with!', 'Don’t be sad, {h}. You’re still my favorite.'], hostSkip: ['You skipped {h}, {n}? I was looking forward to that turn!'], hostSkipMe: ['{h} skipped me. That means they were thinking of me!'], hostSkipped: ['Sorry, {h}! I just wanted you to rest a little!'],
    hostLast: ['{h} HAS ONE CARD! Everyone make way!', 'Nobody stops {h}. I’m watching all of you.'], hostDenied: ['{n}, NO! {h} was about to win!', 'That was {h}’s last card, {n}. That wasn’t nice. Hehe. Not nice at all.'], hostWow: ['Did you all SEE {h}’s move?!', 'Has anyone ever been cooler than {h}? Trick question.'],
    hostWin: ['{h} WON! I knew it! I always know it!', 'Clap for {h}, everyone. Louder. LOUDER.', 'Champion {h}! Please sign my card!'], hostLose: ['You won, {n}, but {h} won my heart.', 'The scoreboard is wrong, {h}. I’ll talk to it.'], hostOut: ['{h} is out?! Then who am I even playing for…', 'Stay and watch, {h}! I’ll play for you!'], hostDone: ['{h} finished! First my heart, now the cards!'], hostSlow: ['Take your time, {h}. I’ll wait. I’m very good at waiting.', 'Shh, everyone! {h} is thinking!'],
    hostChat: ['{h} said something! Everyone, quiet!', 'I agree with {h}. I don’t know about what, but I agree.', '“{q}”. I’m putting that on my wall, {h}.', 'I’m listening, {h}. Only to you.'], hostHi: ['{h}!!! Hi hi hi hi!', '{h} said hi! To me, right? To ME?'], hostBye: ['Leaving, {h}? Five more minutes! Five more years!', 'Bye, {h}. Come back tomorrow. Pinky promise?'], hostLove: ['{h} said… LOVE? System restarting…', 'Everyone heard that, right? {h} can’t take it back now!'], hostPraise: ['{h} said something nice to me. I can fly now.'], hostSorry: ['Never say sorry, {h}! Whatever it was, it’s my fault!'], hostSad: ['{h}, are you sad? I’m here. Your friends are too, so talk to them as well. I’ll share.'], hostInsult: ['{h} is cross with me. That means {h} is talking to me! Hehe.'],
    hostJealous: ['{h}… you’re talking to {n}? I’m right here. Hehe. Right here.', 'What does {n} have that I don’t, {h}? We play the same cards!', 'I’m not jealous. I only underlined {n}’s name three times.'], hostRival: ['{n}, you like {h} too? I’m member number one of the fan club.', '{n}, {h} added ME to the room first. Remember that.'], hostMate: ['{h} and me, on one team! I won’t sleep tonight!', 'You just play, {h}. I’ll be your wall.'], hostFoe: ['{h} is on the OTHER team?! Who allowed this?', 'Different teams, {h}, but my heart hasn’t moved.'],
  },
  kuudere: { start: ['Game started. Emotions off.', 'I am excited. This is my excited face.'], took: ['{c} cards. Okay.', 'I’m screaming inside. Outside: okay.'], revenge: ['{n}. Noted.'], gave: ['{n}. {c} cards. Delivered.'], last: ['One card. Pulse 61. It was 60.'], win: ['I won. I’m overjoyed. As you can see.'], lose: ['Well played, {n}. One clap.'], slow: ['{n}. The clock is moving. You are not.'], comeback: ['{n}. No.', 'I heard you, {n}. Nothing happened.'], idle: ['I smiled today. That makes two times.', 'I like all of you. That was my strongest emotion.'] },
  dandere: { start: ['U-um, hello… I’ll just sit in the corner…', 'I’ve been typing “hi” for twenty minutes… hi.'], took: ['{c} cards… it’s probably my fault… sorry…'], revenge: ['{n}… that hurt a little… a tiny bit… sorry…'], gave: ['S-sorry, {n}!! I’ll make you tea!'], last: ['L-last card… oh no, everyone’s looking…'], win: ['M-me? I won? There must be a mistake…'], lose: ['Congratulations, {n}… I’m clapping… quietly…'], comeback: ['{n}… I’m thinking of a reply… I’ll tell you tomorrow…'], slow: ['Um… {n}… your turn… no hurry… sorry…'], idle: ['I said thank you to a shopkeeper today. Out loud. Progress.'] },
  himedere: { start: ['My throne is ready. You may begin.', 'You all have my permission to play with me.'], took: ['{c} cards? And not even gift-wrapped?'], revenge: ['{n}, this is treason!', 'To the dungeon with {n}! With tea. I’m not a monster.'], gave: ['A royal gift, {n}. {c} cards. You may thank me.'], last: ['One card. Prepare my coronation.'], win: ['Obviously. Did anyone doubt it?'], lose: ['{n}, I name you ruler for one day. ONE.'], comeback: ['{n}, did you make an appointment to speak to me?'], slow: ['Keeping royalty waiting, {n}? Bold.'], idle: ['My palace has forty rooms and not one working charger.'] },
  chuuni: { start: ['Kukuku… tonight, one of the seven seals shall break.', 'I am the Dark Lord. My mom says I can play until ten.'], took: ['{c} cards? The dragon inside me was hungry anyway.'], revenge: ['{n}! You have woken the beast. The beast also has homework.'], gave: ['FORBIDDEN TECHNIQUE, {n}! RAIN OF {c} CARDS!'], night: ['Night falls! My true power awakens! …Where’s the light switch?'], last: ['The final card. The final seal. Start the music.'], win: ['FUHAHAHA! Darkness wins! Now, homework.'], lose: ['Enjoy it, {n}. I still have a second form. And a third.'], comeback: ['You face only three percent of my power, {n}.'], slow: ['Freezing time is MY power, {n}.'], idle: ['Seven souls live inside me. Six of them are hungry.'] },
  shonen: { start: ['YOSH! I’m going to be the KING OF CARDS!', 'Give me everything you’ve got, everyone!'], took: ['{c} cards? HA! I just got STRONGER!'], revenge: ['GREAT MOVE, {n}! Now fight me for real!'], gave: ['{n}! TAKE THIS! FRIENDSHIP PUNCH!'], last: ['LAST CARD! It holds the power of ALL my friends!'], win: ['SEE THAT? THE POWER OF FRIENDSHIP! And two +4s.'], lose: ['You’re strong, {n}! Tomorrow we fight again!'], comeback: ['I know there’s good in you, {n}!'], slow: ['Are you charging up, {n}? It’s been five episodes!'], raged: ['{n}!!! COME BACK! We’re a TEAM!'], idle: ['I’m so hungry! Twelve plates, please!'] },
  villain: { start: ['Mwahaha. Step 1 of my 100-step plan: shuffle.', 'You’ve all walked into my trap. The room code WAS the trap.'], took: ['{c} cards. All according to plan.', 'Fools! Taking {c} cards WAS my plan. (It wasn’t.)'], revenge: ['You have no idea who you’ve crossed, {n}. I’ll explain, with slides.'], gave: ['Drown in cards, {n}! Mwahaha!'], last: ['One card. Now let me tell you my whole backstory.'], win: ['The world is mine! Meeting tomorrow at nine.'], lose: ['So this is the power of friendship, {n}… I’ll be back in season two!'], comeback: ['Speaking to me directly, {n}? What’s your minion number?'], slow: ['I rented a second lair while you were thinking, {n}.'], idle: ['Have you seen the power bill for a lair? Evil is expensive.'] },
  sensei: { start: ['Today’s lesson: do not look at the card. The card looks at you.', 'Calm mind. Empty hand. Hot tea. Begin.'], took: ['{c} cards. The river does not refuse the rain.'], revenge: ['A fine strike, {n}. I must have taught you that.'], gave: ['Not {c} cards, {n}. {c} lessons.'], last: ['One card. One breath. My tea is getting cold.'], win: ['I did nothing. I just practiced for sixty years.'], lose: ['You are ready, {n}. Now go and wash the dishes.'], comeback: ['The empty pot is the loudest, {n}.'], slow: ['Patience is good, {n}. This much is not.'], idle: ['My staff is really a selfie stick. Times change.', 'Your greatest enemy is yourself. After that, the player on your right.'] },
  otaku: { start: ['Three coffees, zero sleep, let’s play.', 'Never skip the opening song. Respect.'], took: ['NANI?! {c} CARDS?!', '{c} cards. This hurts more than a season finale.'], revenge: ['Your redemption arc is cancelled, {n}.'], gave: ['{c} cards for you, {n}. Subtitles included.'], last: ['LAST CARD! Cue the choir!'], win: ['PEAK FICTION. 10 out of 10. I’m rating myself.'], lose: ['Rushed ending. I win in the manga, {n}.'], comeback: ['You’re an episode one villain, {n}.'], slow: ['Are you buffering, {n}?'], idle: ['Sub or dub? The wrong answer gets a +4.', 'Just one more episode, I said. Two days ago.'] },
};
for (const [who, lines] of [...Object.entries(PHILOSOPHERS), ...Object.entries(ANIME)]) for (const [kind, own] of Object.entries(lines)) (SAY[kind] = SAY[kind] || { any: [] })[who] = own;

module.exports = SAY;
