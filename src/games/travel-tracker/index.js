/**
 * travel-tracker/index.js — Travel Tracker (prefix navigation game).
 * ====================================================================
 * Players "drive" a bus through Latvia by choosing the verb form that fits each sentence.
 * An SVG map shows the bus moving along the route as right answers are given.
 *
 * Architecture:
 *   state.js   — Game state (level, route, score, seed-based RNG).
 *   loaders.js — Fetch route data, texts and the SVG map.
 *   ui.js      — DOM rendering (map, sentence, answers, feedback, score line).
 *   Score, seed and position follow the account.
 */
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel } from '../../lib/exercise-screen.js';
import { travelTrackerProgress } from '../../lib/progress/travel-tracker.js';
import { readLegacyTravelTracker } from './legacy-progress.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import {
  applySeed,
  clearSessionSeed,
  computeNextPosition,
  createState,
  getCurrentLevel,
  getCurrentRoute,
  readSessionSeed,
} from './state.js';
import { fetchJSON, loadMap, loadStrings } from './loaders.js';
import { createUI, getMultiplier, normalizeAnswer } from './ui.js';
import { showReward } from '../../lib/reward.js';

const GAME_ID = 'travel-tracker';
const MAP_PATH = 'assets/img/travel-tracker/latvia.svg';
const DATA_PATH = 'data/travel-tracker/routes.json';
/** The last of these reveals the answer. */
const ATTEMPTS_PER_ROUTE = 3;

const selectors = {
  startScreen: mustId('tt-start-screen'),
  playScreen: mustId('tt-play-screen'),
  mapInner: mustId('tt-map-inner'),
  bus: mustId('tt-bus'),
  routeLayer: mustId('tt-route'),
  gap: mustId('tt-gap'),
  hint: mustId('tt-hint'),
  feedback: mustId('tt-feedback'),
  feedbackTitle: mustId('tt-feedback-message'),
  typing: /** @type {HTMLDetailsElement} */ (mustId('tt-typing')),
  input: /** @type {HTMLInputElement} */ (mustId('tt-input')),
  check: /** @type {HTMLButtonElement} */ (mustId('checkBtn')),
  next: /** @type {HTMLButtonElement} */ (mustId('tt-next')),
  start: mustId('tt-start'),
  restart: /** @type {HTMLButtonElement} */ (mustId('tt-restart')),
  choices: mustId('tt-choices'),
  round: mustId('tt-round'),
  score: mustId('tt-score'),
  streak: mustId('tt-streak'),
  multiplier: mustId('tt-multiplier'),
  routeMeta: mustId('tt-route-meta'),
  progress: /** @type {HTMLProgressElement} */ (mustId('tt-progress')),
};

const state = createState();
const panel = createExercisePanel('tt-panel');

let strings = {};
let map = null;
let progress = travelTrackerProgress.createDefault();
let saveSnapshot = null;

function setI18nLoading(isLoading) {
  document.body.classList.toggle('i18n-loading', isLoading);
}

const ui = createUI({
  selectors,
  state,
  getStrings: () => strings,
  getMap: () => map,
});

function dispatchTrack(event, meta = {}) {
  const detail = { game: 'travel-tracker', event, meta };
  window.dispatchEvent(new CustomEvent('llb1:track', { detail }));
}

/** Save the score and where to resume; only an answer counts as activity. */
function saveProgress(position = state) {
  progress.score = state.score;
  progress.streak = state.streak;
  progress.bestScore = Math.max(progress.bestScore, state.score);
  progress.checkpoint = {
    seed: state.seed,
    levelIndex: position.levelIndex,
    routeIndex: position.routeIndex,
  };
  saveSnapshot?.(progress);
}

function recordAnswer(correct, position) {
  progress.attempts = (progress.attempts ?? 0) + 1;
  progress.correct = (progress.correct ?? 0) + Number(correct);
  progress.lastPlayedAt = new Date().toISOString();
  saveProgress(position);
}

