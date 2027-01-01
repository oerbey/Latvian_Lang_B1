/**
 * Vārdu kartītes — decks, review schedule and rounds. Nothing here touches the page.
 *
 * A card moves up one box each time it is known on the day it is due, and back to the first box
 * when it is not. The boxes set how many days it rests.
 */
import { normalizeVerbs } from '../darbibas-vardi-v2/logic.js';
import { getTopic } from '../../lib/topic-words.js';
import { DECK_IDS, MAX_BOX, ROUND_SIZE } from '../../lib/progress/flash-cards.js';
import { clamp, shuffle } from '../../lib/utils.js';
import { SKIPPED_VERBS } from './skipped-words.js';

export { DECK_IDS, MAX_BOX, ROUND_SIZE };

/** Days until the next review, by the box a card has just reached. */
export const REST_DAYS = [0, 1, 3, 7, 21];

/** The movement verbs whose units show what each prefix changes. */
const MOVEMENT_VERBS = ['braukt', 'iet', 'nākt', 'kāpt', 'lidot', 'nest'];
const PREFIX_TAG = /^prefix:(.+)$/;

/**
 * @typedef {object} Card
 * @property {string} id the Latvian word, so a word in two decks keeps one schedule
 * @property {string} lv
 * @property {string} en
 * @property {string} ru empty when the source has no Russian translation
 * @property {{ present: string[], past: string[] }} [forms] first and third person
 * @property {{ prefix: string, base: string }} [parts]
 * @property {Record<string, string>} [cases] main forms of an everyday word, by i18n key
 * @property {{ lv: string, en: string, ru: string }} [sentence] its word stands in [brackets]
 */

const FORM_PRONOUNS = { '1s': 'es', '3s': 'viņš / viņa' };

/** A verb used only in the third person has no subject to show: “vajag”, not “viņš vajag”. */
function listForms(row = {}) {
  if (!row['1s']) return row['3s'] ? [row['3s']] : [];
  return Object.entries(FORM_PRONOUNS).flatMap(([person, pronoun]) =>
    row[person] ? [`${pronoun} ${row[person]}`] : [],
  );
}

/**
 * @param {unknown} words
 * @param {Record<string, { sentence?: Card['sentence'] }>} [details] data/topic-words/cards.json
 * @returns {Card[]}
 */
export function buildVerbCards(words, details = {}) {
  return normalizeVerbs(words)
    .filter(({ id }) => !SKIPPED_VERBS.has(id))
    .map(({ id, lv, en, ru, conj }) => ({
      id,
      lv,
      en,
      ru,
      forms: { present: listForms(conj.present), past: listForms(conj.past) },
      ...(details[id]?.sentence ? { sentence: details[id].sentence } : {}),
    }));
}

const mapRussian = (units) =>
  new Map(units.flatMap(({ entries }) => entries.map(({ translations: { lv, ru } }) => [lv, ru])));

/**
 * Everyday words from every topic, with the forms and sentences of data/topic-words/cards.json.
 * @returns {Card[]}
 */
export function buildTopicCards(enUnits, ruUnits = [], details = {}) {
  const russian = mapRussian(ruUnits);
  return enUnits
    .flatMap(({ entries }) => entries)
    .filter((entry) => getTopic(entry))
    .map(({ translations: { lv, en } }) => ({
      id: lv,
      lv,
      en,
      ru: russian.get(lv) ?? '',
      ...(details[lv] ? { cases: details[lv].forms, sentence: details[lv].sentence } : {}),
    }));
}

/** @returns {{ before: string, word: string, after: string }} a sentence around its word */
export function splitSentence(text) {
  const [before, word, after] = text.split(/[[\]]/);
  return { before, word, after };
}

/** Everyday words and the newer verbs have a sentence; the other cards then ask for the Latvian word. */
export function getFront(card, front) {
  return front === 'sentence' && !card.sentence ? 'translation' : front;
}

/**
 * Units of one movement verb with its prefixes, such as iet, ieiet and iziet.
 * @returns {Card[]}
 */
