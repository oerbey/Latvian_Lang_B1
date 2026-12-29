import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mostRecent,
  readCloudExercises,
  readLocalExercises,
} from '../../src/lib/recent-exercises.js';
import { getProgressAdapter } from '../../src/lib/progress/index.js';

const owner = `extid:${'a'.repeat(64)}`;

function storageWith(records) {
  const values = new Map(
    Object.entries(records).map(([key, value]) => [`llb1:progress:v1:${key}`, value]),
  );
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: () => assert.fail('reading recent exercises must not write'),
    removeItem: () => assert.fail('reading recent exercises must not remove'),
  };
}

function record(gameId, changes) {
  const data = { ...getProgressAdapter(gameId).createDefault(), ...changes };
  return JSON.stringify({ data, revision: null, pending: false });
}

const ids = (entries) => entries.map(({ exercise }) => exercise.id);

test('recent exercises come newest first and undated progress goes last', () => {
  const storage = storageWith({
    'word-quest:guest': record('word-quest', { xp: 40 }),
    'conjugation-sprint:guest': record('conjugation-sprint', {
      attempts: 2,
      correct: 1,
      lastPlayedAt: '2026-12-01T10:00:00.000Z',
    }),
    'passive-lab:guest': record('passive-lab', {
      attempts: 1,
      correct: 1,
      lastPlayedAt: '2026-12-20T10:00:00.000Z',
    }),
  });
  const entries = readLocalExercises(null, storage);
  assert.deepEqual(ids(mostRecent(entries, 3)), [
    'passive-lab',
    'conjugation-sprint',
    'word-quest',
  ]);
  assert.deepEqual(ids(mostRecent(entries, 1)), ['passive-lab']);
});

test('untouched, damaged and other owners\u2019 records are not recent exercises', () => {
  const played = { attempts: 1, correct: 1, lastPlayedAt: '2026-12-20T10:00:00.000Z' };
  const storage = storageWith({
    'form-factory:guest': '{broken',
    'week1:guest': record('week1', {}),
    [`passive-lab:${owner}`]: record('passive-lab', played),
  });
  assert.deepEqual(readLocalExercises(null, storage), []);
  assert.deepEqual(ids(readLocalExercises(owner, storage)), ['passive-lab']);
});

test('the account summary adds exercises and the newer date wins', () => {
  const saved = (gameId, lastPlayedAt) => ({ gameId, status: 'saved', summary: { lastPlayedAt } });
  const cloud = readCloudExercises([
    saved('passive-lab', '2026-12-25T10:00:00.000Z'),
    saved('week1', '2026-12-10T10:00:00.000Z'),
    { gameId: 'form-factory', status: 'not-started', summary: null },
    saved('unknown-exercise', '2026-12-25T10:00:00.000Z'),
  ]);
  const older = { ...cloud[0], lastPlayed: Date.parse('2026-12-01T10:00:00.000Z') };
  const recent = mostRecent([older, ...cloud], 3);
  assert.deepEqual(ids(recent), ['passive-lab', 'week1']);
  assert.equal(recent[0].lastPlayed, Date.parse('2026-12-25T10:00:00.000Z'));
});
