import {
  ROAD, PLAYER, ENEMIES, LIMITS, clamp, laneCenter, laneOf, squadRadius, squadPower, squadStreams,
  enemyHpScale, enemySpeedScale, biteDamage, xpForLevel, comboMultiplier, comboTier,
} from './config.js';
import { createRng } from './rng.js';
import { buildWave } from './waves.js';
import { weaponProfile, MAX_WEAPON_LEVEL } from './weapons.js';
import {
  rollGatePair, rollSideVault, rollChainGates, chargeGate, gateLabel, gateValue, isBlue, isMaxed,
  squadAfterGate, weaponAfterGate, RATE_BUFF_SECONDS,
} from './gates.js';
import { deriveStats, draftCards, recruitsFor } from './upgrades.js';
import { TROOPS, noTroops, setSquad, enlist, pickTroop, troopStats } from './troops.js';
import { painFrom, stepTide } from './tide.js';

// The whole game as plain data plus stepWorld(). No DOM, no clock, no
// Math.random. The renderer reads this state; w.events tells it what to celebrate.

export function createWorld({ seed = 1, wave = 1 } = {}) {
  const w = {
    seed,
    rng: createRng(seed),
    phase: 'playing', // playing | draft | over
    time: 0,
    distance: 0,
    wave: wave - 1,
    script: null,
    scriptT: 0,
    cursor: 0,
    breather: 0, // quiet seconds after a boss, to enjoy it and grab the loot
    nextId: 1,
    player: {
      x: 0, targetX: 0, vx: 0,
      squad: PLAYER.startSquad,
      weapon: { id: 'blaster', level: 1, evolved: false },
      upgrades: {},
      troops: noTroops(),
      block: 0, // bites the guards can still soak up
      troopT: { sniper: 0.6, grenadier: 1, mech: 0, medic: 0 },
      fireT: 0.4, droneT: 0, regenT: 0, shieldT: 0, shield: 0,
      invuln: 0, rateMul: 1, rateT: 0,
    },
    stats: deriveStats({}),
    level: 1, xp: 0, xpNeed: xpForLevel(1),
    draft: null, pendingDrafts: 0, rerolls: 1,
    score: 0, combo: 0, comboT: 0,
    revives: 1,
    cause: '', // what finished the squad off
    enemies: [], bullets: [], gates: [], sideGates: [], gems: [], pickups: [], orbs: [], slams: [], lobs: [],
    tide: 0, pain: 0, // the state of the war, for the show only
    beam: null, beamPulse: 0,
    events: [],
    run: { kills: 0, bestCombo: 0, gates: 0, gems: 0, bosses: 0, peakSquad: PLAYER.startSquad, damage: 0 },
  };
  startWave(w);
  return w;
}

const emit = (w, type, data) => w.events.push({ type, ...data });

function startWave(w) {
  w.wave += 1;
  w.script = buildWave(w.wave, w.rng);
  w.scriptT = 0;
  w.cursor = 0;
  emit(w, 'wave', { wave: w.wave, boss: w.script.boss });
}

export const findBoss = (w) => w.enemies.find((e) => e.def.boss) ?? null;

// ---------------------------------------------------------------- spawning

export function spawnEnemy(w, type, x, z, opts = {}) {
  const def = ENEMIES[type];
  if (!def.boss && w.enemies.length >= LIMITS.enemies) return null;
  const hp = def.hp * enemyHpScale(w.wave);
  const e = {
    id: w.nextId++, type, def, x, z, hp, maxHp: hp, r: def.radius,
    offset: w.rng.range(-1, 1), biteT: 0, flash: 0, age: w.rng.range(0, 6),
    laneLock: !!opts.laneLock, dead: false,
  };
  if (def.boss) Object.assign(e, { attackT: 2.2, attackN: 0, fightT: 0 });
  w.enemies.push(e);
  return e;
}

export function spawnSideGate(w, { style, lane, z, gate, armor = 0, gold = false }) {
  const sg = {
    id: w.nextId++,
    style,
    lane,
    x: laneCenter(lane),
    halfW: ROAD.laneWidth * 0.46,
    z,
    gate,
    armor,
    maxArmor: armor,
    flash: 0,
    gold,
    done: false,
  };
  w.sideGates.push(sg);
  return sg;
}

