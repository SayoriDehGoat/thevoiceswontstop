// node test/presence.test.js: runs presence.js and the real discord-rpc library against a pretend Discord.
// The pipe name is changed, so this never reaches the Discord that may be running on this PC.
'use strict';
const net = require('net'), assert = require('assert');
const real = net.createConnection, PIPE = '\\\\?\\pipe\\experimental-test-' + process.pid;
net.createConnection = (p, ...a) => real.call(net, typeof p === 'string' ? p.replace(/^.*discord-ipc-(\d+)$/, PIPE + '-$1') : p, ...a);
const { createPresence } = require('../presence');
const sleep = ms => new Promise(r => setTimeout(r, ms)), ID = '123456789012345678';
process.on('unhandledRejection', e => { console.error('unhandled', e); process.exit(1); });

function fakeDiscord(mode) {
  const got = [], socks = new Set();
  const frame = (op, o) => { const b = Buffer.from(JSON.stringify(o)), h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(b.length, 4); return Buffer.concat([h, b]); };
  const srv = net.createServer(s => {
    let buf = Buffer.alloc(0); socks.add(s); s.on('error', () => {}); s.on('close', () => socks.delete(s));
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8 && buf.length >= 8 + buf.readInt32LE(4)) {
        const op = buf.readInt32LE(0), n = buf.readInt32LE(4), m = JSON.parse(buf.slice(8, 8 + n)); buf = buf.slice(8 + n);
        if (op === 0) { got.push({ hello: m.client_id }); s.write(mode === 'bad' ? frame(2, { code: 4000, message: 'Invalid Client ID' }) : frame(1, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1, user: { id: '1', username: 't' } } })); }
        else if (op === 1) { got.push(m.args.activity === undefined ? { cleared: true } : m.args.activity); s.write(frame(1, { cmd: m.cmd, nonce: m.nonce, data: {} })); }
        else if (op === 2) s.end();
      }
    });
  });
  return { got, start: () => new Promise(r => srv.listen(PIPE + '-0', r)), stop: () => { socks.forEach(s => s.destroy()); return new Promise(r => srv.close(r)); } };
}

(async () => {
  let st = []; const make = (id, more) => createPresence(Object.assign({ clientId: id, site: 'https://x.dev/', play: 'https://x.dev/play/', status: s => st.push(s), retry: 150, gap: 120 }, more));
  let p = make(''); p.set({ details: 'Sandbox Mode', state: 'Exploring Solo' }); await sleep(50);
  assert.deepStrictEqual(st, ['no-id'], 'no Application ID: stays quiet'); p.stop();

  st = []; p = make(ID); p.set({ details: 'Sandbox Mode', state: 'Exploring Solo' }); await sleep(250);
  assert.deepStrictEqual(st, ['off'], 'Discord closed: no crash');
  let d = fakeDiscord(); await d.start(); await sleep(500);                       // Discord opened later
  assert.deepStrictEqual(st, ['off', 'on']); assert.strictEqual(d.got[0].hello, ID);
  let a = d.got[1]; assert.strictEqual(a.details, 'Sandbox Mode'); assert.strictEqual(a.state, 'Exploring Solo'); assert(a.timestamps.start > 1e12); assert.strictEqual(a.assets.large_image, 'experimental'); assert.strictEqual(a.buttons, undefined);
  for (let i = 0; i < 20; i++) p.set({ details: 'Boss Fight: Juubito & Juubidara', state: 'Ten-Tails Jinchuriki Mode', small: 'form', smallText: 'x' + i, room: false });
  await sleep(400); assert(d.got.length <= 4, 'updates are spaced out: ' + d.got.length); a = d.got[d.got.length - 1]; assert.strictEqual(a.assets.small_text, 'x19'); assert.strictEqual(a.timestamps.start, d.got[1].timestamps.start, 'one session timer');
  p.set({ details: 'Multiplayer Room', state: 'Party (2/4 Players)', room: true, join: 'AB3DE' }); await sleep(250); a = d.got[d.got.length - 1];
  assert.deepStrictEqual(a.buttons, [{ label: 'Join Room', url: 'https://x.dev/play/?join=AB3DE' }, { label: 'View Project', url: 'https://x.dev/' }]);
  p.set({ details: 'Multiplayer Room', state: 'Party (4/4 Players)', room: true, join: '"><x' }); await sleep(250); a = d.got[d.got.length - 1]; assert.strictEqual(a.buttons.length, 1, 'full room: no Join');
  p.set(null); await sleep(250); assert(d.got[d.got.length - 1].cleared, 'switched off: cleared'); assert.strictEqual(st[st.length - 1], 'off');
  let n = d.got.length; await sleep(400); assert.strictEqual(d.got.length, n, 'stays off');
  p.set({ details: 'Sandbox Mode', state: 'Exploring Solo' }); await sleep(400); assert.strictEqual(st[st.length - 1], 'on', 'switched on again');
  await d.stop(); await sleep(100); assert.strictEqual(st[st.length - 1], 'off', 'Discord quit while playing');
  d = fakeDiscord(); await d.start(); await sleep(600); assert.strictEqual(st[st.length - 1], 'on', 'and came back'); p.stop(); await sleep(100); await d.stop();

  st = []; d = fakeDiscord('bad'); await d.start(); p = make(ID); p.set({ details: 'Sandbox Mode', state: 'x2' }); await sleep(600);
  assert.deepStrictEqual(st, ['off', 'bad-id']); assert.strictEqual(d.got.length, 1, 'a wrong ID is not retried'); p.stop(); await d.stop();
  console.log('presence: all checks passed'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
