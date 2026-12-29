/**
 * @file character-traits-match/matching.js
 * Initialisation and wiring for the Character Traits Match game.
 *
 * Loads personality-word data, renders optimist/pessimist group
 * progress, and bootstraps the shared matching-game engine
 * with game-specific DOM selectors and callbacks.
 */

import { initMatchingGame, MATCHING_CONSTANTS } from '../../lib/matching-game.js';
import { loadPersonalityWords } from '../../lib/personality-data.js';
import { $id, mustId } from '../../lib/dom.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';

function renderGroupProgress(container, items) {
  if (!container) return;
  const counts = items.reduce(
    (acc, item) => {
      acc[item.group] = (acc[item.group] || 0) + 1;
      return acc;
    },
    { optimists: 0, pesimists: 0, neutral: 0 },
  );
  container.textContent = `Optimisti: ${counts.optimists || 0} • Pesimisti: ${
    counts.pesimists || 0
  } • Neitrāli: ${counts.neutral || 0}`;
}

function renderSummary(elements, { items, score }) {
  const attempts = score.right + score.wrong;
  const accuracy = attempts ? Math.round((score.right / attempts) * 100) : 0;

  elements.summaryAccuracy.textContent = `${accuracy}%`;
  elements.summaryScore.textContent = `${score.right}/${items.length}`;
  elements.summaryMistakes.textContent = String(score.wrong);
  elements.summaryMessage.textContent =
    accuracy >= 90
      ? 'Lieliski! Tu ātri atpazini šī komplekta rakstura īpašības.'
      : 'Labs darbs. Atkārto komplektu vēlreiz, lai nostiprinātu pārus.';

  elements.review.replaceChildren();
  items.forEach((item) => {
    const row = document.createElement('li');
    const pair = document.createElement('span');
    pair.textContent = `${item.lv} — ${item.en}`;
    const group = document.createElement('span');
    group.className = 'ex-label';
    group.textContent = item.group === 'pesimists' ? 'Pesimisti' : 'Optimisti';
    row.append(pair, group);
    elements.review.appendChild(row);
  });
}

