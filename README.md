# thevoiceswontstop.dev

Plain static site for Cloudflare Pages. No build step, no dependencies, no outside servers.

```
thevoiceswontstop/
├── index.html                front page (face, credit, unlock code)
├── hub.html                  Library: Games / News / Settings tabs
├── 404.html                  shown by Cloudflare for any missing URL
├── _headers                  Cloudflare security + caching headers
├── favicon.ico / favicon.svg / apple-touch-icon.png / og-image.png
├── assets/
│   ├── scary-face-nexbot.webp
│   └── thumbs/                  game card pictures
├── js/
│   ├── core.js               settings + sound effects (Library, Snake, 2048)
│   └── return.js             "← Library" button added to imported games
├── news/
│   └── articles.js           <- edit this to post news
└── games/
    ├── common.js             helpers for your own games
    ├── snake/  grid2048/     originals
    ├── sandbox/              Experimental, a Terraria-style game (index.html, style.css, game.js,
    │                         creatures.js, music.js)
    │   └── encyclopedia/     full guide to Experimental: web page, pictures and a text document
    └── hextris/ darkroom/ tower/ radius-raid/ breakout/
        racer/ blocks/ dino/ astray/ floppy/     open-source games (see Credits)
```

## Front page

A black screen with the face in the middle and the credit in the bottom-right corner.
The tab title changes to "the voices won't stop…" while the tab is in the background.

Enter **Up Up Down Down Left Right Left Right B A** to open the Library.
On a touchscreen: swipe the directions, then tap the left half for B and the right half for A.

## Library (hub.html)

- **Games:** 3 originals (Snake, 2048, Experimental) and 10 open-source games. Credits are on each card.
- **News:** posts from `news/articles.js`, with an unread badge.
- **Settings:** sound on/off, volume, sound effects, and reset buttons for high scores and settings.
  Stored per browser in localStorage.
- **Lock** button or **Esc** returns to the front page. In imported games, press **Esc twice**
  (single Esc is left to the game), or use the "← Library" button.

## Experimental (games/sandbox/)

Called Sandbox before. Only the name changed: the folder, web addresses, save keys, world file format and the Cloudflare
service names still say `sandbox`, so old links and saves keep working.

A small Terraria-style game in plain Canvas + JavaScript. Every texture, sprite and icon is drawn in code,
so there are no image files. It works on its own in any folder.

- **Start:** the title screen offers *Continue* (the last world), *My Worlds* and *Create New World*: name, seed,
  size (Small 600×240, Medium 1000×320, Large 1600×400; Tiny 400×200 and Huge 2400×500 with Features+) and difficulty.
- **Several worlds:** up to 30 saves, each with its own character. The list shows the addons of every world. An old single save
  is moved into the list the first time the game starts.
- **Workshop and addons:** coins paid into a Piggy Bank (8 iron) join one balance shared by all worlds, one way only, and
  unlock addons: DDLC+ (1,000), Features+ (100), The Shinobi Way (1,500) and To the Moon and Back! (1,200). A world keeps the addons that were on when it was
  created, in `world.addons`; changing the Workshop later never affects it. Addon items, recipes and the dash check
  `has('ddlc' | 'features' | 'shinobi' | 'moon')` in `game.js`.
- **Cheat coins:** worlds with `cheatsEnabled` can't pay into the Piggy Bank (`deposit()` refuses and the panel says why), and
  nothing done in them counts for achievements or pets.
- **Custom World (Features+):** sliders on the creation screen for ore (25–300%), chests (0–300%), trees (0–300%), day speed (25–400%)
  and hills (0–200%), and a switch for each kind of structure. Stored in `world.gen`; untouched settings generate exactly the same
  world as before. *Copy Preset* / *Paste Preset* (creation screen) and *Copy World Preset* (pause menu) share size, seed and
  settings as one line: `EXP1.<data>.<checksum>`.
- **Pets:** the Pets menu costs 500 banked coins once (`PETS_PRICE`; anyone who already had a pet keeps access), and *Disable Pets* on the
  creation screen makes a world without them (`world.noPets`, guests included). One equipped pet follows you. Ragnar (beat Slime King and Watcher Eye, then the Thragg trial) fights beside
  you; the Grim Reaper (defeat all 7 standard enemies, then 100 banked coins) swings every 10–15 seconds, removing a normal
  enemy or 10% of a boss's health; The 10 Tails (own The Shinobi Way, then beat the Juubidara & Juubito trial) is called with `G` for
  15 seconds, 60 seconds apart; Mahoraga (beat the Heian-Era Sukuna trial, which has no requirements) fights beside you with a sword.
