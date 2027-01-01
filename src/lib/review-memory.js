/**
 * review-memory.js — What the daily review knows from the other exercises.
 *
 * Every exercise keeps its own saved record, and nothing here writes to one. Each reader below
 * turns a record into answers about shared items, so a verb missed in Darbības Vārdi and on a
 * flash card is one item:
 *
 *   verb:mēģināt                  the meaning of a verb
 *   word:apkure                   the meaning of an everyday word
 *   form:mēģināt|future|1s        a verb form; the third person is one form, so it is always 3s
 *   ending:apkure|GEN|PL          a form of a noun or an adjective, by its Galotņu veidotājs id
 *
 * To feed another exercise into the review, add a reader to SOURCES. An exercise without a record
 * per item can keep one with src/lib/progress/recent-answers.js. A new tense needs no change here.
 */
import { openProgressStore } from './progress-store.js';
import { getProgressAdapter } from './progress/index.js';

const DAY = 24 * 60 * 60 * 1000;
const THIRD_PERSON = '3s';

/** The learner's calendar day as a number, so an item known at 21:00 can be due next morning. */
export function toDay(time) {
  const date = new Date(time);
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
}

/** One spelling of a word, whichever list it comes from. */
export const wordKey = (word) => word.trim().normalize('NFC').toLocaleLowerCase('lv');

/** @param {string} lv @param {string} tense @param {string} person such as 1s or 3p */
export function formId(lv, tense, person) {
  return `${wordKey(lv)}|${tense}|${person.startsWith('3') ? THIRD_PERSON : person}`;
}

/**
 * @typedef {object} Evidence
 * @property {number} correct
 * @property {number} wrong
 * @property {number} at when it was practised last, 0 when the exercise does not say
 * @property {number} missedAt when it went wrong last and has not gone right since, else 0
 */

/** A word matched wrongly at least as often as correctly still counts as missed. */
function readPairs({ stats }) {
  return Object.entries(stats).map(([id, { correct, incorrect, lastSeen }]) => [
    `verb:${wordKey(id.split('|')[0])}`,
    {
      correct,
      wrong: incorrect,
      at: lastSeen,
      missedAt: incorrect > 0 && incorrect >= correct ? lastSeen : 0,
    },
  ]);
}

/** In both exercises a mistake sends the item to box 0, due at that very moment. */
function readBoxes({ records }, restDays, toIds) {
  return Object.entries(records)
    .filter(([, { seen }]) => seen > 0)
    .flatMap(([id, { box, dueAt, correct, wrong }]) => {
      const at = Math.max(0, dueAt - restDays[box] * DAY);
      const answers = { correct, wrong, at, missedAt: box === 0 && wrong > 0 ? at : 0 };
      return toIds(wordKey(id)).map((itemId) => [itemId, answers]);
    });
}

function readRecent({ recent }, kind) {
  return Object.entries(recent).map(([id, { at, correct }]) => [
    `${kind}:${id}`,
    { correct: Number(correct), wrong: Number(!correct), at, missedAt: correct ? 0 : at },
  ]);
}

/** Before `recent` existed only the strength of a form was saved; 0 means that it went wrong. */
function readEndings(data) {
  const older = Object.entries(data.itemProgress)
    .filter(([id]) => !data.recent[id])
    .map(([id, strength]) => [
      `ending:${id}`,
      { correct: strength, wrong: Number(strength === 0), at: 0, missedAt: 0 },
    ]);
  return [...older, ...readRecent(data, 'ending')];
}

/** @type {Record<string, (data: any) => Array<[string, Evidence]>>} by exercise */
const SOURCES = {
  'darbibas-vards': readPairs,
  'darbibas-vardi-v2': (data) => readBoxes(data, [0, 0, 0, 1, 4], (id) => [`verb:${id}`]),
  // A card says only its word. The review drops the id that names no item.
  'flash-cards': (data) => readBoxes(data, [0, 1, 3, 7, 21], (id) => [`verb:${id}`, `word:${id}`]),
  'conjugation-sprint': (data) => readRecent(data, 'form'),
  'endings-builder': readEndings,
};

export const REVIEW_SOURCES = Object.freeze(Object.keys(SOURCES));

/** The saved record of one exercise in this browser, or null when there is none to read. */
export function readLocalSource(gameId, owner, storage) {
  try {
    const store = openProgressStore(gameId, owner, storage, getProgressAdapter(gameId));
    const { data } = store.read();
    return store.isEmpty() ? null : data;
  } catch {
    return null;
  }
}

/**
 * Join what the exercises know about each item. Two copies of one exercise, from this browser and
 * from the account, count once: the one with more answers about an item wins.
 * @param {Array<{ gameId: string, data: any }>} copies normalized records
 * @returns {Map<string, Evidence>}
 */
export function collectEvidence(copies) {
  /** @type {Map<string, Map<string, Evidence>>} */
  const byGame = new Map();
  for (const { gameId, data } of copies) {
    const items = byGame.get(gameId) ?? new Map();
    byGame.set(gameId, items);
    for (const [id, answers] of SOURCES[gameId](data)) {
      const known = items.get(id);
      const isNewer =
        !known ||
        answers.at > known.at ||
        (answers.at === known.at && answers.correct + answers.wrong > known.correct + known.wrong);
      if (isNewer) items.set(id, answers);
    }
  }
  const evidence = new Map();
  for (const items of byGame.values())
    for (const [id, answers] of items) {
      const sum = evidence.get(id) ?? { correct: 0, wrong: 0, at: 0, missedAt: 0 };
      const missedAt = Math.max(sum.missedAt, answers.missedAt);
      // Right in one exercise after a mistake in another: the mistake is over.
      const rightAt = Math.max(...[sum, answers].map((part) => (part.missedAt ? 0 : part.at)));
      evidence.set(id, {
        correct: sum.correct + answers.correct,
        wrong: sum.wrong + answers.wrong,
        at: Math.max(sum.at, answers.at),
        missedAt: rightAt > missedAt ? 0 : missedAt,
      });
    }
  return evidence;
}
