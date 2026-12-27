import { readLegacyXp } from '../../lib/legacy-xp.js';
import { decl6DetectiveProgress } from '../../lib/progress/decl6-detective.js';

/** The earlier save kept the best streak under `streak` and had no round score. */
export function readLegacyDecl6Detective(storage, userId) {
  const record = readLegacyXp(storage, userId, 'decl6-detective', {
    createDefault: () => ({ ...decl6DetectiveProgress.createDefault(), streak: 0 }),
  });
  if (!record) return null;
  const { streak, ...data } = record.data;
  return { ...record, data: { ...data, bestStreak: streak } };
}
