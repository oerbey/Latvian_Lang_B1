import { isCount, isPlainObject } from './common.js';
import { createTaskProgress, validTaskText } from './task-progress.js';

function validCheckpoint(checkpoint) {
  if (checkpoint === null) return true;
  if (!isPlainObject(checkpoint)) return false;
  const { taskId, wrongChoices, outcome, seed } = checkpoint;
  return (
    validTaskText(taskId) &&
    // Rounds from before the questions were mixed have no seed.
    (seed === undefined || isCount(seed)) &&
    Array.isArray(wrongChoices) &&
    wrongChoices.every(validTaskText) &&
    new Set(wrongChoices).size === wrongChoices.length &&
    [null, 'correct', 'revealed'].includes(outcome) &&
    (outcome === 'revealed' ? wrongChoices.length === 2 : wrongChoices.length <= 1)
  );
}

export const similarWordGroupsProgress = createTaskProgress(validCheckpoint);
