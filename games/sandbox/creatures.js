/*
 * The big characters of Experimental: Thragg, Sukuna, Ragnar, Mahoraga and The 10 Tails.
 * Everything is drawn by code, pixel by pixel, when it is first needed. No image files.
 *
 *   var art = SandboxCreatures();
 *   art.thragg[0..3], art.sukuna[0..7], art.ragnar[0..13], art.mahoraga.idle ..., art.beast[0..5]   (canvases)
 *
 * The little drawing kit: every shape becomes a mask, and ink() paints a mask with a dark outline, a lit upper
 * left edge and a shaded lower right edge, so all characters share one cel-shaded look.
 */
window.SandboxCreatures = function () {
  'use strict';

  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }

  function draw(w, h, fn, top, left) {
    top = top || 0; left = left || 0;                      // headroom: everything is drawn this much lower, and this far to the right
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var q = c.getContext('2d'), img = q.createImageData(w, h), D = img.data;
    function set(x, y, p) { var i = (y * w + x) * 4; D[i] = p[0]; D[i + 1] = p[1]; D[i + 2] = p[2]; D[i + 3] = 255; }
    function mask() { return { m: new Uint8Array(w * h), x0: w, y0: h, x1: -1, y1: -1 }; }
    function mark(M, x, y) {
      y += top; x += left;
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      M.m[y * w + x] = 1;
      if (x < M.x0) M.x0 = x; if (x > M.x1) M.x1 = x; if (y < M.y0) M.y0 = y; if (y > M.y1) M.y1 = y;
    }
    function smooth(P, closed) {                             // Catmull-Rom through the points (any number of values each)
      var out = [], n = P.length, last = closed ? n : n - 1;
      for (var i = 0; i < last; i++) {
        var a = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[i], d = P[(i + 1) % n], e = P[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
        var steps = Math.max(2, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / 2));
        for (var s = 0; s < steps; s++) {
          var t = s / steps, o = [];
          for (var k = 0; k < b.length; k++) o.push(0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t * t * t));
          out.push(o);
        }
      }
      if (!closed) out.push(P[n - 1]);
      return out;
    }
    // Paints a mask. C is [colour, light, shade, outline]; o: { sh, hl: shading widths, on: only inside that mask, flat }
    function ink(M, C, o) {
      o = o || {};
      var sh = o.sh === undefined ? 2 : o.sh, hl = o.hl === undefined ? 1 : o.hl, on = o.on, P = C.map(rgb);
      function has(x, y) { return x >= 0 && y >= 0 && x < w && y < h && M.m[y * w + x]; }
      for (var y = M.y0; y <= M.y1; y++) for (var x = M.x0; x <= M.x1; x++) {
        if (!M.m[y * w + x] || (on && !on.m[y * w + x])) continue;
        var p = P[0];
        if (P[3] && (!has(x - 1, y) || !has(x + 1, y) || !has(x, y - 1) || !has(x, y + 1))) p = P[3];
        else if (P[2] && sh && !has(x + sh + 1, y + sh)) p = P[2];
        else if (P[1] && hl && !has(x - hl - 1, y - hl - 1)) p = P[1];
        set(x, y, p);
      }
      return M;
    }
    var K = {
      poly: function (pts, C, o) {
        o = o || {};
        var P = o.hard ? pts : smooth(pts, true), M = mask(), n = P.length;
        for (var y = -top; y < h - top; y++) {
          var X = [], yy = y + 0.5;
          for (var i = 0; i < n; i++) { var a = P[i], b = P[(i + 1) % n]; if ((a[1] <= yy) !== (b[1] <= yy)) X.push(a[0] + (yy - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
          X.sort(function (p, q) { return p - q; });
          for (i = 0; i + 1 < X.length; i += 2) for (var x = Math.ceil(X[i] - 0.5); x < X[i + 1] - 0.5; x++) mark(M, x, y);
        }
        return ink(M, C, o);
      },
      limb: function (pts, C, o) {                           // [[x, y, radius], ...]
        var M = mask();
        smooth(pts, false).forEach(function (p) {
          var r = Math.max(0.5, p[2]);
          for (var y = Math.floor(p[1] - r); y <= p[1] + r; y++) for (var x = Math.floor(p[0] - r); x <= p[0] + r; x++) { var dx = x + 0.5 - p[0], dy = y + 0.5 - p[1]; if (dx * dx + dy * dy <= r * r) mark(M, x, y); }
        });
        return ink(M, C, o);
      },
      ell: function (cx, cy, rx, ry, C, o) {
        var M = mask();
        for (var y = Math.floor(cy - ry); y <= cy + ry; y++) for (var x = Math.floor(cx - rx); x <= cx + rx; x++) { var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) mark(M, x, y); }
        return ink(M, C, o);
      },
      line: function (pts, col, on) {                        // a one pixel line
        var p = rgb(col), L = smooth(pts, false);
        for (var i = 0; i + 1 < L.length; i++) {
          var a = L[i], b = L[i + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
          for (var s = 0; s <= n; s++) { var x = left + Math.floor(a[0] + (b[0] - a[0]) * s / n), y = top + Math.floor(a[1] + (b[1] - a[1]) * s / n); if (x >= 0 && y >= 0 && x < w && y < h && (!on || on.m[y * w + x])) set(x, y, p); }
        }
      },
      box: function (col, x, y, bw, bh, on) { var p = rgb(col); y += top; x += left; for (var j = y; j < y + bh; j++) for (var i = x; i < x + bw; i++) if (i >= 0 && j >= 0 && i < w && j < h && (!on || on.m[j * w + i])) set(i, j, p); }
    };
    fn(K);
    q.putImageData(img, 0, 0);
    return c;
  }
  function add(a, d, r) { return [a[0] + Math.cos(d) * r, a[1] + Math.sin(d) * r]; }

  // ------------------------------------------------------------------------------------------------ Thragg
  // 72 x 70, facing right. 0 and 1: hovering, 2: the dash (the game turns it on its side), 3: the dive.
  function thragg(f) {
    return draw(72, 70, function (K) {
      var RED = ['#cf3a26', '#ea5a3c', '#9c2418', '#3a0f10'], DRED = ['#b02c1e', '#cf4630', '#7c1c16', '#34100f'], GREY = ['#a4a8ac', '#c6cacc', '#787c84', '#26282e'], SKIN = ['#eebb94', '#f8d2b0', '#c68c68', '#4a2a20'], FUR = ['#d4d4d2', '#f2f2ee', '#a2a4a6', '#55575c'];
      var fly = f >= 2, s = f === 1 ? 2 : 0;
      // cape, behind everything
      K.poly(fly ? [[28, 18], [20, 30], [17, 46], [21, 64], [28, 58], [34, 66], [40, 58], [46, 64], [48, 44], [46, 20]]
        : [[28, 17], [17, 24], [8, 35 + s], [1, 49 - s], [9, 48], [8, 56 - s], [17, 52], [21, 60], [32, 54], [44, 34], [44, 18]], DRED, { sh: 4 });
      K.line(fly ? [[30, 26], [26, 40], [28, 56]] : [[26, 26], [17, 38], [11, 46 - s]], '#7c1c16'); K.line(fly ? [[42, 28], [43, 42], [40, 56]] : [[28, 32], [21, 44], [18, 51]], '#7c1c16');
      // the arm on the far side
      if (f === 3) K.limb([[26, 22, 5], [19, 27, 4.4], [15, 19, 3.2]], RED); else K.limb([[26, 22, 5], [20, 30, 4.4], [22, 38, 3.3]], RED);
      K.ell(f === 3 ? 15 : 23, f === 3 ? 17 : 40, 3.4, 2.6, GREY); K.ell(f === 3 ? 15 : 24, f === 3 ? 13.5 : 43.5, 3.6, 3.4, SKIN);
      // boots, then the long skirt over them
      K.limb([[31, 56, 3], [31, 63, 3]], GREY); K.limb([[40, 56, 3], [40, 64, 3]], GREY); K.ell(32.5, 64, 5, 2.6, GREY); K.ell(42, 65, 5, 2.6, GREY);
      var sk = K.poly(fly ? [[29, 36], [44, 36], [46, 46], [44, 60], [38, 57], [33, 61], [28, 56], [27, 46]]
        : [[29, 36], [44, 36], [47, 46], [50 + s, 58], [44, 61], [38, 59], [31, 62], [24 - s, 59], [26, 46]], GREY, { sh: 3 });
      [[[33, 39], [31, 49], [28, 59]], [[37, 39], [37, 49], [36, 58]], [[41, 39], [43, 48], [45, 58]]].forEach(function (l) { K.line(l, '#787c84', sk); });
      K.poly([[35, 39], [39, 39], [42, 58], [37, 57]], ['#6e6870'], { on: sk, hard: true });              // the dark fold down the middle
      // torso
      var t = K.poly([[25, 18], [36, 15], [47, 18], [48, 25], [45, 31], [44, 38], [29, 38], [27, 31], [24, 25]], RED, { sh: 3 });
      K.poly([[22, 12], [50, 12], [49, 21], [44, 26], [42, 30], [34, 30], [31, 26], [24, 21]], ['#a4a8ac'], { on: t, hard: true });      // grey chest plate
      K.line([[25, 22], [31, 26], [34, 30], [42, 30], [45, 26], [48, 22]], '#3a0f10', t);
      K.ell(38, 25.5, 3.6, 3.6, ['#cf3a26', '#cf3a26', '#cf3a26', '#3a0f10']); K.box('#f0d0c8', 37, 23, 1, 4); K.box('#f0d0c8', 39, 24, 1, 4);      // the round emblem
      K.line([[38, 31], [38, 35]], '#9c2418'); K.line([[33, 34], [41, 34]], '#9c2418');
      K.poly([[28, 35], [45, 35], [45, 39], [28, 39]], GREY, { hard: true, sh: 1 }); K.box('#26282e', 35, 36, 1, 2); K.box('#26282e', 39, 36, 1, 2);
      // the near arm
      if (f === 2) { K.limb([[46, 21, 5.2], [52, 14, 4.6], [53, 7, 3.6]], RED); K.ell(53, 6.5, 3.6, 2.6, GREY); K.ell(53, 3.8, 4, 3.6, SKIN); }
      else if (f === 3) { K.limb([[46, 21, 5.2], [54, 26, 4.6], [52, 18, 3.6]], RED); K.ell(52, 16, 3.6, 2.6, GREY); K.ell(52, 12.5, 4, 3.8, SKIN); }
      else { K.limb([[47, 22, 5.2], [53, 30, 4.8], [50, 37, 3.6]], RED); K.ell(50, 38.5, 3.8, 2.6, GREY); K.ell(50, 42.5, 4.2, 4, SKIN); K.box('#4a2a20', 49, 43, 4, 1); }
      // fur collar: a thick ring of tufts on both shoulders
      var edge = [[15, 24], [15, 19], [18, 14], [23, 11], [29, 11], [33, 14], [35, 18], [39, 18], [41, 14], [45, 11], [51, 11], [56, 14], [59, 19], [59, 24], [56, 29], [51, 31], [46, 28], [44, 23], [40, 20], [34, 20], [30, 23], [28, 28], [23, 31], [18, 29]], tuft = [];
      edge.forEach(function (e, n) { var q = edge[(n + 1) % edge.length], mx = (e[0] + q[0]) / 2, my = (e[1] + q[1]) / 2, L = Math.hypot(q[0] - e[0], q[1] - e[1]) || 1; tuft.push(e, [mx + (q[1] - e[1]) / L * 2.2, my - (q[0] - e[0]) / L * 2.2]); });
      var m = K.poly(tuft, FUR, { hard: true, sh: 3, hl: 2 });
      for (var i = 0; i < 34; i++) { var bx = 16 + (i * 13) % 43, by = 12 + (i * 7) % 18; K.line([[bx, by], [bx + (bx < 37 ? -1 : 1), by + 3]], i % 3 ? '#a2a4a6' : '#ffffff', m); }
      // head: heavy jaw, slicked black hair, moustache
      K.limb([[36, 16, 4], [37, 12, 4]], SKIN);
      K.poly([[32, 4], [42, 4], [43, 9], [42, 14], [39, 17], [35, 17], [32, 13]], SKIN, { sh: 1 });
      K.poly([[31, 9], [31, 4], [34, 1], [40, 0], [44, 3], [43, 6], [37, 5], [34, 7], [34, 11], [32, 12]], ['#17151c', '#3c3a48', '#17151c', '#0b0a0e'], { hl: 1 });
      K.box('#17151c', 36, 7, 3, 1); K.box('#17151c', 40, 8, 3, 1); K.box('#17151c', 39, 8, 1, 1);      // angry brows
      K.box('#ffffff', 37, 8, 2, 1); K.box('#17151c', 38, 8, 1, 1); K.box('#ffffff', 41, 9, 2, 1); K.box('#17151c', 42, 9, 1, 1);
      K.box('#c68c68', 40, 10, 1, 2); K.box('#17151c', 37, 12, 6, 2); K.box('#17151c', 36, 13, 1, 2); K.box('#17151c', 43, 13, 1, 1); K.box('#7a3a30', 38, 15, 4, 1); K.box('#c68c68', 34, 9, 1, 2);
    }, 2);
  }

  // ------------------------------------------------------------------------------------------------ Heian-era Sukuna
  // 120 x 114, facing right, feet at y 112, middle at x 60: a tall, lean giant with four arms, short swept-back hair, a
  // carved plate over one side of the face, black markings and a navy cloth slung low around the hips.
  // 0 and 1: standing with the trident and the vajra, 2: slashing, 3: drawing the fire arrow, 4: hands joined in prayer,
  // 5: arms drawn back before a cut, 6: the vajra raised to call lightning, 7: all four arms thrown wide.
  function sukuna(f) {
    return draw(120, 114, function (K) {
      var SKIN = ['#e2b8a0', '#f7dcc8', '#b4806e', '#3c1e20'], BACK = ['#c4968a', '#dab4a4', '#936258', '#3c1e20'], NAVY = ['#2b3a66', '#43558a', '#1b2444', '#0a0e1e'], HAIR = ['#b8506a', '#e58a9a', '#7c2c44', '#34101e'];
      var STEEL = ['#b9c0d2', '#ffffff', '#7a8298', '#1c2030'], GOLD = ['#c99a4a', '#f2cf86', '#8c6428', '#2c1c0c'], ROPE = ['#ece8ee', '#ffffff', '#b4aec0', '#3a3646'], INK = '#1a0e14', s = f === 1 ? 1 : 0, idle = f < 2;
      function band(a, b, t, r) {                          // a black ring around a limb
        var x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, n = Math.atan2(b[1] - a[1], b[0] - a[0]);
        [0, 1].forEach(function (o) { var m = [x + Math.cos(n) * o, y + Math.sin(n) * o]; K.line([add(m, n + 1.57, r), add(m, n - 1.57, r)], INK); });
      }
      // shoulder, elbow, wrist; hand: 0 fist, 1 open with the fingers spread, 2 flat (praying)
      function arm(sx, sy, ex, ey, wx, wy, C, hand) {
        var u = Math.atan2(ey - sy, ex - sx), v = Math.atan2(wy - ey, wx - ex), m1 = [(sx + ex) / 2, (sy + ey) / 2], m2 = [ex + (wx - ex) * 0.35, ey + (wy - ey) * 0.35];
        K.limb([[sx, sy, 6.4], [m1[0], m1[1], 5.6], [ex, ey, 4], [m2[0], m2[1], 4.5], [wx, wy, 2.7]], C, { sh: 2 });
        K.line([add([sx, sy], u + 0.9, 5), add(m1, u + 1.2, 2.6)], C[2]);
        band([sx, sy], [ex, ey], 0.62, 4.6); band([ex, ey], [wx, wy], 0.86, 3);
        var h = add([wx, wy], v, 3.4);
        if (hand === 1) { [-0.75, -0.25, 0.22, 0.7].forEach(function (d, i) { var t = add(h, v + d, i === 0 ? 4.6 : 6.2); K.limb([[h[0], h[1], 2], [t[0], t[1], 1.1]], C, { sh: 1 }); }); K.ell(h[0], h[1], 3.2, 3, C); }
        else if (hand === 2) K.limb([[wx, wy, 2.8], [h[0], h[1] - 3, 2.6], [h[0] + 0.6, h[1] - 9, 1.5]], C, { sh: 1 });
        else { K.ell(h[0], h[1], 3.7, 3.6, C); K.line([add(h, v + 0.6, 2), add(h, v - 0.6, 2)], C[2]); }
        return h;
      }
      function trident(x, y0, y1) {
        K.limb([[x, y0 + 14, 1.5], [x, y1, 1.5]], ['#2c2a38', '#5a586c', '#16141e', '#08060c'], { sh: 1 });
        K.poly([[x - 1, y0 + 15], [x - 7, y0 + 13], [x - 10, y0 + 6], [x - 7, y0], [x - 6, y0 + 7], [x - 3, y0 + 11], [x + 3, y0 + 11], [x + 6, y0 + 7], [x + 7, y0], [x + 10, y0 + 6], [x + 7, y0 + 13], [x + 1, y0 + 15]], GOLD, { hard: true, sh: 1 });
        K.poly([[x - 2.5, y0 + 12], [x - 3.5, y0 + 1], [x, y0 - 8], [x + 3.5, y0 + 1], [x + 2.5, y0 + 12]], STEEL, { hard: true, sh: 1 });
        K.poly([[x - 2, y0 + 18], [x + 3, y0 + 18], [x + 12, y0 + 16], [x + 9, y0 + 20], [x + 13, y0 + 25], [x + 3, y0 + 22], [x - 2, y0 + 23]], ROPE, { hard: true, sh: 1 });
      }
      function vajra(x, y, a) {                            // a ring at each side of the fist, then the blade
        [-5, 5].forEach(function (d) { var c = add([x, y], a, d); K.ell(c[0], c[1], 3.6, 3.6, STEEL, { sh: 1 }); K.ell(c[0], c[1], 1.5, 1.5, ['#1c2030']); });
        var b = add([x, y], a, 8), m = add([x, y], a, 17), t = add([x, y], a, 23), nx = -Math.sin(a), ny = Math.cos(a);
        K.poly([[b[0] + nx * 2, b[1] + ny * 2], [b[0] - nx * 2, b[1] - ny * 2], [m[0] - nx * 3.2, m[1] - ny * 3.2], t, [m[0] + nx * 2, m[1] + ny * 2]], STEEL, { hard: true, sh: 1 });
      }
      // ---- the far pair of arms
      if (idle) { vajra(21, 59 + s, -1.75); arm(41, 41, 30, 52, 21, 56 + s, BACK); arm(44, 49, 31, 61, 33, 74 - s, BACK, 1); }
      else if (f === 2) { arm(42, 41, 60, 34, 78, 25, BACK, 1); arm(45, 49, 60, 58, 76, 62, BACK, 1); }
      else if (f === 3) { arm(42, 41, 28, 38, 42, 34, BACK); arm(44, 49, 31, 61, 33, 74, BACK, 1); }
      else if (f === 4) { arm(44, 50, 32, 60, 44, 68, BACK); }
      else if (f === 5) { arm(42, 41, 28, 33, 19, 21, BACK, 1); arm(44, 49, 29, 52, 17, 45, BACK, 1); }
      else if (f === 6) { arm(42, 41, 27, 47, 20, 58, BACK, 1); arm(44, 49, 31, 61, 33, 74, BACK, 1); }
      else { arm(42, 41, 27, 36, 14, 27, BACK, 1); arm(44, 49, 28, 55, 13, 58, BACK, 1); }
      // ---- feet, then the long cloth
      K.ell(50, 100.5, 5.5, 2.4, SKIN, { sh: 1 }); K.ell(71, 100.5, 5.5, 2.4, SKIN, { sh: 1 });
      var w = f === 2 ? 4 : f === 5 ? -3 : 0, sk = K.poly([[49, 64], [72, 63], [76, 72], [79 + s, 86], [82 + s + w, 97], [76, 101], [68, 97], [61, 101], [54, 97], [46, 101], [39 - s - w, 97], [43 - s, 84], [46, 72]], NAVY, { sh: 4, hl: 2 });
      [[[52, 70], [47, 84], [43 - s, 97]], [[58, 74], [56, 86], [54, 97]], [[66, 74], [67, 86], [68, 97]], [[73, 72], [76, 84], [78 + s, 97]], [[62, 72], [61, 88], [61, 99]]].forEach(function (l, i) { K.line(l, i % 2 ? '#43558a' : '#1b2444', sk); });
      // ---- torso: wide shoulders, hard chest, slim waist
      var t = K.poly([[40, 36], [52, 33], [60, 32], [69, 33], [81, 36], [83, 43], [78, 50], [72, 58], [72, 68], [50, 68], [50, 58], [43, 50], [38, 43]], SKIN, { sh: 5, hl: 2 });
      K.line([[61, 37], [61, 64]], '#b4806e', t); K.line([[44, 49], [52, 53], [60, 50]], '#b4806e', t); K.line([[62, 50], [70, 53], [78, 49]], '#b4806e', t);
      [[[49, 57], [54, 55]], [[67, 55], [73, 57]], [[50, 63], [53, 61]], [[69, 61], [72, 63]], [[47, 53], [50, 58]], [[76, 53], [72, 58]]].forEach(function (l) { K.line(l, '#b4806e', t); });
      [0, 1].forEach(function (o) {                        // the zigzag lines from the shoulders, and the dots
        K.line([[49 + o, 34], [47 + o, 40], [51 + o, 44], [54 + o, 41], [57 + o, 45]], INK, t); K.line([[73 - o, 34], [75 - o, 40], [71 - o, 44], [68 - o, 41], [65 - o, 45]], INK, t);
      });
      K.poly([[51, 58], [61, 56], [71, 58], [68, 64], [61, 65.5], [54, 64]], ['#5c101c', '#5c101c', '#34080f', INK], { sh: 1 });                     // the mouth in the belly
      for (var i = 0; i < 7; i++) { K.box('#fff4e0', 53 + i * 2 + (i > 3 ? 1 : 0), 58, 1, 2); K.box('#fff4e0', 54 + i * 2, 62, 1, 2); } K.box('#c8445c', 59, 60, 5, 2);
      var sl = K.poly([[47, 65], [56, 69], [67, 67], [74, 62], [76, 67], [71, 75], [60, 78], [49, 75], [45, 70]], NAVY, { sh: 2, hl: 2 }); K.line([[47, 70], [58, 74], [70, 71]], '#1b2444', sl);      // the roll of cloth round the hips
      K.poly([[60, 74], [66, 73], [70, 88], [65, 85], [61, 90]], ['#16141e', '#34324a', '#0c0a12', '#06040a'], { hard: true, sh: 1 });
      // ---- neck and head
      K.limb([[61, 35, 5], [62, 28, 4.6]], SKIN, { sh: 2 }); K.line([[57, 34], [60, 37], [64, 37], [67, 34]], '#b4806e');
      K.poly([[55, 14], [67, 13], [69, 19], [68.5, 25], [65, 30.5], [61, 30.5], [56, 25]], SKIN, { sh: 1 });
      K.poly([[56, 23], [52, 23], [49, 19], [51, 17], [46, 14], [51, 13], [47, 9], [53, 9], [52, 5], [57, 7], [58, 4], [62, 7], [65, 4], [67, 8], [71, 7], [70, 11], [72, 13], [68, 14], [64, 12], [60, 14], [57, 17]], HAIR, { hard: true, sh: 2, hl: 2 });      // short, swept back
      K.line([[55, 18], [51, 14]], '#7c2c44'); K.line([[59, 12], [56, 8]], '#7c2c44'); K.line([[64, 11], [63, 6]], '#f2b0b8');
      K.box(INK, 56, 24, 2, 2);                                                                                                                // ear plug
      K.poly([[57, 14], [62, 13], [62, 20], [61, 28], [57, 24]], ['#a87462', '#c89a84', '#7a4a3e', '#3c1e20'], { hard: true, sh: 1 });                // the carved plate, with two eyes of its own
      K.box('#ffd8d8', 58, 18, 2, 1); K.box('#d8203c', 59, 18, 1, 1); K.box('#ffd8d8', 58, 22, 2, 1); K.box('#d8203c', 59, 22, 1, 1);
      K.box(INK, 63, 17, 5, 1); K.box('#ffffff', 64, 18, 4, 1); K.box('#d8203c', 66, 18, 1, 1); K.box(INK, 63, 20, 2, 1); K.box('#ffffff', 65, 20, 3, 1); K.box('#d8203c', 66, 20, 1, 1); K.box(INK, 68, 21, 1, 3);
      K.box('#b4806e', 65, 22, 1, 2); K.box(INK, 63, 26, 5, 1); if (f !== 4) K.box('#ffffff', 64, 25, 4, 1); K.box(INK, 62, 22, 1, 3); K.box(INK, 64, 29, 1, 1);
      // ---- the near pair of arms
      if (idle) { arm(77, 50, 88, 61, 84, 73 + s, SKIN, 1); trident(96, 10 + s, 101); arm(80, 41, 93, 49, 95, 35 + s, SKIN); }
      else if (f === 2) { arm(77, 50, 90, 58, 105, 53, SKIN, 1); arm(80, 41, 93, 40, 107, 35, SKIN, 1); }
      else if (f === 3) { arm(77, 50, 88, 61, 84, 73, SKIN, 1); arm(80, 41, 92, 37, 106, 35, SKIN, 2); }
      else if (f === 4) { arm(77, 50, 88, 60, 73, 68, SKIN); vajra(59, 71, 0); K.ell(52, 70, 3.6, 3.4, BACK); K.ell(68, 70, 3.6, 3.4, SKIN); arm(42, 41, 37, 55, 54, 49, BACK); arm(80, 41, 86, 55, 69, 49, SKIN); K.poly([[57, 50], [56, 43], [58, 33], [61, 32], [62, 50]], BACK, { sh: 1 }); K.poly([[67, 50], [68, 43], [66, 33], [63, 32], [61, 50]], SKIN, { sh: 1 }); K.line([[62, 33], [62, 50]], INK); }
      else if (f === 5) { arm(77, 50, 88, 60, 76, 64, SKIN, 1); arm(80, 41, 90, 32, 83, 20, SKIN, 1); }
      else if (f === 6) { arm(77, 50, 89, 60, 95, 70, SKIN, 1); vajra(89, 15, -1.35); arm(80, 41, 92, 32, 89, 19, SKIN); }
      else { arm(77, 50, 92, 55, 107, 58, SKIN, 1); arm(80, 41, 93, 36, 106, 27, SKIN, 1); }
      [[42, 40], [80, 40]].forEach(function (p, n) { if (n || idle || f > 3) K.ell(p[0] + (n ? 1 : -1), p[1], 2, 2, [INK]); });      // round black spots on the shoulders
    }, 10);
  }

  // ------------------------------------------------------------------------------------------------ Ragnar
  // 122 x 62, facing right, soles at y 60, middle at x 66: hooked beak full of fangs, orange hide with violet scales, steel
  // harness, long claws. 0 to 3: running, 4: standing, 5: bite, 6: head drawn back to bite, 7: claw raised, 8: claw
  // brought down, 9: crouched to leap, 10: in the air, 11: the tail swung round, 12: jaws shut, 13: breathing out.
  function ragnar(f) {
    return draw(122, 62, function (K) {
      var O = ['#e8822c', '#ffa850', '#b4541c', '#3a1810'], FAR = ['#b8601f', '#cc7430', '#8c4018', '#3a1810'], CLAW = ['#8e94a2', '#d4d8e0', '#5c6270', '#23242c'], STEEL = ['#9aa4b2', '#cdd6e0', '#667080', '#23262e'];
      var run = f < 4, ph = run ? f / 4 * Math.PI * 2 : 0, dy = run ? [0, -2, 0, 1][f] : f === 9 ? 6 : f === 13 ? 1 : 0, open = f === 12 ? -2 : f === 5 || f === 6 ? 10 : f === 10 || f === 7 ? 6 : run ? f % 2 === 0 ? 4 : 3 : 2;
      var hd = { 5: [8, 3], 6: [-5, -6], 7: [-2, -4], 8: [4, 4], 9: [1, 3], 10: [4, -3], 11: [-2, 2], 12: [7, 4] }[f] || [0, 0], rise = f === 10 ? 6 : f === 7 || f === 6 ? 4 : 0;
      function y2(x) { return dy - rise * (x - 12) / 34; }  // the front of the body lifts
      function B(l) { return l.map(function (p) { var q = [p[0], p[1] + y2(p[0])]; return p.length > 2 ? [q[0], q[1], p[2]] : q; }); }
      function claws(fx, fy, a) { [0, 3, 6].forEach(function (o) { var c = Math.cos(a), s = Math.sin(a); K.poly([[-1 + o, -2], [2 + o, -2], [5.5 + o, 3.4], [0.5 + o, 1]].map(function (p) { return [fx + p[0] * c - p[1] * s, fy + p[0] * s + p[1] * c]; }), CLAW, { hard: true, sh: 0 }); }); }
      function leg(hx, hy, a, C, front, at) {
        hy += y2(hx);
        if (at) { K.limb(front ? [[hx, hy, 5.6], [(hx + at[0]) / 2 + at[3], (hy + at[1]) / 2 + at[4], 4], [at[0], at[1], 2.8]] : [[hx, hy, 7], [(hx + at[0]) / 2 + at[3], (hy + at[1]) / 2 + at[4], 4.4], [at[0], at[1], 2.8]], C); claws(at[0], at[1], at[2]); return; }
        var st = run ? Math.sin(a) * 9 : front ? 3 : -1, lift = run ? Math.max(0, Math.cos(a)) * 5 : 0, fx = hx + st, fy = 40 - lift;
        K.limb(front ? [[hx, hy, 5], [hx + st * 0.2 - 3, hy + 8 - lift * 0.4, 3.4], [fx, fy - 2, 2.6]] : [[hx, hy, 7], [hx + st * 0.3 + 5, hy + 8 - lift * 0.5, 4], [fx - 2, fy - 4, 2.8], [fx, fy - 1, 2.6]], C);
        claws(fx, fy, 0);
      }
      // tail: curled, streaming, or swung low along the ground
      if (f === 11) { K.limb([[13, 25, 5.5], [2, 27, 5], [-12, 31, 4.2], [-24, 30, 3.2], [-31, 24, 2]], O); [[-4, 24], [-12, 26], [-20, 26]].forEach(function (p) { K.poly([[p[0] - 2, p[1] + 2], [p[0] - 2, p[1] - 5], [p[0] + 3, p[1] + 2]], CLAW, { hard: true, sh: 0 }); }); }
      else { var tl = f === 10 ? [[13, 23, 5.5], [2, 24, 4.4], [-9, 20, 3.2], [-17, 22, 2], [-21, 19, 1.2]] : f === 9 ? [[13, 23, 5.5], [4, 16, 4], [3, 6, 3], [9, 0, 2], [15, 2, 1.2]] : [[13, 23, 5.5], [5, 20, 4], [2.5, 11, 3], [7, 5, 2], [12, 7, 1.2]]; K.limb(tl.map(function (p) { return [p[0], p[1] + dy, p[2]]; }), O); K.line(tl.slice(1, 4).map(function (p) { return [p[0] + 1, p[1] + dy]; }), '#a03c86'); }
      leg(16, 27, ph + Math.PI, FAR, false, f === 10 ? [-2, 40, -0.4, 2, 2] : null); leg(37, 28, ph, FAR, true, f === 10 ? [57, 34, -0.3, 0, 2] : null);
      var b = K.poly(B([[9, 23], [15, 15], [26, 12], [37, 13], [44, 19], [43, 29], [34, 33], [22, 32], [12, 31]]), O, { sh: 4, hl: 2 });
      [[14, 20, 3, 2], [20, 17, 3, 2.4], [26, 16, 2.6, 2], [18, 23, 3, 2.2], [24, 22, 3, 2.4], [13, 26, 2.4, 2], [20, 28, 2.4, 1.6], [29, 26, 2.6, 2], [31, 19, 2, 2], [26, 28, 2, 1.4], [35, 28, 2, 1.4]].forEach(function (s, i) { K.ell(s[0], s[1] + y2(s[0]), s[2], s[3], i % 3 ? ['#b04a96', '#cc6cb0', '#8a3478'] : ['#c25aa4', '#dc82be', '#963c82'], { on: b, sh: 1, hl: 1 }); });
      leg(18, 26, ph, O, false, f === 10 ? [4, 44, -0.4, 3, 2] : null);
      function nearFront() { leg(38, 28, ph + Math.PI, O, true, f === 7 ? [57, 8, -0.9, 1, 6] : f === 8 ? [62, 37, 0.35, 0, -3] : f === 10 ? [62, 30, -0.3, 0, 3] : null); }
      if (f !== 7 && f !== 8) nearFront();
      K.ell(17, 23 + y2(17), 2, 1.6, ['#b04a96']);
      // harness
      K.poly(B([[33, 11], [42, 10], [46, 17], [45, 27], [37, 29], [33, 21]]), STEEL, { sh: 2 }); var hy0 = Math.round(y2(39));
      K.ell(39, 16 + hy0, 3, 2.8, ['#7c8694', '#b4bec8', '#555e6c', '#23262e']); K.box('#23262e', 36, 22 + hy0, 6, 1); K.box('#cdd6e0', 36, 24 + hy0, 5, 1); K.poly(B([[35, 7], [41, 6], [42, 12], [35, 12]]), STEEL, { hard: true, sh: 1 });
      // head: lower jaw, gullet, then the great hooked upper beak
      var hx = 46 + hd[0], hy = 15 + dy + hd[1] - (f === 10 ? 3 : 0);
      if (hd[0]) K.limb([[42, 19 + y2(42), 8], [hx + 2, hy + 3, 7]], O, { sh: 2 });
      K.poly([[hx - 3, hy + 3], [hx + 6, hy + 7 + open * 0.4], [hx + 17, hy + 7 + open], [hx + 16, hy + 11 + open], [hx + 6, hy + 13 + open * 0.6], [hx - 3, hy + 10]], O, { sh: 1 });
      if (open > 0) { K.poly([[hx, hy + 3], [hx + 16, hy + 2], [hx + 16, hy + 7 + open], [hx + 5, hy + 8 + open * 0.5]], ['#8a2048', '#a83060', '#5c1030', '#2c0818'], { hard: true, sh: 1 });
      K.limb([[hx + 4, hy + 6 + open * 0.4, 1.6], [hx + 9, hy + 6 + open * 0.7, 1.8], [hx + 13, hy + 5 + open * 0.8, 1.2]], ['#e070a8', '#f49ac4', '#b04a80'], { sh: 0 }); }
      K.poly([[hx - 5, hy - 4], [hx + 2, hy - 9], [hx + 11, hy - 8], [hx + 19, hy - 2], [hx + 21, hy + 7], [hx + 16, hy + 3], [hx + 8, hy + 4], [hx - 2, hy + 5]], O, { sh: 2, hl: 2 });
      for (var i = 0; i < 5; i++) { var tx = hx + 2 + i * 3, big = i === 3 ? 6 : i === 1 ? 4 : 3; K.poly([[tx, hy + 2], [tx + 2.6, hy + 2], [tx + 1.6, hy + 2 + big]], ['#fff8e8', '#ffffff', '#d8ccb4'], { hard: true, sh: 0 }); }
      if (open > 0) for (i = 0; i < 5; i++) { tx = hx + 5 + i * 2.6; K.poly([[tx, hy + 8.5 + open * (0.4 + i * 0.13)], [tx + 2.4, hy + 8.5 + open * (0.4 + i * 0.13)], [tx + 1, hy + 4.6 + open * (0.4 + i * 0.13)]], ['#fff8e8'], { hard: true, sh: 0 }); }
      K.poly([[hx + 1, hy - 4], [hx + 8, hy - 1], [hx + 3, hy + 1]], ['#23100c'], { hard: true }); K.box('#b8ff5a', Math.round(hx) + 4, Math.round(hy) - 2, 2, 1);
      K.line([[hx + 9, hy - 6], [hx + 15, hy - 3], [hx + 18, hy + 2]], '#ffc27a');
      if (f === 7 || f === 8) nearFront();
    }, 18, 34);
  }

  // ------------------------------------------------------------------------------------------------ Mahoraga
  // 160 x 140, facing right, soles at y 138, middle at x 70. Always in a low, wide fighting crouch: enormous shoulders, a
  // slim waist, the head carried low with long feather-like spikes where the eyes should be, and a thick stalk arching
  // back from the skull. Black hakama, and the sword strapped along the bandaged forearm. The wheel turns on its own.
  function mahoraga(pose) {
    return draw(160, 140, function (K) {
      var W = ['#dfe4ea', '#ffffff', '#a4adbb', '#262a34'], BK = ['#b6bfcb', '#d2d9e1', '#8893a3', '#262a34'], PANT = ['#262832', '#3e424f', '#16171f', '#07080c'], SASH = ['#d2cfc6', '#f0eee6', '#9c988c', '#33302a'], STEEL = ['#c2cddc', '#ffffff', '#7c8ba6', '#1a202c'], LN = '#8a94a4';
      var step = /^walk/.test(pose) ? +pose.charAt(4) : -1, dn = pose === 'down', low = dn ? 12 : step === 1 || step === 3 ? -1 : pose === 'breath' ? 1 : pose === 'thrust' || pose === 'slash' ? 3 : 0;
      var lean = { wind: -6, mid: 3, slash: 7, thrust: 9, down: 5 }[pose] || 0;
      function at(p) { var k = Math.max(0, (76 - p[1]) / 46), q = [p[0] + lean * k, p[1] + low]; return p.length > 2 ? [q[0], q[1], p[2]] : q; }
      function P(l) { return l.map(at); }
      // where the feet are: a wide stance, or a walking stride
      function foot(side) { var a = step * Math.PI / 2 + (side < 0 ? 0 : Math.PI), wide = side < 0 ? 46 : 94; return step < 0 ? [wide + (pose === 'thrust' || pose === 'slash' ? side > 0 ? 8 : -4 : 0), 0] : [(side < 0 ? 54 : 84) + Math.sin(a) * 13, Math.max(0, Math.cos(a)) * 6]; }
      function leg(side, C) {
        var f = foot(side), x = f[0], y = 109 - f[1], hip = at([side < 0 ? 64 : 76, 80]), kx = dn && side > 0 ? x + 2 : x + side * 5, ky = dn ? 100 : 93 - f[1] * 0.8 + low * 0.4;
        K.limb([[hip[0], hip[1], 8], [kx, ky, 6], [x + side, y - 6, 3.8], [x, y, 3.2]], C, { sh: 2 });
        K.poly([[x - 6, y + 4.6], [x - 5, y - 1], [x, y - 4], [x + 6, y - 1], [x + 12, y + 2], [x + 13, y + 4.6]], C, { sh: 1 });
        for (var i = 0; i < 4; i++) K.ell(x + 5 + i * 2.6, y + 3.4, 1.7, 1.6, C, { sh: 0, hl: 1 });
        K.line([[x - 3, y - 8], [x + 4, y - 7]], '#262a34');
      }
      // ---- the stalk from the back of the skull, behind everything
      K.limb(P([[80, 30, 7], [73, 18, 7.4], [61, 9, 7], [46, 8, 5.4], [34, 15, 3.6], [27, 24, 2.2], [31, 31, 1.2]]), W, { sh: 4, hl: 2 });
      [[72, 22, 79, 12], [66, 17, 71, 6], [58, 15, 60, 3], [50, 14, 49, 3], [42, 16, 38, 8], [35, 20, 30, 15]].forEach(function (l) { K.line(P([[l[0], l[1]], [(l[0] + l[2]) / 2 + 1.5, (l[1] + l[3]) / 2], [l[2], l[3]]]), LN); });
      // ---- far arm: hangs wide, claws open
      var fa = { wind: [104, 48, 112, 60], mid: [40, 56, 32, 68], slash: [40, 52, 30, 62], thrust: [38, 48, 26, 52] }[pose] || (dn ? [104, 60, 104, 78] : [103, 56 + (step === 0 ? 2 : 0), 107 - (step < 0 ? 0 : Math.sin(step * 1.57) * 8), 71]);
      var fs = fa[0] > 70 ? [92, 42] : [50, 42], A0 = at(fs), A1 = at([fa[0], fa[1]]), A2 = at([fa[2], fa[3]]), fd = Math.atan2(A2[1] - A1[1], A2[0] - A1[0]);
      function farArm() {
        K.limb([[A0[0], A0[1], 8], [(A0[0] + A1[0]) / 2, (A0[1] + A1[1]) / 2, 7], [A1[0], A1[1], 4.8], [(A1[0] * 2 + A2[0]) / 3, (A1[1] * 2 + A2[1]) / 3, 5.4], [A2[0], A2[1], 3]], BK, { sh: 3 });
        [-0.7, -0.2, 0.3, 0.8].forEach(function (d) { var h = add(A2, fd, 2.5), k = add(h, fd + d, 5), t = add(k, fd + d * 0.4 + 0.3, 4); K.limb([[h[0], h[1], 2.2], [k[0], k[1], 1.6], [t[0], t[1], 0.7]], BK, { sh: 1 }); }); K.ell(add(A2, fd, 2)[0], add(A2, fd, 2)[1], 3.4, 3.2, BK);
        K.line([add(A2, fd + 1.57, 3), add(A2, fd - 1.57, 3)], '#262a34');
      }
      farArm();
      // ---- legs and the great loose hakama
      leg(-1, BK); leg(1, W);
      var L = foot(-1), R = foot(1), hL = L[0] - 13, hR = R[0] + 11, hy = 97 + (dn ? 6 : 0), pn = K.poly([at([57, 70]), at([83, 70]), [at([97, 80])[0], 80 + low], [hR + 1, 92], [hR - 2, hy], [R[0] - 1, hy - 4 - R[1]], [R[0] - 10, hy + 2], [at([70, 0])[0] * 0 + 70 + lean * 0.1, hy - 6], [L[0] + 10, hy + 2], [L[0] + 1, hy - 4 - L[1]], [hL + 2, hy], [hL, 92], [at([43, 80])[0], 80 + low]], PANT, { sh: 4, hl: 2 });
      [[[60, 74], [52, 84], [L[0] - 6, hy - 3]], [[64, 76], [60, 86], [L[0] + 5, hy - 4]], [[80, 74], [88, 84], [R[0] + 6, hy - 3]], [[76, 76], [80, 86], [R[0] - 5, hy - 4]], [[70, 78], [70, hy - 8]]].forEach(function (l, i) { K.line(l.map(function (p, n) { return n ? p : at(p); }), i % 2 ? '#3e424f' : '#4c5160', pn); });
      // ---- torso: a wedge from the shoulders down to the hips
      var t = K.poly(P([[46, 36], [58, 29], [72, 31], [86, 29], [98, 36], [100, 45], [93, 53], [86, 61], [85, 72], [56, 72], [55, 61], [48, 53], [43, 45]]), W, { sh: 6, hl: 2 });
      [[[72, 40], [72, 70]], [[49, 52], [60, 57], [70, 54]], [[74, 54], [84, 57], [95, 52]], [[52, 57], [57, 62]], [[92, 57], [87, 62]], [[60, 61], [70, 62]], [[74, 62], [83, 61]], [[60, 66], [70, 67]], [[74, 67], [82, 66]], [[48, 42], [55, 47]], [[96, 42], [89, 47]], [[56, 33], [60, 40]], [[88, 33], [84, 40]]].forEach(function (l) { K.line(P(l), LN, t); });
      [[60, 45, 62, 52], [84, 45, 82, 52]].forEach(function (l) { K.line(P([[l[0], l[1]], [l[2], l[3]]]), '#ffffff', t); });
      var st = at([74, 79]); K.poly(P([[55, 69], [86, 69], [87, 75], [54, 75]]), SASH, { hard: true, sh: 1 }); K.poly(P([[70, 72], [79, 72], [81, 84], [78, 95], [74, 91], [69, 96], [70, 84]]), SASH, { hard: true, sh: 2 }); K.line(P([[75, 76], [75, 89]]), '#9c988c'); K.ell(at([74, 72])[0], at([74, 72])[1], 5, 3.4, SASH, { sh: 1 });
      // ---- the sword arm
      var A = { wind: [36, 24, 46, 5, -2.5], mid: [74, 50, 98, 40, -0.8], slash: [72, 58, 95, 66, 0.4], thrust: [78, 46, 102, 45, 0.02], down: [38, 60, 42, 79, 0.9], walk0: [37, 57, 34, 73, 2.0], walk1: [38, 58, 38, 74, 1.75], walk2: [39, 58, 42, 74, 1.5], walk3: [38, 58, 38, 74, 1.75], breath: [36, 57, 33, 72, 2.15] }[pose] || [36, 56, 33, 71, 2.15];
      var front = pose === 'mid' || pose === 'slash' || pose === 'thrust', s0 = at(front ? [54, 42] : [50, 42]), e = at([A[0], A[1]]), h = at([A[2], A[3]]), v = A[4], nx = -Math.sin(v), ny = Math.cos(v), b0 = add(h, v, -13), bl = add(h, v, 26), tip = add(h, v, 37);
      var over = front || pose === 'wind';                 // a raised arm passes in front of the head
      function swordArm() {
        K.poly([[b0[0] + nx * 4, b0[1] + ny * 4], [b0[0] - nx * 2, b0[1] - ny * 2], [bl[0] - nx * 4.4, bl[1] - ny * 4.4], tip, [bl[0] + nx * 3, bl[1] + ny * 3]], STEEL, { hard: true, sh: 1, hl: 1 }); K.line([add(h, v, 5), add(h, v, 30)], '#7c8ba6');
        K.limb([[s0[0], s0[1], 10], [(s0[0] + e[0]) / 2, (s0[1] + e[1]) / 2, 8.4], [e[0], e[1], 5.6], [(e[0] * 2 + h[0]) / 3, (e[1] * 2 + h[1]) / 3, 6.4], [h[0], h[1], 4.2]], W, { sh: 4, hl: 2 });
        var u = Math.atan2(e[1] - s0[1], e[0] - s0[0]), fv = Math.atan2(h[1] - e[1], h[0] - e[0]); K.line([add(s0, u + 1.7, 7), add(s0, u + 0.5, 8)], LN); K.line([add(s0, u - 0.9, 6), add(e, u + 2.9, 5)], LN);
        for (var i = 1; i < 8; i++) { var c = [e[0] + (h[0] - e[0]) * i / 7.4, e[1] + (h[1] - e[1]) * i / 7.4], r = 5.4 - i * 0.22; K.line([add(c, fv + 1.8, r), add(c, fv - 1.35, r)], i % 2 ? '#8a94a4' : '#b9a98c'); }
        K.ell(add(h, fv, 2.4)[0], add(h, fv, 2.4)[1], 4.8, 4.6, W, { sh: 1 }); var kn = add(h, fv, 3); for (i = -1; i < 2; i++) K.line([add(kn, v + 1.57, i * 2.2 - 0.5), add(add(kn, v + 1.57, i * 2.2 - 0.5), v, 3)], LN);
      }
      if (!over) swordArm();
      // ---- the head, low between the shoulders: feathers, then the stitched grin
      var H0 = at([82, 33]), X = H0[0], Y = H0[1];
      function H(l) { return l.map(function (p) { return [X + p[0], Y + p[1]]; }); }
      function feather(a, L, bend, C) { var m = add(add([0, 0], a, L * 0.5), a - 1.57, bend), q = add([0, 0], a, L); K.poly(H([add([0, 0], a + 1.5, 2.6), [m[0] + Math.cos(a + 1.57) * 2.6, m[1] + Math.sin(a + 1.57) * 2.6], q, [m[0] - Math.cos(a + 1.57) * 1.6, m[1] - Math.sin(a + 1.57) * 1.6], add([0, 0], a - 1.5, 2.6)]), C, { sh: 1 }); K.line(H([add([0, 0], a, 4), m, add([0, 0], a, L * 0.85)]), LN); }
      K.limb(P([[72, 35, 8], [80, 34, 8]]), W, { sh: 2 });
      feather(-2.75, 34, 6, BK); feather(-2.4, 40, 7, BK); feather(-2.05, 31, 5, BK);
      K.poly(H([[-8, -5], [0, -9], [8, -6], [11, 0], [9, 7], [4, 11], [-3, 9], [-8, 3]]), W, { sh: 2, hl: 2 });
      feather(-1.0, 34, -6, W); feather(-0.62, 41, -7, W); feather(-0.25, 33, -6, W);
      K.poly(H([[-3, 4], [4, 5], [11, 2], [10, 6], [5, 9], [-1, 8]]), ['#14161e'], { hard: true }); for (var i = 0; i < 6; i++) K.box('#f4eed8', Math.round(X) - 2 + i * 2, Math.round(Y) + 5 - (i > 3 ? 1 : 0), 1, 3);
      K.line(H([[-6, 2], [-3, 5]]), '#262a34');
      if (over) swordArm();
    }, 24);
  }
  // The eight-handled wheel, seen from the front. 33 x 33, turned by the game.
  function wheel(lit) {
    return draw(33, 33, function (K) {
      var G = lit ? ['#ffe27a', '#fffbe0', '#e0a830', '#7a4a10'] : ['#b8962e', '#e2c45e', '#7c6218', '#2e2408'], i, a, c = [16.5, 16.5];
      for (i = 0; i < 48; i++) { a = i / 48 * Math.PI * 2; K.ell(16.5 + Math.cos(a) * 9.5, 16.5 + Math.sin(a) * 9.5, 1.9, 1.9, [G[3]]); }
      for (i = 0; i < 8; i++) { a = i / 8 * Math.PI * 2; K.limb([[c[0], c[1], 1.5], add(c, a, 12).concat(1.5)], [G[3]]); }
      for (i = 0; i < 48; i++) { a = i / 48 * Math.PI * 2; K.ell(16.5 + Math.cos(a) * 9.5, 16.5 + Math.sin(a) * 9.5, 1, 1, [a > 3 && a < 5.6 ? G[1] : G[0]]); }
      for (i = 0; i < 8; i++) { a = i / 8 * Math.PI * 2; K.line([c, add(c, a, 12)], G[0]); K.ell(16.5 + Math.cos(a) * 13.5, 16.5 + Math.sin(a) * 13.5, 2.9, 2.9, i ? G : ['#ffffff', '#ffffff', G[0], G[3]]); }
      K.ell(16.5, 16.5, 3.4, 3.4, G);
    });
  }

  // ------------------------------------------------------------------------------------------------ The 10 Tails
  var B = ['#a08f6e', '#bbaa88', '#7a6a48', '#2a2417'], BF = ['#85764f', '#988862', '#64552f', '#2a2417'], CL = ['#d8ccb0', '#f4ecd8', '#a89878', '#2a2417'];
  function hand(K, x, y, a, s, C, spread) {                  // palm, four fingers and a thumb, pointing along a
    var p = [x, y];
    for (var i = 0; i < 4; i++) { var fa = a + (i - 1.5) * spread, k = add(add(p, fa, s * 0.8), fa, s * 0.55), t = add(k, fa + 0.55, s * 0.75); K.limb([[x, y, s * 0.34], [k[0], k[1], s * 0.27], [t[0], t[1], s * 0.16]], C, { sh: 1 }); }
    K.ell(x, y, s * 0.72, s * 0.66, C);
    var q = add(p, a - 1.25, s * 0.9), u = add(q, a - 0.3, s * 0.6); K.limb([[x, y, s * 0.36], [q[0], q[1], s * 0.28], [u[0], u[1], s * 0.16]], C, { sh: 1 });
  }
  // 300 x 284, facing right, soles at y 280, middle at x 130. A gaunt, horned giant with one great ringed eye.
  // 0: idle, 1: roaring, 2: arm raised, 3: arm brought down, 4: claw drawn back, 5: claw swept through.
  function beast(f) {
    return draw(300, 284, function (K) {
      var open = f === 1 ? 15 : f === 3 || f === 5 ? 9 : 3, d = f === 3 ? 10 : f === 2 ? -4 : 0, i;
      var arm = [[[158, 98], [205, 128], [226, 226]], [[158, 98], [207, 126], [230, 226]], [[156, 92], [196, 52], [236, 24]], [[160, 108], [214, 142], [250, 230]], [[154, 96], [112, 66], [78, 40]], [[160, 98], [212, 112], [262, 138]]][f], ha = [1.35, 1.35, -0.9, 1.15, -2.5, 0.35][f];
      // the withered far arm
      K.limb([[112, 100 + d, 10], [80, 130 + d, 7], [72, 168 + d, 4.5], [76, 186 + d, 1.5]], BF, { sh: 3 });
      // far leg, folded wide
      K.limb([[112, 156, 13], [74, 152, 10], [56, 190, 7], [44, 234, 6]], BF, { sh: 3 });
      K.poly([[50, 230], [40, 226], [26, 238], [20, 246], [54, 246]], BF); for (i = 0; i < 4; i++) K.ell(23 + i * 7, 244, 3.4, 2.8, BF, { sh: 1 });
      // the spiked growth on the back
      [[82, 74, -2.5], [90, 66, -2.15], [101, 62, -1.75], [112, 62, -1.45], [78, 88, -2.8], [122, 66, -1.2]].forEach(function (s, n) { var t = add([s[0], s[1] + d], s[2], 20 + n % 3 * 5); K.poly([add([s[0], s[1] + d], s[2] + 1.57, 5), t, add([s[0], s[1] + d], s[2] - 1.57, 5)], B, { hard: true, sh: 1 }); });
      var hump = K.poly([[78, 84], [92, 64], [112, 60], [128, 70], [132, 92], [122, 116], [100, 122], [80, 108]].map(function (p) { return [p[0], p[1] + d]; }), BF, { sh: 6, hl: 3 });
      [[[88, 72], [84, 92], [94, 114]], [[102, 64], [96, 88], [106, 116]], [[116, 64], [112, 84], [118, 108]]].forEach(function (l) { K.line(l.map(function (p) { return [p[0], p[1] + d]; }), '#5c4e30', hump); });
      // trunk: narrow waist, ribs showing
      var t = K.poly([[112, 92 + d], [136, 80 + d], [163, 88 + d], [170, 106 + d], [158, 128 + d * 0.6], [145, 146], [142, 164], [108, 166], [102, 150], [116, 130 + d * 0.5], [110, 112 + d]], B, { sh: 7, hl: 3 });
      for (i = 0; i < 5; i++) { K.line([[121 + i, 108 + i * 6 + d], [130, 113 + i * 6 + d], [138, 113 + i * 6 + d]], '#5c4e30', t); K.line([[146, 112 + i * 6 + d], [154, 111 + i * 6 + d], [163 - i * 2, 105 + i * 6 + d]], '#5c4e30', t); }
      K.line([[141, 92 + d], [142, 120 + d], [136, 150]], '#5c4e30', t); K.line([[120, 96 + d], [134, 100 + d], [142, 95 + d], [154, 100 + d], [166, 96 + d]], '#5c4e30', t); K.line([[110, 152], [124, 158], [140, 152]], '#5c4e30', t);
      // near leg
      K.limb([[132, 158, 15], [174, 152, 11.5], [184, 192, 8], [196, 234, 6.5]], B, { sh: 4, hl: 2 });
      K.line([[140, 152], [160, 150], [172, 152]], '#7a6a48'); K.line([[177, 162], [183, 186], [191, 214]], '#7a6a48');
      K.poly([[188, 230], [200, 226], [212, 236], [222, 246], [184, 246]], B); for (i = 0; i < 4; i++) K.ell(203 + i * 6, 244, 3.4, 2.8, B, { sh: 1 });
      // neck and head: a long drooping skull of bark
      K.limb([[148, 90 + d, 15], [160, 74 + d, 13], [168, 58 + d, 13]], B, { sh: 4 });
      [[148, 88], [154, 84], [160, 82]].forEach(function (n, j) { K.line([[n[0], n[1] + d], [n[0] + 7, n[1] - 14 + d], [n[0] + 9 + j, n[1] - 26 + d]], '#5c4e30'); });
      [[150, 30, -2.6, 26], [158, 17, -2.05, 30], [172, 11, -1.6, 32], [186, 13, -1.2, 28], [197, 21, -0.75, 26], [146, 45, -3, 20]].forEach(function (h) {      // horns
        var b = [h[0], h[1] + d], m = add(b, h[2], h[3] * 0.55), e = add(m, h[2] + (h[2] < -1.57 ? 0.6 : -0.6), h[3] * 0.6);
        K.limb([b.concat(5.5), m.concat(4), e.concat(0.8)], ['#8a7a56', '#bbaa88', '#5c4e30', '#2a2417'], { sh: 2 });
      });
      var j = d + open;
      K.poly([[164, 66 + d], [178, 68 + j], [194, 66 + j], [202, 70 + j], [198, 80 + j], [190, 86 + j], [186, 98 + j], [180, 88 + j], [174, 94 + j], [170, 82 + d + open * 0.5]], B, { sh: 3 });      // lower jaw, hanging in strands
      K.poly([[170, 60 + d], [206, 58 + d], [201, 71 + j], [174, 73 + d + open * 0.6]], ['#3a0c10', '#5c1418', '#1e0608', '#1a0a08'], { hard: true, sh: 2 });
      K.poly([[152, 48], [146, 66], [152, 84], [158, 70], [164, 60]].map(function (p) { return [p[0], p[1] + d]; }), B, { sh: 2 });      // a flap of bark at the cheek
      var hd = K.poly([[150, 48], [148, 26], [160, 10], [180, 5], [198, 13], [208, 30], [215, 50], [213, 64], [204, 61], [196, 66], [186, 63], [176, 67], [162, 64]].map(function (p) { return [p[0], p[1] + d]; }), B, { sh: 5, hl: 3 });
      [[[153, 30], [154, 46], [164, 62]], [[158, 18], [160, 38], [168, 62]], [[168, 9], [166, 22], [168, 30]], [[180, 6], [177, 18]], [[192, 10], [196, 22]], [[203, 24], [209, 42], [211, 60]], [[206, 44], [206, 58]], [[174, 58], [178, 65]], [[186, 57], [187, 63]], [[197, 55], [198, 63]]].forEach(function (l) { K.line(l.map(function (p) { return [p[0], p[1] + d]; }), '#5c4e30', hd); });
      for (i = 0; i < 8; i++) { var tx = 173 + i * 4; K.poly([[tx, 63 + d], [tx + 3.4, 63 + d], [tx + 1.7, 68 + d + (open > 5 ? 4 : 0)]], CL, { hard: true, sh: 0, hl: 0 }); K.poly([[tx, 74 + d + open * 0.9], [tx + 3.2, 74 + d + open * 0.9], [tx + 1.6, 69 + d + open * 0.85]], CL, { hard: true, sh: 0, hl: 0 }); }
      // the eye: red, three rings, nine tomoe
      K.ell(187, 38 + d, 17, 16, ['#14100c', '#14100c', '#14100c', '#14100c']);
      K.ell(188, 38 + d, 13, 13, ['#d83020', '#f2573c', '#a41c16', '#3a0808'], { sh: 3, hl: 2 });
      [5, 9].forEach(function (r) { for (i = 0; i < 72; i++) { var a = i / 72 * Math.PI * 2; K.box('#4a0c0c', Math.floor(188 + Math.cos(a) * r), Math.floor(38 + d + Math.sin(a) * r), 1, 1); } });
      [[5, 3, 0.4], [9, 6, 0.1]].forEach(function (r) { for (i = 0; i < r[1]; i++) { var a = r[2] + i / r[1] * Math.PI * 2; K.ell(188.5 + Math.cos(a) * r[0], 38.5 + d + Math.sin(a) * r[0], 1.7, 1.7, ['#14060a']); } });
      K.ell(188.5, 38.5 + d, 2.4, 2.4, ['#14060a']); K.box('#ffffff', 181, 30 + d, 3, 2);
      // near arm, over everything
      K.limb([arm[0].concat(13), arm[1].concat(9), [arm[2][0], arm[2][1], 7.5]], B, { sh: 4, hl: 2 });
      var em = [(arm[0][0] + arm[1][0]) / 2, (arm[0][1] + arm[1][1]) / 2]; K.line([arm[0], em, arm[1]], '#7a6a48');
      hand(K, arm[2][0], arm[2][1], ha, 17, B, f === 0 || f === 1 || f === 3 ? 0.5 : 0.36);
    }, 34);
  }
  // Sukuna's shrine, 220 x 150: a black two-storey gate hung with horns and teeth.
  function shrine() {
    return draw(220, 150, function (K) {
      var WD = ['#3a1620', '#5a2430', '#240c14', '#0c0408'], RF = ['#23202e', '#3a3548', '#15121c', '#07060a'], BN = ['#d8ccb0', '#f4ecd8', '#a89878', '#2a1c1c'], i;
      K.poly([[8, 148], [34, 128], [186, 128], [212, 148]], ['#4a4048', '#665a62', '#2e262c', '#0c0408'], { hard: true, sh: 2 });
      for (i = 0; i < 13; i++) K.ell(24 + i * 14, 143 - (i % 2) * 3, 7, 6, BN, { sh: 2 }); for (i = 0; i < 13; i++) { K.box('#2a1c1c', 21 + i * 14, 142 - (i % 2) * 3, 2, 2); K.box('#2a1c1c', 26 + i * 14, 142 - (i % 2) * 3, 2, 2); }
      [46, 74, 138, 166].forEach(function (x) { K.poly([[x, 62], [x + 9, 62], [x + 9, 130], [x, 130]], WD, { hard: true, sh: 2 }); });
      K.poly([[82, 74], [138, 74], [140, 128], [80, 128]], ['#12060a', '#12060a', '#12060a', '#0c0408'], { hard: true });
      for (i = 0; i < 9; i++) { K.poly([[83 + i * 6, 75], [89 + i * 6, 75], [86 + i * 6, 88]], BN, { hard: true, sh: 0 }); K.poly([[83 + i * 6, 128], [89 + i * 6, 128], [86 + i * 6, 115]], BN, { hard: true, sh: 0 }); }
      K.ell(97, 100, 5, 4, ['#e0203c', '#ff6a80', '#a01028', '#3a0410']); K.ell(123, 100, 5, 4, ['#e0203c', '#ff6a80', '#a01028', '#3a0410']);
      K.poly([[4, 60], [18, 64], [60, 52], [110, 48], [160, 52], [202, 64], [216, 60], [196, 72], [24, 72]], RF, { hard: true, sh: 3, hl: 2 });
      K.poly([[70, 30], [150, 30], [150, 52], [70, 52]], WD, { hard: true, sh: 2 }); for (i = 0; i < 5; i++) K.box('#0c0408', 78 + i * 14, 36, 8, 12);
      K.poly([[38, 26], [52, 32], [84, 20], [110, 8], [136, 20], [168, 32], [182, 26], [166, 40], [54, 40]], RF, { hard: true, sh: 3, hl: 2 });
      [[30, 62, 2.6], [190, 62, 0.5], [56, 32, 2.5], [164, 32, 0.6]].forEach(function (h) { var b = add([h[0], h[1]], -h[2], 14); K.limb([[h[0], h[1], 4], [b[0], b[1], 2.6], [b[0] + (h[0] < 110 ? 2 : -2), b[1] - 12, 1]], BN, { sh: 1 }); });
      K.ell(110, 8, 5, 5, ['#d8323c', '#ff8a7a', '#9a1c28', '#2a0810']);
    });
  }
  function tailHand() { return draw(44, 40, function (K) { hand(K, 15, 21, 0, 15, B, 0.34); }); }
  function disc(col, r) { return draw(r * 2 + 1, r * 2 + 1, function (K) { K.ell(r + 0.5, r + 0.5, r + 0.4, r + 0.4, [col]); }); }
  function crop(c, x, y, w, h) { var o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(c, -x, -y); return o; }

  var M = {}, n;
  ['idle', 'breath', 'walk0', 'walk1', 'walk2', 'walk3', 'wind', 'mid', 'slash', 'thrust', 'down'].forEach(function (p) { M[p] = mahoraga(p); });
  var art = {
    thragg: [0, 1, 2, 3].map(thragg), sukuna: [0, 1, 2, 3, 4, 5, 6, 7].map(sukuna), ragnar: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(ragnar),
    mahoraga: M, wheel: [wheel(false), wheel(true)], hand: tailHand(),
    tube: [B[3], B[2], B[0], B[1]].map(function (c) { var L = []; for (n = 0; n < 16; n++) L.push(disc(c, n)); return L; }),       // [outline, shade, colour, light][radius]
    crop: crop
  };
  // The beast is by far the largest drawing, so it is only made once somebody needs it.
  var big = null;
  Object.defineProperty(art, 'beast', { get: function () { return big || (big = [0, 1, 2, 3, 4, 5].map(beast)); } });
  var gate = null;
  Object.defineProperty(art, 'shrine', { get: function () { return gate || (gate = shrine()); } });
  return art;
};
