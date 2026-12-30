/**
 * answer-stats.js — counts answers per item and chooses what to practise next. Used by the games
 * that save with src/lib/progress/scored-answers.js.
 */
import { shuffle } from './utils.js';

const isMissed = (entry) => entry?.incorrect > 0 && entry.incorrect >= entry.correct;

/** Items that went wrong before come first, then new ones, then those not seen for longest. */
export function chooseItems(items, stats, count, rng = Math.random) {
  const rank = ({ id }) => (isMissed(stats[id]) ? -1 : (stats[id]?.lastSeen ?? 0));
  return shuffle(items, rng)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, count);
}

/** Count one answer for an item. */
export function recordAnswer(stats, id, correct, now = Date.now()) {
  const entry = stats[id] ?? { correct: 0, incorrect: 0, lastSeen: 0 };
  return {
    ...stats,
    [id]: {
      correct: entry.correct + Number(correct),
      incorrect: entry.incorrect + Number(!correct),
      lastSeen: now,
    },
  };
}
