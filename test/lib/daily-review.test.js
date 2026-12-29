import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysBetween, suggestReview } from '../../src/lib/daily-review.js';
import { getProgressAdapter } from '../../src/lib/progress/index.js';

const NOW = new Date(2026, 11, 20, 12).getTime();
const daysAgo = (days) => new Date(2026, 11, 20 - days, 12).toISOString();
const owner = `extid:${'a'.repeat(64)}`;

function storageWith(records) {
  const values = new Map(
    Object.entries(records).map(([key, [gameId, changes]]) => [
      `llb1:progress:v1:${key}`,
      JSON.stringify({
        data: { ...getProgressAdapter(gameId).createDefault(), ...changes },
        revision: null,
        pending: false,
      }),
    ]),
  );
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: () => assert.fail('a suggestion must not write'),
    removeItem: () => assert.fail('a suggestion must not remove'),
  };
}

const guest = (records) =>
  storageWith(
    Object.fromEntries(Object.entries(records).map(([id, data]) => [`${id}:guest`, [id, data]])),
  );
const suggest = (records, cloud) => {
  const found = suggestReview(null, guest(records), cloud, NOW);
  return found && [found.exercise.id, found.reason, found.value];
};

const played = (attempts, correct, days) => ({ attempts, correct, lastPlayedAt: daysAgo(days) });
const adaptive = (days, ...due) => ({
  lastAnswerISO: daysAgo(days),
  records: Object.fromEntries(
    due.map((dueAt, index) => [`v${index}`, { box: 1, dueAt, seen: 1, correct: 1, wrong: 0 }]),
  ),
});
const matching = (days, ...pairs) => ({
  stats: Object.fromEntries(
    pairs.map(([correct, incorrect], index) => [
      `w${index}|e`,
      { correct, incorrect, lastSeen: Date.parse(daysAgo(days)) },
    ]),
  ),
});

test('nothing is suggested to a new visitor or right after practice', () => {
  assert.equal(suggest({}), null);
  assert.equal(suggest({ 'passive-lab': played(20, 5, 0) }), null);
  assert.equal(suggest({ 'darbibas-vardi-v2': adaptive(0, NOW - 1) }), null);
  assert.equal(suggest({ 'passive-lab': played(20, 19, 2) }), null);
});

test('due reviews come first, then missed words, weak results and old practice', () => {
  const records = {
    'darbibas-vardi-v2': adaptive(1, NOW - 1, NOW, NOW + 1),
    'darbibas-vards': matching(1, [1, 1], [3, 1], [1, 0]),
    'passive-lab': played(20, 9, 1),
    'conjugation-sprint': played(20, 19, 9),
  };
  assert.deepEqual(suggest(records), ['darbibas-vardi-v2', 'due', 2]);
  delete records['darbibas-vardi-v2'];
  assert.deepEqual(suggest(records), ['darbibas-vards', 'missed', 1]);
  delete records['darbibas-vards'];
  assert.deepEqual(suggest(records), ['passive-lab', 'weak', 45]);
  delete records['passive-lab'];
  assert.deepEqual(suggest(records), ['conjugation-sprint', 'old', 9]);
});

test('the weakest and the oldest exercise win, and a few answers are not called weak', () => {
  const weak = { 'passive-lab': played(20, 12, 1), 'duty-dispatcher': played(20, 6, 1) };
  assert.deepEqual(suggest(weak), ['duty-dispatcher', 'weak', 30]);
  assert.equal(suggest({ 'passive-lab': played(9, 1, 6) }), null);
  const old = { 'passive-lab': played(9, 1, 7), 'duty-dispatcher': played(5, 5, 12) };
  assert.deepEqual(suggest(old), ['duty-dispatcher', 'old', 12]);
});

test('newer practice on another device replaces what this browser knows', () => {
  const records = { 'darbibas-vardi-v2': adaptive(3, NOW - 1) };
  const cloud = (days) => [
    {
      gameId: 'darbibas-vardi-v2',
      status: 'saved',
      summary: { attempts: 40, accuracy: 50, lastPlayedAt: daysAgo(days) },
    },
    { gameId: 'passive-lab', status: 'not-started', summary: null },
  ];
  assert.deepEqual(suggest(records, cloud(3)), ['darbibas-vardi-v2', 'due', 1]);
  assert.deepEqual(suggest(records, cloud(1)), ['darbibas-vardi-v2', 'weak', 50]);
  assert.equal(suggest(records, cloud(0)), null);
});

test('one owner never sees a suggestion from the progress of another', () => {
  const storage = storageWith({
    [`passive-lab:${owner}`]: ['passive-lab', played(20, 5, 1)],
    'duty-dispatcher:guest': ['duty-dispatcher', played(20, 5, 1)],
  });
  assert.equal(suggestReview(owner, storage, [], NOW).exercise.id, 'passive-lab');
  assert.equal(suggestReview(null, storage, [], NOW).exercise.id, 'duty-dispatcher');
});

test('days are counted by the calendar', () => {
  assert.equal(daysBetween(new Date(2026, 11, 19, 23, 59), new Date(2026, 11, 20, 0, 1)), 1);
  assert.equal(daysBetween(new Date(2026, 11, 20, 0, 1), new Date(2026, 11, 20, 23, 59)), 0);
});
