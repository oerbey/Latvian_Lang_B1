import { accuracy, assertValid, isCount, validateJsonObject } from './common.js';

const maxBytes = 2 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    bestScore: 0,
    bestStreak: 0,
    attempts: 0,
    correct: 0,
    lastPlayedAt: null,
  };
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (![data.bestScore, data.bestStreak, data.attempts, data.correct].every(isCount))
    return 'invalid results';
  if (data.correct > data.attempts) return 'invalid answer counts';
  if (data.lastPlayedAt !== null) {
    const time = typeof data.lastPlayedAt === 'string' ? Date.parse(data.lastPlayedAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== data.lastPlayedAt)
      return 'invalid activity date';
  }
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
  return {
    bestScore: data.bestScore,
    bestStreak: data.bestStreak,
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
  };
}

export const englishLatvianArcadeProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
