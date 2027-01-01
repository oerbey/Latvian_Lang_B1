/**
 * Dienas atkārtojums — what can be asked, which ten items come today and when each one returns.
 * Nothing here touches the page.
 *
 * Items missed in any exercise and items whose day has come go first, then practised ones that
 * the review has not seen yet, and new ones only fill the ten. An item is recognised first,
 * then recalled, and typed once it is known well.
 */
import { buildPromptPool } from '../conjugation-sprint/logic.js';
import { PERSONS } from '../darbibas-vardi-v2/logic.js';
import { fold, norm } from '../endings-builder/norm.js';
import { buildRounds } from '../endings-builder/rounds.js';
import {
  buildTopicCards,
  buildVerbCards,
  getTranslation,
  splitSentence,
} from '../flash-cards/logic.js';
import { SKIPPED_VERBS } from '../flash-cards/skipped-words.js';
import { MAX_BOX, MAX_RECORDS, REST_DAYS, REVIEW_SIZE } from '../../lib/progress/daily-review.js';
import { formId, toDay, wordKey } from '../../lib/review-memory.js';
import { clamp, shuffle } from '../../lib/utils.js';

export { getTranslation, MAX_BOX, REVIEW_SIZE, splitSentence };

export const KINDS = Object.freeze(['verb', 'word', 'form', 'ending']);
const OPTION_COUNT = 4;
/** From this box on the answer is typed. */
const TYPED_BOX = 2;
/** With enough of every kind, none takes more than this many of the ten. */
const MAX_PER_KIND = 4;

/**
 * @typedef {object} Item
 * @property {string} id shared with the other exercises, see src/lib/review-memory.js
 * @property {'verb' | 'word' | 'form' | 'ending'} kind
 * @property {string} lv the word in its basic form
 * @property {string} en
 * @property {string} ru empty when the source has no Russian translation
 * @property {string} answer the Latvian text that answers it
 * @property {boolean} [isAdjective] of an everyday word
 * @property {{ lv: string, en: string, ru: string }} [sentence]
 * @property {{ tense: string, person: string, pronoun: string }} [slot] of a verb form
 * @property {{ case: string, number: string, gender?: string }} [gram] of an ending
 */

/* ---------- What can be asked ---------- */

const pronouns = new Map(PERSONS.map(({ key, pronoun }) => [key, pronoun]));
const countForms = (items) => new Set(items.map(({ answer }) => answer)).size;

function groupBy(items, getKey) {
  const groups = new Map();
  for (const item of items) groups.set(getKey(item), [...(groups.get(getKey(item)) ?? []), item]);
  return groups;
}

/** Verb forms as Conjugation Sprint asks them, without verbs that have too few to choose from. */
function buildForms(words, verbs) {
  const byWord = new Map(verbs.map((verb) => [wordKey(verb.lv), verb]));
  const forms = new Map();
  for (const { lv, tense, slot, correct } of buildPromptPool(words)) {
    const verb = byWord.get(wordKey(lv));
    const id = `form:${formId(lv, tense, slot)}`;
    if (!verb || forms.has(id)) continue;
    const { en, ru } = verb;
    const pronoun = pronouns.get(slot);
    forms.set(id, {
      id,
      kind: 'form',
      lv,
      en,
      ru,
      answer: correct,
      slot: { tense, person: slot, pronoun },
    });
  }
  return [...groupBy([...forms.values()], ({ lv }) => lv).values()]
    .filter((group) => countForms(group) >= OPTION_COUNT)
    .flat();
}

/** Forms of Galotņu veidotājs. The basic form is left out, because the question shows it. */
function buildEndings(endingItems) {
  const all = buildRounds(endingItems).map(({ id, item, gram, fullForm }) => ({
    id: `ending:${id}`,
    kind: 'ending',
    lv: item.translation.lv,
    en: item.translation.en,
    ru: item.translation.ru ?? '',
    answer: fullForm,
    gram,
  }));
  const asked = all.filter(({ answer, lv }) => answer !== lv);
  return [...groupBy(asked, ({ lv }) => lv).values()]
    .filter((group) => countForms(group) >= OPTION_COUNT)
    .flat();
}

