/*
 * Everything the Experimental encyclopedia says. Run `node tools/encyclopedia/build.js` after editing.
 *
 * Item stats, recipes, shop prices, chest loot, mining times and monster numbers are read from
 * game.js by build.js, so they follow balance changes by themselves. Numbers written inside the
 * text here (and in the boss, clock and spawn tables) do not: check those by hand.
 *
 * Blocks:  'text'  |  { h, id }  |  { ul: [] }  |  { ol: [] }  |  { table: { head, rows } }  |  { note }
 *          { entry: { id, name, sprite, tag, facts: [[label, text]], body } }  |  { monster }  |  { shop }
 *          { items: [ids] }  |  { qa: [[q, a]] }  |  { fig, w, ht, alt, cap, marks }  |  { text } (text document only)
 * Inline:  **bold**   `key`   [[item_id]] (icon + link)   [[#anchor|label]]
 */
module.exports = function (d) {
  return [

  { id: 'about', title: 'What Experimental is', blocks: [
    'Experimental (called Sandbox until this version) is a side-view digging, building and fighting game. You start in the middle of a generated world with your bare hands and 10 torches. You cut wood, dig for ore, build somewhere safe, and work up to two bosses, a dungeon, the places hidden above and below the ground and, if you like, the Moon.',
    'There is no story and no final screen. The two bosses, the Dungeon Chest and the best gear are the natural goals. After them come the [[#trials|trials]], four [[#pets|Pet Companions]] and ' + d.nAch + ' [[#achievements|achievements]], which belong to you and not to one world.',
    { h: 'The short version', id: 'short' },
    { ul: [
      'You are what you hold. The selected hotbar slot decides whether you mine, swing, shoot or place.',
      'You lose nothing when you die, unless the world is Hardcore.',
      'A full day lasts 10 real minutes. Nights are more dangerous on the surface.',
      'Wood and stone come first, then iron. Almost everything worth having needs iron.',
      'You wear one set of armor and **one accessory** at a time.',
      'Monsters never appear in front of walls you built, and none of them can open a door.'
    ] },
    { h: 'At a glance', id: 'glance' },
    { table: { head: ['', ''], rows: [
      ['Players', '1, or up to 4 with a room code'],
      ['Needs', 'A keyboard and mouse'],
      ['Worlds', 'Up to 30 per browser, each with its own character'],
      ['Addons', '4, unlocked with coins in the [[#workshop|Workshop]]'],
      ['Items', d.n.items + ' items, ' + d.n.recipes + ' recipes'],
      ['Monsters', '7 kinds, 2 more on the Moon, 2 world bosses and 4 trial bosses. The [[#bestiary|Bestiary]] keeps track'],
      ['Pets', '4, shared by all your worlds. Unlocked for 500 coins, see [[#pets|Pet Companions]]'],
      ['Achievements', d.nAch + ', shared by all your worlds'],
      ['Music', '16 themes, which you can play on a [[jukebox]]'],
      ['Merchants', '2'],
      ['First night', 'About 4 minutes 45 seconds after you start']
    ] } }
  ] },

  { id: 'start', title: 'How to play', blocks: [
    { h: 'Making a world', id: 'making' },
    'On the title screen choose **Create New World**. Pick a name, an optional seed, a size and a difficulty.',
    { ul: [
      '**Seed:** the same seed and size always give the same terrain and structures. Words work as well as numbers. Leave it blank for a random one. The pause menu shows the seed of the current world.',
      '**Cheats** can only be switched on here. They cannot be added to a world later.',
      '**Friendly Fire** only matters in multiplayer, and the host can change it at any time.',
      '**Disable Pets** makes a world where nobody can use [[#pets|pets]], the 10 Tails included. In multiplayer that goes for guests too. Locked in when you create the world.',
      '**Addons:** the form shows which [[#workshop|Workshop]] addons the world will have. They are locked in for good when you create it.',
      '**World preset:** **Copy Preset** puts the size, the seed and any custom settings into one line of text. **Paste Preset** fills the form from a line a friend sent you. See [[#presets|World presets]].',
      'With Features+ on, **Custom World** opens sliders for ore, chests, trees, hills and day length. See [[#custom|Custom World Creation]].',
      'A new world never replaces an old one. Every world has its own character and starts from nothing. See [[#worlds|Several worlds]].'
    ] },
    { table: { head: ['Size', 'Tiles', 'Shallow chests', 'Cave chests', 'Iron chests', 'Good for'], rows: [
      ['Tiny', '400 x 200', '2', '3', '3, plus 2 in the dungeon', 'An evening. Needs [[#features|Features+]]'],
      ['Small', '600 x 240', '2', '3', '3, plus 2 in the dungeon', 'A quick run; everything is close'],
      ['Medium', '1000 x 320', '3', '5', '5, plus 2', 'The default'],
      ['Large', '1600 x 400', '5', '7', '7, plus 2', 'Long worlds and groups'],
      ['Huge', '2400 x 500', '8', '11', '11, plus 2', 'Months of digging. Needs [[#features|Features+]]']
    ] } },
    'Chest numbers are the most the game tries to place. They are low on purpose: a chest is a real find. Spider dens, the Wizard Tower and some clouds have one each on top of these, and mineshafts have one per level.',
    { table: { head: ['Size', 'Spider dens', 'Mineshafts', 'Clouds'], rows: [['Tiny', '2', '1', '6'], ['Small', '2', '1', '8'], ['Medium', '4', '2', '13'], ['Large', '6', '3', '21'], ['Huge', '9', '5', '32']] } },
    { h: 'Controls', id: 'controls' },
    'These are the standard keys. All of them except `1` to `9`, `Esc` and the mouse can be changed under **Settings**, **Controls**. See [[#keys|Changing the keys]].',
    { table: { head: ['Key', 'What it does'], rows: [
      ['`A` `D` or `Left` `Right`', 'Walk. You step up single blocks by yourself.'],
      ['`Space`, `W` or `Up`', 'Jump. Hold it to jump higher. In water: swim up'],
      ['`S` or `Down`', 'Drop through a platform, or dive'],
      ['Left click (hold)', 'Use the selected item: mine, swing, shoot, punch, throw, cast a spell or cast a [[fishing_rod]]'],
      ['Right click', 'Place a block, drink a potion, eat a fish, open a crate, fill or empty a bucket, open the Summoning Scroll, or use the door, chest, bed, Piggy Bank, Jukebox, rocket or merchant under the cursor'],
      ['`1` to `9`, mouse wheel', 'Choose a hotbar slot'],
      ['`E` or `Tab`', 'Crafting, inventory, and the Armor and Accessory Slots'],
      ['`F`', 'Use the nearest door, chest, bed, Piggy Bank, Jukebox or rocket, or talk to a merchant'],
      ['`H`', 'Quick heal: a Healing Potion, or your best fish if you have none'],
      ['`T`', 'Drink a Teleport Potion'],
      ['`Q`', 'Fire the Grappling Hook at the cursor'],
      ['`G`', 'The [[#tentails|10 Tails Summoning Jutsu]], with that pet equipped. The button in the bottom right corner does the same'],
      ['`R`', 'Change into and out of [[#tenform|Ten-Tails Jinchuriki Mode]], once you have it. In that form, hold `C` to block'],
      ['`V`', 'The [[#tenform|Ten-Tails Ultimate]], in that form with all six orbs'],
      ['`Space`, `Esc` or a click', 'Skip a cutscene in a [[#trials|trial]]'],
      ['`Left Shift`', 'Dash, in worlds made with [[#shinobi|The Shinobi Way]]'],
      ['`O`', 'Settings (also the gear in the bottom right corner)'],
      ['`[` and `]`, or `-` and `=`', 'Zoom out and in'],
      ['`M`', 'Map: small, full size, or off'],
      ['`N`', 'Mute or unmute all sound and music'],
      ['`F3`', 'Show FPS and your coordinates'],
      ['`Esc`', 'Close the open panel, or pause'],
      ['`F2` or `~`', 'Cheat panel, in cheat worlds only']
    ] } },
    '`H`, `T` and `Q` work as long as the item is in your inventory. It does not need to be in the hotbar.',
    { h: 'Controller', id: 'controller' },
    'Plug in or pair an Xbox, PlayStation or similar controller and press any button. Hints change to its buttons, and change back when you touch the mouse or keyboard.',
    { table: { head: ['Xbox', 'PlayStation', 'What it does'], rows: [
      ['Left stick or D-pad', 'Left stick or D-pad', 'Walk, swim and steer in flight'],
      ['Right stick', 'Right stick', 'Aim. Push it further to aim further away. Let go and you aim where you walk'],
      ['`RT`', '`R2`', 'Use the selected item, like left click'],
      ['`LT`', '`L2`', 'Place, open or drink, like right click. In [[#tenform|Ten-Tails Jinchuriki Mode]]: block, unless you hold something to place'],
      ['`A`', 'Cross', 'Jump or rise. In menus: choose'],
      ['`B`', 'Circle', 'Dash in [[#shinobi|The Shinobi Way]] worlds, otherwise the Grappling Hook. In menus: back'],
      ['`X`', 'Square', 'Use the nearest door, chest, bed or merchant. In a chest: move one'],
      ['`Y`', 'Triangle', 'Crafting and items'],
      ['`LB` `RB`', '`L1` `R1`', 'Hotbar slot. In menus: switch tabs'],
      ['`L3`', '`L3`', 'Ten-Tails Jinchuriki Mode (press the left stick)'],
      ['`R3`', '`R3`', 'Ten-Tails Ultimate (press the right stick)'],
      ['View', 'Create', 'Map. Hold it and press `A` to heal, `B` for the hook, `X` for the 10 Tails Jutsu, `Y` for a Teleport Potion, or `LB` `RB` to zoom'],
      ['Menu', 'Options', 'Pause']
    ] } },
    'Aim assist pulls your aim to an enemy near the line you point along, if nothing solid is in the way. Switch it off, change the stick deadzone or choose the button pictures under **Settings**, **Controller**. Choosing a text box opens an on-screen keyboard. If the controller disconnects, the game pauses.',
    { h: 'Changing the keys', id: 'keys' },
    { ul: [
      'Open **Settings** and then **Controls**, or press **Controls** in the pause menu.',
      'Click an action and press the new key. Each action can have up to three. A key that was in use moves over to the new action, so one key never does two things.',
      '`Backspace` clears an action, and `Esc` leaves it as it was.',
      '**Reset all keys to standard** brings back the table above.',
      'Hints on the screen show your own keys. They are remembered in this browser, for every world.'
    ] },
    { h: 'Your first ten minutes', id: 'first-ten' },
    { ol: [
      '**Punch a tree.** Hold left click on the lowest log and the whole tree falls. Aim for about 35 wood.',
      '**Press `E` and craft a [[workbench]]** (10 wood). Place it with right click. Tools, weapons, armor and furniture only unlock while you stand near it.',
      '**Craft a [[wood_pick]]** (8 wood). Bare hands cannot break stone or ore.',
      '**Dig 22 stone** and make a [[stone_pick]] (3 wood, 12 stone) and a [[stone_sword]] (2 wood, 10 stone). Iron ore needs the stone pickaxe.',
      '**Pick up coal** on the way. One wood and one coal make 6 torches. Hold a torch and it lights the way as you walk.',
      '**Build a shelter before 7 PM.** See [[#shelter|Building a shelter]] below.',
      '**Spend the first night digging down** from inside your house, looking for iron.'
    ] },
    { h: 'Building a shelter', id: 'shelter' },
    { fig: 'house.png', w: 960, ht: 420, alt: 'A small wooden house with a door, a workbench, a chest and torches', cap: 'A safe starter house: solid floor, sides and roof, a Wooden Door, and Wood Wall filling the whole background.' },
    { ol: [
      'Make a closed box of solid blocks. Wood, dirt or stone all work. Platforms are not solid.',
      'Leave a gap two tiles high with solid ground under it, and put a [[door]] there.',
      'Cover the inside with [[wood_wall]] or [[stone_wall]]. This is the step that stops monsters appearing indoors.',
      'Add a [[torch]] so you can see, a [[workbench]] and a [[chest]].',
      'Once you have 9 [[spiderweb]]s, make a [[bed]] and use it. You then come back here when you die.'
    ] },
    { note: 'Torches do not stop monsters from appearing. Only walls you placed yourself do. The dirt and stone backgrounds that come with the world do not count.' }
  ] },

  { id: 'order', title: 'Order of events', blocks: [
    'This is the route the gear steers you along. Only one thing is locked: the [[gear2_fist]] cannot be made until a boss has been beaten. Skip ahead on the rest whenever you think you can survive it.',
    { table: { head: ['Stage', 'Do this', 'You need', 'What it opens up'], rows: [
      ['1. Wood', 'Cut trees; craft a workbench, wood pickaxe and wood sword', '25 wood', 'Stone and coal'],
      ['2. Stone', 'Stone pickaxe and sword, torches, a house with a door and walls', '22 stone, 5 wood, plus the house', 'Iron ore and safe nights'],
      ['3. First caves', 'Open wooden chests and dig 28 or more tiles down', 'Torches, arrows or shurikens', 'Loot, coins and iron'],
      ['4. Iron', 'Iron pickaxe, sword and armor', '42 iron, 10 wood', 'Dungeon Brick, and 6 defense'],
      ['5. Getting around', 'Grappling Hook, then Teleport Potions', '6 iron, 2 wood; lenses for the potions', 'Fast climbing and a way home from anywhere'],
      ['6. Spider den', 'Clear a den, cut its webs and open its chest', 'A good sword, torches, potions', 'A Bed, which moves your spawn point'],
      ['7. Night hunting', 'Kill Night Eyes for lenses', 'A bow, shurikens or a good sword', 'Suspicious Eye and Shadow Armor'],
      ['8. Slime King', 'Craft a Slime Crown and use it', '20 gel, 5 iron', 'Royal Gel, and the Gear 2 recipe unlocks'],
      ['9. Dungeon', 'Follow the pause-menu hint to the far side of the world', 'Iron Armor, potions, 2 Teleport Potions', 'Rasengan, bones, Gear 2 materials'],
      ['10. Best gear', 'Shadow Armor and the Gear 2 Rubber Fist', '12 bones, 27 iron, 4 lenses, a Rubber Fist, 4 gel, and one boss beaten', 'Enough strength for the last fight'],
      ['11. Watcher Eye', 'Use a Suspicious Eye just after dark', '6 lenses, and 3 iron or 10 gel', 'Optic Staff'],
      ['12. Accessories', 'Cloud Boots, a Pilot Helmet, and 75 coins for the Wizard Tower', 'Clouds and rubber; a second Shadow Armor, lenses and Dungeon Brick', 'Double jumps, double speed or 50 more mana'],
      ['13. Trials', 'Heian-Era Sukuna, Thragg, and Juubidara & Juubito, from the Pets menu', 'Sukuna: nothing at all. Thragg: both world bosses beaten. The duo: The Shinobi Way. Gear is lent', 'Three of the four pets'],
      ['14. The Moon', 'Build a rocket, in a world made with [[#moon|To the Moon and Back!]]', '30 iron, 8 rubber, 2 lenses, 10 coal, and 5 coal a trip', 'Moonstone, Moon Boots and the Lunar Blade'],
      ['15. Afterwards', 'Expert, Hardcore, friends, or just building', 'Nothing', 'Whatever you like']
    ] } },
    { h: 'Why this order works', id: 'order-why' },
    { ul: [
      '**Iron first.** The pickaxe, sword and armor alone take 42 iron, and the hook, crown, kunai, fists and Shadow Armor all want more.',
      '**Slime King before the dungeon** if you want an easier time. He drops 12 to 22 iron and 3 to 5 potions, and you can fight him near home in daylight.',
      '**Dungeon before the Watcher Eye.** The Dungeon Chest always holds the Rasengan, and the guards drop the bones Shadow Armor needs.',
      '**Save your lenses.** The Suspicious Eye takes 6, Shadow Armor 4 and each Teleport Potion 1, so you will want more than 10. A Pilot Helmet takes 6 more: 2, and 4 for the Shadow Armor that goes into it.',
      '**Clouds whenever you like.** Platforms or a hook get you up there. [[cloud_boots]] cost 6 rubber and 20 cloud blocks, and make everything after them easier.'
    ] },
    { h: 'Events that happen by themselves', id: 'events' },
    { table: { head: ['Event', 'When'], rows: [
      ['[[#merchant|Traveling Merchant]] arrives', 'Between 8 AM and 3 PM while you are on the surface, at most once a day'],
      ['The merchant opens at the [[#tower|Wizard Tower]]', 'On about 1 day in 4, from day 2. A message tells you in the morning'],
      ['[[#miner|Miner Skeleton]] appears', 'While you are more than 40 tiles below the surface, at most once every 5 minutes'],
      ['Night monsters', 'From about 7 PM to 5:20 AM on the surface'],
      ['Red Slimes', 'From the second night on'],
      ['Blood Moon', 'About 1 night in 6, from the third night on. The sky turns red and monsters come thicker on the surface, until morning'],
      ['[[#king|Slime King]] turns up uninvited', 'From your 10th surface kill in one night, every kill has a 15% chance (25% on Expert) to bring him. Once a night at most.'],
      ['Dungeon guards return', '2 minutes after they die, once you have moved away from their post. Den spiders do the same'],
      ['Saplings grow', 'Between 2 and a half and 4 and a half minutes after planting']
    ] } }
  ] },

  { id: 'mechanics', title: 'Core mechanics', blocks: [
    { h: 'Health, healing and death', id: 'health' },
    { ul: [
      'You have **100 health**. Only [[monika_ribbon]] raises that number; armor is how you get tougher.',
      'After 5 seconds without being hurt you heal 3 health a second.',
      'A [[potion]] gives 50 health at once, then has a 20 second cooldown. Fish heal less, but are ready again sooner: see [[#fishing|Fishing]].',
      'After each hit nothing can hurt you for 0.8 seconds, and you are knocked back.',
      'There is **no fall damage** and no hunger. Under water your air lasts 20 seconds; after that you lose 9 health a second until you come up. See [[#water|Water]].',
      'Landing on a [[cloud]] from high up gives a soft bounce.',
      'When you die you come back at [[#beds|your bed]], or at the world spawn if you have none, after 2.5 seconds with full health and **everything you were carrying**.',
      'Dying during a boss fight ends it if no other player is alive. If you used a summoning item, you get it back.',
      'In **Hardcore**, dying deletes the world. [[yuris_pen]] can save you from that once.'
    ] },
    { h: 'Armor and defense', id: 'defense' },
    'Each point of defense takes one point off every hit, down to a minimum of 1. Against a Green Slime (8 damage), Iron Armor leaves 2 and Shadow Armor leaves 1. Armor only counts while it is in the **Armor Slot**: press `E` and click the set to wear it. You can swap at any moment.',
    { h: 'The accessory slot', id: 'accessory-slot' },
    'Below the armor in the `E` panel is one **Accessory Slot**. Click an accessory to wear it, click another to swap, or click the slot to take it off. Only the one you are wearing works; the rest just sit in your inventory.',
    { table: { head: ['Accessory', 'What it does', 'How to get it'], rows: [
      ['[[moon_boots]]', 'Jumps 1.6 times as high, and you fall slowly', 'Craft them, in [[#moon|Moon]] worlds'],
      ['[[pilot_helmet]]', '2 times running speed', 'Craft it from a Shadow Armor'],
      ['[[cloud_boots]]', 'Double jump, and jumps 1.2 times as high', 'Craft them, or open cloud chests'],
      ['[[yuris_pen]]', 'Saves you from death once, then Frenzy', 'Dungeon and spider den chests'],
      ['[[amulet_sparking]]', '50 more mana', 'The merchant at the Wizard Tower'],
      ['[[monika_ribbon]]', '50 more health and 50 more mana', 'Craft it, in [[#ddlc|DDLC+]] worlds']
    ] } },
    'They add to your armor. A Pilot Helmet over Shadow Armor runs at 2.3 times normal speed.',
    { h: 'Frenzy', id: 'frenzy' },
    'When a hit would kill you while you wear [[yuris_pen]], you stay where you are with 50 health and go into a Frenzy: **1.5 times speed and 1.5 times damage for 6 seconds**. The pen then needs 5 minutes to recover, shown as a countdown in the corner. Dying in that time is a normal death, and gives you a ready pen when you come back.',
    { h: 'Beds and your spawn point', id: 'beds' },
    { ul: [
      'A [[bed]] needs two free tiles side by side with solid ground under both, and room for you to stand.',
      'Right click it or press `F` to make it **your** spawn point. Dying and Teleport Potions then bring you there.',
      'Each player has their own, and any number of players can use the same bed.',
      'If the bed is broken or walled in, you go back to the world spawn.',
      'Beds show on the [[#map|map]]. Yours has a gold frame.'
    ] },
    { h: 'Moving', id: 'moving' },
    { ul: [
      'You run about 8.4 tiles a second and can jump onto a wall 4 tiles high. In [[shadow_armor]] that becomes 9.7 tiles a second and 5 tiles.',
      'Jumps are forgiving: you can still jump a moment after walking off an edge, and a jump pressed just before landing still counts.',
      'You pass up through platforms, workbenches and chests, and can stand on top of them.',
      '[[spiderweb]]s slow you to a crawl. Cut them with a sword or jump your way out.',
      'The [[grapple]] reaches 20 tiles and pulls you in. Press jump to let go with a hop; otherwise you hang there.'
    ] },
    { h: 'Equipment is manual', id: 'equipment' },
    { ul: [
      '**Pickaxes** mine, and hit weakly.',
      '**Swords and the Kunai** only fight. The only blocks they break are spiderwebs, which they cut at once.',
      '**Anything else**, or an empty slot, means bare hands for mining and hitting, unless the item has its own action, like the bow.',
      'New items go into an empty hotbar slot if there is one. If the hotbar is full, press `E`, select a slot, and click the item.',
      'In the `E` panel, Shift+click a hotbar slot to empty it. The item stays in your inventory.',
      'The inventory has no size limit, and stacks can be any size.'
    ] },
    { h: 'Mining', id: 'mining' },
    'You can reach 6.5 tiles. Each block needs a minimum pickaxe, and a better one also digs faster. The times are seconds per block; "no" means it cannot be broken with that tool.',
    { table: d.miningTable },
    { ul: [
      'Breaking something you placed gives it back, so building mistakes cost nothing.',
      'On Expert, coal and iron have a 35% chance to drop double.',
      'Bombs ignore pickaxe strength. They break iron ore and hand you the pieces whatever you are holding.',
      'A chest with something in it cannot be broken, and neither can the block under any chest.',
      'Hold a wall item and left click to take a background wall down.',
      'Felled trees do not come back by themselves, but most drop a [[sapling]] you can plant. Grass does not spread.'
    ] },
    { h: 'Building', id: 'building' },
    { ul: [
      'New blocks must touch another block or a background wall. The outline at the cursor shows whether the spot works.',
      'Torches and trophies need a wall behind them, or a solid block beside or below them. They cannot hang from a ceiling.',
      'Workbenches and chests need solid ground or a platform below. Doors need solid ground and two free tiles.',
      'If the support goes, the item drops straight into your inventory. A chest that loses its floor to a bomb gives you its contents too.'
    ] },
    { h: 'Growing trees', id: 'growing' },
    { ul: [
      'Cutting a whole tree has a 60% chance to give a [[sapling]], and now and then two.',
      'Plant it on dirt or grass with an empty tile above. Right click to place it, like any block.',
      'It becomes a full tree in 2 and a half to 4 and a half minutes, while the world is running. It needs at least 6 free tiles above the ground; until it has them, it waits.',
      'Pulling a sapling up gives it back.'
    ] },
    { h: 'The map', id: 'map' },
    { ul: [
      'A small map sits in the top right corner. `M` switches between small, full size and off, and your choice is remembered.',
      'It starts empty and fills in with whatever you have seen lit up on your screen. Dark caves stay blank until you bring a light.',
      'You are the blinking dot. Other players are light blue dots, and beds are small red beds.',
      'Your own bed and other players stay on the edge of the small map when they are too far away to fit, so you can tell which way to go.',
      'What you have explored is saved with the world. A guest\'s map is kept in their own browser, for the last world they joined.'
    ] },
    { h: 'Water', id: 'water' },
    { ul: [
      'Lakes lie in the valleys, with sand on the bottom, and pools fill the low ends of caves. Water is made of whole blocks and **flows**: it falls, runs over edges and levels out. Dig under a lake and it drains into your tunnel. None of it is lost on the way.',
      'In water you move at about 60% speed and sink slowly. Hold `Space` to swim up and `S` to dive. Jumping at the edge gets you out.',
      'A bar shows your **air**: 20 seconds. Empty, it costs 9 health a second. It refills as soon as your head is out. A [[space_suit]] never runs out.',
      'You can build straight into water. Blocks take its place.',
      'A [[bucket]] picks up one block of water and a [[water_bucket]] pours it out again, so you can dig your own pond.',
      'In multiplayer the host moves the water and everybody sees the same. There is no lava.'
    ] },
    { h: 'Fishing', id: 'fishing' },
    { fig: 'fishing.png', w: 960, ht: 420, alt: 'The player on the sandy edge of a lake with a fishing rod, the float lying on the water', cap: 'Waiting for a bite.' },
    { ol: [
      'Make a [[fishing_rod]] from 8 wood and 1 [[cloth]] at a workbench, and select it.',
      'Click on water. The float flies out and settles. The water needs at least 14 connected blocks, or the game tells you it is too small.',
      'Wait. Small twitches are only nibbles.',
      'When the float is pulled under, with a splash and a yellow **!**, click again within about a second. Too late and it gets away, but the line stays out.'
    ] },
    { table: { head: ['Catch', 'By day', 'At night', 'Underground', 'Good for'], rows: [
      ['[[bass]]', '38%', '19%', 'None', '12 health'],
      ['[[trout]]', '26%', '26%', '25%', '18 health'],
      ['[[glow_eel]]', '8%', '27%', '44%', '20 health and 50 mana'],
      ['[[wood_crate]]', '11%', '11%', '11%', '8 to 20 coins and two supplies'],
      ['[[old_boot]]', '10%', '10%', '10%', 'Two make a [[rubber]]'],
      ['[[iron_crate]]', '4%', '4%', '7%', '25 to 60 coins and three better things'],
      ['[[golden_carp]]', '3%', '3%', '3%', '35 to 70 coins']
    ] } },
    'Right click a fish to eat it, or a crate or Golden Carp to open it. One Bass or Trout and one coal make a [[cooked_fish]], anywhere, which heals 40. Healing Potions and fish share one wait, which is 8 to 12 seconds after a fish and 20 after a potion.',
    { h: 'Light', id: 'light' },
    'A torch lights about 10 tiles of open space and a [[lantern]] slightly more. **Holding a torch** lights the area around you almost as well as placing one, without using it up, and other players see by it too. Solid blocks soak light up much faster than air. Light only helps you see: it has no effect on which monsters appear.',
    { h: 'Mana', id: 'mana' },
    'You have 40 mana, or 90 with the [[amulet_sparking]] or [[monika_ribbon]]. It refills at 14 a second, starting a little under a second after your last spell. The bar appears once you own the amulet or something that uses mana: the [[wand_sparking]] (5 a shot), the [[optic_staff]] (5) or the [[rasengan]] (20). In worlds made with [[#shinobi|The Shinobi Way]] it is always there, because each dash costs 5.',
    { h: 'Coins', id: 'coins' },
    'Most monsters drop a [[coin]] or more, and every chest the world makes has some. Spend them at [[#npcs|merchants]], or put them in a [[#piggy|Piggy Bank]] to unlock addons and the [[#pets|Pets]] menu. You cannot sell things.',
    { h: 'Crafting', id: 'crafting' },
    { ul: [
      'Some recipes work anywhere. The rest need a workbench within about 4 tiles to either side and 3 tiles up or down.',
      'Ingredients come from your inventory only, so take materials out of chests first.',
      'You can own one of each tool, weapon and armor set. The recipe says **Owned** while you have it.',
      'The [[gear2_fist]] says **Beat a boss first** until the Slime King or the Watcher Eye has been beaten in that world. In multiplayer it counts for everyone.',
      'Making the [[gear2_fist]] uses up the Rubber Fist and keeps its hotbar slot. A [[pilot_helmet]] uses up a Shadow Armor, even the one you are wearing.'
    ] },
    { h: 'Saving', id: 'saving' },
    { ul: [
      'The world saves every 20 seconds, and when you pause, quit, close the tab or beat a boss.',
      'Worlds are stored in this browser on this computer. Clearing site data deletes it, and private windows usually forget it.',
      'Monsters and merchants are not saved.',
      'Worlds from older versions still load. The first time, they gain whatever they were missing: clouds, spider dens, the Wizard Tower, mineshafts and lakes, well away from you and anything you built. Chests that are already there stay.',
      'Clicking away from the game pauses it. A multiplayer world keeps running while the menu is open.'
    ] },
    { h: 'Several worlds', id: 'worlds' },
    { ul: [
      '**Continue** opens the world you played last. **My Worlds** lists all of them, newest first, with size, difficulty and day.',
      'Next to each name is a tag with the addons that world was made with, such as [DDLC+, Features+], or [Vanilla] for none.',
      'Each world keeps **its own character**: inventory, hotbar, armor, accessory, spawn point and map. Nothing carries over, except the coins you put in a [[#piggy|Piggy Bank]].',
      'From the list you can play, download or delete a world. Delete asks you to click twice, and there is no undo.',
      'You can keep up to 30. The list shows how full the browser storage is: a Medium world takes roughly 1 to 2%, a Huge one about 4%. If it runs out, the game tells you and keeps running; download a world and delete it to make room.'
    ] },
    { h: 'Download and upload a world', id: 'files' },
    { ul: [
      '**Download** is next to each world in My Worlds, and in the pause menu. It saves your whole world as one small `.json` file: blocks, chests, items, map and guests.',
      '**Upload World** is in My Worlds, or on the title screen if you have no worlds yet. Pick a file and the game checks it, then shows its name, size, difficulty and day before anything happens.',
      'It is added to your list as a new world. Nothing you already have is replaced.',
      'The addons it was made with come along, whether or not you own them.',
      'Damaged files, and files that are not Experimental worlds, are refused and change nothing.',
      'Use this to keep a backup or move to another computer. Your Piggy Bank coins and unlocked addons stay in the browser and are not part of the file. In multiplayer only the host can download the world.',
      'To keep or move **everything** (all worlds, coins, addons, pets, achievements and settings), use **Settings**, **Saves**, **Back up everything**. Restoring that file replaces what is there, after asking. It also works between the website and the Windows app.'
    ] },
    { h: 'Settings', id: 'settings' },
    'Open them from the title screen, the pause menu, the gear in the corner, or with `O`. They are remembered in this browser and apply to every world. The pages are **Sound & display**, **Controls**, **Controller**, **Character** and **Saves**. The Windows app adds **Desktop app**, with fullscreen and Discord.',
    { table: { head: ['Setting', 'What it does'], rows: [
      ['Mute', 'Silences everything. Same as `N`'],
      ['Sound Volume', 'Effects such as digging, hits and menus'],
      ['Music Volume', 'The [[#soundtrack|soundtrack]]. At 0 it is off'],
      ['Zoom', 'Same as `[` and `]`'],
      ['Map', 'Off, small or full. Same as `M`'],
      ['FPS counter', 'Same as `F3`'],
      ['Damage numbers', 'The red and white numbers over anything that is hit'],
      ['Screen shake', 'Turn it off if slams and bombs bother you'],
      ['Player names', 'Names and health bars over other players'],
      ['Controls hint at start', 'The key list shown when a world opens'],
      ['Controls', 'Every key, and a button to reset them. See [[#keys|Changing the keys]]'],
      ['Character', 'Hair, skin and clothes, with [[#features|Features+]]']
    ] } },
    'The volume and sound settings of the website itself still count: these sliders work on top of them.',
    { h: 'The menus', id: 'menus' },
    'The **title screen** has three groups: playing (Continue, My Worlds, Create New World, Multiplayer), your collection (Workshop, Pets, Bestiary, Achievements), and options (Settings and this guide). The **pause menu** is sorted the same way: your collection, this world, and the game. It fits on the screen without scrolling. The list of keys has moved from there to **Controls**.',
    { h: 'The Bestiary', id: 'bestiary' },
    'Open **Bestiary** on the title screen or in the pause menu. It lists all 15 enemies and bosses in four groups: monsters, the Moon, bosses and trials. You see a dark shape until you have met one. After that its page shows its picture, how often you have defeated it, where it lives, its health and damage, what it drops and how to deal with it. It is shared by all your worlds.',
    { h: 'Sound effects', id: 'sfx' },
    'Every sound is made by the game while you play; there are no audio files. They all follow Mute and Sound Volume. Some of them are worth listening for:',
    { table: { head: ['Sound', 'What it means'], rows: [
      ['A heavy wooden clunk with a small bell', 'Mahoraga\'s wheel moved one notch. After the last one comes a rising chord: it has adapted'],
      ['A bright metallic ring', 'Something hit an adapted Mahoraga and did nothing'],
      ['Two short beeps', 'A cut, a lightning bolt or a tail strike is about to land'],
      ['A plop, then a splash and a short alarm', 'Your float has landed; something is biting'],
      ['A whine that climbs for a second and a half', 'The Tailed Beast Bomb is charging'],
      ['A low bell and a rumble', 'Sukuna has opened his domain'],
      ['A deep thud instead of a click on a hit', 'You did 25 damage or more']
    ] } },
    'Swords, dashes, teleports, landings, menus and the hotbar have their own sounds too.',
    { h: 'The soundtrack', id: 'soundtrack' },
    'Sixteen themes, played live by the game and not from audio files. They fade into each other as you move. A theme goes on your [[jukebox]] list the first time you hear it, and stays there for every world.',
    { table: { head: ['Theme', 'When it plays'], rows: [
      ['Green Hills', 'On the surface by day'],
      ['First Light', 'On the surface between about 4 and 7:30 in the morning'],
      ['Still Water', 'Beside a lake by day, and whenever you swim or fish'],
      ['Quiet Stars', 'On the surface at night, and on the title screen'],
      ['Hearth and Planks', 'While you stand in front of walls you built: your home'],
      ['Above the Clouds', 'On a cloud, or more than about 12 tiles above the ground'],
      ['Blood Moon', 'On the surface during a Blood Moon'],
      ['Deep Water', 'Underground: tunnels, caverns and spider dens'],
      ['End of the Line', 'In a mineshaft'],
      ['One Sixth', 'On the Moon'],
      ['Brick and Bone', 'Inside the dungeon'],
      ['Crown and Eye', 'While the Slime King is alive, wherever you are'],
      ['It Never Blinks', 'While the Watcher Eye is alive, wherever you are'],
      ['The Conqueror', 'The [[#thragg|Thragg]] trial'],
      ['Ten-Tailed Storm', 'The [[#duo|Juubidara & Juubito]] trial'],
      ['Malevolent Shrine', 'The [[#sukuna|Heian-Era Sukuna]] trial']
    ] } },
    { h: 'The Jukebox', id: 'jukebox' },
    { ul: [
      'Craft a [[jukebox]] from 12 wood and 4 iron at a workbench, and place it on solid ground.',
      'Right click it or press `F` to see the themes. Ones you have not found yet show a hint instead of a name.',
      '**Loop** repeats a theme, **Play once** stops at its end, and **Play all** goes through every theme you have found.',
      'It replaces the music for anyone within about 26 tiles, and goes quiet for you when you walk away. Boss music always wins.',
      'It keeps playing after you save and load. In multiplayer everyone can use it and hears the same theme.'
    ] },
    'Browsers do not let a page make sound until you click or press a key.'
  ] },

  { id: 'time', title: 'Day, night and spawning', blocks: [
    'One game hour is 25 real seconds, unless the world was made with another [[#custom|day speed]]. A new world begins at 7:30 AM on day 1.',
    { table: { head: ['Clock', 'What changes'], rows: [
      ['6:00 AM', 'The day counter goes up'],
      ['7:00 AM', 'Full daylight. Night Eyes fly away and the Watcher Eye leaves'],
      ['8 AM to 3 PM', 'The Traveling Merchant can arrive'],
      ['8 AM to 5 PM', 'On some days, he can be found at the Wizard Tower'],
      ['6:00 PM', 'The light starts to fade'],
      ['About 7:00 PM', 'Night monsters begin, and the merchant packs up'],
      ['7:30 PM', 'Fully dark'],
      ['4:30 AM', 'The sky begins to brighten'],
      ['About 5:20 AM', 'Night monsters stop appearing']
    ] } },
    { h: 'How many monsters', id: 'caps' },
    'Monsters appear 22 to 39 tiles to one side of you. The game stops adding them once this many are alive:',
    { table: { head: ['Where and when', 'Most at once', 'Time between attempts'], rows: [
      ['Surface, day', '4', '4 seconds'],
      ['Surface, night 1', '3', '6 seconds'],
      ['Surface, nights 2 and 3', '4', '5 seconds'],
      ['Surface, night 4 onward', '5', '4 seconds'],
      ['Surface, Blood Moon', '2 more than that night would have', '2.8 seconds'],
      ['Underground', '6', '2.5 seconds'],
      ['In a mineshaft', '2', '7 seconds']
    ] } },
    { ul: [
      'Expert allows 1.5 times as many and adds them 1.5 times as fast.',
      'Each extra player raises the limit by half.',
      'You count as underground when you are more than 6 tiles below the surface above you.',
      'No ordinary monsters appear while a boss is alive, apart from the slimes the Slime King makes, the dungeon guards and den spiders.',
      'Monsters more than 70 tiles away are removed.'
    ] },
    { h: 'What appears where', id: 'where' },
    { table: { head: ['Place', 'Mix'], rows: [
      ['Surface, day', 'Green Slimes'],
      ['Surface, night', '25% Zombies, 35% Night Eyes, 40% slimes. From night 2, about a third of those slimes are red'],
      ['Caves down to 50 tiles', 'Blue Slimes'],
      ['Caves below 50 tiles', 'Half Skeletons, half Blue Slimes'],
      ['Mineshafts', 'Half Zombies, half Spiders, at any time of day'],
      ['Spider dens', '4 Spiders each, on top of the cave monsters'],
      ['Dungeon', 'Only its own Skeleton guards'],
      ['On the Wizard Tower\'s roof, or inside it', 'Nothing'],
      ['In front of walls you built', 'Nothing']
    ] } }
  ] },

  { id: 'world', title: 'The world and its structures', blocks: [
    { fig: 'world.png', w: 1200, ht: 480, wide: true, alt: 'Cutaway map of a small world showing hills, caves, clouds, a tower on the right, a timber mineshaft and a brick dungeon at the lower left', cap: 'A whole Small world (seed 3), drawn by the game. The dungeon is the blue building at the lower left, the Wizard Tower stands on the right, the brown galleries on the left are a mineshaft, the pale patches underground are the two spider dens, and the blue patches in the ground are water.' },
    { h: 'Layers', id: 'layers' },
    'The corner of the screen shows your depth, measured from the average ground level. The depths below are measured from the ground directly above you, so on a hill or in a valley the two differ.',
    { table: { head: ['Tiles down', 'What is there'], rows: [
      ['14 to 26 above', 'Clouds, some with a chest'],
      ['Surface', 'Grass, trees, sand patches, cave mouths and the Wizard Tower'],
      ['First 5 to 9', 'Dirt, usually 5 to 9 tiles deep. Worlds made by older versions have none in roughly their right-hand third'],
      ['4 to 28', 'Shallow wooden chests'],
      ['4 to 90', 'Coal'],
      ['14 and below', 'Cave tunnels'],
      ['28 and below', 'Iron ore, all the way to the bottom'],
      ['29 to 90', 'More wooden chests'],
      ['30 to 110', 'Spider dens'],
      ['35 and below', 'Large open caverns'],
      ['Below 40', 'The Miner Skeleton can visit'],
      ['45 and below', 'Mineshafts, measured from the average ground level'],
      ['Below 50', 'Skeletons'],
      ['55 and below', 'Iron Chests'],
      ['Bottom 3 or 4', 'Bedrock, which nothing can break']
    ] } },
    { h: 'Natural places', id: 'places' },
    { entry: { id: 'trees', name: 'Trees', sprite: 't-log', tag: 'Surface', body: 'A trunk 5 to 9 logs tall under a round crown. Cut the lowest log and everything above comes down: one [[wood]] per log, plus some [[leaves]] and often a [[sapling]]. You can walk in front of trunks and leaves, and the Grappling Hook does not catch on them.' } },
    { entry: { id: 'sand-patches', name: 'Sand patches', sprite: 'i-sand', tag: 'Surface', body: 'Strips 12 to 28 tiles wide and up to 5 deep: about 4 in a Small world, 7 in Medium and 11 in Large. They are the only source of [[sand]], which both potions need. Dig a whole patch when you find one.' } },
    { entry: { id: 'lakes', name: 'Lakes and pools', sprite: 't-water', tag: 'Surface and caves', body: 'Lakes fill valleys on the surface, a few in every world, and pools lie at the bottom of caves. You can swim, dive and fish in them, or carry the water off in a bucket. Features+ can leave them out of a world.' } },
    { entry: { id: 'cave-mouths', name: 'Cave mouths', sprite: 't-grass', tag: 'Surface', body: 'Openings where a tunnel breaks through the ground and leads down. Up to 4 in a Small world, 7 in Medium and 11 in Large, never right beside the spawn. Everywhere else the top 6 tiles are unbroken, so you have to dig.' } },
    { entry: { id: 'tunnels', name: 'Tunnels and caverns', sprite: 'i-stone', tag: 'Underground', body: 'Winding tunnels run through the whole underground and often connect. From about 35 tiles down they open into caverns. Carry platforms: tall shafts are easy to drop into and awkward to climb without a hook.' } },
    { entry: { id: 'clouds', name: 'Clouds', sprite: 'i-cloud', tag: 'Sky', facts: [['Height', '14 to 26 tiles above the ground'], ['Chest', 'On about 1 cloud in 3']], body: 'Solid islands of [[cloud]], 9 to 21 tiles wide. Stack platforms, or fire a [[grapple]] from a hill, to get up. Landing on one from far above gives a soft bounce. They do not shade the ground below, and any pickaxe or bare hands will dig them up.' } },
    { h: 'Loot chests', id: 'loot-chests' },
    'Chests are filled when the world is made and never refill. Once empty, you can break one and take it home.',
    { entry: { id: 'wooden-chests', name: 'Wooden loot chest', sprite: 'i-chest', tag: 'Structure', facts: [['Depth', '4 to 90 tiles down'], ['Rare weapon', '20% of chests']], body: 'Found on cave floors, and only a handful per world. The first ones are shallow enough to reach on day 1. Ones more than 25 tiles down are titled Old Chest.' } },
    { entry: { id: 'iron-chests', name: 'Iron loot chest', sprite: 'i-iron_chest', tag: 'Structure', facts: [['Depth', '55 tiles and below, plus 2 in the dungeon'], ['Rare weapon', '65% of chests']], body: 'Grey reinforced chests with bigger stacks and much better odds of a weapon or tool.' } },
    'What is inside is listed under [[#loot|Loot tables]].',
    { h: 'Spider dens', id: 'dens' },
    'Low, wide hollows full of webs, 30 to 110 tiles down. A tunnel leads off to one side, usually into a nearby cave.',
    { fig: 'den.png', w: 672, ht: 288, wide: true, alt: 'A cave hollow lined with spiderwebs, with a chest on its flat floor', cap: 'A spider den: webs around the edges, a flat floor, and a chest in the middle.' },
    { ul: [
      'Each den has 4 [[#spider|Spiders]] and one chest with its own [[#loot-den|loot]], including a chance at [[yuris_pen]].',
      'Select a sword and drag it over the webs to clear them fast. Every web you break is a [[spiderweb]].',
      'Three webs make a [[cloth]], and three cloth and some wood make a [[bed]]. One den has plenty.',
      'Dead spiders return after 2 minutes once you have moved at least 9 tiles away from their post.',
      'You will see a den on the map as a pale, speckled patch once you have lit it up.'
    ] },
    { h: 'Mineshafts', id: 'mines' },
    'Old timber tunnels, 44 to 66 tiles long, on 2 or 3 levels. **The pause menu tells you how far away the nearest one is and how deep.**',
    { fig: 'mine.png', w: 768, ht: 300, wide: true, alt: 'Cutaway of a two-level mineshaft with wooden frames, torches, rails and two chests', cap: 'A mineshaft: rails on the floor, wooden frames, and platforms down the shaft that joins the levels.' },
    { ul: [
      'Each level has a chest, with its own [[#loot-mine|loot]]: always coins and iron, often coal, rails, torches and bombs.',
      'It is much calmer than the caves around it. At most 2 monsters are about at once, only [[#zombie|Zombies]] and [[#spider|Spiders]], and they come far less often. Cave monsters do not appear inside.',
      'Both ends of the top level lead out toward nearby caves. If you dig, you can also drop straight in.',
      'Every second frame has a torch, so you can see where you are going.',
      'The frames give [[wood]], the rails give [[rail]]s, and the background can be taken down as [[wood_wall]].'
    ] },
    { h: 'The Wizard Tower', id: 'tower' },
    'One per world, standing on the surface. **The pause menu tells you how far away it is, and in which direction.**',
    { fig: 'tower.png', w: 516, ht: 396, alt: 'Cutaway of a three-floor purple brick tower with a red pointed roof', cap: 'Workbench on the ground floor, a chest and the merchant\'s spot on the top floor.' },
    { ul: [
      'Three lit floors joined by platforms, with a door on each side and a [[workbench]] on the ground floor. Nothing spawns inside, so it is also a good first shelter.',
      'The chest on the top floor has [[#loot-tower|travel supplies]].',
      'On about 1 day in 4, from day 2, the message "A light burns in the Wizard Tower today" appears. Get there between 8 AM and 5 PM and the [[#merchant|Traveling Merchant]] will be on the top floor with the [[amulet_sparking]].',
      'The bricks and walls can be taken. Leave the top floor in place, or he has nowhere to stand.'
    ] },
    { h: 'The Dungeon', id: 'dungeon' },
    'Every new world has one, deep down on the far left or far right. **The pause menu tells you which side and how deep.** It is three floors of blue brick guarded by 7 Skeletons, with the [[dungeon_chest]] behind a door at the very end.',
    { fig: 'dungeon.png', w: 656, ht: 336, wide: true, alt: 'Cutaway of the three-floor dungeon with numbered places', cap: 'The same dungeon up close. About half of all dungeons are the mirror image of this one.',
      marks: [[89, 25], [36, 25.5], [18.3, 36], [55.5, 52], [81.7, 63], [32.3, 75], [20.1, 75]] },
    { text: [
      '+--------------------------------------------------------+',
      '|           |            |            |                  +------',
      '|  FLOOR 1      [2] iron chest                      [1] ENTRANCE',
      '|-[3]----------------------------------------------------+------',
      '|           |            |            |                  |',
      '|  FLOOR 2               [4] iron chest                  |',
      '|--------------------------------------------------[5]---|',
      '|             #            |               |             |',
      '|  [7] CHEST [6] door                          FLOOR 3   |',
      '+--------------------------------------------------------+'
    ].join('\n') },
    { ol: [
      '**Entrance.** Always faces the middle of the world, lit by a torch. A tunnel leads out toward the nearest cave.',
      '**Iron Chest** on the top floor. 2 guards stand on this floor.',
      '**First shaft**, at the far end, with platforms.',
      '**Iron Chest** on the middle floor, which has 3 guards.',
      '**Second shaft**, back on the entrance side.',
      '**Door** to the treasure room. 2 guards are on the bottom floor.',
      '**Dungeon Chest**, on a low step between two lanterns.'
    ] },
    { ul: [
      'Walk in through the tunnel, or mine through the wall with an iron or bone pickaxe. Bombs do nothing to Dungeon Brick.',
      'Guards have 56 health, a quarter more than normal Skeletons, and drop the usual bones and coins.',
      'A dead guard can return after 2 minutes, when someone is 13 to 52 tiles from its post. Keep moving and the floors behind you stay quiet; wait around and you can farm bones.',
      'No other monsters appear inside.',
      'Drink a Teleport Potion to go straight home with the loot.',
      'You can mine the brick and take down the dungeon walls to build with.'
    ] }
  ] },

  { id: 'enemies', title: 'Enemies', blocks: [
    'All monsters hurt you by touching you. The numbers are for Classic and Hardcore, with Expert in brackets, and damage is before your armor.',
    { monster: { id: 'green-slime', type: 'slime', kind: 'green', sprite: 'm-slime-green', name: 'Green Slime', where: 'Surface, day and night', drops: '1 to 2 [[gel]]; 60% chance of 1 [[coin]]', body: 'The first thing you will meet. It waits between hops, so step back when it jumps and hit it when it lands.' } },
    { monster: { id: 'blue-slime', type: 'slime', kind: 'blue', sprite: 'm-slime-blue', name: 'Blue Slime', where: 'Underground', drops: '1 to 2 [[gel]]; 60% chance of 1 to 3 coins', body: 'A tougher, slightly faster slime, and the main source of gel in caves.' } },
    { monster: { id: 'red-slime', type: 'slime', kind: 'red', sprite: 'm-slime-red', name: 'Red Slime', where: 'Surface at night, from night 2', drops: '2 to 3 [[gel]]; 60% chance of 2 to 4 coins', body: 'The strongest normal slime, and the best one to farm for a Slime Crown.' } },
    { monster: { id: 'zombie', type: 'zombie', sprite: 'm-zombie', name: 'Zombie', where: 'Surface at night, and mineshafts at any time', drops: '2 to 6 coins', body: 'Slow and steady. It climbs steps and jumps walls about 3 blocks high. It cannot open doors: it stands outside and knocks, which is only noise.' } },
    { monster: { id: 'night-eye', type: 'nighteye', sprite: 'm-nighteye', name: 'Night Eye', where: 'Surface at night', drops: '75% chance of a [[lens]] (sometimes 2); 1 to 3 coins', body: 'Flies in long swoops and carries its speed past you. Wait for it to come in, or use arrows and shurikens. Any still alive at 7 AM fly off and take their lenses with them.' } },
    { monster: { id: 'spider', type: 'spider', sprite: 'm-spider', name: 'Spider', where: 'Spider dens and mineshafts', drops: '1 to 2 [[spiderweb]]; 2 to 5 coins', body: 'Quick on the ground, climbs straight up walls, and leaps at you from 6 tiles away. Fight on clear floor: webs slow you but not the spiders. After a leap it pauses for a moment, and that is the time to hit it.' } },
    { monster: { id: 'skeleton', type: 'skeleton', sprite: 'm-skeleton', name: 'Skeleton', where: 'Caves below 50 tiles, and the dungeon', drops: '1 to 3 [[bone]]; 4 to 10 coins', body: 'The toughest common enemy, and the only source of bones outside the Dungeon Chest. It walks straight at you and jumps obstacles, so shoot it as it comes. Dungeon guards have 56 health (101 on Expert).' } },
    { monster: { id: 'crawler', type: 'crawler', sprite: 'm-crawler', name: 'Moon Crawler', where: 'On and under the surface of [[#moon|the Moon]]', drops: '4 to 9 coins; 60% [[stardust]], 40% [[moonstone]]', body: 'A hard shell on many legs. It runs at you and turns slowly. Low gravity gives you all the time you need to jump over it.' } },
    { monster: { id: 'drifter', type: 'drifter', sprite: 'm-drifter', name: 'Drifter', where: 'Above the craters and in the caves of [[#moon|the Moon]]', drops: '3 to 7 coins and 1 or 2 [[stardust]]', body: 'A glowing bell that floats towards you and through your jump. Hit it on its way in.' } },
    { note: 'Gel drops are one higher on Expert. If you carry [[royal_gel]], no slime will chase or hurt you.' }
  ] },

  { id: 'bosses', title: 'Bosses', blocks: [
    { entry: { id: 'king', name: 'Slime King', sprite: 'm-king', tag: 'Boss', facts: [
      ['Health', '700 (Expert 1260), plus 50% for each extra player'],
      ['Touch damage', '24 (38)'], ['Slam damage', '18 (29)'],
      ['Summon', 'Use a [[slime_crown]]: any time, anywhere with enough room'],
      ['Also', 'May turn up by himself on a busy night']
    ], body: '**What he does.** Three hops toward you, a short crouch, then one huge leap. The landing sends out a shockwave that hits anyone **standing on the ground** within 7 tiles.\n\nAt 85% health, and at every further 15% lost, he throws off 2 slimes, or 3 once he is under half. Below half health he also moves 35% faster. If you run or wall him off, he fades out and reappears near you.\n\n**How to beat him.** Clear a flat strip about 40 tiles wide. When he crouches, get ready; be in the air when he lands. Shoot him while he hops, and clear the small slimes when they crowd you. Iron Armor and 3 or 4 potions are a comfortable start.\n\n**Every player gets:** 25 to 40 gel, 12 to 22 iron, 3 to 5 Healing Potions, 60 to 90 coins, a [[trophy]], and [[royal_gel]] the first time. On Expert there are 10 more gel. In worlds made with [[#shinobi|The Shinobi Way]] there is a 50% chance of [[ninja_armor]] too, if you do not have it.' } },
    { fig: 'king.png', w: 960, ht: 420, alt: 'The player facing the Slime King on flat ground', cap: 'The Slime King in mid-fight.' },
    { entry: { id: 'eye', name: 'Watcher Eye', sprite: 'm-eye', tag: 'Boss, night only', facts: [
      ['Health', '900 (Expert 1620), plus 60% for each extra player'],
      ['Touch damage', '22 (35), then 29 (46) in phase 2'], ['Bolt damage', '16 (26)'],
      ['Summon', 'Use a [[suspicious_eye]] between about 7 PM and 5:20 AM'],
      ['Leaves', 'At 7 AM. You get the Suspicious Eye back']
    ], body: '**Phase 1.** It hovers about 8 tiles above you and fires a dark bolt every 1.4 seconds, sometimes three at once. Every few seconds it stops, glares, and charges once.\n\n**Phase 2**, at half health. It spins and tears open into a mouth. It is now half again as fast, hovers closer, fires a pair of bolts every second, and charges **three times in a row**.\n\nThe Eye and its bolts pass straight through blocks, so a roof will not protect you.\n\n**How to beat it.** Start right after dark: you then have close to 5 real minutes. Fight on open, flat ground and keep running sideways, because a charge aims at where you were when it began. Save your big hits for the pause after a charge. A bow works; shurikens, [[starfury]], the [[gear2_fist]] and the [[rasengan]] are quicker. Wear Shadow Armor if you can: bolts then do 6 damage instead of 16.\n\n**Every player gets:** 80 to 120 coins, 4 to 6 Healing Potions, 3 to 5 lenses, and the [[optic_staff]] the first time.' } },
    { fig: 'eye.png', w: 960, ht: 420, alt: 'The Watcher Eye in its second phase above the player at night', cap: 'The Watcher Eye in phase 2.' },
    { note: 'You can fight both bosses as many times as you like. If you quit during a fight you started with an item, the item is returned.' }
  ] },

  { id: 'npcs', title: 'NPCs and shops', blocks: [
    'Two merchants wander through the world. Walk up and press `F`, or right click them. They cannot be hurt, they only take coins, and they leave if you get more than 110 tiles away.',
    { entry: { id: 'merchant', name: 'Traveling Merchant', sprite: 'n-merchant', tag: 'Surface, daytime', facts: [
      ['Arrives', '8 AM to 3 PM while you are on the surface, once a day at most'],
      ['Stays', '3 minutes, or until 7 PM. A little over 4 minutes at the Wizard Tower'],
      ['At the tower', 'About 1 day in 4, between 8 AM and 5 PM'],
      ['Greeting', '"Rare goods from far away. Coins only!"']
    ], body: 'Appears 12 to 30 tiles away, and a message tells you. Each visit he carries **either** Starfury **or** the Frost Blade, never both. He is the main source of [[red_brick]] and [[lantern]]s; a few of each are built into the Wizard Tower and the dungeon.\n\nAt the [[#tower|Wizard Tower]] he sells everything below **and** the [[amulet_sparking]] for 75 coins.' } },
    { shop: 'merchant' },
    { entry: { id: 'miner', name: 'Miner Skeleton', sprite: 'n-miner', tag: 'Deep underground', facts: [
      ['Arrives', 'While you are more than 40 tiles below the surface'],
      ['Stays', '2 and a half minutes; at least 5 minutes between arrivals'],
      ['Greeting', '"Rattle rattle. Need tools for the deep?"']
    ], body: 'Friendly, despite looking like a Skeleton: look for the yellow helmet. He sells the [[bone_pick]], the fastest pickaxe in the game, which cannot be crafted.' } },
    { shop: 'miner' },
    { note: 'Bring 75 coins on deep trips and keep 110 for surface mornings. In multiplayer, merchants arrive near the host, and everyone can buy from them.' }
  ] },

  { id: 'workshop', title: 'Workshop and addons', blocks: [
    'Addons add items and features to the game. You unlock them once with coins from your [[#piggy|Piggy Bank]], in the **Workshop** on the title screen or in the pause menu, and then switch each one on or off whenever you like.',
    { table: { head: ['Addon', 'Price', 'What it adds'], rows: [
      ['[[#features|Features+]]', d.price.features + ' coins', 'Character customization, Tiny and Huge worlds, and Custom World Creation'],
      ['[[#ddlc|DDLC+]]', d.price.ddlc + ' coins', 'Rope, Hanging Rope, Monika\'s Ribbon and Yuri\'s Knife'],
      ['[[#shinobi|The Shinobi Way]]', d.price.shinobi + ' coins', 'Ninja Armor, a dash and the Summoning Scroll'],
      ['[[#moon|To the Moon and Back!]]', d.price.moon + ' coins', 'A rocket, the Moon, the Space Suit, Moon Boots and the Lunar Blade']
    ] } },
    { h: 'Addons are locked in when a world is made', id: 'addon-lock' },
    { ul: [
      'A world gets the addons that are **switched on at the moment you create it**, and keeps exactly those forever.',
      'Switching an addon on later does nothing in worlds you already have. Switching it off does not take it away from them either.',
      'The tag next to a world, such as [DDLC+, The Shinobi Way] or [Vanilla], shows what it has. The pause menu shows it too.',
      'Worlds from before the Workshop are [Vanilla].',
      'In a world without an addon, its recipes are hidden and its items cannot exist, not even through cheats.'
    ] },
    { h: 'The Piggy Bank', id: 'piggy' },
    { ul: [
      'Craft a [[piggy_bank]] from 8 iron at a workbench and place it on solid ground, in any world.',
      'Right click it or press `F`, then pay in 10, 100 or all of the coins you are carrying.',
      'The coins leave that world and join **one balance shared by all your worlds**. That balance pays for addons and for the [[#pets|Pets]] menu.',
      '**It only goes one way.** Coins you pay in cannot be taken out again, in any world. Keep enough for the merchants.',
      'You can have as many as you like; they all lead to the same balance. Breaking one gives you the bank back and loses nothing.',
      '**Worlds with cheats cannot pay in.** Coins are free there, so the bank refuses them and says why. Everything the balance buys works in all your worlds, and this keeps it fair.',
      'The balance belongs to your browser, so clearing site data deletes it. In multiplayer each player pays into their own.'
    ] },
    { h: 'Features+', id: 'features' },
    'The **Character** part of [[#settings|Settings]] opens up. Choose from 7 skin colors, 9 hair colors, 6 hair styles and 8 outfits, and decide whether your accessory is visible. Your look shows in every world made with Features+, and other players there see it. Armor covers your clothes, but not your hair unless it has a mask.\n\nThe world creation screen also gains two sizes: **Tiny** (400 x 200) and **Huge** (2400 x 500).',
    { fig: 'faces.png', w: 396, ht: 108, alt: 'Six characters with different hair, skin and clothes', cap: 'A few of the possible looks.' },
    { h: 'Custom World Creation', id: 'custom' },
    'With Features+ on, open **Custom World** on the creation screen. Everything starts at the standard value, and a world made with nothing changed is exactly the world you would get without it. Settings cannot be changed after the world is made.',
    { table: { head: ['Setting', 'Range', 'What it does'], rows: [
      ['Ore richness', '25% to 300%', 'How much coal and iron is in the ground'],
      ['Loot chests', '0% to 300%', 'Chests lying around underground. Dungeon, tower, den, mineshaft and cloud chests stay'],
      ['Trees', '0% to 300%', 'How thick the forests are. At 0% there are none, so wood only comes from chests and structures'],
      ['Day and night speed', '25% to 400%', 'From a 40-minute day down to 2 and a half minutes'],
      ['Hills', '0% to 200%', 'From completely flat ground to mountains and deep valleys'],
      ['Dungeon, Mineshafts, Wizard Tower, Spider Dens, Clouds, Lakes and pools', 'On or off', 'Leaves that structure out. So do its items: no dungeon means no Rasengan']
    ] } },
    { h: 'World presets', id: 'presets' },
    { ul: [
      '**Copy Preset** on the creation screen, or **Copy World Preset** in the pause menu of a world, copies one line that starts with EXP1. It holds the size, the exact seed and all custom settings.',
      '**Paste Preset** fills in the whole form from it. You can also paste the line into the box yourself.',
      'The same preset always makes the same world. Chest loot can differ if your addons are not the same as the ones it was made with; the form tells you.',
      'Anyone can share and use the seed and the normal sizes. Custom settings and the Tiny and Huge sizes need Features+ on both sides.',
      'A line that is cut off or has a typo is refused and changes nothing.'
    ] },
    { h: 'DDLC+', id: 'ddlc' },
    { ul: [
      '[[rope]] is in about 70% of all chests. You can also make 3 from a [[cloth]] or 2 from 6 [[leaves]], anywhere.',
      '[[hanging_rope]] takes 15 rope. Aim it at a merchant or another player within 9 tiles and click. They are stunned, fade out over a second and a half, and reappear at their own spawn point: a player at their bed or the world spawn, a merchant where they first arrived. **Nobody is hurt or loses anything.**',
      'Each throw uses up one Hanging Rope. A throw that misses uses nothing. It works on players even when Friendly Fire is off.',
      '[[monika_ribbon]] takes 15 cloth, and raises both your health and your mana by 50 while you wear it.',
      '[[yuri_knife]] takes 12 iron and [[yuris_pen]], which is used up. It stabs ten times a second.'
    ] },
    { h: 'The Shinobi Way', id: 'shinobi' },
    { ul: [
      '[[ninja_armor]] costs 25 iron, or the [[#king|Slime King]] drops it half the time. It has 8 defense, and you run 25% faster and jump a little higher.',
      '**Dash** with `Left Shift`, in the direction you are moving. It covers about 6 tiles, costs 5 mana and can be used twice a second. It works in the air and needs no item.',
      '[[summon_scroll]] takes 15 cloth. It is never used up.'
    ] },
    { h: 'To the Moon and Back!', id: 'moon' },
    { fig: 'moon.png', w: 960, ht: 480, alt: 'The player leaping high over grey ground beside a red and white rocket, with the Earth in a black sky', cap: 'One small step. The purple thing by the rocket is a Drifter, the grey one on the ground a Moon Crawler.' },
    { ol: [
      'Make a [[rocket]] at a workbench: 30 iron, 8 rubber, 2 lenses and 10 coal. Place it on solid ground with **open sky** above it.',
      'Have 5 [[coal]] on you, the fuel for one trip. Right click the rocket or press `F`, and again to confirm.',
      'You land next to a rocket on the Moon. Open that one the same way to fly home. **The way back is free.**'
    ] },
    { ul: [
      'The Moon is a map of its own, 540 x 180 tiles, and is saved with the world. What you dig, build and explore there stays. Each world has its own Moon.',
      '**Gravity** is a third of normal. You jump about 13 tiles high and come down slowly.',
      '**Air** lasts 90 seconds, then you lose health. It refills next to the rocket and wherever there is a wall behind you that was built: a small hut with [[hull_wall]] will do. In a [[space_suit]] you can stay as long as you like.',
      'Under the dust is [[moon_rock]] with iron, coal and glowing [[moonstone]], which needs a stone pickaxe or better. Shafts lead down into the caves on both sides of the landing site.',
      'Others were here first. Two small huts with an Iron Chest stand not far from the landing site, and a larger **moon base** lies further out. Its Dungeon Chest has a [[lunar_blade]], and up to 7 supply chests lie in the caves.',
      '[[#crawler|Moon Crawlers]] and [[#drifter|Drifters]] live there.',
      'The top right corner shows the direction and distance to the rocket. The rocket you came in cannot be broken up there, so there is always a way home. If you die, you come back near it.',
      'In multiplayer only the host can launch, and **everyone rides along**. Whoever joins later arrives where the others are.'
    ] },
    { h: 'Summoning allies', id: 'allies' },
    'Select the [[summon_scroll]] and right click. The menu lists every kind of enemy and boss that has been **defeated in that world**, and clicking one calls it to your side.',
    { table: d.allyTable },
    { ul: [
      'You have one ally at a time. Calling another replaces it, and the scroll needs 8 seconds in between. You can also send your ally home.',
      'It follows you, attacks anything hostile within about 15 tiles, and reappears next to you if it falls behind.',
      'Enemies it touches hurt it back for half their damage. After 4 quiet seconds it heals. If it is defeated, call it again.',
      'What it kills counts as your kill, so the coins and drops are yours.',
      'A blue bar over its head tells you it is on your side. Allies are not saved; call them again after loading.',
      'In multiplayer each player can have one. The list of defeated enemies is shared by everyone in the world.'
    ] },
    { h: 'Addons in multiplayer', id: 'mp-addons' },
    'The **host\'s world decides**. Everyone in it can use exactly the addons it was made with, whether or not they have unlocked them, and nothing else works there. When you join, a message tells you if that differs from your own Workshop, and the pause menu lists the world\'s addons.'
  ] },

  { id: 'pets', title: 'Pet Companions and trials', blocks: [
    'Pets belong to you, not to a world. The **Pets** menu costs **500 [[#piggy|Piggy Bank]] coins**, once; that also opens the trials. Anyone who already had a pet keeps access for free. Open **Pets** on the title screen or in the pause menu to see what each one needs, start its trial and equip it. One pet comes along at a time, in any world, vanilla ones too, unless it was made with **Disable Pets**, next to your armor, accessory and Summoning Scroll ally. A new pet starts at bond level 1 and needs a [[pet_house]] somewhere in the world before it will come along; from level 3 it follows you into any world. See [[#petbond|Pet Houses and bond levels]]. What pets defeat drops its loot for you. None of them can be hurt, except [[#mahoraga|Mahoraga]].',
    { h: 'Pet Houses and bond levels', id: 'petbond' },
    'Craft a [[pet_house]] from 1 bed, 2 cloth and 10 wood at a workbench and place it on solid ground. One is enough for the whole world and for all your pets. If it is broken, pets below level 3 leave until another one stands.',
    'Every pet has its own bond, from level 1 to 5. It grows by 1 for every 10 seconds together and by 1 for every hit the pet lands (8 for the Grim Reaper, which strikes rarely). Worlds with cheats and trials do not count. **Levels never change damage or speed.**',
    { table: { head: ['Level', 'Bond', 'What it brings'], rows: [['1', '0', 'Needs a Pet House'], ['2', '60', 'A trail of sparks'], ['3', '180', 'Follows you into any world, no Pet House needed'], ['4', '400', 'A glowing aura'], ['5', '800', 'A golden aura with orbiting stars']] } },
    'Trials lend your pet a place to stay: any pet you own can come, whatever its level. Each of the three arenas has its own layered scenery, with a ruined city, stone spires over a sea of clouds, or a temple town in the pines.',
    { entry: { id: 'ragnar', name: 'Ragnar', sprite: 'p-ragnar', tag: 'Pet', facts: [
      ['Unlock', 'Defeat the [[#king|Slime King]] and the [[#eye|Watcher Eye]], each in any world without cheats, then beat [[#thragg|Thragg]]'],
      ['Bite', '15 to 19'], ['Claws', 'Two rakes of 9 to 12'], ['Tail sweep', '14 to 18 to everything around it'], ['Pounce', '22 to 28, at most every 3 seconds'],
      ['Range', 'Charges enemies within 14 tiles, and stays within 18 tiles of you']
    ], body: 'An armored orange beast, as big as a horse, with a hooked beak full of fangs. It runs at your side and jumps walls. In a fight it takes turns biting and raking with its claws, spins and sweeps its tail when it is surrounded, and crouches to pounce on anything 4 to 8 tiles away. If it falls too far behind it appears next to you.' } },
    { fig: 'ragnar.png', w: 960, ht: 420, alt: 'The orange beast Ragnar raking with its claws among zombies', cap: 'Ragnar, using its claws.' },
    { entry: { id: 'reaper', name: 'The Grim Reaper', sprite: 'p-reaper', tag: 'Pet', facts: [
      ['Unlock', 'Defeat at least one of each of the 7 standard [[#enemies|enemies]], then pay 100 Piggy Bank coins in the Pets menu'],
      ['Damage', 'Any normal enemy: gone in one swing. Bosses: 10% of their full health'],
      ['Cooldown', '10 to 15 seconds']
    ], body: 'Drifts behind you, through walls if it has to. Every 10 to 15 seconds it picks the nearest enemy within 15 tiles and swings once. The Pets menu lists the enemies you still need.' } },
    { entry: { id: 'tentails', name: 'The 10 Tails', sprite: 'p-tails', tag: 'Pet', facts: [
      ['Unlock', 'Own [[#shinobi|The Shinobi Way]] in the Workshop, then beat [[#duo|Juubidara & Juubito]] and choose it, or win the Rematch if you chose [[#tenform|the transformation]] first'],
      ['At your side', 'A tail for 12 to 16 up close, an energy shot for 10 to 14 from up to 14 tiles away, every 2.6 seconds. 5 extra mana a second'],
      ['Jutsu', '`G`, or the button in the bottom right corner'],
      ['Lasts', '15 seconds, then 60 seconds from the call until the next one'],
      ['Range', 'Looks for enemies within 30 tiles']
    ], body: 'It floats behind your shoulder, a small version of itself, and attacks whatever comes near. It also gives you the **10 Tails Summoning Jutsu**: the small one disappears and the beast itself rises behind you, full-size, about 17 tiles tall, with ten tails that end in hands. It goes through its attacks in a fixed order and turns towards whatever is nearest. Bosses are hit like anything else. It does not break blocks or hurt players.' } },
    { entry: { id: 'tenform', name: 'Ten-Tails Jinchuriki Mode', sprite: 'p-form', tag: 'Transformation', facts: [
      ['Unlock', 'Choose it after your first win against [[#duo|Juubidara & Juubito]], or win the Rematch if you chose [[#tentails|the pet]] first'],
      ['Keys', '`R` to change, `Space` to rise, `S` to sink, `C` to block, `V` for the ultimate'],
      ['Bonus', '35% more speed, 35% more damage to monsters'],
      ['Orbs', 'Six. Each one hits for 20 to 24 before the bonus, and grows back in 1.1 seconds'],
      ['Ultimate', '10 hits of 26 to 30 before the bonus, about 4.5 tiles in every direction. Needs all six orbs, then 12 seconds to recover']
    ], body: 'Not a pet: it changes you, so you can use it together with one, in every world and for as long as you like. In the air you hover instead of falling.\n\nEvery ranged attack also throws one of your orbs, which bends towards the nearest enemy. While you block, the orbs close around you and each hit costs one orb instead of health. With none left, hits go through. Dying ends the form.\n\n**The ultimate** spends all six orbs at once. They gather above your head for 0.7 seconds while you can barely move, then fly where you aim as one sphere and burst on the first thing they touch. It never breaks blocks. Being stunned or bound while charging cancels it, and you keep the orbs.' } },
    { h: 'What the 10 Tails does', id: 'tails-moves' },
    { table: { head: ['Attack', 'Warning', 'What happens', 'Damage'], rows: [
      ['Tail strikes', 'Red marks on the targets', 'Three tails crash down one after another, on three enemies or three times on the same one', '34 to 42 each'],
      ['Ground slam', 'A raised fist, and the ground glows red', 'The fist hits the ground and a wave of broken rock runs 25 tiles both ways', '55 to 65'],
      ['Claw sweep', 'The arm is drawn back', 'Four huge claw marks, hitting everything up to 15 tiles ahead and throwing it back', '60 to 70'],
      ['Tailed Beast Bomb', '1.6 seconds of charging, with a dotted line to the target', 'A black sphere that bursts 8 tiles wide in every direction', '150 to 170']
    ] } },
    'In its 15 seconds it uses the tail strikes three times and everything else twice. It attacks even when nothing is near.',
    { fig: 'tentails.png', w: 960, ht: 420, alt: 'The enormous one-eyed 10 Tails with one fist on the ground and spikes of rock running out both ways into a group of zombies', cap: 'The ground slam.' },
    { fig: 'tailsbomb.png', w: 960, ht: 420, alt: 'The 10 Tails gathering a black and violet sphere in front of its mouth, with a red target mark around a group of zombies', cap: 'Charging the Tailed Beast Bomb.' },
    { entry: { id: 'mahoraga', name: 'Mahoraga', sprite: 'p-mahoraga', tag: 'Pet', facts: [
      ['Unlock', 'Beat [[#sukuna|Heian-Era Sukuna]]. Nothing else is needed, so you can try on day 1'],
      ['Damage', 'Two cuts for 11 to 14, then a cleave for 18 to 22 that hits everything in front'],
      ['Health', '260. It heals by itself after 4 seconds without being hit'],
      ['Adapts', 'Only while you have less than 20% health'],
      ['Adapted', '10 seconds: double damage, double movement and attack speed, and nothing can hurt it'],
      ['Wheel cooldown', '60 seconds, counted from when the 10 seconds end']
    ], body: 'A white giant, three times your height, who fights at your side with the **Sword of Extermination**. The eight-spoked **Dharma wheel** floats above its head.\n\n**Adaptation.** The wheel only answers when **your own health is below 20%**. If it is ready then, it turns, one heavy clunk at a time, for about a second. Then Mahoraga is adapted: the wheel glows and keeps spinning, the blade leaves golden trails, and anything that hits it only shows ADAPTED. You do not have to press anything. The box in the bottom right corner shows how long the buff lasts and when the wheel is ready again.\n\n**When it is not adapted** it can be hurt by touching enemies and by shots in trials, which it stops with its body. At 0 health it kneels for 10 seconds and comes back with full health. It never dies for good. Switching to another pet does not reset the wheel.' } },
    { fig: 'mahoraga.png', w: 720, ht: 360, alt: 'The white giant Mahoraga under a glowing golden wheel, swinging its sword at skeletons', cap: 'Mahoraga, adapted.' },
    { h: 'How trials work', id: 'trials' },
    { ul: [
      'A trial is a boss fight in an arena of its own. Start it from the Pets menu. It is for one player, so leave a multiplayer room first.',
      'Your world is saved before you go, and you return to exactly where you stood. Nothing of yours is used up or lost, win or lose, not even in a Hardcore world.',
      'Pick your gear first: up to 4 weapons, one armor and one accessory, all lent for free, plus 5 Healing Potions, a Grappling Hook and ammunition. Items from addons are there if you own the addon. Your choice is remembered.',
      'The arena cannot be broken or built in.',
      'Each trial opens with a short cutscene, and the bosses speak up when they change phase, use a big attack, win or lose. `Space`, `Esc` or a click skips the scene.',
      'You can fight again as often as you like, and bring a pet you already have.'
    ] },
    { entry: { id: 'sukuna', name: 'Heian-Era Sukuna', sprite: 'm-sukuna', tag: 'Trial boss', facts: [
      ['Health', '3800'], ['Dismantle', '28 a cut'], ['Flying cuts', '26'], ['Cleave', '38'], ['Plunge', '40, then shockwaves for 26'], ['Lightning', '30'], ['Flame arrow', '35, then 14 from the fire on the floor'], ['Domain', '24 to 28 a cut, and about 3 health a second'],
      ['Unlocks', '[[#mahoraga|Mahoraga]]']
    ], body: 'The hardest fight in the game, although nothing is needed to try it: press **Fight Sukuna** in the Pets menu. He has four arms, a trident and a thunderbolt. He walks the floor and rises after you if you climb. He chains his attacks, and if you stand there hitting him he answers with a rush at once. Everything he does is drawn before it hurts.\n\n**Dismantle.** Thin red lines appear across you and become cuts about half a second later. Step off the line. From phase 2 he ends it with cuts that fly across the arena.\n\n**Cleave.** A glint, a rush straight at you, and a swing with all four arms, two to four times in a row. Dodge across his path, or jump over him.\n\n**Plunge.** He shoots up above you and comes down trident first. Run, then jump the shockwave.\n\n**Lightning.** Yellow columns mark where bolts will come down, walking after you. Keep moving the same way.\n\n**Flame arrow.** He draws a bow of fire for about a second. It bursts 3 tiles wide and leaves the floor burning for 2 seconds, so a platform is the best place to be.\n\n**Phase 2**, at two thirds: faster, with more of everything, and a net of slanted cuts across the arena. Stand in a gap.\n\n**Phase 3**, at 42%: he opens his domain.' } },
    { h: 'True Domain Expansion', id: 'domain' },
    'A black barrier closes over the arena, the floor floods, and the Crimson Shrine rises in the middle. Sukuna stands before it in prayer, and the domain lasts **15 seconds**.',
    { ul: [
      '**The air itself cuts.** You lose about 3 health a second the whole time. Armor does not help, and you do not heal by yourself. Potions still work.',
      '**Five patterns in turn**, each drawn first: a star of cuts on you, a rain of upright ones with gaps between them, two level ones to jump over or drop under, a slanted net, and a run of cuts that follows you.',
      '**Break it.** The second bar shows how much the domain can take: 460 damage. Break it and he is stunned for 4 seconds, and every hit then does half as much again. This is your best chance in the whole fight, so have a Rasengan ready.',
      '**Or outlast it.** After 15 seconds it falls by itself, but you get no opening.',
      'He opens it again about 20 seconds later, or 26 if you broke it. Go into phase 3 with your health full and a potion ready.'
    ] },
    { fig: 'sukuna.png', w: 960, ht: 420, alt: 'A dark red domain with a horned black shrine on a heap of skulls, Sukuna in front of it and a row of upright cuts across the arena', cap: 'Inside the domain: the rain of cuts. The player stands in a gap.' },
    { entry: { id: 'thragg', name: 'Thragg', sprite: 'm-thragg', tag: 'Trial boss', facts: [
      ['Health', '2400'], ['Dash', '30'], ['Dive', '35, then shockwaves for 20'], ['Bolts', '16 each'],
      ['Unlocks', '[[#ragnar|Ragnar]]']
    ], body: '**Phase 1.** He circles you in the air, stops with a glint, and dashes straight through you, twice in a row. Now and then he shoots up and dives; the landing sends a wave along the floor both ways. Jump over it.\n\n**Phase 2**, at two thirds. Three dashes, all faster, and he throws three bolts at a time while he circles.\n\n**Phase 3**, at one third. Four or five dashes with almost no gap.\n\n**How to beat him.** The glint is your warning: a dash aims at where you are at that moment, so move across it, not away from it. Hit him while he circles and right after a dive, when he needs a moment. [[cloud_boots]] clear the shockwaves with room to spare.' } },
    { fig: 'thragg.png', w: 948, ht: 410, alt: 'Thragg in a thick white fur collar and red cape, floating in front of a cracked red planet', cap: 'Thragg makes his entrance.' },
    { entry: { id: 'duo', name: 'Juubidara & Juubito', sprite: 'm-juubidara', tag: 'Trial bosses', facts: [
      ['Health', '1300 each. Rematch: 1950 each'], ['Juubidara', 'Black orbs for 16 or 17, falling rocks for 22'], ['Juubito', 'Dash for 28, orbs for 17'],
      ['Unlocks', 'Your choice of [[#tentails|The 10 Tails]] or [[#tenform|Ten-Tails Jinchuriki Mode]]. The Rematch gives you the other one']
    ], body: 'Both at once. **Juubidara** stays far away and fills the air: black orbs that follow you, rings of them, and rocks from the sky. **Juubito** vanishes, reappears beside you, and dashes a moment later, two or three times in a row. He cannot be hit while he is gone.\n\nWhen they have lost 40% of their health together, both speed up and attack in longer runs. When one falls, the other is **enraged** and faster still.\n\n**How to beat them.** Orbs turn slowly, so let them come close and then change direction. Keep moving, but not in a straight line, because the rocks fall a little ahead of you. Beat Juubito first if his dashes bother you; a lone Juubidara is easier to read. [[monika_ribbon]] or [[yuris_pen]] give you room for mistakes.\n\n**The Rematch.** Once you own either reward, every fight against them is the harder version: more health, 15% more damage on contact, faster attacks, and both stay closer. Each also has big attacks, announced by a line of speech:\n\n**Meteor.** Juubidara raises his arms, the air pulls you down and a red mark on the floor follows you. It stops following just before the meteor falls, so run then, and jump the shock waves.\n\n**Sweeping beam.** A thin line shows where it starts. It turns after you slowly, so keep moving away from it.\n\n**Teleport barrage.** Juubito warps and dashes four times in a row with three orbs each time, then drops on you staff first. The landing breaks the floor into flying rocks. He stands still for a second afterwards: that is your opening.' } },
    { fig: 'duo.png', w: 960, ht: 420, alt: 'The player facing Juubidara and Juubito under a huge ringed moon', cap: 'Juubidara & Juubito.' }
  ] },

  { id: 'achievements', title: 'Achievements', blocks: [
    'There are ' + d.nAch + ', shared by all your worlds. A message pops up when you make one, and **Achievements** on the title screen or in the pause menu lists them all with your progress.',
    { ul: [
      'Nothing counts in a world with cheats.',
      'What you did before achievements existed counts where the game can still tell: enemies and bosses beaten in your saved worlds, coins banked and addons unlocked.',
      'In multiplayer, everyone in the room gets credit when an enemy or boss is beaten.',
      'They are stored in your browser, like your Piggy Bank.'
    ] },
    { table: d.achievements }
  ] },

  { id: 'items', title: 'Items', blocks: [
    'Every item in the game. Damage figures include the small random bonus each hit gets.',
    { h: 'Weapons compared', id: 'weapons' },
    { table: d.weaponTable },
    'Damage per second assumes every hit lands on one target. Melee weapons hit the monster under your cursor within 6.5 tiles, or one right in front of you.',
    { h: 'Pickaxes', id: 'pickaxes' }, { items: ['wood_pick', 'stone_pick', 'iron_pick', 'bone_pick'] },
    { h: 'Swords and blades', id: 'swords' }, { items: ['wood_sword', 'stone_sword', 'iron_sword', 'kunai', 'yuri_knife', 'starfury', 'frost_blade', 'lunar_blade'] },
    { h: 'Ranged, magic and special weapons', id: 'ranged' }, { items: ['bow', 'arrow', 'shuriken', 'bomb', 'rubber_fist', 'gear2_fist', 'wand_sparking', 'rasengan', 'optic_staff'] },
    { h: 'Armor', id: 'armor' }, { items: ['wood_armor', 'iron_armor', 'ninja_armor', 'space_suit', 'shadow_armor'] },
    { h: 'Accessories', id: 'accessories' }, 'Worn in the [[#accessory-slot|Accessory Slot]], one at a time.', { items: ['pilot_helmet', 'cloud_boots', 'yuris_pen', 'amulet_sparking', 'monika_ribbon', 'moon_boots'] },
    { h: 'Potions, tools and boss items', id: 'useful' }, { items: ['potion', 'tele_potion', 'grapple', 'hanging_rope', 'summon_scroll', 'slime_crown', 'suspicious_eye', 'royal_gel', 'trophy'] },
    { h: 'Water and fishing', id: 'fish-items' }, { items: ['fishing_rod', 'bass', 'trout', 'glow_eel', 'cooked_fish', 'golden_carp', 'wood_crate', 'iron_crate', 'old_boot', 'bucket', 'water_bucket'] },
    { h: 'Materials and money', id: 'materials' }, { items: ['gel', 'bone', 'lens', 'rubber', 'cloth', 'rope', 'coin', 'stardust'] },
    { h: 'Blocks and ore', id: 'blocks' }, { items: ['dirt', 'stone', 'wood', 'sand', 'leaves', 'coal', 'iron', 'cloud', 'spiderweb', 'sapling', 'red_brick', 'tower_brick', 'dungeon_brick', 'moon_dust', 'moon_rock', 'moonstone', 'moon_panel'] },
    { h: 'Furniture and walls', id: 'furniture' }, { items: ['torch', 'lantern', 'platform', 'workbench', 'door', 'bed', 'chest', 'iron_chest', 'dungeon_chest', 'piggy_bank', 'pet_house', 'jukebox', 'rail', 'rocket', 'wood_wall', 'stone_wall', 'tower_wall', 'dungeon_wall', 'hull_wall'] }
  ] },

  { id: 'recipes', title: 'All recipes', blocks: [
    'A name in brackets means the recipe only exists in worlds made with that [[#workshop|addon]].',
    { h: 'Craft anywhere', id: 'recipes-hand' }, { table: d.recipesHand },
    { h: 'At a workbench', id: 'recipes-bench' }, { table: d.recipesBench }
  ] },

  { id: 'loot', title: 'Loot tables', blocks: [
    'Each line is rolled separately, so one chest can hold several of these.',
    { h: 'Wooden loot chest', id: 'loot-wood' }, { table: d.loot.wood },
    { h: 'Iron loot chest', id: 'loot-iron' }, { table: d.loot.iron },
    { h: 'Dungeon Chest', id: 'loot-dungeon' }, { table: d.loot.dungeon },
    { h: 'Spider den chest', id: 'loot-den' }, { table: d.loot.den },
    { h: 'Cloud chest', id: 'loot-sky' }, { table: d.loot.sky },
    { h: 'Wizard Tower chest', id: 'loot-tower' }, { table: d.loot.tower },
    { h: 'Mineshaft chest', id: 'loot-mine' }, { table: d.loot.mine },
    'In worlds made with [[#ddlc|DDLC+]], every chest above also has a 70% chance of 3 to 8 [[rope]].',
    'The Dungeon Chest has much of what the [[gear2_fist]] and [[shadow_armor]] need, and half the time it has the finished armor.',
    { h: 'Fishing crates', id: 'loot-crates' },
    { table: { head: ['Crate', 'Always', 'Plus'], rows: [
      ['[[wood_crate]]', '8 to 20 coins', 'Two of: 8 to 16 wood, 5 to 9 torches, 10 to 20 arrows, 2 to 5 iron, a Healing Potion, 1 to 3 cloth, 1 to 3 bombs, 1 to 3 rubber'],
      ['[[iron_crate]]', '25 to 60 coins', 'Three of: 6 to 12 iron, 1 to 3 Healing Potions, 1 to 3 lenses, 2 to 5 bones, 1 or 2 Teleport Potions, 12 to 25 shurikens, 6 to 12 Cloud Blocks. 6% also hold an [[amulet_sparking]]']
    ] } },
    { h: 'Chests on the Moon', id: 'loot-moon' },
    { table: { head: ['Where', 'What is in it'], rows: [
      ['First hut', '40 to 90 coins, 4 to 8 [[moonstone]], 3 Healing Potions, 12 torches'],
      ['Second hut', '40 to 90 coins, 3 to 6 [[stardust]], 8 to 16 iron, 2 Teleport Potions'],
      ['Moon base, Dungeon Chest', '[[lunar_blade]], 140 to 220 coins, 14 to 22 [[moonstone]], 10 to 16 [[stardust]], 5 Healing Potions'],
      ['Moon base, Iron Chest', '60 [[moon_panel]], 4 lanterns, 8 rubber, 20 coal'],
      ['Supply chests in the caves', '20 to 50 coins, 2 to 6 [[moonstone]], 1 to 4 [[stardust]], 5 to 10 torches']
    ] } },
    { h: 'Where to farm each material', id: 'farm' },
    { table: { head: ['Material', 'Best source'], rows: [
      ['[[gel]]', 'Red Slimes at night, or the Slime King'],
      ['[[iron]]', 'Mining 28 tiles down and below, iron and mineshaft chests, the Slime King'],
      ['[[lens]]', 'Night Eyes'],
      ['[[bone]]', 'Dungeon guards, which keep coming back'],
      ['[[coin]]', 'Chests first, then Skeletons and bosses'],
      ['[[sand]]', 'Surface sand patches only'],
      ['[[spiderweb]]', 'Cutting webs in a spider den'],
      ['[[cloud]]', 'Digging up clouds, or cloud chests'],
      ['[[cloth]]', 'Craft it from the webs of a spider den'],
      ['[[rubber]]', 'Craft it from wood and gel or from two Old Boots, or find it in chests'],
      ['[[moonstone]]', 'Caves on [[#moon|the Moon]], 12 or more tiles down'],
      ['[[stardust]]', 'Drifters on [[#moon|the Moon]]']
    ] } }
  ] },

  { id: 'modes', title: 'Difficulty and cheats', blocks: [
    { table: { head: ['', 'Classic', 'Expert', 'Hardcore'], rows: [
      ['Monster health', 'Normal', '1.8 times', 'Normal'],
      ['Monster damage', 'Normal', '1.6 times', 'Normal'],
      ['Monster speed', 'Normal', '1.25 times', 'Normal'],
      ['Monsters at once', 'Normal', '1.5 times', 'Normal'],
      ['Gel per slime', '1 to 3', 'One more', '1 to 3'],
      ['Coal and iron', '1 per block', '35% chance of 2', '1 per block'],
      ['When you die', 'Respawn', 'Respawn', 'The world is deleted']
    ] } },
    { h: 'Cheat worlds', id: 'cheats' },
    'Tick **Enable cheats** when you create a world, then press `F2` or `~`. The panel has:',
    { ul: [
      '**God Mode:** nothing can hurt you.',
      '**Noclip / Fly:** move through blocks with the movement keys. Hold Shift to go faster.',
      '**Instant Mine:** any block except bedrock breaks at once, whatever you hold.',
      '**Set Day** (8 AM), **Set Night** (10 PM) and **Clear All Enemies.**',
      '**Spawn** any monster, boss or merchant next to you. A Watcher Eye spawned this way stays after dawn.',
      '**Items:** click to add any item. Gear comes one at a time, coins in hundreds, potions, bombs, boss items and chests in tens, everything else in fifties.'
    ] },
    'Cheat worlds are marked [CHEATS] and cannot be turned into normal ones. The toggles switch off each time you load the world.',
    'Because everything is free there, a cheat world cannot pay coins into the [[#piggy|Piggy Bank]], and nothing you do in it counts for [[#achievements|achievements]] or [[#pets|pets]].'
  ] },

  { id: 'multiplayer', title: 'Multiplayer', blocks: [
    { h: 'Hosting and joining', id: 'mp-join' },
    { ol: [
      'The host opens **Multiplayer** on the title screen and picks one of their worlds or makes a new one. In a running world, use **Host this world** in the pause menu.',
      'A 5-character **room code** appears. Send it to up to 3 friends.',
      'They open **Multiplayer**, type the code and press **Join World**. No accounts are needed.'
    ] },
    { h: 'What is shared', id: 'mp-shared' },
    { table: { head: ['Shared by everyone', 'Separate for each player'], rows: [
      ['Blocks, walls, doors and the time of day', 'Inventory, hotbar, armor and accessory'],
      ['Chests and what is in them', 'Health and mana'],
      ['Monsters, bosses and merchants', 'Boss loot: everyone gets their own'],
      ['The world\'s [[#mp-addons|addons]]', 'Piggy Bank balance and Workshop'],
      ['Enemies defeated, for the Summoning Scroll', 'Your ally: one each'],
      ['Jukeboxes and what they play', 'Your [[#pets|pet]], and the themes you have found'],
      ['Water, and trips to the [[#moon|Moon]]: everyone travels together', 'Fishing lines and what is on them'],
      ['Beds, as furniture', 'Which bed you respawn at, and your map'],
      ['The dungeon: only one player can take the Rasengan', 'Coins']
    ] } },
    { ul: [
      'The host\'s browser runs the world and keeps the save. If the host leaves, everyone is disconnected.',
      'The host\'s save remembers each guest\'s items, gear and bed **by name**, so rejoin with the same name.',
      'The host should keep the game tab visible. Browsers slow down hidden tabs, and the world slows down with them.',
      'Everyone must be on the same version. If joining says the room runs a different one, refresh both pages.',
      'Ordinary monster loot goes straight to whoever lands the last hit, or whose pet does.',
      'Everyone can bring their own [[#pets|pet]] and call their own 10 Tails. The others see them, down to each attack and the turning of Mahoraga\'s wheel. [[#trials|Trials]] are solo.'
    ] },
    { h: 'Friendly Fire', id: 'mp-ff' },
    'Off by default. When the host turns it on in the pause menu, weapons, magic and bombs hurt other players. When it is off they pass through teammates, though your own bombs can still hurt you.',
    { h: 'Harder with friends', id: 'mp-scale' },
    'Each extra player raises the monster limit by half, the Slime King\'s health by 50% and the Watcher Eye\'s by 60%. In a Hardcore world the host\'s death ends the world for everyone; a guest who dies is sent back to the title screen.'
  ] },

  { id: 'tips', title: 'Tips and questions', blocks: [
    { h: 'Useful tricks', id: 'tricks' },
    { ul: [
      'Keep 2 Teleport Potions on you. Getting lost in a cave then costs nothing.',
      'Put a bed by the dungeon entrance or under your boss arena. Dying then costs seconds instead of a long walk.',
      'Swap accessories for the job: Pilot Helmet to travel, Cloud Boots to dodge slams and charges, Yuri\'s Pen when a fight looks bad.',
      'Plant two or three saplings near your house on day 1 and you will not have to go far for wood again.',
      'Carry 10 to 20 platforms. They turn any shaft into a ladder.',
      'Dig sand early. It is the only potion ingredient you cannot farm.',
      'Starfury and the Frost Blade fire even when you swing at nothing, so they work as ranged weapons.',
      'Frost Blade bolts slow a monster to less than half speed for 2.5 seconds.',
      'Two Rasengans empty your mana bar. Use both, then switch to something else while it refills.',
      'A mineshaft is the safest place underground. Use one as a base for deep digging.',
      'Use bombs on iron veins: one blast can clear a whole vein and you get the ore.',
      'Fight bosses away from your house, and do not throw bombs near it.'
    ] },
    { h: 'Common questions', id: 'faq' },
    { qa: [
      ['Why can\'t I break this?', 'You are probably holding a sword or a block. Select a pickaxe. Iron needs stone or better, and Dungeon Brick needs iron or bone.'],
      ['Why is a recipe grey?', 'A material is missing (shown in red), you are too far from a workbench, or you already own that item. Gear 2 also needs a boss beaten.'],
      ['Why does my accessory do nothing?', 'Only the one in the Accessory Slot works. Press `E` and click it.'],
      ['Why won\'t my sapling grow?', 'It takes up to 4 and a half minutes, and needs dirt or grass below and 6 free tiles above the ground.'],
      ['Where did the bats go?', 'They were removed. Spiders are the new cave pest, but only in their dens and in mineshafts.'],
      ['Why does my armor do nothing?', 'Press `E` and click it. It has to be in the Armor Slot.'],
      ['Why won\'t the Suspicious Eye work?', 'It is not dark enough. Wait until about 7 PM.'],
      ['Why do monsters appear inside my house?', 'Some of the background is bare. Fill every tile with Wood Wall or Stone Wall.'],
      ['Where are the dungeon, the Wizard Tower and the mineshaft?', 'Press `Esc`. The lines under PAUSED give the direction to all three.'],
      ['Why do I never see the merchant?', 'Stay on the surface between 8 AM and 3 PM. The game checks every 15 seconds, with a 30% chance each time, once a day at most.'],
      ['Can I have more than one world?', 'Yes, up to 30. Each has its own character. See [[#worlds|Several worlds]].'],
      ['I unlocked an addon. Why is it not in my world?', 'A world only has the addons that were on when it was made. Create a new one with the addon switched on.'],
      ['Can I get coins back out of the Piggy Bank?', 'No. It only goes one way.'],
      ['Why won\'t the Piggy Bank take my coins?', 'The world has cheats. Its coins cannot be banked; use a world without cheats.'],
      ['Why can\'t I fight Thragg yet?', 'The Pets menu shows what is missing. The Slime King and the Watcher Eye must both be beaten, and cheat worlds do not count.'],
      ['Why did Mahoraga\'s wheel not turn?', 'It only turns when **your** health is below 20%, and 60 seconds must have passed since the last time. The box in the bottom right corner counts down.'],
      ['Which trial should I start with?', '[[#thragg|Thragg]], once both world bosses are beaten. [[#sukuna|Heian-Era Sukuna]] needs nothing, but he is by far the hardest. Bring a ranged weapon, Shadow Armor and a pet you already have.'],
      ['Why are the Pets locked?', 'The Pets menu costs 500 Piggy Bank coins, once. If it says pets are disabled, the world was made that way.'],
      ['Why can\'t I fish here?', 'The water needs at least 14 connected blocks, and the float has to land in it.'],
      ['I lost a key I need. How do I get it back?', '**Settings**, **Controls**, **Reset all keys to standard**. `Esc` always works.'],
      ['How do I get home from the Moon?', 'Follow ROCKET in the top right corner and open the rocket twice. It needs no fuel. A Teleport Potion only takes you to the landing site.'],
      ['Where did Sandbox go?', 'It is now called Experimental. Your worlds, links and bookmarks all still work.'],
      ['Why is there no music?', 'Click or press a key once, then check Mute and Music Volume in Settings, and the sound setting of the website.'],
      ['Does it work on a phone?', 'No. It needs a keyboard and mouse.'],
      ['Is there an ending?', 'Not as such. The [[#trials|trials]] are the hardest fights, and the achievements the longest list.']
    ] }
  ] }

  ];
};

