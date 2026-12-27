import { isCount, isPlainObject } from '../../lib/progress/common.js';
import { endingsBuilderProgress } from '../../lib/progress/endings-builder.js';

/** Restore earlier browser practice into the guest store, from the shared or the oldest keys. */
export function readLegacyEndingsBuilder(storage, userId) {
  if (userId !== null) return null;
  try {
    let saved = JSON.parse(storage.getItem('llb1:progress'))?.games?.['endings-builder']?.data;
    if (!saved) {
      const itemProgress = JSON.parse(storage.getItem('eb-progress-v1'));
      const strict = storage.getItem('eb-strict-v1');
      if (!itemProgress && strict === null) return null;
      saved = { itemProgress, strict: strict === '1' };
    }
    const data = endingsBuilderProgress.createDefault();
    if (isPlainObject(saved.itemProgress)) {
      data.itemProgress = Object.fromEntries(
        Object.entries(saved.itemProgress).filter(([, strength]) => isCount(strength)),
      );
    }
    data.strict = saved.strict === true;
    return { data, revision: null, pending: false };
  } catch {
    return null;
  }
}
