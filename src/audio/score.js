import { createRng } from '../sim/rng.js';

// The soundtrack as data: funk-jazz changes in D minor over a straight-ahead
// kick. barEvents() returns the notes of one bar and knows nothing about sound,
// so it can be tested and replayed. music.js plays it.
//
// The band is the squad. A run opens with little more than kick and bass, a
// bigger crowd fills out the groove, and every class brings its instrument:
//
//   guard      the big backbeat, claps and tom fills
//   medic      electric piano
//   sniper     clav
//   grenadier  brass stabs
//   sax        the tune and the solos; a second one plays harmony
//   mech       arpeggios and a growling second bass
//
// Lose the last of a class and its part goes with them.

export const BPM = 120;
export const BOSS_BPM = 132;
export const SWING = 0.16; // how late the off 16ths fall, in 16ths

// root: bass note. comp: keys voicing. scale: pitch classes a solo may use.
const DORIAN = [2, 4, 5, 7, 9, 11, 0];
const AEOLIAN = [2, 4, 5, 7, 9, 10, 0];
const ALTERED = [9, 10, 0, 1, 4, 5, 7];
export const CHORDS = {
  Dm9: { root: 38, sev: 10, comp: [53, 57, 60, 64], scale: DORIAN },
  G13: { root: 31, sev: 10, comp: [53, 59, 64, 69], scale: DORIAN },
  Bbmaj9: { root: 34, sev: 11, comp: [50, 57, 60, 65], scale: AEOLIAN },
  'A7#9': { root: 33, sev: 10, comp: [55, 61, 65, 72], scale: ALTERED },
  Gm9: { root: 31, sev: 10, comp: [53, 58, 62, 69], scale: AEOLIAN },
  C13: { root: 36, sev: 10, comp: [52, 58, 62, 69], scale: AEOLIAN },
  Fmaj9: { root: 29, sev: 11, comp: [52, 57, 60, 67], scale: AEOLIAN },
  'Em7b5': { root: 28, sev: 10, comp: [55, 58, 62, 64], scale: AEOLIAN },
  'D7#9': { root: 38, sev: 10, comp: [54, 60, 65, 69], scale: [2, 5, 6, 7, 9, 0] },
  Ebmaj7: { root: 39, sev: 11, comp: [55, 58, 62, 69], scale: [3, 5, 7, 9, 10, 0, 2] },
  Ab13: { root: 32, sev: 10, comp: [54, 60, 65, 70], scale: [8, 10, 0, 2, 3, 5, 6] },
};

// Melody notes are [step, midi, length in steps].
const SECTIONS = {
  groove: {
    chords: ['Dm9', 'G13', 'Dm9', 'G13', 'Bbmaj9', 'A7#9', 'Dm9', 'A7#9'], bass: 'funk',
    tune: [
      [[0, 74, 3], [3, 72, 1], [4, 74, 2], [6, 77, 1], [7, 79, 3], [10, 81, 2], [12, 79, 1], [14, 77, 2]],
      [[0, 76, 3], [3, 74, 1], [4, 71, 2], [6, 74, 6], [14, 72, 1], [15, 73, 1]],
      [[0, 74, 3], [3, 72, 1], [4, 74, 2], [6, 77, 1], [7, 79, 3], [10, 81, 1], [11, 84, 3], [14, 81, 2]],
      [[0, 83, 3], [3, 81, 1], [4, 79, 2], [6, 76, 6], [14, 74, 1], [15, 76, 1]],
      [[0, 77, 2], [3, 81, 1], [6, 84, 2], [8, 86, 4], [13, 84, 1], [14, 81, 2]],
      [[0, 85, 3], [3, 84, 1], [4, 81, 2], [6, 79, 2], [8, 76, 3], [12, 73, 2], [14, 76, 2]],
      [[0, 74, 4], [6, 69, 1], [7, 72, 1], [8, 74, 2], [11, 77, 1], [12, 80, 1], [13, 79, 1], [14, 77, 2]],
      [[0, 74, 2], [3, 74, 1], [6, 73, 5]],
    ],
  },
  lift: {
    chords: ['Gm9', 'C13', 'Fmaj9', 'Bbmaj9', 'Em7b5', 'A7#9', 'Dm9', 'D7#9'], bass: 'disco',
    tune: [
      [[0, 82, 6], [6, 81, 1], [7, 79, 1], [8, 77, 4], [12, 79, 4]],
      [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 74, 4]],
      [[0, 79, 6], [6, 77, 1], [7, 76, 1], [8, 72, 7]],
      [[0, 77, 3], [3, 81, 3], [6, 84, 2], [8, 86, 7]],
      [[0, 86, 4], [4, 82, 2], [6, 79, 2], [8, 76, 7]],
      [[0, 85, 3], [3, 81, 3], [6, 79, 2], [8, 76, 4], [12, 73, 4]],
      [[0, 74, 7], [8, 77, 2], [10, 79, 2], [12, 81, 4]],
      [[0, 84, 3], [3, 81, 3], [6, 78, 6], [13, 77, 1], [14, 74, 2]],
    ],
  },
  solo: { chords: ['Dm9', 'G13', 'Dm9', 'G13', 'Gm9', 'C13', 'Bbmaj9', 'A7#9'], bass: 'funk', tune: null },
  boss: { chords: ['Dm9', 'Ebmaj7', 'Dm9', 'Ab13', 'Dm9', 'Ebmaj7', 'Ab13', 'A7#9'], bass: 'drive', tune: null },
};
const FORM = ['groove', 'solo', 'lift', 'groove', 'solo', 'lift'];

