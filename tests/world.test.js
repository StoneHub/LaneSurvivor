import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld, stepWorld, spawnEnemy, spawnSideGate, hurtSquad, chooseCard, rerollDraft, revive, usePickup, bulletHits, drainEvents, explode,
} from '../src/sim/world.js';
import { createGate } from '../src/sim/gates.js';
import { createPilot, botPick } from '../src/sim/bot.js';
import { STEP, ENEMIES, PLAYER, laneCenter, laneOf, laneStep, comboMultiplier, biteDamage, xpForLevel } from '../src/sim/config.js';

// A world with no scripted spawns, for testing one rule at a time.
function quiet(o = {}) {
  const w = createWorld({ seed: 3, ...o });
  w.script = { wave: w.wave, boss: null, spawns: [], duration: Infinity };
  w.events = [];
  return w;
}
const run = (w, seconds, input = {}) => {
  for (let t = 0; t < seconds && w.phase === 'playing'; t += STEP) stepWorld(w, STEP, input);
  return w;
};
const disarm = (w) => { w.player.fireT = 1e9; return w; };
const types = (w) => w.events.map((e) => e.type);

function playBot(seed, seconds) {
  const w = createWorld({ seed });
  const pilot = createPilot(0.2);
  while (w.phase !== 'over' && w.time < seconds) {
    if (w.phase === 'draft') chooseCard(w, botPick(w));
    stepWorld(w, STEP, { targetX: pilot(w) });
    drainEvents(w);
  }
  return w;
}

// ------------------------------------------------------------------ movement

test('lane stepping walks the four lanes and stops at the edges', () => {
  assert.deepEqual([0, 1, 2, 3].map(laneCenter), [-150, -50, 50, 150]);
  assert.equal(laneStep(0, 1), 50);
  assert.equal(laneStep(50, 1), 150);
  assert.equal(laneStep(150, 1), 150);
  assert.equal(laneStep(-150, -1), -150);
  assert.equal(laneStep(70, -1), 50, 'from between lanes, the nearest centre first');
});

test('the squad slides to its target without overshooting', () => {
  const w = disarm(quiet());
  let prev = 0;
  for (let t = 0; t < 0.6; t += STEP) {
    stepWorld(w, STEP, { targetX: 150 });
    assert.ok(w.player.x >= prev && w.player.x <= 150);
    prev = w.player.x;
  }
  assert.ok(Math.abs(w.player.x - 150) < 1);
  run(w, 1, { targetX: 9999 });
  assert.ok(w.player.x <= PLAYER.edge);
});

// ------------------------------------------------------------------ collision

test('bullets hit on overlap, and their sweep cannot skip an enemy', () => {
  const e = { x: 0, z: 100, r: 10 };
  assert.equal(bulletHits({ x: 16, z: 95, prevZ: 80, r: 7 }, e), true);
  assert.equal(bulletHits({ x: 18, z: 95, prevZ: 80, r: 7 }, e), false);
  assert.equal(bulletHits({ x: 0, z: 300, prevZ: 20, r: 1 }, e), true, 'passed straight through in one step');
  assert.equal(bulletHits({ x: 0, z: 60, prevZ: 20, r: 1 }, e), false);
});

test('shooting kills: score, combo, gems and one kill event', () => {
  const w = quiet();
  spawnEnemy(w, 'grunt', 0, 500);
  run(w, 1.5);
  assert.equal(w.run.kills, 1);
  assert.equal(w.combo, 1);
  assert.ok(w.score >= ENEMIES.grunt.score);
  assert.equal(types(w).filter((t) => t === 'kill').length, 1);
});

test('an enemy that reaches the squad bites and is used up', () => {
  const w = disarm(quiet());
  spawnEnemy(w, 'grunt', 0, 120);
  run(w, 1);
  assert.equal(w.player.squad, PLAYER.startSquad - 1);
  assert.equal(w.enemies.length, 0);
  assert.equal(w.run.kills, 0, 'a bite is not a kill');
});

test('an enemy two lanes away walks past', () => {
  const w = disarm(quiet());
  spawnEnemy(w, 'tnt', 150, 120); // props do not home
  run(w, 2, { targetX: -150 });
  assert.equal(w.player.squad, PLAYER.startSquad);
  assert.equal(w.enemies.length, 0, 'and is cleaned up');
});

test('bites scale with wave and with squad size', () => {
  assert.equal(biteDamage(1, 1, 8), 1);
  assert.ok(biteDamage(1, 10, 8) > biteDamage(1, 1, 8));
  assert.ok(biteDamage(1, 1, 500) > biteDamage(1, 1, 8));
});

test('a chain of TNT resolves once per barrel', () => {
  const w = quiet();
  for (let i = 0; i < 5; i++) spawnEnemy(w, 'tnt', 0, 400 + i * 60);
  explode(w, 0, 400, 50, 1e6, 'tnt');
  assert.equal(w.run.kills, 5);
  assert.equal(w.events.filter((e) => e.type === 'explode').length, 6);
});

