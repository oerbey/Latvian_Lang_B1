/**
 * @file decl6-detective/why.js
 * Explains the forms of 6th declension nouns: which cases a wrong form stands for, and why the
 * sentence needs another one.
 */
import { t } from '../../lib/i18n.js';
import { nameCases } from '../../lib/why.js';

/** The consonant before -u may or may not soften (zivs, zivju, but zoss, zosu), so it is listed. */
const PLURAL_GENITIVES = {
  brokastis: 'brokastu',
  Cēsis: 'Cēsu',
  durvis: 'durvju',
  govs: 'govju',
  plīts: 'plīšu',
  smiltis: 'smilšu',
  zivs: 'zivju',
  zoss: 'zosu',
};

const ENDINGS = [
  ['NOM', 'SG', 's'],
  ['GEN', 'SG', 's'],
  ['DAT', 'SG', 'ij'],
  ['ACC', 'SG', 'i'],
  ['LOC', 'SG', 'ī'],
  ['NOM', 'PL', 'is'],
  ['DAT', 'PL', 'īm'],
  ['ACC', 'PL', 'is'],
  ['LOC', 'PL', 'īs'],
];

/** Every case and number that a form of the noun stands for; none when there is no such form. */
export function findCases(lemma, form) {
  const pluralOnly = lemma.endsWith('is');
  const stem = lemma.replace(/i?s$/, '');
  const uses = ENDINGS.filter(
    ([, number, ending]) => form === stem + ending && !(pluralOnly && number === 'SG'),
  ).map(([name, number]) => ({ case: name, number }));
  if (form === PLURAL_GENITIVES[lemma]) uses.push({ case: 'GEN', number: 'PL' });
  return uses;
}

export const nameTarget = (item) => nameCases([item]);

/** Why the sentence needs this case: a question it answers or the word before it. */
export function explainCase({ why }) {
  if (why === 'plural') return t('ledusIet.plural');
  if (why.startsWith('uz')) return t(`why.after.${why}`);
  if (['kas', 'ko', 'kur', 'kā'].includes(why)) return t(`why.asks.${why}`);
  const needs = why === 'pāri' ? 'dat' : 'gen';
  return t('why.after.case', { prep: why, case: t(`ledusIet.${needs}`) });
}

/** What the form is, then why another case. The number is named only when it was wrong as well. */
export function explainForm(item, form) {
  const uses = findCases(item.lemma, form);
  const chosen = uses.length
    ? t('why.formIs', { form, uses: nameCases(uses) })
    : t('why.noForm', { word: item.lemma, form });
  const isNumberRight = !uses.length || uses.some(({ number }) => number === item.number);
  const needed = isNumberRight ? '' : ` ${t('why.needed', { uses: nameTarget(item) })}`;
  return `${chosen}${needed} ${explainCase(item)}`;
}
