---
tags: [experimental, systems, content]
updated: 2026-12-13
---

# Systems and Content

Source: `games/sandbox/game.js`. The block, item, recipe, monster and loot tables were read from the code by a script. Back to [[Home]]. Boss fights are in [[Bosses-and-Progression]].

## World basics

| | |
|---|---|
| Tile | 16 px |
| Simulation | 60 steps a second |
| Movement | Gravity 1500, top fall speed 720, run 135, jump 475 (px and seconds) |
| Reach | 6.5 tiles |
| Player | 100 health, 40 mana, 0.8 s of safety after a hit, healing after 5 s |
| Day | 600 s, starts at 7:30 AM |
| Chest | 24 slots |

**Sizes**

| Size | Tiles | Needs |
|---|---|---|
| Tiny | 400 x 200 | Features+ |
| Small | 600 x 240 |  |
| Medium | 1000 x 320 |  |
| Large | 1600 x 400 |  |
| Huge | 2400 x 500 | Features+ |

**Difficulties**

| Difficulty | Health | Damage | Speed | Spawns | Extra |
|---|---|---|---|---|---|
| Classic | x1 | x1 | x1 | x1 |  |
| Expert | x1.8 | x1.6 | x1.25 | x1.5 | +1 gel, 35% double ore |
| Hardcore | x1 | x1 | x1 | x1 | Dying deletes the world |

**Custom worlds** (Features+): ore 25 to 300%, loot chests 0 to 300%, trees 0 to 300%, day speed 25 to 400%, hills 0 to 200%, and switches for dungeon, mineshafts, Wizard Tower, Spider Dens, clouds and water. Presets are one line starting with `EXP1`.

## World regions

> [!note] No biome system
> The code has no biomes such as desert or snow. These are the places the generator builds.

