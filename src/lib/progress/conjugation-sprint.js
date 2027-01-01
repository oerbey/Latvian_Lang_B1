import { accuracy, assertValid, isCount, validateJsonObject } from './common.js';

/** Three tenses and the conditional mood, which is practised beside them. */
export const SPRINT_TENSES = Object.freeze(['present', 'past', 'future', 'conditional']);
export const SPRINT_TENSE_MODES = Object.freeze(['random', ...SPRINT_TENSES]);
export const SPRINT_PACE_MODES = Object.freeze(['timed', 'untimed']);
const maxBytes = 8 * 1024;

function createDefault() {
  return {
    schemaVersion: 1,
    bestScore: 0,
    bestStreak: 0,
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    paceMode: 'untimed',
    tenseMode: 'random',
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
    if (
      !data.attempts ||
      !Number.isFinite(time) ||
      new Date(time).toISOString() !== data.lastPlayedAt
    )
      return 'invalid activity date';
  }
  if (!SPRINT_PACE_MODES.includes(data.paceMode) || !SPRINT_TENSE_MODES.includes(data.tenseMode))
    return 'invalid sprint preferences';
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  return Object.fromEntries(Object.keys(createDefault()).map((key) => [key, data[key]]));
}

/** Return recorded results without inferring historical answers from the legacy best score. */
function summarize(data) {
  assertValid(validate(data));
  return {
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
    bestScore: data.bestScore,
    bestStreak: data.bestStreak,
  };
}

export const conjugationSprintProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
