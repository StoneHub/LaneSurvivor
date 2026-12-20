// World units: x runs across the road (0 is the centre), z runs away from the
// squad (0 is the squad, SPAWN_Z is the horizon). Seconds everywhere.
export const STEP = 1 / 120;

export const ROAD = {
  half: 200,
  lanes: 4,
  laneWidth: 100,
  spawnZ: 1400,
  despawnZ: -160,
  scroll: 170,
};

export const PLAYER = {
  startSquad: 8,
  maxSquad: 999,
  maxSpeed: 1150,
  follow: 22, // how hard the squad chases its target x
  edge: 150, // furthest the squad centre may go from the middle
  baseDps: 62,
  bulletSpeed: 1500,
  bulletRange: 1180,
  reviveSquad: 15,
  reviveInvuln: 2.5,
};

export const COMBO = {
  window: 2.4,
  tiers: [
    { at: 10, name: 'NICE!' },
    { at: 25, name: 'SPICY!' },
    { at: 50, name: 'UNHINGED!' },
    { at: 100, name: 'ILLEGAL!' },
    { at: 200, name: 'GODLIKE!' },
    { at: 400, name: 'SLOP LORD!' },
  ],
};

export const ENEMIES = {
  grunt: { hp: 13, speed: 45, radius: 17, bite: 1, home: 60, score: 10, gem: 1 },
  runner: { hp: 9, speed: 190, radius: 14, bite: 1, home: 110, score: 15, gem: 1 },
  splitter: { hp: 32, speed: 35, radius: 23, bite: 2, home: 50, score: 25, gem: 2 },
  brute: { hp: 190, speed: 5, radius: 34, bite: 5, home: 40, score: 80, gem: 6 },
  tnt: { hp: 60, speed: 0, radius: 22, bite: 3, home: 0, score: 20, gem: 0, prop: true },
  crate: { hp: 85, speed: 0, radius: 24, bite: 1, home: 0, score: 40, gem: 0, prop: true },
  mini: { hp: 1500, speed: 90, radius: 62, bite: 4, home: 0, score: 1500, gem: 30, boss: true, stopZ: 520 },
  mega: { hp: 3100, speed: 70, radius: 92, bite: 8, home: 0, score: 5000, gem: 60, boss: true, stopZ: 560 },
};

export const LIMITS = { enemies: 170, bullets: 260, gems: 140 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export { clamp };

export const laneCenter = (lane) => -ROAD.half + ROAD.laneWidth * (lane + 0.5);
export const laneOf = (x) =>
  clamp(Math.floor((x + ROAD.half) / ROAD.laneWidth), 0, ROAD.lanes - 1);

// One tap of a key: the next lane centre in that direction. A squad that sits
// between lanes (after a drag) goes to the nearest centre on that side first.
export function laneStep(x, dir) {
  const centers = Array.from({ length: ROAD.lanes }, (_, i) => laneCenter(i));
  const ahead = centers.filter((c) => (dir > 0 ? c > x + 8 : c < x - 8));
  if (!ahead.length) return dir > 0 ? centers[centers.length - 1] : centers[0];
  return dir > 0 ? ahead[0] : ahead[ahead.length - 1];
}

// Radius of the squad blob. It saturates so a 900-strong squad still fits.
export const squadRadius = (squad) => Math.min(62, 12 + 6.2 * Math.sqrt(Math.max(1, squad)));

// Firepower grows slower than head count; ×2 gates would otherwise end the game.
export const squadPower = (squad) => Math.pow(Math.max(1, squad) / PLAYER.startSquad, 0.55);

// Big squads fire more, thinner streams. Total damage per volley is unchanged.
export const squadStreams = (squad) => Math.min(4, Math.floor(squad / 25));

// Exponential on purpose: upgrades add up, so every run ends eventually.
export const enemyHpScale = (wave) => 1.2 * 1.67 ** (wave - 1);
export const enemySpeedScale = (wave) => Math.min(1.8, 1 + 0.045 * (wave - 1));

// Squad lost to one bite: a flat part that hurts small squads, plus a share of
// the squad so a 300-strong blob still has to respect a horde.
export const biteDamage = (bite, wave, squad) =>
  Math.max(1, Math.round(bite * (1 + 0.28 * (wave - 1)) + squad * 0.02 * bite));
export const xpForLevel = (level) => Math.round(13 + 12 * (level - 1) + 2.4 * (level - 1) ** 2);
export const comboMultiplier = (combo) => 1 + Math.min(9, Math.floor(combo / 10) * 0.5);
export const comboTier = (combo) => {
  let tier = -1;
  COMBO.tiers.forEach((t, i) => {
    if (combo >= t.at) tier = i;
  });
  return tier;
};