function runScript(w, dt) {
  w.scriptT += dt;
  w.breather = Math.max(0, w.breather - dt);
  const { spawns, duration } = w.script;
  while (w.cursor < spawns.length && spawns[w.cursor].t <= w.scriptT) {
    const s = spawns[w.cursor++];
    if (s.kind === 'gates') {
      const pair = rollGatePair(w.rng, { wave: w.wave, weapon: w.player.weapon, squad: w.player.squad, troops: w.player.troops, recruit: s.recruit });
      w.gates.push({ id: w.nextId++, z: ROAD.spawnZ, pair });
    } else if (s.kind === 'sideGate') {
      const ctx = { wave: w.wave, weapon: w.player.weapon, squad: w.player.squad, troops: w.player.troops };
      if (s.style === 'vault') {
        const rolled = rollSideVault(w.rng, { ...ctx, tier: s.tier ?? 0 });
        spawnSideGate(w, { style: 'vault', lane: s.lane, z: s.z, ...rolled });
      } else {
        const items = rollChainGates(w.rng, { ...ctx, count: s.count });
        items.forEach((item, i) => {
          spawnSideGate(w, { style: 'chain', lane: s.lane, z: s.z + i * s.gap, gate: item.gate, gold: item.gold });
        });
      }
    } else {
      spawnEnemy(w, s.type, s.x, s.z, { laneLock: s.laneLock });
      if (s.kind === 'boss') emit(w, 'bossSpawn', { boss: s.type });
    }
  }
  // The next wave waits for the boss, but not for stragglers.
  if (w.scriptT >= duration && w.cursor >= spawns.length && !findBoss(w) && !w.breather) startWave(w);
}

// ---------------------------------------------------------------- damage

function hitEnemy(w, e, amount, { crit = false, quiet = false } = {}) {
  if (e.dead) return;
  const dealt = Math.min(amount, e.hp);
  e.hp -= amount;
  e.flash = 0.09;
  w.run.damage += dealt;
  emit(w, 'hit', { id: e.id, x: e.x, z: e.z, r: e.r, dmg: amount, crit, quiet, boss: !!e.def.boss });
  if (e.hp <= 0) killEnemy(w, e);
}

function rollDamage(w, base) {
  const crit = w.rng.chance(w.stats.critChance);
  return { dmg: crit ? base * w.stats.critMul : base, crit };
}

function killEnemy(w, e) {
  if (e.dead) return;
  e.dead = true;
  const { def } = e;
  w.run.kills += 1;
  const tierBefore = comboTier(w.combo);
  w.combo += 1;
  w.comboT = w.stats.comboWindow + troopStats(w.player).comboWindow;
  w.run.bestCombo = Math.max(w.run.bestCombo, w.combo);
  if (comboTier(w.combo) > tierBefore) emit(w, 'comboTier', { tier: comboTier(w.combo), combo: w.combo });
  w.score += Math.round(def.score * comboMultiplier(w.combo) * (1 + 0.1 * (w.wave - 1)));
  emit(w, 'kill', { id: e.id, enemy: e.type, x: e.x, z: e.z, r: e.r });

  dropGems(w, e.x, e.z, def.gem);
  if (e.type === 'splitter') {
    for (const side of [-1, 1]) spawnEnemy(w, 'runner', clamp(e.x + side * 22, -180, 180), e.z + 10);
  }
  if (e.type === 'crate') {
    w.pickups.push({ id: w.nextId++, x: e.x, z: e.z, kind: w.rng.pick(['magnet', 'nuke', 'overdrive', 'recruits']) });
  }
  if (e.type === 'tnt') explode(w, e.x, e.z, 150, ENEMIES.grunt.hp * 7 * enemyHpScale(w.wave), 'tnt');
  else if (!def.boss && w.stats.boomChance > 0 && w.rng.chance(w.stats.boomChance)) {
    explode(w, e.x, e.z, 85, ENEMIES.grunt.hp * 1.6 * enemyHpScale(w.wave), 'boom');
  }
  if (def.boss) {
    w.run.bosses += 1;
    w.slams = [];
    w.orbs = [];
    w.breather = 1.8;
    emit(w, 'bossDie', { boss: e.type, x: e.x, z: e.z, r: e.r });
    // Its minions go down with it.
    for (const other of w.enemies) if (!other.dead && !other.def.boss && other.z > 0) killEnemy(w, other);
    w.pickups.push({ id: w.nextId++, x: 0, z: e.z - 60, kind: 'magnet' });
  }
}

// Chains are safe: killEnemy marks the enemy dead before it can explode again.
export function explode(w, x, z, radius, dmg, kind) {
  emit(w, 'explode', { x, z, radius, kind });
  for (const e of w.enemies.slice()) {
    if (e.dead) continue;
    if (Math.hypot(e.x - x, (e.z - z) * 0.8) <= radius + e.r) hitEnemy(w, e, dmg, { quiet: true });
  }
}

function dropGems(w, x, z, total) {
  let left = total;
  while (left > 0) {
    const value = left >= 10 ? 10 : left >= 3 ? 3 : 1;
    left -= value;
    if (w.gems.length >= LIMITS.gems) {
      w.gems[w.gems.length - 1].value += value;
      continue;
    }
    const spread = total > 6 ? 70 : 14;
    w.gems.push({
      x: clamp(x + w.rng.range(-spread, spread), -190, 190),
      z: z + w.rng.range(-spread, spread), value, pull: 0, all: false,
    });
  }
}

