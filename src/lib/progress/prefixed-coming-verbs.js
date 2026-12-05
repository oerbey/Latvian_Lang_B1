import { isCount, isPlainObject } from './common.js';
import { createTaskProgress, validTaskText } from './task-progress.js';

function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  if (!isPlainObject(checkpoint)) return false;
  const { taskId, wrongAttempts, outcome, choice, chunkIndexes } = checkpoint;

  return (
    validTaskText(taskId) &&
    [null, 'correct', 'revealed'].includes(outcome) &&
    isCount(wrongAttempts) &&
    (outcome === 'revealed' ? wrongAttempts === 2 : wrongAttempts <= 1) &&
    (choice === '' || validTaskText(choice)) &&
    Array.isArray(chunkIndexes) &&
    chunkIndexes.length <= 64 &&
    chunkIndexes.every(isCount) &&
    new Set(chunkIndexes).size === chunkIndexes.length &&
    (!choice || !chunkIndexes.length)
  );
}

export const prefixedComingVerbsProgress = createTaskProgress(validCheckpoint);