// ------------------------------------------------------------------ gates

const gateRow = (left, right, z = 60) => ({ id: 1, z, pair: [createGate(left), createGate(right)] });
const plus = (start, max = 20) => ({ kind: 'add', start, perSecond: 5, max });

test('only the gate on your side applies, once', () => {
  for (const [targetX, squad] of [[-100, PLAYER.startSquad + 5], [100, PLAYER.startSquad - 3]]) {
    const w = disarm(quiet());
    w.player.x = targetX;
    w.gates.push(gateRow(plus(5), plus(-3)));
    run(w, 1, { targetX });
    assert.equal(w.player.squad, squad);
    assert.equal(w.events.filter((e) => e.type === 'gatePass').length, 1);
  }
});

test('you can shoot a red gate blue before walking through it', () => {
  const w = quiet();
  w.player.x = 100;
  w.gates.push(gateRow(plus(1), plus(-3), 900));
  run(w, 6, { targetX: 100 });
  assert.equal(w.events.filter((e) => e.type === 'gateHit' && e.flipped).length, 1);
  assert.ok(w.player.squad > PLAYER.startSquad);
});

test('gates shield what is behind them until they are maxed', () => {
  const w = quiet();
  w.player.x = 100;
  w.gates.push(gateRow(plus(1), plus(1, 1e6), 400));
  const hidden = spawnEnemy(w, 'brute', 100, 600);
  run(w, 0.8, { targetX: 100 });
  assert.equal(hidden.hp, hidden.maxHp);

  const open = quiet();
  open.player.x = 100;
  open.gates.push(gateRow(plus(1), plus(1, 1), 400));
  const exposed = spawnEnemy(open, 'brute', 100, 600);
  run(open, 0.8, { targetX: 100 });
  assert.ok(exposed.hp < exposed.maxHp);
});

test('every gun charges a gate at about the same speed', () => {
  const charged = ['blaster', 'spread', 'laser', 'rocket'].map((id) => {
    const w = quiet();
    w.player.weapon = { id, level: 2, evolved: false };
    w.player.x = 100;
    w.player.fireT = 0;
    w.gates.push(gateRow(plus(0), plus(0, 1e6), 800));
    run(w, 3, { targetX: 100 });
    return w.gates[0].pair[1].charge;
  });
  assert.ok(Math.max(...charged) / Math.min(...charged) < 1.5, charged.join(' '));
});

test('a fire-rate gate is a timed buff', () => {
  const w = disarm(quiet());
  w.player.x = -100;
  w.gates.push(gateRow({ kind: 'rate', start: 2, perSecond: 0, max: 2 }, plus(1)));
  run(w, 1, { targetX: -100 });
  assert.equal(w.player.rateMul, 2);
  run(w, 10, { targetX: -100 });
  assert.equal(w.player.rateMul, 1);
});

test('armored side vaults eat bullets until cracked, then shield nothing and pay out in their lane', () => {
  const w = quiet();
  w.player.x = laneCenter(3);
  w.player.fireT = 0;
  const vault = spawnSideGate(w, {
    style: 'vault', lane: 3, z: 450, armor: 80, gold: true,
    gate: createGate({ kind: 'add', start: 15, perSecond: 0, max: 15 }),
  });
  const behind = spawnEnemy(w, 'brute', laneCenter(3), 750);
  // While armored, bullets chew the vault and cannot hit the brute behind it.
  run(w, 0.7, { targetX: laneCenter(3) });
  assert.ok(vault.armor < 80 && vault.armor > 0, `armor ${vault.armor}`);
  assert.equal(behind.hp, behind.maxHp);

  // Keep firing until the vault cracks and reaches the squad.
  run(w, 3.2, { targetX: laneCenter(3) });
  assert.equal(vault.armor, 0);
  assert.equal(w.events.filter((e) => e.type === 'vaultCrack').length, 1);
  assert.ok(behind.hp < behind.maxHp, 'once cracked, bullets pass through to enemies behind');
  assert.equal(w.player.squad, PLAYER.startSquad + 15);
});

test('unbroken sealed vaults grant nothing, and standing in another lane skips side gates', () => {
  const sealed = disarm(quiet());
  sealed.player.x = laneCenter(0);
  spawnSideGate(sealed, {
    style: 'vault', lane: 0, z: 60, armor: 90,
    gate: createGate({ kind: 'add', start: 20, perSecond: 0, max: 20 }),
  });
  run(sealed, 1, { targetX: laneCenter(0) });
  assert.equal(sealed.player.squad, PLAYER.startSquad);
  const pass = sealed.events.find((e) => e.type === 'sideGatePass');
  assert.equal(pass?.opened, false);

  const missed = disarm(quiet());
  missed.player.x = laneCenter(1);
  spawnSideGate(missed, {
    style: 'vault', lane: 0, z: 60, armor: 0,
    gate: createGate({ kind: 'add', start: 20, perSecond: 0, max: 20 }),
  });
  run(missed, 1, { targetX: laneCenter(1) });
  assert.equal(missed.player.squad, PLAYER.startSquad);
  assert.equal(missed.events.filter((e) => e.type === 'sideGatePass').length, 0);
});