// Returns how many squad members were lost.
export function hurtSquad(w, amount, cause) {
  const p = w.player;
  if (p.invuln > 0 || w.phase !== 'playing' || amount <= 0) return 0;
  if (p.shield > 0) {
    p.shield = 0;
    p.shieldT = 0;
    p.invuln = 0.35;
    emit(w, 'shieldPop', { x: p.x });
    return 0;
  }
  const before = p.squad;
  let left = Math.round(amount);
  const blocked = Math.min(Math.floor(p.block), left);
  if (blocked > 0) {
    p.block -= blocked;
    left -= blocked;
    emit(w, 'block', { blocked, x: p.x });
    if (left <= 0) return 0;
  }
  const lost = Math.min(p.squad, left);
  setSquad(p, p.squad - lost);
  w.pain = Math.min(1.2, w.pain + painFrom(lost, before));
  emit(w, 'hurt', { lost, x: p.x, cause });
  if (p.squad <= 0) {
    w.phase = 'over';
    w.tide = -1; // the world stops here, so the monsters win at once
    w.cause = cause;
    w.beam = null;
    emit(w, 'over', { cause });
  }
  return lost;
}

function growSquad(w, n) {
  const p = w.player;
  setSquad(p, p.squad + n);
  w.run.peakSquad = Math.max(w.run.peakSquad, p.squad);
}

export function recruitTroops(w, id, n = TROOPS[id].pack) {
  enlist(w.player, id, n);
  w.run.peakSquad = Math.max(w.run.peakSquad, w.player.squad);
  emit(w, 'recruit', { troop: id, n });
}

// ---------------------------------------------------------------- shooting

function volleyDamage(w, profile) {
  const comboBonus = 1 + w.stats.comboDamage * (comboTier(w.combo) + 1);
  return PLAYER.baseDps * profile.power * profile.interval * squadPower(w.player.squad) * w.stats.damage * comboBonus;
}

// The first full-width gate or side-lane gate on this x that still soaks up fire, or null.
function blockerInPath(w, x, zMin, zMax) {
  let best = null;
  for (const row of w.gates) {
    if (row.z <= zMin || row.z > zMax) continue;
    const gate = row.pair[x < 0 ? 0 : 1];
    if (!isMaxed(gate) && (!best || row.z < best.z)) best = { kind: 'pair', row, gate, z: row.z };
  }
  for (const sg of w.sideGates) {
    if (sg.done || sg.z <= zMin || sg.z > zMax) continue;
    if (Math.abs(x - sg.x) > sg.halfW) continue;
    if ((sg.armor > 0 || !isMaxed(sg.gate)) && (!best || sg.z < best.z)) best = { kind: 'side', sg, z: sg.z };
  }
  return best;
}

function soakIntoGate(w, row, gate, seconds, x) {
  const result = chargeGate(gate, seconds * w.stats.gateCharge);
  emit(w, 'gateHit', { row: row.id, side: row.pair.indexOf(gate), x, z: row.z, ...result });
}

function hitSideGate(w, sg, { dmg, seconds, x, splash = 0, evolved = false }) {
  if (sg.armor > 0) {
    const roll = rollDamage(w, dmg * w.stats.gateCharge);
    sg.armor = Math.max(0, sg.armor - roll.dmg);
    sg.flash = 0.08;
    const cracked = sg.armor <= 0;
    emit(w, 'sideGateHit', {
      id: sg.id, style: sg.style, lane: sg.lane, x, z: sg.z,
      dmg: roll.dmg, crit: roll.crit, armor: sg.armor, maxArmor: sg.maxArmor, cracked,
    });
    if (cracked) emit(w, 'vaultCrack', { id: sg.id, lane: sg.lane, x: sg.x, z: sg.z, label: gateLabel(sg.gate), gold: sg.gold });
    if (splash) explode(w, x, sg.z, splash, roll.dmg * 0.65, evolved ? 'nukelet' : 'rocket');
    return;
  }
  if (!isMaxed(sg.gate)) {
    const res = chargeGate(sg.gate, seconds * w.stats.gateCharge);
    sg.flash = 0.06;
    emit(w, 'sideGateHit', { id: sg.id, style: sg.style, lane: sg.lane, x, z: sg.z, ...res });
  }
}

