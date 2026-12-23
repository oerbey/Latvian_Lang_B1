import { readLegacyXp } from '../../lib/legacy-xp.js';
import { dutyDispatcherProgress } from '../../lib/progress/duty-dispatcher.js';

export const readLegacyDutyDispatcher = (storage, userId) =>
  readLegacyXp(storage, userId, 'duty-dispatcher', dutyDispatcherProgress);
