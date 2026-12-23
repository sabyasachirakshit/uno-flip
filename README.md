# Duskturn

A two-sided multiplayer card game for 2 to 10 players. One small Node.js server runs the rooms and also hosts the app, so there is a single thing to deploy.

| File | What it does |
|---|---|
| `server.js` | Rooms, connections, turn timer, hosting the app |
| `game.js` | All the rules, the deck and the robot players |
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

- Rooms are kept in memory. If the server restarts, redeploys or goes to sleep, games in progress end.
- Run a single instance. Two instances would not see each other's rooms.
- A free Render server sleeps after 15 minutes without activity and takes about a minute to wake.
- A player who loses connection keeps their seat. Their turn is played for them after 12 seconds until they return.
- People can join in the lobby or between rounds, not in the middle of a round.

Optional environment variables: `PORT` (set by the host), `MAX_ROOMS` (default 500), `BOT_DELAY_MS` (default 1500).

## Rules chosen where groups differ

- No stacking: you can't pass a draw card on by playing another one.
- When drawing until a color, wild cards don't count as that color.
- A bluffed wild draw can be challenged.
- The first card turned up is always a number.
- If a flip leaves a wild on top, the next player can play anything.

The heading font, Dela Gothic One, is embedded in `index.html` under the SIL Open Font License 1.1.
