/*
 * games/common.js — shared helpers for every game in /games/.
 *
 * Include it in a game page with:
 *   <script src="../../js/core.js"></script>   (settings + sound effects)
 *   <script src="../common.js"></script>
 * and then use the global TVWS object.
 *
 *   TVWS.sfx(name)                    -> plays a sound effect if enabled in Settings
 *                                        ('click' 'move' 'merge' 'eat' 'die' 'start' 'win' 'over')
 *   TVWS.getBest(key)                 -> saved high score (number, 0 if none)
 *   TVWS.submitBest(key, score)       -> saves score if it beats the old best; returns the best
 *   TVWS.loadJSON(key, fallback)      -> parsed value from localStorage, or fallback
 *   TVWS.saveJSON(key, value)         -> stores value as JSON
 *   TVWS.remove(key)                  -> deletes a stored value
 *   TVWS.keyName(event)               -> lowercased key name, or '' for Ctrl/Alt/Cmd shortcuts
 *   TVWS.onSwipe(el, { onSwipe(dir), onTap(), threshold })
 *                                     -> swipe/tap for touch, pen and mouse; dir is
 *                                        'up' | 'down' | 'left' | 'right'
 *   TVWS.fitCanvas(canvas)            -> sizes the canvas backing store to its CSS size x DPR
 *   TVWS.roundRect(ctx, x, y, w, h, r)-> rounded-rectangle path (call ctx.fill() after)
 *   TVWS.setupNav({ lock: el })       -> Lock link clears the unlock + Esc locks the site
 *   TVWS.lock()                       -> clears the unlock and returns to the front page
 */
(function (w) {
  'use strict';

  var UNLOCK_KEY = 'tvws.k';
  var FRONT_PAGE = '../../index.html';   // relative to /games/<name>/index.html

  function storageGet(k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } }
  function storageSet(k, v) { try { w.localStorage.setItem(k, v); } catch (e) {} }

  // Extends the object from ../../js/core.js (settings + sound effects) if it was loaded first.
  var TVWS = w.TVWS || {};
  if (!TVWS.sfx) TVWS.sfx = function () {};

  TVWS.getBest = function (key) {
    return parseInt(storageGet(key), 10) || 0;
  };

  TVWS.submitBest = function (key, score) {
    var best = TVWS.getBest(key);
    if (score > best) { storageSet(key, String(score)); return score; }
    return best;
  };

  TVWS.loadJSON = function (key, fallback) {
    var raw = storageGet(key);
    if (raw == null) return fallback;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  };

  TVWS.saveJSON = function (key, value) {
    storageSet(key, JSON.stringify(value));
  };

  TVWS.remove = function (key) {
    try { w.localStorage.removeItem(key); } catch (e) {}
  };

  TVWS.keyName = function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return '';
    return String(e.key || '').toLowerCase();
  };

  TVWS.onSwipe = function (el, opts) {
    opts = opts || {};
    var threshold = opts.threshold || 24;
    var startX = 0, startY = 0, active = false, pointerId = null;

    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      active = true; pointerId = e.pointerId;
      startX = e.clientX; startY = e.clientY;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    el.addEventListener('pointerup', function (e) {
      if (!active || e.pointerId !== pointerId) return;
      active = false;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      var ax = Math.abs(dx), ay = Math.abs(dy);
      if (Math.max(ax, ay) < threshold) {
        if (opts.onTap) opts.onTap();
        return;
      }
      if (opts.onSwipe) opts.onSwipe(ax > ay ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    });
    el.addEventListener('pointercancel', function () { active = false; });
  };

  TVWS.fitCanvas = function (canvas, maxDpr) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(w.devicePixelRatio || 1, maxDpr || 3);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    return dpr;
  };

  TVWS.roundRect = function (ctx, x, y, width, height, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  };

  function clearUnlock() {
    try { w.sessionStorage.removeItem(UNLOCK_KEY); } catch (e) {}
  }

  TVWS.lock = function () {
    clearUnlock();
    w.location.replace(FRONT_PAGE);
  };

  TVWS.setupNav = function (opts) {
    opts = opts || {};
    if (opts.lock) {
      opts.lock.addEventListener('click', function (e) {
        e.preventDefault();
        TVWS.lock();
      });
    }
    w.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.repeat) TVWS.lock();
    });
  };

  w.TVWS = TVWS;
})(window);
