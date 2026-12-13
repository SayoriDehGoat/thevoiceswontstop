// Pages Function: /api/room → the Sandbox multiplayer room relay.
// Each 5-character room code maps to one RoomHub Durable Object (defined in worker/src/index.js and
// deployed as the "tvws-rooms" Worker). This function only checks the request and hands the
// WebSocket to that room. Binding: ROOMS → RoomHub in tvws-rooms (see wrangler.toml and the README).

const CODE_RE = /^[A-Z0-9]{5}$/;

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.has('probe')) {                    // lets the game explain a broken setup
    return new Response(JSON.stringify({ ok: !!env.ROOMS }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  if (!env.ROOMS) return new Response('The ROOMS Durable Object binding is missing', { status: 503 });
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== url.host) return new Response('Wrong origin', { status: 403 });
  const code = (url.searchParams.get('code') || '').toUpperCase();
  if (!CODE_RE.test(code)) return new Response('Bad room code', { status: 400 });
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
}
