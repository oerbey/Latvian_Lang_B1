import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyConjugationSprint } from '../../../src/games/conjugation-sprint/legacy-progress.js';
import { conjugationSprintProgress as progress } from '../../../src/lib/progress/conjugation-sprint.js';

test('legacy sprint scores and pace belong to the guest with unknown historical answers', () => {
  const storage = {
    getItem: () =>
      JSON.stringify({
        games: {
          'conjugation-sprint': {
            data: {
              bestScore: 18,
              bestStreak: 7,
              preferredPaceMode: 'timed',
              lastPlayedISO: '2026-12-05T10:00:00.000Z',
            },
          },
        },
      }),
  };
  assert.equal(readLegacyConjugationSprint(storage, 'account'), null);
  const { data } = readLegacyConjugationSprint(storage, null);
  assert.equal(data.paceMode, 'timed');
  assert.equal(data.tenseMode, 'random');
  assert.deepEqual(progress.summarize(data), {
    attempts: null,
    correct: null,
    accuracy: null,
    lastPlayedAt: null,
    bestScore: 18,
    bestStreak: 7,
  });
});

test('sprint progress validates preferences and keeps timer state out of the store', () => {
  const data = { ...progress.createDefault(), attempts: 2, correct: 1, remainingMs: 2000 };
  assert.equal(progress.summarize(data).accuracy, 50);
  assert.equal(progress.normalize(data).remainingMs, undefined);
  assert.match(progress.validate({ ...data, attempts: null }), /counts/);
  assert.match(progress.validate({ ...data, tenseMode: 'invalid' }), /preferences/);
});
test('the conditional can be saved as a choice, and older saves stay valid', () => {
  const older = { ...progress.createDefault(), tenseMode: 'future' };
  assert.equal(progress.validate(older), null);
  assert.equal(progress.normalize({ ...older, tenseMode: 'conditional' }).tenseMode, 'conditional');
});
