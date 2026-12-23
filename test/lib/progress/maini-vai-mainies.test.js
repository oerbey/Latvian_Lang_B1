import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyMainiVaiMainies } from '../../../src/games/maini-vai-mainies/legacy-progress.js';
import { mainiVaiMainiesProgress as progress } from '../../../src/lib/progress/maini-vai-mainies.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });
const earlier = { xp: 35, streak: 4, lastPlayedISO: '2026-12-06T10:00:00.000Z' };

test('legacy Maini vai mainies results belong to the guest with unknown answer totals', () => {
  for (const entries of [
    { 'llb1:progress': JSON.stringify({ games: { 'maini-vai-mainies': { data: earlier } } }) },
    { 'llb1:maini-vai-mainies:progress': JSON.stringify(earlier) },
  ]) {
    const storage = storageWith(entries);
    assert.equal(readLegacyMainiVaiMainies(storage, 'account'), null);
    assert.deepEqual(progress.summarize(readLegacyMainiVaiMainies(storage, null).data), {
      xp: 35,
      attempts: null,
      correct: null,
      accuracy: null,
      lastPlayedAt: earlier.lastPlayedISO,
    });
  }
  assert.equal(readLegacyMainiVaiMainies(storageWith({}), null), null);
});

test('invalid Maini vai mainies snapshots are rejected', () => {
  const checkpoint = { queue: ['m2', 'm1'], misses: 1 };
  const data = { ...progress.createDefault(), attempts: 4, correct: 3, checkpoint };
  assert.equal(progress.validate(data), null);
  for (const bad of [
    { schemaVersion: 2 },
    { xp: -1 },
    { correct: 5 },
    { checkpoint: { ...checkpoint, queue: [] } },
    { checkpoint: { ...checkpoint, queue: ['m1', 'm1'] } },
    { checkpoint: { ...checkpoint, misses: -1 } },
  ])
    assert.notEqual(progress.validate({ ...data, ...bad }), null);
});
