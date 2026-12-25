# DuskTurn

A two-sided multiplayer card game for 2 to 8 players. One small Node.js server runs the rooms and also hosts the app, so there is a single thing to deploy.

| File | What it does |
|---|---|
| `server.js` | Rooms, connections, turn timer, hosting the app |
| `game.js` | All the rules, the deck and the robot players |
| `social.js` | Profiles, friends, friend chat and invites |
| `index.html` | The app players see |
| `icon.png` | App icon |
| `package.json` | Tells the host how to install and start it |

Keep all the files together in the top level of the repository, not in a subfolder.

## Deploy on Render (free)

1. Create a repository on GitHub and upload all the files (Add file, then Upload files).
2. On render.com, sign in with GitHub and create a new **Web Service** from that repository.
3. Use these settings:
   - Language: `Node`
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: `Free`
4. When the deploy finishes, open the `https://….onrender.com` address it gives you. That is the game.

To update the game later, replace the files on GitHub and Render redeploys.

## Run it on a computer

    npm install
    npm start

Then open http://localhost:3000. To test as two players, use a normal window and a private window.

## Good to know

- No database. Each player's browser keeps their own profile, friends and friend chats, and gives them back to the server after a restart. Clearing the browser's data erases them.
- A message sent to a friend who is offline can be lost if the server restarts before they return.
- Rooms are kept in memory. If the server restarts, redeploys or goes to sleep, games in progress end.
- Run a single instance. Two instances would not see each other's rooms.
- A free Render server sleeps after 15 minutes without activity and takes about a minute to wake.
- Turns have no time limit. The game waits for each player.
- Each room has its own chat. Only players in that room get the messages, and they are gone when the room closes.
- A new player sees the instructions once, and must read to the end and tick a box before playing. Their browser remembers this in `dt-new-player`, which turns to `false` when they finish.
- Avatars use each device's own emoji. `faces.woff2` (Noto Color Emoji, SIL Open Font License 1.1) fills in for an emoji that an older device doesn't have.
- In 2 vs 2, a robot plays and picks the colors its partner holds. Otherwise it favors the color it holds most of.
- Robots come from a list of up to 20 that each host keeps on their own device. It starts with 10, and can be changed in Settings.
- The host can set a time limit for the game (off by default). Then every turn lasts 5 seconds, and a player who lets 3 turns run out is eliminated but can keep watching. When time is up, whoever has the fewest cards wins.
- **No Mercy** (off by default) adds +6 and +10 cards to both sides. Plus cards pile up: answer with an equal or higher one, or take the whole pile. Everyone starts with at least one +4, +6 or +10, and those cards leave the deck once played, so games still end. Anyone who reaches 25 cards is out. In 2 vs 2, a team loses at once when either partner is out.
- **Large room** (off by default) holds up to 8 players instead of 4. With more than 4 players, two decks are shuffled together. Apps older than 2.13 can't join one.
- **2 vs 2 teams** (off by default) needs 4 players. A large room can also play 3 vs 3 or 4 vs 4. The host picks the sides, partners sit opposite each other, and a team wins when either partner finishes.
- In a team game, partners see each other's cards (only the side that is up). Room chat goes to your partner only, and the other team gets scrambled text.
- **Best of 3 / best of 5**: the first player or team to win 3 or 5 rounds wins the match. The room also counts how many games each player has won.
- After a game there are awards, and the host can start a rematch with the same players and settings.
- A player who loses connection keeps their seat. Their turn is played for them after 12 seconds until they return.
- People who join in the middle of a round watch until it ends, then get cards.

Optional environment variables: `PORT` (set by the host), `MAX_ROOMS` (default 500), `BOT_DELAY_MS` (default 1500).

## Rules chosen where groups differ

- 120 cards. Both sides have +4 and "draw until color" wilds.
- +1, +2, +5 and "draw until color" can always be played on a match and can't be challenged.
- A +4 can be challenged. If the player still had a card matching the old color, number or symbol, they take 4. If not, the challenger takes 6.
- When drawing until a color, wild cards don't count as that color.
- Everyone starts with 7 cards. The host can change this in the lobby, from 3 to 15.
- "1 card per turn" is off by default. Players can lay matching cards together: the same number, or several +1, +2, +4, +5, Skip or Flip cards. Draw cards add up.
- S skip cards skip the next S turns one by one, going right around the table. The turn then goes to seat (current + direction x (S + 1)), among the players still in the round.
- Hard mode (off by default): with no matching card, you draw until one fits.
- In a one-round game, play goes on until one player is left (on by default). Players who finish can watch every hand. In a points match, each round ends at the first win.
- Every round starts with a shuffle that only the host can stop. It has no time limit. The show has 35 real shuffles and card flourishes, from beginner to mind-blowing, in a new order every round. The name and level are shown on screen.
- Robots have 53 personalities, 16 of them philosophers and 10 from anime (`chatter.js`, words in `talk/`). They type like people, in Hinglish or English, remember who hit them, make small talk, ask questions and answer. They only react to what everyone can see. The host picks the language or switches the talking off. To add lines, edit the `.txt` files.
- A yandere robot adores whoever made the room and says so by name. It only talks that way: it plays like every other robot.
- Anyone holding 25 cards or more may rage quit: they finish last, stay in the room and watch. Robots do it once in a while. Not in No Mercy, where 25 cards is out anyway.
- "Watch robots play" on the first screen makes a room where only robots get cards. The host picks 2 to 4 robots (up to 8 in a large room) and the rules. Up to 10 people can join with the code and watch every hand.
- Apps older than version 2.0 can't join, because they don't know these rules.
- You can't pass a draw card on by playing another one.
- Say "Last card!" on your turn when you have 2 cards, before playing one. If you don't, you take 2 cards automatically.
- The first card turned up is always a number.
- If a flip leaves a wild on top, the next player can play anything.

The heading font, Dela Gothic One, is embedded in `index.html` under the SIL Open Font License 1.1.