/** Show the saved route, or wait for Start when the account has none. */
function restore(saved) {
  progress = saved;
  const { checkpoint } = saved;
  applySeed(state, checkpoint?.seed ?? readSessionSeed());
  const levelIndex = Math.min(checkpoint?.levelIndex ?? 0, Math.max(0, state.levels.length - 1));
  const lastRoute = Math.max(0, (state.levels[levelIndex]?.routes.length ?? 1) - 1);
  state.levelIndex = levelIndex;
  state.routeIndex = Math.min(checkpoint?.routeIndex ?? 0, lastRoute);
  state.score = saved.score;
  state.streak = saved.streak;
  state.started = Boolean(checkpoint);
  presentRoute();
}

/** @param {{ focus?: boolean }} [options] focus moves to the sentence after the learner's own step */
function presentRoute({ focus = false } = {}) {
  const route = getCurrentRoute(state);
  state.attempts = 0;
  state.routeCompleted = false;
  selectors.input.value = '';
  ui.showFeedback({ title: '' });
  ui.showSentence(route);
  ui.showChoices(route, answer);
  ui.updateScoreboard();
  ui.updateControls();
  ui.cancelAnimation();
  ui.drawRoute(route);
  const from = map.cityCoords.get(route?.from);
  if (from) ui.moveBusTo(from);
  ui.showScreen({ focus });
}

function answer(guess) {
  const route = getCurrentRoute(state);
  if (!state.started || state.routeCompleted || !route) return;
  const right = route.answers.find((form) => normalizeAnswer(form) === normalizeAnswer(guess));
  if (right) onCorrect(route, right);
  else onWrong(route, guess);
}

function onCorrect(route, form) {
  state.streak += 1;
  const multiplier = getMultiplier(state.streak);
  state.score += 10 * multiplier;
  if (state.streak % 5 === 0) {
    showReward({
      title: strings.streakTitle.replace('{count}', String(state.streak)),
      detail: strings.streakDetail,
      tone: 'success',
    });
  }
  // In a sentence with one gap every listed form is right, so name the others too.
  const others = route.gap.split('____').length > 2 ? [] : route.answers.filter((a) => a !== form);
  finishRoute(route, form, {
    title: strings.correct,
    detail: [others.length ? `${strings.alsoRight}: ${others.join(', ')}.` : '', route.explain]
      .filter(Boolean)
      .join(' '),
    tone: 'right',
  });
  const from = map.cityCoords.get(route.from);
  const to = map.cityCoords.get(route.to);
  if (from && to) ui.animateBus(from, to);
  recordAnswer(true, computeNextPosition(state));
  dispatchTrack('correct', {
    levelId: getCurrentLevel(state)?.id ?? null,
    from: route.from,
    to: route.to,
    multiplier,
  });
}

function onWrong(route, guess) {
  state.attempts += 1;
  state.streak = 0;
  const autoRevealed = state.attempts >= ATTEMPTS_PER_ROUTE;
  ui.rejectChoice(guess);
  if (autoRevealed) {
    const form = route.answers[0];
    finishRoute(route, form, {
      title: `${strings.answerLabel}: ${form}`,
      detail: route.explain,
      tone: 'wrong',
    });
  } else {
    ui.showFeedback({ title: strings.wrong, detail: route.hint, tone: 'wrong' });
    ui.updateScoreboard();
    ui.updateControls();
  }
  recordAnswer(false, autoRevealed ? computeNextPosition(state) : state);
  dispatchTrack('wrong', {
    levelId: getCurrentLevel(state)?.id ?? null,
    from: route.from,
    to: route.to,
    attempts: state.attempts,
    autoRevealed,
  });
}

function finishRoute(route, form, feedback) {
  state.routeCompleted = true;
  ui.completeRoute(route, form);
  ui.updateScoreboard();
  ui.updateControls();
  selectors.next.focus({ preventScroll: true });
  ui.showFeedback(feedback);
}

