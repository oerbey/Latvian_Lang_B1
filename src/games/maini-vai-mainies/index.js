/**
 * maini-vai-mainies/index.js — "Maini vai mainies?" reflexive verb game.
 * ========================================================================
 * A sentence-completion quiz where players choose between the reflexive
 * (-ies) and non-reflexive forms of Latvian verbs in context. An animated
 * avatar reflects the player's progress (neutral → thinking → happy).
 *
 * Mechanics:
 *   • Items loaded from data/maini-vai-mainies/items.json.
 *   • Two-button choice per round; instant feedback with hint text.
 *   • Score, streak and the unsolved sentences of the round follow the account.
 *   • Reward toasts at streak milestones.
 */
import { mustId } from '../../lib/dom.js';
import { assetUrl } from '../../lib/paths.js';
import { shuffle } from '../../lib/utils.js';
import { sanitizeText } from '../../lib/sanitize.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { mainiVaiMainiesProgress } from '../../lib/progress/maini-vai-mainies.js';
import { readLegacyMainiVaiMainies } from './legacy-progress.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { showReward } from '../../lib/reward.js';

const DATA_PATH = 'data/maini-vai-mainies/items.json';
const GAME_ID = 'maini-vai-mainies';
const GAME_NAME = 'maini-vai-mainies';
const AVATARS = {
  neutral: 'assets/img/maini-vai-mainies/avatars/avatar-neutral.svg',
  happy: 'assets/img/maini-vai-mainies/avatars/avatar-happy.svg',
  thinking: 'assets/img/maini-vai-mainies/avatars/avatar-thinking.svg',
};

const selectors = {
  title: mustId('mvmTitle'),
  instructions: mustId('mvmInstructions'),
  sentence: mustId('mvmSentence'),
  choiceA: mustId('mvmChoiceA'),
  choiceB: mustId('mvmChoiceB'),
  buttons: Array.from(document.querySelectorAll('.mvm-choice')),
  feedback: mustId('mvmFeedback'),
  hint: mustId('mvmHint'),
  score: mustId('mvmScore'),
  streak: mustId('mvmStreak'),
  start: mustId('mvmStart'),
  next: mustId('mvmNext'),
  live: mustId('mvmLive'),
  avatar: mustId('mvmAvatar'),
};

const state = {
  items: [],
  order: [],
  index: -1,
  progress: mainiVaiMainiesProgress.createDefault(),
  saveProgress: null,
  attempts: 0,
  readyForNext: false,
  started: false,
  strings: {},
};

function normalizeAnswer(value) {
  return sanitizeText(value).toLowerCase();
}

function recordAnswer(correct) {
  const { progress } = state;
  progress.attempts = (progress.attempts ?? 0) + 1;
  progress.correct = (progress.correct ?? 0) + Number(correct);
  progress.lastPlayedAt = new Date().toISOString();
  const queue = state.order.slice(state.index + Number(correct)).map(({ id }) => id);
  progress.checkpoint = queue.length ? { queue, misses: correct ? 0 : state.attempts } : null;
  state.saveProgress(progress);
}

function dispatchAnalytics(event, meta = {}) {
  try {
    window.dispatchEvent(
      new CustomEvent('llb1:track', {
        detail: {
          game: GAME_NAME,
          event,
          meta,
        },
      }),
    );
  } catch (err) {
    console.warn('Event dispatch failed', err);
  }
}

function setAvatar(mode) {
  const key = AVATARS[mode] ? mode : 'neutral';
  if (selectors.avatar) {
    selectors.avatar.src = assetUrl(AVATARS[key]);
  }
}

function setFeedback(message = '') {
  if (selectors.feedback) {
    selectors.feedback.textContent = message;
    if (!message) selectors.feedback.dataset.result = '';
  }
  if (selectors.live) {
    selectors.live.textContent = message;
  }
}

function setHint(message = '') {
  if (selectors.hint) {
    selectors.hint.textContent = message;
  }
}

function formatScore(value) {
  return `${state.strings.scoreLabel ?? 'Score'}: ${value}`;
}

function formatStreak(value) {
  return `${state.strings.streakLabel ?? 'Streak'}: ${value}`;
}

function updateMetrics() {
  if (selectors.score) {
    selectors.score.textContent = formatScore(state.progress.xp);
  }
  if (selectors.streak) {
    selectors.streak.textContent = formatStreak(state.progress.streak);
  }
}

