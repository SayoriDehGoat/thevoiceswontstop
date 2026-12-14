/*
 * Experimental (the folder and the save keys still say "sandbox", so old links and worlds keep working) — a small Terraria-style game.
 * Pure HTML5 Canvas 2D + vanilla JavaScript. No libraries, no image files:
 * every texture, sprite and icon is drawn in code when the page loads.
 *
 * Rendering: the world is drawn 1:1 into an offscreen "pixel buffer" and
 * scaled up by a whole number (the zoom level) with smoothing off, so pixels
 * stay crisp. The HUD has its own buffer and scale so it stays readable at
 * any zoom. Only tiles inside the view are drawn and lit each frame.
 */
(function () {
  'use strict';

  // ===================================================================
  // Constants
  // ===================================================================
  var TS = 16;                       // tile size (world pixels)
  var STEP = 1 / 60;                 // fixed physics step
  var GRAVITY = 1500, MAX_FALL = 720;
  var RUN_SPEED = 135, JUMP_V = 475;
  var COYOTE = 0.1, JUMP_BUFFER = 0.13;
  var REACH = 6.5 * TS;
  var LMAX = 24, TORCH_LIGHT = 21, NIGHT_LIGHT = 6;
  var DAY_LENGTH = 600;              // seconds for a full day/night cycle
  var SAVE_KEY = 'tvws.sandbox.save';                       // the old single slot: moved into the world list on first start
  var WORLDS_KEY = 'tvws.sandbox.worlds', WORLD_KEY = 'tvws.sandbox.world.';      // index of worlds, and one save per world
  var GLOBAL_KEY = 'tvws.sandbox.global', LOOK_KEY = 'tvws.sandbox.look', SETTINGS_KEY = 'tvws.sandbox.settings';
  var MUTE_KEY = 'tvws.sandbox.mute';
  var ZOOM_KEY = 'tvws.sandbox.zoomTiles';
  var MAP_KEY = 'tvws.sandbox.map', MAP_SEEN_KEY = 'tvws.sandbox.mapSeen';
  var SAVE_VERSION = 8;
  var PETS_KEY = 'tvws.sandbox.pets', PROGRESS_KEY = 'tvws.sandbox.progress', LOADOUT_KEY = 'tvws.sandbox.loadout';
  var CHEST_SLOTS = 24, BOSS_HP = 700, EYE_HP = 900;     // the Eye must be beatable with a bow before dawn

  var SIZES = {
    small:  { w: 600,  h: 240, label: 'Small' },
    medium: { w: 1000, h: 320, label: 'Medium' },
    large:  { w: 1600, h: 400, label: 'Large' },
    tiny:   { w: 400,  h: 200, label: 'Tiny', addon: 'features' },
    huge:   { w: 2400, h: 500, label: 'Huge', addon: 'features' }
  };
  // Workshop addons. A world keeps the list it was created with (world.addons) for good.
  var ADDONS = {
    ddlc:     { name: 'DDLC+', price: 1000, desc: 'Rope and the Hanging Rope, Monika\'s Ribbon, and Yuri\'s Knife.' },
    features: { name: 'Features+', price: 100, desc: 'Character customization in Settings, the Tiny and Huge world sizes, and Custom World Creation.' },
    shinobi:  { name: 'The Shinobi Way', price: 1500, desc: 'Ninja Armor, a dash (5 mana), and the Summoning Scroll.' },
    moon:     { name: 'To the Moon and Back!', price: 1200, desc: 'Build a rocket and fly to the Moon: low gravity, craters, Moonstone caves, an old moon base and things that live there. Plus the Space Suit, Moon Boots and the Lunar Blade.' }
  };
  var ADDON_ORDER = Object.keys(ADDONS);
  function cleanAddons(a) { return ADDON_ORDER.filter(function (k) { return Array.isArray(a) && a.indexOf(k) >= 0; }); }
  // Custom World Creation (Features+). A world made with changed settings keeps them in world.gen; everything at its
  // default means no world.gen at all, and the generator then gives exactly the same world it always did.
  var GEN = {                                              // key: [label, lowest, highest, what it does]
    ore:   ['Ore richness', 25, 300, 'How much coal and iron is in the ground'],
    chest: ['Loot chests', 0, 300, 'How many chests lie around underground'],
    tree:  ['Trees', 0, 300, 'How thick the forests are'],
    day:   ['Day and night speed', 25, 400, '100% is a 10-minute day'],
    rough: ['Hills', 0, 200, 'Flat at 0%, mountains at 200%']
  };
  var STRUCTS = { dungeon: 'Dungeon', mines: 'Mineshafts', tower: 'Wizard Tower', dens: 'Spider Dens', clouds: 'Clouds', water: 'Lakes and pools' };
  var GEN_KEYS = Object.keys(GEN), STRUCT_KEYS = Object.keys(STRUCTS);
  function cleanGen(o) {                                   // anything odd falls back to the default
    var out = {}, changed = false;
    o = o && typeof o === 'object' ? o : {};
    GEN_KEYS.forEach(function (k) { out[k] = typeof o[k] === 'number' && isFinite(o[k]) ? Math.round(clamp(o[k], GEN[k][1], GEN[k][2])) : 100; if (out[k] !== 100) changed = true; });
    STRUCT_KEYS.forEach(function (k) { out[k] = o[k] !== false; if (!out[k]) changed = true; });
    out.changed = changed;
    return out;
  }
  function packGen(o) { var q = cleanGen(o), c = q.changed; delete q.changed; return c ? q : undefined; }
  var PLAIN_GEN = null;
  function gen() { return world && world.gen || PLAIN_GEN || (PLAIN_GEN = cleanGen(null)); }
  function has(addon) { return !addon || !!(world && world.addons && world.addons.indexOf(addon) >= 0); }
  function addonTag(list) { return '[' + (list && list.length ? list.map(function (k) { return ADDONS[k].name; }).join(', ') : 'Vanilla') + ']'; }
  var DIFFICULTY = {
    classic:  { label: 'Classic',  hp: 1,   dmg: 1,   speed: 1,    spawn: 1,   gel: 0, ore: 0,    permadeath: false },
    expert:   { label: 'Expert',   hp: 1.8, dmg: 1.6, speed: 1.25, spawn: 1.5, gel: 1, ore: 0.35, permadeath: false },
    hardcore: { label: 'Hardcore', hp: 1,   dmg: 1,   speed: 1,    spawn: 1,   gel: 0, ore: 0,    permadeath: true }
  };

  // Tile ids
  var AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, LOG = 5, PLANKS = 6, LEAVES = 7,
      COAL = 8, IRON = 9, TORCH = 10, BEDROCK = 11, PLATFORM = 12, WORKBENCH = 13,
      DOOR_CT = 14, DOOR_CB = 15, DOOR_OT = 16, DOOR_OB = 17, CHEST = 18, TROPHY = 19,
      LANTERN = 20, RED_BRICK = 21, DUNGEON_BRICK = 22, IRON_CHEST = 23, DUNGEON_CHEST = 24,
      CLOUD = 25, WEB = 26, BED_L = 27, BED_R = 28, SAPLING = 29, TOWER_BRICK = 30,
      PIGGY = 31, RAIL = 32, BEAM = 33, JUKEBOX = 34, WATER = 35, MOON_DUST = 36, MOON_ROCK = 37, MOONSTONE = 38, MOON_PANEL = 39, ROCKET = 40, PET_HOUSE = 41;
  // Background walls: 1-2 are natural (cave) walls, 3-4 are built by the player, 5 is the dungeon, 6 the Wizard Tower, 7 the mineshafts, 8 moon rock, 9 moon modules.
  var WALL_DIRT = 1, WALL_STONE = 2, WALL_WOOD = 3, WALL_BRICK = 4, WALL_DUNGEON = 5, WALL_TOWER = 6, WALL_MINE = 7, WALL_MOON = 8, WALL_HULL = 9, WALL_N = 10;

  // solid: blocks movement + light. top: you can stand on it and jump up through it.
  // tier: pickaxe tier needed. drop: item id.
  var PROPS = [];
  PROPS[AIR]       = { solid: false, hard: 0, tier: 0 };
  PROPS[GRASS]     = { solid: true,  hard: 0.35, drop: 'dirt',      color: '#5fbf3f', tier: 0 };
  PROPS[DIRT]      = { solid: true,  hard: 0.35, drop: 'dirt',      color: '#8b5a2b', tier: 0 };
  PROPS[STONE]     = { solid: true,  hard: 0.9,  drop: 'stone',     color: '#7c7c86', tier: 1 };
  PROPS[SAND]      = { solid: true,  hard: 0.3,  drop: 'sand',      color: '#d8c27a', tier: 0 };
  PROPS[LOG]       = { solid: false, hard: 0.6,  drop: 'wood',      color: '#6b4423', tier: 0 };
  PROPS[PLANKS]    = { solid: true,  hard: 0.5,  drop: 'wood',      color: '#b07c45', tier: 0 };
  PROPS[LEAVES]    = { solid: false, hard: 0.12, drop: 'leaves',    color: '#3fa64a', tier: 0 };
  PROPS[COAL]      = { solid: true,  hard: 1.1,  drop: 'coal',      color: '#2a2a30', tier: 1 };
  PROPS[IRON]      = { solid: true,  hard: 1.4,  drop: 'iron',      color: '#d39a6a', tier: 2 };
  PROPS[TORCH]     = { solid: false, hard: 0.05, drop: 'torch',     color: '#ffb340', tier: 0 };
  PROPS[BEDROCK]   = { solid: true,  hard: Infinity,                color: '#2a2630', tier: 99 };
  PROPS[PLATFORM]  = { solid: false, hard: 0.2,  drop: 'platform',  color: '#b07c45', tier: 0, top: true };
  PROPS[WORKBENCH] = { solid: false, hard: 0.4,  drop: 'workbench', color: '#9a6a3a', tier: 0, top: true };
  PROPS[DOOR_CT]   = { solid: true,  hard: 0.4,  drop: 'door',      color: '#9a6a3a', tier: 0, door: true };
  PROPS[DOOR_CB]   = { solid: true,  hard: 0.4,  drop: 'door',      color: '#9a6a3a', tier: 0, door: true };
  PROPS[DOOR_OT]   = { solid: false, hard: 0.4,  drop: 'door',      color: '#9a6a3a', tier: 0, door: true };
  PROPS[DOOR_OB]   = { solid: false, hard: 0.4,  drop: 'door',      color: '#9a6a3a', tier: 0, door: true };
  PROPS[CHEST]     = { solid: false, hard: 0.5,  drop: 'chest',     color: '#9a6a3a', tier: 0, top: true };
  PROPS[TROPHY]    = { solid: false, hard: 0.3,  drop: 'trophy',    color: '#4a86ff', tier: 0 };
  PROPS[LANTERN]   = { solid: false, hard: 0.2,  drop: 'lantern',   color: '#ffd27a', tier: 0 };
  PROPS[RED_BRICK] = { solid: true,  hard: 0.8,  drop: 'red_brick', color: '#b5523b', tier: 0 };
  PROPS[DUNGEON_BRICK] = { solid: true,  hard: 2.4, drop: 'dungeon_brick', color: '#4a5488', tier: 3 };
  PROPS[IRON_CHEST]    = { solid: false, hard: 0.8, drop: 'iron_chest',    color: '#8a909a', tier: 0, top: true };
  PROPS[DUNGEON_CHEST] = { solid: false, hard: 1,   drop: 'dungeon_chest', color: '#c9a227', tier: 0, top: true };
  PROPS[CLOUD]     = { solid: true,  hard: 0.2,  drop: 'cloud',     color: '#eaf2ff', tier: 0 };
  PROPS[WEB]       = { solid: false, hard: 0.25, drop: 'spiderweb', color: '#d8dce6', tier: 0 };
  PROPS[BED_L]     = { solid: false, hard: 0.4,  drop: 'bed',       color: '#c8414f', tier: 0, bed: true };
  PROPS[BED_R]     = { solid: false, hard: 0.4,  drop: 'bed',       color: '#c8414f', tier: 0, bed: true };
  PROPS[SAPLING]   = { solid: false, hard: 0.1,  drop: 'sapling',   color: '#5fbf3f', tier: 0 };
  PROPS[TOWER_BRICK] = { solid: true, hard: 1.2, drop: 'tower_brick', color: '#6a5a8c', tier: 1 };
  PROPS[PIGGY]     = { solid: false, hard: 0.5,  drop: 'piggy_bank', color: '#ff9ab8', tier: 0 };
  PROPS[RAIL]      = { solid: false, hard: 0.2,  drop: 'rail',      color: '#8a909a', tier: 0 };
  PROPS[BEAM]      = { solid: false, hard: 0.5,  drop: 'wood',      color: '#7a5028', tier: 0 };
  PROPS[JUKEBOX]   = { solid: false, hard: 0.5,  drop: 'jukebox',   color: '#8a4a2a', tier: 0, top: true };
  PROPS[WATER]     = { solid: false, hard: Infinity,                color: '#2f6fd6', tier: 0 };
  PROPS[MOON_DUST] = { solid: true,  hard: 0.35, drop: 'moon_dust', color: '#c4c4cf', tier: 0 };
  PROPS[MOON_ROCK] = { solid: true,  hard: 1,    drop: 'moon_rock', color: '#85858f', tier: 1 };
  PROPS[MOONSTONE] = { solid: true,  hard: 1.5,  drop: 'moonstone', color: '#7ff0e0', tier: 2 };
  PROPS[MOON_PANEL] = { solid: true, hard: 1,    drop: 'moon_panel', color: '#dfe4ee', tier: 1 };
  PROPS[ROCKET]    = { solid: false, hard: 1.2,  drop: 'rocket',    color: '#ff5d5d', tier: 0 };
  PROPS[PET_HOUSE] = { solid: false, hard: 0.5,  drop: 'pet_house', color: '#b5523b', tier: 0 };
  function isChest(t) { return t === CHEST || t === IRON_CHEST || t === DUNGEON_CHEST; }

  var SOLID = new Uint8Array(PROPS.length), TOP = new Uint8Array(PROPS.length);
  var OPAQUE = new Uint8Array(PROPS.length);     // fully covers the wall behind it
  var OPEN = new Uint8Array(PROPS.length); OPEN[AIR] = OPEN[WATER] = 1;      // free to build in
  for (var pi0 = 0; pi0 < PROPS.length; pi0++) {
    SOLID[pi0] = PROPS[pi0].solid ? 1 : 0; TOP[pi0] = PROPS[pi0].top ? 1 : 0;
    OPAQUE[pi0] = PROPS[pi0].solid && !PROPS[pi0].door ? 1 : 0;
  }

  // Items. kind: block (placeable) | wall | material | ammo | trinket | potion | tele | summon
  //   tools and weapons (used from the selected hotbar slot): pick | sword | bow | wand | magic | fist | throw | hook
  //   armor (worn in the armor slot): defense, plus optional run / jump multipliers
  //   accessory (worn in the one accessory slot): run = speed multiplier, high = jump height multiplier,
  //     airJumps = extra jumps in the air, mana / hp = extra max mana / health, revive = survives a killing blow
  var ITEMS = {
    dirt:        { name: 'Dirt',           kind: 'block', place: DIRT },
    stone:       { name: 'Stone',          kind: 'block', place: STONE },
    wood:        { name: 'Wood',           kind: 'block', place: PLANKS },
    sand:        { name: 'Sand',           kind: 'block', place: SAND },
    leaves:      { name: 'Leaves',         kind: 'block', place: LEAVES },
    coal:        { name: 'Coal',           kind: 'block', place: COAL },
    iron:        { name: 'Iron Ore',       kind: 'block', place: IRON },
    torch:       { name: 'Torch',          kind: 'block', place: TORCH },
    platform:    { name: 'Wood Platform',  kind: 'block', place: PLATFORM },
    workbench:   { name: 'Workbench',      kind: 'block', place: WORKBENCH },
    door:        { name: 'Wooden Door',    kind: 'block', place: DOOR_CB },
    chest:       { name: 'Wooden Chest',   kind: 'block', place: CHEST },
    trophy:      { name: 'Slime Trophy',   kind: 'block', place: TROPHY },
    lantern:     { name: 'Lantern',        kind: 'block', place: LANTERN },
    red_brick:   { name: 'Red Brick',      kind: 'block', place: RED_BRICK },
    dungeon_brick: { name: 'Dungeon Brick', kind: 'block', place: DUNGEON_BRICK },
    iron_chest:  { name: 'Iron Chest',     kind: 'block', place: IRON_CHEST },
    dungeon_chest: { name: 'Dungeon Chest', kind: 'block', place: DUNGEON_CHEST },
    cloud:       { name: 'Cloud Block',    kind: 'block', place: CLOUD },
    spiderweb:   { name: 'Spiderweb',      kind: 'block', place: WEB },
    bed:         { name: 'Bed',            kind: 'block', place: BED_L },
    sapling:     { name: 'Sapling',        kind: 'block', place: SAPLING },
    tower_brick: { name: 'Tower Brick',    kind: 'block', place: TOWER_BRICK },
    piggy_bank:  { name: 'Piggy Bank',     kind: 'block', place: PIGGY },
    rail:        { name: 'Mine Rail',      kind: 'block', place: RAIL },
    jukebox:     { name: 'Jukebox',        kind: 'block', place: JUKEBOX, desc: 'Plays any theme you have found.' },
    bucket:      { name: 'Bucket',         kind: 'bucket', desc: 'Right-click water to fill it.' },
    water_bucket: { name: 'Water Bucket',  kind: 'block', place: WATER, desc: 'Pours out one block of water.' },
    moon_dust:   { name: 'Moon Dust',      kind: 'block', place: MOON_DUST, addon: 'moon' },
    moon_rock:   { name: 'Moon Rock',      kind: 'block', place: MOON_ROCK, addon: 'moon' },
    moonstone:   { name: 'Moonstone',      kind: 'block', place: MOONSTONE, addon: 'moon' },
    moon_panel:  { name: 'Moon Panel',     kind: 'block', place: MOON_PANEL, addon: 'moon' },
    rocket:      { name: 'Rocket',         kind: 'block', place: ROCKET, addon: 'moon', desc: 'Stand it under open sky and open it to launch. 5 Coal a trip; the way home is free.' },
    wood_wall:   { name: 'Wood Wall',      kind: 'wall',  wall: WALL_WOOD },
    stone_wall:  { name: 'Stone Wall',     kind: 'wall',  wall: WALL_BRICK },
    dungeon_wall: { name: 'Dungeon Wall',  kind: 'wall',  wall: WALL_DUNGEON },
    tower_wall:  { name: 'Tower Wall',     kind: 'wall',  wall: WALL_TOWER },
    hull_wall:   { name: 'Hull Wall',      kind: 'wall',  wall: WALL_HULL, addon: 'moon', desc: 'Keeps the air in on the Moon.' },
    coin:        { name: 'Coin',           kind: 'coin' },
    gel:         { name: 'Gel',            kind: 'material' },
    pet_house:   { name: 'Pet House',      kind: 'block', place: PET_HOUSE },
    cloth:       { name: 'Cloth',          kind: 'material' },
    bone:        { name: 'Bone',           kind: 'material' },
    potion:      { name: 'Healing Potion', kind: 'potion', heal: 50 },
    fishing_rod: { name: 'Fishing Rod',    kind: 'rod', desc: 'Click to cast into water. Click again when the float dips.' },
    bass:        { name: 'Bass',           kind: 'potion', heal: 12, cd: 8, food: true },
    trout:       { name: 'Trout',          kind: 'potion', heal: 18, cd: 8, food: true },
    glow_eel:    { name: 'Glow Eel',       kind: 'potion', heal: 20, mana: 50, cd: 10, food: true },
    cooked_fish: { name: 'Cooked Fish',    kind: 'potion', heal: 40, cd: 12, food: true },
    golden_carp: { name: 'Golden Carp',    kind: 'crate', desc: 'Right-click to trade it for coins.' },
    wood_crate:  { name: 'Wooden Crate',   kind: 'crate', desc: 'Right-click to open it.' },
    iron_crate:  { name: 'Iron Crate',     kind: 'crate', desc: 'Right-click to open it.' },
    old_boot:    { name: 'Old Boot',       kind: 'material' },
    stardust:    { name: 'Stardust',       kind: 'material', addon: 'moon' },
    tele_potion: { name: 'Teleport Potion', kind: 'tele' },
    rubber:      { name: 'Rubber',         kind: 'material' },
    rope:        { name: 'Rope',           kind: 'material', addon: 'ddlc' },
    hanging_rope: { name: 'Hanging Rope',  kind: 'rope', addon: 'ddlc', range: 150, desc: 'Sends a merchant or another player back to their spawn point.' },
    summon_scroll: { name: 'Summoning Scroll', kind: 'scroll', addon: 'shinobi', desc: 'Right-click to call an ally you have defeated before.' },
    bow:         { name: 'Wooden Bow',     kind: 'bow',   damage: 10, cd: 0.45, speed: 560 },
    arrow:       { name: 'Arrow',          kind: 'ammo' },
    bomb:        { name: 'Bomb',           kind: 'throw' },
    shuriken:    { name: 'Shuriken',       kind: 'throw', damage: 11, cd: 0.2, speed: 640 },
    rubber_fist: { name: 'Rubber Fist',    kind: 'fist',  damage: 20, cd: 0.46, speed: 640,  range: 130, kb: 1.7, shot: 'fist' },
    gear2_fist:  { name: 'Gear 2 Rubber Fist', kind: 'fist', damage: 28, cd: 0.32, speed: 1150, range: 205, kb: 2.2, pierce: 2, shot: 'fist2' },
    rasengan:    { name: 'Rasengan',       kind: 'magic', damage: 16, cd: 0.75, mana: 20 },
    grapple:     { name: 'Grappling Hook', kind: 'hook',  range: 320, speed: 950, pull: 440 },
    wand_sparking: { name: 'Wand of Sparking', kind: 'wand', damage: 9, cd: 0.28, mana: 5 },
    slime_crown: { name: 'Slime Crown',    kind: 'summon', boss: 'king' },
    suspicious_eye: { name: 'Suspicious Eye', kind: 'summon', boss: 'eye' },
    lens:        { name: 'Lens',           kind: 'material' },
    optic_staff: { name: 'Optic Staff',    kind: 'wand',  damage: 33, cd: 0.32, mana: 5, beam: true },
    royal_gel:   { name: 'Royal Gel',      kind: 'trinket' },
    wood_pick:   { name: 'Wood Pickaxe',   kind: 'pick',  tier: 1, speed: 1.0, damage: 5,  cd: 0.4 },
    stone_pick:  { name: 'Stone Pickaxe',  kind: 'pick',  tier: 2, speed: 1.5, damage: 6,  cd: 0.38 },
    iron_pick:   { name: 'Iron Pickaxe',   kind: 'pick',  tier: 3, speed: 2.2, damage: 8,  cd: 0.36 },
    bone_pick:   { name: 'Bone Pickaxe',   kind: 'pick',  tier: 3, speed: 3.2, damage: 10, cd: 0.34 },
    wood_sword:  { name: 'Wood Sword',     kind: 'sword', damage: 8,  cd: 0.36 },
    stone_sword: { name: 'Stone Sword',    kind: 'sword', damage: 12, cd: 0.32 },
    iron_sword:  { name: 'Iron Sword',     kind: 'sword', damage: 17, cd: 0.28 },
    kunai:       { name: 'Kunai',          kind: 'sword', damage: 9,  cd: 0.15, stab: true, kb: 0.4 },
    starfury:    { name: 'Starfury',       kind: 'sword', damage: 18, cd: 0.3, proj: 'star' },
    yuri_knife:  { name: "Yuri's Knife",   kind: 'sword', damage: 15, cd: 0.1, stab: true, kb: 0.3, addon: 'ddlc' },
    frost_blade: { name: 'Frost Blade',    kind: 'sword', damage: 20, cd: 0.3, proj: 'frost' },
    lunar_blade: { name: 'Lunar Blade',    kind: 'sword', damage: 25, cd: 0.28, proj: 'frost', addon: 'moon' },
    wood_armor:  { name: 'Wood Armor',     kind: 'armor', defense: 2, outfit: 'wood' },
    iron_armor:  { name: 'Iron Armor',     kind: 'armor', defense: 6, outfit: 'iron' },
    shadow_armor: { name: 'Shadow Armor',  kind: 'armor', defense: 10, outfit: 'shadow', run: 1.15, jump: 1.08 },
    ninja_armor: { name: 'Ninja Armor',    kind: 'armor', defense: 8, outfit: 'ninja', run: 1.25, jump: 1.1, addon: 'shinobi' },
    space_suit:  { name: 'Space Suit',     kind: 'armor', defense: 9, outfit: 'space', addon: 'moon', desc: 'Breathe anywhere: on the Moon and under water.' },
    moon_boots:  { name: 'Moon Boots',     kind: 'accessory', high: 1.6, addon: 'moon', desc: 'Jump higher and fall like a feather.' },
    pilot_helmet: { name: 'Pilot Helmet',  kind: 'accessory', run: 2, desc: 'Doubles your running speed.' },
    monika_ribbon: { name: "Monika's Ribbon", kind: 'accessory', hp: 50, mana: 50, addon: 'ddlc', desc: '+50 max health and +50 max mana.' },
    yuris_pen:   { name: "Yuri's Pen",     kind: 'accessory', revive: true, desc: 'Seems a bit sticky, oh well' },
    cloud_boots: { name: 'Cloud Boots',    kind: 'accessory', high: 1.2, airJumps: 1, desc: 'Jump higher, and once more in mid-air.' },
    amulet_sparking: { name: 'Amulet of Sparking', kind: 'accessory', mana: 50, desc: '+50 max mana.' }
  };
  var HANDS = { name: 'Hands', tier: 0, speed: 0.5 };
  var FISTS = { name: 'Fists', damage: 4, cd: 0.42 };
  var ITEM_ORDER = Object.keys(ITEMS);

  var RECIPES = [
    { out: 'torch',       n: 6, need: { wood: 1, gel: 1 } },
    { out: 'torch',       n: 6, need: { wood: 1, coal: 1 } },
    { out: 'platform',    n: 2, need: { wood: 1 } },
    { out: 'workbench',   n: 1, need: { wood: 10 } },
    { out: 'potion',      n: 1, need: { gel: 3, sand: 1 } },
    { out: 'arrow',       n: 8, need: { wood: 1, stone: 1 } },
    { out: 'arrow',       n: 8, need: { wood: 1, gel: 1 } },
    { out: 'shuriken',    n: 8, need: { iron: 2 } },
    { out: 'rubber',      n: 2, need: { wood: 4, gel: 2 } },
    { out: 'tele_potion', n: 1, need: { sand: 2, gel: 3, lens: 1 } },
    { out: 'cloth',       n: 1, need: { spiderweb: 3 } },
    { out: 'rope',        n: 3, need: { cloth: 1 },           addon: 'ddlc' },
    { out: 'rope',        n: 2, need: { leaves: 6 },          addon: 'ddlc' },
    { out: 'hanging_rope', n: 1, need: { rope: 15 },          addon: 'ddlc' },
    { out: 'cooked_fish', n: 1, need: { bass: 1, coal: 1 } },
    { out: 'cooked_fish', n: 1, need: { trout: 1, coal: 1 } },
    { out: 'rubber',      n: 1, need: { old_boot: 2 } },
    { out: 'fishing_rod', n: 1, need: { wood: 8, cloth: 1 },  bench: true },
    { out: 'bucket',      n: 1, need: { iron: 4 },            bench: true },
    { out: 'door',        n: 1, need: { wood: 6 },            bench: true },
    { out: 'bed',         n: 1, need: { wood: 5, cloth: 3 },  bench: true },
    { out: 'pet_house',   n: 1, need: { bed: 1, cloth: 2, wood: 10 }, bench: true },
    { out: 'chest',       n: 1, need: { wood: 8, stone: 2 },  bench: true },
    { out: 'piggy_bank',  n: 1, need: { iron: 8 },            bench: true },
    { out: 'jukebox',     n: 1, need: { wood: 12, iron: 4 },  bench: true },
    { out: 'rail',        n: 6, need: { iron: 1, wood: 1 },   bench: true },
    { out: 'wood_wall',   n: 4, need: { wood: 1 },            bench: true },
    { out: 'stone_wall',  n: 4, need: { stone: 1 },           bench: true },
    { out: 'bow',         n: 1, need: { wood: 10 },           bench: true },
    { out: 'wood_pick',   n: 1, need: { wood: 8 },            bench: true },
    { out: 'wood_sword',  n: 1, need: { wood: 7 },            bench: true },
    { out: 'stone_pick',  n: 1, need: { wood: 3, stone: 12 }, bench: true },
    { out: 'stone_sword', n: 1, need: { wood: 2, stone: 10 }, bench: true },
    { out: 'iron_pick',   n: 1, need: { wood: 3, iron: 12 },  bench: true },
    { out: 'iron_sword',  n: 1, need: { wood: 2, iron: 10 },  bench: true },
    { out: 'kunai',       n: 1, need: { iron: 6 },            bench: true },
    { out: 'grapple',     n: 1, need: { iron: 6, wood: 2 },   bench: true },
    { out: 'rubber_fist', n: 1, need: { rubber: 6, iron: 2 }, bench: true },
    { out: 'gear2_fist',  n: 1, need: { rubber_fist: 1, iron: 12, gel: 4 },  bench: true, boss: true },
    { out: 'gear2_fist',  n: 1, need: { rubber_fist: 1, iron: 12, bone: 4 }, bench: true, boss: true },
    { out: 'wood_armor',  n: 1, need: { wood: 30 },           bench: true },
    { out: 'iron_armor',  n: 1, need: { wood: 5, iron: 20 },  bench: true },
    { out: 'shadow_armor', n: 1, need: { bone: 12, iron: 15, lens: 4 }, bench: true },
    { out: 'pilot_helmet', n: 1, need: { shadow_armor: 1, lens: 2, dungeon_brick: 6 }, bench: true },
    { out: 'cloud_boots', n: 1, need: { rubber: 6, cloud: 20 }, bench: true },
    { out: 'monika_ribbon', n: 1, need: { cloth: 15 },        bench: true, addon: 'ddlc' },
    { out: 'yuri_knife',  n: 1, need: { iron: 12, yuris_pen: 1 }, bench: true, addon: 'ddlc' },
    { out: 'ninja_armor', n: 1, need: { iron: 25 },           bench: true, addon: 'shinobi' },
    { out: 'summon_scroll', n: 1, need: { cloth: 15 },        bench: true, addon: 'shinobi' },
    { out: 'rocket',      n: 1, need: { iron: 30, rubber: 8, lens: 2, coal: 10 }, bench: true, addon: 'moon' },
    { out: 'space_suit',  n: 1, need: { cloth: 8, iron: 15, rubber: 6 }, bench: true, addon: 'moon' },
    { out: 'moon_panel',  n: 8, need: { moon_rock: 8, moonstone: 1 }, bench: true, addon: 'moon' },
    { out: 'hull_wall',   n: 4, need: { moon_panel: 1 },      bench: true, addon: 'moon' },
    { out: 'moon_boots',  n: 1, need: { moonstone: 14, stardust: 8 }, bench: true, addon: 'moon' },
    { out: 'lunar_blade', n: 1, need: { moonstone: 18, stardust: 12, iron: 6 }, bench: true, addon: 'moon' },
    { out: 'slime_crown', n: 1, need: { gel: 20, iron: 5 },   bench: true },
    { out: 'suspicious_eye', n: 1, need: { lens: 6, iron: 3 }, bench: true },
    { out: 'suspicious_eye', n: 1, need: { lens: 6, gel: 10 }, bench: true }
  ];

  // ===================================================================
  // Helpers
  // ===================================================================
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function approach(v, target, amount) { return v < target ? Math.min(v + amount, target) : Math.max(v - amount, target); }
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hash2(x, y) { var h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
  function hashString(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mixColor(a, b, t) {
    var A = hexToRgb(a), B = hexToRgb(b);
    return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')';
  }
  function isItem(id) { return Object.prototype.hasOwnProperty.call(ITEMS, id); }      // safe for ids that came from a file or another player
  function $(id) { return document.getElementById(id); }

  // ===================================================================
  // Pixel font (3x5 glyphs, 4px advance)
  // ===================================================================
  var GLYPHS = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111',
    '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010',
    '8': '111101111101111', '9': '111101111001111',
    'A': '010101111101101', 'B': '110101110101110', 'C': '011100100100011', 'D': '110101101101110',
    'E': '111100110100111', 'F': '111100110100100', 'G': '011100101101011', 'H': '101101111101101',
    'I': '111010010010111', 'J': '001001001101010', 'K': '101101110101101', 'L': '100100100100111',
    'M': '101111111101101', 'N': '110101101101101', 'O': '010101101101010', 'P': '110101110100100',
    'Q': '010101101110011', 'R': '110101110101101', 'S': '011100010001110', 'T': '111010010010010',
    'U': '101101101101111', 'V': '101101101101010', 'W': '101101111111101', 'X': '101101010101101',
    'Y': '101101010010010', 'Z': '111001010100111',
    ' ': '000000000000000', '.': '000000000000010', ',': '000000000010100', ':': '000010000010000',
    '-': '000000111000000', '+': '000010111010000', '/': '001001010100100', '!': '010010010000010',
    '?': '110001010000010', '(': '010100100100010', ')': '010001001001010', '%': '101001010100101',
    '=': '000111000111000', '>': '100010001010100', '<': '001010100010001', "'": '010010000000000',
    '[': '110100100100110', ']': '011001001001011', '&': '010101010101011'
  };
  function textWidth(s, scale) { scale = scale || 1; return String(s).length * 4 * scale - scale; }
  function drawText(g, s, x, y, color, scale, shadow) {
    scale = scale || 1;
    s = String(s).toUpperCase();
    x = Math.round(x); y = Math.round(y);
    if (shadow !== false) drawTextRaw(g, s, x + scale, y + scale, 'rgba(0,0,0,0.75)', scale);
    drawTextRaw(g, s, x, y, color, scale);
  }
  function drawTextRaw(g, s, x, y, color, scale) {
    g.fillStyle = color;
    for (var i = 0; i < s.length; i++) {
      var bits = GLYPHS[s[i]] || GLYPHS['?'];
      for (var b = 0; b < 15; b++) {
        if (bits.charCodeAt(b) === 49) g.fillRect(x + (b % 3) * scale, y + ((b / 3) | 0) * scale, scale, scale);
      }
      x += 4 * scale;
    }
  }

  // ===================================================================
  // Procedural textures
  // ===================================================================
  function paint(w, h, seed, fn) {
    var c = makeCanvas(w, h), g = c.getContext('2d'), r = mulberry32(seed);
    fn(function (x, y, col) {
      if (x < 0 || y < 0 || x >= w || y >= h || !col) return;
      g.fillStyle = col; g.fillRect(x, y, 1, 1);
    }, r, g);
    return c;
  }
  function tile(seed, fn) { return paint(TS, TS, seed, fn); }
  function pick(r, arr) { return arr[(r() * arr.length) | 0]; }

  function pDirt(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = r();
      px(x, y, v < 0.12 ? '#6e4421' : v < 0.26 ? '#9a6634' : v < 0.30 ? '#7d6b58' : '#8b5a2b');
    }
  }
  function pGrass(px, r) {
    pDirt(px, r);
    for (var x = 0; x < TS; x++) {
      var h = 3 + (r() < 0.45 ? 1 : 0) + (r() < 0.15 ? 1 : 0);
      for (var y = 0; y < h; y++) px(x, y, y === h - 1 ? '#3f8f2c' : pick(r, ['#5fbf3f', '#56b136', '#6ccc48']));
    }
  }
  function pStone(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = r();
      px(x, y, v < 0.14 ? '#6a6a73' : v < 0.28 ? '#8e8e98' : '#7c7c86');
    }
    var sy = 4 + ((r() * 8) | 0), a = (r() * 16) | 0, b = (r() * 16) | 0, k;
    for (k = 0; k < TS; k++) px(k, sy, '#62626b');
    for (k = 0; k < sy; k++) px(a, k, '#62626b');
    for (k = sy + 1; k < TS; k++) px(b, k, '#62626b');
  }
  function pSand(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = r();
      px(x, y, v < 0.15 ? '#c9b066' : v < 0.3 ? '#e6d38f' : '#d8c27a');
    }
  }
  function pLog(px, r) {
    for (var x = 0; x < TS; x++) {
      var base = (x === 0 || x === 15) ? '#4a2e15' : (x % 4 === 1 ? '#5a381c' : '#6b4423');
      for (var y = 0; y < TS; y++) px(x, y, r() < 0.1 ? '#7d5230' : base);
    }
    for (var k = 0; k < 2; k++) {
      var kx = 3 + ((r() * 10) | 0), ky = (r() * 14) | 0;
      px(kx, ky, '#3f2712'); px(kx, ky + 1, '#3f2712');
    }
  }
  function pPlanks(px, r) {
    for (var y = 0; y < TS; y++) {
      var row = y >> 2, seam = (row * 7 + 3) % 16;
      for (var x = 0; x < TS; x++) {
        var c = y % 4 === 3 ? '#8a5e30' : y % 4 === 0 ? '#c48d53' : '#b07c45';
        if (x === seam && y % 4 !== 3) c = '#8a5e30';
        else if (r() < 0.07 && y % 4 !== 3) c = '#a3713e';
        px(x, y, c);
      }
      if (y % 4 === 1) { px((seam + 2) % 16, y, '#5a3d20'); px((seam + 13) % 16, y, '#5a3d20'); }
    }
  }
  function pLeaves(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = r();
      if (v < 0.07) continue;
      px(x, y, v < 0.3 ? '#25752f' : v < 0.75 ? '#2f8f3a' : '#3fa64a');
    }
  }
  function pOre(cols) {
    return function (px, r) {
      pStone(px, r);
      var n = 3 + ((r() * 2) | 0);
      for (var k = 0; k < n; k++) {
        var cx = 1 + ((r() * 12) | 0), cy = 1 + ((r() * 12) | 0);
        px(cx, cy, cols[0]); px(cx + 1, cy, cols[0]); px(cx, cy + 1, cols[1]); px(cx + 1, cy + 1, cols[0]);
        if (r() < 0.6) px(cx + 2, cy + 1, cols[1]);
        if (r() < 0.5) px(cx + 1, cy + 2, cols[1]);
        px(cx, cy, cols[2]);
      }
    };
  }
  function pBedrock(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = r();
      px(x, y, v < 0.2 ? '#1c1920' : v < 0.4 ? '#3a3442' : '#2a2630');
    }
  }
  function pTorch(frame) {
    return function (px) {
      for (var y = 8; y < TS; y++) { px(7, y, '#8a5a2b'); px(8, y, '#6b4423'); }
      for (var fy = 3; fy <= 7; fy++) for (var fx = 6; fx <= 9; fx++) {
        if (fy === 3 && (fx === 6 || fx === 9)) continue;
        px(fx, fy, '#ff7a1a');
      }
      px(frame ? 8 : 7, 2, '#ff7a1a');
      for (var my = 4; my <= 7; my++) { px(7, my, '#ffc23d'); px(8, my, '#ffc23d'); }
      px(frame ? 8 : 7, 6, '#fff3b0'); px(frame ? 8 : 7, 7, '#fff3b0');
    };
  }
  function pPlatform(px, r) {
    for (var x = 0; x < TS; x++) {
      px(x, 0, '#c48d53');
      px(x, 1, r() < 0.1 ? '#a3713e' : '#b07c45');
      px(x, 2, '#b07c45');
      px(x, 3, '#7a5028');
    }
    px(5, 1, '#5a3d20'); px(12, 1, '#5a3d20');
    for (var y = 4; y < 7; y++) { px(2, y, '#7a5028'); px(3, y, '#8a5e30'); px(12, y, '#7a5028'); px(13, y, '#8a5e30'); }
  }
  function pWorkbench(px, r) {
    for (var x = 0; x < TS; x++) {
      px(x, 4, '#c48d53'); px(x, 5, r() < 0.1 ? '#a3713e' : '#b07c45'); px(x, 6, '#b07c45'); px(x, 7, '#7a5028');
    }
    for (var y = 8; y < TS; y++) { px(1, y, '#8a5e30'); px(2, y, '#6b4423'); px(13, y, '#8a5e30'); px(14, y, '#6b4423'); }
    for (x = 3; x < 13; x++) px(x, 12, '#7a5028');
    px(4, 3, '#8a909a'); px(5, 3, '#8a909a'); px(6, 3, '#c3c9d3'); px(10, 2, '#6b4423'); px(10, 3, '#6b4423'); px(11, 3, '#8a909a');
  }
  function pDoor(top, open) {
    return function (px, r) {
      var y, x;
      if (open) {                                    // seen edge-on, swung against the frame
        for (y = 0; y < TS; y++) { px(1, y, '#5a3d20'); px(2, y, '#c48d53'); px(3, y, '#9a6a3a'); px(4, y, '#7a5028'); }
        px(1, top ? 3 : 11, '#8a909a'); px(1, top ? 4 : 12, '#8a909a');
        return;
      }
      for (y = 0; y < TS; y++) for (x = 2; x < 14; x++) {
        var c = (x === 2 || x === 13) ? '#6b4423' : (x % 4 === 1 ? '#8a5e30' : '#b07c45');
        if (r() < 0.06) c = '#a3713e';
        px(x, y, c);
      }
      (top ? [0, 1, 9] : [6, 14, 15]).forEach(function (yy) { for (var xx = 2; xx < 14; xx++) px(xx, yy, '#7a5028'); });
      if (top) { for (y = 3; y < 8; y++) for (x = 5; x < 11; x++) px(x, y, y === 3 || x === 5 ? '#2a3550' : (x + y) % 5 === 0 ? '#b8dcff' : '#6fa8dc'); }
      else { px(11, 2, '#ffd84a'); px(11, 3, '#b08a2a'); }
      px(3, top ? 4 : 11, '#8a909a');
    };
  }
  // Wooden chest by default; the reinforced and dungeon chests are recolours with extra trim.
  function pChestStyle(S) {
    return function (px, r) {
      for (var y = 4; y < 16; y++) for (var x = 1; x < 15; x++) {
        var rim = y === 4 || y === 15 || x === 1 || x === 14;
        var c = rim ? S.rim : (y % 3 === 0 ? S.dark : r() < 0.08 ? S.light : S.main);
        if (y === 8 || ((x === 3 || x === 12) && y > 4 && y < 15)) c = S.band;
        px(x, y, c);
      }
      [[2, 5], [13, 5], [2, 14], [13, 14]].forEach(function (q) { px(q[0], q[1], S.stud); });
      for (y = 8; y < 11; y++) { px(7, y, S.lock); px(8, y, y === 8 ? S.lock : S.lockD); }
    };
  }
  function pDungeonBrick(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var row = y >> 3, mortar = y % 8 === 7 || (x + row * 8) % 16 === 15, v = r();
      px(x, y, mortar ? '#262c4c' : y % 8 === 0 ? '#6470ac' : v < 0.14 ? '#3e477a' : v < 0.26 ? '#55609a' : '#4a5488');
    }
  }
  function pChest(px, r) {
    for (var y = 4; y < 16; y++) for (var x = 1; x < 15; x++) {
      var c = (y === 4 || y === 15 || x === 1 || x === 14) ? '#5a3d20' : (y % 3 === 0 ? '#8a5e30' : r() < 0.06 ? '#a3713e' : '#b07c45');
      if (y === 8 || ((x === 3 || x === 12) && y > 4 && y < 15)) c = '#8a909a';
      px(x, y, c);
    }
    px(7, 8, '#ffd84a'); px(8, 8, '#ffd84a'); px(7, 9, '#ffd84a'); px(8, 9, '#b08a2a'); px(7, 10, '#b08a2a');
  }
  function drawMiniCrown(px, x0, y0) {
    for (var x = 0; x < 6; x++) { px(x0 + x, y0 + 2, '#ffd84a'); px(x0 + x, y0 + 3, '#c9a227'); }
    px(x0, y0 + 1, '#ffd84a'); px(x0 + 2, y0 + 1, '#ffd84a'); px(x0 + 3, y0 + 1, '#ffd84a'); px(x0 + 5, y0 + 1, '#ffd84a');
    px(x0, y0, '#ffd84a'); px(x0 + 5, y0, '#ffd84a'); px(x0 + 2, y0, '#ffe98a'); px(x0 + 3, y0 + 2, '#e8414f');
  }
  function pTrophy(px) {
    for (var y = 2; y < 14; y++) for (var x = 2; x < 14; x++) px(x, y, (x === 2 || x === 13 || y === 2 || y === 13) ? '#6b4423' : '#b07c45');
    for (y = 8; y < 13; y++) for (x = 4; x < 12; x++) {
      var dx = (x - 7.5) / 4, dy = (y - 12.5) / 4.6;
      if (dx * dx + dy * dy <= 1) px(x, y, dx * dx + dy * dy > 0.6 ? '#2550b0' : '#4a86ff');
    }
    px(6, 10, '#1a1a1a'); px(9, 10, '#1a1a1a'); px(5, 9, '#cfe0ff');
    drawMiniCrown(px, 5, 4);
  }
  function pBrick(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var row = y >> 2, mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7;
      var v = r();
      px(x, y, mortar ? '#55555e' : v < 0.15 ? '#6a6a73' : v < 0.3 ? '#8e8e98' : '#7c7c86');
    }
  }
  function pLantern(px) {
    for (var y = 0; y < 3; y++) px(7 + (y % 2), y, '#5a5a66');
    for (var x = 5; x < 11; x++) { px(x, 3, '#3a3a44'); px(x, 13, '#3a3a44'); }
    for (y = 4; y < 13; y++) for (x = 4; x < 12; x++) {
      var frame = x === 4 || x === 11 || y === 8;
      px(x, y, frame ? '#3a3a44' : (x > 5 && x < 10 && y > 5 && y < 11) ? '#fff0b8' : '#ffc95a');
    }
    px(7, 14, '#3a3a44'); px(8, 14, '#3a3a44');
  }
  function pRedBrick(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var row = y >> 2, mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7, v = r();
      px(x, y, mortar ? '#7a3a2c' : v < 0.15 ? '#a14634' : v < 0.3 ? '#c8664c' : '#b5523b');
    }
  }
  function pCloud(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = r();
      px(x, y, y > 12 ? (v < 0.4 ? '#cfdcf2' : '#dbe6f8') : v < 0.1 ? '#dfe9fa' : v < 0.35 ? '#ffffff' : '#f1f6ff');
    }
    for (var k = 0; k < 3; k++) {                       // soft puffs
      var cx = 2 + ((r() * 12) | 0), cy = 3 + ((r() * 8) | 0);
      for (var a = -2; a <= 2; a++) { px(cx + a, cy + 2, '#d3dff4'); if (Math.abs(a) < 2) px(cx + a, cy - 1, '#ffffff'); }
    }
  }
  function pWeb(px, r) {
    var c = 'rgba(226,231,242,0.85)', d = 'rgba(226,231,242,0.5)', k, q;
    for (k = 0; k < TS; k++) { px(k, k, c); px(15 - k, k, c); if (k % 2) { px(7, k, d); px(k, 8, d); } }
    for (q = 3; q <= 7; q += 2) for (k = -q; k <= q; k++) {                            // sagging rings
      var sag = Math.round(Math.abs(k) / q);
      px(7 + k, 7 - q + 1 - sag + 1, d); px(7 + k, 7 + q - 1 + sag, d); px(7 - q + 1 - sag + 1, 7 + k, d); px(7 + q - 1 + sag, 7 + k, d);
    }
    for (k = 0; k < 4; k++) px((r() * 16) | 0, (r() * 16) | 0, '#ffffff');
  }
  function pBed(right) {
    return function (px) {
      for (var y = 7; y < 14; y++) for (var x = 0; x < TS; x++) {
        var c = y === 13 ? '#6b4423' : y === 12 ? '#8a5e30' : y > 9 ? '#a8323f' : '#c8414f';
        if (!right && x > 2 && x < 9 && y < 11) c = y === 7 ? '#ffffff' : '#e8ecf4';      // pillow
        if (!right && x >= 9 && x < 11 && y < 12) c = '#f4d7da';                          // folded sheet
        px(x, y, c);
      }
      var post = right ? 14 : 0;
      for (y = right ? 5 : 3; y < 16; y++) { px(post, y, '#8a5e30'); px(post + 1, y, '#6b4423'); }
    };
  }
  function pSapling(px) {
    for (var y = 8; y < 16; y++) px(7, y, y % 3 ? '#6b4423' : '#8a5a2b');
    [[7, 4], [6, 5], [7, 5], [8, 5], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [6, 7], [7, 7], [8, 7], [4, 9], [5, 9], [6, 10], [9, 10], [10, 9], [11, 9], [8, 11]].forEach(function (p, i) {
      px(p[0], p[1], i % 3 === 0 ? '#6ccc48' : i % 3 === 1 ? '#3fa64a' : '#2f8f3a');
    });
  }
  function pTowerBrick(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var row = y >> 2, mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7, v = r();
      px(x, y, mortar ? '#3c3258' : v < 0.15 ? '#5c4d7e' : v < 0.3 ? '#7b6aa2' : '#6a5a8c');
    }
  }
  function pPiggy(px) {
    for (var y = 5; y < 14; y++) for (var x = 1; x < 14; x++) {
      var dx = (x - 7) / 6, dy = (y - 9.2) / 4.4, d = dx * dx + dy * dy;
      if (d <= 1) px(x, y, d > 0.72 ? '#d8688c' : y < 8 ? '#ffc0d4' : '#ff9ab8');
    }
    for (y = 13; y < 16; y++) [3, 4, 9, 10].forEach(function (x) { px(x, y, '#d8688c'); });
    for (y = 8; y < 12; y++) { px(13, y, '#ff7aa2'); px(14, y, '#ff7aa2'); }
    px(14, 9, '#8a2c4a'); px(14, 10, '#8a2c4a'); px(11, 8, '#1d1d2b'); px(10, 4, '#d8688c'); px(9, 4, '#ff9ab8'); px(9, 5, '#ff9ab8');
    px(0, 8, '#d8688c'); px(0, 7, '#ff9ab8'); px(5, 5, '#7a2c44'); px(6, 5, '#7a2c44'); px(7, 5, '#7a2c44');
    px(6, 3, '#ffd84a'); px(6, 4, '#ffd84a'); px(5, 4, '#c9a227'); px(7, 4, '#fff3a0');      // a coin going in
  }
  function pPetHouse(px, r) {
    for (var y = 1; y < 8; y++) for (var x = 8 - y; x < 8 + y; x++) px(x, y, y === 1 || x === 8 - y || x === 7 + y ? '#6e2c20' : y % 2 ? '#c8604a' : '#a8483a');      // shingled roof
    for (y = 8; y < 16; y++) for (x = 2; x < 14; x++) px(x, y, x === 2 || x === 13 ? '#5a3a1e' : y === 8 ? '#6e4a26' : y % 3 === 1 ? '#8a5e34' : r() < 0.12 ? '#c08a50' : '#b07c45');
    for (y = 9; y < 16; y++) for (x = 5; x < 11; x++) if (y > 9 || (x > 5 && x < 10)) px(x, y, x === 5 || x === 10 ? '#3a2412' : '#1c1210');
    for (x = 5; x < 11; x++) { px(x, 14, '#e4e8f1'); px(x, 15, '#a9b0c2'); }              // the bedding inside
    px(7, 4, '#ffd84a'); px(8, 4, '#ffd84a'); px(7, 5, '#ffd84a'); px(8, 5, '#d8a82a');
    px(0, 8, '#6e2c20'); px(1, 8, '#6e2c20'); px(14, 8, '#6e2c20'); px(15, 8, '#6e2c20');
  }
  function pJukebox(px, r) {
    for (var y = 1; y < 16; y++) for (var x = 1; x < 15; x++) {
      if (y < 3 && (x < 3 || x > 12)) continue;                                        // rounded top
      px(x, y, x === 1 || x === 14 || y === 1 || y === 15 ? '#4a2416' : y > 10 ? (x % 2 ? '#6b3a20' : '#2a1810') : r() < 0.1 ? '#9a5632' : '#8a4a2a');
    }
    for (x = 4; x < 12; x++) for (y = 3; y < 9; y++) {                                 // the record behind glass
      var dx = x - 7.5, dy = y - 5.5, d = dx * dx + dy * dy;
      px(x, y, d < 1 ? '#ffd84a' : d < 10 ? (d > 4 && d < 6 ? '#3a3a48' : '#1a1a24') : '#3a2a4a');
    }
    for (y = 3; y < 14; y++) { px(2, y, y % 3 === 0 ? '#ff5d9e' : '#5ad8ff'); px(13, y, y % 3 === 1 ? '#ffd84a' : '#ff5d9e'); }
    for (x = 4; x < 12; x++) px(x, 10, '#ffd84a');
    px(6, 4, '#ffffff');
  }
  function pRail(px) {
    for (var x = 0; x < TS; x++) { px(x, 12, '#c3c9d3'); px(x, 13, '#7d8594'); }
    [1, 2, 6, 7, 11, 12].forEach(function (x) { px(x, 14, '#7a5028'); px(x, 15, '#5a3d20'); });
  }
  function pBeam(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 4; x < 12; x++) px(x, y, x === 4 || x === 11 ? '#4a2e15' : r() < 0.12 ? '#8a5e30' : x % 3 === 0 ? '#62401f' : '#75502a');
    px(6, 4, '#3a2410'); px(9, 11, '#3a2410');
  }
  function pWater(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) px(x, y, y === 0 ? '#c4e8ff' : y === 1 ? '#7ab8f4' : (x * 3 + y * 5) % 23 < 2 ? '#5a9af0' : r() < 0.1 ? '#3a7ade' : '#2f6fd6');
  }
  function pMoonDust(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) { var v = r(); px(x, y, v < 0.12 ? '#a9a9b6' : v < 0.22 ? '#dcdce4' : v < 0.25 ? '#8e8e9c' : '#c4c4cf'); }
    var cx = 3 + (r() * 9 | 0), cy = 4 + (r() * 8 | 0); px(cx, cy, '#8e8e9c'); px(cx + 1, cy, '#8e8e9c'); px(cx, cy + 1, '#e8e8f0'); px(cx + 1, cy + 1, '#e8e8f0');
  }
  function pMoonRock(px, r) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) { var v = r(); px(x, y, v < 0.14 ? '#70707c' : v < 0.24 ? '#97979f' : '#85858f'); }
    for (var k = 0; k < 3; k++) { var a = 1 + (r() * 11 | 0), b = 1 + (r() * 13 | 0); for (var n = 0; n < 4; n++) px(a + n, b + (n >> 1), '#5e5e6a'); }
  }
  function pMoonstone(px, r) {
    pMoonRock(px, r);
    [[3, 4], [10, 3], [7, 9], [12, 11], [3, 12]].forEach(function (p) {
      var x = p[0] + (r() * 2 | 0), y = p[1];
      px(x, y - 1, '#d8fffa'); px(x - 1, y, '#7ff0e0'); px(x, y, '#ffffff'); px(x + 1, y, '#4ac8bc'); px(x, y + 1, '#2f9a94'); px(x + 1, y - 1, '#7ff0e0');
    });
  }
  function pMoonPanel(px) {
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) px(x, y, x === 0 || y === 0 ? '#f6f8fc' : x === 15 || y === 15 ? '#9aa4b8' : y === 8 ? '#b4bccc' : '#dfe4ee');
    [[3, 3], [12, 3], [3, 12], [12, 12]].forEach(function (p) { px(p[0], p[1], '#8a94a8'); });
    for (x = 5; x < 11; x++) { px(x, 5, '#f0a83a'); px(x, 6, '#c9822a'); }
  }
  function paintRocket() {                                 // 45 x 78, nose up, standing on three fins
    return paint(45, 78, 3, function (px, r, q) {
      function R(c, x, y, w, h) { q.fillStyle = c; q.fillRect(x, y, w, h); }
      var y, hw;
      for (y = 2; y < 66; y++) {                            // the hull: a smooth cigar, lit from the left
        hw = y < 26 ? Math.round(11 * Math.sqrt(1 - Math.pow((26 - y) / 25, 2)) * 0.98 + 0.4) : y < 48 ? 11 : Math.round(11 - (y - 48) * 0.2);
        for (var x = -hw; x <= hw; x++) { var u = (x + hw) / (hw * 2 || 1); px(22 + x, y, x === -hw || x === hw ? '#2a2e3c' : y < 17 ? (u < 0.3 ? '#ff8a7a' : u < 0.7 ? '#e8414f' : '#a82838') : u < 0.22 ? '#ffffff' : u < 0.62 ? '#e4e8f2' : u < 0.84 ? '#bcc4d4' : '#8f98ac'); }
      }
      R('#a82838', 11, 17, 23, 2); R('#e8414f', 12, 46, 21, 3); R('#a82838', 24, 46, 9, 3);
      for (y = -6; y <= 6; y++) for (x = -6; x <= 6; x++) { var d = x * x + y * y; if (d <= 37) px(22 + x, 30 + y, d > 24 ? '#5a6478' : d > 18 ? '#2a2e3c' : x + y < -3 ? '#d8f6ff' : x + y < 2 ? '#7ad0f4' : '#3a8ac8'); }      // porthole
      R('#8a94a8', 19, 52, 7, 12); R('#5a6478', 20, 53, 5, 11); R('#ffd84a', 24, 58, 1, 2);                // hatch
      [[-1, 11], [1, 33]].forEach(function (s) { for (y = 44; y < 76; y++) { var w = Math.max(0, Math.round((y - 44) * 0.42) - (y > 68 ? Math.round((y - 68) * 0.7) : 0)); for (x = 0; x <= w; x++) px(s[1] + s[0] * x, y, x === w || y === 75 ? '#5a1420' : x < w * 0.5 ? '#e8414f' : '#b82c3c'); } });
      R('#5a1420', 20, 60, 5, 17); R('#e8414f', 21, 60, 3, 17);
      R('#3a4050', 16, 66, 13, 3); R('#5a6478', 17, 69, 11, 3); R('#2a2e3c', 18, 72, 9, 2);
    });
  }
  // Small sprites from text rows: '.' is transparent, other letters look up the palette.
  function pixelArt(rows, pal) {
    var h = rows.length, w = 0;
    for (var r0 = 0; r0 < h; r0++) w = Math.max(w, rows[r0].length);
    return paint(w, h, 1, function (px) {
      for (var y = 0; y < h; y++) for (var x = 0; x < rows[y].length; x++) {
        var c = rows[y][x];
        if (c !== '.' && pal[c]) px(x, y, pal[c]);
      }
    });
  }
  function darken(canvas, amount) {
    var c = makeCanvas(TS, TS), g = c.getContext('2d');
    g.drawImage(canvas, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(0,0,0,' + amount + ')';
    g.fillRect(0, 0, TS, TS);
    return c;
  }

  var TEX = [], WALLTEX = [], TORCH_TEX = [], CRACKS = [], ICONS = {}, ICON_URLS = {}, TOOLS = {}, ARROW_TEX = null, KING_TEX = null;
  var EYE_TEX = [], NIGHTEYE_TEX = null, ROCKET_TEX = null, CRAWLER_TEX = [], DRIFTER_TEX = [];
  var STAR_TEX = null, FROST_TEX = null, SHURIKEN_TEX = null, FIST_TEX = [], BOMB_TEX = null, SPIDER_TEX = [], PILOT_TEX = null, RIBBON_TEX = null, SKEL_TEX = [], ZOMBIE_TEX = [], NPC_TEX = {};

  // Tool sprites: 12x12, handle bottom-left, head top-right.
  function makePickaxe(head, headD) {
    return paint(12, 12, 1, function (px) {
      for (var i = 0; i < 7; i++) { px(2 + i, 10 - i, '#8a5a2b'); px(3 + i, 10 - i, '#6b4423'); }
      [[4, 2], [5, 1], [6, 1], [7, 1], [8, 1], [9, 2], [10, 3], [10, 4], [3, 3]].forEach(function (p) { px(p[0], p[1], head); });
      [[5, 2], [6, 2], [7, 2], [8, 2], [9, 3], [9, 4], [4, 3]].forEach(function (p) { px(p[0], p[1], headD); });
    });
  }
  function makeSword(blade, bladeD) {
    return paint(12, 12, 1, function (px) {
      for (var i = 0; i < 7; i++) { px(4 + i, 7 - i, blade); px(4 + i, 8 - i, bladeD); }
      px(11, 0, blade);
      px(2, 7, '#6b4423'); px(3, 8, '#6b4423'); px(4, 9, '#6b4423');   // crossguard
      px(1, 10, '#8a5a2b'); px(2, 9, '#8a5a2b'); px(0, 11, '#d8b04a');  // grip + pommel
    });
  }
  function makeArmorIcon(main, dark, light) {
    return tile(1, function (px) {
      for (var y = 3; y < 14; y++) for (var x = 3; x < 13; x++) {
        if (y < 5 && x > 5 && x < 10) continue;                 // neck hole
        if (y > 8 && (x < 4 || x > 11)) continue;
        px(x, y, x < 5 ? dark : x > 10 ? dark : main);
      }
      for (var k = 4; k < 12; k++) px(k, 13, dark);
      px(6, 6, light); px(6, 7, light); px(7, 6, light);
    });
  }

  function buildTextures() {
    var painters = {};
    painters[GRASS] = pGrass; painters[DIRT] = pDirt; painters[STONE] = pStone; painters[SAND] = pSand;
    painters[LOG] = pLog; painters[PLANKS] = pPlanks; painters[LEAVES] = pLeaves; painters[BEDROCK] = pBedrock;
    painters[COAL] = pOre(['#1e1e22', '#2c2c32', '#4a4a53']);
    painters[IRON] = pOre(['#c98d5f', '#a86f45', '#f0b88a']);
    painters[PLATFORM] = pPlatform; painters[WORKBENCH] = pWorkbench;
    painters[DOOR_CT] = pDoor(true, false); painters[DOOR_CB] = pDoor(false, false);
    painters[DOOR_OT] = pDoor(true, true); painters[DOOR_OB] = pDoor(false, true);
    painters[CHEST] = pChest; painters[TROPHY] = pTrophy; painters[LANTERN] = pLantern; painters[RED_BRICK] = pRedBrick;
    painters[DUNGEON_BRICK] = pDungeonBrick;
    painters[CLOUD] = pCloud; painters[WEB] = pWeb; painters[BED_L] = pBed(false); painters[BED_R] = pBed(true);
    painters[SAPLING] = pSapling; painters[TOWER_BRICK] = pTowerBrick;
    painters[PIGGY] = pPiggy; painters[RAIL] = pRail; painters[BEAM] = pBeam; painters[JUKEBOX] = pJukebox; painters[PET_HOUSE] = pPetHouse;
    painters[WATER] = pWater; painters[MOON_DUST] = pMoonDust; painters[MOON_ROCK] = pMoonRock; painters[MOONSTONE] = pMoonstone; painters[MOON_PANEL] = pMoonPanel;
    ROCKET_TEX = paintRocket();
    painters[ROCKET] = function (px, r, q) { q.imageSmoothingEnabled = true; q.drawImage(ROCKET_TEX, 3.5, 0, 9, 16); };
    painters[IRON_CHEST] = pChestStyle({ rim: '#4f5562', main: '#9aa2b0', dark: '#7d8594', light: '#c3c9d3', band: '#5f6674', stud: '#eef2f8', lock: '#ffd84a', lockD: '#b08a2a' });
    painters[DUNGEON_CHEST] = pChestStyle({ rim: '#c9a227', main: '#3a2f6a', dark: '#2a2150', light: '#5a4a9a', band: '#ffd84a', stud: '#fff3a0', lock: '#5ad8ff', lockD: '#2a8ad0' });
    for (var id in painters) {
      TEX[id] = [];
      for (var v = 0; v < 3; v++) TEX[id].push(tile(id * 97 + v * 13 + 1, painters[id]));
    }
    TORCH_TEX = [tile(1, pTorch(0)), tile(2, pTorch(1))];
    TEX[TORCH] = TORCH_TEX;
    WALLTEX[WALL_DIRT] = TEX[DIRT].map(function (c) { return darken(c, 0.58); });
    WALLTEX[WALL_STONE] = TEX[STONE].map(function (c) { return darken(c, 0.58); });
    WALLTEX[WALL_WOOD] = TEX[PLANKS].map(function (c) { return darken(c, 0.45); });
    WALLTEX[WALL_BRICK] = [0, 1, 2].map(function (v) { return darken(tile(900 + v, pBrick), 0.45); });
    WALLTEX[WALL_DUNGEON] = TEX[DUNGEON_BRICK].map(function (c) { return darken(c, 0.5); });
    WALLTEX[WALL_TOWER] = TEX[TOWER_BRICK].map(function (c) { return darken(c, 0.55); });
    WALLTEX[WALL_MINE] = TEX[PLANKS].map(function (c) { return darken(c, 0.68); });
    WALLTEX[WALL_MOON] = TEX[MOON_ROCK].map(function (c) { return darken(c, 0.62); });
    WALLTEX[WALL_HULL] = TEX[MOON_PANEL].map(function (c) { return darken(c, 0.55); });

    for (var s = 0; s < 4; s++) {
      CRACKS.push(tile(500 + s, function (px, r) {
        var lines = 2 + s * 2;
        for (var l = 0; l < lines; l++) {
          var x = 2 + ((r() * 12) | 0), y = 2 + ((r() * 12) | 0), len = 3 + ((r() * 4) | 0);
          var dx = r() < 0.5 ? 1 : -1, dy = r() < 0.5 ? 1 : -1;
          for (var k = 0; k < len; k++) {
            px(x, y, 'rgba(0,0,0,0.6)');
            if (r() < 0.5) x += dx; else y += dy;
          }
        }
      }));
    }

    TOOLS.wood_pick = makePickaxe('#c49358', '#8a5e30');
    TOOLS.stone_pick = makePickaxe('#a3a3ad', '#6e6e78');
    TOOLS.iron_pick = makePickaxe('#e3e8f0', '#9aa2b0');
    TOOLS.wood_sword = makeSword('#c49358', '#8a5e30');
    TOOLS.stone_sword = makeSword('#b0b0ba', '#77777f');
    TOOLS.iron_sword = makeSword('#eef2f8', '#a3abb8');
    TOOLS.starfury = makeSword('#ff9ad5', '#d04a9a');
    TOOLS.frost_blade = makeSword('#c8f2ff', '#4aa8dc');
    TOOLS.lunar_blade = makeSword('#d8fffa', '#4ac8bc');
    TOOLS.fishing_rod = paint(16, 16, 1, function (px) {
      for (var i = 0; i < 16; i++) { px(i, 15 - i, i < 5 ? '#6b4423' : i < 11 ? '#a8763e' : '#d8b07a'); if (i < 5) px(i + 1, 15 - i, '#8a5a2b'); }
      px(5, 12, '#8a94a8'); px(6, 12, '#5a6478'); px(5, 13, '#c3c9d3'); px(6, 13, '#8a94a8');
    });
    TOOLS.bone_pick = makePickaxe('#efe8d0', '#bdb39a');
    TOOLS.yuri_knife = paint(12, 12, 1, function (px) {
      for (var i = 0; i < 6; i++) { px(5 + i, 6 - i, '#f4f0fa'); px(6 + i, 6 - i, '#c9b8e0'); px(5 + i, 5 - i, '#ffffff'); }
      px(11, 0, '#ffffff'); px(4, 7, '#ffd84a'); px(3, 6, '#c9a227'); px(5, 8, '#c9a227');
      px(3, 8, '#7a4a9a'); px(2, 9, '#5a3478'); px(1, 10, '#7a4a9a'); px(0, 11, '#ff7ab8');
    });
    TOOLS.kunai = paint(12, 12, 1, function (px) {
      [[11, 0], [10, 1], [9, 2], [8, 3], [7, 4], [6, 5]].forEach(function (p) { px(p[0], p[1], '#c3c9d3'); });
      [[10, 2], [9, 3], [8, 4], [7, 5], [8, 2], [7, 3]].forEach(function (p) { px(p[0], p[1], '#6a7280'); });
      px(9, 1, '#eef2f8'); px(5, 6, '#a32c2c'); px(4, 7, '#e8e4d4'); px(3, 8, '#a32c2c');          // wrapped grip
      px(1, 9, '#6a7280'); px(2, 9, '#6a7280'); px(0, 10, '#6a7280'); px(2, 11, '#6a7280'); px(1, 11, '#6a7280'); px(3, 10, '#6a7280');   // ring
    });
    TOOLS.grapple = paint(12, 12, 1, function (px) {
      for (var i = 0; i < 6; i++) { px(1 + i, 10 - i, '#8a5a2b'); px(2 + i, 10 - i, '#6b4423'); }
      [[7, 3], [8, 2], [9, 1], [10, 0], [6, 1], [7, 0], [11, 4], [10, 5], [5, 2], [9, 6], [8, 3]].forEach(function (p) { px(p[0], p[1], '#a3abb8'); });
      px(11, 0, '#eef2f8');
    });
    SHURIKEN_TEX = pixelArt(['...w...', '...gw..', 'w.gkg..', '.gk.kgw', '..gkg.w', '..wg...', '...w...'], { w: '#eef2f8', g: '#a3abb8', k: '#4f5562' });
    FIST_TEX = [pixelArt(['.ooooo.', 'ossssso', 'osSssSo', 'ossssso', 'osSssSo', 'ossssso', '.ooooo.'], { o: '#8a5a38', s: '#f2c49b', S: '#d9a47c' }),
                pixelArt(['.ooooo.', 'ossssso', 'osSssSo', 'ossssso', 'osSssSo', 'ossssso', '.ooooo.'], { o: '#8a2c40', s: '#ff9aa8', S: '#e8647a' })];
    TOOLS.optic_staff = paint(12, 12, 1, function (px) {
      for (var i = 0; i < 7; i++) { px(1 + i, 10 - i, '#4a3a5a'); px(2 + i, 10 - i, '#6a5a7a'); }
      px(8, 2, '#f2ede6'); px(9, 2, '#f2ede6'); px(8, 3, '#f2ede6'); px(10, 1, '#f2ede6'); px(9, 1, '#e84a5f'); px(10, 2, '#e84a5f'); px(11, 0, '#ff9aa8'); px(9, 3, '#c0392b');
    });
    // Watcher Eye: [0] = phase 1 (iris), [1] = phase 2 (jagged maw). Looks to the right (+x).
    [0, 1].forEach(function (ph) {
      EYE_TEX[ph] = paint(44, 40, 40 + ph, function (px, r) {
        var cx = 22, cy = 20, R = 17.5, x, y;
        for (y = 0; y < 40; y++) for (x = 0; x < 44; x++) {
          var dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
          if (d <= R) px(x, y, d > R - 1.5 ? '#b89c94' : r() < 0.04 ? '#ffd6d0' : '#f2ede6');
        }
        for (var v = 0; v < 9; v++) {                         // veins creeping in from the back
          var a = Math.PI * 0.55 + r() * Math.PI * 0.9, vx = cx + Math.cos(a) * R, vy = cy + Math.sin(a) * R;
          for (var k = 0; k < 9; k++) { px(Math.round(vx), Math.round(vy), '#c0392b'); vx -= Math.cos(a) * 1.2 + (r() - 0.5); vy -= Math.sin(a) * 1.2 + (r() - 0.5); }
        }
        for (y = 8; y < 32; y += 3) { px(2, y, '#c0392b'); px(1, y + 1, '#8a1f2b'); px(3, y + 1, '#e84a5f'); }      // trailing tendrils
        if (ph === 0) {
          for (y = 0; y < 40; y++) for (x = 0; x < 44; x++) {
            var ix = x - 30, iy = y - cy, id2 = ix * ix + iy * iy;
            if (id2 <= 64) px(x, y, id2 <= 16 ? '#0d0d14' : id2 >= 49 ? '#24508f' : '#3a7bd5');
          }
          px(28, 16, '#ffffff'); px(29, 16, '#ffffff'); px(28, 17, '#ffffff');
        } else {
          for (y = 0; y < 40; y++) for (x = 0; x < 44; x++) {
            var mx = x - 31, my = y - cy;
            if (mx * mx / 110 + my * my / 70 <= 1 && x <= 40) px(x, y, mx * mx / 110 + my * my / 70 > 0.7 ? '#5a0d18' : '#22060a');
          }
          for (x = 24; x <= 38; x += 3) {                     // jagged teeth
            for (var tk = 0; tk < 3; tk++) { px(x + 1, cy - 8 + tk + Math.abs(x - 31) / 4 | 0, '#fff6e8'); px(x + 1, cy + 7 - tk - (Math.abs(x - 31) / 4 | 0), '#fff6e8'); }
            px(x, cy - 8 + (Math.abs(x - 31) / 4 | 0), '#fff6e8'); px(x, cy + 7 - (Math.abs(x - 31) / 4 | 0), '#fff6e8');
          }
        }
      });
    });
    NIGHTEYE_TEX = pixelArt(['....wwwwww......', '..wwwwwwwwww....', '.wwwvwwwwbbbw...', 'rwwwwwwwbbkbbw..', 'rrwwwvwwbkkkbw..', 'rrwwwwwwbbkbbw..',
      'rwwwwvwwwbbbw...', '.wwwwwwwwwww....', '..wwwwwwwww.....', '....wwwwww......', '................', '................'],
      { w: '#f2ede6', v: '#c0392b', r: '#e84a5f', b: '#3a7bd5', k: '#0d0d14' });
    TOOLS.wand_sparking = paint(12, 12, 1, function (px) {
      for (var i = 0; i < 7; i++) { px(1 + i, 10 - i, '#8a5a2b'); px(2 + i, 10 - i, '#6b4423'); }
      px(9, 2, '#ff5a3d'); px(10, 2, '#ff5a3d'); px(9, 1, '#ffb340'); px(10, 1, '#ff5a3d'); px(11, 0, '#ffd84a'); px(8, 3, '#c9a227');
    });
    STAR_TEX = pixelArt(['...y...', '..yYy..', 'yyYWYyy', '.yYWYy.', '..yYy..', '.y...y.', 'y.....y'], { y: '#ffd84a', Y: '#fff3a0', W: '#ffffff' });
    FROST_TEX = pixelArt(['...bbBW.', 'bbBBWWWW', '...bbBW.'], { b: '#3a9ad9', B: '#8fd8ff', W: '#ffffff' });
    BOMB_TEX = pixelArt(['......f...', '.....f....', '....kkk...', '..kkkkkkk.', '.kkwkkkkkk', '.kwkkkkkkk', '.kkkkkkkkk', '.kkkkkkkkk', '.kkkkkkkkk', '..kkkkkkk.', '...kkkkk..'],
      { k: '#2a2a30', w: '#6a6a78', f: '#c9a227' });
    var spiderPal = { a: '#62587a', b: '#463d58', B: '#75668f', e: '#ff4a4a', r: '#a32c4a' };
    SPIDER_TEX = [
      pixelArt(['....a........a....', '...a.a......a.a...', '..a..abbbbbba..a..', '.a..abBBBBBBba..a.', 'a..a.bBBrrBBbbb..a', '..a..bBBrrBBbeeb..', '.a.a.bbBBBBbbbbb..', 'a..a..abbbba.ab...', '..a..a......a..a..', '.a...a......a...a.'], spiderPal),
      pixelArt(['..................', '...aa......aa.....', '..a..abbbbbba.a...', '.a.aabBBBBBBba.a..', '.a.a.bBBrrBBbbb.a.', 'a.a..bBBrrBBbeeb.a', '..a..bbBBBBbbbbb..', '.a.a..abbbba.aba..', '.a..a.a....a...a..', '..a..a......a.a...'], spiderPal)
    ];
    RIBBON_TEX = pixelArt(['ww...ww.', 'wWw.wWw.', 'wWWgWWw.', '.wwgww..', '..wWw...', '.wW.Ww..', '.w...w..'], { w: '#ffffff', W: '#dbe4f2', g: '#4fbf7a' });
    PILOT_TEX = pixelArt(['..bbbbbb..', '.bBBBBBBb.', 'bBBBBBBBBb', 'bBgGGgGGg.', 'bBgWGgWGg.', 'bB.ggggg..', 'bb........', 'bb........', '.b........'], { b: '#4a2d16', B: '#7a4c28', g: '#3a3a44', G: '#6fc4ff', W: '#dff4ff' });
    var skelTop = ['....wwwww.....', '...wwwwwww....', '...wwwwwwww...', '...wwwkwwkw...', '...wwwkwwkw...', '...swwwwwww...', '....wkwkww....', '.....wwww.....',
      '......ww......', '....wwwwww....', '...ww.ww.ww...', '...w.wwww.w...', '...w..ww..w...', '...ww.ww.ww...', '...w.wwww.w...', '...w..ww..w...', '...ww.ww.ww...', '.....wwww.....', '....ww..ww....', '....w....w....'];
    var skelPal = { w: '#e8e4d4', s: '#b8b2a0', k: '#1a1a1a' };
    SKEL_TEX = [
      pixelArt(skelTop.concat(['....w....w....', '....w....w....', '....w....w....', '....s....s....', '....w....w....', '....w....w....', '....w....w....', '...ww...ww....']), skelPal),
      pixelArt(skelTop.concat(['...w......w...', '...w......w...', '..w........w..', '..s........s..', '..w........w..', '.w..........w.', '.w..........w.', 'ww.........ww.']), skelPal)
    ];
    var zTop = ['....hhhhhh....', '...hhhhhhhh...', '...ggggggggg..', '...gggggrgg...', '...gggggkgg...', '...dgggggggg..', '...gggkkggg...', '....ggggggg...', '.....gggg.....',
      '....ccccccgggg', '....ccccccdddd', '....ccbccc....', '....cccccc....', '....ccccbc....', '....cccccc....', '....cccccc....', '....pppppp....', '....pppppp....'];
    var zPal = { h: '#2f3a2a', g: '#6fae5a', d: '#4f8a3e', r: '#ff5a3a', k: '#1a1a1a', c: '#5a6fa8', b: '#3d4f80', p: '#3a3550' };
    ZOMBIE_TEX = [
      pixelArt(zTop.concat(['....pp..pp....', '....pp..pp....', '....pp..pp....', '....pp..pp....', '....pp..pp....', '....gg..pp....', '....gg..pp....', '....gg..gg....', '....dd..dd....', '...ddd.ddd....']), zPal),
      pixelArt(zTop.concat(['...pp....pp...', '...pp....pp...', '..pp......pp..', '..pp......pp..', '..pp......pp..', '..gg......pp..', '.gg........pp.', '.gg........gg.', '.dd........dd.', 'ddd.......ddd.']), zPal)
    ];
    NPC_TEX.merchant = pixelArt(['................', '......hhhh......', '.....hhhhhh.....', '.....hhhhhh.....', '...hhHHHHHHhh...', '..hhhhhhhhhhhh..', '.....ssssss.....',
      '.....ssssks.....', '.....Sssssss....', '.....wwwwwww....', '.....wwwwwww....', '......wwwww.....', '.gggccccwwcc....', '.gGgcccccccc....', '.gGgccccccccs...',
      '.gGgcccCcccc....', '.gGgccccccccs...', '.gggbbbbybbb....', '.gggcccccccc....', '..ggCccccccC....', '....cccccccc....', '....CccccccC....', '.....pppppp.....',
      '.....pppppp.....', '.....pp..pp.....', '.....pp..pp.....', '.....pp..pp.....', '.....pp..pp.....', '.....pp..pp.....', '....ooo.ooo.....', '....ooo.ooo.....', '................'],
      { s: '#f2c49b', S: '#d9a47c', k: '#1d1d2b', w: '#e8e8e8', W: '#bdbdbd', h: '#5a3d20', H: '#c9a227', c: '#7a4a8a', C: '#5a3468', b: '#3b2a1a', y: '#ffd84a', p: '#4a4a5a', o: '#3a2414', g: '#8a5e30', G: '#6b4423' });
    NPC_TEX.miner = pixelArt(['................', '......yyyy......', '.....yyyyyy.....', '....yyyyyyyyl...', '....YYYYYYYYYY..', '.....wwwwww.....', '.....wwkwwk.....', '.....wwkwwk.....',
      '.....swwwwww....', '......wkwkw.....', '.......www......', '........w.......', '.....vvvvvv.....', '....wvwwwwvw....', '....wv.ww.vw....', '....wvwwwwvw....', '....wv.ww.vw....',
      '....wvwwwwvw....', '....wbbbbbbw....', '......wwww......', '.....ww..ww.....', '.....w....w.....', '.....w....w.....', '.....w....w.....', '.....s....s.....', '.....w....w.....',
      '.....w....w.....', '.....w....w.....', '.....w....w.....', '....ooo..ooo....', '....ooo..ooo....', '................'],
      { w: '#e8e4d4', s: '#b8b2a0', k: '#1a1a1a', y: '#e0b020', Y: '#b08a10', l: '#fff6c0', v: '#8a6a3a', b: '#5a3d20', o: '#3a2414' });
    // Bow held across the hand: string along the top, wood bowing away from the player.
    TOOLS.bow = paint(15, 7, 1, function (px) {
      for (var x = 0; x < 15; x++) {
        var a = Math.round(5 * Math.sin(Math.PI * x / 14));
        px(x, a + 1, '#8a5a2b'); if (a > 1) px(x, a, '#b07c45');
        if (a > 0) px(x, 0, 'rgba(235,235,235,0.9)');
      }
    });
    ARROW_TEX = paint(12, 3, 1, function (px) {
      for (var x = 2; x < 10; x++) px(x, 1, '#8a5a2b');
      px(0, 0, '#ffffff'); px(1, 0, '#ffffff'); px(0, 2, '#ffffff'); px(1, 2, '#ffffff'); px(1, 1, '#dddddd');
      px(10, 0, '#a3abb8'); px(10, 1, '#d7dce4'); px(10, 2, '#a3abb8'); px(11, 1, '#eef2f8');
    });

    // Icons (16x16) for every item.
    ITEM_ORDER.forEach(function (key) {
      var it = ITEMS[key];
      if (it.kind === 'block') ICONS[key] = it.place === TORCH ? TORCH_TEX[0] : TEX[it.place][0];
      else if (TOOLS[key]) ICONS[key] = (function (t) { var c = makeCanvas(TS, TS); c.getContext('2d').drawImage(t, 2, 2); return c; })(TOOLS[key]);
    });
    CRAWLER_TEX = [0, 1].map(function (fr) {               // a many-legged shell that walks on crystal points
      return paint(24, 16, 5, function (px, r, q) {
        function R(c, x, y, w, h) { q.fillStyle = c; q.fillRect(x, y, w, h); }
        [3, 8, 13, 18].forEach(function (x, i) { var up = (i + fr) % 2; R('#3a3550', x, 10, 2, 5 - up); R('#7ff0e0', x - (up ? 0 : 1), 14 - up, 2, 2); });
        R('#2a2640', 2, 5, 19, 6); R('#5a5480', 3, 4, 17, 6); R('#7a74a8', 5, 2, 12, 5); R('#9a94c8', 7, 2, 6, 2);
        R('#4ac8bc', 6, 1, 2, 3); R('#7ff0e0', 10, 0, 3, 3); R('#4ac8bc', 15, 1, 2, 3);
        R('#2a2640', 19, 6, 4, 5); R('#ff7ad0', 20, 7, 2, 2); R('#ffffff', 21, 7, 1, 1); R('#e8e4d4', 22, 10, 1, 2); R('#e8e4d4', 20, 10, 1, 2);
      });
    });
    DRIFTER_TEX = [0, 1, 2].map(function (fr) {            // a glowing bell with trailing arms
      return paint(20, 24, 6, function (px) {
        for (var y = 0; y < 11; y++) for (var x = 0; x < 20; x++) { var dx = (x - 9.5) / 9.2, dy = (y - 10) / 9.6, d = dx * dx + dy * dy; if (d <= 1) px(x, y, d > 0.8 ? '#5a3a9a' : x < 8 && y < 6 ? '#e8c8ff' : d > 0.45 ? '#a06ae8' : '#c89aff'); }
        [[6, 6], [12, 6]].forEach(function (e) { px(e[0], e[1], '#1a1030'); px(e[0] + 1, e[1], '#1a1030'); px(e[0], e[1] + 1, '#1a1030'); px(e[0] + 1, e[1] + 1, '#1a1030'); px(e[0], e[1], '#7ff0e0'); });
        [2, 6, 10, 14, 17].forEach(function (x, i) { var len = 8 + (i * 5) % 5; for (var k = 0; k < len; k++) px(x + Math.round(Math.sin(k * 0.8 + fr * 2.1 + i)), 11 + k, k > len - 3 ? '#7ff0e0' : k % 2 ? '#7a4ac8' : '#a06ae8'); });
      });
    });
    function fishIcon(seed, a, b, c, fin) { return tile(seed, function (px) {
      for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) { var dx = (x - 8.5) / 5.6, dy = (y - 8) / 3.6, d = dx * dx + dy * dy; if (d <= 1) px(x, y, d > 0.75 ? b : y > 9 ? c : a); }
      [[2, 5], [2, 6], [3, 6], [3, 7], [2, 10], [2, 11], [3, 9], [3, 10], [1, 4], [1, 12], [4, 8]].forEach(function (p) { px(p[0], p[1], fin); });
      px(8, 4, fin); px(9, 4, fin); px(7, 4, fin); px(8, 3, fin); px(8, 12, fin); px(9, 12, fin);
      px(12, 7, '#ffffff'); px(12, 8, '#14141c'); px(10, 7, b); px(10, 8, b); px(10, 9, b);
    }); }
    ICONS.bass = fishIcon(40, '#6f9a4a', '#4a6f30', '#d8e0b0', '#55803a');
    ICONS.trout = fishIcon(41, '#c98a7a', '#8a5a5a', '#f0d8c8', '#a86a60');
    ICONS.golden_carp = fishIcon(42, '#ffd84a', '#c9922a', '#fff3a0', '#ff9a3d');
    ICONS.glow_eel = tile(43, function (px) {
      for (var i = 0; i < 26; i++) { var x = Math.round(1 + i * 0.52), y = Math.round(8 + Math.sin(i * 0.42) * 4); px(x, y - 1, '#1c6a6a'); px(x, y, i % 4 < 2 ? '#7ff0e0' : '#2fb0a8'); px(x, y + 1, '#1c6a6a'); }
      px(14, 4, '#ffffff'); px(14, 5, '#14141c');
    });
    ICONS.cooked_fish = tile(44, function (px, r, q) { q.drawImage(fishIcon(45, '#c8843a', '#7a4418', '#e8b068', '#8a5020'), 0, 0); [[7, 7], [8, 6], [9, 9], [6, 9]].forEach(function (p) { px(p[0], p[1], '#5a3010'); px(p[0] + 1, p[1], '#5a3010'); }); [[5, 1], [9, 0], [12, 2]].forEach(function (p) { px(p[0], p[1], '#d8d8e0'); px(p[0], p[1] + 1, '#b0b0bc'); }); });
    ICONS.old_boot = tile(46, function (px, r, q) {
      function R(c, x, y, w, h) { q.fillStyle = c; q.fillRect(x, y, w, h); }
      R('#4a3020', 4, 2, 6, 10); R('#6b4a30', 5, 3, 4, 8); R('#4a3020', 4, 9, 10, 4); R('#6b4a30', 5, 9, 8, 3); R('#2a1a10', 3, 13, 11, 1); R('#8a6a48', 5, 3, 1, 5); R('#d8c8a0', 7, 5, 2, 1); R('#d8c8a0', 7, 7, 2, 1); R('#3fa64a', 11, 8, 2, 1);
    });
    function crateIcon(seed, a, b, c) { return tile(seed, function (px, r, q) {
      function R(k, x, y, w, h) { q.fillStyle = k; q.fillRect(x, y, w, h); }
      R(b, 1, 2, 14, 13); R(a, 2, 3, 12, 11); for (var i = 0; i < 10; i++) { px(3 + i, 4 + i, b); px(4 + i, 4 + i, b); } R(b, 2, 5, 12, 1); R(b, 2, 11, 12, 1); [[2, 3], [13, 3], [2, 13], [13, 13]].forEach(function (p) { px(p[0], p[1], c); }); R('#4a90e0', 0, 14, 16, 2); R('#9cd4ff', 1, 14, 5, 1); R('#9cd4ff', 9, 14, 4, 1);
    }); }
    ICONS.wood_crate = crateIcon(47, '#b07c45', '#7a5028', '#e8c890');
    ICONS.iron_crate = crateIcon(48, '#a3abb8', '#5f6674', '#ffd84a');
    function bucketIcon(seed, full) { return tile(seed, function (px, r, q) {
      function R(k, x, y, w, h) { q.fillStyle = k; q.fillRect(x, y, w, h); }
      for (var i = 0; i < 9; i++) px(3 + i + (i > 0 ? 0 : 0), i < 2 || i > 6 ? 4 : i < 3 || i > 5 ? 3 : 2, '#6a7280');
      for (i = 0; i < 9; i++) { var n = Math.round(i * 0.22); R('#5f6674', 2 + n, 6 + i, 12 - n * 2, 1); R('#a3abb8', 3 + n, 6 + i, 10 - n * 2, 1); R('#d8dde6', 4 + n, 6 + i, 2, 1); }
      R(full ? '#2f6fd6' : '#3a3f4c', 3, 5, 10, 2); if (full) R('#9cd4ff', 4, 5, 5, 1);
    }); }
    ICONS.bucket = bucketIcon(49, false); ICONS.water_bucket = bucketIcon(50, true);
    ICONS.stardust = tile(51, function (px) { [[4, 5], [11, 3], [8, 9], [3, 12], [12, 12]].forEach(function (p, i) { var c = i % 2 ? '#c89aff' : '#7ff0e0'; px(p[0], p[1], '#ffffff'); px(p[0] - 1, p[1], c); px(p[0] + 1, p[1], c); px(p[0], p[1] - 1, c); px(p[0], p[1] + 1, c); if (i === 2) { px(p[0] - 2, p[1], c); px(p[0] + 2, p[1], c); px(p[0], p[1] - 2, c); px(p[0], p[1] + 2, c); } }); });
    ICONS.space_suit = (function () {
      var c = makeArmorIcon('#e4e8f2', '#9aa4b8', '#ffffff'), q = c.getContext('2d');
      q.fillStyle = '#f0a83a'; q.fillRect(4, 8, 8, 1); q.fillStyle = '#3a8ac8'; q.fillRect(6, 1, 4, 3); q.fillStyle = '#d8f6ff'; q.fillRect(6, 1, 2, 1); q.fillStyle = '#e8414f'; q.fillRect(6, 10, 2, 2);
      return c;
    })();
    ICONS.moon_boots = tile(52, function (px, r, q) {
      function R(k, x, y, w, h) { q.fillStyle = k; q.fillRect(x, y, w, h); }
      [1, 8].forEach(function (x) { R('#9aa4b8', x, 3, 5, 9); R('#e4e8f2', x + 1, 4, 3, 7); R('#9aa4b8', x, 9, 7, 4); R('#e4e8f2', x + 1, 9, 5, 3); R('#4ac8bc', x, 13, 7, 2); R('#7ff0e0', x + 1, 13, 5, 1); R('#f0a83a', x + 1, 6, 3, 1); });
    });
    ICONS.gel = tile(9, function (px) {
      for (var y = 4; y < 14; y++) for (var x = 2; x < 14; x++) {
        var dx = (x - 7.5) / 5.5, dy = (y - 10) / 5, d = dx * dx + dy * dy;
        if (d <= 1) px(x, y, d > 0.65 ? '#2d6fc4' : '#4fa3ff');
      }
      px(5, 7, '#cfe7ff'); px(6, 7, '#cfe7ff'); px(5, 8, '#cfe7ff');
    });
    function makePotion(seed, hi, lo, glint) { return tile(seed, function (px) {
      for (var y = 1; y < 4; y++) { px(7, y, '#8a5a2b'); px(8, y, '#8a5a2b'); }
      for (y = 4; y < 6; y++) { px(6, y, '#cfe7ff'); px(9, y, '#cfe7ff'); px(7, y, '#e8f4ff'); px(8, y, '#e8f4ff'); }
      for (y = 6; y < 15; y++) for (var x = 3; x < 13; x++) {
        var dx = (x - 7.5) / 5, dy = (y - 10.5) / 4.6;
        if (dx * dx + dy * dy > 1) continue;
        var edge = dx * dx + dy * dy > 0.7;
        px(x, y, edge ? '#cfe7ff' : y < 8 ? '#e8f4ff' : y < 10 ? hi : lo);
      }
      px(5, 10, glint);
    }); }
    ICONS.potion = makePotion(10, '#ff6f7f', '#e8414f', '#ffd0d6');
    ICONS.tele_potion = makePotion(22, '#b58cff', '#7a3ff0', '#e8dcff');
    ICONS.rubber = tile(23, function (px) {
      for (var y = 4; y < 14; y++) for (var x = 2; x < 14; x++) {
        if ((x === 2 || x === 13) && (y === 4 || y === 13)) continue;
        px(x, y, x === 2 || x === 13 || y === 13 ? '#8f4a3a' : y === 4 ? '#ffb39a' : (y === 8 ? '#b9604a' : '#e0816a'));
      }
      px(4, 6, '#ffd6c8'); px(5, 6, '#ffd6c8');
    });
    ICONS.shuriken = tile(24, function (px, r, g) { g.save(); g.imageSmoothingEnabled = false; g.drawImage(SHURIKEN_TEX, 1, 1, 14, 14); g.restore(); });
    [['rubber_fist', 0, '#f2c49b', '#d9a47c'], ['gear2_fist', 1, '#ff9aa8', '#e8647a']].forEach(function (F) {
      ICONS[F[0]] = tile(25, function (px, r, g) {
        for (var k = 0; k < 8; k++) { px(k, 14 - k + (k % 4 === 1 ? 1 : 0), F[2]); px(k + 1, 14 - k + (k % 4 === 1 ? 1 : 0), F[3]); }   // stretchy arm
        g.drawImage(FIST_TEX[F[1]], 7, 2);
        if (F[1]) { px(3, 3, '#ffffff'); px(4, 2, '#ffe0e6'); px(5, 4, '#ffffff'); px(12, 0, '#ffe0e6'); px(13, 12, '#ffffff'); px(12, 13, '#ffe0e6'); }   // steam
      });
    });
    ICONS.rasengan = tile(26, function (px) {
      for (var y = 1; y < 15; y++) for (var x = 1; x < 15; x++) {
        var dx = x - 7.5, dy = y - 7.5, d = Math.sqrt(dx * dx + dy * dy);
        if (d > 6.6) continue;
        var sw = Math.sin(Math.atan2(dy, dx) * 3 + d * 1.1);
        px(x, y, d < 1.8 ? '#ffffff' : d > 5.7 ? '#2a6ad0' : sw > 0.35 ? '#e0f6ff' : sw > -0.3 ? '#8fd8ff' : '#4aa0f0');
      }
    });
    ICONS.bed = tile(27, function (px, r, g) { g.drawImage(TEX[BED_L][0], 0, 0, 16, 16, 0, 2, 8, 12); g.drawImage(TEX[BED_R][0], 0, 0, 16, 16, 8, 2, 8, 12); });
    ICONS.cloth = tile(28, function (px) {
      for (var y = 3; y < 14; y++) for (var x = 2; x < 14; x++) px(x, y, y === 3 || x === 2 ? '#ffffff' : y === 13 || x === 13 ? '#a9b0c2' : (x + y) % 4 === 0 ? '#cdd3e0' : '#e4e8f1');
      for (x = 5; x < 14; x++) px(x, 8, '#b6bdcd');
    });
    ICONS.pilot_helmet = tile(29, function (px, r, g) { g.drawImage(PILOT_TEX, 1, 2, 14, 13); });
    ICONS.yuris_pen = tile(30, function (px) {
      for (var k = 0; k < 9; k++) { px(4 + k, 12 - k, '#ff7ab8'); px(5 + k, 12 - k, '#d0447f'); px(4 + k, 11 - k, '#ffb3d6'); }
      px(3, 13, '#e8ecf4'); px(2, 14, '#2a2a38'); px(4, 13, '#a9b0c2'); px(3, 12, '#ffffff');
      px(13, 2, '#8a2c5a'); px(14, 2, '#8a2c5a'); px(13, 3, '#8a2c5a'); px(10, 7, '#ffd84a'); px(11, 6, '#ffd84a'); px(12, 7, '#ffd84a');
    });
    ICONS.cloud_boots = tile(31, function (px) {
      [1, 8].forEach(function (ox) {
        for (var y = 3; y < 11; y++) for (var x = 1; x < 5; x++) px(ox + x, y, y === 3 ? '#6fb4ff' : x === 1 ? '#a9c4ee' : '#dbe8ff');
        for (x = 1; x < 7; x++) { px(ox + x, 10, '#f4f8ff'); px(ox + x, 11, '#dbe8ff'); }
        for (x = 0; x < 7; x++) px(ox + x, 12 + (x % 2), '#ffffff');
        for (x = 0; x < 7; x++) px(ox + x, 12, '#ffffff');
      });
    });
    ICONS.amulet_sparking = tile(32, function (px) {
      [[3, 1], [3, 2], [4, 3], [4, 4], [5, 5], [6, 6], [12, 1], [12, 2], [11, 3], [11, 4], [10, 5], [9, 6]].forEach(function (p) { px(p[0], p[1], '#d8b04a'); });
      for (var y = 7; y < 15; y++) for (var x = 4; x < 12; x++) {
        var dd = Math.abs(x - 7.5) + Math.abs(y - 10.5);
        if (dd <= 4) px(x, y, dd > 3 ? '#c9a227' : dd > 2 ? '#2a6ad0' : dd > 1 ? '#5ab4ff' : '#e0f6ff');
      }
      px(2, 9, '#ffd84a'); px(13, 12, '#ffd84a'); px(13, 8, '#ff9a3d');
    });
    ICONS.rope = tile(33, function (px) {                    // a tidy coil
      for (var y = 2; y < 15; y++) for (var x = 1; x < 15; x++) {
        var dx = (x - 7.5) / 6.4, dy = (y - 8) / 6, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= 1 && d > 0.36) px(x, y, (x + y * 2 + (d * 9 | 0)) % 4 === 0 ? '#8a6a3a' : d > 0.68 ? '#c9a468' : '#b08a50');
      }
      px(13, 13, '#c9a468'); px(14, 14, '#c9a468'); px(14, 15, '#8a6a3a');
    });
    ICONS.hanging_rope = tile(34, function (px, r, g) {      // the same coil, humming with teleport magic
      g.drawImage(ICONS.rope, 0, 0);
      [[7, 7], [8, 8], [7, 9], [8, 6], [2, 2], [13, 2], [1, 13], [12, 5]].forEach(function (p, i) { px(p[0], p[1], i % 2 ? '#e8dcff' : '#b58cff'); });
    });
    ICONS.monika_ribbon = tile(35, function (px) {
      var y, k;
      for (k = 0; k < 6; k++) for (y = 5 - (k >> 1); y <= 8 + (k >> 1); y++) { var e = y === 5 - (k >> 1) || y === 8 + (k >> 1); px(6 - k, y, e ? '#b9c4d8' : '#ffffff'); px(9 + k, y, e ? '#b9c4d8' : '#ffffff'); }
      for (y = 5; y < 9; y++) { px(7, y, '#dfe6f2'); px(8, y, '#c9d3e6'); }
      for (k = 0; k < 6; k++) { px(6 - (k >> 1), 9 + k, '#ffffff'); px(5 - (k >> 1), 9 + k, '#c9d3e6'); px(9 + (k >> 1), 9 + k, '#ffffff'); px(10 + (k >> 1), 9 + k, '#c9d3e6'); }
      px(7, 6, '#4fbf7a'); px(8, 7, '#4fbf7a');
    });
    ICONS.summon_scroll = tile(36, function (px) {
      var x, y;
      for (y = 2; y < 14; y++) for (x = 3; x < 13; x++) px(x, y, y < 4 || y > 11 ? (y === 2 || y === 13 ? '#8a5e30' : '#c48d53') : x === 3 || x === 12 ? '#d8c9a0' : '#f4e8c8');
      [2, 3, 12, 13].forEach(function (yy) { px(2, yy, '#a32c2c'); px(13, yy, '#a32c2c'); });
      for (x = 5; x < 11; x++) { px(x, 5, '#2a2a38'); px(x, 8, '#a32c2c'); }
      px(7, 6, '#2a2a38'); px(8, 7, '#2a2a38'); px(6, 9, '#a32c2c'); px(9, 9, '#a32c2c'); px(7, 10, '#a32c2c'); px(8, 10, '#a32c2c');
    });
    ICONS.ninja_armor = (function () {
      var c = makeArmorIcon('#2c334a', '#14172a', '#5a6488'), q = c.getContext('2d');
      q.fillStyle = '#c8323f'; q.fillRect(4, 9, 8, 2); q.fillRect(5, 11, 1, 3); q.fillRect(5, 3, 6, 1);
      return c;
    })();
    ICONS.door = tile(11, function (px) {
      for (var y = 1; y < 16; y++) for (var x = 4; x < 12; x++) px(x, y, (x === 4 || x === 11 || y === 1) ? '#6b4423' : (x % 3 === 0 ? '#8a5e30' : '#b07c45'));
      for (y = 3; y < 6; y++) for (x = 6; x < 10; x++) px(x, y, '#6fa8dc');
      px(10, 9, '#ffd84a');
    });
    ICONS.wood_wall = WALLTEX[WALL_WOOD][0]; ICONS.stone_wall = WALLTEX[WALL_BRICK][0]; ICONS.dungeon_wall = WALLTEX[WALL_DUNGEON][0]; ICONS.tower_wall = WALLTEX[WALL_TOWER][0]; ICONS.hull_wall = WALLTEX[WALL_HULL][0];
    ICONS.bow = tile(12, function (px) {
      for (var t = 0; t <= 1.0001; t += 0.04) {
        var bx = 2 + t * 11, by = 13 - t * 11, b = Math.sin(Math.PI * t) * 4.5;
        px(Math.round(bx + b * 0.71), Math.round(by + b * 0.71), '#8a5a2b');
        px(Math.round(bx + b * 0.71) + 1, Math.round(by + b * 0.71), '#b07c45');
        px(Math.round(bx), Math.round(by), '#e6e6e6');
      }
    });
    ICONS.arrow = tile(13, function (px) {
      for (var k = 4; k < 12; k++) px(k, 15 - k, '#8a5a2b');
      px(12, 2, '#d7dce4'); px(13, 2, '#eef2f8'); px(12, 3, '#a3abb8'); px(11, 2, '#a3abb8'); px(13, 1, '#eef2f8');
      px(2, 12, '#ffffff'); px(3, 13, '#ffffff'); px(2, 13, '#dddddd'); px(3, 12, '#ffffff'); px(4, 13, '#dddddd'); px(2, 11, '#dddddd');
    });
    ICONS.slime_crown = tile(14, function (px) {
      for (var y = 9; y < 14; y++) for (var x = 2; x < 14; x++) px(x, y, y === 13 ? '#a8841c' : y === 9 ? '#ffe98a' : '#ffd84a');
      [[2, 4], [5, 6], [7, 3], [8, 3], [10, 6], [13, 4]].forEach(function (s) { for (var yy = s[1]; yy < 9; yy++) px(s[0], yy, '#ffd84a'); });
      px(7, 2, '#ffe98a'); px(8, 2, '#ffe98a'); px(7, 11, '#e8414f'); px(8, 11, '#e8414f'); px(4, 11, '#4fa3ff'); px(11, 11, '#4fa3ff');
    });
    ICONS.royal_gel = tile(15, function (px) {
      for (var y = 6; y < 15; y++) for (var x = 2; x < 14; x++) {
        var dx = (x - 7.5) / 5.5, dy = (y - 10.5) / 4.6, d = dx * dx + dy * dy;
        if (d <= 1) px(x, y, d > 0.65 ? '#b0378f' : '#ff7ad9');
      }
      px(5, 9, '#ffd6f2'); px(6, 9, '#ffd6f2');
      drawMiniCrown(px, 5, 2);
    });
    ICONS.coin = tile(16, function (px) {
      for (var y = 2; y < 15; y++) for (var x = 2; x < 15; x++) {
        var dx = (x - 8) / 6, dy = (y - 8) / 6, d = dx * dx + dy * dy;
        if (d <= 1) px(x, y, d > 0.7 ? '#a8841c' : (x + y < 13 ? '#fff3a0' : '#ffd84a'));
      }
      for (y = 5; y < 12; y++) px(8, y, '#c9a227');
      px(7, 6, '#c9a227'); px(9, 10, '#c9a227');
    });
    ICONS.bone = tile(17, function (px) {
      for (var k = 4; k < 12; k++) { px(k, 15 - k, '#e8e4d4'); px(k + 1, 15 - k, '#b8b2a0'); }
      [[2, 12], [3, 13], [2, 13], [3, 11], [12, 2], [13, 3], [13, 2], [11, 3], [12, 4], [4, 12]].forEach(function (q) { px(q[0], q[1], '#e8e4d4'); });
    });
    ICONS.bomb = tile(18, function (px) {
      for (var y = 5; y < 15; y++) for (var x = 3; x < 13; x++) {
        var dx = (x - 7.5) / 5, dy = (y - 10) / 5;
        if (dx * dx + dy * dy <= 1) px(x, y, (x === 5 && y === 8) || (x === 6 && y === 7) ? '#6a6a78' : '#2a2a30');
      }
      px(9, 4, '#c9a227'); px(10, 3, '#c9a227'); px(11, 2, '#ffd84a'); px(12, 1, '#ff7a1a');
    });
    ICONS.lens = tile(19, function (px) {
      for (var y = 3; y < 14; y++) for (var x = 3; x < 14; x++) {
        var dx = (x - 8) / 5, dy = (y - 8) / 5, d = dx * dx + dy * dy;
        if (d <= 1) px(x, y, d > 0.7 ? '#24508f' : d < 0.25 ? '#0d0d14' : '#3a7bd5');
      }
      px(6, 6, '#ffffff'); px(7, 6, '#cfe7ff');
    });
    ICONS.suspicious_eye = tile(20, function (px) {
      for (var y = 2; y < 15; y++) for (var x = 2; x < 15; x++) {
        var dx = (x - 8) / 6, dy = (y - 8) / 6, d = dx * dx + dy * dy;
        if (d <= 1) px(x, y, d > 0.75 ? '#b89c94' : '#f2ede6');
      }
      for (y = 5; y < 12; y++) for (x = 7; x < 14; x++) { var ix = x - 10, iy = y - 8; if (ix * ix + iy * iy <= 9) px(x, y, ix * ix + iy * iy <= 2 ? '#0d0d14' : '#e84a5f'); }
      px(3, 8, '#c0392b'); px(4, 6, '#c0392b'); px(4, 10, '#c0392b');
    });
    ICONS.optic_staff = (function () { var c = makeCanvas(TS, TS); c.getContext('2d').drawImage(TOOLS.optic_staff, 2, 2); return c; })();
    ICONS.wood_armor = makeArmorIcon('#a8763e', '#7a5028', '#c99a63');
    ICONS.iron_armor = makeArmorIcon('#c3c9d3', '#8a909a', '#eef2f8');
    ICONS.shadow_armor = (function () {
      var c = makeArmorIcon('#3a3358', '#231e3a', '#8a7ac0'), q = c.getContext('2d');
      q.fillStyle = '#e8e4d4';
      [[3, 3, 3, 2], [10, 3, 3, 2], [5, 7, 6, 1], [5, 9, 6, 1], [6, 11, 4, 1]].forEach(function (b) { q.fillRect(b[0], b[1], b[2], b[3]); });   // bone plates
      return c;
    })();
    for (var key in ICONS) ICON_URLS[key] = ICONS[key].toDataURL();
  }

  // ===================================================================
  // Player sprite: body frames are pre-drawn per outfit; arms and tools are
  // drawn live so they can rotate with swings.
  // ===================================================================
  var SKIN = '#f2c49b', SKIN_D = '#d9a47c', HAIR = '#6b3f1f', HAIR_L = '#8a5530', HAIR_STYLE = 0;
  var OUTFITS = {
    none: { shirt: '#3d7be0', shirtD: '#2c5fb5', shirtL: '#5a95f0', sleeve: '#3d7be0', pants: '#3a3550', pantsD: '#2a2640', boot: '#5a3418', sole: '#2e1a0b' },
    wood: { shirt: '#9a6a3a', shirtD: '#7a5028', shirtL: '#c08a52', sleeve: '#8a5e30', pants: '#6b4a2a', pantsD: '#553a20', boot: '#4a2d16', sole: '#2e1a0b' },
    iron: { shirt: '#b9c0cc', shirtD: '#8c94a2', shirtL: '#eef2f8', sleeve: '#a3abb8', pants: '#7d8594', pantsD: '#5f6674', boot: '#4f5562', sole: '#2a2d35' },
    shadow: { shirt: '#4a4170', shirtD: '#2f2950', shirtL: '#e8e4d4', sleeve: '#cfc9b4', pants: '#554a80', pantsD: '#3a3260', boot: '#b8b2a0', sole: '#14111f', bone: '#e8e4d4' },
    ninja: { shirt: '#2c334a', shirtD: '#1c2136', shirtL: '#48527a', sleeve: '#242a40', pants: '#232840', pantsD: '#171b2e', boot: '#363d5a', sole: '#10131f', sash: '#c8323f', mask: true },
    space: { shirt: '#e4e8f2', shirtD: '#aeb8cc', shirtL: '#ffffff', sleeve: '#dfe4ee', pants: '#d0d6e4', pantsD: '#a2acc0', boot: '#f0a83a', sole: '#8a94a8', sash: '#f0a83a' }
  };
  // Cloud Boots show on the player: the same outfits again with white boots.
  Object.keys(OUTFITS).forEach(function (n) { var c = {}; for (var k in OUTFITS[n]) c[k] = OUTFITS[n][k]; c.boot = '#f4f8ff'; c.sole = '#a9c8f5'; OUTFITS[n + '_cloud'] = c; });
  // Character customization (Features+). A look is five small numbers, so it travels well: [skin, hair color, hair style, clothing, show accessories]
  var LOOKS = {
    skin: [['Peach', '#f2c49b', '#d9a47c'], ['Fair', '#ffe0c4', '#e8bd9c'], ['Tan', '#d8a06a', '#b98250'], ['Brown', '#a86c42', '#8a5430'], ['Deep', '#6e432a', '#54301c'], ['Mint', '#9fdcae', '#78b98a'], ['Lilac', '#cdb4ee', '#a98dd0']],
    hair: [['Brown', '#6b3f1f', '#8a5530'], ['Black', '#22202a', '#3c3848'], ['Blonde', '#d8b04a', '#f0d27a'], ['Ginger', '#c0561e', '#e07a38'], ['White', '#d8dce6', '#ffffff'], ['Pink', '#ff8ab8', '#ffb8d6'], ['Purple', '#6a3f9a', '#8f62c0'], ['Blue', '#3a6ad0', '#6a98f0'], ['Green', '#3a9a5a', '#62c080']],
    style: [['Short'], ['Long'], ['Spiky'], ['Ponytail'], ['Bun'], ['Shaved']],
    cloth: [['Blue Tee'], ['Red Tee', '#c8414f', '#9a2c38', '#e86a78'], ['Green Tee', '#3f9a50', '#2c7038', '#62c074'], ['Black Hoodie', '#2c2c38', '#1c1c26', '#4a4a5c', '#5a6478', '#444c5c', '#e8e8f0', '#9a9aab'],
      ['School Uniform', '#5c5048', '#443a34', '#f4f4f8', '#3a4a78', '#2a3658', '#f4f4f8', '#b4b4c0'], ['Explorer', '#b0905a', '#8a6e40', '#d0b480', '#6b5232', '#523e24', '#4a2d16', '#2e1a0b'], ['Purple Robe', '#7a4aa8', '#5a3480', '#a070d0', '#5a3480', '#442664', '#c9a227', '#8a6a10'], ['White Shirt', '#eef0f6', '#c4c8d4', '#ffffff', '#23232f', '#16161e', '#23232f', '#0c0c12']]
  };
  var DEFAULT_LOOK = [0, 0, 0, 0, 1];
  function cleanLook(a) {
    return [LOOKS.skin.length, LOOKS.hair.length, LOOKS.style.length, LOOKS.cloth.length, 2].map(function (n, i) { var v = Array.isArray(a) ? a[i] | 0 : DEFAULT_LOOK[i]; return v >= 0 && v < n ? v : 0; });
  }
  // Walk cycle: foot x offset and lift for one leg; the other leg is 3 frames behind.
  var WALK_FOOT = [3, 1, -1, -3, -1, 1], WALK_LIFT = [0, 0, 0, 0, 2, 1], WALK_BOB = [1, 0, 0, 1, 0, 0];
  var BODY = {}, ARMS = {};          // BODY[outfit][pose] -> canvas (20x34, feet at bottom center)

  function drawLeg(g, hipX, footX, lift, c, back) {
    function R(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
    var pants = back ? c.pantsD : c.pants, boot = back ? c.sole : c.boot;
    var kneeX = Math.round(lerp(hipX, footX, 0.5));
    R(hipX, 20, 3, 4 - Math.min(lift, 1), pants);               // thigh
    R(kneeX, 24 - lift, 3, 4, pants);                           // shin
    R(footX, 28 - lift, 4, 2, boot);                            // boot
    R(footX, 30 - lift, 4, 1, c.sole);                          // sole
    if (!back) R(kneeX, 24 - lift, 1, 4, c.pantsD);
  }

  function drawBody(pose, c) {
    var cv = makeCanvas(20, 34), g = cv.getContext('2d');
    function R(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
    var bob = pose.bob || 0;
    g.translate(0, 3);
    drawLeg(g, 8, 8 + pose.backFoot, pose.backLift, c, true);
    g.save(); g.translate(0, bob);
    // torso
    R(7, 10, 6, 9, c.shirt); R(7, 10, 1, 9, c.shirtD); R(11, 11, 1, 6, c.shirtL);
    if (c.bone) {                                                // bone plates: shoulders and ribs
      R(6, 10, 2, 2, c.bone); R(12, 10, 2, 2, c.bone);
      R(8, 12, 5, 1, c.bone); R(8, 14, 5, 1, c.bone); R(9, 16, 3, 1, c.bone);
    }
    R(8, 10, 3, 1, SKIN_D);                                      // neck
    R(7, 18, 6, 1, '#3b2a1a'); R(10, 18, 1, 1, '#d8b04a');      // belt + buckle
    // head
    R(7, 2, 7, 8, SKIN); R(7, 2, 1, 8, SKIN_D);
    if (c.sash) { R(7, 16, 6, 2, c.sash); R(6, 17, 1, 4, c.sash); }
    if (HAIR_STYLE === 5) { R(7, 1, 7, 2, HAIR); R(7, 3, 1, 3, HAIR); }                    // shaved close
    else {
      R(6, -1, 8, 3, HAIR); R(6, 2, 3, 5, HAIR); R(9, 2, 3, 1, HAIR); R(13, 0, 1, 3, HAIR);
      R(8, -1, 4, 1, HAIR_L); R(6, 7, 1, 1, HAIR);
      if (HAIR_STYLE === 1) { R(4, 1, 3, 14, HAIR); R(5, 0, 2, 2, HAIR); R(5, 3, 1, 10, HAIR_L); R(4, 15, 2, 1, HAIR); }
      if (HAIR_STYLE === 2) { R(5, -2, 2, 2, HAIR); R(8, -3, 2, 2, HAIR); R(11, -3, 2, 2, HAIR); R(13, -2, 2, 2, HAIR); R(4, 1, 2, 2, HAIR); R(9, -2, 1, 1, HAIR_L); R(12, -2, 1, 1, HAIR_L); }
      if (HAIR_STYLE === 3) { R(4, 1, 2, 2, '#ffffff'); R(2, 2, 3, 3, HAIR); R(1, 4, 3, 7, HAIR); R(2, 11, 2, 2, HAIR); R(2, 5, 1, 5, HAIR_L); }
      if (HAIR_STYLE === 4) { R(4, -3, 4, 4, HAIR); R(5, -3, 2, 1, HAIR_L); }
    }
    if (c.mask) { R(7, 6, 7, 4, c.shirt); R(7, 2, 7, 1, c.sash); R(4, 2, 3, 1, c.sash); R(3, 3, 2, 1, c.sash); }
    R(9, 5, 1, 1, SKIN_D);                                       // ear
    R(11, 4, 1, 2, '#ffffff'); R(12, 4, 1, 2, '#1d1d2b');        // eye
    if (!c.mask) R(12, 8, 1, 1, SKIN_D);                         // mouth
    g.restore();
    drawLeg(g, 9, 9 + pose.frontFoot, pose.frontLift, c, false);
    return cv;
  }

  function makeArm(c, back) {
    var cv = makeCanvas(3, 10), g = cv.getContext('2d');
    g.fillStyle = back ? c.shirtD : c.sleeve; g.fillRect(0, 0, 3, 5);
    g.fillStyle = back ? SKIN_D : SKIN; g.fillRect(0, 5, 3, 5);
    if (!back) { g.fillStyle = SKIN_D; g.fillRect(0, 5, 1, 5); }
    return cv;
  }

  // Sprites for one outfit in one look, drawn the first time they are needed. Returns the key for BODY / ARMS.
  function bodyKey(name, look) {
    look = look || DEFAULT_LOOK;
    var plain = name.indexOf('none') === 0, key = name + '|' + look[0] + look[1] + look[2] + (plain ? look[3] : 0);
    if (!BODY[key]) {
      var was = [SKIN, SKIN_D, HAIR, HAIR_L, HAIR_STYLE], sk = LOOKS.skin[look[0]], hr = LOOKS.hair[look[1]], cl = LOOKS.cloth[look[3]], c = {}, k;
      for (k in OUTFITS[name]) c[k] = OUTFITS[name][k];
      if (plain && cl[1]) {
        c.shirt = cl[1]; c.shirtD = cl[2]; c.shirtL = cl[3]; c.sleeve = cl[1];
        if (cl[4]) { c.pants = cl[4]; c.pantsD = cl[5]; if (name === 'none') { c.boot = cl[6]; c.sole = cl[7]; } }
      }
      SKIN = sk[1]; SKIN_D = sk[2]; HAIR = hr[1]; HAIR_L = hr[2]; HAIR_STYLE = look[2];
      buildBody(key, c);
      SKIN = was[0]; SKIN_D = was[1]; HAIR = was[2]; HAIR_L = was[3]; HAIR_STYLE = was[4];
    }
    return key;
  }
  function buildPlayerSprites() { for (var name in OUTFITS) bodyKey(name, DEFAULT_LOOK); }
  function buildBody(name, c) {
      var set = {};
      for (var f = 0; f < 6; f++) {
        set['walk' + f] = drawBody({ frontFoot: WALK_FOOT[f], frontLift: WALK_LIFT[f], backFoot: WALK_FOOT[(f + 3) % 6] - 1, backLift: WALK_LIFT[(f + 3) % 6], bob: WALK_BOB[f] }, c);
      }
      set.idle = drawBody({ frontFoot: 1, frontLift: 0, backFoot: -1, backLift: 0, bob: 0 }, c);
      set.jump = drawBody({ frontFoot: 3, frontLift: 3, backFoot: -3, backLift: 0, bob: 0 }, c);
      set.fall = drawBody({ frontFoot: 2, frontLift: 1, backFoot: -2, backLift: 1, bob: 0 }, c);
      BODY[name] = set;
      ARMS[name] = { front: makeArm(c, false), back: makeArm(c, true) };
  }

  var SLIME_TEX = {};
  function makeSlime(body, edge) {
    return paint(16, 12, 1, function (px) {
      function inside(x, y) { var dx = (x - 7.5) / 7.5, dy = (y - 11.5) / 11; return y <= 11 && dx * dx + dy * dy <= 1; }
      for (var y = 0; y < 12; y++) for (var x = 0; x < 16; x++) {
        if (!inside(x, y)) continue;
        var edgePx = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || y === 11;
        px(x, y, edgePx ? edge : body);
      }
      px(4, 4, '#ffffffcc'); px(5, 4, '#ffffffcc'); px(4, 5, '#ffffffcc');
      px(5, 6, '#1a1a1a'); px(5, 7, '#1a1a1a'); px(10, 6, '#1a1a1a'); px(10, 7, '#1a1a1a');
    });
  }

  function buildSprites() {
    buildPlayerSprites();
    SLIME_TEX.green = makeSlime('#5fd35f', '#2f8f2f');
    SLIME_TEX.blue = makeSlime('#5aa0ff', '#2d5fb3');
    SLIME_TEX.red = makeSlime('#ff6b6b', '#a32c2c');
    KING_TEX = paint(48, 40, 77, function (px, r) {
      function inside(x, y) { var dx = (x - 23.5) / 23.5, dy = (y - 39.5) / 30; return y <= 39 && dx * dx + dy * dy <= 1; }
      for (var y = 9; y < 40; y++) for (var x = 0; x < 48; x++) {
        if (!inside(x, y)) continue;
        var edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || y === 39;
        px(x, y, edge ? '#2550b0' : (y > 33 ? '#3f74e6' : r() < 0.04 ? '#6aa0ff' : '#4a86ff'));
      }
      for (y = 15; y < 19; y++) for (x = 9; x < 13; x++) if (x + y < 29) px(x, y, '#cfe0ff');
      for (y = 22; y < 27; y++) { px(15, y, '#14142a'); px(16, y, '#14142a'); px(31, y, '#14142a'); px(32, y, '#14142a'); }
      px(16, 22, '#ffffff'); px(32, 22, '#ffffff');
      for (x = 13; x < 19; x++) px(x, 20, '#1f3f99');                  // angry brows
      for (x = 29; x < 35; x++) px(x, 20, '#1f3f99');
      for (x = 20; x < 28; x++) px(x, 30, '#1f3f99');
      // crown
      for (y = 6; y < 11; y++) for (x = 15; x < 33; x++) px(x, y, y === 10 ? '#a8841c' : y === 6 ? '#ffe98a' : '#ffd84a');
      [[15, 1], [19, 3], [23, 0], [24, 0], [28, 3], [32, 1]].forEach(function (s) { for (var yy = s[1]; yy < 6; yy++) px(s[0], yy, '#ffd84a'); });
      px(23, 0, '#ffe98a'); px(24, 0, '#ffe98a');
      px(23, 8, '#e8414f'); px(24, 8, '#e8414f'); px(18, 8, '#4fa3ff'); px(29, 8, '#4fa3ff');
    });
  }

  // ===================================================================
  // World
  // ===================================================================
  var W = 1000, H = 320;
  var tiles = null, walls = null, skyTop = null, surfaceBase = 96, spawn = { x: 0, y: 0 };
  var world = null;   // { name, seed, seedText, size, difficulty, time, day, ... }
  var chests = {};    // tile index -> { itemId: count }

  function idx(x, y) { return y * W + x; }
  function tileAt(x, y) {
    if (x < 0 || x >= W || y >= H) return BEDROCK;
    if (y < 0) return AIR;
    return tiles[y * W + x];
  }
  function solidAt(x, y) { return SOLID[tileAt(x, y)] === 1; }
  function computeSkyColumn(x) {
    var y = 0;
    while (y < H && (!SOLID[tiles[y * W + x]] || tiles[y * W + x] === CLOUD)) y++;     // clouds never count as the ground
    skyTop[x] = y;
  }

  function noise1D(rng, scale) {
    var n = Math.ceil(W * scale) + 3, pts = new Float32Array(n);
    for (var i = 0; i < n; i++) pts[i] = rng() * 2 - 1;
    return function (x) {
      var f = x * scale, i0 = Math.floor(f), t = f - i0;
      t = t * t * (3 - 2 * t);
      return pts[i0] * (1 - t) + pts[i0 + 1] * t;
    };
  }

  function generate(seed) {
    var rng = mulberry32(seed);
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    tiles = new Uint8Array(W * H);
    walls = new Uint8Array(W * H);
    skyTop = new Int16Array(W);
    surfaceBase = Math.floor(H * 0.3);

    // Surface height
    var surf = new Int16Array(W), G = gen(), rough = G.rough / 100;
    var n1 = noise1D(rng, 1 / 90), n2 = noise1D(rng, 1 / 28), n3 = noise1D(rng, 1 / 9);
    for (var x = 0; x < W; x++) surf[x] = Math.round(surfaceBase + n1(x) * 24 * rough + n2(x) * 8 * rough + n3(x) * 2 * rough);

    // Ground layers + background walls
    for (x = 0; x < W; x++) {
      var dx2 = x * 1.7;
      if (dx2 > W) dx2 = 2 * W - dx2;                      // the noise only covers 0..W: mirror it instead of running off the end
      var s = surf[x], dirtDepth = 5 + Math.round((n2(dx2) + 1) * 2);
      for (var y = s; y < H; y++) {
        var i = idx(x, y);
        tiles[i] = y === s ? GRASS : y < s + dirtDepth ? DIRT : STONE;
        if (y > s + 1) walls[i] = y < s + dirtDepth + 2 ? WALL_DIRT : WALL_STONE;
      }
    }

    function blob(cx, cy, r, from, to) {
      for (var yy = cy - r; yy <= cy + r; yy++) for (var xx = cx - r; xx <= cx + r; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        var dx = xx - cx, dy = yy - cy;
        if (dx * dx + dy * dy > r * r + rng() * r) continue;
        var j = idx(xx, yy);
        if (tiles[j] === from) tiles[j] = to;
      }
    }
    for (var k = 0; k < W / 6; k++) { var bx = ri(0, W - 1); blob(bx, ri(surf[bx] + 12, H - 20), ri(2, 4), STONE, DIRT); }
    for (k = 0; k < W / 10; k++) { bx = ri(0, W - 1); blob(bx, ri(surf[bx] + 2, surf[bx] + 8), ri(1, 2), DIRT, STONE); }

    // Sand patches
    for (k = 0; k < Math.round(W / 140); k++) {
      var sx = ri(20, W - 60), sw = ri(12, 28);
      for (x = sx; x < sx + sw; x++) {
        var depth = ri(3, 5);
        for (y = surf[x]; y < surf[x] + depth; y++) tiles[idx(x, y)] = SAND;
      }
    }

    // Caves. protect = keep the top 6 tiles of ground intact (only entrances break through).
    function carve(cx, cy, r, protect) {
      var r2 = r * r, x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r), y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
        if (xx < 1 || xx >= W - 1 || yy < 1 || yy >= H - 4) continue;
        if (protect && yy < surf[xx] + 6) continue;
        var dx = xx - cx, dy = yy - cy;
        if (dx * dx + dy * dy <= r2) tiles[idx(xx, yy)] = AIR;
      }
    }
    function worm(x, y, angle, len, r, downward) {
      for (var st = 0; st < len; st++) {
        carve(x, y, r, !downward);
        angle += (rng() - 0.5) * 0.5;
        if (downward) angle = angle * 0.9 + (Math.PI / 2) * 0.1;
        x += Math.cos(angle);
        y += Math.sin(angle) * 0.75;
        r = clamp(r + (rng() - 0.5) * 0.3, 1.1, 3.4);
        if (x < 2 || x > W - 3 || y > H - 6) break;
      }
    }
    for (k = 0; k < W / 7; k++) {
      x = ri(5, W - 6);
      worm(x, ri(surf[x] + 14, H - 12), rng() * Math.PI * 2, ri(60, 220), 1.3 + rng() * 1.6, false);
    }
    for (k = 0; k < Math.round(W / 140); k++) {
      x = ri(30, W - 30);
      if (Math.abs(x - W / 2) < 25) continue;
      worm(x, surf[x] - 1, Math.PI / 2 + (rng() - 0.5) * 0.8, ri(40, 90), 1.5, true);
    }
    for (k = 0; k < W / 40; k++) {
      x = ri(10, W - 10); y = ri(surf[x] + 35, H - 20);
      var cr = ri(4, 8);
      for (var c2 = 0; c2 < 4; c2++) carve(x + ri(-cr, cr), y + ri(-2, 2), cr * (0.6 + rng() * 0.5), true);
    }

    // Ore veins
    function vein(type, minDepth, maxDepth) {
      var vx = ri(2, W - 3), vy = ri(surf[vx] + minDepth, Math.min(H - 5, surf[vx] + maxDepth)), n = ri(4, 11);
      for (var v = 0; v < n; v++) {
        if (vx < 1 || vx >= W - 1 || vy < 1 || vy >= H - 4) break;
        var j = idx(vx, vy);
        if (tiles[j] === STONE) tiles[j] = type;
        if (rng() < 0.5) vx += rng() < 0.5 ? -1 : 1; else vy += rng() < 0.5 ? -1 : 1;
      }
    }
    for (k = 0; k < W * 0.35 * G.ore / 100; k++) vein(COAL, 4, 90);
    for (k = 0; k < W * 0.22 * G.ore / 100; k++) vein(IRON, 28, H);

    // Bedrock
    for (x = 0; x < W; x++) {
      var top = H - 3 - (rng() < 0.5 ? 1 : 0);
      for (y = top; y < H; y++) tiles[idx(x, y)] = BEDROCK;
    }

    // Trees
    var lastTree = -10;
    for (x = 3; x < W - 3; x++) {
      var gy = surf[x];
      if (tiles[idx(x, gy)] !== GRASS || tiles[idx(x, gy - 1)] !== AIR) continue;
      if (Math.abs(x - W / 2) < 5 || x - lastTree < 4 || rng() > 0.13 * G.tree / 100) continue;
      lastTree = x;
      var th = ri(5, 9), topY = gy - th;
      for (y = gy - 1; y >= topY; y--) tiles[idx(x, y)] = LOG;
      var lr = ri(2, 3);
      for (var ly = topY - lr; ly <= topY + 1; ly++) for (var lx = x - lr; lx <= x + lr; lx++) {
        if (lx < 0 || lx >= W || ly < 0) continue;
        var ddx = lx - x, ddy = (ly - topY) * 1.2;
        if (ddx * ddx + ddy * ddy <= lr * lr + 1 && tiles[idx(lx, ly)] === AIR) tiles[idx(lx, ly)] = LEAVES;
      }
    }

    for (x = 0; x < W; x++) computeSkyColumn(x);

    // Spawn on the nearest untouched grass to the middle.
    spawn = { x: Math.floor(W / 2), y: 0 };
    for (var off = 0; off < W / 2 - 5; off++) {
      var cand = Math.floor(W / 2) + (off % 2 ? -1 : 1) * Math.ceil(off / 2);
      var gy2 = skyTop[cand];
      if (gy2 === surf[cand] && tiles[idx(cand, gy2)] === GRASS && skyTop[cand + 1] === gy2 && tiles[idx(cand, gy2 - 1)] === AIR) { spawn.x = cand; break; }
    }
    spawn.y = skyTop[spawn.x];
    chests = {};
    addStructures(seed, null);
  }

  // ===================================================================
  // Dungeon + loot chests. They use their own RNG, so terrain for a seed never changes. Both are
  // ordinary tiles, walls and chest contents, so saving and multiplayer sync need nothing special.
  // ===================================================================
  var DUN_W = 66, DUN_H = 36;
  // keepAway: set when an older save is upgraded, to stay clear of the player (pixels) and anything built.
  function addStructures(seed, keepAway) {
    world.dungeon = gen().dungeon ? buildDungeon(mulberry32(seed ^ 0xd06e0), keepAway) : null;
    addWilds(seed, keepAway);
    addMines(seed, keepAway);
    scatterChests(mulberry32(seed ^ 0x5eed5), !!keepAway);
    addWater(seed, keepAway);
  }
  // The second batch: Wizard Tower, spider dens and clouds. Worlds from before them get only these.
  function addWilds(seed, keepAway) {
    world.tower = gen().tower ? buildTower(mulberry32(seed ^ 0x70e4), keepAway) : null;
    world.dens = gen().dens ? buildDens(mulberry32(seed ^ 0x5b1de4), keepAway) : [];
    if (gen().clouds) buildClouds(mulberry32(seed ^ 0xc10d));
    for (var x = 0; x < W; x++) computeSkyColumn(x);
    world.structs = 2;
  }
  // The third batch: mineshafts.
  function addMines(seed, keepAway) {
    world.mines = gen().mines ? buildMines(mulberry32(seed ^ 0x3a17e5), keepAway) : [];
    for (var x = 0; x < W; x++) computeSkyColumn(x);
    world.structs = 3;
  }
  function playerMade(i) {
    var t = tiles[i], w = walls[i];
    return w === WALL_WOOD || w === WALL_BRICK || w === WALL_HULL || t === ROCKET || t === MOON_PANEL || t === PLANKS || t === PLATFORM || t === WORKBENCH || t === TORCH ||
           t === TROPHY || t === LANTERN || t === RED_BRICK || t === TOWER_BRICK || t === PIGGY || t === RAIL || t === BEAM || t === JUKEBOX || t === PET_HOUSE || isChest(t) || !!PROPS[t].door || !!PROPS[t].bed;
  }
  function untouched(x0, y0, x1, y1) {
    for (var y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (var x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) if (playerMade(y * W + x)) return false;
    return true;
  }

  // One brick dungeon per world, deep on the far left or far right. Three floors joined by platform
  // shafts in a zigzag: entrance (top, facing the middle of the world) -> ... -> treasure room (bottom, far end).
  function buildDungeon(rng, keepAway) {
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    var side = rng() < 0.5 ? -1 : 1, x0 = 0, y0 = 0, ok = false, i, f, u, y;
    for (var tries = 0; tries < 120 && !ok; tries++) {
      if (tries === 60) side = -side;
      x0 = ri(12, Math.floor(W * 0.26) - DUN_W);
      if (side > 0) x0 = W - DUN_W - x0;
      y0 = ri(Math.max(surfaceBase + 42, Math.floor(H * 0.58)), H - 7 - DUN_H);
      ok = untouched(x0 - 5, y0 - 4, x0 + DUN_W + 5, y0 + DUN_H + 4);
      if (ok && keepAway && Math.abs(keepAway.x / TS - (x0 + DUN_W / 2)) < DUN_W && Math.abs(keepAway.y / TS - (y0 + DUN_H / 2)) < DUN_H + 10) ok = false;
    }
    if (!ok) return null;
    // u runs from the entrance side (0) to the far end (DUN_W - 1), so both orientations share one layout.
    function X(uu) { return side < 0 ? x0 + DUN_W - 1 - uu : x0 + uu; }
    function set(uu, yy, t) { var j = idx(X(uu), yy); tiles[j] = t; walls[j] = WALL_DUNGEON; }
    function box(u0, yy0, w, h, t) { for (var b = 0; b < h; b++) for (var a = 0; a < w; a++) set(u0 + a, yy0 + b, t); }
    function floorTop(n) { return y0 + 3 + n * 11; }              // 8 open rows per floor, then a 3-row slab

    box(0, y0, DUN_W, DUN_H, DUNGEON_BRICK);
    for (f = 0; f < 3; f++) {
      var T = floorTop(f);
      box(3, T, DUN_W - 6, 8, AIR);
      (f === 2 ? [18, 33] : [18, 33, 47]).forEach(function (pu) { box(pu + ri(-2, 2), T, 2, 4, DUNGEON_BRICK); });   // room dividers with 4-tall doorways
    }
    // Shafts: first at the far end, then back at the entrance end. Platforms are at most 4 tiles apart.
    [[57, 0], [5, 1]].forEach(function (sh) {
      var top = floorTop(sh[1]);
      box(sh[0], top + 8, 4, 3, AIR);
      [8, 11, 15].forEach(function (dy) { box(sh[0], top + dy, 4, 1, PLATFORM); });
    });
    // Treasure room behind a door
    var TR = floorTop(2);
    box(47, TR, 2, 6, DUNGEON_BRICK);
    set(47, TR + 6, DOOR_CT); set(47, TR + 7, DOOR_CB);
    box(54, TR + 7, 7, 1, DUNGEON_BRICK);
    box(54, TR + 3, 1, 1, LANTERN); box(60, TR + 3, 1, 1, LANTERN);
    for (f = 0; f < 3; f++) [10, 25, 40, 52].forEach(function (tu) { if (!(f === 2 && tu === 52)) set(tu, floorTop(f) + 3, TORCH); });
    // Porch + a tunnel that wanders out until it meets a natural cave.
    var P = floorTop(0);
    box(0, P + 4, 3, 4, AIR);
    for (u = -4; u < 0; u++) { set(u, P + 3, DUNGEON_BRICK); set(u, P + 8, DUNGEON_BRICK); for (y = P + 4; y < P + 8; y++) set(u, y, AIR); }
    set(-2, P + 5, TORCH);
    var tx = X(-5), ty = P + 6, out = side < 0 ? 1 : -1, drift = 0;
    for (var st = 0; st < 110; st++) {
      var aheadX = Math.round(tx + out * 4), aheadY = Math.round(ty);
      if (st > 6 && aheadX > 2 && aheadX < W - 3 && tiles[idx(aheadX, aheadY)] === AIR) st = Math.max(st, 104);      // a few more steps to join it
      for (var cy = -2; cy <= 2; cy++) for (var cx = -2; cx <= 2; cx++) {
        var gx = Math.round(tx + cx), gy = Math.round(ty + cy);
        if (cx * cx + cy * cy > 5 || gx < 2 || gx >= W - 2 || gy >= H - 5 || gy < skyTop[gx] + 8) continue;
        i = idx(gx, gy);
        if (walls[i] !== WALL_DUNGEON && !playerMade(i)) tiles[i] = AIR;
      }
      drift = clamp(drift + (rng() - 0.55) * 0.35, -0.6, 0.45);
      tx += out; ty += drift;
    }

    var D = { x: x0, y: y0, w: DUN_W, h: DUN_H, side: side, guards: [], chest: 0 };
    [[26, 0], [42, 0], [42, 1], [25, 1], [14, 1], [24, 2], [40, 2]].forEach(function (q) { D.guards.push([X(q[0]), floorTop(q[1]) + 7]); });
    function put(uu, yy, type, loot) { set(uu, yy, type); chests[idx(X(uu), yy)] = loot; return idx(X(uu), yy); }
    put(44, floorTop(0) + 7, IRON_CHEST, rollLoot('iron', rng));
    put(28, floorTop(1) + 7, IRON_CHEST, rollLoot('iron', rng));
    D.chest = put(57, TR + 6, DUNGEON_CHEST, rollLoot('dungeon', rng));
    for (var col = 0; col < W; col++) computeSkyColumn(col);
    return D;
  }
  // Where the landmarks are, for the pause menu.
  function dungeonHint() {
    if (isClient()) return world.dungeonHint || '';
    var D = world.dungeon, T = world.tower, out = [];
    if (D) out.push('Dungeon: far ' + (D.side < 0 ? 'left' : 'right') + ', depth ' + (D.y + 10 - surfaceBase));
    if (T) { var d = T.x + (T.w >> 1) - spawn.x; out.push('Wizard Tower: ' + Math.abs(d) + ' tiles ' + (d < 0 ? 'left' : 'right') + ' of the world spawn'); }
    (world.mines || []).slice(0, 1).forEach(function (M) { var dm = M.x + (M.w >> 1) - spawn.x; out.push('Mineshaft: ' + Math.abs(dm) + ' tiles ' + (dm < 0 ? 'left' : 'right') + ', depth ' + (M.y - surfaceBase)); });
    return out.join(' \u00b7 ');
  }

  // ---- Wizard Tower: three brick floors on the surface. The Traveling Merchant sometimes sets up on the top one.
  var TOWER_W = 11;
  function inTower(tx) { var T = world.tower; return !!T && tx >= T.x - 1 && tx <= T.x + T.w; }
  function buildTower(rng, keepAway) {
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    var x0 = 0, fy = 0, ok = false, x, y, k;
    for (var tries = 0; tries < 900 && !ok; tries++) {
      x0 = ri(16, W - TOWER_W - 17);
      if (Math.abs(x0 + 5 - spawn.x) < (tries < 600 ? 60 : 35) || (keepAway && Math.abs(keepAway.x / TS - x0 - 5) < 40)) continue;
      var lo = 0, hi = H;
      ok = true;
      for (x = x0 - 4; x <= x0 + TOWER_W + 3 && ok; x++) {
        var t = tiles[idx(x, skyTop[x])];
        lo = Math.max(lo, skyTop[x]); hi = Math.min(hi, skyTop[x]);
        if (t !== GRASS && t !== DIRT && t !== SAND && t !== STONE) ok = false;
      }
      fy = hi;
      if (lo - hi > (tries < 300 ? 3 : 5) || fy < 32 || (ok && !untouched(x0 - 6, fy - 28, x0 + TOWER_W + 5, fy + 8))) ok = false;
    }
    if (!ok) return null;
    var x1 = x0 + TOWER_W - 1;
    function put(tx, ty, t, w) { var j = idx(tx, ty); tiles[j] = t; if (w) walls[j] = WALL_TOWER; }
    for (x = x0 - 7; x <= x1 + 7; x++) for (y = fy - 30; y < skyTop[x]; y++) {               // clear the trees
      if (y >= 0 && (tiles[idx(x, y)] === LOG || tiles[idx(x, y)] === LEAVES)) tiles[idx(x, y)] = AIR;
    }
    for (k = 1; k <= 4; k++) [x0 - k, x1 + k].forEach(function (sx) {                        // a slope of dirt up to each door
      var want = fy + k - 1, g0 = skyTop[sx];
      for (var yy = want; yy < g0; yy++) put(sx, yy, yy === want ? GRASS : DIRT);
      if (want < g0 && tiles[idx(sx, g0)] === GRASS) tiles[idx(sx, g0)] = DIRT;
    });
    for (x = x0; x <= x1; x++) {
      for (y = fy; y <= Math.max(fy + 1, skyTop[x] + 1); y++) put(x, y, TOWER_BRICK);         // foundation
      for (y = fy - 18; y < fy; y++) put(x, y, x === x0 || x === x1 || (fy - y) % 6 === 0 ? TOWER_BRICK : AIR, true);
    }
    [[x0 + 2, 6], [x0 + 7, 12]].forEach(function (s) {                                         // platform hatches up to floors 2 and 3
      for (var a = 0; a < 2; a++) { put(s[0] + a, fy - s[1], PLATFORM, true); put(s[0] + a, fy - s[1] + 3, PLATFORM, true); }
    });
    [x0, x1].forEach(function (dx) { put(dx, fy - 2, DOOR_CT, true); put(dx, fy - 1, DOOR_CB, true); });
    for (k = 0; k < 3; k++) put(x0 + 5, fy - 5 - k * 6, LANTERN, true);
    for (k = 0; k <= 6; k++) for (x = x0 - 1 + k; x <= x1 + 1 - k; x++) put(x, fy - 19 - k, RED_BRICK);       // pointed roof
    put(x0 + 8, fy - 1, WORKBENCH, true);
    put(x0 + 2, fy - 7 - 6, CHEST, true); chests[idx(x0 + 2, fy - 13)] = rollLoot('tower', rng);
    for (x = x0 - 8; x <= x1 + 8; x++) computeSkyColumn(x);
    return { x: x0, y: fy - 25, w: TOWER_W, h: 26, floor: fy, npc: [x0 + 5, fy - 13] };
  }

  // ---- Spider dens: web-choked hollows below the shallow caves, each with one chest and a tunnel out.
  function buildDens(rng, keepAway) {
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    var dens = [], want = Math.max(2, Math.round(W / 280)), D = world.dungeon, x, y;
    for (var tries = 0; tries < 1500 && dens.length < want; tries++) {
      var rx = ri(10, 13), ry = ri(5, 6), cx = ri(rx + 8, W - rx - 9), cy = skyTop[cx] + ri(30, 110);
      if (cy > H - ry - 10) continue;
      if (D && cx + rx > D.x - 12 && cx - rx < D.x + D.w + 12 && cy + ry > D.y - 10 && cy - ry < D.y + D.h + 10) continue;
      if (dens.some(function (o) { return Math.abs(o.x - cx) < 45 && Math.abs(o.y - cy) < 30; })) continue;
      if (!untouched(cx - rx - 4, cy - ry - 4, cx + rx + 4, cy + ry + 4)) continue;
      if (keepAway && Math.abs(keepAway.x / TS - cx) < 35 && Math.abs(keepAway.y / TS - cy) < 25) continue;
      dens.push(digDen(cx, cy, rx, ry, rng, ri));
    }
    return dens;
  }
  function digDen(cx, cy, rx, ry, rng, ri) {
    var x, y, k, floor = cy + ry - 2, inside = [];
    function open(tx, ty) { return tx > 1 && tx < W - 2 && ty > 2 && ty < H - 5 && walls[idx(tx, ty)] !== WALL_DUNGEON && !playerMade(idx(tx, ty)); }
    for (y = cy - ry; y <= cy + ry; y++) for (x = cx - rx; x <= cx + rx; x++) {
      var dx = (x - cx) / rx, dy = (y - cy) / ry, d = dx * dx + dy * dy;
      if (!open(x, y)) continue;
      if (d <= 1 && y <= floor) { tiles[idx(x, y)] = AIR; if (!walls[idx(x, y)]) walls[idx(x, y)] = WALL_STONE; inside.push([x, y, d]); }
      else if (d <= 1.5 && y === floor + 1 && !SOLID[tiles[idx(x, y)]]) tiles[idx(x, y)] = STONE;       // a level floor even over a cave
    }
    var out = rng() < 0.5 ? -1 : 1;                          // a tunnel sideways until it meets a cave
    if (cx < W * 0.12) out = 1; else if (cx > W * 0.88) out = -1;
    for (var tx = cx + out * (rx - 2), ty = floor - 1, st = 0; st < 90; st++) {
      var ax = Math.round(tx + out * 4), ay = Math.round(ty);
      if (st > 7 && ax > 2 && ax < W - 3 && tiles[idx(ax, ay)] === AIR) st = Math.max(st, 84);
      for (var b = -2; b <= 1; b++) for (var a = -1; a <= 1; a++) { x = Math.round(tx) + a; y = ay + b; if (open(x, y) && y > skyTop[x] + 8) tiles[idx(x, y)] = AIR; }
      tx += out; ty += (rng() - 0.52) * 0.9;
    }
    inside.forEach(function (c) {                             // webs: thick round the edge, strands from the roof
      if (tiles[idx(c[0], c[1])] !== AIR) return;
      if (c[2] > 0.45 && c[1] < floor - 1 && rng() < 0.68) tiles[idx(c[0], c[1])] = WEB;
      else if (c[1] === floor && Math.abs(c[0] - cx) > 3 && rng() < 0.12) tiles[idx(c[0], c[1])] = WEB;
    });
    for (x = cx - rx + 2; x <= cx + rx - 2; x++) {
      if (rng() > 0.5) continue;
      for (y = cy - ry - 1; y < cy && !(tiles[idx(x, y)] === AIR && SOLID[tiles[idx(x, y - 1)]]); y++);
      for (k = ri(1, 4); k > 0 && y < floor - 2; k--, y++) if (tiles[idx(x, y)] === AIR) tiles[idx(x, y)] = WEB;
    }
    var posts = [];
    [-6, -3, 3, 6].forEach(function (o) { if (tiles[idx(cx + o, floor)] === WEB) tiles[idx(cx + o, floor)] = AIR; posts.push([cx + o, floor]); });
    tiles[idx(cx, floor + 1)] = STONE; tiles[idx(cx, floor)] = CHEST; tiles[idx(cx, floor - 1)] = AIR;
    chests[idx(cx, floor)] = rollLoot('den', rng);
    return { x: cx, y: cy, posts: posts };
  }

  // ---- Mineshafts: two or three timbered tunnels one above the other, joined by a ladder of platforms. The walls
  // (WALL_MINE) mark the place: calmer spawns, and only zombies and spiders.
  function buildMines(rng, keepAway) {
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    var out = [], want = Math.max(1, Math.round(W / 480)), D = world.dungeon;
    for (var tries = 0; tries < 2500 && out.length < want; tries++) {
      var w = ri(44, 66), levels = ri(2, 3), h = levels * 9 + 1, x0 = ri(14, W - w - 15), y0 = surfaceBase + ri(45, Math.max(50, H - surfaceBase - h - 14));
      if (y0 + h > H - 9) continue;
      if (D && x0 + w > D.x - 14 && x0 < D.x + D.w + 14 && y0 + h > D.y - 8 && y0 < D.y + D.h + 8) continue;
      if ((world.dens || []).some(function (o) { return o.x > x0 - 22 && o.x < x0 + w + 22 && o.y > y0 - 14 && o.y < y0 + h + 12; })) continue;
      if (out.some(function (o) { return x0 < o.x + o.w + 30 && x0 + w > o.x - 30 && Math.abs(o.y - y0) < 45; })) continue;
      if (keepAway && keepAway.x / TS > x0 - 30 && keepAway.x / TS < x0 + w + 30 && Math.abs(keepAway.y / TS - y0 - h / 2) < h) continue;
      var deep = true;
      for (var x = x0; x < x0 + w && deep; x += 4) if (skyTop[x] + 16 > y0) deep = false;
      if (!deep || !untouched(x0 - 4, y0 - 4, x0 + w + 4, y0 + h + 3)) continue;
      out.push(digMine(x0, y0, w, levels, rng, ri));
    }
    return out;
  }
  function digMine(x0, y0, w, levels, rng, ri) {
    var l, x, y, k, shaft = ri(12, w - 16), M = { x: x0, y: y0, w: w, h: levels * 9 + 1, chests: [] };
    function set(tx, ty, t) { if (tx > 1 && tx < W - 2 && ty > 2 && ty < H - 5) { var j = idx(tx, ty); tiles[j] = t; walls[j] = WALL_MINE; } }
    function floorY(n) { return y0 + n * 9 + 6; }                        // the solid row you walk on
    for (l = 0; l < levels; l++) {
      var f = floorY(l), from = x0 + (l ? ri(0, 8) : 0), to = x0 + w - 1 - (l ? ri(0, 8) : 0);
      for (x = from; x <= to; x++) {
        for (y = f - 5; y < f; y++) set(x, y, AIR);
        if (!SOLID[tiles[idx(x, f)]]) tiles[idx(x, f)] = PLANKS;           // boards over any cave underneath
        if (rng() < 0.84) set(x, f - 1, RAIL);
      }
      for (x = from + 2; x <= to; x += 7) {                                // timber frames, every other one with a torch
        for (y = f - 5; y < f; y++) set(x, y, BEAM);
        for (k = -2; k <= 2; k++) if (k && x + k >= from && x + k <= to) set(x + k, f - 5, BEAM);
        if (((x - from) / 7 | 0) % 2 === 0 && x + 1 <= to) set(x + 1, f - 4, TORCH);
        if (rng() < 0.3 && x + 3 <= to) set(x + 3, f - 5, WEB);
      }
    }
    for (l = 0; l < levels - 1; l++) {                                     // the shaft down to the next level
      var top = floorY(l), bottom = floorY(l + 1);
      for (x = x0 + shaft; x < x0 + shaft + 3; x++) {
        set(x, top - 1, AIR);
        for (y = top; y < bottom; y++) set(x, y, (y - top) % 3 === 0 && y < bottom - 1 ? PLATFORM : AIR);
      }
    }
    [-1, 1].forEach(function (side) {                                      // both ends of the top level wander out until they meet a cave
      var tx = side < 0 ? x0 - 1 : x0 + w, ty = floorY(0) - 2;
      for (var st = 0; st < 70; st++) {
        var ax = Math.round(tx + side * 4), ay = Math.round(ty);
        if (ax < 3 || ax > W - 4) break;
        if (st > 5 && tiles[idx(ax, ay)] === AIR) st = Math.max(st, 64);
        for (var b = -2; b <= 1; b++) for (var a = -1; a <= 1; a++) {
          var gx = Math.round(tx) + a, gy = ay + b, j = idx(gx, gy);
          if (gx > 1 && gx < W - 2 && gy > skyTop[gx] + 8 && gy < H - 5 && walls[j] !== WALL_DUNGEON && !playerMade(j)) tiles[j] = AIR;
        }
        tx += side; ty += (rng() - 0.5) * 0.9;
      }
    });
    for (l = 0; l < levels; l++) {
      for (k = 0; k < 60; k++) {
        x = x0 + (rng() < 0.5 ? ri(9, 20) : w - ri(10, 21)); y = floorY(l) - 1;
        if (Math.abs(x - x0 - shaft - 1) < 4 || !SOLID[tiles[idx(x, y + 1)]] || (tiles[idx(x, y)] !== RAIL && tiles[idx(x, y)] !== AIR) || walls[idx(x, y)] !== WALL_MINE) continue;
        set(x, y, CHEST); set(x, y - 1, AIR);
        chests[idx(x, y)] = rollLoot('mine', rng); M.chests.push([x, y]);
        break;
      }
    }
    return M;
  }

  // ---- Clouds: puffy islands well above the ground. About a third of them carry a chest.
  function buildClouds(rng) {
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    var made = 0, want = Math.max(6, Math.round(W / 75)), x, y, xs = [];
    for (var tries = 0; tries < 900 && made < want; tries++) {
      var w = ri(9, 21), x0 = ri(4, W - w - 5), top = H, clear = true;
      for (x = x0 - 2; x <= x0 + w + 1; x++) top = Math.min(top, skyTop[x]);
      var cy = Math.max(6, top - ri(17, 26));
      if (top - cy < 14 || xs.some(function (o) { return Math.abs(o - x0 - w / 2) < 26; })) continue;
      for (y = cy - 5; y <= cy + 4 && clear; y++) for (x = x0 - 2; x <= x0 + w + 1; x++) if (tiles[idx(x, y)] !== AIR || walls[idx(x, y)]) { clear = false; break; }
      if (!clear) continue;
      for (var i = 0; i < w; i++) {
        var f = Math.sin(Math.PI * (i + 0.5) / w), up = f > 0.6 ? 1 : 0, down = Math.round(f * 1.6 + rng() * 0.8);
        for (y = cy - up; y <= cy + down; y++) tiles[idx(x0 + i, y)] = CLOUD;
      }
      xs.push(x0 + w / 2);
      if (made % 3 === 0) { var m = x0 + (w >> 1); tiles[idx(m, cy - 2)] = CHEST; chests[idx(m, cy - 2)] = rollLoot('sky', rng); }
      made++;
    }
  }

  function rollLoot(type, rng) {
    var L = rollBase(type, rng);
    if (has('ddlc') && rng() < 0.7) L.rope = 3 + Math.floor(rng() * 6);
    return L;
  }
  // type: 'wood' | 'iron' | 'dungeon' | 'den' | 'sky' | 'tower' | 'mine'
  function rollBase(type, rng) {
    var L = {};
    function add(chance, id, a, b) { if (rng() < chance) L[id] = (L[id] | 0) + a + Math.floor(rng() * ((b || a) - a + 1)); }
    if (type === 'dungeon') {
      add(1, 'rasengan', 1); add(1, 'coin', 120, 200); add(1, 'potion', 3, 5); add(1, 'tele_potion', 2, 4);
      add(1, 'iron', 14, 22); add(1, 'bone', 8, 14); add(1, 'rubber', 6, 8); add(1, 'gel', 6, 10); add(1, 'lens', 2, 4);      // Gear 2 + Shadow Armor materials
      add(0.5, 'shadow_armor', 1); add(0.35, 'yuris_pen', 1);
      return L;
    }
    if (type === 'den') {
      add(1, 'coin', 40, 90); add(1, 'spiderweb', 6, 12); add(0.7, 'potion', 1, 3); add(0.5, 'tele_potion', 1, 2); add(0.4, 'cloth', 2, 4);
      add(0.5, 'iron', 8, 16); add(0.5, 'shuriken', 15, 30); add(0.35, 'lens', 1, 2); add(0.2, 'yuris_pen', 1);
      if (rng() < 0.35) L[pick(rng, ['kunai', 'rubber_fist', 'grapple', 'wand_sparking'])] = 1;
      return L;
    }
    if (type === 'sky') {
      add(1, 'coin', 25, 70); add(1, 'cloud', 10, 20); add(0.6, 'tele_potion', 1, 2); add(0.6, 'potion', 1, 3); add(0.5, 'rubber', 2, 5); add(0.35, 'cloud_boots', 1); add(0.15, 'starfury', 1);
      return L;
    }
    if (type === 'tower') {
      add(1, 'coin', 30, 60); add(1, 'tele_potion', 1, 2); add(0.8, 'potion', 1, 3); add(0.6, 'lens', 1, 2); add(0.5, 'sapling', 2, 4); add(0.4, 'torch', 8, 16);
      return L;
    }
    if (type === 'mine') {
      add(1, 'coin', 30, 75); add(1, 'iron', 8, 18); add(0.8, 'coal', 6, 14); add(0.7, 'rail', 8, 20); add(0.7, 'torch', 6, 14); add(0.6, 'potion', 1, 3); add(0.4, 'bomb', 3, 7); add(0.3, 'tele_potion', 1, 2);
      if (rng() < 0.25) L[pick(rng, ['iron_pick', 'grapple', 'kunai', 'rubber_fist'])] = 1;
      return L;
    }
    if (type === 'iron') {
      add(1, 'coin', 35, 90); add(0.8, 'potion', 2, 4); add(0.5, 'tele_potion', 1, 3); add(0.65, 'shuriken', 20, 40); add(0.6, 'arrow', 25, 50);
      add(0.5, 'rubber', 3, 8); add(0.7, 'iron', 8, 18); add(0.35, 'bomb', 3, 8); add(0.25, 'lens', 1, 2);
      if (rng() < 0.65) L[pick(rng, ['starfury', 'frost_blade', 'kunai', 'rubber_fist', 'grapple', 'wand_sparking'])] = 1;
      return L;
    }
    add(1, 'coin', 12, 45); add(0.6, 'potion', 1, 3); add(0.3, 'tele_potion', 1, 2); add(0.5, 'shuriken', 10, 24); add(0.6, 'arrow', 15, 40);
    add(0.4, 'rubber', 2, 5); add(0.45, 'iron', 4, 12); add(0.5, 'torch', 6, 14); add(0.3, 'gel', 4, 10); add(0.2, 'bomb', 2, 5);
    if (rng() < 0.2) L[pick(rng, ['starfury', 'frost_blade', 'kunai', 'bow', 'grapple'])] = 1;
    return L;
  }

  // Wooden chests in shallow pockets and mid caves, reinforced iron chests deeper down.
  function scatterChests(rng, retro) {
    var placed = Object.keys(chests).map(function (k) { return [k % W, (k / W) | 0]; });
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    var many = gen().chest / 100;
    function scatter(count, minDepth, maxDepth, type) {
      count = Math.round(count * many);
      for (var tries = 0, n = 0; n < count && tries < count * 900; tries++) {
        var x = ri(6, W - 7), y = skyTop[x] + ri(minDepth, maxDepth);
        if (y >= H - 6 || y < 3) continue;
        var i = idx(x, y), w = walls[i], under = tiles[i + W];
        if (tiles[i] !== AIR || tiles[i - W] !== AIR || !SOLID[under] || under === BEDROCK || (w !== WALL_DIRT && w !== WALL_STONE)) continue;
        if (placed.some(function (p) { return Math.abs(p[0] - x) < 20 && Math.abs(p[1] - y) < 16; })) continue;
        if (retro && !untouched(x - 8, y - 6, x + 8, y + 6)) continue;
        placed.push([x, y]); n++;
        tiles[i] = type === 'iron' ? IRON_CHEST : CHEST;
        chests[i] = rollLoot(type, rng);
      }
    }
    scatter(Math.max(2, Math.round(W / 300)), 4, 28, 'wood');          // deliberately rare: a chest should feel like a find
    scatter(Math.max(3, Math.round(W / 220)), 29, 90, 'wood');
    scatter(Math.max(3, Math.round(W / 220)), 55, H, 'iron');
  }

  // ===================================================================
  // Save / load (run-length encoded tiles in localStorage)
  // ===================================================================
  function rleEncode(arr) {
    var out = [], n = arr.length, i = 0;
    while (i < n) {
      var v = arr[i], run = 1;
      while (i + run < n && arr[i + run] === v && run < 255) run++;
      out.push(v, run);
      i += run;
    }
    var s = '';
    for (var c = 0; c < out.length; c += 0x8000) s += String.fromCharCode.apply(null, out.slice(c, c + 0x8000));
    return btoa(s);
  }
  function rleDecode(b64, n) {
    var bin, out = new Uint8Array(n), p = 0;
    try { bin = atob(b64); } catch (e) { return null; }
    for (var i = 0; i + 1 < bin.length; i += 2) {
      var v = bin.charCodeAt(i), run = bin.charCodeAt(i + 1);
      if (p + run > n) return null;
      out.fill(v, p, p + run);
      p += run;
    }
    return p === n ? out : null;
  }

  // ---- Worlds: every world is its own save with its own character. A small index keeps the list quick to draw.
  var MAX_WORLDS = 30, worldId = null, saveWarned = false;
  function readJson(key, def) { try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? def : v; } catch (e) { return def; } }
  function writeJson(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function newWorldId() { return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function worldMeta(id, d) {
    var w = d.world;
    return { id: id, name: w.name, size: w.size, difficulty: w.difficulty, day: w.day || 1, cheats: w.cheatsEnabled === true, addons: cleanAddons(w.addons), last: Date.now() };
  }
  function validSave(d) { return !!d && d.v >= 1 && d.v <= SAVE_VERSION && !!d.world && !!SIZES[d.world.size] && !!DIFFICULTY[d.world.difficulty]; }
  function upgradeV1(d) {                                   // the very first version had one fixed world
    if (d && d.v === 1 && d.w === 1000 && d.h === 320 && !d.world) {
      d.world = { name: 'My World', seed: d.seed | 0, seedText: String(d.seed | 0), size: 'medium', difficulty: 'classic', time: 40, day: 1 };
      d.hotbar = ['dirt', 'stone', 'wood', 'leaves', 'sand', 'coal', 'iron', 'torch', null];
    }
    return d;
  }
  // Newest first. Saves the index has lost are found again; entries without a save are dropped.
  function listWorlds() {
    var list = readJson(WORLDS_KEY, []), seenIds = {}, changed = false, i, id;
    if (!Array.isArray(list)) list = [];
    list = list.filter(function (m) {
      var ok = m && typeof m.id === 'string' && !seenIds[m.id] && SIZES[m.size] && DIFFICULTY[m.difficulty];
      try { ok = ok && localStorage.getItem(WORLD_KEY + m.id) !== null; } catch (e) { ok = false; }
      if (ok) { seenIds[m.id] = true; m.addons = cleanAddons(m.addons); } else changed = true;
      return ok;
    });
    try {
      for (i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key.indexOf(WORLD_KEY) !== 0 || seenIds[id = key.slice(WORLD_KEY.length)]) continue;
        var d = upgradeV1(readJson(key, null));
        if (validSave(d)) { list.push(worldMeta(id, d)); seenIds[id] = true; changed = true; }
      }
    } catch (e) {}
    if (changed) writeJson(WORLDS_KEY, list);
    return list.sort(function (a, b) { return (b.last || 0) - (a.last || 0); });
  }
  function noteWorld(meta) { writeJson(WORLDS_KEY, [meta].concat(listWorlds().filter(function (m) { return m.id !== meta.id; }))); }
  // The one save from before there were several worlds becomes the first entry of the list.
  function adoptOldSave() {
    var text = null, d = null;
    try { text = localStorage.getItem(SAVE_KEY); } catch (e) {}
    if (!text) return;
    try { d = upgradeV1(JSON.parse(text)); } catch (e) {}
    if (!validSave(d)) return;
    var id = newWorldId();
    try { localStorage.removeItem(SAVE_KEY); localStorage.setItem(WORLD_KEY + id, text); noteWorld(worldMeta(id, d)); }
    catch (e) { try { localStorage.removeItem(WORLD_KEY + id); localStorage.setItem(SAVE_KEY, text); } catch (e2) {} }      // never lose it
  }
  function storeWorld(d) {                                   // a new slot; returns its id, or null when the browser is out of room
    var id = newWorldId();
    if (!writeJson(WORLD_KEY + id, d)) { try { localStorage.removeItem(WORLD_KEY + id); } catch (e) {} return null; }
    noteWorld(worldMeta(id, d));
    return id;
  }
  function readSave(id) { return upgradeV1(readJson(WORLD_KEY + (id || worldId), null)); }
  function deleteWorld(id) {
    try { localStorage.removeItem(WORLD_KEY + id); } catch (e) {}
    writeJson(WORLDS_KEY, listWorlds().filter(function (m) { return m.id !== id; }));
  }
  function deleteSave() { if (worldId) deleteWorld(worldId); worldId = null; }

  // ---- Shared by all worlds: Piggy Bank coins, and which addons are bought and switched on.
  function bank() {
    var b = readJson(GLOBAL_KEY, {});
    if (typeof b !== 'object' || Array.isArray(b)) b = {};
    var owned = cleanAddons(b.owned);
    return { coins: Math.floor(num(b.coins, 0, 1e9, 0)), owned: owned, on: cleanAddons(b.on).filter(function (k) { return owned.indexOf(k) >= 0; }) };
  }
  function saveBank(b) { return writeJson(GLOBAL_KEY, b); }
  function myLook() { return cleanLook(readJson(LOOK_KEY, DEFAULT_LOOK)); }

  function buildSave() {
    var saveInv = inv;
    if ((boss && boss.fromCrown && boss.owner === 'h') || (eye && eye.fromItem && eye.owner === 'h')) {   // quitting mid-fight refunds the summon
      saveInv = {};
      for (var k in inv) saveInv[k] = inv[k];
      if (boss && boss.fromCrown && boss.owner === 'h') saveInv.slime_crown = (saveInv.slime_crown | 0) + 1;
      if (eye && eye.fromItem && eye.owner === 'h') saveInv.suspicious_eye = (saveInv.suspicious_eye | 0) + 1;
    }
    var here = grabPlace(seen), E = world.moon ? elsewhere : here, M = world.moon ? here : elsewhere, w2 = {}, q;      // the main world is always the save itself; the Moon rides along in d.moon
    for (q in world) if (q !== 'moon' && PLACE_KEYS.indexOf(q) < 0) w2[q] = world[q];
    for (q in E.keys) w2[q] = E.keys[q];
    return {
      v: SAVE_VERSION, w: E.W, h: E.H, world: w2, base: E.base, spawn: E.spawn,
      tiles: rleEncode(E.tiles), walls: rleEncode(E.walls), seen: E.seen ? rleEncode(E.seen) : null,
      player: { x: E.x, y: E.y, hp: Math.round(player.hp), pen: Math.max(0, Math.round(player.penCd)) },
      inv: saveInv, hotbar: hotbar, sel: sel, armor: armorEq, acc: accEq, bed: E.bed, chests: E.chests, moon: M ? packMoon(M) : undefined
    };
  }
  function saveGame() {
    if (!tiles || !world || !running || isClient() || world.trial) return;    // guests never write the host's world to disk
    if (!worldId) worldId = newWorldId();
    var d = buildSave();
    if (writeJson(WORLD_KEY + worldId, d)) { saveWarned = false; noteWorld(worldMeta(worldId, d)); return true; }
    if (!saveWarned) { saveWarned = true; showToast('CAN\'T SAVE: THIS BROWSER IS OUT OF ROOM. DOWNLOAD YOUR WORLD!', 6); }
    return false;
  }

  // ---- World files: the save as a .json download, and back in again after a full check.
  var FILE_FORMAT = 'tvws-sandbox-world', MAX_FILE = 16 * 1024 * 1024;
  function downloadWorld(id) {
    var d = !id && running && world && !isClient() ? buildSave() : readSave(id);
    if (!d || !d.world) return null;
    var name = (String(d.world.name).replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'world') + '-day' + (d.world.day | 0 || 1) + '.json';
    var blob = new Blob([JSON.stringify({ format: FILE_FORMAT, exported: new Date().toISOString(), save: d })], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 20000);
    return name;
  }
  function num(v, lo, hi, def) { return typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : def; }
  // Rebuilds a save from an untrusted file, keeping only what the game understands. Throws a readable message.
  function checkWorldFile(text) {
    var f, d, w;
    try { f = JSON.parse(text); } catch (e) { throw new Error('That file isn\'t an Experimental world: it can\'t be read as JSON.'); }
    d = f && f.format === FILE_FORMAT ? f.save : null;
    if (!d || typeof d !== 'object' || !d.world || typeof d.world !== 'object') throw new Error('That file isn\'t an Experimental world.');
    if (typeof d.v === 'number' && d.v > SAVE_VERSION) throw new Error('That world was made by a newer version of the game. Refresh the page and try again.');
    w = d.world;
    var S = Object.prototype.hasOwnProperty.call(SIZES, w.size) && SIZES[w.size];
    if (!(d.v >= 2) || !S || d.w !== S.w || d.h !== S.h || !Object.prototype.hasOwnProperty.call(DIFFICULTY, w.difficulty)) throw new Error('That world file is damaged (bad world settings).');
    var n = S.w * S.h, t = typeof d.tiles === 'string' && rleDecode(d.tiles, n), wl = typeof d.walls === 'string' && rleDecode(d.walls, n), sn = typeof d.seen === 'string' && rleDecode(d.seen, n), i;
    if (!t || !wl) throw new Error('That world file is damaged (the map is incomplete).');
    for (i = 0; i < n; i++) if (t[i] >= PROPS.length || wl[i] >= WALL_N) throw new Error('That world file is damaged (unknown blocks).');
    function pair(q) { return Array.isArray(q) && q.length >= 2 && isFinite(q[0]) && isFinite(q[1]) ? [num(+q[0], 0, S.w - 1, 0) | 0, num(+q[1], 0, S.h - 1, 0) | 0] : null; }
    function pairs(a) { return (Array.isArray(a) ? a.slice(0, 20) : []).map(pair).filter(Boolean); }
    function spot(o) { return o && typeof o === 'object' && isFinite(o.x) && isFinite(o.y) ? { x: num(+o.x, 0, S.w - 2, 0) | 0, y: num(+o.y, 0, S.h - 1, 0) | 0 } : null; }
    var out = {
      name: String(w.name || 'My World').slice(0, 24), seed: num(w.seed, 0, 4294967295, 0), seedText: String(w.seedText == null ? '' : w.seedText).slice(0, 24), size: w.size, difficulty: w.difficulty,
      time: num(w.time, 0, DAY_LENGTH - 0.01, 40), day: Math.floor(num(w.day, 1, 1e6, 1)), cheatsEnabled: w.cheatsEnabled === true, friendlyFire: w.friendlyFire === true
    };
    ['kingKills', 'eyeKills', 'nightKills', 'kingNight', 'merchantDay', 'towerNote', 'towerMet'].forEach(function (k) { if (typeof w[k] === 'number') out[k] = Math.floor(num(w[k], 0, 1e6, 0)); });
    if (w.structs === 1 || w.structs === 2 || w.structs === 3 || w.structs === 4) out.structs = w.structs;
    if (w.noPets === true) out.noPets = true;
    if (Array.isArray(w.lakes)) out.lakes = w.lakes.slice(0, 40).filter(function (q) { return typeof q === 'number' && q >= 0 && q < S.w; }).map(Math.round);
    out.addons = cleanAddons(w.addons);
    if (w.gen) out.gen = packGen(w.gen);
    if (w.jukes && typeof w.jukes === 'object') { out.jukes = {}; for (i in w.jukes) if (/^\d+$/.test(i) && t[+i] === JUKEBOX) { var jk = cleanJuke(w.jukes[i]); if (jk) out.jukes[+i] = jk; } }
    out.mines = (Array.isArray(w.mines) ? w.mines.slice(0, 20) : []).map(function (q) { var o = spot(q); if (o) { o.w = num(q.w, 1, 100, 50) | 0; o.h = num(q.h, 1, 60, 19) | 0; o.chests = pairs(q.chests); } return o; }).filter(Boolean);
    if (w.slain && typeof w.slain === 'object') { out.slain = {}; ALLY_ORDER.forEach(function (k) { if (w.slain[k] > 0) out.slain[k] = Math.floor(num(w.slain[k], 0, 1e6, 0)); }); }
    var D = spot(w.dungeon), T = spot(w.tower);
    if (D) { D.w = DUN_W; D.h = DUN_H; D.side = w.dungeon.side < 0 ? -1 : 1; D.guards = pairs(w.dungeon.guards); D.chest = num(w.dungeon.chest, 0, n - 1, 0) | 0; out.dungeon = D; }
    if (T) { T.w = TOWER_W; T.h = 26; T.floor = num(w.tower.floor, 0, S.h - 1, 0) | 0; T.npc = pair(w.tower.npc); if (T.npc) out.tower = T; }
    out.dens = (Array.isArray(w.dens) ? w.dens.slice(0, 20) : []).map(function (q) { var o = spot(q); if (o) o.posts = pairs(q.posts); return o; }).filter(Boolean);
    if (w.saplings && typeof w.saplings === 'object') { out.saplings = {}; for (i in w.saplings) if (t[+i] === SAPLING) out.saplings[+i] = num(w.saplings[i], 0, 600, 60); }
    if (w.guests && typeof w.guests === 'object') {
      out.guests = {};
      Object.keys(w.guests).slice(0, 100).forEach(function (g) { var q = w.guests[g], nm = cleanName(g); if (nm && nm !== '__proto__' && q && typeof q === 'object') out.guests[nm] = cleanGuest(q); });
    }
    var ch = {};
    if (d.chests && typeof d.chests === 'object') for (i in d.chests) if (/^\d+$/.test(i) && isChest(t[+i])) ch[+i] = sanitizeInv(d.chests[i]);
    var pl = d.player || {}, mn = out.addons.indexOf('moon') >= 0 ? cleanMoon(d.moon) : null;
    return {
      v: d.v, w: S.w, h: S.h, world: out, base: num(d.base, 1, S.h - 1, Math.floor(S.h * 0.3)) | 0, spawn: spot(d.spawn), tiles: d.tiles, walls: d.walls, seen: sn ? d.seen : null,
      player: { x: num(pl.x, 0, S.w * TS - 12), y: num(pl.y, -10 * TS, S.h * TS - 31), hp: num(pl.hp, 1, 150, 100), pen: num(pl.pen, 0, PEN_COOLDOWN, 0) },
      inv: sanitizeInv(d.inv), hotbar: sanitizeHotbar(d.hotbar), sel: num(d.sel, 0, 8, 0) | 0, armor: cleanArmor(d.armor), acc: cleanAcc(d.acc), bed: spot(d.bed), chests: ch,
      moon: mn ? { w: mn.W, h: mn.H, tiles: d.moon.tiles, walls: d.moon.walls, seen: mn.seen ? d.moon.seen : null, base: mn.base, spawn: mn.spawn, chests: mn.chests, bed: mn.bed, x: mn.x, y: mn.y, jukes: mn.keys.jukes, saplings: mn.keys.saplings, here: d.moon.here ? 1 : 0 } : undefined
    };
  }
  var importing = null;
  function worldLine(w) { return w.name + ' · ' + SIZES[w.size].label + ' · ' + DIFFICULTY[w.difficulty].label + ' · Day ' + (w.day || 1); }
  function offerImport(text) {
    importing = null;
    var err = '';
    try { importing = checkWorldFile(text); } catch (e) { err = e && e.message || 'That file could not be read.'; }
    if (!err && listWorlds().length >= MAX_WORLDS) { err = 'You already have ' + MAX_WORLDS + ' worlds. Delete one first.'; importing = null; }
    $('import-title').textContent = err ? 'CAN\'T UPLOAD' : 'UPLOAD WORLD';
    $('import-text').textContent = err || worldLine(importing.world) + ' ' + addonTag(importing.world.addons);
    $('import-go').hidden = $('import-note').hidden = !!err;
    show('import');
    $(err ? 'import-cancel' : 'import-go').focus();
  }
  function finishImport() {
    if (!importing || running) return;
    if (!storeWorld(importing)) { $('import-title').textContent = 'CAN\'T UPLOAD'; $('import-text').textContent = 'This browser has no room left to store the world. Download and delete a world you don\'t need, then try again.'; $('import-go').hidden = $('import-note').hidden = true; return; }
    importing = null;
    openWorlds();
  }

  function loadGame(id) {
    var d = readSave(id);
    if (!validSave(d)) return false;
    var t = rleDecode(d.tiles, d.w * d.h), wl = rleDecode(d.walls, d.w * d.h);
    if (!t || !wl) return false;
    W = d.w; H = d.h; elsewhere = null;
    tiles = t; walls = wl; skyTop = new Int16Array(W);
    for (var x = 0; x < W; x++) computeSkyColumn(x);
    world = d.world;
    world.time = isFinite(world.time) ? world.time : 40;
    world.day = world.day || 1;
    world.gen = packGen(world.gen); delete world.moon;
    if (!world.jukes || typeof world.jukes !== 'object') world.jukes = {};
    world.addons = cleanAddons(world.addons);              // worlds from before the Workshop have none, for good
    worldId = id;
    surfaceBase = d.base || Math.floor(H * 0.3);
    pendingSeen = typeof d.seen === 'string' ? rleDecode(d.seen, W * H) : null;
    spawn = d.spawn || { x: Math.floor(W / 2), y: skyTop[Math.floor(W / 2)] };
    inv = {};
    for (var k in (d.inv || {})) if (isItem(k) && d.inv[k] > 0) inv[k] = d.inv[k] | 0;
    dropLocked(inv);
    chests = {};
    if (d.chests && typeof d.chests === 'object') {
      for (var ck in d.chests) {
        var ci = +ck, src = d.chests[ck];
        if (!(ci >= 0 && ci < W * H) || !isChest(tiles[ci]) || !src || typeof src !== 'object') continue;
        var dst = {};
        for (var cid in src) if (isItem(cid) && src[cid] > 0) dst[cid] = src[cid] | 0;
        dropLocked(dst);
        chests[ci] = dst;
      }
    }
    hotbar = Array.isArray(d.hotbar) ? d.hotbar.slice(0, 9) : [];
    while (hotbar.length < 9) hotbar.push(null);
    hotbar = hotbar.map(function (id) { return id && ITEMS[id] && usable(id) ? id : null; });
    sel = clamp(d.sel | 0, 0, 8);
    armorEq = d.v >= 4 ? cleanArmor(d.armor) : autoGear(inv, hotbar);   // older saves picked gear automatically
    accEq = cleanAcc(d.acc);
    bedAt = d.bed && isFinite(d.bed.x) && isFinite(d.bed.y) ? { x: d.bed.x | 0, y: d.bed.y | 0 } : null;
    resetPlayer();
    player.penCd = d.player && d.player.pen > 0 ? +d.player.pen : 0;
    if (d.player && isFinite(d.player.x) && isFinite(d.player.y)) {
      player.x = d.player.x; player.y = d.player.y;
      tickPlayer(player, 0);                               // max health and mana with the accessory on
      player.hp = clamp(d.player.hp || player.maxHp, 1, player.maxHp);
    }
    upgradedWorld = false;
    if (!world.structs) {                                  // worlds from before the dungeon update get one too
      addStructures((world.seed | 0) >>> 0, player);
      upgradedWorld = true;
    } else if (world.structs < 2) {                         // ... and ones from before the Wizard Tower update
      addWilds((world.seed | 0) >>> 0, player);
      upgradedWorld = true;
    }
    if (world.structs < 3) { addMines((world.seed | 0) >>> 0, player); upgradedWorld = true; }        // ... and from before the mineshafts
    if (world.structs < 4) { addWater((world.seed | 0) >>> 0, player); upgradedWorld = true; }        // ... and from before there was water
    for (var sp = tiles.indexOf(SAPLING); sp >= 0; sp = tiles.indexOf(SAPLING, sp + 1)) if (!world.saplings || !(sp in world.saplings)) plantSapling(sp);
    if (has('moon') && d.moon && (elsewhere = cleanMoon(d.moon))) {
      for (var mx = 0; mx < elsewhere.W; mx++) for (var my = 0; my <= elsewhere.H; my++) if (my === elsewhere.H || (SOLID[elsewhere.tiles[my * elsewhere.W + mx]] && elsewhere.tiles[my * elsewhere.W + mx] !== CLOUD)) { elsewhere.skyTop[mx] = my; break; }
      for (var mc in elsewhere.chests) dropLocked(elsewhere.chests[mc]);
      if (d.moon.here) pendingSeen = swapPlaces(pendingSeen);      // saved on the Moon: that's where you wake up
    }
    return true;
  }

  // ===================================================================
  // Audio (tiny synthesized sound effects; respects the site's Settings)
  // ===================================================================
  var PROMPTS = ['auto', 'xbox', 'ps', 'keyboard'];
  var cfg = { sound: 100, music: 60, fps: false, damage: true, shake: true, names: true, hints: true, assist: true, deadzone: 18, prompts: 'auto', discord: true };
  (function () {
    var c = readJson(SETTINGS_KEY, {});
    for (var k in cfg) if (typeof c[k] === typeof cfg[k]) cfg[k] = typeof cfg[k] === 'number' ? num(c[k], 0, 100, cfg[k]) : c[k];
    if (PROMPTS.indexOf(cfg.prompts) < 0) cfg.prompts = 'auto';
    cfg.deadzone = clamp(cfg.deadzone, 5, 45);
  })();
  function saveCfg() { var o = {}, k; for (k in cfg) o[k] = cfg[k]; o.keys = binds; writeJson(SETTINGS_KEY, o); }
  // ---- Keys: every action has up to three. Escape and 1 to 9 always stay what they are.
  var KEYS = {
    left: ['Move left', ['KeyA', 'ArrowLeft']], right: ['Move right', ['KeyD', 'ArrowRight']], jump: ['Jump / swim up', ['Space', 'KeyW', 'ArrowUp']], down: ['Drop down / dive', ['KeyS', 'ArrowDown']],
    dash: ['Dash (The Shinobi Way)', ['ShiftLeft', 'ShiftRight']], use: ['Open / talk / launch', ['KeyF']], hook: ['Grappling Hook', ['KeyQ']], heal: ['Quick heal', ['KeyH']],
    tele: ['Teleport Potion', ['KeyT']], jutsu: ['10 Tails Jutsu', ['KeyG']], form: ['Ten-Tails Jinchuriki Mode', ['KeyR']], guard: ['Block (in that form)', ['KeyC']], ult: ['Ten-Tails Ultimate (in that form)', ['KeyV']], craft: ['Crafting + items', ['KeyE', 'Tab']], map: ['Map', ['KeyM']],
    out: ['Zoom out', ['BracketLeft', 'Minus']], 'in': ['Zoom in', ['BracketRight', 'Equal']], mute: ['Mute', ['KeyN']], settings: ['Settings', ['KeyO']],
    fps: ['FPS counter', ['F3']], cheats: ['Cheat panel', ['Backquote', 'F2']]
  };
  var KEY_ORDER = Object.keys(KEYS), binds = {}, keyAct = {}, KEY_NO = /^(Escape|Digit[1-9]|Control.*|Alt.*|Meta.*|ContextMenu|OS.*|F5|F11|F12|)$/;
  function setBinds(o) {                                   // anything missing or odd falls back to the standard keys; one key never does two things
    keyAct = {};
    KEY_ORDER.forEach(function (a) {
      var L = o && Array.isArray(o[a]) ? o[a] : KEYS[a][1];
      binds[a] = L.filter(function (c) { if (typeof c !== 'string' || c.length > 20 || KEY_NO.test(c) || keyAct.hasOwnProperty(c)) return false; keyAct[c] = a; return true; }).slice(0, 3);
    });
  }
  setBinds((readJson(SETTINGS_KEY, {}) || {}).keys);
  var KEY_NAMES = { Space: 'Space', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '~', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backslash: '\\' };
  function keyName(c) { return KEY_NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '); }
  var pad = window.Pad || null, desk = window.desktop || null;                          // gamepad.js, and the bridge to the Windows app (desktop/preload.js)
  function padOn() { return !!pad && pad.on(); }
  function padName(a) { return padOn() && pad.text(a) || ''; }
  function keyText(a) { return padName(a) || (binds[a].length ? keyName(binds[a][0]) : 'no key'); }      // the one shown in hints
  function held(a) { for (var i = 0; i < binds[a].length; i++) if (keys[binds[a][i]]) return true; return !!pad && pad.held[a] === true; }
  function clickText(right) { return padName(right ? 'secondary' : 'primary') || (right ? 'RIGHT CLICK' : 'LEFT CLICK'); }
  var actx = null, noiseBuffer = null, muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}

  function soundLevel() {
    if (muted) return 0;
    try {
      var s = JSON.parse(localStorage.getItem('tvws.settings') || '{}');
      if (s.sound === false || s.sfx === false) return 0;
      return (s.volume == null ? 70 : s.volume) / 100 * cfg.sound / 100;
    } catch (e) { return 0.7 * cfg.sound / 100; }
  }
  function setMuted(v) {
    muted = v;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (err) {}
    showToast(muted ? 'SOUND OFF' : 'SOUND ON', 1.2);
    musicT = 0;
  }

  // ---- Soundtrack (music.js): picks a theme from where you are and what is happening. A playing Jukebox nearby wins.
  var music = window.SandboxMusic ? window.SandboxMusic() : null, musicTrack = 'night', musicWant = '', musicWantT = 0, musicVol = 0, musicT = 0;
  function atHome() { return builtWall(Math.floor((player.x + 6) / TS), Math.floor((player.y + 15) / TS)); }
  function highUp() { var tx = clamp(Math.floor((player.x + 6) / TS), 0, W - 1); return Math.floor((player.y + 15) / TS) < skyTop[tx] - 12 || (player.onGround && onCloud(player)); }
  var lakeT = -9, lakeNear = false;
  function nearLake() {                                    // open water in view, looked up twice a second
    if (Math.abs(gameTime - lakeT) < 0.5) return lakeNear;
    lakeT = gameTime;
    var cx = Math.floor((player.x + 6) / TS), cy = Math.floor((player.y + 15) / TS), n = 0;
    for (var y = cy - 5; y <= cy + 9; y += 2) for (var x = cx - 12; x <= cx + 12; x += 2) if (tileAt(x, y) === WATER) n++;
    return (lakeNear = n > 5);
  }
  function wantedTrack() {
    if (!running) return 'night';
    if (world.trial) return world.trial === 'thragg' ? 'trial' : world.trial === 'sukuna' ? 'shrine' : 'storm';
    if (eye) return 'watcher';
    if (boss) return 'boss';
    var J = nearJuke();
    if (J) return J.t;
    if (wasInDungeon) return 'dungeon';
    if (atHome()) return 'home';
    if (world.moon) return 'moon';
    if (inMine(player)) return 'mine';
    if (fish || player.wet) return 'lake';
    if (isUnderground()) return 'caves';
    if (highUp()) return 'sky';
    if (world.blood) return 'blood';
    if (daylight < 0.35) return 'night';
    if (nearLake()) return 'lake';
    return hourOfDay() < 7.4 && hourOfDay() > 4 ? 'dawn' : 'day';
  }
  function musicTick(dt) {
    if (!music) return;
    var want = wantedTrack();
    if (want !== musicWant) { musicWant = want; musicWantT = want === 'boss' || musicTrack === 'boss' || want === 'watcher' || musicTrack === 'watcher' || (running && world.trial) || (running && nearJuke()) ? 0 : 0.8; }     // no flicker in a doorway
    musicWantT -= dt;
    if (musicWantT <= 0) { musicTrack = want; if (running) foundTheme(want); }
    musicT -= dt;
    if (musicT <= 0) {                                     // the site's own settings are only read now and then
      musicT = 0.5; musicVol = 0;
      try {
        var s = JSON.parse(localStorage.getItem('tvws.settings') || '{}');
        if (!muted && s.sound !== false && s.music !== false) musicVol = (s.volume == null ? 70 : s.volume) / 100 * cfg.music / 100;
      } catch (e) { if (!muted) musicVol = 0.7 * cfg.music / 100; }
    }
    music.tick(actx, musicTrack, musicVol * (running && paused ? 0.5 : 1));
  }
  function audio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); } catch (e) { return null; }
    }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(type, f0, f1, dur, gain, delay) {
    var vol = soundLevel(); if (!vol) return;
    var ac = audio(); if (!ac) return;
    var t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(gain * vol, 0.0002), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  // freq may be a pair: the hiss then sweeps from one to the other, which is what makes a whoosh.
  function noise(dur, gain, freq, delay, q) {
    var vol = soundLevel(); if (!vol) return;
    var ac = audio(); if (!ac) return;
    if (!noiseBuffer) {
      noiseBuffer = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      var d = noiseBuffer.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t = ac.currentTime + (delay || 0), src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), sweep = typeof freq !== 'number';
    src.buffer = noiseBuffer; src.loop = true; f.type = 'bandpass'; f.Q.value = q || 1.2;
    f.frequency.setValueAtTime(sweep ? freq[0] : freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(freq[1], t + dur);
    if (sweep) { g.gain.setValueAtTime(0.0002, t); g.gain.exponentialRampToValueAtTime(Math.max(gain * vol, 0.0003), t + dur * 0.35); }
    else g.gain.setValueAtTime(Math.max(gain * vol, 0.0002), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.02);
  }
  var SFX = {
    dig:    function () { noise(0.05, 0.18, 1400); },
    break:  function () { noise(0.09, 0.3, 700); tone('sine', 140, 70, 0.08, 0.2); },
    place:  function () { tone('sine', 190, 90, 0.07, 0.28); noise(0.04, 0.1, 900); },
    jump:   function () { tone('square', 260, 420, 0.07, 0.05); },
    hurt:   function () { tone('sawtooth', 320, 120, 0.16, 0.14); noise(0.08, 0.14, 700); },
    hit:    function () { tone('square', 520, 200, 0.06, 0.08); noise(0.05, 0.15, 2000); tone('sine', 150, 70, 0.08, 0.14); },
    heavy:  function () { tone('sine', 170, 48, 0.16, 0.32); noise(0.1, 0.26, 900); tone('square', 300, 110, 0.07, 0.07); },
    throw:  function () { noise(0.06, 0.09, 4200); tone('triangle', 900, 500, 0.06, 0.04); },
    punch:  function () { tone('sine', 180, 620, 0.12, 0.14); noise(0.06, 0.1, 1200); },
    punch2: function () { tone('sine', 260, 980, 0.1, 0.14); noise(0.12, 0.12, 2600); },
    rasengan: function () { tone('sawtooth', 240, 760, 0.45, 0.06); tone('sine', 480, 1300, 0.45, 0.08); noise(0.28, 0.12, 2200); },
    burst:  function () { noise(0.25, 0.3, 500); tone('sine', 300, 60, 0.3, 0.25); },
    hook:   function () { tone('triangle', 300, 900, 0.12, 0.07); noise(0.08, 0.07, 3500); },
    latch:  function () { tone('square', 700, 350, 0.05, 0.07); noise(0.04, 0.14, 1800); },
    swing:  function () { noise(0.13, 0.17, [900, 4200]); },
    stab:   function () { noise(0.06, 0.12, [2600, 5200]); },
    splash: function () { noise(0.28, 0.22, [1800, 500]); tone('sine', 260, 90, 0.16, 0.1); },
    plop:   function () { tone('sine', 420, 130, 0.12, 0.16); noise(0.1, 0.1, 1400); },
    nibble: function () { tone('sine', 700, 520, 0.05, 0.05); },
    bite:   function () { tone('sine', 520, 180, 0.12, 0.2); tone('triangle', 880, 0, 0.08, 0.14, 0.08); tone('triangle', 1175, 0, 0.12, 0.14, 0.16); noise(0.2, 0.16, 1600); },
    catch:  function () { noise(0.2, 0.18, [600, 2400]); [523, 659, 784].forEach(function (f, i) { tone('triangle', f, 0, 0.14, 0.12, 0.06 + i * 0.07); }); },
    launch: function () { noise(3, 0.34, [180, 900], 0, 0.6); tone('sawtooth', 46, 92, 2.8, 0.12); tone('sine', 60, 130, 3, 0.22); },
    land:   function () { tone('sine', 120, 55, 0.08, 0.14); noise(0.05, 0.08, 500); },
    squish: function () { tone('sine', 620, 150, 0.2, 0.18); },
    craft:  function () { tone('triangle', 520, 0, 0.08, 0.12); tone('triangle', 780, 0, 0.12, 0.12, 0.08); },
    drink:  function () { tone('sine', 300, 700, 0.25, 0.12); },
    deny:   function () { tone('square', 140, 110, 0.1, 0.06); },
    door:   function () { tone('square', 160, 110, 0.07, 0.07); noise(0.06, 0.12, 600); },
    chest:  function () { tone('triangle', 330, 520, 0.12, 0.1); noise(0.05, 0.1, 1200); },
    shoot:  function () { tone('triangle', 520, 180, 0.12, 0.1); noise(0.05, 0.06, 2600); },
    slam:   function () { tone('sine', 90, 40, 0.35, 0.35); noise(0.25, 0.35, 300); },
    roar:   function () { tone('sawtooth', 110, 70, 0.6, 0.14); tone('square', 165, 90, 0.6, 0.07, 0.05); },
    tele:   function () { tone('sine', 300, 900, 0.3, 0.1); noise(0.35, 0.16, [500, 5000]); tone('triangle', 1200, 1800, 0.2, 0.05, 0.16); },
    boom:   function () { noise(0.5, 0.5, 180); tone('sine', 70, 30, 0.5, 0.4); },
    knock:  function () { tone('square', 120, 80, 0.05, 0.12); tone('square', 120, 80, 0.05, 0.12, 0.14); },
    bones:  function () { noise(0.05, 0.15, 2400); tone('square', 600, 300, 0.05, 0.05, 0.04); },
    star:   function () { tone('triangle', 900, 1600, 0.15, 0.08); },
    frost:  function () { tone('sine', 1400, 700, 0.15, 0.08); noise(0.08, 0.05, 4000); },
    spark:  function () { noise(0.08, 0.1, 3000); tone('sawtooth', 500, 900, 0.06, 0.04); },
    chime:  function () { tone('triangle', 660, 0, 0.15, 0.1); tone('triangle', 880, 0, 0.2, 0.1, 0.12); },
    bolt:   function () { tone('sine', 220, 520, 0.18, 0.08); },
    laser:  function () { tone('sawtooth', 1400, 400, 0.1, 0.05); tone('sine', 1800, 900, 0.08, 0.05); },
    dash:   function () { noise(0.28, 0.32, [3200, 500]); tone('sawtooth', 160, 90, 0.2, 0.07); },
    join:   function () { tone('triangle', 523, 0, 0.1, 0.1); tone('triangle', 784, 0, 0.16, 0.1, 0.1); },
    coin:   function () { tone('square', 990, 0, 0.06, 0.06); tone('square', 1320, 0, 0.1, 0.06, 0.06); },
    win:    function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, 0, 0.22, 0.14, i * 0.12); }); },
    award:  function () { [659, 784, 988, 1319].forEach(function (f, i) { tone('triangle', f, 0, 0.16, 0.1, i * 0.07); }); },
    thump:  function () { tone('sine', 110, 45, 0.18, 0.25); noise(0.12, 0.2, 350); },
    reap:   function () { noise(0.28, 0.22, 3200); tone('sine', 880, 110, 0.5, 0.14); tone('triangle', 440, 55, 0.6, 0.12, 0.05); },
    warp:   function () { tone('sine', 900, 160, 0.22, 0.1); noise(0.24, 0.2, [4000, 400]); tone('sine', 120, 60, 0.2, 0.14, 0.12); },
    charge: function () { tone('sawtooth', 120, 420, 0.3, 0.06); },
    // ---- the 10 Tails
    summon: function () { noise(0.5, 0.35, [300, 3000]); noise(1.5, 0.5, [700, 160], 0.4); tone('sawtooth', 74, 36, 1.7, 0.22, 0.4); tone('sawtooth', 111, 50, 1.5, 0.1, 0.45); tone('sine', 52, 28, 1.8, 0.4, 0.4); [392, 311, 233].forEach(function (f, i) { tone('triangle', f, 0, 0.16, 0.12, i * 0.1); }); },
    growl:  function () { tone('sawtooth', 62, 84, 0.55, 0.16); tone('square', 47, 60, 0.55, 0.08); noise(0.5, 0.14, 240); },
    growl2: function () { tone('sawtooth', 130, 88, 0.22, 0.08); noise(0.2, 0.1, 420); },
    snap:   function () { noise(0.04, 0.2, 2600); tone('square', 240, 120, 0.04, 0.07); },
    crunch: function () { noise(0.09, 0.32, [2600, 500]); tone('square', 190, 70, 0.08, 0.11); noise(0.05, 0.2, 900, 0.05); },
    domain: function () { tone('sine', 55, 41, 3.2, 0.4); tone('sawtooth', 82, 55, 2.6, 0.07, 0.1); tone('sine', 622, 587, 2.4, 0.05, 0.2); tone('sine', 659, 622, 2.4, 0.05, 0.25); noise(2.6, 0.3, [120, 3200]); tone('sine', 98, 0, 1.4, 0.3, 1.2); },
    shatter: function () { noise(0.7, 0.45, [8000, 900]); [2100, 2790, 3320, 1680].forEach(function (f, i) { tone('triangle', f, f * 0.7, 0.4, 0.07, i * 0.05); }); tone('sine', 120, 40, 0.5, 0.35); },
    warn:   function () { tone('square', 880, 0, 0.04, 0.035); tone('square', 880, 0, 0.04, 0.035, 0.09); },
    tail:   function () { noise(0.12, 0.3, [5000, 900]); tone('sine', 130, 42, 0.2, 0.32, 0.05); noise(0.14, 0.28, 420, 0.05); },
    quake:  function () { tone('sine', 78, 26, 0.9, 0.5); noise(0.8, 0.5, [600, 90]); tone('square', 60, 30, 0.35, 0.12); noise(0.5, 0.18, 1400, 0.1); },
    claw:   function () { [0, 0.035, 0.07, 0.105].forEach(function (t, i) { noise(0.2, 0.26, [5200 - i * 600, 900], t); }); tone('sawtooth', 300, 70, 0.25, 0.1); },
    bombcharge: function () { tone('sine', 70, 420, 1.55, 0.2); tone('sawtooth', 52, 310, 1.55, 0.06); noise(1.5, 0.22, [200, 4200]); for (var i = 0; i < 8; i++) tone('square', 300 + i * 90, 0, 0.03, 0.03, i * 0.18); },
    bombfire: function () { noise(0.4, 0.45, [6000, 400]); tone('sawtooth', 900, 90, 0.35, 0.14); },
    bombhit: function () { noise(1.4, 0.7, [1600, 60]); tone('sine', 95, 22, 1.5, 0.6); tone('square', 48, 24, 0.9, 0.14); noise(0.12, 0.4, 5000); tone('sine', 1400, 200, 0.5, 0.06); },
    // ---- blades
    slash:  function () { noise(0.16, 0.34, [6500, 1500], 0, 2); tone('triangle', 2600, 1500, 0.1, 0.05); tone('sine', 170, 70, 0.1, 0.16, 0.03); },
    cleave: function () { noise(0.26, 0.42, [7000, 700], 0, 1.6); tone('triangle', 3100, 1300, 0.2, 0.06); tone('sine', 120, 38, 0.28, 0.36, 0.05); noise(0.16, 0.28, 500, 0.06); },
    parry:  function () { tone('triangle', 2300, 2250, 0.28, 0.09); tone('square', 3450, 3400, 0.09, 0.03); noise(0.05, 0.16, 5200); },
    // ---- Mahoraga's wheel: a heavy wooden thud with a small bell on top
    wheel:  function () { tone('sine', 150, 58, 0.16, 0.42); noise(0.07, 0.28, 520); tone('triangle', 1175, 0, 0.5, 0.07, 0.02); tone('sine', 2350, 0, 0.35, 0.03, 0.02); },
    adapt:  function () { [587, 880, 1175, 1760].forEach(function (f, i) { tone('triangle', f, 0, 0.9, 0.09, i * 0.05); }); tone('sine', 92, 40, 0.6, 0.4); noise(0.5, 0.2, [900, 7000]); },
    // ---- Sukuna
    thunder: function () { noise(0.07, 0.5, 6000); noise(0.55, 0.4, [1800, 120], 0.03); tone('square', 90, 34, 0.35, 0.12); },
    flame:  function () { noise(0.8, 0.28, [300, 1700], 0, 0.8); tone('sawtooth', 90, 190, 0.7, 0.05); },
    arrowfire: function () { noise(0.5, 0.42, [5200, 500]); tone('sawtooth', 520, 120, 0.4, 0.1); },
    shrine: function () { tone('sine', 98, 0, 2.2, 0.36); tone('sine', 147, 0, 1.8, 0.16, 0.03); tone('triangle', 233, 0, 1.6, 0.08, 0.03); noise(1.6, 0.26, [2400, 100]); tone('sine', 98, 0, 1.6, 0.26, 0.6); },
    // ---- menus
    click:  function () { tone('square', 620, 480, 0.035, 0.04); },
    tick:   function () { tone('square', 840, 0, 0.018, 0.025); },
    open:   function () { noise(0.1, 0.1, [700, 2600]); tone('triangle', 330, 494, 0.09, 0.06); },
    shut:   function () { noise(0.09, 0.09, [2400, 700]); tone('triangle', 494, 330, 0.08, 0.05); },
    equip:  function () { tone('triangle', 392, 0, 0.1, 0.09); tone('triangle', 587, 0, 0.16, 0.09, 0.07); noise(0.07, 0.1, 2600); }
  };
  // Fights can ask for the same sound many times in one frame. Once every 35 ms is all anyone can hear.
  var sfxAt = {};
  function sfx(name) {
    if (remoteAction) return;
    var now = performance.now();
    if (now - (sfxAt[name] || -99) < 35) return;
    sfxAt[name] = now;
    sfxLog[name] = (sfxLog[name] | 0) + 1;
    try { SFX[name](); } catch (e) {}
  }
  var sfxLog = {};                                         // how often each one played (the debug helper reads this)

  // ===================================================================
  // Game state + inventory
  // ===================================================================
  var player = {};
  var inv = {}, hotbar = [], sel = 0;
  var enemies = [], particles = [], popups = [], shots = [], flashes = [], npcs = [], boss = null, chestAt = -1;
  var hook = null, guardTimer = 1, guardReady = {}, wasInDungeon = false, dungeonToastAt = -99, pickHintAt = -99;
  var wasInMine = false, mineToastAt = -99;
  var knockCount = 0;
  var projCd = 0, npcTimer = 10, minerReadyAt = 0, shopNpc = null;
  var cheat = { god: false, fly: false, instant: false };
  var remotes = {}, entitySeq = 0, aiAlive = true, eye = null;
  // Monsters and bosses chase whichever player is nearest (in multiplayer the host also tracks remote players).
  function targetList() { var a = [player]; for (var id in remotes) a.push(remotes[id]); return a; }
  function nearestTarget(x, y) {
    var L = targetList(), best = player, bd = Infinity;
    for (var i = 0; i < L.length; i++) {
      var t = L[i];
      if (t.dead > 0) continue;
      var dx = t.x + t.w / 2 - x, dy = t.y + t.h / 2 - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  function othersAlive() { for (var id in remotes) if (!(remotes[id].dead > 0)) return true; return false; }
  function anyAlive() { return player.dead <= 0 || othersAlive(); }
  function playerCount() { return 1 + Object.keys(remotes).length; }
  function spawnAnchor() {
    var L = targetList().filter(function (t) { return !(t.dead > 0); });
    return L.length ? L[Math.floor(Math.random() * L.length)] : player;
  }
  function lerpAngle(a, b, t) { var d = ((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; return a + d * t; }
  function cheatsOn() { return !!(world && world.cheatsEnabled === true && !isClient()); }   // in multiplayer only the host
  function cheatOn(k) { return cheatsOn() && cheat[k] === true; }
  var cam = { x: 0, y: 0, ready: false }, shake = 0;
  var mouse = { x: 0, y: 0, l: false, r: false, inside: false, lClick: false, rClick: false };
  var keys = {}, jumpQueued = false;
  var mine = null, placeCd = 0, attackCd = 0, digTick = 0, spawnTimer = 3, saveTimer = 20;
  var debugNoSpawn = false;
  var paused = true, running = false, gameTime = 0, craftOpen = false, invDirty = true, nearBench = false;
  var toast = { text: '', t: 0 }, hintTime = 10;
  var fpsValue = 60, fpsFrames = 0, fpsTime = 0;
  var torchLevel = TORCH_LIGHT, sunLevel = LMAX, daylight = 1;

  function diff() { return DIFFICULTY[world.difficulty]; }
  function usable(id) { var k = ITEMS[id].kind; return k === 'block' || k === 'potion' || k === 'wall' || k === 'bow' || k === 'summon' || k === 'wand' || k === 'throw' ||
    k === 'pick' || k === 'sword' || k === 'magic' || k === 'fist' || k === 'hook' || k === 'tele' || k === 'rope' || k === 'scroll' || k === 'rod' || k === 'bucket' || k === 'crate'; }
  function isGear(id) { var k = ITEMS[id].kind; return k === 'pick' || k === 'sword' || k === 'armor' || k === 'bow' || k === 'trinket' || k === 'wand' || k === 'magic' || k === 'fist' || k === 'hook' || k === 'accessory' || k === 'scroll' || k === 'rod'; }
  function wallAt(x, y) { return x < 0 || x >= W || y < 0 || y >= H ? 0 : walls[y * W + x]; }
  function builtWall(x, y) { var w = wallAt(x, y); return w === WALL_WOOD || w === WALL_BRICK || w === WALL_HULL; }

  // ---- Equipment: the selected hotbar slot is what you hold; armor has its own slot. Nothing is picked for you.
  var armorEq = null, upgradedWorld = false;
  function heldId() { var id = hotbar[sel]; return id && (inv[id] | 0) > 0 ? id : null; }
  function heldKind() { var id = heldId(); return id ? ITEMS[id].kind : null; }
  function pickaxe() { return heldKind() === 'pick' ? ITEMS[heldId()] : HANDS; }
  function sword() { var k = heldKind(); return k === 'sword' || k === 'pick' ? ITEMS[heldId()] : FISTS; }   // pickaxes double as weak weapons
  function armorId() { return armorEq && (inv[armorEq] | 0) > 0 ? armorEq : null; }
  function armor() { var id = armorId(); return id ? ITEMS[id] : null; }
  function outfitName() { var a = armor(); return (a ? a.outfit : 'none') + (accId() === 'cloud_boots' && wornLook()[4] ? '_cloud' : ''); }
  // Looks only show in worlds made with Features+. Everyone in such a world may use theirs.
  function wornLook() { return has('features') ? look : DEFAULT_LOOK; }
  var look = myLook();
  var accEq = null, bedAt = null;                          // the accessory slot; the bed you respawn at ({x, y} of its left half)
  var FRENZY_TIME = 6, PEN_COOLDOWN = 300, BASE_MANA = 40;
  function accId() { return accEq && (inv[accEq] | 0) > 0 ? accEq : null; }
  function accessory() { var id = accId(); return id ? ITEMS[id] : null; }
  function frenzied() { return player.frenzy > 0; }
  function formDamage(n) { return form.on ? Math.round(n * FORM.dmg) : n; }      // monsters only, never other players
  function myDamage(n) { return frenzied() ? Math.round(n * 1.5) : n; }
  function runSpeed() { var a = armor(), c = accessory(); return RUN_SPEED * (a && a.run || 1) * (c && c.run || 1) * (frenzied() ? 1.5 : 1) * (form.on ? form.ult > 0 ? 0.35 : form.guard ? 0.6 : FORM.speed : 1) * (player && player.wet ? 0.62 : 1); }
  function jumpSpeed() { var a = armor(), c = accessory(); return JUMP_V * (a && a.jump || 1) * Math.sqrt(c && c.high || 1); }   // height grows with the square of speed
  function cleanAcc(id) { return id && isItem(id) && ITEMS[id].kind === 'accessory' ? id : null; }
  function equipAcc(id) {
    accEq = id && cleanAcc(id) && (inv[id] | 0) > 0 ? id : null;
    invDirty = true;
    showToast(accEq ? ITEMS[id].name.toUpperCase() + ' EQUIPPED' : 'ACCESSORY TAKEN OFF', 1.4);
    sfx(accEq ? 'craft' : 'place');
  }
  function cleanArmor(id) { return id && isItem(id) && ITEMS[id].kind === 'armor' ? id : null; }
  function equipArmor(id) {
    armorEq = id && cleanArmor(id) && (inv[id] | 0) > 0 ? id : null;
    invDirty = true;
    if (armorEq) award('suit');
    showToast(armorEq ? ITEMS[id].name.toUpperCase() + ' EQUIPPED' : 'ARMOR TAKEN OFF', 1.4);
    sfx(armorEq ? 'craft' : 'place');
  }
  // For inventories saved before gear was manual: put the best pickaxe and sword in the hotbar
  // (changes hb) and return the best armor, so nobody loads in empty-handed.
  function autoGear(iv, hb) {
    function best(kind, score) {
      var b = null;
      for (var id in iv) if (ITEMS[id].kind === kind && iv[id] > 0 && (!b || score(ITEMS[id]) > score(ITEMS[b]))) b = id;
      return b;
    }
    [best('pick', function (i) { return i.tier * 10 + i.speed; }), best('sword', function (i) { return i.damage; })].forEach(function (id) {
      if (!id || hb.indexOf(id) >= 0) return;
      var s = -1, k;
      for (k = 0; k < 9 && s < 0; k++) if (!hb[k] || !(iv[hb[k]] > 0)) s = k;
      for (k = 8; k >= 0 && s < 0; k--) if (hb[k] !== 'torch' && (ITEMS[hb[k]].kind === 'block' || ITEMS[hb[k]].kind === 'wall')) s = k;
      if (s >= 0) hb[s] = id;
    });
    return best('armor', function (i) { return i.defense; });
  }
  // Room to stand at your bed, or null if the bed is gone or walled in.
  function bedSpot() {
    if (!bedAt || tileAt(bedAt.x, bedAt.y) !== BED_L) return null;
    var y = (bedAt.y + 1) * TS - 30.01, xs = [10, 2, 18, -14, 34];
    for (var i = 0; i < xs.length; i++) if (rectFree(bedAt.x * TS + xs[i], y, 12, 30)) return { x: bedAt.x * TS + xs[i], y: y, bed: true };
    return null;
  }
  function useBed(x, y) {
    var old = bedAt;
    if (old && old.x === x && old.y === y) { showToast('THIS IS ALREADY YOUR SPAWN POINT', 1.6); return; }
    bedAt = { x: x, y: y };
    if (!bedSpot()) { bedAt = old; showToast('NOT ENOUGH ROOM TO STAND HERE', 1.6); sfx('deny'); return; }
    showToast('SPAWN POINT SET TO THIS BED', 2.2);
    award('bed');
    sfx('chime');
    if (isClient()) sendGear(); else saveGame();
  }
  // Your bed if it still stands, otherwise somewhere free at the world spawn, even if someone built on top of it.
  function spawnPoint() {
    var b = bedSpot();
    if (b) return b;
    var x = spawn.x * TS + 2, y = spawn.y * TS - 30.01;
    for (var up = 0; up < H && tiles && !rectFree(x, y, 12, 30) && y > 0; up++) y -= TS;
    return { x: x, y: y };
  }

  function resetPlayer() {
    var sp = spawnPoint();
    hook = null;
    resetForm();
    player = {
      x: sp.x, y: sp.y, w: 12, h: 30,
      vx: 0, vy: 0, onGround: false, onPlatform: false, face: 1,
      hp: 100, maxHp: 100, invuln: 0, regenWait: 0, stun: 0, dead: 0, potionCd: 0,
      coyote: 0, jumpBuf: 0, jumpCut: true, drawOff: 0, anim: 0,
      swing: 0, swingKind: null, dropTimer: 0, mana: BASE_MANA, maxMana: BASE_MANA, manaWait: 0,
      airJumps: 0, frenzy: 0, penCd: 0, inWeb: false, wet: false, air: airMax(), dash: 0, dashDir: 1, dashCd: 0, bound: 0
    };
  }

  function give(id, n, quiet) {
    if (!id || n <= 0 || !ITEMS[id]) return;
    if (netGiveTo && isHost()) { sendTo(netGiveTo, { t: 'give', items: [[id, n, 0]] }); return; }   // loot for a guest
    inv[id] = (inv[id] | 0) + n;
    if (id === 'wood') award('timber'); else if (id === 'iron') award('ironclad');
    if (usable(id) && hotbar.indexOf(id) < 0) {
      var empty = hotbar.indexOf(null);
      if (empty >= 0) hotbar[empty] = id;
      else if (isGear(id)) showToast('HOTBAR FULL: PRESS ' + keyText('craft').toUpperCase() + ' TO PUT YOUR ' + ITEMS[id].name.toUpperCase() + ' IN A SLOT', 3);
    } else if (ITEMS[id].kind === 'armor' && !armorId()) showToast('PRESS ' + keyText('craft').toUpperCase() + ' TO EQUIP YOUR ' + ITEMS[id].name.toUpperCase(), 3);
    else if (ITEMS[id].kind === 'accessory' && !accId()) showToast('PRESS ' + keyText('craft').toUpperCase() + ' TO EQUIP YOUR ' + ITEMS[id].name.toUpperCase(), 3);
    invDirty = true;
    if (quiet) return;
    var last = popups[popups.length - 1];
    if (last && last.id === id && last.t > 0.6) { last.n += n; last.t = 1.4; return; }
    popups.push({ id: id, n: n, t: 1.4 });
    if (popups.length > 6) popups.shift();
  }
  function take(id, n) {
    if (netGiveTo && isHost()) return;                    // guests manage their own inventory
    inv[id] = (inv[id] | 0) - n;
    if (inv[id] <= 0) delete inv[id];
    invDirty = true;
  }

  function showToast(text, seconds) { toast.text = text; toast.t = seconds || 2.5; }

  // ===================================================================
  // Physics
  // ===================================================================
  function rectFree(x, y, w, h) {
    var x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.001) / TS);
    var y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.001) / TS);
    for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) if (solidAt(tx, ty)) return false;
    return true;
  }

  // assist = step up ledges and slide around corners (the player).
  function moveEntity(e, dt, assist) {
    var wasWet = e.wet;
    e.wet = tileAt(Math.floor((e.x + e.w / 2) / TS), Math.floor((e.y + e.h * 0.55) / TS)) === WATER;
    if (e.wet !== !!wasWet && Math.abs(e.vy) > 90) { splash(e.x + e.w / 2, e.y + e.h * 0.5, 8); if (Math.abs(e.x - player.x) < 24 * TS) sfx('splash'); }
    e.vy = Math.min(e.vy + gravOf(e) * dt, e.wet ? Math.max(100, e.vy - 1600 * dt) : MAX_FALL);
    if (e.wet && e.type === 'slime') e.vy = approach(e.vy, -70, 1100 * dt);      // slimes float

    // ---- Horizontal
    var nx = e.x + e.vx * dt;
    if (!rectFree(nx, e.y, e.w, e.h)) {
      var lifted = false;
      if (assist && e.vx !== 0 && e.vy >= -60) {
        // On the ground: walk up 1-block steps. In the air: hop over edges up to 6px.
        var maxLift = e.onGround ? TS : 6;
        for (var lift = 1; lift <= maxLift; lift++) {
          if (rectFree(nx, e.y - lift, e.w, e.h)) { e.y -= lift; e.drawOff += lift; lifted = true; break; }
        }
      }
      if (!lifted) {
        if (e.vx > 0) nx = Math.floor((nx + e.w) / TS) * TS - e.w - 0.01;
        else nx = (Math.floor(nx / TS) + 1) * TS + 0.01;
        if (!rectFree(nx, e.y, e.w, e.h)) nx = e.x;
        e.vx = 0;
      }
    }
    e.x = nx;

    // ---- Vertical
    var oldBottom = e.y + e.h;
    var ny = e.y + e.vy * dt;
    e.onGround = false; e.onPlatform = false;
    if (!rectFree(e.x, ny, e.w, e.h)) {
      var slid = false;
      if (assist && e.vy < 0) {
        // Clipped a ceiling corner while jumping: slide past it instead of stopping dead.
        for (var s = 1; s <= 5 && !slid; s++) {
          if (rectFree(e.x + s, ny, e.w, e.h) && rectFree(e.x + s, e.y, e.w, e.h)) { e.x += s; slid = true; }
          else if (rectFree(e.x - s, ny, e.w, e.h) && rectFree(e.x - s, e.y, e.w, e.h)) { e.x -= s; slid = true; }
        }
      }
      if (!slid) {
        if (e.vy > 0) { ny = Math.floor((ny + e.h) / TS) * TS - e.h - 0.01; e.onGround = true; }
        else ny = (Math.floor(ny / TS) + 1) * TS + 0.01;
        if (!rectFree(e.x, ny, e.w, e.h)) ny = e.y;
        e.vy = 0;
      }
    }
    // One-way platforms (and workbench tops): only catch you while falling onto them.
    if (!e.onGround && e.vy >= 0 && !(e.dropTimer > 0)) {
      var newBottom = ny + e.h, row = Math.floor((newBottom - 0.001) / TS), top = row * TS;
      if (oldBottom <= top + 0.6 && newBottom >= top) {
        var x0 = Math.floor(e.x / TS), x1 = Math.floor((e.x + e.w - 0.001) / TS);
        for (var tx = x0; tx <= x1; tx++) {
          if (TOP[tileAt(tx, row)]) { ny = top - e.h - 0.01; e.vy = 0; e.onGround = true; e.onPlatform = true; break; }
        }
      }
    }
    e.y = ny;
  }

  // ===================================================================
  // Player
  // ===================================================================
  function updatePlayer(dt) {
    var p = player;
    var left = held('left'), right = held('right');
    var down = held('down');
    var jumpHeld = held('jump');
    var dir = (right ? 1 : 0) - (left ? 1 : 0);

    var inDun = wallAt(Math.floor((p.x + p.w / 2) / TS), Math.floor((p.y + p.h / 2) / TS)) === WALL_DUNGEON;
    var mineNow = inMine(p);
    if (mineNow && !wasInMine && gameTime - mineToastAt > 60) { mineToastAt = gameTime; showToast('YOU ENTERED A MINESHAFT', 3); sfx('knock'); }
    wasInMine = mineNow;
    if (inDun && !wasInDungeon && gameTime - dungeonToastAt > 60) { dungeonToastAt = gameTime; showToast('YOU ENTERED THE DUNGEON', 3); sfx('bones'); }
    wasInDungeon = inDun;

    if (p.bound > 0) {                          // caught by a Hanging Rope: can't act, then off to the spawn point
      p.bound -= dt; p.vx = 0; hook = null; mine = null; jumpQueued = false; p.swingKind = null;
      ropeSparkle(p);
      landing(p, dt);
      tickPlayer(p, dt);
      if (p.bound <= 0) { p.bound = 0; goToSpawn('THE ROPE SENT YOU BACK TO YOUR SPAWN POINT'); }
      return;
    }

    if (cheatOn('fly')) {                       // noclip: fly freely through tiles
      hook = null;
      var fs = held('dash') ? 560 : 280;
      p.vx = dir * fs; p.vy = ((down ? 1 : 0) - (jumpHeld ? 1 : 0)) * fs;
      p.x = clamp(p.x + p.vx * dt, 0, W * TS - p.w);
      p.y = clamp(p.y + p.vy * dt, -10 * TS, H * TS - p.h - 1);
      p.onGround = false; p.onPlatform = false; p.coyote = 0; jumpQueued = false; p.drawOff = 0;
      if (dir && !p.swingKind) p.face = dir;
      tickPlayer(p, dt);
      useTools(dt);
      return;
    }

    if (updateHook(p, dt)) {                    // being reeled in by the grappling hook
      p.stun -= dt;
      if (dir && !p.swingKind) p.face = dir;
      tickPlayer(p, dt);
      useTools(dt);
      return;
    }

    tryDash(p, dir);
    if (p.stun > 0) {
      p.stun -= dt;
    } else if (p.dash > 0) {
      p.dash -= dt;
      p.vx = p.dashDir * Math.max(540, runSpeed() * 1.4); p.vy = Math.min(p.vy, 0) * 0.5 - gravOf(p) * dt;       // straight ahead, without falling
      if (p.dash <= 0) p.vx = p.dashDir * runSpeed();
      dust(p.x + p.w / 2, p.y + 6 + Math.random() * 22, Math.random() < 0.5 ? '#c8d0ff' : '#5a6490', 1);
    } else if (dir) {
      var accel = p.onGround ? 1500 : 950;
      if (dir * p.vx < 0) accel *= 1.7;
      p.vx = clamp(p.vx + dir * accel * dt, -runSpeed(), runSpeed());
    } else {
      p.vx = approach(p.vx, 0, (p.onGround ? 1800 : 350) * dt);
    }

    // Drop through platforms
    p.dropTimer -= dt;
    if (down && p.onPlatform && p.stun <= 0) { p.dropTimer = 0.22; p.onGround = false; p.coyote = 0; }

    // Coyote time + jump buffer
    p.coyote = p.onGround ? COYOTE : p.coyote - dt;
    p.inWeb = touchingWeb(p);
    if (p.onGround || p.inWeb) p.airJumps = 0;
    if (p.inWeb) p.coyote = COYOTE;                        // you can always struggle back out of a web
    if (jumpQueued) { p.jumpBuf = JUMP_BUFFER; jumpQueued = false; } else p.jumpBuf -= dt;
    var ac = accessory();
    if (p.jumpBuf > 0 && p.coyote <= 0 && p.stun <= 0 && ac && p.airJumps < (ac.airJumps | 0)) {       // Cloud Boots: jump again in mid-air
      p.airJumps++; p.vy = -jumpSpeed(); p.jumpBuf = 0; p.jumpCut = false; sfx('jump');
      dust(p.x + p.w / 2, p.y + p.h, '#eaf2ff', 10);
    }
    if (p.jumpBuf > 0 && p.coyote > 0 && p.stun <= 0 && !(down && p.onPlatform)) {
      p.vy = -jumpSpeed(); p.coyote = 0; p.jumpBuf = 0; p.jumpCut = false; sfx('jump');
    }
    if (!jumpHeld && !p.jumpCut && p.vy < -180) { p.vy *= 0.5; p.jumpCut = true; }
    if (p.inWeb) { p.vx = clamp(p.vx, -45, 45); p.vy = clamp(p.vy, -170, 40); }
    if (p.wet && p.stun <= 0) {                            // swimming: hold jump to rise, down to dive
      var headOut = !waterAt(p.x + 6, p.y + 2);
      p.airJumps = 0;
      if (jumpHeld && headOut && (p.jumpBuf > 0 || (dir && !rectFree(p.x + dir * 4, p.y, p.w, p.h)))) { p.vy = -(world.moon ? 260 : 400); p.jumpBuf = 0; p.jumpCut = true; sfx('jump'); }      // out over the bank
      else if (jumpHeld) p.vy = approach(p.vy, headOut ? 0 : -165, 1500 * dt);
      else if (down) p.vy = approach(p.vy, 180, 1200 * dt);
    }

    if (flying(p) && p.stun <= 0) flyTick(p, jumpHeld, down, dt);
    var fall = p.vy;
    landing(p, dt);
    if (p.onGround && fall > 360 && onCloud(p)) {          // clouds cushion a long drop with one soft bounce
      p.vy = -fall * 0.3; p.onGround = false; p.jumpCut = true;
      dust(p.x + p.w / 2, p.y + p.h, '#eaf2ff', 12); sfx('squish');
    }
    p.drawOff = Math.max(0, p.drawOff - 220 * dt);
    if (dir && !p.swingKind) p.face = dir;
    p.anim += Math.abs(p.vx) * dt;

    tickPlayer(p, dt);
    if (p.y > H * TS) {
      if (cheatOn('god')) { p.y = H * TS - 6 * TS; p.vy = 0; } else die();
    }

    useTools(dt);
  }

  // ===================================================================
  // Ten-Tails Jinchuriki Mode: one of the two rewards for beating the duo (see winDuo). Press a key to change and back.
  // You fly, move and hit harder, and carry six orbs: ranged attacks throw one, blocking spends one per hit, and they
  // grow back. The sprite comes from drawPlayerTransformed in tenart.js.
  // ===================================================================
  var FORM = { speed: 1.35, dmg: 1.35, orbs: 6, regrow: 1.1, ultCharge: 0.7, ultCd: 12 };
  var form = { on: false, cd: 0, orbs: 6, grow: 0, guard: false, cast: 0, ult: 0, ultCd: 0 };
  function resetForm() { form.on = form.guard = false; form.cd = form.grow = form.cast = form.ult = form.ultCd = 0; form.orbs = FORM.orbs; }
  function toggleForm() {
    var p = player;
    if (!pets.vessel) { showToast('BEAT JUUBIDARA & JUUBITO TO EARN THIS FORM', 2); sfx('deny'); return false; }
    if (p.dead > 0 || p.bound > 0 || scene || trialOver || form.cd > 0 || form.ult > 0) return false;
    form.on = !form.on; form.cd = 0.6; form.guard = false;
    for (var i = 0; i < 4; i++) dust(p.x + 6, p.y + 6 + i * 7, i % 2 ? '#f4f4fa' : '#b04aff', 8);
    flashes.push({ x: p.x + 6, y: p.y + 15, t: 0.35, color: form.on ? '#d8b8ff' : '#8a8a99' });
    sfx(form.on ? 'roar' : 'warp');
    if (form.on) { shake = Math.max(shake, 6); showToast('HOLD ' + keyText('jump').toUpperCase() + ' TO RISE, ' + keyText('down').toUpperCase() + ' TO SINK, ' + keyText('guard').toUpperCase() + ' TO BLOCK, ' + keyText('ult').toUpperCase() + ' FOR THE ULTIMATE', 4); }
    return true;
  }
  function flying(p) { return form.on && p === player && !p.onGround && !p.wet && !p.inWeb && !(p.dash > 0) && !(p.bound > 0) && !hook; }
  function flyTick(p, up, down, dt) {
    p.vy = approach(p.vy, up ? -250 : down ? 280 : Math.sin(gameTime * 3) * 9, 1300 * dt);
    var top = (world.trial ? 3 : -8) * TS;
    if (p.y < top) { p.y = top; p.vy = Math.max(0, p.vy); }
  }
  function formTick(p, dt) {
    form.cd -= dt; form.cast -= dt; form.ultCd = Math.max(0, form.ultCd - dt);
    if (p.dead > 0) { form.on = false; form.guard = false; form.ult = 0; return; }
    if (form.ult > 0) { ultTick(p, dt); return; }
    if (form.orbs < FORM.orbs && (form.grow += dt * (petOn() === 'tails' ? 1.35 : 1)) >= FORM.regrow) { form.grow = 0; form.orbs++; }
    form.guard = form.on && held('guard') && p.stun <= 0 && !(p.bound > 0);
    if (form.on && Math.random() < 0.25) dust(p.x + Math.random() * 12, p.y + Math.random() * 30, Math.random() < 0.5 ? '#f4f4fa' : '#b04aff', 1);
  }
  // ---- The ultimate: all six orbs become one big blast. It passes blocks by, so nothing you built breaks.
  var ULT_R = 4.5 * 16, ULT_HITS = 10;
  function startUlt() {
    var p = player;
    if (!form.on) { showToast(pets.vessel ? 'TRANSFORM FIRST: ' + keyText('form').toUpperCase() : 'BEAT JUUBIDARA & JUUBITO TO EARN THIS', 1.6); sfx('deny'); return false; }
    if (p.dead > 0 || p.bound > 0 || p.stun > 0 || scene || trialOver || form.ult > 0) return false;
    if (form.ultCd > 0 || form.orbs < FORM.orbs) { showToast(form.ultCd > 0 ? 'ULTIMATE READY IN ' + Math.ceil(form.ultCd) + 'S' : 'THE ULTIMATE NEEDS ALL ' + FORM.orbs + ' ORBS', 1.2); sfx('deny'); return false; }
    form.ult = FORM.ultCharge; form.guard = false;
    sfx('bombcharge');
    return true;
  }
  function ultTick(p, dt) {
    if (p.stun > 0 || p.bound > 0) { form.ult = 0; return; }          // interrupted: you keep the orbs
    form.ult -= dt; form.guard = false; form.cast = 0.3;
    var sx = p.x + p.w / 2, sy = p.y - 16, a = Math.random() * Math.PI * 2;
    if (particles.length < 260) particles.push({ x: sx + Math.cos(a) * 30, y: sy + Math.sin(a) * 30, vx: -Math.cos(a) * 110, vy: -Math.sin(a) * 110, g: 0, life: 0.25, color: Math.random() < 0.5 ? '#f4f4fa' : '#b04aff', s: 2 });
    if (form.ult > 0) return;
    var m = mouseWorld(), v = aimFrom(sx, sy, m.x, m.y, 320), s = { type: 'tult', x: sx, y: sy, vx: v.vx, vy: v.vy, life: 2, r: 9, spin: 0 };
    form.ult = 0; form.orbs = 0; form.grow = 0; form.ultCd = FORM.ultCd;
    shots.push(s); netShot(s);
    shake = Math.max(shake, 5); sfx('bombfire');
  }
  function updateUlt(a, dt) {                              // the ball in flight; true when it is gone
    var n = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy) * dt / 5)), k;
    a.life -= dt; a.spin += dt * 8;
    dust(a.x, a.y, Math.random() < 0.5 ? '#b04aff' : '#d8b8ff', 1);
    for (k = 0; k < n; k++) {
      var nx = a.x + a.vx * dt / n, ny = a.y + a.vy * dt / n, wall = solidAt(Math.floor(nx / TS), Math.floor(ny / TS));
      if (!wall) { a.x = nx; a.y = ny; }
      var rp = !a.visual && !wall && world.friendlyFire && online() ? remoteHit(a) : null;
      if (wall || rp || a.life <= 0 || a.y > H * TS || shotTarget(a)) {
        if (!a.visual) { var b = { type: 'tblast', x: a.x, y: a.y, vx: 0, vy: 0, life: 0.75, n: 0 }; shots.push(b); netShot(b); blastFx(b); }
        return true;
      }
    }
    return false;
  }
  function blastFx(b) {
    flashes.push({ x: b.x, y: b.y, t: 0.35, color: '#f0d0ff' });
    dust(b.x, b.y, '#b04aff', 16); dust(b.x, b.y, '#f4f4fa', 10);
    shake = Math.max(shake, 12); sfx('bombhit');
  }
  function updateBlast(a, dt) {                            // many small hits, like the Rasengan, so a host accepts a guest's in full
    a.life -= dt;
    if (a.visual) return a.life <= 0;
    var due = Math.min(ULT_HITS, Math.floor((0.75 - a.life) / 0.07) + 1);
    while (a.n < due) {
      a.n++;
      var list = enemies.slice(), last = a.n === ULT_HITS;
      if (boss && boss.tele <= 0) list.push(boss);
      if (eye && !eye.leaving) list.push(eye);
      list.forEach(function (e) {
        var nx = clamp(a.x, e.x, e.x + e.w) - a.x, ny = clamp(a.y, e.y, e.y + e.h) - a.y;
        if (nx * nx + ny * ny <= ULT_R * ULT_R) damageEnemy(e, 26 + rint(0, 4), e.x + e.w / 2 < a.x ? -1 : 1, false, last ? 3 : 0.1);
      });
      if (a.n === 1 && world.friendlyFire && online()) for (var id in remotes) {
        var r = remotes[id];
        if (!r.dead && Math.hypot(r.dx + 6 - a.x, r.dy + 15 - a.y) < ULT_R) pvpHit(r, 45, r.dx + 6 < a.x ? -1 : 1);
      }
    }
    return a.life <= 0;
  }
  function drawUlt(a, x, y) {
    if (a.type === 'tult') { drawBigOrb(x, y, 10, 1); return; }
    var t = 1 - clamp(a.life / 0.75, 0, 1), R = ULT_R * (1 - Math.pow(1 - Math.min(1, t * 2.2), 3)), fade = t < 0.55 ? 1 : (1 - t) / 0.45, k;
    g.globalAlpha = 0.85 * fade; g.fillStyle = '#0c0a14'; g.beginPath(); g.arc(x, y, R * (t < 0.55 ? 0.9 : 0.9 * fade), 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.35 * fade; g.fillStyle = '#b04aff'; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
    g.globalAlpha = fade; g.lineWidth = 2;
    for (k = 0; k < 5; k++) { var an = t * 9 * (k % 2 ? 1 : -1) + k * 1.26; g.strokeStyle = k % 2 ? '#f4f4fa' : '#d8b8ff'; g.beginPath(); g.arc(x, y, R * (0.5 + k * 0.12), an, an + 1.5); g.stroke(); }
    g.globalAlpha = 1; g.lineWidth = 1;
  }
  function drawBigOrb(x, y, r, alpha) {
    g.globalAlpha = 0.3 * alpha; g.fillStyle = '#b04aff'; g.beginPath(); g.arc(x, y, r * 1.5 + Math.sin(gameTime * 20), 0, Math.PI * 2); g.fill();
    g.globalAlpha = alpha; g.fillStyle = '#d8b8ff'; g.beginPath(); g.arc(x, y, r + 1, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0c0a14'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a89ad0'; g.fillRect(Math.round(x - r * 0.45), Math.round(y - r * 0.55), Math.max(1, Math.round(r / 4)), 1);
    g.globalAlpha = 1;
  }
  function formBlocks(p) {                                 // true when an orb took the hit
    if (!form.guard || form.orbs < 1) return false;
    form.orbs--; form.grow = 0; p.invuln = 0.35;
    dust(p.x + 6, p.y + 15, '#b04aff', 10); sfx('knock');
    popups.push({ text: 'BLOCKED', color: '#d8b8ff', wx: p.x + 6, wy: p.y - 4, t: 0.7 });
    return true;
  }
  function launchOrb(wx, wy) {                             // rides along with every ranged attack
    if (!form.on || form.guard || form.ult > 0 || form.orbs < 1) return;
    var p = player, sx = p.x + 6, sy = p.y + 4, v = aimFrom(sx, sy, wx, wy, 430), s = { type: 'tso', x: sx, y: sy, vx: v.vx, vy: v.vy, life: 1.4, pierce: 1, hitList: [], spin: 0 };
    form.orbs--; form.cast = 0.3;
    shots.push(s); netShot(s);
  }
  function seek(a, range, turn, dt) {                      // bends a shot towards the nearest enemy it has not hit yet
    var e = nearestFoe(a.x, a.y, range * TS, a.x, a.y, range * TS);
    if (!e || a.hitList && a.hitList.indexOf(e) >= 0) return;
    var sp = Math.hypot(a.vx, a.vy), an = Math.atan2(a.vy, a.vx), w = Math.atan2(e.y + e.h / 2 - a.y, e.x + e.w / 2 - a.x) - an;
    while (w > Math.PI) w -= Math.PI * 2; while (w < -Math.PI) w += Math.PI * 2;
    an += clamp(w, -turn * dt, turn * dt); a.vx = Math.cos(an) * sp; a.vy = Math.sin(an) * sp;
  }
  function formFrame(p) {
    return form.guard ? 5 : form.cast > 0 || AIMED[p.swingKind] ? 7 : p.swingKind ? 6 : !p.onGround && p.vy < -90 ? 3 : !p.onGround && p.vy > 130 ? 4 : Math.abs(p.vx) > 60 ? 2 : Math.floor(gameTime * 2) % 2;
  }
  var hookArt = {};
  function hookFrames(name) {                              // the eight frames of a hook in tenart.js, or none
    if (hookArt[name]) return hookArt[name];
    hookArt[name] = [];
    var P = HTMLCanvasElement.prototype, get = P.getContext, L = [], i, c;
    P.getContext = function (type, o) { return get.call(this, type, type === '2d' ? Object.assign({ willReadFrequently: true }, o) : o); };
    try { for (i = 0; i < 8 && window[name]; i++) { c = window[name](i); if (!c || !(c.width > 0 && c.height > 0)) break; L.push(c); } } catch (err) { L = []; } finally { P.getContext = get; }
    if (L.length === 8) hookArt[name] = L.map(function (c) { var k = makeCanvas(c.width, c.height); k.getContext('2d').drawImage(c, 0, 0); return k; });
    return hookArt[name];
  }
  // F: { f: frame, n: orbs left, g: blocking }. body() draws the normal character, used while there is no sprite.
  function drawForm(x, y, p, F, ox, oy, body) {
    var cx = Math.round(x + p.w / 2 - ox), fy = Math.round(y + p.h + (p.drawOff || 0) - oy) + 1, tex = hookFrames('drawPlayerTransformed')[F.f], mid = fy - (tex ? 34 : 17), i, a, t, h = tex ? 70 : 42, alpha = g.globalAlpha;
    for (i = 0; i < 4; i++) {                              // chakra: a flickering glow, with wisps rising through it
      g.globalAlpha = 0.08 + 0.025 * Math.sin(gameTime * 9 + i * 2); g.fillStyle = i % 2 ? '#f4f4fa' : '#b04aff';
      g.beginPath(); g.ellipse(cx, mid - 2, h * (0.42 - i * 0.06), h * (0.66 - i * 0.08), 0, 0, Math.PI * 2); g.fill();
    }
    for (i = 0; i < 9; i++) {
      t = (gameTime * 1.3 + i / 9) % 1; a = Math.sin(i * 2.4 + gameTime * 2) * h * 0.3 * (1 - t * 0.5);
      g.globalAlpha = (1 - t) * 0.75; g.fillStyle = i % 3 ? '#d8b8ff' : '#ffffff'; g.fillRect(cx + Math.round(a), fy - Math.round(t * h * 1.15), 1 + (i & 1), t < 0.5 ? 4 : 2);
    }
    if (!F.g) for (i = 0; i < F.n; i++) { a = gameTime * (F.u ? 6 : 0.9) + i * Math.PI / 3; t = 1 - (F.u || 0); drawOrb(cx + Math.cos(a) * h * 0.48 * t, (mid - 4) * t + (fy - p.h - 17) * (1 - t) + Math.sin(a) * h * 0.42 * t, 3, 1); }      // always behind you; for the ultimate they spiral in overhead
    if (F.u) drawBigOrb(cx, fy - p.h - 17, 2 + 8 * F.u, 1);
    g.globalAlpha = alpha;
    if (tex) { g.save(); g.translate(cx, fy); if (p.face < 0) g.scale(-1, 1); g.drawImage(tex, -42, -84); g.restore(); }
    else { g.filter = 'saturate(0.35) brightness(1.35)'; body(); g.filter = 'none'; }
    g.globalAlpha = 1;
    if (F.g && F.n > 0) {                                  // the orbs close ranks into a shell
      var R = h * 0.62;
      g.globalAlpha = 0.2; g.fillStyle = '#1a1028'; g.beginPath(); g.arc(cx, mid, R, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.7; g.strokeStyle = '#d8b8ff'; g.lineWidth = 1; g.beginPath(); g.arc(cx, mid, R, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      for (i = 0; i < F.n; i++) { a = gameTime * 5 + i * Math.PI * 2 / F.n; drawOrb(cx + Math.cos(a) * R, mid + Math.sin(a) * R, 4, 1); }
    }
  }

  // The Shinobi Way: Left Shift dashes the way you are moving (or facing) for 5 mana.
  var DASH_MANA = 5, dashQueued = false;
  function landing(p, dt) {                                 // the player's own step, with a thud after a real drop
    var v = p.vy, air = !p.onGround;
    moveEntity(p, dt, true);
    if (air && p.onGround && v > 330) { sfx('land'); dust(p.x + p.w / 2, p.y + p.h, '#b8a888', 3); }
  }
  function tryDash(p, dir) {
    if (!dashQueued) return;
    dashQueued = false;
    if (!has('shinobi') || p.stun > 0 || p.dash > 0 || p.dashCd > 0 || p.inWeb) return;
    if (p.mana < DASH_MANA) { showToast('NOT ENOUGH MANA TO DASH', 1); sfx('deny'); return; }
    p.mana -= DASH_MANA; p.manaWait = Math.max(p.manaWait, 0.6);
    p.dash = 0.17; p.dashCd = 0.5; p.dashDir = dir || p.face; p.jumpCut = true;
    dust(p.x + p.w / 2, p.y + p.h - 4, '#c8d0ff', 10);
    sfx('dash');
  }

  function touchingWeb(p) {
    for (var ty = Math.floor(p.y / TS); ty <= Math.floor((p.y + p.h - 1) / TS); ty++) for (var tx = Math.floor(p.x / TS); tx <= Math.floor((p.x + p.w - 1) / TS); tx++) if (tileAt(tx, ty) === WEB) return true;
    return false;
  }
  function onCloud(p) {
    var ty = Math.floor((p.y + p.h + 2) / TS);
    return tileAt(Math.floor(p.x / TS), ty) === CLOUD || tileAt(Math.floor((p.x + p.w - 1) / TS), ty) === CLOUD;
  }

  // ---- Grappling hook: flies to the first solid block, then reels you in. Jump lets go.
  function fireHook(wx, wy) {
    var p = player, G = ITEMS.grapple;
    if (p.dead > 0 || p.bound > 0 || cheatOn('fly')) return;
    if ((inv.grapple | 0) <= 0) { showToast('NO GRAPPLING HOOK: CRAFT ONE FROM 6 IRON + 2 WOOD', 2); sfx('deny'); return; }
    if (hook && hook.state === 'out') return;
    var sx = p.x + p.w / 2, sy = p.y + 12, v = aimFrom(sx, sy, wx, wy, G.speed);
    hook = { x: sx, y: sy, vx: v.vx, vy: v.vy, state: 'out', tx: 0, ty: 0 };
    sfx('hook');
  }
  // Returns true while the hook is moving the player (normal running and jumping are skipped).
  function updateHook(p, dt) {
    if (!hook) return false;
    var G = ITEMS.grapple, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    if ((inv.grapple | 0) <= 0) { hook = null; return false; }
    if (hook.state === 'out') {
      var n = Math.ceil(G.speed * dt / 4), dx = hook.vx * dt / n, dy = hook.vy * dt / n;
      for (var k = 0; k < n; k++) {
        var nx = hook.x + dx, ny = hook.y + dy, tx = Math.floor(nx / TS), ty = Math.floor(ny / TS);
        if (solidAt(tx, ty)) {
          hook.state = 'in'; hook.tx = tx; hook.ty = ty; jumpQueued = false;
          dust(hook.x, hook.y, PROPS[tileAt(tx, ty)].color || '#a3abb8', 5); sfx('latch');
          break;
        }
        hook.x = nx; hook.y = ny;
      }
      if (hook.state === 'out') {
        if (Math.hypot(hook.x - cx, hook.y - cy) > G.range) hook = null;
        return false;
      }
    }
    if (!solidAt(hook.tx, hook.ty)) { hook = null; return false; }            // the block was mined away
    if (jumpQueued) {                                                        // let go with a hop
      jumpQueued = false; hook = null;
      p.vy = -jumpSpeed() * 0.85; p.jumpCut = true; p.coyote = 0; p.jumpBuf = 0; sfx('jump');
      return false;
    }
    var hx = hook.x - cx, hy = hook.y - cy, d = Math.hypot(hx, hy) || 1;
    if (Math.abs(hx) <= p.w / 2 + 4 && Math.abs(hy) <= p.h / 2 + 4) { p.vx = 0; p.vy = 0; p.onGround = false; return true; }   // hang there
    p.vx = hx / d * G.pull; p.vy = hy / d * G.pull - gravOf(p) * dt;
    p.dropTimer = 0.05;                                                      // pass up and down through platforms
    landing(p, dt);
    p.drawOff = Math.max(0, p.drawOff - 220 * dt);
    return true;
  }

  // ---- Teleport Potion: back to your bed, or the world spawn.
  function drinkTeleport() {
    var p = player;
    if (p.dead > 0 || p.bound > 0) return;
    if ((inv.tele_potion | 0) <= 0) { showToast('NO TELEPORT POTIONS', 1.4); sfx('deny'); return; }
    take('tele_potion', 1);
    goToSpawn('');
  }
  function goToSpawn(why) {
    var p = player;
    teleportPuff(p.x + p.w / 2, p.y + p.h / 2);
    netFx({ t: 'fx', x: Math.round(p.x + p.w / 2), y: Math.round(p.y + p.h / 2) });
    var sp = spawnPoint();
    p.x = sp.x; p.y = sp.y; p.vx = p.vy = 0; p.stun = 0; p.drawOff = 0; p.invuln = Math.max(p.invuln, 1);
    hook = null; mine = null; cam.ready = false;
    closeChest(); closeShop();
    teleportPuff(p.x + p.w / 2, p.y + p.h / 2);
    netFx({ t: 'fx', x: Math.round(p.x + p.w / 2), y: Math.round(p.y + p.h / 2) });
    showToast(why || (sp.bed ? 'BACK AT YOUR BED' : 'BACK AT SPAWN'), why ? 2.5 : 1.5);
  }
  function teleportPuff(x, y) {
    for (var i = 0; i < 36 && particles.length < 300; i++) {
      var a = i / 36 * Math.PI * 2, s = 60 + Math.random() * 90;
      particles.push({ x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, g: -60, life: 0.5 + Math.random() * 0.5,
                       color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#b58cff' : '#7a3ff0', s: i % 2 ? 2 : 1 });
    }
    flashes.push({ x: x, y: y, t: 0.25, color: '#b58cff' });
    sfx('tele');
  }

  function tickPlayer(p, dt) {
    p.invuln -= dt; p.regenWait -= dt; p.potionCd -= dt; p.manaWait -= dt; p.penCd -= dt; p.dashCd -= dt;
    var c = accessory();
    p.maxHp = 100 + (c && c.hp || 0); p.hp = Math.min(p.hp, p.maxHp);
    p.maxMana = BASE_MANA + (c && c.mana || 0); p.mana = Math.min(p.mana, p.maxMana);
    if (p.frenzy > 0) {
      p.frenzy -= dt;
      if (Math.random() < 0.35) dust(p.x + p.w / 2, p.y + p.h / 2, Math.random() < 0.5 ? '#ff4a6a' : '#ffb3d6', 1);
    }
    if (dt > 0 && p === player) formTick(p, dt);
    if (dt > 0 && p === player && !(p.dead > 0)) breathe(p, dt);
    if (p.regenWait <= 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 3 * dt);
    if (p.manaWait <= 0 && p.mana < p.maxMana) p.mana = Math.min(p.maxMana, p.mana + 14 * dt);
  }

  function mouseWorld() {
    if (padOn() && running) { var c = playerCenter(); return { x: c.x + pad.aim.x, y: c.y + pad.aim.y }; }
    return { x: mouse.x + view.ox, y: mouse.y + view.oy };
  }
  function playerCenter() { return { x: player.x + player.w / 2, y: player.y + player.h * 0.35 }; }
  function inReach(cx, cy) {
    var c = playerCenter(), dx = cx - c.x, dy = cy - c.y;
    return dx * dx + dy * dy <= REACH * REACH;
  }

  function useTools(dt) {
    var p = player;
    placeCd -= dt; attackCd -= dt; projCd -= dt;
    var lFresh = mouse.lClick, rFresh = mouse.rClick;
    var lDown = mouse.l || lFresh, rDown = mouse.r || rFresh;
    mouse.lClick = false;
    var acting = false;

    if (!mouse.inside) { mine = null; lDown = rDown = lFresh = rFresh = false; }
    var m = mouseWorld(), tx = Math.floor(m.x / TS), ty = Math.floor(m.y / TS);
    var selId = hotbar[sel], selKind = heldKind(), held = selKind ? ITEMS[selId] : null;

    if (lDown && selKind === 'bow') {
      // ---- Bow: shoot toward the cursor
      mine = null; acting = true; p.swingKind = 'bow';
      if (attackCd <= 0) {
        if ((inv.arrow | 0) > 0) shootArrow(m.x, m.y);
        else if (lFresh) { showToast('NO ARROWS: CRAFT THEM FROM WOOD + STONE OR GEL', 2); sfx('deny'); }
      }
    } else if (lDown && selKind === 'wand') {
      // ---- Wand of Sparking: bouncing fire sparks, costs mana
      mine = null; acting = true; p.swingKind = 'wand';
      if (attackCd <= 0) {
        if (p.mana >= ITEMS[selId].mana) castMagic(selId, m.x, m.y);
        else if (lFresh) { showToast('NOT ENOUGH MANA', 1); sfx('deny'); }
      }
    } else if (lDown && selKind === 'throw') {
      // ---- Bomb: throw toward the cursor
      mine = null; acting = true; p.swingKind = 'place';
      if (attackCd <= 0) { if (selId === 'shuriken') throwShuriken(m.x, m.y); else throwBomb(m.x, m.y); }
    } else if (lDown && selKind === 'fist') {
      // ---- Rubber Fists: a stretchy punch that snaps back
      mine = null; acting = true; p.swingKind = 'fist';
      if (attackCd <= 0) punch(held, m.x, m.y);
    } else if (lDown && selKind === 'magic') {
      // ---- Rasengan: close-range blast, costs mana
      mine = null; acting = true; p.swingKind = 'magic';
      if (attackCd <= 0) {
        if (p.mana >= held.mana) castRasengan(m.x, m.y);
        else if (lFresh) { showToast('NOT ENOUGH MANA', 1); sfx('deny'); }
      }
    } else if (lFresh && selKind === 'hook') {
      mine = null;
      fireHook(m.x, m.y);
    } else if (lDown && selKind === 'rod') {
      mine = null;
      if (lFresh) useRod(m.x, m.y);
    } else if (lFresh && selKind === 'crate') {
      openCrate(selId);
    } else if (lFresh && selKind === 'tele') {
      drinkTeleport();
    } else if (lFresh && selKind === 'rope') {
      useRope(m.x, m.y);
    } else if (lFresh && selKind === 'scroll') {
      openSummon();
    } else if (lFresh && selKind === 'summon') {
      useSummon(selId);
    } else if (lDown) {
      // ---- Hit an enemy under the cursor (or right in front of you), otherwise mine.
      // Pickaxes mine and hit weakly, swords only fight, anything else means bare hands.
      var swingPose = held && held.stab ? 'stab' : 'sword', canDig = selKind !== 'sword' || tileAt(tx, ty) === WEB;      // swords cut webs
      var target = enemyAt(m.x, m.y);
      if (!target || !inReach(target.x + target.w / 2, target.y + target.h / 2)) target = enemyInFront();
      var t = tileAt(tx, ty), tp = PROPS[t];
      var foe = !target && world.friendlyFire && online() ? remoteInFront(m.x, m.y) : null;
      if (foe) {
        mine = null; acting = true; p.swingKind = swingPose;
        if (attackCd <= 0) { var swp = sword(); attackCd = swp.cd; swordShot(); pvpHit(foe, swp.damage + rint(0, 2), foe.dx + 6 < p.x + p.w / 2 ? -1 : 1); }
      } else if (target) {
        mine = null; acting = true; p.swingKind = swingPose;
        if (attackCd <= 0) hitEnemy(target);
      } else if (canDig && tx >= 0 && tx < W && ty >= 0 && ty < H && t !== AIR && tp.hard !== Infinity && inReach(tx * TS + 8, ty * TS + 8)) {
        acting = true; p.swingKind = 'pick';
        var pk = pickaxe(), why = mineBlocker(tx, ty, t);
        if (why) {
          if (!mine || mine.tx !== tx || mine.ty !== ty || !mine.blocked) {
            mine = { tx: tx, ty: ty, p: 0, blocked: true };
            showToast(why, 2.4);
            sfx('deny');
          }
        } else {
          if (!mine || mine.tx !== tx || mine.ty !== ty || mine.blocked || mine.wall) mine = { tx: tx, ty: ty, p: 0 };
          mine.p += dt * pk.speed / tp.hard;
          if (cheatOn('instant')) mine.p = 1;
          digTick -= dt;
          if (digTick <= 0) { digTick = 0.14; sfx('dig'); dust(tx * TS + 8, ty * TS + 8, tp.color, 2); }
          if (mine.p >= 1) { breakTile(tx, ty); mine = null; }
        }
      } else if (selKind === 'wall' && OPEN[t] && wallAt(tx, ty) > 0 && inReach(tx * TS + 8, ty * TS + 8)) {
        // ---- Holding a wall item: take background walls down
        acting = true; p.swingKind = 'pick';
        if (!mine || mine.tx !== tx || mine.ty !== ty || !mine.wall) mine = { tx: tx, ty: ty, p: 0, wall: true };
        mine.p += dt * Math.max(1, pickaxe().speed) / 0.35;
        if (cheatOn('instant')) mine.p = 1;
        digTick -= dt;
        if (digTick <= 0) { digTick = 0.14; sfx('dig'); dust(tx * TS + 8, ty * TS + 8, '#5a4a3a', 2); }
        if (mine.p >= 1) { breakWall(tx, ty); mine = null; }
      } else {
        mine = null;
        acting = true; p.swingKind = swingPose;                  // swing at the air
        if (!canDig && lFresh && SOLID[t] && gameTime - pickHintAt > 25 && !enemies.length && inReach(tx * TS + 8, ty * TS + 8)) {
          pickHintAt = gameTime; showToast('SWORDS DON\'T MINE: SELECT A PICKAXE (' + (padName('prev') ? padName('prev') + ' / ' + padName('next') : '1-9') + ')', 2.2);
        }
        if (attackCd <= 0) { attackCd = sword().cd; sfx(sword().cd < 0.2 ? 'stab' : 'swing'); swordShot(); }
      }
    } else {
      mine = null;
    }

    // ---- Right: open doors/chests, place, drink or summon.
    if (rDown && placeCd <= 0) {
      mouse.rClick = false;
      if (rFresh && selKind === 'rope' && ropeTarget(m.x, m.y)) {
        useRope(m.x, m.y); placeCd = 0.3;
      } else if (rFresh && tryInteract(m.x, m.y, true)) {
        placeCd = 0.25;
      } else if (selKind === 'potion') {
        if (rFresh) drinkPotion(selId); placeCd = 0.3;
      } else if (selKind === 'crate') {
        if (rFresh) openCrate(selId); placeCd = 0.3;
      } else if (selKind === 'bucket') {
        if (rFresh) scoop(tx, ty); placeCd = 0.3;
      } else if (selKind === 'tele') {
        if (rFresh) drinkTeleport(); placeCd = 0.3;
      } else if (selKind === 'rope') {
        if (rFresh) useRope(m.x, m.y); placeCd = 0.3;
      } else if (selKind === 'scroll') {
        if (rFresh) openSummon(); placeCd = 0.3;
      } else if (selKind === 'summon') {
        if (rFresh) useSummon(selId); placeCd = 0.3;
      } else if (selKind === 'block' || selKind === 'wall') {
        if (canPlace(tx, ty, selId) === 'ok') { placeItem(tx, ty, selId); placeCd = 0.13; acting = true; if (!p.swingKind) p.swingKind = 'place'; }
      } else if (rFresh && selId && (inv[selId] | 0) <= 0) {
        showToast('NO ' + ITEMS[selId].name.toUpperCase() + ' LEFT', 1.2); sfx('deny');
      }
    }

    if (acting) {
      p.swing += dt;
      p.face = m.x < p.x + p.w / 2 ? -1 : 1;
    } else {
      p.swing = 0; p.swingKind = null;
    }
  }

  // ---- Hanging Rope (DDLC+): stuns a merchant or another player, fades them out and sends them back to their spawn
  // point. Nobody is hurt. The host decides; a throw that can't land gives the rope back.
  var ROPE_TIME = 1.6;
  function ropeTarget(x, y) {
    var n = npcAt(x, y), c = playerCenter(), far = ITEMS.hanging_rope.range;
    if (n) return Math.hypot(n.x + 6 - c.x, n.y + 15 - c.y) <= far ? { n: n } : null;
    for (var id in remotes) {
      var r = remotes[id];
      if (!r.dead && x >= r.dx - 4 && x <= r.dx + r.w + 4 && y >= r.dy - 4 && y <= r.dy + r.h + 4 && Math.hypot(r.dx + 6 - c.x, r.dy + 15 - c.y) <= far) return { r: r };
    }
    return null;
  }
  function useRope(x, y) {
    var tg = ropeTarget(x, y);
    if (!tg) { showToast('AIM IT AT A MERCHANT OR ANOTHER PLAYER NEARBY', 1.8); sfx('deny'); return; }
    if ((inv.hanging_rope | 0) <= 0 || (tg.n || tg.r).bound > 0) { sfx('deny'); return; }
    take('hanging_rope', 1);
    sfx('hook');
    var m = tg.n ? { t: 'rope', n: tg.n.type } : { t: 'rope', p: tg.r.id };
    if (isClient()) netSend(m); else doRope(m, player);
  }
  function doRope(m, by) {                                 // host (or singleplayer)
    var n = m.n ? npcOf(m.n) : null, r = m.p === 'h' ? player : m.p ? remotes[m.p] : null, t = n || r;
    if (!has('ddlc') || !t || t === by || t.dead > 0 || t.bound > 0 || Math.hypot(t.x - by.x, t.y - by.y) > ITEMS.hanging_rope.range + 4 * TS) { give('hanging_rope', 1); return; }
    if (t === player) ropeMe();
    else if (n) n.bound = ROPE_TIME;
    else sendTo(r.id, { t: 'rope' });
  }
  function ropeMe() {
    if (player.dead > 0 || player.bound > 0) return;
    player.bound = ROPE_TIME;
    closeChest(); closeShop(); setCraftOpen(false);
    showToast('CAUGHT BY A HANGING ROPE...', 1.6);
  }
  function ropeSparkle(t) { if (Math.random() < 0.5) dust(t.x + Math.random() * t.w, t.y + Math.random() * t.h, Math.random() < 0.5 ? '#b58cff' : '#e8dcff', 1); }
  function drawRopeLoops(x, y, left, ox, oy) {             // two loops turning around the waist
    var cx = Math.round(x + 6 - ox), cy = Math.round(y + 19 - oy), k;
    for (k = 0; k < 2; k++) for (var a = 0; a < 14; a++) {
      var q = a / 14 * Math.PI * 2 + gameTime * 7 + k;
      g.fillStyle = a % 2 ? '#c9a468' : '#8a6a3a';
      g.fillRect(Math.round(cx + Math.cos(q) * 9), Math.round(cy + k * 4 + Math.sin(q) * 2), 2, 2);
    }
  }

  // ---- Summoning Scroll (The Shinobi Way): one ally per player, run by the host like the monsters are.
  var ALLIES = {
    green:    { name: 'Green Slime',  w: 14, h: 10, hp: 70,  dmg: 9,  hop: true },
    blue:     { name: 'Blue Slime',   w: 14, h: 10, hp: 90,  dmg: 12, hop: true },
    red:      { name: 'Red Slime',    w: 14, h: 10, hp: 110, dmg: 15, hop: true },
    spider:   { name: 'Spider',       w: 14, h: 9,  hp: 100, dmg: 15, speed: 150 },
    zombie:   { name: 'Zombie',       w: 12, h: 26, hp: 150, dmg: 16, speed: 90 },
    skeleton: { name: 'Skeleton',     w: 12, h: 26, hp: 160, dmg: 19, speed: 110 },
    nighteye: { name: 'Night Eye',    w: 14, h: 10, hp: 90,  dmg: 14, fly: 190 },
    king:     { name: 'Slime King',   w: 23, h: 16, hp: 320, dmg: 28, hop: true, boss: true },
    eye:      { name: 'Watcher Eye',  w: 20, h: 20, hp: 280, dmg: 30, fly: 230, boss: true }
  };
  var ALLY_ORDER = Object.keys(ALLIES), allies = [], summonReady = 0;
  function slainKey(e) { return e.type === 'slime' ? e.kind || 'green' : e.type; }
  function noteSlain(k) { if (!BEASTS[k] || !world || world.trial) return; noteGlobal(k); netEvent({ t: 'slain', k: k }); if (!ALLIES[k]) return; world.slain = world.slain || {}; world.slain[k] = (world.slain[k] | 0) + 1; if (sideOpen === 'summon') renderSummon(); }
  function myAlly() { for (var i = 0; i < allies.length; i++) if (allies[i].owner === net.myId) return allies[i]; return null; }
  function askAlly(kind) {                                 // '' sends the ally home
    if (kind && gameTime < summonReady) { showToast('THE SCROLL NEEDS ' + Math.ceil(summonReady - gameTime) + 'S', 1.2); sfx('deny'); return; }
    if (!has('shinobi') || player.dead > 0 || (inv.summon_scroll | 0) <= 0) return;
    if (kind) summonReady = gameTime + 8;
    if (isClient()) netSend({ t: 'ally', k: kind }); else callAlly('h', kind, player);
    closeSide();
  }
  function callAlly(owner, kind, by) {
    var had = allies.filter(function (a) { return a.owner === owner; })[0];
    if (had) { allies.splice(allies.indexOf(had), 1); dust(had.x + had.w / 2, had.y + had.h / 2, '#c8d0ff', 14); }
    if (!kind || !ALLIES[kind] || !has('shinobi') || !(world.slain && world.slain[kind] > 0)) return;
    var A = ALLIES[kind], a = { owner: owner, kind: kind, x: 0, y: 0, w: A.w, h: A.h, vx: 0, vy: 0, hp: A.hp, maxHp: A.hp, cd: 0.5, hurtT: 0, calm: 0, timer: 0.3, anim: 0, face: 1, angle: 0, onGround: false, dropTimer: 0, drawOff: 0, flash: 0 };
    allyHome(a, by);
    allies.push(a);
    notify(A.name.toUpperCase() + ' FIGHTS FOR YOU', 2);
  }
  function allyHome(a, by) {
    var A = ALLIES[a.kind], s = A.fly ? null : findSpot(a.w, a.h, Math.floor((by.x + 6) / TS), Math.floor((by.y + by.h + 2) / TS), 0, 5);
    a.x = s ? s.x : by.x + 6 - a.w / 2; a.y = s ? s.y : by.y + (A.fly ? -a.h - 4 : by.h - a.h - 0.02); a.vx = a.vy = 0;
    var x = Math.round(a.x + a.w / 2), y = Math.round(a.y + a.h / 2);
    teleportPuff(x, y); if (isHost()) netBroadcast({ t: 'fx', x: x, y: y });
  }
  function updateAllies(dt) {
    for (var i = allies.length - 1; i >= 0; i--) {
      var a = allies[i], A = ALLIES[a.kind], by = a.owner === 'h' ? player : remotes[a.owner];
      if (!by) { allies.splice(i, 1); continue; }
      var ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = by.x + 6, byy = by.y + 15, foe = null, bd = 15 * TS;
      function consider(e) {
        var ex = e.x + e.w / 2, ey = e.y + e.h / 2, d = Math.hypot(ex - ax, ey - ay);
        if (d < bd && Math.hypot(ex - bx, ey - byy) < 22 * TS) { bd = d; foe = e; }
      }
      enemies.forEach(consider);
      if (boss && boss.tele <= 0) consider(boss);
      if (eye && !eye.leaving) consider(eye);
      if (Math.hypot(ax - bx, ay - byy) > 26 * TS || a.y > H * TS) { if (!(by.dead > 0)) allyHome(a, by); continue; }
      var gx = foe ? foe.x + foe.w / 2 : bx - by.face * 26, gy = foe ? foe.y + foe.h / 2 : byy - (A.fly ? 34 : 0), dx = gx - ax, dy = gy - ay;
      var dir = Math.abs(dx) < (foe ? 5 : 20) ? 0 : dx < 0 ? -1 : 1;
      a.cd -= dt; a.hurtT -= dt; a.flash -= dt; a.calm += dt; a.timer -= dt;
      if (dir) a.face = dir;
      if (A.fly) {
        var dl = Math.hypot(dx, dy) || 1, sp = dl < 14 && !foe ? 0 : A.fly;
        a.vx = approach(a.vx, dx / dl * sp, 620 * dt); a.vy = approach(a.vy, dy / dl * sp, 620 * dt);
        var nx = a.x + a.vx * dt, ny = a.y + a.vy * dt;
        if (rectFree(nx, a.y, a.w, a.h)) a.x = nx; else a.vx *= -0.5;
        if (rectFree(a.x, ny, a.w, a.h)) a.y = ny; else a.vy *= -0.5;
        a.angle = Math.atan2(foe ? dy : a.vy, foe ? dx : a.vx || a.face); a.anim += dt * 60;
      } else if (A.hop) {
        if (a.onGround) {
          a.vx = approach(a.vx, 0, 900 * dt);
          if (a.timer <= 0 && dir) { a.vx = dir * 165; a.vy = -(dy < -2 * TS ? 460 : 300); a.onGround = false; a.timer = 0.28; }
        }
        moveEntity(a, dt, true);
      } else {
        a.vx = approach(a.vx, dir * A.speed * (foe ? 1.25 : 1), 900 * dt);
        var want = a.vx;
        if (a.onGround && foe && dy < -2 * TS && Math.abs(dx) < 4 * TS && a.timer <= 0) { a.vy = -440; a.onGround = false; a.timer = 0.9; }
        if (!foe && byy > ay + 3 * TS && a.onPlatform) a.dropTimer = 0.2;
        moveEntity(a, dt, true);
        if (dir && Math.abs(want) > 5 && a.vx === 0) { if (a.kind === 'spider') a.vy = -170; else if (a.onGround) { a.vy = -440; a.onGround = false; } }
        a.anim += Math.abs(a.vx) * dt;
      }
      if (foe && a.x < foe.x + foe.w + 7 && a.x + a.w > foe.x - 7 && a.y < foe.y + foe.h + 8 && a.y + a.h > foe.y - 8) {
        if (a.cd <= 0) {                                   // loot goes to whoever called the ally
          a.cd = 0.55;
          var g0 = netGiveTo, r0 = remoteAction;
          netGiveTo = a.owner === 'h' ? null : a.owner; remoteAction = true;
          try { damageEnemy(foe, A.dmg + rint(0, 3), dx < 0 ? -1 : 1, false, 0.5); } finally { netGiveTo = g0; remoteAction = r0; }
          sfx('hit');
        }
        if (a.hurtT <= 0 && foe.hp > 0) { var hurt = Math.max(1, Math.round((foe.dmg || 10) * 0.5)); a.hp -= hurt; a.hurtT = 0.8; a.flash = 0.12; a.calm = 0; popups.push({ text: '-' + hurt, color: '#9cc0ff', wx: a.x + a.w / 2, wy: a.y - 4, t: 0.7 }); }
      }
      if (a.calm > 4 && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + 6 * dt);
      if (a.hp <= 0) {
        allies.splice(i, 1);
        dust(ax, ay, '#c8d0ff', 18);
        var txt = 'YOUR ' + A.name.toUpperCase() + ' WAS DEFEATED';
        if (a.owner === 'h') showToast(txt, 2.5); else sendTo(a.owner, { t: 'toast', text: txt, s: 2.5 });
      }
    }
  }
  function drawAllies(ox, oy) {
    for (var i = 0; i < allies.length; i++) {
      var a = allies[i], x = a.x + a.w / 2 - ox, y = a.y + a.h - oy, k = a.kind;
      if (x < -60 || x > bufW + 60 || y < -60 || y > bufH + 80) continue;
      if (a.flash > 0) g.filter = 'brightness(3)';
      if (SLIME_TEX[k]) drawSprite(SLIME_TEX[k], x - 8, y, a.face < 0);
      else if (k === 'spider') drawSprite(SPIDER_TEX[Math.floor(a.anim / 6) % 2], x - 9, y, a.face < 0);
      else if (k === 'king') drawSprite(KING_TEX, x - 13, y, a.face < 0, 0.54, 0.54);
      else if (k === 'nighteye' || k === 'eye') {
        g.save(); g.translate(Math.round(x), Math.round(y - a.h / 2)); g.rotate(a.angle || 0);
        if (Math.cos(a.angle || 0) < 0) g.scale(1, -1);
        if (k === 'eye') g.drawImage(EYE_TEX[0], -11, -10, 22, 20); else g.drawImage(NIGHTEYE_TEX, -9, -5);
        g.restore();
      } else drawSprite((k === 'skeleton' ? SKEL_TEX : ZOMBIE_TEX)[a.onGround && Math.abs(a.vx) > 5 ? Math.floor(a.anim / 7) % 2 : 0], x - 7, y, a.face < 0);
      if (a.flash > 0) g.filter = 'none';
    }
  }
  function drawAllyMarks(ox, oy) {                         // a blue health bar, so nobody mistakes them for an enemy
    for (var i = 0; i < allies.length; i++) {
      var a = allies[i], x = Math.round(a.x + a.w / 2 - 8 - ox), y = Math.round(a.y - (a.kind === 'king' ? 14 : 8) - oy);
      g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x - 1, y - 1, 18, 4);
      g.fillStyle = a.owner === net.myId ? '#5ad8ff' : '#7a9ad0'; g.fillRect(x, y, Math.max(1, Math.round(16 * Math.max(0, a.hp) / a.maxHp)), 2);
      g.fillRect(x + 6, y - 5, 4, 1); g.fillRect(x + 7, y - 4, 2, 1);
    }
  }

  function useSummon(id) {
    if (world.moon) { showToast('NOTHING ANSWERS OUT HERE', 1.6); sfx('deny'); return; }
    if (isClient()) {                                      // the host summons it; refunds the item if it can't
      if (ITEMS[id].boss === 'eye' && daylight > 0.35) { showToast('IT ONLY WORKS AT NIGHT', 1.6); sfx('deny'); return; }
      take(id, 1);
      netSend({ t: 'summon', id: id });
      return;
    }
    if (ITEMS[id].boss === 'eye') summonEye(true); else summonBoss(true);
  }

  function mineBlocker(tx, ty, t) {
    if (world.trial) return 'THE ARENA CAN\'T BE BROKEN';
    if (isChest(t)) { var c = chests[idx(tx, ty)]; if (c && Object.keys(c).length) return 'EMPTY THE CHEST FIRST'; }
    if (isChest(tileAt(tx, ty - 1))) return "CAN'T MINE UNDER A CHEST";
    if (world.moon && t === ROCKET) return 'THAT IS YOUR ONLY WAY HOME';
    if (tileAt(tx, ty - 1) === ROCKET) return "CAN'T MINE UNDER THE ROCKET";
    if (PROPS[t].tier > pickaxe().tier && !cheatOn('instant')) {
      for (var id in inv) if (inv[id] > 0 && ITEMS[id].kind === 'pick' && ITEMS[id].tier >= PROPS[t].tier) return 'SELECT YOUR ' + ITEMS[id].name.toUpperCase() + ' IN THE HOTBAR FIRST';
      return PROPS[t].tier >= 3 ? 'NEEDS AN IRON PICKAXE OR BETTER' : PROPS[t].tier >= 2 ? 'NEEDS A STONE PICKAXE OR BETTER' : 'NEEDS A PICKAXE: CRAFT ONE AT A WORKBENCH (' + keyText('craft').toUpperCase() + ')';
    }
    return null;
  }

  // ---- Doors and chests
  function interactTarget(tx, ty) {
    var t = tileAt(tx, ty);
    if (isChest(t)) return { kind: 'chest', x: tx, y: ty, cy: ty * TS + 8 };
    if (PROPS[t].door) { var top = (t === DOOR_CT || t === DOOR_OT) ? ty : ty - 1; return { kind: 'door', x: tx, y: top, cy: top * TS + 16 }; }
    if (t === PIGGY) return { kind: 'piggy', x: tx, y: ty, cy: ty * TS + 8 };
    if (t === PET_HOUSE) return { kind: 'pethouse', x: tx, y: ty, cy: ty * TS + 8 };
    if (t === JUKEBOX) return { kind: 'juke', x: tx, y: ty, cy: ty * TS + 8 };
    if (PROPS[t].bed) return { kind: 'bed', x: t === BED_L ? tx : tx - 1, y: ty, cy: ty * TS + 8 };
    if (t === ROCKET || (OPEN[t] && has('moon'))) for (var dy = 0; dy < 4; dy++) for (var dx = -1; dx <= 1; dx++) if (tileAt(tx + dx, ty + dy) === ROCKET) return { kind: 'rocket', x: tx + dx, y: ty + dy, cy: (ty + dy) * TS + 8 };      // anywhere on the hull
    return null;
  }
  // cursorOnly: only the door/chest under the cursor; otherwise fall back to the nearest one in reach.
  // Doors, chests and NPC shops. cursorOnly: only what's under the cursor (wx, wy);
  // otherwise fall back to the nearest thing in reach.
  function tryInteract(wx, wy, cursorOnly) {
    var n = npcAt(wx, wy);
    if (n && n.bound > 0) return true;
    if (n) {
      if (inReach(n.x + n.w / 2, n.y + n.h / 2)) { openShop(n); return true; }
      if (cursorOnly) { showToast('TOO FAR AWAY', 1); return true; }
    }
    var tg = interactTarget(Math.floor(wx / TS), Math.floor(wy / TS));
    if (tg && !inReach(tg.x * TS + 8, tg.cy)) {
      if (cursorOnly) { showToast('TOO FAR AWAY', 1); return true; }
      tg = null;
    }
    if (!tg && !cursorOnly) {
      var c = playerCenter(), cx = Math.floor(c.x / TS), cy = Math.floor(c.y / TS), bd = Infinity, bestNpc = null;
      for (var y = cy - 7; y <= cy + 7; y++) for (var x = cx - 7; x <= cx + 7; x++) {
        var t2 = interactTarget(x, y);
        if (!t2) continue;
        var tx2 = t2.x * TS + 8, d = (tx2 - c.x) * (tx2 - c.x) + (t2.cy - c.y) * (t2.cy - c.y);
        if (d < bd && inReach(tx2, t2.cy)) { bd = d; tg = t2; }
      }
      for (var k = 0; k < npcs.length; k++) {
        var nn = npcs[k], nx = nn.x + nn.w / 2, ny = nn.y + nn.h / 2, d2 = (nx - c.x) * (nx - c.x) + (ny - c.y) * (ny - c.y);
        if (d2 < bd && inReach(nx, ny)) { bd = d2; bestNpc = nn; }
      }
      if (bestNpc) { openShop(bestNpc); return true; }
    }
    if (!tg) return false;
    if (tg.kind === 'door') toggleDoor(tg.x, tg.y); else if (tg.kind === 'bed') useBed(tg.x, tg.y); else if (tg.kind === 'piggy') openPiggy(tg.x, tg.y); else if (tg.kind === 'juke') openJuke(tg.x, tg.y); else if (tg.kind === 'pethouse') petHouseNote(); else if (tg.kind === 'rocket') useRocket(tg.x, tg.y); else openChest(tg.x, tg.y);
    return true;
  }
  function toggleDoor(x, top) {
    if (isClient()) { netSend({ t: 'door', x: x, y: top }); return; }
    var open = tileAt(x, top) === DOOR_OT;
    if (open) {
      var bx = x * TS, by = top * TS, blocked = overlaps(player, bx, by, TS, 2 * TS) || (boss && overlaps(boss, bx, by, TS, 2 * TS)) || remoteIn(bx, by, TS, 2 * TS);
      for (var e = 0; e < enemies.length && !blocked; e++) if (overlaps(enemies[e], bx, by, TS, 2 * TS)) blocked = true;
      if (blocked) { notify('SOMETHING IS IN THE WAY', 1.2); sfx('deny'); return; }
      tiles[idx(x, top)] = DOOR_CT; tiles[idx(x, top + 1)] = DOOR_CB;
    } else {
      tiles[idx(x, top)] = DOOR_OT; tiles[idx(x, top + 1)] = DOOR_OB;
    }
    tileChanged(x, top); markDirty(x, top + 1);
    sfx('door');
  }
  function removeDoor(x, top) {
    tiles[idx(x, top)] = AIR; tiles[idx(x, top + 1)] = AIR;
    tileChanged(x, top); markDirty(x, top + 1);
    give('door', 1);
    dust(x * TS + 8, top * TS + 16, PROPS[DOOR_CT].color, 10);
    sfx('break');
    dropUnsupported(x, top); dropUnsupported(x, top + 1);
  }
  function removeBed(x, y) {                                // x = left half
    tiles[idx(x, y)] = AIR; tiles[idx(x + 1, y)] = AIR;
    tileChanged(x, y); tileChanged(x + 1, y);
    give('bed', 1);
    dust(x * TS + 16, y * TS + 8, PROPS[BED_L].color, 10);
    sfx('break');
    dropUnsupported(x, y); dropUnsupported(x + 1, y);
  }
  function bedFits(x, y) {
    if (x < 0 || x + 1 >= W || y < 0 || y >= H || !OPEN[tileAt(x, y)] || !OPEN[tileAt(x + 1, y)]) return false;
    return [x, x + 1].every(function (k) { return solidAt(k, y + 1) || TOP[tileAt(k, y + 1)] === 1; });
  }
  function soilAt(x, y) { var t = tileAt(x, y); return t === GRASS || t === DIRT; }
  function breakWall(tx, ty) {
    if (isClient()) { netSend({ t: 'wall', x: tx, y: ty }); walls[idx(tx, ty)] = 0; markDirty(tx, ty); dust(tx * TS + 8, ty * TS + 8, '#5a4a3a', 6); sfx('break'); return; }
    var i = idx(tx, ty), w = walls[i];
    walls[i] = 0;
    markDirty(tx, ty);
    if (w === WALL_WOOD || w === WALL_MINE) give('wood_wall', 1); else if (w === WALL_BRICK) give('stone_wall', 1); else if (w === WALL_DUNGEON) give('dungeon_wall', 1); else if (w === WALL_TOWER) give('tower_wall', 1); else if (w === WALL_HULL) give('hull_wall', 1);
    dust(tx * TS + 8, ty * TS + 8, '#5a4a3a', 6);
    sfx('break');
    dropUnsupported(tx, ty + 1);
  }

  function tileChanged(tx, ty) { computeSkyColumn(tx); markDirty(tx, ty); }

  // Torches and workbenches need something to rest on.
  function supportOk(tx, ty) {
    var t = tileAt(tx, ty);
    if (t === TORCH || t === TROPHY) return walls[idx(tx, ty)] > 0 || solidAt(tx - 1, ty) || solidAt(tx + 1, ty) || solidAt(tx, ty + 1);
    if (t === WORKBENCH || t === PIGGY || t === JUKEBOX || t === PET_HOUSE || t === RAIL || t === ROCKET || isChest(t) || PROPS[t].bed) return solidAt(tx, ty + 1) || TOP[tileAt(tx, ty + 1)] === 1;
    if (t === SAPLING) return soilAt(tx, ty + 1);
    return true;
  }
  function dropUnsupported(tx, ty) {
    [[tx, ty - 1], [tx - 1, ty], [tx + 1, ty], [tx, ty]].forEach(function (c) {
      var x = c[0], y = c[1];
      if (x < 0 || x >= W || y < 0 || y >= H) return;
      var t = tiles[idx(x, y)];
      if ((t === DOOR_CB || t === DOOR_OB) && !solidAt(x, y + 1)) { removeDoor(x, y - 1); return; }
      if (PROPS[t].bed && !supportOk(x, y)) { removeBed(t === BED_L ? x : x - 1, y); return; }
      if ((t === TORCH || t === WORKBENCH || t === TROPHY || t === SAPLING || t === PIGGY || t === JUKEBOX || t === PET_HOUSE || t === ROCKET || isChest(t)) && !supportOk(x, y)) {
        if (isChest(t)) { var stash = chests[idx(x, y)] || {}; for (var k in stash) give(k, stash[k]); delete chests[idx(x, y)]; if (chestAt === idx(x, y)) closeChest(); }
        tiles[idx(x, y)] = AIR; markDirty(x, y); give(PROPS[t].drop, 1); dust(x * TS + 8, y * TS + 8, PROPS[t].color, 5);
      }
    });
  }

  function breakTile(tx, ty) {
    if (isClient()) {
      var ct = tileAt(tx, ty);
      netSend({ t: 'break', x: tx, y: ty });
      if (ct !== LOG && !PROPS[ct].door && !PROPS[ct].bed && !isChest(ct)) { tiles[idx(tx, ty)] = AIR; tileChanged(tx, ty); }
      dust(tx * TS + 8, ty * TS + 8, PROPS[ct].color || '#888888', 8);
      sfx('break');
      return;
    }
    var i = idx(tx, ty), t = tiles[i];
    if (t === LOG) { chopTree(tx, ty); return; }
    if (PROPS[t].door) { removeDoor(tx, (t === DOOR_CT || t === DOOR_OT) ? ty : ty - 1); return; }
    if (PROPS[t].bed) { removeBed(t === BED_L ? tx : tx - 1, ty); return; }
    if (isChest(t)) { delete chests[i]; if (chestAt === i) closeChest(); }
    tiles[i] = AIR;
    var n = 1;
    if ((t === COAL || t === IRON) && Math.random() < diff().ore) n = 2;
    give(PROPS[t].drop, n);
    dust(tx * TS + 8, ty * TS + 8, PROPS[t].color, 8);
    sfx('break');
    tileChanged(tx, ty);
    dropUnsupported(tx, ty);
  }

  function chopTree(tx, ty) {
    var stack = [[tx, ty]], seen = {}, logs = 0, leaves = 0, count = 0;
    while (stack.length && count < 400) {
      var c = stack.pop(), x = c[0], y = c[1];
      if (x < 0 || x >= W || y < 0 || y > ty) continue;
      var key = y * W + x;
      if (seen[key]) continue;
      seen[key] = 1;
      var t = tiles[key];
      if (t !== LOG && t !== LEAVES) continue;
      if (t === LOG) logs++; else leaves++;
      tiles[key] = AIR;
      markDirty(x, y);
      count++;
      if (count % 2 === 0) dust(x * TS + 8, y * TS + 8, PROPS[t].color, 2);
      stack.push([x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]);
      if (t === LEAVES) stack.push([x - 1, y - 1], [x + 1, y - 1]);
    }
    give('wood', logs);
    give('leaves', Math.ceil(leaves / 4));
    if (logs >= 3 && Math.random() < 0.6) give('sapling', Math.random() < 0.3 ? 2 : 1);
    sfx('break');
    dropUnsupported(tx, ty);
  }

  // ---- Saplings: world.saplings maps tile index -> seconds of growing left. Saved with the world; only the host grows them.
  var growTimer = 2;
  function plantSapling(i) { (world.saplings = world.saplings || {})[i] = 150 + Math.floor(Math.random() * 120); }
  function updateSaplings(dt) {
    growTimer -= dt;
    if (growTimer > 0) return;
    growTimer = 2;
    var S = world.saplings;
    if (!S) return;
    for (var k in S) {
      var i = +k;
      if (tiles[i] !== SAPLING) { delete S[k]; continue; }
      S[k] -= 2;
      if (S[k] <= 0) { if (growTree(i % W, (i / W) | 0)) delete S[k]; else S[k] = 20; }      // no room yet: try again later
    }
  }
  function growTree(x, base) {
    var th = rint(5, 9), topY = base - th + 1, lr = rint(2, 3), y;
    while (th >= 5) {                                       // shrink to fit under a ceiling
      for (y = base - 1; y >= topY - 1 && y >= 0 && (tileAt(x, y) === AIR || tileAt(x, y) === LEAVES); y--);
      if (y < topY - 1) break;
      th--; topY++;
    }
    if (th < 5 || topY < 4 || !soilAt(x, base + 1)) return false;
    for (y = base; y >= topY; y--) { tiles[idx(x, y)] = LOG; markDirty(x, y); }
    for (var ly = topY - lr; ly <= topY + 1; ly++) for (var lx = x - lr; lx <= x + lr; lx++) {
      if (lx < 0 || lx >= W || ly < 0) continue;
      var dx = lx - x, dy = (ly - topY) * 1.2;
      if (dx * dx + dy * dy <= lr * lr + 1 && tiles[idx(lx, ly)] === AIR) { tiles[idx(lx, ly)] = LEAVES; markDirty(lx, ly); }
    }
    dust(x * TS + 8, topY * TS, '#3fa64a', 16);
    return true;
  }

  function overlaps(e, x, y, w, h) { return e.x < x + w && e.x + e.w > x && e.y < y + h && e.y + e.h > y; }

  // 'ok' | 'empty' | 'bounds' | 'occupied' | 'reach' | 'support' | 'player' | 'enemy'
  // Top row of a door placed at the cursor (the cursor may be on either half), or -1.
  function doorTop(tx, ty) {
    function fits(top) { return top >= 1 && top + 2 < H && OPEN[tileAt(tx, top)] && OPEN[tileAt(tx, top + 1)] && solidAt(tx, top + 2); }
    if (fits(ty - 1)) return ty - 1;
    if (fits(ty)) return ty;
    return -1;
  }
  function areaTaken(bx, by, w, h) {
    if (overlaps(player, bx, by, w, h)) return 'player';
    if (boss && overlaps(boss, bx, by, w, h)) return 'enemy';
    for (var e = 0; e < enemies.length; e++) if (overlaps(enemies[e], bx, by, w, h)) return 'enemy';
    return null;
  }

  // 'ok' | 'empty' | 'bounds' | 'occupied' | 'reach' | 'support' | 'player' | 'enemy'
  function canPlace(tx, ty, id) {
    var it = ITEMS[id];
    if (!it || (it.kind !== 'block' && it.kind !== 'wall') || (inv[id] | 0) <= 0) return 'empty';
    if (tx < 0 || tx >= W || ty < 0 || ty >= H || world.trial) return 'bounds';
    var i = idx(tx, ty);
    if (it.kind === 'wall') {
      if (walls[i] || OPAQUE[tiles[i]]) return 'occupied';
      if (!inReach(tx * TS + 8, ty * TS + 8)) return 'reach';
      var near = !OPEN[tiles[i]] || !OPEN[tileAt(tx - 1, ty)] || !OPEN[tileAt(tx + 1, ty)] || !OPEN[tileAt(tx, ty - 1)] || !OPEN[tileAt(tx, ty + 1)] ||
                 wallAt(tx - 1, ty) || wallAt(tx + 1, ty) || wallAt(tx, ty - 1) || wallAt(tx, ty + 1);
      return near ? 'ok' : 'support';
    }
    if (id === 'door') {
      var top = doorTop(tx, ty);
      if (top < 0) return !OPEN[tiles[i]] ? 'occupied' : 'support';
      if (!inReach(tx * TS + 8, top * TS + 16)) return 'reach';
      return areaTaken(tx * TS, top * TS, TS, 2 * TS) || 'ok';
    }
    var tl = it.place;
    if (!OPEN[tiles[i]] || (tiles[i] === WATER && (tl === WATER || tl === TORCH || tl === SAPLING))) return 'occupied';
    if (!inReach(tx * TS + 8, ty * TS + 8)) return 'reach';
    if (id === 'bed') return bedFits(tx, ty) ? 'ok' : 'support';
    if (id === 'sapling') return soilAt(tx, ty + 1) && tileAt(tx, ty - 1) === AIR ? 'ok' : 'support';
    var ok;
    if (tl === TORCH || tl === TROPHY) ok = walls[i] > 0 || solidAt(tx - 1, ty) || solidAt(tx + 1, ty) || solidAt(tx, ty + 1);
    else if (tl === WORKBENCH || tl === PIGGY || tl === JUKEBOX || tl === PET_HOUSE || tl === RAIL || isChest(tl)) ok = solidAt(tx, ty + 1) || TOP[tileAt(tx, ty + 1)] === 1;
    else if (tl === ROCKET) ok = solidAt(tx, ty + 1) && [1, 2, 3, 4].every(function (k) { return OPEN[tileAt(tx, ty - k)]; });
    else ok = walls[i] > 0 || !OPEN[tileAt(tx - 1, ty)] || !OPEN[tileAt(tx + 1, ty)] || !OPEN[tileAt(tx, ty - 1)] || !OPEN[tileAt(tx, ty + 1)];
    if (!ok) return 'support';
    if (SOLID[tl]) return areaTaken(tx * TS, ty * TS, TS, TS) || 'ok';
    return 'ok';
  }

  function placeItem(tx, ty, id) {
    if (isClient()) {
      var cit = ITEMS[id], ci = idx(tx, ty);
      netSend({ t: 'place', x: tx, y: ty, id: id });
      take(id, 1);
      if (cit.kind === 'wall') { walls[ci] = cit.wall; markDirty(tx, ty); }
      else if (id === 'door') { var ctop = doorTop(tx, ty); tiles[idx(tx, ctop)] = DOOR_CT; tiles[idx(tx, ctop + 1)] = DOOR_CB; tileChanged(tx, ctop); markDirty(tx, ctop + 1); }
      else if (id === 'bed') { tiles[ci] = BED_L; tiles[ci + 1] = BED_R; markDirty(tx, ty); markDirty(tx + 1, ty); }
      else { tiles[ci] = cit.place; tileChanged(tx, ty); }
      sfx('place');
      return;
    }
    var it = ITEMS[id], i = idx(tx, ty);
    if (it.kind === 'wall') {
      walls[i] = it.wall; take(id, 1); markDirty(tx, ty); sfx('place');
      return;
    }
    if (id === 'door') {
      var top = doorTop(tx, ty);
      tiles[idx(tx, top)] = DOOR_CT; tiles[idx(tx, top + 1)] = DOOR_CB;
      if (tiles[idx(tx, top + 2)] === GRASS) { tiles[idx(tx, top + 2)] = DIRT; markDirty(tx, top + 2); }
      take(id, 1); tileChanged(tx, top); markDirty(tx, top + 1); sfx('door');
      return;
    }
    if (id === 'bed') {
      tiles[i] = BED_L; tiles[i + 1] = BED_R;
      take(id, 1); markDirty(tx, ty); markDirty(tx + 1, ty); sfx('place');
      if (!remoteAction && !bedAt) showToast(clickText(true) + ' THE BED TO MAKE IT YOUR SPAWN POINT', 3);
      return;
    }
    var tl = it.place;
    tiles[i] = tl;
    if (isChest(tl)) chests[i] = {};
    if (tl === SAPLING) plantSapling(i);
    take(id, 1);
    if (tl === WATER) { give('bucket', 1, true); sfx('plop'); }
    if (SOLID[tl] && ty + 1 < H && tiles[i + W] === GRASS) { tiles[i + W] = DIRT; markDirty(tx, ty + 1); }
    tileChanged(tx, ty);
    sfx('place');
  }

  function quickHeal() {                                   // a potion if there is one, else the best fish
    drinkPotion(['potion', 'cooked_fish', 'glow_eel', 'trout', 'bass'].filter(function (id) { return (inv[id] | 0) > 0; })[0]);
  }
  function drinkPotion(id) {                                // fish count too: less health, a shorter wait
    var p = player;
    id = id || 'potion';
    var it = ITEMS[id], food = it.food;
    if (p.dead > 0) return;
    if ((inv[id] | 0) <= 0) { showToast('NO HEALING POTIONS', 1.4); sfx('deny'); return; }
    if (p.potionCd > 0) { showToast((food ? 'YOU CAN EAT IN ' : 'POTION READY IN ') + Math.ceil(p.potionCd) + 'S', 1.2); sfx('deny'); return; }
    if (p.hp >= p.maxHp && !(it.mana && p.mana < p.maxMana)) { showToast('ALREADY AT FULL HEALTH', 1.2); return; }
    take(id, 1);
    var healed = Math.min(it.heal, p.maxHp - p.hp);
    p.hp += healed; p.potionCd = it.cd || 20;
    if (it.mana) p.mana = Math.min(p.maxMana, p.mana + it.mana);
    sfx(food ? 'crunch' : 'drink');
    popups.push({ text: '+' + Math.round(healed), color: '#7dff8a', wx: p.x + p.w / 2, wy: p.y - 4, t: 1 });
  }

  function hurtPlayer(raw, fromX) {
    var p = player;
    if (p.invuln > 0 || p.dead > 0 || cheatOn('god') || scene || trialOver) return;
    if (formBlocks(p)) return;
    var a = armor();
    var dmg = Math.max(1, Math.round(raw) - (a ? a.defense : 0));
    p.hp -= dmg; p.invuln = 0.8; p.regenWait = 5; p.stun = 0.22;
    var d = (p.x + p.w / 2) < fromX ? -1 : 1;
    p.vx = d * 230; p.vy = -260; p.onGround = false;
    shake = 4;
    sfx('hurt');
    popups.push({ text: '-' + dmg, color: '#ff5d73', wx: p.x + p.w / 2, wy: p.y - 4, t: 0.9 });
    if (p.hp <= 0) die();
  }

  // Yuri's Pen: shrug off a killing blow once, then again after a respawn or five minutes.
  function penSave(p) {
    var c = accessory();
    if (!c || !c.revive || p.penCd > 0 || p.y > H * TS) return false;
    p.hp = Math.round(p.maxHp * 0.5); p.frenzy = FRENZY_TIME; p.penCd = PEN_COOLDOWN; p.invuln = 1.5; p.stun = 0; p.regenWait = 0;
    var x = p.x + p.w / 2, y = p.y + p.h / 2;
    frenzyPuff(x, y); netFx({ t: 'fx', k: 1, x: Math.round(x), y: Math.round(y) });
    showToast("YURI'S PEN SAVED YOU: FRENZY!", 2.5);
    return true;
  }
  function frenzyPuff(x, y) {
    for (var i = 0; i < 4; i++) dust(x, y, i % 2 ? '#ff4a6a' : '#ffb3d6', 10);
    flashes.push({ x: x, y: y, t: 0.35, color: '#ff7ab8' });
    sfx('roar');
  }
  function showFx(m) { if (m.k === 1) frenzyPuff(+m.x || 0, +m.y || 0); else teleportPuff(+m.x || 0, +m.y || 0); }

  function die() {
    var p = player;
    if (p.dead > 0 || penSave(p)) return;
    p.hp = 0; p.dead = 2.5; p.vx = 0; p.vy = 0; hook = null; resetForm();
    dust(p.x + p.w / 2, p.y + p.h / 2, '#c0392b', 24);
    mine = null;
    closeChest(); closeShop();
    if (!isClient() && boss && !othersAlive()) {
      if (boss.fromCrown) giveTo(boss.owner, 'slime_crown', 1);   // a lost fight doesn't eat the crown
      boss = null;
      announce('THE SLIME KING LOST INTEREST...', 3);
    }
    if (!isClient() && eye && !othersAlive()) {
      if (eye.fromItem) giveTo(eye.owner, 'suspicious_eye', 1);
      eye = null;
      announce('THE WATCHER EYE LOST INTEREST...', 3);
    }
    if (world.trial) { p.dead = 99; loseTrial(); return; }
    if (diff().permadeath && isClient()) {                // hardcore guests get one life per visit
      setTimeout(function () { endSession('You died in a hardcore world. One life per visit!'); }, 1400);
      return;
    }
    if (diff().permadeath) {
      stopHosting('The host died in a hardcore world. The world is gone.');
      deleteSave();
      setCraftOpen(false);
      var name = world.name;
      setTimeout(function () {
        running = false;
        $('dead-text').textContent = 'Hardcore world “' + name + '” is gone.';
        show('dead');
        $('dead-ok').focus();
      }, 1400);
    }
  }

  function respawn() {
    resetPlayer();
    enemies = enemies.filter(function (e) { return Math.abs(e.x - player.x) > 40 * TS; });
    cam.ready = false;
  }

  function benchNearby() {
    var ptx = Math.floor((player.x + player.w / 2) / TS), pty = Math.floor((player.y + player.h / 2) / TS);
    for (var y = pty - 3; y <= pty + 3; y++) for (var x = ptx - 4; x <= ptx + 4; x++) if (tileAt(x, y) === WORKBENCH) return true;
    return false;
  }

  // ===================================================================
  // Slimes
  // ===================================================================
  function spawnSlime(tx, ty, kind) {
    var D = diff();
    var base = kind === 'blue' ? 26 : kind === 'red' ? 34 : 16;
    var dmg = kind === 'blue' ? 12 : kind === 'red' ? 15 : 8;
    var e = {
      x: tx * TS + 1, y: (ty + 1) * TS - 10.01, w: 14, h: 10, vx: 0, vy: 0, onGround: false, dropTimer: 0,
      type: 'slime', kind: kind, hp: Math.round(base * D.hp), maxHp: Math.round(base * D.hp), dmg: dmg * D.dmg,
      timer: 0.6 + Math.random(), flash: 0, face: 1, showHp: 0, drawOff: 0, frozen: 0, knock: 0
    };
    if (tx >= 1 && tx < W - 1 && rectFree(e.x, e.y, e.w, e.h)) { e.id = ++entitySeq; enemies.push(e); return e; }
    return null;
  }

  var MONSTERS = {
    spider:   { name: 'Spider',   w: 14, h: 10, hp: 30, dmg: 12, speed: 95 },
    skeleton: { name: 'Skeleton', w: 12, h: 28, hp: 45, dmg: 14, speed: 72 },
    nighteye: { name: 'Night Eye', w: 14, h: 10, hp: 28, dmg: 14, speed: 150 },
    zombie:   { name: 'Zombie',   w: 12, h: 28, hp: 40, dmg: 13, speed: 55 },
    crawler:  { name: 'Moon Crawler', w: 20, h: 13, hp: 62, dmg: 16, speed: 78 },
    drifter:  { name: 'Drifter',  w: 16, h: 18, hp: 46, dmg: 14, speed: 115 }
  };
  // Any monster standing on the floor below tile (tx, ty) (Night Eyes: floating in that tile).
  function spawnEnemy(type, tx, ty, kind) {
    if (type === 'slime') return spawnSlime(tx, ty, kind || 'green');
    var M = MONSTERS[type], D = diff();
    var e = {
      type: type, x: tx * TS + (TS - M.w) / 2, y: type === 'nighteye' ? ty * TS + 3 : (ty + 1) * TS - M.h - 0.01, w: M.w, h: M.h,
      vx: 0, vy: 0, onGround: false, dropTimer: 0, drawOff: 0,
      hp: Math.round(M.hp * D.hp), maxHp: Math.round(M.hp * D.hp), dmg: M.dmg * D.dmg, speed: M.speed * D.speed,
      timer: Math.random() * 0.5, flash: 0, face: Math.random() < 0.5 ? -1 : 1, showHp: 0, frozen: 0, knock: 0,
      anim: Math.random() * 10, walk: Math.random() < 0.5 ? -1 : 1, knockT: 0, tvx: 0, tvy: 0
    };
    if (tx >= 1 && tx < W - 1 && rectFree(e.x, e.y, e.w, e.h)) { e.id = ++entitySeq; enemies.push(e); return e; }
    return null;
  }

  function inMine(t) { return wallAt(Math.floor((t.x + t.w / 2) / TS), Math.floor((t.y + t.h / 2) / TS)) === WALL_MINE; }
  function isUnderground(t) {
    t = t || player;
    var ptx = clamp(Math.floor((t.x + t.w / 2) / TS), 0, W - 1);
    if (wallAt(ptx, Math.floor((t.y + t.h / 2) / TS)) === WALL_TOWER) return false;
    return Math.floor((t.y + t.h / 2) / TS) > skyTop[ptx] + 6;
  }
  function trySpawn() {
    var D = diff(), night = daylight < 0.35, A = spawnAnchor();
    var ptx = Math.floor((A.x + A.w / 2) / TS), pty = Math.floor((A.y + A.h / 2) / TS);
    var mined = inMine(A), underground = mined || isUnderground(A);
    // Nights ease in: 3 monsters at once on the first night, 4 on nights 2-3, then 5.
    var cap = Math.round((underground ? 6 : night ? (world.day <= 1 ? 3 : world.day <= 3 ? 4 : 5) : 4) * D.spawn * (1 + 0.5 * (playerCount() - 1)));
    if (world.blood && !underground) cap += 2;
    if (mined) cap = Math.round(2 * D.spawn * (1 + 0.5 * (playerCount() - 1)));        // mineshafts stay calm
    if (enemies.filter(function (e) { return !e.guard; }).length >= cap || A.dead > 0 || boss || eye || debugNoSpawn) return;
    var side = Math.random() < 0.5 ? -1 : 1;
    var tx = clamp(ptx + side * ((mined ? 17 : 22) + Math.floor(Math.random() * 18)), 2, W - 3);
    if (!underground) {
      var ty = skyTop[tx] - 1;
      if (world.moon) { if (ty > 6 && OPEN[tileAt(tx, ty)] && !builtWall(tx, ty)) { if (Math.random() < 0.55) spawnEnemy('crawler', tx, ty); else spawnEnemy('drifter', tx, ty - rint(3, 5)); } return; }
      if (inTower(tx)) return;
      if (ty > 2 && tileAt(tx, ty) === AIR && tileAt(tx, ty - 1) === AIR && !builtWall(tx, ty) && !builtWall(tx, ty - 1)) {
        var rr = Math.random();
        if (night && rr < 0.25) spawnEnemy('zombie', tx, ty);
        else if (night && rr < 0.6) spawnEnemy('nighteye', tx, Math.max(1, ty - 5 - rint(0, 4)));
        else spawnSlime(tx, ty, night && world.day > 1 && Math.random() < 0.35 ? 'red' : 'green');
      }
      return;
    }
    for (var k = 0; k < 14; k++) {
      var cy = pty + Math.floor(Math.random() * 29) - 14;
      if (cy < 2 || cy >= H - 4 || cy <= skyTop[tx] + 3 || builtWall(tx, cy) || builtWall(tx, cy - 1) || wallAt(tx, cy) === WALL_DUNGEON) continue;      // the dungeon has its own guards
      var depth = cy - skyTop[tx], r = Math.random(), inShaft = wallAt(tx, cy) === WALL_MINE;
      if (inShaft !== mined) continue;                     // nothing wanders from the caves into a mineshaft, or out of it
      var type = world.moon ? (r < 0.6 ? 'crawler' : 'drifter') : mined ? (r < 0.5 ? 'zombie' : 'spider') : depth > 50 && r < 0.5 ? 'skeleton' : 'slime';
      if ((tileAt(tx, cy) === AIR || tileAt(tx, cy) === RAIL) && tileAt(tx, cy - 1) === AIR && solidAt(tx, cy + 1)) { spawnEnemy(type, tx, cy, 'blue'); return; }
    }
  }
  function spawnInterval() {
    var night = daylight < 0.35;
    return (inMine(player) ? 7 : isUnderground() ? 2.5 : night ? (world.blood ? 2.8 : world.day <= 1 ? 6 : world.day <= 3 ? 5 : 4) : 4) / diff().spawn;
  }
  // Dungeon guards and den spiders wait at fixed posts. They appear as someone gets near (never right
  // on top of a player) and stay gone for two minutes after being killed.
  function updateGuards(dt) {
    guardTimer -= dt;
    if (guardTimer > 0) return;
    guardTimer = 1;
    if (debugNoSpawn) return;
    var alive = targetList().filter(function (t) { return !(t.dead > 0); });
    function post(id, gp, type, minD, maxD) {
      if ((guardReady[id] || 0) > gameTime || enemies.some(function (e) { return e.guard === id; })) return;
      var near = Infinity;
      alive.forEach(function (t) { near = Math.min(near, Math.hypot((t.x + t.w / 2) / TS - gp[0], (t.y + t.h / 2) / TS - gp[1])); });
      if (near < minD || near > maxD) return;
      var e = spawnEnemy(type, gp[0], gp[1]);
      if (e) { e.guard = id; if (type === 'skeleton') e.hp = e.maxHp = Math.round(e.maxHp * 1.25); }
    }
    var D = world.dungeon;
    if (D && Array.isArray(D.guards)) D.guards.forEach(function (gp, i) { post(i + 1, gp, 'skeleton', 13, 52); });
    (world.dens || []).forEach(function (d, n) { d.posts.forEach(function (gp, i) { post(1000 + n * 10 + i, gp, 'spider', 9, 40); }); });
  }

  function enemyAt(x, y) {
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (x >= e.x - 4 && x <= e.x + e.w + 4 && y >= e.y - 6 && y <= e.y + e.h + 4) return e;
    }
    if (boss && boss.tele <= 0 && x >= boss.x - 4 && x <= boss.x + boss.w + 4 && y >= boss.y - 12 && y <= boss.y + boss.h + 4) return boss;
    if (eye && !eye.leaving && eyeHitAt(x, y, 24)) return eye;
    return null;
  }
  function enemyInFront() {
    var p = player, cx = p.x + p.w / 2 + p.face * 14, cy = p.y + p.h / 2;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (Math.abs(e.x + e.w / 2 - cx) < 18 && Math.abs(e.y + e.h / 2 - cy) < 22) return e;
    }
    if (boss && boss.tele <= 0 && Math.abs(boss.x + boss.w / 2 - cx) < boss.w / 2 + 10 && Math.abs(boss.y + boss.h / 2 - cy) < boss.h / 2 + 16) return boss;
    if (eye && !eye.leaving && Math.abs(eye.x + eye.w / 2 - cx) < eye.w / 2 + 8 && Math.abs(eye.y + eye.h / 2 - cy) < eye.h / 2 + 12) return eye;
    return null;
  }

  function hitEnemy(e) {
    var s = sword();
    attackCd = s.cd;
    swordShot();
    damageEnemy(e, s.damage + Math.floor(Math.random() * 3), (e.x + e.w / 2) < (player.x + player.w / 2) ? -1 : 1, false, s.kb);
  }

  // kb: knockback multiplier (1 = a normal hit)
  function damageEnemy(e, dmg, dir, freeze, kb) {
    kb = kb === undefined ? 1 : kb;
    if (!remoteAction && !netGiveTo) dmg = formDamage(myDamage(dmg));  // Frenzy only boosts the local player's own hits
    if (isClient()) {                                      // the host owns monster health: report the hit, show feedback
      netSend({ t: 'hit', id: e === boss ? 'king' : e === eye ? 'eye' : e.id, dmg: dmg, dir: dir, fr: freeze ? 1 : 0, kb: Math.round(kb * 10) / 10 });
      e.flash = 0.12; e.showHp = 2.5;
      if (freeze && e !== boss && e !== eye) e.frozen = 2.5;
      sfx('hit');
      popups.push({ text: '-' + dmg, color: e === boss || e === eye ? '#ffd84a' : '#ffffff', wx: e.x + e.w / 2, wy: e.y - 4, t: 0.7 });
      return;
    }
    if (e === boss) { if (kb > 1.5) shove(boss, dir, kb * 40); damageBoss(dmg); return; }
    if (e === eye) { if (kb > 1.5 && !(eye.dashT > 0)) shove(eye, dir, kb * 45); damageEye(dmg); return; }
    if (e.trial) { hurtFoe(e, dmg, dir, kb); return; }
    if (freeze) e.frozen = 2.5;
    e.hp -= dmg; e.flash = 0.12; e.showHp = 2.5;
    var heavy = e.type === 'skeleton' || e.type === 'zombie';
    var lift = Math.min(kb, 1.8);
    e.vx = dir * (heavy ? 140 : 170) * kb; e.vy = (heavy ? -150 : -200) * lift; e.onGround = false;
    e.timer = Math.max(e.timer, 0.5); e.knock = 0.3 * Math.max(1, lift);
    sfx(dmg >= 25 ? 'heavy' : 'hit');
    popups.push({ text: '-' + dmg, color: '#ffffff', wx: e.x + e.w / 2, wy: e.y - 4, t: 0.7 });
    if (e.hp <= 0) killEnemy(e);
  }
  function shove(b, dir, v) { b.vx = clamp(b.vx + dir * v, -420, 420); }
  function enemyColor(e) {
    if (e.type === 'spider') return '#54496a';
    if (e.type === 'nighteye') return '#f2ede6';
    if (e.type === 'crawler') return '#7a74a8';
    if (e.type === 'drifter') return '#c89aff';
    if (e.type === 'skeleton') return '#e8e4d4';
    if (e.type === 'zombie') return '#6fae5a';
    return e.kind === 'blue' ? '#5aa0ff' : e.kind === 'red' ? '#ff6b6b' : '#5fd35f';
  }
  function rint(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

  function killEnemy(e) {
    var i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
    if (e.guard) guardReady[e.guard] = gameTime + 120;
    dust(e.x + e.w / 2, e.y + e.h / 2, enemyColor(e), 14);
    noteSlain(slainKey(e));
    if (e.type === 'spider') { give('spiderweb', rint(1, 2)); give('coin', rint(2, 5)); sfx('squish'); }
    else if (e.type === 'nighteye') { if (Math.random() < 0.75) give('lens', Math.random() < 0.25 ? 2 : 1); give('coin', rint(1, 3)); sfx('squish'); }
    else if (e.type === 'skeleton') { give('coin', rint(4, 10)); give('bone', rint(1, 3)); sfx('bones'); }
    else if (e.type === 'zombie') { give('coin', rint(2, 6)); sfx('hurt'); }
    else if (e.type === 'crawler') { give('coin', rint(4, 9)); if (Math.random() < 0.6) give('stardust', 1); if (Math.random() < 0.4) give('moonstone', 1); sfx('bones'); }
    else if (e.type === 'drifter') { give('coin', rint(3, 7)); give('stardust', rint(1, 2)); sfx('squish'); }
    else {
      give('gel', 1 + (Math.random() < 0.5 ? 1 : 0) + diff().gel + (e.kind === 'red' ? 1 : 0));
      if (Math.random() < 0.6) give('coin', e.kind === 'red' ? rint(2, 4) : e.kind === 'blue' ? rint(1, 3) : 1);
      sfx('squish');
    }
    // Enough slimes killed on a surface night may wake the Slime King.
    if (daylight < 0.35 && !world.moon && !isUnderground() && !e.minion) {
      world.nightKills = (world.nightKills | 0) + 1;
      if (!boss && world.kingNight !== world.day && world.nightKills >= 10 && Math.random() < (world.difficulty === 'expert' ? 0.25 : 0.15)) {
        if (summonBoss(false)) world.kingNight = world.day;
      }
    }
  }

  // ===================================================================
  // Arrows
  // ===================================================================
  function aimFrom(sx, sy, wx, wy, speed) {
    var dx = wx - sx, dy = wy - sy, d = Math.sqrt(dx * dx + dy * dy) || 1;
    return { vx: dx / d * speed, vy: dy / d * speed };
  }
  function shootArrow(wx, wy) {
    var p = player, b = ITEMS.bow;
    var sx = p.x + p.w / 2 + p.face * 4, sy = p.y + 11, v = aimFrom(sx, sy, wx, wy, b.speed);
    var s0 = { type: 'arrow', x: sx, y: sy, vx: v.vx, vy: v.vy, life: 3 };
    shots.push(s0); netShot(s0); launchOrb(wx, wy);
    take('arrow', 1);
    attackCd = b.cd;
    sfx('shoot');
  }
  // Starfury / Frost Blade: every swing launches a glowing projectile (short cooldown).
  function swordShot() {
    var s = sword(), p = player;
    if (!s.proj || projCd > 0) return;
    projCd = 0.55;
    var m = mouseWorld(), sx = p.x + p.w / 2, sy = p.y + 10, v = aimFrom(sx, sy, m.x, m.y, s.proj === 'star' ? 430 : 480);
    var s1 = { type: s.proj, x: sx, y: sy, vx: v.vx, vy: v.vy, life: 1.1, pierce: s.proj === 'star' ? 2 : 0, hitList: [], spin: 0 };
    shots.push(s1); netShot(s1); launchOrb(m.x, m.y);
    sfx(s.proj === 'star' ? 'star' : 'frost');
  }
  function castMagic(id, wx, wy) {
    if (!ITEMS[id].beam) { castSpark(wx, wy); return; }
    var p = player, w = ITEMS[id];                         // Optic Staff: fast piercing eye laser
    var sx = p.x + p.w / 2 + p.face * 6, sy = p.y + 9, v = aimFrom(sx, sy, wx, wy, 950);
    p.mana -= w.mana; p.manaWait = 0.7; attackCd = w.cd;
    var s = { type: 'laser', x: sx, y: sy, sx: sx, sy: sy, vx: v.vx, vy: v.vy, life: 0.5, pierce: 5, hitList: [] };
    shots.push(s);
    netShot(s); launchOrb(wx, wy);
    sfx('laser');
  }
  function castSpark(wx, wy) {
    var p = player, w = ITEMS.wand_sparking;
    var sx = p.x + p.w / 2 + p.face * 6, sy = p.y + 9, v = aimFrom(sx, sy, wx, wy, 380);
    p.mana -= w.mana; p.manaWait = 0.7; attackCd = w.cd;
    var s2 = { type: 'spark', x: sx, y: sy, vx: v.vx, vy: v.vy, life: 1.6, bounces: 0 };
    shots.push(s2); netShot(s2); launchOrb(wx, wy);
    sfx('spark');
  }
  function throwBomb(wx, wy) {
    var p = player, sx = p.x + p.w / 2, sy = p.y + 8, dist = Math.sqrt((wx - sx) * (wx - sx) + (wy - sy) * (wy - sy));
    var v = aimFrom(sx, sy, wx, wy, clamp(dist * 2.3, 150, 380));        // farther aim = harder throw
    if (isClient()) netSend({ t: 'throw', x: sx, y: sy, vx: v.vx, vy: v.vy - 90 });   // bombs are simulated by the host
    else shots.push({ type: 'bomb', x: sx, y: sy, vx: v.vx, vy: v.vy - 90, fuse: 2, life: 99, spin: 0, owner: 'h' });
    launchOrb(wx, wy);
    take('bomb', 1);
    attackCd = 0.6;
    sfx('swing');
  }
  function throwShuriken(wx, wy) {
    var p = player, S = ITEMS.shuriken, sx = p.x + p.w / 2 + p.face * 4, sy = p.y + 10, v = aimFrom(sx, sy, wx, wy, S.speed);
    var s = { type: 'shuriken', x: sx, y: sy, vx: v.vx, vy: v.vy, life: 2, age: 0, spin: 0 };
    shots.push(s); netShot(s); launchOrb(wx, wy);
    take('shuriken', 1);
    attackCd = S.cd;
    sfx('throw');
  }
  // Rubber Fists: the shot stores a direction and a stretch length, and always stays attached to its owner.
  var FIST_ITEM = { fist: 'rubber_fist', fist2: 'gear2_fist' };
  function punch(it, wx, wy) {
    var p = player, v = aimFrom(p.x + p.w / 2, p.y + 11, wx, wy, 1000);
    var s = makeFist(it.shot, p.x + p.w / 2, p.y + 11, v.vx / 1000, v.vy / 1000);
    s.vx = v.vx; s.vy = v.vy;
    shots.push(s); netShot(s);
    attackCd = it.cd;
    sfx(it.shot === 'fist2' ? 'punch2' : 'punch');
  }
  function makeFist(type, x, y, dx, dy) {
    return { type: type, x: x, y: y, ox: x, oy: y, dx: dx, dy: dy, len: 0, back: false, r: 7, hitList: [], pierce: ITEMS[FIST_ITEM[type]].pierce || 0, life: 2 };
  }
  function shotOwner(a) { return a.visual ? remotes[a.from] : player; }
  // Returns true when the fist is home again.
  function updateFist(a, dt) {
    var it = ITEMS[FIST_ITEM[a.type]], o = shotOwner(a);
    a.life -= dt;
    if (!o || o.dead > 0 || a.life <= 0) return true;
    a.ox = (a.visual ? o.dx : o.x) + o.w / 2; a.oy = (a.visual ? o.dy : o.y) + 11;
    if (a.back) a.len -= it.speed * 1.2 * dt;
    else {
      var go = it.speed * dt, n = Math.max(1, Math.ceil(go / 4)), dir = a.dx < 0 ? -1 : 1;
      for (var k = 0; k < n && !a.back; k++) {
        a.len += go / n;
        a.x = a.ox + a.dx * a.len; a.y = a.oy + a.dy * a.len;
        var hit = a.visual ? null : shotTarget(a);
        if (hit) {
          damageEnemy(hit, it.damage + rint(0, 3), dir, false, it.kb);
          dust(a.x, a.y, '#ffffff', 5);
          a.hitList.push(hit);
          if (a.pierce > 0) a.pierce--; else a.back = true;
        } else if (!a.visual && world.friendlyFire && online()) {
          var rp = remoteHit(a);
          if (rp) { pvpHit(rp, it.damage, dir); a.hitList.push(rp); a.back = true; }
        }
        if (a.len >= it.range) a.back = true;
        else if (solidAt(Math.floor(a.x / TS), Math.floor(a.y / TS))) { a.back = true; dust(a.x - a.dx * 4, a.y - a.dy * 4, '#d8d8e0', 3); }
      }
    }
    a.len = Math.max(0, a.len);
    a.x = a.ox + a.dx * a.len; a.y = a.oy + a.dy * a.len;
    if (a.type === 'fist2' && Math.random() < 0.8) { var at = a.len * Math.random(); steam(a.ox + a.dx * at, a.oy + a.dy * at); }
    return a.back && a.len <= 0;
  }
  function steam(x, y) {
    if (particles.length < 260) particles.push({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 40, g: -90,
      life: 0.35 + Math.random() * 0.35, color: Math.random() < 0.5 ? '#ffd0da' : '#ffffff', s: Math.random() < 0.6 ? 2 : 1 });
  }
  // Rasengan: a spinning sphere held in front of you that grinds everything it touches, then bursts.
  var RASEN_R = 36, RASEN_TIME = 0.5, RASEN_TICK = 0.085;
  function castRasengan(wx, wy) {
    var p = player, it = ITEMS.rasengan, v = aimFrom(p.x + p.w / 2, p.y + 12, wx, wy, 100);
    p.mana -= it.mana; p.manaWait = 0.9; attackCd = it.cd;
    var s = { type: 'rasengan', x: p.x + p.w / 2, y: p.y + 12, vx: v.vx, vy: v.vy, dx: v.vx / 100, dy: v.vy / 100, life: RASEN_TIME, tick: 0, spin: 0, pvp: false };
    shots.push(s); netShot(s);
    sfx('rasengan');
  }
  function updateRasengan(a, dt) {
    var o = shotOwner(a);
    a.life -= dt; a.spin += dt * 22;
    if (!o || o.dead > 0) return true;
    if (!a.visual && mouse.inside) { var m = mouseWorld(), v = aimFrom(o.x + o.w / 2, o.y + 12, m.x, m.y, 1); a.dx = v.vx; a.dy = v.vy; }   // follows your aim
    a.x = (a.visual ? o.dx : o.x) + o.w / 2 + a.dx * 26; a.y = (a.visual ? o.dy : o.y) + 12 + a.dy * 26;
    if (particles.length < 260) {
      var an = Math.random() * Math.PI * 2;
      particles.push({ x: a.x + Math.cos(an) * 16, y: a.y + Math.sin(an) * 16, vx: -Math.sin(an) * 160, vy: Math.cos(an) * 160, g: 0, life: 0.2, color: Math.random() < 0.5 ? '#8fd8ff' : '#ffffff', s: 1 });
    }
    var last = a.life <= 0;
    a.tick -= dt;
    if (!a.visual && (a.tick <= 0 || last)) {
      a.tick = RASEN_TICK;
      var dir = a.dx < 0 ? -1 : 1, list = enemies.slice();
      if (boss && boss.tele <= 0) list.push(boss);
      if (eye && !eye.leaving) list.push(eye);
      list.forEach(function (e) {
        var nx = clamp(a.x, e.x, e.x + e.w) - a.x, ny = clamp(a.y, e.y, e.y + e.h) - a.y;
        if (nx * nx + ny * ny <= RASEN_R * RASEN_R) damageEnemy(e, ITEMS.rasengan.damage + rint(0, 3) + (last ? 8 : 0), dir, false, last ? 3.4 : 0.2);
      });
      if (!a.pvp && world.friendlyFire && online()) for (var id in remotes) {
        var r = remotes[id];
        if (!r.dead && Math.hypot(r.dx + 6 - a.x, r.dy + 15 - a.y) < RASEN_R) { a.pvp = true; pvpHit(r, 45, dir); }
      }
    }
    if (last) {
      flashes.push({ x: a.x, y: a.y, t: 0.22, color: '#9fe0ff' });
      dust(a.x, a.y, '#8fd8ff', 14); dust(a.x, a.y, '#ffffff', 8);
      if (!a.visual) { shake = Math.max(shake, 5); sfx('burst'); }
    }
    return last;
  }
  // Move a point projectile, bouncing off tiles. Returns true if it bounced.
  var beams = [];
  function endBeam(a) { if (a.type === 'laser' && a.sx !== undefined) beams.push({ x1: a.sx, y1: a.sy, x2: a.x, y2: a.y, t: 0.2 }); }
  function drawBeam(x1, y1, x2, y2, alpha) {
    g.globalAlpha = alpha;
    g.strokeStyle = 'rgba(255,60,95,0.45)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = '#ff5d73'; g.lineWidth = 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = '#fff0f3'; g.lineWidth = 1; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.globalAlpha = 1;
  }
  function bounceMove(a, dt, damp) {
    var bounced = false, nx = a.x + a.vx * dt;
    if (solidAt(Math.floor(nx / TS), Math.floor(a.y / TS))) { a.vx = -a.vx * damp; bounced = true; } else a.x = nx;
    var ny = a.y + a.vy * dt;
    if (solidAt(Math.floor(a.x / TS), Math.floor(ny / TS))) {
      a.ground = a.vy > 0;
      a.vy = -a.vy * damp;
      if (Math.abs(a.vy) < 40) a.vy = 0;
      bounced = true;
    } else { a.y = ny; a.ground = false; }
    return bounced;
  }
  function sweepLaser(a, dt) {
    var n = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy) * dt / 4)), stx = a.vx * dt / n, sty = a.vy * dt / n, dir = a.vx < 0 ? -1 : 1;
    a.life -= dt;
    for (var k = 0; k < n; k++) {
      a.x += stx; a.y += sty;
      if (a.y > H * TS || a.y < 0 || solidAt(Math.floor(a.x / TS), Math.floor(a.y / TS))) { dust(a.x - stx, a.y - sty, '#ffd84a', 4); return true; }
      var hit;
      while ((hit = shotTarget(a))) {
        damageEnemy(hit, SHOT_DMG.laser(), dir, false);
        if (a.pierce > 0) { a.pierce--; a.hitList.push(hit); } else return true;
      }
      if (world.friendlyFire && online()) {
        var rp = remoteHit(a);
        if (rp) { pvpHit(rp, SHOT_DMG.laser(), dir); if (a.pierce > 0) { a.pierce--; a.hitList.push(rp); } else return true; }
      }
    }
    return a.life <= 0;
  }
  function shotTarget(a) {
    for (var e = 0; e < enemies.length; e++) {
      var en = enemies[e];
      if (a.hitList && a.hitList.indexOf(en) >= 0) continue;
      var m = a.r || 3;
      if (a.x >= en.x - m && a.x <= en.x + en.w + m && a.y >= en.y - m && a.y <= en.y + en.h + m) return en;
    }
    if (boss && boss.tele <= 0 && (!a.hitList || a.hitList.indexOf(boss) < 0) && a.x >= boss.x && a.x <= boss.x + boss.w && a.y >= boss.y - 4 && a.y <= boss.y + boss.h) return boss;
    if (eye && !eye.leaving && (!a.hitList || a.hitList.indexOf(eye) < 0) && eyeHitAt(a.x, a.y, 22)) return eye;   // round hitbox = the drawn eye + margin
    return null;
  }
  var SHOT_DMG = { tso: function () { return 20 + rint(0, 4); }, shuriken: function () { return ITEMS.shuriken.damage + rint(0, 2); }, arrow: function () { return ITEMS.bow.damage + rint(0, 2); }, star: function () { return 16 + rint(0, 3); },
                   frost: function () { return 14 + rint(0, 3); }, laser: function () { return ITEMS.optic_staff.damage + rint(0, 6); }, spark: function () { return ITEMS.wand_sparking.damage + rint(0, 2); } };
  function updateShots(dt) {
    for (var i = shots.length - 1; i >= 0; i--) {
      var a = shots[i];
      if (a.hostile) { if (updateHostile(a, dt)) shots.splice(i, 1); continue; }      // boss shots: pass through tiles, hurt the local player
      if (a.netBomb) continue;                             // guests just draw the host's bombs
      if (FIST_ITEM[a.type]) { if (updateFist(a, dt)) shots.splice(i, 1); continue; }
      if (a.type === 'rasengan') { if (updateRasengan(a, dt)) shots.splice(i, 1); continue; }
      if (a.type === 'tult' || a.type === 'tblast') { if (a.type === 'tult' ? updateUlt(a, dt) : updateBlast(a, dt)) shots.splice(i, 1); continue; }
      if (a.type === 'bomb') {
        a.vy = Math.min(a.vy + 900 * dt, MAX_FALL);
        bounceMove(a, dt, 0.35);
        if (a.ground) a.vx *= Math.max(0, 1 - 9 * dt);
        a.spin += a.vx * dt * 0.08;
        a.fuse -= dt;
        if (Math.random() < 0.3) dust(a.x + 3, a.y - 6, '#ffd84a', 1);
        if (a.fuse <= 0 || a.y > H * TS) { shots.splice(i, 1); explode(a.x, a.y, a.owner || 'h'); }
        continue;
      }
      if (a.type === 'laser' && !a.visual) {               // swept in 4px steps so crowds and point-blank enemies all get hit
        if (sweepLaser(a, dt)) { endBeam(a); shots.splice(i, 1); }
        continue;
      }
      if (a.type === 'spark') {
        a.vy = Math.min(a.vy + 420 * dt, MAX_FALL);
        if (bounceMove(a, dt, 0.72)) a.bounces++;
        if (Math.random() < 0.5) dust(a.x, a.y, Math.random() < 0.5 ? '#ffb340' : '#ff5a3d', 1);
      } else {
        if (a.type === 'arrow') a.vy = Math.min(a.vy + 520 * dt, MAX_FALL);
        else if (a.type === 'shuriken') { a.age += dt; if (a.age > 0.22) a.vy = Math.min(a.vy + 420 * dt, MAX_FALL); }   // flat at first, then drops a little
        a.x += a.vx * dt; a.y += a.vy * dt;
        if (a.spin !== undefined) a.spin += dt * 14;
        if (a.type === 'tso' || a.type === 'tbolt') { if (!a.visual) seek(a, 11, a.type === 'tso' ? 3 : 6, dt); if (Math.random() < 0.5) dust(a.x, a.y, '#b04aff', 1); }
        if (a.type === 'star' && Math.random() < 0.4) dust(a.x, a.y, '#ffd84a', 1);
        if (a.type === 'frost' && Math.random() < 0.4) dust(a.x, a.y, '#bfefff', 1);
      }
      a.life -= dt;
      var hit = a.visual ? null : shotTarget(a);
      if (hit) {
        var dir = a.vx < 0 ? -1 : 1;
        if (a.type === 'tbolt') { dust(a.x, a.y, '#d8b8ff', 8); petHit(hit, 'tails', dir, 'spit'); shots.splice(i, 1); continue; }
        damageEnemy(hit, SHOT_DMG[a.type](), dir, a.type === 'frost');
        if (a.hitList && a.pierce > 0) { a.pierce--; a.hitList.push(hit); }
        else { endBeam(a); shots.splice(i, 1); continue; }
      }
      if (!a.visual && a.type !== 'tbolt' && world.friendlyFire && online()) {   // friendly fire: my shots can hit other players
        var rp = remoteHit(a);
        if (rp) {
          pvpHit(rp, SHOT_DMG[a.type](), a.vx < 0 ? -1 : 1);
          if (a.hitList && a.pierce > 0) { a.pierce--; a.hitList.push(rp); }
          else { shots.splice(i, 1); continue; }
        }
      }
      var dead = a.life <= 0 || a.y > H * TS || (a.type === 'spark' ? a.bounces > 3 : solidAt(Math.floor(a.x / TS), Math.floor(a.y / TS)));
      if (dead) {
        endBeam(a);
        dust(a.x - a.vx * dt, a.y - a.vy * dt, a.type === 'arrow' ? '#c49358' : a.type === 'shuriken' ? '#c3c9d3' : a.type === 'frost' ? '#bfefff' : a.type === 'tso' || a.type === 'tbolt' ? '#b04aff' : '#ffd84a', 4);
        shots.splice(i, 1);
      }
    }
    for (var f = flashes.length - 1; f >= 0; f--) { flashes[f].t -= dt; if (flashes[f].t <= 0) flashes.splice(f, 1); }
    for (var bm = beams.length - 1; bm >= 0; bm--) { beams[bm].t -= dt; if (beams[bm].t <= 0) beams.splice(bm, 1); }
  }

  // Bomb blast: breaks blocks in a ~3-tile radius (not bedrock or chests), hurts everything nearby.
  function explode(x, y, owner) {
    var prevGive = netGiveTo;
    if (isHost() && owner && owner !== 'h') netGiveTo = owner;           // loot from a guest's bomb goes to that guest
    var R = 3.2, cx = Math.floor(x / TS), cy = Math.floor(y / TS), broken = [], cols = {};
    if (!world.trial) for (var ty = cy - 4; ty <= cy + 4; ty++) for (var tx = cx - 4; tx <= cx + 4; tx++) {
      if (tx < 0 || tx >= W || ty < 0 || ty >= H) continue;
      var ddx = tx + 0.5 - x / TS, ddy = ty + 0.5 - y / TS;
      if (ddx * ddx + ddy * ddy > R * R) continue;
      var t = tiles[idx(tx, ty)];
      if (t === AIR || PROPS[t].hard === Infinity || t === DUNGEON_BRICK || t === ROCKET || tileAt(tx, ty - 1) === ROCKET || isChest(t)) continue;
      if (PROPS[t].door) { removeDoor(tx, (t === DOOR_CT || t === DOOR_OT) ? ty : ty - 1); continue; }
      if (PROPS[t].bed) { removeBed(t === BED_L ? tx : tx - 1, ty); continue; }
      tiles[idx(tx, ty)] = AIR;
      markDirty(tx, ty);
      cols[tx] = 1;
      broken.push(tx, ty);
      if (PROPS[t].drop && (t !== LEAVES || Math.random() < 0.25)) give(PROPS[t].drop, 1);
    }
    for (var col in cols) computeSkyColumn(+col);
    for (var b = 0; b < broken.length; b += 2) dropUnsupported(broken[b], broken[b + 1]);
    for (var e = enemies.length - 1; e >= 0; e--) {
      var en = enemies[e], ex = (en.x + en.w / 2 - x) / TS, ey = (en.y + en.h / 2 - y) / TS;
      if (ex * ex + ey * ey <= 16) damageEnemy(en, 45, ex < 0 ? -1 : 1);
    }
    if (boss) {
      var bx = Math.max(0, Math.abs(boss.x + boss.w / 2 - x) - boss.w / 2) / TS, by = Math.max(0, Math.abs(boss.y + boss.h / 2 - y) - boss.h / 2) / TS;
      if (bx * bx + by * by <= 16) damageBoss(netGiveTo ? 45 : myDamage(45));
    }
    if (eye) {
      var qx = (eye.x + eye.w / 2 - x) / TS, qy = (eye.y + eye.h / 2 - y) / TS;
      if (qx * qx + qy * qy <= 20) damageEye(netGiveTo ? 45 : myDamage(45));
    }
    netGiveTo = prevGive;
    var p = player, px = (p.x + p.w / 2 - x) / TS, py = (p.y + p.h / 2 - y) / TS;
    if ((!owner || owner === net.myId || world.friendlyFire) && p.dead <= 0 && px * px + py * py <= 3.5 * 3.5) hurtPlayer(30, x);
    netEvent({ t: 'boom', x: x, y: y, o: owner || 'h' });
    var cs = ['#ffd84a', '#ff7a1a', '#ff5a3d', '#6a6a78', '#3a3a44'];
    for (var k = 0; k < 5; k++) dust(x, y, cs[k], 10);
    flashes.push({ x: x, y: y, t: 0.35 });
    shake = 10;
    sfx('boom');
  }

  // ===================================================================
  // Wandering NPC merchants
  // ===================================================================
  var NPC_INFO = {
    merchant: { name: 'Traveling Merchant', life: 180, arrive: 'A TRAVELING MERCHANT HAS ARRIVED!', leave: 'THE TRAVELING MERCHANT HAS LEFT.',
                greet: 'Rare goods from far away. Coins only!' },
    miner:    { name: 'Miner Skeleton', life: 150, arrive: 'A MINER SKELETON IS NEARBY...', leave: 'THE MINER SKELETON WANDERED OFF.',
                greet: 'Rattle rattle. Need tools for the deep?' }
  };
  // On about one day in four the merchant sets up at the top of the Wizard Tower, with something extra to sell.
  function towerDay() { return !!world.tower && world.day > 1 && hash2((world.seed | 0) + 77, world.day) % 100 < 28; }
  function towerStock() { return [{ id: 'amulet_sparking', n: 1, price: 75 }].concat(makeStock('merchant')); }
  function towerMerchant() {
    var T = world.tower, h = hourOfDay();
    if (!towerDay() || h < 8 || h >= 17) return;
    if (world.towerNote !== world.day) { world.towerNote = world.day; announce('A LIGHT BURNS IN THE WIZARD TOWER TODAY...', 4); }
    if (npcOf('merchant') || world.towerMet === world.day) return;
    if (!targetList().some(function (t) { return !(t.dead > 0) && Math.abs(t.x / TS - T.npc[0]) < 60; })) return;
    var x = T.npc[0] * TS + 2, y = (T.npc[1] + 1) * TS - 30.01;
    if (!rectFree(x, y, 12, 30) || !solidAt(T.npc[0], T.npc[1] + 1)) return;                // someone took the floor away
    world.towerMet = world.day;
    addNpc('merchant', { x: x, y: y }).tower = true;
    var n = npcOf('merchant');
    n.stock = towerStock(); n.life = 260;
    announce('THE TRAVELING MERCHANT IS AT THE WIZARD TOWER!', 4);
    sfx('chime');
  }
  function makeStock(type) {
    if (type === 'merchant') {
      return [{ id: 'wand_sparking', n: 1, price: 60 }, { id: Math.random() < 0.5 ? 'starfury' : 'frost_blade', n: 1, price: 110 },
              { id: 'potion', n: 2, price: 12 }, { id: 'lantern', n: 1, price: 10 }, { id: 'red_brick', n: 25, price: 10 }];
    }
    return [{ id: 'bone_pick', n: 1, price: 75 }, { id: 'torch', n: 12, price: 4 }, { id: 'bomb', n: 5, price: 15 }, { id: 'arrow', n: 25, price: 6 }];
  }
  function npcOf(type) { for (var i = 0; i < npcs.length; i++) if (npcs[i].type === type) return npcs[i]; return null; }
  function npcAt(x, y) {
    for (var i = 0; i < npcs.length; i++) {
      var n = npcs[i];
      if (x >= n.x - 3 && x <= n.x + n.w + 3 && y >= n.y - 3 && y <= n.y + n.h + 2) return n;
    }
    return null;
  }
  // natural: merchants arrive on the surface away from the player; otherwise spawn near (x, y).
  function spawnNpc(type, x, y, natural) {
    if (npcOf(type)) return null;
    var cx = Math.floor(x / TS), spot = null;
    if (type === 'merchant' && natural) {
      for (var d = 12; d <= 30 && !spot; d++) for (var sg = -1; sg <= 1 && !spot; sg += 2) {
        var tx = cx + sg * d;
        if (tx < 3 || tx >= W - 3 || inTower(tx)) continue;
        var fy = skyTop[tx];
        if (fy < H && tileAt(tx, fy - 1) !== WATER && !builtWall(tx, fy - 1) && rectFree(tx * TS + 2, fy * TS - 30.01, 12, 30)) spot = { x: tx * TS + 2, y: fy * TS - 30.01 };
      }
    } else {
      spot = findSpot(12, 30, cx, Math.floor(y / TS) + 1, natural ? 10 : 0, natural ? 24 : 10);
    }
    if (!spot) return null;
    var n = addNpc(type, spot);
    showToast(NPC_INFO[type].arrive, 3.5);
    sfx('chime');
    return n;
  }
  function addNpc(type, spot) {
    var n = { type: type, x: spot.x, y: spot.y, w: 12, h: 30, vx: 0, vy: 0, onGround: false, dropTimer: 0, drawOff: 0,
              face: -1, timer: 1, walk: 0, life: NPC_INFO[type].life, homeX: spot.x, homeY: spot.y, bound: 0, stock: makeStock(type), anim: 0 };
    npcs.push(n);
    return n;
  }
  function naturalNpcs() {
    if (debugNoSpawn || world.moon) return;
    towerMerchant();
    if (player.dead > 0) return;
    var p = player, ptx = clamp(Math.floor((p.x + p.w / 2) / TS), 0, W - 1), pty = Math.floor((p.y + p.h / 2) / TS), h = hourOfDay();
    if (!npcOf('merchant') && world.merchantDay !== world.day && h >= 8 && h < 15 && !isUnderground() && Math.random() < 0.3) {
      if (spawnNpc('merchant', p.x, p.y, true)) world.merchantDay = world.day;
    }
    if (!npcOf('miner') && pty - skyTop[ptx] > 40 && gameTime > minerReadyAt && Math.random() < 0.2) {
      if (spawnNpc('miner', p.x, p.y + p.h - 1, true)) minerReadyAt = gameTime + 300;
    }
  }
  function updateNpcs(dt) {
    npcTimer -= dt;
    if (npcTimer <= 0) { npcTimer = 15; naturalNpcs(); }
    var p = player, pcx = p.x + p.w / 2;
    for (var i = npcs.length - 1; i >= 0; i--) {
      var n = npcs[i], ncx = n.x + n.w / 2;
      n.life -= dt;
      if (n.type === 'merchant' && hourOfDay() >= 19 && n.life > 3) n.life = 3;          // packs up at dusk
      var far = targetList().every(function (t) { return Math.abs(ncx - t.x - 6) > 110 * TS; });       // nobody left to sell to
      if (n.life <= 0 || far || n.y > H * TS) {
        npcs.splice(i, 1);
        if (shopNpc === n) closeShop();
        dust(ncx, n.y + n.h / 2, '#d8d8e0', 10);
        showToast(NPC_INFO[n.type].leave, 3);
        continue;
      }
      if (n.bound > 0) {                                   // caught by a Hanging Rope
        n.bound -= dt; n.vx = 0; n.walk = 0; ropeSparkle(n); moveEntity(n, dt, true);
        if (shopNpc === n) closeShop();
        if (n.bound <= 0) {
          [0, 1].forEach(function (k) {
            if (k && rectFree(n.homeX, n.homeY, n.w, n.h)) { n.x = n.homeX; n.y = n.homeY; n.vy = 0; }
            teleportPuff(n.x + 6, n.y + 15); if (isHost()) netBroadcast({ t: 'fx', x: Math.round(n.x + 6), y: Math.round(n.y + 15) });
          });
          n.bound = 0; announce(NPC_INFO[n.type].name.toUpperCase() + ' IS BACK WHERE THEY STARTED', 2);
        }
        continue;
      }
      var near = Math.abs(ncx - pcx) < 5 * TS && Math.abs(n.y - p.y) < 3 * TS && p.dead <= 0;
      n.timer -= dt;
      if (near || shopNpc === n) {
        n.walk = 0; n.face = pcx < ncx ? -1 : 1;
      } else if (n.timer <= 0) {
        n.timer = 1.5 + Math.random() * 2.5;
        var r = Math.random();
        n.walk = r < 0.35 ? -1 : r < 0.7 ? 1 : 0;
        var roam = (n.tower ? 1 : 6) * TS;
        if (n.x - n.homeX > roam) n.walk = -1;
        if (n.homeX - n.x > roam) n.walk = 1;
      }
      n.vx = approach(n.vx, n.walk * 38, 400 * dt);
      if (n.walk) n.face = n.walk;
      moveEntity(n, dt, true);
      n.anim += Math.abs(n.vx) * dt;
      if (n.onGround && n.walk && n.vx === 0) { n.vy = -380; n.onGround = false; }
    }
  }

  // ===================================================================
  // Slime King
  // ===================================================================
  // Somewhere a w x h body can stand, |dx| tiles from (cx, floorY); null if nothing fits.
  function findSpot(w, h, cx, floorY, minDx, maxDx) {
    for (var d = minDx; d <= maxDx; d++) for (var sgn = -1; sgn <= 1; sgn += 2) {
      var tx = cx + sgn * d;
      if (tx < 3 || tx >= W - 4) continue;
      for (var dy = 0; dy <= 14; dy++) for (var s2 = -1; s2 <= 1; s2 += 2) {
        var fy = floorY + s2 * dy;
        if (fy < 2 || fy >= H || !solidAt(tx, fy) || tileAt(tx, fy - 1) === WATER) continue;
        var x = tx * TS + 8 - w / 2, y = fy * TS - h - 0.01;
        if (rectFree(x, y, w, h)) return { x: x, y: y };
      }
    }
    return null;
  }

  function summonBoss(fromCrown, anchor, close) {
    var A = anchor || player;
    if (boss) { if (fromCrown) notify('THE SLIME KING IS ALREADY HERE', 1.5); return false; }
    if (A.dead > 0) return false;
    var ptx = Math.floor((A.x + A.w / 2) / TS), pfy = Math.floor((A.y + A.h + 1) / TS);
    var spot = close ? (findSpot(46, 32, ptx, pfy, 4, 10) || findSpot(46, 32, ptx, pfy, 11, 22)) : (findSpot(46, 32, ptx, pfy, 10, 22) || findSpot(46, 32, ptx, pfy, 3, 9));
    if (!spot) {
      if (fromCrown) { notify('NOT ENOUGH ROOM FOR THE SLIME KING', 2); sfx('deny'); }
      return false;
    }
    for (var up = 8; up > 0; up--) if (rectFree(spot.x, spot.y - up * TS, 46, 32)) { spot.y -= up * TS; break; }   // drop in from above
    if (fromCrown) take('slime_crown', 1);
    var D = diff(), hp = Math.round(BOSS_HP * D.hp * (1 + 0.5 * (playerCount() - 1)));
    boss = {
      owner: netGiveTo || 'h',
      x: spot.x, y: spot.y, w: 46, h: 32, vx: 0, vy: 0, onGround: false, dropTimer: 0, drawOff: 0,
      hp: hp, maxHp: hp, dmg: 24 * D.dmg, speed: D.speed, state: 'hop', timer: 1.2, hops: 0, big: false,
      flash: 0, face: 1, nextMinion: 0.85, fromCrown: !!fromCrown, tele: 0, checkT: 2.5, lastDist: Infinity, stuckCount: 0
    };
    shake = 5;
    announce('THE SLIME KING HAS AWOKEN!', 3);
    sfx('roar');
    return true;
  }

  function updateBoss(dt) {
    var b = boss, p = nearestTarget(boss.x + boss.w / 2, boss.y + boss.h / 2);
    b.flash -= dt;
    var pcx = p.x + p.w / 2, bcx = b.x + b.w / 2, dx = pcx - bcx, dy = (p.y + p.h) - (b.y + b.h);
    var rage = b.hp < b.maxHp * 0.5 ? 1.35 : 1, sp = b.speed * rage;

    // Teleporting: fade out, reappear near the player.
    if (b.tele > 0) {
      b.tele -= dt;
      if (b.tele <= 0) {
        var spot = findSpot(b.w, b.h, Math.floor(pcx / TS), Math.floor((p.y + p.h + 1) / TS), 5, 14) || findSpot(b.w, b.h, Math.floor(pcx / TS), Math.floor((p.y + p.h + 1) / TS), 1, 4);
        if (spot) { b.x = spot.x; b.y = spot.y; }
        b.vx = b.vy = 0; b.state = 'hop'; b.hops = 0; b.timer = 0.7; b.big = false;
        dust(b.x + b.w / 2, b.y + b.h / 2, '#4a86ff', 24);
      }
      return;
    }
    // Stuck or left behind? Teleport.
    b.checkT -= dt;
    if (b.checkT <= 0) {
      var dist = Math.abs(dx) + Math.abs(dy);
      b.stuckCount = dist > 8 * TS && dist >= b.lastDist - TS ? b.stuckCount + 1 : 0;
      b.lastDist = dist; b.checkT = 2.5;
      if (b.stuckCount >= 2 || dist > 45 * TS) { b.tele = 0.7; b.stuckCount = 0; sfx('tele'); dust(bcx, b.y + b.h / 2, '#4a86ff', 16); return; }
    }

    var wasAir = !b.onGround;
    moveEntity(b, dt, false);
    if (b.y > H * TS) { b.tele = 0.1; return; }
    if (b.onGround) {
      if (wasAir) {
        if (b.big) slam(b);
        b.big = false;
      }
      b.vx = approach(b.vx, 0, 1400 * dt);
      b.timer -= dt;
      if (b.timer <= 0) {
        var dir = dx < 0 ? -1 : 1;
        b.face = dir;
        if (b.state === 'hop') {
          if (b.hops < 3) {
            b.vx = dir * (120 + Math.random() * 60) * sp; b.vy = -(430 + Math.random() * 90);
            b.onGround = false; b.hops++; b.timer = 0.45 / rage;
          } else { b.state = 'crouch'; b.timer = 0.55 / rage; }
        } else {
          var air = 2 * 820 / GRAVITY;                           // roughly how long the big jump lasts
          b.vx = clamp(dx / air, -330, 330); b.vy = -820;
          b.onGround = false; b.big = true; b.state = 'hop'; b.hops = 0; b.timer = 0.75 / rage;
        }
      }
    }
    if (player.dead <= 0 && overlaps(player, b.x + 5, b.y + 8, b.w - 10, b.h - 8)) hurtPlayer(b.dmg, bcx);
  }

  function slam(b) {
    var p = player, bcx = b.x + b.w / 2;
    shake = 9;
    sfx('slam');
    dust(bcx - 16, b.y + b.h - 2, '#4a86ff', 10); dust(bcx + 16, b.y + b.h - 2, '#4a86ff', 10);
    dust(bcx, b.y + b.h - 2, '#8b5a2b', 10);
    netEvent({ t: 'slam', x: bcx, y: b.y + b.h, dmg: b.dmg * 0.75 });
    if (p.dead <= 0 && p.onGround && Math.abs(p.x + p.w / 2 - bcx) < 7 * TS && Math.abs((p.y + p.h) - (b.y + b.h)) < 2 * TS) hurtPlayer(b.dmg * 0.75, bcx);
  }

  function damageBoss(dmg) {
    var b = boss;
    b.hp -= dmg; b.flash = 0.1;
    sfx('hit');
    popups.push({ text: '-' + dmg, color: '#ffd84a', wx: b.x + b.w / 2, wy: b.y - 8, t: 0.8 });
    while (b.hp > 0 && b.hp / b.maxHp < b.nextMinion) { spawnMinions(b); b.nextMinion -= 0.15; }
    if (b.hp <= 0) killBoss();
  }

  function spawnMinions(b) {
    var n = b.hp < b.maxHp * 0.5 ? 3 : 2, fy = Math.floor((b.y + b.h - 1) / TS), cx = Math.floor((b.x + b.w / 2) / TS);
    for (var k = 0; k < n && enemies.length < 16; k++) {
      var e = spawnSlime(cx + (k % 2 ? 1 : -1) * (1 + (k >> 1)), fy, Math.random() < 0.35 ? 'blue' : 'green') || spawnSlime(cx, fy - 1, 'green');
      if (e) { e.minion = true; e.vx = (Math.random() - 0.5) * 300; e.vy = -300 - Math.random() * 150; e.onGround = false; e.timer = 0.8; }
    }
    dust(b.x + b.w / 2, b.y + b.h / 2, '#5fd35f', 12);
  }

  function killBoss() {
    var b = boss, cx = b.x + b.w / 2, cy = b.y + b.h / 2, D = diff();
    boss = null;
    giveAll('gel', 25 + Math.floor(Math.random() * 16) + D.gel * 10);       // every player gets their own loot
    giveAll('iron', 12 + Math.floor(Math.random() * 11));
    giveAll('potion', 3 + Math.floor(Math.random() * 3));
    giveAll('coin', 60 + Math.floor(Math.random() * 31));
    giveAll('royal_gel', 1, true);
    giveAll('trophy', 1);
    if (has('shinobi') && Math.random() < 0.5) giveAll('ninja_armor', 1, true);
    noteSlain('king');
    world.kingKills = (world.kingKills | 0) + 1;
    for (var k = 0; k < 4; k++) dust(cx + (Math.random() - 0.5) * 40, cy + (Math.random() - 0.5) * 20, k % 2 ? '#4a86ff' : '#ffd84a', 16);
    shake = 6;
    sfx('win');
    announce('THE SLIME KING HAS BEEN DEFEATED!', 4);
    saveGame();
  }

  // ===================================================================
  // Watcher Eye (flying night boss)
  // ===================================================================
  function summonEye(fromItem, anchor, force) {
    var A = anchor || player;
    if (eye) { if (fromItem) notify('THE WATCHER EYE IS ALREADY WATCHING', 1.5); return false; }
    if (!force && daylight > 0.35) { if (fromItem) { notify('IT ONLY WORKS AT NIGHT', 1.6); sfx('deny'); } return false; }
    if (A.dead > 0) return false;
    if (fromItem) take('suspicious_eye', 1);
    var D = diff(), hp = Math.round(EYE_HP * D.hp * (1 + 0.6 * (playerCount() - 1)));
    var side = Math.random() < 0.5 ? -1 : 1;
    eye = {
      owner: netGiveTo || 'h', fromItem: !!fromItem, forced: !!force,
      x: clamp(A.x + A.w / 2 + side * 12 * TS - 20, 0, W * TS - 40), y: A.y - 9 * TS, w: 40, h: 40, vx: 0, vy: 0,
      hp: hp, maxHp: hp, phase: 1, state: 'hover', timer: 4, shotT: 1.5, dashes: 0, windup: 0, dashT: 0,
      flash: 0, angle: Math.PI / 2, trans: 0, leaving: false, dmg: 22 * D.dmg, boltDmg: 16 * D.dmg, speed: D.speed
    };
    shake = 5;
    announce('THE WATCHER EYE HAS AWOKEN!', 3);
    sfx('roar');
    return true;
  }

  function fireEyeBolt(e, tx, ty, spread) {
    var ecx = e.x + e.w / 2, ecy = e.y + e.h / 2, ang = Math.atan2(ty - ecy, tx - ecx) + (spread || 0), spd = e.phase === 2 ? 300 : 250;
    var b = { type: 'ebolt', hostile: true, x: ecx + Math.cos(ang) * 18, y: ecy + Math.sin(ang) * 18, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 3.2, dmg: e.boltDmg };
    shots.push(b);
    netEvent({ t: 'eshot', x: b.x, y: b.y, vx: b.vx, vy: b.vy, dmg: b.dmg });
    sfx('bolt');
  }

  function updateEye(dt) {
    var e = eye;
    e.flash -= dt;
    var ecx = e.x + e.w / 2, ecy = e.y + e.h / 2, T = nearestTarget(ecx, ecy);
    var tcx = T.x + T.w / 2, tcy = T.y + T.h / 2, dx = tcx - ecx, dy = tcy - ecy, dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var h = hourOfDay();
    if (!e.leaving && ((!e.forced && daylight >= 1 && h > 6 && h < 18) || !anyAlive())) {   // cheat-summoned eyes ignore dawn
      e.leaving = true;
      if (e.fromItem && anyAlive()) giveTo(e.owner, 'suspicious_eye', 1);
      announce('THE WATCHER EYE RETREATS AT DAWN...', 3);
    }
    if (e.leaving) {                                       // fly up and away
      e.vy = approach(e.vy, -420, 600 * dt); e.vx = approach(e.vx, 0, 300 * dt);
      e.x += e.vx * dt; e.y += e.vy * dt; e.angle = lerpAngle(e.angle, -Math.PI / 2, Math.min(1, dt * 6));
      if (e.y < tcy - 50 * TS || e.y < -40 * TS) eye = null;
      return;
    }
    if (e.trans > 0) {                                     // phase change: spin and tear open
      e.trans -= dt;
      e.angle += dt * 16;
      e.vx = approach(e.vx, 0, 500 * dt); e.vy = approach(e.vy, 0, 500 * dt);
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (Math.random() < 0.7) dust(ecx + (Math.random() - 0.5) * 30, ecy + (Math.random() - 0.5) * 30, Math.random() < 0.5 ? '#e84a5f' : '#f2ede6', 2);
      if (e.trans <= 0) {
        e.phase = 2; e.state = 'hover'; e.timer = 1; e.shotT = 0.6;
        shake = 8;
        announce('THE WATCHER EYE OPENS ITS MAW!', 2.5);
        sfx('roar');
      }
      return;
    }
    var sp = e.speed * (e.phase === 2 ? 1.5 : 1);
    if (e.state === 'hover') {
      var hx = tcx + Math.sin(gameTime * 0.7) * 3.5 * TS, hy = tcy - (e.phase === 2 ? 6 : 8) * TS;
      e.vx = approach(e.vx, clamp((hx - ecx) * 2.2, -240 * sp, 240 * sp), 520 * sp * dt);
      e.vy = approach(e.vy, clamp((hy - ecy) * 2.2, -240 * sp, 240 * sp), 520 * sp * dt);
      e.angle = lerpAngle(e.angle, Math.atan2(dy, dx), Math.min(1, dt * 8));
      e.shotT -= dt;
      if (e.shotT <= 0 && !(T.dead > 0)) {
        if (e.phase === 1) { e.shotT = 1.4; fireEyeBolt(e, tcx, tcy, 0); if (Math.random() < 0.4) { fireEyeBolt(e, tcx, tcy, -0.22); fireEyeBolt(e, tcx, tcy, 0.22); } }
        else { e.shotT = 1.0; fireEyeBolt(e, tcx, tcy, -0.15); fireEyeBolt(e, tcx, tcy, 0.15); }
      }
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'dash'; e.dashes = e.phase === 2 ? 3 : 1; e.windup = e.phase === 2 ? 0.32 : 0.5; }
    } else {
      if (e.windup > 0) {                                  // stop, glare, then charge
        e.windup -= dt;
        e.vx = approach(e.vx, 0, 900 * dt); e.vy = approach(e.vy, 0, 900 * dt);
        e.angle = lerpAngle(e.angle, Math.atan2(dy, dx), Math.min(1, dt * 12));
        if (e.windup <= 0) {
          var dsp = (e.phase === 2 ? 580 : 430) * e.speed;
          e.vx = dx / dist * dsp; e.vy = dy / dist * dsp; e.dashT = e.phase === 2 ? 0.45 : 0.6;
          e.angle = Math.atan2(dy, dx);
          sfx('dash');
        }
      } else {
        e.dashT -= dt;
        if (Math.random() < 0.6) dust(ecx, ecy, e.phase === 2 ? '#e84a5f' : '#f2ede6', 1);
        if (e.dashT <= 0) {
          e.dashes--;
          if (e.dashes > 0) e.windup = 0.22;
          else { e.state = 'hover'; e.timer = e.phase === 2 ? 2.4 : 5; }
        }
      }
    }
    e.x = clamp(e.x + e.vx * dt, 0, W * TS - e.w);
    e.y = clamp(e.y + e.vy * dt, -30 * TS, H * TS - e.h);
    if (dist > 70 * TS) { e.x = clamp(tcx - e.w / 2, 0, W * TS - e.w); e.y = tcy - 14 * TS; e.vx = e.vy = 0; }    // never lose the players
    if (player.dead <= 0 && eyeTouches(e, player)) hurtPlayer(e.phase === 2 ? e.dmg * 1.3 : e.dmg, ecx);
  }
  function eyeHitAt(x, y, r) { var dx = x - (eye.x + eye.w / 2), dy = y - (eye.y + eye.h / 2); return dx * dx + dy * dy <= r * r; }
  function eyeTouches(e, p) {
    var ecx = e.x + e.w / 2, ecy = e.y + e.h / 2, nx = clamp(ecx, p.x, p.x + p.w), ny = clamp(ecy, p.y, p.y + p.h);
    return (nx - ecx) * (nx - ecx) + (ny - ecy) * (ny - ecy) < 17 * 17;
  }
  function damageEye(dmg) {
    var e = eye;
    e.hp -= dmg; e.flash = 0.1;
    sfx('hit');
    popups.push({ text: '-' + dmg, color: '#ffd84a', wx: e.x + e.w / 2, wy: e.y - 6, t: 0.8 });
    if (e.phase === 1 && e.trans <= 0 && e.hp <= e.maxHp / 2) { e.trans = 1.2; e.state = 'hover'; }
    if (e.hp <= 0) killEye();
  }
  function killEye() {
    var e = eye, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    eye = null;
    giveAll('coin', 80 + Math.floor(Math.random() * 41));
    giveAll('potion', 4 + Math.floor(Math.random() * 3));
    giveAll('lens', 3 + Math.floor(Math.random() * 3));
    giveAll('optic_staff', 1, true);
    noteSlain('eye');
    world.eyeKills = (world.eyeKills | 0) + 1;
    for (var k = 0; k < 5; k++) dust(cx + (Math.random() - 0.5) * 40, cy + (Math.random() - 0.5) * 40, k % 2 ? '#e84a5f' : '#f2ede6', 16);
    shake = 6;
    sfx('win');
    announce('THE WATCHER EYE HAS BEEN DEFEATED!', 4);
    saveGame();
  }

  function updateEnemies(dt) {
    var p = player, pcx, pcy, D = diff(), friendly = (inv.royal_gel | 0) > 0;
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (e.trial) { updateFoe(e, dt); continue; }
      var T = nearestTarget(e.x + e.w / 2, e.y + e.h / 2);
      pcx = T.x + T.w / 2; pcy = T.y + T.h / 2; aiAlive = !(T.dead > 0);
      if (Math.abs(e.x - T.x) > 70 * TS || e.y > H * TS || e.gone) { enemies.splice(i, 1); continue; }
      e.flash -= dt; e.showHp -= dt; e.knock -= dt;
      var edt = dt;
      if (e.frozen > 0) { e.frozen -= dt; edt = dt * 0.45; if (Math.random() < 0.15) dust(e.x + e.w / 2, e.y + e.h / 2, '#bfefff', 1); }
      var peaceful = friendly && e.type === 'slime' && T === player;
      if (e.type === 'spider') updateSpider(e, edt, pcx, pcy);
      else if (e.type === 'nighteye' || e.type === 'drifter') updateNightEye(e, edt, pcx, pcy);
      else if (e.type === 'skeleton' || e.type === 'zombie' || e.type === 'crawler') updateWalker(e, edt, pcx);
      else {
        if (e.onGround || e.wet) {
          e.vx = approach(e.vx, 0, (e.wet ? 120 : 900) * edt);
          e.timer -= edt;
          if (e.timer <= 0) {
            var chase = Math.abs(pcx - e.x) < 26 * TS && aiAlive && !peaceful;
            var d = chase ? (pcx < e.x ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
            var sp = D.speed * (e.kind === 'green' ? 1 : 1.15);
            e.face = d;
            e.vx = d * (60 + Math.random() * 70) * sp;
            e.vy = -(260 + Math.random() * 170) * Math.sqrt(sp);
            e.onGround = false;
            e.timer = (0.7 + Math.random() * 1.1) / sp;
          }
        }
        moveEntity(e, edt, false);
      }
      if (!(friendly && e.type === 'slime') && p.dead <= 0 && overlaps(p, e.x + 2, e.y + 2, e.w - 4, e.h - 2)) hurtPlayer(e.dmg, e.x + e.w / 2);
    }
  }

  // Spiders: scuttle at you, climb straight up walls, and pounce from a few tiles away.
  function updateSpider(e, dt, pcx, pcy) {
    var dx = pcx - (e.x + e.w / 2), dy = pcy - (e.y + e.h / 2), chase = Math.abs(dx) < 18 * TS && Math.abs(dy) < 14 * TS && aiAlive;
    e.timer -= dt;
    if (!chase && e.timer <= 0) { e.timer = 1.5 + Math.random() * 2.5; e.walk = Math.random() < 0.35 ? 0 : Math.random() < 0.5 ? -1 : 1; }
    var dir = chase ? (Math.abs(dx) < 5 ? 0 : dx < 0 ? -1 : 1) : e.walk;
    if (dir) e.face = dir;
    if (chase && e.onGround && e.timer <= 0 && e.knock <= 0 && Math.abs(dx) < 6 * TS && Math.abs(dx) > TS && dy > -5 * TS) {
      e.vx = dir * 210; e.vy = -300 - Math.max(0, -dy) * 1.2; e.onGround = false; e.leap = 0.6; e.timer = 1.6 + Math.random() * 0.8;
    }
    e.leap = (e.leap || 0) - dt;
    if (e.knock <= 0 && e.leap <= 0) e.vx = approach(e.vx, dir * e.speed * (chase ? 1 : 0.5), 800 * dt);
    var want = e.vx;
    moveEntity(e, dt, true);
    if (dir && want * dir > 5 && e.vx === 0 && e.knock <= 0) e.vy = -150;        // blocked: climb
    e.anim += (Math.abs(e.vx) + (e.vy < -100 && !e.onGround && e.leap <= 0 ? 90 : 0)) * dt;
  }

  // Night Eyes: swoop toward the player with momentum, bounce off walls, fly off at sunrise.
  function updateNightEye(e, dt, pcx, pcy) {
    e.anim += dt;
    var dx = pcx - (e.x + e.w / 2), dy = pcy - (e.y + e.h / 2);
    var chase = Math.abs(dx) < 35 * TS && Math.abs(dy) < 25 * TS && aiAlive && (daylight < 1 || e.type === 'drifter'), home = daylight >= 1 && e.type !== 'drifter';
    var ax = chase ? (dx < 0 ? -180 : 180) : 0, ay = chase ? (dy < 0 ? -120 : 120) : (home ? -200 : Math.sin(e.anim * 2) * 60);
    if (e.knock <= 0) {
      e.vx = clamp(e.vx + ax * dt, -e.speed, e.speed);
      e.vy = clamp(e.vy + ay * dt, -e.speed * 0.75, e.speed * 0.75);
    }
    var nx = e.x + e.vx * dt;
    if (rectFree(nx, e.y, e.w, e.h)) e.x = nx; else e.vx = -e.vx * 0.6;
    var ny = e.y + e.vy * dt;
    if (rectFree(e.x, ny, e.w, e.h)) e.y = ny; else e.vy = -e.vy * 0.6;
    if (Math.abs(e.vx) > 5) e.face = e.vx < 0 ? -1 : 1;
    if (home && e.y < -4 * TS) e.gone = true;
  }

  function doorAhead(e, dir) {
    var ax = Math.floor((dir > 0 ? e.x + e.w + 2 : e.x - 2) / TS);
    for (var y = Math.floor(e.y / TS); y <= Math.floor((e.y + e.h - 1) / TS); y++) {
      var t = tileAt(ax, y);
      if (t === DOOR_CT || t === DOOR_CB) return { x: ax, y: y };
    }
    return null;
  }

  // Skeletons and zombies: walk toward the player, hop over 2-block walls; zombies knock on doors.
  function updateWalker(e, dt, pcx) {
    var ecx = e.x + e.w / 2, chase = Math.abs(pcx - ecx) < 30 * TS && aiAlive;
    e.timer -= dt;
    if (!chase && e.timer <= 0) { e.timer = 2 + Math.random() * 3; e.walk = Math.random() < 0.5 ? -1 : 1; }
    var dir = chase ? (Math.abs(pcx - ecx) < 4 ? 0 : pcx < ecx ? -1 : 1) : e.walk;
    if (e.knock <= 0) e.vx = approach(e.vx, dir * e.speed, (e.onGround ? 700 : 250) * dt);
    if (dir) e.face = dir;
    moveEntity(e, dt, true);
    e.anim += Math.abs(e.vx) * dt;
    if (dir && e.onGround && e.vx === 0 && e.knock <= 0) {
      var door = doorAhead(e, dir);
      if (door) {
        if (e.type === 'zombie') {
          e.knockT -= dt;
          if (e.knockT <= 0) {
            e.knockT = 1.1;
            if (Math.abs(door.x * TS - player.x) < 30 * TS) {
              sfx('knock'); knockCount++;
              popups.push({ text: 'KNOCK', color: '#ffd84a', wx: door.x * TS + 8, wy: door.y * TS - 2, t: 0.7 });
            }
          }
        }
      } else {
        e.vy = -440; e.onGround = false;
      }
    }
  }

  // ===================================================================
  // Particles
  // ===================================================================
  function dust(x, y, color, n) {
    for (var i = 0; i < n && particles.length < 300; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 140, vy: -Math.random() * 160 - 20,
        life: 0.4 + Math.random() * 0.4, color: color, s: Math.random() < 0.3 ? 2 : 1
      });
    }
  }
  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var q = particles[i];
      q.vy += (q.g === undefined ? 700 : q.g) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
      if (q.life <= 0 || solidAt(Math.floor(q.x / TS), Math.floor(q.y / TS))) particles.splice(i, 1);
    }
    if (!cfg.damage) popups = popups.filter(function (q) { return !q.text || q.text.charAt(0) !== '-'; });
    for (i = popups.length - 1; i >= 0; i--) {
      popups[i].t -= dt;
      if (popups[i].t <= 0) popups.splice(i, 1);
    }
  }

  // ===================================================================
  // Day / night
  // ===================================================================
  function hourOfDay() { return ((world.time / DAY_LENGTH) * 24 + 6) % 24; }
  function daylightAt(h) {
    if (h >= 7 && h < 18) return 1;
    if (h >= 18 && h < 19.5) return 1 - (h - 18) / 1.5;
    if (h >= 4.5 && h < 7) return (h - 4.5) / 2.5;
    return 0;
  }
  function updateDay(dt) {
    var before = hourOfDay();
    world.time = (world.time + dt * gen().day / 100) % DAY_LENGTH;
    var h = hourOfDay();
    if (dt > 0 && before < 6 && h >= 6) { world.day = (world.day || 1) + 1; world.nightKills = 0; showToast('DAY ' + world.day, 2.5); if (player.dead <= 0) award('night'); }
    if (dt > 0 && before < 19.5 && h >= 19.5 && !world.moon) showToast(bloodNight(world.day) ? 'THE MOON RISES RED...' : 'NIGHT FALLS. STAY NEAR THE LIGHT.', 3);
    daylight = daylightAt(h);
    if (!isClient()) setBlood(daylight < 0.35 && bloodNight(world.day));
    if (world.moon) daylight = 1;                          // no weather, no night: just the sun
    sunLevel = Math.round(NIGHT_LIGHT + daylight * (LMAX - NIGHT_LIGHT));
  }
  // Blood Moon: about one night in six, from the third night on. A red sky, and monsters come thicker on the surface.
  function bloodNight(d) { return !isClient() && !world.trial && !world.moon && d >= 3 && hash2((world.seed | 0) + 991, d) % 6 === 0; }
  function setBlood(v) {
    if (world.blood && !v && running && player.dead <= 0) award('blood');
    world.blood = v;
  }
  function clockText() {
    var h = hourOfDay(), hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
    var ampm = hh < 12 ? 'AM' : 'PM', h12 = hh % 12 === 0 ? 12 : hh % 12;
    return 'DAY ' + (world.day || 1) + '  ' + h12 + ':' + (mm < 10 ? '0' : '') + mm + ' ' + ampm;
  }

  // ===================================================================
  // Water: whole tiles that fall, spill over ledges and level out. Only tiles next to a change are looked at, and only
  // the host moves them; everyone else gets the result as ordinary tile updates.
  // ===================================================================
  var waterSet = new Set(), waterT = 0, WATER_STEP = 0.07, WATER_LOOK = 36;
  function wakeWater(tx, ty) {
    for (var d = 0; d < 5; d++) {
      var x = tx + (d === 1 ? 1 : d === 2 ? -1 : 0), y = ty + (d === 3 ? 1 : d === 4 ? -1 : 0);
      if (x >= 0 && x < W && y >= 0 && y < H && tiles[y * W + x] === WATER) waterSet.add(y * W + x);
    }
  }
  function wakeAllWater() {                                // after loading: anything that isn't resting yet
    waterSet.clear();
    for (var i = tiles.indexOf(WATER); i >= 0; i = tiles.indexOf(WATER, i + 1)) {
      var x = i % W;
      if ((i + W < tiles.length && tiles[i + W] === AIR) || (x > 0 && tiles[i - 1] === AIR) || (x < W - 1 && tiles[i + 1] === AIR)) waterSet.add(i);
    }
  }
  function wakeSurface(i) {                                // the rest of a surface only moves once its neighbours have
    for (var s = -1; s <= 1; s += 2) for (var k = 1; k <= WATER_LOOK; k++) {
      var x = i % W + s * k, j = i + s * k;
      if (x < 1 || x > W - 2 || SOLID[tiles[j]]) break;
      if (tiles[j] === WATER) { waterSet.add(j); break; }
    }
  }
  function moveWater(a, b) {
    tiles[a] = AIR; tiles[b] = WATER;
    [a, b].forEach(function (i) {                          // water is drawn live, so its chunk needs no repaint
      if (seen && seen[i]) mapCells.push(i);
      if (net.tileKeys && net.role === 'host') net.tileKeys.add(i);
      wakeWater(i % W, (i / W) | 0); wakeSurface(i);
    });
  }
  function flow(i) {
    var x = i % W, y = (i / W) | 0, s = Math.random() < 0.5 ? -1 : 1, n, j, k, q, top;
    if (y >= H - 1) return false;
    if (tiles[i + W] === AIR) { moveWater(i, i + W); return true; }
    for (n = 0; n < 2; n++, s = -s) {
      if (x + s < 0 || x + s >= W) continue;
      j = i + s;
      if (tiles[j] !== AIR) continue;
      if (tiles[j + W] === AIR) { moveWater(i, j); return true; }                  // over the edge
      if (tiles[i - W] === WATER) {                                                // pushed sideways by the water above
        for (top = i - W; tiles[top - W] === WATER; top -= W);
        moveWater(top, j); return true;
      }
      if (tiles[j + W] === WATER) for (k = 2; k <= WATER_LOOK; k++) {              // on top of lower water: slide to where it can still drop
        q = i + s * k;
        if (x + s * k < 1 || x + s * k > W - 2 || tiles[q] !== AIR) break;
        if (tiles[q + W] === AIR) { moveWater(i, q); return true; }
        if (tiles[q + W] !== WATER) break;
      }
    }
    return false;
  }
  function updateWater(dt) {
    if (!waterSet.size) return;
    waterT -= dt;
    if (waterT > 0) return;
    waterT = WATER_STEP;
    var now = Array.from(waterSet).sort(function (a, b) { return b - a; }), n = 0, i;
    for (i = 0; i < now.length && n < 260; i++) { waterSet.delete(now[i]); if (tiles[now[i]] === WATER && flow(now[i])) n++; }
  }
  function waterAt(x, y) { return tileAt(Math.floor(x / TS), Math.floor(y / TS)) === WATER; }
  function splash(x, y, n) { dust(x, y, '#9cd4ff', n); dust(x, y, '#4a90e0', n >> 1); }
  // Lakes on the surface and pools in the caves. Their own random numbers, so the land for a seed never changes.
  function addWater(seed, keepAway) {
    if (gen().water) {
      var rng = mulberry32(seed ^ 0x3a7e12), want = Math.max(3, Math.round(W / 130)), made = [], tries, i;
      for (tries = 0; tries < 900 && made.length < want; tries++) {                 // the first one is close to the world spawn
        var near = made.length === 0 && tries < 500, w = 16 + Math.floor(rng() * 18), x0 = near ? spawn.x + (rng() < 0.5 ? -1 : 1) * (26 + Math.floor(rng() * 60)) - (w >> 1) : 8 + Math.floor(rng() * (W - w - 16));
        if (digLake(x0, w, 4 + Math.floor(rng() * 4), made, keepAway, tries % 100 > 60 ? 9 : 5)) made.push(x0 + w / 2);
      }
      world.lakes = made.map(Math.round);
      for (i = 0; i < W * 1.1; i++) fillPool(4 + Math.floor(rng() * (W - 8)), Math.floor(surfaceBase + 12 + rng() * (H - surfaceBase - 24)), 1 + Math.floor(rng() * 4), keepAway);
    }
    for (var x = 0; x < W; x++) computeSkyColumn(x);
    world.structs = 4;
  }
  function digLake(x0, w, deep, made, keepAway, cut) {
    var x1 = x0 + w - 1, mid = x0 + w / 2, x, y, t, level;
    if (x0 < 6 || x1 > W - 7 || Math.abs(mid - spawn.x) < w / 2 + 12 || made.some(function (m) { return Math.abs(m - mid) < 46; })) return false;
    if (keepAway && Math.abs(keepAway.x / TS - mid) < w + 20) return false;
    level = Math.max(skyTop[x0 - 1], skyTop[x1 + 1]);
    if (Math.abs(skyTop[x0 - 1] - skyTop[x1 + 1]) > 3) return false;
    for (x = x0 - 2; x <= x1 + 2; x++) {
      t = tiles[idx(x, skyTop[x])];
      if ((t !== GRASS && t !== DIRT && t !== SAND) || skyTop[x] < level - cut || skyTop[x] > level + deep + 2 || inTower(x)) return false;
    }
    if (!untouched(x0 - 4, level - 24, x1 + 4, level + deep + 6)) return false;
    for (y = level - 1; y < level + deep + 5; y++) for (x = x0 - 2; x <= x1 + 2; x++) if (walls[idx(x, y)] > WALL_STONE) return false;
    var trunks = [];
    for (x = x0 - 8; x <= x1 + 8; x++) if (x >= 0 && x < W && tiles[idx(x, skyTop[x] - 1)] === LOG) trunks.push(x);
    function gone(q) { return q >= x0 - 2 && q <= x1 + 2; }
    for (x = Math.max(0, x0 - 5); x <= Math.min(W - 1, x1 + 5); x++) for (y = Math.max(0, level - 26); y < level + deep; y++) {
      var j = idx(x, y), c = tiles[j];
      if (c === LOG && gone(x)) tiles[j] = AIR;
      else if (c === LEAVES) {                              // a crown goes with its own trunk
        var best = null;
        trunks.forEach(function (q) { if (best === null || Math.abs(q - x) < Math.abs(best - x)) best = q; });
        if (best !== null && gone(best)) tiles[j] = AIR;
      }
    }
    for (x = x0; x <= x1; x++) {
      var f = Math.sin(Math.PI * (x - x0 + 0.5) / w), floor = level + Math.max(1, Math.round(deep * Math.pow(f, 0.6)));
      for (y = Math.min(skyTop[x], level); y < floor; y++) { tiles[idx(x, y)] = y < level ? AIR : WATER; walls[idx(x, y)] = 0; }
      for (y = floor; y < level + deep + 3; y++) if (y < floor + 2 || !SOLID[tiles[idx(x, y)]]) tiles[idx(x, y)] = y < floor + 2 ? SAND : DIRT;      // a sealed bed
    }
    [x0 - 2, x0 - 1, x1 + 1, x1 + 2].forEach(function (b) {                         // a sandy shore
      for (y = level; y < level + deep + 3; y++) if (!SOLID[tiles[idx(b, y)]]) tiles[idx(b, y)] = SAND;
      tiles[idx(b, Math.min(skyTop[b], level))] = SAND;
    });
    for (x = x0 - 2; x <= x1 + 2; x++) computeSkyColumn(x);
    return true;
  }
  // Fills the bottom of a cave up to `up` tiles above the floor, if that really holds water.
  function fillPool(x, y, up, keepAway) {
    if (tiles[idx(x, y)] !== AIR) return false;
    while (y < H - 5 && tiles[idx(x, y + 1)] === AIR) y++;
    if (y <= skyTop[x] + 8 || (keepAway && Math.hypot(keepAway.x / TS - x, keepAway.y / TS - y) < 40)) return false;
    var level = y - up + 1, stack = [idx(x, y)], got = {}, cells = [], c, t;
    while (stack.length) {
      c = stack.pop();
      if (got[c]) continue;
      t = tiles[c];
      if (SOLID[t]) continue;
      if (t !== AIR || cells.length > 150 || walls[c] > WALL_STONE || walls[c] === 0 || c >= (H - 4) * W) return false;
      got[c] = 1; cells.push(c);
      stack.push(c - 1, c + 1, c + W);
      if (((c / W) | 0) > level) stack.push(c - W);
    }
    if (cells.length < 6) return false;
    cells.forEach(function (q) { tiles[q] = WATER; });
    return true;
  }
  // Drawn over whoever is in it, under the darkness.
  function drawWater(tx0, ty0, tx1, ty1, ox, oy) {
    tx0 = Math.max(0, tx0); tx1 = Math.min(W - 1, tx1);
    for (var ty = Math.max(1, ty0); ty <= Math.min(H - 1, ty1); ty++) {
      var row = ty * W, py = ty * TS - oy, x = tx0;
      while (x <= tx1) {
        if (tiles[row + x] !== WATER) { x++; continue; }
        var a = x, open = tiles[row + x - W] !== WATER && !SOLID[tiles[row + x - W]];
        while (x <= tx1 && tiles[row + x] === WATER && (tiles[row + x - W] !== WATER && !SOLID[tiles[row + x - W]]) === open) x++;
        var px = a * TS - ox, w = (x - a) * TS, q, wy;
        g.fillStyle = 'rgba(38,104,214,0.5)'; g.fillRect(px, py + (open ? 4 : 0), w, TS - (open ? 4 : 0));
        if (open) for (q = 0; q < w; q += 2) {              // the surface rolls
          wy = py + 2 + Math.round(Math.sin((a * TS + q) * 0.12 + gameTime * 2.2) * 0.8 + Math.sin((a * TS + q) * 0.05 - gameTime * 1.3) * 0.8);
          g.fillStyle = 'rgba(38,104,214,0.5)'; if (wy < py + 4) g.fillRect(px + q, wy, 2, py + 4 - wy);
          g.fillStyle = 'rgba(196,232,255,0.85)'; g.fillRect(px + q, wy, 2, 1);
        } else for (q = a; q < x; q++) if (hash2(q, ty) % 5 === 0) {                  // glints deeper down
          g.fillStyle = 'rgba(160,210,255,0.22)'; g.fillRect(q * TS - ox + Math.round(Math.sin(gameTime + q) * 3) + 4, py + hash2(ty, q) % 12, 6, 1);
        }
      }
    }
  }

  // ---- Breath: 20 seconds under water. On the Moon the spare tank lasts 90, unless you wear a Space Suit.
  function airMax() { return world && world.moon ? 90 : 20; }
  var shelterT = 0, sheltered = false;
  function nearRocket(p) {
    var cx = Math.floor((p.x + 6) / TS), cy = Math.floor((p.y + 15) / TS);
    for (var y = cy - 4; y <= cy + 4; y++) for (var x = cx - 6; x <= cx + 6; x++) if (tileAt(x, y) === ROCKET) return true;
    return false;
  }
  function breathe(p, dt) {
    var M = airMax(), suit = armorId() === 'space_suit', under = waterAt(p.x + 6, p.y + 5), out;
    if (world.trial) { p.air = M; return; }
    if (world.moon) {
      shelterT -= dt;
      if (shelterT <= 0) { shelterT = 0.4; var w = wallAt(Math.floor((p.x + 6) / TS), Math.floor((p.y + 12) / TS)); sheltered = w === WALL_HULL || w === WALL_WOOD || w === WALL_BRICK || nearRocket(p); }
      out = !suit && !sheltered;
    } else out = under && !suit;
    if (p.air === undefined || p.air > M) p.air = M;
    if (!out || cheatOn('god')) { p.air = Math.min(M, p.air + dt * (world.moon ? 30 : 12)); return; }
    var was = p.air;
    p.air = Math.max(0, p.air - dt);
    if (under && Math.random() < dt * 2) particles.push({ x: p.x + 6 + p.face * 4, y: p.y + 6, vx: 0, vy: -30, g: -60, life: 0.7, color: '#c4e8ff', s: 1 });
    if (was > M * 0.25 && p.air <= M * 0.25) { showToast(world.moon ? 'OXYGEN LOW: GET BACK TO THE ROCKET' : 'YOU ARE RUNNING OUT OF AIR', 2.5); sfx('warn'); }
    if (p.air > 0) return;
    p.regenWait = Math.max(p.regenWait, 1); p.hp -= dt * 9;
    if (Math.random() < dt * 3) sfx('deny');
    if (p.hp <= 0) die();
  }

  // ===================================================================
  // Fishing: cast, wait for the float to dip, click. Every player runs their own line.
  // ===================================================================
  var fish = null, FISH_MIN = 14, BITE_TIME = 1.15;
  function rodTip(face, x, y) { return { x: x + 6 + face * 19, y: y + 3 }; }
  function poolSize(tx, ty, most) {
    var stack = [idx(tx, ty)], got = new Set(), c, x;
    while (stack.length && got.size < most) {
      c = stack.pop();
      if (c < 0 || c >= tiles.length || got.has(c) || tiles[c] !== WATER) continue;
      got.add(c); x = c % W;
      if (x > 0) stack.push(c - 1); if (x < W - 1) stack.push(c + 1);
      stack.push(c + W, c - W);
    }
    return got.size;
  }
  function useRod(wx, wy) {
    var p = player;
    if (fish) { if (fish.state === 'bite') landFish(); else sfx('place'); fish = null; return; }
    p.face = wx < p.x + 6 ? -1 : 1;
    var t = rodTip(p.face, p.x, p.y), d = Math.hypot(wx - t.x, wy - t.y), v = aimFrom(t.x, t.y, wx, wy - d * 0.25, clamp(d * 2.5, 130, 430));
    fish = { x: t.x, y: t.y, vx: v.vx, vy: v.vy - 40, state: 'fly', t: 3, nib: 0 };
    sfx('swing');
  }
  function updateFishing(dt) {
    var f = fish, p = player, tx, ty;
    if (!f) return;
    if (heldId() !== 'fishing_rod' || p.dead > 0 || p.bound > 0 || trip || Math.hypot(f.x - p.x, f.y - p.y) > 24 * TS) { fish = null; return; }
    f.t -= dt; f.nib = Math.max(0, f.nib - dt);
    if (f.state === 'fly') {
      f.vy = Math.min(f.vy + gravOf(null) * 0.5 * dt, 500); f.x += f.vx * dt; f.y += f.vy * dt;
      tx = Math.floor(f.x / TS); ty = Math.floor(f.y / TS);
      if (tileAt(tx, ty) === WATER) {
        while (ty > 0 && tileAt(tx, ty - 1) === WATER) ty--;
        f.y = ty * TS + 3; f.x = tx * TS + 8;
        splash(f.x, f.y, 8); sfx('plop');
        if (poolSize(tx, ty, FISH_MIN) < FISH_MIN) { showToast('THIS WATER IS TOO SMALL FOR FISH', 2); fish = null; return; }
        f.state = 'wait'; f.t = 2.5 + Math.random() * 6; f.tx = tx; f.ty = ty;
      } else if (solidAt(tx, ty) || f.t <= 0) { showToast('CAST IT INTO WATER', 1.4); sfx('deny'); fish = null; }
      return;
    }
    if (tileAt(f.tx, f.ty) !== WATER) { fish = null; return; }      // the water ran out
    if (f.state === 'wait') {
      if (Math.random() < dt * 0.35 && f.t > 0.6) { f.nib = 0.22; sfx('nibble'); }
      if (f.t <= 0) { f.state = 'bite'; f.t = BITE_TIME; splash(f.x, f.y, 8); sfx('bite'); popups.push({ text: '!', color: '#ffd84a', wx: f.x, wy: f.y - 10, t: 1 }); }
    } else if (f.t <= 0) { f.state = 'wait'; f.t = 3 + Math.random() * 6; showToast('IT GOT AWAY', 1.2); }
  }
  function rollFish(r, deep, night) {
    if (r < 0.1) return 'old_boot';
    if (r < 0.21) return 'wood_crate';
    if (r < (deep ? 0.28 : 0.25)) return 'iron_crate';
    if (r < (deep ? 0.31 : 0.285)) return 'golden_carp';
    if (r < (deep ? 0.75 : night ? 0.55 : 0.36)) return 'glow_eel';
    return r < 0.74 ? 'bass' : 'trout';
  }
  function landFish(id) {
    id = id || rollFish(Math.random(), isUnderground(), daylight < 0.35);
    give(id, 1);
    if (fish) splash(fish.x, fish.y, 12);
    sfx('catch');
    showToast('YOU CAUGHT ' + (/^[AEIOU]/i.test(ITEMS[id].name) ? 'AN ' : 'A ') + ITEMS[id].name.toUpperCase(), 1.8);
    if (id !== 'old_boot') award('fish');
    if (countsHere()) { prog.fish = (prog.fish | 0) + 1; slainDirty = true; }
    if (id === 'golden_carp') award('carp');
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function openCrate(id) {
    if ((inv[id] | 0) <= 0) return;
    var L;
    take(id, 1);
    if (id === 'golden_carp') L = [['coin', rint(35, 70)]];
    else if (id === 'wood_crate') L = [['coin', rint(8, 20)]].concat(shuffle([['wood', rint(8, 16)], ['torch', rint(5, 9)], ['arrow', rint(10, 20)], ['iron', rint(2, 5)], ['potion', 1], ['cloth', rint(1, 3)], ['bomb', rint(1, 3)], ['rubber', rint(1, 3)]]).slice(0, 2));
    else L = [['coin', rint(25, 60)]].concat(shuffle([['iron', rint(6, 12)], ['potion', rint(1, 3)], ['lens', rint(1, 3)], ['bone', rint(2, 5)], ['tele_potion', rint(1, 2)], ['shuriken', rint(12, 25)], ['cloud', rint(6, 12)]]).slice(0, 3));
    if (id === 'iron_crate' && Math.random() < 0.06) L.push(['amulet_sparking', 1]);
    L.forEach(function (q) { give(q[0], q[1]); });
    sfx(id === 'golden_carp' ? 'coin' : 'craft');
  }
  function drawLine(x, y, face, f, ox, oy, dip) {
    var t = rodTip(face, x, y), x1 = t.x - ox, y1 = t.y - oy, x2 = Math.round(f.x - ox), y2 = Math.round(f.y - oy + dip), sag = Math.min(26, Math.abs(x2 - x1) * 0.18);
    g.strokeStyle = 'rgba(235,240,250,0.75)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag * 0.4, x2, y2 - 3); g.stroke();
    g.fillStyle = '#e8414f'; g.fillRect(x2 - 2, y2 - 4, 4, 3); g.fillStyle = '#ffffff'; g.fillRect(x2 - 2, y2 - 1, 4, 2); g.fillStyle = '#2a2a34'; g.fillRect(x2, y2 - 6, 1, 2);
  }
  function drawFishing(ox, oy) {
    if (fish && player.dead <= 0) drawLine(player.x, player.y + player.drawOff, player.face, fish, ox, oy, fish.state === 'bite' ? 5 + Math.sin(gameTime * 30) : fish.nib > 0 ? 2 : fish.state === 'wait' ? Math.round(Math.sin(gameTime * 2.4)) : 0);
    for (var id in remotes) { var r = remotes[id]; if (r.bob && !r.dead) drawLine(r.dx, r.dy, r.face, r.bob, ox, oy, Math.round(Math.sin(gameTime * 2.4))); }
  }
  // Buckets move one tile of water.
  function scoop(tx, ty) {
    if (tileAt(tx, ty) !== WATER || !inReach(tx * TS + 8, ty * TS + 8)) { showToast('AIM AT WATER NEARBY', 1.2); sfx('deny'); return; }
    take('bucket', 1);
    if (isClient()) netSend({ t: 'scoop', x: tx, y: ty }); else fillBucket(tx, ty);
    sfx('plop');
  }
  function fillBucket(tx, ty) {
    if (tileAt(tx, ty) !== WATER) { give('bucket', 1); return; }
    tiles[idx(tx, ty)] = AIR; markDirty(tx, ty); wakeSurface(idx(tx, ty));
    give('water_bucket', 1);
  }

  // ===================================================================
  // To the Moon and Back! The Moon is a second, smaller map kept in the same save. A launch swaps the two, and everyone
  // in the room rides along, so there is still only one map running at a time.
  // ===================================================================
  var MOON_W = 540, MOON_H = 180, elsewhere = null, trip = null, launchAskT = -99, FUEL = 5;
  var PLACE_KEYS = ['dungeon', 'tower', 'dens', 'mines', 'saplings', 'jukes', 'lakes'];
  function gravOf(e) { return flying(e) ? 0 : GRAVITY * (world && world.moon ? 0.34 : 1) * (e && e.wet ? 0.24 : 1) * (e && e === player && e.vy > 0 && accId() === 'moon_boots' ? 0.55 : 1); }
  function grabPlace(sn) {
    var o = { W: W, H: H, tiles: tiles, walls: walls, skyTop: skyTop, base: surfaceBase, spawn: spawn, chests: chests, seen: sn, bed: bedAt, x: player.x, y: player.y, keys: {} };
    PLACE_KEYS.forEach(function (k) { if (world[k] !== undefined) o.keys[k] = world[k]; });
    return o;
  }
  function putPlace(o) {
    W = o.W; H = o.H; tiles = o.tiles; walls = o.walls; skyTop = o.skyTop; surfaceBase = o.base; spawn = o.spawn; chests = o.chests; bedAt = o.bed || null;
    PLACE_KEYS.forEach(function (k) { if (o.keys[k] !== undefined) world[k] = o.keys[k]; else delete world[k]; });
    if (!world.jukes) world.jukes = {};
    player.x = o.x; player.y = o.y;
  }
  function swapPlaces(sn) {                                 // returns what had been explored over there
    var here = grabPlace(sn), to = !world.moon, was;
    if (!elsewhere) elsewhere = makeMoon(((world.seed | 0) ^ 0x3001) >>> 0);
    putPlace(elsewhere);
    was = elsewhere.seen;
    elsewhere = here;
    if (to) world.moon = true; else delete world.moon;
    return was;
  }
  function arrive(explored) {                               // everything that belonged to the place we left is gone
    clearChunks(); resetMap(explored);
    enemies = []; npcs = []; allies = []; shots = []; particles = []; flashes = []; beams = []; popups = []; boss = eye = null; myPet = null; beast = null;
    mine = null; hook = null; fish = null; guardReady = {}; beds = []; bedT = 0; jukeTime = {};
    closeChest(); closeShop(); closeSide(); setCraftOpen(false);
    waterSet.clear(); if (!isClient()) wakeAllWater();
    player.vx = player.vy = 0; player.air = airMax(); player.drawOff = 0; player.wet = false; cam.ready = false; wasInDungeon = wasInMine = false;
    if (net.tileKeys) net.tileKeys.clear();
    rocketT = 0; findRocket(0);
    updateDay(0);
    if (world.moon) award('moon');
  }
  function rocketSky(x, y) { for (var ty = y - 1; ty >= 0; ty--) for (var tx = x - 1; tx <= x + 1; tx++) if (tx >= 0 && tx < W && solidAt(tx, ty) && tileAt(tx, ty) !== CLOUD && ty < y - (tx === x ? 0 : 1)) return false; return true; }
  function useRocket(x, y) {
    if (trip) return;
    var to = !world.moon, why = '';
    if (isClient()) why = 'ONLY THE HOST CAN LAUNCH. EVERYONE RIDES ALONG';
    else if (!has('moon')) why = 'THIS WORLD WAS MADE WITHOUT THE MOON ADDON';
    else if (boss || eye) why = 'NOT IN THE MIDDLE OF A BOSS FIGHT';
    else if (!rocketSky(x, y)) why = 'THE ROCKET NEEDS OPEN SKY ABOVE IT';
    else if (to && (inv.coal | 0) < FUEL) why = 'THE ROCKET NEEDS ' + FUEL + ' COAL AS FUEL';
    if (why) { showToast(why, 2.5); sfx('deny'); return; }
    if (gameTime - launchAskT > 5) { launchAskT = gameTime; showToast(to ? 'LAUNCH TO THE MOON FOR ' + FUEL + ' COAL? OPEN THE ROCKET AGAIN TO GO' : 'FLY HOME? OPEN THE ROCKET AGAIN TO GO', 4.5); sfx('chime'); return; }
    launchAskT = -99;
    if (to) take('coal', FUEL);
    player.x = x * TS + 2; player.y = (y + 1) * TS - player.h - 0.01;
    startTrip(x * TS + 8, (y + 1) * TS, to);
    netEvent({ t: 'launch', x: x * TS + 8, y: (y + 1) * TS, to: to ? 1 : 0 });
  }
  var TRIP_UP = 3.4, TRIP_DOWN = 3.4;
  function startTrip(x, y, to) {
    setCraftOpen(false); closeChest(); closeShop(); closeSide(); if (cheatsOpen) closeCheats();
    trip = { t: 0, x: x, y: y, to: to, there: false, lift: 0 };
    hook = null; fish = null; mine = null; player.vx = player.vy = 0;
    sfx('launch');
  }
  function spotRocket() {                                  // where the rocket stands in the place we just reached
    for (var r = 0; r < 14; r++) for (var dy = -8; dy <= 8; dy++) for (var s = -1; s <= 1; s += 2) {
      var tx = Math.floor((player.x + 6) / TS) + s * r, ty = Math.floor((player.y + 15) / TS) + dy;
      if (tileAt(tx, ty) === ROCKET) return { x: tx * TS + 8, y: (ty + 1) * TS };
    }
    return { x: player.x + 6, y: player.y + player.h };
  }
  function tripArrived() {
    var r = spotRocket();
    trip.there = true; trip.t = 0; trip.x = r.x; trip.y = r.y;
    sfx('launch');
  }
  function updateTrip(dt) {
    var T = trip, k;
    T.t += dt;
    if (!T.there) {
      T.lift = T.t < 0.9 ? 0 : Math.pow(T.t - 0.9, 2.3) * 70;
      shake = Math.max(shake, 5);
      if (T.t >= TRIP_UP && !isClient()) {                 // a guest waits here until the new map has arrived
        arrive(swapPlaces(seen));
        for (k in net.clients) sendTravel(net.clients[k]);
        tripArrived();
        saveGame();
      }
    } else {
      var q = clamp(1 - T.t / TRIP_DOWN, 0, 1);
      T.lift = q * q * 420; shake = Math.max(shake, q > 0 ? 3 : 0);
      if (T.t >= TRIP_DOWN) {
        trip = null; player.vy = 0; player.invuln = 2;
        for (k = 0; k < 3; k++) dust(T.x + (k - 1) * 14, T.y, world.moon ? '#c8c8d4' : '#b8a888', 10);
        sfx('slam');
        showToast(world.moon ? 'ONE SMALL STEP. THE ROCKET TAKES YOU HOME' : 'WELCOME BACK', 4);
        return;
      }
    }
    for (var n = 0; n < 2 && T.lift > 0; n++) if (particles.length < 260) particles.push({ x: T.x + (Math.random() - 0.5) * 14, y: T.y - T.lift - 2, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120, g: 0, life: 0.35, color: Math.random() < 0.5 ? '#ffd84a' : Math.random() < 0.5 ? '#ff8a2a' : '#b8b8c4', s: 2 });
  }
  function tripFade() {                                    // how dark the screen is
    if (!trip) return 0;
    return trip.there ? clamp(1 - trip.t / 0.7, 0, 1) : clamp((trip.t - TRIP_UP + 0.8) / 0.75, 0, 1);
  }
  function drawRocket(x, y, lift, ox, oy, lit) {
    var px = Math.round(x - ox), py = Math.round(y - oy - lift), q = lit ? 6 + Math.floor(Math.random() * 9) : 0;
    if (lit) { g.fillStyle = '#ff6a2a'; g.fillRect(px - 5, py - 4, 10, q + 5); g.fillStyle = '#ffd84a'; g.fillRect(px - 3, py - 4, 6, q + 1); g.fillStyle = '#ffffff'; g.fillRect(px - 1, py - 4, 2, q - 2); }
    g.drawImage(ROCKET_TEX, px - (ROCKET_TEX.width >> 1), py - ROCKET_TEX.height);
  }
  function sendTravel(c) {
    var parts = mapParts();
    sendConn(c.conn, { t: 'travel', parts: parts.length, w: W, h: H, base: surfaceBase, spawn: spawn, x: player.x, y: player.y, moon: world.moon ? 1 : 0 });
    parts.forEach(function (pt) { sendConn(c.conn, pt); });
    var r = remotes[c.id]; if (r) { r.x = r.dx = player.x; r.y = r.dy = player.y; r.raw = null; }
  }
  function finishTravel() {                                // guest: the other map is here
    var m = net.trip, ts = '', ws = '';
    net.trip = null;
    m.got.forEach(function (pt) { if (pt.k === 'tiles') ts += pt.d; else ws += pt.d; });
    var t = rleDecode(ts, m.w * m.h), wl = rleDecode(ws, m.w * m.h);
    if (!t || !wl) { endSession('The new map didn\'t arrive in one piece. Join again.'); return; }
    keepGuestMap();
    W = m.w; H = m.h; tiles = t; walls = wl; skyTop = new Int16Array(W);
    for (var x = 0; x < W; x++) computeSkyColumn(x);
    surfaceBase = m.base | 0; spawn = { x: m.spawn.x | 0, y: m.spawn.y | 0 };
    world.moon = m.moon ? true : undefined; chests = {}; world.jukes = {}; world.jukeKey = '';
    if (player.dead > 0) resetPlayer();
    player.x = clamp(+m.x || 0, 0, W * TS - 12); player.y = +m.y || 0;
    arrive(guestMap());
    if (!trip) startTrip(player.x + 6, player.y + 30, !!m.moon);
    tripArrived();
  }

  // ---- the Moon itself: dust over grey rock, craters, caves with Moonstone, and what earlier visitors left behind.
  function makeMoon(seed) {
    var back = grabPlace(null), rng = mulberry32(seed), x, y, k, i, n;
    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    W = MOON_W; H = MOON_H; tiles = new Uint8Array(W * H); walls = new Uint8Array(W * H); skyTop = new Int16Array(W); surfaceBase = 72; chests = {};
    var n1 = noise1D(rng, 1 / 70), n2 = noise1D(rng, 1 / 22), surf = new Int16Array(W), mid = W >> 1;
    for (x = 0; x < W; x++) surf[x] = Math.round(surfaceBase + n1(x) * 13 + n2(x) * 4);
    for (k = 0; k < 13; k++) {                             // craters: a bowl with a raised rim
      var cx = ri(14, W - 15), r = ri(6, 17), base = surf[cx];
      if (Math.abs(cx - mid) < r + 14) continue;
      for (x = cx - r - 3; x <= cx + r + 3; x++) if (x >= 0 && x < W) { var d = Math.abs(x - cx) / r; surf[x] = d < 1 ? Math.round(lerp(base + r * 0.55, surf[x], d * d)) : surf[x] - (d < 1.2 ? 2 : 1); }
    }
    for (x = mid - 10; x <= mid + 10; x++) surf[x] = surf[mid];
    for (x = 0; x < W; x++) for (y = surf[x]; y < H; y++) { i = idx(x, y); tiles[i] = y < surf[x] + 4 ? MOON_DUST : MOON_ROCK; if (y > surf[x] + 1) walls[i] = WALL_MOON; }
    function carve(cx, cy, r, keep) { for (var b = Math.floor(cy - r); b <= cy + r; b++) for (var a = Math.floor(cx - r); a <= cx + r; a++) if (a > 1 && a < W - 2 && b > 1 && b < H - 6 && b > surf[a] + keep && (a - cx) * (a - cx) + (b - cy) * (b - cy) <= r * r) tiles[idx(a, b)] = AIR; }
    for (k = 0; k < 62; k++) {
      var wx = ri(8, W - 9), wy = ri(surf[wx] + 10, H - 14), an = rng() * 6.28, wr = 1.4 + rng() * 1.8, len = ri(50, 170);
      for (n = 0; n < len; n++) { carve(wx, wy, wr, 6); an += (rng() - 0.5) * 0.55; wx += Math.cos(an); wy += Math.sin(an) * 0.7; wr = clamp(wr + (rng() - 0.5) * 0.35, 1.3, 4); if (wx < 4 || wx > W - 5 || wy > H - 9) break; }
    }
    [-1, 1].forEach(function (s) {                          // ways down
      for (var q = 0; q < 2; q++) {
        var ex = mid + s * ri(28 + q * 85, 60 + q * 100), ey = surf[ex] - 1, ea = Math.PI / 2 + (rng() - 0.5);
        for (n = 0; n < 46; n++) { carve(ex, ey, 1.9, -3); ea = ea * 0.9 + 0.157 + (rng() - 0.5) * 0.5; ex += Math.cos(ea); ey += Math.sin(ea); }
      }
    });
    function vein(type, least, count) {
      for (var v = 0; v < count; v++) {
        var vx = ri(3, W - 4), vy = ri(surf[vx] + least, H - 7), m = ri(4, 9);
        while (m--) {
          if (vx > 1 && vx < W - 2 && vy < H - 5 && tiles[idx(vx, vy)] === MOON_ROCK) tiles[idx(vx, vy)] = type;
          if (rng() < 0.5) vx += rng() < 0.5 ? -1 : 1; else vy += rng() < 0.5 ? -1 : 1;
        }
      }
    }
    vein(MOONSTONE, 12, 120); vein(IRON, 8, 70); vein(COAL, 5, 34);
    for (x = 0; x < W; x++) for (y = H - 3 - ri(0, 1); y < H; y++) tiles[idx(x, y)] = BEDROCK;
    for (x = 0; x < W; x++) computeSkyColumn(x);
    function chest(tx, ty, kind, loot) { tiles[idx(tx, ty)] = kind; chests[idx(tx, ty)] = loot; }
    function hut(hx, w, h, kind, loot, sunk) {             // a sealed module with a door on the side that faces the landing site
      var left = hx - (w >> 1), fy = skyTop[hx] + sunk, a, b, door = hx < mid ? left + w - 1 : left, out = hx < mid ? 1 : -1, ox, up;
      for (a = left; a < left + w; a++) for (b = fy - h; b <= fy; b++) { var edge = a === left || a === left + w - 1 || b === fy - h || b === fy; tiles[idx(a, b)] = edge ? MOON_PANEL : AIR; walls[idx(a, b)] = WALL_HULL; }
      tiles[idx(door, fy - 2)] = DOOR_CT; tiles[idx(door, fy - 1)] = DOOR_CB;
      for (a = 1; a < 12; a++) {                            // a path out: level at first, then stepping up to the surface
        ox = door + out * a; up = a < 4 ? 0 : a - 3;
        for (b = fy - up - 4; b < fy - up; b++) if (SOLID[tiles[idx(ox, b)]]) tiles[idx(ox, b)] = AIR;
        for (b = fy - up; b < fy + 3; b++) if (a < 4 && !SOLID[tiles[idx(ox, b)]]) tiles[idx(ox, b)] = MOON_DUST;
        if (a > 3 && !SOLID[tiles[idx(ox, fy - up)]]) break;
      }
      for (a = left + 2; a < left + w - 1; a += 6) tiles[idx(a, fy - h + 1)] = LANTERN;
      chest(hx - out * 2, fy - 1, kind, loot);
      return fy;
    }
    hut(mid - ri(64, 88), 11, 6, IRON_CHEST, { coin: ri(40, 90), moonstone: ri(4, 8), potion: 3, torch: 12 }, 0);
    hut(mid + ri(70, 100), 11, 6, IRON_CHEST, { coin: ri(40, 90), stardust: ri(3, 6), iron: ri(8, 16), tele_potion: 2 }, 0);
    var bx = mid + (rng() < 0.5 ? -1 : 1) * ri(150, 205), fy = hut(bx, 27, 8, DUNGEON_CHEST, { coin: ri(140, 220), moonstone: ri(14, 22), stardust: ri(10, 16), lunar_blade: 1, potion: 5 }, 3);
    chest(bx + (bx < mid ? -7 : 7), fy - 1, IRON_CHEST, { moon_panel: 60, lantern: 4, rubber: 8, coal: 20 });
    for (k = 0, n = 0; k < 900 && n < 7; k++) {            // supply drops down in the caves
      x = ri(6, W - 7); y = ri(surf[x] + 18, H - 9);
      if (tiles[idx(x, y)] !== AIR || tiles[idx(x, y - 1)] !== AIR || !SOLID[tiles[idx(x, y + 1)]]) continue;
      chest(x, y, CHEST, { coin: ri(20, 50), moonstone: ri(2, 6), stardust: ri(1, 4), torch: ri(5, 10) }); n++;
    }
    for (x = 0; x < W; x++) computeSkyColumn(x);
    spawn = { x: mid, y: skyTop[mid] };
    tiles[idx(mid + 4, skyTop[mid + 4] - 1)] = ROCKET;
    var o = { W: W, H: H, tiles: tiles, walls: walls, skyTop: skyTop, base: surfaceBase, spawn: spawn, chests: chests, seen: null, bed: null, x: (mid + 4) * TS + 2, y: skyTop[mid + 4] * TS - 30.01, keys: { dens: [], mines: [], jukes: {} } };
    putPlace(back);
    return o;
  }
  function packMoon(o) {
    return { w: o.W, h: o.H, tiles: rleEncode(o.tiles), walls: rleEncode(o.walls), seen: o.seen ? rleEncode(o.seen) : null, base: o.base, spawn: o.spawn, chests: o.chests, bed: o.bed, x: o.x, y: o.y, jukes: o.keys.jukes || {}, saplings: o.keys.saplings, here: world.moon ? 1 : 0 };
  }
  function cleanMoon(d) {                                  // from a save or an uploaded file: null if anything is off
    if (!d || typeof d !== 'object' || d.w !== MOON_W || d.h !== MOON_H) return null;
    var n = d.w * d.h, t = typeof d.tiles === 'string' && rleDecode(d.tiles, n), wl = typeof d.walls === 'string' && rleDecode(d.walls, n), i, o;
    if (!t || !wl || !d.spawn || !isFinite(d.spawn.x) || !isFinite(d.spawn.y)) return null;
    for (i = 0; i < n; i++) if (t[i] >= PROPS.length || wl[i] >= WALL_N) return null;
    if (t.indexOf(ROCKET) < 0) return null;                // there must always be a way home
    o = { W: d.w, H: d.h, tiles: t, walls: wl, skyTop: new Int16Array(d.w), base: num(d.base, 1, d.h - 1, 72) | 0, spawn: { x: num(+d.spawn.x, 2, d.w - 3, 270) | 0, y: num(+d.spawn.y, 1, d.h - 1, 72) | 0 }, chests: {},
          seen: typeof d.seen === 'string' ? rleDecode(d.seen, n) : null, bed: cleanBed(d.bed), x: num(d.x, 0, d.w * TS - 12, 270 * TS), y: num(d.y, 0, d.h * TS - 31, 40 * TS), keys: { dens: [], mines: [], jukes: {} } };
    for (i in d.chests || {}) if (/^\d+$/.test(i) && isChest(t[+i])) o.chests[+i] = sanitizeInv(d.chests[i]);
    for (i in d.jukes || {}) if (/^\d+$/.test(i) && t[+i] === JUKEBOX) { var jk = cleanJuke(d.jukes[i]); if (jk) o.keys.jukes[+i] = jk; }
    if (d.saplings && typeof d.saplings === 'object') { o.keys.saplings = {}; for (i in d.saplings) if (t[+i] === SAPLING) o.keys.saplings[+i] = num(d.saplings[i], 0, 600, 60); }
    return o;
  }
  var moonSky = null;
  function drawMoonSky(ox, oy) {
    var i, s, x, r = Math.round(Math.min(bufW, bufH) * 0.11), ex = Math.round(bufW * 0.72 + (W * TS / 2 - ox - bufW / 2) * 0.02), ey = Math.round(bufH * 0.3);
    g.fillStyle = '#05060d'; g.fillRect(0, 0, bufW, bufH);
    for (i = 0; i < stars.length; i++) { s = stars[i]; g.fillStyle = 'rgba(255,255,255,' + (0.35 + s.b * 0.65).toFixed(2) + ')'; g.fillRect(Math.round(s.x * bufW), Math.round(s.y / 0.7 * bufH), i % 9 ? 1 : 2, i % 9 ? 1 : 2); }
    if (!moonSky || moonSky.r !== r) {                     // Earth, painted once per size
      var c = makeCanvas(r * 2 + 1, r * 2 + 1), q = c.getContext('2d');
      for (var yy = -r; yy <= r; yy++) for (var xx = -r; xx <= r; xx++) {
        var d2 = xx * xx + yy * yy; if (d2 > r * r) continue;
        var v = Math.sin(xx * 5.2 / r + Math.sin(yy * 3.4 / r) * 1.4) + Math.sin(yy * 4.1 / r + 1.7) + Math.sin((xx + yy) * 7.5 / r) * 0.5, cl = Math.sin(xx * 2.1 / r + yy * 9 / r) + Math.sin(yy * 14 / r + xx * 3 / r) * 0.6;
        var dark = xx * 0.75 + yy * 0.45 > r * 0.42;
        q.fillStyle = cl > 1.15 ? (dark ? '#4a5268' : '#eef6ff') : Math.abs(yy) > r * 0.86 ? (dark ? '#566078' : '#f4faff') : v > 0.75 ? (dark ? '#1c3a22' : '#4f9a48') : dark ? '#10244a' : d2 > (r - 2) * (r - 2) ? '#8cc8ff' : '#2f78d8';
        q.fillRect(xx + r, yy + r, 1, 1);
      }
      moonSky = { r: r, c: c };
    }
    g.fillStyle = 'rgba(90,160,255,0.10)'; g.beginPath(); g.arc(ex, ey, r + 5, 0, 6.3); g.fill();
    g.drawImage(moonSky.c, ex - r, ey - r);
    [['#14151d', 0.15, 46, 20], ['#1d1e28', 0.3, 22, 13]].forEach(function (L) {
      var base = bufH * 0.74 + (surfaceBase * TS - oy - bufH * 0.6) * L[1] * 0.5 - L[2];
      if (base - L[3] * 2 > bufH) return;
      g.fillStyle = L[0]; g.beginPath(); g.moveTo(0, bufH);
      for (x = 0; x <= bufW + 2; x += 2) { var wx = x + ox * L[1]; g.lineTo(x, Math.round(base - L[3] * (Math.abs(Math.sin(wx * 0.013)) + 0.5 * Math.abs(Math.sin(wx * 0.037 + 1))))); }
      g.lineTo(bufW + 2, bufH); g.closePath(); g.fill();
    });
  }
  // Where the rocket is, for the HUD and the map: you can always find your way home.
  var rocketSpot = null, rocketT = 0;
  function findRocket(dt) {
    rocketT -= dt;
    if (rocketT > 0) return;
    rocketT = 1;
    var i = world && has('moon') ? tiles.indexOf(ROCKET) : -1;
    rocketSpot = i < 0 ? null : { x: i % W, y: (i / W) | 0 };
  }

  // ===================================================================
  // Update
  // ===================================================================
  function updateTrial(dt) {                               // a trial arena: no clock, no spawns, no saving
    if (scene) updateScene(dt);
    else {
      gameTime += dt;
      if (player.dead <= 0) updatePlayer(dt);
      updateEnemies(dt);
      updateShots(dt);
      updatePets(dt);
      trialTick(dt);
    }
    updateParticles(dt);
    if (toast.t > 0) toast.t -= dt;
    shake = Math.max(0, shake - 20 * dt);
  }
  function update(dt) {
    if (isClient()) { clientUpdate(dt); return; }
    if (world.trial) { updateTrial(dt); return; }
    gameTime += dt;
    if (trip) { updateTrip(dt); updateParticles(dt); if (toast.t > 0) toast.t -= dt; shake = Math.max(0, shake - 20 * dt); return; }
    updateDay(dt);
    if (player.dead > 0) {
      player.dead -= dt;
      if (player.dead <= 0 && !diff().permadeath) respawn();
    } else {
      updatePlayer(dt);
    }
    updateEnemies(dt);
    updateAllies(dt);
    updatePets(dt);
    updateJukes(dt);
    achTick(dt);
    if (boss) updateBoss(dt);
    if (eye) updateEye(dt);
    updateShots(dt);
    updateNpcs(dt);
    updateParticles(dt);
    updateGuards(dt);
    updateSaplings(dt);
    updateWater(dt);
    updateFishing(dt);
    findRocket(dt);
    spawnTimer -= dt;
    if (spawnTimer <= 0) { spawnTimer = spawnInterval(); trySpawn(); }
    saveTimer -= dt;
    if (saveTimer <= 0) { saveTimer = 20; saveGame(); }
    if (toast.t > 0) toast.t -= dt;
    if (hintTime > 0) hintTime -= dt;
    shake = Math.max(0, shake - 20 * dt);
  }

  // ===================================================================
  // Lighting: flood fill over the view (+ margin), drawn as one smooth
  // low-resolution shadow image stretched over the tiles.
  // ===================================================================
  var light = new Uint8Array(0), lq = new Int32Array(0), lightX0 = 0, lightY0 = 0, lightW = 0, lightH = 0;
  var DARKA = new Uint8Array(LMAX + 1);
  for (var L = 0; L <= LMAX; L++) DARKA[L] = Math.round(Math.pow(1 - L / LMAX, 1.35) * 0.96 * 255);
  var shadowCanvas = makeCanvas(1, 1), shadowCtx = shadowCanvas.getContext('2d'), shadowImg = null;

  var dynLights = [];
  function addLight(x, y, level) { dynLights.push(Math.floor(x / TS), Math.floor(y / TS), level); }
  function computeLight(x0, y0, rw, rh) {
    var n = rw * rh;
    if (light.length < n) { light = new Uint8Array(n); lq = new Int32Array(n * 4); }
    lightX0 = x0; lightY0 = y0; lightW = rw; lightH = rh;
    light.fill(0, 0, n);
    var qcap = lq.length, head = 0, tail = 0, count = 0;
    for (var j = 0; j < rh; j++) {
      var ty = y0 + j;
      for (var i = 0; i < rw; i++) {
        var tx = x0 + i, cx = tx < 0 ? 0 : tx >= W ? W - 1 : tx, v = 0;
        if (ty < 0 || ty < skyTop[cx]) v = sunLevel;
        if (tx >= 0 && tx < W && ty >= 0 && ty < H) {
          var tt = tiles[ty * W + tx];
          if (tt === TORCH && torchLevel > v) v = torchLevel;
          else if (tt === LANTERN && LMAX - 1 > v) v = LMAX - 1;
        }
        if (v) { var k = j * rw + i; light[k] = v; lq[tail] = k; tail = (tail + 1) % qcap; count++; }
      }
    }
    for (var q = 0; q < dynLights.length; q += 3) {            // glowing projectiles, blasts, helmet lamps
      var li = dynLights[q] - x0, lj = dynLights[q + 1] - y0;
      if (li < 0 || lj < 0 || li >= rw || lj >= rh) continue;
      var kk = lj * rw + li;
      if (dynLights[q + 2] > light[kk]) { light[kk] = dynLights[q + 2]; lq[tail] = kk; tail = (tail + 1) % qcap; count++; }
    }
    while (count > 0) {
      var c = lq[head]; head = (head + 1) % qcap; count--;
      var lv = light[c], cxx = c % rw, cyy = (c / rw) | 0;
      for (var d = 0; d < 4; d++) {
        var nx = cxx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = cyy + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= rw || ny >= rh) continue;
        var nk = ny * rw + nx;
        var nl = lv - (solidAt(x0 + nx, y0 + ny) ? 5 : 2);
        if (nl > light[nk] && count < qcap) { light[nk] = nl; lq[tail] = nk; tail = (tail + 1) % qcap; count++; }
      }
    }
  }
  function lightAt(tx, ty) {
    var i = tx - lightX0, j = ty - lightY0;
    if (i < 0 || j < 0 || i >= lightW || j >= lightH) return 0;
    return light[j * lightW + i];
  }

  // Shadow image over tiles [sx0..sx0+sw) x [sy0..sy0+sh). Open sky stays clear so
  // the sky colours and stars show through.
  function drawShadow(sx0, sy0, sw, sh, ox, oy) {
    if (shadowCanvas.width !== sw || shadowCanvas.height !== sh) {
      shadowCanvas.width = sw; shadowCanvas.height = sh;
      shadowImg = shadowCtx.createImageData(sw, sh);
    }
    var data = shadowImg.data;
    for (var j = 0; j < sh; j++) {
      var ty = sy0 + j;
      for (var i = 0; i < sw; i++) {
        var tx = sx0 + i, a;
        if (ty < 0) a = 0;
        else if (ty >= H || tx < 0 || tx >= W) a = 255;
        else {
          var k = ty * W + tx;
          if (tiles[k] === AIR && walls[k] === 0 && ty < skyTop[tx]) a = 0;
          else a = DARKA[lightAt(tx, ty)];
        }
        data[(j * sw + i) * 4 + 3] = a;
      }
    }
    shadowCtx.putImageData(shadowImg, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(shadowCanvas, 0, 0, sw, sh, sx0 * TS - ox, sy0 * TS - oy, sw * TS, sh * TS);
    g.imageSmoothingEnabled = false;
  }

  // ===================================================================
  // Rendering + zoom
  // ===================================================================
  var canvas = $('game');
  var ctx = canvas.getContext('2d', { alpha: false });
  var buf = makeCanvas(1, 1), g = buf.getContext('2d');
  var hud = makeCanvas(1, 1), hg = hud.getContext('2d');
  var dpr = 1, cw = 1, ch = 1, scale = 2, minScale = 1, maxScale = 4, uiScale = 3;
  var bufW = 1, bufH = 1, hudW = 1, hudH = 1;
  var view = { ox: 0, oy: 0 };
  var stars = [];
  for (var st = 0; st < 90; st++) stars.push({ x: Math.random(), y: Math.random() * 0.7, b: Math.random() });

  function zoomTiles() {
    var v = 0;
    try { v = parseFloat(localStorage.getItem(ZOOM_KEY)); } catch (e) {}
    return v > 4 && v < 200 ? v : 30;          // default: about 30 tiles tall
  }
  function applyScale(s) {
    scale = clamp(s, minScale, maxScale);
    bufW = Math.ceil(cw / scale); bufH = Math.ceil(ch / scale);
    buf.width = bufW; buf.height = bufH;
    g.imageSmoothingEnabled = false;
    var zr = $('zoom');
    zr.min = minScale; zr.max = maxScale; zr.value = scale;
    $('zoom-value').textContent = (scale - minScale + 1) + ' / ' + (maxScale - minScale + 1);
  }
  function setZoom(s) {
    var before = scale;
    applyScale(s);
    try { localStorage.setItem(ZOOM_KEY, String(ch / (scale * TS))); } catch (e) {}
    if (scale !== before || !paused) showToast('ZOOM ' + (scale - minScale + 1) + ' / ' + (maxScale - minScale + 1), 1);
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.max(1, Math.floor(window.innerWidth * dpr)); ch = Math.max(1, Math.floor(window.innerHeight * dpr));
    canvas.width = cw; canvas.height = ch;
    ctx.imageSmoothingEnabled = false;
    // Zoom range: closest shows ~10 tiles tall; farthest is capped (~72 x 130 tiles) to stay fast.
    maxScale = Math.max(1, Math.floor(ch / (10 * TS)));
    minScale = clamp(Math.max(Math.ceil(ch / (72 * TS)), Math.ceil(cw / (130 * TS))), 1, maxScale);
    applyScale(Math.round(ch / (zoomTiles() * TS)));
    uiScale = Math.max(2, Math.round(ch / 300));
    hudW = Math.ceil(cw / uiScale); hudH = Math.ceil(ch / uiScale);
    hud.width = hudW; hud.height = hudH;
    hg.imageSmoothingEnabled = false;
  }

  function updateCamera(dt) {
    var p = player;
    var tx = p.x + p.w / 2, ty = p.y + p.h / 2 + p.drawOff - 12;
    if (scene) { var at = scene.at(); tx = at.x; ty = at.y; }
    else if (trip) { tx = trip.x; ty = trip.y - 40 - trip.lift * 0.7; }
    if (!cam.ready) { cam.x = tx; cam.y = ty; cam.ready = true; }
    var k = 1 - Math.exp(-dt * (scene ? 5 : 9));
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    var worldW = W * TS, worldH = H * TS;
    cam.x = bufW >= worldW ? worldW / 2 : clamp(cam.x, bufW / 2, worldW - bufW / 2);
    cam.y = clamp(cam.y, bufH / 2 - 8 * TS, Math.max(worldH - bufH / 2, bufH / 2 - 8 * TS));
    if (!cfg.shake) shake = 0;
    var sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
    view.ox = Math.round(cam.x - bufW / 2 + sx);
    view.oy = Math.round(cam.y - bufH / 2 + sy);
  }

  var SKY_DAY = ['#4f93f0', '#bfe3ff'], SKY_NIGHT = ['#070b1c', '#1a2244'];
  var HILLS = [
    { par: 0.15, day: '#9cc8ea', night: '#1d2a4a', amp: 26, f1: 0.011, f2: 0.029, lift: 70 },
    { par: 0.3,  day: '#7fb2d9', night: '#16213b', amp: 20, f1: 0.017, f2: 0.041, lift: 40 }
  ];
  function drawSky(ox, oy) {
    if (world.trial) { drawTrialSky(ox, oy); return; }
    if (world.moon) { drawMoonSky(ox, oy); return; }
    var h = hourOfDay();
    var dusk = Math.min(1, Math.max(0, 1 - Math.abs(h - 18.9) / 1.3) + Math.max(0, 1 - Math.abs(h - 5.6) / 1.2)) * 0.75;
    var grad = g.createLinearGradient(0, 0, 0, bufH);
    grad.addColorStop(0, mixColor(SKY_NIGHT[0], SKY_DAY[0], daylight));
    grad.addColorStop(1, mixColor(SKY_NIGHT[1], SKY_DAY[1], daylight));
    g.fillStyle = grad; g.fillRect(0, 0, bufW, bufH);
    if (dusk > 0.02) {
      var dg = g.createLinearGradient(0, 0, 0, bufH);
      dg.addColorStop(0, 'rgba(90,74,138,' + (dusk * 0.5).toFixed(3) + ')');
      dg.addColorStop(1, 'rgba(255,154,92,' + dusk.toFixed(3) + ')');
      g.fillStyle = dg; g.fillRect(0, 0, bufW, bufH);
    }
    if (world.blood) {
      var rg = g.createLinearGradient(0, 0, 0, bufH);
      rg.addColorStop(0, 'rgba(96,6,18,0.45)'); rg.addColorStop(1, 'rgba(190,30,36,0.5)');
      g.fillStyle = rg; g.fillRect(0, 0, bufW, bufH);
    }
    var starA = 1 - daylight;
    if (starA > 0.05) {
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        g.fillStyle = 'rgba(255,255,255,' + (starA * (0.35 + s.b * 0.65) * (0.8 + 0.2 * Math.sin(gameTime * 2 + i))).toFixed(3) + ')';
        g.fillRect(Math.round(s.x * bufW), Math.round(s.y * bufH), 1, 1);
      }
    }
    // Sun (6:00-19:00) or moon
    var isDay = h >= 6 && h < 19;
    var arc = isDay ? (h - 6) / 13 : ((h + 24 - 19) % 24) / 11;
    var bx = Math.round(lerp(bufW * 0.08, bufW * 0.92, arc)), by = Math.round(bufH * 0.42 - Math.sin(arc * Math.PI) * bufH * 0.32);
    var r = isDay ? 7 : world.blood ? 8 : 5;
    for (var yy = -r; yy <= r; yy++) for (var xx = -r; xx <= r; xx++) {
      var d2 = xx * xx + yy * yy;
      if (d2 > r * r) continue;
      if (isDay) g.fillStyle = d2 > (r - 2) * (r - 2) ? '#ffd96b' : '#fff3b0';
      else if (world.blood) g.fillStyle = (xx - 2) * (xx - 2) + (yy + 1) * (yy + 1) < 7 ? '#a01c28' : '#e0323c';
      else g.fillStyle = (xx - 2) * (xx - 2) + (yy + 1) * (yy + 1) < 6 ? '#c9cfe0' : '#eef2ff';
      g.fillRect(bx + xx, by + yy, 1, 1);
    }
    for (var l = 0; l < HILLS.length; l++) {
      var Ly = HILLS[l];
      var baseline = (surfaceBase * TS - oy) * (0.6 + Ly.par * 0.4) - Ly.lift + bufH * 0.15;
      if (baseline - Ly.amp > bufH) continue;
      g.fillStyle = mixColor(Ly.night, Ly.day, daylight);
      g.beginPath();
      g.moveTo(0, bufH);
      for (var sx = 0; sx <= bufW + 2; sx += 2) {
        var wx = sx + ox * Ly.par;
        g.lineTo(sx, Math.round(baseline - Ly.amp * (Math.sin(wx * Ly.f1) + 0.5 * Math.sin(wx * Ly.f2 + 1.3))));
      }
      g.lineTo(bufW + 2, bufH);
      g.closePath();
      g.fill();
    }
  }

  // ---- Terrain chunk cache: 16x16 tiles pre-drawn into one canvas each, so a
  // frame costs a few dozen drawImage calls at any zoom. Torches animate, so they
  // are drawn live on top. Chunks redraw only when a tile inside them changes.
  var CH = 16, CPX = CH * TS, CHUNK_MAX = 96, CHUNK_BUILDS = 3;
  var chunks = new Map(), dirtyChunks = new Set(), spareChunks = [], buildsLeft = 0;
  function clearChunks() { chunks.forEach(function (c) { spareChunks.push(c); }); chunks.clear(); dirtyChunks.clear(); }
  function markDirty(tx, ty) {
    dirtyChunks.add(Math.floor(ty / CH) * 4096 + Math.floor(tx / CH));
    if (seen && tx >= 0 && tx < W && ty >= 0 && ty < H && seen[ty * W + tx]) mapCells.push(ty * W + tx);
    if (tiles && net.role !== 'client' && !(world && world.trial)) wakeWater(tx, ty);
    if (net.tileKeys && net.role === 'host' && tx >= 0 && tx < W && ty >= 0 && ty < H) net.tileKeys.add(ty * W + tx);
  }
  function paintTiles(cg, x0, y0, x1, y1, ox, oy) {
    for (var ty = Math.max(0, y0); ty <= Math.min(H - 1, y1); ty++) {
      var row = ty * W, py = ty * TS - oy;
      for (var tx = Math.max(0, x0); tx <= Math.min(W - 1, x1); tx++) {
        var t = tiles[row + tx], px = tx * TS - ox, v = hash2(tx, ty) % 3;
        if (!OPAQUE[t]) { var wl = walls[row + tx]; if (wl) cg.drawImage(WALLTEX[wl][v], px, py); }
        if (t && t !== TORCH && t !== WATER && t !== ROCKET) cg.drawImage(TEX[t][v], px, py);
      }
    }
  }
  function getChunk(cx, cy) {
    var key = cy * 4096 + cx, c = chunks.get(key);
    if (c && !dirtyChunks.has(key)) { chunks.delete(key); chunks.set(key, c); return c; }   // keep LRU order
    if (buildsLeft <= 0) return null;
    buildsLeft--;
    if (!c) {
      if (chunks.size >= CHUNK_MAX) { var oldest = chunks.keys().next().value; c = chunks.get(oldest); chunks.delete(oldest); }
      else c = spareChunks.pop() || makeCanvas(CPX, CPX);
    } else chunks.delete(key);
    var cg = c.getContext('2d');
    cg.clearRect(0, 0, CPX, CPX);
    paintTiles(cg, cx * CH, cy * CH, cx * CH + CH - 1, cy * CH + CH - 1, cx * CPX, cy * CPX);
    dirtyChunks.delete(key);
    chunks.set(key, c);
    return c;
  }
  function drawTerrain(tx0, ty0, tx1, ty1, ox, oy) {
    buildsLeft = CHUNK_BUILDS;
    var cx0 = Math.floor(Math.max(0, tx0) / CH), cx1 = Math.floor(Math.min(W - 1, tx1) / CH);
    var cy0 = Math.floor(Math.max(0, ty0) / CH), cy1 = Math.floor(Math.min(H - 1, ty1) / CH);
    for (var cy = cy0; cy <= cy1; cy++) for (var cx = cx0; cx <= cx1; cx++) {
      var c = getChunk(cx, cy);
      if (c) g.drawImage(c, cx * CPX - ox, cy * CPX - oy);
      else paintTiles(g, Math.max(tx0, cx * CH), Math.max(ty0, cy * CH), Math.min(tx1, cx * CH + CH - 1), Math.min(ty1, cy * CH + CH - 1), ox, oy);
    }
    var torchFrame = ((gameTime * 6) | 0) % 2;
    for (var ty = Math.max(0, ty0); ty <= Math.min(H - 1, ty1); ty++) {
      var row = ty * W;
      for (var tx = Math.max(0, tx0); tx <= Math.min(W - 1, tx1); tx++) {
        if (tiles[row + tx] === TORCH) g.drawImage(TORCH_TEX[torchFrame], tx * TS - ox, ty * TS - oy);
      }
    }
    if (has('moon')) for (ty = Math.max(0, ty0); ty <= Math.min(H - 1, ty1 + 5); ty++) for (tx = Math.max(0, tx0 - 2); tx <= Math.min(W - 1, tx1 + 2); tx++) {
      if (tiles[ty * W + tx] === ROCKET && !(trip && Math.abs(trip.x - tx * TS - 8) < 2 && Math.abs(trip.y - ty * TS - TS) < 2)) drawRocket(tx * TS + 8, (ty + 1) * TS, 0, ox, oy, false);
    }
  }

  function drawHook(x, y, h, ox, oy) {
    var x1 = Math.round(x - ox), y1 = Math.round(y - oy), x2 = Math.round(h.x - ox), y2 = Math.round(h.y - oy);
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = '#b8905a'; g.lineWidth = 1; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.fillStyle = '#4f5562'; g.fillRect(x2 - 3, y2 - 3, 7, 7);
    g.fillStyle = '#c3c9d3'; g.fillRect(x2 - 2, y2 - 2, 5, 5);
  }
  function drawFist(a, ox, oy) {
    var gear = a.type === 'fist2', x0 = a.ox - ox, y0 = a.oy - oy, x1 = a.x - ox, y1 = a.y - oy, k;
    function arm(col, w) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    if (gear) { g.globalAlpha = 0.28; arm('#ff8fa6', 11); g.globalAlpha = 1; }       // heat haze around the arm
    arm(gear ? '#8a2c40' : '#8a5a38', 5); arm(gear ? '#ff9aa8' : '#f2c49b', 3);
    for (k = gear ? 3 : 0; k >= 0; k--) {                                            // pink afterimages, then the fist itself
      if (k && k * 11 > a.len) continue;
      g.globalAlpha = k ? 0.42 - k * 0.1 : 1;
      g.save(); g.translate(Math.round(x1 - a.dx * k * 11), Math.round(y1 - a.dy * k * 11)); g.rotate(Math.atan2(a.dy, a.dx)); g.scale(gear ? 1.6 : 1.3, gear ? 1.6 : 1.3);
      g.drawImage(FIST_TEX[gear ? 1 : 0], -3, -3); g.restore();
    }
    g.globalAlpha = 1;
  }
  function drawRasengan(a, x, y) {
    var grow = clamp((RASEN_TIME - a.life) / 0.1, 0, 1), R = 17 * grow + Math.sin(a.spin * 3) * 1.5, k;
    if (R <= 1) return;
    g.globalAlpha = 0.25; g.fillStyle = '#4aa0f0'; g.beginPath(); g.arc(x, y, R + 7, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.8; g.fillStyle = '#3a8ae8'; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1; g.lineWidth = 2;
    for (k = 0; k < 6; k++) {
      var an = a.spin * (k % 2 ? 1 : 1.35) + k * Math.PI / 3;
      g.strokeStyle = k % 2 ? '#e0f6ff' : '#8fd8ff';
      g.beginPath(); g.arc(x, y, R * (0.35 + (k % 3) * 0.28), an, an + 1.7); g.stroke();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 4 * grow, 0, Math.PI * 2); g.fill();
  }

  function drawShots(ox, oy, glowing) {
    for (var i = 0; i < shots.length; i++) {
      var a = shots[i], x = Math.round(a.x - ox), y = Math.round(a.y - oy);
      var glow = a.type === 'star' || a.type === 'frost' || a.type === 'spark' || a.type === 'laser' || a.hostile || a.type === 'rasengan' || a.type === 'tso' || a.type === 'tbolt' || a.type === 'tult' || a.type === 'tblast';
      if (glow !== glowing) continue;
      if (a.hostile && a.type !== 'ebolt') { drawHostile(a, x, y); continue; }
      if (a.type === 'arrow') { g.save(); g.translate(x, y); g.rotate(Math.atan2(a.vy, a.vx)); g.drawImage(ARROW_TEX, -11, -1); g.restore(); }
      else if (a.type === 'bomb') {
        g.save(); g.translate(x, y - 5); g.rotate(a.spin); g.drawImage(BOMB_TEX, -5, -6); g.restore();
        if (a.fuse < 0.6 && Math.floor(a.fuse * 20) % 2 === 0) { g.fillStyle = 'rgba(255,90,61,0.5)'; g.fillRect(x - 5, y - 11, 10, 11); }
      } else if (FIST_ITEM[a.type]) drawFist(a, ox, oy);
      else if (a.type === 'rasengan') drawRasengan(a, x, y);
      else if (a.type === 'tult' || a.type === 'tblast') drawUlt(a, x, y);
      else if (a.type === 'tso' || a.type === 'tbolt') drawOrb(x, y, a.type === 'tso' ? 5 : 3, 1);
      else if (a.type === 'shuriken') {
        g.save(); g.translate(x, y); g.rotate(a.spin * 1.6); g.drawImage(SHURIKEN_TEX, -3.5, -3.5); g.restore();
      } else if (a.type === 'laser') {                       // the full beam from the staff to its tip
        drawBeam(Math.round((a.sx !== undefined ? a.sx : a.x - a.vx * 0.035) - ox), Math.round((a.sy !== undefined ? a.sy : a.y - a.vy * 0.035) - oy), x, y, 1);
      } else if (a.type === 'ebolt') {
        g.fillStyle = 'rgba(150,60,255,0.4)'; g.fillRect(x - 5, y - 5, 10, 10);
        g.fillStyle = '#b04aff'; g.fillRect(x - 3, y - 3, 6, 6);
        g.fillStyle = '#f0d0ff'; g.fillRect(x - 1, y - 1, 2, 2);
      } else if (a.type === 'star') {
        g.globalAlpha = 0.35; g.fillStyle = '#ffd84a'; g.fillRect(x - 5, y - 5, 11, 11); g.globalAlpha = 1;
        g.save(); g.translate(x, y); g.rotate(a.spin); g.drawImage(STAR_TEX, -3, -3); g.restore();
      } else if (a.type === 'frost') {
        g.globalAlpha = 0.3; g.fillStyle = '#8fd8ff'; g.fillRect(x - 5, y - 4, 10, 8); g.globalAlpha = 1;
        g.save(); g.translate(x, y); g.rotate(Math.atan2(a.vy, a.vx)); g.drawImage(FROST_TEX, -4, -1); g.restore();
      } else {
        g.fillStyle = 'rgba(255,140,40,0.45)'; g.fillRect(x - 2, y - 2, 5, 5);
        g.fillStyle = '#fff0a0'; g.fillRect(x, y, 2, 2);
      }
    }
    if (glowing) for (var q = 0; q < beams.length; q++) {
      var B2 = beams[q];
      drawBeam(Math.round(B2.x1 - ox), Math.round(B2.y1 - oy), Math.round(B2.x2 - ox), Math.round(B2.y2 - oy), Math.max(0, B2.t / 0.2));
    }
    if (glowing) for (var f = 0; f < flashes.length; f++) {
      var fl = flashes[f], r = Math.round((1 - fl.t / 0.35) * 40 + 8);
      g.globalAlpha = Math.max(0, fl.t / 0.35) * 0.6;
      g.fillStyle = fl.color || '#ffd27a';
      g.beginPath(); g.arc(Math.round(fl.x - ox), Math.round(fl.y - oy), r, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
  }

  function drawEye(e, ox, oy) {
    var cx = Math.round(e.x + e.w / 2 - ox), cy = Math.round(e.y + e.h / 2 - oy);
    if (e.flash > 0) g.filter = 'brightness(2.4)';
    g.save(); g.translate(cx, cy); g.rotate(e.angle);
    if (Math.cos(e.angle) < 0) g.scale(1, -1);                // keep the eye upright-ish when looking left
    g.drawImage(EYE_TEX[e.phase === 2 || (e.trans > 0 && e.trans < 0.6) ? 1 : 0], -22, -20);
    g.restore();
    if (e.flash > 0) g.filter = 'none';
  }

  function drawBoss(b, ox, oy) {
    var sy = b.onGround ? (b.state === 'crouch' ? 0.78 : 1) : 1 + Math.min(0.2, Math.abs(b.vy) / 2600);
    var sx = 2 - sy;
    if (b.tele > 0) g.globalAlpha = Math.max(0.08, b.tele / 0.7);
    if (b.flash > 0) g.filter = 'brightness(2.6)';
    drawSprite(KING_TEX, b.x + b.w / 2 - 24 * sx - ox, b.y + b.h - oy + 1, b.face < 0, sx, sy);
    if (b.flash > 0) g.filter = 'none';
    g.globalAlpha = 1;
  }

  function drawSprite(img, x, y, flip, sx, sy) {
    sx = sx || 1; sy = sy || 1;
    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.scale(flip ? -sx : sx, sy);
    g.drawImage(img, flip ? -img.width : 0, -img.height);
    g.restore();
  }

  var AIMED = { bow: 1, wand: 1, fist: 1, magic: 1, stab: 1 };       // poses where the arm points at the cursor
  // Front-arm angle while using a tool (radians; 0 = hanging down, ~PI = straight up).
  function swingAngle(p, cd) {
    if (!p.swingKind || AIMED[p.swingKind]) return null;
    var dur = p.swingKind === 'sword' ? (cd || 0.32) : p.swingKind === 'place' ? 0.18 : 0.26;
    var t = ((p.swing || 0) % dur) / dur;
    var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;      // ease in-out
    return 2.5 + e * 2.9;                                                // up-behind -> forward-down
  }

  function boundAlpha(left) { return left > 0 ? clamp(left / (ROPE_TIME * 0.6), 0.05, 1) : 1; }
  function headGear() { var id = wornLook()[4] ? accId() : null; return id === 'pilot_helmet' ? 1 : id === 'monika_ribbon' ? 2 : 0; }
  function drawPlayer(ox, oy) {
    var p = player;
    if (p.dead > 0) return;
    if (p.invuln > 0 && Math.floor(p.invuln * 15) % 2 === 0) return;
    var m = mouseWorld();
    if (AIMED[p.swingKind]) p.face = m.x < p.x + p.w / 2 ? -1 : 1;
    var L = wornLook();
    g.globalAlpha = boundAlpha(p.bound);
    var body = function () { drawCharacter(p.x, p.y, p, bodyKey(outfitName(), L), heldTool(p), m.x, m.y, sword().cd, ox, oy, headGear()); };
    if (form.on) drawForm(p.x, p.y, p, { f: formFrame(p), n: form.orbs, g: form.guard, u: form.ult > 0 ? 1 - form.ult / FORM.ultCharge : 0 }, ox, oy, body); else body();
    g.globalAlpha = 1;
    if (p.bound > 0) drawRopeLoops(p.x, p.y, p.bound, ox, oy);
  }
  function drawRemote(r, ox, oy) { drawCharacter(r.dx, r.dy, r, bodyKey(OUTFITS[r.outfit] ? r.outfit : 'none', has('features') ? r.look : null), r.tool, r.ax, r.ay, 0.32, ox, oy, r.helmet); }
  function drawRemotes(ox, oy) {
    for (var id in remotes) {
      var r = remotes[id];
      if (r.dead || (r.invuln && Math.floor(gameTime * 15) % 2 === 0)) continue;
      g.globalAlpha = boundAlpha(r.bound);
      if (r.form) drawForm(r.dx, r.dy, r, r.form, ox, oy, function () { drawRemote(r, ox, oy); }); else drawRemote(r, ox, oy);
      g.globalAlpha = 1;
      if (r.bound > 0) drawRopeLoops(r.dx, r.dy, r.bound, ox, oy);
    }
  }
  // One renderer for every player: body pose, swinging arms, held tool or bow.
  function drawCharacter(x, y, p, outfit, toolId, aimX, aimY, cd, ox, oy, helmet) {
    var set = BODY[outfit], arms = ARMS[outfit], drawOff = p.drawOff || 0;
    var moving = Math.abs(p.vx || 0) > 12 && p.onGround;
    var frameIdx = Math.floor((p.anim || 0) / 7) % 6;
    var pose = !p.onGround ? ((p.vy || 0) < 0 ? 'jump' : 'fall') : moving ? 'walk' + frameIdx : 'idle';
    var bob = moving ? WALK_BOB[frameIdx] : 0;
    var fx = Math.round(x + p.w / 2 - ox), fy = Math.round(y + p.h + drawOff - oy) + 1;
    var walkSwing = moving ? -WALK_FOOT[frameIdx] * 0.13 : 0;
    var backA = !p.onGround ? -0.6 : -walkSwing, frontA = !p.onGround ? 0.5 : walkSwing;
    var swingA = swingAngle(p, cd);
    if (AIMED[p.swingKind]) swingA = Math.atan2(-((aimX || 0) - (x + p.w / 2)) * p.face, (aimY || 0) - (y + p.h + drawOff - 21));
    if (swingA !== null) frontA = swingA;
    else if (toolId === 'torch' || toolId === 'fishing_rod') frontA = -1.25 + walkSwing * 0.4;            // held out in front
    g.save();
    g.translate(fx, fy);
    if (p.face < 0) g.scale(-1, 1);
    g.save(); g.translate(-2, -21 + bob); g.rotate(backA); g.drawImage(arms.back, -1, -1); g.restore();
    g.drawImage(set[pose], -10, -34);
    if (helmet === 1) g.drawImage(PILOT_TEX, -5, -33 + bob);
    else if (helmet === 2) g.drawImage(RIBBON_TEX, -8, -35 + bob);
    g.save(); g.translate(0, -21 + bob); g.rotate(frontA);
    if (p.swingKind === 'stab') g.translate(0, Math.sin(((p.swing || 0) % 0.15) / 0.15 * Math.PI) * 6);      // quick thrusts
    g.drawImage(arms.front, -1, -1);
    if (p.swingKind === 'bow') g.drawImage(TOOLS.bow, -7, 7);
    else if (toolId === 'torch') { g.translate(0, 8); g.rotate(-frontA); g.drawImage(TORCH_TEX[((gameTime * 6) | 0) % 2], -8, -13); }
    else if (toolId === 'fishing_rod') { g.translate(0, 8); g.rotate(-frontA); g.drawImage(TOOLS.fishing_rod, -2, -13); }
    else if (toolId && TOOLS[toolId]) { g.translate(0, 8); g.rotate(2.5); g.drawImage(TOOLS[toolId], -2, -10); }
    g.restore();
    g.restore();
  }

  function render(frameDt) {
    updateCamera(frameDt);
    var ox = view.ox, oy = view.oy;

    drawSky(ox, oy);

    var tx0 = Math.floor(ox / TS), ty0 = Math.floor(oy / TS);
    var tx1 = Math.floor((ox + bufW - 1) / TS), ty1 = Math.floor((oy + bufH - 1) / TS);
    var M = 12;
    torchLevel = TORCH_LIGHT + (Math.sin(gameTime * 9) > 0.6 ? 1 : 0) - (Math.random() < 0.08 ? 1 : 0);
    dynLights.length = 0;
    for (var si = 0; si < shots.length; si++) {
      var sh = shots[si];
      if (sh.type !== 'arrow' && sh.type !== 'shuriken' && sh.type !== 'fist') addLight(sh.x, sh.y, sh.type === 'rasengan' ? 20 : sh.type === 'star' ? 15 : sh.type === 'frost' || sh.type === 'laser' ? 13 : sh.type === 'spark' || sh.type === 'ebolt' ? 11 : 7);
    }
    if (trip) addLight(trip.x, trip.y - trip.lift - 8, 22);
    if (rocketSpot) addLight(rocketSpot.x * TS + 8, rocketSpot.y * TS - 20, 15);
    if (beast) { addLight(beast.x, beast.y - 120, 20); addLight(beast.x + beast.face * 40, beast.y - 30, 16); }
    for (var bi2 in remotes) if (remotes[bi2].beast) addLight(remotes[bi2].beast.x, remotes[bi2].beast.y - 120, 20);
    for (var fi = 0; fi < flashes.length; fi++) addLight(flashes[fi].x, flashes[fi].y, Math.round(LMAX * Math.min(1, flashes[fi].t / 0.25)));
    for (var ni = 0; ni < npcs.length; ni++) if (npcs[ni].type === 'miner') addLight(npcs[ni].x + 6, npcs[ni].y + 4, 13);
    if (heldId() === 'torch' && player.dead <= 0) addLight(player.x + 6, player.y + 10, torchLevel - 1);      // a torch in your hand lights your way
    for (var ri2 in remotes) if (remotes[ri2].tool === 'torch' && !remotes[ri2].dead) addLight(remotes[ri2].dx + 6, remotes[ri2].dy + 10, torchLevel - 1);
    computeLight(tx0 - M, ty0 - M, tx1 - tx0 + 1 + 2 * M, ty1 - ty0 + 1 + 2 * M);

    drawTerrain(tx0, ty0, tx1, ty1, ox, oy);
    if (world.trial === 'sukuna') drawDomain(ox, oy);

    if (mine && !mine.blocked) g.drawImage(CRACKS[Math.min(3, Math.floor(mine.p * 4))], mine.tx * TS - ox, mine.ty * TS - oy);

    drawBeasts(ox, oy);
    for (var e = 0; e < enemies.length; e++) {
      var en = enemies[e];
      if (en.trial) { drawFoe(en, ox, oy); continue; }
      if (en.flash > 0) g.filter = 'brightness(3)';
      else if (en.frozen > 0) g.filter = 'saturate(0.25) brightness(1.6)';
      if (en.type === 'spider') {
        drawSprite(SPIDER_TEX[Math.floor((en.anim || 0) / 6) % 2], en.x + en.w / 2 - 9 - ox, en.y + en.h - oy, en.face < 0);
      } else if (en.type === 'nighteye') {
        var ea = Math.atan2(en.vy || 0, en.vx || en.face || 1);
        g.save(); g.translate(Math.round(en.x + en.w / 2 - ox), Math.round(en.y + en.h / 2 - oy)); g.rotate(ea);
        if (Math.cos(ea) < 0) g.scale(1, -1);
        g.drawImage(NIGHTEYE_TEX, -9, -5); g.restore();
      } else if (en.type === 'crawler') {
        drawSprite(CRAWLER_TEX[Math.floor((en.anim || 0) / 8) % 2], en.x + en.w / 2 - 12 - ox, en.y + en.h + 1 - oy, en.face < 0);
      } else if (en.type === 'drifter') {
        drawSprite(DRIFTER_TEX[Math.floor((en.anim || 0) * 4) % 3], en.x + en.w / 2 - 10 - ox, en.y + en.h + 4 - oy + Math.round(Math.sin((en.anim || 0) * 3) * 2), en.face < 0);
      } else if (en.type === 'skeleton' || en.type === 'zombie') {
        var wf = en.onGround && Math.abs(en.vx) > 5 ? Math.floor(en.anim / 7) % 2 : 0;
        drawSprite((en.type === 'skeleton' ? SKEL_TEX : ZOMBIE_TEX)[wf], en.x + en.w / 2 - 7 - ox, en.y + en.h - oy, en.face < 0);
      } else {
        var sy = en.onGround ? (en.timer < 0.25 ? 1 - (0.25 - en.timer) * 0.8 : 1) : 1 + Math.min(0.25, Math.abs(en.vy) / 1600);
        var sxs = 2 - sy;
        drawSprite(SLIME_TEX[en.kind], en.x + en.w / 2 - 8 * sxs - ox, en.y + en.h - oy, en.face < 0, sxs, sy);
      }
      if (en.flash > 0 || en.frozen > 0) g.filter = 'none';
    }
    for (var nj = 0; nj < npcs.length; nj++) {
      var np = npcs[nj], bobN = np.onGround && Math.abs(np.vx) > 5 ? Math.floor(np.anim / 6) % 2 : 0;
      g.globalAlpha = boundAlpha(np.bound);
      drawSprite(NPC_TEX[np.type], np.x + np.w / 2 - 8 - ox, np.y + np.h - oy + 1 - bobN, np.face < 0);
      g.globalAlpha = 1;
      if (np.bound > 0) drawRopeLoops(np.x, np.y, np.bound, ox, oy);
    }

    drawAllies(ox, oy);
    drawPets(ox, oy);
    if (boss) drawBoss(boss, ox, oy);
    if (eye) drawEye(eye, ox, oy);
    for (var rid in remotes) if (remotes[rid].hook && !remotes[rid].dead) drawHook(remotes[rid].dx + 6, remotes[rid].dy + 12, remotes[rid].hook, ox, oy);
    if (hook) drawHook(player.x + player.w / 2, player.y + 12, hook, ox, oy);
    if (trip) drawRocket(trip.x, trip.y, trip.lift, ox, oy, trip.lift > 0 || trip.t > 0.4);
    else { drawRemotes(ox, oy); drawPlayer(ox, oy); }
    drawShots(ox, oy, false);
    drawWater(tx0, ty0, tx1, ty1, ox, oy);
    drawFishing(ox, oy);

    for (var pi = 0; pi < particles.length; pi++) {
      var q = particles[pi];
      g.fillStyle = q.color;
      g.fillRect(Math.round(q.x - ox), Math.round(q.y - oy), q.s, q.s);
    }

    drawShadow(tx0 - 1, ty0 - 1, tx1 - tx0 + 3, ty1 - ty0 + 3, ox, oy);
    drawShots(ox, oy, true);              // glowing shots stay bright in the dark

    for (e = 0; e < enemies.length; e++) {
      en = enemies[e];
      if (en.showHp > 0 && en.hp < en.maxHp) {
        var bx = Math.round(en.x + en.w / 2 - 8 - ox), by = Math.round(en.y - 6 - oy);
        g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(bx - 1, by - 1, 18, 4);
        g.fillStyle = '#ff5d73'; g.fillRect(bx, by, Math.max(1, Math.round(16 * en.hp / en.maxHp)), 2);
      }
    }

    drawAllyMarks(ox, oy);
    if (!scene && !trip) drawCursor(ox, oy); drawReticle(ox, oy);
    if (trip) { g.globalAlpha = tripFade(); g.fillStyle = '#000000'; g.fillRect(0, 0, bufW, bufH); g.globalAlpha = 1; }

    ctx.drawImage(buf, 0, 0, bufW, bufH, 0, 0, bufW * scale, bufH * scale);
    drawHud();
    ctx.drawImage(hud, 0, 0, hudW, hudH, 0, 0, hudW * uiScale, hudH * uiScale);
  }

  // Ghost preview for placing (green = valid, red = not), or an outline of the block you'd mine.
  function drawGhost(tex, px, py, ok) {
    g.globalAlpha = 0.55; g.drawImage(tex, px, py); g.globalAlpha = 1;
    g.fillStyle = ok ? 'rgba(80,255,120,0.22)' : 'rgba(255,70,70,0.3)';
    g.fillRect(px, py, TS, TS);
    g.strokeStyle = ok ? 'rgba(120,255,150,0.95)' : 'rgba(255,90,90,0.9)';
    g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
  }

  function drawReticle(ox, oy) {                           // where the right stick points
    if (!padOn() || player.dead > 0 || paused || !running || scene || openSide()) return;
    var m = mouseWorld(), x = Math.round(m.x - ox), y = Math.round(m.y - oy), d = pad.aim.snap ? 4 : 3;
    [['#000000', 1], [pad.aim.snap ? '#ff5d73' : '#ffffff', 0]].forEach(function (q) {
      var o = q[1]; g.fillStyle = q[0];
      g.fillRect(x - d - 3 + o, y + o, 3, 1); g.fillRect(x + d + 1 + o, y + o, 3, 1); g.fillRect(x + o, y - d - 3 + o, 1, 3); g.fillRect(x + o, y + d + 1 + o, 1, 3);
    });
  }
  // Ghost preview for placing (green = valid, red = not), or an outline of what you'd mine.
  function drawCursor(ox, oy) {
    if (!mouse.inside || player.dead > 0 || paused || !running) return;
    var m = mouseWorld(), tx = Math.floor(m.x / TS), ty = Math.floor(m.y / TS);
    var px = tx * TS - ox, py = ty * TS - oy;
    var id = hotbar[sel], t = tileAt(tx, ty), it = id && (inv[id] | 0) > 0 ? ITEMS[id] : null;
    var inside = tx >= 0 && tx < W && ty >= 0 && ty < H;

    if (mine && !mine.blocked) {
      g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(mine.tx * TS - ox, mine.ty * TS - oy - 5, 16, 3);
      g.fillStyle = '#ffd84a'; g.fillRect(mine.tx * TS - ox + 1, mine.ty * TS - oy - 4, Math.round(14 * Math.min(1, mine.p)), 1);
    }
    var nh = npcAt(m.x, m.y);
    if (nh) {
      g.strokeStyle = inReach(nh.x + nh.w / 2, nh.y + nh.h / 2) ? 'rgba(255,216,74,0.95)' : 'rgba(255,90,90,0.6)';
      g.lineWidth = 1; g.strokeRect(Math.round(nh.x - ox) - 1.5, Math.round(nh.y - oy) - 1.5, nh.w + 3, nh.h + 3);
      return;
    }
    if (inside && interactTarget(tx, ty)) {                       // doors and chests: highlight
      var tg = interactTarget(tx, ty), near = inReach(tg.x * TS + 8, tg.cy);
      if (tg.kind === 'rocket') { g.strokeStyle = near ? 'rgba(255,216,74,0.95)' : 'rgba(255,90,90,0.6)'; g.lineWidth = 1; g.strokeRect(tg.x * TS - ox - 15.5, (tg.y + 1) * TS - oy - 80.5, 47, 80); return; }
      g.strokeStyle = near ? 'rgba(255,216,74,0.95)' : 'rgba(255,90,90,0.6)';
      g.lineWidth = 1; g.strokeRect(tg.x * TS - ox + 0.5, tg.y * TS - oy + 0.5, (tg.kind === 'bed' ? 2 * TS : TS) - 1, (tg.kind === 'door' ? 2 * TS : TS) - 1);
      return;
    }
    if (it && it.kind === 'wall' && inside && !walls[idx(tx, ty)] && !OPAQUE[t]) {
      drawGhost(WALLTEX[it.wall][0], px, py, canPlace(tx, ty, id) === 'ok');
      return;
    }
    if (it && id === 'door' && inside && OPEN[t]) {
      var top = doorTop(tx, ty), ok = top >= 0 && canPlace(tx, ty, id) === 'ok';
      if (top < 0) top = ty - 1;
      drawGhost(TEX[DOOR_CT][0], px, top * TS - oy, ok);
      drawGhost(TEX[DOOR_CB][0], px, (top + 1) * TS - oy, ok);
      return;
    }
    if (it && id === 'bed' && inside && OPEN[t]) {
      var bk = canPlace(tx, ty, id) === 'ok';
      drawGhost(TEX[BED_L][0], px, py, bk); drawGhost(TEX[BED_R][0], px + TS, py, bk);
      return;
    }
    if (it && it.kind === 'block' && it.place === ROCKET && OPEN[t] && inside) {
      g.globalAlpha = canPlace(tx, ty, id) === 'ok' ? 0.65 : 0.25; drawRocket(tx * TS + 8, (ty + 1) * TS, 0, ox, oy, false); g.globalAlpha = 1;
      return;
    }
    if (it && it.kind === 'bucket' && t === WATER) { g.strokeStyle = inReach(tx * TS + 8, ty * TS + 8) ? 'rgba(160,220,255,0.95)' : 'rgba(255,90,90,0.6)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); return; }
    if (it && it.kind === 'block' && OPEN[t] && inside) {
      drawGhost(it.place === TORCH ? TORCH_TEX[0] : TEX[it.place][0], px, py, canPlace(tx, ty, id) === 'ok');
      return;
    }
    if (OPEN[t]) {
      if (it && it.kind === 'wall' && inside && walls[idx(tx, ty)]) {
        g.strokeStyle = 'rgba(255,216,74,0.7)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
      }
      return;
    }
    if (it && isGear(id) && it.kind !== 'pick') return;           // weapons don't mine, so no block outline
    var canMine = PROPS[t].hard !== Infinity && inReach(tx * TS + 8, ty * TS + 8) && !mineBlocker(tx, ty, t);
    g.strokeStyle = canMine ? 'rgba(255,255,255,0.85)' : 'rgba(255,90,90,0.5)';
    g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
  }

  function drawHud() {
    var p = player, G = hg;
    G.clearRect(0, 0, hudW, hudH);
    if (scene) { drawScene(G); return; }

    var hpW = 64;
    G.fillStyle = 'rgba(0,0,0,0.6)'; G.fillRect(5, 5, hpW + 4, 8);
    G.fillStyle = '#3a0d14'; G.fillRect(7, 7, hpW, 4);
    G.fillStyle = p.hp > 30 ? '#e8414f' : '#ff8a3d';
    G.fillRect(7, 7, Math.round(hpW * Math.max(0, p.hp) / p.maxHp), 4);
    G.fillStyle = 'rgba(255,255,255,0.35)'; G.fillRect(7, 7, Math.round(hpW * Math.max(0, p.hp) / p.maxHp), 1);
    drawText(G, 'HP ' + Math.ceil(Math.max(0, p.hp)), 76, 7, '#ffffff');
    var a = armor(), ly = 16;
    if (has('shinobi') || (inv.wand_sparking | 0) > 0 || (inv.optic_staff | 0) > 0 || (inv.rasengan | 0) > 0 || p.maxMana > BASE_MANA) {
      G.fillStyle = 'rgba(0,0,0,0.6)'; G.fillRect(5, 15, hpW + 4, 6);
      G.fillStyle = '#10204a'; G.fillRect(7, 16, hpW, 3);
      G.fillStyle = '#4a86ff'; G.fillRect(7, 16, Math.round(hpW * p.mana / p.maxMana), 3);
      drawText(G, 'MP ' + Math.floor(p.mana), 76, 15, '#9cc0ff');
      ly = 24;
    }
    G.drawImage(ICONS.coin, 6, ly - 1, 8, 8);
    drawText(G, String(inv.coin | 0), 16, ly, '#ffd84a');
    ly += 9;
    var info = (a ? 'DEF ' + a.defense + '  ' : '') + (p.potionCd > 0 ? 'POTION ' + Math.ceil(p.potionCd) + 'S' : '');
    if (info) { drawText(G, info, 7, ly, '#b9b9c6'); ly += 9; }
    if (p.air < airMax() - 0.05 && !world.trial) {
      var af = p.air / airMax(), low = af < 0.25 && Math.floor(gameTime * 4) % 2;
      G.fillStyle = 'rgba(0,0,0,0.6)'; G.fillRect(5, ly, hpW + 4, 6); G.fillStyle = '#12384a'; G.fillRect(7, ly + 1, hpW, 3); G.fillStyle = low ? '#ff5d73' : '#7ae0f4'; G.fillRect(7, ly + 1, Math.round(hpW * af), 3);
      drawText(G, (world.moon ? 'O2 ' : 'AIR ') + Math.ceil(p.air) + 'S', 76, ly, low ? '#ff5d73' : '#bff2ff'); ly += 9;
    }
    if (accId() === 'yuris_pen') { drawText(G, p.penCd > 0 ? 'PEN ' + Math.ceil(p.penCd) + 'S' : 'PEN READY', 7, ly, p.penCd > 0 ? '#8a6a7a' : '#ffb3d6'); ly += 9; }
    if (pets.vessel) {
      drawText(G, form.on ? 'TEN-TAILS' : 'FORM: ' + keyText('form').toUpperCase(), 7, ly, form.on ? '#d8b8ff' : '#8a8a99');
      if (form.on) for (var fo = 0; fo < FORM.orbs; fo++) { G.fillStyle = fo < form.orbs ? '#b04aff' : '#34304a'; G.fillRect(50 + fo * 7, ly, 5, 5); if (fo < form.orbs) { G.fillStyle = '#0c0a14'; G.fillRect(51 + fo * 7, ly + 1, 3, 3); } }
      if (form.on) { var ur = form.ultCd <= 0 && form.orbs === FORM.orbs; drawText(G, form.ultCd > 0 ? 'ULT ' + Math.ceil(form.ultCd) + 'S' : 'ULT: ' + keyText('ult').toUpperCase(), 96, ly, ur ? '#ffd84a' : '#8a8a99'); }
      ly += 9;
    }
    if (p.frenzy > 0) { drawText(G, 'FRENZY ' + Math.ceil(p.frenzy) + 'S', 7, ly, '#ff4a6a'); ly += 9; }
    if (cheatsOn()) {
      var on = (cheat.god ? ' GOD' : '') + (cheat.fly ? ' FLY' : '') + (cheat.instant ? ' INSTANT' : '');
      drawText(G, 'CHEATS' + on, 7, ly, '#ff9a3d');
    }
    for (var rk in remotes) {                              // floating nameplates over other players
      var rp = remotes[rk];
      if (rp.dead || !cfg.names) continue;
      var rx = (rp.dx + 6 - view.ox) * scale / uiScale, ry = (rp.dy - view.oy) * scale / uiScale - 12;
      if (rx < -40 || rx > hudW + 40 || ry < -20 || ry > hudH + 20) continue;
      drawText(G, rp.name, rx - textWidth(rp.name) / 2, ry, '#9cf0ff');
      G.fillStyle = 'rgba(0,0,0,0.6)'; G.fillRect(Math.round(rx - 11), Math.round(ry + 7), 22, 3);
      G.fillStyle = '#e8414f'; G.fillRect(Math.round(rx - 10), Math.round(ry + 8), Math.round(20 * clamp((rp.hp || 0) / (rp.maxHp || 100), 0, 1)), 1);
    }
    var tags = [];
    for (var nk = 0; nk < npcs.length; nk++) {          // name tags over nearby NPCs (stacked if they'd overlap)
      var nn = npcs[nk];
      if (Math.abs(nn.x - p.x) > 9 * TS || Math.abs(nn.y - p.y) > 6 * TS) continue;
      var label = NPC_INFO[nn.type].name, lw = textWidth(label);
      var lx = (nn.x + nn.w / 2 - view.ox) * scale / uiScale - lw / 2, lyy = (nn.y - view.oy) * scale / uiScale - 9;
      for (var tg = 0; tg < tags.length; tg++) if (Math.abs(tags[tg][0] - lx) < lw && Math.abs(tags[tg][1] - lyy) < 8) lyy = tags[tg][1] - 9;
      tags.push([lx, lyy]);
      drawText(G, label, lx, lyy, '#ffe7a0');
    }

    var depth = Math.floor((p.y + p.h) / TS) - surfaceBase;
    var lines = world.trial ? [['TRIAL', '#ff8a7a'], ['M MAP', '#8a8a99']].slice(0, 1) : [[wasInDungeon ? 'DUNGEON  DEPTH ' + depth : wasInMine ? 'MINESHAFT  DEPTH ' + depth : world.moon ? (depth <= 8 || !isUnderground() ? 'THE MOON' : 'THE MOON  DEPTH ' + depth) : depth <= 0 ? 'SURFACE' : 'DEPTH ' + depth, wasInDungeon ? '#b9c4ff' : '#ffffff'], [clockText(), world.blood ? '#ff6a6a' : daylight < 0.35 ? '#a9b8ff' : '#ffffff']];
    if (world.moon && rocketSpot) { var rd = Math.round(rocketSpot.x - p.x / TS); lines.push([Math.abs(rd) < 3 ? 'ROCKET: RIGHT HERE' : (rd < 0 ? '< ' : '') + 'ROCKET ' + Math.abs(rd) + (rd > 0 ? ' >' : ''), '#7ff0e0']); }
    if (world.difficulty !== 'classic') lines.push([DIFFICULTY[world.difficulty].label, world.difficulty === 'hardcore' ? '#ff5d73' : '#ffb340']);
    if (online()) lines.push(['ROOM ' + net.code + '  ' + playerCount() + '/' + MAX_PLAYERS + (world.friendlyFire ? '  PVP' : ''), '#9cf0ff']);
    if (cfg.fps) lines.push(['FPS ' + fpsValue + '  X ' + Math.floor(p.x / TS) + ' Y ' + Math.floor(p.y / TS) + '  ZOOM ' + scale, '#ffd84a']);
    for (var li = 0; li < lines.length; li++) drawText(G, lines[li][0], hudW - textWidth(lines[li][0]) - 6, 7 + li * 8, lines[li][1]);
    if (mapMode === 1 && !world.trial) drawMap(G, 9 + lines.length * 8);

    // Hotbar
    var slot = 20, gap = 2, n = 9, total = n * slot + (n - 1) * gap;
    var hx = Math.round((hudW - total) / 2), hy = hudH - slot - 5;
    for (var i = 0; i < n; i++) {
      var id = hotbar[i], x = hx + i * (slot + gap), count = id ? inv[id] | 0 : 0, selected = i === sel;
      G.fillStyle = selected ? 'rgba(40,36,20,0.85)' : 'rgba(10,10,16,0.7)';
      G.fillRect(x, hy, slot, slot);
      G.fillStyle = selected ? '#ffd84a' : '#3a3a4a';
      G.fillRect(x, hy, slot, 1); G.fillRect(x, hy + slot - 1, slot, 1); G.fillRect(x, hy, 1, slot); G.fillRect(x + slot - 1, hy, 1, slot);
      if (selected) { G.fillRect(x + 1, hy + 1, slot - 2, 1); G.fillRect(x + 1, hy + slot - 2, slot - 2, 1); G.fillRect(x + 1, hy + 1, 1, slot - 2); G.fillRect(x + slot - 2, hy + 1, 1, slot - 2); }
      if (id) {
        G.globalAlpha = count > 0 ? 1 : 0.3;
        G.drawImage(ICONS[id], x + 2, hy + 2);
        G.globalAlpha = 1;
        if (count > 0 && !(count === 1 && isGear(id))) { var ct = count > 999 ? '999' : String(count); drawText(G, ct, x + slot - textWidth(ct) - 2, hy + slot - 7, '#ffffff'); }
      }
      drawText(G, String(i + 1), x + 2, hy + 2, selected ? '#ffd84a' : 'rgba(255,255,255,0.6)');
    }
    var name = hotbar[sel] ? ITEMS[hotbar[sel]].name : 'EMPTY SLOT';
    if (hotbar[sel] === 'bow') name += '  (' + (inv.arrow | 0) + ' ARROWS)';
    drawText(G, name, Math.round(hudW / 2 - textWidth(name) / 2), hy - 9, '#ffd84a');

    var py = hy - 20;
    for (var u = popups.length - 1; u >= 0; u--) {
      var pp = popups[u];
      if (pp.text) continue;
      G.globalAlpha = Math.min(1, pp.t * 2);
      drawText(G, '+' + pp.n + ' ' + ITEMS[pp.id].name, hx, py, '#b6f5a0');
      G.globalAlpha = 1;
      py -= 8;
    }
    // Damage / heal numbers float above whoever they belong to.
    for (u = 0; u < popups.length; u++) {
      pp = popups[u];
      if (!pp.text) continue;
      var sx = (pp.wx - view.ox) * scale / uiScale, sy = ((pp.wy - view.oy) * scale - (1 - pp.t) * 40) / uiScale;
      drawText(G, pp.text, sx - textWidth(pp.text) / 2, sy, pp.color);
    }

    var bars = [];
    if (boss) bars.push({ label: 'SLIME KING', hp: boss.hp, max: boss.maxHp, col: boss.hp < boss.maxHp * 0.5 ? '#ff5d9e' : '#4a86ff' });
    if (eye) bars.push({ label: 'WATCHER EYE' + (eye.phase === 2 ? ' - ENRAGED' : ''), hp: eye.hp, max: eye.maxHp, col: eye.phase === 2 ? '#e84a5f' : '#b04aff' });
    if (world.trial) enemies.forEach(function (o) { if (o.trial) bars.push({ label: VOICES[o.type].name + (o.rage ? ' - ENRAGED' : o.phase > 1 ? ' - PHASE ' + o.phase : ''), hp: o.hp, max: o.maxHp, col: o.type === 'thragg' ? '#d8323c' : o.type === 'sukuna' ? '#e0507a' : o.type === 'juubito' ? '#4a9aff' : '#b04aff' }); });
    var dom = domainOf(); if (dom && dom.dom > DOMAIN_CAST) bars.push({ label: 'CRIMSON SHRINE  ' + Math.max(0, Math.ceil(DOMAIN_CAST + DOMAIN_TIME - dom.dom)) + 'S  -  HIT HIM TO BREAK IT', hp: dom.domHp, max: DOMAIN_BREAK, col: '#8a1a30' });
    for (var bi = 0; bi < bars.length; bi++) {
      var B = bars[bi], by0 = 5 + bi * 26, bw = Math.min(220, hudW - 60), bbx = Math.round(hudW / 2 - bw / 2), frac = Math.max(0, B.hp) / B.max;
      drawText(G, B.label, Math.round(hudW / 2 - textWidth(B.label) / 2), by0, '#ffd84a');
      G.fillStyle = 'rgba(0,0,0,0.7)'; G.fillRect(bbx - 2, by0 + 7, bw + 4, 10);
      G.fillStyle = '#10204a'; G.fillRect(bbx, by0 + 9, bw, 6);
      G.fillStyle = B.col; G.fillRect(bbx, by0 + 9, Math.round(bw * frac), 6);
      G.fillStyle = 'rgba(255,255,255,0.4)'; G.fillRect(bbx, by0 + 9, Math.round(bw * frac), 1);
      var hpT = Math.ceil(Math.max(0, B.hp)) + ' / ' + B.max;
      drawText(G, hpT, Math.round(hudW / 2 - textWidth(hpT) / 2), by0 + 19, '#ffffff');
    }
    var topY = bars.length ? 10 + bars.length * 26 : 30;
    if (toast.t > 0) {
      G.globalAlpha = Math.min(1, toast.t * 2);
      drawText(G, toast.text, Math.round(hudW / 2 - textWidth(toast.text) / 2), topY, '#ffffff');
      G.globalAlpha = 1;
    }
    if (hintTime > 0 && p.dead <= 0) {
      var hint = padName('jump') ? [padName('left') + ' MOVE   ' + keyText('jump') + ' JUMP   ' + padName('aim') + ' AIM', clickText() + ' USE SELECTED ITEM   ' + clickText(true) + ' PLACE / USE', padName('prev') + ' / ' + padName('next') + ' PICK AN ITEM   ' + keyText('craft') + ' CRAFT + EQUIP', keyText('use') + ' OPEN / TALK   ' + keyText('hook') + ' HOOK   ' + keyText('heal') + ' HEAL', keyText('map') + ' MAP   ' + padName('menu') + ' PAUSE'] : [keyText('left') + ' ' + keyText('right') + ' MOVE   ' + keyText('jump') + ' JUMP   ' + keyText('down') + ' DROP', 'LEFT CLICK USE SELECTED ITEM   RIGHT CLICK PLACE', '1-9 / WHEEL PICK AN ITEM   ' + keyText('craft') + ' CRAFT + EQUIP', keyText('use') + ' OPEN / TALK   ' + keyText('hook') + ' HOOK   ' + keyText('tele') + ' TELEPORT' + (petOn() === 'tails' ? '   ' + keyText('jutsu') + ' JUTSU' : ''), keyText('map') + ' MAP   ' + keyText('mute') + ' MUTE   ' + keyText('settings') + ' SETTINGS   ESC MENU'];
      G.globalAlpha = Math.min(1, hintTime / 1.5);
      for (var l = 0; l < hint.length; l++) drawText(G, hint[l], Math.round(hudW / 2 - textWidth(hint[l]) / 2), (topY + 14) + l * 9, '#ffffff');
      G.globalAlpha = 1;
    }

    if (speech) drawSpeech(G, hy - 16);
    if (mapMode === 2 && p.dead <= 0) drawMap(G, 0);

    if (p.dead > 0) {
      G.fillStyle = 'rgba(60,0,0,0.45)'; G.fillRect(0, 0, hudW, hudH);
      var dt = 'YOU DIED';
      drawText(G, dt, Math.round(hudW / 2 - textWidth(dt, 2) / 2), Math.round(hudH / 2 - 12), '#ff5d73', 2);
      var rt = world.trial ? 'THE TRIAL IS OVER' : diff().permadeath ? 'HARDCORE' : 'RESPAWNING...';
      drawText(G, rt, Math.round(hudW / 2 - textWidth(rt) / 2), Math.round(hudH / 2 + 4), '#ffffff');
    }
  }

  // ===================================================================
  // Minimap: one pixel per tile on an offscreen canvas, filled in as you see things. M cycles small, full, off.
  // ===================================================================
  var seen = null, pendingSeen = null, mapCanvas = null, mapCtx = null, mapImg = null, mapCells = [], mapT = 0, mapSaveT = 30, beds = [], bedT = 0, mapMode = 1;
  try { var mm = localStorage.getItem(MAP_KEY); if (mm === '0' || mm === '2') mapMode = +mm; } catch (e) {}
  var MAP_TILE = PROPS.map(function (q) { return q.color ? hexToRgb(q.color) : null; });
  MAP_TILE[WEB] = [176, 182, 198];
  var MAP_WALL = [null, [58, 38, 20], [46, 46, 52], [92, 64, 36], [78, 78, 86], [36, 41, 70], [50, 42, 68], [60, 42, 26], [40, 40, 48], [84, 88, 102]];
  function resetMap(arr) {
    seen = arr && arr.length === W * H ? arr : new Uint8Array(W * H);
    mapCanvas = makeCanvas(W, H); mapCtx = mapCanvas.getContext('2d'); mapImg = mapCtx.createImageData(W, H);
    mapCells = []; mapT = bedT = 0; mapSaveT = 30;
    for (var i = 0; i < seen.length; i++) if (seen[i]) mapPixel(i);
    mapCtx.putImageData(mapImg, 0, 0);
  }
  function mapPixel(i) {
    var c = MAP_TILE[tiles[i]] || MAP_WALL[walls[i]] || (((i / W) | 0) < skyTop[i % W] ? (world && world.moon ? [12, 13, 24] : [104, 160, 226]) : [22, 20, 28]), d = mapImg.data, k = i * 4;
    d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
  }
  function mapTick(dt) {
    if (!seen || seen.length !== W * H) return;
    mapT -= dt;
    if (mapT <= 0 && player.dead <= 0) {                    // anything lit and on screen counts as explored
      mapT = 0.2;
      var cx = Math.floor(player.x / TS), cy = Math.floor(player.y / TS);
      var x0 = Math.max(0, cx - 45, Math.floor(view.ox / TS)), x1 = Math.min(W - 1, cx + 45, Math.floor((view.ox + bufW) / TS));
      var y0 = Math.max(0, cy - 28, Math.floor(view.oy / TS)), y1 = Math.min(H - 1, cy + 28, Math.floor((view.oy + bufH) / TS));
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        var i = y * W + x;
        if (!seen[i] && lightAt(x, y) > 3) { seen[i] = 1; mapCells.push(i); }
      }
    }
    if (mapCells.length) {
      var ax = W, ay = H, bx = 0, by = 0;
      for (var k = 0; k < mapCells.length; k++) {
        var c = mapCells[k], mx = c % W, my = (c / W) | 0;
        mapPixel(c);
        if (mx < ax) ax = mx; if (mx > bx) bx = mx; if (my < ay) ay = my; if (my > by) by = my;
      }
      mapCells.length = 0;
      mapCtx.putImageData(mapImg, 0, 0, ax, ay, bx - ax + 1, by - ay + 1);
    }
    bedT -= dt;
    if (bedT <= 0 && mapMode) { bedT = 2; beds = []; for (var b = tiles.indexOf(BED_L); b >= 0; b = tiles.indexOf(BED_L, b + 1)) beds.push([b % W, (b / W) | 0]); }
    if (isClient()) { mapSaveT -= dt; if (mapSaveT <= 0) { mapSaveT = 30; keepGuestMap(); } }
  }
  // A guest's map lives in their own browser (the last world they visited); the host's is in the world save.
  function guestMapKey() { return [world.host, world.name, world.seedText, world.size].join('|') + (world.moon ? '|moon' : ''); }
  function keepGuestMap() {
    if (!isClient() || !seen || !world) return;
    try { localStorage.setItem(MAP_SEEN_KEY, JSON.stringify({ k: guestMapKey(), s: rleEncode(seen) })); } catch (e) {}
  }
  function guestMap() {
    try { var d = JSON.parse(localStorage.getItem(MAP_SEEN_KEY) || 'null'); return d && d.k === guestMapKey() ? rleDecode(d.s, W * H) : null; } catch (e) { return null; }
  }
  function cycleMap() {
    mapMode = (mapMode + 1) % 3; bedT = 0;
    try { localStorage.setItem(MAP_KEY, String(mapMode)); } catch (e) {}
    showToast(mapMode === 2 ? 'FULL MAP' : mapMode ? 'MINIMAP' : 'MAP OFF', 1);
  }
  function drawMap(G, top) {
    if (!mapCanvas || mapCanvas.width !== W) return;
    var big = mapMode === 2, s = big ? Math.min((hudW - 24) / W, (hudH - 84) / H, 2) : 1;
    var mw = big ? Math.floor(W * s) : Math.min(100, W), mh = big ? Math.floor(H * s) : 60;
    var mx = big ? Math.round((hudW - mw) / 2) : hudW - mw - 6, my = big ? Math.round((hudH - 44 - mh) / 2) + 6 : top;
    var ptx = (player.x + 6) / TS, pty = (player.y + 15) / TS;
    var sx = big ? 0 : clamp(Math.round(ptx - mw / 2), 0, W - mw), sy = big ? 0 : clamp(Math.round(pty - mh / 2), 0, H - mh);
    G.fillStyle = '#0b0b0f'; G.fillRect(mx - 2, my - 2, mw + 4, mh + 4);
    G.fillStyle = '#4a4a5c'; G.fillRect(mx - 1, my - 1, mw + 2, mh + 2);
    G.fillStyle = '#08080d'; G.fillRect(mx, my, mw, mh);
    G.imageSmoothingEnabled = s < 1;
    G.drawImage(mapCanvas, sx, sy, mw / s, mh / s, mx, my, mw, mh);
    G.imageSmoothingEnabled = false;
    function at(tx, ty, pin) {                              // pin: keep far markers on the rim of the small map
      var x = Math.round((tx - sx) * s), y = Math.round((ty - sy) * s);
      if (x < 2 || y < 2 || x > mw - 3 || y > mh - 3) { if (!pin) return null; x = clamp(x, 3, mw - 4); y = clamp(y, 3, mh - 4); }
      return [mx + x, my + y];
    }
    beds.forEach(function (b) {
      var mine2 = bedAt && bedAt.x === b[0] && bedAt.y === b[1], q = at(b[0] + 1, b[1], mine2);
      if (!q) return;
      G.fillStyle = mine2 ? '#ffd84a' : '#10101a'; G.fillRect(q[0] - 4, q[1] - 3, 9, 6);
      G.fillStyle = '#e8414f'; G.fillRect(q[0] - 3, q[1] - 1, 7, 3);
      G.fillStyle = '#ffffff'; G.fillRect(q[0] - 3, q[1] - 2, 2, 3);
    });
    for (var id in remotes) {
      var r = remotes[id], rq = r.dead ? null : at((r.dx + 6) / TS, (r.dy + 15) / TS, true);
      if (rq) { G.fillStyle = '#10101a'; G.fillRect(rq[0] - 2, rq[1] - 2, 5, 5); G.fillStyle = '#9cf0ff'; G.fillRect(rq[0] - 1, rq[1] - 1, 3, 3); }
    }
    var rk2 = rocketSpot && at(rocketSpot.x, rocketSpot.y - 1, !!world.moon);
    if (rk2) { G.fillStyle = '#10101a'; G.fillRect(rk2[0] - 2, rk2[1] - 3, 5, 7); G.fillStyle = '#ff5d5d'; G.fillRect(rk2[0] - 1, rk2[1] - 2, 3, 5); G.fillStyle = '#ffffff'; G.fillRect(rk2[0], rk2[1] - 1, 1, 2); }
    var me = at(ptx, pty, true);
    G.fillStyle = '#10101a'; G.fillRect(me[0] - 2, me[1] - 2, 5, 5);
    G.fillStyle = Math.floor(gameTime * 3) % 2 ? '#ffffff' : '#ffd84a'; G.fillRect(me[0] - 1, me[1] - 1, 3, 3);
    if (big) drawText(G, 'MAP   YELLOW: YOU' + (online() ? '   BLUE: PLAYERS' : '') + '   BED: RED, GOLD FRAME = YOUR SPAWN   ' + keyText('map').toUpperCase() + ' TO CLOSE', mx, my + mh + 5, '#b9b9c6');
  }

  // ===================================================================
  // Crafting + inventory panel
  // ===================================================================
  var craftEl = $('craft');

  function setCraftOpen(v) {
    if (v !== craftOpen && running) sfx(v ? 'open' : 'shut');
    craftOpen = v;
    craftEl.hidden = !v;
    if (v) { closeChest(); closeShop(); closeCheats(); }
    if (v) { nearBench = benchNearby(); renderCraft(); }
    mouse.l = mouse.r = false;
  }

  function iconImg(id, dim) { return '<img class="pix" alt="" src="' + ICON_URLS[id] + '"' + (dim ? ' style="opacity:.25"' : '') + '>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function owned(id) { return isGear(id) && (inv[id] | 0) > 0; }
  function bossBeaten() { return !!world && (world.bossBeaten === true || (world.kingKills | 0) + (world.eyeKills | 0) > 0); }
  function canCraft(r) {
    if (!has(r.addon) || (r.bench && !nearBench)) return false;
    if (owned(r.out) || (r.boss && !bossBeaten())) return false;
    for (var k in r.need) if ((inv[k] | 0) < r.need[k]) return false;
    return true;
  }

  // Addon items can't enter a world that was made without the addon.
  function dropLocked(dict) { for (var k in dict) if (!isItem(k) || !has(ITEMS[k].addon)) delete dict[k]; return dict; }
  function worn(id) { return armorId() === id || accId() === id; }
  function accHtml() {
    var id = accId(), it = accessory(), own = ITEM_ORDER.filter(function (k) { return ITEMS[k].kind === 'accessory' && (inv[k] | 0) > 0; });
    return '<button type="button" id="acc-slot" class="armor-slot' + (id ? ' on' : '') + '" data-acc=""' + (id ? '' : ' disabled') + '>' + iconImg(id || 'cloud_boots', !id) +
      '<span><em>ACCESSORY SLOT</em><b>' + (it ? esc(it.name) : 'Empty') + '</b><small>' + (it ? esc(it.desc) + (/[.!?]$/.test(it.desc) ? '' : '.') + ' Click to take off.' : own.length ? 'Pick one to wear it. Only one at a time.' : 'Find, craft or buy one.') + '</small></span></button>' +
      (own.length ? '<div class="armor-sets">' + own.map(function (k) {
        return '<button type="button" data-acc="' + k + '"' + (k === id ? ' class="on" aria-pressed="true"' : '') + ' title="' + esc(ITEMS[k].name + ': ' + ITEMS[k].desc) + '" aria-label="Equip ' + esc(ITEMS[k].name) + '">' + iconImg(k) + '</button>';
      }).join('') + '</div>' : '');
  }
  function renderCraft() {
    if (!craftOpen) return;
    invDirty = false;
    var st = $('station');
    st.className = 'station ' + (nearBench ? 'ok' : 'no');
    st.textContent = nearBench ? '✓ Near a workbench: every recipe is unlocked.' : 'Stand near a workbench to craft tools and armor.';

    var ar = armor(), aid = armorId(), bar = '';
    for (var h = 0; h < 9; h++) {
      var hid = hotbar[h], hn = hid ? ITEMS[hid].name : 'Empty';
      bar += '<button type="button" data-slot="' + h + '"' + (h === sel ? ' class="on" aria-pressed="true"' : '') + ' title="' + esc(hn) + '" aria-label="Slot ' + (h + 1) + ': ' + esc(hn) + '">' +
        (hid ? iconImg(hid, (inv[hid] | 0) <= 0) : '') + '<span class="slot">' + (h + 1) + '</span></button>';
    }
    $('slots').innerHTML = bar;
    var sets = ITEM_ORDER.filter(function (id) { return ITEMS[id].kind === 'armor' && (inv[id] | 0) > 0; });
    $('equip').innerHTML =
      '<button type="button" id="armor-slot" class="armor-slot' + (aid ? ' on' : '') + '" data-armor=""' + (aid ? '' : ' disabled') + '>' + iconImg(aid || 'iron_armor', !aid) +
      '<span><em>ARMOR SLOT</em><b>' + (ar ? esc(ar.name) : 'Empty') + '</b><small>' +
      (ar ? '+' + ar.defense + ' defense' + (ar.run ? ', faster run, higher jump' : '') + '. Click to take off.' : sets.length ? 'Pick a set to wear it.' : 'Craft armor at a workbench.') + '</small></span></button>' +
      (sets.length ? '<div class="armor-sets">' + sets.map(function (id) {
        return '<button type="button" data-armor="' + id + '"' + (id === aid ? ' class="on" aria-pressed="true"' : '') + ' title="' + esc(ITEMS[id].name) + ' (+' + ITEMS[id].defense + ')" aria-label="Equip ' + esc(ITEMS[id].name) + '">' + iconImg(id) + '<span class="n">+' + ITEMS[id].defense + '</span></button>';
      }).join('') + '</div>' : '') + accHtml();

    var html = '';
    RECIPES.forEach(function (r, i) {
      if (!has(r.addon)) return;                           // recipes from addons this world wasn't made with stay hidden
      var it = ITEMS[r.out], isOwned = owned(r.out);
      var mats = Object.keys(r.need).map(function (k) {
        var have = inv[k] | 0, need = r.need[k];
        return '<span class="' + (have >= need ? 'have' : 'miss') + '">' + esc(ITEMS[k].name) + ' ' + Math.min(have, 999) + '/' + need + '</span>';
      }).join(' &middot; ');
      var tag = isOwned ? '<span class="tag owned">Owned</span>' : (r.boss && !bossBeaten() ? '<span class="tag need">Beat a boss first</span>' : '') + (r.bench && !nearBench ? '<span class="tag need">Workbench</span>' : '');
      html += '<button type="button" class="recipe" data-r="' + i + '" data-out="' + r.out + '"' + (it.desc ? ' title="' + esc(it.desc) + '"' : '') + (canCraft(r) ? '' : ' disabled') + '>' +
        iconImg(r.out) + '<span><span class="name">' + esc(it.name) + (r.n > 1 ? ' <small>&times;' + r.n + '</small>' : '') + tag + '</span>' +
        '<span class="mats">' + mats + '</span></span></button>';
    });
    $('recipes').innerHTML = html;

    var inner = '';
    ITEM_ORDER.forEach(function (id) {
      var n = inv[id] | 0;
      if (n <= 0) return;
      var slotNo = hotbar.indexOf(id), fixed = !usable(id);
      var kind = ITEMS[id].kind;
      var label = ITEMS[id].name + (fixed ? (kind === 'material' ? ' (crafting material)' : kind === 'ammo' ? ' (ammo for the bow)' : kind === 'trinket' ? ' (always active: slimes are friendly)' : kind === 'armor' || kind === 'accessory' ? (worn(id) ? ' (wearing it)' : ' (click to equip)') : '') : '') + (ITEMS[id].desc ? ': ' + ITEMS[id].desc : '');
      if (kind === 'armor' || kind === 'accessory') fixed = false;
      inner += '<button type="button" data-id="' + id + '" title="' + esc(label) + '" aria-label="' + esc(label) + '"' + (fixed ? ' class="fixed"' : '') + '>' +
        iconImg(id) + (n > 1 ? '<span class="n">' + Math.min(n, 999) + '</span>' : '') +
        (slotNo >= 0 ? '<span class="slot">' + (slotNo + 1) + '</span>' : worn(id) ? '<span class="slot">ON</span>' : '') + '</button>';
    });
    $('inv').innerHTML = inner || '<p class="hint">Nothing yet. Go punch a tree!</p>';
  }

  function craft(r) {
    if (!canCraft(r)) { sfx('deny'); return false; }
    for (var k in r.need) {
      take(k, r.need[k]);
      var at = hotbar.indexOf(k);
      if (isGear(k) && !inv[k] && at >= 0) hotbar[at] = hotbar.indexOf(r.out) < 0 ? r.out : null;      // an upgrade keeps its hotbar slot
    }
    give(r.out, r.n);
    if (CRAFT_ACH[r.out]) award(CRAFT_ACH[r.out]);
    sfx('craft');
    renderCraft();
    return true;
  }

  $('recipes').addEventListener('click', function (e) {
    var b = e.target.closest('.recipe');
    if (b && !b.disabled) craft(RECIPES[+b.getAttribute('data-r')]);
  });
  $('inv').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-id]');
    if (!b) return;
    var id = b.getAttribute('data-id');
    var k = ITEMS[id].kind;
    if (k === 'armor') { equipArmor(id === armorId() ? null : id); renderCraft(); return; }
    if (k === 'accessory') { equipAcc(id === accId() ? null : id); renderCraft(); return; }
    if (!usable(id)) { showToast(k === 'material' ? 'USED FOR CRAFTING' : k === 'ammo' ? 'ARROWS ARE USED BY THE BOW' : k === 'coin' ? 'SPEND COINS AT MERCHANTS' : 'ALWAYS ACTIVE WHILE YOU CARRY IT', 1.6); return; }
    var old = hotbar.indexOf(id);
    if (old >= 0) hotbar[old] = hotbar[sel];
    hotbar[sel] = id;
    renderCraft();
  });
  $('equip').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-armor]');
    if (b && !b.disabled) { equipArmor(b.getAttribute('data-armor')); renderCraft(); }
    var c = e.target.closest('button[data-acc]');
    if (c && !c.disabled) { equipAcc(c.getAttribute('data-acc')); renderCraft(); }
  });
  $('slots').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-slot]');
    if (!b) return;
    if (e.shiftKey) hotbar[+b.getAttribute('data-slot')] = null; else sel = +b.getAttribute('data-slot');
    renderCraft();
  });
  $('craft-close').addEventListener('click', function () { setCraftOpen(false); });

  // ===================================================================
  // Chest panel
  // ===================================================================
  var chestEl = $('chest');
  function openChest(x, y) {
    setCraftOpen(false); closeShop(); closeCheats();
    chestAt = idx(x, y);
    if (!chests[chestAt]) chests[chestAt] = {};
    var ctile = tileAt(x, y);
    $('chest-title').textContent = ctile === DUNGEON_CHEST ? 'DUNGEON CHEST' : ctile === IRON_CHEST ? 'IRON CHEST' : y > skyTop[x] + 25 ? 'OLD CHEST' : 'CHEST';
    if (ctile !== CHEST) award('loot');
    if (isClient()) netSend({ t: 'chestOpen', i: chestAt });     // the host owns chest contents
    chestEl.hidden = false;
    renderChest();
    sfx('chest');
  }
  // Piggy Bank and Summoning Scroll share one simple side panel slot. Opening anything else closes it.
  var sideOpen = null, sideAt = null;
  function openSide(id, at) {
    setCraftOpen(false); closeChest(); closeShop(); closeCheats();
    sideOpen = id; sideAt = at || null;
    $(id).hidden = false;
    mouse.l = mouse.r = false;
  }
  function closeSide() {
    if (!sideOpen) return;
    $(sideOpen).hidden = true; sideOpen = null; sideAt = null;
    mouse.l = mouse.r = false;
  }
  function openPiggy(x, y) { openSide('piggy', { x: x, y: y, tile: PIGGY }); renderPiggy(); sfx('coin'); }
  function renderPiggy() {
    var mine0 = inv.coin | 0;
    $('piggy-cheat').hidden = !world.cheatsEnabled;
    $('piggy-mine').textContent = mine0; $('piggy-bank').textContent = bank().coins;
    [].forEach.call($('piggy').querySelectorAll('[data-pay]'), function (b) { var v = b.getAttribute('data-pay'); b.disabled = world.cheatsEnabled === true || (v === 'all' ? mine0 < 1 : mine0 < +v); });
  }
  // One way: coins leave this world for the balance every world shares. Both sides are written at once.
  function deposit(n) {
    n = Math.min(Math.floor(n), inv.coin | 0);
    if (!(n > 0)) return false;
    if (world.cheatsEnabled || world.trial) {                // coins in a cheat world are free, so they can't buy things for every world
      showToast('COINS FROM A [CHEATS] WORLD CAN\'T BE BANKED', 3); sfx('deny');
      return false;
    }
    var b = bank();
    b.coins += n;
    if (!saveBank(b)) { showToast('THIS BROWSER IS OUT OF ROOM: NOTHING PAID IN', 2.5); sfx('deny'); return false; }
    take('coin', n);
    if (isClient()) sendGear(); else saveGame();
    sfx('coin');
    showToast('PAID IN ' + n + ' COINS. SAVED UP: ' + b.coins, 2);
    notePaid(n);
    renderPiggy();
    return true;
  }
  $('piggy').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pay]');
    if (b && !b.disabled) deposit(b.getAttribute('data-pay') === 'all' ? Infinity : +b.getAttribute('data-pay'));
  });
  function openSummon() { openSide('summon'); renderSummon(); sfx('chime'); }
  function allyIcon(k) {                                   // the monster itself, fitted into an icon
    var src = SLIME_TEX[k] || (k === 'spider' ? SPIDER_TEX[0] : k === 'zombie' ? ZOMBIE_TEX[0] : k === 'skeleton' ? SKEL_TEX[0] : k === 'crawler' ? CRAWLER_TEX[0] : k === 'drifter' ? DRIFTER_TEX[0] : k === 'nighteye' ? NIGHTEYE_TEX : k === 'king' ? KING_TEX : EYE_TEX[0]);
    var c = makeCanvas(32, 32), q = c.getContext('2d'), s = Math.min(32 / src.width, 32 / src.height);
    q.imageSmoothingEnabled = false;
    q.drawImage(src, (32 - src.width * s) / 2, (32 - src.height * s) / 2, src.width * s, src.height * s);
    return '<img class="pix" alt="" src="' + c.toDataURL() + '">';
  }
  function renderSummon() {
    var mine0 = myAlly(), sl = world.slain || {}, html = '';
    $('summon-now').textContent = mine0 ? ALLIES[mine0.kind].name + ' is fighting for you.' : 'No ally right now.';
    $('summon-now').className = 'station ' + (mine0 ? 'ok' : 'no');
    if (mine0) html += '<button type="button" class="recipe" data-ally=""><span></span><span><span class="name">Send your ally home</span></span></button>';
    ALLY_ORDER.forEach(function (k) {
      if (!(sl[k] > 0)) return;
      var A = ALLIES[k];
      html += '<button type="button" class="recipe" data-ally="' + k + '">' + allyIcon(k) + '<span><span class="name">' + A.name + (A.boss ? '<span class="tag">Boss</span>' : '') + '</span><span class="mats">' + A.hp + ' health &middot; ' + A.dmg + ' damage' + (A.fly ? ' &middot; flies' : '') + '</span></span></button>';
    });
    $('summon-list').innerHTML = html || '<p class="hint">Nothing yet. Defeat an enemy in this world first.</p>';
  }
  $('summon').addEventListener('click', function (e) { var b = e.target.closest('[data-ally]'); if (b) askAlly(b.getAttribute('data-ally')); });
  [].forEach.call(document.querySelectorAll('[data-close-side]'), function (b) { b.addEventListener('click', closeSide); });

  function closeChest() {
    closeSide();
    if (chestAt < 0) return;
    chestAt = -1;
    chestEl.hidden = true;
    mouse.l = mouse.r = false;
  }
  function stackButtons(dict, showSlots) {
    var html = '';
    ITEM_ORDER.forEach(function (id) {
      var n = dict[id] | 0;
      if (n <= 0) return;
      var slotNo = showSlots ? hotbar.indexOf(id) : -1, label = ITEMS[id].name + ' \u00d7' + n + (ITEMS[id].desc ? ': ' + ITEMS[id].desc : '');
      html += '<button type="button" data-id="' + id + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + iconImg(id) +
        (n > 1 ? '<span class="n">' + Math.min(n, 999) + '</span>' : '') + (slotNo >= 0 ? '<span class="slot">' + (slotNo + 1) + '</span>' : '') + '</button>';
    });
    return html;
  }
  function renderChest() {
    if (chestAt < 0) return;
    invDirty = false;
    var c = chests[chestAt] || {};
    $('chest-count').textContent = '(' + Object.keys(c).length + ' / ' + CHEST_SLOTS + ')';
    $('chest-items').innerHTML = stackButtons(c, false) || '<p class="hint">Empty.</p>';
    $('chest-inv').innerHTML = stackButtons(inv, true) || '<p class="hint">You have nothing to store.</p>';
  }
  function moveToChest(id, n) {
    var c = chests[chestAt];
    if (!c[id] && Object.keys(c).length >= CHEST_SLOTS) { showToast('THE CHEST IS FULL', 1.2); sfx('deny'); return false; }
    n = Math.min(n, inv[id] | 0);
    if (n <= 0) return false;
    take(id, n);
    c[id] = (c[id] | 0) + n;
    if (!inv[id]) { var slot = hotbar.indexOf(id); if (slot >= 0) hotbar[slot] = null; }   // frees the hotbar slot
    if (isClient()) netSend({ t: 'chestPut', i: chestAt, id: id, n: n }); else chestSync(chestAt);
    return true;
  }
  function chestSync(i) { netEvent({ t: 'chest', i: i, c: chests[i] || {} }); }
  function moveFromChest(id, n) {
    var c = chests[chestAt];
    n = Math.min(n, c[id] | 0);
    if (n <= 0) return false;
    if (isClient()) { netSend({ t: 'chestTake', i: chestAt, id: id, n: n }); return true; }   // the host hands it over, so two players can't both get it
    c[id] -= n;
    if (c[id] <= 0) delete c[id];
    give(id, n, true);
    chestSync(chestAt);
    return true;
  }
  $('chest-items').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-id]');
    if (!b || chestAt < 0) return;
    if (moveFromChest(b.getAttribute('data-id'), e.shiftKey ? 1 : Infinity)) sfx('place');
    renderChest();
  });
  $('chest-inv').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-id]');
    if (!b || chestAt < 0) return;
    if (moveToChest(b.getAttribute('data-id'), e.shiftKey ? 1 : Infinity)) sfx('place');
    renderChest();
  });
  $('chest-take').addEventListener('click', function () {
    if (chestAt < 0) return;
    Object.keys(chests[chestAt]).forEach(function (id) { moveFromChest(id, Infinity); });
    sfx('chest'); renderChest();
  });
  $('chest-store').addEventListener('click', function () {
    if (chestAt < 0) return;
    ITEM_ORDER.forEach(function (id) { if ((inv[id] | 0) > 0 && hotbar.indexOf(id) < 0 && !isGear(id)) moveToChest(id, Infinity); });
    sfx('chest'); renderChest();
  });
  $('chest-close').addEventListener('click', closeChest);

  // ===================================================================
  // NPC shop panel
  // ===================================================================
  var shopEl = $('shop');
  function openShop(n) {
    setCraftOpen(false); closeChest(); closeCheats();
    shopNpc = n;
    $('shop-title').textContent = NPC_INFO[n.type].name.toUpperCase();
    $('shop-greet').textContent = NPC_INFO[n.type].greet;
    shopEl.hidden = false;
    renderShop();
    sfx('chime');
  }
  function closeShop() {
    closeSide();
    if (!shopNpc) return;
    shopNpc = null;
    shopEl.hidden = true;
    mouse.l = mouse.r = false;
  }
  function renderShop() {
    if (!shopNpc) return;
    invDirty = false;
    var coins = inv.coin | 0, html = '';
    $('shop-coins').textContent = coins;
    shopNpc.stock.forEach(function (o, i) {
      var it = ITEMS[o.id], isOwned = owned(o.id), ok = coins >= o.price && !isOwned;
      html += '<button type="button" class="recipe" data-i="' + i + '" data-id="' + o.id + '"' + (it.desc ? ' title="' + esc(it.desc) + '"' : '') + (ok ? '' : ' disabled') + '>' + iconImg(o.id) +
        '<span><span class="name">' + esc(it.name) + (o.n > 1 ? ' <small>&times;' + o.n + '</small>' : '') + (isOwned ? '<span class="tag owned">Owned</span>' : '') + '</span>' +
        '<span class="mats"><span class="' + (coins >= o.price ? 'have' : 'miss') + '">' + o.price + ' coins</span></span></span></button>';
    });
    $('shop-items').innerHTML = html;
  }
  function buy(i) {
    if (!shopNpc) return false;
    var o = shopNpc.stock[i];
    if (!o || (inv.coin | 0) < o.price || owned(o.id)) { sfx('deny'); return false; }
    take('coin', o.price);
    give(o.id, o.n);
    award('trade');
    sfx('coin');
    renderShop();
    return true;
  }
  $('shop-items').addEventListener('click', function (e) {
    var b = e.target.closest('.recipe');
    if (b && !b.disabled) buy(+b.getAttribute('data-i'));
  });
  $('shop-close').addEventListener('click', closeShop);

  // ===================================================================
  // Cheat panel (only for worlds created with "Enable cheats")
  // ===================================================================
  var cheatsEl = $('cheats'), cheatsOpen = false;
  var CHEAT_SPAWNS = [['eye', 'Watcher Eye'], ['nighteye', 'Night Eye'], ['king', 'Slime King'], ['merchant', 'Traveling Merchant'], ['miner', 'Miner Skeleton'], ['slime:green', 'Green Slime'],
                      ['slime:blue', 'Blue Slime'], ['slime:red', 'Red Slime'], ['spider', 'Spider'], ['skeleton', 'Skeleton'], ['zombie', 'Zombie'], ['crawler', 'Moon Crawler'], ['drifter', 'Drifter']];
  function openCheats() {
    if (isClient()) { showToast(world.cheatsEnabled ? 'ONLY THE HOST CAN USE CHEATS' : 'CHEATS ARE OFF FOR THIS WORLD', 1.6); return; }
    if (!cheatsOn()) { showToast('CHEATS ARE OFF FOR THIS WORLD', 1.6); return; }
    setCraftOpen(false); closeChest(); closeShop();
    cheatsOpen = true;
    cheatsEl.hidden = false;
    renderCheats();
  }
  function closeCheats() {
    if (!cheatsOpen) return;
    cheatsOpen = false;
    cheatsEl.hidden = true;
    mouse.l = mouse.r = false;
  }
  function renderCheats() {
    if (!cheatsOn()) return;
    var cheatKey = world.addons.join();
    if ($('cheat-items').getAttribute('data-for') !== cheatKey) {
      $('cheat-items').setAttribute('data-for', cheatKey);
      $('cheat-items').innerHTML = ITEM_ORDER.filter(function (id) { return has(ITEMS[id].addon); }).map(function (id) {
        return '<button type="button" data-id="' + id + '" title="' + esc(ITEMS[id].name) + '" aria-label="Add ' + esc(ITEMS[id].name) + '">' + iconImg(id) + '</button>';
      }).join('');
      $('cheat-spawns').innerHTML = CHEAT_SPAWNS.map(function (c) { return '<button type="button" data-spawn="' + c[0] + '">' + c[1] + '</button>'; }).join('');
    }
    [].forEach.call(cheatsEl.querySelectorAll('[data-cheat]'), function (b) { b.setAttribute('aria-pressed', cheat[b.getAttribute('data-cheat')] ? 'true' : 'false'); });
  }
  function cheatGive(id) {
    if (!cheatsOn() || !ITEMS[id] || !has(ITEMS[id].addon)) return;
    var k = ITEMS[id].kind;
    var n = isGear(id) ? 1 : id === 'coin' ? 100 : (k === 'potion' || k === 'tele' || id === 'bomb' || k === 'summon' || isChest(ITEMS[id].place)) ? 10 : 50;
    give(id, n);
    showToast('ADDED ' + n + ' ' + ITEMS[id].name.toUpperCase(), 1.2);
    sfx('place');
  }
  // Spawn near the cursor when it's on screen, otherwise near the player.
  // Spawn right next to the player, on the left (the cheat panel covers the right side of the screen),
  // stepping further out each time so things don't pile up on one tile.
  var cheatSpawnN = 0;
  function cheatSpawn(what) {
    if (!cheatsOn() || !running) return false;
    var p = player, ptx = Math.floor((p.x + p.w / 2) / TS), feet = Math.floor((p.y + p.h - 1) / TS);
    var off = -(3 + (cheatSpawnN++ % 4) * 2), cx = clamp(ptx + off, 2, W - 3), ok = false;
    var label = what;
    for (var c = 0; c < CHEAT_SPAWNS.length; c++) if (CHEAT_SPAWNS[c][0] === what) label = CHEAT_SPAWNS[c][1];
    if (what === 'king') ok = summonBoss(false, player, true);
    else if (what === 'eye') ok = summonEye(false, player, true);
    else if (what === 'merchant' || what === 'miner') {
      if (npcOf(what)) { showToast(label.toUpperCase() + ' IS ALREADY HERE', 1.6); return false; }
      ok = !!spawnNpc(what, cx * TS + 8, feet * TS + 8, false);
    } else {
      var parts = what.split(':'), type = parts[0], kind = parts[1];
      if (type === 'nighteye') {
        for (var dy = 4; dy >= 1 && !ok; dy--) ok = !!spawnEnemy(type, cx, feet - dy);
        for (var dy2 = 4; dy2 >= 1 && !ok; dy2--) ok = !!spawnEnemy(type, clamp(ptx - off, 2, W - 3), feet - dy2);
      } else {
        var M = type === 'slime' ? { w: 14, h: 10 } : MONSTERS[type];
        var spot = findSpot(M.w, M.h, cx, feet + 1, 0, 6) || findSpot(M.w, M.h, ptx, feet + 1, 2, 12);
        if (spot) ok = !!spawnEnemy(type, Math.floor((spot.x + M.w / 2) / TS), Math.floor((spot.y + M.h) / TS) - 1, kind);
      }
    }
    if (ok) { if (what !== 'king' && what !== 'eye' && what !== 'merchant' && what !== 'miner') showToast('SPAWNED ' + label.toUpperCase(), 1.2); sfx('place'); }
    else showToast('NO ROOM TO SPAWN ' + label.toUpperCase() + ' HERE', 1.6);
    return ok;
  }
  function setCheat(k, v) {
    if (!cheatsOn() || !(k in cheat)) return;
    cheat[k] = !!v;
    if (k === 'fly' && !v) {                        // landing inside blocks? pop up to open air
      var p = player;
      for (var up = 0; up < H && !rectFree(p.x, p.y, p.w, p.h); up++) p.y -= TS;
      p.vy = 0;
    }
    showToast((k === 'god' ? 'GOD MODE' : k === 'fly' ? 'NOCLIP / FLY' : 'INSTANT MINE') + (v ? ' ON' : ' OFF'), 1.2);
    renderCheats();
  }
  function cheatTime(h) { if (!cheatsOn()) return; world.time = (((h - 6 + 24) % 24) / 24) * DAY_LENGTH; updateDay(0); }
  $('cheat-items').addEventListener('click', function (e) { var b = e.target.closest('button[data-id]'); if (b) cheatGive(b.getAttribute('data-id')); });
  $('cheat-spawns').addEventListener('click', function (e) { var b = e.target.closest('button[data-spawn]'); if (b) cheatSpawn(b.getAttribute('data-spawn')); });
  cheatsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cheat]');
    if (b) setCheat(b.getAttribute('data-cheat'), !cheat[b.getAttribute('data-cheat')]);
  });
  $('cheat-day').addEventListener('click', function () { cheatTime(8); });
  $('cheat-night').addEventListener('click', function () { cheatTime(22); });
  $('cheat-clear').addEventListener('click', function () {
    if (!cheatsOn()) return;
    enemies = []; boss = null; eye = null;
    showToast('ALL ENEMIES CLEARED', 1.2);
  });
  $('cheats-close').addEventListener('click', closeCheats);
  $('cheats-open').addEventListener('click', function () { setPaused(false); openCheats(); });

  // ===================================================================
  // Multiplayer: room codes over a WebSocket room relay, host-authoritative world
  // ===================================================================
  // Every player opens one WebSocket to /api/room on this site: a Cloudflare Durable Object in
  // production (functions/api/room.js + worker/), or tools/devserver.py locally, with the same
  // protocol. The relay only forwards messages; it has no game logic.
  // The host runs the real world (tiles, chests, doors, time, monsters, bosses, merchants) and
  // streams it to up to 3 guests. Guests run their own movement and inventory, send requests
  // for world edits, and report hits; the host applies them and syncs the results to everyone.
  var MAX_PLAYERS = 4, NET_VERSION = 8, NAME_KEY = 'tvws.sandbox.name';
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var net = freshNet(), netGiveTo = null, remoteAction = false, myName = '', guestTag = '';
  function freshNet() { return { role: 'off', sock: null, code: '', myId: 'h', clients: {}, hostConn: null, seq: 0, sendT: 0, invT: 5, tileKeys: null, joining: null, hostAfter: false, status: '', statusBad: false }; }
  function isHost() { return net.role === 'host'; }
  function isClient() { return net.role === 'client'; }
  function online() { return net.role !== 'off'; }
  function randomCode() { var c = ''; for (var i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return c; }
  function cleanName(n) { return String(n || '').replace(/[^A-Za-z0-9 _.\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); }
  function chosenName() {
    var n = cleanName($('mp-name').value);
    if (!n) { try { n = cleanName(localStorage.getItem(NAME_KEY)); } catch (e) {} }
    if (!n) { if (!guestTag) guestTag = 'Guest-' + (1000 + Math.floor(Math.random() * 9000)); n = guestTag; }
    return n;
  }

  // ---- the room relay: one WebSocket per player.
  // Protocol (same for the Durable Object and tools/devserver.py):
  //   connect  /api/room?code=ABCDE&role=host            or  ...&role=guest&id=<guest id>
  //   server → host   {t:'hosting'} | {t:'taken'}, then {t:'join',id} {t:'d',from,d} {t:'leave',id}
  //   server → guest  {t:'joined'} | {t:'no-room'} | {t:'full'}, then {t:'d',d} {t:'closed'}
  //   host → server   {t:'d',to,d} (one guest)  {t:'b',d,x} (all guests except x)  {t:'kick',id}
  //   guest → server  {t:'d',d}          either: {t:'ping'} → {t:'pong'}
  // ?room=ws://host:port/api/room points the game at another relay (testing).
  function roomUrl(q) {
    var m = /[?&]room=([^&]+)/.exec(window.location.search);
    var base = m ? decodeURIComponent(m[1]) : desk && desk.room ? desk.room : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/room';
    return base + (base.indexOf('?') < 0 ? '?' : '&') + q;
  }
  function sentence(t) { t = String(t || '').trim().replace(/[.\s]+$/, ''); return t ? t + '.' : ''; }  // exactly one final period
  // Looks like a network connection to the rest of the game: on / send / open / peer / close.
  function RoomConn(peerId, send, close) { this.peer = peerId; this.open = false; this.gone = false; this.reason = ''; this._h = {}; this._send = send; this._close = close; }
  RoomConn.prototype.on = function (ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; };
  RoomConn.prototype.emit = function (ev, a) { (this._h[ev] || []).slice().forEach(function (f) { f(a); }); };
  RoomConn.prototype.send = function (msg) { if (this.open) this._send(msg); };
  RoomConn.prototype.start = function () { if (!this.gone) { this.open = true; this.emit('open'); } };
  RoomConn.prototype.ended = function (why) { if (this.gone) return; this.gone = true; this.open = false; this.reason = why || ''; this.emit('close'); };
  RoomConn.prototype.close = function () { if (this.gone) return; this._close(); this.ended('me'); };
  function wsSend(ws, obj) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); } catch (e) {} }
  function wsMsg(ev) { try { var m = JSON.parse(ev.data); return m && typeof m === 'object' ? m : null; } catch (e) { return null; } }
  // Open a room socket and wait for the relay's first answer. Rejects with { code: 'taken' | 'no-room' | 'full' | 'network' }.
  function roomSocket(query, okType) {
    return new Promise(function (resolve, reject) {
      var ws, settled = false, t;
      function no(code) { if (settled) return; settled = true; clearTimeout(t); try { ws.close(); } catch (e) {} reject({ code: code }); }
      if (location.protocol === 'file:' && !/[?&]room=/.test(location.search)) { reject({ code: 'file' }); return; }
      try { ws = new WebSocket(roomUrl(query)); } catch (e) { reject({ code: 'network' }); return; }
      t = setTimeout(function () { no('network'); }, 10000);
      ws.onmessage = function (ev) {
        if (settled) return;
        var m = wsMsg(ev); if (!m) return;
        if (m.t === okType) { settled = true; clearTimeout(t); resolve(ws); } else no(m.t || 'error');
      };
      ws.onclose = function () { no('network'); };
      ws.onerror = function () { no('network'); };
    });
  }
  // Why a room connection failed, in plain words. Asks the server when the socket never opened.
  function roomErrorText(e, code) {
    var c = e && e.code;
    if (c === 'no-room') return Promise.resolve('Room ' + code + ' wasn\'t found. Check the code, and make sure the host still has the room open.');
    if (c === 'full') return Promise.resolve('That room is full (' + MAX_PLAYERS + ' players).');
    if (c === 'taken') return Promise.resolve('Couldn\'t get a free room code. Try again.');
    if (c === 'file') return Promise.resolve('Multiplayer needs the game to come from a web server (run python tools/devserver.py), not from a file on disk.');
    if (c && c !== 'network') return Promise.resolve(sentence('The multiplayer server refused the connection (' + c + ')'));
    return fetch('/api/room?probe=1', { cache: 'no-store' }).then(function (r) {
      if (r.status === 404) return 'This site\'s multiplayer server isn\'t set up (/api/room is missing). Deploy with Wrangler so the Functions folder is included; see the README.';
      return r.json().then(function (j) {
        if (j && j.ok) return 'Couldn\'t connect to the multiplayer server. Check your internet connection and try again.';
        return 'The multiplayer server is missing its room storage (the ROOMS Durable Object binding). See the README.';
      });
    }).catch(function () { return 'Couldn\'t reach the multiplayer server. Check your internet connection and try again.'; });
  }
  // Keep idle sockets alive (some networks drop silent connections).
  setInterval(function () { if (net.sock) wsSend(net.sock, { t: 'ping' }); }, 25000);
  // One status line, shown wherever the player is looking: multiplayer screen, loading screen or pause menu.
  function setNetStatus(text, bad) {
    net.status = text || ''; net.statusBad = !!bad;
    if ($('mp').classList.contains('show')) mpStatus(text, bad);
    if (net.joining && $('loading').classList.contains('show')) $('loading-text').textContent = text;
    var el = $('mp-net-status');
    el.textContent = net.status; el.hidden = !net.status; el.className = 'net-status' + (bad ? ' bad' : '');
  }

  // ---- sending
  function sendConn(conn, msg) { try { if (conn && conn.open) conn.send(msg); } catch (e) { /* closed mid-send */ } }
  function netSend(msg) { if (isClient()) sendConn(net.hostConn, msg); }
  function clientById(pid) { for (var k in net.clients) if (net.clients[k].id === pid) return net.clients[k]; return null; }
  function sendTo(pid, msg) { var c = clientById(pid); if (c) sendConn(c.conn, msg); }
  function netBroadcast(msg, exceptId) {                  // one message; the relay copies it to every guest
    if (!isHost() || !net.sock) return;
    var ex = exceptId ? clientById(exceptId) : null, ids = Object.keys(net.clients);
    if (!ids.length || (ex && ids.length === 1)) return;
    wsSend(net.sock, ex ? { t: 'b', d: msg, x: ex.conn.peer } : { t: 'b', d: msg });
  }
  function netEvent(msg) { if (isHost()) netBroadcast(msg); }
  function netShot(s) {                                    // everyone else sees a harmless copy of my projectile
    if (!online()) return;
    var m = { t: 'shot', ty: s.type, x: Math.round(s.x), y: Math.round(s.y), vx: Math.round(s.vx), vy: Math.round(s.vy), from: net.myId };
    if (isHost()) netBroadcast(m); else netSend(m);
  }
  function netFx(m) { if (isHost()) netBroadcast(m); else if (isClient()) netSend(m); }      // harmless visual effects
  function notify(text, sec) { if (netGiveTo && isHost()) sendTo(netGiveTo, { t: 'toast', text: text, s: sec || 2 }); else showToast(text, sec); }
  function announce(text, sec) { showToast(text, sec); netEvent({ t: 'toast', text: text, s: sec || 3 }); }
  function giveTo(owner, id, n) { if (!owner || owner === 'h' || !isHost()) give(id, n, true); else sendTo(owner, { t: 'give', items: [[id, n, 0]] }); }
  function giveAll(id, n, unique) {                        // boss loot: everyone gets their own
    if (!unique || (inv[id] | 0) === 0) give(id, n);
    netEvent({ t: 'give', items: [[id, n, unique ? 1 : 0]] });
  }
  function sanitizeInv(o) {
    var out = {};
    if (o && typeof o === 'object') for (var k in o) if (isItem(k) && o[k] > 0) out[k] = Math.min(o[k] | 0, 99999);
    return out;
  }
  function sanitizeHotbar(hb) {
    var out = Array.isArray(hb) ? hb.slice(0, 9) : [];
    while (out.length < 9) out.push(null);
    return out.map(function (x) { return x && isItem(x) && usable(x) ? x : null; });
  }
  function cleanBed(b) { return b && isFinite(b.x) && isFinite(b.y) && b.x >= 0 && b.y >= 0 ? { x: b.x | 0, y: b.y | 0 } : null; }
  function cleanGuest(q) {
    var o = { inv: sanitizeInv(q.inv), hotbar: sanitizeHotbar(q.hotbar), acc: cleanAcc(q.acc), bed: cleanBed(q.bed) };
    if (q.armor !== undefined) o.armor = cleanArmor(q.armor);     // left out only by very old saves, which get gear picked on joining
    return o;
  }
  // What a guest carries and wears, and where they respawn: sent every few seconds, kept in the host's save under their name.
  function sendGear() { netSend({ t: 'inv', inv: inv, hotbar: hotbar, armor: armorEq, acc: accEq, bed: bedAt }); }
  function saveGuest(name, r) {
    if (!world) return;
    world.guests = world.guests || {};
    world.guests[name] = cleanGuest({ inv: r.inv, hotbar: r.hotbar, armor: r.armor || null, acc: r.acc, bed: r.bed });
  }

  // ---- player state
  function heldTool(p) {
    var k = p.swingKind;
    return heldId() === 'torch' || heldId() === 'fishing_rod' || k === 'pick' || k === 'sword' || k === 'stab' || k === 'wand' ? heldId() : null;
  }
  function packMe() {
    var p = player, m = mouseWorld();
    return { t: 'me', x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, vx: Math.round(p.vx), vy: Math.round(p.vy), f: p.face,
      g: p.onGround ? 1 : 0, a: Math.round(p.anim), o: Math.round(p.drawOff), sk: p.swingKind || 0, sw: Math.round((p.swing || 0) * 100) / 100,
      ax: Math.round(m.x), ay: Math.round(m.y), out: outfitName(), tl: heldTool(p) || 0, hl: headGear(), lk: has('features') ? look : 0, bd: Math.round(p.bound * 100) / 100, hp: Math.ceil(Math.max(0, p.hp)), mh: p.maxHp,
      d: p.dead > 0 ? 1 : 0, iv: p.invuln > 0 ? 1 : 0, hk: hook ? [Math.round(hook.x), Math.round(hook.y)] : 0, pt: packPet(), bj: packBeast(), tf: form.on ? [formFrame(p), form.orbs, form.guard ? 1 : 0] : 0, fb: fish ? [Math.round(fish.x), Math.round(fish.y)] : 0 };
  }
  function applyRemote(id, name, st) {
    var r = remotes[id];
    if (!r) r = remotes[id] = { id: id, name: name, w: 12, h: 30, x: +st.x || 0, y: +st.y || 0, dx: +st.x || 0, dy: +st.y || 0, dead: 0 };
    r.name = name || r.name;
    r.x = +st.x || 0; r.y = +st.y || 0; r.vx = +st.vx || 0; r.vy = +st.vy || 0; r.face = st.f < 0 ? -1 : 1; r.onGround = !!st.g;
    r.anim = +st.a || 0; r.drawOff = +st.o || 0; r.swingKind = st.sk || null; r.swing = +st.sw || 0; r.ax = +st.ax || 0; r.ay = +st.ay || 0;
    r.outfit = OUTFITS[st.out] ? st.out : 'none'; r.tool = st.tl === 'torch' || TOOLS[st.tl] ? st.tl : null; r.helmet = st.hl === 1 || st.hl === 2 ? st.hl : 0; r.look = cleanLook(st.lk); r.bound = st.bd > 0 ? Math.min(+st.bd, ROPE_TIME) : 0;
    r.form = Array.isArray(st.tf) ? { f: clamp(st.tf[0] | 0, 0, 7), n: clamp(st.tf[1] | 0, 0, FORM.orbs), g: !!st.tf[2] } : null;
    r.hp = +st.hp || 0; r.maxHp = +st.mh || 100; r.dead = st.d ? 1 : 0; r.invuln = st.iv ? 1 : 0;
    r.hook = Array.isArray(st.hk) ? { x: +st.hk[0] || 0, y: +st.hk[1] || 0 } : null;
    r.bob = Array.isArray(st.fb) ? { x: +st.fb[0] || 0, y: +st.fb[1] || 0 } : null;
    if (Math.abs(r.dx - r.x) > 8 * TS || Math.abs(r.dy - r.y) > 8 * TS) { r.dx = r.x; r.dy = r.y; }
    unpackPets(r, st);
    return r;
  }
  function remoteIn(bx, by, w, h) {
    for (var id in remotes) { var r = remotes[id]; if (!r.dead && r.x < bx + w && r.x + r.w > bx && r.y < by + h && r.y + r.h > by) return true; }
    return false;
  }
  function remoteHit(a) {
    for (var id in remotes) {
      var r = remotes[id];
      if (r.dead || (a.hitList && a.hitList.indexOf(r) >= 0)) continue;
      if (a.x >= r.dx - 2 && a.x <= r.dx + r.w + 2 && a.y >= r.dy - 2 && a.y <= r.dy + r.h + 2) return r;
    }
    return null;
  }
  function remoteInFront(mx, my) {
    var p = player, cx = p.x + p.w / 2 + p.face * 14, cy = p.y + p.h / 2, best = null;
    for (var id in remotes) {
      var r = remotes[id];
      if (r.dead) continue;
      var under = mx >= r.dx - 3 && mx <= r.dx + r.w + 3 && my >= r.dy - 3 && my <= r.dy + r.h + 3 && inReach(r.dx + 6, r.dy + 15);
      var front = Math.abs(r.dx + 6 - cx) < 16 && Math.abs(r.dy + 15 - cy) < 22;
      if (under || front) { best = r; break; }
    }
    return best;
  }
  function pvpHit(r, dmg, dir) {
    dmg = myDamage(dmg);
    var msg = { t: 'pvp', to: r.id, dmg: dmg, x: player.x + player.w / 2 };
    if (isHost()) sendTo(r.id, msg); else netSend(msg);
    popups.push({ text: '-' + dmg, color: '#ff9a3d', wx: r.dx + 6, wy: r.dy - 4, t: 0.7 });
    sfx('hit');
  }
  function spawnVisualShot(m) {
    var ok = { tso: 1.4, tbolt: 1.6, tult: 2, tblast: 0.75, arrow: 3, star: 1.1, frost: 1.1, spark: 1.6, laser: 0.5, shuriken: 2 };
    if (FIST_ITEM[m.ty] || m.ty === 'rasengan') {          // these stay attached to whoever used them
      var d = aimFrom(0, 0, +m.vx || 0, +m.vy || 0, 1);
      var s = m.ty === 'rasengan' ? { type: m.ty, x: +m.x, y: +m.y, dx: d.vx, dy: d.vy, life: RASEN_TIME, tick: 0, spin: 0 } : makeFist(m.ty, +m.x, +m.y, d.vx, d.vy);
      s.visual = true; s.from = m.from;
      shots.push(s);
      return;
    }
    if (!ok[m.ty]) return;
    shots.push({ type: m.ty, x: +m.x, y: +m.y, sx: +m.x, sy: +m.y, vx: +m.vx, vy: +m.vy, life: ok[m.ty], visual: true, bounces: 0, spin: 0, age: 0, hitList: [], pierce: 0, r: m.ty === 'tult' ? 9 : undefined });
    if (m.ty === 'tblast') blastFx(shots[shots.length - 1]);
  }

  // ---- host
  // Host: open room `code`. Each guest that arrives becomes a RoomConn handed to hostAccept().
  function roomHost(code) {
    return roomSocket('code=' + code + '&role=host', 'hosting').then(function (ws) {
      var conns = {};
      ws.onmessage = function (ev) {
        var m = wsMsg(ev); if (!m) return;
        if (m.t === 'join') {
          var id = String(m.id);
          var c = conns[id] = new RoomConn(id, function (d) { wsSend(ws, { t: 'd', to: id, d: d }); }, function () { wsSend(ws, { t: 'kick', id: id }); delete conns[id]; });
          if (!isHost() || net.sock !== ws) { c.close(); return; }
          hostAccept(c); c.start();
        } else if (m.t === 'd') { if (conns[m.from]) conns[m.from].emit('data', m.d); }
        else if (m.t === 'leave') { var gone = conns[m.id]; delete conns[m.id]; if (gone) gone.ended('left'); }
      };
      ws.onclose = ws.onerror = function () {
        var list = conns; conns = {};
        for (var k in list) list[k].ended('server');
        if (net.sock === ws && isHost()) {
          stopHosting();
          setNetStatus('Lost the connection to the multiplayer server, so the room closed. You\'re playing offline; choose "Host this world" to open a new room.', true);
          showToast('MULTIPLAYER DISCONNECTED - DETAILS IN THE ESC MENU', 5);
        }
      };
      return ws;
    });
  }
  // Guest: join room `code`. Resolves { ws, conn } once the host is in the room.
  function roomJoin(code, id) {
    return roomSocket('code=' + code + '&role=guest&id=' + id, 'joined').then(function (ws) {
      var conn = new RoomConn('host', function (d) { wsSend(ws, { t: 'd', d: d }); }, function () { try { ws.close(); } catch (e) {} });
      ws.onmessage = function (ev) {
        var m = wsMsg(ev); if (!m) return;
        if (m.t === 'd') conn.emit('data', m.d);
        else if (m.t === 'closed') conn.ended('host');
      };
      ws.onclose = ws.onerror = function () { conn.ended('server'); };
      return { ws: ws, conn: conn };
    });
  }
  function startHosting() {
    if (online()) return Promise.resolve(net.code);
    myName = chosenName();
    setNetStatus('Connecting to the multiplayer server…');
    var tries = 0;
    function attempt() {
      var code = randomCode();
      return roomHost(code).then(function (ws) {
        net = freshNet(); net.role = 'host'; net.sock = ws; net.code = code; net.myId = 'h'; net.tileKeys = new Set();
        setNetStatus('Room ' + code + ' is open. Waiting for players…');
        return code;
      }, function (e) { if (e && e.code === 'taken' && tries++ < 4) return attempt(); throw e; });
    }
    return attempt();
  }
  function hostAccept(conn) {
    showToast('A PLAYER IS CONNECTING...', 2);
    conn.on('data', function (msg) { try { hostHandle(conn, msg); } catch (e) { netGiveTo = null; remoteAction = false; } });
    conn.on('close', function () { var c = net.clients[conn.peer]; if (c && c.conn === conn) dropClient(conn.peer); });
  }
  function uniqueName(n) {
    var taken = [myName], k, base = n, i = 2;
    for (k in net.clients) taken.push(net.clients[k].name);
    while (taken.indexOf(n) >= 0) n = base.slice(0, 13) + ' ' + (i++);
    return n;
  }
  function hostHandle(conn, m) {
    if (!m || typeof m !== 'object' || !isHost()) return;
    var c = net.clients[conn.peer];
    if (m.t === 'hello') {
      if (c) return;
      if (m.v !== NET_VERSION) { sendConn(conn, { t: 'reject', reason: 'That room runs a different version of the game. Refresh both pages.' }); setTimeout(function () { conn.close(); }, 400); return; }
      if (Object.keys(net.clients).length >= MAX_PLAYERS - 1) { sendConn(conn, { t: 'reject', reason: 'That room is full (' + MAX_PLAYERS + ' players).' }); setTimeout(function () { conn.close(); }, 400); return; }
      var name = uniqueName(cleanName(m.name) || 'Guest'), id = 'p' + (++net.seq);
      c = net.clients[conn.peer] = { id: id, conn: conn, name: name };
      var r = applyRemote(id, name, { x: spawn.x * TS + 2, y: spawn.y * TS - 30, g: 1, hp: 100, mh: 100 });
      var saved = world.guests && world.guests[name];
      if (saved) {
        if (saved.armor === undefined) saved.armor = autoGear(saved.inv = sanitizeInv(saved.inv), saved.hotbar = sanitizeHotbar(saved.hotbar));   // from an older save
        r.inv = saved.inv; r.hotbar = saved.hotbar; r.armor = saved.armor; r.acc = saved.acc; r.bed = saved.bed;
      }
      sendWelcome(c, saved);
      announce(name.toUpperCase() + ' JOINED THE GAME', 2.5);
      sfx('join');
      setNetStatus('Room ' + net.code + ' is open (' + playerCount() + '/' + MAX_PLAYERS + ' players).');
      return;
    }
    if (!c) return;
    netGiveTo = c.id; remoteAction = true;
    try { hostAction(c, remotes[c.id], m); } finally { netGiveTo = null; remoteAction = false; }
  }
  function mapParts() {
    var parts = [], CHUNK = 48000;                       // a few big messages: each one is a relay request
    [['tiles', rleEncode(tiles)], ['walls', rleEncode(walls)]].forEach(function (kv) {
      for (var i = 0; i < kv[1].length; i += CHUNK) parts.push({ t: 'wpart', k: kv[0], d: kv[1].slice(i, i + CHUNK) });
    });
    return parts;
  }
  function sendWelcome(c, saved) {
    var parts = mapParts();
    sendConn(c.conn, {
      t: 'welcome', id: c.id, parts: parts.length, w: W, h: H, base: surfaceBase, spawn: spawn, host: myName,
      world: { name: world.name, seedText: world.seedText, size: world.size, difficulty: world.difficulty, time: world.time, day: world.day,
               friendlyFire: !!world.friendlyFire, cheatsEnabled: !!world.cheatsEnabled, addons: world.addons, gen: world.gen, blood: !!world.blood, moon: !!world.moon, noPets: !!world.noPets },
      inv: saved ? saved.inv : null, hotbar: saved ? saved.hotbar : null, armor: saved ? saved.armor : null, acc: saved ? saved.acc : null, bed: saved ? saved.bed : null, boss: bossBeaten() ? 1 : 0, dungeon: dungeonHint()
    });
    parts.forEach(function (pt) { sendConn(c.conn, pt); });  // reliable + ordered: later tile updates arrive after these
  }
  function dropClient(peerId) {
    var c = net.clients[peerId];
    if (!c) return;
    delete net.clients[peerId];
    var r = remotes[c.id];
    if (r && r.inv) saveGuest(c.name, r);
    delete remotes[c.id];
    if (isHost()) announce(c.name.toUpperCase() + ' LEFT THE GAME', 2.5);
    refreshMpBox();
    if (isHost()) setNetStatus('Room ' + net.code + ' is open (' + playerCount() + '/' + MAX_PLAYERS + ' players).');
  }
  function inWorld(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }
  function resendTile(x, y) { if (inWorld(x, y) && net.tileKeys) net.tileKeys.add(y * W + x); }
  function anyBodyIn(bx, by, w, h) {
    if (overlaps(player, bx, by, w, h) || remoteIn(bx, by, w, h) || (boss && overlaps(boss, bx, by, w, h))) return true;
    for (var e = 0; e < enemies.length; e++) if (overlaps(enemies[e], bx, by, w, h)) return true;
    return false;
  }
  function hostAction(c, r, m) {
    var x = m.x | 0, y = m.y | 0, i = y * W + x, it, ch;
    switch (m.t) {
      case 'me': applyRemote(c.id, c.name, m); r.raw = m; break;
      case 'inv': r.inv = dropLocked(sanitizeInv(m.inv)); r.hotbar = sanitizeHotbar(m.hotbar); r.armor = cleanArmor(m.armor); r.acc = cleanAcc(m.acc); r.bed = cleanBed(m.bed); saveGuest(c.name, r); break;
      case 'break':
        if (!inWorld(x, y)) break;
        var t = tiles[i];
        if (t === AIR || PROPS[t].hard === Infinity || tileAt(x, y - 1) === ROCKET || (t === ROCKET && world.moon) || isChest(tileAt(x, y - 1)) || (isChest(t) && chests[i] && Object.keys(chests[i]).length)) {
          if (isChest(t)) notify('EMPTY THE CHEST FIRST', 1.5);
          resendTile(x, y);
          break;
        }
        breakTile(x, y);
        break;
      case 'wall':
        if (inWorld(x, y) && walls[i] && !OPAQUE[tiles[i]]) breakWall(x, y); else resendTile(x, y);
        break;
      case 'place':
        it = ITEMS[m.id];
        if (!it || (it.kind !== 'block' && it.kind !== 'wall') || !inWorld(x, y) || !has(it.addon)) break;
        var ok;
        if (it.kind === 'wall') ok = !walls[i] && !OPAQUE[tiles[i]];
        else if (m.id === 'door') { var top = doorTop(x, y); ok = top >= 0 && !anyBodyIn(x * TS, top * TS, TS, 2 * TS); }
        else if (m.id === 'bed') ok = bedFits(x, y);
        else if (m.id === 'sapling') ok = tiles[i] === AIR && soilAt(x, y + 1);
        else ok = (tiles[i] === AIR || (tiles[i] === WATER && it.place !== WATER && it.place !== TORCH)) && (!SOLID[it.place] || !anyBodyIn(x * TS, y * TS, TS, TS));
        if (ok) placeItem(x, y, m.id);
        else { give(m.id, 1); resendTile(x, y); resendTile(x + 1, y); resendTile(x, y - 1); resendTile(x, y + 1); }
        break;
      case 'scoop': if (inWorld(x, y)) fillBucket(x, y); else give('bucket', 1); break;
      case 'door': if (inWorld(x, y) && PROPS[tileAt(x, y)].door) toggleDoor(x, y); break;
      case 'chestOpen': if (isChest(tiles[m.i | 0])) sendTo(c.id, { t: 'chest', i: m.i | 0, c: chests[m.i | 0] || {} }); break;
      case 'chestPut':
        it = ITEMS[m.id];
        if (!it || !(m.n > 0)) break;
        if (!isChest(tiles[m.i | 0])) { give(m.id, m.n | 0); break; }
        ch = chests[m.i | 0] || (chests[m.i | 0] = {});
        if (!ch[m.id] && Object.keys(ch).length >= CHEST_SLOTS) { notify('THE CHEST IS FULL', 1.2); give(m.id, m.n | 0); }
        else ch[m.id] = (ch[m.id] | 0) + (m.n | 0);
        chestSync(m.i | 0); invDirty = true;
        break;
      case 'chestTake':
        ch = chests[m.i | 0];
        if (ch && ITEMS[m.id] && ch[m.id] > 0 && (m.n | 0) > 0) {
          var got = Math.min(m.n | 0, ch[m.id]);
          ch[m.id] -= got; if (ch[m.id] <= 0) delete ch[m.id];
          give(m.id, got);
        }
        chestSync(m.i | 0); invDirty = true;
        break;
      case 'throw':
        shots.push({ type: 'bomb', x: +m.x || 0, y: +m.y || 0, vx: clamp(+m.vx || 0, -500, 500), vy: clamp(+m.vy || 0, -600, 600), fuse: 2, life: 99, spin: 0, owner: c.id });
        break;
      case 'hit':
        var target = m.id === 'king' ? boss : m.id === 'eye' ? eye : null;
        if (!target) for (var e = 0; e < enemies.length; e++) if (enemies[e].id === m.id) { target = enemies[e]; break; }
        if (target) damageEnemy(target, clamp(m.dmg | 0, 1, 60), m.dir < 0 ? -1 : 1, !!m.fr, m.kb === undefined ? 1 : clamp(+m.kb || 0, 0, 4));
        break;
      case 'summon':
        it = ITEMS[m.id];
        if (!it || it.kind !== 'summon') break;
        if (!(it.boss === 'eye' ? summonEye(true, r) : summonBoss(true, r))) give(m.id, 1);   // refund if it couldn't appear
        break;
      case 'rope': remoteAction = false; doRope({ n: NPC_INFO[m.n] ? m.n : null, p: m.p === 'h' || remotes[m.p] ? m.p : null }, r); break;
      case 'pet': guestPetHit(c, m); break;
      case 'juke': if (m.i >= 0 && m.i < tiles.length) { setJuke(m.i | 0, String(m.k || ''), String(m.m || '')); if (sideOpen === 'juke') renderJuke(); } break;
      case 'ally': callAlly(c.id, ALLIES[m.k] ? m.k : '', r); break;
      case 'shot': m.from = c.id; spawnVisualShot(m); netBroadcast(m, c.id); break;
      case 'fx': remoteAction = false; showFx(m); netBroadcast({ t: 'fx', k: m.k === 1 ? 1 : 0, x: +m.x || 0, y: +m.y || 0 }, c.id); break;
      case 'pvp':
        if (!world.friendlyFire) break;
        var dmg = clamp(m.dmg | 0, 1, 60);
        if (m.to === 'h') { remoteAction = false; hurtPlayer(dmg, +m.x || player.x); }
        else sendTo(m.to, { t: 'pvp', dmg: dmg, x: +m.x || 0 });
        break;
    }
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  function buildSnap() {
    var me = packMe(); me.id = 'h'; me.n = myName;
    var ps = [me];
    for (var id in remotes) { var r = remotes[id], st = r.raw || { x: r.x, y: r.y, g: 1, hp: r.hp, mh: r.maxHp }; var cp = {}; for (var k in st) cp[k] = st[k]; cp.id = id; cp.n = r.name; ps.push(cp); }
    return {
      t: 's', tm: Math.round(world.time * 100) / 100, d: world.day, ff: world.friendlyFire ? 1 : 0, bm: world.blood ? 1 : 0, jk: Object.keys(world.jukes).length ? world.jukes : 0, bb: bossBeaten() ? 1 : 0, p: ps,
      e: enemies.map(function (e) { return [e.id, e.type, e.kind || 0, r1(e.x), r1(e.y), e.face, Math.ceil(e.hp), e.maxHp, e.flash > 0 ? 1 : 0, e.frozen > 0 ? 1 : 0, e.onGround ? 1 : 0, Math.round(e.vy || 0), Math.round(e.dmg), Math.round(e.vx || 0)]; }),
      k: boss ? [r1(boss.x), r1(boss.y), Math.ceil(boss.hp), boss.maxHp, boss.state, boss.face, Math.round(boss.tele * 100) / 100, boss.flash > 0 ? 1 : 0, boss.onGround ? 1 : 0, Math.round(boss.vy), Math.round(boss.dmg)] : 0,
      w: eye ? [r1(eye.x), r1(eye.y), Math.ceil(eye.hp), eye.maxHp, eye.phase, Math.round(eye.angle * 100) / 100, eye.flash > 0 ? 1 : 0, Math.round(eye.trans * 100) / 100, eye.leaving ? 1 : 0, Math.round(eye.dmg * (eye.phase === 2 ? 1.3 : 1))] : 0,
      n: npcs.map(function (n) { return [n.type, r1(n.x), r1(n.y), n.face, Math.ceil(n.life), n.stock, Math.round(n.bound * 100) / 100]; }),
      al: allies.map(function (a) { return [a.owner, a.kind, r1(a.x), r1(a.y), a.face, Math.ceil(a.hp), a.onGround ? 1 : 0, Math.round(a.vx), Math.round((a.angle || 0) * 100) / 100]; }),
      sl: has('shinobi') ? Object.keys(world.slain || {}) : 0,
      b: shots.filter(function (a) { return a.type === 'bomb'; }).map(function (a) { return [r1(a.x), r1(a.y), Math.round(a.spin * 100) / 100, Math.round(a.fuse * 100) / 100]; })
    };
  }
  function flushTiles() {
    if (!net.tileKeys || !net.tileKeys.size) return;
    var d = [];
    net.tileKeys.forEach(function (k) { d.push(k % W, (k / W) | 0, tiles[k], walls[k]); });
    net.tileKeys.clear();
    for (var i = 0; i < d.length; i += 1600) netBroadcast({ t: 'tiles', d: d.slice(i, i + 1600) });   // stay under the message size limit
  }
  function stopHosting(reason) {
    if (!isHost()) return;
    for (var k in net.clients) { var c = net.clients[k], r = remotes[c.id]; if (r && r.inv) saveGuest(c.name, r); }
    netBroadcast({ t: 'bye', reason: reason || 'The host ended the game.' });
    var ws = net.sock;
    net = freshNet(); remotes = {};
    setTimeout(function () { try { if (ws) ws.close(); } catch (e) {} }, 300);
    refreshMpBox();
  }

  // ---- guest
  var joinBusy = false;                                     // one join at a time (double clicks, Enter + click)
  function setJoinBusy(b) { joinBusy = b; $('mp-join').disabled = b; $('mp-join').textContent = b ? 'Joining…' : 'Join World'; }
  function joinGame(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (joinBusy || online()) return;
    if (code.length !== 5) { mpStatus('Room codes are 5 letters or numbers.', true); return; }
    setJoinBusy(true);
    myName = chosenName();
    show('loading');
    var done = false, stage = 'connect', timer = null, gid = 'g' + randomCode().toLowerCase() + randomCode().toLowerCase();
    net = freshNet(); net.code = code;
    function fail(text) {
      if (done) return;
      done = true; clearTimeout(timer);
      try { if (net.sock) net.sock.close(); } catch (e) {}
      net = freshNet(); remotes = {};
      setJoinBusy(false);
      openMp(); mpStatus(text, true);
    }
    net.joining = { parts: [], need: -1, welcome: null, fail: fail, done: function () { done = true; clearTimeout(timer); setJoinBusy(false); }, stage: function (s2) { stage = s2; } };
    setNetStatus('Connecting to the multiplayer server…');
    timer = setTimeout(function () {
      fail(stage === 'world' ? 'Connected, but the world never finished downloading. Try again.' : 'The multiplayer server didn\'t answer. Check your internet connection and try again.');
    }, 25000);
    roomJoin(code, gid).then(function (r) {
      if (done) { try { r.ws.close(); } catch (e) {} return; }
      var conn = r.conn;
      net.sock = r.ws; net.hostConn = conn;
      conn.on('open', function () {
        stage = 'world';
        setNetStatus('Joined room ' + code + '. Waiting for the host to send the world…');
        sendConn(conn, { t: 'hello', name: myName, v: NET_VERSION });
      });
      conn.on('data', function (msg) { try { clientHandle(msg); } catch (e) { /* ignore a bad packet */ } });
      conn.on('close', function () {
        var why = conn.reason === 'host' ? 'The host left the game.' : 'Lost the connection to the multiplayer server.';
        if (isClient()) endSession(why);
        else fail(conn.reason === 'host' ? 'The host closed the room while you were joining.' : why);
      });
      conn.start();
    }, function (e) {
      if (done) return;
      roomErrorText(e, code).then(fail);
    });
  }
  function clientHandle(m) {
    if (!m || typeof m !== 'object') return;
    var J = net.joining;
    if (J) {
      if (m.t === 'reject') { J.fail(m.reason || 'The host said no.'); return; }
      if (m.t === 'welcome') { J.welcome = m; J.need = m.parts | 0; J.parts = []; if (J.need === 0) finishJoin(); return; }
      if (m.t === 'wpart') {
        J.parts.push(m);
        setNetStatus('Downloading the world… ' + Math.round(J.parts.length / Math.max(1, J.need) * 100) + '%');
        if (J.parts.length === J.need) finishJoin();
        return;
      }
    }
    if (!isClient()) return;
    if (net.trip && m.t === 'wpart') { net.trip.got.push(m); if (net.trip.got.length === net.trip.parts) finishTravel(); return; }
    switch (m.t) {
      case 'launch': startTrip(+m.x || 0, +m.y || 0, !!m.to); break;
      case 'travel': net.trip = m; m.got = []; m.parts = m.parts | 0; break;
      case 's': applySnapshot(m); break;
      case 'tiles': applyTiles(m.d || []); break;
      case 'give': (m.items || []).forEach(function (q) { if (ITEMS[q[0]] && !(q[2] && (inv[q[0]] | 0) > 0)) give(q[0], q[1] | 0); }); break;
      case 'toast': showToast(String(m.text || '').slice(0, 60), m.s || 2.5); break;
      case 'chest': chests[m.i | 0] = sanitizeInv(m.c); if (chestAt === (m.i | 0)) renderChest(); break;
      case 'shot': spawnVisualShot(m); break;
      case 'fx': showFx(m); break;
      case 'eshot': shots.push({ type: 'ebolt', hostile: true, x: +m.x, y: +m.y, vx: +m.vx, vy: +m.vy, life: 3.2, dmg: +m.dmg || 16 }); sfx('bolt'); break;
      case 'boom': clientBoom(m); break;
      case 'slam':
        shake = 9; sfx('slam');
        var pp = player;
        if (pp.dead <= 0 && pp.onGround && Math.abs(pp.x + pp.w / 2 - m.x) < 7 * TS && Math.abs(pp.y + pp.h - m.y) < 2 * TS) hurtPlayer(+m.dmg || 18, +m.x);
        break;
      case 'rope': ropeMe(); break;
      case 'slain': noteGlobal(String(m.k)); break;
      case 'pvp': if (world.friendlyFire) hurtPlayer(+m.dmg || 1, +m.x); break;
      case 'set': world.friendlyFire = !!m.ff; showToast('FRIENDLY FIRE ' + (m.ff ? 'ON' : 'OFF'), 2); refreshMpBox(); break;
      case 'bye': endSession(m.reason || 'The host ended the game.'); break;
    }
  }
  function finishJoin() {
    var J = net.joining, m = J.welcome, ts = '', ws = '';
    J.parts.forEach(function (pt) { if (pt.k === 'tiles') ts += pt.d; else ws += pt.d; });
    var t = rleDecode(ts, m.w * m.h), wl = rleDecode(ws, m.w * m.h);
    if (!t || !wl || !SIZES[m.world.size] || !DIFFICULTY[m.world.difficulty]) { J.fail('The world didn\'t arrive in one piece. Try again.'); return; }
    J.done();
    W = m.w; H = m.h; tiles = t; walls = wl; skyTop = new Int16Array(W);
    for (var x = 0; x < W; x++) computeSkyColumn(x);
    surfaceBase = m.base | 0; spawn = { x: m.spawn.x | 0, y: m.spawn.y | 0 };
    world = { name: String(m.world.name).slice(0, 24), seed: 0, seedText: String(m.world.seedText || ''), size: m.world.size, difficulty: m.world.difficulty,
              time: +m.world.time || 0, day: m.world.day | 0 || 1, friendlyFire: !!m.world.friendlyFire, cheatsEnabled: !!m.world.cheatsEnabled, addons: cleanAddons(m.world.addons), host: cleanName(m.host), gen: packGen(m.world.gen), blood: !!m.world.blood, jukes: {}, moon: m.world.moon ? true : undefined, noPets: !!m.world.noPets };
    elsewhere = null; net.trip = null;
    worldId = null;
    chests = {};
    inv = m.inv ? sanitizeInv(m.inv) : {}; hotbar = sanitizeHotbar(m.hotbar); sel = 0; armorEq = cleanArmor(m.armor); accEq = cleanAcc(m.acc); bedAt = cleanBed(m.bed);
    world.bossBeaten = !!m.boss;
    world.dungeonHint = String(m.dungeon || '').slice(0, 240);
    pendingSeen = guestMap();
    if (!m.inv) give('torch', 10, true);
    net.role = 'client'; net.myId = m.id; net.joining = null;
    setNetStatus('Connected to room ' + net.code + '.');
    remotes = {}; enemies = []; particles = []; popups = []; boss = null; eye = null;
    resetPlayer();
    startPlaying();
    showToast('JOINED ' + world.name.toUpperCase() + (world.host ? ' (HOST: ' + world.host.toUpperCase() + ')' : ''), 3.5);
    var here = world, mineOn = bank().on;
    if (world.addons.join() !== mineOn.join()) setTimeout(function () {      // say plainly whose rules count
      if (world === here && isClient()) showToast(world.addons.length ? 'THIS WORLD\'S ADDONS: ' + addonTag(world.addons).slice(1, -1).toUpperCase() : 'VANILLA WORLD: YOUR ADDONS ARE OFF HERE', 5);
    }, 3700);
  }
  function applyTiles(d) {
    var cols = {};
    for (var i = 0; i + 3 < d.length; i += 4) {
      var x = d[i] | 0, y = d[i + 1] | 0;
      if (!inWorld(x, y)) continue;
      tiles[y * W + x] = d[i + 2] | 0; walls[y * W + x] = d[i + 3] | 0;
      markDirty(x, y); cols[x] = 1;
    }
    for (var c in cols) computeSkyColumn(+c);
  }
  function applySnapshot(m) {
    world.time = +m.tm || 0; world.day = m.d | 0 || world.day; world.friendlyFire = !!m.ff; setBlood(!!m.bm); updateDay(0);
    syncJukes(m.jk);
    if (m.bb && !world.bossBeaten) { world.bossBeaten = true; invDirty = true; }
    var seen = {};
    (m.p || []).forEach(function (st) { if (st.id === net.myId) return; seen[st.id] = 1; applyRemote(st.id, cleanName(st.n), st); });
    for (var id in remotes) if (!seen[id]) delete remotes[id];
    var byId = {};
    enemies.forEach(function (e) { byId[e.id] = e; });
    enemies = (m.e || []).map(function (a) {
      var e = byId[a[0]], M = a[1] === 'slime' ? { w: 14, h: 10 } : MONSTERS[a[1]] || { w: 12, h: 12 };
      if (!e) e = { id: a[0], type: a[1], kind: a[2] || undefined, w: M.w, h: M.h, x: a[3], y: a[4], timer: 1, anim: Math.random() * 10, showHp: 0, flash: 0, frozen: 0 };
      if (e.hp !== undefined && a[6] < e.hp) e.showHp = 2.5;
      e.tx = a[3]; e.ty = a[4]; e.face = a[5]; e.hp = a[6]; e.maxHp = a[7];
      if (a[8]) e.flash = 0.12;
      e.frozen = a[9] ? Math.max(e.frozen, 0.25) : 0; e.onGround = !!a[10]; e.vy = a[11]; e.dmg = a[12]; e.vx = a[13];
      return e;
    });
    if (m.k) {
      var k = m.k;
      if (!boss) boss = { w: 46, h: 32, x: k[0], y: k[1], vx: 0 };
      boss.tx = k[0]; boss.ty = k[1]; boss.hp = k[2]; boss.maxHp = k[3]; boss.state = k[4]; boss.face = k[5]; boss.tele = k[6];
      if (k[7]) boss.flash = 0.1;
      boss.onGround = !!k[8]; boss.vy = k[9]; boss.dmg = k[10];
    } else boss = null;
    if (m.w) {
      var q = m.w;
      if (!eye) eye = { w: 40, h: 40, x: q[0], y: q[1], angle: q[5], flash: 0 };
      eye.tx = q[0]; eye.ty = q[1]; eye.hp = q[2]; eye.maxHp = q[3]; eye.phase = q[4]; eye.ta = q[5];
      if (q[6]) eye.flash = 0.1;
      eye.trans = q[7]; eye.leaving = !!q[8]; eye.dmg = q[9];
    } else eye = null;
    if (Array.isArray(m.sl) && m.sl.length !== Object.keys(world.slain || {}).length) { world.slain = {}; m.sl.forEach(function (k) { if (ALLIES[k]) world.slain[k] = 1; }); if (sideOpen === 'summon') renderSummon(); }
    var byOwner = {};
    allies.forEach(function (a) { byOwner[a.owner + a.kind] = a; });
    allies = (m.al || []).filter(function (q) { return ALLIES[q[1]]; }).map(function (q) {
      var A = ALLIES[q[1]], a = byOwner[q[0] + q[1]] || { owner: q[0], kind: q[1], w: A.w, h: A.h, x: q[2], y: q[3], maxHp: A.hp, anim: 0, flash: 0 };
      if (q[5] < a.hp) a.flash = 0.12;
      a.tx = q[2]; a.ty = q[3]; a.face = q[4]; a.hp = q[5]; a.onGround = !!q[6]; a.vx = q[7]; a.angle = q[8];
      return a;
    });
    var byType = {};
    npcs.forEach(function (n) { byType[n.type] = n; });
    npcs = (m.n || []).filter(function (a) { return NPC_INFO[a[0]]; }).map(function (a) {
      var n = byType[a[0]] || { type: a[0], w: 12, h: 30, x: a[1], y: a[2], anim: 0, vx: 0, onGround: true };
      n.vx = (a[1] - n.x) * 10; n.tx = a[1]; n.ty = a[2]; n.face = a[3]; n.life = a[4]; n.bound = +a[6] || 0; n.stock = Array.isArray(a[5]) ? a[5] : [];
      return n;
    });
    shots = shots.filter(function (a) { return !a.netBomb; }).concat((m.b || []).map(function (b) { return { type: 'bomb', x: b[0], y: b[1], spin: b[2], fuse: b[3], vx: 0, vy: 0, netBomb: true }; }));
  }
  function syncJukes(o) {
    var now = JSON.stringify(o || {}), k, j, was = world.jukes;
    if (now === world.jukeKey) return;
    world.jukeKey = now; world.jukes = {};
    for (k in o || {}) if (/^\d+$/.test(k) && (j = cleanJuke(o[k]))) { world.jukes[k] = j; if (!was[k] || was[k].t !== j.t) music.restart(j.t); }
    if (sideOpen === 'juke') renderJuke();
  }
  function clientUpdate(dt) {
    gameTime += dt;
    if (trip) { updateTrip(dt); updateParticles(dt); if (toast.t > 0) toast.t -= dt; shake = Math.max(0, shake - 20 * dt); return; }
    updateFishing(dt);
    findRocket(dt);
    updateDay(dt);                                         // keeps ticking smoothly between host updates
    if (player.dead > 0) {
      player.dead -= dt;
      if (player.dead <= 0 && !diff().permadeath) respawn();
    } else {
      updatePlayer(dt);
    }
    var k = 1 - Math.exp(-dt * 14), p = player, friendly = (inv.royal_gel | 0) > 0;
    function follow(o) {
      if (o.tx === undefined) return;
      if (Math.abs(o.tx - o.x) > 10 * TS || Math.abs(o.ty - o.y) > 10 * TS) { o.x = o.tx; o.y = o.ty; }
      o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k;
    }
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      follow(e);
      e.flash -= dt; e.showHp -= dt; e.timer = 1;
      e.anim += e.type === 'nighteye' || e.type === 'drifter' ? dt : Math.abs(e.vx || 0) * dt;
      if (!(friendly && e.type === 'slime') && p.dead <= 0 && overlaps(p, e.x + 2, e.y + 2, e.w - 4, e.h - 2)) hurtPlayer(e.dmg || 10, e.x + e.w / 2);
    }
    if (boss) {
      follow(boss); boss.flash -= dt;
      if (p.dead <= 0 && boss.tele <= 0 && overlaps(p, boss.x + 5, boss.y + 8, boss.w - 10, boss.h - 8)) hurtPlayer(boss.dmg || 24, boss.x + boss.w / 2);
    }
    if (eye) {
      follow(eye); eye.flash -= dt; eye.angle = lerpAngle(eye.angle, eye.ta, Math.min(1, dt * 12));
      if (p.dead <= 0 && !eye.leaving && eyeTouches(eye, p)) hurtPlayer(eye.dmg || 22, eye.x + eye.w / 2);
    }
    allies.forEach(function (a) { follow(a); a.flash -= dt; a.anim += Math.abs(a.vx || 0) * dt; });
    for (var j = 0; j < npcs.length; j++) { var n = npcs[j], ox0 = n.x; follow(n); if (n.bound > 0) ropeSparkle(n); n.anim += Math.abs(n.x - ox0); }
    updatePets(dt);
    updateJukes(dt);
    achTick(dt);
    updateShots(dt);
    updateParticles(dt);
    if (toast.t > 0) toast.t -= dt;
    if (hintTime > 0) hintTime -= dt;
    shake = Math.max(0, shake - 20 * dt);
  }
  function clientBoom(m) {
    var x = +m.x, y = +m.y, cs = ['#ffd84a', '#ff7a1a', '#ff5a3d', '#6a6a78', '#3a3a44'];
    for (var k = 0; k < 5; k++) dust(x, y, cs[k], 10);
    flashes.push({ x: x, y: y, t: 0.35 });
    shake = 10; sfx('boom');
    var p = player, px = (p.x + p.w / 2 - x) / TS, py = (p.y + p.h / 2 - y) / TS;
    if ((m.o === net.myId || world.friendlyFire) && p.dead <= 0 && px * px + py * py <= 3.5 * 3.5) hurtPlayer(30, x);
  }
  function leaveGame() {
    if (!isClient()) return;
    keepGuestMap();
    sendGear();
    var ws = net.sock;
    net = freshNet(); remotes = {};
    setTimeout(function () { try { if (ws) ws.close(); } catch (e) {} }, 250);
  }
  function endSession(text) {                              // lost the host (or hardcore death as a guest)
    var wasClient = isClient();
    if (wasClient) leaveGame();
    else if (isHost()) stopHosting();
    running = false; paused = true;
    setCraftOpen(false); closeChest(); closeShop(); closeCheats();
    enemies = []; boss = null; eye = null; npcs = []; shots = [];
    if (wasClient) world = null;
    $('netmsg-text').textContent = text;
    show('netmsg');
    $('netmsg-ok').focus();
  }

  // ---- every frame
  function netTick(dt) {
    if (!online() || net.joining) return;
    net.sendT -= dt;
    if (net.sendT <= 0) {
      net.sendT = 0.05;                                    // 20 updates per second
      if (isHost()) {
        if (Object.keys(net.clients).length) { flushTiles(); netBroadcast(buildSnap()); }
        else if (net.tileKeys) net.tileKeys.clear();
      } else if (isClient()) sendConn(net.hostConn, packMe());
    }
    if (isClient()) { net.invT -= dt; if (net.invT <= 0) { net.invT = 5; sendGear(); } }
    var k = 1 - Math.exp(-dt * 16);
    for (var id in remotes) { var r = remotes[id]; r.dx += (r.x - r.dx) * k; r.dy += (r.y - r.dy) * k; }
  }

  // ---- menus
  function mpStatus(text, bad) { var el = $('mp-status'); el.textContent = text || ''; el.hidden = !text; el.className = bad ? 'warn' : 'note'; }
  function openMp() {
    var n = listWorlds().length;
    $('mp-host-saved').disabled = !n;
    $('mp-host-saved-info').textContent = n ? n + (n === 1 ? ' world' : ' worlds') + ' to choose from' : 'no saved worlds';
    try { if (!$('mp-name').value) $('mp-name').value = cleanName(localStorage.getItem(NAME_KEY)) || ''; } catch (e) {}
    mpStatus('');
    show('mp');
    $('mp-name').focus();
  }
  function rememberName() { var n = cleanName($('mp-name').value); try { if (n) localStorage.setItem(NAME_KEY, n); } catch (e) {} }
  function beginHosting() {
    showToast('STARTING MULTIPLAYER...', 3);
    startHosting().then(function (code) {
      showToast('ROOM CODE ' + code + ' - SHARE IT WITH FRIENDS', 6);
      refreshMpBox();
    }).catch(function (err) {
      if (!isHost()) net = freshNet();
      return roomErrorText(err, '').then(function (why) {
        setNetStatus('Multiplayer didn\'t start: ' + why + ' You\'re still playing offline.', true);
        showToast('MULTIPLAYER FAILED - DETAILS IN THE ESC MENU', 5);
        refreshMpBox();
      });
    });
  }
  function refreshMpBox() {
    if (!world) return;
    var box = $('mp-box');
    box.hidden = !online();
    $('mp-host-btn').hidden = online() || !running || !!world.trial;
    $('menu').querySelector('.panel').classList.toggle('room', online());
    $('quit').textContent = world.trial ? 'Leave Trial' : isClient() ? 'Leave Game' : isHost() ? 'Save & Stop Hosting' : 'Save & Quit to Title';
    if (!online()) return;
    $('mp-code').textContent = net.code;
    var names = [(isHost() ? myName + ' (host)' : world.host + ' (host)')];
    if (isClient()) names.push(myName + ' (you)');
    for (var id in remotes) if (!(isClient() && remotes[id].name === world.host)) names.push(remotes[id].name);
    $('mp-players').textContent = 'Players (' + playerCount() + '/' + MAX_PLAYERS + '): ' + names.join(', ');
    var other = isClient() && bank().on.join() !== world.addons.join();
    $('mp-addons').textContent = 'Addons: ' + addonTag(world.addons) + (isClient() ? (other ? ' This is different from your Workshop. ' : ' ') + 'The host\'s world decides, for everyone in it.' : ' Guests use them too, whatever their own Workshop says.');
    var ff = $('mp-ff');
    ff.textContent = 'Friendly Fire: ' + (world.friendlyFire ? 'ON' : 'OFF');
    ff.setAttribute('aria-pressed', world.friendlyFire ? 'true' : 'false');
    ff.disabled = !isHost();
    ff.title = isHost() ? 'Let players hurt each other' : 'Only the host can change this';
  }
  function copyCode() {
    var code = net.code;
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = code; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
      showToast('ROOM CODE COPIED', 1.5);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { showToast('ROOM CODE COPIED', 1.5); }, fallback);
    else fallback();
  }
  $('btn-mp').addEventListener('click', openMp);
  $('mp-back').addEventListener('click', function () { rememberName(); openTitle(); });
  $('mp-name').addEventListener('change', rememberName);
  $('mp-host-saved').addEventListener('click', function () { rememberName(); openWorlds(true); });
  $('mp-host-new').addEventListener('click', function () { rememberName(); net.hostAfter = true; openCreate(); });
  $('mp-join-form').addEventListener('submit', function (e) { e.preventDefault(); rememberName(); joinGame($('mp-code-in').value); });
  $('mp-copy').addEventListener('click', copyCode);
  $('mp-host-btn').addEventListener('click', function () { setPaused(false); beginHosting(); });
  $('mp-ff').addEventListener('click', function () {
    if (!isHost()) return;
    world.friendlyFire = !world.friendlyFire;
    netEvent({ t: 'set', ff: world.friendlyFire ? 1 : 0 });
    showToast('FRIENDLY FIRE ' + (world.friendlyFire ? 'ON' : 'OFF'), 2);
    refreshMpBox();
    saveGame();
  });
  $('netmsg-ok').addEventListener('click', openTitle);

  // ===================================================================
  // Progress shared by every world: achievements, enemies defeated, Jukebox themes. Worlds with cheats don't count.
  // ===================================================================
  var ENEMY_KINDS = ['green', 'blue', 'red', 'spider', 'zombie', 'skeleton', 'nighteye'];      // every standard enemy
  var FREE_THEMES = ['day', 'night', 'home'];
  var THEME_HINT = { sky: 'Climb onto a cloud', blood: 'Live under a Blood Moon', caves: 'Go underground', dungeon: 'Find the Dungeon', boss: 'Meet the Slime King', watcher: 'Meet the Watcher Eye', shrine: 'Face Heian-Era Sukuna (Pets menu)', dawn: 'Be up before 7 in the morning', lake: 'Visit a lake, or go fishing', mine: 'Walk into a mineshaft', moon: 'Land on the Moon', trial: 'Face Thragg (Pets menu)', storm: 'Face Juubidara & Juubito (Pets menu)' };
  var ACH_GROUPS = [
    ['Beginnings', {
      timber:   ['wood', 'Timber!', 'Chop down a tree.'],
      bench:    ['workbench', 'Bench Press', 'Craft a Workbench.'],
      ironclad: ['iron', 'Strike Iron', 'Get your first Iron Ore.'],
      ironpick: ['iron_pick', 'Serious Digging', 'Craft an Iron Pickaxe.'],
      suit:     ['iron_armor', 'Suited Up', 'Put on any armor.'],
      bed:      ['bed', 'A Place to Wake Up', 'Set your spawn point at a bed.'],
      night:    ['torch', 'Still Here', 'See the sun rise on a new day.']
    }],
    ['Exploration', {
      mine:     ['rail', 'End of the Line', 'Walk into a mineshaft.'],
      tower:    ['tower_brick', 'Pointy Hat Required', 'Step inside the Wizard Tower.'],
      cloud:    ['cloud', 'Head in the Clouds', 'Stand on a cloud.'],
      deep:     ['stone', 'Going Down', 'Reach depth 120.'],
      dungeon:  ['dungeon_brick', 'Uninvited Guest', 'Enter the Dungeon.'],
      loot:     ['iron_chest', 'Finders Keepers', 'Open an Iron or Dungeon Chest.'],
      blood:    ['suspicious_eye', 'Red Night', 'Live to see a Blood Moon set.'],
      fish:     ['fishing_rod', 'Gone Fishing', 'Catch your first fish or crate.'],
      carp:     ['golden_carp', 'Midas Scales', 'Catch a Golden Carp.'],
      moon:     ['rocket', 'One Small Step', 'Land on the Moon (To the Moon and Back!).'],
      custom:   ['sapling', 'World Builder', 'Create a world with custom settings (Features+).']
    }],
    ['Battle', {
      first:    ['ally:green', 'First Splat', 'Defeat any enemy.'],
      zoo:      ['ally:skeleton', 'Field Guide', 'Defeat all 7 kinds of standard enemy.'],
      king:     ['ally:king', 'Dethroned', 'Defeat the Slime King.'],
      eye:      ['ally:eye', 'Staring Contest', 'Defeat the Watcher Eye.'],
      thragg:   ['pet:thragg', 'Conqueror, Conquered', 'Win the trial against Thragg.'],
      duo:      ['pet:juubito', 'Two Against You', 'Win the trial against Juubidara and Juubito.'],
      sukuna:   ['pet:sukuna', 'Regicide, Barehanded Optional', 'Win the trial against Heian-Era Sukuna.']
    }],
    ['Coins and home', {
      trade:    ['coin', 'Fair Trade', 'Buy something from a merchant.'],
      piggy:    ['piggy_bank', 'Feed the Pig', 'Pay coins into a Piggy Bank.'],
      save100:  ['piggy_bank', 'Nest Egg', 'Bank 100 coins in total.'],
      save1000: ['piggy_bank', 'Swine Dining', 'Bank 1,000 coins in total.'],
      addon:    ['summon_scroll', 'Some Assembly Required', 'Unlock a Workshop addon.'],
      addons:   ['monika_ribbon', 'Full Shelf', 'Unlock every Workshop addon.'],
      juke:     ['jukebox', 'House Band', 'Play a theme on a Jukebox.'],
      themes:   ['jukebox', 'The Whole Album', 'Find all ' + (music ? music.order.length : 16) + ' Jukebox themes.']
    }],
    ['Company', {
      friends:  ['door', 'Better Together', 'Play with another player.'],
      pet:      ['pet:ragnar', 'Good Company', 'Unlock a Pet Companion.'],
      reaper:   ['pet:reaper', 'Grim Discount', 'Hire The Grim Reaper.'],
      jutsu:    ['pet:tails', 'Cover Your Ears', 'Use the 10 Tails Summoning Jutsu.'],
      adapt:    ['pet:mahoraga', 'What Goes Around', 'See Mahoraga\'s wheel turn.'],
      pets:     ['pet:tails', 'Full House', 'Unlock every Pet Companion.']
    }]
  ];
  // The Bestiary: [name, group, where, health, damage, what it drops, how to deal with it]
  var BEASTS = {
    green:     ['Green Slime', 'Monsters', 'The surface, day and night', '16', '8', 'Gel, a coin now and then', 'Let it land, then hit it. It can only hurt you by jumping into you.'],
    blue:      ['Blue Slime', 'Monsters', 'Caves', '26', '12', 'Gel, coins', 'Fight it where the ceiling is low, so it cannot jump far.'],
    red:       ['Red Slime', 'Monsters', 'The surface at night, from day 2', '34', '15', 'More Gel and coins than the others', 'Ten kills on one night can wake the Slime King.'],
    zombie:    ['Zombie', 'Monsters', 'The surface at night, mineshafts', '40', '13', 'Coins', 'Slow. Back away while you swing, or stand on a ledge.'],
    nighteye:  ['Night Eye', 'Monsters', 'The sky at night', '28', '14', 'Lenses, coins', 'It swoops. Strike as it comes in, or use a bow. It leaves at sunrise.'],
    spider:    ['Spider', 'Monsters', 'Spider Dens, mineshafts', '30', '12', 'Spiderwebs, coins', 'Fast, and at home in cobwebs. Stay out of them.'],
    skeleton:  ['Skeleton', 'Monsters', 'Deep caves, the Dungeon', '45', '14', 'Bones, coins', 'Hits hard but takes a while to turn around.'],
    crawler:   ['Moon Crawler', 'The Moon', 'On and under the Moon\'s surface', '62', '16', 'Coins, Stardust, Moonstone', 'Its shell is tough. Jump over it: you have all the time in the world up there.'],
    drifter:   ['Drifter', 'The Moon', 'Above the craters, in Moon caves', '46', '14', 'Stardust, coins', 'Floats straight through your jump. Hit it on its way in.'],
    king:      ['Slime King', 'Bosses', 'Slime Crown at night, or after many kills in one night', '700', '30', 'Royal Gel, Gel, Iron Ore, potions, coins, a trophy', 'Run under it while it is in the air. It only gets faster.'],
    eye:       ['Watcher Eye', 'Bosses', 'Suspicious Eye at night', '900', '24', 'Optic Staff, lenses, potions, coins', 'Dodge its dashes sideways and be done before dawn.'],
    thragg:    ['Thragg', 'Trials', 'Pets menu: after both bosses', '2400', '30', 'Ragnar', 'He is open right after a dive. Blocked hits are wasted ones.'],
    juubidara: ['Juubidara', 'Trials', 'Pets menu: The Shinobi Way', '1300', '24', 'The 10 Tails, with Juubito', 'Keeps his distance. Take him down last: the survivor rages.'],
    juubito:   ['Juubito', 'Trials', 'Pets menu: The Shinobi Way', '1300', '28', 'The 10 Tails, with Juubidara', 'Comes to you. Use that.'],
    sukuna:    ['Heian-Era Sukuna', 'Trials', 'Pets menu', '3800', '34', 'Mahoraga', 'When his Domain opens, hit him: 460 damage shatters it and leaves him stunned.']
  };
  var BEAST_ORDER = Object.keys(BEASTS), beastPick = 'green';
  function beastIcon(k) { return BEASTS[k][1] === 'Trials' ? petIcon(k) : allyIcon(k); }
  function markSeen(k) {
    if (!BEASTS[k] || !prog || prog.seen[k]) return;
    prog.seen[k] = 1; slainDirty = true;
  }
  var ACH = {}, ACH_N = 0;
  ACH_GROUPS.forEach(function (gr) { for (var k in gr[1]) { ACH[k] = gr[1][k]; ACH_N++; } });
  var CRAFT_ACH = { workbench: 'bench', iron_pick: 'ironpick' };

  function cleanProgress(o) {
    var out = { got: {}, slain: {}, seen: {}, themes: FREE_THEMES.slice(), banked: 0, fish: 0, v: 1 }, k;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
    if (o.got && typeof o.got === 'object') for (k in o.got) if (ACH.hasOwnProperty(k) && o.got[k]) out.got[k] = num(o.got[k], 1, 1e15, 1);
    if (o.slain && typeof o.slain === 'object') for (k in BEASTS) if (o.slain[k] > 0) { out.slain[k] = Math.floor(num(o.slain[k], 0, 1e9, 1)); out.seen[k] = 1; }
    if (o.seen && typeof o.seen === 'object') for (k in BEASTS) if (o.seen[k]) out.seen[k] = 1;
    if (music && Array.isArray(o.themes)) music.order.forEach(function (t) { if (o.themes.indexOf(t) >= 0 && out.themes.indexOf(t) < 0) out.themes.push(t); });
    out.banked = Math.floor(num(o.banked, 0, 1e12, 0));
    out.fish = Math.floor(num(o.fish, 0, 1e9, 0));
    return out;
  }
  var prog = null;
  function saveProgress() {                                // another tab may have saved meanwhile: keep the best of both
    var o = cleanProgress(readJson(PROGRESS_KEY, null)), k;
    for (k in o.got) prog.got[k] = Math.min(prog.got[k] || Infinity, o.got[k]);
    for (k in o.slain) prog.slain[k] = Math.max(prog.slain[k] | 0, o.slain[k]);
    for (k in o.seen) prog.seen[k] = 1;
    o.themes.forEach(function (t) { if (prog.themes.indexOf(t) < 0) prog.themes.push(t); });
    prog.banked = Math.max(prog.banked, o.banked); prog.fish = Math.max(prog.fish | 0, o.fish);
    writeJson(PROGRESS_KEY, prog);
  }
  // At start: load, and the first time ever also credit what the player's normal worlds already show.
  function loadProgress() {
    var raw = readJson(PROGRESS_KEY, null);
    prog = cleanProgress(raw);
    if (raw) return;
    listWorlds().forEach(function (m) {
      if (m.cheats) return;
      var d = readSave(m.id), w = d && d.world, k;
      if (!w || w.cheatsEnabled === true) return;
      for (k in ALLIES) if (w.slain && w.slain[k] > 0) prog.slain[k] = (prog.slain[k] | 0) + (w.slain[k] | 0);
      if (w.kingKills > 0) prog.slain.king = Math.max(prog.slain.king | 0, w.kingKills | 0);
      if (w.eyeKills > 0) prog.slain.eye = Math.max(prog.slain.eye | 0, w.eyeKills | 0);
      if (w.day > 1) prog.got.night = Date.now();
    });
    var b = bank();
    prog.banked = b.coins + b.owned.reduce(function (n, k) { return n + ADDONS[k].price; }, 0);
    if (b.owned.length) prog.got.addon = Date.now();
    if (b.owned.length === ADDON_ORDER.length) prog.got.addons = Date.now();
    slainAwards(true);
    paidAwards(true);
    saveProgress();
  }
  function countsHere() { return !!world && running && world.cheatsEnabled !== true && !world.trial; }
  // always: for things that don't happen inside a world (Workshop, Pets, trials).
  function award(id, always, quiet) {
    if (!prog || prog.got[id] || !ACH[id] || (!always && !countsHere())) return false;
    prog.got[id] = Date.now();
    if (quiet) return true;
    saveProgress();
    achQueue.push(id);
    nextAch();
    return true;
  }
  function slainAwards(quiet) {
    var any = false, all = ENEMY_KINDS.every(function (k) { return prog.slain[k] > 0; });
    for (var k in prog.slain) if (BEASTS[k] && BEASTS[k][1] !== 'Trials') any = true;
    if (any) award('first', true, quiet);
    if (all) award('zoo', true, quiet);
    if (prog.slain.king > 0) award('king', true, quiet);
    if (prog.slain.eye > 0) award('eye', true, quiet);
  }
  var slainDirty = false;
  function noteGlobal(k) {                                 // in multiplayer everyone in the room gets the credit
    if (!BEASTS.hasOwnProperty(k) || !countsHere()) return;
    prog.seen[k] = 1;
    prog.slain[k] = (prog.slain[k] | 0) + 1;
    if (prog.slain[k] === 1) saveProgress(); else slainDirty = true;
    slainAwards();
  }
  function paidAwards(quiet) {
    if (prog.banked > 0) award('piggy', true, quiet);
    if (prog.banked >= 100) award('save100', true, quiet);
    if (prog.banked >= 1000) award('save1000', true, quiet);
  }
  function notePaid(n) { prog.banked += n; saveProgress(); paidAwards(); }
  function foundTheme(t) {
    if (!prog || prog.themes.indexOf(t) >= 0) return;
    prog.themes.push(t);
    saveProgress();
    if (world.trial) return;
    showToast('JUKEBOX THEME FOUND: ' + music.name(t).toUpperCase(), 3);
    if (prog.themes.length === music.order.length) award('themes', true);
  }
  var achT = 0;
  function achTick(dt) {                                   // twice a second: places and company
    achT -= dt;
    if (achT > 0) return;
    achT = 0.5;
    if (slainDirty) { slainDirty = false; saveProgress(); }
    if (!countsHere() || player.dead > 0) return;
    var tx = Math.floor((player.x + 6) / TS), ty = Math.floor((player.y + 15) / TS);
    enemies.forEach(function (e) { if (Math.abs(e.x - player.x) < bufW * 0.5 && Math.abs(e.y - player.y) < bufH * 0.5 && lightAt(Math.floor((e.x + e.w / 2) / TS), Math.floor((e.y + e.h / 2) / TS)) > 1) markSeen(slainKey(e)); });      // met face to face: it goes in the Bestiary
    if (boss) markSeen('king');
    if (eye) markSeen('eye');
    if (wasInMine) award('mine');
    if (wasInDungeon) award('dungeon');
    if (wallAt(tx, ty) === WALL_TOWER) award('tower');
    if (player.onGround && onCloud(player)) award('cloud');
    if (Math.floor((player.y + player.h) / TS) - surfaceBase >= 120) award('deep');
    if (playerCount() > 1) award('friends');
  }

  // ---- the pop-up, one at a time
  var achQueue = [], achShowing = false;
  function achIcon(a) { var q = a[0].split(':'); return q[0] === 'ally' ? allyIcon(q[1]) : q[0] === 'pet' ? petIcon(q[1]) : iconImg(a[0]); }
  function nextAch() {
    if (achShowing || !achQueue.length) return;
    var a = ACH[achQueue.shift()], el = $('ach-toast');
    achShowing = true;
    el.innerHTML = achIcon(a) + '<span><small>Achievement made!</small><b>' + esc(a[1]) + '</b></span>';
    el.classList.add('show');
    sfx('award');
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { achShowing = false; nextAch(); }, 450); }, 3600);
  }

  // ===================================================================
  // Jukebox: plays one found theme over the area around it. world.jukes maps a tile to { t: theme, m: mode }.
  // ===================================================================
  var JUKE_R = 26 * TS, JUKE_MODES = { loop: 'Loop', once: 'Play once', all: 'Play all' }, jukeTime = {}, jukeNoteT = 0;
  function cleanJuke(j) { return j && typeof j === 'object' && music && music.order.indexOf(j.t) >= 0 && JUKE_MODES.hasOwnProperty(j.m) ? { t: j.t, m: j.m } : null; }
  function nearJuke() {
    var best = null, bd = JUKE_R;
    if (world.jukes) for (var i in world.jukes) {
      var d = Math.hypot((i % W) * TS + 8 - player.x - 6, ((i / W) | 0) * TS + 8 - player.y - 15);
      if (d < bd) { bd = d; best = world.jukes[i]; }
    }
    return best;
  }
  function setJuke(i, t, m) {                              // '' stops it. The host keeps the list.
    if (isClient()) { netSend({ t: 'juke', i: i, k: t, m: m }); if (!t) return; }
    if (tiles[i] !== JUKEBOX) return;
    var j = cleanJuke({ t: t, m: m }), was = world.jukes[i];
    if (!j) { delete world.jukes[i]; delete jukeTime[i]; return; }
    world.jukes[i] = j;
    if (!was || was.t !== t) { jukeTime[i] = 0; music.restart(t); }
  }
  function updateJukes(dt) {
    var puff = false, i, j;
    jukeNoteT -= dt;
    if (jukeNoteT <= 0) { jukeNoteT = 0.45; puff = true; }
    for (i in world.jukes) {
      j = world.jukes[i];
      if (!isClient()) {
        if (tiles[i] !== JUKEBOX) { delete world.jukes[i]; delete jukeTime[i]; continue; }
        jukeTime[i] = (jukeTime[i] || 0) + dt;
        if (j.m !== 'loop' && jukeTime[i] >= music.seconds(j.t)) {
          if (j.m === 'once') setJuke(i, '', '');
          else { var L = music.order.filter(function (t) { return prog.themes.indexOf(t) >= 0; }); setJuke(i, L[(L.indexOf(j.t) + 1) % L.length], 'all'); jukeTime[i] = 0; }
          if (sideOpen === 'juke') renderJuke();
          continue;
        }
      }
      if (puff && particles.length < 200) particles.push({ x: (i % W) * TS + 4 + Math.random() * 8, y: ((i / W) | 0) * TS, vx: (Math.random() - 0.5) * 16, vy: -26, g: -8, life: 0.9, color: ['#ff5d9e', '#ffd84a', '#5ad8ff'][Math.floor(Math.random() * 3)], s: 2 });
    }
  }
  var jukeMode = 'loop';
  function openJuke(x, y) { openSide('juke', { x: x, y: y, tile: JUKEBOX }); var j = world.jukes[idx(x, y)]; if (j) jukeMode = j.m; renderJuke(); sfx('door'); }
  function renderJuke() {
    if (!sideAt || !music) return;
    var j = world.jukes[idx(sideAt.x, sideAt.y)];
    $('juke-now').textContent = j ? 'Playing: ' + music.name(j.t) : 'Not playing';
    $('juke-now').className = 'station ' + (j ? 'ok' : 'no');
    $('juke-stop').disabled = !j;
    [].forEach.call($('juke').querySelectorAll('[data-mode]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === jukeMode); });
    $('juke-list').innerHTML = music.order.map(function (t) {
      var ok = prog.themes.indexOf(t) >= 0, on = j && j.t === t, s = Math.round(music.seconds(t));
      return '<button type="button" class="recipe' + (on ? ' on' : '') + '" data-theme="' + t + '"' + (ok ? '' : ' disabled') + '>' + iconImg('jukebox', !ok) +
        '<span><span class="name">' + (ok ? esc(music.name(t)) : '???') + (on ? '<span class="tag">Playing</span>' : '') + '</span><span class="mats">' + (ok ? Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) : esc(THEME_HINT[t] || '')) + '</span></span></button>';
    }).join('');
  }
  $('juke').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || b.disabled || !sideAt) return;
    var i = idx(sideAt.x, sideAt.y), j = world.jukes[i], t = b.getAttribute('data-theme'), m = b.getAttribute('data-mode');
    if (t) { setJuke(i, t, jukeMode); award('juke'); }
    else if (m) { jukeMode = m; if (j) setJuke(i, j.t, m); }
    else if (b.id === 'juke-stop') setJuke(i, '', '');
    else return;
    renderJuke();
  });

  // ===================================================================
  // World presets: size, seed and custom settings in one line of text that can be pasted to a friend.
  // ===================================================================
  function presetOf(w) {
    var q = cleanGen(w.gen), seed = String(w.seedText == null ? '' : w.seedText);
    if (w.seed !== undefined && seedFromText(seed).seed !== w.seed) seed = String(w.seed);
    var bits = 0;
    STRUCT_KEYS.forEach(function (k, i) { if (q[k] !== (i > 4)) bits |= 1 << i; });      // from the sixth on a set bit means off, so older presets still read right
    var body = btoa(encodeURIComponent(JSON.stringify([w.size, seed, GEN_KEYS.map(function (k) { return q[k]; }), bits, cleanAddons(w.addons)])).replace(/%([0-9A-F]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'EXP1.' + body + '.' + (hashString(body) % 1679616).toString(36);
  }
  function readPreset(text) {                              // throws a readable message
    var m = /EXP1\.([A-Za-z0-9_\-]{8,400})\.([a-z0-9]{1,4})/.exec(String(text || '').replace(/\s+/g, '')), a = null;
    if (!m) throw new Error('That isn\'t a world preset. Presets start with EXP1.');
    if ((hashString(m[1]) % 1679616).toString(36) !== m[2]) throw new Error('That preset is cut off or has a typo. Copy it again.');
    try { a = JSON.parse(decodeURIComponent(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')).split('').map(function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16)).slice(-2); }).join(''))); } catch (e) {}
    if (!Array.isArray(a) || !SIZES.hasOwnProperty(a[0]) || typeof a[1] !== 'string' || !Array.isArray(a[2])) throw new Error('That preset can\'t be read.');
    var o = {};
    GEN_KEYS.forEach(function (k, i) { o[k] = a[2][i]; });
    STRUCT_KEYS.forEach(function (k, i) { o[k] = !!(a[3] & 1 << i) !== (i > 4); });
    return { size: a[0], seed: a[1].slice(0, 24), gen: cleanGen(o), addons: cleanAddons(a[4]) };
  }
  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea'), was = document.activeElement; ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove(); if (was && was.focus) was.focus();
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); else fallback();
  }

  // ===================================================================
  // Pet Companions: unlocked once, for every world (vanilla ones too). One at a time. Each player runs their own pet;
  // the host only applies the damage, so pets need nothing from the world they are in.
  // ===================================================================
  var PETS = {
    ragnar: { name: 'Ragnar', price: 0, desc: 'An armored beast with a beak full of fangs. It runs beside you, bites, rakes with its claws, sweeps its tail through a crowd and pounces on whatever keeps its distance.' },
    reaper: { name: 'The Grim Reaper', price: 100, desc: 'Drifts behind you and strikes every 10 to 15 seconds. One swing ends any normal enemy, and takes 10% of a boss\'s full health.' },
    tails:  { name: 'The 10 Tails', price: 0, desc: 'Floats behind you, lashes out with a tail or spits energy at whatever comes near, and brings your mana back faster. It also gives you the 10 Tails Summoning Jutsu: press G to call the full-size beast for 15 seconds. It strikes with its tails, slams the ground, sweeps its claws and fires the Tailed Beast Bomb. 60 seconds between calls.' },
    mahoraga: { name: 'Mahoraga', price: 0, desc: 'Fights at your side with the Sword of Extermination. When you drop below 20% health its wheel turns and it adapts: 10 seconds of double damage and speed, and nothing can hurt it. Then the wheel needs 60 seconds.' }
  };
  var PET_TRIAL = { ragnar: 'thragg', tails: 'duo', mahoraga: 'sukuna' }, PET_BOX = { ragnar: [20, 16], reaper: [16, 26], mahoraga: [14, 30], tails: [22, 22] };
  var PET_ORDER = Object.keys(PETS), TAILS_TIME = 15, TAILS_CD = 60, PETS_PRICE = 500;
  var pets = { owned: [], on: null, open: false, bond: {}, vessel: false, due: false }, myPet = null, beast = null, tailsCd = 0;
  function cleanPets(o) {
    var own = PET_ORDER.filter(function (k) { return o && Array.isArray(o.owned) && o.owned.indexOf(k) >= 0; });
    var vessel = !!(o && o.vessel === true);               // Ten-Tails Jinchuriki Mode
    return { owned: own, on: o && own.indexOf(o.on) >= 0 ? o.on : null, open: own.length > 0 || vessel || !!(o && o.open === true), bond: cleanBond(o && o.bond), vessel: vessel, due: !!(o && o.due === true) && !vessel && own.indexOf('tails') < 0 };      // whoever already has a pet keeps the lot
  }
  function petsOff() { return !!(world && world.noPets && !world.trial); }
  // Bond: every pet has its own, level 1 to 5. It never changes damage or speed: it decides where a pet can follow you
  // and how it looks. Below PET_FREE_LEVEL a pet only comes to a world with a Pet House in it.
  var BOND_AT = [0, 60, 180, 400, 800], BOND_PERKS = ['Needs a Pet House', 'Spark trail', 'No Pet House needed', 'Glowing aura', 'Golden aura and orbiting stars'];
  var PET_FREE_LEVEL = 3, bondT = 0, bondDirty = false, houseAt = -1, houseIn = null, houseT = 0, houseHint = null;
  function cleanBond(o) {
    var b = {};
    PET_ORDER.forEach(function (k) { b[k] = o && typeof o === 'object' ? Math.floor(num(o[k], 0, BOND_AT[4], 0)) : 0; });
    return b;
  }
  function petLevel(k) { var n = pets.bond[k] | 0, l = 1; while (l < 5 && n >= BOND_AT[l]) l++; return l; }
  function petHouseHere(now) {                             // anywhere in this world, its Moon included
    if (houseIn && houseIn[houseAt] === PET_HOUSE && (houseIn === tiles || (elsewhere && houseIn === elsewhere.tiles))) return true;
    var t = performance.now();
    if (!now && t < houseT) return false;
    houseT = t + 500; houseIn = null;
    [tiles, elsewhere && elsewhere.tiles].forEach(function (a) { if (a && !houseIn && (houseAt = a.indexOf(PET_HOUSE)) >= 0) houseIn = a; });
    return !!houseIn;
  }
  function petAllowed(k) { return !!k && !petsOff() && (!world || !!world.trial || petLevel(k) >= PET_FREE_LEVEL || petHouseHere()); }
  function petOn() { return petAllowed(pets.on) ? pets.on : null; }
  function addBond(k, n) {
    if (!countsHere() || pets.owned.indexOf(k) < 0 || pets.bond[k] >= BOND_AT[4]) return;
    var was = petLevel(k), l;
    pets.bond[k] = Math.min(BOND_AT[4], (pets.bond[k] | 0) + n); bondDirty = true;
    if ((l = petLevel(k)) === was) return;
    saveBond(); sfx('win');
    showToast(PETS[k].name.toUpperCase() + ' REACHED BOND LEVEL ' + l + ': ' + BOND_PERKS[l - 1].toUpperCase(), 4);
  }
  function saveBond() { if (!bondDirty) return; bondDirty = false; var b = pets.bond; loadPets(); pets.bond = b; writeJson(PETS_KEY, pets); }
  function bondTick(dt) {
    if (pets.on && !petOn() && !petsOff() && houseHint !== world && gameTime > 5) { houseHint = world; showToast('YOUR PET NEEDS A PET HOUSE HERE UNTIL BOND LEVEL ' + PET_FREE_LEVEL, 4); }
    if ((bondT += dt) < 10) return;
    bondT = 0;
    if (petOn() && player.dead <= 0) addBond(pets.on, 1);  // time spent together
    saveBond();
  }
  function petHouseNote() {
    var k = pets.on;
    showToast(petsOff() ? 'PETS ARE DISABLED IN THIS WORLD' : !k ? 'ANY PET CAN LIVE HERE. EQUIP ONE IN THE PETS MENU' : PETS[k].name.toUpperCase() + ': BOND LEVEL ' + petLevel(k) + (petLevel(k) < 5 ? '  ' + pets.bond[k] + ' / ' + BOND_AT[petLevel(k)] : '  MAX'), 2.5);
  }
  function openPetShop() {                                 // the one-time price for the whole Pets system
    var b = bank();
    loadPets();
    if (pets.open || b.coins < PETS_PRICE) return false;
    b.coins -= PETS_PRICE;
    if (!saveBank(b)) return false;
    pets.open = true;
    writeJson(PETS_KEY, pets);
    return true;
  }
  function loadPets() {                                    // another tab, or the last few seconds here, may know a higher bond
    var b = pets.bond;
    pets = cleanPets(readJson(PETS_KEY, null));
    PET_ORDER.forEach(function (k) { pets.bond[k] = Math.max(pets.bond[k], b[k] | 0); });
  }
  function unlockPet(k) {
    loadPets();
    if (pets.owned.indexOf(k) < 0) pets.owned.push(k);
    writeJson(PETS_KEY, pets);
    award('pet', true);
    if (pets.owned.length === PET_ORDER.length) award('pets', true);
  }
  function equipPet(k) {                                   // null puts it away
    loadPets();
    pets.on = k && pets.owned.indexOf(k) >= 0 ? k : null;
    writeJson(PETS_KEY, pets);
    myPet = null;
    if (pets.on !== 'tails') beast = null;
    refreshTailsBtn(true);
  }
  function zooCount() { return ENEMY_KINDS.filter(function (k) { return prog.slain[k] > 0; }).length; }
  function trialReady(k) { return k === 'sukuna' ? true : k === 'thragg' ? prog.slain.king > 0 && prog.slain.eye > 0 : bank().owned.indexOf('shinobi') >= 0; }
  function buyReaper() {
    var b = bank();
    if (pets.owned.indexOf('reaper') >= 0 || zooCount() < ENEMY_KINDS.length || b.coins < PETS.reaper.price) return false;
    b.coins -= PETS.reaper.price;
    if (!saveBank(b)) return false;
    unlockPet('reaper');
    award('reaper', true);
    return true;
  }

  // ---- what a pet does to an enemy (host, or singleplayer)
  function isBossFoe(e) { return e === boss || e === eye || !!e.trial; }
  function petDamage(e, k, how) {                          // how: which attack, for the pets that have several
    if (k === 'reaper') return isBossFoe(e) ? Math.max(1, Math.round(e.maxHp * 0.1)) : Math.max(1, Math.ceil(e.hp));
    var M = k === 'tails' && COMP_MOVES.hasOwnProperty(how) ? COMP_MOVES[how] : k === 'tails' ? (BEAST_MOVES.hasOwnProperty(how) ? BEAST_MOVES[how].dmg : BEAST_MOVES.tails.dmg) : k === 'mahoraga' ? (/^cleave/.test(how) ? MAHO_DMG.cleave : MAHO_DMG.cut) : (RAGNAR_MOVES.hasOwnProperty(how) ? RAGNAR_MOVES[how] : RAGNAR_MOVES.bite).dmg;
    return rint(M[0], M[1]) * (k === 'mahoraga' && /2$/.test(how) ? 2 : 1);
  }
  function applyPetHit(e, k, dir, how) {
    var was = remoteAction, dmg = petDamage(e, k, how);
    remoteAction = true;                                   // no Frenzy bonus, and no doubled sounds
    try { damageEnemy(e, dmg, dir, false, k === 'ragnar' ? (how === 'pounce' ? 1.4 : how === 'tail' ? 1.2 : 0.5) : k === 'mahoraga' ? 0.45 : how === 'claw' ? 1.7 : how === 'bomb' ? 1.5 : 0.8); } finally { remoteAction = was; }
  }
  function petHit(e, k, dir, how) {
    addBond(k, k === 'reaper' ? 8 : 1);
    if (isClient()) {
      netSend({ t: 'pet', id: e === boss ? 'king' : e === eye ? 'eye' : e.id, k: k, dir: dir, a: how });
      e.flash = 0.12; e.showHp = 2.5;
      popups.push({ text: '-' + petDamage(e, k, how), color: '#d8b8ff', wx: e.x + e.w / 2, wy: e.y - 4, t: 0.7 });
    } else applyPetHit(e, k, dir, how);
  }
  // A guest's pet hit something: the same limits as our own. The 10 Tails may land a burst (three tails, or a roar) at once.
  var PET_RATE = { ragnar: [6, 5], reaper: [1, 0.11], tails: [12, 9], mahoraga: [10, 12], bomb: [10, 2.2] };      // [burst, hits per second]
  function guestPetHit(c, m) {
    if (!PETS.hasOwnProperty(m.k) || world.noPets) return;
    var rk = m.k === 'tails' && m.a === 'bomb' ? 'bomb' : m.k, how = typeof m.a === 'string' ? m.a.slice(0, 8) : '';
    var R = PET_RATE[rk], q = (c.petT = c.petT || {})[rk] || (c.petT[rk] = { n: R[0], t: gameTime });
    q.n = Math.min(R[0], q.n + Math.max(0, gameTime - q.t) * R[1]); q.t = gameTime;
    if (q.n < 0.98) return;
    var e = m.id === 'king' ? boss : m.id === 'eye' ? eye : enemies.filter(function (o) { return o.id === m.id; })[0];
    if (!e) return;
    q.n -= 1;
    var g0 = netGiveTo;
    netGiveTo = c.id;                                      // its loot goes to the pet's owner
    try { applyPetHit(e, m.k, m.dir < 0 ? -1 : 1, how); } finally { netGiveTo = g0; }
  }
  function foeList() {
    var L = enemies.filter(function (e) { return !(e.guardT > 0); });
    if (boss && !(boss.tele > 0)) L.push(boss);
    if (eye && !eye.leaving) L.push(eye);
    return L;
  }
  function nearestFoe(x, y, range, px, py, leash) {
    var best = null, bd = range;
    foeList().forEach(function (e) {
      var ex = e.x + e.w / 2, ey = e.y + e.h / 2, d = Math.max(0, Math.hypot(ex - x, ey - y) - Math.min(e.w, e.h) / 2);
      if (d < bd && Math.hypot(ex - px, ey - py) < leash) { bd = d; best = e; }
    });
    return best;
  }
  function newPet(k) {
    var p = player;
    var B = PET_BOX[k], ground = k !== 'reaper' && k !== 'tails';
    return { k: k, x: p.x - p.face * 24, y: ground ? p.y + p.h - B[1] - 0.02 : p.y - (k === 'tails' ? 30 : 16), w: B[0], h: B[1], vx: 0, vy: 0, face: p.face, anim: 0, cd: k === 'reaper' ? 4 : 0.5, swing: 0, combo: 0, leapAt: 0, hurtT: 0, flash: 0, foe: null, timer: 0, onGround: false, dropTimer: 0, drawOff: 0 };
  }
  function placePet() {
    var a = newPet(pets.on);
    if (a.k !== 'reaper' && a.k !== 'tails' && !rectFree(a.x, a.y, a.w, a.h)) { a.x = player.x - 4; if (!rectFree(a.x, a.y, a.w, a.h)) a.x = player.x; }
    dust(a.x + a.w / 2, a.y + a.h / 2, '#d8b8ff', 12);
    return a;
  }
  function updatePets(dt) {
    bondTick(dt);
    var p = player, k = petOn();
    if (tailsCd > 0) tailsCd -= dt;
    if (beast) {
      if (p.dead > 0) beast.t = Math.min(beast.t, 0.5);
      updateBeast(beast, p, dt, true);
      if (beast && beast.t <= 0) { beast = null; showToast('THE 10 TAILS RETURNS TO ITS SEAL', 2); }
    }
    for (var id in remotes) {
      var r = remotes[id];
      if (r.beast) { updateBeast(r.beast, { x: r.dx, y: r.dy, h: r.h, face: r.face || 1 }, dt, false); if (r.beast.t <= 0) r.beast = null; }
      if (r.pet) {
        var q = r.pet, e0 = 1 - Math.exp(-dt * 12);
        if (Math.abs(q.tx - q.x) > 160 || Math.abs(q.ty - q.y) > 160) { q.x = q.tx; q.y = q.ty; }
        q.vx = (q.tx - q.x) * 10; q.anim += q.k !== 'reaper' ? Math.abs(q.tx - q.x) * e0 : dt;
        if (q.st === 1) q.ang += dt * 4; else if (q.st === 2) q.ang += dt * 5;
        q.x += (q.tx - q.x) * e0; q.y += (q.ty - q.y) * e0;
        if (q.swing > 0) q.swing -= dt * (q.st === 2 ? 2 : 1);
      }
    }
    if (k !== 'mahoraga' && maho.cd > 0) maho.cd -= dt;
    if (!PET_BOX[k] || (k === 'tails' && beast)) { myPet = null; return; }
    if (p.dead > 0) return;
    if (!myPet || myPet.k !== k) myPet = placePet();
    var a = myPet, ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = p.x + 6, by = p.y + 15;
    a.cd -= dt; a.timer -= dt;
    if (Math.hypot(ax - bx, ay - by) > (k === 'mahoraga' ? 28 : 24) * TS) { var cd = a.cd; myPet = placePet(); myPet.cd = cd; return; }
    if (k === 'ragnar') updateRagnar(a, dt, ax, ay, bx, by); else if (k === 'mahoraga') updateMaho(a, dt, ax, ay, bx, by); else if (k === 'tails') updateTailsPet(a, dt, ax, ay, bx, by); else updateReaper(a, dt, ax, ay, bx, by);
  }
  function updateRagnar(a, dt, ax, ay, bx, by) {
    var p = player, foe = nearestFoe(ax, ay, 14 * TS, bx, by, 18 * TS);
    var gx = foe ? foe.x + foe.w / 2 : bx - p.face * 28, gy = foe ? foe.y + foe.h / 2 : by, dx = gx - ax, dy = gy - ay;
    var dir = Math.abs(dx) < (foe ? 6 : 14) ? 0 : dx < 0 ? -1 : 1, sp = foe ? 235 : clamp(Math.abs(dx) * 3, 70, 300);
    if (a.swing > 0) dir = 0; else { if (dir) a.face = dir; a.vx = approach(a.vx, dir * sp, (a.onGround ? 1500 : 900) * dt); }
    if (foe && !(a.swing > 0) && a.onGround && a.timer <= 0 && Math.abs(dx) < 7 * TS && dy < -2.5 * TS) { a.vy = -clamp(Math.sqrt(2 * GRAVITY * (-dy + 18)), 300, 760); a.onGround = false; a.timer = 0.7; }      // pounce at flyers
    if (!foe && a.onGround && a.timer <= 0 && dy < -3 * TS) { a.vy = -clamp(Math.sqrt(2 * GRAVITY * (-dy + 10)), 300, 620); a.onGround = false; a.timer = 0.9; }
    if (dy > 2 * TS && a.onPlatform) a.dropTimer = 0.2;
    a.dropTimer -= dt;
    var want = a.vx;
    moveEntity(a, dt, true);
    a.drawOff = Math.max(0, a.drawOff - 220 * dt);
    if (dir && Math.abs(want) > 20 && a.vx === 0 && a.onGround) { a.vy = -470; a.onGround = false; }
    a.anim += Math.abs(a.vx) * dt;
    if (a.swing > 0) { ragnarStrike(a, dt, foe); return; }
    if (!foe || a.cd > 0 || !a.onGround) return;
    var gap = Math.abs(dx) - foe.w / 2 - a.w / 2, crowd = foeList().filter(function (e) { var c = foeMid(e); return Math.abs(c.x - ax) < 62 + e.w / 2 && Math.abs(c.y - ay) < 34 + e.h / 2; }).length;
    if (gap > 3.5 * TS && gap < 8.5 * TS && a.leapAt < gameTime && dy > -6 * TS) { startRagnar(a, 'pounce'); a.leapAt = gameTime + 3; sfx('growl2'); }
    else if (gap < 12 && Math.abs(dy) < foe.h / 2 + 26) {
      a.n = (a.n | 0) + 1;
      startRagnar(a, crowd > 1 && a.n % 3 === 0 || a.n % 5 === 0 ? 'tail' : a.n % 2 ? 'bite' : 'claw');
    }
  }
  // Ragnar's four attacks. at: when each one lands, counted from its start.
  var RAGNAR_MOVES = {
    bite:   { len: 0.42, at: [0.16], dmg: [15, 19] },        // rears its head back and snaps
    claw:   { len: 0.5, at: [0.14, 0.36], dmg: [9, 12] },    // two quick rakes
    pounce: { len: 0.95, at: [], dmg: [22, 28] },            // crouches, then leaps at something further away
    tail:   { len: 0.5, at: [0.18], dmg: [14, 18] }          // spins and sweeps everything around it
  }, RAGNAR_ORDER = ['bite', 'claw', 'pounce', 'tail'];
  function startRagnar(a, k) { a.combo = RAGNAR_ORDER.indexOf(k); a.swing = RAGNAR_MOVES[k].len; a.n2 = 0; a.hits = []; a.leapt = false; }
  function ragnarStrike(a, dt, foe) {
    var k = RAGNAR_ORDER[a.combo], M = RAGNAR_MOVES[k], t, ax = a.x + a.w / 2, ay = a.y + a.h / 2;
    a.swing -= dt; t = M.len - a.swing;
    function strike(front, back, up) {
      var n = 0;
      foeList().forEach(function (e) {
        var c = foeMid(e), ex = (c.x - ax) * a.face;
        if (a.hits.indexOf(e) >= 0 || ex > front + e.w / 2 || ex < -back - e.w / 2 || Math.abs(c.y - ay) > up + e.h / 2) return;
        a.hits.push(e); n++;
        dust(c.x, c.y, '#ffd8a0', 5);
        petHit(e, 'ragnar', c.x < ax ? -1 : 1, k);
      });
      return n;
    }
    if (k === 'pounce') {
      if (t < 0.16) { a.vx = approach(a.vx, 0, 2400 * dt); return; }
      if (!a.leapt) {
        a.leapt = true; a.onGround = false;
        var gx = foe ? foe.x + foe.w / 2 - ax : a.face * 80, gy = foe ? foe.y + foe.h / 2 - ay : 0, T = clamp(Math.abs(gx) / 420, 0.22, 0.5);
        a.vx = clamp(gx / T, -520, 520); a.vy = clamp(gy / T - GRAVITY * T / 2, -760, -120); sfx('swing');
      }
      a.vx = a.vx || a.face * 200;
      if (strike(30, 10, 22)) { sfx('crunch'); shake = Math.max(shake, 3); a.swing = Math.min(a.swing, 0.12); a.vx *= 0.3; a.cd = 0.3; }
      else if (a.onGround && t > 0.3) { a.swing = 0; a.cd = 0.25; dust(ax, a.y + a.h, '#b8a888', 4); }
    } else {
      a.vx = approach(a.vx, k === 'tail' ? 0 : a.face * 60, 1800 * dt);
      if (a.n2 < M.at.length && t >= M.at[a.n2]) {
        a.n2++; a.hits = [];
        var hit = k === 'tail' ? strike(62, 62, 34) : strike(k === 'bite' ? 40 : 36, 4, 28);
        sfx(k === 'tail' ? 'tail' : k === 'claw' ? 'slash' : hit ? 'crunch' : 'snap');
        if (k === 'tail') for (var i = -3; i < 4; i++) dust(ax + i * 16, a.y + a.h - 2, '#b8a888', 2);
      }
      if (a.swing <= 0) a.cd = k === 'bite' ? 0.16 : 0.24;
    }
    if (a.swing <= 0) a.swing = 0;
  }
  function ragnarFrame(a) {
    if (!(a.swing > 0)) return a.onGround === false && Math.abs(a.vy || 0) > 60 ? 10 : Math.abs(a.vx) > 12 ? Math.floor(a.anim / 13) % 4 : Math.floor(gameTime * 1.6) % 2 ? 13 : 4;
    var k = RAGNAR_ORDER[a.combo] || 'bite', t = RAGNAR_MOVES[k].len - a.swing;
    return k === 'bite' ? (t < 0.15 ? 6 : t < 0.26 ? 5 : 12) : k === 'claw' ? (t < 0.13 ? 7 : t < 0.24 ? 8 : t < 0.35 ? 7 : 8) : k === 'pounce' ? (t < 0.16 ? 9 : 10) : t < 0.1 ? 9 : t < 0.42 ? 11 : 4;
  }
  function drawRagnar(a, x, y) {                           // its collision box is small; the beast itself is as big as a horse
    var f = ragnarFrame(a), k = a.swing > 0 ? RAGNAR_ORDER[a.combo] || 'bite' : '', t = k ? RAGNAR_MOVES[k].len - a.swing : 0, face = k === 'tail' && f === 11 ? -a.face : a.face, i, q;
    x = Math.round(x); y = Math.round(y);
    if (k === 'pounce' && t > 0.16) { g.globalAlpha = 0.2; for (i = 1; i < 4; i++) body(-a.vx * 0.016 * i, -(a.vy || 0) * 0.016 * i); g.globalAlpha = 1; }
    function body(dx, dy) { g.save(); g.translate(Math.round(x + dx), Math.round(y + dy)); if (face < 0) g.scale(-1, 1); g.drawImage(ART.ragnar[f], -66, -60); g.restore(); }
    body(0, 0);
    if (k === 'claw') RAGNAR_MOVES.claw.at.forEach(function (at, n) {
      q = (t - at + 0.03) / 0.14; if (q < 0 || q > 1) return;
      g.globalAlpha = 1 - q;
      for (i = 0; i < 3; i++) [['#b84a1c', 4], ['#ffe0a0', 2]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.arc(x + a.face * 6, y - 18, 26 + i * 6, a.face > 0 ? -1.1 : Math.PI + 1.1, a.face > 0 ? -1.1 + q * 2.4 : Math.PI + 1.1 - q * 2.4, a.face < 0); g.stroke(); });
      g.globalAlpha = 1;
    });
    if (k === 'tail' && t > 0.12 && t < 0.42) { q = (t - 0.12) / 0.3; g.globalAlpha = 1 - q; [['#8c4018', 7], ['#ffa850', 4], ['#fff0d0', 1]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.ellipse(x, y - 14, 58, 13, 0, a.face > 0 ? Math.PI * (1 - q * 1.3) : Math.PI * q * 1.3, a.face > 0 ? Math.PI * 1.2 : -Math.PI * 0.2 + 0.01, a.face < 0); g.stroke(); }); g.globalAlpha = 1; }
    if (k === 'bite' && t > 0.15 && t < 0.28) { g.globalAlpha = 1 - (t - 0.15) / 0.13; g.fillStyle = '#ffffff'; for (i = 0; i < 4; i++) { g.fillRect(x + a.face * (30 + i * 4) - 1, y - 40 + i, 2, 9 - i); g.fillRect(x + a.face * (30 + i * 4) - 1, y - 12 - i, 2, 9 - i); } g.globalAlpha = 1; }
  }
  // ---- The 10 Tails at pet size: floats behind you, lashes out with a tail up close and spits energy from further away.
  // While it is around, mana comes back faster. Calling the full-size beast uses the same pet, so it is away meanwhile.
  var COMP_MOVES = { lash: [12, 16], spit: [10, 14] }, COMP_MANA = 5;
  function updateTailsPet(a, dt, ax, ay, bx, by) {
    var p = player, f = a.foe, m;
    a.anim += dt;
    if (p.mana < p.maxMana) p.mana = Math.min(p.maxMana, p.mana + COMP_MANA * dt);
    if (a.swing > 0) {
      a.swing -= dt;
      if (a.swing <= 0.2 && !a.hit) {
        a.hit = true;
        f = f && foeList().filter(function (e) { return e === a.foe || (a.foe.id !== undefined && e.id === a.foe.id); })[0];
        if (f) {
          m = foeMid(f);
          if (a.combo === 0) { a.tx = m.x; a.ty = m.y; dust(m.x, m.y, '#d8c8b8', 8); sfx('swing'); petHit(f, 'tails', a.face, 'lash'); }
          else { var v = aimFrom(ax, ay, m.x, m.y, 300), s = { type: 'tbolt', x: ax, y: ay, vx: v.vx, vy: v.vy, life: 1.6, hitList: [], spin: 0 }; shots.push(s); netShot(s); sfx('bolt'); }
        }
      }
    } else if (a.cd <= 0 && (f = nearestFoe(ax, ay, 14 * TS, bx, by, 18 * TS))) {
      m = foeMid(f); a.foe = f; a.hit = false; a.swing = 0.42; a.cd = 2.6; a.tx = m.x; a.ty = m.y;
      a.combo = Math.hypot(m.x - ax, m.y - ay) < 5.5 * TS ? 0 : 1; a.face = m.x < ax ? -1 : 1;
    }
    var gx = bx - p.face * 30, gy = by - 34 + Math.sin(a.anim * 2.2) * 5, k = 1 - Math.exp(-dt * 4), dx = gx - ax, dy = gy - ay;
    a.x += dx * k; a.y += dy * k; a.vx = dx * 4; a.vy = dy * 4;
    if (!(a.swing > 0)) a.face = Math.abs(dx) > 8 ? (dx < 0 ? -1 : 1) : p.face;
  }
  function tailsPetTex(f) {
    var own = hookFrames('drawTenTailsPet')[f];
    if (own) return own;
    if (!PET_TEX.tailsPet) {                               // the beast's own drawing, shrunk, its lower edge fading into smoke
      var c = makeCanvas(84, 86), q = c.getContext('2d', { willReadFrequently: true }), s = petTexture('tails'), h = 54, w = Math.round(s.width * h / s.height), d, i, y;
      q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(s, Math.round(42 - w / 2), 16, w, h);
      d = q.getImageData(0, 0, 84, 86);
      for (i = 0; i < d.data.length; i += 4) { y = Math.floor(i / 336); d.data[i + 3] = d.data[i + 3] < 120 || (y > 58 && hash2(i, 7) % 12 < y - 58) ? 0 : 255; }
      q.putImageData(d, 0, 0); PET_TEX.tailsPet = c;
    }
    return PET_TEX.tailsPet;
  }
  function drawTailsPet(a, ox, oy) {
    var cx = Math.round(a.x + a.w / 2 - ox), cy = Math.round(a.y + a.h / 2 - oy), sw = a.swing > 0, i, t;
    for (i = 0; i < 5; i++) { t = (gameTime * 0.8 + i / 5) % 1; g.globalAlpha = (1 - t) * 0.35; g.fillStyle = i % 2 ? '#b04aff' : '#8a7a8a'; g.fillRect(cx - 2 + Math.round(Math.sin(i * 2 + gameTime * 2) * 9), cy + 20 + Math.round(t * 12), 3, 2); }
    g.globalAlpha = 1;
    if (sw && a === myPet && a.combo === 0 && a.hit) {     // the tail, out to whatever it struck and back
      var k = clamp(a.swing / 0.2, 0, 1), tx = cx + (a.tx - ox - cx) * k, ty = cy + (a.ty - oy - cy) * k;
      g.lineCap = 'round';
      [['#2a2028', 7], ['#8a7468', 5], ['#c8b4a4', 2]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.moveTo(cx, cy + 8); g.quadraticCurveTo((cx + tx) / 2, Math.min(cy, ty) - 26, tx, ty); g.stroke(); });
      g.lineCap = 'butt';
    }
    var f = sw ? (a.swing > 0.2 ? 5 : a.combo === 0 ? 6 : 7) : (a.vy || 0) < -60 ? 3 : (a.vy || 0) > 60 ? 4 : Math.abs(a.vx || 0) > 60 ? 2 : Math.floor(gameTime * 2) % 2, tex = tailsPetTex(f);
    g.save(); g.translate(cx, cy); if (a.face < 0) g.scale(-1, 1); g.rotate(sw ? 0.12 : 0); g.drawImage(tex, -42, -43); g.restore();
    if (sw && a.combo === 1 && a.swing > 0.2) drawOrb(cx + a.face * 20, cy - 2, Math.round(2 + (0.42 - a.swing) * 14), 1);
  }
  function updateReaper(a, dt, ax, ay, bx, by) {
    var p = player;
    a.anim += dt;
    if (a.foe && foeList().indexOf(a.foe) < 0) {           // gone, or (for guests) replaced by a newer copy of itself
      var fid = a.foe.id;
      a.foe = fid === undefined ? null : foeList().filter(function (e) { return e.id === fid; })[0] || null;
    }
    if (a.swing > 0) {
      a.swing -= dt;
      if (a.swing <= 0.2 && !a.hit) {
        a.hit = true;
        if (a.foe) {
          var f = a.foe, fx = f.x + f.w / 2, fy = f.y + f.h / 2;
          flashes.push({ x: fx, y: fy, t: 0.3, color: '#7a4ab8' }); dust(fx, fy, '#b58cff', 16); dust(fx, fy, '#1a1a24', 10);
          sfx('reap');
          a.cd = 10 + Math.random() * 5;
          petHit(f, 'reaper', a.face);
        }
        a.foe = null;
      }
      return;
    }
    if (!a.foe && a.cd <= 0) a.foe = nearestFoe(bx, by, 15 * TS, bx, by, 15 * TS);
    var f2 = a.foe, gx = f2 ? f2.x + f2.w / 2 + (f2.x + f2.w / 2 < ax ? 1 : -1) * (f2.w / 2 + 10) : bx - p.face * 24, gy = f2 ? f2.y + f2.h / 2 - 4 : by - 18 + Math.sin(a.anim * 2) * 4;
    var dx = gx - ax, dy = gy - ay, d = Math.hypot(dx, dy), k = 1 - Math.exp(-dt * (f2 ? 9 : 4.5));
    a.x += dx * k; a.y += dy * k; a.vx = dx;
    if (f2) { a.face = f2.x + f2.w / 2 < ax ? -1 : 1; if (d < 16) { a.swing = 0.42; a.hit = false; } }
    else if (Math.abs(dx) > 6) a.face = dx < 0 ? -1 : 1; else a.face = p.face;
  }

  // What the summoned beast does, by seconds since it was called. Everyone's copy follows the same plan, so other
  // players see the same attacks at the same moment without any extra messages.
  // tell: how long the warning lasts. dmg: lowest and highest hit. The host looks the damage up here, too.
  var BEAST_PLAN = [[1.1, 'tails'], [2.2, 'slam'], [3.6, 'claw'], [4.7, 'bomb'], [7.4, 'tails'], [8.5, 'slam'], [9.9, 'claw'], [11, 'tails'], [12, 'bomb']];
  var BEAST_MOVES = {
    tails: { len: 1, tell: 0.4, dmg: [34, 42] },           // three tails crash down on marked spots
    slam:  { len: 1.35, tell: 0.6, dmg: [55, 65] },        // a fist into the ground, and a shockwave both ways
    claw:  { len: 1, tell: 0.4, dmg: [60, 70] },           // one wide sweep in front of it
    bomb:  { len: 2.55, tell: 1.6, dmg: [150, 170] }       // the Tailed Beast Bomb
  };
  var BEAST_REACH = 30, WAVE_SPEED = 620, BOMB_R = 8;
  function groundNear(x, y) {                              // the first floor at or below a point a few tiles up, else y itself
    var tx = clamp(Math.floor(x / TS), 0, W - 1), ty = Math.floor(y / TS) - 6, n;
    for (n = 0; n < 16; n++) if (SOLID[tileAt(tx, ty + n)] && !SOLID[tileAt(tx, ty + n - 1)]) return (ty + n) * TS;
    return y;
  }

  // ---- The 10 Tails. Its hits are worked out on the summoner's screen and go through petHit; everyone else just sees it.
  function summonTails() {
    if (petsOff()) { showToast('PETS ARE DISABLED IN THIS WORLD', 1.6); sfx('deny'); return false; }
    if (pets.on !== 'tails') { showToast(pets.owned.indexOf('tails') >= 0 ? 'EQUIP THE 10 TAILS IN THE PETS MENU FIRST' : 'THE 10 TAILS JUTSU IS UNLOCKED IN THE PETS MENU', 2); sfx('deny'); return false; }
    if (!petOn()) { showToast('BELOW BOND LEVEL ' + PET_FREE_LEVEL + ' IT NEEDS A PET HOUSE IN THIS WORLD', 2.5); sfx('deny'); return false; }
    if (player.dead > 0 || player.bound > 0 || scene || trialOver) return false;
    if (beast) { showToast('THE 10 TAILS IS ALREADY HERE', 1.2); return false; }
    if (tailsCd > 0) { showToast('THE JUTSU NEEDS ' + Math.ceil(tailsCd) + 'S', 1.2); sfx('deny'); return false; }
    tailsCd = TAILS_CD;
    beast = newBeast(player.x + 6 - player.face * 80, player.y + player.h, player.face, TAILS_TIME);
    showToast('SUMMONING JUTSU: 10 TAILS!', 2.5);
    award('jutsu', true);
    refreshTailsBtn(true);
    return true;
  }
  function newBeast(x, y, face, t, quiet) {                  // quiet: someone else's, too far away to feel
    var b = { x: x, y: y, face: face, t: t, age: TAILS_TIME - t, mi: 0, move: null, tails: [], fx: [] }, i;
    for (i = 0; i < 10; i++) b.tails.push({ lash: 0, pull: 0, tx: 0, ty: 0 });
    if (b.age < 1) {
      if (!quiet) { shake = 16; sfx('summon'); }
      for (i = 0; i < 6; i++) flashes.push({ x: x + (i - 2.5) * 40, y: y - 30 - (i % 3) * 50, t: 0.34, color: i % 2 ? '#ffffff' : '#c8c0d8' });
      for (i = 0; i < 70 && particles.length < 300; i++) particles.push({ x: x + (Math.random() - 0.5) * 260, y: y - Math.random() * 140, vx: (Math.random() - 0.5) * 130, vy: -20 - Math.random() * 70, g: -30, life: 0.6 + Math.random() * 0.8, color: i % 2 ? '#e8e4f0' : '#a8a0b8', s: 2 });
    }
    return b;
  }
  function foeMid(e) { return { x: e.x + e.w / 2, y: e.y + e.h / 2 }; }
  function nearBeast(b) {                                    // nearest first
    return foeList().map(function (e) { var m = foeMid(e); return { e: e, d: Math.hypot(m.x - b.x, m.y - b.y + 60) }; }).filter(function (q) { return q.d < BEAST_REACH * TS; })
      .sort(function (p, q) { return p.d - q.d; }).map(function (q) { return q.e; });
  }
  function mouthOf(b) { return { x: b.x + b.face * 100, y: b.y - 176 }; }
  function updateBeast(b, by, dt, hits) {
    b.t -= dt; b.age += dt;
    var m = b.move, gx = by.x + 6 - by.face * 80, gy = by.y + by.h, d = gx - b.x, i, L, near = Math.abs(b.x - player.x) < 50 * TS;
    if (Math.abs(d) > 45 * TS || Math.abs(gy - b.y) > 30 * TS) { b.x = gx; b.y = gy; }
    if (!m) {
      if (Math.abs(d) > 60) b.x += clamp(d, -1, 1) * 95 * dt;
      b.y += clamp(gy - b.y, -160 * dt, 160 * dt);
    }
    for (i = 0; i < 10; i++) { var q = b.tails[i]; if (q.lash > 0) q.lash -= dt; if (q.pull > 0) q.pull -= dt; }
    for (i = b.fx.length - 1; i >= 0; i--) { b.fx[i].t += dt; if (b.fx[i].t >= b.fx[i].len) b.fx.splice(i, 1); }
    if (b.t < 0.5) { b.move = null; return; }
    if (!m) {
      while (b.mi < BEAST_PLAN.length && b.age > BEAST_PLAN[b.mi][0] + 0.4) b.mi++;                                // joined late: skip what is over
      if (b.mi >= BEAST_PLAN.length || b.age < BEAST_PLAN[b.mi][0]) { if (!nearBeast(b).length && Math.abs(d) > 30) b.face = by.face; return; }
      L = nearBeast(b);
      if (L.length) b.face = foeMid(L[0]).x < b.x ? -1 : 1; else b.face = by.face;
      m = b.move = { k: BEAST_PLAN[b.mi++][1], t: 0, n: 0, hit: [], spots: [], cry: false };
      startBeastMove(b, m, L, near);
    }
    m.t += dt;
    var M = BEAST_MOVES[m.k];
    function strike(e, big) { if (hits && m.hit.indexOf(e) < 0) { if (!big) m.hit.push(e); petHit(e, 'tails', foeMid(e).x < b.x ? -1 : 1, m.k); } }
    if (m.k === 'tails') {
      m.spots.forEach(function (s) { if (s.e && m.t < M.tell && foeList().indexOf(s.e) >= 0) { var c = foeMid(s.e); s.x = c.x; s.y = c.y; s.q.tx = s.x; s.q.ty = s.y; } });      // the marks follow until the tails come down
      if (m.n < m.spots.length && m.t >= M.tell + m.n * 0.17) {
        var s = m.spots[m.n++], strikeT = s.x;
        s.q.lash = 0.36; s.q.pull = 0; s.q.tx = s.x; s.q.ty = s.y;
        s.down = true;
        dust(s.x, s.y, '#d8c8b0', 10); b.fx.push({ k: 'ring', x: s.x, y: s.y, t: 0, len: 0.3, r: 34 });
        if (near) { shake = Math.max(shake, 6); sfx('tail'); }
        foeList().forEach(function (e) { var c = foeMid(e); if (Math.abs(c.x - strikeT) < 26 + e.w / 2 && Math.abs(c.y - s.y) < 30 + e.h / 2) strike(e, true); });
      }
    } else if (m.k === 'slam') {
      if (!m.cry && m.t >= M.tell) {
        m.cry = true; m.x = b.x + b.face * 122; m.y = groundNear(m.x, b.y);
        if (near) { shake = Math.max(shake, 16); sfx('quake'); }
        for (i = 0; i < 5; i++) dust(m.x + (i - 2) * 18, m.y, i % 2 ? '#d8c8b0' : '#8a7a5a', 10);
        b.fx.push({ k: 'burst', x: m.x, y: m.y, t: 0, len: 0.4, r: 60 });
      }
      if (m.cry) {
        m.r = (m.t - M.tell) * WAVE_SPEED;
        if (Math.random() < 0.8) [-1, 1].forEach(function (s) { var wx = m.x + s * m.r; dust(wx, groundNear(wx, m.y) - 2, '#b8a888', 2); });
        foeList().forEach(function (e) { var c = foeMid(e), ex = Math.abs(c.x - m.x); if (ex < m.r + 30 && ex < 25 * TS && Math.abs(e.y + e.h - groundNear(c.x, m.y)) < 4 * TS) strike(e); });
      }
    } else if (m.k === 'claw') {
      if (!m.cry && m.t >= M.tell) {
        m.cry = true;
        if (near) { shake = Math.max(shake, 10); sfx('claw'); }
        b.fx.push({ k: 'claw', x: b.x + b.face * 30, y: b.y - 110, t: 0, len: 0.34, r: 170, face: b.face });
        foeList().forEach(function (e) { var c = foeMid(e), ex = (c.x - b.x) * b.face; if (ex > -20 && ex < 15 * TS && c.y > b.y - 16 * TS && c.y < b.y + 3 * TS) { dust(c.x, c.y, '#ff6a5a', 8); strike(e); } });
      }
    } else {
      var mo = mouthOf(b), T = M.tell;
      if (m.t < T) {                                       // gathering: sparks pulled into a growing dark sphere, and a line to where it will go
        if (m.e && foeList().indexOf(m.e) >= 0 && m.t < T - 0.25) { var c2 = foeMid(m.e); m.x = c2.x; m.y = c2.y; }
        if (particles.length < 280) for (i = 0; i < 2; i++) { var pa = Math.random() * Math.PI * 2, pr = 50 + Math.random() * 40; particles.push({ x: mo.x + Math.cos(pa) * pr, y: mo.y + Math.sin(pa) * pr, vx: -Math.cos(pa) * pr * 2.6, vy: -Math.sin(pa) * pr * 2.6, g: 0, life: 0.36, color: Math.random() < 0.5 ? '#ff5a4a' : '#6aa8ff', s: 2 }); }
        if (near) shake = Math.max(shake, m.t * 2.4);
      } else if (!m.cry) {
        m.cry = true; m.fx = mo.x; m.fy = mo.y; m.ft = clamp(Math.hypot(m.x - mo.x, m.y - mo.y) / 1000, 0.1, 0.45);
        if (near) { shake = Math.max(shake, 8); sfx('bombfire'); }
      } else if (!m.done && m.t >= T + m.ft) {
        m.done = true;
        if (near) { shake = Math.max(shake, 24); sfx('bombhit'); }
        b.fx.push({ k: 'blast', x: m.x, y: m.y, t: 0, len: 0.75, r: BOMB_R * TS });
        for (i = 0; i < 5; i++) flashes.push({ x: m.x + (i - 2) * 40, y: m.y - 10, t: 0.35, color: i % 2 ? '#ffffff' : '#c86aff' });
        for (i = 0; i < 6; i++) dust(m.x + (Math.random() - 0.5) * 100, m.y + (Math.random() - 0.5) * 70, ['#ffffff', '#c86aff', '#ff5a4a'][i % 3], 10);
        foeList().forEach(function (e) { var c = foeMid(e); if (Math.hypot(c.x - m.x, c.y - m.y) < BOMB_R * TS + Math.min(e.w, e.h) / 2) strike(e); });
      }
    }
    if (m.t >= M.len) b.move = null;
  }
  function startBeastMove(b, m, L, near) {
    var i, q;
    if (m.k === 'tails') {
      for (i = 0; i < 3; i++) {                            // three enemies, or one of them three times, or just the ground ahead
        var e = L.length ? L[i % Math.min(3, L.length)] : null, x = e ? foeMid(e).x : b.x + b.face * (150 + i * 46), y = e ? foeMid(e).y : groundNear(b.x + b.face * (150 + i * 46), b.y) - 4;
        q = b.tails[[8, 6, 9][i]]; q.pull = BEAST_MOVES.tails.tell + i * 0.17 + 0.05; q.tx = x; q.ty = y;
        m.spots.push({ e: e, x: x, y: y, q: q });
      }
      if (near) sfx('warn');
    } else if (m.k === 'bomb') {
      m.e = L[0] || null;
      m.x = m.e ? foeMid(m.e).x : b.x + b.face * 20 * TS; m.y = m.e ? foeMid(m.e).y : groundNear(m.x, b.y) - 8;
      if (near) sfx('bombcharge');
    } else if (near) sfx(m.k === 'slam' ? 'growl' : 'warn');
  }
  function tubeTo(T, r) { return T[clamp(Math.round(r), 1, 15)]; }
  // A tail is hundreds of small stamps, so the resting ones are kept as pictures and only two of them are redrawn per
  // frame. They sway slowly enough that nobody can tell. Tails that strike or grow are drawn fresh.
  function drawTails(b, ox, oy, grow) {
    var C = b.pics || (b.pics = []), i, q, P, turn = b.turn = ((b.turn | 0) + 2) % 10;
    for (i = 0; i < 10; i++) {
      q = b.tails[i];
      if (grow < 1 || q.lash > 0 || q.pull > 0) { drawTail(g, b, i, ox, oy, grow); if (C[i]) C[i].face = 0; continue; }
      P = C[i] || (C[i] = { c: makeCanvas(600, 420), face: 0 });
      if (P.face !== b.face || i === turn || i === turn + 1) {
        var t = P.c.getContext('2d');
        t.clearRect(0, 0, 600, 420); t.imageSmoothingEnabled = false;
        drawTail(t, b, i, b.x - 300, b.y - 440, 1);
        P.face = b.face;
      }
      g.drawImage(P.c, Math.round(b.x - ox) - 300, Math.round(b.y - oy) - 440);
    }
  }
  function drawTail(g, b, i, ox, oy, grow) {                // one smooth arm of a tail, ending in an open hand
    var q = b.tails[i], f = b.face, u = i / 9, a = Math.PI + 0.42 + u * (Math.PI - 0.55), sway = Math.sin(b.age * 1.6 + i * 1.3), L = (150 + (i * 37) % 60 - Math.abs(u - 0.5) * 20) * grow, k;
    a += sway * 0.07;
    var rx = b.x - f * (26 - u * 14), ry = b.y - 116 - Math.sin(u * Math.PI) * 14, ca = Math.cos(a) * f, sa = Math.sin(a);
    var tx = rx + ca * L, ty = ry + sa * L * 0.98, bend = (i % 2 ? 1 : -1) * (46 + sway * 8) * grow;
    var c1x = rx + ca * L * 0.35 - sa * bend * f, c1y = ry + sa * L * 0.35 + ca * bend * f, c2x = rx + ca * L * 0.85 - sa * bend * 0.9 * f, c2y = ry + sa * L * 0.85 + ca * bend * 0.9 * f;
    if (q.pull > 0) { k = clamp(1 - q.pull / 0.45, 0, 1) * 0.8; tx = lerp(tx, rx + f * 30, k * 0.5); ty = lerp(ty, ry - 170, k); c2x = lerp(c2x, rx - f * 40, k); c2y = lerp(c2y, ry - 190, k); }      // drawn back, ready to strike
    if (q.lash > 0) { k = Math.sin(clamp(q.lash / 0.36, 0, 1) * Math.PI * 0.5 + (q.lash > 0.3 ? 0.4 : 0)); k = clamp(k, 0, 1); tx = lerp(tx, q.tx, k); ty = lerp(ty, q.ty, k); c1x = lerp(c1x, rx + f * 10, k); c1y = lerp(c1y, ry - 130, k); c2x = lerp(c2x, (rx + q.tx) / 2 + f * 40, k); c2y = lerp(c2y, Math.min(ry, q.ty) - 120, k); }
    var len = Math.hypot(tx - rx, ty - ry) + 60, n = Math.max(6, Math.ceil(len / 5.5)), X = [], Y = [], R = [], j, t, s, w, p, im;
    for (j = 0; j <= n; j++) { t = j / n; s = 1 - t; X.push(s * s * s * rx + 3 * s * s * t * c1x + 3 * s * t * t * c2x + t * t * t * tx - ox); Y.push(s * s * s * ry + 3 * s * s * t * c1y + 3 * s * t * t * c2y + t * t * t * ty - oy); R.push(lerp(13, 7.5, t)); }
    for (p = 0; p < 4; p++) {                              // outline, shade, colour, light: each the whole length, so no seams show
      for (j = 0; j <= n; j++) {
        w = p === 0 ? R[j] + 1 : p === 1 ? R[j] : p === 2 ? R[j] - 2 : 2;
        im = tubeTo(ART.tube[p], w);
        g.drawImage(im, Math.round(X[j] - (p === 2 ? 1.5 : p === 3 ? R[j] * 0.4 : 0)) - (im.width >> 1), Math.round(Y[j] - (p === 2 ? 1.5 : p === 3 ? R[j] * 0.5 : 0)) - (im.width >> 1));
        if (p === 3 && j < n) g.drawImage(im, Math.round((X[j] + X[j + 1]) / 2 - R[j] * 0.4) - (im.width >> 1), Math.round((Y[j] + Y[j + 1]) / 2 - R[j] * 0.5) - (im.width >> 1));
      }
    }
    g.save(); g.translate(Math.round(X[n]), Math.round(Y[n])); g.rotate(Math.atan2(Y[n] - Y[n - 2], X[n] - X[n - 2])); if (i % 2) g.scale(1, -1);
    g.drawImage(ART.hand, -14, -20); g.restore();
  }
  function beastFrame(b) {
    var m = b.move;
    if (!m) return b.age < 2 ? 1 : 0;
    var tell = BEAST_MOVES[m.k].tell;
    return m.k === 'slam' ? (m.t < tell ? 2 : 3) : m.k === 'claw' ? (m.t < tell ? 4 : m.t < tell + 0.4 ? 5 : 0) : m.k === 'bomb' ? 1 : m.t > tell ? 1 : 0;
  }
  function drawBeast(b, ox, oy) {
    var bx = Math.round(b.x - ox), y = Math.round(b.y - oy), fade = Math.min(1, b.t / 0.5), i, k;
    if (bx < -420 || bx > bufW + 420) return;
    k = clamp(b.age / 0.6, 0, 1); k = 1 - (1 - k) * (1 - k);                                                             // it climbs out of the ground, the same beast that then fights
    var grow = clamp((b.age - 0.4) / 0.6, 0.15, 1) * (b.t < 0.5 ? Math.max(0.1, fade) : 1);
    if (b.age > 0.4 && b.t >= 0.2) drawTails(b, ox, oy, grow);
    g.globalAlpha = clamp(fade, 0, 1);
    var f = beastFrame(b), bob = f === 0 || f === 1 ? Math.round(Math.sin(b.age * 2.2) * 1.4) : 0;
    g.save(); g.translate(bx, y); if (b.face < 0) g.scale(-1, 1);
    if (k < 1) { i = Math.max(1, Math.round(280 * k)); g.drawImage(ART.beast[f], 0, 0, 300, i, -130, -i, 300, i); } else g.drawImage(ART.beast[f], -130, -280 + (bob > 0 ? bob : 0)); g.restore();
    g.globalAlpha = 1;
  }
  function drawBeasts(ox, oy) {
    for (var id in remotes) if (remotes[id].beast) drawBeast(remotes[id].beast, ox, oy);
    if (beast) drawBeast(beast, ox, oy);
  }
  function drawBombBall(x, y, r, t) {
    x = Math.round(x); y = Math.round(y);
    var i;
    g.fillStyle = 'rgba(200,90,255,0.28)'; g.beginPath(); g.arc(x, y, r + 7 + Math.sin(t * 40) * 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a2ac8'; g.beginPath(); g.arc(x, y, r + 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#12081c'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f0d8ff'; g.fillRect(x - Math.round(r * 0.5), y - Math.round(r * 0.6), Math.max(1, Math.round(r * 0.35)), Math.max(1, Math.round(r * 0.18)));
    for (i = 0; i < 5; i++) { var a = t * 11 + i * 1.256; g.fillStyle = i % 2 ? '#ff5a4a' : '#6aa8ff'; g.fillRect(Math.round(x + Math.cos(a) * (r + 5)) - 1, Math.round(y + Math.sin(a) * (r + 5) * 0.7) - 1, 3, 3); }
  }
  function drawMark(x, y, r, k, col) {                      // a closing target mark
    r = Math.round(r * (1.6 - 0.6 * k)); x = Math.round(x); y = Math.round(y);
    g.fillStyle = col;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { g.fillRect(x + c[0] * r - (c[0] > 0 ? 6 : 0), y + c[1] * r, 7, 2); g.fillRect(x + c[0] * r, y + c[1] * r - (c[1] > 0 ? 6 : 0), 2, 7); });
  }
  function drawBeastFx(b, ox, oy) {                         // warnings and impacts, over the enemies
    var m = b.move, M = m && BEAST_MOVES[m.k], i, k, x, y;
    if (m && m.k === 'tails') m.spots.forEach(function (s) { if (!s.down) drawMark(s.x - ox, s.y - oy, 15, clamp(m.t / M.tell, 0, 1), '#ff5d4a'); });
    if (m && m.k === 'slam') {
      if (!m.cry) {                                        // the ground glows where the wave will run
        k = m.t / M.tell; g.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(m.t * 16)); g.fillStyle = '#ff5d4a';
        for (i = -Math.ceil(24 * k); i <= 24 * k; i++) { x = b.x + b.face * 122 + i * TS; g.fillRect(Math.round(x - ox) - 6, Math.round(groundNear(x, b.y) - oy) - 2, 12, 2); }
        g.globalAlpha = 1;
      } else if (m.r < 25 * TS) [-1, 1].forEach(function (s) {
        for (i = 0; i < 6; i++) {                          // broken ground rising in spikes
          x = m.x + s * (m.r - i * 15); if ((x - m.x) * s < 0) continue;
          y = Math.round(groundNear(x, m.y) - oy); k = Math.round((6 - i) * 8 * (1 - m.r / (34 * TS))); var lx = Math.round(x - ox), tip = lx + s * Math.round(k * 0.45);      // jagged slabs, thrown forward
          [['#2a2417', 11, 0], [i ? '#a08f6e' : '#ffd8a0', 8, 4], ['#7a6a48', 3, 9]].forEach(function (c) { g.fillStyle = c[0]; g.beginPath(); g.moveTo(lx - c[1], y); g.lineTo(tip, y - k + c[2]); g.lineTo(lx + (c[1] === 3 ? 7 : c[1]), y); g.closePath(); g.fill(); });
        }
      });
    }
    if (m && m.k === 'claw' && !m.cry) { g.globalAlpha = 0.18 + 0.2 * Math.abs(Math.sin(m.t * 18)); g.strokeStyle = '#ff5d4a'; g.lineWidth = 3; g.beginPath(); g.arc(b.x + b.face * 30 - ox, b.y - 110 - oy, 180, b.face > 0 ? -1.2 : Math.PI - 1, b.face > 0 ? 1 : Math.PI + 1.2); g.stroke(); g.globalAlpha = 1; }
    if (m && m.k === 'bomb') {
      var mo = mouthOf(b);
      if (m.t < M.tell) {
        k = m.t / M.tell;
        g.fillStyle = '#ff5d4a'; g.globalAlpha = 0.35 + 0.4 * k;
        for (i = 1; i < 26; i++) if ((i + Math.floor(m.t * 14)) % 3) g.fillRect(Math.round(lerp(mo.x, m.x, i / 26) - ox) - 1, Math.round(lerp(mo.y, m.y, i / 26) - oy) - 1, 3, 3);
        g.globalAlpha = 1;
        drawMark(m.x - ox, m.y - oy, 46, k, '#ff5d4a');
        drawBombBall(mo.x - ox, mo.y - oy, 3 + 19 * k * k, m.t);
      } else if (m.cry && !m.done) { k = (m.t - M.tell) / m.ft; for (i = 4; i >= 0; i--) { g.globalAlpha = i ? 0.28 : 1; var kk = Math.max(0, k - i * 0.07); drawBombBall(lerp(m.fx, m.x, kk) - ox, lerp(m.fy, m.y, kk) - oy, 18, m.t); } g.globalAlpha = 1; }
    }
    b.fx.forEach(function (e) {
      var t = e.t / e.len, r = e.r * (1 - (1 - t) * (1 - t)); x = Math.round(e.x - ox); y = Math.round(e.y - oy);
      if (e.k === 'ring' || e.k === 'burst') { g.globalAlpha = 1 - t; g.strokeStyle = '#ffe8c0'; g.lineWidth = 4 * (1 - t) + 1; g.beginPath(); g.ellipse(x, y, r, r * (e.k === 'burst' ? 0.35 : 0.6), 0, 0, Math.PI * 2); g.stroke(); }
      else if (e.k === 'claw') {                           // four claw marks torn through the air
        var a0 = e.face > 0 ? -1.2 : Math.PI + 1.2, a1 = e.face > 0 ? 1 : Math.PI - 1, q = Math.min(1, t * 1.8);
        g.globalAlpha = t < 0.5 ? 1 : 2 - t * 2;
        for (i = 0; i < 4; i++) [['#b8201c', 9], ['#ff8a6a', 5], ['#ffffff', 2]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.arc(x, y, e.r - 48 + i * 24, e.face > 0 ? lerp(a0, a1, Math.max(0, q - 0.75)) : lerp(a0, a1, q), e.face > 0 ? lerp(a0, a1, q) : lerp(a0, a1, Math.max(0, q - 0.75))); g.stroke(); });
      } else {                                             // the blast: a white core, a violet dome and a shock ring
        g.globalAlpha = (1 - t) * 0.5; g.fillStyle = '#8a2ac8'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1 - t; g.fillStyle = '#ff8ae0'; g.beginPath(); g.arc(x, y, r * 0.72 * (1 - t * 0.4), 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, r * 0.5 * (1 - t), 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ffe0ff'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, r * 1.35, r * 0.3, 0, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
    });
  }

  // ---- Mahoraga: an enormous swordsman who fights next to you. He is the one pet that can be hurt, which is what makes
  // his wheel matter. It only turns when his owner is below 20% health: for 10 seconds nothing can harm him, he hits
  // twice as hard, and moves and strikes twice as fast. Then it needs 60 seconds.
  var ADAPT_TIME = 10, ADAPT_CD = 60, SPIN_TIME = 1.05, MAHO_HP = 260, MAHO_DOWN = 10;
  var MAHO_DMG = { cut: [11, 14], cleave: [18, 22] };
  var maho = null;
  function freshMaho() { maho = { hp: MAHO_HP, cd: 4, spin: 0, on: 0, down: 0, calm: 9, notch: 0, ang: 0, msg: 0 }; }
  freshMaho();
  function mahoNeeded() { return player.dead <= 0 && player.hp > 0 && player.hp < player.maxHp * 0.2; }      // the wheel only answers when its owner is nearly dead
  function mahoSafe() { return maho.on > 0 || maho.spin > 0 || maho.down > 0; }
  function hurtMaho(a, dmg) {                              // returns false if it did nothing
    if (a.hurtT > 0 || maho.down > 0) return false;
    if (mahoSafe()) {
      if (maho.msg <= 0) { maho.msg = 0.9; sfx('parry'); popups.push({ text: 'ADAPTED', color: '#ffe27a', wx: a.x + a.w / 2, wy: a.y - 40, t: 0.7 }); }
      return false;
    }
    a.hurtT = 0.6; a.flash = 0.12; maho.calm = 0;
    dmg = Math.max(1, Math.round(dmg));
    maho.hp -= dmg;
    popups.push({ text: '-' + dmg, color: '#9cc0ff', wx: a.x + a.w / 2, wy: a.y - 40, t: 0.7 });
    if (maho.hp <= 0) { maho.hp = 0; maho.down = MAHO_DOWN; a.swing = 0; sfx('thump'); showToast('MAHORAGA KNEELS. BACK IN ' + MAHO_DOWN + 'S', 2); }
    return true;
  }
  function wheelNotch(a) {                                 // one clunk of the wheel
    maho.notch++;
    sfx('wheel');
    var x = a.x + a.w / 2, y = a.y + a.h - 120;
    for (var i = 0; i < 6; i++) particles.push({ x: x, y: y, vx: Math.cos(i * 1.05 + maho.notch) * 90, vy: Math.sin(i * 1.05 + maho.notch) * 90, g: 0, life: 0.3, color: '#ffe27a', s: 2 });
  }
  function tickMaho(a, dt, foe) {                          // the wheel's cycle
    var M = maho;
    M.calm += dt; if (M.msg > 0) M.msg -= dt;
    if (M.down > 0) { M.down -= dt; M.hp = MAHO_HP * (1 - Math.max(0, M.down) / MAHO_DOWN); if (M.down <= 0) { M.hp = MAHO_HP; sfx('chime'); } }
    else if (M.calm > 4 && M.hp < MAHO_HP) M.hp = Math.min(MAHO_HP, M.hp + 25 * dt);
    if (M.spin > 0) {
      var n0 = Math.floor((SPIN_TIME - M.spin) / 0.2);
      M.spin -= dt;
      if (Math.floor((SPIN_TIME - M.spin) / 0.2) > n0 && M.spin > 0.04) wheelNotch(a);
      if (M.spin <= 0) {
        M.spin = 0; M.on = ADAPT_TIME;
        sfx('adapt'); shake = Math.max(shake, 5); showToast('MAHORAGA HAS ADAPTED', 1.8); award('adapt');
        flashes.push({ x: a.x + a.w / 2, y: a.y - 30, t: 0.35, color: '#ffe27a' });
      }
    } else if (M.on > 0) {
      M.on -= dt; M.ang += dt * 5;
      if (Math.random() < dt * 24) particles.push({ x: a.x + a.w / 2 + (Math.random() - 0.5) * 40, y: a.y + a.h - Math.random() * 70, vx: 0, vy: -40, g: 0, life: 0.5, color: '#ffe27a', s: 1 });
      if (M.on <= 0) { M.on = 0; M.cd = ADAPT_CD; sfx('wheel'); }
    } else if (M.cd > 0) M.cd -= dt;
    else if (mahoNeeded() && M.down <= 0 && a.onGround) { M.spin = SPIN_TIME; a.swing = 0; wheelNotch(a); }
  }
  function updateMaho(a, dt, ax, ay, bx, by) {
    var p = player, foe = nearestFoe(ax, ay, 16 * TS, bx, by, 20 * TS), M = maho, i;
    tickMaho(a, dt, foe);
    if (a.hurtT > 0) a.hurtT -= dt; if (a.flash > 0) a.flash -= dt;
    var rate = M.on > 0 ? 2 : 1, still = M.spin > 0 || M.down > 0;
    var gx = foe ? foe.x + foe.w / 2 : bx - p.face * 44, gy = foe ? foe.y + foe.h / 2 : by, dx = gx - ax, dy = gy - ay;
    var stop = foe ? foe.w / 2 + 24 : 18, dir = still || Math.abs(dx) < stop ? 0 : dx < 0 ? -1 : 1, sp = (foe ? 170 : clamp(Math.abs(dx) * 2.6, 60, 260)) * rate;
    if (dx && (foe || dir) && a.swing <= 0 && !still) a.face = dx < 0 ? -1 : 1;
    a.vx = approach(a.vx, dir * sp, (a.onGround ? 1300 : 800) * rate * dt);
    if (!still && a.onGround && a.timer <= 0 && (foe ? dy < -3 * TS && Math.abs(dx) < 6 * TS : dy < -3 * TS)) { a.vy = -clamp(Math.sqrt(2 * GRAVITY * (-dy - 10)), 300, 760); a.onGround = false; a.timer = 0.9 / rate; }
    if (dy > 2 * TS && a.onPlatform) a.dropTimer = 0.2;
    a.dropTimer -= dt;
    var want = a.vx;
    moveEntity(a, dt, true);
    a.drawOff = Math.max(0, a.drawOff - 220 * dt);
    if (dir && Math.abs(want) > 20 && a.vx === 0 && a.onGround) { a.vy = -480; a.onGround = false; }
    a.anim += Math.abs(a.vx) * dt;
    if (still) return;
    // the Sword of Extermination: two cuts, then a cleave through everything in front
    if (a.swing > 0) {
      a.swing -= dt * rate;
      if (!a.hit && a.swing <= 0.2) {
        a.hit = true;
        var big = a.combo === 2, n = 0;
        sfx(big ? 'cleave' : 'slash'); if (big) shake = Math.max(shake, 4);
        foeList().forEach(function (e) {
          var c = foeMid(e), ex = (c.x - ax) * a.face;
          if (ex < -e.w / 2 - 6 || ex > (big ? 78 : 66) + e.w / 2 || Math.abs(c.y - ay + 8) > 46 + e.h / 2 || (!big && n)) return;
          n++;
          dust(c.x, c.y, big ? '#ffffff' : '#b8d8ff', big ? 8 : 4);
          petHit(e, 'mahoraga', a.face, (big ? 'cleave' : 'cut') + (rate > 1 ? '2' : ''));
        });
      }
      if (a.swing <= 0) { a.swing = 0; a.cd = (a.combo === 2 ? 0.4 : 0.06) / rate; a.combo = (a.combo + 1) % 3; }
    } else if (foe && a.cd <= 0 && Math.abs(dx) < foe.w / 2 + 44 && Math.abs(dy) < foe.h / 2 + 44) { a.swing = 0.38; a.hit = false; }
    else if (!foe && a.cd < -1.5) a.combo = 0;
    for (i = 0; i < enemies.length; i++) if (enemies[i].dmg && !(enemies[i].guardT > 0) && overlaps(a, enemies[i].x, enemies[i].y, enemies[i].w, enemies[i].h)) { hurtMaho(a, enemies[i].dmg); break; }
    [boss, eye].forEach(function (e) { if (e && overlaps(a, e.x, e.y, e.w, e.h)) hurtMaho(a, e.dmg || 20); });
  }
  // st: 0 nothing, 1 the wheel is turning, 2 adapted, 3 kneeling. The same for your own and for other players'.
  function mahoState() { return maho.down > 0 ? 3 : maho.spin > 0 ? 1 : maho.on > 0 ? 2 : 0; }
  function drawMaho(a, ox, oy, st, ang, hp) {
    var x = Math.round(a.x + a.w / 2 - ox), y = Math.round(a.y + a.h - oy + (a.drawOff || 0)), M = ART.mahoraga, pose = 'idle', i;
    if (st === 3) pose = 'down';
    else if (a.swing > 0) pose = a.swing > 0.24 ? (a.combo === 1 ? 'slash' : 'wind') : a.combo === 1 ? 'mid' : a.combo === 2 ? (a.swing > 0.16 ? 'mid' : 'thrust') : a.swing > 0.17 ? 'mid' : 'slash';
    else if (Math.abs(a.vx) > 12) pose = 'walk' + Math.floor(a.anim / 15) % 4;
    else if (Math.floor(gameTime * 1.5) % 2) pose = 'breath';
    function body(im, dx) { g.save(); g.translate(x + dx, y); if (a.face < 0) g.scale(-1, 1); g.drawImage(im, -70, -138); g.restore(); }
    if (st === 2 && Math.abs(a.vx) > 60) { g.globalAlpha = 0.22; for (i = 3; i > 0; i--) body(M[pose], -a.vx * 0.022 * i); g.globalAlpha = 1; }
    if (a.flash > 0) g.filter = 'brightness(0.6) saturate(2)';
    body(M[pose], 0);
    g.filter = 'none';
    if (a.swing > 0 && a.swing <= 0.24) {                  // the trail of the blade
      var k = 1 - a.swing / 0.24, f = a.face, R = a.combo === 2 ? 74 : 66, a0 = a.combo === 1 ? 0.8 : -1.5, a1 = a.combo === 1 ? -1.2 : 0.9, q0 = lerp(a0, a1, Math.max(0, k * 1.5 - 0.7)), q1 = lerp(a0, a1, Math.min(1, k * 1.8));
      g.globalAlpha = 1 - k * 0.6;
      [[st === 2 ? '#e0a830' : '#6a94d8', a.combo === 2 ? 11 : 8], [st === 2 ? '#fff0a8' : '#d4e8ff', 5], ['#ffffff', 2]].forEach(function (c) {
        g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath();
        for (var n = 0; n <= 8; n++) { var an = lerp(q0, q1, n / 8); g[n ? 'lineTo' : 'moveTo'](x + f * (8 + Math.cos(an) * R), y - 62 + Math.sin(an) * R); } g.stroke();
      });
      g.globalAlpha = 1;
    }
    // the wheel behind his head
    var wx = x - a.face * 6, wy = y - 121 + (st === 3 ? 12 : 0) + Math.round(Math.sin(gameTime * 1.5 * Math.PI) * 0.8);
    if (st === 1 || st === 2) { g.globalAlpha = 0.3 + 0.12 * Math.sin(gameTime * 9); g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(wx, wy, 21, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
    g.save(); g.translate(wx, wy); g.rotate(ang); g.drawImage(ART.wheel[st === 1 || st === 2 ? 1 : 0], -16.5, -16.5); g.restore();
    if (hp < 0.99) { g.fillStyle = '#000000'; g.fillRect(x - 16, y - 146, 32, 4); g.fillStyle = st === 3 ? '#8a8a99' : '#4a9aff'; g.fillRect(x - 15, y - 145, Math.round(30 * hp), 2); }
  }
  function wheelAngle() {                                  // each notch is an eighth of a turn that overshoots a little and settles
    var M = maho, t = M.spin > 0 ? ((SPIN_TIME - M.spin) % 0.2) / 0.2 : 1, e = t < 0.6 ? t / 0.6 * 1.15 : 1.15 - (t - 0.6) / 0.4 * 0.15;
    return (M.notch - 1 + e) * Math.PI / 4 + M.ang;
  }
  function drawPetSprite(a, ox, oy) {
    var x = a.x + a.w / 2 - ox, y = a.y + a.h - oy + (a.drawOff || 0);
    if (a.k === 'ragnar') { drawRagnar(a, x, y); return; }
    if (a.k === 'mahoraga') { if (a === myPet) drawMaho(a, ox, oy, mahoState(), wheelAngle(), maho.hp / MAHO_HP); else drawMaho(a, ox, oy, a.st, a.ang, a.hpf); return; }
    if (a.k === 'tails') { drawTailsPet(a, ox, oy); return; }
    drawSprite(REAPER_TEX, x - 11, y + 3, a.face < 0);
    g.save();
    g.translate(Math.round(x + a.face * 5), Math.round(y - 12));
    if (a.face < 0) g.scale(-1, 1);
    g.rotate(a.swing > 0 ? lerp(1.9, -0.9, clamp(a.swing / 0.42, 0, 1)) : 0.1);
    g.drawImage(SCYTHE_TEX, -6, -19);
    g.restore();
  }
  function drawBond(x, y, h, l) {                          // level 2: sparks, 4: aura, 5: golden aura and stars
    var i, t, gold = l >= 5;
    x = Math.round(x); y = Math.round(y);
    if (l >= 4) {
      g.fillStyle = gold ? '#ffd84a' : '#9ad8ff';
      for (i = 0; i < 4; i++) { g.globalAlpha = 0.07 + 0.02 * Math.sin(gameTime * 3 + i); var rw = Math.round(h * (0.62 - i * 0.11)), rh = Math.round(h * (0.72 - i * 0.12)); g.beginPath(); g.ellipse(x, y - h / 2, rw, rh, 0, 0, Math.PI * 2); g.fill(); }
    }
    if (l >= 3) { g.globalAlpha = 0.4; g.fillStyle = gold ? '#ffd84a' : '#9ad8ff'; g.fillRect(x - Math.round(h * 0.4), y - 1, Math.round(h * 0.8), 1); }
    if (l >= 2) for (i = 0; i < l + 1; i++) {
      t = (gameTime * 0.7 + i / (l + 1)) % 1;
      g.globalAlpha = (1 - t) * 0.8; g.fillStyle = gold ? '#fff3a0' : i % 2 ? '#d8b8ff' : '#9ad8ff';
      g.fillRect(x + Math.round(Math.sin(i * 2.4 + gameTime) * h * 0.45), y - Math.round(t * h), 1, t < 0.5 ? 2 : 1);
    }
    if (gold) for (i = 0; i < 3; i++) {
      t = gameTime * 1.6 + i * 2.094;
      var sx = x + Math.round(Math.cos(t) * h * 0.6), sy = y - Math.round(h * 0.6 - Math.sin(t) * h * 0.14);
      g.globalAlpha = Math.sin(t) > 0 ? 1 : 0.45; g.fillStyle = '#ffd84a'; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3);
    }
    g.globalAlpha = 1;
  }
  function drawPets(ox, oy) {
    for (var rid in remotes) { var rp = remotes[rid].pet; if (rp && !remotes[rid].dead && rp.lvl > 1) drawBond(rp.x + rp.w / 2 - ox, rp.y + rp.h - oy, rp.h, rp.lvl); }
    if (myPet && player.dead <= 0 && petLevel(myPet.k) > 1) drawBond(myPet.x + myPet.w / 2 - ox, myPet.y + myPet.h - oy, myPet.h, petLevel(myPet.k));
    for (var id in remotes) if (remotes[id].pet && !remotes[id].dead) drawPetSprite(remotes[id].pet, ox, oy);
    if (myPet && player.dead <= 0) drawPetSprite(myPet, ox, oy);
    for (id in remotes) if (remotes[id].beast) drawBeastFx(remotes[id].beast, ox, oy);
    if (beast) drawBeastFx(beast, ox, oy);
  }
  function packPet() { return myPet && player.dead <= 0 ? [myPet.k, Math.round(myPet.x), Math.round(myPet.y), myPet.face, myPet.swing > 0 ? 1 + (myPet.combo | 0) : 0].concat(myPet.k === 'mahoraga' ? [mahoState(), Math.round(maho.hp / MAHO_HP * 100)] : [0, 0]).concat(petLevel(myPet.k)) : 0; }
  function packBeast() { return beast ? [Math.round(beast.x), Math.round(beast.y), beast.face, Math.round(beast.t * 10) / 10] : 0; }
  function unpackPets(r, st) {
    var q = Array.isArray(st.pt) && PET_BOX.hasOwnProperty(st.pt[0]) ? st.pt : null, b = Array.isArray(st.bj) && st.bj[3] > 0 ? st.bj : null;
    if (!q) r.pet = null;
    else {
      if (!r.pet || r.pet.k !== q[0]) r.pet = { k: q[0], x: +q[1] || 0, y: +q[2] || 0, w: PET_BOX[q[0]][0], h: PET_BOX[q[0]][1], anim: 0, vx: 0, swing: 0, combo: 0, st: 0, ang: 0, hpf: 1 };
      r.pet.tx = +q[1] || 0; r.pet.ty = +q[2] || 0; r.pet.face = q[3] < 0 ? -1 : 1; r.pet.lvl = clamp(q[7] | 0, 1, 5);
      if (q[4] && !(r.pet.swing > 0)) { r.pet.swing = r.pet.k === 'ragnar' ? RAGNAR_MOVES[RAGNAR_ORDER[clamp((q[4] | 0) - 1, 0, 3)]].len : r.pet.k === 'mahoraga' ? 0.38 : 0.42; r.pet.combo = clamp((q[4] | 0) - 1, 0, r.pet.k === 'ragnar' ? 3 : 2); }
      if (r.pet.k === 'mahoraga') { r.pet.st = clamp(q[5] | 0, 0, 3); r.pet.hpf = clamp((+q[6] || 0) / 100, 0, 1); }
    }
    if (b && !r.beast) r.beast = newBeast(+b[0] || 0, +b[1] || 0, b[2] < 0 ? -1 : 1, clamp(+b[3], 0, TAILS_TIME), Math.abs(+b[0] - player.x) > 50 * TS);
    else if (!b && r.beast) r.beast.t = Math.min(r.beast.t, 0.5);
  }
  function refreshTailsBtn(now) {
    var M = pets.on === 'mahoraga', el = $('hud-tails'), on = running && !paused && !!petOn() && (pets.on === 'tails' || M) && !scene && !trialOver, s, c;
    if (el.hidden === on) el.hidden = !on;
    if (!on) return;
    if (M) { s = maho.down > 0 ? 'Back in ' + Math.ceil(maho.down) + 's' : maho.spin > 0 ? 'Adapting...' : maho.on > 0 ? 'Adapted ' + Math.ceil(maho.on) + 's' : maho.cd > 0 ? 'Ready in ' + Math.ceil(maho.cd) + 's' : 'Below 20% HP'; c = maho.on > 0 || maho.spin > 0 ? 'live' : maho.cd > 0 || maho.down > 0 ? 'wait' : ''; }
    else { s = beast ? Math.ceil(beast.t) + 's left' : tailsCd > 0 ? 'Ready in ' + Math.ceil(tailsCd) + 's' : 'Press ' + keyText('jutsu'); c = beast ? 'live' : tailsCd > 0 ? 'wait' : ''; }
    if (!now && el.getAttribute('data-s') === s) return;
    if (!M) ART.beast;                                     // drawn now rather than in the middle of a fight
    el.setAttribute('data-s', s);
    el.title = M ? 'Mahoraga\'s wheel turns when you are below 20% health' : '10 Tails Summoning Jutsu (' + keyText('jutsu') + ')';
    el.innerHTML = petIcon(pets.on) + '<span>' + (M ? 'Dharma Wheel' : '10 Tails Jutsu') + '<b>' + s + '</b></span>';
    el.className = c;
  }
  $('hud-tails').addEventListener('click', function () { if (running && !paused && pets.on === 'tails') summonTails(); this.blur(); });

  // ---- art
  var ART = null, REAPER_TEX = null, SCYTHE_TEX = null, FOE_TEX = {}, PET_ICONS = {}, PET_TEX = {};      // ART: see creatures.js
  function buildPetArt() {
    function R(q, c, x, y, w, h) { q.fillStyle = c; q.fillRect(x, y, w, h); }
    ART = window.SandboxCreatures();
    REAPER_TEX = paint(22, 34, 6, function (px, r, q) {
      for (var y = 0; y < 33; y++) {
        var w = y < 10 ? 5 + Math.min(4, y) : 9 + Math.floor((y - 10) * 0.32), x0 = 11 - w / 2 - (y > 22 ? 1 : 0);
        for (var x = 0; x < w; x++) { if (y > 27 && (x * 7 + y * 3) % 5 < (y - 27)) continue; px(Math.round(x0 + x), y, x < 2 ? '#14121c' : x > w - 3 ? '#4a4268' : '#2c273c'); }
      }
      R(q, '#08070c', 9, 4, 7, 8); R(q, '#f0ead8', 10, 5, 6, 5); R(q, '#f0ead8', 11, 10, 4, 1);
      R(q, '#14121c', 11, 6, 1, 2); R(q, '#14121c', 14, 6, 1, 2); R(q, '#b04aff', 11, 7, 1, 1); R(q, '#b04aff', 14, 7, 1, 1); R(q, '#14121c', 12, 10, 1, 1); R(q, '#14121c', 14, 10, 1, 1);
      R(q, '#4a4268', 6, 15, 10, 1); R(q, '#f0ead8', 14, 17, 3, 2); R(q, '#2c273c', 10, 15, 5, 4);
    });
    SCYTHE_TEX = paint(22, 34, 6, function (px, r, q) {
      R(q, '#6b4a30', 6, 2, 2, 31); R(q, '#4a3220', 7, 2, 1, 31);
      for (var i = 0; i < 14; i++) { var yy = Math.round(i * i * 0.055), th = Math.max(1, 4 - (i >> 2)); R(q, '#e8eef8', 7 + i, 1 + yy, 1, th); R(q, '#8a94a8', 7 + i, 1 + yy + th, 1, 1); }
    });
    function fighter(w, h, fn) { return paint(w, h, 8, function (px, r, q) { fn(function (c, x, y, ww, hh) { R(q, c, x, y, ww, hh); }); }); }
    FOE_TEX.thragg = ART.thragg[0]; FOE_TEX.sukuna = ART.sukuna[0];
    FOE_TEX.juubidara = fighter(32, 48, function (B) {
      B('#dfe3ee', 5, 4, 8, 34); B('#b8bed0', 5, 6, 2, 32); B('#f6f8ff', 9, 6, 2, 30); B('#dfe3ee', 3, 14, 4, 16); B('#dfe3ee', 4, 36, 4, 5); B('#b8bed0', 9, 37, 3, 5);      // long hair
      B('#f4f4fa', 10, 26, 13, 18); B('#cfd2e0', 10, 26, 2, 18); B('#cfd2e0', 16, 30, 1, 14); B('#22222e', 11, 43, 5, 3); B('#22222e', 18, 43, 5, 3);
      B('#f4f4fa', 10, 13, 13, 13); B('#cfd2e0', 10, 13, 2, 13);
      [[13, 15], [17, 15], [13, 19], [17, 19], [15, 23]].forEach(function (m) { B('#14141c', m[0], m[1], 2, 2); B('#14141c', m[0] + 1, m[1] + 2, 1, 1); });
      B('#14141c', 10, 26, 13, 1); B('#f4f4fa', 7, 14, 4, 11); B('#d6cbd2', 7, 25, 4, 4); B('#f4f4fa', 22, 14, 4, 10); B('#e6dbe2', 23, 23, 4, 4);
      B('#14141c', 25, 4, 2, 42); B('#3a3a4a', 25, 4, 1, 42); B('#14141c', 23, 4, 6, 2); B('#ffd84a', 25, 2, 2, 2);               // staff
      B('#e6dbe2', 12, 4, 9, 9); B('#c4b6c0', 12, 4, 2, 9); B('#dfe3ee', 10, 1, 11, 4); B('#dfe3ee', 8, 3, 4, 8); B('#f6f8ff', 12, 1, 5, 1); B('#dfe3ee', 18, 4, 3, 2);
      B('#e8e0d0', 9, 0, 2, 4); B('#e8e0d0', 20, 0, 2, 4); B('#d8323c', 15, 4, 2, 1); B('#b04aff', 17, 7, 3, 2); B('#1a1a24', 18, 7, 1, 1); B('#b04aff', 14, 7, 2, 2); B('#8a6a78', 16, 11, 3, 1);
    });
    FOE_TEX.juubito = fighter(30, 46, function (B) {
      B('#f4f4fa', 9, 25, 13, 16); B('#cfd2e0', 9, 25, 2, 16); B('#cfd2e0', 15, 29, 1, 12); B('#22222e', 9, 40, 5, 4); B('#22222e', 17, 40, 5, 4); B('#14141c', 9, 44, 6, 1); B('#14141c', 17, 44, 6, 1);
      B('#dcd4de', 9, 12, 13, 13); B('#5a5668', 9, 12, 5, 13); B('#3e3a4c', 9, 12, 2, 13); for (var k = 0; k < 4; k++) B('#7a7488', 11, 13 + k * 3, 2, 1);      // scaled side
      B('#14141c', 9, 24, 13, 2); B('#b04aff', 15, 15, 3, 3); B('#3a1a5a', 16, 16, 1, 1);
      B('#5a5668', 5, 13, 5, 11); B('#3e3a4c', 5, 24, 4, 4); B('#dcd4de', 21, 13, 5, 10); B('#dcd4de', 22, 22, 4, 4);
      B('#e8e0d0', 8, 10, 2, 4); B('#e8e0d0', 21, 10, 2, 4); B('#e8e0d0', 7, 8, 2, 3); B('#e8e0d0', 22, 8, 2, 3);
      B('#dcd4de', 11, 3, 9, 9); B('#5a5668', 11, 3, 4, 9); B('#eef0f8', 10, 1, 10, 3); [10, 12, 15, 18].forEach(function (x, i) { B('#eef0f8', x, i % 2, 2, 3); }); B('#eef0f8', 9, 2, 3, 4); B('#b8bed0', 10, 4, 2, 1);
      B('#d8323c', 16, 6, 3, 2); B('#1a1a24', 17, 6, 1, 1); B('#b04aff', 13, 6, 2, 2); B('#8a7a8a', 15, 10, 3, 1);
    });
  }
  function petTexture(k) {
    if (k === 'reaper') return REAPER_TEX;
    if (k === 'form') {
      var fr = hookFrames('drawPlayerTransformed')[0], fc = makeCanvas(60, 60), fq = fc.getContext('2d'), n, qx, qy;
      if (fr) return fr;
      for (n = 0; n < 4; n++) { fq.globalAlpha = 0.16; fq.fillStyle = n % 2 ? '#f4f4fa' : '#b04aff'; fq.beginPath(); fq.ellipse(30, 30, 24 - n * 4, 29 - n * 4, 0, 0, Math.PI * 2); fq.fill(); }
      fq.globalAlpha = 1;
      for (n = 0; n < 6; n++) { qx = Math.round(30 + Math.cos(n * Math.PI / 3 + 0.5) * 22); qy = Math.round(30 + Math.sin(n * Math.PI / 3 + 0.5) * 21); fq.fillStyle = '#b04aff'; fq.fillRect(qx - 4, qy - 4, 8, 8); fq.fillStyle = '#0c0a14'; fq.fillRect(qx - 3, qy - 3, 6, 6); fq.fillStyle = '#a89ad0'; fq.fillRect(qx - 2, qy - 2, 2, 1); }
      fq.filter = 'saturate(0.35) brightness(1.35)'; fq.drawImage(BODY[bodyKey('none', look)].idle, 20, 13);
      return fc;
    }
    if (k === 'ragnar') return ART.ragnar[4];
    if (k === 'tails') return PET_TEX.tails || (PET_TEX.tails = ART.crop(ART.beast[0], 132, 4, 92, 124));                  // the head is what you recognise at icon size
    if (k === 'mahoraga') {
      if (!PET_TEX.mahoraga) { var c = makeCanvas(112, 136), q = c.getContext('2d'); q.drawImage(ART.wheel[0], 42, 0); q.drawImage(ART.mahoraga.idle, -10, -3); PET_TEX.mahoraga = c; }
      return PET_TEX.mahoraga;
    }
    if (duoFrames(k).length) return PET_TEX[k] || (PET_TEX[k] = ART.crop(duoFrames(k)[0], 17, 11, 54, 75));
    return FOE_TEX[k];
  }
  function petIcon(k) {
    if (!PET_ICONS[k]) {
      var src = petTexture(k), N = Math.max(48, src.width, src.height), c = makeCanvas(N, N), q = c.getContext('2d'), s = Math.max(1, Math.floor(N / Math.max(src.width, src.height)));
      q.imageSmoothingEnabled = false;
      q.drawImage(src, Math.round((N - src.width * s) / 2), Math.round((N - src.height * s) / 2), src.width * s, src.height * s);
      PET_ICONS[k] = c.toDataURL();
    }
    return '<img class="pix" alt="" src="' + PET_ICONS[k] + '">';
  }

  // ===================================================================
  // Speech and cutscenes. Lines are typed out letter by letter with a short blip per sound, paced by the punctuation.
  // ===================================================================
  var VOICES = {
    sukuna:    { name: 'SUKUNA', color: '#ff9ab0', wave: 'sawtooth', pitch: 74, gain: 0.07 },
    thragg:    { name: 'THRAGG', color: '#ffb0a0', wave: 'sawtooth', pitch: 92, gain: 0.07 },
    juubidara: { name: 'JUUBIDARA', color: '#d8c8ff', wave: 'triangle', pitch: 165, gain: 0.13 },
    juubito:   { name: 'JUUBITO', color: '#b8ecff', wave: 'square', pitch: 118, gain: 0.05 }
  };
  var FACE_AT = { thragg: [29, 2, 19, 19], sukuna: [47, 13, 26, 26], juubidara: [7, 0, 15, 15], juubito: [7, 0, 15, 15] };      // where each face is on its picture
  var speech = null, scene = null, sceneNext = null, sayReady = 0;
  function speak(who, text, hold) { speech = { who: who, text: text, n: 0, wait: 0.1, hold: hold, done: false }; }
  function speechTick(dt) {
    var s = speech;
    if (!s) return;
    if (s.done) { s.hold -= dt; if (s.hold <= 0) speech = null; return; }
    s.wait -= dt;
    while (s.wait <= 0 && !s.done) {
      var c = s.text.charAt(s.n++), V = VOICES[s.who];
      s.wait += c === '.' || c === '!' || c === '?' ? 0.26 : c === ',' ? 0.14 : 0.028;
      if (/[A-Z0-9]/i.test(c) && s.n % 2 === 1) tone(V.wave, V.pitch * (0.88 + (c.charCodeAt(0) % 7) * 0.045), 0, 0.045, V.gain);
      if (s.n >= s.text.length) s.done = true;
    }
  }
  // steps: { who, text } or { wait: seconds }, either with an sfx. tick runs every frame (entrances). done always runs, also after a skip.
  function startScene(o) {
    scene = { steps: o.steps, i: -1, t: 0, stepT: 0, title: o.title, sub: o.sub, tick: o.tick, done: o.done, at: o.at };
    releaseInput(); mine = null; hook = null; speech = null; sceneNext = null;
    nextStep();
    refreshTailsBtn();
  }
  function nextStep() {
    var sc = scene, st = sc.steps[++sc.i];
    sc.stepT = 0;
    if (!st) { endScene(); return; }
    if (st.sfx) sfx(st.sfx);
    if (st.text) speak(st.who, st.text, 0.9);
  }
  function updateScene(dt) {
    var sc = scene, st = sc.steps[sc.i];
    sc.t += dt; sc.stepT += dt;
    if (sc.tick) sc.tick(dt, sc);
    speechTick(dt);
    for (var f = flashes.length - 1; f >= 0; f--) { flashes[f].t -= dt; if (flashes[f].t <= 0) flashes.splice(f, 1); }
    if (scene === sc && (st.text ? !speech : sc.stepT >= st.wait)) nextStep();
  }
  function endScene() {                                    // finished, or skipped
    var sc = scene;
    if (!sc) return;
    scene = null; speech = null;
    if (sc.done) sc.done();
    releaseInput();
    refreshTailsBtn();
  }
  function speakerOf(list) {                               // whoever is talking, else the first
    var st = scene && scene.steps[scene.i], who = list[0];
    list.forEach(function (e) { if (st && st.who === e.type) who = e; });
    return who;
  }
  function wrapText(s, n) {
    var out = [], line = '';
    s.split(' ').forEach(function (w) { if (line && (line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; });
    out.push(line);
    return out;
  }
  function drawSpeech(G, bottom) {
    var s = speech, V = VOICES[s.who], bw = Math.min(300, hudW - 12), L = s.lines && s.lw === bw ? s.lines : (s.lw = bw, s.lines = wrapText(s.text, Math.floor((bw - 44) / 4)));
    var bh = Math.max(34, 16 + L.length * 8), x = Math.round((hudW - bw) / 2), y = bottom - bh, left = s.n;
    G.fillStyle = 'rgba(8,8,14,0.9)'; G.fillRect(x, y, bw, bh);
    G.fillStyle = V.color; G.fillRect(x, y, bw, 1); G.fillRect(x, y + bh - 1, bw, 1); G.fillRect(x, y, 1, bh); G.fillRect(x + bw - 1, y, 1, bh);
    G.fillStyle = '#34304a'; G.fillRect(x + 4, y + 4, 26, 26);
    var D = duoFrames(s.who)[0], F = D ? [29, 15, 26, 26] : FACE_AT[s.who]; G.drawImage(D || FOE_TEX[s.who], F[0], F[1], F[2], F[3], x + 4, y + 4, 26, 26);
    drawText(G, V.name, x + 36, y + 5, V.color);
    for (var i = 0; i < L.length && left > 0; i++) { drawText(G, L[i].slice(0, left), x + 36, y + 14 + i * 8, '#ffffff'); left -= L[i].length + 1; }
  }
  function drawScene(G) {
    var sc = scene, bar = Math.round(hudH * 0.13 * Math.min(1, sc.t / 0.3)), hint = padName('jump') ? padName('jump') + ' TO SKIP' : 'SPACE, ESC OR CLICK TO SKIP';
    G.fillStyle = '#000000'; G.fillRect(0, 0, hudW, bar); G.fillRect(0, hudH - bar, hudW, bar);
    var k = clamp((sc.t - 0.5) / 0.25, 0, 1), big = Math.max(2, Math.min(5, Math.floor(hudW / (sc.title.length * 4 + 12)))), ty = bar + 12, tw = textWidth(sc.title, big);
    if (k > 0) {
      G.globalAlpha = 0.75 * k; G.fillStyle = '#5a0a16'; G.fillRect(Math.round(hudW * (1 - k)), ty - 5, hudW, big * 5 + 10); G.globalAlpha = 1;
      drawText(G, sc.title, Math.round((hudW - tw) / 2 + (1 - k) * hudW * 0.5), ty, '#ffffff', big);
      if (sc.sub) drawText(G, sc.sub, Math.round((hudW - textWidth(sc.sub)) / 2 - (1 - k) * hudW * 0.5), ty + big * 5 + 9, '#ffd84a');
    }
    if (speech) drawSpeech(G, hudH - bar - 6);
    drawText(G, hint, hudW - textWidth(hint) - 6, hudH - Math.max(9, (bar >> 1) + 3), '#8a8a99');
  }

  // ===================================================================
  // Trials: boss fights in an arena of their own, with lent gear. Started from the Pets menu. The arena is a world that
  // is never saved; the world you came from is saved first and loaded again afterwards. Solo only.
  // ===================================================================
  var TRIALS = {
    thragg: { name: 'Thragg', title: 'THRAGG', sub: 'THE CONQUEROR WHO RAN OUT OF WORLDS', pet: 'ragnar', foes: ['thragg'] },
    duo:    { name: 'Juubidara & Juubito', title: 'JUUBIDARA & JUUBITO', sub: 'TWO VESSELS, ONE BEAST', pet: 'tails', foes: ['juubidara', 'juubito'] },
    sukuna: { name: 'Heian-Era Sukuna', title: 'SUKUNA', sub: 'THE KING WITH FOUR ARMS AND NO EQUALS', pet: 'mahoraga', foes: ['sukuna'] }
  };
  var FOES = { thragg: { hp: 2400, dmg: 30, w: 22, h: 56 }, sukuna: { hp: 3800, dmg: 34, w: 28, h: 74 }, juubidara: { hp: 1300, dmg: 24, w: 18, h: 42 }, juubito: { hp: 1300, dmg: 28, w: 18, h: 40 } };
  // Every line here was written for this game.
  var LINES = {
    sukuna: {
      intro: ['A thousand years of quiet, and the one who breaks it smells of pickaxe dust.', 'The wheel-bearer kneels behind me. You want it? Then be worth its attention.', 'Entertain me. If you bore me, I will at least make it tidy.'],
      phase2: ['Oh? You are still in one piece. Let us use the other two hands.'], phase3: ['Enough play. Come and see what I keep inside.'],
      lines: ['Come apart.', 'Hold still. Or do not. It is the same.', 'Count your pieces.'], rush: ['Closer.', 'Four hands. Pick one to fear.'], bolts: ['Bow to the sky.', 'Dance, then.'], arrow: ['Burn bright for me.', 'Let me light the way out.'],
      shrine: ['Welcome to my house. Mind the walls.'],
      broken: ['You cut your way out of MY house?'],
      low: ['Your heartbeat is the best music I have heard in centuries.'], lose: ['How dull. I had only just sat up.', 'A fine effort, for a snack.'],
      win: ['Ha! Ha ha ha! Splendid! Take the wheel-bearer. It has already begun to study you.']
    },
    thragg: {
      intro: ['So. You put down the king of jelly and the eye that never blinks.', 'I have toppled empires with walls taller than your sky. You brought a pickaxe.', 'Ragnar only follows the strong. Show him one of us is wrong about you.'],
      phase2: ['Good. I was starting to think I had dressed up for nothing.'], phase3: ['Enough measuring. Now I stop being polite.'],
      dash: ['Too slow.', 'Eyes up.', 'You blinked.', 'Stand still and learn.'], slam: ['Kneel!', 'The ground is on my side.', 'From the top, then!'], bolts: ['Catch.', 'Dodge, little builder.'],
      low: ['I can hear your heart from here. It sounds worried.'], lose: ['Get up. Train. Come back when it would be worth the trip.', 'Ragnar yawned. I do not blame him.'],
      win: ['Hm. Ragnar, go with this one. They have earned the company.']
    },
    juubidara: {
      intro: ['A visitor! And here I feared eternity would be dull.'], phase2: ['Do you feel it? Ten tails, and every one of them awake!'], rage: ['You broke my echo. Then I will dance for both of us!'],
      volley: ['Seek them, my little black suns.', 'Truth is heavy. Here, hold some.'], ring: ['Bloom!', 'A flower with no safe petal!'], rain: ['Look up. The sky has opinions.', 'I brought the mountains with me!'], meteor: ['Let us see you carry the sky!'], beam: ['Run. I do enjoy a moving target.'],
      low: ['Wonderful! Bleed a little more slowly, I am enjoying this.'], lose: ['Already over? I had only finished stretching.'], win: ['Ha! What a splendid way to lose. Take the beast. It likes you better.']
    },
    juubito: {
      intro: ['Do not listen to the speeches. Just lie down, and all of this becomes a quiet dream.'], phase2: ['Enough. I will show you the end of the road myself.'], rage: ['Alone again. I know how to fight alone.'],
      warp: ['Behind you.', 'I was never over there.', 'Distance is a habit. Break it.'], orbs: ['Let go.', 'Nothing here is worth holding.'], barrage: ['Every direction is mine.'], smash: ['Stay down.'],
      low: ['You can rest now. Nobody would blame you.'], lose: ['Sleep. The dream is kinder.'], win: ['So there was still a road ahead. Walk it, then. And keep the beast fed.']
    }
  };
  var trialReturn = null, trialOver = null;
  function say(who, key, force) {
    var L = LINES[who][key];
    if (!L || (!force && (gameTime < sayReady || speech))) return;
    sayReady = gameTime + 6;
    speak(who, L[Math.floor(Math.random() * L.length)], 1.5);
  }

  // ---- gear
  var GEAR = {
    weapons: ['iron_sword', 'starfury', 'frost_blade', 'kunai', 'yuri_knife', 'bow', 'shuriken', 'rubber_fist', 'gear2_fist', 'wand_sparking', 'optic_staff', 'rasengan', 'bomb'],
    armor: ['iron_armor', 'shadow_armor', 'ninja_armor'], acc: ['cloud_boots', 'pilot_helmet', 'amulet_sparking', 'yuris_pen', 'monika_ribbon']
  }, MAX_WEAPONS = 4, gear = null;
  function gearOpen(id) { return !ITEMS[id].addon || bank().owned.indexOf(ITEMS[id].addon) >= 0; }
  function cleanGear(o) {
    o = o && typeof o === 'object' ? o : {};
    var w = GEAR.weapons.filter(function (id) { return Array.isArray(o.weapons) && o.weapons.indexOf(id) >= 0 && gearOpen(id); }).slice(0, MAX_WEAPONS);
    return { weapons: w.length ? w : ['starfury', 'bow', 'optic_staff', 'rasengan'], armor: GEAR.armor.indexOf(o.armor) >= 0 && gearOpen(o.armor) ? o.armor : 'shadow_armor', acc: GEAR.acc.indexOf(o.acc) >= 0 && gearOpen(o.acc) ? o.acc : 'cloud_boots' };
  }

  // ---- arena
  var ARENA_FLOOR = 44 * TS;
  function buildArena(kind) {
    W = 92; H = 60; surfaceBase = 44;
    tiles = new Uint8Array(W * H); walls = new Uint8Array(W * H); skyTop = new Int16Array(W); chests = {};
    var x, y, T = kind === 'thragg', Q = kind === 'sukuna';
    for (x = 0; x < W; x++) for (y = 0; y < H; y++) {
      if (x < 3 || x >= W - 3 || y >= H - 3) tiles[idx(x, y)] = BEDROCK;
      else if (y >= 44) tiles[idx(x, y)] = y === 44 || y > 47 ? (T ? DUNGEON_BRICK : STONE) : T ? TOWER_BRICK : Q ? RED_BRICK : DIRT;
    }
    [[10, 20, 40], [39, 52, 40], [71, 81, 40], [23, 34, 36], [57, 68, 36], [39, 52, 32], [9, 18, 32], [73, 82, 32]].forEach(function (p) { for (var q = p[0]; q <= p[1]; q++) tiles[idx(q, p[2])] = PLATFORM; });
    [6, 28, 62, 85].forEach(function (lx) { tiles[idx(lx, 43)] = LANTERN; });
    for (x = 0; x < W; x++) computeSkyColumn(x);
    spawn = { x: 26, y: 44 };
  }
  function makeFoe(type) {
    var F = FOES[type], R = world && world.rematch ? REMATCH : null, hp = Math.round(F.hp * (R ? R.hp : 1));
    return { type: type, trial: true, id: ++entitySeq, x: 60 * TS, y: 34 * TS, w: F.w, h: F.h, vx: 0, vy: 0, hp: hp, maxHp: hp, dmg: Math.round(F.dmg * (R ? R.dmg : 1)), special: false, spT: type === 'juubito' ? 4 : 9, phase: 1, rage: false, state: 'hover', last: '', timer: 1.6, shotT: 1, n: 0, side: 1, face: -1,
             flash: 0, showHp: 0, frozen: 0, knock: 0, anim: 0, lean: 0, guardT: 0, fade: 1 };
  }
  // Returns '' when the fight starts, else why it can't.
  function startTrial(kind) {
    if (online()) return 'Trials are solo. Leave the multiplayer room first.';
    if (running && world && !world.trial) {                // keep the world the player came from
      if (player.dead > 0) return 'Wait until you have respawned.';
      if (boss || eye) return 'Finish the boss fight in your world first.';
      if (!saveGame()) return 'Your world couldn\'t be saved, so the trial didn\'t start. Make some room in this browser first.';
      trialReturn = worldId;
    } else if (!running) trialReturn = null;
    gear = cleanGear(gear || readJson(LOADOUT_KEY, null));
    writeJson(LOADOUT_KEY, gear);
    loadPets();
    trialOver = null; sceneNext = null;
    worldId = null;
    world = { name: TRIALS[kind].name, trial: kind, rematch: kind === 'duo' && (tenOwned('form') || tenOwned('tails')), seed: 1, seedText: '', size: 'small', difficulty: 'classic', time: DAY_LENGTH / 4, day: 1, addons: cleanAddons(bank().owned), structs: 3, jukes: {}, cheatsEnabled: false, dens: [], mines: [] };
    buildArena(kind);
    inv = { grapple: 1, potion: 5 }; hotbar = []; sel = 0; bedAt = null;
    gear.weapons.forEach(function (id) { inv[id] = id === 'bomb' ? 12 : id === 'shuriken' ? 200 : 1; hotbar.push(id); if (id === 'bow') inv.arrow = 250; });
    hotbar.push('potion');
    while (hotbar.length < 9) hotbar.push(null);
    inv[gear.armor] = 1; inv[gear.acc] = 1; armorEq = gear.armor; accEq = gear.acc;
    enemies = []; particles = []; popups = []; boss = null; eye = null;
    resetPlayer();
    startPlaying();
    hintTime = 0; toast.t = 0; sayReady = 0; daylight = 1; sunLevel = LMAX; tailsCd = 0; freshMaho();
    enemies = TRIALS[kind].foes.map(makeFoe);
    TRIALS[kind].foes.forEach(markSeen); saveProgress();
    introScene(kind);
    return '';
  }
  function introScene(kind) {
    var T = TRIALS[kind], E = enemies.slice(), big = kind === 'thragg', king = kind === 'sukuna', land = big ? [[58, 33]] : king ? [[56, 40.2]] : [[54, 31], [66, 34]], landed = false;
    var talk = big || king ? LINES[kind].intro.map(function (t) { return { who: kind, text: t }; })
      : world.rematch ? [{ who: 'juubidara', text: 'Back so soon? Wonderful. I was holding back, you know.' }, { who: 'juubito', text: 'This time there will be no dream waiting. Only the ground.' }]
      : [{ who: 'juubidara', text: LINES.juubidara.intro[0] }, { who: 'juubito', text: LINES.juubito.intro[0] }, { who: 'juubidara', text: 'Two against one. Do try to make it feel fair.' }];
    E.forEach(function (e, i) { e.x = land[i][0] * TS; e.y = big ? -6 * TS : land[i][1] * TS; e.fade = big ? 1 : 0; });
    startScene({
      title: world.rematch ? 'REMATCH' : T.title, sub: world.rematch ? T.title : T.sub, steps: [{ wait: king ? 2 : 1.5, sfx: big ? 'dash' : king ? 'shrine' : 'warp' }].concat(talk),
      at: function () { var e = speakerOf(E), st = scene.steps[scene.i]; return { x: e.x + 9 + (!big && !king && !(st && st.who) ? 6 * TS : 0), y: Math.max(e.y + 20, 26 * TS) }; },
      tick: function (dt, sc) {
        E.forEach(function (e, i) {
          e.anim += dt;
          if (king) {                                      // three cuts across the dark, and he is simply there
            e.fade = clamp((sc.t - 1.1) / 0.3, 0, 1); e.pose = sc.t < 1.8 ? 4 : Math.floor(e.anim * 2) % 2;
            [0.35, 0.65, 0.95].forEach(function (w, n) { if (sc.t >= w && sc.t - dt < w) { sfx('slash'); shake = 8; shots.push({ type: 'slash', hostile: true, x: e.x + 12, y: e.y + 26, vx: 0, vy: 0, a: [-0.6, 0.7, 0.05][n], L: 260, wait: 0, life: 0.22, dmg: 0 }); } });
            shots.forEach(function (a) { a.life -= dt * 0.7; }); shots = shots.filter(function (a) { return a.life > 0; });
            if (e.fade > 0 && e.fade < 1) dust(e.x + Math.random() * 24, e.y + Math.random() * 60, '#ff5d73', 2);
          } else if (big) {                                // dives out of the sky and stops dead in the air
            var k = clamp(sc.t / 0.55, 0, 1);
            e.y = lerp(-6 * TS, land[0][1] * TS, k * k * k);
            if (k >= 1 && !landed) { landed = true; shake = 12; sfx('slam'); for (var n = 0; n < 5; n++) dust(e.x + 9, e.y + 40, n % 2 ? '#ffffff' : '#ff8a7a', 10); flashes.push({ x: e.x + 9, y: e.y + 20, t: 0.35, color: '#ff8a7a' }); }
          } else {
            e.fade = clamp((sc.t - 0.35 - i * 0.4) / 0.5, 0, 1);
            if (e.fade > 0 && e.fade < 1) dust(e.x + Math.random() * 18, e.y + Math.random() * 42, '#b58cff', 2);
          }
        });
      },
      done: function () { E.forEach(function (e, i) { e.x = land[i][0] * TS; e.y = land[i][1] * TS; e.fade = 1; e.timer = 1.1 + i * 0.7; }); if (king) shots = []; sfx(king ? 'shrine' : 'roar'); }
    });
  }
  var FOE_COL = { thragg: '#ff8a7a', sukuna: '#ff5d73' };
  function foeCol(e) { return FOE_COL[e.type] || '#b58cff'; }
  function clearHostile() { shots.forEach(function (a) { if (a.hostile) a.life = 0; }); }
  function phaseScene(list, n, key, title) {               // a short beat between phases; nothing moves and nobody is hurt
    shots = shots.filter(function (a) { return !a.hostile; });
    list.forEach(function (e) { e.phase = n; e.state = 'hover'; e.timer = 0.9; e.n = 0; e.vx = e.vy = 0; e.guardT = 0; e.fade = 1; e.lean = 0; e.heat = 0; e.domCd = 0.2; e.special = e.fan = false; if (e.type === 'sukuna') e.pose = 4; });
    startScene({
      title: title, steps: list.map(function (e) { return { who: e.type, text: LINES[e.type][key][0], sfx: 'roar' }; }),
      at: function () { var e = speakerOf(list); return { x: e.x + 9, y: e.y + 20 }; },
      tick: function (dt) { shake = Math.max(shake, 3); list.forEach(function (e) { e.anim += dt; if (Math.random() < 0.6) dust(e.x + Math.random() * 18, e.y + Math.random() * 42, foeCol(e), 2); }); },
      done: function () { player.invuln = Math.max(player.invuln, 1); sayReady = gameTime + 2.5; }
    });
  }

  // ---- how they fight
  function hostileShot(type, x, y, vx, vy, dmg, o) {
    var s = { type: type, hostile: true, x: x, y: y, vx: vx, vy: vy, life: 3.4, dmg: dmg, hr: 5 };
    for (var k in o) s[k] = o[k];
    shots.push(s);
  }
  // One frame of a hostile shot. Returns true when it is gone.
  function updateHostile(a, dt) {
    var p = player, r = a.hr || 3;
    if (a.life <= 0) return true;
    if (a.type === 'meteor') return updateMeteor(a, dt);
    if (a.type === 'slash' || a.type === 'column' || a.type === 'flame') return updateHazard(a, dt);
    if (a.homing > 0 && p.dead <= 0) {                     // turns towards you, but never all the way
      var sp = Math.hypot(a.vx, a.vy), an = Math.atan2(a.vy, a.vx), w = Math.atan2(p.y + 15 - a.y, p.x + 6 - a.x) - an;
      while (w > Math.PI) w -= Math.PI * 2; while (w < -Math.PI) w += Math.PI * 2;
      an += clamp(w, -a.homing * dt, a.homing * dt);
      a.vx = Math.cos(an) * sp; a.vy = Math.sin(an) * sp;
    }
    if (a.type === 'rock') { a.vy = Math.min(a.vy + 620 * dt, 520); a.spin += dt * 4; }
    a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt;
    if (Math.random() < (a.type === 'flamearrow' ? 0.9 : 0.3)) dust(a.x, a.y, a.type === 'flamearrow' ? '#ff8a2a' : a.type === 'rock' ? '#8a7a6a' : a.type === 'wave' || a.type === 'bolt' ? '#ff8a7a' : '#b04aff', 1);
    if (p.dead <= 0 && a.x >= p.x - r && a.x <= p.x + p.w + r && a.y >= p.y - r && a.y <= p.y + p.h + r) { if (a.type === 'flamearrow') flameBurst(a); else hurtPlayer(a.dmg, a.x - a.vx * 0.05); return true; }
    if (a.type === 'flamearrow' && a.y >= ARENA_FLOOR - 4) { a.y = ARENA_FLOOR - 4; flameBurst(a); return true; }
    var pt = myPet && myPet.k === 'mahoraga' && maho.down <= 0 ? myPet : null;                                             // Mahoraga takes hits for you
    if (pt && a.x > pt.x - 8 && a.x < pt.x + pt.w + 8 && a.y > pt.y - 30 && a.y < pt.y + pt.h) { if (a.type === 'flamearrow') flameBurst(a); hurtMaho(pt, a.dmg); dust(a.x, a.y, '#ffffff', 5); return true; }
    if (a.type === 'rock' && a.y >= ARENA_FLOOR - 4) { dust(a.x, ARENA_FLOOR - 2, '#8a7a6a', 12); shake = Math.max(shake, 4); sfx('thump'); return true; }
    return a.life <= 0;
  }
  function steer(e, gx, gy, top, acc, dt) {
    e.vx = approach(e.vx, clamp((gx - e.x - e.w / 2) * 3, -top, top), acc * dt);
    e.vy = approach(e.vy, clamp((gy - e.y - e.h / 2) * 3, -top, top), acc * dt);
  }
  function moveFoe(e, dt) {
    e.x = clamp(e.x + e.vx * dt, 3 * TS + 2, (W - 3) * TS - e.w - 2);
    e.y = clamp(e.y + e.vy * dt, 2 * TS, ARENA_FLOOR - e.h);
  }
  function foeTouch(e, dmg) { if (player.dead <= 0 && overlaps(player, e.x + 1, e.y + 3, e.w - 2, e.h - 5)) hurtPlayer(dmg, e.x + e.w / 2); }
  function updateFoe(e, dt) {
    var p = player, cx = e.x + e.w / 2, cy = e.y + e.h / 2, dx = p.x + 6 - cx, dy = p.y + 15 - cy, d = Math.hypot(dx, dy) || 1;
    e.flash -= dt; e.anim += dt; e.frozen = 0;
    if (e.guardT > 0) e.guardT -= dt;
    if (trialOver) { if (e.state === 'domain') closeDomain(e, true); e.state = 'hover'; e.pose = 0; e.vx = approach(e.vx, 0, 500 * dt); e.vy = approach(e.vy, 0, 500 * dt); e.lean = 0; e.fade = 1; moveFoe(e, dt); return; }
    if (e.spT > 0) e.spT -= dt;
    if (e.state !== 'dash' && e.state !== 'drop' && e.state !== 'smash') { e.face = dx < 0 ? -1 : 1; e.lean = clamp(e.vx / 700, -0.35, 0.35); }
    e.timer -= dt;
    if (e.fourT > 0) e.fourT -= dt;
    (e.type === 'thragg' ? thraggAI : e.type === 'sukuna' ? sukunaAI : e.type === 'juubidara' ? juubidaraAI : juubitoAI)(e, dt, cx, cy, dx, dy, d);
    moveFoe(e, dt);
    if (p.hp > 0 && p.hp < 28 && !world.lowSaid && p.dead <= 0) { world.lowSaid = true; say(e.type, 'low', true); }
  }
  function startDash(e, dx, dy, d, speed, time) {
    e.state = 'dash'; e.timer = time; e.vx = dx / d * speed; e.vy = dy / d * speed; e.face = dx < 0 ? -1 : 1; e.lean = e.face * 1.2;
    sfx('dash');
  }
  function thraggAI(e, dt, cx, cy, dx, dy, d) {
    var sp = [1, 1.18, 1.4][e.phase - 1], i, a;
    if (e.state === 'hover') {
      if (Math.random() < dt * 0.5) e.side = -e.side;
      steer(e, player.x + 6 + e.side * 8.5 * TS, player.y - 3.5 * TS + Math.sin(e.anim * 2.4) * 22, 260 * sp, 900 * sp, dt);
      e.shotT -= dt;
      if (e.shotT <= 0 && e.phase > 1) {
        e.shotT = 1.5 / sp;
        for (i = -1; i <= 1; i++) { a = Math.atan2(dy, dx) + i * 0.2; hostileShot('bolt', cx, cy, Math.cos(a) * 330, Math.sin(a) * 330, 16); }
        sfx('laser'); say('thragg', 'bolts');
      }
      if (e.timer <= 0) {
        if (Math.random() < 0.3 && e.last !== 'rise') { e.state = e.last = 'rise'; e.timer = 0.62 / sp; say('thragg', 'slam'); sfx('charge'); }
        else { e.state = e.last = 'aim'; e.n = e.phase === 3 ? rint(4, 5) : e.phase + 1; e.timer = 0.46 / sp; say('thragg', 'dash'); sfx('charge'); }
      }
    } else if (e.state === 'aim') {                        // a glint, then he is already moving
      e.vx = approach(e.vx, 0, 1600 * dt); e.vy = approach(e.vy, 0, 1600 * dt);
      if (Math.random() < 0.5) dust(cx, cy, '#ff8a7a', 1);
      if (e.timer <= 0) startDash(e, dx, dy, d, 640 * sp, clamp((d + 70) / (640 * sp), 0.2, 0.5));
    } else if (e.state === 'dash') {
      dust(cx, cy, Math.random() < 0.5 ? '#ffffff' : '#ff8a7a', 1);
      foeTouch(e, e.dmg);
      if (e.timer <= 0) { e.n--; if (e.n > 0) { e.state = 'aim'; e.timer = (e.phase === 3 ? 0.17 : 0.26) / sp; } else { e.state = 'hover'; e.timer = [1.9, 1.5, 1.1][e.phase - 1]; e.side = dx < 0 ? 1 : -1; } }
    } else if (e.state === 'rise') {
      steer(e, player.x + 6, player.y - 11 * TS, 900, 4200, dt);
      if (e.timer <= 0) { e.state = 'drop'; e.vx = clamp(dx * 1.2, -120, 120); e.vy = 900; e.lean = 0; e.timer = 1.4; sfx('dash'); }
    } else if (e.state === 'drop') {
      e.vy = 900;
      dust(cx, e.y, '#ff8a7a', 2);
      foeTouch(e, e.dmg * 1.15);
      if (e.y + e.h >= ARENA_FLOOR - 1 || e.timer <= 0) {
        e.state = 'rest'; e.timer = 0.75 / sp; e.vx = e.vy = 0; shake = 12; sfx('slam');
        for (i = 0; i < 4; i++) dust(cx + (i - 1.5) * 14, ARENA_FLOOR, i % 2 ? '#b9b9c6' : '#ffd8a0', 10);
        [-1, 1].forEach(function (s) { hostileShot('wave', cx + s * 12, ARENA_FLOOR - 9, s * 330 * sp, 0, 20, { life: 1.1, hr: 8 }); });      // jump over it
      }
    } else if (e.timer <= 0) { e.state = 'hover'; e.timer = 1.4 / sp; e.vy = -260; }
  }
  function orb(cx, cy, a, speed, dmg, homing) { hostileShot('orb', cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, Math.cos(a) * speed, Math.sin(a) * speed, dmg, { homing: homing || 0, hr: 6, life: 3.2 }); }
  // ---- The Rematch (world.rematch): more health, quicker, closer, and two big attacks each. They take turns with those.
  var REMATCH = { hp: 1.5, hot: 1.22, dmg: 1.15 }, METEOR_WAIT = 1.35, METEOR_R = 26, BEAM_LIVE = 1.9;
  function remHot() { return world.rematch ? REMATCH.hot : 1; }
  function specialReady(e) {
    if (e.spT > 0) return false;
    if (enemies.some(function (o) { return o !== e && o.trial && (o.special || o.state === 'spent'); })) { e.spT = 1.2; return false; }
    e.spT = e.rage ? 6 : 9.5; e.special = true;
    return true;
  }
  function juubidaraSpecial(e, dt, cx, cy, dx, dy) {       // returns true while it runs
    var p = player;
    if (e.state === 'meteor') {                            // arms up: the sky comes down, and the air turns heavy under it
      e.vx = approach(e.vx, 0, 700 * dt); e.vy = approach(e.vy, 0, 700 * dt);
      if (!p.onGround && p.dead <= 0) p.vy = Math.min(p.vy + 620 * dt, 420);
      if (Math.random() < 0.5) dust(p.x + Math.random() * 12, p.y - 10, '#b04aff', 1);
      shake = Math.max(shake, 2);
      if (e.timer <= 0) { e.state = 'hover'; e.timer = 1.3 / remHot(); e.special = false; }
      return true;
    }
    if (e.state === 'beam') {                              // a thin line first, then a beam that turns after you
      e.vx = approach(e.vx, 0, 900 * dt); e.vy = approach(e.vy, 0, 900 * dt);
      var aim = Math.atan2(dy, dx), w = aim - e.ba;
      while (w > Math.PI) w -= Math.PI * 2; while (w < -Math.PI) w += Math.PI * 2;
      if (e.timer < BEAM_LIVE) {
        if (!e.lit) { e.lit = true; sfx('laser'); sfx('boom'); }
        e.ba += clamp(w, -0.62 * dt, 0.62 * dt); shake = Math.max(shake, 3);
        var c = Math.cos(e.ba), s = Math.sin(e.ba);
        if (dx * c + dy * s > 0 && Math.abs(dx * s - dy * c) < 7 + Math.abs(s) * 6 + Math.abs(c) * 12) hurtPlayer(26, cx);
        e.shotT -= dt;
        if (e.shotT <= 0) { e.shotT = 0.36; orb(cx, cy, aim + (Math.random() - 0.5) * 1.8, 200, 16, 0.8); sfx('bolt'); }
      }
      if (e.timer <= 0) { e.state = 'hover'; e.timer = 1.2 / remHot(); e.special = false; }
      return true;
    }
    if (e.state !== 'hover' || e.timer > 0 || !specialReady(e)) return false;
    if (e.lastSp !== 'meteor') {
      e.state = e.lastSp = 'meteor'; e.timer = METEOR_WAIT + 0.5; say('juubidara', 'meteor', true); sfx('charge');
      hostileShot('meteor', p.x + 6, Math.max(5 * TS, p.y - 13 * TS), 0, 0, 40, { wait: METEOR_WAIT, life: 9, spin: 0 });
    } else {
      e.state = e.lastSp = 'beam'; e.timer = BEAM_LIVE + 0.8; e.lit = false; e.shotT = 0.3; e.ba = Math.atan2(dy, dx) + (Math.random() < 0.5 ? 0.75 : -0.75);
      say('juubidara', 'beam', true); sfx('charge');
    }
    return true;
  }
  function updateMeteor(a, dt) {                           // swells over your head, stops following just before it falls
    var i, px = player.x + 6, py = player.y + 15;
    if (a.wait > 0) { a.wait -= dt; if (a.wait > 0.4) a.x = clamp(approach(a.x, px, 260 * dt), 5 * TS, (W - 5) * TS); if (a.wait <= 0) { a.vy = 260; sfx('dash'); } return false; }
    a.vy = Math.min(a.vy + 900 * dt, 760); a.y += a.vy * dt; a.spin += dt;
    for (i = 0; i < 2; i++) dust(a.x + (Math.random() - 0.5) * METEOR_R * 2, a.y - METEOR_R, i ? '#ff8a2a' : '#b04aff', 1);
    if (Math.hypot(px - a.x, py - a.y) < METEOR_R + 10) hurtPlayer(a.dmg, a.x);
    if (a.y < ARENA_FLOOR - METEOR_R) return false;
    if (Math.abs(px - a.x) < 5 * TS && py > ARENA_FLOOR - 4 * TS) hurtPlayer(a.dmg, a.x);
    shake = 16; sfx('boom'); sfx('slam');
    flashes.push({ x: a.x, y: ARENA_FLOOR - 20, t: 0.35, color: '#ff8a2a' });
    for (i = 0; i < 6; i++) dust(a.x + (i - 2.5) * 22, ARENA_FLOOR - 4, i % 2 ? '#8a7a6a' : '#ff8a2a', 8);
    a.life = 0;
    quake(a.x, 4);
    return false;                                          // quake added shots, so the next frame takes this one out
  }
  function quake(x, rocks) {                               // shock waves both ways, and broken floor thrown into the air
    var i, o;
    [-1, 1].forEach(function (s) { hostileShot('wave', x + s * 14, ARENA_FLOOR - 9, s * 340, 0, 20, { life: 1.2, hr: 8 }); });
    for (i = 0; i < rocks; i++) { o = i - (rocks - 1) / 2; hostileShot('rock', x + o * 12, ARENA_FLOOR - 26, o * 95, -330 - Math.random() * 90, 16, { hr: 8, life: 4, spin: i }); }
  }
  function juubitoSpecial(e, dt, cx, cy, dx, dy) {
    if (e.state === 'lift') {                              // straight above you, staff raised
      steer(e, player.x + 6, Math.max(5 * TS, player.y - 10 * TS), 900, 4200, dt);
      if (Math.random() < 0.6) dust(cx, cy - 20, '#b58cff', 1);
      if (e.timer <= 0) { e.state = 'smash'; e.vx = clamp(dx * 1.2, -130, 130); e.vy = 900; e.timer = 1.4; e.lean = 0; sfx('dash'); }
      return true;
    }
    if (e.state === 'smash') {
      e.vy = 900; dust(cx, e.y, '#b58cff', 2); foeTouch(e, e.dmg * 1.2);
      if (e.y + e.h >= ARENA_FLOOR - 1 || e.timer <= 0) {
        e.state = 'spent'; e.timer = 1; e.vx = e.vy = 0; e.special = false; shake = 14; sfx('slam'); sfx('boom');
        for (var i = 0; i < 5; i++) dust(cx + (i - 2) * 14, ARENA_FLOOR - 2, i % 2 ? '#b9b9c6' : '#b58cff', 10);
        quake(cx, 5);
      }
      return true;
    }
    if (e.state === 'spent') { e.vx = e.vy = 0; if (e.timer <= 0) { e.state = 'hover'; e.timer = 1 / remHot(); } return true; }      // the opening
    if (e.state !== 'hover' || e.timer > 0 || !specialReady(e)) return false;
    e.last = 'warp'; e.fan = true; e.n = e.rage ? 5 : 4; e.state = 'out'; e.timer = 0.2; e.guardT = 0.25; say('juubito', 'barrage', true); sfx('warp');
    return true;
  }
  function drawMeteor(a, x, y) {
    var k = a.wait > 0 ? clamp(1 - a.wait / METEOR_WAIT, 0.15, 1) : 1, R = Math.round(METEOR_R * k), fy = y + ARENA_FLOOR - Math.round(a.y), i, t;
    g.globalAlpha = 0.35 + 0.3 * Math.abs(Math.sin(gameTime * 9)); g.fillStyle = '#ff5d3d';                  // where it lands
    g.fillRect(x - 5 * TS, fy - 2, 10 * TS, 2); g.fillRect(x - 5 * TS, fy - 8, 2, 8); g.fillRect(x + 5 * TS - 2, fy - 8, 2, 8);
    if (!(a.wait > 0)) for (i = 0; i < 6; i++) { t = (gameTime * 3 + i / 6) % 1; g.globalAlpha = (1 - t) * 0.6; g.fillStyle = i % 2 ? '#ff8a2a' : '#ffd84a'; g.fillRect(x + Math.round((i - 2.5) * 8), y - R - Math.round(t * 34), 5, 12); }
    g.globalAlpha = 1;
    g.fillStyle = '#2a2024'; g.beginPath(); g.arc(x, y, R + 1, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6a5a52'; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9a8678'; g.beginPath(); g.arc(x - R * 0.18, y - R * 0.22, R * 0.7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a3e3a'; for (i = 0; i < 6; i++) { t = i * 2.4 + a.spin; g.beginPath(); g.arc(x + Math.cos(t) * R * 0.55, y + Math.sin(t * 1.3) * R * 0.5, Math.max(1, R * (0.1 + (i % 3) * 0.05)), 0, Math.PI * 2); g.fill(); }
  }
  function drawBeamSweep(e, cx, cy, oy) {
    var s = Math.sin(e.ba), L = s > 0.02 ? Math.min(1100, (ARENA_FLOOR - oy - cy) / s) : 1100, live = e.timer < BEAM_LIVE, x2 = cx + Math.cos(e.ba) * L, y2 = cy + s * L, i;
    var B = live ? [['rgba(176,74,255,0.35)', 22], ['#b04aff', 13], ['#14101e', 8], ['#f4e8ff', 2]] : [['rgba(216,184,255,0.7)', 1]];
    for (i = 0; i < B.length; i++) { g.strokeStyle = B[i][0]; g.lineWidth = B[i][1] + (live && i < 2 ? Math.sin(gameTime * 40) * 2 : 0); g.beginPath(); g.moveTo(cx, cy); g.lineTo(x2, y2); g.stroke(); }
    if (live && L < 1100) { g.fillStyle = '#d8b8ff'; for (i = 0; i < 5; i++) g.fillRect(Math.round(x2 + (Math.random() - 0.5) * 30), Math.round(y2 - Math.random() * 14), 2, 3); }
    g.lineWidth = 1;
  }
  function juubidaraAI(e, dt, cx, cy, dx, dy, d) {         // keeps his distance and fills the air
    if (world.rematch && juubidaraSpecial(e, dt, cx, cy, dx, dy)) return;
    var more = e.rage || e.phase === 2 || world.rematch, hot = (e.rage ? 1.35 : e.phase === 2 ? 1.18 : 1) * remHot(), i, r;
    if (e.state === 'hover') {
      if (Math.random() < dt * 0.35) e.side = -e.side;
      steer(e, clamp(player.x + 6 + e.side * (world.rematch ? 10 : 13) * TS, 7 * TS, (W - 7) * TS), player.y - 7 * TS + Math.sin(e.anim * 1.6) * 26, 190 * hot, 600 * hot, dt);
      if (e.timer > 0) return;
      r = Math.random();
      r = r < 0.45 ? 'volley' : r < 0.72 ? 'ring' : 'rain';
      if (r === e.last) r = r === 'volley' ? 'ring' : 'volley';
      e.state = e.last = r;
      e.n = r === 'volley' ? (more ? 7 : 5) : r === 'rain' ? (more ? 8 : 6) : more ? 2 : 1;
      e.timer = 0.45;
      say('juubidara', r); sfx('charge');
      return;
    }
    e.vx = approach(e.vx, 0, 500 * dt); e.vy = approach(e.vy, 0, 500 * dt);
    if (e.timer > 0) return;
    if (e.n <= 0) { e.state = 'hover'; e.timer = 2.1 / hot; return; }
    e.n--;
    if (e.state === 'volley') { orb(cx, cy, Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9, 230 * hot, 17, 1.1); e.timer = 0.2 / hot; sfx('bolt'); }
    else if (e.state === 'ring') { for (i = 0; i < 14; i++) orb(cx, cy, i / 14 * Math.PI * 2 + e.n * 0.22, 190, 16); e.timer = 0.6; sfx('burst'); }
    else {                                                 // rocks out of the sky, a little ahead of you
      hostileShot('rock', clamp(player.x + 6 + player.vx * 0.5 + (Math.random() - 0.5) * 9 * TS, 4 * TS, (W - 4) * TS), player.y - 17 * TS, 0, 60, 22, { hr: 9, life: 4, spin: Math.random() * 6 });
      e.timer = 0.2 / hot; sfx('throw');
    }
  }
  function juubitoAI(e, dt, cx, cy, dx, dy, d) {           // steps out of the world and back in next to you
    if (world.rematch && juubitoSpecial(e, dt, cx, cy, dx, dy)) return;
    var more = e.rage || e.phase === 2 || world.rematch, hot = (e.rage ? 1.35 : e.phase === 2 ? 1.18 : 1) * remHot(), i;
    if (e.state === 'hover') {
      steer(e, player.x + 6 - e.side * (world.rematch ? 7 : 9) * TS, player.y - 2.5 * TS + Math.sin(e.anim * 2) * 18, 210 * hot, 700 * hot, dt);
      if (e.timer > 0) return;
      if (Math.random() < 0.28 && e.last !== 'orbs') { e.state = e.last = 'orbs'; e.timer = 0.45; say('juubito', 'orbs'); sfx('charge'); }
      else { e.last = 'warp'; e.n = more ? 3 : 2; e.state = 'out'; e.timer = 0.3 / hot; e.guardT = 0.35; say('juubito', 'warp'); sfx('warp'); }
    } else if (e.state === 'out') {
      e.vx = e.vy = 0; e.fade = clamp(e.timer / 0.3, 0, 1);
      if (e.timer > 0) return;
      var s = Math.random() < 0.6 ? -player.face : player.face;
      e.x = clamp(player.x + 6 + s * 6 * TS - e.w / 2, 4 * TS, (W - 4) * TS - e.w); e.y = clamp(player.y - 12 - Math.random() * 40, 4 * TS, ARENA_FLOOR - e.h);
      dust(e.x + 9, e.y + 20, '#b58cff', 10); dust(e.x + 9, e.y + 20, '#1a1a24', 10);
      e.state = 'in'; e.timer = 0.42 / hot; e.guardT = 0;
    } else if (e.state === 'in') {
      e.fade = clamp(1 - (e.timer - 0.2) / 0.22, 0, 1);
      if (e.timer <= 0) { e.fade = 1; startDash(e, dx, dy, d, 600 * hot, 0.34); if (e.fan) { for (i = -1; i <= 1; i++) orb(cx, cy, Math.atan2(dy, dx) + i * 0.42, 250, 16); sfx('burst'); } }
    } else if (e.state === 'dash') {
      dust(cx, cy, Math.random() < 0.5 ? '#14141c' : '#b58cff', 1);
      foeTouch(e, e.dmg);
      if (e.timer > 0) return;
      e.n--; e.vx *= 0.3; e.vy *= 0.3;
      if (e.n > 0) { e.state = 'out'; e.timer = 0.3 / hot; e.guardT = 0.35; sfx('warp'); } else if (e.fan) { e.fan = false; e.state = 'lift'; e.timer = 0.6; say('juubito', 'smash', true); sfx('charge'); } else { e.state = 'hover'; e.timer = 2 / hot; e.side = -e.side; }
    } else {
      e.vx = approach(e.vx, 0, 600 * dt); e.vy = approach(e.vy, 0, 600 * dt);
      if (e.timer <= 0) { for (i = -2; i <= 2; i++) orb(cx, cy, Math.atan2(dy, dx) + i * 0.24, 280 * hot, 17); sfx('burst'); e.state = 'hover'; e.timer = 1.5 / hot; }
    }
  }
  // Heian-era Sukuna. Every attack is drawn first as a warning: a thin line before a cut, a column before lightning.
  // He chains his attacks, punishes standing still and standing close, and in the last phase opens his domain.
  function slashAt(x, y, a, wait, dmg, L) { hostileShot('slash', x, y, 0, 0, dmg, { a: a, L: L || 190, wait: wait, life: 9 }); }
  function crescents(e, cx, cy, n, sp) {                   // flying cuts that cross the whole arena
    var al = Math.atan2(player.y + 15 - cy, player.x + 6 - cx), i;
    for (i = 0; i < n; i++) { var a = al + (i - (n - 1) / 2) * 0.26; hostileShot('crescent', cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, Math.cos(a) * 400 * sp, Math.sin(a) * 400 * sp, 26, { hr: 9, life: 2.4 }); }
    sfx('slash');
  }
  var SUKUNA_MOVES = { lines: 3, rush0: 3, bolts: 2, arrow: 2, rise: 2, web: 2 };      // how often he picks each
  function sukunaAI(e, dt, cx, cy, dx, dy, d) {
    var ph = e.phase, low = e.hp < e.maxHp * 0.15, sp = [1.12, 1.32, 1.5][ph - 1] + (low ? 0.12 : 0), p = player, px = p.x + 6, py = p.y + 15, i, r, L, reach = Math.abs(dx) < 4.2 * TS && Math.abs(dy) < 4.6 * TS;
    e.lean = e.state === 'rush' ? e.face * 0.28 : 0;
    if (e.heat > 0) e.heat -= dt * 90;
    if (e.state === 'stun') {                              // his domain was broken: the one real opening
      e.pose = 0; e.vx = approach(e.vx, 0, 900 * dt); e.vy = approach(e.vy, e.y + e.h < ARENA_FLOOR - 2 ? 260 : 0, 900 * dt);
      if (Math.random() < 0.4) dust(cx + (Math.random() - 0.5) * 30, e.y + Math.random() * 40, '#ffe27a', 1);
      if (e.timer <= 0) { e.state = 'hover'; e.timer = 0.4; }
      return;
    }
    if (e.state === 'domain') { domainTick(e, dt, cx, cy, px, py); return; }
    if (e.state === 'hover') {
      e.pose = Math.floor(e.anim * 2) % 2;
      if (Math.random() < dt * 0.5) e.side = -e.side;
      steer(e, px + e.side * 7 * TS, Math.min(ARENA_FLOOR - e.h / 2, py + 4 * TS), 215 * sp, 1100 * sp, dt);      // walks the floor, and rises after you if you climb
      if (e.domCd > 0) e.domCd -= dt;
      if (ph === 3 && !(e.domCd > 0)) { openDomain(e); return; }
      if (e.heat > 190) { e.heat = 0; e.timer = 0; e.last = ''; r = 'rush0'; }      // hit him too freely and he comes for you at once
      if (e.timer > 0) return;
      if (!r) {
        L = [];
        for (i in SUKUNA_MOVES) if (i !== e.last && (ph > 1 || i !== 'web')) for (r = 0; r < SUKUNA_MOVES[i]; r++) L.push(i);
        r = L[Math.floor(Math.random() * L.length)];
      }
      e.state = e.last = r;
      e.n = { lines: [4, 6, 8][ph - 1], rush0: ph + 1, bolts: [5, 7, 9][ph - 1], arrow: ph, rise: ph > 1 ? 2 : 1, web: ph }[r];
      e.timer = r === 'arrow' ? 0.8 / sp : r === 'rush0' ? 0.4 / sp : r === 'rise' ? 0.6 / sp : 0.3;
      say('sukuna', r === 'rush0' || r === 'rise' ? 'rush' : r === 'web' ? 'lines' : r); sfx(r === 'arrow' ? 'flame' : 'charge');
      return;
    }
    if (e.state !== 'rush' && e.state !== 'rise' && e.state !== 'plunge') { e.vx = approach(e.vx, 0, 900 * dt); e.vy = approach(e.vy, 0, 900 * dt); }
    if (e.state === 'lines') {                             // Dismantle: cuts through where you are, and where you are going
      e.pose = e.timer > 0.12 ? 5 : 2;
      if (e.timer > 0) return;
      if (e.n-- <= 0) { if (ph > 1) crescents(e, cx, cy - 14, ph === 3 ? 5 : 3, sp); e.state = 'hover'; e.timer = 1.05 / sp; return; }
      slashAt(px + p.vx * (e.n % 2 ? 0.4 : 0), py, (Math.random() - 0.5) * 2.4, 0.58 / sp, 28);
      if (ph > 1) slashAt(px + (Math.random() - 0.5) * 120, py, Math.PI / 2 + (Math.random() - 0.5) * 0.7, 0.72 / sp, 28);
      sfx('warn'); e.timer = 0.28 / sp;
    } else if (e.state === 'web') {                        // a net of cuts: the safe spots are the gaps between the lines
      e.pose = e.timer > 0.4 ? 5 : 2;
      if (e.timer > 0) return;
      if (e.n-- <= 0) { e.state = 'hover'; e.timer = 1.1 / sp; return; }
      var tilt = e.n % 2 ? 0.75 : -0.75;
      for (i = -3; i <= 3; i++) slashAt(px + i * 84 + 30, py, tilt, 0.85 / sp, 28, 300);
      sfx('warn'); e.timer = 0.75 / sp;
    } else if (e.state === 'rush0') {                      // Cleave: a rush along the line to you, then all four arms at once
      e.pose = 5;
      if (Math.random() < 0.5) dust(cx, cy, '#ff5d73', 1);
      if (e.timer <= 0) { e.state = 'rush'; e.timer = 0.5; e.vx = dx / d * 680 * sp; e.vy = dy / d * 680 * sp; sfx('dash'); }
    } else if (e.state === 'rush') {
      e.pose = 5; dust(cx, cy, Math.random() < 0.5 ? '#1e1218' : '#ff5d73', 1);
      if (reach || e.timer <= 0) { e.state = 'cut'; e.timer = 0.22 / sp; e.vx *= 0.1; e.vy *= 0.1; }
    } else if (e.state === 'cut') {
      e.pose = 5;
      if (e.timer > 0) return;
      e.state = 'cutEnd'; e.timer = 0.26 / sp; e.fourT = 0.28; sfx('cleave'); shake = Math.max(shake, 6);
      if (reach) { if (p.dead <= 0) hurtPlayer(38, cx); }
      if (ph > 1) crescents(e, cx, cy - 14, ph === 3 && e.n === 1 ? 3 : 1, sp);
    } else if (e.state === 'cutEnd') {
      e.pose = 2;
      if (e.timer > 0) return;
      if (--e.n > 0) { e.state = 'rush0'; e.timer = 0.24 / sp; } else { e.state = 'hover'; e.timer = 1.25 / sp; e.side = dx < 0 ? 1 : -1; }
    } else if (e.state === 'rise') {                       // up above you, then straight down with the trident
      e.pose = 6; steer(e, px, py - 12 * TS, 900, 4600, dt);
      if (e.timer <= 0) { e.state = 'plunge'; e.vx = clamp(dx * 1.4, -160, 160); e.vy = 980; e.timer = 1.3; sfx('dash'); }
    } else if (e.state === 'plunge') {
      e.pose = 5; e.vy = 980; dust(cx, e.y + 10, '#ff5d73', 2); foeTouch(e, 40);
      if (e.y + e.h < ARENA_FLOOR - 1 && e.timer > 0) return;
      e.vx = e.vy = 0; shake = 14; sfx('slam');
      for (i = 0; i < 4; i++) dust(cx + (i - 1.5) * 16, ARENA_FLOOR, i % 2 ? '#e0203c' : '#d8c8b0', 10);
      [-1, 1].forEach(function (s) { hostileShot('wave', cx + s * 14, ARENA_FLOOR - 9, s * 380 * sp, 0, 26, { life: 1.5, hr: 8 }); });
      for (i = 0; i < ph + 1; i++) slashAt(cx + (i - ph / 2) * 60, ARENA_FLOOR - 40, Math.PI / 2 + (Math.random() - 0.5) * 0.5, 0.35 + i * 0.08, 28);
      if (--e.n > 0) { e.state = 'rise'; e.timer = 0.7 / sp; } else { e.state = 'hover'; e.timer = 1.1 / sp; }
    } else if (e.state === 'bolts') {                      // the vajra calls lightning down in columns, walking towards you
      e.pose = 6;
      if (e.timer > 0) return;
      if (e.n-- <= 0) { e.state = 'hover'; e.timer = 1.05 / sp; return; }
      hostileShot('column', clamp(px + p.vx * 0.45 + (e.n % 3 - 1) * 40, 4 * TS, (W - 4) * TS), ARENA_FLOOR, 0, 0, 30, { wait: 0.6 / sp, life: 9 });
      if (ph > 1) hostileShot('column', clamp(px + (e.n % 2 ? 1 : -1) * (90 + e.n * 14), 4 * TS, (W - 4) * TS), ARENA_FLOOR, 0, 0, 30, { wait: 0.7 / sp, life: 9 });
      sfx('warn'); e.timer = 0.22 / sp;
    } else if (e.state === 'arrow') {                      // the flame arrow
      var ax = cx + e.face * 46, ay = e.y + e.h - 67;
      e.pose = 3;
      if (particles.length < 260) particles.push({ x: ax + (Math.random() - 0.5) * 16, y: ay + (Math.random() - 0.5) * 14, vx: 0, vy: -60, g: 0, life: 0.4, color: Math.random() < 0.5 ? '#ff8a2a' : '#ffd84a', s: 2 });
      if (e.timer > 0) return;
      if (e.n-- <= 0) { e.state = 'hover'; e.timer = 1.2 / sp; return; }
      var al = Math.atan2(py - ay, px + p.vx * 0.25 - ax);
      hostileShot('flamearrow', ax, ay, Math.cos(al) * 600, Math.sin(al) * 600, 35, { hr: 6, life: 2 });
      sfx('arrowfire'); shake = Math.max(shake, 5); e.timer = 0.55;
    } else e.state = 'hover';
  }

  // ---- True Domain Expansion. The arena itself is replaced: a black barrier closes around it, the floor floods and his
  // shrine rises in the middle. Inside, nothing heals and the air itself cuts, all the time. Around that he sends waves of
  // marked cuts that can be dodged. Ways out: last until it ends, or hurt him enough while he holds the prayer to break it.
  var DOMAIN_TIME = 15, DOMAIN_CAST = 1.6, DOMAIN_BREAK = 460, DOMAIN_X = 46 * TS, DOMAIN_R = 43 * TS;
  function domainOf() { var e = world && world.trial === 'sukuna' ? enemies.filter(function (o) { return o.type === 'sukuna'; })[0] : null; return e && e.state === 'domain' ? e : null; }
  function openDomain(e) {
    e.state = e.last = 'domain'; e.dom = 0; e.n = 0; e.domHp = DOMAIN_BREAK; e.timer = 0; e.chip = 0; e.vx = e.vy = 0;
    clearHostile();
    say('sukuna', 'shrine', true); sfx('domain'); showToast('TRUE DOMAIN EXPANSION: THE CRIMSON SHRINE', 3.5);
    dust(e.x + e.w / 2, e.y + 20, '#e0203c', 14);
  }
  function closeDomain(e, broken) {
    e.state = broken ? 'stun' : 'hover'; e.timer = broken ? 4 : 1; e.domCd = broken ? 26 : 20; e.vx = e.vy = 0; e.heat = 0;
    clearHostile(); sfx('shatter'); shake = 16;
    for (var i = 0; i < 8; i++) { flashes.push({ x: e.x + (i - 4) * 70, y: e.y - (i % 3) * 60, t: 0.34, color: i % 2 ? '#ffffff' : '#ff5d73' }); dust(player.x + (Math.random() - 0.5) * 300, player.y + (Math.random() - 0.5) * 200, i % 2 ? '#3a0a14' : '#ff8a9a', 8); }
    showToast(broken ? 'YOU BROKE THE DOMAIN! HE IS OPEN: STRIKE NOW' : 'YOU OUTLASTED THE DOMAIN', 3);
  }
  function domainTick(e, dt, cx, cy, px, py) {
    var t = e.dom += dt, p = player, i, a, beat;
    e.pose = t < DOMAIN_CAST ? 4 : t < DOMAIN_CAST + 0.5 ? 7 : 4;
    steer(e, DOMAIN_X, ARENA_FLOOR - e.h / 2, 420, 2200, dt);
    if (t < DOMAIN_CAST) { shake = Math.max(shake, t * 4); return; }
    if (t - dt < DOMAIN_CAST) { sfx('shrine'); sfx('quake'); shake = 18; }
    if (p.dead <= 0 && !cheatOn('god')) {                  // the sure-hit: a steady loss that armor does not stop
      p.regenWait = Math.max(p.regenWait, 1);
      e.chip += dt * 3.2;
      if (e.chip >= 2) {
        e.chip -= 2; p.hp -= 2;
        for (i = 0; i < 3; i++) particles.push({ x: px + (Math.random() - 0.5) * 18, y: py + (Math.random() - 0.5) * 28, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, g: 0, life: 0.12, color: '#ff8a9a', s: 1 });
        if (p.hp <= 0) { die(); return; }
      }
    }
    if (t >= DOMAIN_CAST + DOMAIN_TIME) { closeDomain(e, false); return; }
    if (e.timer > 0 || t > DOMAIN_CAST + DOMAIN_TIME - 0.8) return;
    beat = e.n++ % 5; a = e.hp < e.maxHp * 0.15 ? 0.85 : 1;
    if (beat === 0) for (i = -2; i <= 2; i++) slashAt(px + p.vx * 0.2, py, i * 0.6 + Math.random() * 0.3, 0.72 * a + Math.abs(i) * 0.07, 26, 260);                      // a star of cuts on you
    else if (beat === 1) { var off = Math.random() * 70; for (i = -6; i <= 6; i++) slashAt(px + i * 76 + off, py, Math.PI / 2, 0.85 * a, 26, 420); }                      // a rain of them, with gaps to stand in
    else if (beat === 2) { slashAt(px, py + 2, 0, 0.85 * a, 28, 620); slashAt(px, py - 5 * TS, 0, 0.85 * a, 28, 620); }                                                 // two level cuts: jump or drop
    else if (beat === 3) for (i = -4; i <= 4; i++) slashAt(px + i * 88 + 34, py, 0.8, 0.9 * a, 26, 340);                                                                // a slanted net
    else { for (i = 0; i < 6; i++) slashAt(px + p.vx * 0.12 * i + (Math.random() - 0.5) * 40, py, Math.random() * Math.PI, (0.6 + i * 0.16) * a, 24, 150); }              // one after another, following you
    sfx('warn'); e.timer = [1, 1.1, 0.9, 1.1, 1.35][beat] * a;
  }
  // Drawn between the terrain and everyone in it.
  function drawDomain(ox, oy) {
    var e = domainOf(), k, i, x, y, cx, fy;
    if (!e) return;
    k = clamp(e.dom / DOMAIN_CAST, 0, 1) * clamp((DOMAIN_CAST + DOMAIN_TIME - e.dom) / 0.5, 0, 1);
    cx = Math.round(DOMAIN_X - ox); fy = Math.round(ARENA_FLOOR - oy);
    var R = DOMAIN_R * (1 - (1 - k) * (1 - k)), w;
    g.save(); g.beginPath(); g.arc(cx, fy, Math.max(1, R), 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(8,2,6,' + (0.8 * k).toFixed(2) + ')'; g.fillRect(0, 0, bufW, bufH);
    for (i = 0; i < 26; i++) {                             // faint cuts hanging in the air
      x = hash2(i, Math.floor(gameTime * 2 + i * 0.37)) % bufW; y = hash2(i + 40, Math.floor(gameTime * 2 + i * 0.37)) % Math.max(1, bufH); w = 14 + i % 5 * 9;
      g.globalAlpha = k * 0.5 * (1 - (gameTime * 2 + i * 0.37) % 1); g.strokeStyle = i % 3 ? '#7a1426' : '#e8506a'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - w, y - w * ((i % 4) - 1.5) * 0.5); g.lineTo(x + w, y + w * ((i % 4) - 1.5) * 0.5); g.stroke();
    }
    g.globalAlpha = k;
    var rise = Math.round((1 - k) * 200); g.drawImage(ART.shrine, 0, 0, 220, 150, cx - 220, fy - 296 + rise, 440, 300);
    // platforms stay readable, the floor floods
    g.fillStyle = '#c8384e'; for (y = Math.max(0, Math.floor(oy / TS)); y <= (oy + bufH) / TS && y < 44; y++) for (x = Math.max(0, Math.floor(ox / TS)); x <= (ox + bufW) / TS && x < W; x++) if (tiles[y * W + x] === PLATFORM) { g.fillRect(x * TS - ox, y * TS - oy, TS, 2); }
    g.fillStyle = '#3a0610'; g.fillRect(0, fy, bufW, bufH); g.fillStyle = '#7a0e20'; g.fillRect(0, fy, bufW, 3);
    for (i = 0; i < bufW / 12; i++) { x = i * 12; w = Math.sin((x + ox) * 0.05 + gameTime * 2); g.fillStyle = w > 0.3 ? '#d8405a' : '#a01c34'; g.fillRect(x, fy + Math.round(w), 9, 1); g.fillStyle = '#5a0c1a'; g.fillRect(x + 4, fy + 9 + (i * 7) % 22, 7, 1); }
    g.restore(); g.globalAlpha = 1;
    g.fillStyle = '#000000'; g.beginPath(); g.rect(0, 0, bufW, bufH); g.arc(cx, fy, Math.max(1, R), 0, Math.PI * 2, true); g.globalAlpha = k; g.fill('evenodd');      // nothing exists outside the barrier
    [['#4a0814', 9], ['#c8203c', 4], ['#ffb0bc', 1]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.arc(cx, fy, Math.max(1, R), Math.PI, Math.PI * 2); g.stroke(); });
    g.globalAlpha = 1;
  }
  function flameBurst(a) {                                  // where the arrow lands
    shake = Math.max(shake, 12); sfx('boom'); sfx('flame');
    for (var i = 0; i < 5; i++) dust(a.x + (i - 2) * 14, a.y, ['#ffd84a', '#ff8a2a', '#e0301f'][i % 3], 10);
    flashes.push({ x: a.x, y: a.y, t: 0.35, color: '#ffb04a' });
    if (player.dead <= 0 && Math.hypot(player.x + 6 - a.x, player.y + 15 - a.y) < 3 * TS) hurtPlayer(a.dmg, a.x);
    if (a.y > ARENA_FLOOR - 3 * TS) for (i = -3; i <= 3; i++) hostileShot('flame', clamp(a.x + i * 20, 4 * TS, (W - 4) * TS), ARENA_FLOOR, 0, 0, 14, { life: 2.2 - Math.abs(i) * 0.15, seed: i });
  }
  // Attacks that stay where they are: cuts, lightning and fire. Returns true when finished.
  function updateHazard(a, dt) {
    var p = player, px = p.x + 6, py = p.y + 15;
    if (a.type === 'flame') { a.life -= dt; if (p.dead <= 0 && Math.abs(px - a.x) < 12 && p.y + p.h > ARENA_FLOOR - 22) hurtPlayer(a.dmg, a.x); return a.life <= 0; }
    if (a.wait > 0) {
      a.wait -= dt;
      if (a.wait > 0) return false;
      a.life = 0.22;
      if (a.type === 'slash') {
        sfx('slash');
        var rx = px - a.x, ry = py - a.y, c = Math.cos(a.a), s = Math.sin(a.a);
        if (p.dead <= 0 && Math.abs(rx * c + ry * s) < a.L && Math.abs(rx * s - ry * c) < 7 + Math.abs(s) * 5 + Math.abs(c) * 11) hurtPlayer(a.dmg, a.x - (rx > 0 ? 9 : -9));
        shake = Math.max(shake, 3);
      } else { sfx('thunder'); shake = Math.max(shake, 5); flashes.push({ x: a.x, y: ARENA_FLOOR - 20, t: 0.2, color: '#ffe27a' }); dust(a.x, ARENA_FLOOR - 3, '#ffe27a', 6); if (p.dead <= 0 && Math.abs(px - a.x) < 17) hurtPlayer(a.dmg, a.x); }
      return false;
    }
    a.life -= dt;
    return a.life <= 0;
  }
  function drawHazard(a, x, y) {
    var k, i;
    if (a.type === 'slash') {
      g.save(); g.translate(x, y); g.rotate(a.a);
      if (a.wait > 0) { g.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(a.wait * 22)); g.fillStyle = '#ff5d73'; g.fillRect(-a.L, 0, a.L * 2, 1); }
      else {
        k = clamp(a.life / 0.22, 0, 1);
        [['#1e0a10', 9], ['#e0203c', 6], ['#ffffff', 3]].forEach(function (c) { var h = c[1] * k; g.fillStyle = c[0]; g.beginPath(); g.moveTo(-a.L, 0); g.lineTo(0, -h); g.lineTo(a.L, 0); g.lineTo(0, h); g.closePath(); g.fill(); });
      }
      g.restore(); g.globalAlpha = 1;
    } else if (a.type === 'column') {
      if (a.wait > 0) { g.globalAlpha = 0.12 + 0.16 * Math.abs(Math.sin(a.wait * 18)); g.fillStyle = '#ffd84a'; g.fillRect(x - 12, 0, 24, y); g.globalAlpha = 0.8; g.fillRect(x - 12, y - 2, 24, 2); }
      else {
        g.globalAlpha = clamp(a.life / 0.15, 0, 1);
        [['#b87a1a', 9], ['#ffe27a', 5], ['#ffffff', 2]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.moveTo(x, 0); for (i = 1; i < 14; i++) g.lineTo(x + (i === 13 ? 0 : (hash2(i, Math.floor(a.life * 30)) % 17) - 8), y * i / 13); g.stroke(); });
      }
      g.globalAlpha = 1;
    } else if (a.type === 'flame') {
      k = Math.min(1, a.life * 2); for (i = 0; i < 4; i++) { var h = Math.round((16 + Math.sin(gameTime * 14 + i * 2 + a.seed) * 6 - i * 3) * k); g.fillStyle = ['#b8301a', '#ff6a1f', '#ffae34', '#fff0a0'][i]; var fw = 9 - i * 2; g.beginPath(); g.moveTo(x - fw, y); g.quadraticCurveTo(x - fw, y - h * 0.5, x + Math.sin(gameTime * 9 + a.seed + i) * 4, y - h); g.quadraticCurveTo(x + fw, y - h * 0.5, x + fw, y); g.closePath(); g.fill(); }
    } else if (a.type === 'crescent') {                    // a cut that flies
      g.save(); g.translate(x, y); g.rotate(Math.atan2(a.vy, a.vx));
      [['#3a0814', 26, 12], ['#e0203c', 23, 9], ['#ffffff', 19, 5]].forEach(function (c) { g.fillStyle = c[0]; g.beginPath(); g.moveTo(-6, -c[1]); g.quadraticCurveTo(c[2] + 8, 0, -6, c[1]); g.quadraticCurveTo(c[2] - 6, 0, -6, -c[1]); g.fill(); });
      g.restore();
    } else {                                               // the arrow itself: a head of white fire with a long tail
      g.save(); g.translate(x, y); g.rotate(Math.atan2(a.vy, a.vx));
      [['rgba(255,90,30,0.4)', 46, 9], ['#ff6a1f', 38, 6], ['#ffc04a', 28, 4], ['#ffffff', 14, 2]].forEach(function (c) { g.fillStyle = c[0]; g.beginPath(); g.moveTo(12, 0); g.lineTo(0, -c[2]); g.lineTo(-c[1], 0); g.lineTo(0, c[2]); g.closePath(); g.fill(); });
      g.restore();
    }
  }
  function hurtFoe(e, dmg, dir, kb) {
    if (trialOver || scene || sceneNext || e.hp <= 0) return;
    if (e.guardT > 0) { popups.push({ text: 'MISS', color: '#b9b9c6', wx: e.x + e.w / 2, wy: e.y - 4, t: 0.5 }); return; }
    if (e.type === 'sukuna') {
      if (e.state === 'stun') dmg = Math.round(dmg * 1.5);
      else if (e.state === 'domain') { e.domHp -= dmg; dmg = Math.max(1, Math.round(dmg * 0.6)); if (e.domHp <= 0) { closeDomain(e, true); say('sukuna', 'broken', true); } }
      else e.heat = (e.heat || 0) + dmg;
    }
    e.hp -= dmg; e.flash = 0.1;
    if (e.state === 'hover' && kb > 1 && e.type !== 'sukuna') e.vx = clamp(e.vx + dir * kb * 45, -320, 320);
    sfx(dmg >= 25 ? 'heavy' : 'hit');
    popups.push({ text: '-' + dmg, color: '#ffd84a', wx: e.x + e.w / 2, wy: e.y - 6, t: 0.8 });
    if (e.hp <= 0) { foeDown(e); return; }
    // The scene itself starts after this frame's update, so nothing is pulled from under a running loop.
    var q = e.hp / e.maxHp, all = enemies.filter(function (o) { return o.trial; });
    if (e.type === 'thragg' || e.type === 'sukuna') {
      var T2 = e.type === 'thragg' ? ['HE STOPS HOLDING BACK', 'NO MORE MERCY'] : ['ALL FOUR HANDS', 'THE SHRINE OPENS'];
      if (e.phase === 1 && q <= 0.66) sceneNext = function () { phaseScene([e], 2, 'phase2', T2[0]); };
      else if (e.phase === 2 && q <= (e.type === 'sukuna' ? 0.42 : 0.33)) sceneNext = function () { phaseScene([e], 3, 'phase3', T2[1]); };
    } else if (e.phase === 1 && all.length === 2 && (all[0].hp + all[1].hp) / (all[0].maxHp + all[1].maxHp) <= 0.6) sceneNext = function () { phaseScene(all, 2, 'phase2', 'THE TEN TAILS STIRS'); };
  }
  function foeDown(e) {
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2, left;
    e.hp = 0;
    enemies.splice(enemies.indexOf(e), 1);
    prog.slain[e.type] = (prog.slain[e.type] | 0) + 1; saveProgress();
    for (var i = 0; i < 6; i++) dust(cx + (Math.random() - 0.5) * 30, cy + (Math.random() - 0.5) * 40, i % 2 ? '#ffffff' : foeCol(e), 14);
    flashes.push({ x: cx, y: cy, t: 0.35, color: '#ffffff' });
    shake = 12; sfx('boom');
    left = enemies.filter(function (o) { return o.trial; })[0];
    if (left) { left.rage = true; left.phase = 2; say(left.type, 'rage', true); return; }
    clearHostile();
    var pet = TRIALS[world.trial].pet, duo = world.trial === 'duo';
    trialOver = { win: true, t: 4.6, fresh: duo ? winDuo() : pets.owned.indexOf(pet) < 0, shown: false };
    award(world.trial, true);                              // counted at once, so closing the page now loses nothing
    if (trialOver.fresh && !duo) unlockPet(pet);
    speak(e.type, LINES[e.type].win[0], 2);
    sfx('win');
  }
  // ---- Beating the duo. The first win is a choice between two rewards; a later win gives the one you passed up.
  // pets.due remembers a win whose choice is still open, so closing the page on that screen loses nothing.
  function tenOwned(k) { return k === 'form' ? pets.vessel : pets.owned.indexOf('tails') >= 0; }
  function unlockTen(k) {
    loadPets(); pets.due = false;
    if (k === 'form') pets.vessel = true;
    writeJson(PETS_KEY, pets);
    if (k === 'tails') unlockPet('tails');
  }
  function winDuo() {                                      // 'choose', the reward just earned, or false
    loadPets();
    var t = tenOwned('tails'), f = tenOwned('form');
    if (t && f) return false;
    if (!t && !f) { pets.due = true; writeJson(PETS_KEY, pets); return 'choose'; }
    unlockTen(t ? 'form' : 'tails');
    return t ? 'form' : 'tails';
  }
  function openReward() {
    $('reward-form-pic').innerHTML = petIcon('form'); $('reward-tails-pic').innerHTML = petIcon('tails');
    rewardKeys();
    show('reward'); $('reward-title').focus();
  }
  function rewardKeys() {
    $('reward-form-keys').textContent = keyText('form') + ' to transform, ' + keyText('guard') + ' to block, ' + keyText('ult') + ' for the ultimate.';
    $('reward-tails-keys').textContent = 'Also: ' + keyText('jutsu') + ' calls the full-size beast for ' + TAILS_TIME + ' seconds.';
  }
  function takeReward(k) {
    if (screenNow !== 'reward' || !pets.due) return;
    unlockTen(k); sfx('win');
    if (trialOver) { trialOver.fresh = k; endScreen(); } else openPets(backTo.pets || 'title');
  }
  $('reward-form').addEventListener('click', function () { takeReward('form'); });
  $('reward-tails').addEventListener('click', function () { takeReward('tails'); });
  function loseTrial() {
    if (trialOver) return;
    var f = enemies.filter(function (e) { return e.trial; }), e = f[Math.floor(Math.random() * f.length)];
    trialOver = { win: false, t: 3.4, shown: false };
    clearHostile();
    if (e) say(e.type, 'lose', true);
  }
  function trialTick(dt) {
    speechTick(dt);
    if (sceneNext && !trialOver) { var fn = sceneNext; sceneNext = null; fn(); return; }
    if (!trialOver || trialOver.shown) return;
    trialOver.t -= dt;
    if (trialOver.t > 0) return;
    trialOver.shown = true;
    paused = true; speech = null; releaseInput(); setCraftOpen(false);
    if (trialOver.fresh === 'choose') openReward(); else endScreen();
  }
  function endScreen() {
    var T = TRIALS[world.trial], P = PETS[T.pet], win = trialOver.win, got = trialOver.fresh, duo = world.trial === 'duo', more = duo && got && !(tenOwned('form') && tenOwned('tails')) ? ' Beat them again, in a harder Rematch, for the other reward.' : '';
    $('trialend-title').textContent = win ? 'TRIAL WON' : 'TRIAL LOST'; $('trialend-title').className = win ? '' : 'red';
    $('trialend-pic').innerHTML = petIcon(!win ? T.foes[0] : got === 'form' ? 'form' : T.pet);
    $('trialend-text').textContent = !win ? 'You lose nothing. ' + (trialReturn ? 'Your own world is exactly as you left it.' : 'Try other gear, or try again.')
      : got === 'form' ? 'Ten-Tails Jinchuriki Mode is yours now, in every world. Press ' + keyText('form') + ' to transform, hold ' + keyText('guard') + ' to block, and press ' + keyText('ult') + ' to spend all six orbs on one big blast.' + more
      : got ? P.name + ' is yours now, in every world. ' + (T.pet === 'tails' ? 'Equip it and it follows you. Press ' + keyText('jutsu') + ' to call the full-size beast.' : 'Equip it to bring it along.') + more : 'You have beaten ' + T.name + ' again.';
    $('trialend-equip').hidden = !win || got === 'form' || pets.on === T.pet || pets.owned.indexOf(T.pet) < 0;
    $('trialend-again').textContent = duo && world.rematch || win && duo ? 'Rematch' : 'Fight again';
    $('trialend-equip').textContent = 'Equip ' + P.name;
    show('trialend');
    refreshTailsBtn();
    $(win ? 'trialend-leave' : 'trialend-again').focus();
  }
  function leaveTrial() {
    var id = trialReturn;
    trialReturn = null; trialOver = null; scene = null; sceneNext = null; speech = null;
    running = false; paused = true; world = null; enemies = []; shots = []; myPet = null; beast = null;
    if (id && continueWorld(id) !== false) return;
    openTitle(); openPets('title');
  }

  // ---- drawing
  function drawOrb(x, y, r, alpha) {
    x = Math.round(x); y = Math.round(y);
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(176,74,255,0.5)'; g.fillRect(x - r - 1, y - r, r * 2 + 2, r * 2); g.fillRect(x - r, y - r - 1, r * 2, r * 2 + 2);
    g.fillStyle = '#0c0a14'; g.fillRect(x - r, y - r + 1, r * 2, r * 2 - 2); g.fillRect(x - r + 1, y - r, r * 2 - 2, r * 2);
    g.fillStyle = '#a89ad0'; g.fillRect(x - r + 2, y - r + 1, 2, 1);
    g.globalAlpha = 1;
  }
  // The duo use the frames in bossart.js when they load; otherwise the sprites painted here.
  var duoArt = {};
  function duoFrames(type) {
    var n = TRIALS.duo.foes.indexOf(type), make = n === 0 ? window.BossArt2 : window.BossArt;
    if (n < 0) return [];
    if (duoArt[type]) return duoArt[type];
    duoArt[type] = [];
    try {
      var a = make ? make() : [];
      if (a.length === 8 && a.every(function (c) { return c && c.width > 0 && c.height > 0; })) duoArt[type] = a.map(function (c) { var k = makeCanvas(c.width, c.height); k.getContext('2d').drawImage(c, 0, 0); return k; });
    } catch (err) { duoArt[type] = []; }
    return duoArt[type];
  }
  function duoFrame(e) {
    if (e.state === 'dash') return e.timer > 0.12 ? 2 : 6;                                  // the lunge, then the cut
    if (e.state === 'in' || e.state === 'out' || e.state === 'lift') return 5;
    if (e.state === 'smash') return 6;
    if (e.state === 'spent') return 4;
    if (e.state === 'meteor') return 7;
    if (e.state === 'beam') return e.timer < BEAM_LIVE ? 6 : 5;
    if (e.state === 'orbs' || e.state === 'rain') return 7;
    if (e.state === 'volley') return e.timer > 0.21 ? 5 : 6;                                // gathers, then fires
    if (e.state === 'ring') return e.timer > 0.46 ? 6 : 5;
    if (e.vy < -90) return 3;
    if (e.vy > 130) return 4;
    if (e.type === TRIALS.duo.foes[0] && e.vx * e.face > 80) return 2;
    return Math.floor(e.anim * 2) % 2;
  }
  function drawFoe(e, ox, oy) {
    var big = e.type === 'thragg' || e.type === 'sukuna', tex = e.type === 'thragg' ? ART.thragg[e.state === 'dash' ? 2 : e.state === 'rise' || e.state === 'drop' ? 3 : Math.floor(e.anim * 3) % 2] : e.type === 'sukuna' ? ART.sukuna[e.pose | 0] : FOE_TEX[e.type];
    var own = duoFrames(e.type)[duoFrame(e)] || null;
    if (own) tex = own;
    var cx = Math.round(e.x + e.w / 2 - ox), cy = Math.round(e.y + e.h / 2 - oy), low = big ? e.h / 2 - tex.height / 2 + 2 : 0, gy = cy - Math.round(e.h * 0.4), i;      // low: feet at the bottom of the box
    if (own) low = tex.height / 2 - 50;                    // his chest on the middle of the box
    function stamp(x, y) { if (own) y = Math.min(y, ARENA_FLOOR - oy - 34); g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate((e.lean || 0) * (own ? 0.2 : 1)); if (e.face < 0) g.scale(-1, 1); g.drawImage(tex, -(tex.width >> 1), Math.round(low - tex.height / 2)); g.restore(); }
    if (!big) for (i = 0; i < 6; i++) {                    // the orbs hang in a slow ring behind him, never in front
      var oa = e.anim * 0.5 + i * Math.PI / 3, oyc = own ? Math.min(cy, ARENA_FLOOR - oy - 34) - 10 : cy - 6;
      drawOrb(cx + Math.cos(oa) * (own ? 38 : 25), oyc + Math.sin(oa) * (own ? 33 : 22), own ? 4 : 3, e.fade);
    }
    if (e.flash > 0) g.filter = 'brightness(2.2)';
    else if (e.rage || e.phase === 3) g.filter = 'saturate(1.5) brightness(1.12)';
    if (e.state === 'beam') drawBeamSweep(e, cx, cy, oy);
    if (e.state === 'dash' || e.state === 'rush' || e.state === 'smash') { g.globalAlpha = 0.25 * e.fade; for (i = 1; i < 4; i++) stamp(cx - e.vx * 0.02 * i, cy - e.vy * 0.02 * i); }
    g.globalAlpha = e.fade;
    stamp(cx, cy + (e.type === 'sukuna' ? 0 : Math.round(Math.sin(e.anim * 3) * 2)));
    g.filter = 'none'; g.globalAlpha = 1;
    if (e.state === 'aim' || e.state === 'rush0') { g.fillStyle = '#ffffff'; var gl = Math.round(6 * Math.abs(Math.sin(e.anim * 20))); g.fillRect(cx + e.face * 5 - gl, gy, gl * 2 + 1, 1); g.fillRect(cx + e.face * 5, gy - gl, 1, gl * 2 + 1); }
    if (e.fourT > 0) { g.globalAlpha = e.fourT / 0.28; for (i = 0; i < 4; i++) [['#7a0a1c', 8], ['#ff4a6a', 5], ['#ffffff', 2]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.arc(cx + e.face * 6, cy - 22 + i * 15, 52 - i * 4, e.face > 0 ? -0.9 : Math.PI - 0.7, e.face > 0 ? 0.7 : Math.PI + 0.9); g.stroke(); }); g.globalAlpha = 1; }
  }
  function drawHostile(a, x, y) {
    if (a.type === 'meteor') { drawMeteor(a, x, y); return; }
    if (a.type === 'orb') drawOrb(x, y, 5, 1);
    else if (a.type === 'slash' || a.type === 'column' || a.type === 'flame' || a.type === 'flamearrow' || a.type === 'crescent') drawHazard(a, x, y);
    else if (a.type === 'bolt') { g.fillStyle = 'rgba(255,90,80,0.45)'; g.fillRect(x - 5, y - 5, 10, 10); g.fillStyle = '#ff8a7a'; g.fillRect(x - 3, y - 3, 6, 6); g.fillStyle = '#ffffff'; g.fillRect(x - 1, y - 1, 2, 2); }
    else if (a.type === 'wave') { for (var i = 0; i < 3; i++) { g.fillStyle = ['#b9b9c6', '#ffd8a0', '#ffffff'][i]; g.fillRect(x - 8 + i * 4, y + 8 - (16 - i * 4), 6, 16 - i * 4); } }
    else { g.save(); g.translate(x, y); g.rotate(a.spin); g.fillStyle = '#3a3030'; g.fillRect(-9, -9, 18, 18); g.fillStyle = '#7a6a5e'; g.fillRect(-8, -8, 16, 16); g.fillStyle = '#a89684'; g.fillRect(-8, -8, 10, 4); g.fillStyle = '#5a4c44'; g.fillRect(0, 2, 6, 5); g.restore(); }
  }
  // Scenery between the sky and the arena: three wide pixel-art strips per arena, painted once and scrolled at their own
  // speed, with a few moving specks in between. Each strip repeats after SCN_W pixels and stands on the arena floor.
  var SCN_W = 960, SCN_H = 250, scenery = null;
  function sceneStrip(seed, fn) {
    var c = makeCanvas(SCN_W, SCN_H), q = c.getContext('2d'), n = 0;
    fn(function (x, y, w, h, col) {                        // wraps around the seam
      q.fillStyle = col; x = ((Math.round(x) % SCN_W) + SCN_W) % SCN_W; y = Math.round(y); w = Math.round(w); h = Math.round(h);
      q.fillRect(x, y, w, h); if (x + w > SCN_W) q.fillRect(x - SCN_W, y, w, h);
    }, function (m) { return hash2(++n, seed) % m; });
    return c;
  }
  function hills(R, rnd, base, amp, sharp, cols) {         // cols: rim, body, shade
    var A = 2 + rnd(3), B = 7 + rnd(4), C = 19 + rnd(8), x, h, u;
    for (x = 0; x < SCN_W; x++) {
      u = x / SCN_W * Math.PI * 2;
      h = sharp ? 1 - Math.abs(Math.sin(u * A / 2 * 2)) * 0.5 - Math.abs(Math.sin(u * B)) * 0.35 - Math.abs(Math.sin(u * C)) * 0.15 : 0.5 + Math.sin(u * A) * 0.28 + Math.sin(u * B + 1) * 0.15 + Math.sin(u * C) * 0.05;
      h = Math.round(base + amp * h);
      R(x, SCN_H - h, 1, h, cols[1]); R(x, SCN_H - h, 1, 2, cols[0]);
      for (var k = 0; k < 4; k++) R(x, SCN_H - h + 5 + rnd(Math.max(6, h - 6)), 1, 2 + rnd(5), cols[2]);
    }
  }
  function pine(R, x, h, col, rim) {
    var y = SCN_H - h, i, w;
    R(x - 1, y, 2, h, col);
    for (i = 3; i < h - 6; i++) { w = 2 + (i % 9) * 0.8 + i * 0.12; R(x - w, y + i, w * 2, 1, col); if (i % 9 === 8) R(x - w, y + i, w * 0.7, 1, rim); }
  }
  function hall(R, x, tiers, col, rim, lit) {              // a tiered hall with curved eaves
    var y = SCN_H, w = 26 + tiers * 9, i, j;
    for (i = 0; i < tiers; i++) {
      R(x - w / 2, y - 24, w, 24, col);
      for (j = -w / 2 + 5; j < w / 2 - 5; j += 9) { R(x + j, y - 16, 4, 8, lit); R(x + j + 2, y - 16, 1, 8, col); }
      for (j = 0; j < 9; j++) R(x - w / 2 - 12 + j * 1.6, y - 25 - j, w + 24 - j * 3.2, 1, j ? col : rim);
      R(x - w / 2 - 14, y - 28, 3, 3, rim); R(x + w / 2 + 11, y - 28, 3, 3, rim);
      y -= 33; w -= 12;
    }
    R(x - 1, y - 10, 2, 11, rim);
  }
  function buildScenery(kind) {
    var n = Object.keys(TRIALS).indexOf(kind), L = [], i;
    if (n === 0) {                                         // a ruined city under a broken world
      L.push(sceneStrip(11, function (R, r) { hills(R, r, 70, 120, true, ['#8a3a3a', '#48171f', '#3a1119']); }));
      L.push(sceneStrip(12, function (R, r) {
        for (var i = 0; i < 24; i++) {
          var x = i * 40 + r(14), w = 18 + r(18), h = 50 + r(95), y = SCN_H - h, j, k;
          R(x, y, w, h, '#2e1017'); R(x, y, 1, h, '#5c2429');
          for (j = 0; j < w; j += 3) { k = r(11); R(x + j, y - k, 3, k, '#2e1017'); }            // broken tops
          for (j = y + 8; j < SCN_H - 6; j += 9) for (k = 4; k < w - 4; k += 6) if (r(5) === 0) R(x + k, j, 2, 3, r(3) ? '#c8602c' : '#ffb45a'); else if (r(3) === 0) R(x + k, j, 2, 3, '#1e090e');
        }
      }));
      L.push(sceneStrip(13, function (R, r) {
        hills(R, r, 8, 22, false, ['#4a1c22', '#1c0a10', '#26101a']);
        for (var i = 0; i < 26; i++) { var x = r(SCN_W), h = 12 + r(34), lean = r(2) ? 1 : -1; for (var j = 0; j < h; j++) R(x + lean * j * 0.4, SCN_H - 12 - j, 7 - j / h * 3, 1, j > h - 3 ? '#6a2a2c' : '#1c0a10'); }
      }));
    } else if (n === 1) {                                  // stone spires above a sea of clouds
      L.push(sceneStrip(21, function (R, r) { hills(R, r, 60, 80, false, ['#8a78b4', '#46386c', '#3c3060']); }));
      L.push(sceneStrip(22, function (R, r) {
        for (var i = 0; i < 13; i++) {
          var x = i * 74 + r(30), w = 22 + r(20), h = 70 + r(110), j, k;
          for (j = 0; j < h; j++) { k = w * (j < 8 ? 1 : 0.72 + 0.14 * Math.sin(j * 0.09 + i) + j / h * 0.25); R(x - k / 2, SCN_H - h + j, k, 1, '#2c2348'); R(x - k / 2, SCN_H - h + j, 2, 1, '#54477c'); if (j % 13 === 5) R(x - k / 4, SCN_H - h + j, k / 2, 1, '#221a3a'); }
          R(x - w / 2 - 2, SCN_H - h, w + 4, 2, '#7a6aa6');
          for (j = 0; j < 5; j++) R(x - w / 2 + r(w), SCN_H - h + 2, 1, 6 + r(20), '#4a6a78');            // hanging vines
        }
      }));
      L.push(sceneStrip(23, function (R, r) {
        for (var i = 0; i < 46; i++) { var x = r(SCN_W), w = 40 + r(70), y = SCN_H - 8 - r(34), j; for (j = 0; j < 9; j++) R(x + j * j * 0.5, y - j, w - j * j, 1, j > 6 ? '#b8a8d8' : j > 3 ? '#7c6ca6' : '#584a82'); R(x, y, w, SCN_H - y, '#41356a'); }
      }));
    } else {                                               // a mountain temple town in the pines
      L.push(sceneStrip(31, function (R, r) { hills(R, r, 80, 100, true, ['#8a2436', '#3c0c1a', '#300914']); }));
      L.push(sceneStrip(32, function (R, r) {
        hills(R, r, 30, 24, false, ['#3a0e1a', '#260812', '#1e060e']);
        for (var i = 0; i < 6; i++) hall(R, 70 + i * 160 + r(40), 2 + i % 3, '#22080f', '#7a2030', '#e08a3a');
        for (i = 0; i < 34; i++) pine(R, i * 28 + r(16), 44 + r(40), '#1e0810', '#4e1626');
      }));
      L.push(sceneStrip(33, function (R, r) {
        for (var i = 0; i < SCN_W; i += 12) { R(i, SCN_H - 20, 3, 20, '#14060c'); R(i, SCN_H - 20, 3, 1, '#5a1c28'); }
        R(0, SCN_H - 15, SCN_W, 2, '#14060c'); R(0, SCN_H - 7, SCN_W, 2, '#14060c');
        for (i = 0; i < 8; i++) { var x = i * 120 + 50; R(x - 3, SCN_H - 30, 6, 30, '#1a0a10'); R(x - 8, SCN_H - 42, 16, 12, '#1a0a10'); R(x - 5, SCN_H - 40, 10, 8, '#ffb45a'); R(x - 1, SCN_H - 40, 2, 8, '#1a0a10'); R(x - 11, SCN_H - 45, 22, 3, '#5a1c28'); R(x - 6, SCN_H - 48, 12, 3, '#1a0a10'); }
      }));
    }
    for (i = 0; i < L.length; i++) L[i] = { c: L[i], par: [0.12, 0.28, 0.5][i], lift: [26, 12, 0][i] };
    return { kind: kind, n: n, L: L };
  }
  function drawScenery(ox, oy) {
    if (!scenery || scenery.kind !== world.trial) scenery = buildScenery(world.trial);
    var S = scenery, fy = ARENA_FLOOR - oy, i, x, y, t = gameTime, u;
    for (i = 0; i < S.L.length; i++) {
      var l = S.L[i], sh = ox * l.par + (S.n === 1 && i === 2 ? t * 6 : 0);
      y = Math.round(fy - SCN_H - l.lift * clamp(fy / bufH, 0, 1));
      for (x = -Math.round(((sh % SCN_W) + SCN_W) % SCN_W); x < bufW; x += SCN_W) g.drawImage(l.c, x, y);
      if (l.lift) { g.fillStyle = S.n === 1 ? '#41356a' : '#1c0a10'; g.fillRect(0, y + SCN_H, bufW, Math.max(0, bufH - y - SCN_H)); }
      if (i === 0 && S.n === 0) for (u = 0; u < 9; u++) {                                        // rubble adrift
        var rw = 8 + hash2(u, 5) % 18, rx = ((hash2(u, 6) % 1200 - ox * 0.2 + t * 3) % (bufW + 60) + bufW + 60) % (bufW + 60) - 30, ry = fy - 130 - hash2(u, 7) % 110 + Math.sin(t * 0.7 + u) * 4;
        g.fillStyle = '#34121a'; g.fillRect(Math.round(rx), Math.round(ry), rw, 5); g.fillRect(Math.round(rx + 3), Math.round(ry + 5), rw - 6, 4);
        g.fillStyle = '#8a3a3a'; g.fillRect(Math.round(rx), Math.round(ry), rw, 1);
      }
    }
    for (i = 0; i < 34; i++) {                             // embers rise, motes drift, leaves fall
      var sp = 8 + hash2(i, 8) % 14, p = (hash2(i, 9) % 300 + t * sp) % 260;
      x = ((hash2(i, 10) % 1600 - ox * 0.4 + Math.sin(t * 0.8 + i) * 12 + (S.n === 2 ? -t * 14 : 0)) % bufW + bufW) % bufW;
      y = S.n === 2 ? fy - 260 + p : fy - p;
      g.globalAlpha = S.n === 1 ? 0.35 + 0.3 * Math.sin(t * 2 + i) : 0.75 * (1 - p / 280);
      g.fillStyle = S.n === 0 ? (i % 3 ? '#ff8a3a' : '#ffd27a') : S.n === 1 ? '#e4dcf0' : i % 3 ? '#c83248' : '#8a1c30';
      g.fillRect(Math.round(x), Math.round(y), S.n === 2 ? 2 + (Math.sin(t * 4 + i) > 0 ? 1 : 0) : 1, S.n === 2 ? 1 : 1 + i % 2);
    }
    g.globalAlpha = 1;
  }
  // The sky over the arena: a broken planet for Thragg, a huge pale ringed moon for the other two. Painted once per size.
  var trialSky = null;
  function drawTrialSky(ox, oy) {
    var key = world.trial + bufW + 'x' + bufH;
    if (!trialSky || trialSky.key !== key) {
      var T = world.trial === 'thragg', Q = world.trial === 'sukuna', c = makeCanvas(bufW, bufH), q = c.getContext('2d'), grad = q.createLinearGradient(0, 0, 0, bufH), i, mx = Math.round(bufW * 0.7), my = Math.round(bufH * 0.3), R = Math.round(Math.min(bufW, bufH) * 0.2);
      grad.addColorStop(0, Q ? '#080308' : T ? '#12060c' : '#0c0a1c'); grad.addColorStop(1, Q ? '#7a1224' : T ? '#6a1c22' : '#4a3a72');
      q.fillStyle = grad; q.fillRect(0, 0, bufW, bufH);
      for (i = 0; i < 90; i++) { q.fillStyle = 'rgba(255,255,255,' + (0.25 + hash2(i, 3) % 60 / 100) + ')'; q.fillRect(hash2(i, 1) % bufW, hash2(i, 2) % Math.round(bufH * 0.8), 1, 1); }
      q.fillStyle = Q ? '#c81e34' : T ? '#8a3a34' : '#e4dcf0'; q.beginPath(); q.arc(mx, my, R, 0, Math.PI * 2); q.fill();
      if (Q) {                                             // an eclipse over the gate of a shrine
        q.fillStyle = '#0a0408'; q.beginPath(); q.arc(mx - R * 0.1, my, R * 0.9, 0, Math.PI * 2); q.fill();
        q.fillStyle = '#1c0810'; var px = Math.round(bufW * 0.2), pw = Math.round(bufW * 0.2), py = Math.round(bufH * 0.36), u = Math.max(4, Math.round(bufW / 90));
        q.fillRect(px, py, u * 2, bufH); q.fillRect(px + pw, py, u * 2, bufH); q.fillRect(px - u * 3, py + u * 4, pw + u * 8, u);
        for (i = 0; i < 12; i++) q.fillRect(px - u * 5 - (5 - Math.min(5, i)), py - u - i, pw + u * 12 + (5 - Math.min(5, i)) * 2, 1);
      } else if (T) {
        q.save(); q.beginPath(); q.arc(mx, my, R, 0, Math.PI * 2); q.clip(); q.fillStyle = '#5a2226'; q.beginPath(); q.arc(mx + R * 0.3, my + R * 0.25, R * 0.95, 0, Math.PI * 2); q.fill(); q.restore();
        q.fillStyle = '#1c0a10'; for (i = 0; i < 8; i++) q.fillRect(Math.round(mx + R * 0.15 + i * 3 - (i % 2) * 7), Math.round(my - R + i * R / 3.8), 6, Math.ceil(R / 3.4));      // the crack
        q.fillStyle = '#8a3a34'; for (i = 0; i < 7; i++) q.fillRect(Math.round(mx + R * 1.15 + i * 8), Math.round(my - R * 0.5 + (i * 37 % 44)), 3 + i % 4, 3 + i % 3);
      } else {
        q.strokeStyle = '#b8a8d0'; q.lineWidth = 2; for (i = 1; i < 4; i++) { q.beginPath(); q.arc(mx, my, R * i / 4, 0, Math.PI * 2); q.stroke(); }
        q.fillStyle = '#8a7aa8'; for (i = 0; i < 6; i++) q.fillRect(Math.round(mx + Math.cos(i * 1.05) * R / 2 - 2), Math.round(my + Math.sin(i * 1.05) * R / 2 - 2), 4, 4);
      }
      trialSky = { key: key, c: c, ridge: Q ? '#180610' : T ? '#2a0e14' : '#1e1834' };
    }
    g.drawImage(trialSky.c, 0, 0);
    drawScenery(ox, oy);
  }

  // ===================================================================
  // Screens: title, create, loading, pause, death
  // ===================================================================
  var SCREENS = ['title', 'create', 'loading', 'menu', 'dead', 'mp', 'netmsg', 'import', 'worlds', 'workshop', 'settings', 'pets', 'gear', 'trialend', 'reward', 'ach', 'beasts'], screenNow = 'title';
  function show(id) {
    screenNow = id;
    SCREENS.forEach(function (s) { $(s).classList.toggle('show', s === id); });
    $('hud-settings').hidden = !running || !!id;
  }
  function tagHtml(list) { return '<span class="wtag' + (list.length ? '' : ' vanilla') + '">' + esc(addonTag(list)) + '</span>'; }

  function refreshTitle() {
    var all = listWorlds(), sum = all[0], btn = $('btn-continue');
    btn.hidden = $('btn-worlds').hidden = !sum;
    $('btn-import').hidden = !!sum;                         // with worlds, it lives on the worlds screen
    if (sum) {
      $('continue-info').innerHTML = esc(worldLine(sum)) + ' ' + tagHtml(sum.addons) + (sum.cheats ? ' <span class="badge">[CHEATS]</span>' : '');
      $('worlds-info').textContent = all.length + (all.length === 1 ? ' world' : ' worlds');
    }
  }
  function openTitle() {
    if (isHost()) { saveGame(); stopHosting(); }
    else if (isClient()) leaveGame();
    net.hostAfter = false;
    running = false; paused = true;
    scene = null; sceneNext = null; speech = null; trialOver = null; trialReturn = null;
    if (world && world.trial) { world = null; enemies = []; }
    setCraftOpen(false);
    closeChest(); closeShop(); closeCheats();
    refreshTitle();
    show('title');
    ($('btn-continue').hidden ? $('btn-create') : $('btn-continue')).focus();
  }

  // ---- World list. hosting: picking a world also opens a room for it.
  var worldsHosting = false, sureId = null;
  function openWorlds(hosting) {
    worldsHosting = hosting === true; sureId = null;
    $('worlds-title').textContent = worldsHosting ? 'HOST A WORLD' : 'MY WORLDS';
    renderWorlds();
    show('worlds');
    var first = $('worlds-list').querySelector('button');
    (first || $('worlds-new')).focus();
  }
  function renderWorlds() {
    var all = listWorlds(), used = 0, i;
    $('worlds-list').innerHTML = all.map(function (m) {
      return '<div class="world-card" data-id="' + esc(m.id) + '"><div><span class="name">' + esc(m.name) + '</span>' + tagHtml(m.addons) + (m.cheats ? ' <span class="badge">[CHEATS]</span>' : '') +
        '<div class="meta">' + SIZES[m.size].label + ' &middot; ' + DIFFICULTY[m.difficulty].label + ' &middot; Day ' + (m.day | 0) + '</div></div>' +
        '<div class="acts"><button type="button" class="primary" data-act="play">' + (worldsHosting ? 'Host' : 'Play') + '</button>' +
        (worldsHosting ? '' : '<button type="button" data-act="save" title="Save this world as a file">Download</button>') +
        '<button type="button" class="del' + (sureId === m.id ? ' sure' : '') + '" data-act="del">' + (sureId === m.id ? 'Really delete?' : 'Delete') + '</button></div></div>';
    }).join('') || '<p class="empty">No worlds yet.</p>';
    try { for (i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); used += k.length + localStorage.getItem(k).length; } } catch (e) {}
    $('worlds-space').textContent = 'Storage used in this browser: about ' + Math.min(100, Math.round(used / 5200000 * 100)) + '%' + (used > 4000000 ? '. Download and delete worlds you don\'t play to make room.' : '.');
  }
  $('worlds-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var id = b.closest('[data-id]').getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'play') { net.hostAfter = worldsHosting; continueWorld(id); return; }
    if (act === 'save') { downloadWorld(id); return; }
    if (sureId !== id) { sureId = id; renderWorlds(); var again = $('worlds-list').querySelector('.sure'); if (again) again.focus(); return; }
    deleteWorld(id); sureId = null;
    renderWorlds();
  });
  $('worlds-new').addEventListener('click', function () { net.hostAfter = worldsHosting; openCreate(); });
  $('worlds-back').addEventListener('click', function () { if (worldsHosting) openMp(); else openTitle(); });
  $('btn-worlds').addEventListener('click', function () { openWorlds(); });

  // ---- Workshop and Settings open over the title, the creation form or the pause menu, and go back there.
  var backTo = { workshop: 'title', settings: 'title', pets: 'title', gear: 'pets', ach: 'title', beasts: 'title' };
  function goBack(from) {
    var to = backTo[from];
    if (to === 'title') openTitle(); else if (to === 'create') { refreshCreate(); show('create'); } else if (to === 'game') setPaused(false); else show(to);
  }
  function openWorkshop(back) { backTo.workshop = back; renderWorkshop(); show('workshop'); $('workshop-back').focus(); }
  function renderWorkshop() {
    var b = bank();
    $('bank-coins').textContent = b.coins;
    $('addons').innerHTML = ADDON_ORDER.map(function (k) {
      var A = ADDONS[k], got = b.owned.indexOf(k) >= 0, on = b.on.indexOf(k) >= 0;
      return '<div class="addon' + (on ? ' on' : '') + '"><div><b>' + esc(A.name) + '</b>' + (got ? '' : '<span class="price">' + A.price + ' coins</span>') + '<p>' + esc(A.desc) + '</p></div>' +
        (got ? '<button type="button" data-addon="' + k + '" aria-pressed="' + on + '" aria-label="' + esc(A.name) + '">' + (on ? 'On' : 'Off') + '</button>'
             : '<button type="button" data-addon="' + k + '"' + (b.coins >= A.price ? '' : ' disabled') + '>' + (b.coins >= A.price ? 'Unlock' : 'Need ' + (A.price - b.coins)) + '</button>') + '</div>';
    }).join('');
    var wp = $('workshop-world');
    wp.hidden = !running;
    if (running) wp.textContent = 'This world: ' + addonTag(world.addons) + '. It stays that way whatever you change here.';
  }
  function toggleAddon(k) {                                 // buy it, or switch it on / off for worlds made from now on
    var b = bank(), i = b.on.indexOf(k), fresh = false;
    if (!ADDONS[k]) return false;
    if (b.owned.indexOf(k) < 0) {
      if (b.coins < ADDONS[k].price) return false;
      b.coins -= ADDONS[k].price; b.owned.push(k); b.on.push(k); fresh = true;
    } else if (i >= 0) b.on.splice(i, 1); else b.on.push(k);
    if (!saveBank(b)) return false;
    if (fresh) { award('addon', true); if (b.owned.length === ADDON_ORDER.length) award('addons', true); }
    sfx(i >= 0 ? 'place' : 'craft');
    renderWorkshop();
    return true;
  }
  $('addons').addEventListener('click', function (e) {
    var b = e.target.closest('[data-addon]');
    if (!b || b.disabled) return;
    var k = b.getAttribute('data-addon');
    toggleAddon(k);
    var n = $('addons').querySelector('[data-addon="' + k + '"]'); if (n) n.focus();
  });
  $('workshop-back').addEventListener('click', function () { goBack('workshop'); });
  $('btn-workshop').addEventListener('click', function () { openWorkshop('title'); });
  $('menu-workshop').addEventListener('click', function () { openWorkshop('menu'); });
  $('create-workshop').addEventListener('click', function () { openWorkshop('create'); });

  var LOOK_ROWS = [['Skin', 'skin'], ['Hair color', 'hair'], ['Hair style', 'style'], ['Clothing', 'cloth']];
  function openSettings(back, tab) { backTo.settings = back; showTab(tab || 'game'); renderSettings(); show('settings'); $('settings-back').focus(); }
  function renderSettings() {
    $('set-mute').setAttribute('aria-pressed', muted); $('set-mute').textContent = (muted ? 'Sound is off (' : 'Mute everything (') + keyText('mute') + ')';
    $('zoom-keys').textContent = keyText('out') + ' and ' + keyText('in'); $('set-fps').textContent = 'FPS counter (' + keyText('fps') + ')'; $('hud-settings').title = 'Settings (' + keyText('settings') + ')';
    renderKeys(); renderPadPage(); renderSaves(); renderDesk();
    $('set-sound').value = cfg.sound; $('set-sound-v').textContent = cfg.sound + '%';
    $('set-music').value = cfg.music; $('set-music-v').textContent = cfg.music + '%';
    $('set-map').textContent = 'Map (' + keyText('map') + '): ' + ['off', 'small', 'full'][mapMode]; $('set-map').setAttribute('aria-pressed', mapMode > 0);
    [].forEach.call(document.querySelectorAll('[data-set]'), function (b) { var v = cfg[b.getAttribute('data-set')]; b.setAttribute('aria-pressed', v ? 'true' : 'false'); b.textContent = b.textContent.replace(/: (on|off)$/, '') + (v ? ': on' : ': off'); });
    var b = bank(), got = b.owned.indexOf('features') >= 0, on = b.on.indexOf('features') >= 0, here = running && has('features');
    $('look-box').hidden = !(on || here);
    $('look-note').textContent = here ? 'Shown in this world, to everyone playing in it.'
      : on ? (running ? 'This world was made without Features+, so you wear the default look here. ' : '') + 'Your look shows in worlds made with Features+.'
      : got ? 'Switch Features+ on in the Workshop to change how your character looks.' : 'Unlock Features+ in the Workshop (100 coins) to change hair, skin and clothes.';
    if (on || here) renderLook();
  }
  function renderLook() {
    $('look-rows').innerHTML = LOOK_ROWS.map(function (r, i) {
      return '<div class="look-row"><span>' + r[0] + '</span><button type="button" data-look="' + i + '" data-by="-1" aria-label="Previous ' + r[0].toLowerCase() + '">&#9664;</button><b>' + LOOKS[r[1]][look[i]][0] + '</b><button type="button" data-look="' + i + '" data-by="1" aria-label="Next ' + r[0].toLowerCase() + '">&#9654;</button></div>';
    }).join('') + '<button type="button" class="toggle" data-look="4" data-by="1" aria-pressed="' + !!look[4] + '">Show my accessory: ' + (look[4] ? 'yes' : 'no') + '</button>';
    var c = $('look-preview').getContext('2d'), a = running ? armor() : null, id = running && look[4] ? accId() : null, key = bodyKey((a ? a.outfit : 'none') + (id === 'cloud_boots' ? '_cloud' : ''), look);
    c.clearRect(0, 0, 30, 40);
    c.drawImage(ARMS[key].back, 12, 14); c.drawImage(BODY[key].idle, 5, 2);
    if (id === 'pilot_helmet') c.drawImage(PILOT_TEX, 10, 3); else if (id === 'monika_ribbon') c.drawImage(RIBBON_TEX, 7, 1);
    c.drawImage(ARMS[key].front, 14, 14);
  }
  $('look-rows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-look]');
    if (!b) return;
    var i = +b.getAttribute('data-look'), n = i === 4 ? 2 : LOOKS[LOOK_ROWS[i][1]].length, by = b.getAttribute('data-by');
    look[i] = (look[i] + +by + n) % n;
    writeJson(LOOK_KEY, look);
    renderLook();
    var again = $('look-rows').querySelector('[data-look="' + i + '"][data-by="' + by + '"]'); if (again) again.focus();
  });
  // ---- Controller page
  var PAD_ROWS = [['left', 'Move, steer in flight (D-pad too)'], ['aim', 'Aim'], ['jump', 'Jump, rise'], ['dash', 'Dash (The Shinobi Way)'], ['hook', 'Grappling Hook'], ['use', 'Open, talk, launch'], ['craft', 'Crafting + items'],
    ['primary', 'Use, mine, attack, cast'], ['secondary', 'Place, open, drink'], ['guard', 'Block, when transformed'], ['prev', 'Hotbar left'], ['next', 'Hotbar right'],
    ['form', 'Ten-Tails Jinchuriki Mode'], ['ult', 'Ten-Tails Ultimate'], ['map', 'Map'], ['menu', 'Pause'], ['heal', 'Quick heal'], ['jutsu', '10 Tails Jutsu'], ['tele', 'Teleport Potion'], ['out', 'Zoom out'], ['in', 'Zoom in']];
  function renderPadPage() {
    var I = pad ? pad.info() : null, dash = !!world && has('shinobi'), ps = I && I.style === 'ps';
    $('pad-status').textContent = I && I.index >= 0 ? I.name + (I.active ? ' is in use.' : ' is connected. Press a button to use it.') : 'No controller found. Plug one in or pair it, then press any button.';
    $('pad-prompts').textContent = 'Button prompts: ' + { auto: 'automatic', xbox: 'Xbox', ps: 'PlayStation', keyboard: 'keyboard' }[cfg.prompts];
    $('pad-dead').value = cfg.deadzone; $('pad-dead-v').textContent = cfg.deadzone + '%';
    var B = { dash: dash ? [1] : null, hook: dash ? [8, 1] : [1] };
    $('pad-list').innerHTML = !pad ? '' : PAD_ROWS.map(function (r) {
      var b = B.hasOwnProperty(r[0]) ? B[r[0]] : pad.MAP[r[0]];
      return b ? '<div class="key-row"><span>' + r[1] + '</span>' + b.map(pad.glyph).join('<i>+</i>') + '</div>' : '';
    }).join('');
    $('pad-style-note').textContent = 'In menus: ' + (ps ? 'Cross selects, Circle goes back, L1 and R1 switch tabs' : 'A selects, B goes back, LB and RB switch tabs') + ', and the right stick scrolls. Choosing a text box opens an on-screen keyboard. Where the game says right-click, use ' + (ps ? 'L2' : 'LT') + '.';
  }
  $('pad-prompts').addEventListener('click', function () { cfg.prompts = PROMPTS[(PROMPTS.indexOf(cfg.prompts) + 1) % PROMPTS.length]; saveCfg(); renderSettings(); });
  $('pad-dead').addEventListener('input', function (e) { cfg.deadzone = +e.target.value; saveCfg(); $('pad-dead-v').textContent = cfg.deadzone + '%'; });

  // ---- Settings tabs, and the key list
  var setTab = 'game', rebind = null;
  function showTab(t) {
    setTab = t; rebind = null;
    [].forEach.call(document.querySelectorAll('[data-tab]'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === t); });
    [].forEach.call(document.querySelectorAll('[data-page]'), function (d) { d.hidden = d.getAttribute('data-page') !== t; });
    if (t === 'keys') { keyNote(''); renderKeys(); }
    if (t === 'saves') { pendingBackup = null; $('restore-box').hidden = true; saveNote(''); renderSaves(); }
  }
  function keyNote(t, bad) { $('keys-note').textContent = t || 'Click a key, then press the new one. Backspace clears it, Escape cancels.'; $('keys-note').className = 'note' + (bad ? ' bad' : ''); }
  function renderKeys() {
    $('keys-list').innerHTML = KEY_ORDER.map(function (a) {
      var h = '<div class="key-row"><span>' + esc(KEYS[a][0]) + '</span>', n = Math.min(3, Math.max(2, binds[a].length));
      for (var i = 0; i < n; i++) { var on = rebind && rebind.a === a && rebind.i === i; h += '<button type="button" data-key="' + a + '" data-i="' + i + '" class="' + (on ? 'wait' : binds[a][i] ? '' : 'none') + '" aria-label="' + esc(KEYS[a][0]) + ', key ' + (i + 1) + '">' + (on ? '...' : binds[a][i] ? esc(keyName(binds[a][i])) : '+') + '</button>'; }
      return h + '</div>';
    }).join('');
  }
  function takeKey(code) {
    var r = rebind, was;
    rebind = null;
    if (code === 'Escape') keyNote('');
    else if (code === 'Backspace' || code === 'Delete') { binds[r.a].splice(r.i, 1); keyNote(''); }
    else if (KEY_NO.test(code)) { keyNote('That key can\'t be used here. Pick another one.', true); sfx('deny'); }
    else {
      was = keyAct.hasOwnProperty(code) ? keyAct[code] : '';
      if (was) binds[was].splice(binds[was].indexOf(code), 1);
      r.i = Math.min(r.i, binds[r.a].length);
      binds[r.a][r.i] = code;
      keyNote(was && was !== r.a ? keyName(code) + ' was on "' + KEYS[was][0] + '"' + (binds[was].length ? '' : ', which has no key now') + '.' : 'Saved.', was && was !== r.a && !binds[was].length);
    }
    var now = {}; KEY_ORDER.forEach(function (a) { now[a] = binds[a]; });
    setBinds(now); saveCfg(); releaseInput();
    renderSettings();
    var b = $('keys-list').querySelector('[data-key="' + r.a + '"]'); if (b) b.focus();
  }
  $('keys-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-key]');
    if (!b) return;
    rebind = { a: b.getAttribute('data-key'), i: +b.getAttribute('data-i') };
    keyNote('Press a key for "' + KEYS[rebind.a][0] + '"...');
    renderKeys();
  });
  $('keys-reset').addEventListener('click', function () { rebind = null; setBinds(null); saveCfg(); renderSettings(); keyNote('All keys are back to standard.'); });
  $('set-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) { showTab(b.getAttribute('data-tab')); renderSettings(); } });
  $('set-mute').addEventListener('click', function () { setMuted(!muted); renderSettings(); });
  [['set-sound', 'sound'], ['set-music', 'music']].forEach(function (q) {
    $(q[0]).addEventListener('input', function (e) { cfg[q[1]] = num(+e.target.value, 0, 100, 50); musicT = 0; audio(); saveCfg(); $(q[0] + '-v').textContent = cfg[q[1]] + '%'; });
  });
  $('set-sound').addEventListener('change', function () { sfx('coin'); });
  $('set-map').addEventListener('click', function () { cycleMap(); renderSettings(); });
  [].forEach.call(document.querySelectorAll('[data-set]'), function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-set'); cfg[k] = !cfg[k]; saveCfg(); renderSettings(); }); });
  $('settings-back').addEventListener('click', function () { rebind = null; goBack('settings'); });
  $('menu-keys').addEventListener('click', function () { openSettings('menu', 'keys'); });
  $('btn-settings').addEventListener('click', function () { openSettings('title'); });
  $('menu-settings').addEventListener('click', function () { openSettings('menu'); });
  function hudSettings() { if (!running || player.dead > 0 && diff().permadeath) return; setPaused(true); openSettings('game'); }
  $('hud-settings').addEventListener('click', hudSettings);

  function refreshCreate() {                                // what the Workshop has switched on right now is what the new world gets
    var on = bank().on, plus = on.indexOf('features') >= 0, f = $('create-form'), full = listWorlds().length >= MAX_WORLDS;
    $('create-tag').textContent = addonTag(on); $('create-tag').className = 'wtag' + (on.length ? '' : ' vanilla');
    [].forEach.call(document.querySelectorAll('#create .plus'), function (l) { l.hidden = !plus; });
    if (!plus && f.querySelector('.plus input:checked')) f.querySelector('input[value="medium"]').checked = true;
    $('gen-box').hidden = !plus; $('gen-locked').hidden = plus;
    renderGen();
    $('create-warn').hidden = !full; $('btn-go').disabled = full;
    if (full) $('create-warn').textContent = 'You already have ' + MAX_WORLDS + ' worlds. Delete one first.';
  }
  function openCreate(prefillSeed) {
    if (prefillSeed != null) $('f-seed').value = prefillSeed;
    formGen = cleanGen(null); $('gen-box').open = false; $('f-preset').value = ''; presetNote('');
    refreshCreate();
    show('create');
    $('f-cheats').checked = false;
    $('f-ff').checked = false;
    $('f-nopets').checked = false;
    $('f-name').focus();
    $('f-name').select();
  }

  function seedFromText(text) {
    text = String(text == null ? '' : text).trim();
    if (!text) { var r = Math.floor(Math.random() * 1e9); return { seed: r, text: String(r) }; }
    if (/^\d{1,9}$/.test(text)) return { seed: parseInt(text, 10), text: text };
    return { seed: hashString(text) % 1e9, text: text };
  }

  function createWorld(opts) {
    var addons = cleanAddons(opts.addons || bank().on);
    var size = SIZES[opts.size] && (!SIZES[opts.size].addon || addons.indexOf(SIZES[opts.size].addon) >= 0) ? opts.size : 'medium';
    var difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'classic';
    var sd = seedFromText(opts.seed);
    show('loading');
    $('loading-text').textContent = 'Generating ' + SIZES[size].label.toLowerCase() + ' world…';
    setTimeout(function () {
      W = SIZES[size].w; H = SIZES[size].h;
      world = {
        name: (String(opts.name || '').trim() || 'My World').slice(0, 24),
        seed: sd.seed, seedText: sd.text, size: size, difficulty: difficulty, cheatsEnabled: opts.cheats === true, friendlyFire: opts.ff === true, noPets: opts.noPets === true || undefined,
        time: 1.5 / 24 * DAY_LENGTH, day: 1, addons: addons, jukes: {},
        gen: addons.indexOf('features') >= 0 ? packGen(opts.gen) : undefined
      };
      worldId = newWorldId(); saveWarned = false; elsewhere = null;
      generate(sd.seed);
      inv = {}; hotbar = [null, null, null, null, null, null, null, null, null]; sel = 0; armorEq = null; accEq = null; bedAt = null; pendingSeen = null;
      give('torch', 10, true);
      enemies = []; particles = []; popups = []; boss = null;
      resetPlayer();
      startPlaying();
      if (world.gen) award('custom');
      showToast(difficulty === 'hardcore' ? 'HARDCORE: YOU ONLY GET ONE LIFE' : 'PUNCH A TREE FOR WOOD, THEN PRESS ' + keyText('craft').toUpperCase() + ' TO CRAFT', 4);
      saveGame();
    }, 30);
  }

  function continueWorld(id) {                              // no id: the world played last
    if (typeof id !== 'string') { var newest = listWorlds()[0]; if (!newest) { openTitle(); return; } id = newest.id; }
    show('loading');
    $('loading-text').textContent = 'Loading world…';
    setTimeout(function () {
      if (!loadGame(id)) { openTitle(); return; }
      saveWarned = false;
      enemies = []; particles = []; popups = []; boss = null;
      startPlaying();
      if (upgradedWorld) { showToast('NEW IN THIS WORLD: LAKES, CAVE POOLS AND FISHING', 7); saveGame(); }
    }, 30);
  }

  function startPlaying() {
    cam.ready = false;
    clearChunks();
    closeChest();
    resetMap(pendingSeen); pendingSeen = null;
    hintTime = cfg.hints ? 10 : 0; gameTime = 0; spawnTimer = 3; saveTimer = 20; mine = null;
    hook = null; guardTimer = 1; guardReady = {}; wasInDungeon = false; wasInMine = false; dungeonToastAt = pickHintAt = mineToastAt = -99; allies = []; summonReady = 0;
    scene = null; sceneNext = null; speech = null; myPet = null; beast = null; jukeTime = {};
    shots = []; flashes = []; beams = []; npcs = []; projCd = 0; npcTimer = 10; minerReadyAt = 60;
    cheat = { god: false, fly: false, instant: false };
    closeShop(); closeCheats();
    trip = null; fish = null; waterSet.clear(); rocketT = 0; if (!isClient() && !world.trial) wakeAllWater();
    updateDay(0);
    resize();
    running = true;
    setPaused(false);
    if (net.hostAfter && !online()) { net.hostAfter = false; beginHosting(); }
  }

  function setPaused(v) {
    if (running && v !== paused && gameTime > 0.1) sfx(v ? 'open' : 'shut');
    paused = v;
    if (v && running) {
      show('menu');
      if (saveGame() && desk) { backT = 0; autoBackup(); }
      $('world-info').textContent = world.name + ' · ' + SIZES[world.size].label + ' · ' + DIFFICULTY[world.difficulty].label + (isClient() ? '' : ' · Seed ' + world.seedText) + (dungeonHint() ? ' · ' + dungeonHint() : '') + (world.cheatsEnabled ? ' · [CHEATS]' : '') + (world.noPets ? ' · Pets disabled' : '') + ' · Addons: ' + addonTag(world.addons);
      $('cheats-open').hidden = !cheatsOn();
      $('export').hidden = isClient() || !!world.trial;    // a guest's world belongs to the host
      $('menu-preset').hidden = isClient() || !!world.trial;
      $('menu-workshop').hidden = $('menu-pets').hidden = $('menu-ach').hidden = $('menu-beasts').hidden = !!world.trial;
      $('menu-more').hidden = $('menu-world').hidden = !!world.trial;
      if (world.trial) $('world-info').textContent = 'Trial: ' + world.name + '. ' + (trialReturn ? 'Your own world is saved and waiting.' : '');
      refreshMpBox();
      $('resume').focus();
    } else if (!v) {
      show(null);
    }
    releaseInput();
  }

  $('btn-continue').addEventListener('click', function () { continueWorld(); });
  $('btn-create').addEventListener('click', function () { openCreate(); });
  $('btn-back').addEventListener('click', function () { if (net.hostAfter) openMp(); else openTitle(); });
  $('create-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    createWorld({
      name: $('f-name').value, seed: $('f-seed').value,
      size: form.querySelector('input[name="size"]:checked').value,
      difficulty: form.querySelector('input[name="difficulty"]:checked').value,
      cheats: $('f-cheats').checked,
      ff: $('f-ff').checked,
      noPets: $('f-nopets').checked,
      gen: formGen
    });
  });
  $('resume').addEventListener('click', function () { setPaused(false); });
  $('quit').addEventListener('click', function () { if (world && world.trial) { leaveTrial(); return; } saveGame(); openTitle(); });   // openTitle also stops hosting / leaves
  $('library').addEventListener('click', saveGame);
  $('zoom').addEventListener('input', function (e) { setZoom(parseInt(e.target.value, 10)); });
  $('dead-ok').addEventListener('click', openTitle);
  $('export').addEventListener('click', function () { downloadWorld(); });
  ['btn-import', 'worlds-import'].forEach(function (b) { $(b).addEventListener('click', function () { $('import-file').value = ''; $('import-file').click(); }); });
  $('import-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';                                   // so picking the same file again still counts
    if (!f) return;
    if (f.size > MAX_FILE) { offerImport(''); $('import-text').textContent = 'That file is too big to be an Experimental world.'; return; }
    f.text().then(offerImport, function () { offerImport(''); });
  });
  $('import-go').addEventListener('click', finishImport);
  $('import-cancel').addEventListener('click', function () { importing = null; if (listWorlds().length) openWorlds(); else openTitle(); });
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) $('touch-note').hidden = false;

  // ---- Pets menu (title and pause menu). Trials start from here.
  function petReq(k) {                                     // [ready to act, text]
    if (k === 'ragnar') return [trialReady('thragg'), 'Defeat both world bosses, then beat Thragg. Slime King: ' + (prog.slain.king > 0 ? 'done' : 'not yet') + '. Watcher Eye: ' + (prog.slain.eye > 0 ? 'done' : 'not yet') + '.'];
    if (k === 'mahoraga') return [true, 'No requirements. Pick your gear, then beat Heian-Era Sukuna.'];
    if (k === 'tails') return [trialReady('duo'), trialReady('duo') ? pets.vessel ? 'Win the Rematch against Juubidara & Juubito.' : 'Beat Juubidara & Juubito, both at once, then pick one of two rewards.' : 'Unlock The Shinobi Way in the Workshop first.'];
    var miss = ENEMY_KINDS.filter(function (q) { return !(prog.slain[q] > 0); });
    return [!miss.length && bank().coins >= PETS.reaper.price, miss.length ? 'Defeat one of every standard enemy (' + (ENEMY_KINDS.length - miss.length) + ' of ' + ENEMY_KINDS.length + '). Missing: ' + miss.map(function (q) { return ALLIES[q].name; }).join(', ') + '. Then 100 coins.' : 'All ' + ENEMY_KINDS.length + ' kinds of enemy defeated. Costs 100 Piggy Bank coins.'];
  }
  function formCard() {                                    // not a pet, but won in the same fight
    var got = pets.vessel, ready = trialReady('duo'), t = tenOwned('tails');
    return '<div class="pet' + (got ? '' : ' locked') + '">' + petIcon('form') + '<div><b>Ten-Tails Jinchuriki Mode</b><p>A transformation, not a pet. Press ' + esc(keyText('form')) + ' to change: fly, move and hit 35% harder, throw an orb with every ranged attack, and hold ' + esc(keyText('guard')) + ' to block hits with them. With all six, press ' + esc(keyText('ult')) + ' for one big blast.</p>' +
      (got ? '' : '<p class="req">' + (!ready ? 'Unlock The Shinobi Way in the Workshop first.' : t ? 'Win the Rematch against Juubidara & Juubito.' : 'The other reward for beating Juubidara & Juubito.') + '</p>') + '</div><div class="acts">' +
      (got ? '<button type="button" data-fight="duo">Rematch</button>' : pets.open && ready ? '<button type="button" data-fight="duo">' + (t ? 'Rematch' : 'Fight Juubidara &amp; Juubito') + '</button>' : '') + '</div></div>';
  }
  function renderPets() {
    loadPets();
    var b = bank();
    $('pets-coins').textContent = b.coins;
    $('pets-unlock').hidden = pets.open;
    $('pets-unlock').innerHTML = pets.open ? '' : '<div><b>Unlock Pet Companions</b><p>Pay once and every pet can be earned, in all your worlds. Each one still has its own challenge below.</p></div><button type="button" id="pets-buy" class="primary"' + (b.coins >= PETS_PRICE ? '' : ' disabled') + '>' + (b.coins >= PETS_PRICE ? 'Unlock for ' + PETS_PRICE : 'Need ' + (PETS_PRICE - b.coins) + ' more') + '</button>';
    $('pets-list').classList.toggle('shut', !pets.open);
    $('pets-list').innerHTML = PET_ORDER.map(function (k) {
      var P = PETS[k], got = pets.owned.indexOf(k) >= 0, on = pets.on === k, q = petReq(k), kind = PET_TRIAL[k], act = '';
      if (!pets.open) act = '';
      else if (got) act = '<button type="button" data-equip="' + k + '" aria-pressed="' + on + '" aria-label="' + esc(P.name) + '">' + (on ? 'Equipped' : 'Equip') + '</button>' + (k === 'reaper' ? '' : '<button type="button" data-fight="' + kind + '">' + (k === 'tails' ? 'Rematch' : 'Fight again') + '</button>');
      else if (k === 'reaper') act = '<button type="button" data-buy="reaper"' + (q[0] ? '' : ' disabled') + '>' + (zooCount() < ENEMY_KINDS.length ? 'Locked' : b.coins >= P.price ? 'Hire' : 'Need ' + (P.price - b.coins)) + '</button>';
      else act = '<button type="button" data-fight="' + kind + '"' + (q[0] ? '' : ' disabled') + '>' + (q[0] ? k === 'tails' && pets.vessel ? 'Rematch' : 'Fight ' + esc(k === 'mahoraga' ? 'Sukuna' : TRIALS[kind].name) : 'Locked') + '</button>';
      var lv = petLevel(k), bn = pets.bond[k], lo = BOND_AT[lv - 1], hi = BOND_AT[lv];
      var bar = !got ? '' : '<p class="bond" title="Bond never changes damage or speed"><b>Level ' + lv + '</b><i><u style="width:' + (lv > 4 ? 100 : Math.round((bn - lo) / (hi - lo) * 100)) + '%"></u></i><small>' + (lv > 4 ? 'Max bond' : bn + ' / ' + hi + '. Next: ' + BOND_PERKS[lv]) + '</small></p>' + (lv < PET_FREE_LEVEL ? '<p class="req">Needs a Pet House in the world until level ' + PET_FREE_LEVEL + '.</p>' : '');
      return '<div class="pet' + (on ? ' on' : '') + (got ? '' : ' locked') + '">' + petIcon(k) + '<div><b>' + esc(P.name) + '</b><p>' + esc(P.desc.replace('press G', 'press ' + keyText('jutsu'))) + '</p>' + (got ? '' : '<p class="req">' + esc(q[1]) + '</p>') + bar + '</div><div class="acts">' + act + '</div></div>';
    }).join('') + formCard();
    $('pets-note').textContent = !pets.open ? 'Companions that fight at your side. The whole system is one unlock of ' + PETS_PRICE + ' Piggy Bank coins.' : running && petsOff() ? 'Pets are disabled in this world. They are waiting for you in your other worlds.' : online() ? 'Trials are solo: leave the multiplayer room to fight one. Pets work in multiplayer.' : running && pets.on && !petAllowed(pets.on) ? 'Your pet is waiting: place a Pet House in this world (1 Bed, 2 Cloth, 10 Wood at a workbench).' : 'One pet at a time. Below level ' + PET_FREE_LEVEL + ' it needs a Pet House in the world; after that it follows you anywhere. Levels never change damage or speed.';
  }
  function openPets(back) {
    backTo.pets = back; loadPets();
    if (pets.due) { openReward(); return; }                // won, but the page closed before a reward was picked
    renderPets(); show('pets'); $('pets-back').focus();
  }
  $('pets-list').addEventListener('click', function (e) {
    var b = e.target.closest('button'), k;
    if (!b || b.disabled) return;
    if ((k = b.getAttribute('data-equip'))) { equipPet(pets.on === k ? null : k); sfx(pets.on === 'mahoraga' ? 'wheel' : pets.on ? 'equip' : 'place'); }
    else if (b.getAttribute('data-buy')) { if (buyReaper()) sfx('reap'); else sfx('deny'); k = 'reaper'; }
    else if ((k = b.getAttribute('data-fight'))) { if (pets.open && trialReady(k)) openGear(k, 'pets'); return; }
    renderPets();
    var n = $('pets-list').querySelector('[data-equip="' + k + '"]'); if (n) n.focus();
  });
  // Every button clicks. The ones with a sound of their own play it over this very short one.
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button, summary, input[type=checkbox], input[type=radio]'); if (b && !b.disabled) sfx('click'); }, true);
  $('pets-unlock').addEventListener('click', function (e) { if (!e.target.closest('#pets-buy')) return; if (openPetShop()) sfx('win'); else sfx('deny'); renderPets(); $('pets-back').focus(); });
  $('pets-back').addEventListener('click', function () { goBack('pets'); });
  $('btn-pets').addEventListener('click', function () { openPets('title'); });
  $('menu-pets').addEventListener('click', function () { openPets('menu'); });

  // ---- gear for a trial
  var gearFor = 'thragg';
  function openGear(kind, back) {
    gearFor = kind; backTo.gear = back;
    gear = cleanGear(gear || readJson(LOADOUT_KEY, null));
    loadPets();
    $('gear-title').textContent = (kind === 'duo' && (tenOwned('form') || tenOwned('tails')) ? 'REMATCH VS. ' : 'VS. ') + TRIALS[kind].name.toUpperCase();
    $('gear-pic').innerHTML = TRIALS[kind].foes.map(petIcon).join('');
    gearWarn(online() ? 'Trials are solo. Leave the multiplayer room first.' : '');
    renderGear();
    show('gear');
    $('gear-go').focus();
  }
  function gearWarn(t) { $('gear-warn').hidden = !t; $('gear-warn').textContent = t; }
  function renderGear() {
    [['weapons', 'Weapons'], ['armor', 'Armor'], ['acc', 'Accessory']].forEach(function (s) {
      $('gear-' + s[0]).innerHTML = GEAR[s[0]].filter(gearOpen).map(function (id) {
        var it = ITEMS[id], on = s[0] === 'weapons' ? gear.weapons.indexOf(id) >= 0 : gear[s[0]] === id;
        var n = it.kind === 'armor' ? it.defense + ' defense' : it.kind === 'accessory' ? it.desc : id === 'bomb' ? 'A blast for 45' : (it.damage ? it.damage + ' damage' : '') + (it.mana ? ', ' + it.mana + ' mana' : '');
        return '<button type="button" data-set-gear="' + s[0] + '" data-id="' + id + '" aria-pressed="' + on + '">' + iconImg(id) + '<span><b>' + esc(it.name) + '</b><small>' + esc(n || '') + '</small></span></button>';
      }).join('');
    });
    $('gear-count').textContent = gear.weapons.length + ' of ' + MAX_WEAPONS;
  }
  $('gear').addEventListener('click', function (e) {
    var b = e.target.closest('[data-set-gear]');
    if (!b) return;
    var s = b.getAttribute('data-set-gear'), id = b.getAttribute('data-id'), i = gear.weapons.indexOf(id);
    if (s !== 'weapons') gear[s] = id;
    else if (i >= 0) { if (gear.weapons.length > 1) gear.weapons.splice(i, 1); }
    else if (gear.weapons.length < MAX_WEAPONS) gear.weapons.push(id);
    else { gearWarn('You can carry ' + MAX_WEAPONS + ' weapons. Click one you picked to put it back first.'); sfx('deny'); return; }
    gearWarn('');
    sfx('place');
    renderGear();
    var n = $('gear').querySelector('[data-id="' + id + '"]'); if (n) n.focus();
  });
  $('gear-go').addEventListener('click', function () { var why = startTrial(gearFor); if (why) gearWarn(why); });
  $('gear-back').addEventListener('click', function () { if (backTo.gear === 'trialend') show('trialend'); else openPets(backTo.pets || 'title'); });
  $('trialend-again').addEventListener('click', function () { startTrial(world.trial); });
  $('trialend-gear').addEventListener('click', function () { openGear(world.trial, 'trialend'); });
  $('trialend-leave').addEventListener('click', leaveTrial);
  $('trialend-equip').addEventListener('click', function () { equipPet(TRIALS[world.trial].pet); sfx('equip'); this.hidden = true; $('trialend-leave').focus(); });

  // ---- Achievements screen
  function openAch(back) { backTo.ach = back; renderAch(); show('ach'); $('ach-back').focus(); }
  function renderAch() {
    var n = Object.keys(prog.got).length;
    $('ach-count').textContent = n + ' of ' + ACH_N;
    $('ach-fill').style.width = Math.round(n / ACH_N * 100) + '%';
    $('ach-list').innerHTML = ACH_GROUPS.map(function (gr) {
      return '<h2>' + esc(gr[0]) + '</h2><div class="ach-grid">' + Object.keys(gr[1]).map(function (k) {
        var a = gr[1][k], got = prog.got[k], more = '';
        if (!got && k === 'zoo') more = ' (' + zooCount() + ' of ' + ENEMY_KINDS.length + ')';
        if (!got && (k === 'save100' || k === 'save1000')) more = ' (' + Math.min(prog.banked, k === 'save100' ? 100 : 1000) + ' so far)';
        if (!got && k === 'themes') more = ' (' + prog.themes.length + ' of ' + music.order.length + ')';
        return '<div class="ach' + (got ? ' got' : '') + '">' + achIcon(a) + '<div><b>' + esc(a[1]) + '</b><p>' + esc(a[2] + more) + '</p></div>' + (got ? '<i title="' + esc(new Date(got).toLocaleDateString()) + '">Done</i>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('');
  }
  // ---- Bestiary screen: a shelf of monsters, and a page about the one you pick
  function openBeasts(back) { backTo.beasts = back; renderBeasts(); show('beasts'); $('beasts-back').focus(); }
  function renderBeasts() {
    var met = 0, beat = 0, group = '', html = '';
    BEAST_ORDER.forEach(function (k) {
      var B = BEASTS[k], s = prog.seen[k], n = prog.slain[k] | 0;
      if (s) met++; if (n) beat++;
      if (B[1] !== group) { html += (group ? '</div>' : '') + '<h2>' + B[1] + '</h2><div class="beast-grid">'; group = B[1]; }
      html += '<button type="button" data-beast="' + k + '" class="' + (s ? '' : 'unseen') + (n ? ' beaten' : '') + '" aria-pressed="' + (k === beastPick) + '" aria-label="' + (s ? esc(B[0]) : 'Not met yet') + '">' + beastIcon(k) + (n ? '<i>' + (n > 9999 ? '9999+' : n) + '</i>' : '') + '</button>';
    });
    $('beasts-list').innerHTML = html + '</div>';
    $('beasts-count').textContent = 'Met ' + met + ' of ' + BEAST_ORDER.length + ' · Defeated ' + beat + ' of ' + BEAST_ORDER.length;
    var b = BEASTS[beastPick], seen0 = prog.seen[beastPick], kills = prog.slain[beastPick] | 0;
    function line(t, v) { return '<dt>' + t + '</dt><dd>' + esc(v) + '</dd>'; }
    $('beast-page').className = seen0 ? '' : 'unseen';
    $('beast-page').innerHTML = beastIcon(beastPick) + '<h3>' + (seen0 ? esc(b[0]) : '???') + '</h3><p class="kills">' + (kills ? 'Defeated ' + kills + (kills === 1 ? ' time' : ' times') : seen0 ? 'Met, not defeated yet' : 'Not met yet') + '</p><dl>' +
      line('Found', b[2]) + (seen0 ? line('Health', b[3]) + line('Damage', b[4]) : '') + line(b[1] === 'Trials' ? 'Reward' : 'Drops', kills ? b[5] : 'Defeat it to find out') + '</dl>' + (seen0 ? '<p class="tip">' + esc(b[6]) + '</p>' : '');
  }
  $('beasts-list').addEventListener('click', function (e) { var b = e.target.closest('[data-beast]'); if (!b) return; beastPick = b.getAttribute('data-beast'); renderBeasts(); $('beasts-list').querySelector('[data-beast="' + beastPick + '"]').focus(); });
  $('beasts-back').addEventListener('click', function () { goBack('beasts'); });
  $('btn-beasts').addEventListener('click', function () { openBeasts('title'); });
  $('menu-beasts').addEventListener('click', function () { openBeasts('menu'); });
  $('ach-back').addEventListener('click', function () { goBack('ach'); });
  $('btn-ach').addEventListener('click', function () { openAch('title'); });
  $('menu-ach').addEventListener('click', function () { openAch('menu'); });

  // ---- Custom World Creation (Features+) and presets, on the creation form
  var formGen = cleanGen(null);
  $('gen-sliders').innerHTML = GEN_KEYS.map(function (k) {
    return '<label class="zoom" title="' + esc(GEN[k][3]) + '"><span>' + esc(GEN[k][0]) + ' <b id="gen-v-' + k + '"></b></span><input type="range" data-gen="' + k + '" min="' + GEN[k][1] + '" max="' + GEN[k][2] + '" step="' + (k === 'rough' ? 10 : 25) + '" aria-label="' + esc(GEN[k][0]) + '"></label>';
  }).join('');
  $('gen-structs').innerHTML = STRUCT_KEYS.map(function (k) { return '<button type="button" class="toggle" data-struct="' + k + '"></button>'; }).join('');
  function renderGen() {
    var q = cleanGen(formGen);
    GEN_KEYS.forEach(function (k) {
      $('gen-v-' + k).textContent = q[k] + '%' + (k === 'day' ? ' (' + (Math.round(1000 / q.day * (DAY_LENGTH / 60)) / 10) + ' min a day)' : '');
      $('gen-sliders').querySelector('[data-gen="' + k + '"]').value = q[k];
    });
    STRUCT_KEYS.forEach(function (k) { var b = $('gen-structs').querySelector('[data-struct="' + k + '"]'); b.setAttribute('aria-pressed', q[k]); b.textContent = STRUCTS[k] + ': ' + (q[k] ? 'on' : 'off'); });
    $('gen-state').textContent = q.changed ? 'Changed' : 'All standard';
    $('gen-reset').disabled = !q.changed;
  }
  function presetNote(t, bad) { var el = $('preset-note'); el.hidden = !t; el.textContent = t || ''; el.className = bad ? 'warn' : 'note ok'; }
  $('gen-sliders').addEventListener('input', function (e) { var k = e.target.getAttribute('data-gen'); if (k) { formGen[k] = +e.target.value; renderGen(); presetNote(''); } });
  $('gen-structs').addEventListener('click', function (e) { var b = e.target.closest('[data-struct]'); if (b) { var k = b.getAttribute('data-struct'); formGen[k] = !formGen[k]; renderGen(); presetNote(''); } });
  $('gen-reset').addEventListener('click', function () { formGen = cleanGen(null); renderGen(); presetNote(''); });
  function plusOn() { return bank().on.indexOf('features') >= 0; }
  $('preset-copy').addEventListener('click', function () {
    if (!$('f-seed').value.trim()) $('f-seed').value = seedFromText('').text;      // a random seed has to be picked before it can be shared
    var code = presetOf({ size: $('create-form').querySelector('input[name="size"]:checked').value, seedText: $('f-seed').value.trim(), gen: plusOn() ? formGen : null, addons: bank().on });
    $('f-preset').value = code;
    copyText(code, function (ok) { if (ok) presetNote('Copied. Anyone who pastes it gets this exact world.'); else { $('f-preset').select(); presetNote('This browser won\'t copy by itself: press Ctrl+C now.', true); } });
  });
  function applyPreset(text) {
    var P;
    try { P = readPreset(text); } catch (e) { presetNote(e.message, true); return false; }
    var plus = plusOn(), needs = (P.gen.changed || !!SIZES[P.size].addon) && !plus, on = bank().on, other = P.addons.join() !== on.join();
    $('f-seed').value = P.seed;
    $('create-form').querySelector('input[name="size"][value="' + (SIZES[P.size].addon && !plus ? 'medium' : P.size) + '"]').checked = true;
    formGen = plus ? P.gen : cleanGen(null);
    if (P.gen.changed && plus) $('gen-box').open = true;
    renderGen();
    presetNote(needs ? 'Only the seed was used. The rest of this preset needs Features+: switch it on in the Workshop, then paste again.'
      : 'Preset loaded: ' + SIZES[P.size].label + ', seed ' + P.seed + (P.gen.changed ? ', custom settings' : '') + '.' + (other ? ' It was made with ' + (P.addons.length ? 'these addons: ' + addonTag(P.addons) : 'no addons') + ', so some chest loot can differ.' : ''), needs);
    return !needs;
  }
  $('preset-paste').addEventListener('click', function () {
    function byHand() { $('f-preset').focus(); $('f-preset').select(); presetNote('Press Ctrl+V to paste the preset into the box.', true); }
    if (!navigator.clipboard || !navigator.clipboard.readText) { byHand(); return; }
    navigator.clipboard.readText().then(function (t) { $('f-preset').value = t.trim().slice(0, 600); applyPreset(t); }, byHand);
  });
  $('f-preset').addEventListener('input', function (e) { var t = e.target.value.trim(); if (t) applyPreset(t); else presetNote(''); });
  $('f-preset').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
  $('menu-preset').addEventListener('click', function () {
    var b = this, code = presetOf(world);
    copyText(code, function (ok) { b.textContent = ok ? 'Copied!' : 'Couldn\'t copy'; if (!ok) window.prompt('Copy this world preset:', code); setTimeout(function () { b.textContent = 'Copy World Preset'; }, 1600); });
  });

  // ===================================================================
  // Input
  // ===================================================================
  // ---- Full backups: every world, coin, pet and setting in one file. The same file works on the website and in the Windows app.
  var BACKUP_FORMAT = 'tvws-experimental-backup', PREFIX = 'tvws.sandbox.', pendingBackup = null;
  var PLAIN = [GLOBAL_KEY, LOOK_KEY, SETTINGS_KEY, MUTE_KEY, ZOOM_KEY, MAP_KEY, PETS_KEY, PROGRESS_KEY, LOADOUT_KEY];
  function progressData() {
    var o = {}, i, k;
    for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k.indexOf(PREFIX) === 0 && k !== MAP_SEEN_KEY) o[k] = localStorage.getItem(k); }
    return o;
  }
  function backupText() { return JSON.stringify({ format: BACKUP_FORMAT, v: 1, made: new Date().toISOString(), data: progressData() }); }
  function checkBackup(text) {                             // keeps only what the game knows; throws a readable message
    var f, out = {}, list = [], old = [];
    try { f = JSON.parse(text); } catch (e) { throw new Error('That file isn\'t an Experimental backup: it can\'t be read as JSON.'); }
    if (f && f.format === FILE_FORMAT) throw new Error('That file is a single world. Use Upload World on the title screen for it.');
    if (!f || f.format !== BACKUP_FORMAT || !f.data || typeof f.data !== 'object') throw new Error('That file isn\'t an Experimental backup.');
    if (f.v !== 1) throw new Error('That backup was made by a newer version of the game.');
    try { old = JSON.parse(f.data[WORLDS_KEY]) || []; } catch (e) {}
    Object.keys(f.data).forEach(function (k) {
      var v = f.data[k], id = k.slice(WORLD_KEY.length), d;
      if (typeof v !== 'string') return;
      if (k === NAME_KEY) { if (cleanName(v)) out[k] = cleanName(v); return; }
      if (PLAIN.indexOf(k) >= 0) { try { JSON.parse(v); out[k] = v; } catch (e) {} return; }
      if (k.indexOf(WORLD_KEY) !== 0 || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return;
      try { d = checkWorldFile(JSON.stringify({ format: FILE_FORMAT, save: upgradeV1(JSON.parse(v)) })); } catch (e) { throw new Error('One world in that backup is damaged, so nothing was changed. (' + e.message + ')'); }
      var m = worldMeta(id, d), was = Array.isArray(old) && old.filter(function (q) { return q && q.id === id; })[0];
      if (was && typeof was.last === 'number' && isFinite(was.last)) m.last = was.last;
      out[k] = JSON.stringify(d); list.push(m);
    });
    out[WORLDS_KEY] = JSON.stringify(list);
    return { data: out, worlds: list.length, made: typeof f.made === 'string' && !isNaN(Date.parse(f.made)) ? new Date(f.made).toLocaleString() : 'an unknown date' };
  }
  function applyBackup(b) {                                // all or nothing
    var old = progressData(), k;
    function wipe() { Object.keys(progressData()).forEach(function (q) { localStorage.removeItem(q); }); }
    try { wipe(); for (k in b.data) localStorage.setItem(k, b.data[k]); }
    catch (e) { wipe(); for (k in old) localStorage.setItem(k, old[k]); throw new Error('There isn\'t enough room for that backup. Nothing was changed.'); }
  }
  function saveNote(t, bad) { $('save-note').textContent = t || ''; $('save-note').className = 'note' + (bad ? ' bad' : ''); }
  function offerBackup(text) {
    pendingBackup = null; $('restore-box').hidden = true;
    if (running) { saveNote('Save and quit to the title screen first, then restore.', true); return; }
    try { pendingBackup = checkBackup(text); } catch (e) { saveNote(e.message, true); return; }
    saveNote('');
    $('restore-text').textContent = 'Replace everything here with the backup from ' + pendingBackup.made + ' (' + pendingBackup.worlds + (pendingBackup.worlds === 1 ? ' world' : ' worlds') + ')? Your current worlds, coins, pets and settings will be overwritten.' + (desk ? ' They are backed up first.' : ' Back them up first if you want to keep them.');
    $('restore-box').hidden = false; $('restore-no').focus();
  }
  function renderSaves() {
    if (setTab !== 'saves') return;
    $('auto-saves').hidden = !desk;
    if (!desk) return;
    desk.listBackups().then(function (L) {
      $('auto-list').innerHTML = L.length ? L.map(function (b) { return '<div class="key-row"><span>' + esc(new Date(b.time).toLocaleString()) + ' <small>' + Math.max(1, Math.round(b.size / 1024)) + ' KB</small></span><button type="button" data-backup="' + esc(b.name) + '">Restore</button></div>'; }).join('') : '<p class="note">None yet. One is made when you pause or quit.</p>';
    }).catch(function () {});
  }
  $('save-all').addEventListener('click', function () {
    if (running) saveGame();
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([backupText()], { type: 'application/json' })); a.download = 'experimental-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 20000);
    saveNote('Backup made. Keep the file somewhere safe.');
  });
  $('load-all').addEventListener('click', function () { $('backup-file').value = ''; $('backup-file').click(); });
  $('backup-file').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    if (f.size > 64 * 1024 * 1024) { saveNote('That file is too big to be a backup.', true); return; }
    f.text().then(offerBackup, function () { saveNote('That file couldn\'t be read.', true); });
  });
  $('auto-list').addEventListener('click', function (e) { var b = e.target.closest('[data-backup]'); if (b) desk.readBackup(b.getAttribute('data-backup')).then(offerBackup).catch(function () { saveNote('That backup couldn\'t be read.', true); }); });
  $('restore-no').addEventListener('click', function () { pendingBackup = null; $('restore-box').hidden = true; $('load-all').focus(); });
  $('restore-yes').addEventListener('click', function () {
    var b = pendingBackup; if (!b || running) return;
    (desk ? desk.backup(backupText(), true) : Promise.resolve()).then(function () { applyBackup(b); location.reload(); }).catch(function (e) { saveNote(e.message, true); });
  });

  // ---- The Windows app (desktop/): window, automatic backups and Discord. Does nothing on the website.
  var deskInfo = { full: false, discord: 'off', version: '' };
  function autoBackup() { return desk ? desk.backup(backupText(), false).catch(function () {}) : Promise.resolve(); }
  function renderDesk() {
    $('set-full').setAttribute('aria-pressed', deskInfo.full); $('set-full').textContent = 'Fullscreen (F11): ' + (deskInfo.full ? 'on' : 'off');
    $('discord-note').textContent = !cfg.discord ? 'Discord shows nothing about the game.' : { on: 'Connected to Discord.', 'no-id': 'Not set up: this copy of the game has no Discord Application ID. See the README in the desktop folder.', 'bad-id': 'Discord doesn\'t recognise the Application ID in this copy of the game.' }[deskInfo.discord] || 'Discord isn\'t answering. The game keeps checking for it.';
    $('desk-version').textContent = deskInfo.version ? 'Experimental for Windows ' + deskInfo.version : '';
  }
  if (desk || location.protocol === 'file:') ['btn-library', 'library'].forEach(function (i) { $(i).hidden = true; });      // no Library page outside the website
  if (desk) {
    $('btn-exit').hidden = $('tab-desktop').hidden = false;
    $('browser-note').textContent = 'Worlds save by themselves on this PC. Settings, Saves has backups.';
    $('btn-exit').addEventListener('click', function () { desk.quit(); });
    $('set-full').addEventListener('click', function () { desk.toggleFullscreen(); });
    $('open-backups').addEventListener('click', function () { desk.openBackups(); });
    desk.onInfo(function (i) { deskInfo = i; if (screenNow === 'settings') renderDesk(); });
    desk.onClosing(function () { saveGame(); keepGuestMap(); return autoBackup(); });
  }
  // What Discord should say. Works everywhere so it can be tested; only the app sends it on.
  function presence() {
    var out = { details: 'In the Menus', state: 'Title Screen', small: '', smallText: '', join: '', room: false }, shop = screenNow === 'workshop', T;
    if (shop) { out.details = 'In Workshop'; out.small = 'workshop'; out.smallText = 'Workshop'; }
    if (!running) { if (shop) out.state = 'Browsing Addons'; else if (screenNow === 'mp') out.state = 'Setting Up Multiplayer'; return out; }
    out.state = 'Exploring Solo';
    if (!shop) {
      out.details = online() ? 'Multiplayer Room' : 'Sandbox Mode';
      if (world.trial) { T = TRIALS[world.trial]; out.details = world.rematch ? 'Awakened Rematch' : 'Boss Fight: ' + (world.trial === 'duo' ? 'Juubito & Juubidara' : T.name); out.small = 'boss'; out.smallText = T.name; }
      else if (boss || eye) { out.smallText = eye ? 'Watcher Eye' : 'The Slime King'; out.details = 'Boss Fight: ' + out.smallText; out.small = 'boss'; }
    }
    function small(k, t) { if (!out.small) { out.small = k; out.smallText = t; } }
    if (form.on) { out.state = 'Ten-Tails Jinchuriki Mode'; out.small = 'form'; out.smallText = out.state; }
    else if (online()) { out.state = 'Party (' + playerCount() + '/' + MAX_PLAYERS + ' Players)'; small('party', 'Multiplayer'); }
    else if (petOn()) { out.state = 'Companion: ' + (pets.on === 'tails' ? 'Ten-Tails Pet' : PETS[pets.on].name); small(pets.on, PETS[pets.on].name); }
    out.room = online();
    if (out.room && net.code && playerCount() < MAX_PLAYERS) out.join = net.code;
    return out;
  }
  var presT = 0, presLast = '', backT = 0;
  function presenceTick(dt) {
    if (!desk || (presT -= dt) > 0) return;
    presT = 1;
    if (running && ++backT >= 300) { backT = 0; saveGame(); autoBackup(); }
    var now = cfg.discord ? JSON.stringify(presence()) : 'null';
    if (now !== presLast) { presLast = now; desk.presence(JSON.parse(now)); }
  }

  var GAME_KEYS = { Space: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Tab: 1 };

  function doAct(act) {                                    // keyboard and controller both end up here
    if (act === 'craft') setCraftOpen(!craftOpen);
    else if (act === 'use' && player.dead <= 0) {
      var fm = mouseWorld();
      if (!tryInteract(fm.x, fm.y, false)) showToast('NOTHING TO OPEN OR TALK TO NEARBY', 1);
    }
    else if (act === 'jutsu') summonTails();
    else if (act === 'form') toggleForm();
    else if (act === 'ult') startUlt();
    else if (act === 'heal') quickHeal();
    else if (act === 'tele') drinkTeleport();
    else if (act === 'hook') { var qm = mouseWorld(); fireHook(qm.x, qm.y); }
    else if (act === 'cheats') { if (cheatsOpen) closeCheats(); else openCheats(); }
    else if (act === 'out') setZoom(scale - 1);
    else if (act === 'in') setZoom(scale + 1);
    else if (act === 'map') cycleMap();
    else if (act === 'settings') hudSettings();
    else if (act === 'mute') setMuted(!muted);
    else if (act === 'fps') { cfg.fps = !cfg.fps; saveCfg(); }
  }
  window.addEventListener('keydown', function (e) {
    if (rebind) { e.preventDefault(); if (!e.repeat) takeKey(e.code); return; }
    audio();                                               // the first key press is what lets a browser play sound
    if (scene && running && !paused) {                     // cutscenes: one key skips, the rest do nothing
      if (e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) endScene(); }
      return;
    }
    if (e.code === 'Escape' && screenNow === 'reward') { e.preventDefault(); return; }      // one of the two has to be picked
    if (e.code === 'Escape' && (screenNow === 'gear' || screenNow === 'trialend')) { e.preventDefault(); $(screenNow === 'gear' ? 'gear-back' : 'trialend-leave').click(); return; }
    if (e.code === 'Escape' && (screenNow === 'settings' || screenNow === 'workshop' || screenNow === 'pets' || screenNow === 'ach' || screenNow === 'beasts')) { e.preventDefault(); goBack(screenNow); return; }
    if (!running) {
      if (e.code === 'Escape' && (screenNow === 'worlds' || screenNow === 'create' || screenNow === 'import' || screenNow === 'mp')) $({ worlds: 'worlds-back', create: 'btn-back', 'import': 'import-cancel', mp: 'mp-back' }[screenNow]).click();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (sideOpen) closeSide(); else if (chestAt >= 0) closeChest(); else if (shopNpc) closeShop(); else if (cheatsOpen) closeCheats(); else if (craftOpen) setCraftOpen(false); else if (player.dead <= 0 || !diff().permadeath) setPaused(!paused);
      return;
    }
    if (paused) return;
    var act = keyAct.hasOwnProperty(e.code) ? keyAct[e.code] : '';
    if (GAME_KEYS[e.code]) e.preventDefault();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (act) e.preventDefault();                           // no quick-find, no help page
    if (!keys[e.code] && act === 'dash' && !cheatOn('fly')) dashQueued = true;
    if (!keys[e.code] && act === 'jump') jumpQueued = true;
    keys[e.code] = true;
    if (e.repeat || trip) return;
    if (/^Digit[1-9]$/.test(e.code)) { sfx('tick'); sel = parseInt(e.code.slice(5), 10) - 1; if (craftOpen) renderCraft(); }
    else doAct(act);
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  function setMouse(e) {
    var rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * dpr / scale;
    mouse.y = (e.clientY - rect.top) * dpr / scale;
    mouse.inside = true;
  }
  canvas.addEventListener('pointermove', setMouse);
  canvas.addEventListener('pointerdown', function (e) {
    setMouse(e);
    audio();
    if (paused || !running) return;
    if (scene) { endScene(); return; }
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    if (e.button === 0) { mouse.l = true; mouse.lClick = true; }
    if (e.button === 2) { mouse.r = true; mouse.rClick = true; placeCd = 0; }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  window.addEventListener('pointerup', function (e) {
    if (e.button === 0) mouse.l = false;
    if (e.button === 2) mouse.r = false;
  });
  canvas.addEventListener('pointerleave', function () { mouse.inside = false; });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  var wheelAcc = 0;
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (paused || !running) return;
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) >= 40 || e.deltaMode === 1) {
      sfx('tick');
      sel = (sel + (wheelAcc > 0 || e.deltaY > 0 ? 1 : -1) + 9) % 9;
      wheelAcc = 0;
      if (craftOpen) renderCraft();
    }
  }, { passive: false });

  // ---- Controller: gamepad.js reads it, this says what it means in the game.
  var SNAP = { bow: 1, wand: 1, 'throw': 1, fist: 1, magic: 1, sword: 1 }, HOLDS = { block: 1, wall: 1, potion: 1, crate: 1, bucket: 1, tele: 1, rope: 1, scroll: 1, summon: 1 };
  function openSide() { return document.querySelector('.side:not([hidden])'); }
  function clearShot(x0, y0, x1, y1) {                     // nothing solid between the two points
    var n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (var i = 1; i < n; i++) if (solidAt(Math.floor((x0 + (x1 - x0) * i / n) / TS), Math.floor((y0 + (y1 - y0) * i / n) / TS))) return false;
    return true;
  }
  function padTargets() {
    var k = heldKind(), c = playerCenter(), out = [];
    if (!SNAP[k] && !(form.ult > 0)) return out;
    function add(e) {
      var x = e.x + e.w / 2, y = e.y + e.h / 2, d = Math.hypot(x - c.x, y - c.y);
      if (d < 24 * TS && clearShot(c.x, c.y, x, y)) out.push({ x: x - c.x, y: y - c.y });
    }
    enemies.forEach(add);
    if (boss && boss.tele <= 0) add(boss);
    if (eye && !eye.leaving) add(eye);
    return out;
  }
  function padNear(dx, dy) {                               // the block you would mine or build on, when the right stick is at rest
    var p = player, c = playerCenter(), dir = dx || (dy ? 0 : p.face), build = HOLDS[heldKind()], col = Math.floor((p.x + p.w / 2) / TS), head = Math.floor(p.y / TS), feet = Math.floor((p.y + p.h - 1) / TS), L = [], i, y;
    function at(x, y) { return { x: x * TS + 8 - c.x, y: y * TS + 8 - c.y }; }
    if (dir) for (i = 1; i <= 2; i++) {
      if (dy) L.push([col + dir * i, dy < 0 ? head - 1 : feet + 1]);
      for (y = head; y <= feet; y++) L.push([col + dir * i, y]);
    } else if (dy < 0) for (i = 1; i <= 4; i++) L.push([col, head - i]);
    else L.push([Math.floor((p.x + 1) / TS), feet + 1], [Math.floor((p.x + p.w - 1) / TS), feet + 1]);
    if (!build) for (i = 0; i < L.length; i++) { var t = tileAt(L[i][0], L[i][1]); if (t !== AIR && PROPS[t].hard !== Infinity) return at(L[i][0], L[i][1]); }
    return dir && !dy ? at(col + dir, feet) : at(L[0][0], L[0][1]);
  }
  function pressEscape() { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true })); }
  if (pad) pad.attach({
    option: function (k) { return k === 'always' ? window.SANDBOX && window.SANDBOX.padAlways : cfg[k]; },
    root: function () { return screenNow ? $(screenNow) : openSide(); },
    side: function () { return !screenNow && !!openSide(); },
    scene: function () { return !!scene && running && !paused; }, skip: function () { endScene(); },
    back: pressEscape,
    menu: function () { if (screenNow === 'menu' || !screenNow) pressEscape(); },
    act: function (a) {
      if (!running || paused || trip) return;
      audio();
      if (a === 'jump') jumpQueued = true; else if (a === 'dash') { if (!cheatOn('fly')) dashQueued = true; } else doAct(a);
    },
    slot: function (by) { sfx('tick'); sel = (sel + by + 9) % 9; if (craftOpen) renderCraft(); },
    fire: function (d, fresh) { if (d || mouse.padL) { mouse.l = mouse.padL = !!d; if (fresh) mouse.lClick = true; } if (d) mouse.inside = true; },
    alt: function (d, fresh) { if (d || mouse.padR) { mouse.r = mouse.padR = !!d; if (fresh) { mouse.rClick = true; placeCd = 0; } } if (d) mouse.inside = true; },
    canDash: function () { return !!world && has('shinobi'); },
    blocking: function () { return form.on && !HOLDS[heldKind()]; },
    floaty: function () { return flying(player) || player.wet || player.inWeb || cheatOn('fly'); },
    reach: REACH, face: function () { return player.face; },
    ranged: function () { var k = heldKind(); return !!SNAP[k] || k === 'hook' || k === 'rod' || form.ult > 0; },
    targets: padTargets, near: padNear,
    tick: function () { sfx('tick'); },
    changed: function () { if (padOn()) mouse.inside = true; if (screenNow === 'settings') renderSettings(); else if (screenNow === 'reward') rewardKeys(); else if (screenNow === 'pets') renderPets(); },
    lost: function () { if (running && !paused) setPaused(true); }
  });
  function releaseInput() {
    keys = {}; mouse.l = mouse.r = mouse.lClick = mouse.rClick = false; jumpQueued = dashQueued = false;
    if (pad) for (var h in pad.held) pad.held[h] = false;
  }
  window.addEventListener('blur', function () { releaseInput(); if (running && !paused) setPaused(true); });
  window.addEventListener('pointerdown', function () { audio(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { releaseInput(); if (running) { if (!paused) setPaused(true); saveGame(); } }
  });
  window.addEventListener('pagehide', function () { saveGame(); keepGuestMap(); });
  window.addEventListener('resize', resize);

  // ===================================================================
  // Main loop
  // ===================================================================
  var last = 0, acc = 0, benchTimer = 0;
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (pad) pad.tick(dt);
    presenceTick(dt);
    if (running) { netTick(dt); if (running) mapTick(dt); }
    musicTick(dt);
    if (running && (!paused || online())) {               // multiplayer worlds keep running while the menu is open
      acc += dt;
      var steps = 0;
      while (acc >= STEP && steps < 5 && running) { update(STEP); acc -= STEP; steps++; }
      if (steps === 5) acc = 0;
      benchTimer -= dt;
      if (craftOpen && benchTimer <= 0) {
        benchTimer = 0.25;
        var nb = benchNearby();
        if (nb !== nearBench) { nearBench = nb; invDirty = true; }
      }
      if (craftOpen && invDirty) renderCraft();
      if (sideOpen) {
        var pcs = playerCenter();
        if (player.dead > 0 || (sideOpen === 'summon' && heldId() !== 'summon_scroll') || (sideAt && (tileAt(sideAt.x, sideAt.y) !== sideAt.tile || Math.hypot(sideAt.x * TS + 8 - pcs.x, sideAt.y * TS + 8 - pcs.y) > REACH + 2 * TS))) closeSide();
        else if (sideOpen === 'piggy' && invDirty) { invDirty = false; renderPiggy(); }
      }
      if (shopNpc) {
        var sn = shopNpc, sdx = sn.x + sn.w / 2 - (player.x + player.w / 2), sdy = sn.y - player.y;
        if (npcs.indexOf(sn) < 0 || player.dead > 0 || sdx * sdx + sdy * sdy > (REACH + 3 * TS) * (REACH + 3 * TS)) closeShop();
        else { if (invDirty) renderShop(); $('shop-time').textContent = Math.max(1, Math.ceil(sn.life)) + 's'; }
      }
      if (chestAt >= 0) {
        var chx = chestAt % W, chy = (chestAt / W) | 0;
        var pc0 = playerCenter(), cdx = chx * TS + 8 - pc0.x, cdy = chy * TS + 8 - pc0.y;
        if (!isChest(tiles[chestAt]) || player.dead > 0 || cdx * cdx + cdy * cdy > (REACH + 2 * TS) * (REACH + 2 * TS)) closeChest();
        else if (invDirty) renderChest();
      }
    }
    if (running) refreshTailsBtn(); else if (!$('hud-tails').hidden) $('hud-tails').hidden = true;
    if (world && tiles) render(running && !paused ? dt : 0);
    else { ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, cw, ch); }
    fpsFrames++; fpsTime += dt;
    if (fpsTime >= 0.5) { fpsValue = Math.round(fpsFrames / fpsTime); fpsFrames = 0; fpsTime = 0; }
    requestAnimationFrame(frame);
  }

  function start() {
    buildTextures();
    buildSprites();
    buildPetArt();
    adoptOldSave();
    loadPets();
    loadProgress();
    resize();
    var seedParam = /[?&]seed=([^&]+)/.exec(window.location.search);
    if (seedParam) openCreate(decodeURIComponent(seedParam[1]));
    else openTitle();
    var joinParam = /[?&]join=([A-Za-z0-9]{5})(&|$)/.exec(window.location.search);      // the Join Room button on Discord: filled in, but you still press Join
    if (joinParam && !seedParam) { openMp(); $('mp-code-in').value = joinParam[1].toUpperCase(); mpStatus('Room code filled in. Press Join World to go in.'); $('mp-join').focus(); }
    last = performance.now();
    requestAnimationFrame(frame);
  }

  // Test helper, only with ?debug=1 in the URL.
  if (/[?&]debug=1/.test(window.location.search)) {
    window.SANDBOX = {
      create: function (o) { createWorld(o || {}); },
      cont: continueWorld,
      state: function () { return { player: player, inv: inv, hotbar: hotbar, sel: sel, enemies: enemies.length, paused: paused, running: running, world: world, scale: scale, minScale: minScale, maxScale: maxScale, daylight: daylight, craftOpen: craftOpen, nearBench: nearBench, outfit: outfitName() }; },
      tile: function (tx, ty) { return tileAt(tx, ty); },
      setTile: function (tx, ty, t) { tiles[idx(tx, ty)] = t; tileChanged(tx, ty); },
      give: function (id, n) { give(id, n, true); },
      setTime: function (h) { world.time = (((h - 6 + 24) % 24) / 24) * DAY_LENGTH; updateDay(0); },
      playerTile: function () { return { x: Math.floor((player.x + player.w / 2) / TS), y: Math.floor((player.y + player.h - 1) / TS) }; },
      toScreen: function (tx, ty) { return { x: (tx * TS + 8 - view.ox) * scale / dpr, y: (ty * TS + 8 - view.oy) * scale / dpr }; },
      worldToScreen: function (x, y) { return { x: (x - view.ox) * scale / dpr, y: (y - view.oy) * scale / dpr }; },
      teleport: function (tx, ty) { player.x = tx * TS + 2; player.y = ty * TS - player.h - 0.01; player.vx = player.vy = 0; cam.ready = false; },
      enemyList: function () { return enemies.map(function (e) { return { type: e.type, frozen: e.frozen > 0, x: e.x, y: e.y, w: e.w, h: e.h, hp: e.hp, kind: e.kind, cx: Math.floor((e.x + e.w / 2) / TS), cy: Math.floor((e.y + e.h / 2) / TS) }; }); },
      light: function (tx, ty) { return lightAt(tx, ty); },
      canPlace: function (tx, ty, id) { return canPlace(tx, ty, id); },
      spawnSlime: function (tx, ty, kind) { return !!spawnSlime(tx, ty, kind || 'green'); },
      hurt: function (n) { hurtPlayer(n, player.x - 50); },
      zoom: function (s) { setZoom(s); },
      interact: function (tx, ty) { return tryInteract(tx * TS + 8, ty * TS + 8, true); },
      chests: function () { return chests; },
      chestOpen: function () { return chestAt; },
      setWall: function (tx, ty, w) { walls[idx(tx, ty)] = w; markDirty(tx, ty); },
      wall: function (tx, ty) { return wallAt(tx, ty); },
      summon: function () { return summonBoss(false); },
      route: function () { return Promise.resolve(net.sock && net.sock.readyState === 1 ? ['websocket', 'websocket'] : null); },
      net: function () { return { role: net.role, code: net.code, myId: net.myId, players: playerCount(), ff: !!(world && world.friendlyFire), remotes: Object.keys(remotes).map(function (k) { var r = remotes[k]; return { id: k, name: r.name, x: r.x, y: r.y, dead: r.dead, hp: r.hp }; }) }; },
      host: function () { return startHosting().then(function (c) { refreshMpBox(); return c; }); },
      join: function (code) { joinGame(code); },
      summonEye: function (force) { return summonEye(false, player, force !== false); },
      eye: function () { return eye && { x: eye.x, y: eye.y, hp: eye.hp, maxHp: eye.maxHp, phase: eye.phase, state: eye.state, trans: eye.trans, leaving: eye.leaving, dashes: eye.dashes }; },
      hurtEye: function (n) { if (eye) damageEye(n); },
      boss: function () { return boss && { x: boss.x, y: boss.y, w: boss.w, h: boss.h, hp: boss.hp, maxHp: boss.maxHp, state: boss.state, tele: boss.tele, onGround: boss.onGround }; },
      hurtBoss: function (n) { if (boss) damageBoss(n); },
      arrows: function () { return shots.length; },
      shots: function () { return shots.map(function (a) { return { type: a.type, x: a.x, y: a.y, a: a.a, L: a.L, wait: a.wait, vx: a.vx, vy: a.vy }; }); },
      beams: function () { return beams.length; },
      npcs: function () { return npcs.map(function (n) { return { type: n.type, x: n.x, y: n.y, life: n.life }; }); },
      spawnNpc: function (type) { return !!spawnNpc(type, player.x + 3 * TS, player.y + player.h - 1, false); },
      npcTick: function () { minerReadyAt = 0; naturalNpcs(); return npcs.length; },
      knocks: function () { return knockCount; },
      npcLife: function (t) { npcs.forEach(function (n) { n.life = t; }); },
      shopOpen: function () { return !!shopNpc; },
      cheatsOpen: function () { return cheatsOpen; },
      cheatFlags: function () { return { god: cheat.god, fly: cheat.fly, instant: cheat.instant, enabled: cheatsOn() }; },
      dungeon: function () { return world.dungeon; },
      armor: function () { return armorEq; },
      equip: equipArmor,
      equipAcc: equipAcc,
      acc: function () { return accEq; },
      bed: function () { return bedAt; },
      beds: function () { return beds; },
      wilds: function () { return { tower: world.tower, dens: world.dens, saplings: world.saplings, towerDay: towerDay() }; },
      grow: function () { for (var k in world.saplings) world.saplings[k] = 1; growTimer = 0; },
      map: function () { var n = 0; for (var i = 0; i < seen.length; i++) n += seen[i]; return { mode: mapMode, seen: n, url: mapCanvas.toDataURL() }; },
      exportText: function () { return JSON.stringify({ format: FILE_FORMAT, save: buildSave() }); },
      checkFile: function (t) { try { return { save: checkWorldFile(t) }; } catch (e) { return { error: e.message }; } },
      offer: offerImport,
      beat: function () { return bossBeaten(); },
      skyTop: function (x) { return skyTop[x]; },
      craft: function (id) { nearBench = benchNearby(); for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].out === id && craft(RECIPES[i])) return true; return false; },
      hook: function () { return hook && { x: hook.x, y: hook.y, state: hook.state }; },
      saveNow: saveGame,
      worlds: listWorlds, worldId: function () { return worldId; }, load: continueWorld, del: deleteWorld,
      bank: function (v) { if (v) saveBank(v); return bank(); }, toggleAddon: toggleAddon, deposit: deposit,
      music: function () { var s = music.state(); s.want = wantedTrack(); s.picked = musicTrack; s.ctx = actx && actx.state; return s; },
      cfg: function () { return cfg; }, look: function (l) { if (l) { look = cleanLook(l); writeJson(LOOK_KEY, look); } return look; },
      allies: function () { return allies.map(function (a) { return { owner: a.owner, kind: a.kind, x: a.x, y: a.y, hp: a.hp, vx: a.vx }; }); },
      ally: askAlly, slay: noteSlain, rope: useRope, side: function () { return sideOpen; },
      npcRaw: function () { return npcs; }, mines: function () { return world.mines; }, inMine: function () { return inMine(player); }, spawnEvery: spawnInterval,
      petInfo: function () { return { on: petOn(), house: petHouseHere(true), bond: pets.bond, level: pets.on && petLevel(pets.on) }; }, addBond: addBond,
      pets: function (v) { if (v) { pets.bond = {}; bondDirty = false; writeJson(PETS_KEY, v); loadPets(); myPet = null; } return pets; }, equipPet: equipPet, buyReaper: buyReaper,
      petArt: function (k) { return petTexture(k).toDataURL(); }, itemIcon: function (id) { return ICON_URLS[id]; },
      petState: function () { return { pet: myPet && { k: myPet.k, x: myPet.x, y: myPet.y, cd: myPet.cd, swing: myPet.swing, combo: myPet.combo, vx: myPet.vx }, beast: beast && { t: beast.t, x: beast.x, y: beast.y, age: beast.age, move: beast.move && beast.move.k, mt: beast.move && beast.move.t }, cd: tailsCd, maho: maho }; },
      sfxLog: function (clear) { var o = sfxLog; if (clear) sfxLog = {}; return o; }, playSfx: function (n) { sfxAt[n] = -99; sfx(n); }, sfxNames: function () { return Object.keys(SFX); }, hurtPet: function (n) { myPet.hurtT = 0; return hurtMaho(myPet, n); }, foeMove: function (st, n) { var f = enemies[0]; f.state = st; f.timer = 0.3; f.n = n || 3; f.domCd = 60; if (st === 'domain') openDomain(f); },
      ragnar: function (k) { startRagnar(myPet, k); }, petTo: function (x, y) { myPet.x = x * TS; myPet.y = y * TS; },
      fish: function (s) { if (fish && s) { fish.state = s; fish.t = s === 'wait' ? 2 : 1; } return fish; }, cast: function (tx, ty) { useRod(tx * TS + 8, ty * TS + 8); }, landFish: landFish, openCrate: openCrate, water: function () { return { active: waterSet.size, n: tiles.reduce(function (n, t) { return n + (t === WATER ? 1 : 0); }, 0), lakes: world.lakes }; }, scoop: scoop,
      trip: function (t) { if (trip && t) trip.t = t; return trip && { t: trip.t, there: trip.there, lift: trip.lift }; }, rocket: function () { return rocketSpot; }, useRocket: useRocket, dims: function () { return [W, H]; }, buildSave: buildSave, binds: function () { return binds; }, nearLake: nearLake, openPetShop: openPetShop, lightFoe: markSeen, place: function (tx, ty, id) { placeItem(tx, ty, id); },
      form: function () { return form; }, toggleForm: toggleForm, startUlt: startUlt, presence: presence, backupText: backupText, checkBackup: checkBackup, applyBackup: applyBackup, offerBackup: offerBackup, aimWorld: mouseWorld, launchOrb: launchOrb, screen: function () { return screenNow; }, shotList: function () { return shots; }, remoteRaw: function () { return remotes; },
      tails: summonTails, petCd: function (n) { if (myPet) myPet.cd = n; tailsCd = Math.min(tailsCd, n); },
      progress: function (v) { if (v) { prog = cleanProgress(v); writeJson(PROGRESS_KEY, prog); } return prog; }, award: award,
      trial: startTrial, trialOver: function () { return trialOver; }, scene: function () { return scene && { title: scene.title, i: scene.i, t: scene.t, n: scene.steps.length }; }, skip: endScene, speech: function () { return speech && speech.text; },
      foes: function () { return enemies.filter(function (e) { return e.trial; }); }, hurtFoe: function (i, n) { damageEnemy(enemies[i], n, 1, false, 1); },
      gen: function () { return gen(); }, preset: presetOf, readPreset: readPreset, blood: function () { return [bloodNight(world.day), !!world.blood]; },
      remotePets: function () { return Object.keys(remotes).map(function (k) { var r = remotes[k]; return [r.name, r.pet && r.pet.k, !!r.beast, r.pet && r.pet.st, r.beast && r.beast.move && r.beast.move.k]; }); },
      juke: setJuke, jukes: function () { return world.jukes; }, jukeTime: function () { return jukeTime; },
      lists: function () { return { items: ITEMS, recipes: RECIPES, addons: ADDONS, allies: ALLIES }; },
      spawnTick: function () { trySpawn(); return enemies.length; },
      fps: function () { return fpsValue; },
      explode: function (tx, ty) { explode(tx * TS + 8, ty * TS + 8); },
      spawnEnemy: function (type, tx, ty, kind) { return !!spawnEnemy(type, tx, ty, kind); },
      setHp: function (n) { player.hp = n; },
      clearEnemies: function () { enemies = []; },
      select: function (id) { var i = hotbar.indexOf(id); if (i < 0) { hotbar[sel] = id; i = sel; } sel = i; return i; },
      noSpawn: function (v) { debugNoSpawn = !!v; },
      sheet: function (outfit) {
        var set = BODY[bodyKey(outfit || 'none', look)], names = Object.keys(set), c = makeCanvas(names.length * 22, 36), cg = c.getContext('2d');
        names.forEach(function (n, i) { cg.drawImage(set[n], i * 22, 1); });
        return { names: names, url: c.toDataURL() };
      }
    };
  }

  setTimeout(start, 30);
})();