export function buildPrefixCards(enUnits, ruUnits = []) {
  const russian = mapRussian(ruUnits);
  return enUnits.flatMap(({ entries }) => {
    const base = entries.find(({ tags }) => tags.includes('base'))?.translations.lv;
    if (!MOVEMENT_VERBS.includes(base)) return [];
    return entries.map(({ translations: { lv, en }, tags }) => {
      const prefix = tags.map((tag) => PREFIX_TAG.exec(tag)?.[1]).find(Boolean);
      const card = { id: lv, lv, en, ru: russian.get(lv) ?? '' };
      return prefix ? { ...card, parts: { prefix, base } } : card;
    });
  });
}

/** @returns {Card[]} */
export function buildTraitCards(traits) {
  return traits.map(({ lv, en }) => ({ id: lv, lv, en, ru: '' }));
}

/** Every word once, for progress totals. */
export function listCardIds(decks) {
  return [...new Set(DECK_IDS.flatMap((deck) => decks[deck].map(({ id }) => id)))];
}

/** English stands in where a word has no Russian translation yet. */
export function getTranslation(card, language) {
  return language === 'ru' && card.ru
    ? { text: card.ru, lang: 'ru' }
    : { text: card.en, lang: 'en' };
}

/** Reviews wait for a day rather than an hour, so a card known at 21:00 is due next morning. */
function dayAfter(now, days) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

/** Record one answer. Practising a resting card early neither helps nor delays its review. */
export function applyAnswer(record, knew, now = Date.now()) {
  const { box, dueAt, seen, correct, wrong } = record ?? {
    box: 0,
    dueAt: 0,
    seen: 0,
    correct: 0,
    wrong: 0,
  };
  const counts = {
    seen: seen + 1,
    correct: correct + Number(knew),
    wrong: wrong + Number(!knew),
  };
  if (!knew) return { box: 0, dueAt: now, ...counts };
  if (dueAt > now) return { box, dueAt, ...counts };
  const next = clamp(box + 1, 0, MAX_BOX);
  return { box: next, dueAt: dayAfter(now, REST_DAYS[next]), ...counts };
}

const isDue = (record, now) => record?.seen > 0 && record.dueAt <= now;

/** Due cards first, longest waiting first; then new ones; then those that could still rest. */
export function buildRound(cards, records, { now = Date.now(), rng = Math.random } = {}) {
  const byDate = (a, b) => records[a.id].dueAt - records[b.id].dueAt;
  const seen = cards.filter(({ id }) => records[id]?.seen > 0);
  const due = seen.filter(({ id }) => isDue(records[id], now)).sort(byDate);
  const fresh = shuffle(
    cards.filter(({ id }) => !(records[id]?.seen > 0)),
    rng,
  );
  const resting = seen.filter(({ id }) => !isDue(records[id], now)).sort(byDate);
  return [...due, ...fresh, ...resting].slice(0, ROUND_SIZE).map(({ id }) => id);
}

/** @returns {{ total: number, fresh: number, learning: number, due: number, mastered: number }} */
export function describeCards(ids, records, now = Date.now()) {
  const summary = { total: ids.length, fresh: 0, learning: 0, due: 0, mastered: 0 };
  for (const id of ids) {
    const record = records[id];
    if (!(record?.seen > 0)) summary.fresh += 1;
    else if (record.box === MAX_BOX) summary.mastered += 1;
    else summary.learning += 1;
    if (isDue(record, now)) summary.due += 1;
  }
  return summary;
}

/** Move the round on after an answer: a missed card goes to the end until it is known. */
export function answerRound({ deck, queue, known, missed }, knew) {
  const [id, ...rest] = queue;
  return knew
    ? { deck, queue: rest, known: [...known, id], missed }
    : { deck, queue: [...rest, id], known, missed: missed.includes(id) ? missed : [...missed, id] };
}

/** Drop words that have left the deck since the round was saved. */
export function restoreRound(checkpoint, cards) {
  if (!checkpoint) return null;
  const ids = new Set(cards.map(({ id }) => id));
  const keep = (list) => list.filter((id) => ids.has(id));
  const round = {
    deck: checkpoint.deck,
    queue: keep(checkpoint.queue),
    known: keep(checkpoint.known),
    missed: keep(checkpoint.missed),
  };
  return round.queue.length ? round : null;
}
