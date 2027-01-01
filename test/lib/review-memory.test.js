import assert from 'node:assert/strict';
import test from 'node:test';
import { applyResult } from '../../src/games/darbibas-vardi-v2/logic.js';
import { applyAnswer as gradeCard } from '../../src/games/flash-cards/logic.js';
import { getProgressAdapter } from '../../src/lib/progress/index.js';
import { MAX_RECENT_ANSWERS, rememberAnswer } from '../../src/lib/progress/recent-answers.js';
import {
  collectEvidence,
  formId,
  readLocalSource,
  REVIEW_SOURCES,
} from '../../src/lib/review-memory.js';

const NOW = new Date(2027, 0, 5, 12).getTime();
const HOUR = 3600000;
const saved = (gameId, changes) => {
  const adapter = getProgressAdapter(gameId);
  return { gameId, data: adapter.normalize({ ...adapter.createDefault(), ...changes }) };
};
const collect = (...copies) => Object.fromEntries(collectEvidence(copies));

test('a verb is one item, whichever exercise it was practised in', () => {
  const evidence = collect(
    saved('darbibas-vards', {
      stats: { 'Maksāt|to pay; to cost': { correct: 1, incorrect: 2, lastSeen: NOW - HOUR } },
    }),
    saved('darbibas-vardi-v2', {
      records: { maksāt: applyResult(undefined, true, NOW - 3 * HOUR) },
    }),
    saved('flash-cards', { records: { maksāt: gradeCard(undefined, false, NOW - 2 * HOUR) } }),
  );
  assert.deepEqual(evidence['verb:maksāt'], {
    correct: 2,
    wrong: 3,
    at: NOW - HOUR,
    missedAt: NOW - HOUR,
  });
});

test('a right answer after a mistake in another exercise ends the mistake', () => {
  const missed = saved('darbibas-vardi-v2', {
    records: { maksāt: applyResult(undefined, false, NOW - 2 * HOUR) },
  });
  assert.equal(collect(missed)['verb:maksāt'].missedAt, NOW - 2 * HOUR);
  const matched = saved('darbibas-vards', {
    stats: { 'maksāt|to pay, to cost': { correct: 2, incorrect: 0, lastSeen: NOW } },
  });
  assert.equal(collect(missed, matched)['verb:maksāt'].missedAt, 0);
  assert.equal(collect(matched, missed)['verb:maksāt'].missedAt, 0);
});

test('forms keep their latest answer, and the third person is one form', () => {
  assert.equal(formId('Mēģināt', 'future', '3p'), 'mēģināt|future|3s');
  const evidence = collect(
    saved('conjugation-sprint', {
      recent: rememberAnswer({}, formId('mēģināt', 'conditional', '1s'), false, NOW),
    }),
    saved('endings-builder', {
      itemProgress: { 'apkure|GEN|PL': 0, 'apkure|DAT|SG': 3, 'apkure|LOC|SG': 1 },
      recent: rememberAnswer({}, 'apkure|LOC|SG', false, NOW),
    }),
  );
  assert.equal(evidence['form:mēģināt|conditional|1s'].missedAt, NOW);
  assert.deepEqual(evidence['ending:apkure|LOC|SG'], {
    correct: 0,
    wrong: 1,
    at: NOW,
    missedAt: NOW,
  });
  // Practice from before the latest answers were kept says how well a form went, not when.
  assert.deepEqual(evidence['ending:apkure|GEN|PL'], { correct: 0, wrong: 1, at: 0, missedAt: 0 });
  assert.equal(evidence['ending:apkure|DAT|SG'].correct, 3);
});

test('the copies of a browser and an account count once', () => {
  const older = { 'būt|to be': { correct: 1, incorrect: 2, lastSeen: NOW - HOUR } };
  const newer = { 'būt|to be': { correct: 3, incorrect: 2, lastSeen: NOW } };
  for (const order of [
    [older, newer],
    [newer, older],
    [newer, newer],
  ])
    assert.deepEqual(
      collect(...order.map((stats) => saved('darbibas-vards', { stats })))['verb:būt'],
      {
        correct: 3,
        wrong: 2,
        at: NOW,
        missedAt: 0,
      },
    );
});

test('only the newest answers are kept', () => {
  let recent = {};
  for (let index = 0; index < MAX_RECENT_ANSWERS + 5; index += 1)
    recent = rememberAnswer(recent, `w${index}`, true, NOW + index);
  assert.equal(Object.keys(recent).length, MAX_RECENT_ANSWERS);
  assert.ok(!recent.w4);
  assert.ok(recent.w5);
  assert.equal(rememberAnswer(recent, 'w5', false, NOW * 2).w5.correct, false);
});

test('reading an exercise never writes, and a damaged record is left out', () => {
  const values = { 'llb1:progress:v1:flash-cards:guest': '{"data":1}' };
  const storage = {
    getItem: (key) => values[key] ?? null,
    setItem: () => assert.fail('the review must not write'),
    removeItem: () => assert.fail('the review must not remove'),
  };
  for (const gameId of REVIEW_SOURCES) assert.equal(readLocalSource(gameId, null, storage), null);
});