function setButtonsDisabled(disabled) {
  selectors.buttons.forEach((btn) => {
    btn.disabled = disabled;
  });
}

function highlightSelection(button, correct) {
  selectors.buttons.forEach((btn) => {
    btn.classList.remove('mvm-choice--correct', 'mvm-choice--wrong', 'mvm-choice--muted');
    btn.classList.add('mvm-choice--muted');
  });
  if (!button) return;
  button.classList.remove('mvm-choice--muted');
  button.classList.add(correct ? 'mvm-choice--correct' : 'mvm-choice--wrong');
}

function currentItem() {
  if (state.index < 0 || state.index >= state.order.length) return null;
  return state.order[state.index];
}

function prepareNextItem() {
  const item = currentItem();
  if (!item) return;
  if (selectors.sentence) selectors.sentence.textContent = item.sentence ?? '';
  selectors.buttons.forEach((btn, idx) => {
    const choice = item.choices?.[idx] ?? '';
    btn.textContent = choice;
    btn.setAttribute('aria-label', choice);
  });
  state.attempts = 0;
  state.readyForNext = false;
  setButtonsDisabled(false);
  selectors.buttons.forEach((btn) => {
    btn.classList.remove('mvm-choice--correct', 'mvm-choice--wrong', 'mvm-choice--muted');
  });
  if (selectors.next) {
    selectors.next.disabled = true;
  }
  setAvatar('neutral');
  setFeedback('');
  setHint('');
  window.requestAnimationFrame(() => {
    // The first sentence appears on load, when scrolling would skip the title.
    selectors.buttons[0]?.focus({ preventScroll: true });
  });
}

function awardScore() {
  // Each miss on this sentence costs two points.
  const earned = Math.max(1, 5 - 2 * state.attempts);
  const { progress } = state;
  progress.xp += earned;
  progress.streak += 1;
  let bonus = 0;
  if (progress.streak % 5 === 0) {
    progress.xp += 10;
    bonus = 10;
    showReward({
      title: `Streak ${progress.streak}`,
      detail: 'Bonus unlocked',
      points: bonus,
      pointsLabel: 'xp',
      tone: 'success',
    });
  }
  recordAnswer(true);
  updateMetrics();
  return { earned, bonus };
}

function handleCorrect(button) {
  const item = currentItem();
  if (!item) return;
  highlightSelection(button, true);
  setButtonsDisabled(true);
  state.readyForNext = true;
  const { earned, bonus } = awardScore();
  const explainText = item.explain ? ` ${item.explain}` : '';
  const bonusText = bonus ? ` (+${bonus})` : '';
  setFeedback(
    `${state.strings.correct ?? 'Correct!'} +${earned}${bonusText}.${explainText}`.trim(),
  );
  selectors.feedback.dataset.result = 'correct';
  setHint('');
  setAvatar('happy');
  if (selectors.next) {
    selectors.next.disabled = false;
    selectors.next.focus();
  }
  dispatchAnalytics('correct', { itemId: item.id });
}

function handleWrong(button) {
  const item = currentItem();
  if (!item) return;
  state.progress.streak = 0;
  state.attempts += 1;
  recordAnswer(false);
  updateMetrics();
  highlightSelection(button, false);
  setAvatar('thinking');
  setFeedback(state.strings.wrong ?? 'Try again!');
  selectors.feedback.dataset.result = 'wrong';
  const hintLabel = state.strings.hintLabel ?? 'Hint';
  setHint(item.hint ? `${hintLabel}: ${item.hint}` : '');
  window.requestAnimationFrame(() => {
    button?.focus();
  });
  dispatchAnalytics('wrong', { itemId: item.id });
}

function advance() {
  state.index += 1;
  if (state.index >= state.order.length) {
    handleComplete();
    return;
  }
  prepareNextItem();
}

function handleComplete() {
  setButtonsDisabled(true);
  setAvatar('happy');
  setFeedback(state.strings.complete ?? 'Level complete!');
  setHint('');
  if (selectors.next) {
    selectors.next.disabled = true;
  }
  state.started = false;
  dispatchAnalytics('complete', {});
  showReward({
    title: state.strings.complete ?? 'Level complete!',
    detail: formatScore(state.progress.xp),
    icon: '★',
    tone: 'accent',
  });
}

