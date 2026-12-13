/*
 * Boss sprite supplied as a separate file. 8 frames, 84 x 86, facing right:
 * 0 idle, 1 idle, 2 dash, 3 rise, 4 dive, 5 wind-up, 6 strike, 7 cast.
 * To update it, replace the code between the markers. If it is missing or fails, game.js uses its own sprite.
 */
(function () {
'use strict';
// ---- supplied code starts
// 4-tone cel-shaded ramps: [base, light, shade, outline]
// Skin slightly deeper/warmer-cool slate so it separates cleanly from the bright white coat
const PAL = {
  skin:  ['#b8c2cd', '#dce4ec', '#828d9a', '#232830'],
  robe:  ['#e8edf4', '#ffffff', '#b8c2d0', '#282e38'],
  pants: ['#181b24', '#2d3342', '#0d0f14', '#050609'],
  staff: ['#171a21', '#353b4a', '#0b0d11', '#040507'],
  gold:  ['#c99a4a', '#f2cf86', '#8c6428', '#2c1c0c'],
  rinne: ['#9b6cd6', '#d8b8ff', '#62389c', '#201038'],
  shar:  ['#cf3a26', '#ea5a3c', '#9c2418', '#3a0f10']
};

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelLine(ctx, x0, y0, x1, y1, color) {
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  ctx.fillStyle = color;
  while (true) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

function traceSmoothClosed(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  if (pts.length < 3) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    return;
  }
  const n = pts.length;
  const startMx = (pts[n - 1][0] + pts[0][0]) * 0.5;
  const startMy = (pts[n - 1][1] + pts[0][1]) * 0.5;
  ctx.moveTo(startMx, startMy);
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  ctx.closePath();
}

function traceHardClosed(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function binarizeAlpha(ctx) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    d[i] = d[i] >= 128 ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
}

function makeBinaryMask(w, h, buildPath) {
  const m = document.createElement('canvas');
  m.width = w;
  m.height = h;
  const mctx = m.getContext('2d');
  mctx.imageSmoothingEnabled = false;
  buildPath(mctx);
  mctx.fillStyle = '#ffffff';
  mctx.fill();
  binarizeAlpha(mctx);
  return m;
}

function shadeFromMask(ctx, buildPath, ramp, lightShift = [-1, -1], shadeShift = [2, 2], detailsFn = null) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const mask = makeBinaryMask(w, h, buildPath);

  const baseC = document.createElement('canvas');
  baseC.width = w; baseC.height = h;
  const bctx = baseC.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(mask, 0, 0);
  bctx.globalCompositeOperation = 'source-in';
  bctx.fillStyle = ramp[0];
  bctx.fillRect(0, 0, w, h);

  const lightC = document.createElement('canvas');
  lightC.width = w; lightC.height = h;
  const lctx = lightC.getContext('2d');
  lctx.imageSmoothingEnabled = false;
  lctx.drawImage(mask, 0, 0);
  lctx.globalCompositeOperation = 'destination-out';
  lctx.drawImage(mask, -lightShift[0], -lightShift[1]);
  binarizeAlpha(lctx);
  lctx.globalCompositeOperation = 'source-in';
  lctx.fillStyle = ramp[1];
  lctx.fillRect(0, 0, w, h);

  const shadeC = document.createElement('canvas');
  shadeC.width = w; shadeC.height = h;
  const sctx = shadeC.getContext('2d');
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(mask, 0, 0);
  sctx.globalCompositeOperation = 'destination-out';
  sctx.drawImage(mask, -shadeShift[0], -shadeShift[1]);
  binarizeAlpha(sctx);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = ramp[2];
  sctx.fillRect(0, 0, w, h);

  const outC = document.createElement('canvas');
  outC.width = w; outC.height = h;
  const octx = outC.getContext('2d');
  octx.imageSmoothingEnabled = false;
  const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
  for (const [dx, dy] of dirs) octx.drawImage(mask, dx, dy);
  binarizeAlpha(octx);
  octx.globalCompositeOperation = 'destination-out';
  octx.drawImage(mask, 0, 0);
  binarizeAlpha(octx);
  octx.globalCompositeOperation = 'source-in';
  octx.fillStyle = ramp[3];
  octx.fillRect(0, 0, w, h);

  ctx.drawImage(outC, 0, 0);
  ctx.drawImage(baseC, 0, 0);
  ctx.drawImage(shadeC, 0, 0);
  ctx.drawImage(lightC, 0, 0);

  if (detailsFn) {
    const detC = document.createElement('canvas');
    detC.width = w; detC.height = h;
    const dctx = detC.getContext('2d');
    dctx.imageSmoothingEnabled = false;
    detailsFn(dctx);
    dctx.globalCompositeOperation = 'destination-in';
    dctx.drawImage(mask, 0, 0);
    binarizeAlpha(dctx);
    ctx.drawImage(detC, 0, 0);
  }
}

function drawTaperedLimb(ctx, x0, y0, x1, y1, r0, r1, ramp, shadeShift = [2, 2]) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(Math.ceil(dist * 2), 1);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([
      x0 + (x1 - x0) * t,
      y0 + (y1 - y0) * t,
      Math.max(1, Math.round(r0 + (r1 - r0) * t))
    ]);
  }
  shadeFromMask(ctx, (mctx) => {
    mctx.beginPath();
    for (const [cx, cy, r] of pts) {
      const rx = Math.round(cx);
      const ry = Math.round(cy);
      mctx.moveTo(rx + r, ry);
      mctx.arc(rx, ry, r, 0, Math.PI * 2);
    }
  }, ramp, [-1, -1], shadeShift);
}

