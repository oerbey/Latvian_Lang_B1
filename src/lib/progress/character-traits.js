import {
  accuracy,
  assertValid,
  isCount,
  isPlainObject,
  uniqueIds,
  validateJsonObject,
} from './common.js';

const maxBytes = 8 * 1024;
const modes = ['groups', 'translate'];
const roundSize = 10;

function createDefault() {
  return {
    schemaVersion: 1,
    mode: 'groups',
    completedItemIds: [],
    attempts: null,
    correct: null,
    lastPlayedAt: null,
    lastResult: null,
    checkpoint: null,
  };
}

const isStringList = (value) =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string' && entry.length > 0);

function validResult(result) {
  if (result === null) return true;
  return (
    isPlainObject(result) &&
    modes.includes(result.mode) &&
    [result.correct, result.total, result.percent].every(isCount) &&
    result.correct <= result.total &&
    result.percent <= 100
  );
}

// The round's words in order, and the choice made for each one answered so far.
function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  return (
    isPlainObject(checkpoint) &&
    modes.includes(checkpoint.mode) &&
    isStringList(checkpoint.itemIds) &&
    checkpoint.itemIds.length <= roundSize &&
    isStringList(checkpoint.answers) &&
    checkpoint.answers.length < checkpoint.itemIds.length
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!modes.includes(data.mode)) return 'invalid mode';
  if (!isStringList(data.completedItemIds)) return 'invalid completed words';
  if (data.attempts !== null || data.correct !== null) {
    if (!isCount(data.attempts) || !isCount(data.correct) || data.correct > data.attempts)
      return 'invalid answer counts';
  }
  if (data.lastPlayedAt !== null) {
    const time = typeof data.lastPlayedAt === 'string' ? Date.parse(data.lastPlayedAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== data.lastPlayedAt)
      return 'invalid activity date';
  }
  if (!validResult(data.lastResult)) return 'invalid last result';
  if (!validCheckpoint(data.checkpoint)) return 'invalid checkpoint';
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  const next = structuredClone(
    Object.fromEntries(Object.keys(createDefault()).map((key) => [key, data[key]])),
  );
  next.completedItemIds = uniqueIds(next.completedItemIds);
  return next;
}

function summarize(data, { itemIds } = {}) {
  assertValid(validate(data));
  const done = new Set(data.completedItemIds);
  const current = itemIds === undefined ? null : new Set(itemIds);
  return {
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.lastPlayedAt,
    completion: current
      ? { completed: [...current].filter((id) => done.has(id)).length, total: current.size }
      : null,
  };
}

export const characterTraitsProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
