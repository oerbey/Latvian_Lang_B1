import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyFormFactoryV2 } from '../../../src/games/form-factory-v2/legacy-progress.js';
import { formFactoryV2Progress as progress } from '../../../src/lib/progress/form-factory-v2.js';

const storageWith = (value) => ({ getItem: () => value });

test('legacy Form Factory v2 results belong to the guest with unknown historical answers', () => {
  const storage = storageWith(
    JSON.stringify({
      games: {
        'form-factory': { data: { bestScore: 12, bestStreak: 12 } },
        'form-factory-v2': {
          data: {
            bestScore: 9,
            bestStreak: 5,
            lastAccuracy: 90,
            lastPlayedISO: '2026-12-06T10:00:00.000Z',
          },
        },
      },
    }),
  );
  assert.equal(readLegacyFormFactoryV2(storage, 'account'), null);
  const guest = readLegacyFormFactoryV2(storage, null);
  assert.equal(guest.pending, false);
  assert.equal(guest.data.deck, null);
  assert.deepEqual(progress.summarize(guest.data), {
    bestScore: 9,
    bestStreak: 5,
    attempts: null,
    correct: null,
    accuracy: null,
    lastPlayedAt: '2026-12-06T10:00:00.000Z',
  });
});

test('missing or damaged legacy saves are ignored', () => {
  for (const value of [null, '{', '{"games":{}}']) {
    assert.equal(readLegacyFormFactoryV2(storageWith(value), null), null);
  }
});

test('progress keeps the deck preference and leaves the open round out of the store', () => {
  const data = { ...progress.createDefault(), attempts: 2, correct: 1, deck: 'core', index: 4 };
  assert.equal(progress.validate(progress.createDefault()), null);
  assert.equal(progress.summarize(data).accuracy, 50);
  assert.equal(progress.normalize(data).deck, 'core');
  assert.equal(progress.normalize(data).index, undefined);
  assert.match(progress.validate({ ...data, deck: 'unknown' }), /deck/);
  assert.match(progress.validate({ ...data, correct: 3 }), /counts/);
  assert.match(progress.validate({ ...data, lastPlayedAt: 'yesterday' }), /date/);
});
