/** Progress capabilities describe the target contract; `cloud` marks a connected exercise. */
const standardMetrics = ['attempts', 'correct', 'accuracy', 'lastPlayedAt'];

function exercise(id, title, href, resume, metrics, tracking = 'planned') {
  return Object.freeze({
    id,
    title,
    href,
    tracking,
    resume,
    metrics: Object.freeze([...standardMetrics, ...metrics]),
  });
}

export const EXERCISES = Object.freeze([
  exercise(
    'darbibas-vards',
    'Darbības Vārdi',
    'darbibas-vards.html',
    'board',
    ['wordsPractised', 'coverage'],
    'cloud',
  ),
  exercise(
    'darbibas-vardi-v2',
    'Darbības Vārdi V2',
    'darbibas-vardi-v2.html',
    'checkpoint',
    ['mastery', 'xp', 'bestStreak'],
    'cloud',
  ),
  exercise(
    'prefixed-coming-verbs',
    'Nākt ar priedēkļiem',
    'prefixed-coming-verbs.html',
    'checkpoint',
    ['completion'],
    'cloud',
  ),
  exercise('flash-cards', 'Vārdu kartītes', 'flash-cards.html', 'checkpoint', ['mastery'], 'cloud'),
  exercise(
    'similar-word-groups',
    'Līdzīgo formu treniņš',
    'similar-word-groups.html',
    'checkpoint',
    ['completion'],
    'cloud',
  ),
  exercise(
    'conjugation-sprint',
    'Conjugation Sprint',
    'conjugation-sprint.html',
    'round',
    ['bestScore', 'bestStreak'],
    'cloud',
  ),
  exercise(
    'endings-builder',
    'Endings Builder',
    'endings-builder.html',
    'checkpoint',
    ['wordsPractised'],
    'cloud',
  ),
  exercise(
    'form-factory',
    'Form Factory',
    'form-factory.html',
    'checkpoint',
    ['bestScore', 'bestStreak'],
    'cloud',
  ),
  exercise(
    'form-factory-v2',
    'Form Factory v2',
    'form-factory-v2.html',
    'round',
    ['bestScore', 'bestStreak'],
    'cloud',
  ),
  exercise(
    'form-factory-v3',
    'Form Factory v3',
    'form-factory-v3.html',
    'checkpoint',
    ['mastery', 'xp', 'bestStreak'],
    'cloud',
  ),
  exercise(
    'passive-lab',
    'Passive Voice Builder',
    'passive-lab.html',
    'checkpoint',
    ['xp'],
    'cloud',
  ),
  exercise(
    'sentence-surgery-passive',
    'Sentence Surgery — Ciešamā kārta',
    'sentence-surgery-passive.html',
    'checkpoint',
    ['completion'],
    'cloud',
  ),
  exercise(
    'decl6-detective',
    'Kas ir manā mājā?',
    'decl6-detective.html',
    'round',
    ['xp', 'bestScore'],
    'cloud',
  ),
  exercise(
    'market-day',
    'Tirgus diena',
    'market-day.html',
    'round',
    ['bestScore', 'wordsPractised'],
    'cloud',
  ),
  exercise('ledus-iet', 'Ledus iet!', 'ledus-iet.html', 'round', ['bestScore'], 'cloud'),
  exercise(
    'travel-tracker',
    'Travel Tracker',
    'travel-tracker.html',
    'checkpoint',
    ['bestScore'],
    'cloud',
  ),
  exercise(
    'maini-vai-mainies',
    'Maini vai mainies?',
    'maini-vai-mainies.html',
    'checkpoint',
    ['xp'],
    'cloud',
  ),
  exercise(
    'duty-dispatcher',
    'Kas jādara kam?',
    'duty-dispatcher.html',
    'checkpoint',
    ['xp'],
    'cloud',
  ),
  exercise(
    'character-traits-match',
    'Rakstura īpašības — pāri',
    'rakstura-ipasibas-match.html',
    'board',
    ['wordsPractised', 'coverage'],
    'cloud',
  ),
  exercise(
    'character-traits-expansion',
    'Rakstura īpašības — pāri (paplašināta)',
    'rakstura-ipasibas-expansion.html',
    'board',
    ['wordsPractised', 'coverage'],
    'cloud',
  ),
  exercise(
    'character-traits',
    'Rakstura īpašības',
    'character-traits.html',
    'checkpoint',
    ['completion'],
    'cloud',
  ),
  exercise(
    'english-latvian-arcade',
    'English → Latvian Word Catcher',
    'english-latvian-arcade.html',
    'round',
    ['bestScore', 'bestStreak'],
    'cloud',
  ),
  exercise(
    'word-quest',
    'Word Quest',
    'word-quest.html',
    'checkpoint',
    ['completion', 'xp', 'bestStreak'],
    'cloud',
  ),
  exercise('week1', 'Pārvietošanās ar priedēkļiem', 'week1.html', 'round', ['bestScore'], 'cloud'),
]);

const byId = new Map(EXERCISES.map((entry) => [entry.id, entry]));

/** Returns null for unknown IDs; a catalogue entry alone never enables API access. */
export function getExercise(id) {
  return byId.get(id) || null;
}
