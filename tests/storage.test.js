import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSave, writeSave, recordRun, adoptOldSave } from '../src/ui/storage.js';

const memory = (initial) => {
  let value = initial;
  return { getItem: () => value ?? null, setItem: (_, v) => { value = v; } };
};

test('a save survives a round trip', () => {
  const store = memory();
  const save = loadSave(store);
  recordRun(save, { score: 500, wave: 4 });
  save.settings.sound = false;
  writeSave(save, store);
  assert.deepEqual(loadSave(store), { best: 500, bestWave: 4, settings: { sound: false, music: true, shake: true, numbers: true } });
});

test('a worse run never lowers a record', () => {
  const save = loadSave(memory());
  recordRun(save, { score: 500, wave: 4 });
  recordRun(save, { score: 100, wave: 6 });
  assert.deepEqual([save.best, save.bestWave], [500, 6]);
});

test('reduced motion turns shake off until the player says otherwise', () => {
  assert.equal(loadSave(memory(), true).settings.shake, false);
  assert.equal(loadSave(memory('{"settings":{"shake":true}}'), true).settings.shake, true);
});

test('corrupt, hostile or missing storage falls back to defaults', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  for (const store of [memory('{nope'), memory('null'), memory('{"best":"x","settings":{"sound":"yes"}}'), broken, null]) {
    const save = loadSave(store);
    assert.equal(save.best, 0);
    assert.deepEqual(save.settings, { sound: true, music: true, shake: true, numbers: true });
    assert.doesNotThrow(() => writeSave(save, store));
  }
});

test('a save sent from the old address is kept, and never lowers a record', () => {
  const link = (save) => `#save=${encodeURIComponent(JSON.stringify(save))}`;
  const settings = { sound: false, music: true, shake: false, numbers: true };
  const fresh = memory();
  assert.equal(adoptOldSave(link({ best: 900, bestWave: 5, settings }), fresh), true);
  assert.deepEqual(loadSave(fresh), { best: 900, bestWave: 5, settings });

  const played = memory(JSON.stringify({ best: 1000, bestWave: 3, settings: { sound: true } }));
  adoptOldSave(link({ best: 900, bestWave: 5, settings }), played);
  assert.deepEqual([loadSave(played).best, loadSave(played).bestWave, loadSave(played).settings.sound], [1000, 5, true]);

  for (const hash of ['', '#', '#other=1']) assert.equal(adoptOldSave(hash, fresh), false);
  adoptOldSave('#save={nope', fresh);
  assert.equal(loadSave(fresh).best, 900);
});
