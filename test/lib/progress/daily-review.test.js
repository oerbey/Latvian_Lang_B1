import assert from 'node:assert/strict';
import test from 'node:test';
import { conjugationSprintProgress } from '../../../src/lib/progress/conjugation-sprint.js';
import { dailyReviewProgress as progress } from '../../../src/lib/progress/daily-review.js';
import { darbibasVardsProgress } from '../../../src/lib/progress/darbibas-vards.js';
import { endingsBuilderProgress } from '../../../src/lib/progress/endings-builder.js';
import { MAX_RECENT_ANSWERS, rememberAnswer } from '../../../src/lib/progress/recent-answers.js';

const sample = () => ({
  ...progress.createDefault(),
  records: {
    'verb:maksāt': { box: 4, due: 20900, at: 1000, correct: 5, wrong: 1 },
    'word:apkure': { box: 0, due: 20830, at: 1000, correct: 0, wrong: 1 },
  },
  attempts: 7,
  correct: 5,
  finishedDay: 20829,
  lastAnswerISO: '2027-01-05T10:00:00.000Z',
  checkpoint: {
    day: 20829,
    queue: ['verb:būt'],
    again: ['word:apkure'],
    results: { 'word:apkure': false, 'verb:maksāt': true },
  },
});

test('the review keeps a detached snapshot and sums up first tries', () => {
  const data = sample();
  const copy = progress.normalize({ ...data, extra: true });
  assert.deepEqual(copy, data);
  copy.records['verb:maksāt'].box = 0;
  assert.equal(data.records['verb:maksāt'].box, 4);
  assert.deepEqual(progress.summarize(data), {
    attempts: 7,
    correct: 5,
    accuracy: 71,
    lastPlayedAt: '2027-01-05T10:00:00.000Z',
    mastery: { mastered: 1, total: 2 },
  });
  assert.equal(progress.summarize(progress.createDefault()).mastery, null);
});

test('damaged review data is refused', () => {
  const round = (changes) => ({ checkpoint: { ...sample().checkpoint, ...changes } });
  for (const change of [
    { records: { a: { box: 5, due: 1, at: 1, correct: 0, wrong: 0 } } },
    { records: { a: { box: 1, due: -1, at: 1, correct: 0, wrong: 0 } } },
    { correct: 8 },
    { language: 'lv' },
    { finishedDay: 'today' },
    { lastAnswerISO: 'yesterday' },
    round({ queue: [], again: [] }),
    round({ queue: ['verb:maksāt'] }),
    round({ again: ['verb:maksāt'] }),
    round({ queue: Array.from({ length: 9 }, (_, index) => `w${index}`) }),
  ])
    assert.ok(progress.validate({ ...sample(), ...change }), JSON.stringify(change));
});

test('progress saved before the latest answers were kept still opens', () => {
  for (const adapter of [conjugationSprintProgress, endingsBuilderProgress]) {
    const { recent, ...older } = adapter.createDefault();
    assert.deepEqual(recent, {});
    assert.equal(adapter.validate(older), null);
    assert.deepEqual(adapter.normalize(older), adapter.createDefault());
    assert.ok(adapter.validate({ ...older, recent: { a: { at: 1 } } }));
  }
});

test('the latest answers fit beside a full record of endings', () => {
  let recent = {};
  for (let index = 0; index < MAX_RECENT_ANSWERS; index += 1)
    recent = rememberAnswer(recent, `brīvdienas-un-svētki-${index}|GEN|PL|M`, false);
  const itemProgress = Object.fromEntries(
    Array.from({ length: 3000 }, (_, index) => [`nodarbošanās${index}|GEN|PL`, 12]),
  );
  const data = { ...endingsBuilderProgress.createDefault(), itemProgress, recent };
  assert.equal(endingsBuilderProgress.validate(data), null);
  assert.equal(
    conjugationSprintProgress.validate({ ...conjugationSprintProgress.createDefault(), recent }),
    null,
  );
});

test('answers of a verb that was listed twice move to the one that stayed', () => {
  const entry = (correct, incorrect, lastSeen) => ({ correct, incorrect, lastSeen });
  const data = {
    ...darbibasVardsProgress.createDefault(),
    stats: {
      'maksāt|to pay, to cost': entry(1, 1, 1000),
      'maksāt|to pay; to cost': entry(2, 0, 2000),
      'mest|to throw': entry(3, 1, 3000),
      'vecs|gone': entry(1, 0, 500),
    },
    lockedSet: {
      order: ['maksāt|to pay; to cost', 'maksāt|to pay, to cost', 'mest|to throw'],
      cursor: 2,
      lastSliceStart: 0,
      priorityChain: { 'mest|to throw': 1 },
    },
    recentSets: [['mest|to throw', 'maksāt|to pay; to cost']],
    currentBoard: { itemIds: ['mest|to throw'], matchedIds: ['mest|to throw'], wrong: 1 },
  };
  const itemIds = ['maksāt|to pay, to cost', 'mest|to throw, to cast'];
  const next = darbibasVardsProgress.normalize(data, { itemIds });
  assert.deepEqual(next.stats, {
    'maksāt|to pay, to cost': entry(3, 1, 2000),
    'mest|to throw, to cast': entry(3, 1, 3000),
    'vecs|gone': entry(1, 0, 500),
  });
  assert.deepEqual(next.lockedSet, {
    order: itemIds,
    cursor: 1,
    lastSliceStart: 0,
    priorityChain: { 'mest|to throw, to cast': 1 },
  });
  assert.deepEqual(next.recentSets, [['mest|to throw, to cast', 'maksāt|to pay, to cost']]);
  assert.deepEqual(next.currentBoard, {
    itemIds: ['mest|to throw, to cast'],
    matchedIds: ['mest|to throw, to cast'],
    wrong: 1,
  });
  const totals = (snapshot) => darbibasVardsProgress.summarize(snapshot).attempts;
  assert.equal(totals(next), totals(data));
});
