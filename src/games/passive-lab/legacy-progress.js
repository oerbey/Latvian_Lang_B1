import { readLegacyXp } from '../../lib/legacy-xp.js';
import { passiveLabProgress } from '../../lib/progress/passive-lab.js';

export const readLegacyPassiveLab = (storage, userId) =>
  readLegacyXp(storage, userId, 'passive-lab', passiveLabProgress);
