/**
 * Darbības Vārdi V2 — screen flow, input handling, and persistence.
 *
 * Start -> play -> summary. Mastery records decide which ladder stage each verb
 * gets, and every answer is written back to storage so progress survives reloads.
 */
import { announceLive } from '../../lib/aria.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { showReward } from '../../lib/reward.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { darbibasVardiV2Progress } from '../../lib/progress/darbibas-vardi-v2.js';
import { loadWords } from '../../lib/words-data.js';
import { readLegacyV2Progress } from './legacy-progress.js';
import {
  MAX_BOX,
  ROUND_SIZE,
  STAGES,
  STAGE_LABELS,
  applyResult,
  buildExplanation,
  buildRound,
  buildTask,
  calculateAccuracy,
  computeDailyStreak,
  describeDeck,
  isCorrectAssembly,
  isCorrectChoice,
  normalizeVerbs,
  stageForVerb,
  xpForAnswer,
} from './logic.js';
import { getTranslationLanguage, loadLanguage, t } from '../../lib/i18n.js';
import { canSay, loadVoice, say, stopVoice } from '../../lib/voice.js';

const GAME_ID = 'darbibas-vardi-v2';
const SWIPE_THRESHOLD = 60;
const OPTION_KEYS = ['1', '2', '3', '4'];

function getElements(root) {
  // The settings panel is outside the root, so look in the whole page.
  const q = (selector) => document.querySelector(selector);
  return {
    root,
    screens: {
      start: q('[data-screen="start"]'),
      play: q('[data-screen="play"]'),
      summary: q('[data-screen="summary"]'),
    },
    error: q('#dv2-error'),
    live: q('#dv2-live'),
    xp: q('#dv2-xp'),
    dailyStreak: q('#dv2-daily-streak'),
    bestStreak: q('#dv2-best-streak'),
    dueCount: q('#dv2-due-count'),
    learningCount: q('#dv2-learning-count'),
    masteredCount: q('#dv2-mastered-count'),
    freshCount: q('#dv2-fresh-count'),
    masteryBar: q('#dv2-mastery-bar'),
    deckNote: q('#dv2-deck-note'),
    languageButtons: Array.from(document.querySelectorAll('#dv2-panel [data-language]')),
    speechToggle: q('#dv2-speech-toggle'),
    hapticsToggle: q('#dv2-haptics-toggle'),
    start: q('#dv2-start'),
    reset: q('#dv2-reset'),
    quit: q('#dv2-quit'),
    stageLabel: q('#dv2-stage-label'),
    progressText: q('#dv2-progress-text'),
    progress: q('#dv2-progress'),
    roundXp: q('#dv2-round-xp'),
    streak: q('#dv2-streak'),
    card: q('#dv2-card'),
    promptLabel: q('#dv2-prompt-label'),
    prompt: q('#dv2-prompt'),
    speak: q('#dv2-speak'),
    context: q('#dv2-context'),
    pronoun: q('#dv2-pronoun'),
    tense: q('#dv2-tense'),
    options: q('#dv2-options'),
    builder: q('#dv2-builder'),
    buildStem: q('#dv2-build-stem'),
    buildEnding: q('#dv2-build-ending'),
    stemOptions: q('#dv2-stem-options'),
    endingOptions: q('#dv2-ending-options'),
    check: q('#dv2-check'),
    feedback: q('#dv2-feedback'),
    feedbackTitle: q('#dv2-feedback-title'),
    feedbackText: q('#dv2-feedback-text'),
    next: q('#dv2-next'),
    summaryMessage: q('#dv2-summary-message'),
    summaryAccuracy: q('#dv2-summary-accuracy'),
    summaryScore: q('#dv2-summary-score'),
    summaryXp: q('#dv2-summary-xp'),
    summaryStreak: q('#dv2-summary-streak'),
    summaryMastered: q('#dv2-summary-mastered'),
    review: q('#dv2-review'),
    replay: q('#dv2-replay'),
    home: q('#dv2-home'),
  };
}

function persist(state) {
  const snapshot = Object.fromEntries(
    Object.keys(darbibasVardiV2Progress.createDefault()).map((key) => [key, state[key]]),
  );
  state.saveProgress(snapshot);
}