function fire(w, dt) {
  const p = w.player;
  const profile = weaponProfile(p.weapon, w.stats.extraShots);
  const rate = w.stats.fireRate * p.rateMul * troopStats(p).fireRate;
  w.beam = null;

  if (profile.beam) {
    const soak = blockerInPath(w, p.x, 0, PLAYER.bulletRange);
    const reach = soak ? soak.z : PLAYER.bulletRange;
    w.beam = { x: p.x, width: profile.width, z: reach, evolved: profile.evolved };
    p.fireT -= dt;
    if (p.fireT > 0) return;
    p.fireT += profile.interval;
    // Fire rate raises beam damage; the tick itself stays fixed.
    const dmg = volleyDamage(w, profile) * rate;
    const targets = w.enemies
      .filter((e) => !e.dead && e.z > -10 && e.z - e.r < reach && Math.abs(e.x - p.x) < profile.width / 2 + e.r)
      .sort((a, b) => a.z - b.z)
      .slice(0, profile.targets + w.stats.pierce);
    for (const e of targets) {
      const roll = rollDamage(w, dmg);
      hitEnemy(w, e, roll.dmg, { crit: roll.crit });
    }
    if (targets.length && !soak) w.beam.z = Math.max(...targets.map((e) => e.z)) + 40;
    if (soak) {
      if (soak.kind === 'pair') soakIntoGate(w, soak.row, soak.gate, profile.interval, p.x);
      else hitSideGate(w, soak.sg, { dmg, seconds: profile.interval, x: p.x });
    }
    if (++w.beamPulse % 3 === 0) emit(w, 'shoot', { weapon: 'laser', x: p.x, evolved: profile.evolved });
    return;
  }

  p.fireT -= dt * rate;
  if (p.fireT > 0) return;
  p.fireT += profile.interval;
  const count = profile.count + (profile.splash ? 0 : squadStreams(p.squad));
  const dmg = volleyDamage(w, profile) / count;
  for (let i = 0; i < count && w.bullets.length < LIMITS.bullets; i++) {
    const k = i - (count - 1) / 2;
    const speed = profile.speed ?? PLAYER.bulletSpeed;
    w.bullets.push({
      x: p.x + k * profile.gap, z: 24, prevZ: 24,
      vx: k * profile.fan * 260, vz: speed,
      r: profile.radius, dmg, charge: profile.interval / count / rate,
      pierce: profile.pierce + w.stats.pierce, splash: profile.splash,
      kind: p.weapon.id, evolved: profile.evolved, hit: null, dead: false,
    });
  }
  emit(w, 'shoot', { weapon: p.weapon.id, x: p.x, count, evolved: profile.evolved });
}

function fireDrones(w, dt) {
  const n = w.stats.drones;
  if (!n) return;
  const p = w.player;
  p.droneT -= dt * p.rateMul;
  if (p.droneT > 0) return;
  p.droneT += 0.5;
  const targets = w.enemies.filter((e) => !e.dead && e.z > 30 && e.z < 900).sort((a, b) => a.z - b.z);
  if (!targets.length) return;
  for (let i = 0; i < n; i++) {
    const e = targets[i % targets.length];
    const x = p.x + dronePosition(i);
    const flight = Math.max(0.05, (e.z - 40) / 1300);
    w.bullets.push({
      x, z: 40, prevZ: 40, vx: (e.x - x) / flight, vz: 1300, r: 9,
      dmg: PLAYER.baseDps * 0.3 * squadPower(p.squad) * w.stats.damage, charge: 0.02,
      pierce: 0, splash: 0, kind: 'drone', evolved: false, hit: null, dead: false,
    });
  }
}
// Specialists fight on their own clocks and ignore gates in the way.
function fireTroops(w, dt) {
  const p = w.player;
  const ready = (id) => {
    if (!p.troops[id]) return false;
    p.troopT[id] -= dt;
    if (p.troopT[id] > 0) return false;
    p.troopT[id] += TROOPS[id].every;
    return true;
  };
  const gun = (1 + 0.27 * (p.weapon.level - 1)) * (p.weapon.evolved ? 1.6 : 1) * w.stats.damage * w.stats.fireRate;
  const volley = (id) => PLAYER.baseDps * TROOPS[id].dps * p.troops[id] * TROOPS[id].every * squadPower(p.squad) * gun;
  const inRange = () => w.enemies.filter((e) => !e.dead && e.z > 40 && e.z < PLAYER.bulletRange);

  if (ready('sniper')) {
    const marks = inRange().filter((e) => !e.def.prop).sort((a, b) => b.hp - a.hp).slice(0, Math.min(4, p.troops.sniper));
    const dmg = volley('sniper');
    for (const e of marks) {
      const roll = rollDamage(w, dmg / marks.length);
      emit(w, 'snipe', { x: e.x, z: e.z, r: e.r });
      hitEnemy(w, e, roll.dmg, { crit: roll.crit });
    }
  }
  if (ready('grenadier')) {
    const marks = inRange().filter((e) => e.z > 160).sort((a, b) => a.z - b.z);
    const n = marks.length ? Math.min(3, p.troops.grenadier) : 0;
    for (let i = 0; i < n; i++) {
      // Aims where the target will be, not where it is.
      const e = marks[Math.floor((i * marks.length) / n)];
      const closing = e.def.boss ? 0 : ROAD.scroll + e.def.speed;
      w.lobs.push({ x0: p.x + (i - 1) * 24, x1: e.x, z1: Math.max(60, e.z - closing * 0.75), t: 0, dur: 0.75, dmg: volley('grenadier') / n });
    }
    if (n) emit(w, 'lob', { n });
  }
  if (ready('mech')) {
    const marks = inRange().sort((a, b) => a.z - b.z);
    for (let i = 0; i < p.troops.mech && marks.length && w.bullets.length < LIMITS.bullets; i++) {
      const e = marks[i % marks.length];
      const x = mechPosition(i, p);
      const flight = Math.max(0.05, (e.z - 30) / 1400);
      w.bullets.push({
        x, z: 30, prevZ: 30, vx: clamp((e.x - x) / flight, -420, 420), vz: 1400, r: 8,
        dmg: volley('mech') / p.troops.mech, charge: 0, pierce: 0, splash: 0, kind: 'mech', evolved: false, hit: null, dead: false,
      });
    }
  }
}

