/*
 * Builds the Experimental encyclopedia:  node tools/encyclopedia/build.js
 *   games/sandbox/encyclopedia/index.html               the web page
 *   games/sandbox/encyclopedia/sandbox-encyclopedia.txt the text document
 * Both come from content.js plus the numbers in games/sandbox/game.js. The site itself still needs no
 * build step: the finished files are checked in, and this is only run after changing the game or the text.
 */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), out = path.join(root, 'games', 'sandbox', 'encyclopedia');
const src = fs.readFileSync(path.join(root, 'games', 'sandbox', 'game.js'), 'utf8').replace(/\r\n/g, '\n');
const content = require('./content.js'), sprites = require('./sprites.json');

// ---------------------------------------------------------------- numbers from game.js
function must(v, what) { if (!v) throw new Error('game.js changed: cannot find ' + what); return v; }
const consts = must(src.match(/\/\/ Constants\n[\s\S]*?(?=\n  \/\/ =+\n  \/\/ Helpers)/), 'the constants block')[0];
const G = new Function(consts + '\nreturn {ITEMS, RECIPES, PROPS, HANDS, FISTS, DIFFICULTY, ids:{DIRT,STONE,SAND,LOG,PLANKS,LEAVES,COAL,IRON,DUNGEON_BRICK,RED_BRICK,CLOUD,WEB,TOWER_BRICK,MOONSTONE}, ADDONS};')();
const ALLIES = new Function('return ' + must(src.match(/var ALLIES = (\{[\s\S]*?\n  \});/), 'ALLIES')[1])();
const MONSTERS = new Function('return ' + must(src.match(/var MONSTERS = (\{[\s\S]*?\n  \});/), 'MONSTERS')[1])();
const ACHIEVEMENTS = new Function('const music = null; return ' + must(src.match(/var ACH_GROUPS = (\[[\s\S]*?\n  \]);/), 'ACH_GROUPS')[1])();
const SLIMES = (() => {
  const b = must(src.match(/base = kind === 'blue' \? (\d+) : kind === 'red' \? (\d+) : (\d+)/), 'slime health');
  const m = must(src.match(/dmg = kind === 'blue' \? (\d+) : kind === 'red' \? (\d+) : (\d+)/), 'slime damage');
  return { blue: { hp: +b[1], dmg: +m[1] }, red: { hp: +b[2], dmg: +m[2] }, green: { hp: +b[3], dmg: +m[3] } };
})();
const I = G.ITEMS, name = id => must(I[id], 'item ' + id).name;

// Chest loot: run the real rollLoot code with a recorder in place of its random rolls.
const lootSrc = must(src.match(/function rollBase\(type, rng\) \{[\s\S]*?\n  \}/), 'rollBase')[0];
function lootOf(type) {
  const body = lootSrc.replace(/function add\(chance[^\n]*\n/, 'function add(chance,id,a,b){rec.push([chance,id,a,b||a])}\n')
    .replace(/if \(rng\(\) < ([\d.]+)\) L\[pick\(rng, (\[[^\]]*\])\)\] = 1;/g, 'rec.push([$1,$2,1,1]);');
  return new Function('type', 'const rec=[];' + body + ';rollBase(type);return rec;')(type);
}
const LOOT = {};
for (const k of ['wood', 'iron', 'dungeon', 'den', 'sky', 'tower', 'mine']) LOOT[k] = lootOf(k);
for (const k in LOOT) must(LOOT[k].length > 5, 'loot for ' + k);
const SHOPS = {};
for (const type of ['merchant', 'miner']) {
  const fn = must(src.match(/function makeStock\(type\) \{[\s\S]*?\n  \}/), 'makeStock')[0]
    .replace(/id: Math\.random\(\) < 0\.5 \? ('\w+') : ('\w+')/, 'id: [$1, $2]');
  SHOPS[type] = new Function('type', fn + ';return makeStock(type)')(type);
}
SHOPS.tower = [{ id: 'amulet_sparking', n: 1, price: +must(src.match(/id: 'amulet_sparking', n: 1, price: (\d+)/), 'the Wizard Tower stock')[1] }];
const range = (a, b) => a === b ? String(a) : a + ' to ' + b, pct = c => Math.round(c * 100) + '%', r1 = v => Math.round(v * 10) / 10;
const link = id => '[[' + id + ']]';

