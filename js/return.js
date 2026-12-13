/*
 * js/return.js — small "back to Library" button for imported games.
 * Added to each imported game's page with:
 *   <script src="../../js/return.js"></script>
 * Press Esc twice quickly to lock the site (a single Esc is left to the game).
 */
(function () {
  'use strict';
  var script = document.currentScript;
  var root = script ? new URL('../', script.src) : new URL('../../', window.location.href);
  var HUB = new URL('hub.html', root).href;
  var FRONT = new URL('index.html', root).href;

  var css = document.createElement('style');
  css.textContent =
    '#tvws-return{position:fixed;top:10px;left:10px;z-index:2147483647;display:inline-flex;align-items:center;gap:6px;' +
    'padding:6px 10px;border-radius:9px;background:rgba(11,11,15,.72);border:1px solid rgba(255,255,255,.14);' +
    'color:#e7e7ee;font:600 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-decoration:none;' +
    'opacity:.45;transition:opacity .15s;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}' +
    '#tvws-return:hover,#tvws-return:focus-visible{opacity:1;outline:none}';
  document.head.appendChild(css);

  var a = document.createElement('a');
  a.id = 'tvws-return';
  a.href = HUB;
  a.title = 'Back to Library (Esc twice to lock)';
  a.textContent = '← Library';
  a.addEventListener('mousedown', function (e) { e.stopPropagation(); });
  a.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });

  function mount() { document.body.appendChild(a); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  var lastEsc = 0;
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.repeat) return;
    var now = Date.now();
    if (now - lastEsc < 450) {
      try { sessionStorage.removeItem('tvws.k'); } catch (err) {}
      window.location.replace(FRONT);
    }
    lastEsc = now;
  }, true);
})();
