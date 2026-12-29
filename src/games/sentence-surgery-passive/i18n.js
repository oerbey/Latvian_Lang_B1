/**
 * Texts of the Sentence Surgery repair game. Its keys live under `sentenceSurgery` in the locale
 * files; the names of topics and grammar points come from the dataset, so a new one may have none.
 */
import { hasText, t as translate } from '../../lib/i18n.js';

/** Text of this exercise. A missing key gives the fallback, or shows itself. */
export function t(key, replacements = {}, fallback = key) {
  const fullKey = `sentenceSurgery.${key}`;
  return hasText(fullKey) ? translate(fullKey, replacements) : fallback;
}

function readableIdentifier(value) {
  return value.replace(/[_-]+/gu, ' ').replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase());
}

/** Name of a dataset topic; a topic without a translation stays readable. */
export function getTopicLabel(topic = 'all') {
  return t(`topics.${topic}`, {}, readableIdentifier(topic));
}

/** Name of a grammar point; an unknown one is called another grammar form. */
export function getFocusLabel(type = 'other') {
  return t(`focus.${type}`, {}, t('focus.other'));
}