const tools = [['Hands', G.HANDS], ['Wood', I.wood_pick], ['Stone', I.stone_pick], ['Iron', I.iron_pick], ['Bone', I.bone_pick]];
const miningTable = { head: ['Block'].concat(tools.map(t => t[0])), rows: [['Dirt and grass', 'DIRT'], ['Sand', 'SAND'], ['Tree (whole)', 'LOG'], ['Wood planks', 'PLANKS'], ['Stone', 'STONE'], ['Coal', 'COAL'], ['Iron Ore', 'IRON'], ['Moonstone', 'MOONSTONE'], ['Spiderweb', 'WEB'], ['Cloud Block', 'CLOUD'], ['Red Brick', 'RED_BRICK'], ['Tower Brick', 'TOWER_BRICK'], ['Dungeon Brick', 'DUNGEON_BRICK']]
  .map(r => { const p = G.PROPS[G.ids[r[1]]]; return [r[0]].concat(tools.map(t => t[1].tier < p.tier ? 'no' : (p.hard / t[1].speed).toFixed(2))); }) };

// Damage spread per hit, as rolled in game.js.
const SPREAD = { sword: 2, pick: 2, fist: 3, magic: 3 }, EXTRA = { bow: 2, shuriken: 2, wand_sparking: 2, optic_staff: 6 };
const spread = id => EXTRA[id] !== undefined ? EXTRA[id] : SPREAD[I[id].kind] || 0;
const dmgText = id => range(I[id].damage, I[id].damage + spread(id));
const dps = id => Math.round((I[id].damage + spread(id) / 2) / I[id].cd);
const weapon = (id, reach, extra) => [link(id), dmgText(id), r1(1 / I[id].cd) + '', dps(id) + '', reach, extra];
const weaponTable = { head: ['Weapon', 'Damage', 'Hits a second', 'Damage a second', 'Reach', 'Uses'], rows: [
  ['Bare fists', '4 to 6', r1(1 / G.FISTS.cd) + '', Math.round(5 / G.FISTS.cd) + '', 'Melee', 'Nothing'],
  weapon('wood_sword', 'Melee', 'Nothing'), weapon('stone_sword', 'Melee', 'Nothing'), weapon('iron_sword', 'Melee', 'Nothing'), weapon('kunai', 'Melee', 'Nothing'), weapon('yuri_knife', 'Melee', 'Nothing (DDLC+)'),
  (w => { w[3] += ' plus the star'; return w; })(weapon('starfury', 'Melee, star 29 tiles', 'Nothing')),
  (w => { w[3] += ' plus the bolt'; return w; })(weapon('frost_blade', 'Melee, bolt 33 tiles', 'Nothing')),
  (w => { w[3] += ' plus the bolt'; return w; })(weapon('lunar_blade', 'Melee, bolt 33 tiles', 'Nothing (Moon)')),
  weapon('bow', 'Long, arcs down', 'Arrows'), weapon('shuriken', 'Long, drops late', 'Itself'),
  weapon('rubber_fist', '8 tiles', 'Nothing'), weapon('gear2_fist', '13 tiles', 'Nothing'), weapon('wand_sparking', 'Medium, bounces', I.wand_sparking.mana + ' mana'),
  [link('rasengan'), dmgText('rasengan') + ', about 6 hits', 'One cast each ' + I.rasengan.cd + ' s', 'Up to about 110 a cast', '4 tiles', I.rasengan.mana + ' mana'],
  weapon('optic_staff', '29 tiles', I.optic_staff.mana + ' mana'),
  [link('bomb'), '45', 'One each 0.6 s', 'Explodes after 2 s', '4 tile blast', 'Itself']
] };

