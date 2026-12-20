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

// A dense, tightly packed river marching straight down a set of lanes (like
// the incoming enemy corridor in the mobile game ads).
function stampedeSpots(rng, n, xMin, xMax) {
  const span = xMax - xMin;
  const perRow = Math.max(3, Math.round(span / 26));
  const dx = span / Math.max(1, perRow - 1);
  return Array.from({ length: n }, (_, i) => ({
    x: xMin + (i % perRow) * dx + rng.range(-5, 5),
    dz: Math.floor(i / perRow) * 28 + rng.range(0, 8),
  }));
}

export function buildWave(wave, rng) {
  const spawns = [];
  const add = (t, spawn) => spawns.push({ t, ...spawn });
  const clampX = (x) => Math.max(-ROAD.half + 18, Math.min(ROAD.half - 18, x));

  for (const beat of [0, 3, 6]) add(beat * BEAT, { kind: 'gates', recruit: beat === 3 });

  const spawnRiver = (t, type, size, xMin, xMax, { brutes = 0 } = {}) => {
    for (const spot of stampedeSpots(rng, size, xMin, xMax)) {
      add(t, { kind: 'enemy', type, x: clampX(spot.x), z: ROAD.spawnZ + spot.dz, laneLock: true });
    }
    const mid = (xMin + xMax) / 2;
    for (let i = 0; i < brutes; i++) {
      const bx = brutes === 1 ? mid + rng.pick([-28, 28]) : mid + (i % 2 ? 36 : -36);
      add(t + 0.45 + i * 0.5, { kind: 'enemy', type: 'brute', x: clampX(bx), z: ROAD.spawnZ + 95 + i * 110, laneLock: true });
    }
  };

  for (const beat of [1, 2, 4, 5, 7]) {
    const type = rng.weighted(hordeTypes(wave)).type;
    const baseSize = Math.ceil(hordeSize(wave) * (type === 'splitter' ? 0.5 : 1) * rng.range(0.85, 1.15));

    // Beat 2: Side-lane Armored Vaults opposite a dense enemy corridor.
    if (beat === 2) {
      const vaultLane = rng.pick([0, 3]);
      const vaultCount = wave <= 2 ? 1 : wave <= 5 ? 2 : 3;
      for (let tier = 0; tier < vaultCount; tier++) {
        add(beat * BEAT, { kind: 'sideGate', style: 'vault', lane: vaultLane, z: ROAD.spawnZ + tier * 155, tier });
      }
      const [xMin, xMax] = vaultLane === 0 ? [18, 174] : [-174, -18];
      const brutes = wave >= 3 ? 1 + Math.floor(wave / 5) : 0;
      const riverScale = Math.min(1.3, 0.8 + 0.08 * (wave - 1));
      spawnRiver(beat * BEAT, type, Math.ceil(baseSize * riverScale), xMin, xMax, { brutes });
      continue;
    }

    // Beat 5: Wave 1 introduces the conveyor chain; Wave 2+ unleashes the full
    // "Fake Ad" Triple-Threat — conveyor chain on one edge, massive enemy
    // stampede + Brute down the center, armored vaults on the other edge.
    if (beat === 5) {
      const chainLane = rng.pick([0, 3]);
      const vaultLane = chainLane === 0 ? 3 : 0;
      const chainCount = Math.min(10, 4 + wave);
      add(beat * BEAT, { kind: 'sideGate', style: 'chain', lane: chainLane, z: ROAD.spawnZ, count: chainCount, gap: 52 });
      if (wave >= 2) {
        const vaultCount = wave <= 2 ? 1 : wave <= 4 ? 2 : 3;
        for (let tier = 0; tier < vaultCount; tier++) {
          add(beat * BEAT, { kind: 'sideGate', style: 'vault', lane: vaultLane, z: ROAD.spawnZ + 36 + tier * 155, tier });
        }
      }
      const brutes = wave >= 2 ? 1 + Math.floor(wave / 4) : 0;
      const [xMin, xMax] = wave === 1 ? (chainLane === 0 ? [18, 174] : [-174, -18]) : [-84, 84];
      const riverScale = Math.min(1.4, 0.85 + 0.1 * (wave - 1));
      spawnRiver(beat * BEAT, type, Math.ceil(baseSize * riverScale), xMin, xMax, { brutes });
      continue;
    }

    // Beat 7 (Wave 4+): Escalating ridiculousness — double-flank vaults or mega conveyor rush.
    if (beat === 7 && wave >= 4) {
      if (rng.chance(0.55)) {
        const vaultCount = wave >= 7 ? 3 : 2;
        for (const lane of [0, 3]) {
          for (let tier = 0; tier < vaultCount; tier++) {
            add(beat * BEAT, { kind: 'sideGate', style: 'vault', lane, z: ROAD.spawnZ + tier * 155, tier });
          }
        }
        spawnRiver(beat * BEAT, type, Math.ceil(baseSize * 1.35), -82, 82, { brutes: 1 + Math.floor(wave / 4) });
      } else {
        const chainLane = rng.pick([0, 3]);
        const chainCount = Math.min(12, 5 + wave);
        add(beat * BEAT, { kind: 'sideGate', style: 'chain', lane: chainLane, z: ROAD.spawnZ, count: chainCount, gap: 50 });
        const [xMin, xMax] = chainLane === 0 ? [18, 174] : [-174, -18];
        spawnRiver(beat * BEAT, type, Math.ceil(baseSize * 1.25), xMin, xMax, { brutes: 1 + Math.floor(wave / 4) });
      }
      continue;
    }

    const formation = FORMATIONS[rng.pick(Object.keys(FORMATIONS))];
    for (const spot of formation(rng, baseSize)) {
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
  add(rng.pick([2, 5]) * BEAT + 0.5, { kind: 'enemy', type: 'tnt', x: laneCenter(rng.pick([1, 2])), z: ROAD.spawnZ });
  if (wave >= 3) add(7 * BEAT + 0.5, { kind: 'enemy', type: 'tnt', x: laneCenter(rng.pick([1, 2])), z: ROAD.spawnZ });
  add(rng.pick([1, 4]) * BEAT + 1.6, { kind: 'enemy', type: 'crate', x: laneCenter(rng.int(0, 3)), z: ROAD.spawnZ });

  const boss = bossFor(wave);
  if (boss) add(8.5 * BEAT, { kind: 'boss', type: boss, x: 0, z: ROAD.spawnZ });

  spawns.sort((a, b) => a.t - b.t);
  return { wave, boss, spawns, duration: (boss ? 8.6 : 8) * BEAT };
}
