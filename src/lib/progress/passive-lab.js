import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';

const maxBytes = 4 * 1024;
const modes = ['builder', 'typein'];
const tenses = ['present', 'past', 'future'];

function createDefault() {
  return {
    schemaVersion: 1,
    xp: 0,
    streak: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    mode: 'builder',
    checkpoint: null,
  };
}

// A null itemId means the last prompt was solved and the next visit picks another one.
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  return (
    isPlainObject(checkpoint) &&
    (checkpoint.itemId === null || typeof checkpoint.itemId === 'string') &&
    tenses.includes(checkpoint.tense) &&
    isCount(checkpoint.builderAttempts) &&
    isCount(checkpoint.typeAttempts)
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
  if (!modes.includes(data.mode)) return 'invalid mode';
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

export const passiveLabProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
