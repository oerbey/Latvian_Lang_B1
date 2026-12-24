import { test } from 'node:test';
import assert from 'node:assert/strict';

import { englishLatvianArcadeProgress as adapter } from '../../../src/lib/progress/english-latvian-arcade.js';

test('word catcher progress validates results and summarizes accuracy', () => {
  const data = {
    ...adapter.createDefault(),
    bestScore: 22,
    bestStreak: 2,
    attempts: 4,
    correct: 3,
  };
  assert.deepEqual(adapter.normalize(data), data);
  assert.equal(adapter.summarize(data).accuracy, 75);
  assert.equal(adapter.validate({ ...data, correct: 5 }), 'invalid answer counts');
  assert.equal(adapter.validate({ ...data, bestScore: -1 }), 'invalid results');
});