- **10 Tails attacks:** tail strikes, a ground slam with a shockwave, a claw sweep and the Tailed Beast Bomb, each with a warning first.
  They follow a fixed timetable (`BEAST_PLAN`, `BEAST_MOVES`), so every player in a room sees the same attack without extra messages.
- **Ragnar's attacks:** bite, a double claw rake, a tail sweep when surrounded, and a pounce (`RAGNAR_MOVES`).
- **Mahoraga's adaptation:** the wheel turns only while its owner is below 20% health (`mahoNeeded`), then gives 10 seconds of double
  damage, double movement and attack speed, and immunity; then a 60-second cooldown (`ADAPT_TIME`, `ADAPT_CD`). Otherwise it has 260 health
  (`MAHO_HP`, `MAHO_DMG`), heals by itself, and kneels for 10 seconds at 0.
- **Large sprites:** `creatures.js` draws Thragg, Ragnar, Sukuna, Mahoraga and the 10 Tails in code when the game loads. The 10 Tails' tails
  are separate so they can move; `drawTails` keeps pictures of the resting ones and redraws two per frame to stay above 60 FPS.
- **Sound effects:** 79 of them in the `SFX` table of `game.js`, all made with Web Audio (`tone()` and `noise()`, which can sweep for
  whooshes). They follow Mute (`N`), Sound Volume and the site's own sound setting. The same one plays at most once every 35 ms.
- **Trials:** Thragg, Juubidara & Juubito, and Heian-Era Sukuna (3,800 health, three phases: cuts, rushes, plunges, lightning, a flame arrow). Solo boss fights in their own arena, started from the Pets menu with lent gear. The world you were in is saved first
  and you return to the same spot. Cutscenes (skip with Space, Esc or a click) and voicelines are text with synthesized speech
  blips; all lines are written for this game.
- **Sukuna's True Domain Expansion:** in phase 3 (`openDomain`, `domainTick`): a barrier and the Crimson Shrine replace the arena for 15 seconds, with a
  steady loss of health and five patterns of marked cuts. 460 damage (`DOMAIN_BREAK`) shatters it and stuns him for 4 seconds.
- **Pet Houses and bond:** a Pet House (1 bed + 2 cloth + 10 wood, workbench) lets pets below bond level 3 into a world; from level 3 they follow
  you anywhere (`petAllowed`). Each pet has a bond level from 1 to 5 (`BOND_AT`, saved as `bond` in `tvws.sandbox.pets`; saves without it start at 1).
  Levels only change looks and where a pet can go, never damage or speed. The new block raised `NET_VERSION` to 8, so everyone in a room needs the same version.
- **Duo sprites:** `bossart.js` holds the two bosses' frames (8 each, 84 x 86), used in the fight, dialogue, menus and encyclopedia. If it doesn't load, `game.js` falls back to its own sprites.
- **Duo rewards and Rematch:** the first win over the duo opens a choice (`#reward`, `winDuo`): Ten-Tails Jinchuriki Mode (`FORM`, `toggleForm`; R to change, C to block, V for the ultimate, `startUlt`) or The 10 Tails,
  which now also floats beside you (`updateTailsPet`). Saved as `vessel` and `owned` in `tvws.sandbox.pets`; `due` remembers a win whose choice is still open. Owning either one makes
  the next fight a Rematch (`world.rematch`, `REMATCH`) with new attacks, and winning it gives the other reward.
- **Reward art:** `tenart.js` has two hooks, `drawPlayerTransformed(frame)` and `drawTenTailsPet(frame)`, 8 frames of 84 x 86 each. While they return null the game uses stand-ins.
- **Arena scenery:** every trial arena has three parallax strips painted once (`buildScenery`) and scrolled behind the fight, plus drifting specks (`drawScenery`).
- **Achievements:** 39, shared by all worlds, with a pop-up and a screen on the title and pause menus. The list is `ACH_GROUPS` in `game.js`.
- **Soundtrack:** `music.js` plays 16 themes with Web Audio oscillators; no audio files: Green Hills (day), Quiet Stars (night),
  First Light (early morning), Still Water (lakes, swimming, fishing), Hearth and Planks (your home), Above the Clouds (sky), Blood Moon, Deep Water (caves), End of the Line (mineshafts), One Sixth (the Moon), Brick and Bone
  (dungeon), Crown and Eye (Slime King), It Never Blinks (Watcher Eye), The Conqueror (Thragg), Ten-Tailed Storm (Juubidara & Juubito), Malevolent Shrine (Sukuna).
