// The site is deployed from its own folder, so keep the server-side source out of the public site.
// Only the paths listed in _routes.json reach this code; normal pages are served without a Function call.
// launcher/manifest.json and launcher/files/ stay public: the launcher downloads them.
const HIDDEN = /^\/(functions|worker|tools|desktop|docs|rust-core)(\/|$)|^\/launcher\/(src|tests|assets|\.cargo)(\/|$)|^\/launcher\/(cargo\.(toml|lock)|build\.rs|make_release\.py|readme\.md)$|^\/(wrangler\.toml|claude\.md)$/i;

export async function onRequest({ request, next, env }) {
  if (HIDDEN.test(new URL(request.url).pathname)) {
    const page = await env.ASSETS.fetch(new Request(new URL('/404.html', request.url)));
    return new Response(page.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  return next();
}
