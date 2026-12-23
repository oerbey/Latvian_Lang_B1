import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyDutyDispatcher } from '../../../src/games/duty-dispatcher/legacy-progress.js';
import { dutyDispatcherProgress as progress } from '../../../src/lib/progress/duty-dispatcher.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });
const earlier = { xp: 35, streak: 4, lastPlayedISO: '2026-12-06T10:00:00.000Z' };

test('legacy Duty Dispatcher results belong to the guest with unknown answer totals', () => {
  for (const entries of [
    { 'llb1:progress': JSON.stringify({ games: { 'duty-dispatcher': { data: earlier } } }) },
    { 'llb1:duty-dispatcher:progress': JSON.stringify(earlier) },
  ]) {
    const storage = storageWith(entries);
    assert.equal(readLegacyDutyDispatcher(storage, 'account'), null);
    assert.deepEqual(progress.summarize(readLegacyDutyDispatcher(storage, null).data), {
      xp: 35,
      attempts: null,
      correct: null,
      accuracy: null,
      lastPlayedAt: earlier.lastPlayedISO,
    });
  }
  assert.equal(readLegacyDutyDispatcher(storageWith({}), null), null);
});

test('invalid Duty Dispatcher snapshots are rejected', () => {
  const checkpoint = { queue: ['d2', 'd1'], misses: 1 };
  const data = { ...progress.createDefault(), attempts: 4, correct: 3, checkpoint };
  assert.equal(progress.validate(data), null);
  for (const bad of [
    { schemaVersion: 2 },
    { xp: -1 },
    { correct: 5 },
    { checkpoint: { ...checkpoint, queue: [] } },
    { checkpoint: { ...checkpoint, queue: ['d1', 'd1'] } },
    { checkpoint: { ...checkpoint, misses: -1 } },
  ])
    assert.notEqual(progress.validate({ ...data, ...bad }), null);
});