- **Jukebox:** 12 wood + 4 iron at a workbench. Plays any theme you have heard before to everyone within about 26 tiles: loop, once, or all.
- **Blood Moon:** about 1 night in 6, from the third night on, with more monsters on the surface.
- **Global saves:** besides the existing keys, localStorage has `tvws.sandbox.pets`, `tvws.sandbox.progress` (achievements, defeated enemies,
  heard themes, seen enemies, catches) and `tvws.sandbox.loadout` (trial gear).
- **Water:** whole tiles that fall, spill and level out (`flow`, `updateWater`). Only tiles next to a change are looked at, and only the host moves
  them; guests get ordinary tile updates. Lakes and cave pools are generated (`STRUCTS.water`) and added once to older worlds. Swimming, a 20-second air
  bar, and a Bucket (4 iron). There is no lava.
- **Fishing:** Fishing Rod (8 wood + 1 cloth). Click water to cast, click again within about a second of the bite. Needs at least 14 connected water tiles.
  Bass, Trout, Glow Eel, Golden Carp, crates and Old Boots (`rollFish`, `openCrate`). Fish heal, and can be cooked with coal.
- **To the Moon and Back! (addon):** a Rocket (30 iron, 8 rubber, 2 lenses, 10 coal) under open sky flies everyone in the room to the Moon for 5 coal; the
  way home is free. The Moon is a second map of 540×180 in the same save (`save.moon`, `makeMoon`, `swapPlaces`), so only one map runs at a time. Gravity
  is ×0.34 and air lasts 90 seconds without a Space Suit, the rocket or a built wall nearby. Moonstone, Stardust, Moon Crawlers, Drifters, two huts and a moon base.
- **Bestiary:** all 15 enemies and bosses with seen and defeated counts, stats, drops and a tip (`BEASTS`, `prog.seen`, `prog.slain`).
- **Keys:** every key except 1–9 and Esc can be changed in Settings → Controls, up to three per action, with a reset button (`KEYS`, `binds`; saved in
  the settings as `keys`).
- **Menus:** the title and pause menus are grouped, and the pause menu fits without scrolling from 1024×540 up, and on a 360×640 screen.
- **Settings:** mute, sound and music volume, zoom, map, FPS, damage numbers, screen shake, names, hints, and the character look.
- **Mineshafts:** timber tunnels with rails and a chest per level, and at most 2 Zombies or Spiders at once.
- **Difficulty:** *Classic*; *Expert* (slimes have 1.8× health, hit 1.6× harder, move faster and spawn more;
  more gel and a chance of double ore); *Hardcore* (Classic stats, but dying deletes the world).
- **Controls** (standard keys)**:** A/D or arrows to move, Space/W/Up to jump (hold for higher), S/Down to drop through platforms,
  left click (hold) to use the selected item (mine, attack, shoot, punch, throw, cast), right click to place or drink
  or to use a door/chest/bed/merchant under the cursor, F to use the nearest door, chest, bed or merchant, 1–9 or the wheel for
  the hotbar, E or Tab for crafting, H to drink a healing potion, T to drink a Teleport Potion, Q to fire the Grappling
  Hook, `[` / `]` to zoom, M for the map (small / full / off), N to mute, O for settings, Left Shift to dash (Shinobi worlds), G for the 10 Tails, F3 for FPS, Esc to pause.
- **Equipment is manual:** you use whatever is in the selected hotbar slot. Pickaxes mine (and hit weakly), swords only
  fight, and anything else means bare hands. Armor goes in the Armor Slot in the crafting panel: click a set to wear it,
  click the slot to take it off. Worlds saved before this change load with their best gear already equipped.
