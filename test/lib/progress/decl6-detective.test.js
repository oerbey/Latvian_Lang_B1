import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyDecl6Detective } from '../../../src/games/decl6-detective/legacy-progress.js';
import { decl6DetectiveProgress as progress } from '../../../src/lib/progress/decl6-detective.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });
const earlier = { xp: 90, streak: 6, lastPlayedISO: '2026-12-06T10:00:00.000Z' };

test('legacy detective results keep the best streak for the guest', () => {
  for (const entries of [
    { 'llb1:progress': JSON.stringify({ games: { 'decl6-detective': { data: earlier } } }) },
    { 'llb1:decl6-detective:progress': JSON.stringify(earlier) },
  ]) {
    const storage = storageWith(entries);
    assert.equal(readLegacyDecl6Detective(storage, 'account'), null);
    const { data } = readLegacyDecl6Detective(storage, null);
    assert.equal(data.bestStreak, 6);
    assert.deepEqual(progress.summarize(data), {
      xp: 90,
      bestScore: 0,
      attempts: null,
      correct: null,
      accuracy: null,
      lastPlayedAt: earlier.lastPlayedISO,
    });
  }
  assert.equal(readLegacyDecl6Detective(storageWith({}), null), null);
});

test('invalid detective snapshots are rejected', () => {
  const data = { ...progress.createDefault(), attempts: 4, correct: 3 };
  assert.equal(progress.validate(data), null);
  for (const bad of [{ schemaVersion: 2 }, { xp: -1 }, { bestScore: 1.5 }, { correct: 5 }])
    assert.notEqual(progress.validate({ ...data, ...bad }), null);
});
