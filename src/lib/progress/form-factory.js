import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';

export const FORM_FACTORY_ROUND_SIZE = 12;
const maxBytes = 8 * 1024;
const modes = ['choice', 'build'];

function createDefault() {
  return {
    schemaVersion: 1,
    bestScore: 0,
    bestStreak: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    mode: 'choice',
    round: null,
  };
}

function validRound(round, data) {
  if (!isPlainObject(round)) return false;
  const { itemIds, answered, correct, streak } = round;
  return (
    Array.isArray(itemIds) &&
    itemIds.length > 0 &&
    itemIds.length <= FORM_FACTORY_ROUND_SIZE &&
    itemIds.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 160) &&
    new Set(itemIds).size === itemIds.length &&
    [answered, correct, streak].every(isCount) &&
    answered <= itemIds.length &&
    answered <= data.attempts &&
    correct <= answered &&
    correct <= data.correct &&
    correct <= data.bestScore &&
    streak <= correct &&
    streak <= data.bestStreak
  );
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
  if (!modes.includes(data.mode)) return 'invalid practice mode';
  if (data.round !== null && !validRound(data.round, data)) return 'invalid round checkpoint';
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  const { round, bestScore, bestStreak, attempts, correct, lastPlayedAt, mode } = data;
  return {
    schemaVersion: 1,
    bestScore,
    bestStreak,
    attempts,
    correct,
    lastPlayedAt,
    mode,
    round: round && {
      itemIds: [...round.itemIds],
      answered: round.answered,
      correct: round.correct,
      streak: round.streak,
    },
  };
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

export const formFactoryProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
