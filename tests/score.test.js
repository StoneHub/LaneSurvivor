import test from 'node:test';
import assert from 'node:assert/strict';
import { CHORDS, ENTRANCE, barEvents, bandOf, moodOf } from '../src/audio/score.js';
import { TROOPS, TROOP_IDS, noTroops } from '../src/sim/troops.js';

const INSTRUMENTS = ['kick', 'snare', 'clap', 'hat', 'open', 'tom', 'crash', 'bass', 'growl', 'clav', 'keys', 'arp', 'lead', 'brass', 'sax', 'alien'];
const BANDS = [{}, { crowd: 1, sax: 1 }, { crowd: 2 }, { crowd: 2, ...Object.fromEntries(TROOP_IDS.map((id) => [id, TROOPS[id].cap])) }];
const every = (fn) => {
  for (const mood of ['low', 'fine']) for (const boss of [false, true]) for (const band of BANDS) for (let bar = 0; bar < 48; bar++) {
    fn(barEvents({ bar, mood, boss, band, seed: 5 }), { bar, mood, boss, band });
  }
};
const played = (events) => new Set(events.map((e) => e.inst));

test('every bar is playable: known instruments, steps in the bar, notes in range', () => {
  every((events, where) => {
    for (const e of events) {
      const at = JSON.stringify({ ...where, ...e });
      assert.ok(INSTRUMENTS.includes(e.inst), at);
      assert.ok(Number.isInteger(e.step) && e.step >= 0 && e.step < 16, at);
      assert.ok(e.len > 0 && e.vel > 0 && e.vel <= 1, at);
      for (const n of e.notes) assert.ok(Number.isInteger(n) && n >= 26 && n <= 100, at);
    }
  });
});

test('it drives: four on the floor, a backbeat and a bass line in every bar', () => {
  every((events, where) => {
    const steps = (inst, vel) => events.filter((e) => e.inst === inst && e.vel >= vel).map((e) => e.step);
    for (const s of [0, 4, 8, 12]) assert.ok(steps('kick', 0.8).includes(s), JSON.stringify(where));
    for (const s of [4, 12]) assert.ok(steps('snare', 0.4).includes(s));
    assert.ok(steps('bass', 0.1).length >= 5);
  });
});

test('solos stay on the scale of the chord underneath', () => {
  const changes = ['Dm9', 'G13', 'Dm9', 'G13', 'Gm9', 'C13', 'Bbmaj9', 'A7#9'];
  for (let seed = 1; seed < 40; seed++) {
    for (let i = 0; i < 8; i++) {
      const notes = barEvents({ bar: 8 + i, band: { sax: 1 }, seed }).filter((e) => e.inst === 'sax').flatMap((e) => e.notes);
      assert.ok(notes.length >= 4);
      for (const n of notes) assert.ok(CHORDS[changes[i]].scale.includes(n % 12), `${n} over ${changes[i]}`);
    }
  }
});

const heard = (o) => played([0, 1, 2, 3].flatMap((bar) => barEvents({ bar, ...o })));

test('a run opens with the rhythm section and a soft chord, nothing more', () => {
  const band = bandOf({ squad: 8, troops: noTroops() });
  assert.deepEqual([...heard({ band })].sort(), ['bass', 'hat', 'keys', 'kick', 'snare']);
});

test('every class brings its own instrument, and takes it along when it falls', () => {
  const part = { guard: 'clap', medic: 'keys', sniper: 'clav', grenadier: 'brass', sax: 'sax', mech: 'arp' };
  const notes = (band, inst) => [0, 1, 2, 3].flatMap((bar) => barEvents({ bar, band })).filter((e) => e.inst === inst).length;
  for (const id of TROOP_IDS) {
    assert.ok(notes({ [id]: 1 }, part[id]) > notes({}, part[id]), id);
    if (id !== 'medic') assert.equal(notes({}, part[id]), 0, id);
    assert.ok(ENTRANCE[id].some(([, inst]) => inst === part[id]), `${id} plays in on ${part[id]}`);
  }
});

test('a sax man plays in every single bar from the moment he joins', () => {
  for (const boss of [false, true]) for (let bar = 0; bar < 48; bar++) {
    const count = (sax) => barEvents({ bar, boss, band: { sax } }).filter((e) => e.inst === 'sax').length;
    assert.ok(count(1) >= 3, `bar ${bar}`);
    assert.ok(count(2) >= count(1));
  }
});

test('a bigger squad fills out the groove', () => {
  const size = (squad) => barEvents({ bar: 2, band: bandOf({ squad, troops: noTroops() }) }).length;
  assert.ok(size(8) < size(30) && size(30) < size(120));
});

test('the aliens only play when they are winning', () => {
  assert.ok(heard({ mood: moodOf(-0.8) }).has('alien'));
  assert.ok(!heard({ mood: moodOf(0.2) }).has('alien'));
});

test('the same seed plays the same song', () => {
  const song = (seed) => JSON.stringify(Array.from({ length: 48 }, (_, bar) => barEvents({ bar, seed })));
  assert.equal(song(3), song(3));
  assert.notEqual(song(3), song(4));
});
