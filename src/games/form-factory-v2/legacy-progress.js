import { isCount } from '../../lib/progress/common.js';
import { formFactoryV2Progress } from '../../lib/progress/form-factory-v2.js';

/** Restore earlier browser results into the guest store. The old accuracy was per round. */
export function readLegacyFormFactoryV2(storage, userId) {
  if (userId !== null) return null;
  try {
    const saved = JSON.parse(storage.getItem('llb1:progress'))?.games?.['form-factory-v2']?.data;
    if (!saved || typeof saved !== 'object') return null;
    const data = formFactoryV2Progress.createDefault();
    for (const key of ['bestScore', 'bestStreak']) {
      if (isCount(saved[key])) data[key] = saved[key];
    }
    if (typeof saved.lastPlayedISO === 'string' && Number.isFinite(Date.parse(saved.lastPlayedISO)))
      data.lastPlayedAt = new Date(saved.lastPlayedISO).toISOString();
    return { data, revision: null, pending: false };
  } catch {
    return null;
  }
}
