/**
 * home-catalogue.js — What the home page adds to each exercise in the registry.
 * Titles and links come from the registry; a unit test checks that no exercise is missing here.
 *
 * `hue` turns a shared picture, so versions of one exercise are easier to tell apart.
 */
export const CATEGORIES = {
  verbs: 'Verbs',
  prefixes: 'Prefixes',
  forms: 'Forms and endings',
  passive: 'Passive voice',
  cases: 'Cases',
  vocabulary: 'Vocabulary',
  mixed: 'All skills',
};

export const HOME_CATALOGUE = {
  'darbibas-vards': {
    category: 'verbs',
    minutes: '5–8',
    image: 'verbs',
    desc: 'Match common verbs with their meanings.',
  },
  'darbibas-vardi-v2': {
    category: 'verbs',
    minutes: '5–10',
    image: 'verbs',
    hue: 60,
    desc: 'Learn verbs step by step. Hard ones come back sooner.',
  },
  'maini-vai-mainies': {
    category: 'verbs',
    minutes: '5–8',
    image: 'reflexive',
    desc: 'Choose the reflexive or the plain verb.',
  },
  'prefixed-coming-verbs': {
    category: 'prefixes',
    minutes: '6–10',
    image: 'verbs',
    hue: 160,
    desc: 'Pienākt, nonākt, atnākt: pick the right prefix.',
  },
  'travel-tracker': {
    category: 'prefixes',
    minutes: '6–9',
    image: 'travel',
    desc: 'Choose the prefix that sends the bus to the next town.',
  },
  week1: {
    category: 'prefixes',
    minutes: '10–12',
    image: 'travel',
    hue: 160,
    desc: 'Match and build movement verbs.',
  },
  'conjugation-sprint': {
    category: 'forms',
    minutes: '6–9',
    image: 'sprint',
    desc: 'Quick questions in three tenses.',
  },
  'endings-builder': {
    category: 'forms',
    minutes: '6–10',
    image: 'endings',
    desc: 'Add the right ending to each stem.',
  },
  'form-factory': {
    category: 'forms',
    minutes: '6–9',
    image: 'passive',
    hue: 180,
    desc: 'Choose or type participles in -dams and -dama.',
  },
  'form-factory-v2': {
    category: 'forms',
    minutes: '4–6',
    image: 'passive',
    hue: 270,
    desc: 'Fill the gap with the right participle.',
  },
  'form-factory-v3': {
    category: 'forms',
    minutes: '4–6',
    image: 'passive',
    hue: 90,
    desc: 'Learn participles step by step, with review.',
  },
  'passive-lab': {
    category: 'passive',
    minutes: '7–10',
    image: 'passive',
    desc: 'Build passive sentences with tikt.',
  },
  'sentence-surgery-passive': {
    category: 'passive',
    minutes: '6–9',
    image: 'surgery',
    desc: 'Find and repair the wrong word.',
  },
  'decl6-detective': {
    category: 'cases',
    minutes: '6–10',
    image: 'room',
    desc: 'Search the rooms for 6th declension forms.',
  },
  'duty-dispatcher': {
    category: 'cases',
    minutes: '6–9',
    image: 'debitive',
    desc: 'Decide who has to do what.',
  },
  'similar-word-groups': {
    category: 'vocabulary',
    minutes: '6–9',
    image: 'verbs',
    hue: 280,
    desc: 'Tell look-alike words apart in a sentence.',
  },
  'english-latvian-arcade': {
    category: 'vocabulary',
    minutes: '4–6',
    image: 'arcade',
    desc: 'Catch the Latvian phrase before it lands.',
  },
  'character-traits': {
    category: 'vocabulary',
    minutes: '6–9',
    image: 'traits_describe',
    desc: 'Describe an optimist and a pessimist.',
  },
  'character-traits-match': {
    category: 'vocabulary',
    minutes: '5–7',
    image: 'traits_match',
    desc: 'Match character traits with their meanings.',
  },
  'character-traits-expansion': {
    category: 'vocabulary',
    minutes: '5–7',
    image: 'traits_match',
    hue: 120,
    desc: 'The same matching game with more words.',
  },
  'word-quest': {
    category: 'mixed',
    minutes: '10–20',
    desc: 'Travel through six worlds of grammar and earn XP.',
  },
};