/**
 * Every item by id.
 * @param {{ words: any[], englishUnits: any[], russianUnits?: any[], topicDetails?: any,
 *   endingItems: any[] }} sources
 * @returns {Map<string, Item>}
 */
export function buildCatalogue({
  words,
  englishUnits,
  russianUnits = [],
  topicDetails = {},
  endingItems,
}) {
  const toItem = (kind) => (card) => ({
    id: `${kind}:${wordKey(card.lv)}`,
    kind,
    lv: card.lv,
    en: card.en,
    ru: card.ru,
    answer: card.lv,
    isAdjective: Boolean(card.cases?.feminine),
    ...(card.sentence ? { sentence: card.sentence } : {}),
  });
  const verbs = buildVerbCards(words).map(toItem('verb'));
  const topics = buildTopicCards(englishUnits, russianUnits, topicDetails).map(toItem('word'));
  const taught = words.filter(({ lv }) => !SKIPPED_VERBS.has(wordKey(lv)));
  return new Map(
    [...verbs, ...topics, ...buildForms(taught, verbs), ...buildEndings(endingItems)].map(
      (item) => [item.id, item],
    ),
  );
}

/* ---------- Which ten come today ---------- */

/**
 * Why an item is worth asking: `missed` in an exercise since its last review, `due`, `practised`
 * but never reviewed, `new`, or `resting` until its day comes.
 */
export function getReason(record, answers, today) {
  if (answers?.missedAt && answers.missedAt > (record?.at ?? 0)) return 'missed';
  if (record) return record.due <= today ? 'due' : 'resting';
  return answers ? 'practised' : 'new';
}

const alternate = (a, b) =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, index) => [a[index], b[index]])
    .flat()
    .filter(Boolean);

/** Fill up the ten from the front, but leave room for other kinds while there are any. */
function takeMixed(picked, items) {
  const taken = [...picked];
  const skipped = [];
  for (const item of items) {
    const sameKind = taken.filter(({ kind }) => kind === item.kind).length;
    if (taken.length < REVIEW_SIZE && sameKind < MAX_PER_KIND) taken.push(item);
    else skipped.push(item);
  }
  return [...taken, ...skipped].slice(0, REVIEW_SIZE);
}

/** Mixed practice: two questions of one kind follow each other only when nothing else is left. */
function spreadKinds(items) {
  const groups = [...groupBy(items, ({ kind }) => kind).values()];
  const order = [];
  while (order.length < items.length) {
    const last = order.at(-1)?.kind;
    const open = groups.filter((group) => group.length);
    const others = open.filter(([{ kind }]) => kind !== last);
    const [longest] = (others.length ? others : open).sort((a, b) => b.length - a.length);
    order.push(longest.shift());
  }
  return order;
}

/** New items take turns by kind, so a first review shows what the review is about. */
function mixNew(items, rng) {
  const groups = [...groupBy(shuffle(items, rng), ({ kind }) => kind).values()];
  const longest = Math.max(0, ...groups.map(({ length }) => length));
  return Array.from({ length: longest }, (_, index) =>
    groups.map((group) => group[index]).filter(Boolean),
  ).flat();
}

/**
 * @param {Map<string, Item>} catalogue
 * @param {Record<string, any>} records
 * @param {Map<string, import('../../lib/review-memory.js').Evidence>} evidence
 * @returns {string[]} the ids of today's items, in the order of the questions
 */