| Region | Where | What's there |
|---|---|---|
| Surface | Ground level | Grass, trees, sand patches, lakes, cave mouths |
| Clouds | 14 to 26 tiles up | Cloud Block islands, a chest on about 1 in 3 |
| Wizard Tower | Surface, one per world | Three floors, safe inside. The merchant opens there on about 1 day in 4, 8 AM to 5 PM |
| Caves | 14 tiles down and below | Coal, iron from 28, chests. Large caverns from 35. Pools |
| Spider Dens | 30 to 110 down | Webs, 4 Spiders, a chest |
| Mineshafts | 45 and below | 2 or 3 levels, a chest on each, few monsters |
| Dungeon | Deep, far left or right, 66x36 tiles | 7 Skeleton guards with 56 health, 2 iron chests, the Dungeon Chest with the Rasengan |
| Bedrock | Bottom 3 or 4 rows | Can't be broken |
| The Moon | Own map, 540x180 | Third of normal gravity, 90 s of air, Moonstone, huts, a moon base. Needs the addon and 5 coal a trip. The way home is free |
| Trial arenas | Own map, 92x60 | See [[Bosses-and-Progression#Trials]] |

**Events:** Blood Moon on about 1 night in 6 from night 3. Miner Skeleton below 40 tiles. Traveling Merchant between 8 AM and 3 PM.

## Blocks

Tier is the pickaxe needed: 0 hands, 1 wood, 2 stone, 3 iron or bone. Hardness divided by the tool's speed is the time in seconds.

| Id | Block | Solid | Hardness | Tier | Drops |
|---|---|---|---|---|---|
| 0 | `AIR` | No | 0 | 0 |  |
| 1 | `GRASS` | Yes | 0.35 | 0 | Dirt |
| 2 | `DIRT` | Yes | 0.35 | 0 | Dirt |
| 3 | `STONE` | Yes | 0.9 | 1 | Stone |
| 4 | `SAND` | Yes | 0.3 | 0 | Sand |
| 5 | `LOG` | No | 0.6 | 0 | Wood |
| 6 | `PLANKS` | Yes | 0.5 | 0 | Wood |
| 7 | `LEAVES` | No | 0.12 | 0 | Leaves |
| 8 | `COAL` | Yes | 1.1 | 1 | Coal |
| 9 | `IRON` | Yes | 1.4 | 2 | Iron Ore |
| 10 | `TORCH` | No | 0.05 | 0 | Torch |
| 11 | `BEDROCK` | Yes | Unbreakable |  |  |
| 12 | `PLATFORM` | Platform | 0.2 | 0 | Wood Platform |
| 13 | `WORKBENCH` | Platform | 0.4 | 0 | Workbench |
| 14 | `DOOR_CT` | Yes | 0.4 | 0 | Wooden Door |
| 15 | `DOOR_CB` | Yes | 0.4 | 0 | Wooden Door |
| 16 | `DOOR_OT` | No | 0.4 | 0 | Wooden Door |
| 17 | `DOOR_OB` | No | 0.4 | 0 | Wooden Door |
| 18 | `CHEST` | Platform | 0.5 | 0 | Wooden Chest |
| 19 | `TROPHY` | No | 0.3 | 0 | Slime Trophy |
| 20 | `LANTERN` | No | 0.2 | 0 | Lantern |
| 21 | `RED_BRICK` | Yes | 0.8 | 0 | Red Brick |
| 22 | `DUNGEON_BRICK` | Yes | 2.4 | 3 | Dungeon Brick |
| 23 | `IRON_CHEST` | Platform | 0.8 | 0 | Iron Chest |
| 24 | `DUNGEON_CHEST` | Platform | 1 | 0 | Dungeon Chest |
| 25 | `CLOUD` | Yes | 0.2 | 0 | Cloud Block |
| 26 | `WEB` | No | 0.25 | 0 | Spiderweb |
| 27 | `BED_L` | No | 0.4 | 0 | Bed |
| 28 | `BED_R` | No | 0.4 | 0 | Bed |
| 29 | `SAPLING` | No | 0.1 | 0 | Sapling |
| 30 | `TOWER_BRICK` | Yes | 1.2 | 1 | Tower Brick |
| 31 | `PIGGY` | No | 0.5 | 0 | Piggy Bank |
| 32 | `RAIL` | No | 0.2 | 0 | Mine Rail |
| 33 | `BEAM` | No | 0.5 | 0 | Wood |
| 34 | `JUKEBOX` | Platform | 0.5 | 0 | Jukebox |
| 35 | `WATER` | No | Unbreakable | 0 |  |
| 36 | `MOON_DUST` | Yes | 0.35 | 0 | Moon Dust |
| 37 | `MOON_ROCK` | Yes | 1 | 1 | Moon Rock |
| 38 | `MOONSTONE` | Yes | 1.5 | 2 | Moonstone |
| 39 | `MOON_PANEL` | Yes | 1 | 1 | Moon Panel |
| 40 | `ROCKET` | No | 1.2 | 0 | Rocket |
| 41 | `PET_HOUSE` | No | 0.5 | 0 | Pet House |

**Walls:** 1 dirt, 2 stone, 3 wood, 4 brick, 5 dungeon, 6 tower, 7 mine, 8 moon rock, 9 hull. Monsters don't appear in front of walls you built.

## Weapons and tools

Damage is the base number. Most hits add 2 to 6 at random.

| Item | Id | Kind | Damage | Cooldown (s) | Mana | Notes | Addon |
|---|---|---|---|---|---|---|---|
| Wooden Bow | `bow` | bow | 10 | 0.45 |  |  |  |
| Bomb | `bomb` | throw | 45 |  |  |  |  |
| Shuriken | `shuriken` | throw | 11 | 0.2 |  |  |  |
| Rubber Fist | `rubber_fist` | fist | 20 | 0.46 |  | reaches 8 tiles |  |
| Gear 2 Rubber Fist | `gear2_fist` | fist | 28 | 0.32 |  | goes through enemies, reaches 13 tiles |  |
| Rasengan | `rasengan` | magic | 16 | 0.75 | 20 |  |  |
| Grappling Hook | `grapple` | hook |  |  |  | reaches 20 tiles |  |
| Wand of Sparking | `wand_sparking` | wand | 9 | 0.28 | 5 |  |  |
| Optic Staff | `optic_staff` | wand | 33 | 0.32 | 5 | beam |  |
| Wood Pickaxe | `wood_pick` | pick | 5 | 0.4 |  | tier 1, digs x1 |  |
| Stone Pickaxe | `stone_pick` | pick | 6 | 0.38 |  | tier 2, digs x1.5 |  |
| Iron Pickaxe | `iron_pick` | pick | 8 | 0.36 |  | tier 3, digs x2.2 |  |
| Bone Pickaxe | `bone_pick` | pick | 10 | 0.34 |  | tier 3, digs x3.2 |  |
| Wood Sword | `wood_sword` | sword | 8 | 0.36 |  |  |  |
| Stone Sword | `stone_sword` | sword | 12 | 0.32 |  |  |  |
| Iron Sword | `iron_sword` | sword | 17 | 0.28 |  |  |  |
| Kunai | `kunai` | sword | 9 | 0.15 |  | stabs |  |
| Starfury | `starfury` | sword | 18 | 0.3 |  | drops a star (16 to 19) |  |
| Yuri's Knife | `yuri_knife` | sword | 15 | 0.1 |  | stabs | DDLC+ |
| Frost Blade | `frost_blade` | sword | 20 | 0.3 |  | frost bolt (14 to 17) |  |
| Lunar Blade | `lunar_blade` | sword | 25 | 0.28 |  | frost bolt (14 to 17) | To the Moon and Back! |

Bare hands do 4. Bombs do 45 in a 4 tile blast and don't break Dungeon Brick.

## Armor and accessories

One armor and one accessory at a time. Each point of defense takes 1 off every hit, down to 1.

| Item | Id | Slot | Effect | Addon |
|---|---|---|---|---|
| Wood Armor | `wood_armor` | armor | 2 defense |  |
| Iron Armor | `iron_armor` | armor | 6 defense |  |
| Shadow Armor | `shadow_armor` | armor | 10 defense, run x1.15, jump x1.08 |  |
| Ninja Armor | `ninja_armor` | armor | 8 defense, run x1.25, jump x1.1 | The Shinobi Way |
| Space Suit | `space_suit` | armor | 9 defense, endless air | To the Moon and Back! |
| Moon Boots | `moon_boots` | accessory | jump height x1.6, slow fall | To the Moon and Back! |
| Pilot Helmet | `pilot_helmet` | accessory | run x2 |  |
| Monika's Ribbon | `monika_ribbon` | accessory | +50 health, +50 mana | DDLC+ |
| Yuri's Pen | `yuris_pen` | accessory | survives one killing blow, then Frenzy; 5 min wait |  |
| Cloud Boots | `cloud_boots` | accessory | jump height x1.2, double jump |  |
| Amulet of Sparking | `amulet_sparking` | accessory | +50 mana |  |

## Other items

| Item | Id | Kind | Notes | Addon |
|---|---|---|---|---|
| Dirt | `dirt` | block |  |  |
| Stone | `stone` | block |  |  |
| Wood | `wood` | block |  |  |
| Sand | `sand` | block |  |  |
| Leaves | `leaves` | block |  |  |
| Coal | `coal` | block |  |  |
| Iron Ore | `iron` | block |  |  |
| Torch | `torch` | block |  |  |
| Wood Platform | `platform` | block |  |  |
| Workbench | `workbench` | block |  |  |
| Wooden Door | `door` | block |  |  |
| Wooden Chest | `chest` | block |  |  |
| Slime Trophy | `trophy` | block |  |  |
| Lantern | `lantern` | block |  |  |
| Red Brick | `red_brick` | block |  |  |
| Dungeon Brick | `dungeon_brick` | block |  |  |
| Iron Chest | `iron_chest` | block |  |  |
| Dungeon Chest | `dungeon_chest` | block |  |  |
| Cloud Block | `cloud` | block |  |  |
| Spiderweb | `spiderweb` | block |  |  |
| Bed | `bed` | block |  |  |
| Sapling | `sapling` | block |  |  |
| Tower Brick | `tower_brick` | block |  |  |
| Piggy Bank | `piggy_bank` | block |  |  |
| Mine Rail | `rail` | block |  |  |
| Jukebox | `jukebox` | block | Plays any theme you have found. |  |
| Bucket | `bucket` | bucket | Right-click water to fill it. |  |
| Water Bucket | `water_bucket` | block | Pours out one block of water. |  |
| Moon Dust | `moon_dust` | block |  | To the Moon and Back! |
| Moon Rock | `moon_rock` | block |  | To the Moon and Back! |
| Moonstone | `moonstone` | block |  | To the Moon and Back! |
| Moon Panel | `moon_panel` | block |  | To the Moon and Back! |
| Rocket | `rocket` | block | Stand it under open sky and open it to launch. 5 Coal a trip; the way home is free. | To the Moon and Back! |
| Wood Wall | `wood_wall` | wall |  |  |
| Stone Wall | `stone_wall` | wall |  |  |
| Dungeon Wall | `dungeon_wall` | wall |  |  |
| Tower Wall | `tower_wall` | wall |  |  |
| Hull Wall | `hull_wall` | wall | Keeps the air in on the Moon. | To the Moon and Back! |
| Coin | `coin` | coin |  |  |
| Gel | `gel` | material |  |  |
| Pet House | `pet_house` | block |  |  |
| Cloth | `cloth` | material |  |  |
| Bone | `bone` | material |  |  |
| Healing Potion | `potion` | potion | heals 50 |  |
| Fishing Rod | `fishing_rod` | rod | Click to cast into water. Click again when the float dips. |  |
| Bass | `bass` | potion | heals 12, wait 8 s |  |
| Trout | `trout` | potion | heals 18, wait 8 s |  |
| Glow Eel | `glow_eel` | potion | heals 20, gives 50 mana, wait 10 s |  |
| Cooked Fish | `cooked_fish` | potion | heals 40, wait 12 s |  |
| Golden Carp | `golden_carp` | crate | Right-click to trade it for coins. |  |
| Wooden Crate | `wood_crate` | crate | Right-click to open it. |  |
| Iron Crate | `iron_crate` | crate | Right-click to open it. |  |
| Old Boot | `old_boot` | material |  |  |
| Stardust | `stardust` | material |  | To the Moon and Back! |
| Teleport Potion | `tele_potion` | tele |  |  |
| Rubber | `rubber` | material |  |  |
| Rope | `rope` | material |  | DDLC+ |
| Hanging Rope | `hanging_rope` | rope | Sends a merchant or another player back to their spawn point. | DDLC+ |
| Summoning Scroll | `summon_scroll` | scroll | Right-click to call an ally you have defeated before. | The Shinobi Way |
| Arrow | `arrow` | ammo |  |  |
| Slime Crown | `slime_crown` | summon |  |  |
| Suspicious Eye | `suspicious_eye` | summon |  |  |
| Lens | `lens` | material |  |  |
| Royal Gel | `royal_gel` | trinket |  |  |

## Recipes

| Makes | Needs | Workbench | Condition |
|---|---|---|---|
| Torch x6 | 1 Wood, 1 Gel |  |  |
| Torch x6 | 1 Wood, 1 Coal |  |  |
| Wood Platform x2 | 1 Wood |  |  |
| Workbench | 10 Wood |  |  |
| Healing Potion | 3 Gel, 1 Sand |  |  |
| Arrow x8 | 1 Wood, 1 Stone |  |  |
| Arrow x8 | 1 Wood, 1 Gel |  |  |
| Shuriken x8 | 2 Iron Ore |  |  |
| Rubber x2 | 4 Wood, 2 Gel |  |  |
| Teleport Potion | 2 Sand, 3 Gel, 1 Lens |  |  |
| Cloth | 3 Spiderweb |  |  |
| Rope x3 | 1 Cloth |  | DDLC+ |
| Rope x2 | 6 Leaves |  | DDLC+ |
| Hanging Rope | 15 Rope |  | DDLC+ |
| Cooked Fish | 1 Bass, 1 Coal |  |  |
| Cooked Fish | 1 Trout, 1 Coal |  |  |
| Rubber | 2 Old Boot |  |  |
| Fishing Rod | 8 Wood, 1 Cloth | Yes |  |
| Bucket | 4 Iron Ore | Yes |  |
| Wooden Door | 6 Wood | Yes |  |
| Bed | 5 Wood, 3 Cloth | Yes |  |
| Pet House | 1 Bed, 2 Cloth, 10 Wood | Yes |  |
| Wooden Chest | 8 Wood, 2 Stone | Yes |  |
| Piggy Bank | 8 Iron Ore | Yes |  |
| Jukebox | 12 Wood, 4 Iron Ore | Yes |  |
| Mine Rail x6 | 1 Iron Ore, 1 Wood | Yes |  |
| Wood Wall x4 | 1 Wood | Yes |  |
| Stone Wall x4 | 1 Stone | Yes |  |
| Wooden Bow | 10 Wood | Yes |  |
| Wood Pickaxe | 8 Wood | Yes |  |
| Wood Sword | 7 Wood | Yes |  |
| Stone Pickaxe | 3 Wood, 12 Stone | Yes |  |
| Stone Sword | 2 Wood, 10 Stone | Yes |  |
| Iron Pickaxe | 3 Wood, 12 Iron Ore | Yes |  |
| Iron Sword | 2 Wood, 10 Iron Ore | Yes |  |
| Kunai | 6 Iron Ore | Yes |  |
| Grappling Hook | 6 Iron Ore, 2 Wood | Yes |  |
| Rubber Fist | 6 Rubber, 2 Iron Ore | Yes |  |
| Gear 2 Rubber Fist | 1 Rubber Fist, 12 Iron Ore, 4 Gel | Yes | a world boss beaten |
| Gear 2 Rubber Fist | 1 Rubber Fist, 12 Iron Ore, 4 Bone | Yes | a world boss beaten |
| Wood Armor | 30 Wood | Yes |  |
| Iron Armor | 5 Wood, 20 Iron Ore | Yes |  |
| Shadow Armor | 12 Bone, 15 Iron Ore, 4 Lens | Yes |  |
| Pilot Helmet | 1 Shadow Armor, 2 Lens, 6 Dungeon Brick | Yes |  |
| Cloud Boots | 6 Rubber, 20 Cloud Block | Yes |  |
| Monika's Ribbon | 15 Cloth | Yes | DDLC+ |
| Yuri's Knife | 12 Iron Ore, 1 Yuri's Pen | Yes | DDLC+ |
| Ninja Armor | 25 Iron Ore | Yes | The Shinobi Way |
| Summoning Scroll | 15 Cloth | Yes | The Shinobi Way |
| Rocket | 30 Iron Ore, 8 Rubber, 2 Lens, 10 Coal | Yes | To the Moon and Back! |
| Space Suit | 8 Cloth, 15 Iron Ore, 6 Rubber | Yes | To the Moon and Back! |
| Moon Panel x8 | 8 Moon Rock, 1 Moonstone | Yes | To the Moon and Back! |
| Hull Wall x4 | 1 Moon Panel | Yes | To the Moon and Back! |
| Moon Boots | 14 Moonstone, 8 Stardust | Yes | To the Moon and Back! |
| Lunar Blade | 18 Moonstone, 12 Stardust, 6 Iron Ore | Yes | To the Moon and Back! |
| Slime Crown | 20 Gel, 5 Iron Ore | Yes |  |
| Suspicious Eye | 6 Lens, 3 Iron Ore | Yes |  |
| Suspicious Eye | 6 Lens, 10 Gel | Yes |  |

## Loot

Chance per chest, then the amount. Chests never refill.

| Chest | Contents |
|---|---|
| Wooden chest | always 12 to 45 Coin; 60% 1 to 3 Healing Potion; 30% 1 to 2 Teleport Potion; 50% 10 to 24 Shuriken; 60% 15 to 40 Arrow; 40% 2 to 5 Rubber; 45% 4 to 12 Iron Ore; 50% 6 to 14 Torch; 30% 4 to 10 Gel; 20% 2 to 5 Bomb; 20% one of Starfury / Frost Blade / Kunai / Wooden Bow / Grappling Hook |
| Iron chest | always 35 to 90 Coin; 80% 2 to 4 Healing Potion; 50% 1 to 3 Teleport Potion; 65% 20 to 40 Shuriken; 60% 25 to 50 Arrow; 50% 3 to 8 Rubber; 70% 8 to 18 Iron Ore; 35% 3 to 8 Bomb; 25% 1 to 2 Lens; 65% one of Starfury / Frost Blade / Kunai / Rubber Fist / Grappling Hook / Wand of Sparking |
| Dungeon Chest | always 1 Rasengan; always 120 to 200 Coin; always 3 to 5 Healing Potion; always 2 to 4 Teleport Potion; always 14 to 22 Iron Ore; always 8 to 14 Bone; always 6 to 8 Rubber; always 6 to 10 Gel; always 2 to 4 Lens; 50% 1 Shadow Armor; 35% 1 Yuri's Pen |
| Spider Den | always 40 to 90 Coin; always 6 to 12 Spiderweb; 70% 1 to 3 Healing Potion; 50% 1 to 2 Teleport Potion; 40% 2 to 4 Cloth; 50% 8 to 16 Iron Ore; 50% 15 to 30 Shuriken; 35% 1 to 2 Lens; 20% 1 Yuri's Pen; 35% one of Kunai / Rubber Fist / Grappling Hook / Wand of Sparking |
| Cloud | always 25 to 70 Coin; always 10 to 20 Cloud Block; 60% 1 to 2 Teleport Potion; 60% 1 to 3 Healing Potion; 50% 2 to 5 Rubber; 35% 1 Cloud Boots; 15% 1 Starfury |
| Wizard Tower | always 30 to 60 Coin; always 1 to 2 Teleport Potion; 80% 1 to 3 Healing Potion; 60% 1 to 2 Lens; 50% 2 to 4 Sapling; 40% 8 to 16 Torch |
| Mineshaft | always 30 to 75 Coin; always 8 to 18 Iron Ore; 80% 6 to 14 Coal; 70% 8 to 20 Mine Rail; 70% 6 to 14 Torch; 60% 1 to 3 Healing Potion; 40% 3 to 7 Bomb; 30% 1 to 2 Teleport Potion; 25% one of Iron Pickaxe / Grappling Hook / Kunai / Rubber Fist |

DDLC+ worlds add a 70% chance of 3 to 8 Rope to each of these chests.

**Merchants**

| Merchant | Sells (coins) |
|---|---|
| Traveling Merchant | Wand of Sparking (60), Starfury or Frost Blade (110), Healing Potion x2 (12), Lantern (10), Red Brick x25 (10) |
| The same, at the Wizard Tower | Amulet of Sparking (75), plus the list above |
| Miner Skeleton | Bone Pickaxe (75), Torch x12 (4), Bomb x5 (15), Arrow x25 (6) |

## Monsters

| Monster | Health | Damage | Where | Drops |
|---|---|---|---|---|
| Green Slime | 16 | 8 | Surface | 1 to 2 Gel, 60%: 1 coin |
| Blue Slime | 26 | 12 | Caves | 1 to 2 Gel, 60%: 1 to 3 coins |
| Red Slime | 34 | 15 | Surface at night, from night 2 | 2 to 3 Gel, 60%: 2 to 4 coins |
| Spider | 30 | 12 | Spider Dens, mineshafts | 1 to 2 Spiderweb, 2 to 5 coins |
| Zombie | 40 | 13 | Surface at night, mineshafts | 2 to 6 coins |
| Skeleton | 45 | 14 | Below 50 tiles, the dungeon | 1 to 3 Bone, 4 to 10 coins |
| Night Eye | 28 | 14 | Surface at night | 75%: 1 to 2 Lens; 1 to 3 coins |
| Moon Crawler | 62 | 16 | The Moon | 4 to 9 coins, 60% Stardust, 40% Moonstone |
| Drifter | 46 | 14 | The Moon | 1 to 2 Stardust, 3 to 7 coins |

Expert changes health, damage and speed. Bosses: [[Bosses-and-Progression]].

## Pets

Unlocked once for all worlds, one out at a time. The Pets menu costs 500 Piggy Bank coins. Worlds can be made with pets disabled.

| Pet | Key | How to get it | What it does |
|---|---|---|---|
| Ragnar | `ragnar` | Beat Thragg, after both world bosses | Bite 15 to 19, two claws 9 to 12, pounce 22 to 28, tail sweep 14 to 18 |
| The Grim Reaper | `reaper` | Defeat all 7 standard enemies, then 100 coins | Every 10 to 15 s: kills a normal enemy, or 10% of a boss's full health |
| The 10 Tails | `tails` | Reward for Juubidara & Juubito, or the Rematch | Tail 12 to 16, energy shot 10 to 14, 5 extra mana a second, and the jutsu below |
| Mahoraga | `mahoraga` | Beat Heian-Era Sukuna | Cuts 11 to 14, cleave 18 to 22, takes hits for you. 260 health |

**Mahoraga's wheel:** when you drop below 20% health, it adapts for 10 s: double damage and speed, and nothing hurts it. Then 60 s of waiting. At 0 health it kneels for 10 s and comes back.

**10 Tails Summoning Jutsu** (`G`): the full-size beast for 15 s, then 60 s from the call until the next.

| Attack | Damage | Times |
|---|---|---|
| Tail strikes | 34 to 42, three tails | 3 |
| Ground slam | 55 to 65 | 2 |
| Claw sweep | 60 to 70 | 2 |
| Tailed Beast Bomb | 150 to 170, 8 tile radius | 2 |

**Bond:** +1 for every 10 s together and for every hit (+8 for the Reaper). It never changes damage.

| Level | Points | Perk |
|---|---|---|
| 1 | 0 | Needs a Pet House in the world |
| 2 | 60 | Spark trail |
| 3 | 180 | No Pet House needed |
| 4 | 400 | Glowing aura |
| 5 | 800 | Golden aura and orbiting stars |

## Workshop

Paid with coins from a Piggy Bank, one balance for all worlds. Coins only go in. Worlds with cheats can't pay in. **A world keeps the addons it was created with, for good.**

| Addon | Key | Price | Adds |
|---|---|---|---|
| DDLC+ | `ddlc` | 1000 | Rope and the Hanging Rope, Monika's Ribbon, and Yuri's Knife. |
| Features+ | `features` | 100 | Character customization in Settings, the Tiny and Huge world sizes, and Custom World Creation. |
| The Shinobi Way | `shinobi` | 1500 | Ninja Armor, a dash (5 mana), and the Summoning Scroll. |
| To the Moon and Back! | `moon` | 1200 | Build a rocket and fly to the Moon: low gravity, craters, Moonstone caves, an old moon base and things that live there. Plus the Space Suit, Moon Boots and the Lunar Blade. |

**The Shinobi Way** also gives a dash (Shift, 5 mana) and opens the Juubidara & Juubito trial. **Summoning Scroll allies:**

| Ally | Health | Damage |
|---|---|---|
| Green Slime | 70 | 9 |
| Blue Slime | 90 | 12 |
| Red Slime | 110 | 15 |
| Spider | 100 | 15 |
| Zombie | 150 | 16 |
| Skeleton | 160 | 19 |
| Night Eye | 90 | 14 |
| Slime King | 320 | 28 |
| Watcher Eye | 280 | 30 |

## Controls

Rebindable, up to three keys each. `1` to `9`, `Esc` and the mouse are fixed.

| Action | Keyboard | Controller (Xbox) |
|---|---|---|
| Move | `A` `D`, arrows | Left stick, D-pad |
| Aim | Mouse | Right stick |
| Jump, rise | `Space` `W` `Up` | A |
| Drop, dive | `S` `Down` | Stick down |
| Use selected item | Left click | RT |
| Place, open, drink | Right click | LT |
| Use nearest | `F` | X |
| Craft and items | `E` `Tab` | Y |
| Hotbar | `1` to `9`, wheel | LB, RB |
| Grappling Hook | `Q` | B, or View+B in Shinobi worlds |
| Dash (Shinobi) | `Left Shift` | B |
| Quick heal | `H` | View+A |
| Teleport Potion | `T` | View+Y |
| 10 Tails Jutsu | `G` | View+X |
| Ten-Tails form | `R` | L3 |
| Block in the form | `C` | LT |
| Ultimate | `V` | R3 |
| Map | `M` | View |
| Zoom | `[` `]`, `-` `=` | View+LB, View+RB |
| Mute | `N` | |
| Settings | `O` | |
| FPS | `F3` | |
| Cheats, in cheat worlds | `F2` `~` | |
| Pause | `Esc` | Menu |
| Fullscreen, desktop app | `F11` | |

**Controller settings:** deadzone 5 to 45 (standard 18), aim assist, button pictures (auto, Xbox, PlayStation, keyboard). Text boxes open an on-screen keyboard. Code: `gamepad.js`.

## Achievements and music

**39 achievements**, shared by all worlds.

| Group | Achievements |
|---|---|
| Beginnings | Timber!, Bench Press, Strike Iron, Serious Digging, Suited Up, A Place to Wake Up, Still Here |
| Exploration | End of the Line, Pointy Hat Required, Head in the Clouds, Going Down, Uninvited Guest, Finders Keepers, Red Night, Gone Fishing, Midas Scales, One Small Step, World Builder |
| Battle | First Splat, Field Guide, Dethroned, Staring Contest, Conqueror, Conquered, Two Against You, Regicide, Barehanded Optional |
| Coins and home | Fair Trade, Feed the Pig, Nest Egg, Swine Dining, Some Assembly Required, Full Shelf, House Band, The Whole Album |
| Company | Better Together, Good Company, Grim Discount, Cover Your Ears, What Goes Around, Full House |

**Jukebox themes:** Green Hills, Quiet Stars, Hearth and Planks, Above the Clouds, Blood Moon, Deep Water, Brick and Bone, Crown and Eye, The Conqueror, Ten-Tailed Storm, First Light, Still Water, End of the Line, One Sixth, It Never Blinks, Malevolent Shrine.

## Saves and backups

**Where:** localStorage, all keys starting with `tvws.sandbox.`. In the desktop app that sits inside `%APPDATA%\Experimental\`, see [[Home#Save and data paths]].

| Key | Contents |
|---|---|
| `worlds` | List of worlds, at most 30 |
| `world.<id>` | One save per world |
| `global` | Piggy Bank coins and owned addons |
| `pets` | `owned`, `on`, `open`, `bond`, `vessel` (the form), `due` (open reward choice) |
| `progress` | Achievements, Bestiary, jukebox themes |
| `loadout` | Trial gear |
| `look`, `settings`, `name`, `mute`, `zoomTiles`, `map`, `mapSeen` | Looks and settings |
| `save` | Old single slot, moved into the list on first start |

**World save, `SAVE_VERSION` 8:** size, seed, rules, spawn, `tiles`, `walls` and `seen` (run-length encoded), player, inventory, hotbar, armor, accessory, bed, chests, the Moon, and guests' inventories. `world.structs` (1 to 4) says which structure batches a world has, so old worlds get the newer ones added.

**Files**

| Kind | `format` | Limit |
|---|---|---|
| One world | `tvws-sandbox-world`: `{format, exported, save}` | 16 MB |
| Everything | `tvws-experimental-backup`: `{format, v: 1, made, data}` | 64 MB |

A restore checks the whole file first, and then replaces everything or nothing.

**Automatic backups** (desktop only): in `%APPDATA%\Experimental\backups\`, every 5 minutes of play, on pause and on quit. The newest 10 stay, plus one a day for a week. A backup made before a restore ends in `-kept`.

**When changing the save format:** raise `SAVE_VERSION`, keep loading older saves, and never drop a field without moving it. Multiplayer has its own number: [[Multiplayer-and-Infra#NET_VERSION rules]].
