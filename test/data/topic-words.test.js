import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildRounds } from '../../src/games/endings-builder/rounds.js';
import { normalizeLvEnUnits } from '../../src/games/english-latvian-arcade/logic.js';
import { dealMatch } from '../../src/games/week1/logic.js';
import { TOPICS } from '../../src/lib/topic-words.js';

const read = async (path) =>
  JSON.parse(await readFile(new URL(`../../data/${path}`, import.meta.url), 'utf8'));
const readUnits = async (folder) => {
  const { units } = await read(`${folder}/units.json`);
  return Promise.all(units.map(({ file }) => read(`${folder}/${file}`)));
};
const words = await read('topic-words/confirmed.json');

test('every topic pairs its own words in both languages, apart from the verbs', async () => {
  const topicWords = new Set(words.map(({ lv }) => lv));
  for (const lang of ['en', 'ru']) {
    const data = { units: await readUnits(`lv-${lang}`) };
    for (const { id } of TOPICS) {
      const round = dealMatch(data, { lang, deckSizeMode: 'full', topic: id });
      const expected = words.filter(({ group }) => group === id).slice(0, 15);
      assert.equal(round.length, expected.length);
      assert.ok(
        round.every(({ lv }) => words.some((word) => word.lv === lv && word.group === id)),
        `${lang} ${id}`,
      );
    }
    for (let i = 0; i < 20; i += 1)
      assert.ok(
        dealMatch(data, { lang, deckSizeMode: 'full' }).every(({ lv }) => !topicWords.has(lv)),
      );
  }
});

test('no two topic words share a translation, so a pair has one answer', () => {
  for (const lang of ['en', 'ru'])
    assert.equal(new Set(words.map((word) => word[lang])).size, words.length);
});

test('Word Catcher offers every topic word', async () => {
  const pairs = new Set(normalizeLvEnUnits(await readUnits('lv-en')).map(({ lv }) => lv));
  assert.deepEqual(
    words.filter(({ lv }) => !pairs.has(lv)),
    [],
  );
});

test('Endings Builder builds exactly the confirmed forms', async () => {
  const items = await read('endings-builder/items.json');
  assert.equal(new Set(items.map(({ id }) => id)).size, items.length);
  const byLemma = new Map(words.map((word) => [word.lv, word]));
  let checked = 0;
  for (const { item, gram, fullForm } of buildRounds(items)) {
    const forms = byLemma.get(item.translation.lv)?.forms;
    if (!forms) continue;
    const table = gram.gender ? forms[gram.gender.toLowerCase()] : forms;
    assert.equal(fullForm, table[gram.number.toLowerCase()][gram.case.toLowerCase()]);
    checked += 1;
  }
  assert.ok(checked > 500);
});
