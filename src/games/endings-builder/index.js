/**
 * endings-builder/index.js — Verb-endings construction game.
 * ============================================================
 * Players assemble correct verb conjugation forms by typing the ending
 * for a given stem + pronoun + tense prompt. Supports a special-character
 * keypad for Latvian diacritics (ā, ē, ī, ū, č, ģ, ķ, ļ, ņ, š, ž).
 * Practice strength, the strict setting and the current prompt follow the account.
 *
 * Architecture:
 *   data.js      — Load items from JSON.
 *   rounds.js    — Build shuffled round queue from items.
 *   ui.js        — Render prompts, keypad, and feedback.
 *   handlers.js  — Process submit/skip/next actions.
 *   legacy-progress.js — Read practice saved by earlier versions.
 *   game-shell.js— Shared UI shell wrapper.
 */
import { mountGameShell } from './game-shell.js';
import { norm, equalsLoose } from './norm.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { loadItems } from './data.js';
import { endingsBuilderProgress } from '../../lib/progress/endings-builder.js';
import { rememberAnswer } from '../../lib/progress/recent-answers.js';
import { readLegacyEndingsBuilder } from './legacy-progress.js';
import { buildOptions, buildRounds } from './rounds.js';
import { insertChar, renderRound, renderExplanation, setFeedback, setupKeypad } from './ui.js';
import { createHandlers } from './handlers.js';
import { loadLanguage, t } from '../../lib/i18n.js';

const LETTERS = ['ā', 'ē', 'ī', 'ū', 'č', 'ģ', 'ķ', 'ļ', 'ņ', 'š', 'ž'];

const { endingsBuilder: strings } = await loadLanguage();

let items = [];
let root = null;
let shell = null;
let progress = endingsBuilderProgress.createDefault();
let saveSnapshot = null;
let rounds = [];
let state = null;
let handlers = null;

function showScreen(name) {
  if (!root) return;
  root.dataset.screen = name;
  root.querySelectorAll('[data-eb-screen]').forEach((screen) => {
    screen.hidden = screen.dataset.ebScreen !== name;
  });
  document.querySelector('[data-eb-quit]').hidden = name !== 'play';
}

/** Move to the question, or straight to the answer field where a keyboard is at hand. */
function focusRound(elements) {
  if (root.dataset.screen !== 'play') return;
  // On a phone this would open the on-screen keyboard over the endings.
  const types =
    shell.typing.open && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  (types ? elements.answerInput : elements.targetEl).focus({ preventScroll: true });
  revealInCard(elements.targetEl.parentElement);
}

function updateStartOverview() {
  if (!root) return;
  const scores = Object.values(progress.itemProgress).filter((value) => Number.isFinite(value));
  const practised = scores.filter((value) => value !== 0).length;
  const strong = scores.filter((value) => value >= 3).length;
  const practisedEl = root.querySelector('[data-eb-practised]');
  const strongEl = root.querySelector('[data-eb-strong]');
  const totalEl = root.querySelector('[data-eb-total]');
  if (practisedEl) practisedEl.textContent = `${practised}`;
  if (strongEl) strongEl.textContent = `${strong}`;
  if (totalEl) totalEl.textContent = `${rounds.length}`;
  const start = root.querySelector('[data-eb-start]');
  if (start) start.textContent = t(progress.checkpoint ? 'common.continue' : 'common.start');
}

function installAutomationHooks(elements) {
  window.render_game_to_text = () =>
    JSON.stringify({
      mode: root?.dataset.screen || 'loading',
      round: state?.roundNumber || 0,
      target: elements.targetEl.textContent.trim() || '',
      stem: elements.board?.querySelector('.eb-stem')?.textContent?.trim() || '',
      answer: state?.current?.ending || '',
      fullForm: state?.current?.fullForm || '',
      endings: [...(elements.pool?.querySelectorAll('.eb-ending') || [])].map((option) =>
        option.textContent.trim(),
      ),
      typedAnswer: elements.answerInput?.value || '',
      solved: Boolean(state?.solved),
      score: {
        attempts: state?.attempts || 0,
        correct: state?.correct || 0,
        streak: state?.streak || 0,
      },
      feedback: elements.feedbackEl?.textContent?.trim() || '',
    });
  window.advanceTime = () => {};
}

const mustQuery = (selector) => {
  if (!root) {
    throw new Error('Endings Builder root missing');
  }
  const el = root.querySelector(selector);
  if (!el) {
    throw new Error(`Endings Builder missing element: ${selector}`);
  }
  return el;
};