// [step, interval, length, velocity]. 's' is the chord's seventh, 'n' leads
// into the next root from a half step away.
const BASS = {
  easy: [
    [[0, 0, 3, 1], [6, 12, 1, 0.6], [8, 0, 2, 0.8], [11, 's', 1, 0.6], [14, 'n', 2, 0.7]],
    [[0, 0, 3, 1], [6, 0, 1, 0.6], [7, 12, 1, 0.6], [10, 7, 2, 0.7], [14, 'n', 2, 0.7]],
  ],
  funk: [
    [[0, 0, 2, 1], [3, 12, 1, 0.8], [5, 0, 1, 0.5], [6, 0, 1, 0.9], [7, 's', 1, 0.7], [10, 7, 1, 0.8], [11, 's', 1, 0.8], [12, 12, 1, 0.95], [14, 'n', 2, 0.8]],
    [[0, 0, 2, 1], [2, 12, 1, 0.6], [3, 0, 1, 0.6], [6, 's', 1, 0.8], [7, 12, 2, 0.9], [10, 0, 1, 0.8], [11, 3, 1, 0.6], [12, 5, 1, 0.8], [13, 6, 1, 0.7], [14, 7, 1, 0.8], [15, 'n', 1, 0.8]],
  ],
  disco: [
    [[0, 0, 1, 1], [2, 12, 1, 0.8], [4, 0, 1, 0.9], [6, 12, 1, 0.8], [7, 12, 1, 0.5], [8, 0, 1, 1], [10, 12, 1, 0.8], [12, 7, 1, 0.9], [14, 12, 1, 0.8], [15, 'n', 1, 0.7]],
  ],
  drive: [
    Array.from({ length: 16 }, (_, i) => [i, i % 8 === 7 ? 12 : i % 8 === 4 ? 's' : 0, 1, i % 4 === 0 ? 1 : 0.7]),
  ],
};
const COMP = [[3, 6, 10], [2, 3, 7, 10, 13], [3, 7, 11, 14], [0, 3, 10, 13]];
const LICKS = [
  [0, 2, 3, 5, 6, 8, 11, 12], [0, 3, 4, 6, 7, 10, 11, 14], [2, 3, 4, 6, 8, 9, 10, 11, 14], [0, 1, 2, 3, 6, 10, 12, 13, 14, 15], [3, 6, 8, 11, 14],
];

// The tide only decides whether the aliens get to play.
export const moodOf = (tide) => (tide < -0.35 ? 'low' : 'fine');

// How far the crowd has filled out the groove: 0 bare, 1 funky, 2 full.
export const crowdOf = (squad) => (squad < 18 ? 0 : squad < 70 ? 1 : 2);
export const bandOf = (p) => ({ crowd: crowdOf(p.squad), ...p.troops });

