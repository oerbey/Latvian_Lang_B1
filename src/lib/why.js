/**
 * why.js — Say why a wrong answer is wrong.
 *
 * Exercises keep facts in their data (case, tense, the words that decide the form) and these
 * helpers turn them into a sentence in the language of the site. The texts are under `why` in the
 * locale files, so nothing here or in the data has to be translated for each item.
 */
import { t } from './i18n.js';

const PRONOUNS = {
  '1s': 'es',
  '2s': 'tu',
  '3s': 'viņš/viņa',
  '1p': 'mēs',
  '2p': 'jūs',
  '3p': 'viņi/viņas',
};

/**
 * Endings that every verb shares, as [plain, reflexive]. Present “tu” and the third person differ
 * from verb to verb, so they have no rule. A row without persons holds for all of them. A further
 * tense needs a row here and `grammar.<tense>` in the locale files; without a row its mistakes are
 * still explained, only without this rule.
 */
const VERB_ENDINGS = {
  present: { '1s': ['-u', '-os'], '1p': ['-m', '-mies'], '2p': ['-t', '-ties'] },
  past: {
    '1s': ['-u', '-os'],
    '2s': ['-i', '-ies'],
    '3s': ['-a', '-ās'],
    '1p': ['-ām', '-āmies'],
    '2p': ['-āt', '-āties'],
    '3p': ['-a', '-ās'],
  },
  future: {
    '1s': ['-šu', '-šos'],
    '2s': ['-si', '-sies'],
    '3s': ['-s', '-sies'],
    '1p': ['-sim', '-simies'],
    '2p': ['-siet', '-sieties'],
    '3p': ['-s', '-sies'],
  },
  conditional: ['-tu', '-tos'],
};

const PASSIVE_AUXILIARIES = { present: 'tiek', past: 'tika', future: 'tiks' };

const PARTICIPLE_ENDINGS = {
  '-dams': ['masculine', 'singular', 'plainVerb'],
  '-dama': ['feminine', 'singular', 'plainVerb'],
  '-dami': ['masculine', 'plural', 'plainVerb'],
  '-damas': ['feminine', 'plural', 'plainVerb'],
  '-damies': ['masculine', 'reflexiveVerb'],
  '-damās': ['feminine', 'reflexiveVerb'],
};

const CASE_TEXTS = { NOM: 'nom', GEN: 'gen', DAT: 'dat', ACC: 'acc', LOC: 'loc' };

const sentences = (...parts) => parts.filter(Boolean).join(' ');

/** @typedef {{ verb: string, tense: string, slot: string, form: string }} VerbForm */

const isSameForEveryPerson = (tense) => Array.isArray(VERB_ENDINGS[tense]);

/** The ending a person takes in a tense, when it is the same for every verb. */
export function explainVerbEnding({ verb, tense, slot, form }) {
  const isShared = isSameForEveryPerson(tense);
  const endings = isShared ? VERB_ENDINGS[tense] : VERB_ENDINGS[tense]?.[slot];
  const ending = endings?.[Number(verb.endsWith('ties'))];
  if (!ending || !form.endsWith(ending.slice(1))) return '';
  if (isShared) return t('why.verbRuleAll', { tense: t(`grammar.${tense}`), ending });
  return t('why.verbRule', { pronoun: PRONOUNS[slot], tense: t(`grammar.${tense}`), ending });
}

/**
 * Say which person, tense or verb the chosen form belongs to, then the ending that was needed. One
 * form can be two things at once: “abonēju” is the present and the past, and “zināt” is the
 * infinitive and the present with “jūs”.
 * @param {string} chosen
 * @param {VerbForm} target The form that was asked for.
 * @param {VerbForm[]} forms Every form of every verb and tense, also of tenses that are not asked.
 */
export function explainVerbForm(chosen, target, forms) {
  const rule = explainVerbEnding(target);
  const uses = forms.filter(({ form }) => form === chosen);
  const ofVerb = uses.filter(({ verb }) => verb === target.verb);
  const isInfinitive = chosen === target.verb;
  if (!ofVerb.length && !isInfinitive) {
    return uses.length
      ? sentences(t('why.verbOther', { chosen, verb: uses[0].verb }), rule)
      : sentences(t('why.verbNoForm', { chosen }), rule);
  }
  const inTense = ofVerb.filter(({ tense }) => tense === target.tense);
  const used = inTense.length ? inTense : ofVerb;
  const tenses = [...new Set(used.map(({ tense }) => tense))];
  const pronouns = [...new Set(used.map(({ slot }) => PRONOUNS[slot]))];
  const isPersonWrong =
    pronouns.length > 0 &&
    !pronouns.includes(PRONOUNS[target.slot]) &&
    ![target.tense, ...tenses].some(isSameForEveryPerson);
  return sentences(
    !inTense.length &&
      t('why.verbTense', {
        chosen,
        tense: [...(isInfinitive ? ['infinitive'] : []), ...tenses]
          .map((name) => t(`grammar.${name}`))
          .join(' / '),
        wanted: t(`grammar.${target.tense}`),
      }),
    isPersonWrong && t('why.verbPerson', { chosen, pronouns: pronouns.join(', ') }),
    rule,
  );
}

/** Why a sentence takes the reflexive or the plain verb. `cue` holds the words that decide it. */
export function explainReflexive({ why }) {
  return t(`why.reflexive.${why.rule}`, { cue: why.cue });
}

export function passiveEnding({ gender, number }) {
  if (number === 'pl') return gender === 'f' ? '-tas' : '-ti';
  return gender === 'f' ? '-ta' : '-ts';
}

/**
 * Why a passive sentence has its participle and its form of “tikt”.
 * @param {{ patient: { form: string, gender: string, number: string } }} item
 * @param {string} tense
 * @param {{ ending?: boolean, tense?: boolean, patient?: boolean }} [parts] What to explain.
 */
export function explainPassive({ patient }, tense, parts = { ending: true, tense: true }) {
  return sentences(
    parts.patient && t('why.passive.patient', { patient: patient.form }),
    parts.ending &&
      t('why.passive.ending', {
        patient: patient.form,
        gender: t(`ledusIet.${patient.gender}`),
        number: t(`ledusIet.${patient.number}`),
        ending: passiveEnding(patient),
      }),
    parts.tense &&
      t('why.passive.tense', { tense: t(`grammar.${tense}`), aux: PASSIVE_AUXILIARIES[tense] }),
  );
}

/** What the ending of a wrong participle in -dams stands for; `required` is the right ending. */
export function explainParticiple(chosen, required) {
  const word = chosen.trim().toLocaleLowerCase('lv-LV');
  const ending = Object.keys(PARTICIPLE_ENDINGS).find((key) => word.endsWith(key.slice(1)));
  if (!ending) return '';
  if (ending === required) return t('why.participle.stem');
  const uses = PARTICIPLE_ENDINGS[ending].map((key) => t(`grammar.${key}`)).join(', ');
  return t('why.participle.ending', { ending, uses });
}

/** Name cases and numbers, such as “nominative / accusative, plural”. */
export function nameCases(uses) {
  const byNumber = new Map();
  uses.forEach((use) => {
    const number = use.number.toLowerCase();
    byNumber.set(number, [...(byNumber.get(number) ?? []), t(`ledusIet.${CASE_TEXTS[use.case]}`)]);
  });
  return [...byNumber]
    .map(([number, cases]) => `${cases.join(' / ')}, ${t(`ledusIet.${number}`)}`)
    .join('; ');
}
