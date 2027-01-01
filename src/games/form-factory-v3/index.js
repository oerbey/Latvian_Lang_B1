/**
 * Form Factory v3 — adaptive screen flow, input handling, and persistence.
 *
 * Start -> play -> summary. A per-item Leitner record selects one of three
 * stages: ending rule, contextual cloze, or typed form production.
 */
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { announceLive } from '../../lib/aria.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { showReward } from '../../lib/reward.js';
import { formFactoryV3Progress } from '../../lib/progress/form-factory-v3.js';
import { readLegacyFormFactoryV3 } from './legacy-progress.js';
import {
  DECKS,
  MAX_BOX,
  ROUND_SIZE,
  STAGES,
  STAGE_LABELS,
  applyResult,
  buildAdaptiveRound,
  buildExplanation,
  buildStemGap,
  buildTask,
  calculateAccuracy,
  countDeckItems,
  describeDeck,
  filterItemsByDeck,
  getDeckInfo,
  isCorrectTaskAnswer,
  normalizeItems,
  stageForBox,
  xpForAnswer,
} from './logic.js';
import { loadLanguage, t } from '../../lib/i18n.js';

const DATA_PATH = 'data/form-factory/items.json';
const GAME_ID = 'form-factory-v3';
const OPTION_KEYS = ['1', '2', '3', '4'];

function persist(state) {
  const snapshot = Object.fromEntries(
    Object.keys(formFactoryV3Progress.createDefault()).map((key) => [key, state[key]]),
  );
  state.saveProgress(snapshot);
}

function saveCheckpoint(state) {
  const queue = state.queue.map(({ id }) => id);
  if (!state.locked && state.current) queue.unshift(state.current.id);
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
    error: q('#ffv3-error'),
    live: q('#ffv3-live'),
    xp: q('#ffv3-xp'),
    rounds: q('#ffv3-rounds'),
    bestStreak: q('#ffv3-best-streak'),
    dueCount: q('#ffv3-due-count'),
    learningCount: q('#ffv3-learning-count'),
    masteredCount: q('#ffv3-mastered-count'),
    freshCount: q('#ffv3-fresh-count'),
    masteryBar: q('#ffv3-mastery-bar'),
    deckNote: q('#ffv3-deck-note'),
    deckButtons: Array.from(root.querySelectorAll('[data-deck]')),
    deckCounts: {
      core: q('#ffv3-core-count'),
      reflexive: q('#ffv3-reflexive-count'),
      all: q('#ffv3-all-count'),
    },
    resume: q('#ffv3-resume'),
    reset: q('#ffv3-reset'),
    quit: q('#ffv3-quit'),
    stageLabel: q('#ffv3-stage-label'),
    progressText: q('#ffv3-progress-text'),
    progress: q('#ffv3-progress'),
    score: q('#ffv3-score'),
    streak: q('#ffv3-streak'),
    promptLabel: q('#ffv3-prompt-label'),
    prompt: q('#ffv3-prompt'),
    subject: q('#ffv3-subject'),
    type: q('#ffv3-type'),
    cloze: q('#ffv3-cloze'),
    clozeBefore: q('#ffv3-cloze-before'),
    clozeGap: q('#ffv3-cloze-gap'),
    clozeAfter: q('#ffv3-cloze-after'),
    options: q('#ffv3-options'),
    builder: q('#ffv3-builder'),
    buildStem: q('#ffv3-build-stem'),
    buildInput: q('#ffv3-build-input'),
    check: q('#ffv3-check'),
    feedback: q('#ffv3-feedback'),
    feedbackTitle: q('#ffv3-feedback-title'),
    feedbackText: q('#ffv3-feedback-text'),
    next: q('#ffv3-next'),
    summaryTitle: q('#ffv3-summary-title'),
    summaryMessage: q('#ffv3-summary-message'),
    summaryAccuracy: q('#ffv3-summary-accuracy'),
    summaryScore: q('#ffv3-summary-score'),
    summaryXp: q('#ffv3-summary-xp'),
    summaryStreak: q('#ffv3-summary-streak'),
    summaryMastered: q('#ffv3-summary-mastered'),
    review: q('#ffv3-review'),
    replay: q('#ffv3-replay'),
    changeDeck: q('#ffv3-change-deck'),
  };
}