function stepLobs(w, dt) {
  for (const g of w.lobs) {
    g.t += dt;
    if (g.t < g.dur) continue;
    g.dead = true;
    explode(w, g.x1, g.z1, TROOPS.grenadier.splash, g.dmg, 'grenade');
  }
}

// Mechs flank the squad but never step off the road.
export const mechPosition = (i, p) => clamp(p.x + (i % 2 ? 1 : -1) * (squadRadius(p.squad) * 0.9 + 26), -172, 172);
export const dronePosition = (i) => [-92, 92, 0][i % 3];

function stepBullets(w, dt) {
  for (const b of w.bullets) {
    b.prevZ = b.z;
    b.z += b.vz * dt;
    b.x += b.vx * dt;
    if (b.kind === 'rocket') {
      const t = nearestAhead(w, b);
      if (t) b.vx += clamp((t.x - b.x) * 9 - b.vx, -1400 * dt, 1400 * dt);
    }
    if (b.z > PLAYER.bulletRange || Math.abs(b.x) > ROAD.half + 60) b.dead = true;
  }
  for (const b of w.bullets) {
    if (b.dead) continue;
    const soak = b.kind === 'mech' ? null : blockerInPath(w, b.x, b.prevZ - ROAD.scroll * dt, b.z);
    for (const e of w.enemies) {
      if (e.dead || b.hit?.has(e.id) || !bulletHits(b, e)) continue;
      if (soak && e.z > soak.z) continue;
      const roll = rollDamage(w, b.dmg);
      if (b.splash) {
        explode(w, b.x, e.z, b.splash, roll.dmg, b.evolved ? 'nukelet' : 'rocket');
        b.dead = true;
      } else {
        hitEnemy(w, e, roll.dmg, { crit: roll.crit });
        if (b.pierce-- <= 0) b.dead = true;
        else (b.hit ??= new Set()).add(e.id);
      }
      if (b.dead) break;
    }
    if (!b.dead && soak) {
      if (soak.kind === 'pair') soakIntoGate(w, soak.row, soak.gate, b.charge, b.x);
      else hitSideGate(w, soak.sg, { dmg: b.dmg, seconds: b.charge, x: b.x, splash: b.splash, evolved: b.evolved });
      b.dead = true;
    }
  }
}

export const bulletHits = (b, e) =>
  Math.abs(b.x - e.x) <= b.r + e.r && b.z + b.r >= e.z - e.r && b.prevZ - b.r <= e.z + e.r;

function nearestAhead(w, b) {
  let best = null;
  for (const e of w.enemies) {
    if (e.dead || e.z < b.z || Math.abs(e.x - b.x) > 140) continue;
    if (!best || e.z < best.z) best = e;
  }
  return best;
}

// ---------------------------------------------------------------- enemies

function stepEnemies(w, dt) {
  const p = w.player;
  const reach = squadRadius(p.squad);
  const speedScale = enemySpeedScale(w.wave);
  for (const e of w.enemies) {
    if (e.dead) continue;
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.def.boss) {
      stepBoss(w, e, dt);
      continue;
    }
    e.z -= (ROAD.scroll + e.def.speed * speedScale) * dt;
    const homeZ = e.laneLock ? 340 : 620;
    if (e.z < homeZ && e.z > 0 && e.def.home) {
      const want = p.x + e.offset * reach;
      const homeRate = e.def.home * (e.laneLock ? 1.15 : 1) * speedScale * dt;
      e.x += clamp(want - e.x, -homeRate, homeRate);
    }
    if (e.z < reach * 0.55 + e.r && e.z > -reach * 0.7 && Math.abs(e.x - p.x) < reach * 0.85 + e.r) {
      if (p.invuln > 0) {
        if (!e.def.prop) e.dead = true; // brushed aside, no reward
        continue;
      }
      const bite = biteDamage(e.def.bite, w.wave, p.squad);
      e.dead = true;
      emit(w, 'bite', { x: e.x, z: e.z, enemy: e.type });
      if (e.type === 'tnt') explode(w, e.x, e.z, 150, ENEMIES.grunt.hp * 7 * enemyHpScale(w.wave), 'tnt');
      hurtSquad(w, bite, e.type);
      if (w.phase !== 'playing') return;
    }
    if (e.z < ROAD.despawnZ) e.dead = true;
  }
}

