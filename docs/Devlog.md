---
tags: [experimental, devlog]
updated: 2026-12-13
---

# Devlog

Newest first. Add entries at the top and never delete old ones. Back to [[Home]].

Template:

```
## YYYY-MM-DD: version or short title
**Added / Changed / Fixed**
**Versions:** game x.y.z, NET_VERSION n, SAVE_VERSION n
**Status:** local only / committed / deployed
**Notes changed:** [[...]]
```

---

## 2026-12-13: Homepage live, Rust core moved out

**Changed**
- The reworked homepage is live, with the Windows download that joins its parts in the browser.
- The credits line no longer names macroquad, which only the shelved core used.
- The shelved core moved from `rust-core/` to `E:\Claude\rust-core\`, outside the site folder and this git repository. Its hiding rules stay in place and do no harm.
- The release files in `launcher/files/` stay on disk but out of git. See [[Multiplayer-and-Infra#Deploying to Cloudflare]].

**Checked on the live site:** the homepage and the game's title screen load without console errors. The 8 parts of 1.0.0 join in the browser to the right size and SHA-256. `/rust-core/`, `/docs/`, `/tools/` and `CLAUDE.md` answer 404.
**Not tested:** saving the file with the Download button on the live site, a multiplayer room after this deploy.
**Versions:** game 1.0.0, NET_VERSION 8, SAVE_VERSION 8, no change
**Status:** site deployed, committed and pushed to GitHub. The `tvws-rooms` Worker was not deployed
**Notes changed:** [[Home]], [[Rust-Migration-Roadmap]], [[Multiplayer-and-Infra]], `CLAUDE.md`

---

## 2026-12-13: Rust core shelved

**Changed**
- The 2.0.0 rewrite in `rust-core/` is stopped at the owner's request: too much time, while `games/sandbox/` and `desktop/` already work. The unfinished code stays where it is. See [[Rust-Migration-Roadmap#Where it stopped (2026-12-13)]].
- The JavaScript game stays the engine for web and desktop. New work goes into `games/sandbox/` and `desktop/`.
- Earlier the same day, before the stop: a reworked homepage (`index.html`, `styles.css`, `js/home.js`). Its Windows download now joins the parts in the browser and checks the SHA-256. Two links to an empty GitHub Releases page are gone.

**Checked**
- `launcher/manifest.json` offers only 1.0.0, entrypoint `Experimental.exe`. The 8 parts on disk match its size and SHA-256. No change was needed.
- `/rust-core/*` answers 404 with the rules in `_routes.json` and `functions/_middleware.js`, tested locally by running the function in Node, not on the live site. Cloudflare still uploads the folder with a deploy, it only isn't served.

**Versions:** game 1.0.0, NET_VERSION 8, SAVE_VERSION 8, no change
**Status:** local only, not committed or deployed
**Notes changed:** [[Home]], [[Rust-Migration-Roadmap]], `CLAUDE.md`

---

## 2026-12-13: Rust core, work in progress

**Added**
- `rust-core/`: the game in Rust with macroquad. What runs and what is missing is in [[Rust-Migration-Roadmap#State of the core (2026-12-13)]].
- `rust-core/` is kept off the public site in `_routes.json` and `functions/_middleware.js`.

**Tested:** 9 automated tests, a release build for Windows, and 26 scripted screenshots. The WebAssembly target only passes `cargo check`.
**Not tested:** a real multiplayer room, Discord, a real 1.x import, playing by hand, the two hiding rules.
**Versions:** 1.x unchanged. The core says 2.0.0 but is not released and not in the manifest.
**Status:** local only, not committed or deployed
**Notes changed:** [[Rust-Migration-Roadmap]]

---

## 2026-12-13: Notes vault

**Added**
- This Obsidian vault in `docs/`, and `CLAUDE.md` in the site folder so later sessions keep it current.
- Rules that keep `docs/` and `CLAUDE.md` off the public site.

**Found while writing**
- The in-game Bestiary shows damage 30 for the Slime King and 24 for the Watcher Eye. The fights use 24 and 22. Not changed. See [[Bosses-and-Progression#World bosses]].
- Both art hooks in `tenart.js` are still empty. See [[Bosses-and-Progression#Sprite layout]].

**Versions:** no change
**Status:** local only, not committed or deployed

---

## 2026-12-13: v1.0.0, first desktop release

Everything that has shipped so far. The site began on 2026-12-10, and the game came out on 2026-12-11 as **Sandbox**, later renamed **Experimental**.

**World**
- Five sizes, three difficulties, custom worlds and presets, up to 30 saved worlds.
- Caves, dungeon, mineshafts, Wizard Tower, Spider Dens, clouds, flowing water, fishing, Blood Moons.
- The Moon, with low gravity and its own map. See [[Systems-and-Content#World regions]].

**Fights**
- Slime King and Watcher Eye.
- Trials: Thragg, Heian-Era Sukuna with his True Domain Expansion, and Juubidara & Juubito.
- Reward choice after the duo, and the Awakened Rematch for the other reward.
- Ten-Tails Jinchuriki Mode and its ultimate. See [[Bosses-and-Progression]].

**Pets**
- Ragnar, The Grim Reaper, The 10 Tails and Mahoraga, with bond levels and Pet Houses.

**Workshop**
- Features+, DDLC+, The Shinobi Way, To the Moon and Back!

**Multiplayer**
- Rooms for up to 4 through `tvws-rooms`, with friendly fire and chest sharing. See [[Multiplayer-and-Infra]].

**Comfort**
- Full controller support with an on-screen keyboard, rebindable keys, achievements, a Bestiary, 16 music themes, and the encyclopedia.

**Windows**
- Electron app 1.0.0 with fullscreen, automatic backups and Discord Rich Presence.
- Rust launcher 0.1.0 with updates, repair and patch notes. See [[Rust-Migration-Roadmap]].

**Balance**
- Optic Staff: 1.5x damage (33), each shot costs 5 mana.

**Fixed**
- The Library link works in the desktop app and in local copies of the game.

**Versions:** game 1.0.0, `NET_VERSION` 8, `SAVE_VERSION` 8
**Status:** deployed 2026-12-13. Site, room relay and launcher download checked live.

**Not tested yet:** presence with a real Discord, the installer, multiplayer from the desktop app, a controller by hand.
