import { isCount } from '../../lib/progress/common.js';
import { passiveLabProgress } from '../../lib/progress/passive-lab.js';

/** Restore earlier browser results into the guest store, from the shared or the oldest key. */
export function readLegacyPassiveLab(storage, userId) {
  if (userId !== null) return null;
  try {
    const saved =
      JSON.parse(storage.getItem('llb1:progress'))?.games?.['passive-lab']?.data ??
      JSON.parse(storage.getItem('llb1:passive-lab:progress'));
    if (!saved || typeof saved !== 'object') return null;
    const data = passiveLabProgress.createDefault();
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
