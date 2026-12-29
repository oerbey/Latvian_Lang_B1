/**
 * character-traits/index.js — "Rakstura īpašības" personality trait game.
 * ========================================================================
 * Quiz-style game where players learn character-trait vocabulary (e.g.
 * "optimistisks", "pesimistisks") by categorising traits into groups
 * (optimist vs pessimist) or translating them from Latvian to English.
 *
 * Two modes:
 *   MODE_GROUPS    — "Which group does this trait belong to?"
 *   MODE_TRANSLATE — "What does this word mean in English?"
 *
 * Tracks score and displays feedback with the correct translation. The last result,
 * completed words and the unfinished round follow the account.
 */
import { loadPersonalityWords } from '../../lib/personality-data.js';
import { mustId } from '../../lib/dom.js';
import { shuffle } from '../../lib/utils.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { characterTraitsProgress } from '../../lib/progress/character-traits.js';
import { readLegacyCharacterTraits } from './legacy-progress.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { showReward } from '../../lib/reward.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { loadLanguage, t } from '../../lib/i18n.js';

const QUESTIONS_PER_ROUND = 10;
const MODE_GROUPS = 'groups';
const MODE_TRANSLATE = 'translate';
const GAME_ID = 'character-traits';

const els = {
  modeButtons: {
    [MODE_GROUPS]: mustId('mode-groups'),
    [MODE_TRANSLATE]: mustId('mode-translate'),
  },
  lastResult: mustId('last-result'),
  groupStats: mustId('group-stats'),
  liveRegion: mustId('live-region'),
  questionArea: mustId('question-area'),
  questionLabel: mustId('question-label'),
  questionText: mustId('question-text'),
  questionProgress: mustId('question-progress'),
  choices: mustId('choices'),
  feedback: mustId('feedback'),
  feedbackText: mustId('feedback-text'),
  translationLine: mustId('translation-line'),
  summaryArea: mustId('summary-area'),
  summaryScore: mustId('summary-score'),
  summaryVerdict: mustId('summary-verdict'),
  mistakesList: mustId('mistakes-list'),
  scoreBadge: mustId('score'),
  roundProgress: mustId('round-progress'),
  nextBtn: mustId('next-btn'),
  restartBtn: mustId('restart-btn'),
};

const state = {
  mode: MODE_GROUPS,
  allWords: [],
  groupWords: [],
  decks: {
    [MODE_GROUPS]: [],
    [MODE_TRANSLATE]: [],
  },
  deckIndex: {
    [MODE_GROUPS]: 0,
    [MODE_TRANSLATE]: 0,
  },
  questionPool: [],
  questionIndex: 0,
  asked: 0,
  correct: 0,
  answers: [],
  mistakes: [],
  locked: false,
  groupStats: {
    optimists: { correct: 0, total: 0 },
    pesimists: { correct: 0, total: 0 },
    neutral: { correct: 0, total: 0 },
  },
  lastResult: null,
};

let progress = characterTraitsProgress.createDefault();
let saveSnapshot = null;
const panel = createExercisePanel('ct-panel');

function announce(text) {
  if (!els.liveRegion) return;
  els.liveRegion.textContent = '';
  requestAnimationFrame(() => {
    els.liveRegion.textContent = text;
  });
}

function setActiveModeButton(mode) {
  Object.entries(els.modeButtons).forEach(([key, btn]) => {
    if (!btn) return;
    const isActive = key === mode;
    btn.setAttribute('aria-pressed', String(isActive));
  });
  els.questionLabel.textContent = t(
    mode === MODE_GROUPS ? 'characterTraits.askGroups' : 'characterTraits.askTranslate',
  );
}

function formatOption(enVariants) {
  return enVariants.length ? enVariants.join(' / ') : '';
}

function renderGroupStats() {
  const container = els.groupStats;
  if (!container) return;
  container.replaceChildren();
  const labels = {
    optimists: t('characterTraits.optimists'),
    pesimists: t('characterTraits.pesimists'),
    neutral: t('characterTraits.neutral'),
  };
  Object.entries(state.groupStats).forEach(([key, val]) => {
    const row = document.createElement('div');
    const label = document.createElement('dt');
    label.textContent = labels[key];
    const value = document.createElement('dd');
    value.textContent = `${val.correct}/${val.total}`;
    row.append(label, value);
    container.appendChild(row);
  });
}

function renderLastResult() {
  if (!els.lastResult) return;
  const res = state.lastResult;
  if (!res) {
    els.lastResult.textContent = '';
    return;
  }
  els.lastResult.textContent = t('characterTraits.last', {
    ...res,
    mode: t(`characterTraits.${res.mode === MODE_GROUPS ? 'modeGroups' : 'modeTranslate'}`),
  });
}

