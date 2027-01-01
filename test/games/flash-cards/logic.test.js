import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  answerRound,
  applyAnswer,
  buildPrefixCards,
  buildRound,
  buildTopicCards,
  buildTraitCards,
  buildVerbCards,
  describeCards,
  getFront,
  getTranslation,
  listCardIds,
  MAX_BOX,
  REST_DAYS,
  restoreRound,
  ROUND_SIZE,
  splitSentence,
} from '../../../src/games/flash-cards/logic.js';
import { SKIPPED_VERBS } from '../../../src/games/flash-cards/skipped-words.js';

const read = async (path) =>
  JSON.parse(await readFile(new URL(`../../../data/${path}`, import.meta.url), 'utf8'));
const readUnits = async (folder) => {
  const { units } = await read(`${folder}/units.json`);
  return Promise.all(units.map(({ file }) => read(`${folder}/${file}`)));
};

const evening = new Date(2026, 11, 29, 21, 30).getTime();
const midnight = (day) => new Date(2026, 11, 29 + day).getTime();

test('every deck gives complete cards and leaves out the rare verbs', async () => {
  const words = await read('words.json');
  const units = [await readUnits('lv-en'), await readUnits('lv-ru')];
  const decks = {
    topics: buildTopicCards(...units, await read('topic-words/cards.json')),
    verbs: buildVerbCards(words),
    prefixes: buildPrefixCards(...units),
    traits: buildTraitCards(await read('personality/words.json')),
  };
  for (const cards of Object.values(decks)) {
    assert.ok(cards.length > ROUND_SIZE);
    assert.equal(new Set(cards.map(({ id }) => id)).size, cards.length);
    assert.ok(cards.every(({ lv, en }) => lv && en));
  }
  assert.ok([...decks.topics, ...decks.verbs, ...decks.prefixes].every(({ ru }) => ru));
  assert.ok(!decks.verbs.some(({ id }) => SKIPPED_VERBS.has(id)));
  // A word that has left the shared list no longer needs skipping.
  const known = new Set(words.map(({ lv }) => lv.toLocaleLowerCase('lv')));
  assert.deepEqual(
    [...SKIPPED_VERBS].filter((id) => !known.has(id)),
    [],
  );
  // “iziet” is both a verb and a prefix card, and has one schedule.
  const ids = listCardIds(decks);
  assert.equal(ids.filter((id) => id === 'iziet').length, 1);
});

test('only everyday words can start with a sentence', () => {
  const units = [
    { entries: [{ translations: { lv: 'pļava', en: 'meadow' }, tags: ['topic:nature'] }] },
  ];
  const sentence = { lv: 'Govis ganās [pļavā].', en: 'The cows graze.', ru: 'Коровы пасутся.' };
  const [card] = buildTopicCards(units, [], { pļava: { forms: { plural: 'pļavas' }, sentence } });
  assert.deepEqual(card.cases, { plural: 'pļavas' });
  assert.equal(getFront(card, 'sentence'), 'sentence');
  assert.equal(getFront(card, 'lv'), 'lv');
  assert.equal(getFront({ id: 'iet', lv: 'iet' }, 'sentence'), 'translation');
  assert.deepEqual(splitSentence(sentence.lv), {
    before: 'Govis ganās ',
    word: 'pļavā',
    after: '.',
  });
});

test('a verb card has a sentence when the verb was added with one', async () => {
  const details = await read('topic-words/cards.json');
  const cards = buildVerbCards(await read('words.json'), details);
  const find = (lv) => cards.find(({ id }) => id === lv);
  assert.equal(splitSentence(find('saprast').sentence.lv).word, 'saproti');
  assert.equal(getFront(find('saprast'), 'sentence'), 'sentence');
  assert.equal(find('abonēt').sentence, undefined);
  assert.equal(getFront(find('abonēt'), 'sentence'), 'translation');
});

test('verb cards show the forms a verb has, without a subject for third-person verbs', async () => {
  const cards = new Map(buildVerbCards(await read('words.json')).map((card) => [card.id, card]));
  assert.deepEqual(cards.get('adīt').forms, {
    present: ['es adu', 'viņš / viņa ada'],
    past: ['es adīju', 'viņš / viņa adīja'],
  });
  assert.deepEqual(cards.get('vajadzēt').forms, { present: ['vajag'], past: ['vajadzēja'] });
  assert.deepEqual(cards.get('sāpēt').forms, { present: [], past: [] });
});

