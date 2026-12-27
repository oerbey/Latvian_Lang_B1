import { isCount } from '../../lib/progress/common.js';
import { travelTrackerProgress } from '../../lib/progress/travel-tracker.js';

/** Restore an earlier browser save into the guest store, from the shared key or the older one. */
export function readLegacyTravelTracker(storage, userId) {
  if (userId !== null) return null;
  try {
    const saved =
      JSON.parse(storage.getItem('llb1:progress'))?.games?.['travel-tracker']?.data ??
      JSON.parse(storage.getItem('llb1:travel-tracker:progress'));
    if (!saved || typeof saved !== 'object') return null;
    const data = travelTrackerProgress.createDefault();
    if (isCount(saved.score)) data.score = data.bestScore = saved.score;
    if (isCount(saved.streak)) data.streak = saved.streak;
    if (saved.started === true) {
      const checkpoint = {
        seed: saved.seed,
        levelIndex: saved.levelIndex,
        routeIndex: saved.routeIndex,
      };
      if (travelTrackerProgress.validate({ ...data, checkpoint }) === null)
        data.checkpoint = checkpoint;
    }
    return { data, revision: null, pending: false };
  } catch {
    return null;
  }
}