function saveCheckpoint(state) {
  const queue = state.queue.map(({ id }) => id);
  if (!state.locked && state.task) queue.unshift(state.task.verbId);
  state.checkpoint = {
    queue,
    retried: [...state.retried],
    review: Object.fromEntries(
      [...state.reviewed].map(([id, { fromBox, toBox }]) => [id, [fromBox, toBox]]),
    ),
    answered: state.answered,
    correct: state.correct,
    streak: state.streak,
    bestStreak: state.roundBestStreak,
    xp: state.roundXp,
  };
  persist(state);
}

function initGame(root) {
  const els = getElements(root);
  const state = {
    ...darbibasVardiV2Progress.createDefault(),
    screen: 'start',
    verbs: [],
    queue: [],
    retried: new Set(),
    reviewed: new Map(),
    task: null,
    total: 0,
    answered: 0,
    correct: 0,
    streak: 0,
    roundBestStreak: 0,
    roundXp: 0,
    locked: true,
    build: { stem: null, ending: null },
  };

  const panel = createExercisePanel('dv2-panel');
  bindControls(els, state, panel);
  renderSettings(els, state);
  renderStart(els, state);
  showScreen(els, state, 'start');
  state.saveProgress = connectExerciseProgress(GAME_ID, {
    status: document.getElementById('dv2-sync-status'),
    dialog: document.getElementById('dv2-sync-dialog'),
    compare: document.getElementById('dv2-sync-comparison'),
    getScreen: () => root,
    beforeCheck: panel.close,
    readLegacy: readLegacyV2Progress,
    restore(data) {
      Object.assign(state, data ?? darbibasVardiV2Progress.createDefault(), {
        queue: [],
        task: null,
        locked: true,
      });
      state.language = getTranslationLanguage(state.language);
      renderSettings(els, state);
      renderStart(els, state);
      showScreen(els, state, 'start');
    },
  });
  window.render_game_to_text = () => {
    if (root.hidden) return JSON.stringify({ screen: 'checking' });
    return JSON.stringify({
      screen: state.screen,
      prompt: state.screen === 'play' ? state.task?.prompt : null,
      verbId: state.screen === 'play' ? state.task?.verbId : null,
      xp: state.xp,
      answered: state.screen === 'start' ? (state.checkpoint?.answered ?? 0) : state.answered,
      remaining: state.checkpoint?.queue.length ?? 0,
      language: state.language,
    });
  };

  showLoading(t('common.loadingExercise'));
  Promise.all([loadWords({ cache: 'force-cache' }), loadVoice()])
    .then(([{ items }]) => {
      state.verbs = normalizeVerbs(items);
      if (!state.verbs.length) throw new Error('Verb dataset is empty.');
      renderStart(els, state);
      els.start.disabled = false;
    })
    .catch((err) => {
      console.error(err);
      showError(els, t('common.loadError'));
      els.start.disabled = true;
    })
    .finally(() => hideLoading());
}

function showError(els, message) {
  if (!els.error) return;
  els.error.textContent = message;
  els.error.hidden = false;
}

function showScreen(els, state, screen) {
  state.screen = screen;
  els.quit.hidden = screen !== 'play';
  Object.entries(els.screens).forEach(([name, node]) => {
    if (node) node.hidden = name !== screen;
  });
  if (screen !== 'play') hideFeedback(els);
}

/* ---------- Settings & start screen ---------- */

function renderSettings(els, state) {
  els.languageButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.language === state.language));
  });
  setSwitch(els.speechToggle, state.speech);
  setSwitch(els.hapticsToggle, state.haptics);
}

function setSwitch(button, on) {
  if (!button) return;
  button.setAttribute('aria-pressed', String(on));
  const text = button.querySelector('.ex-toggle__state');
  if (text) text.textContent = t(on ? 'common.onF' : 'common.offF');
}