const LANES = Array.from({ length: ROAD.lanes }, (_, i) => i);

function stepBoss(w, e, dt) {
  const p = w.player;
  const mega = e.type === 'mega';
  if (e.z > e.def.stopZ) {
    e.z = Math.max(e.def.stopZ, e.z - (ROAD.scroll + e.def.speed) * dt);
    return;
  }
  e.fightT += dt;
  const enraged = e.fightT > 26;
  e.enraged = enraged;
  const sway = ROAD.half - e.r * 0.9;
  e.x += clamp(Math.sin(e.fightT * 0.9) * sway - e.x, -130 * dt, 130 * dt);
  // A fight cannot be stalled forever: an enraged boss walks at you.
  if (enraged) e.z = Math.max(90, e.z - 22 * dt);

  e.attackT -= dt * (enraged ? 1.8 : 1);
  if (e.attackT > 0) return;
  const cycle = mega ? ['slam', 'orbs', 'summon', 'slam'] : ['slam', 'summon', 'orbs'];
  const attack = cycle[e.attackN++ % cycle.length];
  e.attackT = mega ? 2.5 : 2.9;
  if (attack === 'slam') {
    // Always aims at the lane you stand in, and always leaves a way out.
    const count = mega ? 2 : 1;
    const lanes = [laneOf(p.x)];
    while (lanes.length < count) {
      const lane = w.rng.pick(LANES);
      if (!lanes.includes(lane)) lanes.push(lane);
    }
    w.slams.push({ lanes, t: 0, delay: 1.15 });
    emit(w, 'slamWarn', { lanes });
  } else if (attack === 'orbs') {
    const n = mega ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * 62;
      const flight = e.z / 340;
      w.orbs.push({ x: e.x, z: e.z - e.r * 0.4, vx: (p.x + spread - e.x) / flight, vz: -340, r: 15, dead: false });
    }
    emit(w, 'orbs', { x: e.x, z: e.z });
  } else {
    const n = 5 + Math.min(8, w.wave);
    for (let i = 0; i < n; i++) {
      spawnEnemy(w, i % 3 ? 'grunt' : 'runner', clamp(e.x + (i - n / 2) * 34, -180, 180), e.z + 60 + (i % 2) * 40);
    }
    emit(w, 'summon', { x: e.x, z: e.z });
  }
}

function stepHazards(w, dt) {
  const p = w.player;
  for (const s of w.slams) {
    s.t += dt;
    if (s.t < s.delay || s.done) continue;
    s.done = true;
    emit(w, 'slam', { lanes: s.lanes });
    if (s.lanes.includes(laneOf(p.x))) hurtSquad(w, Math.max(3, p.squad * 0.22), 'slam');
  }
  w.slams = w.slams.filter((s) => !s.done);
  const reach = squadRadius(p.squad) * 0.75;
  for (const o of w.orbs) {
    o.x += o.vx * dt;
    o.z += o.vz * dt;
    if (Math.hypot(o.x - p.x, o.z) < reach + o.r * 0.6) {
      o.dead = true;
      hurtSquad(w, Math.max(1, p.squad * 0.05), 'orb');
    }
    if (o.z < ROAD.despawnZ) o.dead = true;
  }
}

// ---------------------------------------------------------------- gates and loot

function applyGateReward(w, gate) {
  const p = w.player;
  const blue = isBlue(gate);
  if (gate.kind === 'pickup') {
    usePickup(w, gate.pickup);
  } else if (gate.kind === 'weapon') {
    const next = weaponAfterGate(p.weapon, gate);
    if (blue && next.id === p.weapon.id && next.level === p.weapon.level) growSquad(w, recruitsFor(w.wave));
    p.weapon = next;
    p.fireT = Math.min(p.fireT, 0.1);
  } else if (gate.kind === 'rate') {
    p.rateMul = gateValue(gate);
    p.rateT = RATE_BUFF_SECONDS;
  } else if (gate.kind === 'recruit') {
    if (blue) recruitTroops(w, gate.troop, gateValue(gate));
  } else {
    setSquad(p, squadAfterGate(p.squad, gate));
  }
  w.run.peakSquad = Math.max(w.run.peakSquad, p.squad);
}

function stepGates(w, dt) {
  const p = w.player;
  for (const row of w.gates) {
    row.z -= ROAD.scroll * dt;
    if (row.z > 0 || row.done) continue;
    row.done = true;
    const side = p.x < 0 ? 0 : 1;
    const gate = row.pair[side];
    const blue = isBlue(gate);
    const label = gateLabel(gate);
    const before = p.squad;
    applyGateReward(w, gate);
    w.run.gates += 1;
    if (blue) w.score += 50 * w.wave;
    emit(w, 'gatePass', { side, kind: gate.kind, blue, label, delta: p.squad - before, weapon: gate.weapon });
  }
  w.gates = w.gates.filter((r) => r.z > ROAD.despawnZ);
}