function rotPt(x, y, px0, py0, rad) {
  const dx = x - px0;
  const dy = y - py0;
  return [
    px0 + dx * Math.cos(rad) - dy * Math.sin(rad),
    py0 + dx * Math.sin(rad) + dy * Math.cos(rad)
  ];
}

// Frame 0: idle1, 1: idle2, 2: dash, 3: rise, 4: dive, 5: windup, 6: strike, 7: cast
function drawJuubito(frame) {
  const c = document.createElement('canvas');
  c.width = 84;
  c.height = 86;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const hipX = 42;
  const hipY = 64;

  const poses = [
    // 0: idle1
    { bobY: 0, tilt: 0.0,
      hipF: [46, 64], kneeF: [51, 73], footF: [52, 81],
      hipB: [38, 64], kneeB: [33, 73], footB: [32, 81],
      shB: [34, 43], elB: [27, 52], handB: [29, 60],
      shF: [50, 43], elF: [57, 50], handF: [55, 57],
      staffTop: [62, 23], staffBot: [62, 83] },
    // 1: idle2
    { bobY: -1, tilt: -0.02,
      hipF: [47, 64], kneeF: [52, 73], footF: [53, 81],
      hipB: [37, 64], kneeB: [32, 73], footB: [31, 81],
      shB: [34, 42], elB: [26, 51], handB: [28, 59],
      shF: [50, 42], elF: [57, 49], handF: [55, 56],
      staffTop: [62, 22], staffBot: [62, 83] },
    // 2: dash
    { bobY: 2, tilt: 0.24,
      hipF: [46, 65], kneeF: [55, 72], footF: [60, 79],
      hipB: [38, 65], kneeB: [29, 71], footB: [22, 76],
      shB: [34, 44], elB: [26, 48], handB: [21, 44],
      shF: [50, 44], elF: [58, 49], handF: [65, 50],
      staffTop: [74, 47], staffBot: [26, 53] },
    // 3: rise
    { bobY: -3, tilt: -0.10,
      hipF: [46, 62], kneeF: [53, 67], footF: [50, 74],
      hipB: [38, 62], kneeB: [35, 72], footB: [33, 81],
      shB: [34, 41], elB: [27, 47], handB: [25, 41],
      shF: [50, 41], elF: [56, 33], handF: [56, 25],
      staffTop: [59, 15], staffBot: [55, 72] },
    // 4: dive (staff angled out to the side so its head never crosses the face)
    { bobY: 2, tilt: 0.28,
      hipF: [46, 64], kneeF: [50, 73], footF: [46, 80],
      hipB: [38, 64], kneeB: [31, 71], footB: [25, 75],
      shB: [34, 44], elB: [26, 40], handB: [21, 35],
      shF: [50, 44], elF: [58, 52], handF: [62, 60],
      staffTop: [68, 42], staffBot: [75, 83] },
    // 5: windup
    { bobY: 0, tilt: -0.14,
      hipF: [47, 64], kneeF: [52, 73], footF: [54, 81],
      hipB: [37, 64], kneeB: [32, 73], footB: [30, 81],
      shB: [34, 43], elB: [27, 50], handB: [22, 54],
      shF: [50, 43], elF: [43, 46], handF: [36, 48],
      staffTop: [22, 34], staffBot: [52, 56] },
    // 6: strike
    { bobY: 1, tilt: 0.22,
      hipF: [47, 64], kneeF: [54, 73], footF: [57, 81],
      hipB: [37, 64], kneeB: [31, 73], footB: [28, 81],
      shB: [34, 43], elB: [27, 50], handB: [24, 55],
      shF: [50, 43], elF: [58, 45], handF: [65, 44],
      staffTop: [74, 31], staffBot: [40, 52] },
    // 7: cast
    { bobY: 0, tilt: 0.08,
      hipF: [47, 64], kneeF: [52, 73], footF: [54, 81],
      hipB: [37, 64], kneeB: [32, 73], footB: [30, 81],
      shB: [34, 43], elB: [28, 50], handB: [26, 55],
      shF: [50, 43], elF: [57, 43], handF: [65, 43],
      staffTop: [27, 22], staffBot: [28, 83] }
  ];
  const p = poses[frame % 8];
  const pivotY = hipY + p.bobY;

  // 1. Far arm
  drawTaperedLimb(ctx, p.shB[0], p.shB[1] + p.bobY, p.elB[0], p.elB[1] + p.bobY, 3.2, 2.5, PAL.skin, [2, 2]);
  drawTaperedLimb(ctx, p.elB[0], p.elB[1] + p.bobY, p.handB[0], p.handB[1] + p.bobY, 2.5, 2.2, PAL.skin, [2, 2]);

  // 2. Wide hakama + torn hem + ankles + feet
  drawTaperedLimb(ctx, p.hipB[0], pivotY, p.kneeB[0], p.kneeB[1], 4.2, 3.4, PAL.pants, [2, 2]);
  drawTaperedLimb(ctx, p.hipF[0], pivotY, p.kneeF[0], p.kneeF[1], 4.2, 3.4, PAL.pants, [2, 2]);

  const hakamaPts = [
    [34, 61], [50, 61],
    [56, 77], [52, 74], [49, 78], [45, 74], [42, 79], [38, 74], [34, 78], [31, 74], [27, 77]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, hakamaPts);
  }, PAL.pants, [-1, -1], [2, 3], (dctx) => {
    for (const pxCol of [36, 42, 47]) {
      const [a0, b0] = rotPt(pxCol, 64 + p.bobY, hipX, pivotY, p.tilt);
      const [a1, b1] = rotPt(pxCol, 75 + p.bobY, hipX, pivotY, p.tilt);
      drawPixelLine(dctx, a0, b0, a1, b1, PAL.pants[1]);
    }
  });

  const ankBTop = [p.footB[0] - 1, p.footB[1] - 6];
  drawTaperedLimb(ctx, ankBTop[0], ankBTop[1], p.footB[0], p.footB[1] - 1, 2.2, 2.2, PAL.skin, [1, 2]);
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, [
      [p.footB[0] - 4, p.footB[1] - 3],
      [p.footB[0] + 3, p.footB[1] - 3],
      [p.footB[0] + 4, p.footB[1] + 2],
      [p.footB[0] - 5, p.footB[1] + 2]
    ]);
  }, PAL.skin, [-1, -1], [2, 2]);

  const ankFTop = [p.footF[0] - 1, p.footF[1] - 6];
  drawTaperedLimb(ctx, ankFTop[0], ankFTop[1], p.footF[0], p.footF[1] - 1, 2.2, 2.2, PAL.skin, [1, 2]);
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, [
      [p.footF[0] - 3, p.footF[1] - 3],
      [p.footF[0] + 5, p.footF[1] - 3],
      [p.footF[0] + 6, p.footF[1] + 2],
      [p.footF[0] - 4, p.footF[1] + 2]
    ]);
  }, PAL.skin, [-1, -1], [2, 2]);

  // 3. Front bare torso & abs
  const tPts = [
    [33, 41], [42, 39], [51, 41],
    [48, 53], [46, 63], [38, 63], [36, 53]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, tPts);
  }, PAL.skin, [-1, -1], [3, 3], (dctx) => {
    const [c0, cy0] = rotPt(38, 51 + p.bobY, hipX, pivotY, p.tilt);
    const [c1, cy1] = rotPt(46, 51 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, c0, cy0, c1, cy1, PAL.skin[3]);
    const [a0, ay0] = rotPt(42, 53 + p.bobY, hipX, pivotY, p.tilt);
    const [a1, ay1] = rotPt(42, 61 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, a0, ay0, a1, ay1, PAL.skin[2]);
  });

  // 4. Open left & right white cloak panels + pointed shoulder fins
  const flare = Math.sin(frame * 0.9) * 2.5;
  const leftCloak = [
    [34, 40], [37, 42], [37, 56], [35, 63], [24 - flare, 74], [28, 54]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, leftCloak);
  }, PAL.robe, [-1, -1], [2, 3]);

  const rightCloak = [
    [50, 40], [47, 42], [47, 56], [49, 63], [60 + flare, 74], [56, 54]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, rightCloak);
  }, PAL.robe, [-1, -1], [2, 3]);

  const fins = [
    [[34, 40], [28, 33], [32, 32], [36, 39]],
    [[36, 42], [31, 38], [34, 37], [38, 41]],
    [[48, 40], [54, 33], [52, 32], [46, 39]],
    [[46, 42], [53, 38], [50, 37], [44, 41]]
  ];
  for (const fPts of fins) {
    shadeFromMask(ctx, (m) => {
      traceHardClosed(m, fPts.map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt)));
    }, PAL.robe, [-1, -1], [2, 2]);
  }

  // Chest magatama drawn AFTER the coat panels so they stay completely visible with >=2px spacing
  for (const [gx, gy] of [[35, 44], [38, 46], [41, 47], [44, 47], [47, 46], [50, 44]]) {
    const [dx, dy] = rotPt(gx, gy + p.bobY, hipX, pivotY, p.tilt);
    px(ctx, dx, dy, 2, 2, PAL.staff[0]);
  }

  // 5. Smooth head + hard-edged spiky hair & horns
  const [hcx, hcy] = rotPt(42, 32 + p.bobY, hipX, pivotY, p.tilt);
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, [
      [hcx - 5, hcy - 5], [hcx, hcy - 7], [hcx + 5, hcy - 5],
      [hcx + 6, hcy + 1], [hcx + 3, hcy + 6], [hcx - 3, hcy + 6], [hcx - 6, hcy + 1]
    ]);
  }, PAL.skin, [-1, -1], [2, 2], (dctx) => {
    const [exR, eyR] = rotPt(45, 33 + p.bobY, hipX, pivotY, p.tilt);
    const [exL, eyL] = rotPt(40, 33 + p.bobY, hipX, pivotY, p.tilt);
    px(dctx, exR, eyR, 2, 2, PAL.shar[0]);
    px(dctx, exL, eyL, 2, 2, PAL.rinne[0]);
    const [mx0, my0] = rotPt(41, 36 + p.bobY, hipX, pivotY, p.tilt);
    const [mx1, my1] = rotPt(44, 36 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, mx0, my0, mx1, my1, PAL.skin[3]);
  });

  // Spiky hair (hard polygon so spikes stay sharp)
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, [
      [33, 33], [31, 27], [34, 25], [32, 20], [37, 22], [38, 17],
      [42, 21], [45, 16], [47, 21], [51, 19], [50, 25], [53, 27], [51, 33], [42, 28]
    ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt)));
  }, PAL.robe, [-1, -1], [2, 2]);

  // Asymmetric forehead horns (hard polygons)
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, [
      [37, 27], [36, 20], [39, 26]
    ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt)));
  }, PAL.skin, [-1, -1], [2, 2]);

  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, [
      [45, 26], [47, 15], [50, 18], [48, 26]
    ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt)));
  }, PAL.skin, [-1, -1], [2, 2]);

  // 6. Shakujo black staff: 1px thinner shaft + open ring (>=5px hole) + separate hanging loops with gaps
  drawTaperedLimb(ctx, p.staffTop[0], p.staffTop[1], p.staffBot[0], p.staffBot[1], 1.0, 1.0, PAL.staff, [1, 1]);
  const rx = Math.round(p.staffTop[0]);
  const ry = Math.round(p.staffTop[1] - 5);

  shadeFromMask(ctx, (m) => {
    m.beginPath();
    m.arc(rx, ry, 4.5, 0, Math.PI * 2);
    m.moveTo(rx + 2.6, ry);
    m.arc(rx, ry, 2.6, 0, Math.PI * 2, true);
  }, PAL.staff, [-1, -1], [1, 1]);

  const loopAngles = [0.45, 1.15, 1.95, 2.68];
  for (const ang of loopAngles) {
    const lx = rx + Math.cos(ang) * 5.2;
    const ly = ry + Math.sin(ang) * 5.2 + 3.0;
    shadeFromMask(ctx, (m) => {
      m.beginPath();
      m.ellipse(Math.round(lx), Math.round(ly), 1.2, 2.8, 0.2, 0, Math.PI * 2);
    }, PAL.staff, [-1, -1], [1, 1]);
  }

  // 7. Near arm
  drawTaperedLimb(ctx, p.shF[0], p.shF[1] + p.bobY, p.elF[0], p.elF[1] + p.bobY, 3.4, 2.6, PAL.skin, [2, 2]);
  drawTaperedLimb(ctx, p.elF[0], p.elF[1] + p.bobY, p.handF[0], p.handF[1] + p.bobY, 2.6, 2.3, PAL.skin, [2, 2]);

  return c;
}
// ---- supplied code ends
window.BossArt = function () {
  // The code above reads its pixels back many times: keeping those canvases in normal memory makes that far quicker.
  var P = HTMLCanvasElement.prototype, get = P.getContext;
  P.getContext = function (type, o) { return get.call(this, type, type === '2d' ? Object.assign({ willReadFrequently: true }, o) : o); };
  try { return [0, 1, 2, 3, 4, 5, 6, 7].map(drawJuubito); } finally { P.getContext = get; }
};
})();