const needText = r => Object.keys(r.need).map(k => r.need[k] + ' ' + link(k)).join(', ');
const recipeTable = bench => ({ head: ['Makes', 'Needs'], rows: G.RECIPES.filter(r => !!r.bench === bench).map(r => [link(r.out) + (r.n > 1 ? ' x' + r.n : '') + (r.addon ? ' (' + G.ADDONS[r.addon].name + ')' : ''), needText(r) + (r.boss ? ' (after a boss has been beaten)' : '')]) });
const lootTable = k => ({ head: ['Item', 'Chance', 'Amount'], rows: LOOT[k].map(l => [Array.isArray(l[1]) ? 'One of: ' + l[1].map(link).join(', ') : link(l[1]), l[0] === 1 ? 'Always' : pct(l[0]), range(l[2], l[3])]) });
const data = { achievements: { head: ['Achievement', 'How to get it'], rows: ACHIEVEMENTS.flatMap(g => Object.values(g[1]).map(a => [a[1], a[2]])) }, nAch: ACHIEVEMENTS.reduce((n, g) => n + Object.keys(g[1]).length, 0), n: { items: Object.keys(I).length, recipes: G.RECIPES.length }, miningTable, weaponTable, allyTable: { head: ['Ally', 'Health', 'Damage a hit', 'Moves'], rows: Object.keys(ALLIES).map(k => [ALLIES[k].name + (ALLIES[k].boss ? ' (boss)' : ''), ALLIES[k].hp + '', range(ALLIES[k].dmg, ALLIES[k].dmg + 3), ALLIES[k].fly ? 'Flies' : ALLIES[k].hop ? 'Hops' : k === 'spider' ? 'Runs and climbs' : 'Walks and jumps']) },
  price: Object.fromEntries(Object.keys(G.ADDONS).map(k => [k, G.ADDONS[k].price])), recipesHand: recipeTable(false), recipesBench: recipeTable(true),
  loot: Object.fromEntries(Object.keys(LOOT).map(k => [k, lootTable(k)])) };
const sections = content(data);

// ---------------------------------------------------------------- turn items, monsters and shops into plain entries
const KIND = { block: 'Block', wall: 'Wall', material: 'Material', ammo: 'Ammo', trinket: 'Trinket', potion: 'Potion', tele: 'Potion', summon: 'Boss item', pick: 'Pickaxe', sword: 'Sword', bow: 'Bow',
  wand: 'Magic', magic: 'Magic', fist: 'Fist', throw: 'Thrown', hook: 'Tool', armor: 'Armor', accessory: 'Accessory', coin: 'Money', rope: 'Tool', scroll: 'Magic', rod: 'Tool', bucket: 'Tool', crate: 'Crate' };
