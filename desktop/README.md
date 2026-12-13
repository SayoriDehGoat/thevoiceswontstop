# Experimental for Windows

An Electron wrapper around `games/sandbox/`. The game's files are packed inside, so it works offline. Multiplayer uses the
live room relay (`tvws-rooms`, through `wss://thevoiceswontstop.dev/api/room`), so website and app players can share a room.

## Build it

Needs Node.js 22 or newer.

```
cd E:\Claude\thevoiceswontstop\desktop
npm install
npm run dev
npm run build:win
```

`npm run dev` opens the game in a desktop window, straight from `games/sandbox/`. `npm run build:win` writes to `E:\Claude\experimental-desktop\`:

- `Experimental-Setup-1.0.0.exe`: the installer
- `Experimental-Portable-1.0.0.exe`: runs without installing

The output folder is outside the site on purpose: Cloudflare Pages uploads the whole site folder and refuses files over 25 MB.
Rebuild after changing the game, and raise `version` in `package.json` for each release. If the game's `NET_VERSION` changed, also deploy
the website, because both sides of a room need the same version.

The files aren't code-signed, so Windows SmartScreen warns the first time: **More info**, then **Run anyway**.

## Discord Rich Presence

It stays off until the app has an Application ID:

1. Open https://discord.com/developers/applications and choose **New Application**. Name it `Experimental`: Discord shows this name as the game.
2. On **General Information**, copy the **Application ID**.
3. Paste it into `config.json`:

   ```json
   "discordClientId": "123456789012345678"
   ```

4. Under **Rich Presence**, **Art Assets**, upload pictures with these exact names. Any that are missing simply don't show.

   | Name | Shown for |
   |---|---|
   | `experimental` | The large picture, always. `build/icon.png` works |
   | `boss` | A boss fight or trial |
   | `form` | Ten-Tails Jinchuriki Mode |
   | `party` | A multiplayer room |
   | `workshop` | The Workshop |
   | `tails`, `ragnar`, `reaper`, `mahoraga` | The equipped pet |

5. Run `npm run dev` or build again.

The Application ID isn't a secret. Never put the **client secret** or a bot token in here; the app doesn't use them.

In a room, the profile shows **View Project**, and **Join Room** while there is a free place. Join Room opens the website with the room code
filled in. Discord only shows these buttons to other people, not on your own profile. Players can switch everything off under
**Settings**, **Desktop app**.

`npm test` checks the presence code against a pretend Discord.

## Saves

Worlds, coins and settings are in `%APPDATA%\Experimental`. Uninstalling keeps them. Automatic backups go to the `backups` folder in there: when you
pause, when you quit and every 5 minutes. The newest 10 are kept, plus one a day for a week. Restore them under **Settings**, **Saves**.

To move progress between the website and the app, use **Back up everything** in one and **Restore a backup** in the other.

## Files

- `main.js`: window, game files (`app://experimental/`), backups, F11
- `preload.js`: the only functions the game can call, as `window.desktop`
- `presence.js`: Discord, through `discord-rpc`
- `config.json`: Application ID and web addresses
- `EXPERIMENTAL_ROOM` (environment variable): use another relay, such as `ws://localhost:8080/api/room` from `tools/devserver.py`
