/**
 * decl6-detective/index.js — "Kas ir manā mājā?" (6th-declension detective).
 * ============================================================================
 * Each case is a sentence with a gap. The learner first finds the room where it
 * happens on a small house map, then picks the right 6th-declension form.
 *
 * Mechanics:
 *   • Rooms are buttons in a 4×3 map; arrow / WASD keys move between them.
 *   • Hearts (MAX_HEARTS) track lives; a 3-minute timer adds pressure and stops
 *     while the instructions are open.
 *   • XP, best streak, best round score and answer totals follow the account.
 *     Every visit starts a fresh investigation.
 */
import { mustId, on } from '../../lib/dom.js';
import { shuffle } from '../../lib/utils.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { loadItems } from './data.js';
import { explainCase, explainForm, nameTarget } from './why.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { decl6DetectiveProgress } from '../../lib/progress/decl6-detective.js';
import { readLegacyDecl6Detective } from './legacy-progress.js';
import { loadLanguage, protectRound, t } from '../../lib/i18n.js';

(async () => {
  const DATA_PATH = 'data/decl6-detective/items.json';
  const ROUND_TARGET = 8;
  const MAX_HEARTS = 3;
  const TOTAL_TIME_MS = 3 * 60 * 1000;
  const LOW_TIME_MS = 30 * 1000;
  const MOVE_KEYS = {
    arrowup: { dx: 0, dy: -1 },
    w: { dx: 0, dy: -1 },
    arrowdown: { dx: 0, dy: 1 },
    s: { dx: 0, dy: 1 },
    arrowleft: { dx: -1, dy: 0 },
    a: { dx: -1, dy: 0 },
    arrowright: { dx: 1, dy: 0 },
    d: { dx: 1, dy: 0 },
  };

  const SCENE_GRID = [
    ['virtuve', 'viesistaba', 'koridors', 'karte'],
    ['pirts', 'klēts', 'kūts', 'pagalms'],
    ['telts', 'parks', 'pludmale', null],
  ];

  const SCENE_META = {
    virtuve: { label: 'Virtuve', emoji: '🍲', color: '#f97316' },
    viesistaba: { label: 'Viesistaba', emoji: '🛋️', color: '#f59e0b' },
    koridors: { label: 'Koridors', emoji: '🚪', color: '#0ea5e9' },
    karte: { label: 'Karte', emoji: '🗺️', color: '#14b8a6' },
    pirts: { label: 'Pirts', emoji: '🧖', color: '#ef4444' },
    klēts: { label: 'Klēts', emoji: '🌾', color: '#84cc16' },
    kūts: { label: 'Kūts', emoji: '🐄', color: '#facc15' },
    pagalms: { label: 'Pagalms', emoji: '🏡', color: '#22c55e' },
    telts: { label: 'Telts', emoji: '⛺', color: '#8b5cf6' },
    parks: { label: 'Parks', emoji: '🌳', color: '#15803d' },
    pludmale: { label: 'Pludmale', emoji: '🏖️', color: '#06b6d4' },
  };

  const nodes = {
    stage: mustId('decl6-stage'),
    syncStatus: mustId('decl6-sync-status'),
    overlay: mustId('decl6-overlay'),
    overlayTitle: mustId('decl6-overlay-title'),
    overlayBody: mustId('decl6-overlay-body'),
    steps: mustId('decl6-steps'),
    start: mustId('decl6-start'),
    caseCard: mustId('decl6-case-card'),
    step: mustId('decl6-step'),
    rooms: mustId('decl6-rooms'),
    score: mustId('decl6-score'),
    streak: mustId('decl6-streak'),
    best: mustId('decl6-best'),
    hearts: mustId('decl6-hearts'),
    heartsChip: mustId('decl6-hearts-chip'),
    timer: mustId('decl6-timer'),
    timerChip: mustId('decl6-timer-chip'),
    progress: mustId('decl6-progress'),
    solved: mustId('decl6-solved'),
    xp: mustId('decl6-total-xp'),
    round: mustId('decl6-round'),
    prompt: mustId('decl6-prompt'),
    case: mustId('decl6-case'),
    hint: mustId('decl6-hint'),
    next: mustId('decl6-next'),
    options: mustId('decl6-options'),
    feedback: mustId('decl6-feedback'),
    feedbackText: mustId('decl6-feedback-text'),
    explain: mustId('decl6-explain'),
    restart: mustId('decl6-restart'),
  };

  const panel = createExercisePanel('decl6-panel');

  const state = {
    mode: 'loading',
    items: [],
    currentItem: null,
    currentOptions: [],
    disabledOptions: new Set(),
    searchedScenes: new Set(),
    usedIds: new Set(),
    score: 0,
    streak: 0,
    bestStreak: 0,
    hearts: MAX_HEARTS,
    solved: 0,
    round: 0,
    timeLeftMs: TOTAL_TIME_MS,
    totalXp: 0,
    progress: decl6DetectiveProgress.createDefault(),
    saveProgress: null,
    sceneUnlocked: false,
    caseSolved: false,
    feedback: '',
    lastFrameAt: 0,
  };

  function formatTime(totalMs) {
    const wholeSeconds = Math.max(0, Math.ceil(totalMs / 1000));
    const minutes = Math.floor(wholeSeconds / 60)
      .toString()
      .padStart(2, '0');
    const seconds = (wholeSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  /** Block play and stop the clock behind the account check, a save conflict or the panel. */
  function canPlay() {
    return !nodes.stage.hidden && !nodes.stage.inert && !panel.isOpen();
  }

  function save() {
    state.progress = {
      ...state.progress,
      xp: state.totalXp,
      bestStreak: state.bestStreak,
    };
    state.saveProgress(state.progress);
  }

  function recordAnswer(correct) {
    state.progress = {
      ...state.progress,
      attempts: (state.progress.attempts ?? 0) + 1,
      correct: (state.progress.correct ?? 0) + Number(correct),
      lastPlayedAt: new Date().toISOString(),
    };
    save();
  }

  // Only a finished round counts towards the best score.
  function recordRoundScore() {
    if (state.score <= state.progress.bestScore) return;
    state.progress = { ...state.progress, bestScore: state.score };
    save();
  }

  function emptyRound() {
    return {
      currentItem: null,
      currentOptions: [],
      disabledOptions: new Set(),
      searchedScenes: new Set(),
      usedIds: new Set(),
      score: 0,
      streak: 0,
      hearts: MAX_HEARTS,
      solved: 0,
      round: 0,
      timeLeftMs: TOTAL_TIME_MS,
      sceneUnlocked: false,
      caseSolved: false,
    };
  }

  function restore(progress) {
    Object.assign(state, emptyRound(), {
      mode: 'menu',
      progress,
      totalXp: progress.xp,
      bestStreak: progress.bestStreak,
    });
    setFeedback('');
    render();
  }

  /** @param {'right' | 'wrong' | ''} [tone] Without a tone the text is a plain note. */
  function setFeedback(message, tone = '', explain = '') {
    state.feedback = message;
    nodes.feedbackText.textContent = message;
    nodes.explain.textContent = explain;
    if (tone) nodes.feedback.dataset.tone = tone;
    else delete nodes.feedback.dataset.tone;
  }

  function ensurePlayableOptions(item) {
    const unique = Array.from(new Set([...(item.options || []), item.answer]));
    while (unique.length < 4) {
      unique.push(item.answer);
    }
    const shuffled = shuffle(unique);
    const candidate = shuffled.slice(0, 4);
    if (candidate.includes(item.answer)) return candidate;
    candidate[candidate.length - 1] = item.answer;
    return candidate;
  }

  function pickNextItem() {
    let available = state.items.filter((item) => !state.usedIds.has(item.id));
    if (!available.length) {
      state.usedIds.clear();
      available = state.items.slice();
    }
    const [next] = shuffle(available);
    if (!next) return null;
    state.usedIds.add(next.id);
    return next;
  }

  function finish(mode, reason = '') {
    state.mode = mode;
    state.caseSolved = true;
    setFeedback(reason);
    recordRoundScore();
    render();
    nodes.overlayTitle.focus({ preventScroll: true });
    revealInCard(nodes.overlay);
  }

  function applyPenalty(timeMs, message, explain = '') {
    state.hearts = Math.max(0, state.hearts - 1);
    state.timeLeftMs = Math.max(0, state.timeLeftMs - timeMs);
    state.streak = 0;
    if (!state.hearts) {
      finish('gameover', t('decl6Detective.noLives'));
      return;
    }
    if (!state.timeLeftMs) {
      finish('gameover', t('decl6Detective.noTime'));
      return;
    }
    setFeedback(message, 'wrong', explain);
    render();
    revealInCard(nodes.feedback);
  }

  function loadNextCase() {
    if (state.solved >= ROUND_TARGET) {
      finish('victory');
      return;
    }

    const item = pickNextItem();
    if (!item) {
      finish('gameover', t('decl6Detective.noTasks'));
      return;
    }

    Object.assign(state, {
      round: state.solved + 1,
      currentItem: item,
      currentOptions: ensurePlayableOptions(item),
      disabledOptions: new Set(),
      searchedScenes: new Set(),
      sceneUnlocked: false,
      caseSolved: false,
    });
    setFeedback('');
    render();
    nodes.prompt.focus({ preventScroll: true });
    revealInCard(nodes.caseCard.querySelector('.ex-question'));
  }

  function startSession() {
    Object.assign(state, emptyRound(), { mode: 'playing', lastFrameAt: performance.now() });
    loadNextCase();
  }

  function searchRoom(scene) {
    if (state.mode !== 'playing' || state.sceneUnlocked || state.searchedScenes.has(scene)) return;
    const { label } = SCENE_META[scene];
    if (scene === state.currentItem.scene) {
      state.sceneUnlocked = true;
      setFeedback(t('decl6Detective.found', { room: label }));
      render();
      nodes.options.querySelector('button').focus({ preventScroll: true });
      revealInCard(nodes.options);
      return;
    }
    state.searchedScenes.add(scene);
    applyPenalty(8000, t('decl6Detective.wrongRoom', { room: label }));
  }

  function handleOptionPick(option) {
    if (state.mode !== 'playing' || !state.sceneUnlocked || state.caseSolved) return;
    if (state.disabledOptions.has(option)) return;

    // Length marks tell the cases apart (krāsni and krāsnī), so only the exact form counts.
    if (option !== state.currentItem.answer) {
      state.disabledOptions.add(option);
      state.streak = 0;
      recordAnswer(false);
      applyPenalty(
        5000,
        t('decl6Detective.wrongForm', { form: option }),
        explainForm(state.currentItem, option),
      );
      return;
    }

    const speedBonus = Math.max(0, Math.floor(state.timeLeftMs / 15000));
    const streakBonus = Math.min(state.streak, 5);
    const points = 12 + speedBonus + streakBonus;

    state.score += points;
    state.totalXp += points;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.solved += 1;
    state.caseSolved = true;

    setFeedback(
      t('decl6Detective.right', { answer: state.currentItem.answer, points }),
      'right',
      explainCase(state.currentItem),
    );
    recordAnswer(true);
    render();
    nodes.next.focus({ preventScroll: true });
    revealInCard(nodes.feedback);
  }

  function buildRooms() {
    SCENE_GRID.flat()
      .filter(Boolean)
      .forEach((scene) => {
        const { label, emoji, color } = SCENE_META[scene];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ex-choice decl6-room';
        button.dataset.scene = scene;
        button.style.setProperty('--decl6-room', color);
        const icon = document.createElement('span');
        icon.className = 'decl6-room__icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = emoji;
        button.append(icon, label);
        button.addEventListener('click', () => searchRoom(scene));
        nodes.rooms.append(button);
      });
  }

  function moveBetweenRooms(dx, dy) {
    const focused = document.activeElement?.closest?.('.decl6-room');
    if (!focused) {
      nodes.rooms.querySelector('button:not(:disabled)')?.focus();
      return;
    }
    let row = SCENE_GRID.findIndex((scenes) => scenes.includes(focused.dataset.scene));
    let col = SCENE_GRID[row].indexOf(focused.dataset.scene);
    // Step over rooms that were already searched.
    while (SCENE_GRID[(row += dy)]?.[(col += dx)] !== undefined) {
      const room = nodes.rooms.querySelector(`[data-scene="${SCENE_GRID[row][col]}"]`);
      if (room && !room.disabled) {
        room.focus();
        return;
      }
    }
  }

  function renderOptions() {
    // Rebuilt only for a new case, so a wrong pick keeps the keyboard focus in the group.
    if (nodes.options.dataset.item !== state.currentItem.id) {
      nodes.options.dataset.item = state.currentItem.id;
      nodes.options.replaceChildren(
        ...state.currentOptions.map((option, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'ex-choice';
          button.dataset.option = option;
          button.dataset.key = String(index + 1);
          button.textContent = option;
          button.addEventListener('click', () => handleOptionPick(option));
          return button;
        }),
      );
    }
    nodes.options.querySelectorAll('button').forEach((button) => {
      const { option } = button.dataset;
      const missed = state.disabledOptions.has(option);
      button.disabled = state.caseSolved || missed;
      button.classList.toggle('is-wrong', missed);
      button.classList.toggle(
        'is-correct',
        state.caseSolved && option === state.currentItem.answer,
      );
    });
  }

  function renderOverlay() {
    const summary = t('decl6Detective.summary', { solved: state.solved, score: state.score });
    const texts = {
      menu: [t('decl6Detective.startTitle'), '', t('decl6Detective.start')],
      victory: [t('decl6Detective.closed'), summary, t('common.playAgain')],
      gameover: [
        t('decl6Detective.stopped'),
        `${state.feedback} ${summary}`,
        t('decl6Detective.retry'),
      ],
    };
    const [title, body, action] = texts[state.mode] ?? texts.menu;
    nodes.overlayTitle.textContent = title;
    nodes.overlayBody.textContent = body;
    nodes.overlayBody.hidden = !body;
    nodes.steps.hidden = Boolean(body);
    nodes.start.textContent = action;
  }

  function renderTimer() {
    nodes.timer.textContent = formatTime(state.timeLeftMs);
    nodes.timerChip.classList.toggle('ex-chip--warn', state.timeLeftMs <= LOW_TIME_MS);
  }

  function render() {
    const playing = state.mode === 'playing';
    nodes.overlay.hidden = playing;
    nodes.caseCard.hidden = !playing;
    nodes.restart.hidden = !playing;

    nodes.round.textContent = t('decl6Detective.round', {
      current: state.round,
      total: ROUND_TARGET,
    });
    nodes.progress.value = state.solved;
    nodes.score.textContent = String(state.score);
    nodes.hearts.textContent = String(state.hearts);
    nodes.heartsChip.classList.toggle('ex-chip--warn', state.hearts === 1);
    nodes.streak.textContent = String(state.streak);
    nodes.best.textContent = String(state.bestStreak);
    nodes.solved.textContent = `${state.solved}/${ROUND_TARGET}`;
    nodes.xp.textContent = String(state.totalXp);
    renderTimer();

    if (!playing) {
      renderOverlay();
      return;
    }

    nodes.step.textContent = state.sceneUnlocked
      ? t('decl6Detective.inRoom', { room: SCENE_META[state.currentItem.scene].label })
      : t('decl6Detective.where');
    nodes.prompt.textContent = state.currentItem.prompt;
    nodes.case.textContent = nameTarget(state.currentItem);
    nodes.hint.textContent = explainCase(state.currentItem);
    nodes.rooms.hidden = state.sceneUnlocked;
    nodes.rooms.querySelectorAll('button').forEach((button) => {
      const searched = state.searchedScenes.has(button.dataset.scene);
      button.disabled = searched;
      button.classList.toggle('is-wrong', searched);
    });
    nodes.options.hidden = !state.sceneUnlocked;
    renderOptions();
    nodes.next.disabled = !state.caseSolved;
    nodes.next.textContent =
      state.solved >= ROUND_TARGET ? t('common.finish') : t('decl6Detective.next');
  }

  function update(ms) {
    if (state.mode !== 'playing' || !canPlay()) return;
    state.timeLeftMs = Math.max(0, state.timeLeftMs - ms);
    renderTimer();
    if (!state.timeLeftMs) finish('gameover', t('decl6Detective.noTime'));
  }

  function loop(now) {
    // A hidden tab gets no frames, so a long gap must not count as playing time.
    const elapsed = Math.min(80, now - (state.lastFrameAt || now));
    state.lastFrameAt = now;
    update(elapsed);
    requestAnimationFrame(loop);
  }

  function renderGameToText() {
    return JSON.stringify({
      mode: state.mode,
      stats: {
        score: state.score,
        streak: state.streak,
        bestStreak: state.bestStreak,
        hearts: state.hearts,
        solved: state.solved,
        target: ROUND_TARGET,
        timeLeftMs: Math.round(state.timeLeftMs),
        totalXp: state.totalXp,
      },
      clue: state.currentItem
        ? {
            id: state.currentItem.id,
            prompt: state.currentItem.prompt,
            case: state.currentItem.case,
            hint: explainCase(state.currentItem),
            scene: state.currentItem.scene,
            options: state.currentOptions,
            expectedAnswer: state.currentItem.answer,
            sceneUnlocked: state.sceneUnlocked,
            caseSolved: state.caseSolved,
          }
        : null,
      rooms: SCENE_GRID.flat().filter(Boolean),
      feedback: state.feedback,
    });
  }

  function handleKeydown(event) {
    if (!canPlay() || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target?.closest?.('dialog, input, textarea')) return;
    const key = event.key.toLowerCase();

    if (state.mode !== 'playing') {
      // Buttons and links keep their own Enter.
      if (key !== 'enter' || nodes.start.disabled || event.target?.closest?.('a, button')) return;
      event.preventDefault();
      startSession();
      return;
    }

    if (Object.hasOwn(MOVE_KEYS, key) && !state.sceneUnlocked) {
      event.preventDefault();
      moveBetweenRooms(MOVE_KEYS[key].dx, MOVE_KEYS[key].dy);
    } else if (key === 'n' && state.caseSolved) {
      event.preventDefault();
      loadNextCase();
    } else if (/^[1-4]$/.test(key) && state.sceneUnlocked) {
      event.preventDefault();
      handleOptionPick(state.currentOptions[Number(key) - 1]);
    }
  }

  function attachEvents() {
    on(nodes.start, 'click', startSession);
    on(nodes.restart, 'click', startSession);
    on(nodes.next, 'click', () => {
      if (state.mode === 'playing' && state.caseSolved) loadNextCase();
    });
    on(document, 'keydown', handleKeydown);
  }

  async function init() {
    showLoading(t('common.loadingExercise'));

    try {
      const items = await loadItems(DATA_PATH);
      state.items = (Array.isArray(items) ? items : []).filter(
        (item) =>
          Object.hasOwn(SCENE_META, item.scene) &&
          typeof item.answer === 'string' &&
          item.answer.trim(),
      );

      if (state.items.length < 4) {
        throw new Error('Not enough playable items for decl6 detective game');
      }

      state.mode = 'menu';
      buildRooms();
      attachEvents();
      nodes.start.disabled = false;
      nodes.start.dataset.ready = 'true';
      render();
      requestAnimationFrame(loop);

      state.saveProgress = connectExerciseProgress('decl6-detective', {
        status: nodes.syncStatus,
        dialog: mustId('decl6-sync-dialog'),
        compare: mustId('decl6-sync-compare'),
        getScreen: () => nodes.stage,
        beforeCheck: panel.close,
        restore,
        readLegacy: readLegacyDecl6Detective,
      });

      window.render_game_to_text = renderGameToText;
      window.advanceTime = (ms) => update(Math.max(0, Number(ms) || 0));
    } catch (error) {
      console.error(error);
      nodes.syncStatus.hidden = true;
      nodes.stage.hidden = false;
      const safeError = error instanceof Error ? error : new Error('Failed to initialize game');
      showFatalError(safeError);
    } finally {
      hideLoading();
    }
  }

  await loadLanguage();
  protectRound(() => state.mode === 'playing');
  init();
})();