- **Accessories:** one slot next to the armor. Pilot Helmet (2× speed; Shadow Armor + 2 lenses + 6 Dungeon Brick), Cloud
  Boots (double jump, 1.2× height; 6 rubber + 20 Cloud Blocks, or cloud chests), Yuri's Pen (dungeon and den chests:
  survives a killing blow at 50 HP with 6 seconds of 1.5× speed and damage, 5 minute recharge) and the Amulet of Sparking
  (+50 mana, 75 coins from the merchant at the Wizard Tower).
- **Beds:** 5 wood + 3 cloth (3 Spiderweb each). Using one sets that player's own spawn point, also for Teleport Potions.
- **Saplings:** felled trees often drop one; plant it on dirt or grass and it grows in a few minutes.
- **Map:** shows what you've explored, other players and beds. Saved with the world (guests keep theirs in their browser).
- **World files:** *Download* and *Upload World* in My Worlds save and load a world as `.json`. Uploads are fully
  checked, shown to the player, and added as a new world.
- **Crafting:** torches, wood platforms, workbench and healing potions anywhere; wood/stone/iron pickaxes and
  swords and wood/iron armor next to a workbench.
  You start with bare hands, which can't mine stone, so a wood pickaxe comes first.
  In the crafting panel, click an inventory item to put it in the selected hotbar slot.
- **Shelter:** Wooden Doors (2 tiles tall; closed doors block slimes) and Wood/Stone background walls,
  crafted at a workbench. Hold a wall item and left-click a wall to take it down. Slimes never spawn on
  tiles with a wall you built, so a walled house with a door is safe at night.
- **Chests:** craft a Wooden Chest (8 wood + 2 stone) and open it to store items; storing a whole stack
  frees its hotbar slot. Contents are saved with the world. A full chest can't be broken.
  Wooden chests (shallow pockets and mid caves) and reinforced Iron Chests (deeper) are rare finds with coins, potions,
  Teleport Potions, shurikens, arrows, rubber and sometimes a rare weapon.
- **Dungeon:** every world has one, deep underground on the far left or far right (the pause menu says which side and
  how deep). Three brick floors with Skeleton guards; the Dungeon Chest is behind a door at the bottom and always holds
  the Rasengan plus Gear 2 and Shadow Armor materials. Dungeon Brick needs an iron pickaxe and resists bombs.
- **Clouds, spider dens and the Wizard Tower:** clouds float above the surface and some carry a chest. Dens are webbed
  hollows underground with 4 Spiders and a chest. The tower stands on the surface (the pause menu says where); on about one
  day in four the Traveling Merchant is at the top. Older saves gain all of these the first time they're loaded, away from
  you and anything you built.
- **Bow:** Wooden Bow (10 wood, workbench) and Arrows (1 wood + 1 stone or gel → 8). Select the bow,
  aim with the mouse and hold left click; arrows fall with gravity.
- **Slime King:** craft a Slime Crown (20 gel + 5 iron, workbench) and use it, or kill enough slimes on a
  surface night and he may show up on his own. He hops, winds up big slams, spawns slimes as he loses
  health and teleports to you if you run. He drops gel, iron, potions, a Slime Trophy (hang it on a wall)
  and Royal Gel, which makes ordinary slimes friendly. Dying (or quitting) mid-fight gives the crown back.
- **Coins:** dropped by monsters (and the Slime King) and found in underground chests. Spend them at NPC shops.
  Torch recipes now give 6 torches (1 wood + 1 gel or coal).
- **Special weapons:** Starfury and Frost Blade are swords that also fire a glowing star / freezing bolt when
  you swing (short cooldown); the Frost Blade's bolt slows enemies. The Wand of Sparking (select it, hold left
  click) shoots bouncing fire sparks and uses the blue Mana bar, which recharges. Bombs (select, click to throw,
  farther aim = harder throw) explode after 2 seconds, breaking blocks (not bedrock or chests) and hurting
  everything nearby, you included.
- **Shinobi and Rubber gear:** Kunai (6 iron, very fast stabs), Shurikens (2 iron → 8, no workbench), Rubber
  (4 wood + 2 gel → 2), Rubber Fist (6 rubber + 2 iron, a stretchy punch) and Gear 2 Rubber Fist (Rubber Fist + 12 iron +
  4 gel or bones, only after a boss has been beaten: faster, longer, hits up to 3 enemies). The Rasengan uses 20 mana for a close-range multi-hit blast.
