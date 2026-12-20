import { ROAD, laneCenter } from './config.js';

// A wave is a list of timed spawns decided up front. Beats are 3.4 s apart:
// gates on beats 0, 3 and 6 (the middle one recruits specialists), hordes between them, a boss at the end of some.
export const BEAT = 3.4;

export function bossFor(wave) {
  if (wave % 5 === 0) return 'mega';
  if (wave % 5 === 2 || wave % 5 === 4) return 'mini';
  return null;
}

export const hordeSize = (wave) => Math.min(42, 13 + Math.floor(wave * 2.6));

function hordeTypes(wave) {
  return [
    { type: 'grunt', weight: 10 },
    { type: 'runner', weight: wave >= 2 ? 2 + wave * 0.5 : 0 },
    { type: 'splitter', weight: wave >= 3 ? 1.5 + wave * 0.3 : 0 },
  ];
}

const FORMATIONS = {
  // A block marching down one or two lanes.
  column(rng, n) {
    const center = laneCenter(rng.int(0, ROAD.lanes - 1));
    return Array.from({ length: n }, (_, i) => ({
      x: center + ((i % 3) - 1) * 32 + rng.range(-6, 6),
      dz: Math.floor(i / 3) * 40,
    }));
  },
  // Wall to wall rows.
  wall(rng, n) {
    const perRow = 9;
    return Array.from({ length: n }, (_, i) => ({
      x: -172 + (i % perRow) * 43 + rng.range(-5, 5),
      dz: Math.floor(i / perRow) * 46,
    }));
  },
  // An arrowhead.
  wedge(rng, n) {
    const center = rng.range(-60, 60);
    return Array.from({ length: n }, (_, i) => {
      const rank = Math.ceil(i / 2);
      return { x: center + (i % 2 ? 1 : -1) * rank * 17, dz: rank * 26 };
    });
  },
  // Loose mob.
  mob(rng, n) {
    return Array.from({ length: n }, () => ({ x: rng.range(-170, 170), dz: rng.range(0, 260) }));
  },
};

export function buildWave(wave, rng) {
  const spawns = [];
  const add = (t, spawn) => spawns.push({ t, ...spawn });
  const clampX = (x) => Math.max(-ROAD.half + 18, Math.min(ROAD.half - 18, x));

  for (const beat of [0, 3, 6]) add(beat * BEAT, { kind: 'gates', recruit: beat === 3 });

  for (const beat of [1, 2, 4, 5, 7]) {
    const formation = FORMATIONS[rng.pick(Object.keys(FORMATIONS))];
    const type = rng.weighted(hordeTypes(wave)).type;
    const size = Math.ceil(hordeSize(wave) * (type === 'splitter' ? 0.5 : 1) * rng.range(0.8, 1.15));
    for (const spot of formation(rng, size)) {
      add(beat * BEAT, { kind: 'enemy', type, x: clampX(spot.x), z: ROAD.spawnZ + spot.dz });
    }
    if (wave >= 2 && rng.chance(Math.min(0.75, 0.22 + wave * 0.06))) {
      const brutes = 1 + Math.floor(wave / 5);
      for (let i = 0; i < brutes; i++) {
        add(beat * BEAT + 1.2, { kind: 'enemy', type: 'brute', x: laneCenter(rng.int(0, 3)), z: ROAD.spawnZ + i * 90 });
      }
    }
  }

  // Props: something explosive next to a horde, and one loot crate a wave.
  add(rng.pick([2, 5]) * BEAT + 0.5, { kind: 'enemy', type: 'tnt', x: laneCenter(rng.int(0, 3)), z: ROAD.spawnZ });
  if (wave >= 3) add(7 * BEAT + 0.5, { kind: 'enemy', type: 'tnt', x: laneCenter(rng.int(0, 3)), z: ROAD.spawnZ });
  add(rng.pick([1, 4]) * BEAT + 1.6, { kind: 'enemy', type: 'crate', x: laneCenter(rng.int(0, 3)), z: ROAD.spawnZ });

  const boss = bossFor(wave);
  if (boss) add(8.5 * BEAT, { kind: 'boss', type: boss, x: 0, z: ROAD.spawnZ });

  spawns.sort((a, b) => a.t - b.t);
  return { wave, boss, spawns, duration: (boss ? 8.6 : 8) * BEAT };
}
