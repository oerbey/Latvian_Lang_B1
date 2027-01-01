import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildRoundBrief,
  explainEnding,
  explainTyped,
  formatGramLabel,
  resolveGramColumnKey,
} from '../../../src/games/endings-builder/ui.js';
import { buildRounds } from '../../../src/games/endings-builder/rounds.js';
import { setStrings } from '../../../src/lib/i18n.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8'));

const strings = {
  cases: {
    NOM: 'Nominative',
    GEN: 'Genitive',
  },
  labels: {
    columns: {
      SG: 'Singular',
      SG_F: 'SG fem',
    },
  },
  round: {
    eyebrow: 'Round {round}',
    targetTemplate: 'Build the {gram} form.',
    wordTemplate: 'Word: {lemma} ({meaning})',
  },
};

test('resolveGramColumnKey handles nouns and adjectives', () => {
  assert.equal(resolveGramColumnKey({ case: 'GEN', number: 'SG' }), 'SG');
  assert.equal(resolveGramColumnKey({ case: 'NOM', number: 'SG', gender: 'F' }), 'SG_F');
});

test('formatGramLabel localizes case and number labels', () => {
  const nounLabel = formatGramLabel({ case: 'GEN', number: 'SG' }, strings);
  const adjectiveLabel = formatGramLabel({ case: 'NOM', number: 'SG', gender: 'F' }, strings);

  assert.equal(nounLabel, 'Genitive · Singular');
  assert.equal(adjectiveLabel, 'Nominative · SG fem');
});

test('buildRoundBrief composes target and bilingual lexeme metadata', () => {
  const round = {
    item: {
      stem: 'skolotāj',
      translation: { lv: 'skolotājs', en: 'teacher' },
    },
    gram: { case: 'GEN', number: 'SG' },
  };
  const brief = buildRoundBrief({ round, state: { roundNumber: 3 }, strings });

  assert.equal(brief.eyebrow, 'Round 3');
  assert.equal(brief.title, 'Build the Genitive · Singular form.');
  assert.equal(brief.meta, 'Word: skolotājs (teacher)');
});

test('a wrong ending or typed form is named by its cases in the table of the word', () => {
  const rounds = buildRounds(readJson('data/endings-builder/items.json'));
  const english = readJson('i18n/en.json');
  setStrings(english);
  const round = rounds.find(({ id }) => id === 'skolotajs|GEN|SG');
  assert.equal(
    explainEnding(round, '-am', english.endingsBuilder),
    '-am: Dative · Singular. Needed here: Genitive · Singular.',
  );
  assert.match(explainEnding(round, '-es', english.endingsBuilder), /has no ending -es\./);
  assert.match(
    explainTyped(round, 'skolotājam', english.endingsBuilder),
    /^“skolotājam”: Dative · Singular\./,
  );
  assert.match(
    explainTyped(round, 'skolotajs', english.endingsBuilder),
    /^“skolotājs” has no form “skolotajs”\./,
  );

  // A softened stem belongs to some slots only.
  const stairs = rounds.find(({ id }) => id === 'kapnes|GEN|PL');
  assert.match(explainTyped(stairs, 'kāpnu', english.endingsBuilder), /has no form “kāpnu”/);
});

test('a label that ends in an abbreviation does not double the full stop', () => {
  const rounds = buildRounds(readJson('data/endings-builder/items.json'));
  for (const code of ['lv', 'en', 'ru']) {
    const texts = readJson(`i18n/${code}.json`);
    setStrings(texts);
    rounds.forEach((round) => {
      const text = explainEnding(round, '-os', texts.endingsBuilder);
      assert.doesNotMatch(text, /\.\.|\{/, `${code} ${round.id}`);
    });
  }
});
