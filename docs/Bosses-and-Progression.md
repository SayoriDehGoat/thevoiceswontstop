---
tags: [experimental, bosses, progression]
updated: 2026-12-13
---

# Bosses and Progression

Source: `games/sandbox/game.js` (bosses from `summonBoss`, trials from `TRIALS`), `bossart.js`, `creatures.js`, `tenart.js`. Back to [[Home]]. Items and pets named here are in [[Systems-and-Content]].

## The path

1. Gear up: wood, stone, iron, then the dungeon.
2. Beat the **Slime King** and the **Watcher Eye** in normal worlds.
3. Pay 500 Piggy Bank coins once for the **Pets menu**, which also opens the trials.
4. Win trials for pets and the transformation.

| Fight | Opens when | Reward |
|---|---|---|
| Slime King | Slime Crown, or by chance at night | Loot, Gear 2 recipe |
| Watcher Eye | Suspicious Eye, at night | Optic Staff, Gear 2 recipe |
| Thragg | Both world bosses beaten | Ragnar |
| Heian-Era Sukuna | Always (Pets menu) | Mahoraga |
| Juubidara & Juubito | The Shinobi Way owned | One of two, see [[#Reward choice]] |
| Awakened Rematch | You own the form or the 10 Tails pet | The other one |

Either world boss unlocks the Gear 2 Rubber Fist recipe in that world.

## World bosses

Difficulty changes health and damage: Expert is x1.8 health, x1.6 damage, x1.25 speed. Each extra player adds health.

### Slime King

| | |
|---|---|
| Health | 700, +50% per extra player |
| Contact damage | 24 |
| Size | 46x32 px |
| Summon | Slime Crown (20 gel, 5 iron), any time of day |
| Comes uninvited | From the 10th surface kill in one night: 15% per kill, 25% on Expert, once a night at most |

- **Pattern:** three hops, a crouch, then one big jump with a slam. The slam does 75% damage to grounded players within 7 tiles.
- **Rage:** below half health he is 1.35x faster.
- **Minions:** at 85% health and every 15% after that, 2 slimes (3 below half health).
- **Teleport:** fades out and reappears near you when stuck or more than 45 tiles away.
- **Loot:** 25 to 40 gel, 12 to 22 iron, 3 to 5 potions, 60 to 90 coins, Royal Gel (slimes become friendly), a trophy. 50% Ninja Armor in The Shinobi Way worlds.

### Watcher Eye

| | |
|---|---|
| Health | 900, +60% per extra player |
| Contact damage | 22 (x1.3 in phase 2) |
| Bolt damage | 16 |
| Size | 40x40 px |
| Summon | Suspicious Eye (6 lenses and 3 iron, or 6 lenses and 10 gel), night only |

- **Phase 1:** hovers about 8 tiles above you, fires a bolt every 1.4 s (40% chance of three), and dashes once after 4 to 5 s.
- **Phase 2, at 50%:** changes for 1.2 s, then moves 1.5x as fast, fires two bolts every 1.0 s and dashes three times in a row.
- **Dawn:** it leaves, and the summoning item comes back to whoever used it.
- **Loot:** 80 to 120 coins, 4 to 6 potions, 3 to 5 lenses, the Optic Staff.

> [!warning] Known mismatch
> The in-game Bestiary (`BEASTS` in `game.js`) lists damage 30 for the Slime King and 24 for the Watcher Eye. The fights use 24 and 22.

## Trials

Solo only, in a closed arena of 92x60 tiles with the floor at row 44. You pick your gear first, and nothing is lost when you lose.

- **Loadout:** up to 4 weapons, one armor, one accessory. Default: Starfury, Wooden Bow, Optic Staff, Rasengan, Shadow Armor, Cloud Boots. A Grappling Hook and 5 Healing Potions are added.
- **Weapons to choose from:** Iron Sword, Starfury, Frost Blade, Kunai, Yuri's Knife, Wooden Bow, Shuriken, Rubber Fist, Gear 2 Rubber Fist, Wand of Sparking, Optic Staff, Rasengan, Bomb. Addon items need the addon.
- **Cutscenes** can be skipped with Space, Esc, a click or A.
- Any pet you own can come, whatever its bond level.

| Boss | Health | Damage | Hitbox |
|---|---|---|---|
| Thragg | 2400 | 30 | 22x56 |
| Heian-Era Sukuna | 3800 | 34 | 28x74 |
| Juubidara | 1300 | 24 | 18x42 |
| Juubito | 1300 | 28 | 18x40 |

### Thragg

Phases at 66% ("HE STOPS HOLDING BACK") and 33% ("NO MORE MERCY"). Speed x1, x1.18, x1.4.

| Attack | What it does | Damage |
|---|---|---|
| Dashes | 2, 3, then 4 to 5 in a chain | 30 |
| Slam | 30% chance: rises, drops on you, sends a wave each way | 34.5 (x1.15), waves 20 |
| Bolts | Spread of three, from phase 2 | 16 |

He is open right after a dive.

### Heian-Era Sukuna

Phases at 66% ("ALL FOUR HANDS") and 42% ("THE SHRINE OPENS"). Speed x1.12, x1.32, x1.5, and 0.12 more below 15% health.

| Attack | What it does | Damage |
|---|---|---|
| Dismantle (`lines`) | 4, 6 or 8 cuts, each shown as a line first. Doubled from phase 2 | 28 |
| Cleave (`rush0`) | 2, 3 or 4 rushes, each with a four-armed strike | 38 |
| Lightning (`bolts`) | 5, 7 or 9 columns walking towards you. Doubled from phase 2 | 30 |
| Flame arrow (`arrow`) | 1, 2 or 3 arrows that burst and leave fire on the floor | 35, fire 14 |
| Plunge (`rise`) | Once, twice from phase 2: drops on you with ground waves and cuts | 40, waves 26, cuts 28 |
| Web (`web`) | From phase 2: nets of 7 slanted cuts, with gaps to stand in | 28 |
| Crescents | From phase 2: flying cuts after Dismantle and Cleave | 26 |

Hitting him too freely builds up `heat`, which drains by 90 a second. Over 190, he drops what he planned and rushes you.

**True Domain Expansion, "THE CRIMSON SHRINE" (phase 3):**

- 1.6 s cast, then 15 s in the domain. It repeats five cut patterns: a star on you, a rain with gaps, two level cuts, a slanted net, and a chain that follows you (24 to 28 damage).
- About 3 health a second of damage that ignores armor, and no natural healing.
- He takes x0.6 damage inside. Deal **460** to shatter it: he is stunned for 4 s and takes x1.5.
- The next domain comes after 26 s if you broke it, else 20 s.

### Juubidara and Juubito

Both at once. **Phase 2** at 60% of their combined health ("THE TEN TAILS STIRS", x1.18 speed). When one falls, the other **rages** (x1.35).

| Boss | Attack | First fight | Damage |
|---|---|---|---|
| Juubidara | Volley | 5 homing orbs, 7 in phase 2 | 17 |
| Juubidara | Ring | 14 orbs, 1 ring then 2 | 16 |
| Juubidara | Rain | 6 rocks, then 8 | 22 |
| Juubito | Warp and dash | 2 times, then 3 | 28 |
| Juubito | Orbs | Fan of 5 | 17 |

Juubidara keeps his distance. Juubito comes to you.

## Reward choice

The first win opens a screen titled **CHOOSE YOUR REWARD** (`#reward` in `index.html`):

| Button in the game | Also called | You get |
|---|---|---|
| **Ten-Tails Jinchuriki Transformation Mode** | Ascended Sage Transformation Mode | `pets.vessel`: the form, on `R` |
| **Ten-Tails Companion Pet** | Mini Ten-Tails Companion Pet | `pets.owned` gains `tails`, plus the 10 Tails Summoning Jutsu on `G` |

> [!note] Names
> "Ascended Sage…" and "Mini Ten-Tails…" are planning names. The game doesn't use them anywhere.

The open choice is stored as `pets.due`, so closing the game doesn't lose it.

```mermaid
flowchart LR
  A["The Shinobi Way owned"] --> B["Beat Juubidara & Juubito"]
  B --> C{"Choose your reward"}
  C -->|Form| D["Jinchuriki Mode"]
  C -->|Pet| E["The 10 Tails"]
  D --> F["Awakened Rematch"]
  E --> F
  F --> G["Win: you get the other one"]
  G -->|"fight again any time,<br/>no new reward"| F
```

## Awakened Rematch

The same arena, but `world.rematch` is on from the start. Constants: `REMATCH = { hp: 1.5, hot: 1.22, dmg: 1.15 }`.

- 1950 health each, 1.22x faster, 1.15x contact damage (28 and 32), and the phase 2 attack counts from the first second.
- Both keep closer.
- They take turns with **specials**. The first is ready after 9 s or 4 s, then every 9.5 s, or 6 s in rage.

| Boss | Special | What it does | Damage |
|---|---|---|---|
| Juubidara | Meteor | 1.35 s warning, gravity pulls you down, then shock waves and 4 rocks | 40, waves 20, rocks 16 |
| Juubidara | Beam | A thin line, then a beam that turns after you for 1.9 s, with loose orbs | 26, orbs 16 |
| Juubito | Barrage | 4 warp-dashes (5 in rage) with fans of 3 orbs, then rises and smashes down: 5 rocks and waves | Orbs 16, smash 38, waves 20, rocks 16 |

After the barrage Juubito is **spent** for 1 s: the best moment to hit him. The title and gear screen say REMATCH, and Discord shows "Awakened Rematch" ([[Multiplayer-and-Infra#Discord Rich Presence]]).

## Ten-Tails Jinchuriki Mode

Constants: `FORM = { speed: 1.35, dmg: 1.35, orbs: 6, regrow: 1.1, ultCharge: 0.7, ultCd: 12 }`.

| | |
|---|---|
| Change | `R`, controller L3. Works in every world, no time limit. Dying ends it |
| Bonus | 35% faster, 35% more damage to monsters, flight |
| Orbs | 6. One grows back every 1.1 s, 35% faster with the 10 Tails pet out |
| Ranged attacks | Each also throws a homing orb, 20 to 24 damage |
| Block | Hold `C`. Each hit costs an orb instead of health |
| Ultimate | `V`, controller R3. Needs all six orbs, 12 s cooldown |

**Ultimate:** press once. The orbs gather for 0.7 s, then fly where you aim and burst: 10 hits of 26 to 30 in a 4.5 tile radius. Players take 45, only with Friendly Fire on. It never breaks blocks. A stun or bind while charging cancels it and you keep the orbs.

## Sprite layout

The duo, the form and the Ten-Tails pet use the same pipeline: **8 frames, each an 84x86 canvas, facing right**. The game mirrors them, caches them, and draws auras and orbs itself, so frames must not include those.

| Frame | Bosses (`bossart.js`) | Form (`drawPlayerTransformed`) | Pet (`drawTenTailsPet`) |
|---|---|---|---|
| 0 | Idle | Idle | Idle |
| 1 | Idle | Idle | Idle |
| 2 | Dash | Fly forward | Move |
| 3 | Rise | Rise | Rise |
| 4 | Dive | Sink | Sink |
| 5 | Wind-up | Block | Charge |
| 6 | Strike | Melee hit | Tail strike |
| 7 | Cast | Ranged attack | Energy shot |
| Anchor | Chest on the middle of the hitbox | Centre x 42, feet y 83 | Centre x 42, y 43 |

- `window.BossArt` is Juubito and `window.BossArt2` is Juubidara. If either is missing, the game draws a simpler stand-in (`FOE_TEX`).
- `tenart.js` has both hooks, but **they return `null`**, so stand-ins are used: your own character with an aura, and a small 10 Tails. To add art, paste it between the markers in that file and assign the two functions.
- Thragg and Sukuna are drawn in `creatures.js` in their own sizes, not 84x86.
- `FACE_AT` says where each face is, for the speech bubbles.
