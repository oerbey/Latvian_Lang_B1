/**
 * verb-forms.js — Verb forms that Latvian builds without exceptions.
 * ==================================================================
 * Exports:
 *   toConditional(infinitive) — runāt → runātu, mācīties → mācītos; null for anything else.
 */

/**
 * The conditional adds -u to the infinitive, and a reflexive verb turns -ties into -tos. The
 * irregular verbs būt, iet and dot follow the rule too. Every person has the same form.
 * @param {string} infinitive
 * @returns {string | null}
 */
export function toConditional(infinitive) {
  if (/.ties$/u.test(infinitive)) return infinitive.replace(/ties$/u, 'tos');
  return /.t$/u.test(infinitive) ? `${infinitive}u` : null;
}
