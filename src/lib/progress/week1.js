import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';

const maxBytes = 4 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    mode: 'MATCH',
    difficulty: 'practice',
    deckSizeMode: 'auto',
    language: null,
    match: { rounds: 0, attempts: 0, correct: 0 },
    forge: { attempts: 0, correct: 0 },
    bestScore: 0,
    lastPlayedAt: null,
  };
}

const validTotals = (totals, keys) =>
  isPlainObject(totals) &&
  keys.every((key) => isCount(totals[key])) &&
  totals.correct <= totals.attempts;

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (
    !['MATCH', 'FORGE'].includes(data.mode) ||
    !['practice', 'challenge'].includes(data.difficulty) ||
    !['auto', 'full'].includes(data.deckSizeMode) ||
    ![null, 'lv', 'en', 'ru'].includes(data.language)
  )
    return 'invalid preferences';
  if (
    !validTotals(data.match, ['rounds', 'attempts', 'correct']) ||
    !validTotals(data.forge, ['attempts', 'correct']) ||
    !isCount(data.bestScore)
  )
    return 'invalid results';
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
  const attempts = data.match.attempts + data.forge.attempts;
  const correct = data.match.correct + data.forge.correct;
  return {
    bestScore: data.bestScore,
    attempts,
    correct,
    accuracy: accuracy(correct, attempts),
    lastPlayedAt: data.lastPlayedAt,
  };
}

export const week1Progress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
