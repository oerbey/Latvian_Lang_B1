import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';
import { validDate, validId } from './adaptive-learning.js';

const maxBytes = 16 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    stats: {},
    bestScore: 0,
    language: 'en',
    lastPlayedAt: null,
  };
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!isPlainObject(data.stats)) return 'invalid answer statistics';
  let attempts = 0;
  for (const [id, entry] of Object.entries(data.stats)) {
    if (
      !validId(id) ||
      !isPlainObject(entry) ||
      !['correct', 'incorrect', 'lastSeen'].every((field) => isCount(entry[field]))
    )
      return 'invalid answer statistics';
    attempts += entry.correct + entry.incorrect;
    if (!isCount(attempts)) return 'invalid attempt total';
  }
  if (!isCount(data.bestScore)) return 'invalid best score';
  if (!['en', 'ru'].includes(data.language)) return 'invalid preferences';
  if (data.lastPlayedAt !== null && (!data.lastPlayedAt || !validDate(data.lastPlayedAt)))
    return 'invalid activity date';
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  return structuredClone(
    Object.fromEntries(Object.keys(createDefault()).map((key) => [key, data[key]])),
  );
}

function summarize(data) {
  assertValid(validate(data));
  const entries = Object.values(data.stats);
  const correct = entries.reduce((sum, entry) => sum + entry.correct, 0);
  const attempts = entries.reduce((sum, entry) => sum + entry.incorrect, correct);
  return {
    attempts,
    correct,
    accuracy: accuracy(correct, attempts),
    lastPlayedAt: data.lastPlayedAt,
    wordsPractised: entries.length,
    bestScore: data.bestScore,
  };
}

/**
 * Answers per item and the best round, for games whose rounds always start afresh.
 */
export const scoredAnswersProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
