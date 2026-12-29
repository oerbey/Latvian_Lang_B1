/**
 * Words of the shared lists that a flash card must not teach. The other exercises still use them,
 * so the lists themselves are unchanged; take a word out of here once its source is corrected.
 */

/** Verbs of data/words.json that a Latvian spelling dictionary (hunspell lv_LV) does not know. */
const UNKNOWN_VERBS = [
  'apjiet',
  'flizēt',
  'maizēt',
  'maizīties',
  'majināt',
  'majināties',
  'majot',
  'majoties',
  'makšķerniekot',
  'maldināties',
  'malēt',
  'malēties',
  'malināt',
  'malināties',
  'maloties',
  'manākt',
  'manākties',
  'mandarēt',
  'mandarīties',
  'mašīnēt',
  'mācēties',
  'mācītiesies',
  'mātēt',
  'meklētiesies',
  'melties',
  'mestīt',
  'mestīties',
  'mēģinātīt',
  'mētātīt',
  'miglēt',
  'mikēt',
  'mikstināt',
  'pietiet',
  'tuvooties',
];

/**
 * Verbs with wrong forms or a wrong translation in data/words.json, such as “lūztu” for “lūstu”.
 * Checked on tezaurs.lv: lūzt, malot, maut, mājot, māt and veltīt.
 */
const WRONG_VERBS = [
  'lūzt',
  'maizīt',
  'malot',
  'maut',
  'mājot',
  'māt',
  'mērot',
  'mētāt',
  'minēt',
  'piesacīties',
  'veltīt',
];

/** Rare or invented reflexive verbs with word-for-word translations, not worth a B-level card. */
const DOUBTFUL_VERBS = [
  'maksāties',
  'malstīt',
  'malstīties',
  'malties',
  'manīties',
  'marinēties',
  'meklēties',
  'meloties',
  'mēģināties',
  'mētāties',
  'miegot',
  'miegoties',
  'mirdzēties',
  'mirgoties',
];

export const SKIPPED_VERBS = new Set([...UNKNOWN_VERBS, ...WRONG_VERBS, ...DOUBTFUL_VERBS]);

/** `atlidot` is to arrive by air, not to fly back; `aiznākt` is not in the spelling dictionary. */
export const SKIPPED_PREFIX_VERBS = new Set(['aiznākt', 'atlidot']);