async function init() {
  showLoading(t('common.loadingExercise'));
  try {
    items = await loadItems();
    root = document.querySelector('.eb-wrapper');
    if (!root) {
      throw new Error('Endings Builder root missing');
    }

    const elements = {
      board: mustQuery('#ebBoard'),
      pool: mustQuery('#ebOptions'),
      feedbackEl: mustQuery('.eb-feedback'),
      explainEl: mustQuery('[data-eb-explain]'),
      headingEl: mustQuery('[data-eb-heading]'),
      subtitleEl: mustQuery('[data-eb-subtitle]'),
      roundEl: mustQuery('[data-eb-round]'),
      targetEl: mustQuery('[data-eb-target]'),
      wordEl: mustQuery('[data-eb-word]'),
      answerLabelEl: mustQuery('#ebAnswerLabel'),
      answerInput: mustQuery('.eb-answer'),
      keypadEl: mustQuery('.eb-keypad'),
      startButton: mustQuery('[data-eb-start]'),
    };

    elements.startButton.disabled = true;

    rounds = buildRounds(items);

    state = {
      current: null,
      solved: false,
      remembered: false,
      roundNumber: 0,
      attempts: 0,
      correct: 0,
      streak: 0,
      lastAttemptKey: null,
    };

    shell = mountGameShell({
      root,
      strings,
      onCheck: () => checkTyped(),
      onNext: () => skipOrAdvance(),
      onToggleRule: () => handlers?.toggleRule(),
      onStrictChange: (val) => setStrict(val),
    });

    handlers = createHandlers({
      state,
      elements,
      shell,
      getStrings: () => strings,
      getRounds: () => rounds,
      getProgress: () => progress.itemProgress,
      getStrict: () => progress.strict,
      onAnswer: recordAnswer,
      onRoundShown: () => {
        state.remembered = false;
        focusRound(elements);
      },
      onFeedback: () => revealInCard(elements.feedbackEl),
      buildOptions: (round) => buildOptions(round, items),
      renderRound: ({ onDrop, ...options }) =>
        renderRound({
          ...options,
          onDrop: (...args) => {
            if (canPlay()) onDrop(...args);
          },
        }),
      renderExplanation: ({ round, strings: roundStrings, explainEl, shell: roundShell }) =>
        renderExplanation({ round, strings: roundStrings, explainEl, shell: roundShell }),
      setFeedback: (tone, text) => setFeedback(elements.feedbackEl, tone, text),
      norm,
      equalsLoose,
    });

    setupKeypad({
      keypadEl: elements.keypadEl,
      letters: LETTERS,
      onInsert: (ch) => insertChar(elements.answerInput, ch),
    });
    elements.answerInput.addEventListener('input', () => {
      state.lastAttemptKey = null;
    });
    elements.answerInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      checkTyped();
    });

    installAutomationHooks(elements);
    const panel = createExercisePanel('eb-panel');
    document.querySelector('[data-eb-quit]').addEventListener('click', () => {
      updateStartOverview();
      showScreen('start');
      elements.subtitleEl.focus({ preventScroll: true });
      revealInCard(elements.subtitleEl.parentElement);
    });
    // Typing is the quick way with a real keyboard; on a phone the endings come first.
    shell.typing.open = window.matchMedia('(min-width: 768px)').matches;
    elements.startButton.addEventListener('click', () => {
      showScreen('play');
      focusRound(elements);
    });
    elements.startButton.disabled = false;
    saveSnapshot = connectExerciseProgress('endings-builder', {
      status: document.getElementById('eb-sync-status'),
      dialog: document.getElementById('eb-sync-dialog'),
      compare: document.getElementById('eb-sync-compare'),
      getScreen: () => root,
      beforeCheck: panel.close,
      restore,
      readLegacy: readLegacyEndingsBuilder,
      describeConflict: (local, cloud) =>
        t('sync.compareAnswers', { local: local.attempts ?? 0, cloud: cloud.attempts ?? 0 }),
    });
  } catch (err) {
    console.error('Failed to initialize Endings Builder', err);
    document.getElementById('eb-sync-status').hidden = true;
    const wrapper = document.querySelector('.eb-wrapper');
    if (wrapper) wrapper.hidden = false;
    const safeError = err instanceof Error ? err : new Error('Failed to load Endings Builder.');
    showFatalError(safeError);
  } finally {
    hideLoading();
  }
}

/** Block input while the account is being checked or a save conflict is open. */
function canPlay() {
  return Boolean(root) && !root.hidden && !root.inert;
}

function restore(saved) {
  progress = saved;
  const checkpoint = progress.checkpoint;
  state.attempts = checkpoint?.attempts ?? 0;
  state.correct = checkpoint?.correct ?? 0;
  state.streak = checkpoint?.streak ?? 0;
  state.roundNumber = checkpoint?.roundNumber ?? 0;
  const round = rounds.find(({ id }) => id === checkpoint?.roundId);
  if (round) handlers.showRound(round);
  else handlers.nextRound();
  shell.setScore(state);
  shell.setStrict(progress.strict);
  updateStartOverview();
  showScreen('start');
}

function save() {
  progress.checkpoint = {
    roundId: state.solved ? null : state.current.id,
    roundNumber: state.roundNumber,
    attempts: state.attempts,
    correct: state.correct,
    streak: state.streak,
  };
  saveSnapshot(progress);
}

function recordAnswer(correct) {
  progress.attempts = (progress.attempts ?? 0) + 1;
  progress.correct = (progress.correct ?? 0) + Number(correct);
  progress.lastPlayedAt = new Date().toISOString();
  // Only the first try tells the daily review whether the form was known.
  if (!state.remembered) {
    progress.recent = rememberAnswer(progress.recent, state.current.id, correct);
    state.remembered = true;
  }
  save();
}

function checkTyped() {
  if (canPlay()) handlers.checkTyped();
}

function skipOrAdvance() {
  if (!canPlay()) return;
  handlers.nextRound();
  save();
}

function setStrict(value) {
  if (!canPlay()) return;
  progress.strict = value;
  save();
  shell.setStrict(value);
}

init();
