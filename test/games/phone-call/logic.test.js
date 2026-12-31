import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ADS_PATH,
  BATTERY,
  buildTiles,
  CALLS,
  checkQuestion,
  pickAds,
  questionId,
  toSentence,
  toWords,
} from '../../../src/games/phone-call/logic.js';

const ads = JSON.parse(readFileSync(new URL(`../../../${ADS_PATH}`, import.meta.url), 'utf8'));
const locales = ['lv', 'en', 'ru'].map((language) =>
  JSON.parse(readFileSync(new URL(`../../../i18n/${language}.json`, import.meta.url), 'utf8')),
);
const questions = ads.flatMap((ad) => ad.questions);
const find = (ad, question) =>
  ads.find(({ id }) => id === ad).questions.find(({ id }) => id === question);
const sorted = (words) => [...words].sort().join(' ');

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

test('a question becomes tiles without a capital or a question mark, and back', () => {
  assert.deepEqual(toWords('Cik maksā kurss?'), ['cik', 'maksā', 'kurss']);
  for (const { question } of questions) assert.equal(toSentence(toWords(question)), question);
});

test('each ad has four different questions, and the battery allows two mistakes', () => {
  const ids = ads.flatMap((ad) => ad.questions.map((question) => questionId(ad, question)));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ads.length >= CALLS);
  for (const ad of ads) assert.equal(ad.questions.length, BATTERY - 2);
});

test('other word orders use exactly the words of the question', () => {
  for (const { question, also } of questions)
    for (const order of also) {
      assert.notEqual(order, question);
      assert.equal(sorted(toWords(order)), sorted(toWords(question)), order);
    }
});

test('no question uses “vai”, which the exam does not allow', () => {
  for (const { question } of questions) assert.ok(!toWords(question).includes('vai'), question);
});

test('a wrong tile is not a word of the question, and its rule is explained in every language', () => {
  for (const { question, traps } of questions)
    for (const { word, rule, right } of traps) {
      assert.ok(!toWords(question).includes(word), `${question} ${word}`);
      assert.ok(right, `${question} ${word}`);
      for (const { phoneCall } of locales) {
        assert.ok(phoneCall.rules[rule], rule);
        if (rule === 'question') assert.ok(phoneCall.about[word], word);
      }
    }
});

test('tiles hold the words and the traps, with “vai” at the exam level only', () => {
  const question = find('kurss', 'cena');
  const words = (level) => buildTiles(question, level, seeded(3)).map(({ word }) => word);
  assert.equal(sorted(words('help')), sorted(['cik', 'maksā', 'kurss', 'kad', 'kursu']));
  assert.equal(sorted(words('exam')), sorted([...words('help'), 'vai']));
  const traps = buildTiles(question, 'exam').filter(({ trap }) => trap);
  assert.deepEqual(traps.map(({ word }) => word).sort(), ['kad', 'kursu', 'vai']);
});

test('a word that a question needs twice has two tiles', () => {
  const tiles = buildTiles(find('kafejnica', 'laiks'), 'help');
  assert.equal(tiles.filter(({ word }) => word === 'cikiem').length, 2);
});

test('listed orders are right, other orders of the right words are only rearranged', () => {
  const question = find('kurss', 'cena');
  assert.equal(checkQuestion(question, ['cik', 'maksā', 'kurss']), 'right');
  assert.equal(checkQuestion(question, ['cik', 'kurss', 'maksā']), 'right');
  assert.equal(checkQuestion(question, ['kurss', 'maksā', 'cik']), 'order');
  assert.equal(checkQuestion(question, ['cik', 'maksā', 'kursu']), 'wrong');
  assert.equal(checkQuestion(question, ['kad', 'maksā', 'kurss']), 'wrong');
});

test('ads with a missed question come back first, and played ones wait', () => {
  const [first, second] = ads;
  const answered = (ad, correct, incorrect, lastSeen) =>
    Object.fromEntries(
      ad.questions.map((question) => [questionId(ad, question), { correct, incorrect, lastSeen }]),
    );
  const stats = {
    ...answered(first, 1, 0, 1000),
    ...answered(second, 1, 0, 2000),
    [questionId(second, second.questions[2])]: { correct: 0, incorrect: 1, lastSeen: 2000 },
  };
  for (let seed = 1; seed < 20; seed += 1) {
    const picked = pickAds(ads, stats, CALLS, seeded(seed));
    assert.equal(picked.length, CALLS);
    assert.ok(picked.includes(second));
    assert.ok(!picked.includes(first));
  }
});
