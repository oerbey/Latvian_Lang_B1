import { conjugationSprintProgress } from '../../lib/progress/conjugation-sprint.js';
import { normalizePaceMode } from './logic.js';

/** Recover the old browser's best results and pace into its guest save. */
export function readLegacyConjugationSprint(storage, userId) {
  if (userId !== null) return null;
  try {
    const saved = JSON.parse(storage.getItem('llb1:progress'))?.games?.['conjugation-sprint']?.data;
    if (!saved || typeof saved !== 'object') return null;
    const data = conjugationSprintProgress.createDefault();
    for (const key of ['bestScore', 'bestStreak']) {
      const count = Math.floor(saved[key]);
      if (Number.isSafeInteger(count) && count >= 0) data[key] = count;
    }
    data.paceMode = normalizePaceMode(saved.preferredPaceMode ?? data.paceMode);
    // The old timestamp could be set by changing pace or opening a new round.
    return { data, revision: null, pending: false };
  } catch {
    return null;
  }
}
