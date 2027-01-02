import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ANSWERS,
  claimId,
  MESSAGES,
  MESSAGES_PATH,
  pickRound,
  PLACE_NAMES,
  PLACES,
} from '../../../src/games/cat-missing/logic.js';
import { catMissingProgress } from '../../../src/lib/progress/cat-missing.js';

const read = (path) =>
  JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8'));
const messages = read(MESSAGES_PATH);
const claims = messages.flatMap((message) => message.claims);

/** One saved result for every claim. */
const fillStats = (entryFor) =>
  Object.fromEntries(
    messages.flatMap((message) =>
      message.claims.map((_, index) => [claimId(message, index), entryFor(message)]),
    ),
  );

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

test('every round leaves exactly one place, by four different neighbours', () => {
  const cats = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const round = pickRound(messages, {}, seeded(seed));
    const searched = new Set(round.messages.flatMap(({ places }) => places));
    cats.add(round.cat);
    assert.equal(round.messages.length, MESSAGES);
    assert.equal(new Set(round.messages.map(({ neighbour }) => neighbour)).size, MESSAGES);
    assert.deepEqual(
      PLACES.filter((place) => !searched.has(place)),
      [round.cat],
    );
  }
  assert.deepEqual([...cats].sort(), [...PLACES].sort());
});

test('a message with a wrong mark comes back, and every message gets its turn', () => {
  const missed = messages[7];
  const stats = fillStats((message) => ({
    correct: 1,
    incorrect: Number(message === missed),
    lastSeen: 1000,
  }));
  for (let seed = 1; seed <= 30; seed += 1)
    assert.ok(pickRound(messages, stats, seeded(seed)).messages.includes(missed));

  const heard = {};
  const rng = seeded(5);
  for (let round = 1; round <= 40; round += 1)
    for (const message of pickRound(messages, heard, rng).messages)
      message.claims.forEach((_, index) => {
        heard[claimId(message, index)] = { correct: 1, incorrect: 0, lastSeen: round };
      });
  assert.equal(Object.keys(heard).length, claims.length);
});

test('a quote stands in its message, and no single answer pays', () => {
  const counts = Object.fromEntries(ANSWERS.map((answer) => [answer, 0]));
  for (const { text, claims: own } of messages)
    for (const { answer, quote } of own) {
      counts[answer] += 1;
      if (answer === 'none') assert.equal(quote, undefined);
      else assert.ok(text.includes(quote), quote);
    }
  for (const count of Object.values(counts)) assert.ok(count >= claims.length / 4);
});

test('each message names its neighbour and the places it rules out', () => {
  const stems = {
    pagrabs: 'pagrab',
    skunis: 'šķūn',
    liepa: 'liep',
    masina: 'mašīn',
    jumts: 'jumt',
    konteineri: 'konteiner',
  };
  assert.equal(new Set(messages.map(({ id }) => id)).size, messages.length);
  for (const { text, neighbour, places } of messages) {
    assert.ok(text.includes(neighbour), text);
    for (const place of places) assert.match(text, new RegExp(stems[place], 'iu'));
  }
});

test('the texts exist in every language, and a full history can be saved', () => {
  for (const language of ['lv', 'en', 'ru']) {
    const { catMissing } = read(`i18n/${language}.json`);
    for (const place of PLACES) assert.ok(PLACE_NAMES[place][language]);
    for (const answer of ANSWERS) assert.ok(catMissing[answer]);
  }
  const stats = fillStats(() => ({ correct: 999, incorrect: 999, lastSeen: 1767225600000 }));
  const data = { ...catMissingProgress.createDefault(), stats };
  assert.equal(catMissingProgress.validate(data), null);
});