test('laser beams chew through armored side vaults', () => {
  const w = quiet();
  w.player.weapon = { id: 'laser', level: 2, evolved: false };
  w.player.x = laneCenter(0);
  const vault = spawnSideGate(w, {
    style: 'vault', lane: 0, z: 500, armor: 70,
    gate: createGate({ kind: 'pickup', pickup: 'overdrive' }),
  });
  run(w, 2, { targetX: laneCenter(0) });
  assert.equal(vault.armor, 0);
  assert.equal(w.events.filter((e) => e.type === 'vaultCrack').length, 1);
});

test('conveyor chain gates upgrade under fire and stack squad rapidly down one lane', () => {
  const w = quiet();
  w.player.x = laneCenter(0);
  for (let i = 0; i < 5; i++) {
    spawnSideGate(w, {
      style: 'chain', lane: 0, z: 180 + i * 52,
      gate: createGate({ kind: 'add', start: 1, perSecond: 4, max: 2 }),
    });
  }
  run(w, 3, { targetX: laneCenter(0) });
  assert.equal(w.events.filter((e) => e.type === 'sideGatePass' && e.opened).length, 5);
  assert.ok(w.player.squad >= PLAYER.startSquad + 8, `expected upgraded chain payout, got ${w.player.squad}`);
});

test('lane-locked stampede enemies hold their corridor far away and peel in close', () => {
  const w = disarm(quiet());
  w.player.x = laneCenter(3);
  const e = spawnEnemy(w, 'grunt', 0, 560, { laneLock: true });
  run(w, 0.8, { targetX: laneCenter(3) });
  assert.equal(e.x, 0, 'stays in its corridor while z > 340');
  run(w, 1.4, { targetX: laneCenter(3) });
  assert.ok(e.x > 40, `peels toward the player once close, x=${e.x}`);
});

// ------------------------------------------------------------------ squad, loot, bosses

test('a shield eats one hit, whatever its size', () => {
  const w = quiet();
  w.player.shield = 1;
  assert.equal(hurtSquad(w, 50, 'test'), 0);
  w.player.invuln = 0;
  assert.equal(hurtSquad(w, 3, 'test'), 3);
});

test('combo: multiplies score, caps, and expires', () => {
  assert.equal(comboMultiplier(0), 1);
  assert.equal(comboMultiplier(25), 2);
  assert.equal(comboMultiplier(9999), 10);
  const w = disarm(quiet());
  w.combo = 12;
  w.comboT = 0.5;
  run(w, 1);
  assert.equal(w.combo, 0);
  assert.ok(types(w).includes('comboEnd'));
});

test('gems are pulled in from nearby, missed from afar, and vacuumed by a magnet', () => {
  const near = disarm(quiet());
  near.gems.push({ x: 60, z: 60, value: 3, pull: 0, all: false });
  run(near, 1.5);
  assert.equal(near.run.gems, 3);

  const far = disarm(quiet());
  far.gems.push({ x: 190, z: 60, value: 3, pull: 0, all: false });
  run(far, 2, { targetX: -150 });
  assert.equal(far.run.gems, 0);

  const all = disarm(quiet());
  all.gems.push({ x: 190, z: 900, value: 3, pull: 0, all: false });
  usePickup(all, 'magnet');
  run(all, 2, { targetX: -150 });
  assert.equal(all.run.gems, 3);
});

test('a nuke clears the road but only dents a boss', () => {
  const w = quiet({ wave: 2 });
  spawnEnemy(w, 'grunt', 0, 300);
  const boss = spawnEnemy(w, 'mini', 0, 600);
  usePickup(w, 'nuke');
  assert.equal(w.run.kills, 1);
  assert.equal(Math.round(boss.hp), Math.round(boss.maxHp * 0.85));
});

test('a slam hits the marked lane, and leaving it in time is free', () => {
  for (const [dodge, hurt] of [[false, true], [true, false]]) {
    const w = disarm(quiet());
    w.player.squad = 100;
    w.player.x = 50;
    w.slams.push({ lanes: [laneOf(50)], t: 0, delay: 1.15 });
    run(w, 0.5, { targetX: 50 });
    run(w, 1, { targetX: dodge ? -50 : 50 });
    assert.equal(w.player.squad < 100, hurt);
  }
});

