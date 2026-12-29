import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PREFIXES,
  dealMatch,
  forgeOptions,
  forgeTasks,
  mismatchHint,
  resultsToCsv,
} from '../../../src/games/week1/logic.js';

const entry = (lv, translations, extra = {}) => ({
  translations: { lv, ...translations },
  games: ['match'],
  ...extra,
});
const units = (entries) => ({ units: [{ name: 'u', entries }] });
const many = units(Array.from({ length: 20 }, (_, i) => entry(`lv${i}`, { en: `en${i}` })));

test('the full deck has at most 15 pairs and the automatic one fits a phone', () => {
  const size = (options) =>
    dealMatch(many, { lang: 'en', deckSizeMode: 'auto', ...options }).length;
  assert.equal(size({ deckSizeMode: 'full' }), 15);
  assert.equal(size({}), 8);
  assert.equal(size({ shortScreen: true }), 6);
});

test('a round holds different words, and no more than the deck has', () => {
  const words = dealMatch(many, { lang: 'en', deckSizeMode: 'full' }).map(({ lv }) => lv);
  assert.equal(new Set(words).size, 15);
  assert.equal(
    dealMatch(units([entry('a', { en: 'a' })]), { lang: 'en', deckSizeMode: 'auto' }).length,
    1,
  );
  assert.deepEqual(dealMatch({ units: [] }, { lang: 'en', deckSizeMode: 'auto' }), []);
});

test('a round uses only words that have the chosen translation', () => {
  const data = units([entry('braukt', { ru: 'ехать' }), entry('iet', { en: 'go' })]);
  assert.deepEqual(dealMatch(data, { lang: 'ru', deckSizeMode: 'auto' }), [
    { lv: 'braukt', ru: 'ехать', tags: [] },
  ]);
});

test('a wrong pair is explained by its first difference', () => {
  const copy = {
    reflexive: 'reflexive',
    prefix: 'Prefix: {note}',
    lookAtPrefix: 'look',
    tryAgain: 'again',
  };
  const notes = { 'prefix:iz': 'costs $& more' };
  const word = (...tags) => ({ tags });
  const hint = (a, b) => mismatchHint(a, b, notes, copy);
  assert.equal(hint(word('reflexive'), word('prefix:iz')), 'reflexive');
  // The note is inserted as it is, even when it looks like a replacement pattern.
  assert.equal(hint(word('prefix:iz'), word('prefix:pa')), 'Prefix: costs $& more');
  assert.equal(hint(word(), word('prefix:pa')), 'Prefix: look');
  assert.equal(hint(word(), word()), 'again');
});

test('prefix tasks use the chosen language and fall back to English', () => {
  const task = (base, translations, games = ['forge']) => ({
    base,
    correct: 'iz',
    translations,
    games,
  });
  const forge = [
    task('iet', { en: 'go out', ru: 'выйти' }),
    task('nest', { en: 'carry out' }),
    task('lidot', {}),
    task('kāpt', { en: 'climb' }, ['match']),
  ];
  const tasks = forgeTasks({ forge }, 'ru');
  assert.deepEqual(
    tasks.map(({ clue }) => clue),
    ['выйти', 'carry out'],
  );
});

test('a prefix task offers five different prefixes and always the right one', () => {
  for (const correct of ALL_PREFIXES) {
    const options = forgeOptions(correct);
    assert.equal(new Set(options).size, 5);
    assert.ok(options.includes(correct));
    assert.ok(options.every((prefix) => ALL_PREFIXES.includes(prefix)));
  }
});

test('results become one CSV line each with the answers quoted', () => {
  const csv = resultsToCsv([
    { mode: 'FORGE', ts: 'now', correct: 1, total: 1, time: 2.5, details: [{ clue: 'a "b", c' }] },
  ]);
  const [head, line] = csv.split('\n');
  assert.equal(head, 'mode,timestamp,correct,total,time_s,detail');
  assert.equal(line, 'FORGE,now,1,1,2.5,"[{""clue"":""a \\""b\\"", c""}]"');
  assert.equal(resultsToCsv([]), head);
});