function advanceRoute() {
  if (!state.started || !state.routeCompleted) return;
  const level = getCurrentLevel(state);
  const position = computeNextPosition(state);
  const completedLevel = position.routeIndex === 0;
  Object.assign(state, position);
  presentRoute({ focus: true });
  if (!completedLevel) return;
  dispatchTrack('levelComplete', { levelId: level.id, title: level.title });
  showReward({ title: strings.level_complete, detail: level.title || '', tone: 'accent' });
}

function handleStart() {
  state.started = true;
  presentRoute({ focus: true });
  dispatchTrack('start', { levelId: getCurrentLevel(state)?.id ?? null });
}

function handleRestart() {
  panel.close();
  clearSessionSeed();
  applySeed(state, null);
  state.levelIndex = 0;
  state.routeIndex = 0;
  state.score = 0;
  state.streak = 0;
  presentRoute({ focus: true });
  saveProgress();
  dispatchTrack('reshuffle', { seed: state.seed, started: true });
}

function checkTyped() {
  if (normalizeAnswer(selectors.input.value) !== '') answer(selectors.input.value);
}

function handleShortcut(event) {
  const target = /** @type {HTMLElement} */ (event.target);
  if (!state.started || selectors.playScreen.closest('[hidden]') || panel.isOpen()) return;
  if (event.ctrlKey || event.metaKey || event.altKey || target.closest('input, dialog')) return;
  if (/^[1-9]$/.test(event.key))
    /** @type {HTMLButtonElement | null} */ (
      selectors.choices.querySelector(`[data-key="${event.key}"]`)
    )?.click();
}

function bindEvents() {
  selectors.start.addEventListener('click', handleStart);
  selectors.next.addEventListener('click', advanceRoute);
  selectors.restart.addEventListener('click', handleRestart);
  selectors.check.addEventListener('click', checkTyped);
  selectors.input.addEventListener('input', ui.updateControls);
  selectors.input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    checkTyped();
  });
  document.addEventListener('keydown', handleShortcut);
}

function applyStrings() {
  document.querySelectorAll('[data-i18n-key]').forEach((node) => {
    const element = /** @type {HTMLElement} */ (node);
    const text = strings[element.dataset.i18nKey];
    if (text) element.textContent = text;
  });
}

/** Reveal the game without account progress when the data cannot be loaded. */
function showScreen() {
  mustId('tt-sync-status').hidden = true;
  mustId('ttScreen').hidden = false;
}

async function init() {
  showLoading('Ielādē maršrutus…');
  setI18nLoading(true);
  // Typing needs a keyboard on screen, so a phone offers it one tap away.
  selectors.typing.open = window.matchMedia('(min-width: 768px)').matches;
  try {
    const [{ data: loadedStrings }, routes] = await Promise.all([
      loadStrings(document.documentElement.lang || 'lv'),
      fetchJSON(DATA_PATH),
    ]);
    strings = loadedStrings;
    applyStrings();
    setI18nLoading(false);

    state.originalLevels = routes?.levels ?? [];
    map = await loadMap(selectors, MAP_PATH);
    bindEvents();
    if (!state.originalLevels.length) {
      restore(progress);
      showScreen();
      return;
    }
    saveSnapshot = connectExerciseProgress(GAME_ID, {
      status: mustId('tt-sync-status'),
      dialog: mustId('tt-sync-dialog'),
      compare: mustId('tt-sync-compare'),
      getScreen: () => mustId('ttScreen'),
      beforeCheck: panel.close,
      restore,
      readLegacy: readLegacyTravelTracker,
      describeConflict: (local, cloud) =>
        `Šajā pārlūkā ${local.score} p. (rekords ${local.bestScore}) · ` +
        `Mākonī ${cloud.score} p. (rekords ${cloud.bestScore})`,
    });
  } catch (err) {
    console.error('Failed to boot Travel Tracker', err);
    showFatalError(new Error('Neizdevās ielādēt spēli. Pārlādē lapu un mēģini vēlreiz.'));
    setI18nLoading(false);
  } finally {
    hideLoading();
  }
}

init();
