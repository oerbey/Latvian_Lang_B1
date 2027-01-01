/**
 * @file travel-tracker/why.js
 * Explains a route by the prefixes of its verbs and by the words in its sentence that decide them.
 *
 * A route names those words in `cue`; the prefixes come from its accepted answers.
 */
import { t } from '../../lib/i18n.js';

const MOVING_VERB = /^(iz|ie|at|aiz|pie|pār|ap|uz|no)?(brau|gāj|nāc|nāk|staig|virz)/;

/** The prefix of a form, '' without one, or null when it is not one of the verbs of movement. */
export function getPrefix(form) {
  const match = form.trim().toLocaleLowerCase('lv-LV').match(MOVING_VERB);
  return match ? (match[1] ?? '') : null;
}

const meaningOf = (prefix) => t(`why.prefix.meanings.${prefix}`);

/** Which prefix the words of the sentence ask for, and what it means. */
export function explainPrefix({ cue, answers }) {
  const prefixes = [...new Set(answers.map(getPrefix))];
  // The first answer is the plainest one, and a prefixed answer beside it is only possible.
  if (!prefixes[0]) return t('why.prefix.plain', { cue });
  return t('why.prefix.needed', {
    cue,
    prefixes: prefixes
      .filter(Boolean)
      .map((prefix) => `${prefix}- (${meaningOf(prefix)})`)
      .join(` ${t('why.prefix.or')} `),
  });
}

/** What the prefix of the wrong form means, then the one that was needed. */
export function explainPrefixMistake(route, form) {
  const prefix = getPrefix(form);
  if (prefix === null) return explainPrefix(route);
  if (route.answers.map(getPrefix).includes(prefix)) return t('why.prefix.right');
  const chosen = prefix
    ? t('why.prefix.has', { form, prefix, meaning: meaningOf(prefix) })
    : t('why.prefix.none', { form });
  return `${chosen} ${explainPrefix(route)}`;
}
