// Art hooks for the two Ten-Tails rewards. Each function returns one 84 x 86 canvas for a frame from 0 to 7, facing right.
// While a hook returns null (or breaks), game.js uses its own stand-in: your character with an aura, or the 10 Tails art
// already in the game. To use your own art, put the code between the markers and make sure it ends up assigning
// window.drawPlayerTransformed / window.drawTenTailsPet.
// Keep orbs and auras out of the frames: the game draws those.

// ---- player transformation. Body centred on x = 42, feet at y = 83.
// 0 idle, 1 idle, 2 fly forward, 3 rise, 4 sink, 5 block, 6 melee hit, 7 ranged attack
(function () {
'use strict';
// ---- player art starts
window.drawPlayerTransformed = function drawPlayerTransformed(frame) { return null; };
// ---- player art ends
})();

// ---- companion pet. It floats, so centre it on x = 42, y = 43.
// 0 idle, 1 idle, 2 move, 3 rise, 4 sink, 5 charge, 6 tail strike, 7 energy shot
(function () {
'use strict';
// ---- pet art starts
window.drawTenTailsPet = function drawTenTailsPet(frame) { return null; };
// ---- pet art ends
})();
