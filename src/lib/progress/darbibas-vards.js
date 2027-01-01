import {
  accuracy,
  assertValid,
  isCount,
  isPlainObject,
  uniqueIds,
  validateJsonObject,
} from './common.js';

const maxBytes = 256 * 1024;
const boardSizes = [6, 8, 10, 12];
const maxTimestamp = 8640000000000000;

function createDefault() {
  return {
    schemaVersion: 1,
    stats: {},
    settings: {
      language: 'en',
      boardSize: 10,
      mode: 'all',
      lockedSetSize: 10,
      prioritizeMistakes: false,
    },
    lockedSet: { order: [], cursor: 0, lastSliceStart: null, priorityChain: {} },
    recentSets: [],
    currentBoard: null,
  };
}

function isIdList(value) {
  return Array.isArray(value) && value.every((id) => typeof id === 'string' && id.length > 0);
}

function validate(data) {
  const jsonError = validateJsonObject(data, maxBytes);
  if (jsonError) return jsonError;
  if (data.schemaVersion !== 1) return 'unsupported schemaVersion';
  if (!isPlainObject(data.stats)) return 'stats must be an object';
  let totalAttempts = 0;
  for (const [id, entry] of Object.entries(data.stats)) {
    if (
      !id ||
      !isPlainObject(entry) ||
      !isCount(entry.correct) ||
      !isCount(entry.incorrect) ||
      !isCount(entry.lastSeen) ||
      entry.lastSeen > maxTimestamp
    ) {
      return 'invalid word statistics';
    }
    totalAttempts += entry.correct + entry.incorrect;
    if (!isCount(totalAttempts)) return 'answer total exceeds safe integer range';
  }
  const settings = data.settings;
  if (
    !isPlainObject(settings) ||
    !['en', 'ru'].includes(settings.language) ||
    !boardSizes.includes(settings.boardSize) ||
    !['all', 'locked'].includes(settings.mode) ||
    !isCount(settings.lockedSetSize) ||
    settings.lockedSetSize < 5 ||
    typeof settings.prioritizeMistakes !== 'boolean'
  ) {
    return 'invalid study settings';
  }
  const locked = data.lockedSet;
  if (
    !isPlainObject(locked) ||
    !isIdList(locked.order) ||
    !isCount(locked.cursor) ||
    !(locked.lastSliceStart === null || isCount(locked.lastSliceStart)) ||
    !isPlainObject(locked.priorityChain) ||
    Object.values(locked.priorityChain).some((count) => !isCount(count) || count > 2)
  ) {
    return 'invalid locked set';
  }
  if (
    !Array.isArray(data.recentSets) ||
    data.recentSets.length > 5 ||
    !data.recentSets.every(isIdList)
  ) {
    return 'invalid recent sets';
  }
  const board = data.currentBoard;
  if (
    board !== null &&
    (!isPlainObject(board) ||
      !isIdList(board.itemIds) ||
      board.itemIds.length > settings.boardSize ||
      !isIdList(board.matchedIds) ||
      board.matchedIds.some((id) => !board.itemIds.includes(id)) ||
      !isCount(board.wrong))
  ) {
    return 'invalid current board';
  }
  return null;
}

/**
 * An ID is `word|translation`, so it retires when the translation is corrected or a word listed
 * twice becomes one. Its answers still belong to the word if that has exactly one current ID.
 */
function createRename(itemIds) {
  const current = new Set(itemIds);
  const byWord = new Map();
  for (const id of current) {
    const word = id.split('|')[0];
    byWord.set(word, byWord.has(word) ? null : id);
  }
  return (id) => (current.has(id) ? id : (byWord.get(id.split('|')[0]) ?? id));
}

function mergeStats(stats, rename) {
  const merged = {};
  for (const [oldId, { correct, incorrect, lastSeen }] of Object.entries(stats)) {
    const id = rename(oldId);
    const known = merged[id] ?? { correct: 0, incorrect: 0, lastSeen: 0 };
    merged[id] = {
      correct: known.correct + correct,
      incorrect: known.incorrect + incorrect,
      lastSeen: Math.max(known.lastSeen, lastSeen),
    };
  }
  return merged;
}

/**
 * Restore IDs against the current dataset without crediting answers or advancing the cursor.
 * Retired word statistics remain available for lifetime totals, but not current coverage.
 */
function normalize(data = null, { itemIds } = {}) {
  if (data === null) return createDefault();
  assertValid(validate(data));
  const allowed = itemIds === undefined ? null : new Set(itemIds);
  const rename = allowed ? createRename(allowed) : (id) => id;
  const next = createDefault();
  next.stats = mergeStats(data.stats, rename);
  for (const field of Object.keys(next.settings)) next.settings[field] = data.settings[field];
  next.lockedSet.order = uniqueIds(data.lockedSet.order.map(rename), allowed);
  const length = next.lockedSet.order.length;
  // Removing a retired word before the cursor must not skip the next surviving word.
  function remapPosition(position) {
    const previous = data.lockedSet.order;
    const start = position % previous.length;
    for (let offset = 0; offset < previous.length; offset++) {
      const id = rename(previous[(start + offset) % previous.length]);
      const index = next.lockedSet.order.indexOf(id);
      if (index !== -1) return index;
    }
    return 0;
  }
  next.lockedSet.cursor = remapPosition(data.lockedSet.cursor);
  next.lockedSet.lastSliceStart =
    length && data.lockedSet.lastSliceStart !== null
      ? remapPosition(data.lockedSet.lastSliceStart)
      : null;
  next.lockedSet.priorityChain = Object.fromEntries(
    Object.entries(data.lockedSet.priorityChain)
      .map(([id, turns]) => [rename(id), turns])
      .filter(([id]) => next.lockedSet.order.includes(id)),
  );
  next.recentSets = data.recentSets
    .map((ids) => uniqueIds(ids.map(rename), allowed))
    .filter((ids) => ids.length);
  if (data.currentBoard) {
    const boardIds = uniqueIds(data.currentBoard.itemIds.map(rename), allowed);
    if (boardIds.length) {
      next.currentBoard = {
        itemIds: boardIds,
        matchedIds: uniqueIds(data.currentBoard.matchedIds.map(rename), new Set(boardIds)),
        wrong: data.currentBoard.wrong,
      };
    }
  }
  return next;
}

/** Derive lifetime answers and current-dataset coverage without claiming mastery. */
function summarize(data, { itemIds } = {}) {
  assertValid(validate(data));
  let correct = 0;
  let incorrect = 0;
  let lastSeen = 0;
  const practised = new Set();
  for (const [id, entry] of Object.entries(data.stats)) {
    correct += entry.correct;
    incorrect += entry.incorrect;
    if (entry.correct + entry.incorrect > 0) {
      practised.add(id);
      lastSeen = Math.max(lastSeen, entry.lastSeen);
    }
  }
  const attempts = correct + incorrect;
  const currentIds = itemIds === undefined ? null : new Set(itemIds);
  return {
    attempts,
    correct,
    accuracy: accuracy(correct, attempts),
    lastPlayedAt: lastSeen > 0 ? new Date(lastSeen).toISOString() : null,
    wordsPractised: practised.size,
    coverage: currentIds
      ? {
          practised: [...currentIds].filter((id) => practised.has(id)).length,
          total: currentIds.size,
        }
      : null,
  };
}

export const darbibasVardsProgress = Object.freeze({
  schemaVersion: 1,
  maxBytes,
  createDefault,
  validate,
  normalize,
  summarize,
});