export function pickItems(
  catalogue,
  records,
  evidence,
  { now = Date.now(), rng = Math.random } = {},
) {
  const today = toDay(now);
  const byReason = { missed: [], due: [], practised: [], new: [], resting: [] };
  for (const item of shuffle([...catalogue.values()], rng))
    byReason[getReason(records[item.id], evidence.get(item.id), today)].push(item);
  const { missed, due, practised } = byReason;
  missed.sort((a, b) => evidence.get(b.id).missedAt - evidence.get(a.id).missedAt);
  due.sort((a, b) => records[a.id].due - records[b.id].due);
  practised.sort((a, b) => evidence.get(a.id).at - evidence.get(b.id).at);
  // A long list of mistakes must not keep the scheduled items waiting for ever, nor the reverse.
  const groups = [alternate(missed, due), practised, mixNew(byReason.new, rng)];
  const picked = groups.reduce(takeMixed, []);
  return spreadKinds(picked).map(({ id }) => id);
}

/** How many items wait today, whether or not they fit into the ten. */
export function countWaiting(catalogue, records, evidence, now = Date.now()) {
  const today = toDay(now);
  const counts = { missed: 0, due: 0 };
  for (const id of catalogue.keys()) {
    const reason = getReason(records[id], evidence.get(id), today);
    if (reason in counts) counts[reason] += 1;
  }
  return counts;
}

/* ---------- When an item returns ---------- */

/** The box to ask an item from. Practice elsewhere counts, so known items start further up. */
export function getBox(record, answers, today) {
  const reason = getReason(record, answers, today);
  if (reason === 'practised') {
    if (answers.correct < 1 || answers.wrong > answers.correct) return 0;
    return answers.correct >= 3 ? TYPED_BOX : 1;
  }
  const box = record?.box ?? 0;
  return reason === 'missed' ? clamp(box - 1, 0, MAX_BOX) : box;
}

/**
 * Record a first try. A right answer moves the item up a box and a wrong one back to the first;
 * the box it reaches sets how many days it rests. A new item and one that was just missed in an
 * exercise stay in their box, so they return sooner.
 */
export function applyAnswer(record, answers, right, now = Date.now()) {
  const today = toDay(now);
  const from = getBox(record, answers, today);
  const holds = ['new', 'missed'].includes(getReason(record, answers, today));
  const box = right ? clamp(holds ? from : from + 1, 0, MAX_BOX) : 0;
  return {
    box,
    due: today + REST_DAYS[box],
    at: now,
    correct: (record?.correct ?? 0) + Number(right),
    wrong: (record?.wrong ?? 0) + Number(!right),
  };
}

/** Past the limit, forget what rests longest, because it is known best. */
export function trimRecords(records) {
  const entries = Object.entries(records);
  if (entries.length <= MAX_RECORDS) return records;
  return Object.fromEntries(entries.sort(([, a], [, b]) => a.due - b.due).slice(0, MAX_RECORDS));
}

/* ---------- The open round ---------- */

/** Move on after an answer. A missed item is asked once more at the end. */
export function answerRound({ day, queue, again, results }, right) {
  if (!queue.length) return { day, queue, again: again.slice(1), results };
  const [id, ...rest] = queue;
  return {
    day,
    queue: rest,
    again: right ? again : [...again, id],
    results: { ...results, [id]: right },
  };
}

/** A round left open today goes on; on another day ten items are chosen afresh. */
export function restoreRound(checkpoint, catalogue, now = Date.now()) {
  if (!checkpoint || checkpoint.day !== toDay(now)) return null;
  const keep = (ids) => ids.filter((id) => catalogue.has(id));
  const round = {
    day: checkpoint.day,
    queue: keep(checkpoint.queue),
    again: keep(checkpoint.again),
    results: Object.fromEntries(
      Object.entries(checkpoint.results).filter(([id]) => catalogue.has(id)),
    ),
  };
  return round.queue.length + round.again.length ? round : null;
}

/* ---------- A question ---------- */

