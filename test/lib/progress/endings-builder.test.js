import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyEndingsBuilder } from '../../../src/games/endings-builder/legacy-progress.js';
import { endingsBuilderProgress as progress } from '../../../src/lib/progress/endings-builder.js';

const storageWith = (entries) => ({ getItem: (key) => entries[key] ?? null });
const practised = { 'maja|NOM|SG': 2, 'maja|GEN|SG': 0, 'zals|NOM|SG|M': 1 };

test('legacy Endings Builder practice belongs to the guest with unknown answer totals', () => {
  const storage = storageWith({
    'llb1:progress': JSON.stringify({
      games: { 'endings-builder': { data: { itemProgress: practised, strict: true } } },
    }),
  });
  assert.equal(readLegacyEndingsBuilder(storage, 'account'), null);
  const guest = readLegacyEndingsBuilder(storage, null);
  assert.equal(guest.data.strict, true);
  assert.deepEqual(progress.summarize(guest.data), {
    attempts: null,
    correct: null,
    accuracy: null,
    lastPlayedAt: null,
    wordsPractised: 2,
  });
});

test('practice still under the oldest keys is restored and broken strengths are dropped', () => {
  const storage = storageWith({
    'eb-progress-v1': JSON.stringify({ ...practised, 'maja|LOC|SG': -1, 'maja|DAT|SG': 'x' }),
    'eb-strict-v1': '1',
  });
  const { data } = readLegacyEndingsBuilder(storage, null);
  assert.deepEqual(data.itemProgress, practised);
  assert.equal(data.strict, true);
  assert.equal(readLegacyEndingsBuilder(storageWith({}), null), null);
});

test('restored snapshots are detached and invalid ones are rejected', () => {
  const data = {
    ...progress.createDefault(),
    itemProgress: { ...practised },
    attempts: 4,
    correct: 3,
    lastPlayedAt: '2026-12-23T10:00:00.000Z',
    checkpoint: { roundId: 'maja|NOM|SG', roundNumber: 5, attempts: 4, correct: 3, streak: 1 },
  };
  const restored = progress.normalize(data);
  restored.itemProgress['maja|NOM|SG'] = 9;
  restored.checkpoint.roundNumber = 9;
  assert.equal(data.itemProgress['maja|NOM|SG'], 2);
  assert.equal(data.checkpoint.roundNumber, 5);
  assert.equal(progress.summarize(data).accuracy, 75);
  assert.equal(
    progress.validate({ ...data, checkpoint: { ...data.checkpoint, roundId: null } }),
    null,
  );
  for (const bad of [
    { schemaVersion: 2 },
    { itemProgress: { a: -1 } },
    { strict: 'yes' },
    { correct: 5 },
    { checkpoint: { ...data.checkpoint, correct: 5 } },
    { checkpoint: { ...data.checkpoint, roundId: 3 } },
  ])
    assert.notEqual(progress.validate({ ...data, ...bad }), null);
});
