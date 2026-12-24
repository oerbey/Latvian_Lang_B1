import { readMatchingKeys } from '../darbibas-vards/legacy-progress.js';

/**
 * Both trait pages wrote these unscoped keys. They become guest history of the standard page only,
 * never of an account.
 */
export function readLegacyTraitsMatch(storage, userId) {
  return readMatchingKeys(storage, 'traits_match', 'traits_match_recentSets', userId);
}