function handleChoice(event) {
  const button = event.currentTarget;
  if (!button) return;
  if (!state.started || state.readyForNext) return;
  const idx = Number.parseInt(button.dataset.choice, 10);
  const item = currentItem();
  if (!item) return;
  const choice = item.choices?.[idx] ?? '';
  const correct = normalizeAnswer(choice) === normalizeAnswer(item.answer);
  if (correct) {
    handleCorrect(button);
  } else {
    handleWrong(button);
  }
}

function startSession(order = shuffle(state.items)) {
  if (!state.items.length) return;
  state.order = order;
  state.index = -1;
  state.started = true;
  state.readyForNext = false;
  dispatchAnalytics('start', {});
  advance();
}

function restore(saved) {
  state.progress = saved;
  const { checkpoint } = saved;
  const byId = new Map(state.items.map((item) => [item.id, item]));
  const queue = (checkpoint?.queue ?? []).map((id) => byId.get(id)).filter(Boolean);
  startSession(queue.length ? queue : undefined);
  if (queue[0] && queue[0].id === checkpoint.queue[0]) state.attempts = checkpoint.misses;
  updateMetrics();
}

function applyStrings(strings) {
  state.strings = {
    ...strings,
    scoreLabel: strings?.score ?? 'Score',
    streakLabel: strings?.streak ?? 'Streak',
    hintLabel: strings?.hint ?? 'Hint',
    correct: strings?.correct ?? 'Correct!',
    wrong: strings?.wrong ?? 'Try again!',
    complete: strings?.level_complete ?? 'Level complete!',
  };

  if (selectors.title && strings?.title) selectors.title.textContent = strings.title;
  if (selectors.instructions && strings?.instructions)
    selectors.instructions.textContent = strings.instructions;
  if (selectors.start && strings?.start) selectors.start.textContent = strings.start;
  if (selectors.next && strings?.next) selectors.next.textContent = strings.next;
  updateMetrics();
}

async function fetchJSON(path) {
  const url = assetUrl(path);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

async function loadStrings() {
  const htmlLang = document.documentElement?.lang?.split('-')?.[0]?.toLowerCase() || 'lv';
  const fallbackOrder = htmlLang === 'lv' ? ['lv', 'en'] : [htmlLang, 'lv', 'en'];
  for (const code of fallbackOrder) {
    try {
      const payload = await fetchJSON(`i18n/${code}.json`);
      if (payload?.mainiVaiMainies) return payload.mainiVaiMainies;
      throw new Error(`Missing mainiVaiMainies strings for ${code}`);
    } catch (err) {
      console.warn(`Missing strings for ${code}`, err);
    }
  }
  return {};
}

async function bootstrap() {
  showLoading('Loading game data...');
  try {
    selectors.start.disabled = true;
    setButtonsDisabled(true);

    selectors.buttons.forEach((btn) => btn.addEventListener('click', handleChoice));

    if (selectors.next) {
      selectors.next.addEventListener('click', () => {
        if (!state.started || !state.readyForNext) return;
        advance();
      });
    }

    if (selectors.start) {
      selectors.start.addEventListener('click', () => {
        startSession();
      });
    }

    const strings = await loadStrings();
    applyStrings(strings);

    const items = await fetchJSON(DATA_PATH);
    if (!Array.isArray(items)) {
      throw new Error('Dataset malformed');
    }
    state.items = items;
    selectors.start.disabled = false;
    selectors.start.hidden = true;
    state.saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('mvm-sync-status'),
      dialog: mustId('mvm-sync-dialog'),
      compare: mustId('mvm-sync-compare'),
      getScreen: () => document.querySelector('.mvm-app'),
      restore,
      readLegacy: readLegacyMainiVaiMainies,
      describeConflict: (local, cloud) => `Šajā pārlūkā ${local.xp} XP · Mākonī ${cloud.xp} XP`,
    });
  } catch (err) {
    console.error(err);
    document.getElementById('mvm-sync-status').hidden = true;
    document.querySelector('.mvm-app').hidden = false;
    setFeedback('Neizdevās ielādēt datus.');
    const safeError = err instanceof Error ? err : new Error('Failed to load game data.');
    showFatalError(safeError);
  } finally {
    hideLoading();
  }
}

bootstrap().catch((err) => {
  console.error('Failed to init game', err);
  const safeError = err instanceof Error ? err : new Error('Failed to load game data.');
  showFatalError(safeError);
  hideLoading();
});
