/**
 * daily-review.js — Picks the one exercise that is most worth repeating today. The exercise
 * Dienas atkārtojums is something else: it asks single words and forms (src/games/daily-review/).
 *
 * Everything comes from progress that is already saved. Exercises that plan their own reviews come
 * first, then words that were missed, then weak results, and last what was not practised for long.
 */
import { EXERCISES } from './exercise-registry.js';
import { openProgressStore } from './progress-store.js';
import { getProgressAdapter } from './progress/index.js';

const DAY = 24 * 60 * 60 * 1000;
const WEAK_ACCURACY = 70;
/** Fewer answers than this say little about how well an exercise is known. */
const MIN_ATTEMPTS = 10;
const LONG_AGO_DAYS = 7;
const REASONS = ['due', 'missed', 'weak', 'old'];

const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0);

/** Calendar days between two moments; rounding absorbs a daylight-saving change. */
export function daysBetween(earlier, later) {
  return Math.round((startOfDay(later) - startOfDay(earlier)) / DAY);
}

/** Items that an exercise has scheduled for review by now. */
function countDue({ records }, now) {
  return Object.values(records ?? {}).filter(({ seen, dueAt }) => seen > 0 && dueAt <= now).length;
}

/** Words matched wrongly at least as often as correctly. */
function countMissed({ stats }) {
  return Object.values(stats ?? {}).filter(
    ({ correct, incorrect }) => incorrect > 0 && incorrect >= correct,
  ).length;
}

function readItems(exercise, owner, storage) {
  try {
    const adapter = getProgressAdapter(exercise.id);
    const { data } = openProgressStore(exercise.id, owner, storage, adapter).read();
    return { data, summary: adapter.summarize(data) };
  } catch {
    return null;
  }
}

function findReason({ data, summary }, now) {
  const played = Date.parse(summary?.lastPlayedAt ?? '');
  if (!Number.isFinite(played)) return null;
  const days = daysBetween(played, now);
  // The learner has already worked on it today, so another exercise needs the time more.
  if (days < 1) return null;
  if (data) {
    const due = countDue(data, now);
    if (due) return { reason: 'due', value: due };
    const missed = countMissed(data);
    if (missed) return { reason: 'missed', value: missed };
  }
  if (summary.attempts >= MIN_ATTEMPTS && summary.accuracy < WEAK_ACCURACY)
    return { reason: 'weak', value: summary.accuracy };
  return days >= LONG_AGO_DAYS ? { reason: 'old', value: days } : null;
}

/** The more urgent of two suggestions with the same reason. */
function compare(a, b) {
  const order = REASONS.indexOf(a.reason) - REASONS.indexOf(b.reason);
  if (order) return order;
  return a.reason === 'weak' ? a.value - b.value : b.value - a.value;
}

/**
 * @param {string | null} owner `null` means the guest
 * @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} storage
 * @param {Array<{ gameId: string, status: string, summary: any }>} [cloud] the account summary
 * @returns {{ exercise: any, reason: string, value: number } | null}
 */
export function suggestReview(owner, storage, cloud = [], now = Date.now()) {
  const suggestions = EXERCISES.flatMap((exercise) => {
    if (exercise.id === 'daily-review') return [];
    let progress = readItems(exercise, owner, storage);
    const account = cloud.find(
      ({ gameId, status }) => gameId === exercise.id && status === 'saved',
    );
    // Practice on another device makes the words saved in this browser out of date.
    if (account && isNewer(account.summary, progress?.summary))
      progress = { data: null, summary: account.summary };
    const found = progress && findReason(progress, now);
    return found ? [{ exercise, ...found }] : [];
  });
  return suggestions.sort(compare)[0] ?? null;
}

function isNewer(a, b) {
  return (Date.parse(a?.lastPlayedAt ?? '') || 0) > (Date.parse(b?.lastPlayedAt ?? '') || 0);
}