function setFeedbackNeutral() {
  els.feedback.dataset.tone = '';
  els.feedbackText.textContent = '';
  els.translationLine.textContent = '';
}

function updateScoreBadges() {
  const step = Math.min(state.questionIndex + 1, QUESTIONS_PER_ROUND);
  els.scoreBadge.textContent = t('characterTraits.score', {
    correct: state.correct,
    asked: state.asked,
  });
  els.questionProgress.textContent = t('characterTraits.progress', {
    current: step,
    total: QUESTIONS_PER_ROUND,
  });
  els.roundProgress.value = state.asked;
}

function resetGroupStats() {
  state.groupStats = {
    optimists: { correct: 0, total: 0 },
    pesimists: { correct: 0, total: 0 },
    neutral: { correct: 0, total: 0 },
  };
}

function updateGroupStats(question, isCorrect) {
  const target = state.groupStats[question.group];
  if (!target) return;
  target.total += 1;
  if (isCorrect) target.correct += 1;
}

function formatQuestionPool(source, mode) {
  if (!source.length) return [];
  const deck = state.decks[mode];
  const deckIdx = state.deckIndex[mode];
  if (!deck.length || deckIdx >= deck.length) {
    state.decks[mode] = shuffle(source);
    state.deckIndex[mode] = 0;
  }
  const pool = [];
  while (pool.length < QUESTIONS_PER_ROUND && state.deckIndex[mode] < state.decks[mode].length) {
    pool.push(state.decks[mode][state.deckIndex[mode]]);
    state.deckIndex[mode] += 1;
  }
  if (pool.length < QUESTIONS_PER_ROUND && source.length) {
    const refill = shuffle(source);
    for (let i = 0; i < refill.length && pool.length < QUESTIONS_PER_ROUND; i += 1) {
      pool.push(refill[i]);
    }
  }
  return pool;
}

function pickDistractors(question) {
  const pool = state.allWords
    .filter((item) => item.id !== question.id)
    .flatMap((item) => item.enVariants);
  const unique = Array.from(new Set(pool.filter((text) => text && text !== question.en)));
  return shuffle(unique).slice(0, 3);
}

/** Count one answer towards the round; also used to replay a saved round. */
function scoreAnswer(question, value) {
  const correctValue =
    state.mode === MODE_GROUPS ? question.group : formatOption(question.enVariants);
  const isCorrect =
    state.mode === MODE_GROUPS
      ? value === question.group
      : value.toLowerCase() === correctValue.toLowerCase();
  state.asked += 1;
  state.answers.push(value);
  if (isCorrect) state.correct += 1;
  updateGroupStats(question, isCorrect);
  if (!isCorrect) {
    state.mistakes.push({
      lv: question.lv,
      en: question.en,
      enVariants: question.enVariants,
      group: question.group,
      selected: value,
      mode: state.mode,
      notes: question.notes,
    });
  }
  return { isCorrect, correctValue };
}

function recordAnswer(question, isCorrect) {
  progress.mode = state.mode;
  progress.attempts = (progress.attempts ?? 0) + 1;
  progress.correct = (progress.correct ?? 0) + Number(isCorrect);
  progress.lastPlayedAt = new Date().toISOString();
  if (isCorrect && !progress.completedItemIds.includes(question.id))
    progress.completedItemIds.push(question.id);
  if (state.asked >= state.questionPool.length) {
    const percent = Math.round((state.correct / state.asked) * 100);
    state.lastResult = { mode: state.mode, correct: state.correct, total: state.asked, percent };
    progress.lastResult = state.lastResult;
    progress.checkpoint = null;
    renderLastResult();
  } else {
    progress.checkpoint = {
      mode: state.mode,
      itemIds: state.questionPool.map(({ id }) => id),
      answers: [...state.answers],
    };
  }
  saveSnapshot?.(progress);
}

function handleOptionClick(value) {
  if (state.locked) return;
  state.locked = true;
  const question = state.questionPool[state.questionIndex];
  const { isCorrect, correctValue } = scoreAnswer(question, value);
  recordAnswer(question, isCorrect);
  updateScoreBadges();
  renderGroupStats();
  showFeedback(isCorrect, question, value, correctValue);
  els.nextBtn.disabled = false;
  els.nextBtn.textContent =
    state.questionIndex >= state.questionPool.length - 1
      ? t('characterTraits.summary')
      : t('characterTraits.next');
  els.nextBtn.focus({ preventScroll: true });
  revealInCard(els.feedback);
}

