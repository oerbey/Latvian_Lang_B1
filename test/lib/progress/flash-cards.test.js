import assert from 'node:assert/strict';
import test from 'node:test';
import { flashCardsProgress as progress } from '../../../src/lib/progress/flash-cards.js';

const checkpoint = { deck: 'verbs', queue: ['iet', 'nest'], known: ['būt'], missed: ['nest'] };
const sample = () => ({
  ...progress.createDefault(),
  records: {
    būt: { box: 4, dueAt: 2000, seen: 5, correct: 4, wrong: 1 },
    nest: { box: 0, dueAt: 1000, seen: 1, correct: 0, wrong: 1 },
    retired: { box: 4, dueAt: 2000, seen: 4, correct: 4, wrong: 0 },
  },
  lastAnswerISO: '2026-12-29T10:00:00.000Z',
  checkpoint,
});

test('flash cards keep a detached snapshot and count current cards as mastered', () => {
  const data = sample();
  const copy = progress.normalize({ ...data, extra: true });
  assert.deepEqual(copy, data);
  assert.notEqual(copy.records, data.records);
  assert.deepEqual(progress.summarize(data, { itemIds: ['būt', 'nest', 'iet'] }), {
    attempts: 10,
    correct: 8,
    accuracy: 80,
    mastery: { mastered: 1, total: 3 },
    lastPlayedAt: data.lastAnswerISO,
  });
  assert.equal(progress.summarize(progress.createDefault()).lastPlayedAt, null);
});

test('flash cards reject broken preferences, records and rounds', () => {
  const data = sample();
  assert.equal(progress.validate(data), null);
  for (const change of [
    { schemaVersion: 2 },
    { front: 'back' },
    { language: 'lv' },
    { lastAnswerISO: 'yesterday' },
    { records: { būt: { box: 5, dueAt: 0, seen: 1, correct: 1, wrong: 0 } } },
    { records: [] },
    { checkpoint: { ...checkpoint, deck: 'nouns' } },
    { checkpoint: { ...checkpoint, queue: [] } },
    { checkpoint: { ...checkpoint, queue: ['iet', 'iet'] } },
    { checkpoint: { ...checkpoint, known: ['iet'] } },
    { checkpoint: { ...checkpoint, missed: ['elsewhere'] } },
    {
      checkpoint: { ...checkpoint, missed: [], queue: [...'abcdefghijk'] },
    },
  ])
    assert.notEqual(progress.validate({ ...data, ...change }), null, JSON.stringify(change));
});
