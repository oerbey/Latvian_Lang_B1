import test from 'node:test';
import assert from 'node:assert/strict';

import { getEnding } from '../../../src/games/endings-builder/endings-resolver.js';
import { buildRounds } from '../../../src/games/endings-builder/rounds.js';

test('Decl1 masc GEN.SG is -a', () => {
  const out = getEnding({
    pos: 'nouns',
    schema: 'decl1_masc',
    gram: { case: 'GEN', number: 'SG' },
  });
  assert.equal(out, '-a');
});

test('the 2nd and 5th declension soften the stem only where the language does', () => {
  const gram = (name, number) => ({ case: name, number });
  const noun = (id, stem, softStem, schema, grams) => ({
    id,
    stem,
    softStem,
    schema,
    grams,
    pos: 'nouns',
  });
  const rounds = buildRounds([
    noun('ledusskapis', 'ledusskap', 'ledusskapj', 'decl2_masc', [
      gram('DAT', 'SG'),
      gram('GEN', 'SG'),
      gram('LOC', 'PL'),
    ]),
    noun('bilete', 'biļet', 'biļeš', 'decl5_fem', [gram('GEN', 'SG'), gram('GEN', 'PL')]),
    // A word whose consonant does not change has no softStem.
    noun('frizieris', 'frizier', undefined, 'decl2_masc', [gram('GEN', 'SG')]),
  ]);
  assert.deepEqual(
    rounds.map(({ stem, fullForm }) => [stem, fullForm]),
    [
      ['ledusskap', 'ledusskapim'],
      ['ledusskapj', 'ledusskapja'],
      ['ledusskapj', 'ledusskapjos'],
      ['biļet', 'biļetes'],
      ['biļeš', 'biļešu'],
      ['frizier', 'friziera'],
    ],
  );
});