- **Shadow Armor:** 12 bones + 15 iron + 4 lenses. 10 defense (Iron has 6), 15% faster running, a bit more jump.
- **Getting around:** Teleport Potion (2 sand + 3 gel + 1 lens) returns you to your bed or spawn. The Grappling Hook
  (6 iron + 2 wood) latches onto solid blocks and pulls you in; jump to let go.
- **Monsters:** Spiders guard the dens, climb walls and leap; Skeletons walk and jump in deep caves and drop coins +
  bones; Zombies roam the surface at night and knock on closed doors.
- **Merchants:** the Traveling Merchant may visit the surface during the day (once per day, leaves after ~3
  minutes or at dusk) and sells the Wand of Sparking, Starfury or Frost Blade, potions, Lanterns and Red Brick.
  The Miner Skeleton turns up deep underground and sells the Bone Pickaxe (fastest pickaxe), torches, bombs
  and arrows. Press F or right-click a merchant to shop. Merchants aren't saved; they come and go.
- **Cheats:** tick "Enable cheats" when creating a world (off by default; stored in that world as
  `cheatsEnabled` and shown as a [CHEATS] badge). In those worlds only, F2 / ~ (or the Cheats button in the
  pause menu) opens a panel with an item spawner, entity spawner (Slime King, Watcher Eye, both merchants,
  every monster; they appear right next to you, a cheat-summoned Eye stays even in daytime),
  God Mode, Noclip / Fly (WASD, Shift for speed), Instant Mine, Set Day / Night and Clear All Enemies.
  In normal worlds the panel can't be opened and every cheat action is refused.
- **Watcher Eye:** Night Eyes fly around the surface at night and drop Lenses. Craft a Suspicious Eye at a
  workbench (6 lenses + 3 iron, or 6 lenses + 10 gel) and use it at night. The Eye flies through blocks,
  hovers above you firing dark bolts, and at half health tears open into a fanged maw for Phase 2: faster,
  with triple dash charges. It leaves at dawn (and gives the Suspicious Eye back). Drops coins, potions,
  lenses and the Optic Staff (a fast laser that pierces up to 5 enemies, 5 mana per shot).
  Boss health scales with the number of players.

- **Controllers:** `gamepad.js` (Gamepad API) reads the sticks and buttons, moves the focus through every menu and has the on-screen keyboard;
  `Pad.attach` in `game.js` says what the buttons do. Options: `cfg.assist`, `cfg.deadzone`, `cfg.prompts`.
- **Full backups:** Settings, Saves puts every world, coin, pet and setting in one file (`backupText`, `checkBackup`, `applyBackup`).
- **Join links:** `games/sandbox/?join=ABCDE` opens the multiplayer screen with that room code filled in.

## Experimental for Windows (desktop/)

The same game as an installable `.exe`, with fullscreen, automatic backups and Discord Rich Presence. See `desktop/README.md`.

## Experimental encyclopedia (games/sandbox/encyclopedia/)

A searchable guide to everything in the game, linked from the Library card, the Experimental title screen and its pause menu.
`sandbox-encyclopedia.txt` is the same guide as a plain text document.

Both files are generated, so don't edit them directly. After changing the game or the guide's text, run:

```
node tools/encyclopedia/build.js
```

Item stats, recipes, mining times, chest loot, shop prices, achievements and monster numbers are read from `game.js`. The rest of the
text is in `tools/encyclopedia/content.js`, and the page layout is in `page.html` next to it. The build stops with an error
if an item in the game has no entry. Pictures and `sprites.png` are screenshots and don't update by themselves.

## Experimental multiplayer

Room codes over a WebSocket room relay that runs on Cloudflare itself (a Durable Object). It needs no
setup from players: no accounts, no TURN servers. It works through home routers and strict school or
office networks because it's an ordinary `wss://` connection to this site on port 443.

- **Hosting:** Title → Multiplayer → pick a name → *Host a saved world* or *Host a new world*, or press Esc in
  any world and choose *Host this world*. You get a 5-character room code (shown in the HUD and the Esc menu,
  with a Copy button). Up to 4 players.
- **Joining:** Title → Multiplayer → type the room code → *Join World*. Leave the name blank for a random
  guest tag.