/** “to pay; to cost” has two meanings, and a note in brackets is not one. */
function listMeanings(item, language) {
  return getTranslation(item, language)
    .text.replace(/\([^)]*\)/g, '')
    .split(/[,;]/)
    .map((meaning) => meaning.trim().replace(/^to /, '').toLocaleLowerCase())
    .filter(Boolean);
}

function sharesMeaning(a, b, language) {
  const meanings = new Set(listMeanings(a, language));
  return listMeanings(b, language).some((meaning) => meanings.has(meaning));
}

function pickDistractors(candidates, answer, getText) {
  const texts = new Map();
  for (const item of candidates) {
    const text = getText(item);
    if (text !== answer && !texts.has(text)) texts.set(text, item);
  }
  return [...texts].slice(0, OPTION_COUNT - 1).map(([text, item]) => ({ text, item }));
}

/** Near misses first: the same tense for a verb form, the same number for an ending. */
function sortForms(forms, { slot, gram }, rng) {
  const isNear = (form) =>
    slot ? form.slot.tense === slot.tense : form.gram.number === gram.number;
  const shuffled = shuffle(forms, rng);
  return [...shuffled.filter(isNear), ...shuffled.filter((form) => !isNear(form))];
}

/**
 * @param {Item} item
 * @param {number} box
 * @param {Map<string, Item>} catalogue
 * @returns {{ item: Item, mode: 'meaning' | 'latvian' | 'form', typed: boolean, answer: string,
 *   options: Array<{ text: string, item: Item }> }} a `meaning` question shows the Latvian word
 */
export function buildQuestion(item, box, catalogue, { language = 'en', rng = Math.random } = {}) {
  const typed = box >= TYPED_BOX;
  const all = [...catalogue.values()].filter(
    ({ kind, id }) => kind === item.kind && id !== item.id,
  );
  if (item.kind === 'form' || item.kind === 'ending') {
    const siblings = sortForms(
      all.filter(({ lv }) => lv === item.lv),
      item,
      rng,
    );
    const wrong = pickDistractors(siblings, item.answer, ({ answer }) => answer);
    const options = shuffle([{ text: item.answer, item }, ...wrong], rng);
    return { item, mode: 'form', typed, answer: item.answer, options: typed ? [] : options };
  }
  const mode = box === 0 ? 'meaning' : 'latvian';
  const getText = (entry) =>
    mode === 'meaning' ? getTranslation(entry, language).text : entry.answer;
  const answer = getText(item);
  const different = shuffle(
    all.filter((entry) => !sharesMeaning(entry, item, language)),
    rng,
  );
  // One adjective among nouns would give itself away.
  const isAlike = (entry) => entry.isAdjective === item.isAdjective;
  const others = different.filter(isAlike);
  const options = shuffle(
    [{ text: answer, item }, ...pickDistractors(others, answer, getText)],
    rng,
  );
  return { item, mode, typed, answer, options: typed ? [] : options };
}

const clean = (text) => norm(text.trim().replace(/\s+/g, ' '));

/**
 * Judge a typed answer.
 * @returns {'right' | 'wrong' | 'marks' | 'synonym'} `marks`: only ā, š and the like are off, and
 *   what was typed is no other form of the word. `synonym`: another word with the same meaning.
 */
export function checkTyped({ item }, text, catalogue, language = 'en') {
  const typed = clean(text);
  if (typed === clean(item.answer)) return 'right';
  const isTyped = ({ answer }) => clean(answer) === typed;
  const all = [...catalogue.values()].filter(({ kind }) => kind === item.kind);
  const isForm = item.kind === 'form' || item.kind === 'ending';
  if (
    isForm &&
    (typed === clean(item.lv) || all.some((form) => form.lv === item.lv && isTyped(form)))
  )
    return 'wrong';
  if (fold(typed) === fold(item.answer)) return 'marks';
  const other = isForm ? null : all.find(isTyped);
  return other && sharesMeaning(other, item, language) ? 'synonym' : 'wrong';
}
