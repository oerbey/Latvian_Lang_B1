import assert from 'node:assert/strict';
import test from 'node:test';
import { alreadyDoneProgress } from '../../../src/lib/progress/already-done.js';
import { ledusIetProgress } from '../../../src/lib/progress/ledus-iet.js';
import { marketDayProgress } from '../../../src/lib/progress/market-day.js';
import { phoneCallProgress } from '../../../src/lib/progress/phone-call.js';
import { catMissingProgress } from '../../../src/lib/progress/cat-missing.js';
import { scoredAnswersProgress as progress } from '../../../src/lib/progress/scored-answers.js';

const sample = () => ({
  ...progress.createDefault(),
  stats: {
    medus: { correct: 4, incorrect: 1, lastSeen: 1000 },
    aboli: { correct: 2, incorrect: 1, lastSeen: 2000 },
  },
  bestScore: 180,
  lastPlayedAt: '2026-12-29T10:00:00.000Z',
});

test('the games with separate rounds save in the same shape', () => {
  assert.equal(marketDayProgress, progress);
  assert.equal(ledusIetProgress, progress);
  assert.equal(phoneCallProgress, progress);
  assert.equal(catMissingProgress, progress);
  assert.equal(alreadyDoneProgress, progress);
});

test('scored answers keep a detached snapshot and add up', () => {
  const data = sample();
  const copy = progress.normalize({ ...data, extra: true });
  assert.deepEqual(copy, data);
  assert.notEqual(copy.stats, data.stats);
  assert.deepEqual(progress.summarize(data), {
    attempts: 8,
    correct: 6,
    accuracy: 75,
    lastPlayedAt: data.lastPlayedAt,
    wordsPractised: 2,
    bestScore: 180,
  });
  assert.equal(progress.summarize(progress.createDefault()).accuracy, null);
});

test('scored answers reject broken statistics, scores and preferences', () => {
  const data = sample();
  assert.equal(progress.validate(data), null);
  for (const change of [
    { schemaVersion: 2 },
    { language: 'lv' },
    { bestScore: -1 },
    { bestScore: 1.5 },
    { lastPlayedAt: 'yesterday' },
    { lastPlayedAt: '' },
    { stats: [] },
    { stats: { medus: { correct: 1, incorrect: 0 } } },
    { stats: { medus: { correct: -1, incorrect: 0, lastSeen: 0 } } },
    { stats: { '': { correct: 1, incorrect: 0, lastSeen: 0 } } },
  ])
    assert.notEqual(progress.validate({ ...data, ...change }), null, JSON.stringify(change));
});
