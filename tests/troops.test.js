import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, PLAYER } from '../src/sim/config.js';
import { createRng } from '../src/sim/rng.js';
import { createGate, chargeGate, isBlue, isMaxed, gateLabel, rollGatePair } from '../src/sim/gates.js';
import { draftCards } from '../src/sim/upgrades.js';
import { buildWave } from '../src/sim/waves.js';
import { TROOPS, TROOP_IDS, noTroops, setSquad, enlist, specialists, pickTroop, troopStats } from '../src/sim/troops.js';
import { createWorld, stepWorld, spawnEnemy, hurtSquad, recruitTroops, chooseCard } from '../src/sim/world.js';

const player = (squad, troops = {}) => ({ squad, troops: { ...noTroops(), ...troops } });
const quiet = (squad, troops) => {
  const w = createWorld({ seed: 3 });
  w.enemies.length = w.gates.length = 0;
  w.cursor = Infinity; // nothing else spawns
  w.player.fireT = Infinity; // and the squad itself holds fire
  Object.assign(w.player, player(squad, troops));
  return w;
};
const run = (w, seconds) => { for (let t = 0; t < seconds; t += STEP) stepWorld(w, STEP, { targetX: 0 }); };

test('recruits join the squad, and a full class sends the extras in as troopers', () => {
  const p = player(10);
  assert.equal(enlist(p, 'mech', 1), 1);
  assert.equal(p.squad, 11);
  assert.equal(enlist(p, 'mech', 5), TROOPS.mech.cap - 1);
  assert.equal(p.troops.mech, TROOPS.mech.cap);
  assert.equal(p.squad, 16);
});

test('troopers fall first, then specialists, and the mech is last', () => {
  const p = player(10, { guard: 3, medic: 2, mech: 1 });
  setSquad(p, 6);
  assert.equal(specialists(p.troops), 6);
  setSquad(p, 4);
  assert.deepEqual([p.troops.medic, p.troops.guard, p.troops.mech], [0, 3, 1]);
  setSquad(p, 1);
  assert.deepEqual([p.troops.guard, p.troops.mech], [0, 1]);
  setSquad(p, 0);
  assert.equal(specialists(p.troops), 0);
});

test('there are never more specialists than people', () => {
  const rng = createRng(9);
  const p = player(8);
  for (let i = 0; i < 3000; i++) {
    if (rng.chance(0.4)) enlist(p, rng.pick(TROOP_IDS), rng.int(1, 3));
    else setSquad(p, p.squad + rng.int(-14, 8));
    assert.ok(specialists(p.troops) <= p.squad && p.squad <= PLAYER.maxSquad);
    for (const id of TROOP_IDS) assert.ok(p.troops[id] >= 0 && p.troops[id] <= TROOPS[id].cap);
  }
});

test('a recruit gate is red at zero and blue once somebody signs up', () => {
  const gate = createGate({ kind: 'recruit', troop: 'guard', start: 0, perSecond: 1, max: 3 });
  assert.equal(isBlue(gate), false);
  assert.deepEqual(gateLabel(gate), { big: '0', small: 'GUARDS' });
  chargeGate(gate, 1.1);
  assert.equal(isBlue(gate), true);
  chargeGate(gate, 5);
  assert.equal(isMaxed(gate), true);
  assert.deepEqual(gateLabel(gate), { big: '+3', small: 'GUARDS' });
});

test('every wave has a recruit row, and it offers someone there is room for', () => {
  for (let wave = 1; wave <= 12; wave++) {
    assert.equal(buildWave(wave, createRng(wave)).spawns.filter((s) => s.recruit).length, 1);
  }
  const troops = { ...noTroops(), guard: TROOPS.guard.cap };
  for (let seed = 1; seed < 200; seed++) {
    const pair = rollGatePair(createRng(seed), { wave: 2, weapon: { id: 'blaster', level: 1 }, troops, recruit: true });
    const offers = pair.filter((g) => g.kind === 'recruit').map((g) => g.troop);
    assert.ok(offers.length >= 1 && !offers.includes('guard') && new Set(offers).size === offers.length);
  }
});

test('every draft has one class card until all classes are full', () => {
  const rng = createRng(2);
  const base = { upgrades: {}, weapon: { id: 'blaster', level: 1, evolved: false }, wave: 2 };
  for (let i = 0; i < 300; i++) {
    const cards = draftCards(rng, { ...base, troops: noTroops() });
    assert.equal(cards.length, 3);
    assert.equal(cards.filter((c) => c.troop).length, 1);
  }
  const full = Object.fromEntries(TROOP_IDS.map((id) => [id, TROOPS[id].cap]));
  assert.equal(pickTroop(rng, full), null);
  assert.equal(draftCards(rng, { ...base, troops: full }).filter((c) => c.troop).length, 0);
});

test('choosing a class card enlists the pack', () => {
  const w = createWorld({ seed: 1 });
  const before = w.player.squad;
  w.phase = 'draft';
  w.drafts = 1;
  w.draft = [{ id: 'troop:sniper', troop: 'sniper' }];
  chooseCard(w, 0);
  assert.equal(w.player.troops.sniper, TROOPS.sniper.pack);
  assert.equal(w.player.squad, before + TROOPS.sniper.pack);
});

test('guards soak up bites, then need time to recover', () => {
  const w = quiet(30, { guard: 3 });
  w.player.block = troopStats(w.player).blockMax;
  const pool = Math.floor(w.player.block);
  assert.equal(hurtSquad(w, pool, 'grunt'), 0);
  assert.equal(w.player.squad, 30);
  assert.equal(hurtSquad(w, 2, 'grunt'), 2);
  run(w, 10);
  assert.equal(w.player.block, troopStats(w.player).blockMax);
});

test('medics regrow the squad', () => {
  const w = quiet(10, { medic: 2 });
  run(w, 12);
  assert.ok(w.player.squad > 10);
});

test('snipers pick the toughest enemy in range', () => {
  const w = quiet(10, { sniper: 1 });
  const weak = spawnEnemy(w, 'grunt', -100, 500);
  const tough = spawnEnemy(w, 'brute', 100, 900);
  const hp = [weak.hp, tough.hp];
  run(w, 0.7);
  assert.equal(weak.hp, hp[0]);
  assert.ok(tough.hp < hp[1]);
});

test('grenades land on the horde and hurt more than one', () => {
  const w = quiet(10, { grenadier: 2 });
  const crowd = [-20, 0, 20].map((x) => spawnEnemy(w, 'brute', x, 700));
  const hp = crowd.map((e) => e.hp);
  run(w, 2);
  assert.ok(crowd.filter((e, i) => e.hp < hp[i]).length >= 2);
});

test('mech guns find enemies off to the side', () => {
  const w = quiet(10, { mech: 1 });
  const e = spawnEnemy(w, 'brute', 160, 600);
  const hp = e.hp;
  run(w, 1.2);
  assert.ok(e.hp < hp);
});

test('sax men speed up the guns and stretch the combo', () => {
  const none = troopStats(player(10));
  const band = troopStats(player(10, { sax: 2 }));
  assert.equal(none.fireRate, 1);
  assert.ok(band.fireRate > 1.2 && band.comboWindow > none.comboWindow);
});

test('recruiting reports who joined', () => {
  const w = quiet(10);
  w.events.length = 0;
  recruitTroops(w, 'sax');
  assert.deepEqual(w.events.find((e) => e.type === 'recruit'), { type: 'recruit', troop: 'sax', n: 1 });
});
