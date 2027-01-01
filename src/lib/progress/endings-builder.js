import {
  accuracy,
  assertValid,
  isCount,
  isPlainObject,
  uniqueIds,
  validateJsonObject,
} from './common.js';
import { validateRecentAnswers } from './recent-answers.js';

/** One number for each form of about 240 words takes some 53 KB, the latest answers 30 KB. */
const maxBytes = 128 * 1024;
const checkpointCounts = ['roundNumber', 'attempts', 'correct', 'streak'];

function createDefault() {
  return {
    schemaVersion: 1,
    // Practice strength per form, keyed by `itemId|case|number[|gender]`.
    itemProgress: {},
    recent: {},
    strict: false,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    checkpoint: null,
  };
}

// A null roundId means the last prompt was solved and the next visit picks another one.
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  return (
    isPlainObject(checkpoint) &&
    (checkpoint.roundId === null || typeof checkpoint.roundId === 'string') &&
    checkpointCounts.every((key) => isCount(checkpoint[key])) &&
    checkpoint.correct <= checkpoint.attempts &&
    checkpoint.streak <= checkpoint.correct
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!isPlainObject(data.itemProgress) || !Object.values(data.itemProgress).every(isCount))
    return 'invalid practice strength';
  if (typeof data.strict !== 'boolean') return 'invalid strict setting';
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
  return validateRecentAnswers(data.recent);
}

function normalize(data) {
  assertValid(validate(data));
  const defaults = createDefault();
  return structuredClone(
    Object.fromEntries(Object.keys(defaults).map((key) => [key, data[key] ?? defaults[key]])),
  );
}

/** Words practised counts distinct words; practice strength is not a mastery measure. */
function summarize(data) {
  assertValid(validate(data));
  return {
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
    wordsPractised: uniqueIds(Object.keys(data.itemProgress).map((id) => id.split('|')[0])).length,
  };
}

export const endingsBuilderProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
