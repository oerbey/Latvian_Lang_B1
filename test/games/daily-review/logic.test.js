import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  answerRound,
  applyAnswer,
  buildCatalogue,
  buildQuestion,
  checkTyped,
  countWaiting,
  getBox,
  getReason,
  KINDS,
  MAX_BOX,
  pickItems,
  restoreRound,
  REVIEW_SIZE,
  trimRecords,
} from '../../../src/games/daily-review/logic.js';
import {
  dailyReviewProgress,
  MAX_RECORDS,
  REST_DAYS,
} from '../../../src/lib/progress/daily-review.js';
import { toDay } from '../../../src/lib/review-memory.js';

const read = (path) =>
  JSON.parse(readFileSync(new URL(`../../../data/${path}`, import.meta.url), 'utf8'));
const readUnits = (base) =>
  read(`${base}/units.json`).units.map(({ file }) => read(`${base}/${file}`));
const catalogue = buildCatalogue({
  words: read('words.json'),
  englishUnits: readUnits('lv-en'),
  russianUnits: readUnits('lv-ru'),
  topicDetails: read('topic-words/cards.json'),
  endingItems: read('endings-builder/items.json'),
});

const NOW = new Date(2027, 0, 5, 21).getTime();
const TODAY = toDay(NOW);
const DAY = 86400000;

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

const practised = (at, changes) => ({ correct: 1, wrong: 0, at, missedAt: 0, ...changes });
const record = (box, due, changes) => ({
  box,
  due,
  at: NOW - 9 * DAY,
  correct: 2,
  wrong: 1,
  ...changes,
});
const pick = (records, evidence, seed = 7) =>
  pickItems(catalogue, records, new Map(Object.entries(evidence)), {
    now: NOW,
    rng: seeded(seed),
  });
const ids = (kind) =>
  [...catalogue.values()].filter((item) => item.kind === kind).map(({ id }) => id);

test('the review asks verbs, everyday words, verb forms and endings', () => {
  assert.deepEqual([...new Set([...catalogue.values()].map(({ kind }) => kind))], [...KINDS]);
  assert.equal(catalogue.get('verb:maksāt').en, 'to pay, to cost');
  assert.equal(catalogue.get('word:apkure').ru, 'отопление');
  assert.equal(catalogue.get('form:mēģināt|future|1s').answer, 'mēģināšu');
  assert.equal(catalogue.get('ending:apkure|GEN|PL').answer, 'apkuru');
  assert.equal(catalogue.get('form:mēģināt|conditional|1s').answer, 'mēģinātu');
  // One third person, and no basic form.
  assert.ok(catalogue.has('form:mēģināt|future|3s'));
  assert.ok(!catalogue.has('form:mēģināt|future|3p'));
  assert.ok(!catalogue.has('ending:apkure|NOM|SG'));
  // With the conditional, a verb that only has the third person has four forms to choose from.
  const only = [...catalogue.values()].filter(({ id }) => id.startsWith('form:vajadzēt|'));
  assert.deepEqual(
    only.map(({ answer }) => answer),
    ['vajag', 'vajadzēja', 'vajadzēs', 'vajadzētu'],
  );
});

test('every item can be asked with four different answers in both languages', () => {
  for (const item of catalogue.values())
    for (const language of item.kind === 'verb' || item.kind === 'word' ? ['en', 'ru'] : ['en'])
      for (const box of [0, 1]) {
        const { options, answer } = buildQuestion(item, box, catalogue, { language });
        const texts = options.map(({ text }) => text);
        assert.equal(new Set(texts).size, 4, item.id);
        assert.ok(texts.includes(answer), item.id);
      }
});

test('a word is recognised first, then recalled, then typed', () => {
  const item = catalogue.get('verb:mēģināt');
  const ask = (box) => {
    const { mode, typed, answer, options } = buildQuestion(item, box, catalogue);
    return [mode, typed, answer, options.length];
  };
  assert.deepEqual(ask(0), ['meaning', false, 'to try, to attempt', 4]);
  assert.deepEqual(ask(1), ['latvian', false, 'mēģināt', 4]);
  assert.deepEqual(ask(2), ['latvian', true, 'mēģināt', 0]);
  const form = catalogue.get('form:mēģināt|future|1s');
  const { options } = buildQuestion(form, 1, catalogue);
  assert.ok(options.every(({ item: { lv, slot } }) => lv === 'mēģināt' && slot.tense === 'future'));
});

