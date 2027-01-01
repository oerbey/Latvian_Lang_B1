import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { buildRounds } from '../../src/games/endings-builder/rounds.js';
import { splitSentence } from '../../src/games/flash-cards/logic.js';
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
const verbs = await read('topic-words/verbs.json');
const listTenses = ({ forms: { present, past, future } }) =>
  [present, past, future].flatMap((tense) => Object.values(tense));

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
  assert.ok(checked > 1000);
});

const listForms = ({ m, f, sg, pl }) =>
  [m?.sg, m?.pl, f?.sg, f?.pl, sg, pl].flatMap((table) => Object.values(table ?? {}));

test('every checked word has one sentence that uses a confirmed form of it', async () => {
  const sentences = await read('topic-words/sentences.json');
  const known = [
    ...words.map(({ lv, forms: table }) => [lv, listForms(table)]),
    ...verbs.map((verb) => [verb.lv, listTenses(verb)]),
  ];
  assert.deepEqual(
    sentences.map(({ word }) => word),
    known.map(([lv]) => lv),
  );
  for (const [index, { word, lv, en, ru }] of sentences.entries()) {
    assert.match(lv, /^[^[\]]*\[[^[\]]+\][^[\]]*[.!?]$/, word);
    assert.ok(known[index][1].includes(splitSentence(lv).word), word);
    assert.match(en, /[.!?]$/, word);
    assert.match(ru, /[а-яё].*[.!?]$/i, word);
  }
});

test('the flash cards show confirmed forms and the current sentences', async () => {
  const cards = await read('topic-words/cards.json');
  const sentences = await read('topic-words/sentences.json');
  assert.deepEqual(
    Object.keys(cards),
    [...words, ...verbs].map(({ lv }) => lv),
  );
  for (const { lv, forms } of words) {
    const known = listForms(forms);
    assert.ok(Object.values(cards[lv].forms).every((form) => known.includes(form)));
  }
  for (const { word, ...sentence } of sentences) assert.deepEqual(cards[word].sentence, sentence);
});

test('Ledus iet! declines topic words as they were confirmed', async () => {
  const { nouns } = await read('ledus-iet/sentences.json');
  const byLemma = new Map(words.map((word) => [word.lv, word.forms]));
  const shared = nouns.filter(({ id }) => byLemma.has(id));
  assert.ok(shared.length >= 15);
  for (const { id, gender, sg, pl } of shared) {
    const forms = byLemma.get(id);
    assert.deepEqual([sg, pl], [Object.values(forms.sg), Object.values(forms.pl)], id);
    assert.equal(gender, forms.type.includes('feminine') ? 'f' : 'm');
  }
});

test('the checked verbs are in the shared list once, with their confirmed forms', async () => {
  const list = await read('words.json');
  for (const { lv, en, ru, forms: conj } of verbs)
    assert.deepEqual(
      list.filter((row) => row.lv === lv),
      [{ lv, en, ru, conj }],
    );
  // An exercise that asks for a verb by its meaning needs one right answer.
  for (const { lv, en, ru } of verbs)
    assert.ok(!list.some((row) => row.lv !== lv && (row.en === en || row.ru === ru)), lv);
});

test('the offline copy of the verbs is the current list', async () => {
  const source = await readFile(new URL('../../data/words.offline.js', import.meta.url), 'utf8');
  const scope = { window: {} };
  runInNewContext(source, scope);
  assert.equal(
    JSON.stringify(scope.window.__LATVIAN_WORDS__),
    JSON.stringify(await read('words.json')),
  );
});
