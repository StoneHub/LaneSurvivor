import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/sim/rng.js';
import { UPGRADES, deriveStats, draftCards } from '../src/sim/upgrades.js';
import { TROOPS, TROOP_IDS } from '../src/sim/troops.js';
import { WEAPONS, MAX_WEAPON_LEVEL, canEvolve, weaponProfile } from '../src/sim/weapons.js';

const gun = (o = {}) => ({ id: 'blaster', level: 1, evolved: false, ...o });

test('stats start neutral and stack by level', () => {
  const base = deriveStats({});
  assert.equal(base.damage, 1);
  assert.equal(base.fireRate, 1);
  assert.equal(base.drones, 0);
  const s = deriveStats({ damage: 2, trigger: 1, twin: 2, shield: 1, medic: 2 });
  assert.equal(s.damage, 1.5);
  assert.equal(s.fireRate, 1.18);
  assert.equal(s.extraShots, 2);
  assert.ok(s.shieldEvery > 0);
  assert.equal(s.regenEvery, 2.5);
});

test('a draft is three different cards, and maxed upgrades leave the pool', () => {
  const rng = createRng(4);
  const upgrades = { damage: UPGRADES.damage.max, crit: UPGRADES.crit.max };
  for (let i = 0; i < 500; i++) {
    const ids = draftCards(rng, { upgrades, weapon: gun(), wave: 3 }).map((c) => c.id);
    assert.equal(new Set(ids).size, 3);
    assert.ok(!ids.includes('damage') && !ids.includes('crit') && !ids.includes('evolve'));
  }
});

test('a draft still works when everything is maxed', () => {
  const upgrades = Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, Number.isFinite(u.max) ? u.max : 9]));
  const troops = Object.fromEntries(TROOP_IDS.map((id) => [id, TROOPS[id].cap]));
  const cards = draftCards(createRng(1), { upgrades, troops, weapon: gun({ level: 4, evolved: true }), wave: 20 });
  assert.deepEqual(cards.map((c) => c.id), ['recruits']);
});

test('evolution needs a maxed gun and its passive, and is then guaranteed', () => {
  for (const [id, def] of Object.entries(WEAPONS)) {
    const need = { [def.evolved.needs]: 1 };
    assert.equal(canEvolve(gun({ id, level: MAX_WEAPON_LEVEL - 1 }), need), false);
    assert.equal(canEvolve(gun({ id, level: MAX_WEAPON_LEVEL }), {}), false);
    const weapon = gun({ id, level: MAX_WEAPON_LEVEL });
    assert.equal(canEvolve(weapon, need), true);
    for (let seed = 1; seed < 30; seed++) {
      const [first] = draftCards(createRng(seed), { upgrades: need, weapon, wave: 4 });
      assert.equal(first.id, 'evolve');
      assert.equal(first.name, def.evolved.name);
    }
    assert.equal(canEvolve({ ...weapon, evolved: true }, need), false);
  }
});

test('every gun gets stronger with level, with extra shots and when evolved', () => {
  for (const id of Object.keys(WEAPONS)) {
    const p = (level, evolved = false, extra = 0) => weaponProfile({ id, level, evolved }, extra).power;
    for (let l = 1; l < MAX_WEAPON_LEVEL; l++) assert.ok(p(l + 1) > p(l), id);
    assert.ok(p(4, false, 1) > p(4));
    assert.ok(p(4, true) > p(4) * 1.4, id);
  }
});
