import { accuracy, assertValid, isCount, isPlainObject, validateJsonObject } from './common.js';

const maxBytes = 32 * 1024;
const validText = (value) => typeof value === 'string' && value.length > 0 && value.length <= 160;
const validList = (value) =>
  Array.isArray(value) && value.every(validText) && new Set(value).size === value.length;

function createDefault() {
  return {
    schemaVersion: 1,
    completedItemIds: [],
    attempts: 0,
    correct: 0,
    lastPlayedAt: null,
    roundScore: 0,
    checkpoint: null,
  };
}

function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  if (!isPlainObject(checkpoint)) return false;
  const { taskId, wrongChoices, outcome } = checkpoint;
  return (
    validText(taskId) &&
    validList(wrongChoices) &&
    [null, 'correct', 'revealed'].includes(outcome) &&
    (outcome === 'revealed' ? wrongChoices.length === 2 : wrongChoices.length <= 1)
  );
}

function validate(data) {
  const sizeError = validateJsonObject(data, maxBytes);
  if (sizeError) return sizeError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!validList(data.completedItemIds)) return 'invalid completed tasks';
  if (
    ![data.attempts, data.correct, data.roundScore].every(isCount) ||
    data.correct > data.attempts ||
    data.roundScore > data.correct
  )
    return 'invalid answer counts';
  if (data.lastPlayedAt !== null) {
    const time = typeof data.lastPlayedAt === 'string' ? Date.parse(data.lastPlayedAt) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString() !== data.lastPlayedAt)
      return 'invalid activity date';
  }
  if (!validCheckpoint(data.checkpoint)) return 'invalid task checkpoint';
  if (data.checkpoint?.outcome && !data.completedItemIds.includes(data.checkpoint.taskId))
    return 'finished checkpoint must be completed';
  return null;
}

function normalize(data) {
  assertValid(validate(data));
  return Object.fromEntries(
    Object.keys(createDefault()).map((key) => [key, structuredClone(data[key])]),
  );
}

/** Report lifetime answers and count finished tasks against the current dataset. */
function summarize(data, { itemIds } = {}) {
  assertValid(validate(data));
  const ids = itemIds === undefined ? null : new Set(itemIds);
  return {
    attempts: data.attempts,
    correct: data.correct,
    accuracy: accuracy(data.correct, data.attempts),
    lastPlayedAt: data.attempts ? data.lastPlayedAt : null,
    completion: ids && {
      completed: data.completedItemIds.filter((id) => ids.has(id)).length,
      total: ids.size,
    },
  };
}

export const similarWordGroupsProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