// Hand-written part of each item entry: desc, plus `get` for sources that aren't recipes, chests or shops.
module.exports.items = {
  wood_pick: { desc: 'Your first real tool. Breaks stone and coal.' },
  stone_pick: { desc: 'The first pickaxe that can mine iron ore.' },
  iron_pick: { desc: 'Breaks everything except bedrock, including Dungeon Brick.' },
  bone_pick: { desc: 'Same strength as iron but nearly half again as fast. It cannot be crafted.' },
  wood_sword: { desc: 'Twice the damage of bare fists.' },
  stone_sword: { desc: 'A cheap step up that carries you to iron.' },
  iron_sword: { desc: 'Solid for most of the game, and needs no ammo or mana.' },
  kunai: { desc: 'Very fast stabs with little knockback, so targets stay in reach. Best against one enemy at a time.' },
  yuri_knife: { desc: 'Ten stabs a second with almost no knockback: the highest damage a second of any blade. Making it uses up the pen.' },
  starfury: { desc: 'A swing also throws a star for 16 to 19 damage, a little under twice a second. The star can hit up to 3 enemies in a line.' },
  frost_blade: { desc: 'A swing also throws an icy bolt for 14 to 17 damage, a little under twice a second. It slows normal monsters to less than half speed for 2.5 seconds. Bosses are not slowed.' },
  bow: { desc: 'Uses arrows. Aim with the mouse and hold the button to keep firing. Arrows drop over distance, so aim a little high.' },
  arrow: { desc: 'Ammunition for the Wooden Bow. Each shot uses one up.' },
  shuriken: { desc: 'Thrown quickly, and flies flat before dropping. Does far more damage per second than the bow. Used up when thrown.' },
  bomb: { desc: 'Explodes 2 seconds after you throw it; aim further away to throw harder. Does 45 damage to enemies within 4 tiles and 30 to you within 3.5, and breaks blocks about 3 tiles around. The broken blocks go to your inventory. Chests, bedrock and Dungeon Brick survive.' },
  rubber_fist: { desc: 'A stretching punch that reaches 8 tiles, snaps back and shoves enemies away. No ammo and no mana.' },
  gear2_fist: { desc: 'The upgraded fist, locked until a boss has been beaten: faster, nearly 13 tiles of reach, and each punch can hit up to 3 enemies. One of the strongest weapons that needs no ammo or mana.' },
  wand_sparking: { desc: 'Shoots sparks that fall and bounce up to 3 times, which is good for filling a tunnel.' },
  rasengan: { desc: 'A spinning sphere held in front of you for half a second. It hits everything it touches about 6 times, then bursts and throws enemies away. A target that stays inside for the whole cast takes about 110 damage. Very short range.' },
  optic_staff: { desc: 'A fast, straight laser that reaches about 29 tiles and goes through up to 5 enemies.', get: 'Dropped by the [[#eye|Watcher Eye]]' },
  wood_armor: { desc: 'Cheap protection for the first nights.' },
  iron_armor: { desc: 'Takes a big bite out of damage from common monsters.' },
  ninja_armor: { desc: 'Between Iron and Shadow for defense, but the fastest set: you run 25% faster and jump a little higher.', get: 'Dropped by the [[#king|Slime King]] half the time' },
  shadow_armor: { desc: 'The best armor. You also run 15% faster and jump about a tile higher.' },
  pilot_helmet: { desc: 'Doubles your running speed while worn. The Shadow Armor is used up, so make a second set if you want both.' },
  cloud_boots: { desc: 'You jump 1.2 times as high, and can jump once more in mid-air.' },
  yuris_pen: { desc: '"Seems a bit sticky, oh well." Saves you once from a killing blow: you stay put with 50 health and a 6 second [[#frenzy|Frenzy]]. It then needs 5 minutes to recover.' },
  amulet_sparking: { desc: 'Raises your maximum mana by 50, from 40 to 90. That is four Rasengans in a row instead of two.' },
  monika_ribbon: { desc: 'A white bow. Raises maximum health from 100 to 150 and maximum mana from 40 to 90 while worn.' },
  potion: { desc: 'Heals 50 health, with a 20 second cooldown. Press H at any time.', get: 'Both bosses' },
  tele_potion: { desc: 'Takes you back to your bed, or the world spawn if you have none, at once. Press T, or select it and click. Nothing can hurt you for a second after you arrive.' },
  grapple: { desc: 'Fires a hook up to 20 tiles at the cursor, catches on any solid block and pulls you there. Press Q, or select it and click. It does not catch on trees or platforms.' },
  hanging_rope: { desc: 'Throw it at a merchant or another player within 9 tiles to stun them and [[#ddlc|send them back to their spawn point]]. It does no damage. One use.' },
  summon_scroll: { desc: 'Right click to [[#allies|call an ally]] from the enemies and bosses beaten in this world. Never used up.' },
  slime_crown: { desc: 'Use it to call the [[#king|Slime King]]. Returned if you lose.' },
  suspicious_eye: { desc: 'Use it at night to call the [[#eye|Watcher Eye]]. Returned if you lose or run out of night.' },
  royal_gel: { desc: 'Works just by being in your inventory: slimes ignore you and cannot hurt you. That includes the small ones in later Slime King fights, but not the King himself.', get: 'Dropped by the [[#king|Slime King]]' },
  trophy: { desc: 'A decoration for your wall.', get: 'Dropped by the [[#king|Slime King]] every time' },
  gel: { desc: 'Sticky stuff for torches, potions, rubber and the Slime Crown.', get: 'All [[#green-slime|slimes]] and the [[#king|Slime King]]' },
  bone: { desc: 'Needed for Shadow Armor. Also works instead of gel in the Gear 2 fist.', get: '[[#skeleton|Skeletons]] and dungeon guards' },
  lens: { desc: 'Needed for the Suspicious Eye, Shadow Armor and Teleport Potions.', get: '[[#night-eye|Night Eyes]] and the [[#eye|Watcher Eye]]' },
  rubber: { desc: 'Stretchy material for the Rubber Fist.' },
  cloth: { desc: 'Woven from spiderwebs. Needed for beds, and for several addon items.' },
  rope: { desc: 'Fifteen of these make a Hanging Rope.', get: 'About 70% of all chests' },
  coin: { desc: 'Money for the two [[#npcs|merchants]], and for the [[#piggy|Piggy Bank]].', get: 'Most monsters and both bosses' },
  dirt: { desc: 'Easy to dig and good for quick walls and bridges. Grass also gives dirt.', get: 'Dug near the surface' },
  stone: { desc: 'A sturdy building block and the second crafting tier.', get: 'Mined almost everywhere below the dirt' },
  wood: { desc: 'Placed as wooden planks. You get the wood back when you break them.', get: 'Cut from [[#trees|trees]]' },
  sand: { desc: 'Needed for both potions. Unlike in some games, it does not fall.', get: '[[#sand-patches|Sand patches]]' },
  leaves: { desc: 'Decoration. You can walk through them.', get: 'Cutting down trees' },
  coal: { desc: 'Makes torches. Can also be placed as a block.', get: 'Mined 4 to 90 tiles down with any pickaxe' },
  iron: { desc: 'The most important material in the game. Used as it is; there is no smelting.', get: 'Mined 28 tiles down and below with a stone pickaxe or better, and the [[#king|Slime King]]' },
  cloud: { desc: 'A light building block that softens long drops with a small bounce.', get: 'Dug from [[#clouds|clouds]]' },
  spiderweb: { desc: 'Slows anyone who walks through it. Can be placed again as a trap or decoration.', get: 'Cut in [[#dens|spider dens]], and dropped by [[#spider|Spiders]]' },
  sapling: { desc: 'Plant it on dirt or grass and it [[#growing|grows into a tree]].', get: 'Cutting down trees' },
  red_brick: { desc: 'A decorative building block.', get: 'The roof of the [[#tower|Wizard Tower]]' },
  tower_brick: { desc: 'Purple building brick.', get: 'Mined from the [[#tower|Wizard Tower]] with any pickaxe' },
  dungeon_brick: { desc: 'Very tough blue brick that bombs cannot break.', get: 'Mined from [[#dungeon|the Dungeon]] with an iron or bone pickaxe' },
  torch: { desc: 'Your basic light, placed or held in your hand. You start with 10.' },
  lantern: { desc: 'Slightly brighter than a torch. It can be placed against any block or wall, including a ceiling.', get: 'Two hang in the dungeon treasure room, and three in the Wizard Tower' },
  platform: { desc: 'Jump up through it, stand on it, press S to drop down.' },
  workbench: { desc: 'Unlocks most recipes while you stand near it. You can stand on it too.' },
  door: { desc: 'Two tiles tall. No monster can open it. Press F or right click to open and close.' },
  bed: { desc: 'Two tiles wide. Use it to [[#beds|set your spawn point]].' },
  chest: { desc: 'Holds 24 different kinds of item in stacks of any size. "Store all" keeps your hotbar and gear on you.', get: 'Found in caves; empty one and break it to take it' },
  iron_chest: { desc: 'Holds as much as a wooden one. Cannot be crafted.', get: 'Found deep underground; empty one and break it to take it' },
  dungeon_chest: { desc: 'The treasure at the end of the dungeon. You can take the empty chest home.', get: '[[#dungeon|The Dungeon]], one per world' },
  piggy_bank: { desc: 'Put coins in to save them for the [[#workshop|Workshop]], shared by all your worlds. [[#piggy|They cannot be taken out again.]] Break it to move it.' },
  pet_house: { desc: 'A home for your pets. While one stands in a world, pets below bond level 3 can come there too. Use it to see your pet\'s bond. [[#petbond|More on bond levels]].' },
  jukebox: { desc: 'Plays any of the themes you have found to everyone nearby: one on repeat, one once, or all of them in turn. See [[#jukebox|The Jukebox]].' },
  rail: { desc: 'A decorative track. You walk straight through it.', get: 'Mined from [[#mines|mineshafts]] with any tool' },
  wood_wall: { desc: 'Background wall. Stops monsters appearing in front of it.' },
  stone_wall: { desc: 'Background wall. Works the same as Wood Wall.' },
  tower_wall: { desc: 'Purple background wall from the tower.', get: 'Taken down in the [[#tower|Wizard Tower]] while holding any wall item' },
  dungeon_wall: { desc: 'Blue background wall. It keeps monsters from appearing underground, but not on the surface, so use Wood or Stone Wall for a house.', get: 'Taken down in [[#dungeon|the Dungeon]] while holding any wall item' },
  fishing_rod: { desc: 'Click on water to cast, and click again when the float is pulled under. See [[#fishing|Fishing]].' },
  bass: { desc: 'Eat it raw for 12 health, or cook it. 8 seconds until you can heal again.', get: '[[#fishing|Fishing]] on the surface' },
  trout: { desc: 'Eat it raw for 18 health, or cook it. 8 seconds until you can heal again.', get: '[[#fishing|Fishing]] anywhere' },
  glow_eel: { desc: 'Gives 20 health and 50 mana. 10 seconds until you can heal again.', get: '[[#fishing|Fishing]], mostly at night or underground' },
  cooked_fish: { desc: 'Heals 40 health with a 12 second wait, against 50 and 20 seconds for a potion.' },
  golden_carp: { desc: 'Too pretty to eat. Right click to trade it for 35 to 70 coins.', get: '[[#fishing|Fishing]], about 3% of catches' },
  wood_crate: { desc: 'Right click to open it. See [[#loot-crates|Fishing crates]].', get: '[[#fishing|Fishing]]' },
  iron_crate: { desc: 'Right click to open it. Better things than in a wooden one.', get: '[[#fishing|Fishing]], more often underground' },
  old_boot: { desc: 'Somebody is missing this. Two of them make a Rubber.', get: '[[#fishing|Fishing]]' },
  bucket: { desc: 'Right click water to pick up one block of it.' },
  water_bucket: { desc: 'Right click to pour out one block of water. You keep the bucket.', get: 'Filling a [[bucket]]' },
  stardust: { desc: 'Glittering dust, needed for the Moon Boots and the Lunar Blade.', get: '[[#drifter|Drifters]], [[#crawler|Moon Crawlers]] and chests on the Moon' },
  moon_dust: { desc: 'Soft grey ground. As easy to dig as dirt.', get: 'The surface of [[#moon|the Moon]]' },
  moon_rock: { desc: 'The stone of the Moon. Any pickaxe will do.', get: 'Mined on [[#moon|the Moon]]' },
  moonstone: { desc: 'A glowing crystal. Needs a stone pickaxe or better.', get: 'Mined in the caves of [[#moon|the Moon]]' },
  moon_panel: { desc: 'A clean white building block.' },
  rocket: { desc: 'Takes you, and everyone in the room, [[#moon|to the Moon]]. Needs open sky and 5 coal a launch.' },
  hull_wall: { desc: 'Background wall. Stops monsters appearing, and holds the air in on the Moon.' },
  space_suit: { desc: 'You never run out of air, on the Moon or under water. Nearly as tough as Shadow Armor.' },
  moon_boots: { desc: 'You jump 1.6 times as high and float down. Works everywhere, not only on the Moon.' },
  lunar_blade: { desc: 'The strongest blade per hit. A swing also throws an icy bolt like the one of the Frost Blade, which slows normal monsters.', get: 'The Dungeon Chest in the moon base' }
};
