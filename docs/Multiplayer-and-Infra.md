---
tags: [experimental, multiplayer, infrastructure]
updated: 2026-12-13
---

# Multiplayer and Infrastructure

Source: `functions/api/room.js`, `worker/src/index.js`, the network part of `games/sandbox/game.js`, `desktop/`. Back to [[Home]].

## How a room works

- Up to 4 players: one host and three guests. Room codes are 5 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- **The host's game is the server.** It owns the world, monsters and loot. The relay never looks inside game messages.
- The host's world decides the addons. Guests' inventories are saved in the host's world under `world.guests[name]`.
- A link with `?join=ABCDE` joins a room. `?room=ws://…` uses another relay, for testing.

## Connecting

`GET /api/room` on the site (`functions/api/room.js`):

| Case | Answer |
|---|---|
| `?probe=1` | `{"ok":true}` if the relay is connected, else `{"ok":false}` |
| Relay not connected | 503 |
| Request from another website | 403 |
| Code isn't 5 letters or digits | 400 |
| Not a WebSocket | 426 |
| Otherwise | Passed to the `RoomHub` object named after the code |

- Host: `/api/room?code=ABCDE&role=host`
- Guest: `/api/room?code=ABCDE&role=guest&id=<id>`, where the id is 1 to 40 of `A-Z a-z 0-9 _ -`

## Room relay protocol

JSON over WebSocket, at most 1 MiB per message. `d` is the game's own message, passed on untouched.

| Direction | Message | Meaning |
|---|---|---|
| Relay to host | `{t:'hosting'}` | Room is yours |
| | `{t:'taken'}` | Code in use (the game tries up to 5 codes) |
| | `{t:'join', id}` | Guest connected |
| | `{t:'d', from, d}` | Message from a guest |
| | `{t:'leave', id}` | Guest left |
| Relay to guest | `{t:'joined'}` | In the room |
| | `{t:'no-room'}` | Nobody hosts that code |
| | `{t:'full'}` | Already 3 guests |
| | `{t:'d', d}` | Message from the host |
| | `{t:'closed'}` | Host left |
| Host to relay | `{t:'d', to, d}` | To one guest |
| | `{t:'b', d, x}` | To all guests, except `x` |
| | `{t:'kick', id}` | Remove a guest |
| Guest to relay | `{t:'d', d}` | To the host |
| Both | `{t:'ping'}` and `{t:'pong'}` | Keeps the connection open, every 25 s |

`RoomHub` is a hibernating Durable Object, one per code. The same protocol is written a second time in `tools/devserver.py`. **Change both together.**

## Game messages

**Joining:** guest sends `hello {name, v}`. The host answers `reject`, or `welcome` followed by `wpart` pieces: tiles and walls, run-length encoded, 48,000 characters each. Connecting times out after 10 s, joining after 25 s.

**Regular updates:** 20 a second. The host sends a snapshot `s` (time, day, monsters, bosses, players, NPCs, allies, shots) and changed blocks as `tiles`, up to 400 per message. Guests send `me`, and `inv` every 5 s.

| Direction | Message types |
|---|---|
| Guest to host | `me` `inv` `break` `wall` `place` `scoop` `door` `chestOpen` `chestPut` `chestTake` `throw` `hit` `summon` `rope` `pet` `juke` `ally` `shot` `fx` `pvp` |
| Host to guest | `s` `tiles` `give` `toast` `chest` `shot` `fx` `eshot` `boom` `slam` `rope` `slain` `pvp` `launch` `travel` `set` `bye` |

The host checks what guests send: hits count for 1 to 60 damage, and pet hits have a rate limit (`PET_RATE`).

## NET_VERSION rules

Now: `NET_VERSION = 8` in `game.js`. Host and guest must have the same number, or the guest sees "That room runs a different version of the game. Refresh both pages."

**Raise it when** a message changes shape or meaning, or when both sides must agree on something new: tile ids, item ids, monsters, damage rules, pets.

**Leave it** for art, menus, text and changes only one player sees.

After raising it:

1. Deploy the website.
2. Release a new desktop version, or website and app players can't share rooms. See [[Rust-Migration-Roadmap#Releasing a version]].
3. Write it in the [[Devlog]].