function initFormFactoryV3(root) {
  const els = getElements(root);
  const panel = createExercisePanel('ffv3-panel');
  const state = {
    ...formFactoryV3Progress.createDefault(),
    items: [],
    screen: 'start',
    ...emptyRound(),
  };

  bindControls(els, state, panel);
  renderStart(els, state);
  showScreen(els, state, 'start');
  state.saveProgress = connectExerciseProgress(GAME_ID, {
    status: document.getElementById('ffv3-sync-status'),
    dialog: document.getElementById('ffv3-sync-dialog'),
    compare: document.getElementById('ffv3-sync-comparison'),
    getScreen: () => root,
    beforeCheck: panel.close,
    readLegacy: readLegacyFormFactoryV3,
    restore(data) {
      Object.assign(state, data ?? formFactoryV3Progress.createDefault(), emptyRound());
      renderStart(els, state);
      showScreen(els, state, 'start');
    },
  });
  showLoading(t('common.loadingExercise'));

  fetch(assetUrl(DATA_PATH), { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load ${DATA_PATH}: ${response.status}`);
      return response.json();
    })
    .then((payload) => {
      state.items = normalizeItems(payload);
      if (!state.items.length) throw new Error('Form Factory v3 data has no usable items.');
      renderStart(els, state);
    })
    .catch((err) => {
      console.error(err);
      showError(els, t('common.loadError'));
    })
    .finally(() => hideLoading());

  window.render_game_to_text = () =>
    root.hidden ? JSON.stringify({ screen: 'checking' }) : renderGameToText(state);
  window.advanceTime = window.render_game_to_text;
}

function bindControls(els, state, panel) {
  els.deckButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (!state.items.length) return;
      startRound(els, state, button.dataset.deck || 'all');
    });
  });
  els.resume.addEventListener('click', () => resumeRound(els, state));
  els.quit?.addEventListener('click', () => quitRound(els, state));
  els.next?.addEventListener('click', () => nextTask(els, state));
  els.replay?.addEventListener('click', () => startRound(els, state, state.deckId));
  els.changeDeck?.addEventListener('click', () => {
    renderStart(els, state);
    showScreen(els, state, 'start');
    focusTitle(els, state);
  });
  els.check?.addEventListener('click', () => submitTypedAnswer(els, state));
  els.buildInput?.addEventListener('input', () => {
    els.check.disabled = !els.buildInput.value.trim();
  });
  els.reset?.addEventListener('click', () => resetProgress(els, state, panel));
  document.addEventListener('keydown', (event) => handleKeydown(els, state, event));
}

function startRound(els, state, deckId) {
  hideError(els);
  state.deckId = deckId;
  const round = buildAdaptiveRound(state.items, state.records, {
    deckId,
    size: ROUND_SIZE,
  });
  if (!round.length) {
    showError(els, t('common.noTasks'));
    return;
  }
  Object.assign(state, emptyRound(), {
    queue: round.slice(),
    total: round.length,
    roundActive: true,
  });
  showScreen(els, state, 'play');
  nextTask(els, state);
  if (state.roundActive) saveCheckpoint(state);
}

function resumeRound(els, state) {
  if (!state.checkpoint || !state.items.length) return;
  const checkpoint = state.checkpoint;
  const items = new Map(
    filterItemsByDeck(state.items, state.deckId).map((item) => [item.id, item]),
  );
  const queue = checkpoint.queue.map((id) => items.get(id)).filter(Boolean);
  if (!queue.length && !checkpoint.answered) return startRound(els, state, state.deckId);
  Object.assign(state, emptyRound(), {
    queue,
    retried: new Set(checkpoint.retried),
    reviewed: new Map(
      Object.entries(checkpoint.review).flatMap(([id, [fromBox, toBox]]) => {
        const item = items.get(id);
        return item ? [[id, { label: `${item.subject} · ${item.answer}`, fromBox, toBox }]] : [];
      }),
    ),
    total: checkpoint.answered + queue.length,
    answered: checkpoint.answered,
    correct: checkpoint.correct,
    streak: checkpoint.streak,
    roundBestStreak: checkpoint.bestStreak,
    roundXp: checkpoint.xp,
    roundActive: true,
  });
  showScreen(els, state, 'play');
  nextTask(els, state);
}

function nextTask(els, state) {
  hideFeedback(els);
  while (state.queue.length) {
    const item = state.queue.shift();
    const stage = stageForBox(state.records[item.id]?.box ?? 0);
    const task = buildTask(item, stage);
    if (task) {
      state.current = item;
      state.task = task;
      state.locked = false;
      renderTask(els, state);
      return;
    }
    state.total = Math.max(1, state.total - 1);
  }
  finishRound(els, state);
}

function renderStart(els, state) {
  els.resume.hidden = !state.checkpoint;
  els.resume.disabled = !state.items.length;
  for (const button of els.deckButtons) button.disabled = !state.items.length;
  if (state.checkpoint)
    els.resume.textContent = t('formFactory.resumeDeck', {
      deck: t(getDeckInfo(state.deckId).label),
    });
  const summary = describeDeck(state.items, state.records, { deckId: 'all' });
  setText(els.xp, String(state.xp));
  setText(els.rounds, String(state.roundsPlayed));
  setText(els.bestStreak, String(state.bestStreak));
  setText(els.dueCount, String(summary.due));
  setText(els.learningCount, String(summary.learning));
  setText(els.masteredCount, String(summary.mastered));
  setText(els.freshCount, String(summary.fresh));

  const mastery = summary.total ? Math.round((summary.mastered / summary.total) * 100) : 0;
  els.masteryBar.value = mastery;
  if (!summary.total) setText(els.deckNote, t('formFactory.loadingDeck'));
  else if (summary.due) setText(els.deckNote, t('formFactory.formCount', { count: summary.total }));
  else
    setText(
      els.deckNote,
      t('formFactory.formCountMastered', { count: summary.total, percent: mastery }),
    );

  DECKS.forEach((deck) => {
    const target = els.deckCounts[deck.id];
    if (target)
      setText(target, t('formFactory.formCount', { count: countDeckItems(state.items, deck.id) }));
  });
}

function renderTask(els, state) {
  const { task, current } = state;
  els.next.disabled = true;
  setText(els.stageLabel, t(STAGE_LABELS[task.stage]));
  setText(els.promptLabel, task.promptLabel);
  setText(els.prompt, task.translation ? `${task.prompt} · ${task.translation}` : task.prompt);
  setText(els.subject, task.subject);
  setText(els.type, task.typeLabel);
  renderCloze(els, current, task);
  updateHud(els, state);

  if (task.stage === STAGES.BUILD) renderBuilder(els, state);
  else renderOptions(els, state);

  revealInCard(els.prompt.parentElement);
  announceLive(els.live, `${task.promptLabel}. ${task.prompt}. ${task.subject}.`);
}

function renderCloze(els, item, task) {
  const visible = task.stage !== STAGES.RULE;
  if (els.cloze) els.cloze.hidden = !visible;
  if (!visible) return;
  const cloze = task.cloze || { before: null, after: null };
  setText(els.clozeBefore, cloze.before ?? `${item.subject} …`);
  setText(els.clozeAfter, cloze.after ?? '');
  setText(els.clozeGap, task.stage === STAGES.CLOZE ? buildStemGap(item) : '___');
  els.clozeGap?.classList.remove('is-correct', 'is-wrong');
}

function renderOptions(els, state) {
  els.builder.hidden = true;
  els.check.hidden = true;
  els.options.hidden = false;
  els.options.replaceChildren();
  state.task.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice';
    button.dataset.answer = option;
    button.dataset.key = OPTION_KEYS[index] || String(index + 1);
    button.textContent = option;
    button.addEventListener('click', () => submitChoice(els, state, option, button));
    els.options.append(button);
  });
  els.options.querySelector('button')?.focus({ preventScroll: true });
}

function renderBuilder(els, state) {
  els.options.hidden = true;
  els.options.replaceChildren();
  els.builder.hidden = false;
  setText(els.buildStem, state.task.stem || '—');
  els.buildInput.value = '';
  els.buildInput.disabled = false;
  els.buildInput.setAttribute('aria-invalid', 'false');
  els.check.disabled = true;
  els.check.hidden = false;
  els.buildInput.focus({ preventScroll: true });
}

function submitChoice(els, state, answer, sourceButton) {
  if (state.locked || !state.task) return;
  const correct = isCorrectTaskAnswer(answer, state.task);
  state.locked = true;
  els.options.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
    if (isCorrectTaskAnswer(button.dataset.answer || '', state.task)) {
      button.classList.add('is-correct');
    } else if (button === sourceButton) button.classList.add('is-wrong');
  });
  resolveAnswer(els, state, correct, answer);
}

function submitTypedAnswer(els, state) {
  if (state.locked || state.task?.stage !== STAGES.BUILD) return;
  const answer = els.buildInput.value.trim();
  if (!answer) return;
  const correct = isCorrectTaskAnswer(answer, state.task);
  state.locked = true;
  els.buildInput.disabled = true;
  els.buildInput.setAttribute('aria-invalid', String(!correct));
  els.buildInput.classList.toggle('is-correct', correct);
  els.buildInput.classList.toggle('is-wrong', !correct);
  els.check.hidden = true;
  if (!correct) els.buildInput.value = state.task.answer;
  resolveAnswer(els, state, correct, answer);
}

function resolveAnswer(els, state, correct, chosen) {
  const { task, current } = state;
  state.answered += 1;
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
    if (!state.retried.has(current.id)) {
      state.retried.add(current.id);
      state.queue.push(current);
      state.total += 1;
    }
  }

  const before = state.records[current.id];
  const now = Date.now();
  const after = applyResult(before, correct, now);
  state.lastAnswerISO = new Date(now).toISOString();
  state.records[current.id] = after;
  state.reviewed.set(current.id, {
    label: `${current.subject} · ${current.answer}`,
    fromBox: before?.box ?? 0,
    toBox: after.box,
  });
  state.lastAccuracy = calculateAccuracy(state.correct, state.answered);
  saveCheckpoint(state);
  updateHud(els, state);
  showFeedback(els, state, correct, chosen);
}

function showFeedback(els, state, correct, chosen) {
  if (state.task.stage !== STAGES.RULE) {
    setText(els.clozeGap, state.task.answer);
    els.clozeGap?.classList.add(correct ? 'is-correct' : 'is-wrong');
  }
  els.feedback.hidden = false;
  els.feedback.dataset.tone = correct ? 'right' : 'wrong';
  setText(els.feedbackTitle, correct ? t('common.correct') : t('common.notQuite'));
  setText(els.feedbackText, buildExplanation(state.current, correct, chosen));
  setText(els.next, state.queue.length ? t('common.next') : t('common.finish'));
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
  revealInCard(els.feedback);
  announceLive(els.live, `${els.feedbackTitle.textContent} ${els.feedbackText.textContent}`);
}

function hideFeedback(els) {
  if (!els.feedback) return;
  els.feedback.hidden = true;
  delete els.feedback.dataset.tone;
  els.buildInput?.classList.remove('is-correct', 'is-wrong');
}

function updateHud(els, state) {
  setText(els.progressText, `${state.answered}/${state.total}`);
  setText(els.score, String(state.roundXp));
  setText(els.streak, String(state.streak));
  els.progress.max = state.total || 1;
  els.progress.value = state.answered;
}

function finishRound(els, state) {
  if (!state.roundActive) return;
  state.roundActive = false;
  state.current = null;
  state.task = null;
  state.locked = true;
  state.checkpoint = null;
  state.roundsPlayed += 1;
  state.lastAccuracy = calculateAccuracy(state.correct, state.answered);
  state.lastPlayedISO = new Date().toISOString();
  persist(state);
  renderSummary(els, state);
  renderStart(els, state);
  showScreen(els, state, 'summary');
  focusTitle(els, state);

  showReward({
    title: state.lastAccuracy >= 80 ? t('common.greatRound') : t('common.roundComplete'),
    detail: t('common.accuracyValue', { percent: state.lastAccuracy }),
    tone: state.lastAccuracy >= 80 ? 'success' : 'accent',
    points: state.roundXp,
    pointsLabel: 'XP',
  });
}

function renderSummary(els, state) {
  const summary = describeDeck(state.items, state.records, { deckId: state.deckId });
  setText(
    els.summaryTitle,
    state.lastAccuracy === 100 ? t('common.perfectRound') : t('common.roundComplete'),
  );
  setText(els.summaryMessage, summaryMessage(state.lastAccuracy, summary.due));
  setText(els.summaryAccuracy, `${state.lastAccuracy}%`);
  setText(els.summaryScore, `${state.correct}/${state.answered}`);
  setText(els.summaryXp, `${state.roundXp} XP`);
  setText(els.summaryStreak, String(state.roundBestStreak));
  setText(els.summaryMastered, `${summary.mastered}/${summary.total}`);

  els.review.replaceChildren();
  state.reviewed.forEach((entry) => {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = entry.label;
    const badge = document.createElement('span');
    badge.dataset.direction = entry.toBox > entry.fromBox ? 'up' : 'down';
    const level = t('common.level', { level: entry.toBox, max: MAX_BOX });
    badge.textContent = `${level} ${entry.toBox > entry.fromBox ? '↑' : '↓'}`;
    item.append(label, badge);
    els.review.append(item);
  });
}

function summaryMessage(accuracy, due) {
  if (accuracy === 100) return t('formFactory.allPerfect');
  if (due) return t('formFactory.dueLeft', { count: due });
  if (accuracy >= 80) return t('formFactory.steady');
  return t('formFactory.queued');
}

function emptyRound() {
  return {
    queue: [],
    retried: new Set(),
    reviewed: new Map(),
    current: null,
    task: null,
    total: 0,
    answered: 0,
    correct: 0,
    streak: 0,
    roundBestStreak: 0,
    roundXp: 0,
    locked: true,
    roundActive: false,
  };
}

function quitRound(els, state) {
  Object.assign(state, emptyRound(), { checkpoint: null });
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

function resetProgress(els, state, panel) {
  if (!window.confirm(t('common.confirmClear'))) return;
  Object.assign(state, formFactoryV3Progress.createDefault(), emptyRound());
  persist(state);
  renderStart(els, state);
  // The panel is also open during a round, and that round has just been cleared.
  showScreen(els, state, 'start');
  panel.close();
  announceLive(els.live, t('common.progressCleared'));
}

function handleKeydown(els, state, event) {
  if (
    state.screen !== 'play' ||
    els.root.hidden ||
    els.root.inert ||
    !state.task ||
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
  if (state.task.stage === STAGES.BUILD && event.key === 'Enter') {
    event.preventDefault();
    submitTypedAnswer(els, state);
    return;
  }
  const index = OPTION_KEYS.indexOf(event.key);
  if (index === -1) return;
  const button = els.options.querySelectorAll('button')[index];
  if (!button) return;
  event.preventDefault();
  button.click();
}

function showScreen(els, state, name) {
  state.screen = name;
  els.quit.hidden = name !== 'play';
  Object.entries(els.screens).forEach(([key, section]) => {
    if (section) section.hidden = key !== name;
  });
  if (name !== 'play') hideFeedback(els);
}

function showError(els, message) {
  if (!els.error) return;
  els.error.textContent = message;
  els.error.hidden = false;
}

function hideError(els) {
  if (!els.error) return;
  els.error.textContent = '';
  els.error.hidden = true;
}

function setText(element, value) {
  if (element) element.textContent = value;
}

function renderGameToText(state) {
  const deck = describeDeck(state.items, state.records, { deckId: state.deckId });
  return JSON.stringify({
    game: GAME_ID,
    screen: state.screen,
    deck: state.deckId,
    round: { answered: state.answered, total: state.total, locked: state.locked },
    prompt: state.task
      ? {
          itemId: state.current.id,
          stage: state.task.stage,
          label: state.task.promptLabel,
          lemma: state.task.lemma,
          subject: state.task.subject,
          answer: state.task.answer,
          options: state.task.options || [],
          input: state.task.stage === STAGES.BUILD ? 'typed full form' : 'multiple choice',
        }
      : null,
    score: { xp: state.roundXp, streak: state.streak, accuracy: state.lastAccuracy },
    mastery: deck,
  });
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-form-factory-v3]');
  if (root) {
    await loadLanguage();
    initFormFactoryV3(root);
  }
}
