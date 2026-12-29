import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filledGaps,
  getMultiplier,
  normalizeAnswer,
  placeStopLabels,
} from '../../../src/games/travel-tracker/ui.js';

const viewBox = { width: 800, height: 500 };

test('points grow from the third and the sixth right answer in a row', () => {
  assert.deepEqual([0, 2, 3, 5, 6, 12].map(getMultiplier), [1, 1, 2, 2, 3, 3]);
});

test('typed answers ignore case and outer spaces but keep Latvian letters', () => {
  assert.equal(normalizeAnswer('  Iebraucām '), 'iebraucām');
  assert.notEqual(normalizeAnswer('iebraucam'), normalizeAnswer('iebraucām'));
});

test('one gap keeps the given form, two gaps take the listed ones in order', () => {
  const answers = ['brauksim', 'izbrauksim'];
  assert.deepEqual(filledGaps({ gap: 'Mēs ____ uz Rīgu.', answers }, 'izbrauksim'), ['izbrauksim']);
  assert.deepEqual(filledGaps({ gap: 'Mēs ____ un ____.', answers }, 'izbrauksim'), answers);
});

test('names of neighbouring stops point away from each other', () => {
  const [cesis, valmiera] = placeStopLabels({ x: 500, y: 170 }, { x: 520, y: 160 }, viewBox);
  assert.equal(cesis.anchor, 'end');
  assert.equal(valmiera.anchor, 'start');
});

test('a name near the edge of the map turns inwards', () => {
  const [ventspils, daugavpils] = placeStopLabels({ x: 120, y: 250 }, { x: 650, y: 320 }, viewBox);
  assert.equal(ventspils.anchor, 'start');
  assert.equal(daugavpils.anchor, 'end');
});
