import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  auxiliary,
  buildGroups,
  endingOf,
  fitCase,
  pickRound,
  ROUNDS,
  SENTENCES_PATH,
  splitSentence,
  TENSES,
  toPlain,
} from '../../../src/games/already-done/logic.js';

const sentences = JSON.parse(
  readFileSync(new URL(`../../../${SENTENCES_PATH}`, import.meta.url), 'utf8'),
);
const ofTopic = (topic) => sentences.filter((sentence) => sentence.topic === topic);

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

test('the auxiliary follows person and tense, and only “ir” has an irregular negative', () => {
  assert.equal(auxiliary('present', '1s'), 'esmu');
  assert.equal(auxiliary('past', '2p'), 'bijāt');
  assert.equal(auxiliary('future', '3p'), 'būs');
  assert.equal(auxiliary('conditional', '1p'), 'būtu');
  assert.equal(auxiliary('present', '3s', true), 'nav');
  assert.equal(auxiliary('past', '1s', true), 'nebiju');
});

test('the gaps of every sentence hold exactly the right answers', () => {
  for (const item of sentences) {
    const gaps = splitSentence(item.sentence).filter(({ gap }) => gap);
    const groups = buildGroups(item);
    assert.equal(gaps.length, groups.length, item.id);
    groups.forEach(({ answer, options }, index) => {
      const right = options.find(({ kind }) => kind === answer);
      assert.equal(fitCase(right.form, gaps[index].gap), gaps[index].gap, item.id);
    });
  }
});

test('every group has four different forms, and only one of them is right', () => {
  for (const item of sentences)
    for (const { answer, options } of buildGroups(item)) {
      assert.equal(new Set(options.map(({ form }) => form)).size, 4, item.id);
      assert.equal(options.filter(({ kind }) => kind === answer).length, 1, item.id);
    }
});

test('equal forms of a command count once', () => {
  const item = ofTopic('commands').find(({ verb, to }) => verb === 'paņemt' && to === 'vins');
  const [{ answer, options }] = buildGroups(item);
  assert.equal(answer, 'vins');
  assert.deepEqual(options.map(({ form }) => form).sort(), [
    'paņem',
    'paņemat',
    'paņemiet',
    'paņemt',
  ]);
});

test('sentences are unique, and a round has enough of each topic, tense and person', () => {
  assert.equal(new Set(sentences.map(({ id }) => id)).size, sentences.length);
  assert.equal(new Set(sentences.map(({ sentence }) => sentence)).size, sentences.length);
  for (const counts of Object.values(ROUNDS))
    for (const [topic, count] of Object.entries(counts)) assert.ok(ofTopic(topic).length >= count);
  for (const tense of TENSES)
    assert.ok(ofTopic('tenses').filter((item) => item.tense === tense).length >= 8, tense);
  for (const to of ['tu', 'jus', 'vins', 'mes'])
    assert.ok(ofTopic('commands').filter((item) => item.to === to).length >= 7, to);
});

test('the person of a compound tense and the number of its participle agree', () => {
  for (const { id, person, agree, mixed } of ofTopic('tenses')) {
    assert.equal(person[1], agree[1], id);
    if (mixed) assert.equal(agree, 'mp', id);
  }
});

test('a participle ending is named without the stem', () => {
  const endings = { ms: ['-is', '-ies'], fs: ['-usi', '-usies'], mp: ['-uši', '-ušies'] };
  for (const { participles, verb } of ofTopic('tenses')) {
    const reflexive = Number(verb.endsWith('ties'));
    for (const [kind, forms] of Object.entries({ ...endings, fp: ['-ušas', '-ušās'] }))
      assert.equal(endingOf(participles[kind]), forms[reflexive], participles[kind]);
  }
});

test('a command for someone else stands after “lai”, and a plain sentence has no brackets', () => {
  for (const { sentence, to } of ofTopic('commands'))
    assert.equal(/„Lai /u.test(sentence), to === 'vins', sentence);
  assert.equal(toPlain('Anna jau [bija] [aizgājusi].'), 'Anna jau bija aizgājusi.');
});

test('a mixed round has both topics, and sentences that went wrong come first', () => {
  const [missed] = ofTopic('commands');
  const stats = Object.fromEntries(
    sentences.map(({ id }) => [id, { correct: 1, incorrect: 0, lastSeen: 1000 }]),
  );
  stats[missed.id] = { correct: 0, incorrect: 1, lastSeen: 2000 };
  const round = pickRound(sentences, stats, 'mixed', seeded(7));
  assert.equal(round.length, 10);
  assert.equal(round.filter(({ topic }) => topic === 'tenses').length, 6);
  assert.ok(round.includes(missed));
  assert.ok(pickRound(sentences, {}, 'tenses').every(({ topic }) => topic === 'tenses'));
});
