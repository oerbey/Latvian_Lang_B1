import { test } from 'node:test';
import assert from 'node:assert/strict';

import { week1Progress as adapter } from '../../../src/lib/progress/week1.js';

test('week1 progress keeps Match and Forge totals apart and summarizes both', () => {
  const data = {
    ...adapter.createDefault(),
    language: 'ru',
    match: { rounds: 1, attempts: 6, correct: 5 },
    forge: { attempts: 4, correct: 1 },
    bestScore: 5,
    lastPlayedAt: '2026-12-24T10:00:00.000Z',
  };
  assert.deepEqual(adapter.normalize(data), data);
  const summary = adapter.summarize(data);
  assert.equal(summary.attempts, 10);
  assert.equal(summary.correct, 6);
  assert.equal(summary.accuracy, 60);
  assert.equal(summary.bestScore, 5);
  assert.equal(
    adapter.validate({ ...data, forge: { attempts: 1, correct: 2 } }),
    'invalid results',
  );
  assert.equal(adapter.validate({ ...data, language: 'de' }), 'invalid preferences');
});