function renderStart(els, state) {
  const summary = describeDeck(state.verbs, state.records);
  els.start.textContent = t(state.checkpoint ? 'common.continue' : 'common.start');
  els.xp.textContent = String(state.xp);
  els.dailyStreak.textContent = String(state.dailyStreak);
  els.bestStreak.textContent = String(state.bestStreak);
  els.dueCount.textContent = String(summary.due);
  els.learningCount.textContent = String(summary.learning);
  els.masteredCount.textContent = String(summary.mastered);
  els.freshCount.textContent = String(summary.fresh);

  const mastery = summary.total ? Math.round((summary.mastered / summary.total) * 100) : 0;
  els.masteryBar.value = mastery;

  if (!summary.total) {
    els.deckNote.textContent = t('verbsV2.loadingDeck');
  } else if (summary.due) {
    els.deckNote.textContent = t('verbsV2.wordCount', { count: summary.total });
  } else {
    els.deckNote.textContent = t('verbsV2.wordCountMastered', {
      count: summary.total,
      percent: mastery,
    });
  }
}

/* ---------- Round flow ---------- */

function startRound(els, state) {
  const round = buildRound(state.verbs, state.records, { size: ROUND_SIZE });
  if (!round.length) {
    showError(els, t('verbsV2.empty'));
    return;
  }
  state.queue = round.slice();
  state.retried = new Set();
  state.reviewed = new Map();
  state.total = round.length;
  state.answered = 0;
  state.correct = 0;
  state.streak = 0;
  state.roundBestStreak = 0;
  state.roundXp = 0;
  showScreen(els, state, 'play');
  nextTask(els, state);
  if (state.screen === 'play') saveCheckpoint(state);
}

function resumeRound(els, state) {
  const checkpoint = state.checkpoint;
  if (!checkpoint) return startRound(els, state);
  const verbsById = new Map(state.verbs.map((verb) => [verb.id, verb]));
  const queue = checkpoint.queue.map((id) => verbsById.get(id)).filter(Boolean);
  if (!queue.length && !checkpoint.answered) return startRound(els, state);
  Object.assign(state, {
    queue,
    retried: new Set(checkpoint.retried),
    reviewed: new Map(
      Object.entries(checkpoint.review)
        .filter(([id]) => verbsById.has(id))
        .map(([id, [fromBox, toBox]]) => [id, { lv: verbsById.get(id).lv, fromBox, toBox }]),
    ),
    total: checkpoint.answered + queue.length,
    answered: checkpoint.answered,
    correct: checkpoint.correct,
    streak: checkpoint.streak,
    roundBestStreak: checkpoint.bestStreak,
    roundXp: checkpoint.xp,
  });
  showScreen(els, state, 'play');
  nextTask(els, state);
}

function nextTask(els, state) {
  hideFeedback(els);
  while (state.queue.length) {
    const verb = state.queue.shift();
    const stage = stageForVerb(verb, state.records[verb.id]);
    const task = buildTask(verb, state.verbs, { stage, language: state.language });
    if (task) {
      state.task = task;
      state.build = { stem: null, ending: null };
      state.locked = false;
      renderTask(els, state);
      return;
    }
    // A verb the dataset cannot turn into any task never re-enters the round.
    state.total = Math.max(1, state.total - 1);
  }
  finishRound(els, state);
}

function renderTask(els, state) {
  const task = state.task;
  els.next.disabled = true;
  els.stageLabel.textContent = t(STAGE_LABELS[task.stage]);
  els.promptLabel.textContent = task.promptLabel;
  els.prompt.textContent = task.prompt;
  renderSpeak(els, state);

  const hasContext = Boolean(task.pronoun || task.tenseLabel);
  els.context.hidden = !hasContext;
  els.pronoun.textContent = task.pronoun || '';
  els.tense.textContent = task.tenseLabel || '';

  renderProgress(els, state);
  if (task.stage === STAGES.BUILD) renderBuilder(els, state, task);
  else renderOptions(els, state, task);
  revealInCard(els.promptLabel.parentElement);

  announceLive(els.live, `${task.promptLabel} ${task.prompt}`);
  if (!givesAnswerAway(state)) speak(state);
}

/** The sound of a form that is still asked for would be the answer. */
const givesAnswerAway = ({ task, locked }) => !locked && task.speakText !== task.prompt;

function renderSpeak(els, state) {
  els.speak.hidden =
    !state.speech || !state.task || givesAnswerAway(state) || !canSay(state.task.speakText);
}

