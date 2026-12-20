import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/sim/rng.js';
import { buildWave, bossFor, hordeSize } from '../src/sim/waves.js';
import { ENEMIES, ROAD, enemyHpScale } from '../src/sim/config.js';

test('the same seed builds the same wave, a different seed does not', () => {
  assert.deepEqual(buildWave(4, createRng(8)), buildWave(4, createRng(8)));
  assert.notDeepEqual(buildWave(4, createRng(8)).spawns, buildWave(4, createRng(9)).spawns);
});

test('spawns are in time order, on the road, and of known types', () => {
  for (let wave = 1; wave <= 20; wave++) {
    const { spawns, duration } = buildWave(wave, createRng(wave));
    let t = 0;
    for (const s of spawns) {
      assert.ok(s.t >= t && s.t <= duration);
      t = s.t;
      if (s.kind === 'gates') continue;
      assert.ok(ENEMIES[s.type], s.type);
      assert.ok(Math.abs(s.x) < ROAD.half);
      assert.ok(s.z >= ROAD.spawnZ);
    }
    assert.equal(spawns.filter((s) => s.kind === 'gates').length, 3);
    assert.equal(spawns.filter((s) => s.type === 'crate').length, 1);
  }
});

test('bosses: mini on 2 and 4, mega on 5, then the cycle repeats', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(bossFor), [null, 'mini', null, 'mini', 'mega', null, 'mini', null, 'mini', 'mega']);
  for (const wave of [2, 5]) {
    const bosses = buildWave(wave, createRng(1)).spawns.filter((s) => s.kind === 'boss');
    assert.deepEqual(bosses.map((b) => b.type), [bossFor(wave)]);
  }
});

test('wave 1 is grunts only, and pressure rises from there', () => {
  for (let seed = 1; seed < 40; seed++) {
    const mobs = buildWave(1, createRng(seed)).spawns.filter((s) => s.kind === 'enemy' && !ENEMIES[s.type].prop);
    assert.deepEqual([...new Set(mobs.map((m) => m.type))], ['grunt']);
  }
  for (let wave = 1; wave < 20; wave++) {
    assert.ok(hordeSize(wave + 1) >= hordeSize(wave));
    assert.ok(enemyHpScale(wave + 1) > enemyHpScale(wave));
  }
});
