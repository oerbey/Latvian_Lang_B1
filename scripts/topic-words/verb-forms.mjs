/**
 * @file scripts/topic-words/verb-forms.mjs
 * Builds the present, past and future of a verb from its Tēzaurs conjugation.
 */
const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'];
const PAST = ['u', 'i', 'a', 'ām', 'āt', 'a'];
const FUTURE = ['šu', 'si', 's', 'sim', 'siet', 's'];
const REFLEXIVE_FUTURE = ['šos', 'sies', 'sies', 'simies', 'sieties', 'sies'];

const join = (stem, endings) =>
  Object.fromEntries(PERSONS.map((person, i) => [person, stem + endings[i]]));

/**
 * @param {string} lv
 * @param {{ paradigm: string, stems: string[] }} lemma stems of infinitive, present and past,
 *   which Tēzaurs gives for the 1st conjugation
 * @param {string} [second] “tu” in the present, which the stems of the 1st conjugation do not show
 * @returns {{ present: object, past: object, future: object } | null}
 */
export function buildVerbForms(lv, { paradigm, stems }, second) {
  const base = lv.slice(0, -1);
  if (paradigm === '15' && second) {
    const [infinitive, present, past] = stems;
    // “saprast” keeps the consonant of its past stem: “sapratīšu”.
    const future = infinitive.endsWith('s') ? `${past}ī` : infinitive;
    return {
      present: { ...join(present, ['u', '', '', 'am', 'at', '']), '2s': second },
      past: join(past, PAST),
      future: join(future, FUTURE),
    };
  }
  if (paradigm === '16') {
    return {
      present: join(base, ['ju', '', '', 'jam', 'jat', '']),
      past: join(`${base}j`, PAST),
      future: join(base, FUTURE),
    };
  }
  if (paradigm === '17') {
    const endings = /(īt|ināt)$/.test(lv)
      ? ['u', 'i', 'a', 'ām', 'āt', 'a']
      : ['u', 'i', '', 'am', 'at', ''];
    return {
      present: join(lv.slice(0, -2), endings),
      past: join(`${base}j`, PAST),
      future: join(base, FUTURE),
    };
  }
  if (paradigm === '20' && lv.endsWith('īties')) {
    const long = lv.slice(0, -4);
    return {
      present: join(lv.slice(0, -5), ['os', 'ies', 'ās', 'āmies', 'āties', 'ās']),
      past: join(`${long}j`, ['os', 'ies', 'ās', 'āmies', 'āties', 'ās']),
      future: join(long, REFLEXIVE_FUTURE),
    };
  }
  return null;
}