// The other half of the duo, same size and layout: 0 idle, 1 idle, 2 drift, 3 rise, 4 sink, 5 charge, 6 release, 7 cast overhead.
(function () {
'use strict';
// ---- supplied code 2 starts
// 4-tone cel-shaded ramps: [base, light, shade, outline]
// Skin, robe, and hair separated cleanly in value & temperature
const PAL = {
  skin:  ['#dce0e4', '#f5f7f9', '#a4abb4', '#282c34'],
  robe:  ['#edf1f7', '#ffffff', '#c0c9d6', '#2b323e'],
  hair:  ['#c9ced8', '#e6eaf2', '#8f97a6', '#242933'],
  pants: ['#181b24', '#2d3342', '#0d0f14', '#050609'],
  staff: ['#171a21', '#353b4a', '#0b0d11', '#040507'],
  rinne: ['#9b6cd6', '#d8b8ff', '#62389c', '#201038'],
  third: ['#cf3a26', '#ea5a3c', '#9c2418', '#3a0f10']
};

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelLine(ctx, x0, y0, x1, y1, color) {
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  ctx.fillStyle = color;
  while (true) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

function traceSmoothClosed(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  if (pts.length < 3) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    return;
  }
  const n = pts.length;
  const startMx = (pts[n - 1][0] + pts[0][0]) * 0.5;
  const startMy = (pts[n - 1][1] + pts[0][1]) * 0.5;
  ctx.moveTo(startMx, startMy);
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  ctx.closePath();
}

function traceHardClosed(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function binarizeAlpha(ctx) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    d[i] = d[i] >= 128 ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
}

function makeBinaryMask(w, h, buildPath) {
  const m = document.createElement('canvas');
  m.width = w;
  m.height = h;
  const mctx = m.getContext('2d');
  mctx.imageSmoothingEnabled = false;
  buildPath(mctx);
  mctx.fillStyle = '#ffffff';
  mctx.fill();
  binarizeAlpha(mctx);
  return m;
}

function shadeFromMask(ctx, buildPath, ramp, lightShift = [-1, -1], shadeShift = [2, 2], detailsFn = null) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const mask = makeBinaryMask(w, h, buildPath);

  const baseC = document.createElement('canvas');
  baseC.width = w; baseC.height = h;
  const bctx = baseC.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(mask, 0, 0);
  bctx.globalCompositeOperation = 'source-in';
  bctx.fillStyle = ramp[0];
  bctx.fillRect(0, 0, w, h);

  const lightC = document.createElement('canvas');
  lightC.width = w; lightC.height = h;
  const lctx = lightC.getContext('2d');
  lctx.imageSmoothingEnabled = false;
  lctx.drawImage(mask, 0, 0);
  lctx.globalCompositeOperation = 'destination-out';
  lctx.drawImage(mask, -lightShift[0], -lightShift[1]);
  binarizeAlpha(lctx);
  lctx.globalCompositeOperation = 'source-in';
  lctx.fillStyle = ramp[1];
  lctx.fillRect(0, 0, w, h);

  const shadeC = document.createElement('canvas');
  shadeC.width = w; shadeC.height = h;
  const sctx = shadeC.getContext('2d');
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(mask, 0, 0);
  sctx.globalCompositeOperation = 'destination-out';
  sctx.drawImage(mask, -shadeShift[0], -shadeShift[1]);
  binarizeAlpha(sctx);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = ramp[2];
  sctx.fillRect(0, 0, w, h);

  const outC = document.createElement('canvas');
  outC.width = w; outC.height = h;
  const octx = outC.getContext('2d');
  octx.imageSmoothingEnabled = false;
  const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
  for (const [dx, dy] of dirs) octx.drawImage(mask, dx, dy);
  binarizeAlpha(octx);
  octx.globalCompositeOperation = 'destination-out';
  octx.drawImage(mask, 0, 0);
  binarizeAlpha(octx);
  octx.globalCompositeOperation = 'source-in';
  octx.fillStyle = ramp[3];
  octx.fillRect(0, 0, w, h);

  ctx.drawImage(outC, 0, 0);
  ctx.drawImage(baseC, 0, 0);
  ctx.drawImage(shadeC, 0, 0);
  ctx.drawImage(lightC, 0, 0);

  if (detailsFn) {
    const detC = document.createElement('canvas');
    detC.width = w; detC.height = h;
    const dctx = detC.getContext('2d');
    dctx.imageSmoothingEnabled = false;
    detailsFn(dctx);
    dctx.globalCompositeOperation = 'destination-in';
    dctx.drawImage(mask, 0, 0);
    binarizeAlpha(dctx);
    ctx.drawImage(detC, 0, 0);
  }
}

function drawTaperedLimb(ctx, x0, y0, x1, y1, r0, r1, ramp, shadeShift = [2, 2]) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(Math.ceil(dist * 2), 1);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([
      x0 + (x1 - x0) * t,
      y0 + (y1 - y0) * t,
      Math.max(1, Math.round(r0 + (r1 - r0) * t))
    ]);
  }
  shadeFromMask(ctx, (mctx) => {
    mctx.beginPath();
    for (const [cx, cy, r] of pts) {
      const rx = Math.round(cx);
      const ry = Math.round(cy);
      mctx.moveTo(rx + r, ry);
      mctx.arc(rx, ry, r, 0, Math.PI * 2);
    }
  }, ramp, [-1, -1], shadeShift);
}