const addonNote = a => a ? ' (' + G.ADDONS[a].name + ')' : '';
function itemEntry(id) {
  const it = I[id], T = must(content.items[id], 'text for item ' + id), facts = [];
  if (it.addon) facts.push(['Addon', '[[#' + it.addon + '|' + G.ADDONS[it.addon].name + ']]: only in worlds made with it']);
  if (it.kind === 'pick') facts.push(['Digging speed', 'x' + it.speed + ' (hands are x' + G.HANDS.speed + ')']);
  if (it.damage) facts.push(['Damage', dmgText(id) + (id === 'rasengan' ? ' per hit' : ', every ' + it.cd + ' s')]);
  if (it.mana) facts.push([it.food ? 'Gives mana' : 'Mana', it.mana + '']);
  if (it.defense) facts.push(['Defense', it.defense + '']);
  const made = G.RECIPES.filter(r => r.out === id);
  if (made.length) facts.push(['Craft', made.map(r => needText(r) + (r.n > 1 ? ' (makes ' + r.n + ')' : '')).join('; or ') + (made[0].bench ? '. At a workbench' : '. Anywhere') + (made[0].boss ? ', once any boss has been beaten in the world' : '')]);
  const src2 = T.get ? [T.get] : [];
  const inChest = [['wood', 'wooden'], ['iron', 'iron'], ['dungeon', 'dungeon'], ['den', 'spider den'], ['sky', 'cloud'], ['tower', 'Wizard Tower'], ['mine', 'mineshaft']].filter(k => LOOT[k[0]].some(l => [].concat(l[1]).includes(id))).map(k => k[1]);
  if (inChest.length) src2.push('[[#loot|Loot chests]]: ' + inChest.join(', '));
  for (const s of ['merchant', 'miner']) for (const o of SHOPS[s]) if ([].concat(o.id).includes(id))
    src2.push((s === 'merchant' ? '[[#merchant|Traveling Merchant]]' : '[[#miner|Miner Skeleton]]') + ': ' + (o.n > 1 ? o.n + ' for ' : '') + o.price + ' coins' + (Array.isArray(o.id) ? ' (some visits)' : ''));
  if (SHOPS.tower.some(o => o.id === id)) src2.push('[[#merchant|Traveling Merchant]], only at the [[#tower|Wizard Tower]]: ' + SHOPS.tower[0].price + ' coins');
  if (src2.length) facts.push([made.length ? 'Also from' : 'From', src2.join('; ')]);
  if (!made.length && !src2.length) throw new Error('No source given for ' + id);
  const uses = [...new Set(G.RECIPES.filter(r => r.need[id]).map(r => r.out))];
  if (uses.length) facts.push(['Used in', uses.map(link).join(', ')]);
  const tag = it.food ? 'Food' : isFurniture(id) ? 'Furniture' : id === 'trophy' ? 'Decoration' : KIND[it.kind];
  return { id: 'item-' + id, name: it.name, sprite: 'i-' + id, tag, facts, body: T.desc, small: true };
}
function isFurniture(id) { return ['torch', 'lantern', 'platform', 'workbench', 'door', 'bed', 'chest', 'iron_chest', 'dungeon_chest', 'piggy_bank', 'pet_house', 'jukebox', 'rocket'].includes(id); }
function monsterEntry(m) {
  const b = m.type === 'slime' ? SLIMES[m.kind] : MONSTERS[m.type], X = G.DIFFICULTY.expert;
  return { id: m.id, name: m.name, sprite: m.sprite, tag: 'Enemy', body: m.body, facts: [['Health', b.hp + ' (' + Math.round(b.hp * X.hp) + ')'], ['Damage', b.dmg + ' (' + Math.round(b.dmg * X.dmg) + ')'], ['Found', m.where], ['Drops', m.drops]] };
}
const seen = new Set();
for (const s of sections) s.blocks = s.blocks.flatMap(b => b.items ? b.items.map(id => { seen.add(id); return { entry: itemEntry(id) }; }) : b.monster ? [{ entry: monsterEntry(b.monster) }]
  : b.shop ? [{ table: { head: ['For sale', 'Amount', 'Price'], rows: SHOPS[b.shop].map(o => [[].concat(o.id).map(link).join(' or '), o.n + '', o.price + ' coins']) } }] : [b]);
for (const id in I) if (!seen.has(id)) throw new Error('Item missing from the encyclopedia: ' + id);

// ---------------------------------------------------------------- anchors
const anchors = new Set();
const addId = id => { if (anchors.has(id)) throw new Error('Duplicate anchor ' + id); anchors.add(id); };
for (const s of sections) { addId(s.id); for (const b of s.blocks) { if (b.h) addId(must(b.id, 'id for heading ' + b.h)); if (b.entry) addId(b.entry.id); } }

