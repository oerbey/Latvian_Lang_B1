import { test } from 'node:test';
import assert from 'node:assert/strict';

import { characterTraitsProgress as adapter } from '../../../src/lib/progress/character-traits.js';
import { readLegacyCharacterTraits } from '../../../src/games/character-traits/legacy-progress.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });

test('character traits progress validates the round checkpoint and summarizes words', () => {
  const data = {
    ...adapter.createDefault(),
    completedItemIds: ['a', 'a', 'removed'],
    attempts: 2,
    correct: 1,
    checkpoint: { mode: 'groups', itemIds: ['a', 'b'], answers: ['optimists'] },
  };
  const next = adapter.normalize(data);
  assert.deepEqual(next.completedItemIds, ['a', 'removed']);
  assert.deepEqual(adapter.summarize(next, { itemIds: ['a', 'b'] }).completion, {
    completed: 1,
    total: 2,
  });
  // A round with every answer given is finished, so it cannot be resumed.
  assert.equal(
    adapter.validate({ ...data, checkpoint: { ...data.checkpoint, answers: ['x', 'y'] } }),
    'invalid checkpoint',
  );
  assert.equal(adapter.validate({ ...data, correct: 3 }), 'invalid answer counts');
});

test('character traits keeps the earlier last result for the guest only', () => {
  const result = { mode: 'translate', correct: 7, total: 10, percent: 70 };
  const storage = storageWith({ 'characterTraits:lastResult': JSON.stringify(result) });
  assert.deepEqual(readLegacyCharacterTraits(storage, null).data.lastResult, result);
  assert.equal(readLegacyCharacterTraits(storage, 'extid:someone'), null);
  assert.equal(readLegacyCharacterTraits(storageWith({}), null), null);
});