function stepSideGates(w, dt) {
  const p = w.player;
  for (const sg of w.sideGates) {
    sg.z -= ROAD.scroll * dt;
    sg.flash = Math.max(0, sg.flash - dt);
    if (sg.z > 0 || sg.done) continue;
    sg.done = true;
    // Collect only if the squad overlaps this side lane.
    if (Math.abs(p.x - sg.x) > 52) continue;
    if (sg.armor > 0) {
      emit(w, 'sideGatePass', {
        id: sg.id, style: sg.style, lane: sg.lane, x: sg.x, opened: false, blue: false,
        kind: sg.gate.kind, label: { big: 'SEALED!', small: '' }, delta: 0, gold: false,
      });
      continue;
    }
    const label = gateLabel(sg.gate);
    const before = p.squad;
    applyGateReward(w, sg.gate);
    w.run.gates += 1;
    w.score += (sg.style === 'vault' ? 120 : 25) * w.wave;
    emit(w, 'sideGatePass', {
      id: sg.id, style: sg.style, lane: sg.lane, x: sg.x, opened: true, blue: true,
      kind: sg.gate.kind, label, delta: p.squad - before, weapon: sg.gate.weapon, gold: sg.gold,
    });
  }
  w.sideGates = w.sideGates.filter((sg) => sg.z > ROAD.despawnZ);
}

function stepLoot(w, dt) {
  const p = w.player;
  for (const g of w.gems) {
    g.z -= ROAD.scroll * dt;
    const dx = p.x - g.x;
    const dz = -g.z;
    const dist = Math.hypot(dx, dz);
    if (g.all || dist < w.stats.magnet + squadRadius(p.squad) * 0.5) {
      g.pull = Math.min(1500, g.pull + 2600 * dt);
      const move = Math.min(dist, g.pull * dt);
      if (dist > 0.01) {
        g.x += (dx / dist) * move;
        g.z += (dz / dist) * move;
      }
      if (dist - move < 24) {
        g.dead = true;
        w.run.gems += g.value;
        w.xp += g.value * w.stats.xp;
        w.score += g.value * 2;
        emit(w, 'gem', { value: g.value });
      }
    }
    if (g.z < ROAD.despawnZ) g.dead = true;
  }
  for (const k of w.pickups) {
    k.z -= ROAD.scroll * dt;
    if (k.z < 320) k.x += clamp(p.x - k.x, -150 * dt, 150 * dt);
    if (k.z < 34 && k.z > -60 && Math.abs(k.x - p.x) < squadRadius(p.squad) + 30) {
      k.dead = true;
      usePickup(w, k.kind);
    }
    if (k.z < ROAD.despawnZ) k.dead = true;
  }
  while (w.xp >= w.xpNeed) {
    w.xp -= w.xpNeed;
    w.level += 1;
    w.xpNeed = xpForLevel(w.level);
    w.pendingDrafts += 1;
    emit(w, 'levelUp', { level: w.level });
  }
}

export function usePickup(w, kind) {
  const p = w.player;
  emit(w, 'pickup', { kind });
  if (kind === 'magnet') for (const g of w.gems) g.all = true;
  if (kind === 'recruits') {
    growSquad(w, recruitsFor(w.wave));
    const troop = pickTroop(w.rng, p.troops);
    if (troop) recruitTroops(w, troop, 1);
  }
  if (kind === 'overdrive') {
    p.rateMul = 2;
    p.rateT = RATE_BUFF_SECONDS;
  }
  if (kind === 'nuke') {
    emit(w, 'nuke', {});
    for (const e of w.enemies.slice()) {
      if (e.z > ROAD.spawnZ) continue;
      hitEnemy(w, e, e.def.boss ? e.maxHp * 0.15 : e.maxHp + 1, { quiet: true });
    }
  }
}

// ---------------------------------------------------------------- drafts

function openDraft(w) {
  w.pendingDrafts -= 1;
  w.phase = 'draft';
  w.draft = draftCards(w.rng, { upgrades: w.player.upgrades, weapon: w.player.weapon, wave: w.wave, troops: w.player.troops });
  emit(w, 'draft', { level: w.level });
}

export function rerollDraft(w) {
  if (w.phase !== 'draft' || w.rerolls <= 0) return false;
  w.rerolls -= 1;
  w.draft = draftCards(w.rng, { upgrades: w.player.upgrades, weapon: w.player.weapon, wave: w.wave, troops: w.player.troops });
  return true;
}

