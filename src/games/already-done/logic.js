/**
 * Jau izdarīts! — which sentences to practise, the answers to choose from and the auxiliary verb.
 * Nothing here touches the page.
 */
import { chooseItems } from '../../lib/answer-stats.js';
import { shuffle } from '../../lib/utils.js';

export const SENTENCES_PATH = 'data/already-done/sentences.json';
/** How many sentences of each topic a round has. */
export const ROUNDS = Object.freeze({
  mixed: { tenses: 6, commands: 4 },
  tenses: { tenses: 10 },
  commands: { commands: 10 },
});
/** For the first and the second try. After that the answer is shown. */
export const POINTS = Object.freeze([10, 5]);

export const TENSES = Object.freeze(['present', 'past', 'future', 'conditional']);
/** Gender and number: masculine or feminine, singular or plural. */
export const AGREEMENTS = Object.freeze(['ms', 'fs', 'mp', 'fp']);

const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'];
const AUXILIARY = {
  present: ['esmu', 'esi', 'ir', 'esam', 'esat', 'ir'],
  past: ['biju', 'biji', 'bija', 'bijām', 'bijāt', 'bija'],
  future: ['būšu', 'būsi', 'būs', 'būsim', 'būsiet', 'būs'],
  conditional: ['būtu', 'būtu', 'būtu', 'būtu', 'būtu', 'būtu'],
};

/** The form of “būt” that a compound tense needs. Only “ir” has an irregular negative. */
export function auxiliary(tense, person, negative = false) {
  const form = AUXILIARY[tense][PERSONS.indexOf(person)];
  if (!negative) return form;
  return form === 'ir' ? 'nav' : `ne${form}`;
}

/**
 * The choices of a sentence, one group for each gap. `kind` says which rule an option follows, and
 * the group's `answer` is the kind that fits.
 * @returns {Array<{ name: string, answer: string, options: Array<{ kind: string, form: string }> }>}
 */
export function buildGroups(item, rng = Math.random) {
  if (item.topic === 'commands')
    return [{ name: 'command', answer: item.to, options: shuffle(commandOptions(item), rng) }];
  const { tense, person, negative, agree, participles } = item;
  // The order never changes, so the eight forms are quick to find and the place gives nothing away.
  return [
    {
      name: 'auxiliary',
      answer: tense,
      options: TENSES.map((kind) => ({ kind, form: auxiliary(kind, person, negative) })),
    },
    {
      name: 'participle',
      answer: agree,
      options: AGREEMENTS.map((kind) => ({ kind, form: participles[kind] })),
    },
  ];
}

/** The right form and three others of the verb. Equal forms, such as “tu paņem” and “viņš paņem”, count once. */
function commandOptions({ to, verb, forms, negative }) {
  const all = { ...forms, infinitive: verb };
  const options = [];
  for (const kind of [to, 'tu', 'jus', 'infinitive', 'now']) {
    if (options.length < 4 && !options.some(({ form }) => form === all[kind]))
      options.push({ kind, form: all[kind] });
  }
  return negative ? options.map(({ kind, form }) => ({ kind, form: `ne${form}` })) : options;
}

/** “Anna jau [bija] [aizgājusi].” as texts and gaps; a gap keeps the word as the sentence has it. */
export function splitSentence(sentence) {
  return sentence
    .split(/(\[[^\]]+\])/u)
    .filter(Boolean)
    .map((part) => (part.startsWith('[') ? { gap: part.slice(1, -1) } : { text: part }));
}

/** The sentence with its answers and no brackets. */
export const toPlain = (sentence) => sentence.replace(/[[\]]/gu, '');

/** A form as it stands in this gap: with a capital letter where the sentence starts there. */
export function fitCase(form, gap) {
  const isCapital = gap[0] !== gap[0].toLocaleLowerCase('lv');
  return isCapital ? form[0].toLocaleUpperCase('lv') + form.slice(1) : form;
}

/** What a participle ends in, as named in the explanation: “-usi” of “aizgājusi”. */
export const endingOf = (participle) => `-${/(?:ies|is|u[sš][^ ]*)$/u.exec(participle)[0]}`;

/** Sentences that went wrong come first, then new ones, then those not seen for longest. */
export function pickRound(sentences, stats, topic, rng = Math.random) {
  const chosen = Object.entries(ROUNDS[topic]).flatMap(([name, count]) =>
    chooseItems(
      sentences.filter((sentence) => sentence.topic === name),
      stats,
      count,
      rng,
    ),
  );
  return shuffle(chosen, rng);
}
