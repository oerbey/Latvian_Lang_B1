import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';
import { validDate, validId } from './adaptive-learning.js';

export const REVIEW_SIZE = 10;
/** Days until an item comes back, by the box it has just reached. */
export const REST_DAYS = Object.freeze([1, 3, 7, 21, 60]);
export const MAX_BOX = REST_DAYS.length - 1;
/** Ten new items a day would take most of a year to get here. */
export const MAX_RECORDS = 2000;

const maxBytes = 256 * 1024;
const recordFields = ['box', 'due', 'at', 'correct', 'wrong'];

function createDefault() {
  return {
    schemaVersion: 1,
    // By item id, see src/lib/review-memory.js. `due` is a calendar day, `at` the last answer.
    records: {},
    attempts: 0,
    correct: 0,
    language: 'en',
    // The calendar day on which ten questions were last finished.
    finishedDay: null,
    lastAnswerISO: '',
    checkpoint: null,
  };
}

function validRecord([id, record]) {
  return (
    validId(id) &&
    isPlainObject(record) &&
    recordFields.every((field) => isCount(record[field])) &&
    record.box <= MAX_BOX
  );
}

/**
 * `results` holds the first try of each answered item; missed ones wait in `again` for a second
 * try, which changes no record.
 */
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  if (!isPlainObject(checkpoint)) return false;
  const { day, queue, again, results } = checkpoint;
  if (!isCount(day) || !isPlainObject(results)) return false;
  if (![queue, again].every((ids) => Array.isArray(ids) && ids.every(validId))) return false;
  const answered = Object.keys(results);
  const ids = [...queue, ...answered];
  return (
    queue.length + again.length > 0 &&
    ids.length <= REVIEW_SIZE &&
    answered.every(validId) &&
    Object.values(results).every((right) => typeof right === 'boolean') &&
    new Set(ids).size === ids.length &&
    new Set(again).size === again.length &&
    again.every((id) => results[id] === false)
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!isPlainObject(data.records)) return 'invalid review records';
  const records = Object.entries(data.records);
  if (records.length > MAX_RECORDS || !records.every(validRecord)) return 'invalid review record';
  if (!isCount(data.attempts) || !isCount(data.correct) || data.correct > data.attempts)
    return 'invalid answer counts';
  if (!['en', 'ru'].includes(data.language)) return 'invalid preferences';
  if (data.finishedDay !== null && !isCount(data.finishedDay)) return 'invalid finished day';
  if (!validDate(data.lastAnswerISO)) return 'invalid activity date';
  return validCheckpoint(data.checkpoint) ? null : 'invalid round checkpoint';
}

/** Return a detached snapshot without trusting client-supplied summary fields. */
function normalize(data) {
  assertValid(validate(data));
  return Object.fromEntries(
    Object.keys(createDefault()).map((key) => [key, structuredClone(data[key])]),
  );
}

/** Accuracy counts first tries only. An item in the last box is firmly remembered. */
function summarize(data) {
  assertValid(validate(data));
  const records = Object.values(data.records);
  return {
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastAnswerISO || null,
    mastery: records.length
      ? { mastered: records.filter(({ box }) => box === MAX_BOX).length, total: records.length }
      : null,
  };
}

export const dailyReviewProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