test('prefix cards name their parts, and a missing Russian translation falls back to English', () => {
  const unit = (key, base, prefixed) => ({
    entries: [
      { translations: { lv: 'iet', [key]: base }, tags: ['base'] },
      { translations: { lv: 'ieiet', [key]: prefixed }, tags: ['prefix:ie'] },
    ],
  });
  const other = { entries: [{ translations: { lv: 'mainīt', en: 'to change' }, tags: ['base'] }] };
  const [base, prefixed] = buildPrefixCards([unit('en', 'to go', 'to enter'), other]);
  assert.equal(base.parts, undefined);
  assert.deepEqual(prefixed.parts, { prefix: 'ie', base: 'iet' });
  assert.deepEqual(getTranslation(prefixed, 'ru'), { text: 'to enter', lang: 'en' });
  const [, russian] = buildPrefixCards(
    [unit('en', 'to go', 'to enter')],
    [unit('ru', 'идти', 'войти')],
  );
  assert.deepEqual(getTranslation(russian, 'ru'), { text: 'войти', lang: 'ru' });
  assert.equal(
    buildPrefixCards([unit('en', 'to go', 'to enter'), other]).some(({ id }) => id === 'mainīt'),
    false,
  );
});

test('a known card rests longer each time, counted in whole days', () => {
  let record;
  let now = evening;
  for (let box = 1; box <= MAX_BOX; box += 1) {
    record = applyAnswer(record, true, now);
    assert.equal(record.box, box);
    const due = new Date(now);
    due.setHours(0, 0, 0, 0);
    due.setDate(due.getDate() + REST_DAYS[box]);
    assert.equal(record.dueAt, due.getTime());
    now = record.dueAt + 9 * 60 * 60 * 1000;
  }
  assert.equal(applyAnswer(record, true, now).box, MAX_BOX);
  assert.equal(applyAnswer(undefined, true, evening).dueAt, midnight(1));
});

test('a missed card starts over, and practising early does not move the next review', () => {
  const resting = { box: 3, dueAt: midnight(5), seen: 3, correct: 3, wrong: 0 };
  assert.deepEqual(applyAnswer(resting, true, evening), { ...resting, seen: 4, correct: 4 });
  assert.deepEqual(applyAnswer(resting, false, evening), {
    box: 0,
    dueAt: evening,
    seen: 4,
    correct: 3,
    wrong: 1,
  });
  // Known on the retry of the same round: back tomorrow.
  const retried = applyAnswer(applyAnswer(resting, false, evening), true, evening);
  assert.deepEqual([retried.box, retried.dueAt], [1, midnight(1)]);
});

test('a round takes due cards first, then new ones, then resting ones', () => {
  const cards = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const record = (dueAt) => ({ box: 1, dueAt, seen: 1, correct: 1, wrong: 0 });
  const records = { b: record(200), d: record(100), e: record(5000) };
  assert.deepEqual(buildRound(cards, records, { now: 1000, rng: () => 0.99 }), [
    'd',
    'b',
    'a',
    'c',
    'e',
  ]);
  const many = Array.from({ length: 25 }, (_, index) => ({ id: `w${index}` }));
  assert.equal(new Set(buildRound(many, {})).size, ROUND_SIZE);
  assert.deepEqual(buildRound([], {}), []);
  assert.deepEqual(
    describeCards(
      cards.map(({ id }) => id),
      { ...records, a: { ...record(9000), box: MAX_BOX } },
      1000,
    ),
    { total: 5, fresh: 1, learning: 3, due: 2, mastered: 1 },
  );
});

test('a missed card returns at the end of the round until it is known', () => {
  let round = { deck: 'verbs', queue: ['a', 'b'], known: [], missed: [] };
  round = answerRound(round, false);
  assert.deepEqual(round, { deck: 'verbs', queue: ['b', 'a'], known: [], missed: ['a'] });
  round = answerRound(round, true);
  round = answerRound(round, false);
  assert.deepEqual(round, { deck: 'verbs', queue: ['a'], known: ['b'], missed: ['a'] });
  round = answerRound(round, true);
  assert.deepEqual(round, { deck: 'verbs', queue: [], known: ['b', 'a'], missed: ['a'] });
});

test('a saved round continues without the words that left the deck', () => {
  const saved = { deck: 'verbs', queue: ['a', 'gone'], known: ['b'], missed: ['gone'] };
  assert.deepEqual(restoreRound(saved, [{ id: 'a' }, { id: 'b' }]), {
    deck: 'verbs',
    queue: ['a'],
    known: ['b'],
    missed: [],
  });
  assert.equal(restoreRound(saved, [{ id: 'b' }]), null);
  assert.equal(restoreRound(null, []), null);
});
