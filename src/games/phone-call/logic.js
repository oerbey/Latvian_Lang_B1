/**
 * Zvans par sludinājumu — the ads to call about, the word tiles and the check of a question.
 * Nothing here touches the page.
 */
import { chooseItems } from '../../lib/answer-stats.js';
import { shuffle } from '../../lib/utils.js';

export const ADS_PATH = 'data/phone-call/ads.json';
export const CALLS = 2;
/** Every question asked takes one bar. Four details need four, so two mistakes are affordable. */
export const BATTERY = 6;
/** For the first try, the second one and every later one. */
export const POINTS = Object.freeze([10, 5, 2]);
export const FULL_AD_BONUS = 20;
export const LEVELS = Object.freeze(['help', 'exam']);

export const questionId = (ad, question) => `${ad.id}-${question.id}`;
export const capitalise = (word) => word[0].toLocaleUpperCase('lv') + word.slice(1);

/** The words of a question as they lie on the tiles: no question mark, no capital at the start. */
export function toWords(sentence) {
  const [first, ...rest] = sentence.replace('?', '').split(' ');
  return [first[0].toLocaleLowerCase('lv') + first.slice(1), ...rest];
}

/** A line of tiles as a sentence. */
export const toSentence = (words) => `${capitalise(words.join(' '))}?`;

/** Ads with a question that went wrong come first, then new ones, then the longest unseen. */
export function pickAds(ads, stats = {}, count = CALLS, rng = Math.random) {
  const adStats = Object.fromEntries(
    ads.map((ad) => {
      const entries = ad.questions.map((question) => stats[questionId(ad, question)]);
      const missed = entries.find((entry) => entry?.incorrect && entry.incorrect >= entry.correct);
      const lastSeen = Math.min(...entries.map((entry) => entry?.lastSeen ?? 0));
      return [ad.id, missed ?? { correct: 0, incorrect: 0, lastSeen }];
    }),
  );
  return chooseItems(ads, adStats, count, rng);
}

/**
 * The tiles for one question: its words and the wrong ones. The exam level adds “vai”, which the
 * speaking part of the exam does not allow in this task.
 * @returns {Array<{ word: string, trap: null | { word: string, rule: string, right?: string } }>}
 */
export function buildTiles(question, level, rng = Math.random) {
  const traps =
    level === 'exam' ? [...question.traps, { word: 'vai', rule: 'vai' }] : question.traps;
  return shuffle(
    [
      ...toWords(question.question).map((word) => ({ word, trap: null })),
      ...traps.map((trap) => ({ word: trap.word, trap })),
    ],
    rng,
  );
}

/**
 * Latvian word order is flexible, so the right words in an order that is not listed are not a
 * mistake: they only have to be arranged again.
 * @param {any} question
 * @param {string[]} words
 * @returns {'right' | 'order' | 'wrong'}
 */
export function checkQuestion(question, words) {
  const line = words.join(' ');
  const orders = [question.question, ...question.also].map((order) => toWords(order).join(' '));
  if (orders.includes(line)) return 'right';
  const sorted = (list) => [...list].sort().join(' ');
  return sorted(words) === sorted(toWords(question.question)) ? 'order' : 'wrong';
}