test('wrong choices never share a meaning with the right one', () => {
  const item = catalogue.get('verb:pirkt');
  for (let seed = 1; seed < 400; seed += 1) {
    const { options } = buildQuestion(item, 1, catalogue, { rng: seeded(seed) });
    assert.ok(!options.some(({ text }) => text === 'nopirkt'));
  }
  // Nor does one adjective stand among nouns.
  const word = buildQuestion(catalogue.get('word:bagāts'), 1, catalogue);
  assert.ok(word.options.every(({ item: { isAdjective } }) => isAdjective));
});

test('mistakes and due items come first, then practised ones, and new ones fill the ten', () => {
  const [verb, other, third] = ids('verb');
  const [word] = ids('word');
  const [form] = ids('form');
  const [ending] = ids('ending');
  const chosen = pick(
    { [word]: record(1, TODAY), [form]: record(2, TODAY - 3), [other]: record(3, TODAY + 4) },
    {
      [verb]: practised(NOW - DAY, { missedAt: NOW - DAY, wrong: 1 }),
      [ending]: practised(NOW - 2 * DAY),
      [other]: practised(NOW - 20 * DAY, { missedAt: NOW - 20 * DAY }),
      [third]: practised(NOW - 20 * DAY),
      'verb:no such verb': practised(NOW, { missedAt: NOW }),
    },
  );
  assert.equal(chosen.length, REVIEW_SIZE);
  assert.equal(new Set(chosen).size, REVIEW_SIZE);
  for (const id of [verb, word, form, ending, third]) assert.ok(chosen.includes(id), id);
  // It was reviewed after that mistake and rests until its day.
  assert.ok(!chosen.includes(other));
});

test('a first review is mixed, and one kind never fills it while others wait', () => {
  const count = (chosen, kind) => chosen.filter((id) => catalogue.get(id).kind === kind).length;
  for (let seed = 1; seed < 30; seed += 1) {
    const first = pick({}, {}, seed);
    for (const kind of KINDS) assert.ok(count(first, kind) >= 2, kind);
    const kinds = first.map((id) => catalogue.get(id).kind);
    assert.ok(kinds.every((kind, index) => kind !== kinds[index + 1]));
  }
  const missed = Object.fromEntries(
    [...ids('verb').slice(0, 30), ...ids('ending').slice(0, 30)].map((id, index) => [
      id,
      practised(NOW - index, { missedAt: NOW - index }),
    ]),
  );
  const chosen = pick({}, missed);
  // Mistakes fill the ten before anything new does, and both kinds have a share.
  assert.ok(count(chosen, 'verb') >= 4 && count(chosen, 'ending') >= 4);
  assert.equal(count(chosen, 'verb') + count(chosen, 'ending'), REVIEW_SIZE);
  assert.deepEqual(countWaiting(catalogue, {}, new Map(Object.entries(missed)), NOW), {
    missed: 60,
    due: 0,
  });
});

test('only a mistake made after the last review brings an item back early', () => {
  const resting = record(3, TODAY + 4);
  const missedAt = (at) => practised(at, { missedAt: at });
  assert.equal(getReason(resting, missedAt(resting.at - 1), TODAY), 'resting');
  assert.equal(getReason(resting, missedAt(resting.at + 1), TODAY), 'missed');
  assert.equal(getReason(record(3, TODAY), undefined, TODAY), 'due');
  assert.equal(getReason(undefined, practised(0), TODAY), 'practised');
  assert.equal(getReason(undefined, undefined, TODAY), 'new');
});

test('what was practised elsewhere starts further up', () => {
  const box = (correct, wrong) => getBox(undefined, practised(1, { correct, wrong }), TODAY);
  assert.equal(box(0, 1), 0);
  assert.equal(box(1, 0), 1);
  assert.equal(box(2, 3), 0);
  assert.equal(box(5, 1), 2);
  assert.equal(getBox(undefined, undefined, TODAY), 0);
});

