/**
 * character-traits-expansion/index.js — Expanded personality-traits matching game.
 * =================================================================================
 * Uses the full (unlocked) word set by default (MODE_ALL).
 * Delegates all logic to the shared initTraitsMatching() from character-traits-match.
 */
import { MATCHING_CONSTANTS } from '../../lib/matching-game.js';
import { characterTraitsExpansionProgress } from '../../lib/progress/character-traits-expansion.js';
import { initTraitsMatching } from '../character-traits-match/matching.js';

// The earlier unscoped history belongs to the standard page's guest, so this one starts empty.
initTraitsMatching({
  defaultMode: MATCHING_CONSTANTS.MODE_ALL,
  account: {
    gameId: 'character-traits-expansion',
    adapter: characterTraitsExpansionProgress,
  },
});
