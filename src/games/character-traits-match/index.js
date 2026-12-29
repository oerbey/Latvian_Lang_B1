/**
 * character-traits-match/index.js — Personality-traits matching game (standard version).
 * ========================================================================================
 * Pair Latvian personality traits (e.g. "optimistisks") with their English translations.
 * Uses the shared initTraitsMatching() engine from matching.js with MODE_ALL by default.
 */
import { MATCHING_CONSTANTS } from '../../lib/matching-game.js';
import { characterTraitsMatchProgress } from '../../lib/progress/character-traits-match.js';
import { readLegacyTraitsMatch } from './legacy-progress.js';
import { initTraitsMatching } from './matching.js';
import { loadLanguage } from '../../lib/i18n.js';

await loadLanguage();

initTraitsMatching({
  defaultMode: MATCHING_CONSTANTS.MODE_ALL,
  account: {
    gameId: 'character-traits-match',
    adapter: characterTraitsMatchProgress,
    readLegacy: readLegacyTraitsMatch,
  },
});
