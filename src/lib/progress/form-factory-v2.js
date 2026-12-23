import { accuracy, assertValid, isCount, validateJsonObject } from './common.js';

const maxBytes = 8 * 1024;
const decks = ['core', 'plural', 'all'];

function createDefault() {
  return {
    schemaVersion: 1,
    bestScore: 0,
    bestStreak: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    // Null until the learner picks a deck.
    deck: null,
  };
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!isCount(data.bestScore) || !isCount(data.bestStreak)) return 'invalid best results';
  if (data.attempts !== null || data.correct !== null) {
    if (!isCount(data.attempts) || !isCount(data.correct) || data.correct > data.attempts)
      return 'invalid answer counts';
  }
  if (data.lastPlayedAt !== null) {
    const time = typeof data.lastPlayedAt === 'string' ? Date.parse(data.lastPlayedAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== data.lastPlayedAt)
      return 'invalid activity date';
  }
  if (data.deck !== null && !decks.includes(data.deck)) return 'invalid deck preference';
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  return Object.fromEntries(Object.keys(createDefault()).map((key) => [key, data[key]]));
}

/** Report lifetime results with no accuracy estimate for older round-only saves. */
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

export const formFactoryV2Progress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