`SAVE_VERSION` is a separate number, see [[Systems-and-Content#Saves and backups]].

## Deploying to Cloudflare

> [!danger] Always ask first
> Deploying changes the live site at once. Every deploy needs a clear yes from the owner for that deploy.

| Part | Project | Config |
|---|---|---|
| Site and `/api/room` | Pages project `thevoiceswontstop` | `wrangler.toml` |
| Room relay | Worker `tvws-rooms`, class `RoomHub` | `worker/wrangler.toml` |

**The relay**, first time and after changing `worker/`:

```
cd worker
npx wrangler login
npx wrangler deploy
```

**The site**, every release, from the site folder:

```
npx wrangler pages deploy
```

Branch `main` is production. Then check:

1. `https://thevoiceswontstop.dev/api/room?probe=1` says `{"ok":true}`.
2. The game starts with no console errors.
3. `https://thevoiceswontstop.dev/docs/Home.md` and `/CLAUDE.md` give 404.

**Good to know**

- There is no build step, except the encyclopedia (`node tools/encyclopedia/build.js`).
- Pages uploads the **whole folder**. Files over 25 MB stop the deploy.
- Anything private needs two entries: in `_routes.json` and in `HIDDEN` in `functions/_middleware.js`. Hidden now: `docs`, `CLAUDE.md`, `functions`, `worker`, `tools`, `desktop`, the launcher's source, `wrangler.toml`.
- `/README.md` is public.
- `launcher/manifest.json` and `launcher/files/` must stay public.
- `launcher/files/` is **not in git** (`.gitignore`), only on the owner's PC and on the live site. Deploying from a fresh clone would take the Windows download offline: copy the files back first.

## Test locally

```
python tools/devserver.py --port 8437
```

Open `/games/sandbox/`. Add `?debug=1` for the `window.SANDBOX` test functions.

## Discord Rich Presence

Desktop app only. Application ID **`1581591265093492840`**, in `desktop/config.json`. The `DISCORD_CLIENT_ID` environment variable wins over it, and the launcher sets that. The ID isn't secret. Never put a client secret or bot token in the project.

**Art asset keys.** Upload them in the [Discord developer portal](https://discord.com/developers/applications) under Rich Presence, Art Assets, with exactly these names:

| Key | Slot | Shown for |
|---|---|---|
| `experimental` | Large | Always |
| `workshop` | Small | The Workshop |
| `boss` | Small | A world boss or a trial |
| `form` | Small | Ten-Tails Jinchuriki Mode |
| `party` | Small | A multiplayer room |
| `ragnar` `reaper` `tails` `mahoraga` | Small | The equipped pet |

A missing picture just doesn't show. Whether they have been uploaded isn't recorded in the code.

| Situation | First line | Second line |
|---|---|---|
| Title screen | In the Menus | Title Screen, or Setting Up Multiplayer |
| Workshop | In Workshop | Browsing Addons |
| Playing alone | Sandbox Mode | Exploring Solo |
| With a pet | Sandbox Mode | Companion: … |
| In a room | Multiplayer Room | Party (2/4 Players) |
| Boss | Boss Fight: … | As above |
| Rematch | Awakened Rematch | As above |
| In the form | As above | Ten-Tails Jinchuriki Mode |

In a room there is a **View Project** button, and **Join Room** while there's space. Discord only shows buttons to other people. Updates go out at most every 4 s, and it tries again every 20 s if Discord isn't running. Players can switch it off in Settings, Desktop app.

## Desktop app

`desktop/`: Electron 45.7.0, version 1.0.0. The game files are packed inside and served from `app://experimental/`, so it works offline. Rooms use the live relay, so app and website players can meet.

```
cd desktop
npm run dev
npm run build:win
```

Output goes to `E:\Claude\experimental-desktop\`: `Experimental-Setup-1.0.0.exe`, `Experimental-Portable-1.0.0.exe` and `win-unpacked`. The files aren't signed, so Windows SmartScreen warns the first time. Backups: [[Systems-and-Content#Saves and backups]].
