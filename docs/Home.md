---
tags: [experimental, index]
updated: 2026-12-13
---

# Experimental

A 2D sandbox game: dig, build, fight bosses, win pets and a transformation. Plain JavaScript on a canvas, with all art drawn in code.

- **Site:** <https://thevoiceswontstop.dev>
- **Game:** <https://thevoiceswontstop.dev/games/sandbox/> (the folder and save keys still say `sandbox`, its old name)
- **Version:** 1.0.0 (desktop app), `NET_VERSION` 8, `SAVE_VERSION` 8
- **Plays on:** browser, Windows app (Electron), or through the Rust launcher
- **Engine:** the JavaScript game in `games/sandbox/`, for web and desktop. The Rust rewrite is shelved since 2026-12-13, see [[Rust-Migration-Roadmap]]

> [!info] How to use this vault
> These notes describe what is in the code now. Plans are marked as plans. If a note and the code disagree, the code is right: fix the note.

## Notes

| Note | What's in it |
|---|---|
| [[Bosses-and-Progression]] | World bosses, trials, Rematch, reward choice, the form, sprite layout |
| [[Systems-and-Content]] | World regions, blocks, items, recipes, monsters, pets, Workshop, controls, saves |
| [[Multiplayer-and-Infra]] | Room protocol, `NET_VERSION`, deploying, Discord presence, desktop app |
| [[Rust-Migration-Roadmap]] | The launcher now, and the shelved plan for a Rust game core |
| [[Devlog]] | What shipped, newest first |

## Architecture

```mermaid
flowchart TB
  subgraph PC["Player's PC"]
    L["experimental-launcher.exe<br/>Rust, eframe/egui"]
    E["Experimental.exe<br/>Electron 45.7.0"]
    D[("%APPDATA%\Experimental<br/>saves, backups, versions")]
    DC["Discord client"]
    B["Web browser<br/>saves in localStorage"]
  end
  subgraph CF["Cloudflare"]
    P["Pages project<br/>thevoiceswontstop"]
    F["Pages Function<br/>functions/api/room.js"]
    W["Worker tvws-rooms<br/>RoomHub Durable Object,<br/>one per room code"]
  end
  B -->|game files| P
  L -->|manifest.json, zip parts| P
  L -->|install, start| E
  L --> D
  E --> D
  E -->|Rich Presence| DC
  B -->|"WebSocket /api/room"| F
  E -->|"WebSocket /api/room"| F
  F -->|binding ROOMS| W
```

One player hosts each room. The relay only passes messages on: the host's game runs the world. See [[Multiplayer-and-Infra#Room relay protocol]].

## Where the code is

| Path | What it is |
|---|---|
| `games/sandbox/game.js` | Nearly the whole game, about 10,700 lines |
| `games/sandbox/creatures.js` | Art for pets, Thragg and Sukuna |
| `games/sandbox/bossart.js` | Juubito (`BossArt`) and Juubidara (`BossArt2`), 84x86 frames |
| `games/sandbox/tenart.js` | Art hooks for the form and the Ten-Tails pet. Both still empty |
| `games/sandbox/gamepad.js` | Controller support |
| `games/sandbox/music.js` | 16 themes, played as notes, no audio files |
| `games/sandbox/encyclopedia/` | Player guide. **Generated**, see below |
| `functions/api/room.js` | Lets the site reach the room relay |
| `functions/_middleware.js`, `_routes.json` | Keep source folders and these notes off the public site |
| `worker/` | The `tvws-rooms` Worker |
| `desktop/` | Electron app |
| `launcher/` | Rust launcher, its manifest and the downloadable versions |
| `E:\Claude\rust-core\` | **Shelved**, and outside the site folder since 2026-12-13. Unfinished Rust version of the game, not used by anything. See [[Rust-Migration-Roadmap#Where it stopped (2026-12-13)]] |
| `tools/devserver.py` | Local test server with its own copy of the relay |

The encyclopedia is built from `tools/encyclopedia/content.js` and `page.html`, plus numbers read from `game.js`:

```
node tools/encyclopedia/build.js
```

## Save and data paths

| Path | Contents |
|---|---|
| `%APPDATA%\Experimental\` | Electron's data folder: worlds, coins, pets and settings (localStorage), `window.json` |
| `%APPDATA%\Experimental\backups\` | Automatic backups, `experimental-<time>.json` |
| `%APPDATA%\Experimental\versions\<version>\` | Game versions installed by the launcher, each with `installed.json` |
| `%APPDATA%\Experimental\launcher\` | Launcher config, last manifest, lock file |
| Browser localStorage, keys `tvws.sandbox.*` | The same saves on the website, per browser |

Website and desktop saves are separate. Move them with **Settings, Saves, Back up everything**. Details: [[Systems-and-Content#Saves and backups]].

Build output stays outside the site folder, because Cloudflare Pages uploads everything in it and refuses files over 25 MB:

- `E:\Claude\experimental-desktop\` (installer, portable, `win-unpacked`)
- `E:\Claude\experimental-launcher\` (Rust target folder)
- `E:\Claude\experimental-core\` (target folder of the shelved Rust core)