function renderProgress(els, state) {
  const done = state.answered;
  els.progressText.textContent = `${done}/${state.total}`;
  els.progress.max = state.total || 1;
  els.progress.value = done;
  els.roundXp.textContent = String(state.roundXp);
  els.streak.textContent = String(state.streak);
}

function renderOptions(els, state, task) {
  els.builder.hidden = true;
  els.check.hidden = true;
  els.options.hidden = false;
  els.options.replaceChildren();
  task.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice dv2-option';
    button.dataset.value = option;
    button.dataset.key = OPTION_KEYS[index] || String(index + 1);
    button.textContent = option;
    button.addEventListener('click', () => submitChoice(els, state, option));
    els.options.append(button);
  });
  const first = els.options.querySelector('.dv2-option');
  if (first) first.focus({ preventScroll: true });
}

function renderBuilder(els, state, task) {
  els.options.hidden = true;
  els.options.replaceChildren();
  els.builder.hidden = false;
  els.check.disabled = true;
  els.check.hidden = false;
  setSlot(els.buildStem, null, 'celms');
  setSlot(els.buildEnding, null, 'galotne');

  renderParts(els.stemOptions, task.stemOptions, (value) => selectPart(els, state, 'stem', value));
  renderParts(els.endingOptions, task.endingOptions, (value) =>
    selectPart(els, state, 'ending', value),
  );

  // A single stem candidate carries no choice, so pre-select it.
  if (task.stemOptions.length === 1) selectPart(els, state, 'stem', task.stemOptions[0]);
  const first = els.stemOptions.querySelector('.dv2-part');
  if (first) first.focus({ preventScroll: true });
}

function renderParts(container, values, onSelect) {
  container.replaceChildren();
  values.forEach((value) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice dv2-part';
    button.dataset.value = value;
    button.setAttribute('aria-pressed', 'false');
    button.textContent = value;
    button.addEventListener('click', () => onSelect(value));
    container.append(button);
  });
}

function selectPart(els, state, slot, value) {
  if (state.locked) return;
  state.build[slot] = value;
  const container = slot === 'stem' ? els.stemOptions : els.endingOptions;
  container.querySelectorAll('.dv2-part').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.value === value));
  });
  const isStem = slot === 'stem';
  setSlot(isStem ? els.buildStem : els.buildEnding, value, isStem ? 'celms' : 'galotne');
  els.check.disabled = !(state.build.stem && state.build.ending);
}

function setSlot(node, value, placeholder) {
  node.textContent = value || placeholder;
  node.dataset.empty = value ? 'false' : 'true';
  node.classList.remove('is-correct', 'is-wrong');
}

function submitChoice(els, state, value) {
  if (state.locked || !state.task) return;
  const correct = isCorrectChoice(value, state.task);
  els.options.querySelectorAll('.dv2-option').forEach((button) => {
    button.disabled = true;
    const isAnswer = isCorrectChoice(button.dataset.value, state.task);
    if (isAnswer) button.classList.add('is-correct');
    else if (button.dataset.value === value) button.classList.add('is-wrong');
  });
  resolveAnswer(els, state, correct, value);
}

function submitAssembly(els, state) {
  if (state.locked || !state.task) return;
  const { stem, ending } = state.build;
  if (!stem || !ending) return;
  const correct = isCorrectAssembly(stem, ending, state.task);
  els.builder.querySelectorAll('.dv2-part').forEach((button) => {
    button.disabled = true;
  });
  els.check.hidden = true;
  if (!correct) {
    setSlot(els.buildStem, state.task.stem, 'celms');
    setSlot(els.buildEnding, state.task.ending, 'galotne');
  }
  els.buildStem.classList.add(stem === state.task.stem ? 'is-correct' : 'is-wrong');
  els.buildEnding.classList.add(ending === state.task.ending ? 'is-correct' : 'is-wrong');
  resolveAnswer(els, state, correct, `${stem}${ending}`);
}

