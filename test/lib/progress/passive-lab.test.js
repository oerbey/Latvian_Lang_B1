import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyPassiveLab } from '../../../src/games/passive-lab/legacy-progress.js';
import { passiveLabProgress as progress } from '../../../src/lib/progress/passive-lab.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });
const earlier = { xp: 40, streak: 3, lastPlayedISO: '2026-12-06T10:00:00.000Z' };

test('legacy Passive Voice results belong to the guest with unknown answer totals', () => {
  for (const entries of [
    { 'llb1:progress': JSON.stringify({ games: { 'passive-lab': { data: earlier } } }) },
    { 'llb1:passive-lab:progress': JSON.stringify(earlier) },
  ]) {
    const storage = storageWith(entries);
    assert.equal(readLegacyPassiveLab(storage, 'account'), null);
    assert.deepEqual(progress.summarize(readLegacyPassiveLab(storage, null).data), {
      xp: 40,
      attempts: null,
      correct: null,
      accuracy: null,
      lastPlayedAt: earlier.lastPlayedISO,
    });
  }
  assert.equal(readLegacyPassiveLab(storageWith({}), null), null);
});

test('invalid Passive Voice snapshots are rejected', () => {
  const checkpoint = { itemId: 'p01', tense: 'past', builderAttempts: 1, typeAttempts: 0 };
  const data = { ...progress.createDefault(), attempts: 4, correct: 3, checkpoint };
  assert.equal(progress.validate(data), null);
  assert.equal(progress.validate({ ...data, checkpoint: { ...checkpoint, itemId: null } }), null);
  for (const bad of [
    { schemaVersion: 2 },
    { xp: -1 },
    { correct: 5 },
    { mode: 'other' },
    { checkpoint: { ...checkpoint, tense: 'other' } },
    { checkpoint: { ...checkpoint, typeAttempts: null } },
  ])
    assert.notEqual(progress.validate({ ...data, ...bad }), null);
});
