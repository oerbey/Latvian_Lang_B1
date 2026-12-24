import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyTravelTracker } from '../../../src/games/travel-tracker/legacy-progress.js';
import { travelTrackerProgress as progress } from '../../../src/lib/progress/travel-tracker.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });
const earlier = { levelIndex: 1, routeIndex: 2, score: 70, streak: 3, started: true, seed: 42 };

test('legacy Travel Tracker position belongs to the guest with unknown history', () => {
  for (const entries of [
    { 'llb1:progress': JSON.stringify({ games: { 'travel-tracker': { data: earlier } } }) },
    { 'llb1:travel-tracker:progress': JSON.stringify(earlier) },
  ]) {
    const storage = storageWith(entries);
    assert.equal(readLegacyTravelTracker(storage, 'account'), null);
    const { data } = readLegacyTravelTracker(storage, null);
    assert.deepEqual(data.checkpoint, { seed: 42, levelIndex: 1, routeIndex: 2 });
    assert.deepEqual(progress.summarize(data), {
      bestScore: 70,
      attempts: null,
      correct: null,
      accuracy: null,
      lastPlayedAt: null,
    });
  }
  const idle = { 'llb1:travel-tracker:progress': JSON.stringify({ ...earlier, started: false }) };
  assert.equal(readLegacyTravelTracker(storageWith(idle), null).data.checkpoint, null);
  assert.equal(readLegacyTravelTracker(storageWith({}), null), null);
});

test('invalid Travel Tracker snapshots are rejected', () => {
  const checkpoint = { seed: 42, levelIndex: 0, routeIndex: 1 };
  const data = { ...progress.createDefault(), attempts: 4, correct: 3, checkpoint };
  assert.equal(progress.validate(data), null);
  for (const bad of [
    { schemaVersion: 2 },
    { score: -1 },
    { bestScore: 1.5 },
    { correct: 5 },
    { checkpoint: { ...checkpoint, seed: 2 ** 32 } },
    { checkpoint: { ...checkpoint, levelIndex: -1 } },
    { checkpoint: { ...checkpoint, routeIndex: null } },
  ])
    assert.notEqual(progress.validate({ ...data, ...bad }), null);
});
