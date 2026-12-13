// Sandbox multiplayer room relay: one Durable Object per 5-character room code.
//
// The host's browser runs the whole game (world, monsters, bosses, saves). This object only
// forwards JSON messages between the host and up to 3 guests over WebSockets (port 443), so
// there is no WebRTC, STUN or TURN involved. tools/devserver.py implements the same protocol.
//
//   connect  /api/room?code=ABCDE&role=host          or  ...&role=guest&id=<guest id>
//   server → host   {t:'hosting'} | {t:'taken'}, then {t:'join',id} {t:'d',from,d} {t:'leave',id}
//   server → guest  {t:'joined'} | {t:'no-room'} | {t:'full'}, then {t:'d',d} {t:'closed'}
//   host → server   {t:'d',to,d}  {t:'b',d,x}  {t:'kick',id}        guest → server  {t:'d',d}
//   either          {t:'ping'} → {t:'pong'} (answered without waking the object)
//
// Uses the WebSocket Hibernation API: who is who lives in socket tags, so an idle room can be
// evicted from memory without dropping its players.

const MAX_GUESTS = 3;
const MAX_MESSAGE = 1 << 20;                              // 1 MiB per message is plenty (world parts are ~48 KB)
const CODE_RE = /^[A-Z0-9]{5}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

export class RoomHub {
  constructor(state, env) {
    this.state = state;
    this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const id = url.searchParams.get('id') || '';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    if (role === 'host') {
      if (this.state.getWebSockets('host').length) return this.refuse(server, client, 'taken');
      this.state.acceptWebSocket(server, ['host']);
      server.serializeAttachment({ role: 'host' });
      server.send('{"t":"hosting"}');
    } else if (role === 'guest' && ID_RE.test(id)) {
      if (!this.state.getWebSockets('host').length) return this.refuse(server, client, 'no-room');
      if (this.state.getWebSockets('guest').length >= MAX_GUESTS || this.state.getWebSockets('g:' + id).length) return this.refuse(server, client, 'full');
      this.state.acceptWebSocket(server, ['guest', 'g:' + id]);
      server.serializeAttachment({ role: 'guest', id });
      server.send('{"t":"joined"}');
      this.toHost({ t: 'join', id });
    } else {
      return new Response('Bad room request', { status: 400 });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // Tell a client why it can't come in, then hang up.
  refuse(server, client, why) {
    server.accept();
    server.send(JSON.stringify({ t: why }));
    server.close(1000, why);
    return new Response(null, { status: 101, webSocket: client });
  }

  toHost(msg) { for (const h of this.state.getWebSockets('host')) safeSend(h, JSON.stringify(msg)); }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    if (me.role === 'host') {
      if (m.t === 'd') {
        const out = JSON.stringify({ t: 'd', d: m.d });
        for (const g of this.state.getWebSockets('g:' + m.to)) safeSend(g, out);
      } else if (m.t === 'b') {
        const out = JSON.stringify({ t: 'd', d: m.d });
        for (const g of this.state.getWebSockets('guest')) {
          if (!m.x || (g.deserializeAttachment() || {}).id !== m.x) safeSend(g, out);
        }
      } else if (m.t === 'kick') {
        for (const g of this.state.getWebSockets('g:' + m.id)) {   // the host already knows, so no "leave" afterwards
          const a = g.deserializeAttachment() || {}; a.left = true;
          try { g.serializeAttachment(a); } catch (e) {}
          safeSend(g, '{"t":"closed"}'); safeClose(g, 'kicked');
        }
      }
    } else if (me.role === 'guest' && m.t === 'd') {
      this.toHost({ t: 'd', from: me.id, d: m.d });
    }
  }

  webSocketClose(ws) { this.gone(ws); safeClose(ws, 'bye'); }
  webSocketError(ws) { this.gone(ws); }

  gone(ws) {
    const me = ws.deserializeAttachment() || {};
    if (me.role === 'host') {                              // host left: the room is over
      for (const g of this.state.getWebSockets('guest')) { safeSend(g, '{"t":"closed"}'); safeClose(g, 'host left'); }
    } else if (me.role === 'guest' && !me.left) {
      me.left = true;
      try { ws.serializeAttachment(me); } catch (e) {}
      this.toHost({ t: 'leave', id: me.id });
    }
  }
}

function safeSend(ws, text) { try { ws.send(text); } catch (e) { /* already closed */ } }
function safeClose(ws, why) { try { ws.close(1000, why); } catch (e) { /* already closed */ } }

// Shared by the Pages Function (functions/api/room.js) and this Worker's own fetch handler.
export async function handleRoomRequest(request, env) {
  const url = new URL(request.url);
  if (url.searchParams.has('probe')) {
    return new Response(JSON.stringify({ ok: !!(env && env.ROOMS) }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  if (!env || !env.ROOMS) return new Response('The ROOMS Durable Object binding is missing', { status: 503 });
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== url.host) return new Response('Wrong origin', { status: 403 });
  const code = (url.searchParams.get('code') || '').toUpperCase();
  if (!CODE_RE.test(code)) return new Response('Bad room code', { status: 400 });
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/room') return handleRoomRequest(request, env);
    return new Response('Sandbox room relay. Rooms live at /api/room.', { status: 404 });
  }
};