// ---------------------------------------------------------------- HTML
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const spr = (id, scale, label) => { const p = must(sprites.pos[id], 'sprite ' + id); return `<i class="s" style="--x:${p[0]};--y:${p[1]};--w:${p[2]};--h:${p[3]};--k:${scale}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'}></i>`; };
function inline(t, selfId) {
  return esc(t).replace(/\[\[([^\]]+)\]\]/g, (_, v) => {
    if (v[0] === '#') { const [a, l] = v.slice(1).split('|'); must(anchors.has(a), 'anchor ' + a); return `<a href="#${a}">${l}</a>`; }
    return `<a class="it" href="#item-${v}">${spr('i-' + v, 1)}${esc(name(v))}</a>`;
  }).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<kbd>$1</kbd>');
}
const paras = t => t.split('\n\n').map(p => '<p>' + inline(p) + '</p>').join('');
function htmlTable(t) {
  const noHead = t.head.every(h => !h), num = t.head === miningTable.head;
  return `<div class="tw"><table${num ? ' class="num"' : ''}>` + (noHead ? '' : '<thead><tr>' + t.head.map(h => `<th scope="col">${esc(h)}</th>`).join('') + '</tr></thead>') +
    '<tbody>' + t.rows.map(r => '<tr>' + r.map((c, i) => i ? `<td>${inline(c)}</td>` : `<th scope="row">${inline(c)}</th>`).join('') + '</tr>').join('') + '</tbody></table></div>';
}
function htmlBlock(b) {
  if (typeof b === 'string') return paras(b);
  if (b.h) return `<h3 id="${b.id}">${esc(b.h)}</h3>`;
  if (b.ul) return '<ul>' + b.ul.map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>';
  if (b.ol) return '<ol>' + b.ol.map(x => '<li>' + inline(x) + '</li>').join('') + '</ol>';
  if (b.table) return htmlTable(b.table);
  if (b.note) return '<p class="note">' + inline(b.note) + '</p>';
  if (b.qa) return '<dl class="qa">' + b.qa.map(q => `<dt>${esc(q[0])}</dt><dd>${inline(q[1])}</dd>`).join('') + '</dl>';
  if (b.text) return '';
  if (b.fig) return `<figure${b.wide ? ' class="wide"' : ''}><div class="pic"><img src="./${b.fig}" width="${b.w}" height="${b.ht}" alt="${esc(b.alt)}" loading="lazy">` +
    (b.marks || []).map((m, i) => `<b class="mark" style="left:${m[0]}%;top:${m[1]}%" aria-hidden="true">${i + 1}</b>`).join('') + `</div><figcaption>${esc(b.cap)}</figcaption></figure>`;
  if (b.entry) {
    const e = b.entry, p = must(sprites.pos[e.sprite], 'sprite ' + e.sprite), k = p[2] > 48 || p[3] > 60 ? 1 : p[2] >= 40 ? 2 : p[3] >= 28 ? 2 : 3;
    return `<article class="entry" id="${e.id}"><div class="art">${spr(e.sprite, k)}</div><div><h4>${esc(e.name)} <small>${esc(e.tag)}</small></h4>${paras(e.body)}` +
      (e.facts && e.facts.length ? '<dl>' + e.facts.map(f => `<div><dt>${esc(f[0])}</dt><dd>${inline(f[1])}</dd></div>`).join('') + '</dl>' : '') + '</div></article>';
  }
  throw new Error('Unknown block ' + JSON.stringify(b).slice(0, 80));
}
const toc = sections.map((s, i) => `<li><a href="#${s.id}"><span>${i + 1}</span>${esc(s.title)}</a></li>`).join('');
const main = sections.map((s, i) => `<section id="${s.id}"><h2><span>${i + 1}</span>${esc(s.title)}</h2>${s.blocks.map(htmlBlock).join('\n')}</section>`).join('\n');
const page = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8').replace('{{TOC}}', () => toc).replace('{{MAIN}}', () => main)
  .replace('{{SW}}', sprites.w).replace('{{SH}}', sprites.h);
fs.writeFileSync(path.join(out, 'index.html'), page);