function resolveAnswer(els, state, correct, chosen) {
  const task = state.task;
  state.locked = true;
  state.answered += 1;
  if (task.speakText !== task.prompt) speak(state);
  renderSpeak(els, state);

  if (correct) {
    state.correct += 1;
    state.streak += 1;
    state.roundBestStreak = Math.max(state.roundBestStreak, state.streak);
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    const gained = xpForAnswer(task.stage, state.streak - 1);
    state.roundXp += gained;
    state.xp += gained;
  } else {
    state.streak = 0;
    // Give a missed verb one more shot before the round ends.
    if (!state.retried.has(task.verbId)) {
      const verb = state.verbs.find((entry) => entry.id === task.verbId);
      if (verb) {
        state.retried.add(task.verbId);
        state.queue.push(verb);
        state.total += 1;
      }
    }
  }

  const before = state.records[task.verbId];
  const now = Date.now();
  const after = applyResult(before, correct, now);
  state.lastAnswerISO = new Date(now).toISOString();
  state.records[task.verbId] = after;
  state.reviewed.set(task.verbId, {
    lv: task.lv,
    fromBox: before?.box ?? 0,
    toBox: after.box,
  });

  vibrate(state, correct ? 18 : [12, 60, 12]);
  saveCheckpoint(state);
  renderProgress(els, state);
  showFeedback(els, state, correct, chosen);
}

function showFeedback(els, state, correct, chosen) {
  const verb = state.verbs.find(({ id }) => id === state.task.verbId);
  const message = buildExplanation(state.task, correct, { chosen, verb });
  const title = t(correct ? 'common.correct' : 'common.notQuite');
  els.feedback.dataset.tone = correct ? 'right' : 'wrong';
  els.feedbackTitle.textContent = title;
  els.feedbackText.textContent = message;
  els.feedback.hidden = false;
  els.next.textContent = t(state.queue.length ? 'common.next' : 'common.finish');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
  revealInCard(els.feedback);
  announceLive(els.live, `${title} ${message}`);
}

function hideFeedback(els) {
  els.feedback.hidden = true;
  delete els.feedback.dataset.tone;
}

function finishRound(els, state) {
  state.checkpoint = null;
  state.roundsPlayed += 1;
  state.dailyStreak = computeDailyStreak(state.lastPlayedISO, state.dailyStreak);
  state.lastPlayedISO = new Date().toISOString();
  persist(state);
  renderSummary(els, state);
  renderStart(els, state);
  showScreen(els, state, 'summary');
  focusTitle(els, state);

  const accuracy = calculateAccuracy(state.correct, state.answered);
  showReward({
    title: t(accuracy >= 80 ? 'common.greatRound' : 'common.roundComplete'),
    detail: t('common.accuracyValue', { percent: accuracy }),
    tone: accuracy >= 80 ? 'success' : 'accent',
    points: state.roundXp,
    pointsLabel: 'XP',
  });
}

function renderSummary(els, state) {
  const accuracy = calculateAccuracy(state.correct, state.answered);
  const summary = describeDeck(state.verbs, state.records);
  els.summaryAccuracy.textContent = `${accuracy}%`;
  els.summaryScore.textContent = `${state.correct}/${state.answered}`;
  els.summaryXp.textContent = `${state.roundXp} XP`;
  els.summaryStreak.textContent = String(state.roundBestStreak);
  els.summaryMastered.textContent = `${summary.mastered}/${summary.total}`;
  els.summaryMessage.textContent =
    summary.due > 0 ? t('verbsV2.dueLeft', { count: summary.due }) : t('verbsV2.allReviewed');

  els.review.replaceChildren();
  state.reviewed.forEach((entry) => {
    const item = document.createElement('li');

    const word = document.createElement('span');
    word.textContent = entry.lv;

    const badge = document.createElement('span');
    badge.dataset.direction = entry.toBox > entry.fromBox ? 'up' : 'down';
    const level = t('common.level', { level: entry.toBox, max: MAX_BOX });
    badge.textContent = `${level} ${entry.toBox > entry.fromBox ? '↑' : '↓'}`;

    item.append(word, badge);
    els.review.append(item);
  });
}

/* ---------- Output channels ---------- */

function speak(state) {
  if (state.speech && state.task && !givesAnswerAway(state)) say(state.task.speakText);
}

function vibrate(state, pattern) {
  if (!state.haptics) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch (err) {
    console.warn('Vibration unavailable', err);
  }
}

/* ---------- Input wiring ---------- */