test('boss slams always leave a lane open', () => {
  const w = disarm(quiet({ wave: 5 }));
  w.player.squad = 999;
  spawnEnemy(w, 'mega', 0, 560);
  for (let t = 0; t < 40; t += STEP) {
    w.player.invuln = 1;
    stepWorld(w, STEP, { targetX: Math.sin(t) * 150 });
    const marked = new Set(w.slams.flatMap((s) => s.lanes));
    assert.ok(marked.size < 4);
  }
  assert.ok(types(w).includes('slam'));
});

test('the next wave waits for the boss to die, then for a breather', () => {
  const w = createWorld({ seed: 2, wave: 2 });
  w.script.spawns = [{ t: 0, kind: 'boss', type: 'mini', x: 0, z: 600 }];
  w.script.duration = 1;
  disarm(w);
  w.player.invuln = 1e9;
  run(w, 5);
  assert.equal(w.wave, 2);
  w.enemies[0].hp = 0.001;
  explode(w, w.enemies[0].x, w.enemies[0].z, 10, 1, 'tnt');
  w.gems = [];
  run(w, 1);
  assert.equal(w.wave, 2);
  run(w, 1);
  assert.equal(w.wave, 3);
});

// ------------------------------------------------------------------ level-ups and run flow

test('levelling up freezes the world until a card is chosen', () => {
  const w = disarm(quiet());
  w.xp = xpForLevel(1);
  run(w, 0.1);
  assert.equal(w.phase, 'draft');
  assert.equal(w.draft.length, 3);
  const { time } = w;
  stepWorld(w, STEP);
  assert.equal(w.time, time);
  assert.equal(chooseCard(w, 7), null, 'a bad index is ignored');
  assert.ok(chooseCard(w, 0));
  assert.equal(w.phase, 'playing');
  assert.equal(w.level, 2);
});

test('two levels at once give two drafts', () => {
  const w = disarm(quiet());
  w.xp = xpForLevel(1) + xpForLevel(2);
  run(w, 0.1);
  chooseCard(w, 0);
  assert.equal(w.phase, 'draft');
  chooseCard(w, 0);
  assert.equal(w.phase, 'playing');
});

test('one reroll a run', () => {
  const w = disarm(quiet());
  w.xp = xpForLevel(1);
  run(w, 0.1);
  assert.equal(rerollDraft(w), true);
  assert.equal(rerollDraft(w), false);
  assert.equal(w.draft.length, 3);
});

test('losing the last soldier ends the run; one revive brings it back', () => {
  const w = quiet();
  hurtSquad(w, 999, 'brute');
  assert.equal(w.phase, 'over');
  assert.equal(w.player.squad, 0);
  assert.deepEqual(w.events.at(-1), { type: 'over', cause: 'brute' });
  assert.equal(revive(w), true);
  assert.ok(w.player.squad >= PLAYER.reviveSquad);
  assert.equal(hurtSquad(w, 5, 'grunt'), 0, 'briefly untouchable');
  w.player.invuln = 0;
  hurtSquad(w, 999, 'brute');
  assert.equal(revive(w), false);
});

// ------------------------------------------------------------------ whole runs

test('the same seed and inputs replay the same run', () => {
  const key = (w) => JSON.stringify([w.time, w.score, w.run, w.player, w.enemies.map((e) => [e.x, e.z, e.hp])]);
  assert.equal(key(playBot(12, 90)), key(playBot(12, 90)));
  assert.notEqual(key(playBot(12, 90)), key(playBot(13, 90)));
});

test('long bot runs never produce a broken state', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const w = playBot(seed, 900);
    assert.equal(w.phase, 'over', `seed ${seed} never ended`);
    for (const v of [w.score, w.xp, w.player.x, w.run.damage, ...w.enemies.flatMap((e) => [e.x, e.z, e.hp])]) assert.ok(Number.isFinite(v));
    assert.ok(Number.isInteger(w.player.squad) && w.player.squad >= 0);
    assert.ok(w.enemies.length <= 172 && w.bullets.length <= 270 && w.gems.length <= 140);
  }
});

test('balance: playing well beats standing still by a wide margin', () => {
  const median = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const seeds = Array.from({ length: 15 }, (_, i) => i + 1);
  const idle = median(seeds.map((seed) => {
    const w = createWorld({ seed });
    while (w.phase !== 'over' && w.time < 900) {
      if (w.phase === 'draft') chooseCard(w, 0);
      stepWorld(w, STEP, { targetX: 0 });
      w.events.length = 0;
    }
    return w.time;
  }));
  const played = median(seeds.map((seed) => playBot(seed, 900).time));
  assert.ok(idle > 30 && idle < 180, `idle median ${idle}`);
  assert.ok(played > idle * 2, `idle ${idle}, played ${played}`);
  assert.ok(played > 180 && played < 600, `played median ${played}`);
});