// ---------------------------------------------------------------- text document (plain ASCII, 80 columns)
const W = 80;
const plain = t => t.replace(/\[\[([^\]]+)\]\]/g, (_, v) => v[0] === '#' ? v.split('|')[1] : name(v)).replace(/\*\*/g, '').replace(/`([^`]+)`/g, '$1');
function wrap(t, first, rest, width) {
  const lines = []; let cur = first, empty = true;
  for (const w of t.split(/\s+/).filter(Boolean)) {
    if (!empty && cur.length + 1 + w.length > (width || W)) { lines.push(cur); cur = rest; empty = true; }
    cur += (empty ? '' : ' ') + w; empty = false;
  }
  lines.push(cur); return lines.join('\n');
}
function textTable(t) {
  const rows = t.rows.map(r => r.map(plain)), cols = t.head.length, head = t.head.some(Boolean) ? [t.head] : [], all = head.concat(rows);
  const full = t.head.map((_, c) => Math.max(...all.map(r => r[c].length))), longest = t.head.map((_, c) => Math.max(...all.flatMap(r => r[c].split(' ')).filter((w, i) => w).map(w => w.length), 1));
  const room = W - 2 - (cols - 1) * 2, wd = full.slice();
  while (wd.reduce((a, b) => a + b) > room) {                // shrink the widest column that still can
    let k = -1; wd.forEach((v, c) => { if (v > longest[c] && (k < 0 || v > wd[k])) k = c; });
    if (k < 0) throw new Error('Table too wide: ' + t.head.join('|')); wd[k]--;
  }
  const line = r => { const cells = r.map((c, i) => wrap(c, '', '', wd[i]).split('\n')), h = Math.max(...cells.map(c => c.length)), o = [];
    for (let y = 0; y < h; y++) o.push(('  ' + cells.map((c, i) => (c[y] || '').padEnd(wd[i])).join('  ')).trimEnd()); return o; };
  const multi = all.some(r => line(r).length > 1), body = rows.map(r => line(r).join('\n')).join(multi ? '\n\n' : '\n');
  return (head.length ? line(t.head).join('\n') + '\n  ' + wd.map(v => '-'.repeat(v)).join('  ') + '\n' : '') + body;
}
function textBlock(b) {
  if (typeof b === 'string') return b.split('\n\n').map(p => wrap(plain(p), '', '')).join('\n\n');
  if (b.fig) return null;
  if (b.h) return '\n' + b.h.toUpperCase() + '\n' + '-'.repeat(b.h.length);
  if (b.ul) return b.ul.map(x => wrap(plain(x), '  * ', '    ')).join('\n');
  if (b.ol) return b.ol.map((x, i) => wrap(plain(x), ' ' + String(i + 1).padStart(2) + '. ', '     ')).join('\n');
  if (b.table) return textTable(b.table);
  if (b.note) return wrap('Note: ' + plain(b.note), '  ', '  ');
  if (b.qa) return b.qa.map(q => wrap(q[0], '  Q: ', '     ') + '\n' + wrap(plain(q[1]), '  A: ', '     ')).join('\n\n');
  if (b.text) return b.text.split('\n').map(l => '  ' + l).join('\n');
  const e = b.entry;
  return '[ ' + e.name + ' ]  ' + e.tag + '\n' + plain(e.body).split('\n\n').map(p => wrap(p, '  ', '  ')).join('\n\n') +
    (e.facts && e.facts.length ? '\n' + e.facts.map(f => wrap(f[0] + ': ' + plain(f[1]), '    - ', '      ')).join('\n') : '');
}
const bar = '='.repeat(W);
let txt = [bar, 'EXPERIMENTAL ENCYCLOPEDIA', 'The complete guide: how to play, mechanics, enemies, bosses, NPCs, items, loot', bar, '', 'CONTENTS', '--------',
  ...sections.map((s, i) => String(i + 1).padStart(3) + '. ' + s.title), ''].join('\n');
sections.forEach((s, i) => { txt += '\n\n' + bar + '\n' + (i + 1) + '. ' + s.title.toUpperCase() + '\n' + bar + '\n\n' + s.blocks.map(textBlock).filter(x => x !== null).join('\n\n').replace(/^\n/, '') + '\n'; });
const odd = txt.match(/[^\x00-\x7f]/); if (odd) throw new Error('Non-ASCII character in the text document: ' + odd[0]);
const long = txt.split('\n').find(l => l.length > W); if (long) throw new Error('Line over ' + W + ' columns: ' + long);
fs.writeFileSync(path.join(out, 'sandbox-encyclopedia.txt'), txt.replace(/\n/g, '\r\n'));
console.log('index.html', page.length, 'bytes;  text document', txt.split('\n').length, 'lines,', txt.split(/\s+/).length, 'words;', anchors.size, 'anchors');
