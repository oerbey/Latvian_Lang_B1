/**
 * darbibas-vards/index.js — Match Latvian verbs with their English or Russian translations.
 * The board itself is the shared matching engine; account-progress.js saves and restores it.
 */
import { initMatchingGame, MATCHING_CONSTANTS } from '../../lib/matching-game.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { $id, mustId } from '../../lib/dom.js';
import { loadWords } from '../../lib/words-data.js';
import { createMatchingAccountProgress } from './account-progress.js';
import { getTranslationLanguage, loadLanguage } from '../../lib/i18n.js';

await loadLanguage();

const prompt = mustId('match-prompt');
const panel = createExercisePanel('dv-panel');
const progress = createMatchingAccountProgress({ beforeHide: panel.close });

const game = initMatchingGame({
  elements: {
    lvList: mustId('list-lv'),
    trList: mustId('list-tr'),
    score: mustId('score'),
    mistakes: $id('mistakes'),
    progress: $id('match-progress'),
    help: mustId('help'),
    btnNext: $id('btn-next'),
    btnNew: $id('btn-new'),
    btnSpeak: $id('btn-speak'),
    languageSelect: $id('language-select'),
    countSelect: $id('count-select'),
    modeAll: $id('mode-use-all'),
    modeLocked: $id('mode-locked-set'),
  },
  dataLoader: () => loadWords({ cache: 'force-cache' }),
  languages: [
    { id: 'en', label: 'English' },
    { id: 'ru', label: 'Русский' },
  ],
  defaultLanguage: 'en',
  pickLanguage: getTranslationLanguage,
  storageKeys: { speak: 'dv_speak' },
  autoStart: false,
  onReady: () => progress.attach(game),
  onProgress: progress.save,
  onNewBoard: () => {
    panel.close();
    prompt.focus({ preventScroll: true });
    revealInCard(prompt.parentElement);
  },
  defaultConfig: {
    mode: MATCHING_CONSTANTS.MODE_ALL,
    size: 10,
    prioritizeMistakes: false,
  },
});

window.render_game_to_text = progress.renderText;
