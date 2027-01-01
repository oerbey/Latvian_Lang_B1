/**
 * recent-answers.js — The latest answer per item, for exercises whose own record has no such
 * history. The daily review reads it to bring missed forms back.
 *
 * `{ [itemId]: { at, correct } }`, limited to the newest answers so that a record stays small.
 * The field is optional: progress saved before it existed has none.
 */
import { isCount, isPlainObject } from './common.js';
import { validId } from './adaptive-learning.js';

export const MAX_RECENT_ANSWERS = 400;

export function validateRecentAnswers(recent) {
  if (recent === undefined) return null;
  if (!isPlainObject(recent)) return 'invalid recent answers';
  const entries = Object.entries(recent);
  return entries.length <= MAX_RECENT_ANSWERS &&
    entries.every(
      ([id, answer]) =>
        validId(id) &&
        isPlainObject(answer) &&
        isCount(answer.at) &&
        typeof answer.correct === 'boolean',
    )
    ? null
    : 'invalid recent answers';
}

/** Remember one answer; past the limit the oldest one is forgotten. */
export function rememberAnswer(recent = {}, id, correct, now = Date.now()) {
  return Object.fromEntries(
    Object.entries({ ...recent, [id]: { at: now, correct } })
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, MAX_RECENT_ANSWERS),
  );
}
