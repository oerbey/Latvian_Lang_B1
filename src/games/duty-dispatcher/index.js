/**
 * duty-dispatcher/index.js — "Kas jādara kam?" (debitive mood game).
 * ====================================================================
 * Players assign duties to characters using the Latvian debitive mood
 * (jā- construction). A task is shown (e.g. "jāiztīra istaba") and
 * the player picks the correct dative-case role (e.g. "māmiņai").
 *
 * Architecture: data.js loads roles/tasks JSON, ui.js renders the grid,
 * handlers.js processes clicks. XP, streak and the unsolved tasks of the round
 * follow the account.
 */
import { mustId } from '../../lib/dom.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { loadRoles, loadStrings, loadTasks } from './data.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { dutyDispatcherProgress } from '../../lib/progress/duty-dispatcher.js';
import { readLegacyDutyDispatcher } from './legacy-progress.js';
import {
  applyStrings,
  clearRoleHighlights,
  disableRoles,
  markRole,
  renderRoles,
  setFeedback,
  setHint,
  updateMetrics,
  updateProgress,
} from './ui.js';
import { createHandlers } from './handlers.js';

const ROLES_PATH = 'data/duty-dispatcher/roles.json';
const TASKS_PATH = 'data/duty-dispatcher/tasks.json';
const GAME_NAME = 'duty-dispatcher';

const elements = {
  title: mustId('ddTitle'),
  instructions: mustId('ddInstructions'),
  intro: mustId('ddIntro'),
  task: mustId('ddTask'),
  question: mustId('ddQuestion'),
  label: mustId('ddLabel'),
  scenario: mustId('ddScenario'),
  dutyCard: mustId('ddDutyCard'),
  rolesGrid: mustId('ddRoles'),
  feedbackBox: mustId('ddFeedbackBox'),
  feedback: mustId('ddFeedback'),
  hint: mustId('ddHint'),
  score: mustId('ddScore'),
  streak: mustId('ddStreak'),
  start: mustId('ddStart'),
  next: mustId('ddNext'),
  restart: mustId('ddRestart'),
  progress: mustId('ddProgress'),
  progressBar: mustId('ddProgressBar'),
};

const state = {
  strings: {},
  roles: [],
  tasks: [],
  order: [],
  index: -1,
  score: 0,
  streak: 0,
  potential: 10,
  attempts: 0,
  readyForNext: false,
  started: false,
  progress: dutyDispatcherProgress.createDefault(),
  saveProgress: null,
};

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
    console.warn('Analytics dispatch failed', err);
  }
}

/** A restored round holds only unsolved tasks, so count the solved ones back in. */
function showPosition() {
  elements.intro.hidden = state.started;
  elements.task.hidden = !state.started;
  elements.restart.hidden = !state.started;
  const solved = state.order.length ? state.tasks.length - state.order.length : 0;
  updateProgress(elements, state.index + solved, state.tasks.length);
}

const handlers = createHandlers({
  state,
  elements,
  setFeedback: (message, tone) => setFeedback(elements, message, tone),
  setHint: (message) => setHint(elements, message),
  updateMetrics: () => updateMetrics(elements, state.strings, state.score, state.streak),
  updateProgress: showPosition,
  clearRoleHighlights: () => clearRoleHighlights(elements.rolesGrid),
  disableRoles: () => disableRoles(elements.rolesGrid),
  markRole: (roleId, status, dutyText) => markRole(elements.rolesGrid, roleId, status, dutyText),
  persistProgress: recordAnswer,
  showTask: () => {
    elements.scenario.focus({ preventScroll: true });
    revealInCard(elements.question);
  },
  showResult: () => revealInCard(elements.feedbackBox),
  dispatchAnalytics,
});

function recordAnswer(correct) {
  const { progress } = state;
  progress.xp = state.score;
  progress.streak = state.streak;
  progress.attempts = (progress.attempts ?? 0) + 1;
  progress.correct = (progress.correct ?? 0) + Number(correct);
  progress.lastPlayedAt = new Date().toISOString();
  const queue = state.order.slice(state.index + Number(correct)).map(({ id }) => id);
  progress.checkpoint = queue.length ? { queue, misses: correct ? 0 : state.attempts } : null;
  state.saveProgress(progress);
}

/** Reveal the board without account progress when the data cannot be loaded. */
function showScreen() {
  mustId('dd-sync-status').hidden = true;
  mustId('ddScreen').hidden = false;
}

/** Clear the board between accounts and before a round starts. */
function showIdle() {
  Object.assign(state, { order: [], index: -1, started: false, readyForNext: false });
  elements.scenario.textContent = '—';
  elements.dutyCard.textContent = '—';
  setFeedback(elements, '');
  setHint(elements, '');
  clearRoleHighlights(elements.rolesGrid);
  elements.next.disabled = true;
  elements.start.disabled = !state.tasks.length;
  showPosition();
}

function restore(saved) {
  state.progress = saved;
  state.score = saved.xp;
  state.streak = saved.streak;
  showIdle();
  const byId = new Map(state.tasks.map((task) => [task.id, task]));
  const queue = (saved.checkpoint?.queue ?? []).map((id) => byId.get(id)).filter(Boolean);
  if (queue.length) {
    handlers.startSession(queue);
    if (queue[0].id === saved.checkpoint.queue[0]) {
      state.attempts = saved.checkpoint.misses;
      // Earlier misses on this task still reduce its points.
      state.potential = Math.max(1, 10 - 3 * state.attempts);
    }
  }
  updateMetrics(elements, state.strings, state.score, state.streak);
}

async function bootstrap() {
  showLoading('Loading game data...');
  try {
    elements.start.disabled = true;
    elements.next.disabled = true;
    const panel = createExercisePanel('dd-panel');
    elements.dutyCard.addEventListener('dragstart', handlers.handleDragStart);
    elements.start.addEventListener('click', () => handlers.startSession());
    elements.restart.addEventListener('click', () => handlers.startSession());
    elements.next.addEventListener('click', () => {
      if (!state.readyForNext) return;
      elements.next.disabled = true;
      handlers.advance();
    });

    const strings = await loadStrings();
    state.strings = applyStrings(elements, strings);
    updateMetrics(elements, state.strings, state.score, state.streak);

    const [roles, tasks] = await Promise.all([loadRoles(ROLES_PATH), loadTasks(TASKS_PATH)]);
    state.roles = Array.isArray(roles) ? roles : [];
    state.tasks = Array.isArray(tasks) ? tasks : [];
    renderRoles(state.roles, elements, handlers);
    const hasTasks = state.tasks.length > 0;
    elements.start.disabled = !hasTasks;
    if (!hasTasks) {
      setFeedback(elements, 'Nav pieejamu uzdevumu.');
      showScreen();
      return;
    }
    state.saveProgress = connectExerciseProgress(GAME_NAME, {
      status: mustId('dd-sync-status'),
      dialog: mustId('dd-sync-dialog'),
      compare: mustId('dd-sync-compare'),
      getScreen: () => mustId('ddScreen'),
      beforeCheck: panel.close,
      restore,
      readLegacy: readLegacyDutyDispatcher,
      describeConflict: (local, cloud) => `Šajā pārlūkā ${local.xp} XP · Mākonī ${cloud.xp} XP`,
    });
  } catch (err) {
    console.error('Failed to initialize Duty Dispatcher', err);
    showScreen();
    setFeedback(elements, 'Neizdevās ielādēt datus.');
    const safeError = err instanceof Error ? err : new Error('Failed to load Duty Dispatcher.');
    showFatalError(safeError);
  } finally {
    hideLoading();
  }
}

bootstrap();