test('right answers grow the gap and a mistake ends it', () => {
  let current = applyAnswer(undefined, undefined, true, NOW);
  assert.deepEqual(current, { box: 0, due: TODAY + 1, at: NOW, correct: 1, wrong: 0 });
  const gaps = [];
  for (let step = 0; step < 6; step += 1) {
    const now = NOW + (current.due - TODAY) * DAY;
    const next = applyAnswer(current, undefined, true, now);
    gaps.push(next.due - toDay(now));
    current = next;
  }
  assert.deepEqual(gaps, [3, 7, 21, 60, 60, 60]);
  assert.equal(current.box, MAX_BOX);
  assert.deepEqual(REST_DAYS, [1, 3, 7, 21, 60]);
  const missed = applyAnswer(record(4, TODAY), undefined, false, NOW);
  assert.deepEqual(missed, { box: 0, due: TODAY + 1, at: NOW, correct: 2, wrong: 2 });
  // A mistake in an exercise costs one step, even when the review goes right.
  const answers = practised(NOW - DAY, { missedAt: NOW - DAY });
  assert.equal(applyAnswer(record(3, TODAY + 4), answers, true, NOW).box, 2);
});

test('an item known late in the evening is due the next morning', () => {
  const { due } = applyAnswer(undefined, undefined, true, new Date(2027, 0, 5, 23, 59).getTime());
  assert.equal(due, toDay(new Date(2027, 0, 6, 0, 1).getTime()));
});

test('a typed answer may miss a mark once, but another form of the word is wrong', () => {
  const judge = (id, text, language) =>
    checkTyped({ item: catalogue.get(id) }, text, catalogue, language);
  assert.equal(judge('verb:mēģināt', ' Mēģināt '), 'right');
  assert.equal(judge('verb:mēģināt', 'meginat'), 'marks');
  assert.equal(judge('verb:mēģināt', 'runāt'), 'wrong');
  assert.equal(judge('verb:nopirkt', 'pirkt'), 'synonym');
  assert.equal(judge('form:mēģināt|future|1s', 'meginasu'), 'marks');
  assert.equal(judge('form:mēģināt|future|1s', 'mēģinās'), 'wrong');
  // “dāvana” is a word form of its own, not “dāvanā” without its mark.
  assert.equal(judge('ending:davana|LOC|SG', 'dāvanā'), 'right');
  assert.equal(judge('ending:davana|LOC|SG', 'dāvana'), 'wrong');
  assert.equal(judge('ending:davana|LOC|SG', 'davana'), 'marks');
});

test('a missed item is asked once more at the end of the round', () => {
  let round = { day: TODAY, queue: ['a', 'b'], again: [], results: {} };
  round = answerRound(round, false);
  round = answerRound(round, true);
  assert.deepEqual(round, { day: TODAY, queue: [], again: ['a'], results: { a: false, b: true } });
  round = answerRound(round, false);
  assert.deepEqual(round.again, []);
  assert.deepEqual(round.results, { a: false, b: true });
});

test('an open round goes on today and not tomorrow', () => {
  const [a, b] = ids('word');
  const checkpoint = { day: TODAY, queue: [a, 'word:gone'], again: [b], results: { [b]: false } };
  assert.deepEqual(restoreRound(checkpoint, catalogue, NOW), { ...checkpoint, queue: [a] });
  assert.equal(restoreRound(checkpoint, catalogue, NOW + DAY), null);
  assert.equal(restoreRound(null, catalogue, NOW), null);
});

test('the longest record fits the limit, and past it the best known items go', () => {
  const all = Object.fromEntries(
    [...catalogue.keys()].map((id, index) => [id, record(2, TODAY + index, { correct: 99 })]),
  );
  const records = trimRecords(all);
  assert.equal(Object.keys(records).length, MAX_RECORDS);
  assert.ok(Object.values(records).every(({ due }) => due < TODAY + MAX_RECORDS));
  assert.equal(
    dailyReviewProgress.validate({ ...dailyReviewProgress.createDefault(), records }),
    null,
  );
  assert.equal(trimRecords(records), records);
});