- **How it works:** the host's browser runs the real world: blocks, chests, doors, time of day, monsters,
  bosses and merchants. It streams updates 20 times a second. Guests move themselves and keep their own
  inventory; their block edits, chest moves and hits are sent to the host, which applies them for everyone.
  Items go straight into inventories, so there are no dropped items to sync. Boss loot goes to every player.
  The host's save remembers each guest's inventory by name; guests never save the host's world.
- **Friendly Fire:** a checkbox on Create World (off by default), saved in the world, and the host can flip
  it in the Esc menu. When on, players hurt and knock back each other with swords, arrows, magic and bombs.
  When off, attacks pass through teammates (your own bombs can still hurt you).
- **Addons:** the hosted world's locked addons apply to everyone in it, whatever a guest has unlocked. Guests get a message when
  that differs from their own Workshop. The host checks guests' inventories and drops items from addons the world doesn't have.
- **Pets and Jukeboxes:** everyone brings their own pet, and the host runs its damage (a guest's pet only says what it hit and with which attack, and the host limits how often). Jukeboxes are in sync for the whole room. Trials are solo.
- **Versions:** `NET_VERSION` in `game.js` is 7. Players on different versions are told to refresh.
- **Cheats:** in a cheat world only the host can open the cheat panel (it can also summon the Watcher Eye).
- **Network:** every player opens one WebSocket to `/api/room` on this site. On Cloudflare that's the Pages
  Function `functions/api/room.js`, which hands the socket to a `RoomHub` Durable Object (one per room code,
  code in `worker/src/index.js`). Locally it's `tools/devserver.py`. Both speak the same small protocol, so
  local, LAN and live play behave the same. The relay only forwards messages between the host and up to 3
  guests; the host's browser still runs the whole game and keeps the save. No outside servers are involved,
  so the CSP only needs `connect-src 'self'`.
- **Singleplayer never connects** to anything. If `/api/room` isn't deployed, Host/Join say exactly that,
  and singleplayer keeps working. If the connection drops mid-game, the host keeps playing offline and guests
  get a message.
- **Free plan limits:** Durable Objects work on the Workers Free plan (100,000 requests a day; incoming
  WebSocket messages count 1/20 each). The host sends one broadcast per update instead of one per guest,
  so that's roughly 14 hours a day of 2-player games, or about 7 hours with 4 players, across all rooms.
  Past the limit, new connections fail until 00:00 UTC; the Workers Paid plan removes it.
- **Keep the host tab visible:** browsers slow down hidden tabs, which would freeze the world for everyone.

- **Day and night:** a full day is 10 minutes. Nights are dark and bring zombies, Night Eyes and red slimes to the
  surface: at most 3 at a time on the first night, 4 on nights 2–3, then 5 (more in Expert and multiplayer).
- **Zoom:** whole-number zoom levels keep pixels crisp; also a slider in the pause menu. Remembered per browser.
- **Saving:** the world saves to localStorage every 20 seconds and when you pause, quit or leave.
  Worlds from every earlier version of the game still load.
- **Seeds:** `games/sandbox/index.html?seed=12345` opens world creation with that seed filled in.
  Text seeds work too.
- **Testing:** adding `?debug=1` exposes a `window.SANDBOX` helper in the browser console
  (create worlds, teleport, set tiles, walls or time, spawn slimes or the boss). Players never see it.
- **Tuning:** jump height, reach, light strength, day length, recipes and difficulty values are tables
  and constants at the top of `game.js`.

## Posting news

Open `news/articles.js`, copy an article block, paste it at the top, edit it, and redeploy.
The instructions are at the top of that file.

## Adding your own game

1. Make `games/<name>/index.html`.
2. Load the helpers:
   ```html
   <script src="../../js/core.js"></script>
   <script src="../common.js"></script>
   ```
3. Use them:
   ```js
   var best = TVWS.getBest('tvws.<name>.best');
   best = TVWS.submitBest('tvws.<name>.best', score);   // saves only if higher
   TVWS.sfx('eat');                                       // click move merge eat die start win over
   TVWS.onSwipe(canvas, { onSwipe: function (dir) {}, onTap: function () {} });
   TVWS.setupNav({ lock: document.getElementById('lock') });
   TVWS.fitCanvas(canvas);
   ```
4. Add it to the `ORIGINALS` list near the top of the script in `hub.html`, and put a 480×300
   picture at `assets/thumbs/<name>.jpg`.

## Imported games

All ten are open source and copied into this site, so nothing loads from anywhere else.
Their Google Analytics, AdSense, Google Fonts, CDN scripts and other outside calls were removed.
Each game folder keeps its original license file.

| Game | Author | License |
|---|---|---|
| Hextris | Logan Engstrom, Garrett Finucane, Noah Moroze, Michael Yang | GPL-3.0 |
| A Dark Room | Doublespeak Games | MPL-2.0 |
| Tower Building | BMQB, Inc. | MIT |
| Radius Raid | Jack Rugile | MIT |
| Breakout | Jake Gordon | MIT |
| Racer | Jake Gordon | MIT |
| Block Drop | Jake Gordon | MIT |
| Dino Run | The Chromium Authors (packaged by wayou) | BSD-3-Clause |
| Astray | wwwtyro | Public domain |
| Floppy Bird | nebez | Apache-2.0 |

Hextris and A Dark Room are GPL / MPL: keep their license files and source as they are if you share the site.

## Security headers

`_headers` gives the site's own pages a strict Content-Security-Policy. `/games/*` gets a slightly
looser one, because Hextris, A Dark Room and Astray need `eval` and some games play audio files.
Both still block every outside server except Cloudflare Web Analytics.

## Test locally

```
cd E:\Claude\thevoiceswontstop
python tools/devserver.py
```

It prints the addresses to open, e.g. http://localhost:8080 on this PC and http://172.16.69.62:8080 on other
devices on your Wi-Fi (allow Python through Windows Firewall the first time). Unlike `python -m http.server`
it applies `_headers` like Cloudflare does, disables caching, and runs the multiplayer room relay at
`/api/room` (same protocol as the live site, works without internet, other devices on your Wi-Fi can join). Options:
`--port 9000`, and `--https` for a self-signed HTTPS server (needs the `openssl` command once, which Git
for Windows includes; the certificate is kept in your user folder, `~/.tvws-devcert`, never in the site;
each device shows a certificate warning the first time). The 404 page only works on Cloudflare.

## Experimental Launcher (launcher/)

A small native Rust launcher: installs, updates, repairs and starts the Windows game. The site serves its version
list and downloads (`launcher/manifest.json`, `launcher/files/`). See `launcher/README.md`.

## Deploy to Cloudflare Pages

Multiplayer needs a Pages Function plus a Durable Object, and the dashboard's drag-and-drop upload doesn't
include Functions. So deploy with Wrangler (Node.js needed; `npx` downloads Wrangler the first time).

**One time: the room relay Worker.**

```
cd E:\Claude\thevoiceswontstop\worker
npx wrangler login
npx wrangler deploy
```

This creates the `tvws-rooms` Worker with the `RoomHub` Durable Object class (SQLite-backed, so it works on
the free plan). It has no public URL of its own (`workers_dev = false`); only the site can reach it.
Redeploy it only when `worker/src/index.js` changes.

**Every time: the site.**

```
cd E:\Claude\thevoiceswontstop
npx wrangler pages deploy
```

`wrangler.toml` in the site folder names the project, uploads this folder, and binds `ROOMS` to `RoomHub`
in `tvws-rooms`. No dashboard clicks are needed. With that file present, Wrangler manages the project's
bindings, so the dashboard shows them read-only. `_routes.json` and `functions/_middleware.js` keep
`functions/`, `worker/`, `tools/`, `desktop/`, the launcher's source and `wrangler.toml` from being served as public files; normal pages
don't run any Function.

First deploy only: if the Pages project doesn't exist yet, Wrangler offers to create it. Then Project →
Custom domains → add `thevoiceswontstop.dev`.

**Check it:** open https://thevoiceswontstop.dev/api/room?probe=1. `{"ok":true}` means multiplayer is wired
up. A 404 means the Functions weren't deployed (you used drag-and-drop). `{"ok":false}` means the `ROOMS`
binding is missing.

## Web Analytics (no cookies)

In the Pages project, go to **Metrics** and click **Enable** under Web Analytics.
Cloudflare adds the tracking script on the next deploy. `_headers` already allows it.

## Link previews

`index.html` points Discord and other apps to `https://thevoiceswontstop.dev/og-image.png`.
Discord caches previews, so if an old one shows up, paste the link with `?v=2` on the end.
