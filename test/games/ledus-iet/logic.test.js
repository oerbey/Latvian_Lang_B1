import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  adjectiveForm,
  buildCrossing,
  buildMistakes,
  FLOES,
  joinNouns,
  JUMPS,
  RIVERS,
  SENTENCES_PATH,
  solve,
} from '../../../src/games/ledus-iet/logic.js';

const data = JSON.parse(
  readFileSync(new URL(`../../../${SENTENCES_PATH}`, import.meta.url), 'utf8'),
);
const sentences = joinNouns(data);
const find = (id) => sentences.find((sentence) => sentence.id === id);
const GAPS = ['adjective', 'noun'];
const CASES = ['nom', 'gen', 'dat', 'acc', 'loc'];

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

test('adjectives take the indefinite and definite endings of both genders', () => {
  const forms = (...features) =>
    CASES.map((name) => adjectiveForm('zils', ...features, name)).join(' ');
  assert.equal(forms('indefinite', 'm', 'sg'), 'zils zila zilam zilu zilā');
  assert.equal(forms('indefinite', 'm', 'pl'), 'zili zilu ziliem zilus zilos');
  assert.equal(forms('indefinite', 'f', 'sg'), 'zila zilas zilai zilu zilā');
  assert.equal(forms('indefinite', 'f', 'pl'), 'zilas zilu zilām zilas zilās');
  assert.equal(forms('definite', 'm', 'sg'), 'zilais zilā zilajam zilo zilajā');
  assert.equal(forms('definite', 'm', 'pl'), 'zilie zilo zilajiem zilos zilajos');
  assert.equal(forms('definite', 'f', 'sg'), 'zilā zilās zilajai zilo zilajā');
  assert.equal(forms('definite', 'f', 'pl'), 'zilās zilo zilajām zilās zilajās');
  assert.equal(adjectiveForm('garš', 'indefinite', 'm', 'sg', 'nom'), 'garš');
  assert.equal(adjectiveForm('garš', 'definite', 'm', 'sg', 'acc'), 'garo');
});

test('every sentence has a known noun and its own id', () => {
  assert.equal(new Set(sentences.map(({ id }) => id)).size, sentences.length);
  assert.ok(sentences.every(({ noun }) => noun));
  const used = new Set(sentences.map(({ noun }) => noun.id));
  assert.deepEqual(
    data.nouns.filter(({ id }) => !used.has(id)),
    [],
  );
});

test('definite endings stand after a demonstrative, and indefinite ones never do', () => {
  const demonstrative =
    /(?:^|\s)(?:š(?:is|ī|ie|īs|o|os|ai|iem|īm|ajā|ajos|ajās)|t(?:as|ie|ās|o|os|am|ām|ajā))$/i;
  for (const { id, before, endings } of sentences)
    assert.equal(demonstrative.test(before), endings === 'definite', id);
});

test('each gap leaves enough mistakes, and never the right word', () => {
  for (const sentence of sentences)
    for (const gap of GAPS) {
      const mistakes = buildMistakes(sentence, gap);
      assert.ok(mistakes.length >= FLOES - 1, `${sentence.id} ${gap}`);
      assert.ok(!mistakes.includes(solve(sentence)[gap]));
    }
});

test('forms that would also be correct are never offered as mistakes', () => {
  const adjectives = (id) => buildMistakes(find(id), 'adjective');
  // The new pharmacy is as good as a new pharmacy.
  assert.ok(!adjectives('jauns-aptieka-nom-sg').includes('jaunā'));
  // “Augsti kalnos” is high up in the mountains.
  assert.ok(!adjectives('augsts-kalns-loc-pl').includes('augsti'));
  // “Šis vecā nams” is this old man's house.
  assert.ok(!adjectives('vecs-nams-nom-sg').includes('vecā'));
  // Speakers shorten “mazajā”.
  assert.ok(!adjectives('mazs-ciems-loc-sg').includes('mazā'));
  assert.ok(!adjectives('kluss-iela-loc-sg').includes('klusu'));
  assert.ok(!buildMistakes(find('vecs-avize-acc-pl'), 'noun').includes('avīzi'));
});

test('the indefinite ending is a mistake after šis and tas', () => {
  assert.ok(buildMistakes(find('vecs-nams-nom-sg'), 'adjective').includes('vecs'));
});

test('a crossing has eight different sentences with one right floe each', () => {
  for (const river of Object.keys(RIVERS))
    for (let seed = 1; seed <= 100; seed += 1) {
      const jumps = buildCrossing(sentences, river, {}, seeded(seed));
      assert.equal(jumps.length, JUMPS);
      assert.equal(new Set(jumps.map(({ sentence }) => sentence.id)).size, JUMPS);
      assert.equal(jumps.filter(({ gap }) => gap === 'noun').length, JUMPS / 2);
      for (const kind of RIVERS[river])
        assert.equal(
          jumps.filter(({ sentence }) => sentence.endings === kind).length,
          JUMPS / RIVERS[river].length,
        );
      for (const { floes, answer } of jumps) {
        assert.equal(new Set(floes).size, FLOES);
        assert.ok(floes.includes(answer));
      }
    }
});

test('a sentence that went wrong comes back on the next crossing', () => {
  const stats = { 'liels-galds-nom-sg': { correct: 0, incorrect: 1, lastSeen: 1 } };
  for (const seed of [1, 2, 3]) {
    const jumps = buildCrossing(sentences, 'gauja', stats, seeded(seed));
    assert.ok(jumps.some(({ sentence }) => sentence.id === 'liels-galds-nom-sg'));
  }
});
