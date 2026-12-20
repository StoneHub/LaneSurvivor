import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/sim/config.js';
import { parSquad, tideTarget, painFrom } from '../src/sim/tide.js';
import { createWorld, stepWorld, chooseCard, drainEvents } from '../src/sim/world.js';
import { createPilot, botPick } from '../src/sim/bot.js';

const calm = { squad: parSquad(3), wave: 3, combo: 0, pain: 0, enraged: false };

test('an average squad is an even fight', () => {
  assert.ok(Math.abs(tideTarget(calm)) < 0.01);
});

test('the tide follows strength, losses, combos and raging bosses', () => {
  assert.ok(tideTarget({ ...calm, squad: calm.squad * 3 }) > 0.5);
  assert.ok(tideTarget({ ...calm, squad: calm.squad / 3 }) < -0.5);
  assert.ok(tideTarget({ ...calm, combo: 60 }) > 0.2);
  assert.ok(tideTarget({ ...calm, pain: painFrom(20, 40) }) < -0.5);
  assert.ok(tideTarget({ ...calm, enraged: true }) < -0.2);
  assert.equal(tideTarget({ ...calm, squad: 0 }), -1);
});

// Runs a whole game and reports the tide along the way.
function play(seed, meddle) {
  const w = createWorld({ seed });
  const pilot = createPilot(0.22);
  const tides = [];
  while (w.phase !== 'over' && w.time < 400) {
    if (w.phase === 'draft') chooseCard(w, botPick(w));
    stepWorld(w, STEP, { targetX: pilot(w) });
    drainEvents(w);
    meddle?.(w);
    tides.push(w.tide);
  }
  return { w, tides };
}

test('a real run swings both ways and stays in range', () => {
  const all = [1, 2, 3, 4].flatMap((seed) => play(seed).tides);
  const low = all.reduce((a, b) => Math.min(a, b));
  const high = all.reduce((a, b) => Math.max(a, b));
  assert.ok(low >= -1 && low < -0.5, `low ${low}`);
  assert.ok(high <= 1 && high > 0.5, `high ${high}`);
});

test('the tide is only for show: changing it cannot change a run', () => {
  const a = play(6).w;
  const b = play(6, (w) => { w.tide = Math.sin(w.time); }).w;
  assert.deepEqual([a.score, a.time, a.run], [b.score, b.time, b.run]);
});

test('after a wipe the monsters have the city', () => {
  const { w } = play(2);
  assert.equal(w.phase, 'over');
  assert.equal(w.tide, -1);
});
