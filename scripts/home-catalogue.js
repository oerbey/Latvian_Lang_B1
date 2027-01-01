/**
 * home-catalogue.js — What the home page adds to each exercise in the registry.
 * Titles and links come from the registry, and texts from `home.about` in the locale files;
 * a unit test checks that no exercise is missing here.
 *
 * `hue` turns a shared picture, so versions of one exercise are easier to tell apart.
 */
export const CATEGORIES = [
  'verbs',
  'prefixes',
  'forms',
  'passive',
  'cases',
  'vocabulary',
  'speaking',
  'listening',
  'mixed',
];

/**
 * Versions of one exercise share a card. The first one gives the picture; a version's own card
 * details still serve where it stands alone, as in the recent exercises.
 */
export const FAMILIES = [
  { title: 'Darbības Vārdi', ids: ['darbibas-vards', 'darbibas-vardi-v2'] },
  { title: 'Form Factory', ids: ['form-factory', 'form-factory-v2', 'form-factory-v3'] },
  {
    title: 'Rakstura īpašības — pāri',
    ids: ['character-traits-match', 'character-traits-expansion'],
  },
];

export const HOME_CATALOGUE = {
  'darbibas-vards': {
    category: 'verbs',
    minutes: '5–8',
    image: 'verbs',
  },
  'darbibas-vardi-v2': {
    category: 'verbs',
    minutes: '5–10',
    image: 'verbs',
    hue: 60,
  },
  'maini-vai-mainies': {
    category: 'verbs',
    minutes: '5–8',
    image: 'reflexive',
  },
  'prefixed-coming-verbs': {
    category: 'prefixes',
    minutes: '6–10',
    image: 'verbs',
    hue: 160,
  },
  'travel-tracker': {
    category: 'prefixes',
    minutes: '6–9',
    image: 'travel',
  },
  week1: {
    category: 'prefixes',
    minutes: '10–12',
    image: 'travel',
    hue: 160,
  },
  'conjugation-sprint': {
    category: 'forms',
    minutes: '6–9',
    image: 'sprint',
  },
  'already-done': {
    category: 'forms',
    minutes: '4–6',
    image: 'done',
  },
  'endings-builder': {
    category: 'forms',
    minutes: '6–10',
    image: 'endings',
  },
  'form-factory': {
    category: 'forms',
    minutes: '6–9',
    image: 'passive',
    hue: 180,
  },
  'form-factory-v2': {
    category: 'forms',
    minutes: '4–6',
    image: 'passive',
    hue: 270,
  },
  'form-factory-v3': {
    category: 'forms',
    minutes: '4–6',
    image: 'passive',
    hue: 90,
  },
  'passive-lab': {
    category: 'passive',
    minutes: '7–10',
    image: 'passive',
  },
  'sentence-surgery-passive': {
    category: 'passive',
    minutes: '6–9',
    image: 'surgery',
  },
  'decl6-detective': {
    category: 'cases',
    minutes: '6–10',
    image: 'room',
  },
  'duty-dispatcher': {
    category: 'cases',
    minutes: '6–9',
    image: 'debitive',
  },
  'flash-cards': {
    category: 'vocabulary',
    minutes: '3–6',
    image: 'flashcards',
  },
  'market-day': {
    category: 'cases',
    minutes: '4–6',
    image: 'market',
  },
  'ledus-iet': {
    category: 'cases',
    minutes: '3–5',
    image: 'ice',
  },
  'phone-call': {
    category: 'speaking',
    minutes: '4–6',
    image: 'phone',
  },
  'cat-missing': {
    category: 'listening',
    minutes: '5–7',
    image: 'cat',
  },
  'similar-word-groups': {
    category: 'vocabulary',
    minutes: '6–9',
    image: 'verbs',
    hue: 280,
  },
  'english-latvian-arcade': {
    category: 'vocabulary',
    minutes: '4–6',
    image: 'arcade',
  },
  'character-traits': {
    category: 'vocabulary',
    minutes: '6–9',
    image: 'traits_describe',
  },
  'character-traits-match': {
    category: 'vocabulary',
    minutes: '5–7',
    image: 'traits_match',
  },
  'character-traits-expansion': {
    category: 'vocabulary',
    minutes: '5–7',
    image: 'traits_match',
    hue: 120,
  },
  'daily-review': {
    category: 'mixed',
    minutes: '3–5',
    image: 'review',
  },
  'word-quest': {
    category: 'mixed',
    minutes: '10–20',
  },
};
