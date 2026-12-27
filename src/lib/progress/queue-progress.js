import {
  accuracy,
  assertValid,
  isCount,
  isPlainObject,
  uniqueIds,
  validateJsonObject,
} from './common.js';

const maxBytes = 8 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    xp: 0,
    streak: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    checkpoint: null,
  };
}

// The queue holds the unsolved tasks of this round, current one first; misses belong to it.
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  return (
    isPlainObject(checkpoint) &&
    Array.isArray(checkpoint.queue) &&
    checkpoint.queue.length > 0 &&
    checkpoint.queue.every((id) => typeof id === 'string') &&
    uniqueIds(checkpoint.queue).length === checkpoint.queue.length &&
    isCount(checkpoint.misses)
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!isCount(data.xp) || !isCount(data.streak)) return 'invalid results';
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
    xp: data.xp,
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
  };
}

/** Snapshot for XP exercises that play one shuffled round of tasks at a time. */
export const queueProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
