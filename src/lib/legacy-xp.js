import { isCount } from './progress/common.js';

/**
 * Restore an earlier `{ xp, streak, lastPlayedISO }` browser save into the guest store,
 * from the shared key or the exercise's older one.
 */
export function readLegacyXp(storage, userId, gameId, adapter) {
  if (userId !== null) return null;
  try {
    const saved =
      JSON.parse(storage.getItem('llb1:progress'))?.games?.[gameId]?.data ??
      JSON.parse(storage.getItem(`llb1:${gameId}:progress`));
    if (!saved || typeof saved !== 'object') return null;
    const data = adapter.createDefault();
    for (const key of ['xp', 'streak']) {
      if (isCount(saved[key])) data[key] = saved[key];
    }
    if (typeof saved.lastPlayedISO === 'string' && Number.isFinite(Date.parse(saved.lastPlayedISO)))
      data.lastPlayedAt = new Date(saved.lastPlayedISO).toISOString();
    return { data, revision: null, pending: false };
  } catch {
    return null;
  }
}