// What a class plays the moment it joins: [step, instrument, notes, length, velocity].
export const ENTRANCE = {
  guard: [[0, 'tom', [50], 1, 0.8], [1, 'snare', [], 1, 0.6], [2, 'tom', [50], 1, 0.9], [3, 'snare', [], 1, 0.8], [4, 'clap', [], 1, 1], [4, 'crash', [], 1, 0.8]],
  medic: [[0, 'keys', [62], 2, 0.8], [1, 'keys', [65], 2, 0.8], [2, 'keys', [69], 2, 0.9], [3, 'keys', [72], 2, 0.9], [4, 'keys', [76], 6, 1]],
  sniper: [[0, 'clav', [62, 65], 1, 1], [1, 'clav', [62, 65], 1, 0.6], [3, 'clav', [65, 69], 1, 1], [4, 'clav', [69, 72], 1, 0.8], [6, 'clav', [74, 77], 1, 1]],
  grenadier: [[0, 'brass', [57, 62, 65], 1, 1], [2, 'brass', [60, 65, 69], 1, 1], [4, 'brass', [65, 69, 74], 5, 1]],
  sax: [[0, 'sax', [69], 1, 0.9], [1, 'sax', [72], 1, 0.9], [2, 'sax', [74], 1, 0.9], [3, 'sax', [77], 1, 0.95], [4, 'sax', [79], 1, 0.95], [5, 'sax', [80], 1, 0.95], [6, 'sax', [81], 7, 1]],
  mech: [[0, 'growl', [38], 2, 1], [2, 'growl', [33], 2, 1], [4, 'growl', [26], 6, 1], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, 'arp', [62 + [0, 3, 7, 10, 12, 15, 19, 24][i]], 1, 1])],
};

function solo(events, inst, bar, chord, seed, vel) {
  // Two-bar phrases share one rhythm, which is what makes noodling sound meant.
  const phrase = createRng(seed * 977 + (bar >> 1) * 31);
  const lick = phrase.pick(LICKS);
  const rng = createRng(seed * 977 + bar * 131 + 7);
  const notes = [];
  for (let m = 69; m <= 91; m++) if (chord.scale.includes(m % 12)) notes.push(m);
  const tones = chord.comp.map((m) => m % 12);
  let i = Math.floor(notes.length * rng.range(0.25, 0.6));
  let dir = bar % 2 ? -1 : 1;
  lick.forEach((step, j) => {
    i += dir * rng.int(1, 2);
    if (i >= notes.length - 1 || i <= 0 || rng.chance(0.2)) dir = -dir;
    i = Math.max(0, Math.min(notes.length - 1, i));
    // land on a chord tone on the strong beats
    if (step % 8 === 0) for (const d of [0, 1, -1, 2]) if (tones.includes((notes[i + d] ?? -1) % 12)) { i += d; break; }
    const next = lick[j + 1] ?? 16;
    events.push({ step, inst, notes: [notes[i]], len: Math.min(next - step, 4) * 0.92, vel: vel * rng.range(0.8, 1) });
  });
}

