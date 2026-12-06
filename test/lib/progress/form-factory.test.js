import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyFormFactory } from '../../../src/games/form-factory/legacy-progress.js';
import { formFactoryProgress } from '../../../src/lib/progress/form-factory.js';

test('legacy Form Factory results belong to the guest with unknown historical answer counts', () => {
  const storage = {
    getItem: () =>
      JSON.stringify({
        games: {
          'form-factory': {
            data: {
              bestScore: 10,
              bestStreak: 4,
              lastAccuracy: 75,
              lastPlayedISO: '2026-12-06T10:00:00.000Z',
            },
          },
        },
      }),
  };
  assert.equal(readLegacyFormFactory(storage, 'account'), null);
  const guest = readLegacyFormFactory(storage, null);
  assert.equal(guest.pending, false);
  assert.equal(guest.data.round, null);
  assert.equal(guest.data.mode, 'choice');
  assert.deepEqual(formFactoryProgress.summarize(guest.data), {
    bestScore: 10,
    bestStreak: 4,
    attempts: null,
    correct: null,
    accuracy: null,
    lastPlayedAt: '2026-12-06T10:00:00.000Z',
  });
});

test('round checkpoints allow finished rounds and retain only supported fields', () => {
  const data = {
    ...formFactoryProgress.createDefault(),
    bestScore: 1,
    bestStreak: 1,
    attempts: 2,
    correct: 1,
    round: {
      itemIds: ['ff-001', 'ff-002'],
      answered: 2,
      correct: 1,
      streak: 0,
      enteredAnswer: 'temporary answer',
    },
  };
  const normalized = formFactoryProgress.normalize(data);
  assert.deepEqual(normalized.round, {
    itemIds: ['ff-001', 'ff-002'],
    answered: 2,
    correct: 1,
    streak: 0,
  });
  assert.notEqual(normalized.round.itemIds, data.round.itemIds);
  for (const patch of [{ itemIds: ['ff-001', 'ff-001'] }, { correct: 2 }, { answered: 3 }]) {
    assert.equal(
      formFactoryProgress.validate({ ...data, round: { ...data.round, ...patch } }),
      'invalid round checkpoint',
    );
  }
});
