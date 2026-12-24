import { accuracy, assertValid, isCount, validateJsonObject } from './common.js';

const maxBytes = 4 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    xp: 0,
    bestStreak: 0,
    bestScore: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
  };
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (![data.xp, data.bestStreak, data.bestScore].every(isCount)) return 'invalid results';
  if (data.attempts !== null || data.correct !== null) {
    if (!isCount(data.attempts) || !isCount(data.correct) || data.correct > data.attempts)
      return 'invalid answer counts';
  }
  if (data.lastPlayedAt !== null) {
    const time = typeof data.lastPlayedAt === 'string' ? Date.parse(data.lastPlayedAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== data.lastPlayedAt)
      return 'invalid activity date';
  }
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  return Object.fromEntries(Object.keys(createDefault()).map((key) => [key, data[key]]));
}

/** Answer totals count word-form choices; searching a room is not an answer. */
function summarize(data) {
  assertValid(validate(data));
  return {
    xp: data.xp,
    bestScore: data.bestScore,
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
  };
}

export const decl6DetectiveProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