function rotPt(x, y, px0, py0, rad) {
  const dx = x - px0;
  const dy = y - py0;
  return [
    px0 + dx * Math.cos(rad) - dy * Math.sin(rad),
    py0 + dx * Math.sin(rad) + dy * Math.cos(rad)
  ];
}

// Frame 0: idle1, 1: idle2, 2: drift forward, 3: rise, 4: sink,
// 5: charge-up, 6: release, 7: cast overhead
function drawBoss2(frame) {
  const c = document.createElement('canvas');
  c.width = 84;
  c.height = 86;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const hipX = 42;
  const hipY = 63;

  const poses = [
    // 0: idle1
    { bobY: 0, tilt: 0.0,
      hipF: [46, 63], kneeF: [49, 73], footF: [50, 82],
      hipB: [38, 63], kneeB: [35, 73], footB: [34, 82],
      shB: [33, 43], elB: [27, 52], handB: [28, 60],
      shF: [51, 43], elF: [58, 49], handF: [62, 51],
      staffTop: [62, 22], staffBot: [62, 84] },
    // 1: idle2 (subtle float breathe)
    { bobY: -1, tilt: -0.02,
      hipF: [46, 63], kneeF: [49, 73], footF: [50, 82],
      hipB: [38, 63], kneeB: [35, 73], footB: [34, 82],
      shB: [33, 42], elB: [27, 51], handB: [28, 59],
      shF: [51, 42], elF: [58, 48], handF: [62, 50],
      staffTop: [62, 21], staffBot: [62, 84] },
    // 2: drift forward
    { bobY: 1, tilt: 0.16,
      hipF: [46, 63], kneeF: [52, 72], footF: [55, 81],
      hipB: [38, 63], kneeB: [32, 72], footB: [28, 80],
      shB: [33, 43], elB: [26, 49], handB: [22, 54],
      shF: [51, 43], elF: [59, 48], handF: [64, 49],
      staffTop: [67, 24], staffBot: [60, 84] },
    // 3: rise
    { bobY: -3, tilt: -0.06,
      hipF: [46, 61], kneeF: [50, 70], footF: [50, 79],
      hipB: [38, 61], kneeB: [35, 71], footB: [34, 81],
      shB: [33, 40], elB: [26, 47], handB: [25, 54],
      shF: [51, 40], elF: [58, 44], handF: [63, 44],
      staffTop: [63, 17], staffBot: [63, 81] },
    // 4: sink
    { bobY: 2, tilt: 0.08,
      hipF: [46, 64], kneeF: [51, 74], footF: [51, 82],
      hipB: [38, 64], kneeB: [33, 74], footB: [33, 82],
      shB: [33, 45], elB: [26, 52], handB: [25, 59],
      shF: [51, 45], elF: [58, 51], handF: [62, 53],
      staffTop: [62, 25], staffBot: [62, 84] },
    // 5: charge-up (two-handed chakra focus gathered in front of chest, staff braced on left)
    { bobY: -1, tilt: -0.05,
      hipF: [46, 63], kneeF: [50, 73], footF: [51, 82],
      hipB: [38, 63], kneeB: [34, 73], footB: [33, 82],
      shB: [33, 42], elB: [28, 49], handB: [36, 51],
      shF: [51, 42], elF: [55, 49], handF: [47, 51],
      staffTop: [25, 22], staffBot: [25, 84] },
    // 6: release (right arm thrust straight forward firing ranged blast, left bracing staff)
    { bobY: 0, tilt: 0.14,
      hipF: [46, 63], kneeF: [52, 73], footF: [54, 82],
      hipB: [38, 63], kneeB: [32, 73], footB: [29, 82],
      shB: [33, 43], elB: [27, 49], handB: [25, 52],
      shF: [51, 43], elF: [61, 43], handF: [71, 43],
      staffTop: [24, 22], staffBot: [26, 84] },
    // 7: cast overhead (both arms & staff raised overhead summoning meteor/technique)
    { bobY: -2, tilt: -0.04,
      hipF: [46, 62], kneeF: [49, 72], footF: [50, 82],
      hipB: [38, 62], kneeB: [35, 72], footB: [34, 82],
      shB: [33, 41], elB: [27, 33], handB: [32, 25],
      shF: [51, 41], elF: [57, 33], handF: [53, 25],
      staffTop: [62, 16], staffBot: [47, 79] }
  ];
  const p = poses[frame % 8];
  const pivotY = hipY + p.bobY;

  // 1. Long wild spiky white mane sweeping back behind shoulders & torso
  const hairWind = (frame === 2 || frame === 6) ? -3 : (frame === 3 || frame === 7) ? -1 : 0;
  const backMane = [
    [35, 26], [48, 26],
    [52, 34], [56, 40], [52, 43], [55, 50], [50, 54], [52, 62], [46, 65],
    [35, 65], [27 + hairWind, 61], [30 + hairWind, 54], [24 + hairWind, 49],
    [28 + hairWind, 42], [23 + hairWind, 36], [28 + hairWind, 30]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, backMane);
  }, PAL.hair, [-1, -1], [2, 3], (dctx) => {
    for (const sx of [32, 38, 45]) {
      const [a0, b0] = rotPt(sx, 36 + p.bobY, hipX, pivotY, p.tilt);
      const [a1, b1] = rotPt(sx - 2, 61 + p.bobY, hipX, pivotY, p.tilt);
      drawPixelLine(dctx, a0, b0, a1, b1, PAL.hair[2]);
    }
  });

  // 2. Far arm & wide sleeve (when behind torso)
  if (frame !== 5 && frame !== 7) {
    drawTaperedLimb(ctx, p.shB[0], p.shB[1] + p.bobY, p.elB[0], p.elB[1] + p.bobY, 4.3, 4.8, PAL.robe, [2, 2]);
    drawTaperedLimb(ctx, p.elB[0], p.elB[1] + p.bobY, p.handB[0], p.handB[1] + p.bobY, 2.3, 2.0, PAL.pants, [1, 1]);
  }

  // 3. Fitted dark pants & attached feet grounded at y=83
  drawTaperedLimb(ctx, p.hipB[0], pivotY, p.kneeB[0], p.kneeB[1], 3.8, 2.9, PAL.pants, [2, 2]);
  drawTaperedLimb(ctx, p.kneeB[0], p.kneeB[1], p.footB[0], p.footB[1] - 1, 2.9, 2.1, PAL.pants, [2, 2]);
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, [
      [p.footB[0] - 3, p.footB[1] - 2],
      [p.footB[0] + 4, p.footB[1] - 2],
      [p.footB[0] + 5, p.footB[1] + 1],
      [p.footB[0] - 3, p.footB[1] + 1]
    ]);
  }, PAL.pants, [-1, -1], [1, 1]);

  drawTaperedLimb(ctx, p.hipF[0], pivotY, p.kneeF[0], p.kneeF[1], 3.9, 3.0, PAL.pants, [2, 2]);
  drawTaperedLimb(ctx, p.kneeF[0], p.kneeF[1], p.footF[0], p.footF[1] - 1, 3.0, 2.1, PAL.pants, [2, 2]);
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, [
      [p.footF[0] - 2, p.footF[1] - 2],
      [p.footF[0] + 5, p.footF[1] - 2],
      [p.footF[0] + 6, p.footF[1] + 1],
      [p.footF[0] - 3, p.footF[1] + 1]
    ]);
  }, PAL.pants, [-1, -1], [1, 1]);

  // 4. Full-length white sage kimono robe (smooth cloth folds, split front hem)
  const flare = Math.sin(frame * 0.85) * 2.0;
  const robePts = [
    [32, 41], [42, 40], [52, 41],
    [54, 55], [60 + flare, 77], [51, 75], [47, 67],
    [42, 72], [37, 67], [33, 75], [24 - flare, 77], [30, 55]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, robePts);
  }, PAL.robe, [-1, -1], [3, 4], (dctx) => {
    // Diagonal crossed kimono lapel lines
    const [l0x, l0y] = rotPt(36, 42 + p.bobY, hipX, pivotY, p.tilt);
    const [l1x, l1y] = rotPt(47, 55 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, l0x, l0y, l1x, l1y, PAL.robe[3]);

    const [r0x, r0y] = rotPt(48, 42 + p.bobY, hipX, pivotY, p.tilt);
    const [r1x, r1y] = rotPt(36, 56 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, r0x, r0y, r1x, r1y, PAL.robe[3]);

    // Lower robe overlap & fold lines
    const [s0x, s0y] = rotPt(36, 56 + p.bobY, hipX, pivotY, p.tilt);
    const [s1x, s1y] = rotPt(48, 67 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, s0x, s0y, s1x, s1y, PAL.robe[3]);

    const [f0x, f0y] = rotPt(31, 61 + p.bobY, hipX, pivotY, p.tilt);
    const [f1x, f1y] = rotPt(27 - flare * 0.5, 75 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, f0x, f0y, f1x, f1y, PAL.robe[2]);

    const [g0x, g0y] = rotPt(53, 61 + p.bobY, hipX, pivotY, p.tilt);
    const [g1x, g1y] = rotPt(57 + flare * 0.5, 75 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, g0x, g0y, g1x, g1y, PAL.robe[2]);
  });

  // High black upturned collar framing pale neck + 6 black magatama along collar edge
  const collarPts = [
    [32, 39], [36, 37], [42, 43], [48, 37], [52, 39], [48, 46], [42, 48], [36, 46]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, collarPts);
  }, PAL.pants, [-1, -1], [1, 2], (dctx) => {
    const neckPts = [[38, 39], [46, 39], [44, 46], [40, 46]]
      .map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
    traceSmoothClosed(dctx, neckPts);
    dctx.fillStyle = PAL.skin[0];
    dctx.fill();
    binarizeAlpha(dctx);
  });

  // Six black magatama spaced cleanly below the collar
  for (const [gx, gy] of [[34, 46], [37, 48], [40, 50], [44, 50], [47, 48], [50, 46]]) {
    const [dx, dy] = rotPt(gx, gy + p.bobY, hipX, pivotY, p.tilt);
    px(ctx, dx, dy, 2, 2, PAL.staff[0]);
  }

  // 5. Head, forehead horn-crown plate with central third-eye slit, Rinnegan & spiky hair
  const [hcx, hcy] = rotPt(42, 31 + p.bobY, hipX, pivotY, p.tilt);
  shadeFromMask(ctx, (m) => {
    traceSmoothClosed(m, [
      [hcx - 5, hcy - 5], [hcx, hcy - 7], [hcx + 5, hcy - 5],
      [hcx + 6, hcy + 1], [hcx + 3, hcy + 6], [hcx - 3, hcy + 6], [hcx - 6, hcy + 1]
    ]);
  }, PAL.skin, [-1, -1], [2, 2], (dctx) => {
    // Rinnegan eyes
    const [exR, eyR] = rotPt(44, 33 + p.bobY, hipX, pivotY, p.tilt);
    const [exL, eyL] = rotPt(39, 33 + p.bobY, hipX, pivotY, p.tilt);
    px(dctx, exR, eyR, 2, 2, PAL.rinne[0]);
    px(dctx, exL, eyL, 2, 2, PAL.rinne[0]);
    // Mouth
    const [mx0, my0] = rotPt(41, 36 + p.bobY, hipX, pivotY, p.tilt);
    const [mx1, my1] = rotPt(44, 36 + p.bobY, hipX, pivotY, p.tilt);
    drawPixelLine(dctx, mx0, my0, mx1, my1, PAL.skin[3]);
  });

  // Forehead horn crown / brow plate with twin side horns and central third-eye slit
  const hornPlate = [
    [36, 29], [36, 23], [38, 27], [46, 27], [48, 23], [48, 29], [42, 30]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, hornPlate);
  }, PAL.skin, [-1, -1], [2, 2], (dctx) => {
    const [tx, ty] = rotPt(42, 27 + p.bobY, hipX, pivotY, p.tilt);
    px(dctx, tx, ty, 1, 3, PAL.third[0]);
  });

  // Spiky crown hair top (hard polygons)
  const topHair = [
    [35, 29], [33, 24], [36, 22], [35, 17], [39, 19],
    [41, 14], [44, 18], [47, 15], [48, 20], [51, 19], [49, 25], [50, 29], [42, 25]
  ].map(([x, y]) => rotPt(x, y + p.bobY, hipX, pivotY, p.tilt));
  shadeFromMask(ctx, (m) => {
    traceHardClosed(m, topHair);
  }, PAL.hair, [-1, -1], [2, 2]);

  // 6. Black shakujo staff with open C-crescent ring head
  drawTaperedLimb(ctx, p.staffTop[0], p.staffTop[1], p.staffBot[0], p.staffBot[1], 1.1, 1.1, PAL.staff, [1, 1]);
  const rx = Math.round(p.staffTop[0]);
  const ry = Math.round(p.staffTop[1] - 4);
  shadeFromMask(ctx, (m) => {
    m.beginPath();
    m.arc(rx, ry, 4.6, 0.35 * Math.PI, 1.95 * Math.PI);
    m.arc(rx, ry, 2.5, 1.95 * Math.PI, 0.35 * Math.PI, true);
    m.closePath();
  }, PAL.staff, [-1, -1], [1, 1]);

  // 7. Foreground / ranged combat arms & wide kimono sleeves
  if (frame === 5 || frame === 7) {
    drawTaperedLimb(ctx, p.shB[0], p.shB[1] + p.bobY, p.elB[0], p.elB[1] + p.bobY, 4.3, 4.7, PAL.robe, [2, 2]);
    drawTaperedLimb(ctx, p.elB[0], p.elB[1] + p.bobY, p.handB[0], p.handB[1] + p.bobY, 2.3, 2.0, PAL.pants, [1, 1]);
  }
  drawTaperedLimb(ctx, p.shF[0], p.shF[1] + p.bobY, p.elF[0], p.elF[1] + p.bobY, 4.4, 4.8, PAL.robe, [2, 2]);
  drawTaperedLimb(ctx, p.elF[0], p.elF[1] + p.bobY, p.handF[0], p.handF[1] + p.bobY, 2.3, 2.1, PAL.pants, [1, 1]);

  return c;
}
// ---- supplied code 2 ends
window.BossArt2 = function () {
  var P = HTMLCanvasElement.prototype, get = P.getContext;
  P.getContext = function (type, o) { return get.call(this, type, type === '2d' ? Object.assign({ willReadFrequently: true }, o) : o); };
  try { return [0, 1, 2, 3, 4, 5, 6, 7].map(drawBoss2); } finally { P.getContext = get; }
};
})();