// One bar of music. `bar` counts up from the start of the run.
export function barEvents({ bar, band = {}, mood = 'fine', boss = false, seed = 1 }) {
  const { crowd = 0, guard = 0, medic = 0, sniper = 0, grenadier = 0, sax = 0, mech = 0 } = band;
  const events = [];
  const add = (step, inst, notes, len, vel) => events.push({ step, inst, notes, len, vel: Math.min(1, vel) });
  const name = boss ? 'boss' : FORM[(bar >> 3) % FORM.length];
  const section = SECTIONS[name];
  const i = bar % 8;
  const chord = CHORDS[section.chords[i]];
  const next = CHORDS[section.chords[(i + 1) % 8]];
  const rng = createRng(seed + bar * 7919);
  const fill = guard && (i === 7 || (i === 3 && rng.chance(0.5)));
  // a second and third recruit play a little harder than the first
  const more = (n) => Math.min(0.2, (n - 1) * 0.05);

  // the rhythm section is always there
  for (const s of [0, 4, 8, 12]) add(s, 'kick', [], 1, crowd ? 1 : 0.8);
  for (const s of [4, 12]) add(s, 'snare', [], 1, guard ? 1 : crowd ? 0.6 : 0.4);
  for (let s = 0; s < 16; s += crowd ? 1 : 2) {
    if (crowd && s % 4 === 2) add(s, 'open', [], 1, crowd > 1 ? 0.75 : 0.5);
    else add(s, 'hat', [], 1, s % 2 ? 0.3 : 0.5);
  }
  if (crowd && i === 0 && bar > 0) add(0, 'crash', [], 1, 0.6);
  const lines = BASS[boss ? 'drive' : crowd ? section.bass : 'easy'];
  for (const [s, iv, len, vel] of lines[bar % lines.length]) {
    const note = iv === 'n' ? next.root + (rng.chance(0.5) ? -1 : 1) : chord.root + (iv === 's' ? chord.sev : iv);
    add(s, 'bass', [note], len * 0.9, vel);
  }
  // a soft chord, so there is a song from the first bar
  if (!medic) add(0, 'keys', chord.comp, 6, 0.4);

  if (guard) {
    for (const s of bar % 2 ? [7, 10] : [11]) add(s, 'kick', [], 1, 0.55);
    for (const s of bar % 2 ? [7, 9, 15] : [6, 9]) add(s, 'snare', [], 1, 0.22);
    for (const s of [4, 12]) add(s, 'clap', [], 1, 0.7 + more(guard));
    if (fill) for (const [s, v] of [[10, 0.5], [11, 0.6], [13, 0.7], [14, 0.85], [15, 1]]) add(s, s % 3 === 1 ? 'tom' : 'snare', [], 1, v);
  }
  if (medic) {
    add(0, 'keys', chord.comp, name === 'lift' ? 9 : 5, 0.75 + more(medic));
    for (const s of bar % 2 ? [7, 13] : [10]) add(s, 'keys', chord.comp.slice(1), 2, 0.6 + more(medic));
  }
  if (sniper) for (const s of COMP[(bar + (bar >> 2)) % COMP.length]) add(s, 'clav', chord.comp.slice(0, 3), 0.8, rng.range(0.6, 0.9) + more(sniper));
  if (grenadier) {
    const hits = boss ? [[0, 1], [3, 0.8], [6, 0.9], [10, 0.7]] : bar % 2 ? [[0, 0.8], [3, 0.65], [14, 0.8]] : i % 4 === 2 ? [[6, 0.6], [8, 0.8]] : [];
    for (const [s, v] of hits) add(s, 'brass', chord.comp.slice(1), s === 8 ? 3 : 1, v + more(grenadier));
  }
  if (mech) {
    const ladder = [...chord.comp, chord.comp[1] + 12, chord.comp[2] + 12];
    for (let s = 0; s < 16; s++) add(s, 'arp', [ladder[[0, 2, 4, 1, 3, 5, 2, 4][s % 8]] + 12], 0.8, s % 4 === 0 ? 0.9 : 0.55);
    for (const s of [2, 6, 10, 14]) add(s, 'growl', [chord.root], 1.4, 0.7 + more(mech));
  }

  // Who has the tune: the sax as soon as there is one. Until then a big crowd
  // gets a quiet synth to hum along to.
  const tune = section.tune?.[i];
  if (sax) {
    if (tune) {
      for (const [s, n, len] of tune) {
        add(s, 'sax', [n], len * 0.95, 0.9);
        if (sax > 1) {
          // the second horn takes the nearest chord tone at least a third below
          const under = [3, 4, 5, 6, 7].map((d) => n - d).find((m) => chord.comp.some((c) => (c - m) % 12 === 0));
          if (under) add(s, 'sax', [under], len * 0.9, 0.5 + more(sax));
        }
      }
    } else solo(events, 'sax', bar, chord, seed, 0.95);
  } else if (tune && crowd > 1) {
    for (const [s, n, len] of tune) add(s, 'lead', [n], len * 0.95, 0.5);
  } else if (boss) solo(events, 'lead', bar, chord, seed, 0.6);

  if (mood === 'low') {
    // the aliens have taken over the theremin
    const t = createRng(seed + (bar >> 1) * 53);
    add(0, 'alien', [chord.comp[t.int(1, 3)] + 24], 7, 0.6);
    add(8, 'alien', [chord.comp[t.int(0, 3)] + 24], 7.5, 0.6);
  }
  return events;
}
