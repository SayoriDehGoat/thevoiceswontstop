/*
 * The soundtrack of Experimental: sixteen looping themes, written as note lists and played with Web Audio
 * oscillators. No audio files. tick() runs once per frame and only schedules the next fraction of a second,
 * so it costs almost nothing; a theme that has faded out schedules nothing at all.
 *
 *   var music = SandboxMusic();
 *   music.tick(audioContext, 'day', volume 0..1);      // any id from music.order
 *   music.restart('day');                              // from the top (the Jukebox does this)
 *   music.seconds('day');                              // how long one time through takes
 */
window.SandboxMusic = function () {
  'use strict';
  var AHEAD = 0.25, FADE = 0.7;                // seconds scheduled in advance; fade time constant (about 2 s end to end)
  var ac = null, master = null, echo = null, noiseBuf = null, players = {}, current = null, played = 0;

  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function row(s) { return s.split(' ').map(function (c) { return c === '.' ? 0 : +c; }); }       // 16 steps a bar, MIDI numbers, '.' = rest

  // One note: oscillator -> (filter) -> envelope -> the track's fader.
  function note(out, type, midi, t, dur, gain, attack, cutoff) {
    var o = ac.createOscillator(), e = ac.createGain(), last = e;
    o.type = type; o.frequency.value = hz(midi);
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(gain, t + attack);
    e.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.02));
    if (cutoff) { var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; e.connect(f); last = f; }
    o.connect(e); last.connect(out);
    o.start(t); o.stop(t + Math.max(dur, attack + 0.02) + 0.03);
    played++;
  }
  function hit(out, t, dur, gain, freq, q) {
    var s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    e.gain.setValueAtTime(gain, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(e); e.connect(out); s.start(t); s.stop(t + dur + 0.02);
  }
  function kick(out, t, gain) {
    var o = ac.createOscillator(), e = ac.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    e.gain.setValueAtTime(gain, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.2);
  }

  // ---- The tracks. step(s, bar, t, len, out): s = 0..15 within the bar, len = seconds per step.
  var DAY = [row('76 . . 79 . . 84 . 83 . 79 . 76 . 74 .'), row('74 . . 79 . . 83 . 81 . 79 . 74 . . .'), row('72 . . 76 . . 81 . 79 . 76 . 72 . 76 .'), row('77 . 76 . 72 . 69 . 72 . 74 . 72 . . .'),
             row('79 . . 76 . 72 . . 76 . 79 . 84 . . .'), row('83 . 81 . 79 . 74 . 79 . . . 78 . 79 .'), row('81 . . 79 . 76 . . 72 . 76 . 81 . . .'), row('77 . . 81 . 84 . 81 . 79 . 77 . 74 . .')];
  var DAY_CHORD = [[48, 64, 67, 72], [43, 62, 67, 71], [45, 60, 64, 69], [41, 60, 65, 69]];
  var NIGHT = [row('76 . . . . . 72 . . . 74 . . . . .'), row('72 . . . . . . . 69 . . . . . . .'), row('71 . . . . . 74 . . . 79 . . . . .'), row('76 . . . . . . . . . . . 71 . . .')];
  var NIGHT_CHORD = [[45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62], [40, 55, 59, 64]];
  var CAVE_BELL = [row('. . . . 81 . . . . . . 77 . . . .'), row('. . . . . . . . 74 . . . . . . .'), row('. . 76 . . . . . . . . . 72 . . .'), row('. . . . . . 69 . . . . . . . . .')];
  var CAVE_LOW = [38, 38, 34, 36];
  var DUN_BASS = [row('40 . . 40 . . 41 . 40 . . 40 . . 38 .'), row('40 . . 40 . . 43 . 41 . . 41 . . 40 .')];
  var DUN_LEAD = [row('64 . . . 65 . 64 . . . 59 . . . . .'), row('. . . . 67 . 65 . 64 . . . 62 . 59 .'), row('64 . . . 68 . 71 . . . 69 . 68 . . .'), row('65 . . . 64 . . . . . . . . . . .')];
  var BOSS_BASS = [row('40 40 52 40 40 52 40 40 43 43 55 43 45 45 57 45'), row('40 40 52 40 40 52 40 40 46 46 58 46 45 45 43 43'), row('36 36 48 36 36 48 36 36 38 38 50 38 38 38 50 38'), row('40 40 52 40 40 52 40 52 39 39 51 39 39 51 39 51')];
  var BOSS_LEAD = [row('76 . . 79 . . 78 . 76 . 71 . 74 . 76 .'), row('76 . . 79 . . 82 . 81 . 79 . 76 . . .'), row('72 . 76 . 79 . 84 . 81 . 78 . 74 . 78 .'), row('83 . 82 . 81 . 79 . 78 . 75 . 71 . 75 .')];

  var BLOOD_BASS = [row('33 . 33 . . 33 . . 34 . 34 . . 33 . .'), row('33 . 33 . . 33 . . 31 . 31 . . 32 . .')];
  var BLOOD_LEAD = [row('69 . . . . . 70 . 69 . . . 64 . . .'), row('. . . . 65 . . . 64 . . . . . 63 .'), row('69 . . . 72 . . . 70 . . . 69 . . .'), row('68 . . . . . 64 . . . . . 63 . 64 .')];
  var SKY_CHORD = [[53, 60, 64, 67, 71], [55, 59, 62, 66, 69], [50, 57, 60, 64, 69], [53, 57, 60, 64, 67]];
  var SKY_ARP = row('1 . 2 . 3 . 4 . 3 . 4 . 2 . 3 .');
  var SKY_LEAD = [row('. . . . 83 . . . . . 79 . . . . .'), row('78 . . . . . . . 74 . . . . . 76 .'), row('. . . . 81 . . . . . 84 . 83 . . .'), row('79 . . . . . . . . . . . 76 . . .')];
  var HOME_CHORD = [[43, 59, 62, 67], [48, 60, 64, 67], [40, 59, 62, 67], [50, 60, 62, 66]];
  var HOME_LEAD = [row('71 . . . 74 . 71 . 67 . . . 69 . . .'), row('72 . . . 71 . 69 . 67 . . . . . 64 .'), row('67 . . . 71 . 74 . 76 . 74 . 71 . . .'), row('69 . . . 66 . 69 . 74 . . . . . . .'),
                   row('71 . . . 74 . 79 . 78 . 76 . 74 . . .'), row('76 . . . 72 . 69 . 67 . . . 69 . 71 .'), row('71 . 67 . 64 . . . 67 . 69 . 71 . . .'), row('69 . . . 72 . 66 . 67 . . . . . . .')];
  var TRIAL_BASS = [row('38 38 38 50 38 38 49 38 38 38 50 38 41 41 43 44'), row('34 34 34 46 34 34 45 34 36 36 36 48 36 36 47 36'), row('38 38 38 50 38 38 49 38 38 38 50 38 41 41 40 39'), row('31 31 43 31 31 43 31 31 33 33 45 33 33 45 44 45')];
  var TRIAL_LEAD = [row('74 . . . 77 . 76 . 74 . . 69 . . 72 .'), row('70 . . . 74 . 77 . 76 . . 72 . . . .'), row('81 . . . 80 . 81 . 77 . . 74 . . 76 .'), row('79 . 77 . 76 . 74 . 73 . . 76 . . 81 .')];
  var STORM_BASS = [row('40 . 40 40 . 40 41 . 40 . 40 40 . 45 43 41'), row('36 . 36 36 . 36 40 . 41 . 41 41 . 40 38 36')];
  var STORM_LEAD = [row('76 . 77 . 76 . 72 . 71 . . . . . 69 71'), row('72 . 71 . 69 . 65 . 64 . . . . . . .'), row('76 . 77 . 81 . 83 . 84 . 83 . 81 . 77 .'), row('76 . . . 77 . 76 . 72 . 71 . 65 . 64 .')];

  var DAWN_CHORD = [[50, 57, 62, 66], [47, 57, 62, 66], [43, 55, 59, 62], [45, 57, 61, 64]];
  var DAWN_LEAD = [row('. . . . 74 . . . 78 . . . 81 . . .'), row('. . . . 79 . 78 . 74 . . . . . . .'), row('. . . . 71 . . . 74 . . . 79 . 78 .'), row('76 . . . . . . . 73 . . . 69 . . .')];
  var LAKE_CHORD = [[41, 60, 64, 69], [48, 60, 64, 67], [46, 58, 62, 69], [48, 58, 64, 67]];
  var LAKE_LEAD = [row('77 . . . 81 . . 84 . . 81 . . . . .'), row('79 . . . 76 . . 72 . . 74 . 76 . . .'), row('74 . . . 77 . . 81 . . 82 . 81 . 77 .'), row('76 . . . . . . 79 . . 76 . 72 . . .')];
  var MINE_BASS = [row('45 . . 45 . . 48 . 45 . . 45 . 43 . .'), row('41 . . 41 . . 45 . 40 . . 40 . 44 . .')];
  var MINE_LEAD = [row('. . 69 . 72 . 71 . 69 . . . 64 . . .'), row('. . . . 65 . 69 . 68 . . . . . . .'), row('. . 69 . 72 . 76 . 74 . 72 . 71 . . .'), row('. . . . 72 . 71 . 68 . 64 . . . . .')];
  var MOON_CHORD = [[36, 55, 59, 64, 67], [44, 56, 60, 63, 67], [41, 56, 60, 63, 68], [43, 53, 59, 62, 66]];
  var MOON_LEAD = [row('. . . . . . 83 . . . . . . . . .'), row('79 . . . . . . . . . 80 . . . . .'), row('. . . . 84 . . . . . . . 82 . . .'), row('. . . . . . . . 78 . . . . . . .')];
  var EYE_BASS = [row('42 . 42 42 54 . 42 . 43 . 43 43 55 . 43 .'), row('42 . 42 42 54 . 42 . 40 . 40 40 52 . 41 .')];
  var EYE_LEAD = [row('78 . 79 . 78 . 73 . 72 . 73 . . . . .'), row('78 . 79 . 81 . 84 . 85 . 84 . 81 . 79 .'), row('85 . . 84 . . 81 . 78 . . 79 . . 73 .'), row('72 . 73 . 78 . 79 . 84 . 85 . 90 . . .')];
  var SHRINE_BASS = [row('38 38 . 38 39 . 38 . 38 38 . 38 45 . 44 .'), row('38 38 . 38 39 . 38 . 34 34 . 34 33 . 33 .')];
  var SHRINE_LEAD = [row('74 . . . . . 75 . 74 . . . 69 . . .'), row('70 . 69 . 67 . 63 . 62 . . . . . . .'), row('74 . 75 . 79 . 81 . 82 . 81 . 79 . 75 .'), row('81 . . . 80 . . . 75 . . . 74 . . .')];

  // bars: one time through, for the Jukebox.
  var TRACKS = {
    day: {
      name: 'Green Hills', bpm: 100, bars: 16,
      step: function (s, bar, t, len, out) {
        var c = DAY_CHORD[bar % 4], m = DAY[bar % 8][s], k;
        if (s === 0 || s === 8) note(out, 'triangle', s ? c[0] + 7 : c[0], t, len * 6, 0.17, 0.01);
        if (s % 4 === 2) for (k = 1; k < 4; k++) note(out, 'triangle', c[k], t + (k - 1) * 0.012, len * 2.4, 0.04, 0.008);      // strummed off-beats
        if (m) { note(out, 'square', m, t, len * 2.2, 0.032, 0.008, 2400); note(echo, 'sine', m, t, len * 2, 0.03, 0.01); }
        if (s % 4 === 0) hit(out, t, 0.04, 0.022, 7000, 2);
      }
    },
    night: {
      name: 'Quiet Stars', bpm: 66, bars: 8,
      step: function (s, bar, t, len, out) {
        var c = NIGHT_CHORD[bar % 4], m = NIGHT[bar % 4][s], k;
        if (s === 0) { note(out, 'sine', c[0], t, len * 15, 0.16, 0.4); for (k = 1; k < 4; k++) note(out, 'triangle', c[k], t, len * 15, 0.035, 0.9, 900); }
        if (m) { note(out, 'sine', m, t, len * 7, 0.085, 0.03); note(echo, 'sine', m, t, len * 4, 0.04, 0.03); }
      }
    },
    home: {
      name: 'Hearth and Planks', bpm: 80, bars: 16,
      step: function (s, bar, t, len, out) {
        var c = HOME_CHORD[bar % 4], m = HOME_LEAD[bar % 8][s], k;
        if (s === 0) note(out, 'sine', c[0], t, len * 10, 0.18, 0.02);
        if (s === 8) note(out, 'sine', c[0] + 7, t, len * 7, 0.11, 0.02);
        if (s === 4 || s === 10 || s === 14) for (k = 1; k < 4; k++) note(out, 'triangle', c[k], t + (k - 1) * 0.03, len * 4, 0.035, 0.015, 1200);
        if (m) { note(out, 'triangle', m, t, len * 3.4, 0.07, 0.015, 1800); note(echo, 'sine', m, t, len * 2, 0.025, 0.02); }
      }
    },
    sky: {
      name: 'Above the Clouds', bpm: 88, bars: 8,
      step: function (s, bar, t, len, out) {
        var c = SKY_CHORD[bar % 4], a = SKY_ARP[s], m = SKY_LEAD[bar % 4][s], k;
        if (s === 0) { note(out, 'sine', c[0] - 12, t, len * 16, 0.13, 0.6); for (k = 1; k < 4; k++) note(out, 'triangle', c[k], t, len * 16, 0.022, 1.1, 1000); }
        if (a) { note(out, 'sine', c[a] + 12, t, len * 2.5, 0.04, 0.01); note(echo, 'sine', c[a] + 24, t, len * 1.5, 0.018, 0.01); }
        if (m) { note(out, 'sine', m, t, len * 6, 0.07, 0.06); note(echo, 'sine', m, t, len * 3, 0.04, 0.04); }
      }
    },
    blood: {
      name: 'Blood Moon', bpm: 92, bars: 8,
      step: function (s, bar, t, len, out) {
        var b = BLOOD_BASS[bar % 2][s], m = BLOOD_LEAD[bar % 4][s];
        if (b) note(out, 'sawtooth', b, t, len * 1.8, 0.11, 0.006, 380);
        if (s === 0) [57, 60, bar % 4 === 3 ? 63 : 64].forEach(function (n) { note(out, 'sawtooth', n, t, len * 15, 0.017, 0.8, 700); });
        if (m) { note(out, 'triangle', m, t, len * 5, 0.07, 0.04); note(echo, 'square', m - 12, t, len * 2, 0.014, 0.02); }
        if (s === 0 || s === 3) kick(out, t, 0.24);                              // a heartbeat
        if (s === 12 && bar % 2) hit(out, t, 0.25, 0.05, 900, 2);
      }
    },
    caves: {
      name: 'Deep Water', bpm: 56, bars: 8,
      step: function (s, bar, t, len, out) {
        var low = CAVE_LOW[bar % 4], m = CAVE_BELL[(bar + (bar >> 2)) % 4][s];
        if (s === 0) { note(out, 'sine', low, t, len * 18, 0.2, 1.2); note(out, 'sawtooth', low + 12, t, len * 18, 0.022, 1.6, 260); note(out, 'triangle', low + 19, t, len * 16, 0.022, 2, 700); }
        if (m) { note(out, 'sine', m, t, len * 5, 0.05, 0.005); note(echo, 'sine', m, t, len * 3, 0.075, 0.005); }
        if ((s === 6 && bar % 2) || (s === 13 && bar % 3 === 0)) note(echo, 'sine', 93 + (bar * 5 % 7), t, 0.07, 0.05, 0.002);      // dripping water
      }
    },
    dungeon: {
      name: 'Brick and Bone', bpm: 84, bars: 8,
      step: function (s, bar, t, len, out) {
        var b = DUN_BASS[bar % 2][s], m = DUN_LEAD[bar % 4][s];
        if (b) note(out, 'square', b, t, len * 1.7, 0.075, 0.005, 420);
        if (s === 0) [52, 59, bar % 4 === 3 ? 65 : 64].forEach(function (n) { note(out, 'sawtooth', n, t, len * 15, 0.02, 0.5, 620); });
        if (m) { note(out, 'triangle', m, t, len * 4, 0.075, 0.02); note(echo, 'triangle', m + 12, t, len * 2, 0.022, 0.01); }
        if (s === 0 || s === 10) kick(out, t, 0.2);
        if (s === 4 || s === 12) hit(out, t, 0.09, 0.05, 1800, 3);
      }
    },
    boss: {
      name: 'Crown and Eye', bpm: 152, bars: 16,
      step: function (s, bar, t, len, out) {
        var m = BOSS_LEAD[bar % 4][s];
        note(out, 'sawtooth', BOSS_BASS[bar % 4][s], t, len * 0.9, 0.085, 0.004, 900);
        if (m && bar % 8 > 1) { note(out, 'square', m, t, len * 1.9, 0.045, 0.005, 3200); note(echo, 'square', m, t, len, 0.014, 0.005); }
        if (s % 8 === 0 || s === 6 || (s === 14 && bar % 2)) kick(out, t, 0.32);
        if (s % 8 === 4) hit(out, t, 0.12, 0.2, 1900, 0.8);
        hit(out, t, 0.03, s % 2 ? 0.02 : 0.045, 8000, 1.5);
      }
    },
    trial: {
      name: 'The Conqueror', bpm: 166, bars: 16,
      step: function (s, bar, t, len, out) {
        var m = TRIAL_LEAD[bar % 4][s];
        note(out, 'sawtooth', TRIAL_BASS[bar % 4][s], t, len * 0.85, 0.085, 0.003, 1000);
        if (m && bar % 8 > 1) { note(out, 'sawtooth', m, t, len * 2.4, 0.036, 0.01, 2600); note(out, 'square', m - 12, t, len * 2.2, 0.02, 0.01, 1600); note(echo, 'square', m, t, len, 0.012, 0.005); }
        if (s % 4 === 0) kick(out, t, 0.3);
        if (s % 8 === 4 || (bar % 4 === 3 && s > 11)) hit(out, t, 0.1, 0.18, 2200, 0.8);
        hit(out, t, 0.025, s % 2 ? 0.018 : 0.04, 8500, 1.5);
      }
    },
    storm: {
      name: 'Ten-Tailed Storm', bpm: 138, bars: 16,
      step: function (s, bar, t, len, out) {
        var b = STORM_BASS[(bar >> 1) % 2][s], m = STORM_LEAD[bar % 4][s];
        if (b) note(out, 'square', b, t, len * 1.1, 0.07, 0.004, 700);
        if (s === 0 && bar % 2 === 0) [52, 59, 64, 65].forEach(function (n) { note(out, 'sawtooth', n, t, len * 30, 0.016, 0.7, 800); });
        if (m && bar % 8 > 1) { note(out, 'triangle', m, t, len * 2, 0.085, 0.004, 4000); note(echo, 'triangle', m + 12, t, len, 0.022, 0.004); }      // plucked, like a koto
        if (s === 0 || s === 3 || s === 6 || s === 10) kick(out, t, s ? 0.22 : 0.36);      // big drums
        if (s === 4 || s === 12 || s === 15) hit(out, t, 0.14, 0.13, 420, 1.2);
        if (s % 2 === 0) hit(out, t, 0.03, 0.03, 6500, 2);
      }
    },
    dawn: {
      name: 'First Light', bpm: 76, bars: 8,
      step: function (s, bar, t, len, out) {
        var c = DAWN_CHORD[bar % 4], m = DAWN_LEAD[bar % 4][s], k;
        if (s === 0) { note(out, 'sine', c[0], t, len * 15, 0.15, 0.3); for (k = 1; k < 4; k++) note(out, 'triangle', c[k], t, len * 15, 0.03, 0.8, 1100); }
        if (s % 4 === 2) note(out, 'sine', c[1 + (s >> 2) % 3] + 12, t, len * 3, 0.035, 0.01);
        if (m) { note(out, 'triangle', m, t, len * 4, 0.06, 0.03, 2200); note(echo, 'sine', m + 12, t, len * 2, 0.018, 0.02); }
        if ((bar * 7 + s) % 23 === 5) { note(echo, 'sine', 98, t, 0.07, 0.03, 0.004); note(echo, 'sine', 101, t + 0.09, 0.09, 0.026, 0.004); }      // a bird
      }
    },
    lake: {
      name: 'Still Water', bpm: 84, bars: 8,
      step: function (s, bar, t, len, out) {
        var c = LAKE_CHORD[bar % 4], m = LAKE_LEAD[bar % 4][s];
        if (s === 0) note(out, 'sine', c[0], t, len * 12, 0.16, 0.05);
        if (s % 2 === 0) { var n = c[1 + [0, 1, 2, 1, 0, 1, 2, 1][s >> 1]]; note(out, 'triangle', n, t, len * 2.6, 0.04, 0.008, 1500); }      // ripples
        if (m) { note(out, 'sine', m, t, len * 4, 0.06, 0.02); note(echo, 'sine', m, t, len * 2, 0.03, 0.02); }
        if (s === 8 && bar % 2) hit(out, t, 0.5, 0.012, 1200, 0.6);
      }
    },
    mine: {
      name: 'End of the Line', bpm: 96, bars: 8,
      step: function (s, bar, t, len, out) {
        var b = MINE_BASS[bar % 2][s], m = MINE_LEAD[bar % 4][s];
        if (b) note(out, 'triangle', b, t, len * 2, 0.15, 0.006, 600);
        if (m) { note(out, 'square', m, t, len * 1.6, 0.024, 0.006, 1500); note(echo, 'triangle', m, t, len, 0.024, 0.006); }
        if (s === 4 || s === 12) { hit(out, t, 0.06, 0.07, 3400, 6); note(echo, 'sine', 100, t, 0.06, 0.02, 0.002); }      // a pick on stone
        if (s % 4 === 0) hit(out, t, 0.05, 0.03, 300, 1);
      }
    },
    moon: {
      name: 'One Sixth', bpm: 60, bars: 8,
      step: function (s, bar, t, len, out) {
        var c = MOON_CHORD[(bar >> 1) % 4], m = MOON_LEAD[bar % 4][s], k;
        if (s === 0 && bar % 2 === 0) { note(out, 'sine', c[0], t, len * 31, 0.17, 1.4); for (k = 1; k < 5; k++) note(out, 'triangle', c[k], t, len * 31, 0.02, 2, 800); }
        if (s % 3 === 0) note(echo, 'sine', c[1 + (s / 3 + bar) % 4] + 24, t, len * 2, 0.026, 0.01);
        if (m) { note(out, 'sine', m, t, len * 8, 0.055, 0.08); note(echo, 'sine', m + 7, t, len * 4, 0.022, 0.08); }
      }
    },
    watcher: {
      name: 'It Never Blinks', bpm: 160, bars: 16,
      step: function (s, bar, t, len, out) {
        var b = EYE_BASS[bar % 2][s], m = EYE_LEAD[bar % 4][s];
        if (b) note(out, 'sawtooth', b, t, len * 0.9, 0.09, 0.003, 850);
        if (s === 0) [54, 60, 66].forEach(function (n) { note(out, 'sawtooth', n, t, len * 15, 0.012, 0.3, 900); });
        if (m && bar % 8 > 1) { note(out, 'square', m, t, len * 1.6, 0.036, 0.004, 3000); note(echo, 'sine', m + 12, t, len, 0.016, 0.004); }
        if (s % 4 === 0) kick(out, t, 0.3);
        if (s % 8 === 4 || s === 15) hit(out, t, 0.1, 0.17, 2000, 0.8);
        hit(out, t, 0.025, s % 2 ? 0.016 : 0.036, 8200, 1.5);
      }
    },
    shrine: {
      name: 'Malevolent Shrine', bpm: 148, bars: 16,
      step: function (s, bar, t, len, out) {
        var b = SHRINE_BASS[bar % 2][s], m = SHRINE_LEAD[bar % 4][s];
        if (b) note(out, 'sawtooth', b, t, len * 1.1, 0.1, 0.003, 620);
        if (s === 0 && bar % 2 === 0) [50, 51, 57, 62].forEach(function (n) { note(out, 'sawtooth', n, t, len * 30, 0.014, 0.9, 700); });      // a choir that is slightly wrong
        if (m && bar % 8 > 1) { note(out, 'triangle', m, t, len * 2.2, 0.08, 0.003, 4200); note(out, 'square', m - 12, t, len * 1.8, 0.018, 0.006, 1500); note(echo, 'triangle', m, t, len, 0.02, 0.003); }
        if (s === 0 || s === 3 || s === 8 || s === 11) kick(out, t, s % 8 ? 0.24 : 0.38);
        if (s === 4 || s === 12 || (bar % 4 === 3 && s > 12)) hit(out, t, 0.16, 0.15, 520, 1);
        if (s === 0 && bar % 4 === 0) note(echo, 'sine', 38, t, len * 14, 0.16, 0.01);      // the temple bell
        if (s % 2 === 0) hit(out, t, 0.025, 0.03, 7400, 2);
      }
    }
  };
  var ORDER = Object.keys(TRACKS);

  function setup(ctx) {
    ac = ctx;
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    var d = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter();              // a shared echo for bells and melodies
    echo = ac.createGain(); d.delayTime.value = 0.38; fb.gain.value = 0.42; lp.type = 'lowpass'; lp.frequency.value = 2200;
    echo.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.3 | 0, ac.sampleRate);
    for (var a = noiseBuf.getChannelData(0), i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    Object.keys(TRACKS).forEach(function (k) {
      var g = ac.createGain(); g.gain.value = 0; g.connect(master);
      players[k] = { gain: g, pos: 0, next: 0, until: 0 };
    });
  }

  return {
    order: ORDER,
    name: function (k) { return TRACKS[k].name; },
    seconds: function (k) { return TRACKS[k].bars * 16 * 15 / TRACKS[k].bpm; },
    restart: function (k) { if (players[k]) { players[k].pos = 0; players[k].next = 0; } },
    tick: function (ctx, track, volume) {
      if (!ctx || ctx.state !== 'running') return;
      if (ac !== ctx) setup(ctx);
      var now = ac.currentTime, k;
      if (this.volume !== volume) { this.volume = volume; master.gain.setTargetAtTime(volume * 1.9, now, 0.15); }
      if (volume <= 0) { for (k in players) players[k].next = 0; return; }        // silent: schedule nothing
      if (track !== current) {
        if (current) { players[current].gain.gain.setTargetAtTime(0, now, FADE); players[current].until = now + FADE * 4; }
        var p = players[track];
        if (now > p.until) { p.pos = 0; p.next = 0; }                              // fully faded out: start from the top
        p.gain.gain.cancelScheduledValues(now); p.gain.gain.setTargetAtTime(1, now, /^(boss|watcher|trial|storm|shrine)$/.test(track) ? 0.2 : FADE);
        current = track;
      }
      for (k in players) {
        var q = players[k];
        if (k !== current && now > q.until) continue;
        if (q.next < now) q.next = now + 0.05;                                     // first note, or back from a pause
        while (q.next < now + AHEAD) {
          var len = 15 / TRACKS[k].bpm;
          TRACKS[k].step(q.pos % 16, q.pos >> 4, q.next, len, q.gain);
          q.pos = (q.pos + 1) % (16 * 96); q.next += len;
        }
      }
    },
    state: function () { return { track: current, notes: played, volume: this.volume, gains: Object.keys(players).map(function (k) { return k + ':' + players[k].gain.gain.value.toFixed(2); }) }; }
  };
};
