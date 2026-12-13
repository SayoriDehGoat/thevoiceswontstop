/*
 * js/core.js — shared settings + sound effects (used by the Library, Snake and 2048).
 *
 *   TVWS.settings.get()            -> { sound, volume, sfx }
 *   TVWS.settings.set(key, value)  -> saves and fires a 'tvws:settings' event on window
 *   TVWS.settings.reset()
 *   TVWS.audio()                   -> shared AudioContext (created on first use), or null
 *   TVWS.sfx(name)                 -> 'click' 'move' 'merge' 'eat' 'die' 'start' 'win' 'over'
 */
(function (w, d) {
  'use strict';
  var TVWS = w.TVWS = w.TVWS || {};

  function get(k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { w.localStorage.setItem(k, v); } catch (e) {} }
  function del(k) { try { w.localStorage.removeItem(k); } catch (e) {} }

  // One-time cleanup of data from older versions of the site.
  ['tvws.arg', 'tvws.arg.done', 'tvws.visits', 'tvws.mute'].forEach(del);

  // ======================================================================
  // Settings
  // ======================================================================
  var SETTINGS_KEY = 'tvws.settings';
  var DEFAULTS = {
    sound: true,   // master switch
    volume: 70,    // 0-100
    sfx: true      // game + menu sound effects
  };

  function readSettings() {
    var s = {};
    try { s = JSON.parse(get(SETTINGS_KEY) || '{}') || {}; } catch (e) { s = {}; }
    var out = {};
    for (var k in DEFAULTS) out[k] = (s[k] === undefined) ? DEFAULTS[k] : s[k];
    out.volume = Math.max(0, Math.min(100, Number(out.volume) || 0));
    return out;
  }

  var current = readSettings();
  put(SETTINGS_KEY, JSON.stringify(current));   // drops keys from older versions

  function announce(key) {
    try { w.dispatchEvent(new CustomEvent('tvws:settings', { detail: { key: key } })); } catch (e) {}
  }

  TVWS.settings = {
    defaults: DEFAULTS,
    get: function () { var c = {}; for (var k in current) c[k] = current[k]; return c; },
    set: function (key, value) {
      if (!(key in DEFAULTS)) return;
      current[key] = value;
      put(SETTINGS_KEY, JSON.stringify(current));
      announce(key);
    },
    reset: function () {
      for (var k in DEFAULTS) current[k] = DEFAULTS[k];
      put(SETTINGS_KEY, JSON.stringify(current));
      announce('*');
    }
  };

  // Keep in sync when another tab changes settings.
  w.addEventListener('storage', function (e) {
    if (e.key !== SETTINGS_KEY) return;
    current = readSettings();
    announce('*');
  });

  // ======================================================================
  // Audio + sound effects (all generated, no audio files)
  // ======================================================================
  var ctx = null;
  TVWS.audio = function () {
    if (ctx) {
      if (ctx.state === 'suspended' && !d.hidden) { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    var AC = w.AudioContext || w.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  };

  function level() { return current.sound ? current.volume / 100 : 0; }

  function tone(ac, opts) {
    var t = ac.currentTime + (opts.delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.from, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + opts.dur);
    var peak = (opts.gain || 0.2) * level();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + (opts.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + opts.dur + 0.02);
  }

  var SOUNDS = {
    click: function (ac) { tone(ac, { type: 'triangle', from: 1400, dur: 0.035, gain: 0.08 }); },
    move:  function (ac) { tone(ac, { type: 'sine', from: 260, to: 200, dur: 0.06, gain: 0.12 }); },
    merge: function (ac) { tone(ac, { type: 'triangle', from: 480, to: 920, dur: 0.09, gain: 0.14 }); },
    eat:   function (ac) { tone(ac, { type: 'square', from: 660, to: 990, dur: 0.07, gain: 0.07 }); },
    start: function (ac) {
      tone(ac, { type: 'triangle', from: 440, dur: 0.09, gain: 0.12 });
      tone(ac, { type: 'triangle', from: 660, dur: 0.12, gain: 0.12, delay: 0.09 });
    },
    die:   function (ac) {
      tone(ac, { type: 'sawtooth', from: 320, to: 55, dur: 0.45, gain: 0.14 });
      tone(ac, { type: 'square', from: 90, to: 40, dur: 0.35, gain: 0.08 });
    },
    win:   function (ac) {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(ac, { type: 'triangle', from: f, dur: 0.16, gain: 0.13, delay: i * 0.09 }); });
    },
    over:  function (ac) {
      [392, 311, 233].forEach(function (f, i) { tone(ac, { type: 'triangle', from: f, dur: 0.22, gain: 0.13, delay: i * 0.16 }); });
    }
  };

  TVWS.sfx = function (name) {
    if (!current.sound || !current.sfx || !SOUNDS[name]) return;
    var ac = TVWS.audio();
    if (!ac) return;
    try { SOUNDS[name](ac); } catch (e) {}
  };
})(window, document);
