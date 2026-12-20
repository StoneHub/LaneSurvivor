import { ROAD, laneCenter, laneOf, squadRadius } from './config.js';
import { gateValue, isBlue, isMaxed } from './gates.js';
import { findBoss } from './world.js';

// A decent, beatable player. It drives the title screen, the balance tests and
// the screenshot script. It reads only what a person could see on screen.

function gateWorth(gate, w) {
  const squad = w.player.squad;
  // Assume some of the remaining approach is spent shooting the gate.
  const v = gateValue(gate);
  if (gate.kind === 'add') return v > 0 ? v + 4 : v * 0.6;
  if (gate.kind === 'recruit') return 11 + (gate.troop === 'mech' ? 8 : 0);
  if (gate.kind === 'mul') return squad * (v - 1) + 5;
  if (gate.kind === 'rate') return (v - 1) * 10 + 2;
  return isBlue(gate) ? 16 : 9;
}

export function botTarget(w) {
  const p = w.player;
  const slam = w.slams[0];
  if (slam && slam.delay - slam.t < 0.95) {
    const safe = [0, 1, 2, 3].filter((l) => !slam.lanes.includes(l));
    safe.sort((a, b) => Math.abs(laneCenter(a) - p.x) - Math.abs(laneCenter(b) - p.x));
    if (slam.lanes.includes(laneOf(p.x)) || safe.length) return laneCenter(safe[0]);
  }

  const row = w.gates.filter((r) => r.z > 0).sort((a, b) => a.z - b.z)[0];
  const reach = squadRadius(p.squad);
  const threat = w.enemies
    .filter((e) => e.z > 0 && e.z < 420 && !e.def.prop)
    .sort((a, b) => a.z - b.z)[0];
  if (row && row.z < 760 && !(threat && threat.z < 170 && row.z > 260)) {
    const [l, r] = row.pair;
    const side = gateWorth(l, w) >= gateWorth(r, w) ? -1 : 1;
    const gate = side < 0 ? l : r;
    // Stay on the chosen half, and lean toward a threat inside it.
    const lean = threat && Math.sign(threat.x) === side && isMaxed(gate) ? threat.x : side * 100;
    return Math.max(Math.min(lean, side < 0 ? -30 : 168), side < 0 ? -168 : 30);
  }

  const loot = w.pickups.find((k) => k.z < 420 && k.z > 0);
  if (loot && !(threat && threat.z < 200)) return loot.x;
  const boss = findBoss(w);
  if (threat && (!boss || threat.z < 300)) return threat.x;
  if (boss && boss.z < ROAD.spawnZ) return boss.x;
  const next = w.enemies.filter((e) => e.z > 0).sort((a, b) => a.z - b.z)[0];
  return next ? next.x : p.x * (1 - reach / 1000);
}

const PRIORITY = [
  'evolve', 'troop:mech', 'tuneup', 'twin', 'troop:grenadier', 'troop:sniper', 'damage', 'trigger', 'crit', 'troop:guard', 'troop:medic', 'troop:sax', 'boom', 'shield', 'drone', 'pierce', 'medic', 'recruits', 'hacker', 'combo', 'magnet',
];

export function botPick(w) {
  let best = 0;
  w.draft.forEach((card, i) => {
    const rank = (c) => PRIORITY.indexOf(c.id) - (c.hint && !c.troop ? 8 : 0);
    if (rank(card) < rank(w.draft[best])) best = i;
  });
  return best;
}

// Re-decides every `react` seconds of sim time, so a bot run depends only on
// its seed and not on the frame rate it was watched at.
export function createPilot(react = 0.14) {
  let next = 0;
  let x = 0;
  return (w) => {
    if (w.time >= next) {
      next = w.time + react;
      x = botTarget(w);
    }
    return x;
  };
}
