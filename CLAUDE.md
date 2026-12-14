# thevoiceswontstop.dev and Experimental

Instructions for every Claude session in this folder. The main project is **Experimental**, the game in `games/sandbox/`.

**Focus: fast updates to `games/sandbox/` and `desktop/`.** The JavaScript game is the engine for both web and desktop. The Rust rewrite, now outside this folder in `E:\Claude\rust-core\`, is **shelved** since 2026-12-13: don't read, build or change it unless the owner asks for it by name. The Rust launcher in `launcher/` is separate and still in use.

## Start here

1. Read `docs/Home.md`, then the note for what you're about to change.
2. The code is the truth. If a note is wrong, fix the note and say so.

| Note | Covers |
|---|---|
| `docs/Home.md` | Overview, architecture, where files and saves are |
| `docs/Bosses-and-Progression.md` | Bosses, trials, Rematch, rewards, the form, 84x86 sprites |
| `docs/Systems-and-Content.md` | Regions, blocks, items, recipes, monsters, pets, Workshop, controls, saves |
| `docs/Multiplayer-and-Infra.md` | Room protocol, `NET_VERSION`, deploying, Discord, desktop app |
| `docs/Rust-Migration-Roadmap.md` | The Rust launcher, and the shelved 2.0.0 rewrite |
| `docs/Devlog.md` | What shipped, newest first |

## Keep the notes current

Do this without being asked, in the same turn as the change.

| When this changes | Update |
|---|---|
| A boss, trial, attack, reward, the form, sprite frames | `Bosses-and-Progression.md` |
| A block, item, recipe, loot, monster, pet, addon, key, save field | `Systems-and-Content.md` |
| A relay or game message, `NET_VERSION`, deploy steps, Discord keys, `desktop/` | `Multiplayer-and-Infra.md` |
| `launcher/`, the manifest, a release | `Rust-Migration-Roadmap.md` |
| Folders, architecture, versions, save paths | `Home.md` |
| **Anything above** | A new entry at the top of `Devlog.md` |

- Copy numbers from the code, never from memory.
- **Never delete a note, a section or a Devlog entry.** Correct what is wrong. If content is removed from the game, mark it as removed with the date.
- Link notes with `[[Note]]` or `[[Note#Heading]]`. Check that every link works, also after renaming a heading.
- Set `updated:` at the top of each note you change.
- Mark plans as plans. Tick a roadmap box only when the code exists and was tested.
- In the Devlog, say what is really true: local only, committed or deployed, and what wasn't tested.
- Leave `docs/.obsidian/` alone. It's the owner's Obsidian setup.

## Ask first

- **Deploying to Cloudflare**, the site or `worker/`. A yes counts for that one deploy only.
- **Committing or pushing.**
- Deleting or renaming notes, bosses, pets, items, sprites or saved data.

## Rules

- Never replace, rename or invent characters or content on your own. If something can't be made as written, say what and why, and ask.
- Use the owner's art files as they are. Don't redraw or alter them unless asked.
- No console errors before you call something done.
- Keep summaries short.

## Easy to break

- `NET_VERSION`: raise it when messages or shared rules change. Then both the site and the desktop app need a release.
- `SAVE_VERSION`: raise it when the save format changes, and keep loading old saves.
- The relay protocol is written twice: `worker/src/index.js` and `tools/devserver.py`. Change both.
- `games/sandbox/encyclopedia/` is generated. Edit `tools/encyclopedia/`, then run `node tools/encyclopedia/build.js`.
- Cloudflare Pages uploads this **whole folder**. New private files go in `_routes.json` and in `HIDDEN` in `functions/_middleware.js`. No file over 25 MB. Build output stays outside.
- Never change `launcher/files/` of a version that is already out.

## Test

    python tools/devserver.py --port 8437

Open `/games/sandbox/?debug=1` for the `window.SANDBOX` test functions. Other checks: `npm test` in `desktop/`, `cargo test` and `cargo clippy` in `launcher/`.