/** Each page passes its own `account` ({ gameId, adapter, readLegacy }), so progress stays apart. */
export function initTraitsMatching({ defaultMode = MATCHING_CONSTANTS.MODE_ALL, account } = {}) {
  // The standard page has a start screen and a summary; the extended one opens on its board.
  const hasScreens = Boolean($id('traits-start'));
  const elements = {
    lvList: mustId('list-lv'),
    trList: mustId('list-tr'),
    score: mustId('score'),
    mistakes: $id('mistakes'),
    progress: $id('match-progress'),
    btnNew: $id('btn-new'),
    btnNext: $id('btn-next'),
    btnSpeak: $id('btn-speak'),
    help: mustId('help'),
    languageSelect: $id('language-select'),
    countSelect: $id('count-select'),
    modeAll: $id('mode-use-all'),
    modeLocked: $id('mode-locked-set'),
    lockedControls: $id('locked-controls'),
    lockedSizeSelect: $id('locked-set-size'),
    lockedCustomInput: $id('locked-set-custom'),
    btnNewMix: $id('btn-new-mix'),
    btnResetLocked: $id('btn-reset-locked'),
    prioritizeSwitch: $id('prioritize-mistakes'),
    lockedIndicator: $id('locked-indicator'),
    lockedProgress: $id('locked-progress'),
    lockedFeedback: $id('locked-feedback'),
    groupProgress: $id('group-progress'),
    start: $id('traits-start'),
    quit: $id('traits-quit'),
    replay: $id('traits-replay'),
    home: $id('traits-home'),
    wordCount: $id('traits-word-count'),
    summaryMessage: $id('traits-summary-message'),
    summaryAccuracy: $id('traits-summary-accuracy'),
    summaryScore: $id('traits-summary-score'),
    summaryMistakes: $id('traits-summary-mistakes'),
    review: $id('traits-review'),
  };

  const panel = createExercisePanel('traits-panel');
  let game = null;
  let save = null;

  /** @param {'start' | 'play' | 'summary'} name */
  function showScreen(name, { focus = true } = {}) {
    if (!hasScreens) return;
    document.querySelectorAll('[data-screen]').forEach((node) => {
      const screen = /** @type {HTMLElement} */ (node);
      screen.hidden = screen.dataset.screen !== name;
    });
    // These two act on the round, so the panel offers them only while one is on screen.
    elements.quit.hidden = name !== 'play';
    elements.btnNew.hidden = name !== 'play';
    if (focus) showTitle();
  }

  function showTitle() {
    const title = Array.from(document.querySelectorAll('.ex-prompt')).find(
      (node) => !node.closest('[hidden]'),
    );
    if (!title) return;
    /** @type {HTMLElement} */ (title).focus({ preventScroll: true });
    revealInCard(title.parentElement);
  }

  function unfinishedBoard() {
    const board = game?.snapshot().currentBoard;
    return board && board.matchedIds.length < board.itemIds.length ? board : null;
  }

  function showStartScreen(options) {
    if (elements.start) {
      const board = unfinishedBoard();
      elements.start.textContent =
        board && (board.matchedIds.length || board.wrong) ? 'Turpināt treniņu' : 'Sākt treniņu';
    }
    showScreen('start', options);
  }

  function dealRound() {
    game?.start();
    save?.(game.snapshot());
  }

  function restore(saved) {
    game.restoreProgress(account.adapter.normalize(saved, { itemIds: game.itemIds() }));
    renderGroupProgress(elements.groupProgress, game.currentItems());
    showStartScreen({ focus: false });
  }

  function revealWithoutAccount() {
    mustId('traits-sync-status').hidden = true;
    mustId('traits-screen').hidden = false;
  }

  if (hasScreens) {
    elements.start.addEventListener('click', () => {
      // The dealt board is saved, so Start continues it rather than replacing it.
      if (!unfinishedBoard()) dealRound();
      showScreen('play');
    });
    elements.replay.addEventListener('click', () => {
      dealRound();
      showScreen('play');
    });
    elements.home.addEventListener('click', () => showStartScreen());
    elements.quit.addEventListener('click', () => {
      panel.close();
      showStartScreen();
    });
  }

  game = initMatchingGame({
    elements,
    dataLoader: async () => {
      try {
        return { items: await loadPersonalityWords() };
      } catch (error) {
        revealWithoutAccount();
        throw error;
      }
    },
    languages: [{ id: 'en', label: 'Angļu' }],
    defaultLanguage: 'en',
    onProgress: (data) => save?.(data),
    defaultConfig: {
      mode: defaultMode,
      size: 10,
      prioritizeMistakes: false,
    },
    minCustomSize: 5,
    // Restoring the saved progress deals the first board.
    autoStart: false,
    onReady: ({ itemCount }) => {
      if (elements.wordCount) elements.wordCount.textContent = String(itemCount);
      if (elements.start) elements.start.disabled = false;
      save = connectExerciseProgress(account.gameId, {
        status: mustId('traits-sync-status'),
        dialog: mustId('traits-sync-dialog'),
        compare: mustId('traits-sync-compare'),
        getScreen: () => mustId('traits-screen'),
        beforeCheck: panel.close,
        restore,
        readLegacy: account.readLegacy,
        describeConflict: (local, cloud) =>
          `Šajā pārlūkā ${account.adapter.summarize(local).attempts} atbildes · ` +
          `Mākonī ${account.adapter.summarize(cloud).attempts} atbildes`,
      });
    },
    onRoundComplete: (payload) => {
      if (!hasScreens) return;
      renderSummary(elements, payload);
      showScreen('summary');
    },
    onNewBoard: () => {
      panel.close();
      showTitle();
    },
    onRoundRendered: (items) => renderGroupProgress(elements.groupProgress, items),
  });
}
