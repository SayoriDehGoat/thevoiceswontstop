// Controller support for Experimental (HTML5 Gamepad API, "standard" button layout).
// game.js calls Pad.attach(api) once and Pad.tick(dt) every frame. This file reads the controller, moves the
// focus around menus, shows the on-screen keyboard and picks the button names. The game itself decides what actions do.
// On the encyclopedia page, which has no game, Pad.page() gives plain menu navigation.
(function () {
  'use strict';

  var BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  var NAMES = {                                            // [for the game's pixel font, for web text]
    xbox: { 0: ['A', 'A'], 1: ['B', 'B'], 2: ['X', 'X'], 3: ['Y', 'Y'], 4: ['LB', 'LB'], 5: ['RB', 'RB'], 6: ['LT', 'LT'], 7: ['RT', 'RT'], 8: ['VIEW', 'View'], 9: ['MENU', 'Menu'], 10: ['L3', 'L3'], 11: ['R3', 'R3'], ls: ['LEFT STICK', 'Left stick'], rs: ['RIGHT STICK', 'Right stick'] },
    ps: { 0: ['CROSS', '✕'], 1: ['CIRCLE', '◯'], 2: ['SQUARE', '□'], 3: ['TRIANGLE', '△'], 4: ['L1', 'L1'], 5: ['R1', 'R1'], 6: ['L2', 'L2'], 7: ['R2', 'R2'], 8: ['CREATE', 'Create'], 9: ['OPTIONS', 'Options'], 10: ['L3', 'L3'], 11: ['R3', 'R3'], ls: ['LEFT STICK', 'Left stick'], rs: ['RIGHT STICK', 'Right stick'] }
  };
  // Action -> button. A pair means "hold the first, press the second".
  var MAP = { left: ['ls'], right: ['ls'], down: ['ls'], jump: [0], use: [2], craft: [3], guard: [6], map: [8], menu: [9], form: [10], ult: [11], heal: [8, 0], jutsu: [8, 2], tele: [8, 3], out: [8, 4], 'in': [8, 5], primary: [7], secondary: [6], prev: [4], next: [5], aim: ['rs'] };

  var api = null, active = false, index = -1, kind = 'xbox', padName = '';
  var was = [], swallow = [], ctxWas = '', viewUsed = false;
  var nav = { dir: '', t: 0 }, lastRect = null, lastSig = '', osk = null, oskFor = null, oskShift = true, note = null, noteT = 0, bar = null, barText = '';
  var aim = { x: 0, y: 0, hold: 0, dx: 0, dy: 0, snap: false };
  var held = {};

  function opt(k, d) { return api && api.option ? api.option(k) : d; }
  function style() { var p = opt('prompts', 'auto'); return p === 'xbox' || p === 'ps' ? p : kind; }
  function kindOf(id) { return /054c|sony|dualsense|dualshock|playstation|ps[345] /i.test(id) ? 'ps' : 'xbox'; }
  // Friendly name without the vendor numbers.
  function shortName(id) { return String(id || 'Controller').replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*$/, '').slice(0, 40) || 'Controller'; }

  // ------------------------------------------------------------------ sticks
  // Round deadzone: nothing inside it, then a smooth 0 to 1 up to the edge.
  function stick(x, y) {
    x = +x || 0; y = +y || 0;
    var dead = Math.max(0.05, Math.min(0.5, opt('deadzone', 18) / 100)), m = Math.sqrt(x * x + y * y);
    if (m <= dead) return { x: 0, y: 0, m: 0 };
    var out = Math.min(1, (m - dead) / (0.95 - dead));
    return { x: x / m * out, y: y / m * out, m: out };
  }
  function current() {
    var L = navigator.getGamepads ? navigator.getGamepads() : [], i, best = null;
    for (i = 0; i < L.length; i++) {
      var p = L[i];
      if (!p || !p.connected || p.buttons.length < 10) continue;
      if (p.index === index) best = best || p;
      else if (busy(p)) return p;                          // whichever controller was touched last is the one in use
    }
    if (!best) for (i = 0; i < L.length; i++) if (L[i] && L[i].connected && L[i].buttons.length >= 10) return L[i];
    return best;
  }
  function busy(p) {
    for (var i = 0; i < p.buttons.length; i++) if (down(p, i)) return true;
    return stick(p.axes[0], p.axes[1]).m > 0.3 || stick(p.axes[2], p.axes[3]).m > 0.3;
  }
  function down(p, i) { var b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.4); }

  // ------------------------------------------------------------------ connect, disconnect, which device is in use
  function say(text) {
    if (!note) { note = document.createElement('div'); note.id = 'pad-note'; note.setAttribute('role', 'status'); document.body.appendChild(note); }
    note.textContent = text; note.className = 'show'; noteT = 3;
  }
  window.addEventListener('gamepadconnected', function (e) {
    if (e.gamepad.buttons.length < 10) return;             // pedals, flight sticks and the like
    say(shortName(e.gamepad.id) + ' connected');
    if (api && api.changed) api.changed();
  });
  window.addEventListener('gamepaddisconnected', function (e) {
    if (e.gamepad.buttons.length < 10) return;
    say(shortName(e.gamepad.id) + ' disconnected');
    if (e.gamepad.index === index) { var mine = active; index = -1; padName = ''; setActive(false); if (mine && api && api.lost) api.lost(); }
    if (api && api.changed) api.changed();
  });
  function setActive(v) {
    if (v === active) return;
    active = v;
    document.documentElement.classList.toggle('pad', v);
    if (!v) { letGo(); if (osk) closeOsk(); }
    if (api && api.changed) api.changed();
    drawBar('');
  }
  function letGo() { for (var k in held) held[k] = false; if (api && api.fire) { api.fire(false); api.alt(false); } }
  var mx = null, my = null;
  window.addEventListener('pointermove', function (e) {    // only real movement: pages moving under a still mouse also send these
    if (mx !== null && Math.abs(e.screenX - mx) + Math.abs(e.screenY - my) > 3 && e.isTrusted) setActive(false);
    mx = e.screenX; my = e.screenY;
  }, true);
  window.addEventListener('pointerdown', function (e) { if (e.isTrusted) setActive(false); }, true);
  window.addEventListener('keydown', function (e) { if (e.isTrusted) setActive(false); }, true);

  // ------------------------------------------------------------------ button names
  function btnName(b, web) { return NAMES[style()][b][web ? 1 : 0]; }
  function showNames() { return active && opt('prompts', 'auto') !== 'keyboard'; }
  // Text for an action, or null when the keyboard's own name should be shown.
  function text(act, web) {
    if (!showNames()) return null;
    var m = act === 'dash' ? [1] : act === 'hook' ? (api.canDash() ? [8, 1] : [1]) : MAP[act];
    return m ? m.map(function (b) { return btnName(b, web); }).join('+') : null;
  }
  function glyph(b) { return '<kbd class="glyph ' + style() + ' b' + b + '">' + btnName(b, true) + '</kbd>'; }
  function drawBar(html) {                                 // the strip of prompts under every menu
    if (html === barText) return;
    barText = html;
    if (!bar) { bar = document.createElement('div'); bar.id = 'pad-bar'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar); }
    bar.innerHTML = html; bar.className = html ? 'show' : '';
  }

  // ------------------------------------------------------------------ moving through menus
  var FOCUS = 'button, a[href], input, select, textarea, summary, [tabindex="0"]';
  function rectOf(el) {                                    // some radio buttons are invisible: use the label around them
    var r = el.getBoundingClientRect(), L = /^(radio|checkbox)$/.test(el.type || '') && el.closest('label');
    return L ? L.getBoundingClientRect() : r;
  }
  function items(root) {
    return [].filter.call(root.querySelectorAll(FOCUS), function (el) {
      if (el.disabled || el.type === 'hidden' || !el.getClientRects().length) return false;
      if (getComputedStyle(el).visibility === 'hidden') return false;
      var r = rectOf(el); return r.width > 0 && r.height > 0;
    });
  }
  function sig(el) {
    var s = el.id ? '#' + el.id : el.tagName, i, a = el.attributes;
    for (i = 0; i < a.length; i++) if (a[i].name.indexOf('data-') === 0 || a[i].name === 'value' && el.type === 'radio') s += '|' + a[i].name + '=' + a[i].value;
    return s;
  }
  function focus(el, quiet) {
    if (!el) return;
    el.focus({ preventScroll: true });
    var L = el.closest('label') || el;
    L.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    remember(el);
    if (!quiet && api && api.tick) api.tick();
  }
  function remember(el) { lastRect = rectOf(el); lastSig = sig(el); [].forEach.call(document.querySelectorAll('.padfocus'), function (o) { o.classList.remove('padfocus'); }); (/^(radio|checkbox)$/.test(el.type || '') && el.closest('label') || el).classList.add('padfocus'); }
  function forget() { lastRect = null; lastSig = ''; [].forEach.call(document.querySelectorAll('.padfocus'), function (o) { o.classList.remove('padfocus'); }); }
  // Menus often redraw themselves after a click. Find the same control again, or else the nearest one.
  function focused(root) {
    var el = document.activeElement;
    if (el && el !== document.body && root.contains(el) && el.matches(FOCUS) && el.getClientRects().length && !el.disabled) {
      if (!el.classList.contains('padfocus') && !(el.closest('label') && el.closest('label').classList.contains('padfocus'))) remember(el);
      return el;
    }
    var L = items(root), i, best = null, bd = Infinity;
    if (!L.length) return null;
    if (lastRect) {
      for (i = 0; i < L.length; i++) if (sig(L[i]) === lastSig) { best = L[i]; break; }
      if (!best) for (i = 0; i < L.length; i++) {
        var r = rectOf(L[i]), d = Math.hypot(r.left + r.width / 2 - lastRect.left - lastRect.width / 2, r.top + r.height / 2 - lastRect.top - lastRect.height / 2);
        if (d < bd) { bd = d; best = L[i]; }
      }
    }
    best = best || root.querySelector('button.primary:not([disabled])');
    if (!best || L.indexOf(best) < 0) best = L[0];
    focus(best, true);
    return best;
  }
  function move(root, dir) {
    var el = focused(root); if (!el) return;
    if ((dir === 'left' || dir === 'right') && nudge(el, dir === 'right' ? 1 : -1)) return;
    var a = rectOf(el), best = null, bs = Infinity;
    items(root).forEach(function (o) {
      if (o === el) return;
      var b = rectOf(o), far, side, off;
      if (dir === 'left' || dir === 'right') {
        far = dir === 'right' ? b.left - a.right : a.left - b.right;
        if (dir === 'right' ? b.left + b.width / 2 <= a.left + a.width / 2 + 1 : b.left + b.width / 2 >= a.left + a.width / 2 - 1) return;
        side = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)); off = Math.abs(b.top + b.height / 2 - a.top - a.height / 2);
        if (side > 0 && far < 0) return;
      } else {
        far = dir === 'down' ? b.top - a.bottom : a.top - b.bottom;
        if (dir === 'down' ? b.top + b.height / 2 <= a.top + a.height / 2 + 1 : b.top + b.height / 2 >= a.top + a.height / 2 - 1) return;
        side = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)); off = Math.abs(b.left + b.width / 2 - a.left - a.width / 2);
        if (side > 0 && far < 0) return;
      }
      var s = Math.max(0, far) + side * 2.5 + off * 0.15;
      if (s < bs) { bs = s; best = o; }
    });
    if (best) focus(best);
    else if (dir === 'up' || dir === 'down') scroll(root, dir === 'down' ? 60 : -60);
  }
  function nudge(el, by) {                                 // sliders and drop-down lists change with left and right
    if (el.type === 'range') { var v = el.value; if (by > 0) el.stepUp(); else el.stepDown(); if (el.value !== v) changed(el); return true; }
    if (el.tagName === 'SELECT') { var n = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + by)); if (n !== el.selectedIndex) { el.selectedIndex = n; changed(el); } return true; }
    return false;
  }
  function changed(el) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function typed(el) { return el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' && !/^(radio|checkbox|range|file|button|submit|color)$/.test(el.type); }
  function click(root, shift) {
    var el = focused(root); if (!el) return;
    if (typed(el) && !el.readOnly) { openOsk(el); return; }
    if (el.tagName === 'SELECT') { nudge(el, el.selectedIndex === el.options.length - 1 ? -el.options.length : 1); return; }
    remember(el);
    if (shift) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true })); else el.click();
  }
  function scroll(root, by) {
    var el = document.activeElement && root.contains(document.activeElement) ? document.activeElement : root;
    for (; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 2 && (el === document.documentElement || el === document.body || /auto|scroll/.test(getComputedStyle(el).overflowY))) { var y = el.scrollTop; el.scrollBy({ top: by, behavior: 'instant' }); if (el.scrollTop !== y) return; }
    var L = root.querySelectorAll('*');
    for (var i = 0; i < L.length; i++) if (L[i].scrollHeight > L[i].clientHeight + 2 && L[i].clientHeight > 0 && /auto|scroll/.test(getComputedStyle(L[i]).overflowY)) { L[i].scrollBy({ top: by, behavior: 'instant' }); return; }
    window.scrollBy({ top: by, behavior: 'instant' });
  }
  function tabs(root, by) {
    var T = [].filter.call(root.querySelectorAll('[role="tab"]'), function (t) { return t.getClientRects().length; }), i;
    if (!T.length) return false;
    for (i = 0; i < T.length; i++) if (T[i].getAttribute('aria-selected') === 'true') break;
    var t = T[(i + by + T.length) % T.length]; t.click(); focus(t);
    return true;
  }

  // ------------------------------------------------------------------ on-screen keyboard
  var ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL-', 'ZXCVBNM.\',', ':_!?&+=/()'];
  function openOsk(el) {
    oskFor = el; oskShift = !el.value;
    if (!osk) {
      osk = document.createElement('div'); osk.id = 'osk'; osk.setAttribute('role', 'dialog'); osk.setAttribute('aria-label', 'On-screen keyboard');
      document.body.appendChild(osk);
      osk.addEventListener('click', function (e) { var b = e.target.closest('[data-osk]'); if (b) oskKey(b.getAttribute('data-osk')); });
    }
    osk.hidden = false; drawOsk(); forget();
    focus(osk.querySelector('[data-osk="Q"]'), true);
  }
  function drawOsk() {
    var h = '<p id="osk-text"></p><div class="osk-keys">';
    ROWS.forEach(function (r) { r.split('').forEach(function (c) { h += '<button type="button" data-osk="' + c.replace('&', '&amp;') + '">' + (oskShift ? c : c.toLowerCase()).replace('&', '&amp;') + '</button>'; }); });
    h += '<button type="button" class="w2" data-osk="shift" aria-pressed="' + oskShift + '">Shift</button><button type="button" class="w4" data-osk="space">Space</button><button type="button" class="w2" data-osk="back">Delete</button><button type="button" class="w2" data-osk="done">Done</button></div>';
    osk.innerHTML = h; oskText();
  }
  function oskText() { document.getElementById('osk-text').textContent = oskFor.value + '_'; }
  function oskKey(k) {
    if (!oskFor) return;
    var max = oskFor.maxLength > 0 ? oskFor.maxLength : 600, v = oskFor.value;
    if (k === 'done') { closeOsk(); return; }
    if (k === 'shift') { oskShift = !oskShift; drawOsk(); return; }
    if (k === 'back') v = v.slice(0, -1); else if (k === 'space') v += ' '; else v += oskShift ? k : k.toLowerCase();
    if (v.length > max) return;
    oskFor.value = v; changed(oskFor); oskText();
    if (oskShift && /^[A-Z]$/.test(k) && !/code/.test(oskFor.id)) { oskShift = false; drawOsk(); }
  }
  function closeOsk() { var el = oskFor; osk.hidden = true; oskFor = null; forget(); if (el && el.getClientRects().length) { if (active) focus(el, true); else el.focus(); } }

  // ------------------------------------------------------------------ every frame
  function tick(dt) {
    if (noteT > 0 && (noteT -= dt) <= 0) note.className = '';
    var p = document.hasFocus() || opt('always', false) ? current() : null;
    if (!p) { if (active) { letGo(); was = []; } return; }
    if (p.index !== index || p.id !== padName) { index = p.index; padName = p.id; kind = kindOf(p.id); if (api && api.changed) api.changed(); }
    if (!active) { if (!busy(p)) return; setActive(true); }

    var now = [], fresh = [], i, L = stick(p.axes[0], p.axes[1]), R = stick(p.axes[2], p.axes[3]);
    for (i = 0; i < 17; i++) now[i] = down(p, i);
    var root = oskFor ? osk : api.root(), ctx = oskFor ? 'osk' : root ? 'menu:' + (root.id || 'page') : api.scene() ? 'scene' : 'game';
    if (ctx !== ctxWas) {                                  // a button that opened or closed something does nothing else until it is let go
      for (i = 0; i < 17; i++) swallow[i] = now[i];
      if (ctx.slice(0, 5) !== 'menu:' || ctxWas !== 'osk') forget();
      ctxWas = ctx; nav.dir = ''; letGo(); viewUsed = true;
      if (root && ctx !== 'osk') lastRect = null;
    }
    for (i = 0; i < 17; i++) { if (swallow[i]) { if (!now[i]) swallow[i] = false; now[i] = false; } fresh[i] = now[i] && !was[i]; }
    was = now;

    if (root) menuTick(root, dt, now, fresh, L, R);
    else {
      drawBar('');
      if (ctx === 'scene') { if (fresh[BTN.A] || fresh[BTN.MENU]) api.skip(); } else gameTick(dt, now, fresh, L, R);
    }
  }

  function menuTick(root, dt, now, fresh, L, R) {
    var dir = now[BTN.UP] ? 'up' : now[BTN.DOWN] ? 'down' : now[BTN.LEFT] ? 'left' : now[BTN.RIGHT] ? 'right' : L.m > 0.5 ? (Math.abs(L.x) > Math.abs(L.y) ? (L.x > 0 ? 'right' : 'left') : L.y > 0 ? 'down' : 'up') : '';
    var isOsk = root === osk, side = !isOsk && api.side && api.side();
    focused(root);
    if (dir !== nav.dir) { nav.dir = dir; nav.t = 0.35; if (dir) move(root, dir); }
    else if (dir && (nav.t -= dt) <= 0) { nav.t = 0.09; move(root, dir); }
    if (R.m > 0) scroll(root, R.y * 900 * dt);
    if (fresh[BTN.A]) click(root, false);
    else if (isOsk) {
      if (fresh[BTN.B] || fresh[BTN.MENU]) closeOsk();
      else if (fresh[BTN.X]) oskKey('back');
      else if (fresh[BTN.Y]) oskKey('space');
      else if (fresh[BTN.LB] || fresh[BTN.RB]) oskKey('shift');
    } else {
      if (fresh[BTN.X] && side) click(root, true);
      if (fresh[BTN.B] || fresh[BTN.Y] && side) api.back();
      else if (fresh[BTN.MENU]) api.menu();
      else if (fresh[BTN.LB] || fresh[BTN.RB]) { var by = fresh[BTN.RB] ? 1 : -1; if (!tabs(root, by) && side) api.slot(by); }
    }
    if (!showNames()) { drawBar(''); return; }
    var hasTabs = !isOsk && root.querySelector('[role="tab"]'), b = isOsk ? glyph(0) + ' Type ' + glyph(2) + ' Delete ' + glyph(3) + ' Space ' + glyph(4) + ' Shift ' + glyph(1) + ' Done'
      : glyph(0) + ' Select ' + glyph(1) + ' Back ' + (side ? glyph(2) + ' One / clear ' + glyph(4) + glyph(5) + ' Hotbar slot ' : hasTabs ? glyph(4) + glyph(5) + ' Tabs ' : '') + glyph('rs') + ' Scroll';
    drawBar(b);
  }

  function gameTick(dt, now, fresh, L, R) {
    var up = now[BTN.UP] || L.y < -0.6 && L.m > 0.6, dn = now[BTN.DOWN] || L.y > 0.6, view = now[BTN.VIEW];
    held.left = now[BTN.LEFT] || L.x < -0.35; held.right = now[BTN.RIGHT] || L.x > 0.35; held.down = dn;
    // The stick steers up in flight and in water; on the ground only A jumps, so aiming up never makes you hop.
    held.jump = now[BTN.A] && !view || up && api.floaty();
    if (fresh[BTN.VIEW]) viewUsed = false;
    if (view) {                                            // hold View for the less common actions
      var combo = fresh[BTN.A] ? 'heal' : fresh[BTN.B] ? 'hook' : fresh[BTN.X] ? 'jutsu' : fresh[BTN.Y] ? 'tele' : fresh[BTN.LB] ? 'out' : fresh[BTN.RB] ? 'in' : '';
      if (combo) { viewUsed = true; api.act(combo); }
    } else {
      if (wasView && !viewUsed) api.act('map');            // a tap on its own
      if (fresh[BTN.A]) api.act('jump');
      if (fresh[BTN.B]) api.act(api.canDash() ? 'dash' : 'hook');
      if (fresh[BTN.X]) api.act('use');
      if (fresh[BTN.Y]) api.act('craft');
      if (fresh[BTN.LB]) api.slot(-1);
      if (fresh[BTN.RB]) api.slot(1);
      if (fresh[BTN.L3]) api.act('form');
      if (fresh[BTN.R3]) api.act('ult');
    }
    held.dash = now[BTN.B] && !view && api.canDash();
    wasView = view;
    if (fresh[BTN.MENU]) { api.menu(); return; }
    var block = now[BTN.LT] && api.blocking();
    held.guard = block;
    doAim(dt, L, R, up, dn);
    api.fire(now[BTN.RT], fresh[BTN.RT]);
    api.alt(now[BTN.LT] && !block, fresh[BTN.LT] && !block);
  }
  var wasView = false;

  // Aim: the right stick points, with how far you push it setting the distance. Let go and it looks where you walk.
  function doAim(dt, L, R, up, dn) {
    var far = api.ranged(), reach = api.reach;
    if (R.m > 0.05) { aim.hold = 0.6; aim.dx = R.x / R.m; aim.dy = R.y / R.m; aim.m = R.m; }
    else aim.hold -= dt;
    var o;
    aim.snap = false;
    if (aim.hold > 0) {
      var d = far ? reach * (0.6 + aim.m * 1.1) : reach * 0.97 * aim.m;
      o = { x: aim.dx * d, y: aim.dy * d };
      if (far) o = assist(aim.dx, aim.dy, 0.26) || o;
    } else if (far) {
      var dx = held.left ? -1 : held.right ? 1 : 0, dy = up ? -1 : dn ? 1 : 0, f = dx || dy ? Math.atan2(dy, dx) : api.face() < 0 ? Math.PI : 0;
      o = assist(Math.cos(f), Math.sin(f), 1.05) || { x: Math.cos(f) * reach, y: Math.sin(f) * reach };
    } else o = api.near(held.left ? -1 : held.right ? 1 : 0, up ? -1 : dn ? 1 : 0);
    aim.x = o.x; aim.y = o.y;
  }
  function assist(dx, dy, cone) {                          // snaps to the enemy closest to the line you aim along
    if (!opt('assist', true)) return null;
    var best = null, bs = Infinity, a0 = Math.atan2(dy, dx);
    api.targets().forEach(function (t) {
      var d = Math.hypot(t.x, t.y), a = Math.abs(Math.atan2(t.y, t.x) - a0);
      if (a > Math.PI) a = Math.PI * 2 - a;
      if (a > cone + 14 / Math.max(20, d)) return;         // close enemies fill more of the view
      var s = a * 260 + d;
      if (s < bs) { bs = s; best = t; }
    });
    if (best) aim.snap = true;
    return best;
  }

  window.Pad = {
    attach: function (a) { api = a; },
    tick: tick, held: held, aim: aim, text: text, glyph: glyph, MAP: MAP,
    on: function () { return active; },
    info: function () { return { active: active, index: index, name: padName && shortName(padName), style: style(), kind: kind, ctx: ctxWas }; },
    stick: stick,
    page: function () {                                    // pages without a game
      function none() {}
      api = { option: function (k) { return { prompts: 'auto', deadzone: 18, assist: true }[k]; }, root: function () { return document.body; }, scene: none, canDash: none, side: none, changed: none, slot: none,
              back: function () { if (history.length > 1 && !window.opener) history.back(); else { window.close(); setTimeout(function () { location.href = '../index.html'; }, 150); } } };
      api.menu = api.back;
      var last = 0;
      requestAnimationFrame(function f(t) { tick(Math.min(0.1, (t - last) / 1000 || 0)); last = t; requestAnimationFrame(f); });
    }
  };
})();
