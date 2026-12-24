import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';

const maxBytes = 4 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    score: 0,
    streak: 0,
    bestScore: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    checkpoint: null,
  };
}

// The seed reproduces the shuffled order, so a position means the same route on every device.
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  return (
    isPlainObject(checkpoint) &&
    isCount(checkpoint.seed) &&
    checkpoint.seed <= 0xffffffff &&
    isCount(checkpoint.levelIndex) &&
    isCount(checkpoint.routeIndex)
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (![data.score, data.streak, data.bestScore].every(isCount)) return 'invalid results';
  if (data.attempts !== null || data.correct !== null) {
    if (!isCount(data.attempts) || !isCount(data.correct) || data.correct > data.attempts)
      return 'invalid answer counts';
  }
  if (data.lastPlayedAt !== null) {
    const time = typeof data.lastPlayedAt === 'string' ? Date.parse(data.lastPlayedAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== data.lastPlayedAt)
      return 'invalid activity date';
  }
  if (!validCheckpoint(data.checkpoint)) return 'invalid checkpoint';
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
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
  };
}

export const travelTrackerProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