function bindControls(els, state, panel) {
  els.start.disabled = true;
  els.start.addEventListener('click', () => resumeRound(els, state));
  els.replay.addEventListener('click', () => startRound(els, state));
  els.home.addEventListener('click', () => {
    showScreen(els, state, 'start');
    focusTitle(els, state);
  });
  els.quit.addEventListener('click', () => quitRound(els, state));
  els.next.addEventListener('click', () => nextTask(els, state));
  els.check.addEventListener('click', () => submitAssembly(els, state));
  els.speak.addEventListener('click', () => speak(state));

  els.languageButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.language = button.dataset.language === 'ru' ? 'ru' : 'en';
      renderSettings(els, state);
      persist(state);
      translateTask(els, state);
    });
  });

  els.speechToggle.addEventListener('click', () => {
    state.speech = !state.speech;
    if (!state.speech) stopVoice();
    renderSpeak(els, state);
    renderSettings(els, state);
    persist(state);
  });

  els.hapticsToggle.addEventListener('click', () => {
    state.haptics = !state.haptics;
    renderSettings(els, state);
    persist(state);
  });

  els.reset.addEventListener('click', () => resetProgress(els, state, panel));

  bindSwipe(els, state);
  document.addEventListener('keydown', (event) => handleKeydown(els, state, event));
}

function quitRound(els, state) {
  state.queue = [];
  state.task = null;
  state.checkpoint = null;
  persist(state);
  renderStart(els, state);
  showScreen(els, state, 'start');
  focusTitle(els, state);
}

function focusTitle(els, state) {
  const screen = els.screens[state.screen];
  const title = screen.querySelector('.ex-prompt');
  title.focus({ preventScroll: true });
  // A summary can be taller than a phone, so aim for its title rather than the whole screen.
  revealInCard(title.parentElement);
}

/** Show an unanswered question in the language just chosen; an answered one stays as it was. */
function translateTask(els, state) {
  if (state.screen !== 'play' || state.locked || !state.task) return;
  const verb = state.verbs.find(({ id }) => id === state.task.verbId);
  const task = buildTask(verb, state.verbs, { stage: state.task.stage, language: state.language });
  if (!task) return;
  state.task = task;
  state.build = { stem: null, ending: null };
  renderTask(els, state);
}

function resetProgress(els, state, panel) {
  if (!window.confirm(t('common.confirmClear'))) return;
  Object.assign(state, darbibasVardiV2Progress.createDefault(), { queue: [], task: null });
  persist(state);
  renderSettings(els, state);
  renderStart(els, state);
  // The panel is also open during a round, and that round has just been cleared.
  showScreen(els, state, 'start');
  panel.close();
  announceLive(els.live, t('common.progressCleared'));
}

function bindSwipe(els, state) {
  let startX = 0;
  let startY = 0;
  let tracking = false;

  els.card.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    tracking = true;
    startX = event.clientX;
    startY = event.clientY;
  });

  els.card.addEventListener('pointerup', (event) => {
    if (!tracking) return;
    tracking = false;
    const deltaX = event.clientX - startX;
    const deltaY = event.clientY - startY;
    if (Math.abs(deltaX) < SWIPE_THRESHOLD || Math.abs(deltaX) < Math.abs(deltaY)) return;
    if (deltaX < 0 && state.locked) nextTask(els, state);
    else if (deltaX > 0) speak(state);
  });

  els.card.addEventListener('pointercancel', () => {
    tracking = false;
  });
}

function handleKeydown(els, state, event) {
  if (
    state.screen !== 'play' ||
    els.root.hidden ||
    els.root.inert ||
    event.target?.closest?.('dialog') ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  )
    return;

  if (state.locked) {
    // Next has the focus after an answer; a focused link or button keeps its own Enter.
    if (event.key === 'Enter' && !event.target?.closest?.('a, button')) {
      event.preventDefault();
      nextTask(els, state);
    }
    return;
  }

  const index = OPTION_KEYS.indexOf(event.key);
  if (index === -1) return;
  const buttons = Array.from(els.options.querySelectorAll('.dv2-option'));
  const target = buttons[index];
  if (!target) return;
  event.preventDefault();
  target.click();
}

const root = document.querySelector('[data-darbibas-vardi-v2]');
if (root) {
  await loadLanguage();
  initGame(root);
}
