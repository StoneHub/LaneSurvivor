import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/sim/rng.js';
import {
  createGate, chargeGate, gateValue, gateLabel, isBlue, isMaxed, squadAfterGate, weaponAfterGate,
  rollGatePair, rollSideVault, rollChainGates,
} from '../src/sim/gates.js';

const add = (start, o = {}) => createGate({ kind: 'add', start, perSecond: 4, max: 12, ...o });

test('a -3 trap gate turns blue under fire and then pays out', () => {
  const gate = add(-3);
  assert.equal(isBlue(gate), false);
  assert.deepEqual(gateLabel(gate), { big: '-3', small: 'SQUAD' });
  assert.equal(squadAfterGate(10, gate), 7);

  let flips = 0;
  for (let i = 0; i < 10; i++) if (chargeGate(gate, 0.1).flipped) flips++;
  assert.equal(flips, 1, 'flips from red to blue exactly once');
  assert.equal(gateValue(gate), 1);
  assert.equal(squadAfterGate(10, gate), 11);
});

test('zero is still red: a gate must be worth something to be blue', () => {
  assert.equal(isBlue(add(0)), false);
  assert.equal(isBlue(add(1)), true);
});

test('gates stop at their cap and report it', () => {
  const gate = add(5);
  assert.equal(chargeGate(gate, 60).maxed, true);
  assert.equal(gateValue(gate), 12);
  assert.equal(isMaxed(gate), true);
  assert.deepEqual(chargeGate(gate, 1), { changed: false, flipped: false, maxed: true });
});

test('multiplier gates move in tenths and flip at x1', () => {
  const gate = createGate({ kind: 'mul', start: 0.5, perSecond: 0.5, max: 2 });
  assert.equal(squadAfterGate(20, gate), 10);
  chargeGate(gate, 0.8);
  assert.equal(gateValue(gate), 0.9);
  assert.equal(isBlue(gate), false);
  assert.equal(chargeGate(gate, 0.2).flipped, true);
  assert.equal(gateValue(gate), 1);
  chargeGate(gate, 10);
  assert.equal(gateLabel(gate).big, '×2');
  assert.equal(squadAfterGate(20, gate), 40);
});

test('tenths never show floating point noise', () => {
  const gate = createGate({ kind: 'rate', start: 0.6, perSecond: 0.45, max: 2.5 });
  for (let i = 0; i < 500; i++) {
    chargeGate(gate, 0.0137);
    assert.match(gateLabel(gate).big, /^×\d(\.\d)?$/);
  }
});

test('a gate can gut a squad but never wipe it or overflow it', () => {
  assert.equal(squadAfterGate(2, add(-50)), 1);
  assert.equal(squadAfterGate(1, createGate({ kind: 'mul', start: 0.5, perSecond: 0, max: 2 })), 1);
  assert.equal(squadAfterGate(995, add(12)), 999);
});

test('weapon gates: locked does nothing, open swaps or levels up', () => {
  const gate = createGate({ kind: 'weapon', weapon: 'laser', lock: 2 });
  const gun = { id: 'spread', level: 3, evolved: false };
  assert.deepEqual(weaponAfterGate(gun, gate), gun);
  assert.equal(gateLabel(gate).small, 'LOCKED 20');
  chargeGate(gate, 2);
  assert.equal(isBlue(gate), true);
  assert.deepEqual(weaponAfterGate(gun, gate), { id: 'laser', level: 3, evolved: false });
  assert.equal(weaponAfterGate({ id: 'laser', level: 3, evolved: false }, gate).level, 4);
  assert.equal(weaponAfterGate({ id: 'laser', level: 4, evolved: true }, gate).evolved, true);
});

test('every rolled pair offers one side that is never a squad trap', () => {
  const rng = createRng(99);
  for (let i = 0; i < 2000; i++) {
    const wave = 1 + (i % 15);
    const evolved = i % 2 === 0;
    const pair = rollGatePair(rng, { wave, squad: i % 400, weapon: { id: 'laser', level: 4, evolved } });
    assert.equal(pair.length, 2);
    const safe = pair.filter((g) => (g.kind === 'add' ? gateValue(g) > 0 : g.kind !== 'mul'));
    assert.ok(safe.length >= 1, JSON.stringify(pair));
    if (evolved) assert.ok(pair.every((g) => g.kind !== 'weapon'), 'evolved guns are never offered away');
    for (const g of pair) {
      chargeGate(g, 60);
      assert.ok(isBlue(g) && isMaxed(g), 'every red gate can be shot blue');
    }
  }
});

test('side vaults always carry armor HP and an unlocked positive reward', () => {
  const rng = createRng(42);
  for (let i = 0; i < 600; i++) {
    const wave = 1 + (i % 12);
    const tier = i % 3;
    const evolved = i % 2 === 0;
    const v = rollSideVault(rng, { wave, tier, squad: 40, weapon: { id: 'laser', level: 4, evolved } });
    assert.ok(v.armor >= 60, `armor ${v.armor}`);
    assert.ok(isBlue(v.gate), `vault reward must be positive: ${JSON.stringify(v.gate)}`);
    assert.ok(isMaxed(v.gate), `vault reward is ready once cracked: ${JSON.stringify(v.gate)}`);
    if (evolved) assert.notEqual(v.gate.kind, 'weapon');
    const lbl = gateLabel(v.gate);
    assert.ok(lbl.big && lbl.small, JSON.stringify(lbl));
  }
});

test('conveyor chain gates start blue, upgrade under fire on later waves, and cap with a gold finisher from wave 3', () => {
  const rng = createRng(7);
  const early = rollChainGates(rng, { wave: 1, count: 5 });
  assert.equal(early.length, 5);
  assert.ok(early.every((c) => isBlue(c.gate) && !c.gold));

  const late = rollChainGates(rng, { wave: 5, count: 9 });
  assert.equal(late.length, 9);
  assert.equal(late.at(-1).gold, true);
  assert.ok(late.every((c) => isBlue(c.gate)));
  const before = gateValue(late[0].gate);
  chargeGate(late[0].gate, 2);
  assert.ok(gateValue(late[0].gate) > before && isMaxed(late[0].gate));
});
