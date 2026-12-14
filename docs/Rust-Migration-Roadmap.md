---
tags: [experimental, rust, roadmap]
updated: 2026-12-13
---

# Rust Migration Roadmap

Two separate things: the **launcher**, which is Rust and works today, and the **game core**, which is JavaScript and stays that way. Back to [[Home]].

> [!warning] The Rust game core is shelved (2026-12-13)
> The owner stopped the 2.0.0 rewrite: it cost too much time, and `games/sandbox/` and `desktop/` already work. The JavaScript game is the engine for both the web and the desktop. Its code was moved out of the site folder to `E:\Claude\rust-core\`, so Cloudflare never uploads it. Don't work on it unless the owner asks for it. The launcher is not affected.

| Part | Status |
|---|---|
| Launcher with auto-update | ✅ Done, 0.1.0, in `launcher/` |
| Version 1.0.0 (Electron) through the launcher | ✅ Live |
| Native Rust game core, 2.0.0 | ⏸️ Shelved 2026-12-13. Unfinished code is kept in `E:\Claude\rust-core\`. Never released |

## The launcher now

One `.exe` of about 7 MB: eframe/egui 0.38, reqwest, zip, sha2, serde. Built into `E:\Claude\experimental-launcher\release\experimental-launcher.exe`.

**What it does**

- Reads `https://thevoiceswontstop.dev/launcher/manifest.json` at each start and shows the patch notes.
- Downloads a version in parts, checks size and SHA-256, unpacks beside the old one and swaps it in only when complete.
- Checks an installed version file by file, and repairs it.
- Starts the version's `entrypoint`, with the Discord Application ID in `DISCORD_CLIENT_ID`.
- Works offline with the last manifest, or the one built in.
- Allows one copy at a time. Never touches saves.

**What it doesn't do:** update itself, or carry a signature (SmartScreen warns the first time). The site has no download button for it.

| File | Job |
|---|---|
| `src/manifest.rs` | Reads and checks the manifest |
| `src/store.rs` | Folders, config, lock |
| `src/install.rs` | Download, verify, swap, start |
| `src/main.rs` | The window |
| `tests/core.rs` | 6 tests against a small local server |
| `make_release.py` | Packs a version and updates the manifest |

Folders on the player's PC are in [[Home#Save and data paths]].

## manifest.json

| Field | Meaning |
|---|---|
| `schema` | `1`. A higher number makes old launchers ask for an update |
| `latest_version` | What "Latest release" installs |
| `versions[].version`, `title`, `date`, `notes` | Patch notes |
| `versions[].entrypoint` | The `.exe` to start |
| `versions[].urls` | The zip, or its parts in order |
| `versions[].size`, `sha256` | Of the whole zip |

Now published: **1.0.0**, entrypoint `Experimental.exe`, 158,535,082 bytes in 8 parts of up to 20 MB.

## Releasing a version

1. Raise `version` in `desktop/package.json`.
2. `npm run build:win` in `desktop/`.
3. Pack it, from the site folder:

```
python launcher/make_release.py --version 1.1.0 --from E:/Claude/experimental-desktop/win-unpacked --entrypoint Experimental.exe --title "Short title" --note "First change"
```

4. Ask, then deploy the site. See [[Multiplayer-and-Infra#Deploying to Cloudflare]].
5. Add it to the [[Devlog]].

Never change the files of a version that is already out.

## Plan for 2.0.0

> [!warning] Shelved on 2026-12-13
> Nobody is working on this. It is kept as a record, in case the owner picks it up again. Tick a box only when the code exists and was tested.

The launcher needs no change for 2.0.0. It only needs a new manifest entry with another entrypoint:

```
--version 2.0.0 --entrypoint experimental-core.exe
```

1.x stays installable next to it, so players can go back.

### Where it stopped (2026-12-13)

- The source compiles for Windows. 14 automated tests passed shortly before the last small edits, and weren't run again after them.
- **Added since the list below was written, only covered by those tests or not at all:** Thragg and Sukuna trials, the Moon, fishing, crates, merchants, rope, summon scroll, music and Jukebox, the full-size 10 Tails, achievements and Bestiary pages, cheat panel, controller, changing keys, world files and presets. None of it was looked at on screen.
- **Never made:** the WebAssembly page and its JavaScript plugin, `build-release.ps1`, a 2.0.0 package.
- **Never tested:** multiplayer over a network, Discord, a real 1.x import, a real controller, playing by hand.

### State of the core (2026-12-13)

This is the older list, from before the last work. See [[#Where it stopped (2026-12-13)]] for what changed.

In `E:\Claude\rust-core\` (moved there on 2026-12-13, it was `rust-core/` in the site folder), built into `E:\Claude\experimental-core\`. Run `cargo test` and `cargo build --release` there.

- **Runs:** worlds, saves, crafting, chests, monsters, both world bosses, Juubidara & Juubito with Rematch, both rewards, all four pets, menus, sound effects. Checked with automated tests and scripted screenshots, not by a person playing.
- **Written, not tested for real:** multiplayer over a network, Discord, importing 1.x saves from a real 1.x database, full backups read back by 1.x.
- **Missing:** WebAssembly page and its JavaScript plugin, `build-release.ps1`, Thragg and Sukuna trials, the Moon, fishing, crates, merchants, music and Jukebox, rope, summon scroll, the full-size 10 Tails, achievements and Bestiary pages, cheat panel, controller, changing keys, world file import and export.
- `EXPERIMENTAL_HOME` moves the save folder. With `EXPERIMENTAL_SHOTS=<folder>` as well, the program plays a script and saves screenshots.

### Stage 1: Foundation
- [x] New crate for the core, separate from `launcher/`
- [ ] Window, 60 Hz fixed step, input, pixel-scaled drawing
- [x] Tile world with the same ids and block rules as [[Systems-and-Content#Blocks]]

**Done when** you can walk, jump, dig and place in a test world that feels the same: gravity 1500, run 135, jump 475.

### Stage 2: World and saves
- [x] World generation that gives the same world for the same seed
- [ ] Read and write `tvws-sandbox-world` files and full backups
- [x] Light, water, day and night

**Done when** a 1.x world opens, saves and opens again in 1.x unchanged.

### Stage 3: Content
- [ ] Items, recipes, chests, merchants, fishing
- [ ] Monsters and both world bosses
- [ ] Pets, trials, the form, the Moon, Workshop addons
- [ ] The existing art, carried over unchanged

**Done when** every table in [[Systems-and-Content]] and [[Bosses-and-Progression]] matches.

### Stage 4: Multiplayer
- [ ] The same relay protocol and game messages as [[Multiplayer-and-Infra]]
- [ ] A test room with a 1.x host and a 2.0 guest, and the other way round

**Done when** both versions share a room, or `NET_VERSION` is raised on purpose.

### Stage 5: Release
- [ ] Menus, settings, controller, sound, Discord presence
- [ ] Backups in the same folder and format
- [ ] Beta through the launcher, then 2.0.0

### Open questions

- **Saves:** 1.x keeps worlds in Electron's localStorage, which a Rust program can't easily read. The backup files in `%APPDATA%\Experimental\backups\` are plain JSON and the likely way in.
- **The website:** does it stay on the JavaScript game, or get a WebAssembly build of the core? If both stay, every content change has to be made twice.
- **Engine:** not chosen.
- **Saves between versions:** 2.0.0 must not write anything that 1.x can't read without a backup first.
