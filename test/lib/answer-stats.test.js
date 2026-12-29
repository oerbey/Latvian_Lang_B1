import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseItems, recordAnswer } from '../../src/lib/answer-stats.js';

test('missed items come first, then new ones, then those not seen for longest', () => {
  const items = ['old', 'recent', 'new', 'missed', 'even'].map((id) => ({ id }));
  const stats = {
    old: { correct: 1, incorrect: 0, lastSeen: 5 },
    recent: { correct: 1, incorrect: 0, lastSeen: 9 },
    missed: { correct: 0, incorrect: 2, lastSeen: 9 },
    even: { correct: 2, incorrect: 1, lastSeen: 7 },
  };
  const ids = chooseItems(items, stats, 4).map(({ id }) => id);
  assert.deepEqual(ids, ['missed', 'new', 'old', 'even']);
  assert.equal(items.length, 5);
});

test('answers are counted per item without changing the earlier statistics', () => {
  const seen = { correct: 3, incorrect: 0, lastSeen: 1 };
  const before = { medus: seen };
  const after = recordAnswer(recordAnswer(before, 'medus', false, 7), 'olas', true, 8);
  assert.deepEqual(before, { medus: seen });
  assert.deepEqual(after, {
    medus: { correct: 3, incorrect: 1, lastSeen: 7 },
    olas: { correct: 1, incorrect: 0, lastSeen: 8 },
  });
});
