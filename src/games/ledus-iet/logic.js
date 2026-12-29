/**
 * Ledus iet! — adjective endings, the floes to choose from and the crossing. Nothing here touches
 * the page.
 */
import { chooseItems } from '../../lib/answer-stats.js';
import { shuffle } from '../../lib/utils.js';

export const SENTENCES_PATH = 'data/ledus-iet/sentences.json';
export const JUMPS = 8;
export const FLOES = 3;
export const LIVES = 3;
/** Points for the right floe at the first, second and third try. */
export const POINTS = Object.freeze([10, 5, 0]);
export const DRY_BONUS = 20;

/** Which endings each river trains; the Daugava has half of each. */
export const RIVERS = Object.freeze({
  gauja: ['indefinite'],
  lielupe: ['definite'],
  daugava: ['indefinite', 'definite'],
});

const CASES = ['nom', 'gen', 'dat', 'acc', 'loc'];

/** Endings in the order of CASES. */
const ENDINGS = {
  indefinite: {
    m: { sg: ['', 'a', 'am', 'u', 'ā'], pl: ['i', 'u', 'iem', 'us', 'os'] },
    f: { sg: ['a', 'as', 'ai', 'u', 'ā'], pl: ['as', 'u', 'ām', 'as', 'ās'] },
  },
  definite: {
    m: { sg: ['ais', 'ā', 'ajam', 'o', 'ajā'], pl: ['ie', 'o', 'ajiem', 'os', 'ajos'] },
    f: { sg: ['ā', 'ās', 'ajai', 'o', 'ajā'], pl: ['ās', 'o', 'ajām', 'ās', 'ajās'] },
  },
};

/** @param {string} adjective its dictionary form, such as “labs” or “garš” */
export function adjectiveForm(adjective, endings, gender, number, caseName) {
  const ending = ENDINGS[endings][gender][number][CASES.indexOf(caseName)];
  return ending ? adjective.slice(0, -1) + ending : adjective;
}

export const nounForm = (noun, number, caseName) => noun[number][CASES.indexOf(caseName)];

/** The two words that agree, as they stand in the finished sentence. */
export function solve({ adjective, endings, noun, number, case: caseName }) {
  return {
    adjective: adjectiveForm(adjective, endings, noun.gender, number, caseName),
    noun: nounForm(noun, number, caseName),
  };
}

const other = (value, [first, second]) => (value === first ? second : first);

/**
 * Wrong forms that differ from the right one by a single thing: case, number, gender or the kind
 * of ending. Forms that would also make a correct sentence are left out; a sentence lists the
 * ones that only its own words allow in `avoid`.
 */
export function buildMistakes(sentence, gap) {
  const right = solve(sentence)[gap];
  const { forms, alsoRight } = (gap === 'noun' ? listNouns : listAdjectives)(sentence);
  const excluded = new Set([right, ...alsoRight, ...(sentence.avoid ?? [])]);
  return [...new Set(forms)].filter((form) => !excluded.has(form));
}

/** A place fits into nearly any sentence, so the locative is not used as a mistake. */
function listNouns({ noun, number, case: caseName }) {
  const forms = CASES.filter((name) => name !== 'loc').map((name) => nounForm(noun, number, name));
  return {
    forms: [...forms, nounForm(noun, other(number, ['sg', 'pl']), caseName)],
    alsoRight: [],
  };
}

function listAdjectives({ adjective, endings, noun, number, case: caseName }) {
  const { gender } = noun;
  const form = (...features) => adjectiveForm(adjective, ...features);
  const otherGender = other(gender, ['m', 'f']);
  const twin = form(other(endings, ['indefinite', 'definite']), gender, number, caseName);
  const forms = [
    ...CASES.map((name) => form(endings, gender, number, name)),
    form(endings, gender, other(number, ['sg', 'pl']), caseName),
    form(endings, otherGender, number, caseName),
  ];
  if (endings === 'indefinite')
    // “Jaunā aptieka” is as good as “jauna aptieka”, and “augsti” can also mean “high up”.
    return { forms, alsoRight: [twin, form('indefinite', 'm', 'pl', 'nom')] };
  return {
    // Speakers shorten “mazajā” to “mazā”, so there the indefinite ending is no clear mistake.
    forms: caseName === 'loc' ? forms : [...forms, twin],
    // “Šis vecā nams” is this old man's house, and “šis veco nams” belongs to old people.
    alsoRight: [
      form('definite', 'm', 'sg', 'gen'),
      form('definite', 'f', 'sg', 'gen'),
      form('definite', 'm', 'pl', 'gen'),
    ],
  };
}

/** Attach each sentence to its noun. */
export const joinNouns = ({ nouns, sentences }) => {
  const byId = new Map(nouns.map((noun) => [noun.id, noun]));
  return sentences.map((sentence) => ({ ...sentence, noun: byId.get(sentence.noun) }));
};

/** The jumps of one crossing. The adjective and the noun are missing equally often. */
export function buildCrossing(sentences, river, stats = {}, rng = Math.random) {
  const kinds = RIVERS[river];
  const chosen = kinds.flatMap((kind) =>
    chooseItems(
      sentences.filter(({ endings }) => endings === kind),
      stats,
      JUMPS / kinds.length,
      rng,
    ),
  );
  const gaps = shuffle(
    chosen.map((_, index) => (index % 2 ? 'noun' : 'adjective')),
    rng,
  );
  return shuffle(chosen, rng).map((sentence, index) => {
    const gap = gaps[index];
    const answer = solve(sentence)[gap];
    const wrong = shuffle(buildMistakes(sentence, gap), rng).slice(0, FLOES - 1);
    return {
      sentence,
      gap,
      answer,
      floes: shuffle([answer, ...wrong], rng),
    };
  });
}
