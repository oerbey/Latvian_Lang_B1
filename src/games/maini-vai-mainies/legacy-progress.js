import { readLegacyXp } from '../../lib/legacy-xp.js';
import { mainiVaiMainiesProgress } from '../../lib/progress/maini-vai-mainies.js';

export const readLegacyMainiVaiMainies = (storage, userId) =>
  readLegacyXp(storage, userId, 'maini-vai-mainies', mainiVaiMainiesProgress);
