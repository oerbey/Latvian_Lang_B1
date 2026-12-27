import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyTraitsMatch } from '../../../src/games/character-traits-match/legacy-progress.js';
import { characterTraitsMatchProgress as progress } from '../../../src/lib/progress/character-traits-match.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });

test('earlier trait pair history belongs to the guest', () => {
  const storage = storageWith({
    traits_match_config: JSON.stringify({ mode: 'locked', size: 20 }),
    traits_match_stats: JSON.stringify({
      'jautrs|cheerful': { correct: 3, incorrect: 1, lastSeen: 1000 },
    }),
  });
  assert.equal(readLegacyTraitsMatch(storage, 'account'), null);
  const { data } = readLegacyTraitsMatch(storage, null);
  assert.equal(data.settings.mode, 'locked');
  assert.equal(data.settings.lockedSetSize, 20);
  assert.equal(progress.summarize(data).attempts, 4);
  assert.equal(readLegacyTraitsMatch(storageWith({}), null), null);
});
