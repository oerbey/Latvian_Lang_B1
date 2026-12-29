import { EXERCISES } from './exercise-registry.js';
import { openProgressStore } from './progress-store.js';
import { getProgressAdapter } from './progress/index.js';

function toEntry(exercise, summary) {
  const time = Date.parse(summary?.lastPlayedAt ?? '');
  const lastPlayed = Number.isFinite(time) ? time : null;
  // Word Quest stores no date, so its progress alone has to show that it was played.
  if (lastPlayed === null && !(summary?.attempts > 0 || summary?.xp > 0)) return null;
  return { exercise, lastPlayed };
}

/** Exercises that this browser has a record of for one owner; `null` means the guest. */
export function readLocalExercises(owner, storage) {
  return EXERCISES.flatMap((exercise) => {
    try {
      const adapter = getProgressAdapter(exercise.id);
      const { data } = openProgressStore(exercise.id, owner, storage, adapter).read();
      return toEntry(exercise, adapter.summarize(data)) ?? [];
    } catch {
      return [];
    }
  });
}

/** Turn the account summary into the same entries. */
export function readCloudExercises(summaries) {
  return summaries.flatMap(({ gameId, status, summary }) => {
    const exercise = EXERCISES.find(({ id }) => id === gameId);
    return (exercise && status === 'saved' && toEntry(exercise, summary)) || [];
  });
}

/** Keep the newest entry per exercise, latest first; undated ones go last. */
export function mostRecent(entries, limit) {
  const newest = new Map();
  for (const entry of entries) {
    const known = newest.get(entry.exercise.id);
    if (!known || (entry.lastPlayed ?? 0) > (known.lastPlayed ?? 0))
      newest.set(entry.exercise.id, entry);
  }
  return [...newest.values()]
    .sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0))
    .slice(0, limit);
}