function renderChoices(question) {
  els.choices.replaceChildren();
  const buttons = [];
  if (state.mode === MODE_GROUPS) {
    const options = [
      { label: t('characterTraits.optimist'), value: 'optimists' },
      { label: t('characterTraits.pesimist'), value: 'pesimists' },
    ];
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ex-choice';
      btn.dataset.value = opt.value;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => handleOptionClick(opt.value));
      buttons.push(btn);
    });
  } else {
    const distractors = pickDistractors(question);
    const options = shuffle([formatOption(question.enVariants), ...distractors]);
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ex-choice';
      btn.dataset.value = opt;
      btn.textContent = opt;
      btn.addEventListener('click', () => handleOptionClick(opt));
      buttons.push(btn);
    });
  }
  buttons.forEach((btn) => els.choices.appendChild(btn));
}

function showFeedback(isCorrect, question, selectedValue, correctValue) {
  const rationale =
    state.mode === MODE_GROUPS
      ? question.group === 'optimists'
        ? t('characterTraits.whyOptimist')
        : t('characterTraits.whyPesimist')
      : t('characterTraits.whyTranslate');
  els.feedback.dataset.tone = isCorrect ? 'right' : 'wrong';
  els.feedbackText.textContent = t(isCorrect ? 'common.correct' : 'characterTraits.wrong');
  const translation = state.mode === MODE_GROUPS ? formatOption(question.enVariants) : correctValue;
  els.translationLine.textContent = t('characterTraits.translationLine', {
    translation,
    why: rationale,
  });
  const optionButtons = els.choices.querySelectorAll('button');
  optionButtons.forEach((btn) => {
    const value = btn.dataset.value;
    const isCorrectOption =
      state.mode === MODE_GROUPS
        ? value === question.group
        : value.toLowerCase() === correctValue.toLowerCase();
    btn.disabled = true;
    if (isCorrectOption) {
      btn.classList.add('is-correct');
    } else if (value === selectedValue) {
      btn.classList.add('is-wrong');
    }
  });
}

function groupName(group) {
  const key = { optimists: 'optimist', pesimists: 'pesimist' }[group] ?? 'neutralOne';
  return t(`characterTraits.${key}`);
}

