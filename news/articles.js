/*
 * NEWS ARTICLES — edit this file to add posts to the News tab.
 *
 * How to add an article:
 *   1. Copy one of the { ... } blocks below.
 *   2. Paste it at the TOP of the list (newest first) and change the values.
 *   3. Keep the comma between blocks.
 *
 * Fields:
 *   id     a short unique name, lowercase with dashes (used in the link: hub.html#news/<id>)
 *   date   'YYYY-MM-DD'
 *   title  the headline
 *   body   the text, between backticks ` `. Inside the body you can use:
 *            a blank line            -> new paragraph
 *            **bold**   *italic*
 *            [link text](https://example.com)
 *            lines starting with "- " -> a bullet list
 *          If you need a backtick character inside the body, write \`
 */
window.TVWS_NEWS = [
  {
    id: 'sandbox-multiplayer',
    date: '2026-12-11',
    title: 'Sandbox: multiplayer and the Watcher Eye',
    body: `
Sandbox now has **multiplayer**! Up to 4 players, no accounts:

- Title → **Multiplayer** → **Host** to get a 5-letter room code, then send it to your friends
- Friends pick **Join World** and type the code
- **Friendly Fire** is off by default; the host can switch it on in the Esc menu

There's also a new night boss: the **Watcher Eye**. Collect Lenses from Night Eyes, craft a **Suspicious Eye** at a workbench and use it after dark. Watch out when it opens its mouth...

Singleplayer works exactly like before, even offline.
`
  },
  {
    id: 'sandbox-merchants',
    date: '2026-12-11',
    title: 'Sandbox: merchants, bombs and new monsters',
    body: `
Another Sandbox update just landed:

- **Coins** drop from monsters and hide in old chests. Spend them at the **Traveling Merchant** (surface, daytime) or the **Miner Skeleton** (deep caves)
- New gear: **Starfury**, **Frost Blade**, the mana-powered **Wand of Sparking** and **Bombs**
- New monsters: **Cave Bats**, **Skeletons** and door-knocking **Zombies**
- Torches now craft 6 at a time
- Want to mess around? Tick **Enable cheats** when you create a world, then press **F2**

Your existing worlds carry over (with cheats off).
`
  },
  {
    id: 'sandbox-slime-king',
    date: '2026-12-11',
    title: 'Sandbox: houses, chests, bows and the Slime King',
    body: `
The Sandbox got a big update:

- **Doors and walls:** build a real shelter. Slimes can't open doors and won't spawn inside your walls
- **Chests:** store your stuff, and look for old loot chests deep in the caves
- **Wooden Bow:** aim with the mouse and rain arrows on anything that hops
- **The Slime King:** craft a Slime Crown from gel and iron... or make too much noise on a surface night

Your saved world carries over. Press **F** to open doors and chests.
`
  },
  {
    id: 'sandbox',
    date: '2026-12-11',
    title: 'New game: Sandbox',
    body: `
A little Terraria-style world to dig through. Create a world with your own name, seed, size and difficulty, then mine, build, chop trees and light up the caves.

- Press **E** to craft: torches, platforms, a workbench, pickaxes, swords, armor and healing potions
- Nights get dark and slimes come out, so build a shelter and keep torches handy
- Zoom in and out with **[** and **]**
- Brave? Try **Hardcore**: one life only

Find it under **Originals** in the Games tab.
`
  },
  {
    id: 'ten-new-games',
    date: '2026-12-11',
    title: '10 new games and a Settings tab',
    body: `
The Library just got a lot bigger. New under **More games**:
- Hextris, A Dark Room, Tower Building, Radius Raid
- Breakout, Racer, Block Drop, Dino Run, Astray, Floppy Bird

They're all open source and hosted right here, so they load fast and don't need any other sites. Credits are on each card and in Settings.

There's also a **Settings** tab now with sound and volume controls, and Snake and 2048 have sound effects.
`
  },
  {
    id: 'news-tab',
    date: '2026-12-10',
    title: 'There\'s a News tab now',
    body: `
This is where updates about the site go.

New stuff this week:
- link previews and a proper icon
- games now share code, so new ones are faster to add

More games are coming. *Probably.*
`
  },
  {
    id: 'site-launch',
    date: '2026-12-10',
    title: 'The site is up',
    body: `
thevoiceswontstop.dev is live, hosted on Cloudflare Pages.

Right now there's **Snake** and **2048**. High scores are saved in your browser, so they stay on this device.
`
  }
];
