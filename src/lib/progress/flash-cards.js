import { assertValid, isPlainObject, validateJsonObject } from './common.js';
import {
  ROUND_SIZE,
  summarizeRecords,
  validateRecords,
  validDate,
  validId,
} from './adaptive-learning.js';
export { MAX_BOX, ROUND_SIZE } from './adaptive-learning.js';

const maxBytes = 64 * 1024;

export const DECK_IDS = Object.freeze(['topics', 'verbs', 'prefixes', 'traits']);
export const FRONTS = Object.freeze(['lv', 'translation', 'sentence']);

function createDefault() {
  return {
    schemaVersion: 1,
    records: {},
    front: 'lv',
    language: 'en',
    lastAnswerISO: '',
    checkpoint: null,
  };
}

const validIds = (ids) =>
  Array.isArray(ids) && ids.every(validId) && new Set(ids).size === ids.length;

/** `queue` holds the cards still to be known, the open one first; `missed` ones needed a retry. */
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  if (!isPlainObject(checkpoint)) return false;
  const { deck, queue, known, missed } = checkpoint;
  return (
    DECK_IDS.includes(deck) &&
    [queue, known, missed].every(validIds) &&
    queue.length > 0 &&
    queue.length + known.length <= ROUND_SIZE &&
    !known.some((id) => queue.includes(id)) &&
    missed.every((id) => queue.includes(id) || known.includes(id))
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!FRONTS.includes(data.front) || !['en', 'ru'].includes(data.language))
    return 'invalid preferences';
  if (!validDate(data.lastAnswerISO)) return 'invalid activity date';
  const recordsError = validateRecords(data.records);
  if (recordsError) return recordsError;
  return validCheckpoint(data.checkpoint) ? null : 'invalid round checkpoint';
}

/** Return a detached snapshot without trusting client-supplied summary fields. */
function normalize(data) {
  assertValid(validate(data));
  return Object.fromEntries(
    Object.keys(createDefault()).map((key) => [key, structuredClone(data[key])]),
  );
}

/** The learner grades each card, so accuracy is the share of cards they said they knew. */
function summarize(data, { itemIds } = {}) {
  assertValid(validate(data));
  return {
    ...summarizeRecords(data.records, { itemIds }),
    lastPlayedAt: data.lastAnswerISO || null,
  };
}

export const flashCardsProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
