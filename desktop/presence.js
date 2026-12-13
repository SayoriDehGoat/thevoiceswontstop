// Discord Rich Presence. Everything here is optional: with no Application ID, or no Discord, it just waits quietly.
'use strict';

const RETRY = 20000, GAP = 4000;                            // Discord accepts about 5 updates every 20 seconds
const cut = (s, n) => { s = String(s || '').trim().slice(0, n); return s.length >= 2 ? s : undefined; };      // Discord wants 2 to 128 characters

// options: clientId, site, play (web addresses for the two buttons), status(text), rpc (the library, replaceable in tests)
function createPresence(o) {
  const started = Date.now(), id = /^\d{15,22}$/.test(o.clientId) ? o.clientId : '';
  let client = null, ready = false, want = null, sent = '', timer = null, retry = null, last = 0, dead = false, state = '';
  const say = s => { if (s !== state) { state = s; o.status(s); } };

  function drop() {
    const c = client; client = null; ready = false; sent = '';
    clearTimeout(timer); timer = null;
    if (c) { c.removeAllListeners(); c.on('error', () => {}); try { const p = c.destroy(); if (p) p.catch(() => {}); } catch (e) { /* the pipe is already gone */ } }
  }
  function later() { clearTimeout(retry); retry = null; if (!dead && want) { retry = setTimeout(() => { retry = null; connect(); }, o.retry || RETRY); if (retry.unref) retry.unref(); } }
  function connect() {
    if (dead || client || !id || !want) return;
    let c;
    try { c = new (o.rpc || require('discord-rpc')).Client({ transport: 'ipc' }); } catch (e) { say('off'); return; }
    client = c;
    c.on('error', () => {});
    const lost = why => {
      if (client !== c) return;
      const bad = why && why.code === 4000;                 // Discord doesn't know this Application ID: asking again won't help
      drop(); say(bad ? 'bad-id' : 'off');
      if (!bad) later();
    };
    c.transport.on('close', lost);
    c.login({ clientId: id }).then(() => { if (client === c) { ready = true; say('on'); push(); } }).catch(() => lost());
  }
  function activity(a) {
    const out = { details: cut(a.details, 128), state: cut(a.state, 128), startTimestamp: started, largeImageKey: 'experimental', largeImageText: 'Experimental', instance: false };
    if (/^[a-z0-9_]{2,32}$/.test(a.small || '')) { out.smallImageKey = a.small; out.smallImageText = cut(a.smallText, 128); }
    if (a.room) {                                           // Discord allows two buttons, and only web addresses
      out.buttons = [{ label: 'View Project', url: o.site }];
      if (/^[A-Z0-9]{5}$/.test(a.join || '')) out.buttons.unshift({ label: 'Join Room', url: o.play + '?join=' + a.join });
    }
    return out;
  }
  function push() {
    if (!ready || timer || !want) return;
    const wait = last + (o.gap || GAP) - Date.now();
    if (wait > 0) { timer = setTimeout(() => { timer = null; push(); }, wait); return; }
    const a = activity(want), text = JSON.stringify(a);
    if (text === sent) return;
    sent = text; last = Date.now();
    client.setActivity(a).catch(() => { sent = ''; });
  }

  say(id ? 'off' : 'no-id');
  return {
    set(a) {                                                // null switches it off and clears the profile
      if (a && typeof a === 'object') { want = a; if (client) push(); else if (!retry && state !== 'bad-id') connect(); return; }
      want = null; clearTimeout(retry); retry = null;
      if (ready) client.clearActivity().catch(() => {}).then(() => { if (!want) { drop(); if (state === 'on') say('off'); } else push(); });
      else drop();
    },
    stop() { dead = true; clearTimeout(retry); drop(); }
  };
}
module.exports = { createPresence };