export function chooseCard(w, index) {
  if (w.phase !== 'draft' || !w.draft[index]) return null;
  const card = w.draft[index];
  const p = w.player;
  if (card.id === 'evolve') {
    p.weapon = { ...p.weapon, evolved: true };
    emit(w, 'evolve', { weapon: p.weapon.id });
  } else if (card.troop) {
    recruitTroops(w, card.troop);
  } else if (card.id === 'tuneup') {
    p.weapon = { ...p.weapon, level: Math.min(MAX_WEAPON_LEVEL, p.weapon.level + 1) };
  } else {
    if (card.id === 'recruits') growSquad(w, recruitsFor(w.wave));
    p.upgrades[card.id] = (p.upgrades[card.id] ?? 0) + 1;
    w.stats = deriveStats(p.upgrades);
    if (card.id === 'shield') p.shield = 1;
  }
  w.draft = null;
  w.phase = 'playing';
  // A breath of safety, so closing the draft never costs squad.
  p.invuln = Math.max(p.invuln, 0.5);
  emit(w, 'upgrade', { id: card.id });
  if (w.pendingDrafts > 0) openDraft(w);
  return card;
}

export function revive(w) {
  if (w.phase !== 'over' || w.revives <= 0) return false;
  w.revives -= 1;
  w.phase = 'playing';
  setSquad(w.player, Math.max(PLAYER.reviveSquad, w.run.peakSquad * 0.35));
  w.pain = w.tide = 0;
  w.player.invuln = PLAYER.reviveInvuln;
  w.orbs = [];
  w.slams = [];
  for (const e of w.enemies) if (!e.def.boss && e.z < 700) e.dead = true;
  w.enemies = w.enemies.filter((e) => !e.dead);
  emit(w, 'revive', {});
  return true;
}

// ---------------------------------------------------------------- the step

function stepPlayer(w, dt, input) {
  const p = w.player;
  p.targetX = clamp(input.targetX ?? p.targetX, -PLAYER.edge, PLAYER.edge);
  const want = clamp((p.targetX - p.x) * PLAYER.follow, -PLAYER.maxSpeed, PLAYER.maxSpeed);
  p.vx = want;
  p.x += want * dt;
  p.invuln = Math.max(0, p.invuln - dt);
  if (p.rateT > 0) {
    p.rateT -= dt;
    if (p.rateT <= 0) {
      p.rateT = 0;
      p.rateMul = 1;
    }
  }
  if (w.stats.regenEvery) {
    p.regenT += dt;
    if (p.regenT >= w.stats.regenEvery) {
      p.regenT = 0;
      growSquad(w, 1);
      emit(w, 'regen', {});
    }
  }
  const troop = troopStats(p);
  if (troop.healEvery) {
    p.troopT.medic += dt;
    if (p.troopT.medic >= troop.healEvery) {
      p.troopT.medic = 0;
      growSquad(w, troop.healAmount);
      emit(w, 'regen', {});
    }
  }
  p.block = Math.min(troop.blockMax, p.block + (troop.blockMax / 9) * dt);
  if (w.stats.shieldEvery && !p.shield) {
    p.shieldT += dt;
    if (p.shieldT >= w.stats.shieldEvery) {
      p.shield = 1;
      p.shieldT = 0;
      emit(w, 'shieldUp', {});
    }
  }
}

export function stepWorld(w, dt, input = {}) {
  if (w.phase !== 'playing') return w;
  w.time += dt;
  w.distance += ROAD.scroll * dt;
  stepPlayer(w, dt, input);
  runScript(w, dt);
  stepGates(w, dt);
  stepSideGates(w, dt);
  fire(w, dt);
  fireDrones(w, dt);
  fireTroops(w, dt);
  stepLobs(w, dt);
  stepBullets(w, dt);
  stepEnemies(w, dt);
  if (w.phase === 'playing') stepHazards(w, dt);
  if (w.phase === 'playing') stepLoot(w, dt);

  if (w.combo > 0) {
    w.comboT -= dt;
    if (w.comboT <= 0) {
      if (w.combo >= 10) emit(w, 'comboEnd', { combo: w.combo });
      w.combo = 0;
    }
  }
  w.enemies = w.enemies.filter((e) => !e.dead);
  w.bullets = w.bullets.filter((b) => !b.dead);
  w.gems = w.gems.filter((g) => !g.dead);
  w.pickups = w.pickups.filter((k) => !k.dead);
  w.orbs = w.orbs.filter((o) => !o.dead);
  w.lobs = w.lobs.filter((g) => !g.dead);
  stepTide(w, dt, !!findBoss(w)?.enraged);
  if (w.phase === 'playing' && w.pendingDrafts > 0) openDraft(w);
  return w;
}

// The renderer takes events once per frame.
export function drainEvents(w) {
  const events = w.events;
  w.events = [];
  return events;
}

// One to three stars, for the summary screen.
export function runStars(w) {
  return w.wave >= 8 ? 3 : w.wave >= 4 ? 2 : 1;
}