function showSummary() {
  els.questionArea.hidden = true;
  els.summaryArea.hidden = false;
  els.restartBtn.hidden = false;
  const percent = state.asked ? Math.round((state.correct / state.asked) * 100) : 0;
  els.summaryScore.textContent = t('characterTraits.summaryScore', {
    correct: state.correct,
    asked: state.asked,
    percent,
  });
  const verdict =
    percent >= 90
      ? t('characterTraits.great')
      : percent >= 60
        ? t('characterTraits.good')
        : t('characterTraits.practise');
  els.summaryVerdict.textContent = verdict;
  showReward({
    title: verdict,
    detail: t('characterTraits.rewardDetail', { percent }),
    icon: percent >= 90 ? '★' : '✓',
    tone: percent >= 90 ? 'success' : 'accent',
  });
  els.mistakesList.replaceChildren();
  if (!state.mistakes.length) {
    const ok = document.createElement('div');
    ok.className = 'alert alert-success mb-0';
    ok.textContent = t('characterTraits.noMistakes');
    els.mistakesList.appendChild(ok);
  } else {
    state.mistakes.forEach((item) => {
      const groupLabel = groupName(item.group);
      const row = document.createElement('div');
      row.className = 'list-group-item';
      const content = document.createElement('div');
      content.className = 'd-flex flex-column gap-1';

      const title = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = item.lv;
      title.append(strong, document.createTextNode(` — ${formatOption(item.enVariants)}`));

      const meta = document.createElement('div');
      meta.className = 'd-flex flex-wrap gap-2 small';
      if (groupLabel) {
        const groupBadge = document.createElement('span');
        groupBadge.className = 'badge bg-secondary-subtle text-secondary-emphasis';
        groupBadge.textContent = t('characterTraits.group', { group: groupLabel });
        meta.append(groupBadge);
      }
      if (item.notes) {
        const noteBadge = document.createElement('span');
        noteBadge.className = 'badge bg-light text-dark border';
        noteBadge.title = item.notes;
        noteBadge.textContent = t('characterTraits.note', { note: item.notes });
        meta.append(noteBadge);
      }

      const answers = document.createElement('div');
      answers.className = 'd-flex flex-wrap gap-2 small';
      const correctBadge = document.createElement('span');
      correctBadge.className = 'badge bg-success-subtle text-success-emphasis border';
      correctBadge.textContent = t('characterTraits.rightAnswer', {
        answer: state.mode === MODE_GROUPS ? groupName(item.group) : formatOption(item.enVariants),
      });
      const answerBadge = document.createElement('span');
      answerBadge.className = 'badge bg-danger-subtle text-danger-emphasis border';
      answerBadge.textContent = t('characterTraits.yourAnswer', {
        answer: state.mode === MODE_GROUPS ? groupName(item.selected) : item.selected,
      });
      answers.append(correctBadge, answerBadge);

      content.append(title, meta, answers);
      row.append(content);
      els.mistakesList.appendChild(row);
    });
  }
  els.questionProgress.textContent = t('characterTraits.summary');
  els.nextBtn.disabled = true;
  els.summaryArea.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function renderQuestion() {
  if (!state.questionPool.length) {
    els.questionText.textContent = t('characterTraits.noData');
    els.questionProgress.textContent = t('characterTraits.progress', { current: 0, total: 0 });
    return;
  }
  state.locked = false;
  els.summaryArea.hidden = true;
  els.restartBtn.hidden = true;
  els.questionArea.hidden = false;
  setFeedbackNeutral();
  const question = state.questionPool[state.questionIndex];
  els.questionText.textContent = question.lv;
  renderChoices(question);
  els.nextBtn.disabled = true;
  els.nextBtn.textContent = t('characterTraits.next');
  updateScoreBadges();
  renderGroupStats();
  els.questionText.focus({ preventScroll: true });
  revealInCard(els.questionText.parentElement);
}

function nextStep() {
  if (!els.summaryArea.hidden) return;
  if (state.questionIndex >= state.questionPool.length - 1) {
    showSummary();
  } else {
    state.questionIndex += 1;
    renderQuestion();
  }
}

function resetRound(mode) {
  state.mode = mode;
  setActiveModeButton(mode);
  state.questionIndex = 0;
  state.asked = 0;
  state.correct = 0;
  state.answers = [];
  state.mistakes = [];
  resetGroupStats();
}

function startRound(mode) {
  resetRound(mode);
  state.questionPool = formatQuestionPool(
    mode === MODE_GROUPS ? state.groupWords : state.allWords,
    mode,
  );
  renderQuestion();
  announce(t('characterTraits.newRound'));
}

/** Choosing a mode or restarting abandons the saved round; it is not activity. */
function chooseRound(mode) {
  startRound(mode);
  progress.mode = mode;
  progress.checkpoint = null;
  saveSnapshot?.(progress);
}

/** Continue the saved round at its first unanswered question, or deal a new one. */
function restore(saved) {
  progress = saved;
  state.lastResult = saved.lastResult;
  renderLastResult();
  const { checkpoint } = saved;
  const byId = new Map(state.allWords.map((word) => [word.id, word]));
  const pool = checkpoint?.itemIds.map((id) => byId.get(id));
  if (!pool || pool.includes(undefined)) {
    startRound(saved.mode);
    return;
  }
  resetRound(checkpoint.mode);
  state.questionPool = pool;
  checkpoint.answers.forEach((value, index) => scoreAnswer(pool[index], value));
  state.questionIndex = checkpoint.answers.length;
  renderQuestion();
}

/** Reveal the game without account progress when the data cannot be loaded. */
function showScreen() {
  mustId('ct-sync-status').hidden = true;
  mustId('ctScreen').hidden = false;
}

async function loadData() {
  showLoading(t('common.loadingExercise'));
  els.questionText.textContent = t('characterTraits.loading');
  setFeedbackNeutral();
  try {
    const parsed = await loadPersonalityWords();
    state.allWords = parsed;
    state.groupWords = parsed.filter(
      (item) => item.group === 'optimists' || item.group === 'pesimists',
    );
    Object.values(els.modeButtons).forEach((btn) => btn.removeAttribute('disabled'));
    renderLastResult();
    announce(t('characterTraits.ready'));
    saveSnapshot = connectExerciseProgress(GAME_ID, {
      status: mustId('ct-sync-status'),
      dialog: mustId('ct-sync-dialog'),
      compare: mustId('ct-sync-compare'),
      getScreen: () => mustId('ctScreen'),
      beforeCheck: panel.close,
      restore,
      readLegacy: readLegacyCharacterTraits,
      describeConflict: (local, cloud) =>
        t('sync.compareWords', {
          local: local.completedItemIds.length,
          cloud: cloud.completedItemIds.length,
        }),
    });
  } catch (err) {
    showScreen();
    console.error(err);
    els.questionText.textContent = t('common.loadError');
    const safeError =
      err instanceof Error ? err : new Error('Failed to load character traits data.');
    showFatalError(safeError);
  } finally {
    hideLoading();
  }
}

function init() {
  setActiveModeButton(state.mode);
  renderGroupStats();
  renderLastResult();
  els.modeButtons[MODE_GROUPS].addEventListener('click', () => {
    if (!state.allWords.length) return;
    chooseRound(MODE_GROUPS);
  });
  els.modeButtons[MODE_TRANSLATE].addEventListener('click', () => {
    if (!state.allWords.length) return;
    chooseRound(MODE_TRANSLATE);
  });
  els.nextBtn.addEventListener('click', nextStep);
  els.restartBtn.addEventListener('click', () => chooseRound(state.mode));
  loadData();
}

await loadLanguage();
init();
