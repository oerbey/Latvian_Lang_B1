/**
 * conjugation-sprint/index.js — Conjugation Sprint game entry point.
 * ===================================================================
 * A rapid-fire quiz where players conjugate Latvian verbs across three tenses
 * (tagadne, pagātne, nākotne) and the conditional (vēlējuma izteiksme).
 * Supports timed and untimed modes.
 *
 * Key features:
 *   • Loads verb data from words-data.js and builds a prompt pool via logic.js.
 *   • Displays a pronoun + infinitive prompt and multiple-choice options.
 *   • Tracks score, streak, best score, and syncs progress through the shared account.
 *   • Timed mode (ROUND_DURATION_MS = 8 s) with a countdown bar.
 *   • Reward toasts for streaks and high scores via reward.js.
 */
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { loadWords } from '../../lib/words-data.js';
import { showReward } from '../../lib/reward.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import {
  conjugationSprintProgress,
  SPRINT_TENSE_MODES,
} from '../../lib/progress/conjugation-sprint.js';
import { rememberAnswer } from '../../lib/progress/recent-answers.js';
import { formId } from '../../lib/review-memory.js';
import { readLegacyConjugationSprint } from './legacy-progress.js';
import {
  CONJUGATION_SPRINT_CONSTANTS,
  buildOptions,
  buildPromptPool,
  calculateScoreDelta,
  explainMistake,
  normalizePaceMode,
} from './logic.js';
import { loadLanguage, protectRound, t } from '../../lib/i18n.js';

await loadLanguage();

(() => {
  const { PRONOUNS, SLOT_BY_PRONOUN } = CONJUGATION_SPRINT_CONSTANTS;
  const GAME_ID = 'conjugation-sprint';
  const MAX_ROUNDS = 20;
  const ROUND_DURATION_MS = 8000;
  const ADVANCE_DELAY_MS = 760;

  let verbs = [];
  let promptPool = [];
  /** Every tense, also those that are not practised: a wrong answer can come from any of them. */
  let allPrompts = [];
  let promptDeck = [];
  let current = null;

  let score = 0;
  let streak = 0;
  let answeredRounds = 0;
  let lock = false;

  let progress = conjugationSprintProgress.createDefault();
  let saveProgress;

  let tenseMode = 'random';
  let paceMode = 'untimed';
  let awaitingTimedStart = false;

  let roundTimerId = null;
  let advanceTimerId = null;
  let remainingMs = ROUND_DURATION_MS;

  const perRight = {};
  const perSeen = {};
  Object.values(SLOT_BY_PRONOUN).forEach((slot) => {
    perRight[slot] = 0;
    perSeen[slot] = 0;
  });

  protectRound(() => answeredRounds > 0 && answeredRounds < MAX_ROUNDS);

  const stage = id('cs-stage');
  const labelEl = id('qlabel');
  const qEl = id('qtext');
  const mEl = id('meta');
  const cEl = id('choices');
  const scoreEl = id('score');
  const streakEl = id('streak');
  const roundEl = id('round');
  const timerEl = id('timer');
  const bestEl = id('best');
  const perStatsEl = id('perstats');
  const roundProgressEl = id('roundProgress');
  const feedbackEl = id('feedback');
  const whyEl = id('why');
  const againBtn = id('again');
  const skipBtn = id('skip');
  const nextBtn = id('next');
  const startTimedBtn = id('startTimed');
  const tenseFilterEl = id('tenseFilter');
  const paceModeEl = id('paceMode');
  const panel = createExercisePanel('cs-panel');

  id('restart').onclick = () => {
    if (canPlay()) reset();
  };
  nextBtn.onclick = advance;
  if (againBtn) {
    againBtn.onclick = () => {
      if (!canPlay()) return;
      reset();
      focusRound();
    };
  }
  if (skipBtn) {
    skipBtn.onclick = () => checkAnswer({ selected: null, reason: 'skip' });
  }
  if (startTimedBtn) {
    startTimedBtn.onclick = startTimedRound;
  }

  if (tenseFilterEl) {
    tenseFilterEl.value = tenseMode;
    tenseFilterEl.disabled = true;
    tenseFilterEl.addEventListener('change', (event) => {
      const nextMode = event.target?.value || 'random';
      if (!canPlay() || !SPRINT_TENSE_MODES.includes(nextMode)) return;
      tenseMode = nextMode;
      persistProgress();
      reset();
    });
  }

  if (paceModeEl) {
    paceModeEl.value = paceMode;
    paceModeEl.disabled = true;
    paceModeEl.addEventListener('change', (event) => {
      if (!canPlay()) return;
      paceMode = normalizePaceMode(event.target?.value);
      persistProgress();
      reset();
    });
  }

  document.addEventListener('keydown', (event) => {
    if (!canPlay() || isInteractiveTarget(event.target) || event.target?.closest?.('dialog'))
      return;

    const key = event.key.toLowerCase();
    if (key === 'r') {
      event.preventDefault();
      reset();
      return;
    }

    if (event.key === 'Enter') {
      // A focused button already has its own Enter: pressing it must not skip as well.
      if (event.target?.closest?.('button, a, summary')) return;
      event.preventDefault();
      if (lock) advance();
      else checkAnswer({ selected: null, reason: 'skip' });
      return;
    }

    if (['1', '2', '3', '4'].includes(event.key) && cEl) {
      const idx = Number(event.key) - 1;
      const buttons = [...cEl.querySelectorAll('button')];
      const button = buttons[idx];
      if (button && !button.disabled) {
        event.preventDefault();
        checkAnswer({ selected: button.textContent || null, button, reason: 'answer' });
      }
    }
  });

  updateBestBadge();
  updateTimerBadge();

  (async () => {
    showLoading(t('common.loadingExercise'));

    try {
      const { items } = await loadWords();
      verbs = Array.isArray(items)
        ? items.filter((entry) => entry?.conj?.present && entry?.conj?.past && entry?.conj?.future)
        : [];
    } catch (err) {
      if (qEl) qEl.textContent = t('common.loadError');
      console.error(err);
      hideLoading();
      const safeError = err instanceof Error ? err : new Error('Failed to load words data.');
      showFatalError(safeError);
      return;
    }

    if (!verbs.length) {
      if (qEl) qEl.textContent = t('conjugationSprint.noVerbs');
      hideLoading();
      return;
    }

    if (tenseFilterEl) tenseFilterEl.disabled = false;
    if (paceModeEl) {
      paceModeEl.disabled = false;
      paceModeEl.value = paceMode;
    }

    hideLoading();
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: id('cs-sync-status'),
      dialog: id('cs-sync-dialog'),
      compare: id('cs-sync-comparison'),
      getScreen: () => stage,
      beforeCheck: panel.close,
      readLegacy: readLegacyConjugationSprint,
      restore(data) {
        progress = data ?? conjugationSprintProgress.createDefault();
        tenseMode = progress.tenseMode;
        paceMode = progress.paceMode;
        tenseFilterEl.value = tenseMode;
        paceModeEl.value = paceMode;
        reset();
      },
      describeConflict: (local, cloud) =>
        t('conjugationSprint.compare', {
          local: local.bestScore,
          localStreak: local.bestStreak,
          cloud: cloud.bestScore,
          cloudStreak: cloud.bestStreak,
        }),
    });
  })();

  function canPlay() {
    return !stage.hidden && !stage.inert;
  }

  function reset() {
    stopRoundTimer();
    window.clearTimeout(advanceTimerId);
    advanceTimerId = null;

    score = 0;
    streak = 0;
    answeredRounds = 0;
    lock = false;
    awaitingTimedStart = false;
    current = null;

    Object.keys(perRight).forEach((slot) => {
      perRight[slot] = 0;
      perSeen[slot] = 0;
    });

    promptPool = buildPromptPool(verbs, tenseMode);
    allPrompts = buildPromptPool(verbs);
    promptDeck = [];

    if (!promptPool.length) {
      if (qEl) qEl.textContent = t('conjugationSprint.noVerbs');
      if (mEl) mEl.textContent = t('conjugationSprint.otherTense');
      if (cEl) cEl.replaceChildren();
      setFeedback(t('conjugationSprint.noVerbs'), 'wrong');
      updateHUD();
      return;
    }

    againBtn.hidden = true;
    skipBtn.hidden = false;
    setStartTimedButton(false, false);
    updateHUD();
    nextRound();
  }

  function nextRound() {
    stopRoundTimer();
    lock = false;
    nextBtn.hidden = true;

    if (answeredRounds >= MAX_ROUNDS) {
      finish();
      return;
    }

    if (!pickPromptWithOptions()) {
      finish(t('conjugationSprint.endedEarly'));
      return;
    }

    setFeedback('');
    labelEl.textContent = t('conjugationSprint.choose');
    if (qEl) {
      qEl.textContent = `${current.lv} — ${current.pronoun} (${t(`grammar.${current.tense}`)})`;
    }
    if (mEl) {
      mEl.textContent = current.en || ' ';
    }

    renderChoices(current.options);
    prepareRoundPace();
    updateHUD();
    revealInCard(qEl.parentElement);
  }

  function pickPromptWithOptions() {
    if (!promptPool.length) return false;

    const maxAttempts = Math.max(promptPool.length, 1);
    for (let i = 0; i < maxAttempts; i += 1) {
      const candidate = takePromptFromDeck();
      if (!candidate) return false;
      const options = buildOptions(candidate, promptPool);
      if (options.length !== 4) continue;
      current = { ...candidate, options };
      return true;
    }

    return false;
  }

  function takePromptFromDeck() {
    if (!promptDeck.length) {
      refillPromptDeck();
    }
    return promptDeck.pop() || null;
  }

  function refillPromptDeck() {
    const previousKey = current?.key;
    const source = promptPool.filter((prompt) => prompt.key !== previousKey);
    const nextDeck = source.length ? source : promptPool;
    promptDeck = shuffle(nextDeck);
  }

  function renderChoices(options) {
    if (!cEl) return;

    cEl.replaceChildren();
    options.forEach((option, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ex-choice';
      button.textContent = option;
      button.dataset.key = String(index + 1);
      button.setAttribute(
        'aria-label',
        t('conjugationSprint.choice', { number: index + 1, option }),
      );
      button.onclick = () => checkAnswer({ selected: option, button, reason: 'answer' });
      cEl.appendChild(button);
    });
  }

  function prepareRoundPace() {
    stopRoundTimer();
    remainingMs = ROUND_DURATION_MS;

    if (paceMode === 'untimed') {
      awaitingTimedStart = false;
      setRoundInputsEnabled(true);
      setStartTimedButton(false, false);
      return;
    }

    awaitingTimedStart = true;
    setRoundInputsEnabled(false);
    setStartTimedButton(true, true);
  }

  function startTimedRound() {
    if (!canPlay() || paceMode !== 'timed' || !current || lock || !awaitingTimedStart) return;

    awaitingTimedStart = false;
    setRoundInputsEnabled(true);
    setStartTimedButton(true, false);
    startRoundTimer();
    updateTimerBadge();
  }

  function setRoundInputsEnabled(enabled) {
    if (cEl) {
      const buttons = [...cEl.querySelectorAll('button')];
      buttons.forEach((button) => {
        button.disabled = !enabled;
      });
    }
    if (skipBtn) {
      skipBtn.disabled = !enabled;
    }
  }

  function setStartTimedButton(visible, enabled) {
    if (!startTimedBtn) return;
    startTimedBtn.hidden = !visible;
    startTimedBtn.disabled = !enabled;
    startTimedBtn.textContent = t(
      enabled ? 'conjugationSprint.startTimer' : 'conjugationSprint.timerRunning',
    );
  }

  function checkAnswer({ selected, button = null, reason = 'answer' }) {
    if (!canPlay() || lock || !current) return;
    if (paceMode === 'timed' && awaitingTimedStart) return;
    lock = true;
    awaitingTimedStart = false;

    stopRoundTimer();
    setStartTimedButton(false, false);

    perSeen[current.slot] += 1;

    const buttons = cEl ? [...cEl.querySelectorAll('button')] : [];
    setRoundInputsEnabled(false);

    let result = 'wrong';
    if (reason === 'skip') {
      result = 'skip';
    } else if (reason === 'timeout') {
      result = 'timeout';
    } else if (selected === current.correct) {
      result = 'correct';
    }

    const delta = calculateScoreDelta({ result, paceMode, remainingMs });
    score = Math.max(0, score + delta);

    if (result === 'correct') {
      streak += 1;
      perRight[current.slot] += 1;

      if (button) {
        button.classList.add('is-correct');
      }

      if (streak > 0 && streak % 5 === 0) {
        showReward({
          title: t('common.bonusStreak', { count: streak }),
          detail: t('conjugationSprint.keepGoing'),
          points: 10,
          pointsLabel: 'xp',
          tone: 'success',
        });
      }

      setFeedback(
        t('conjugationSprint.right', { answer: current.correct, points: delta }),
        'right',
      );
    } else {
      streak = 0;

      if (button && reason !== 'skip' && reason !== 'timeout') {
        button.classList.add('is-wrong');
      }

      if (result === 'skip') {
        setFeedback(
          t('conjugationSprint.skipped', { answer: current.correct, points: delta }),
          'wrong',
        );
      } else if (result === 'timeout') {
        setFeedback(
          t('conjugationSprint.timeout', { answer: current.correct, points: delta }),
          'wrong',
        );
      } else {
        setFeedback(
          t('conjugationSprint.wrong', { answer: current.correct, points: delta }),
          'wrong',
        );
      }
      whyEl.textContent = explainMistake(current, selected, allPrompts);
    }

    const correctButton = buttons.find((node) => node.textContent === current.correct);
    if (correctButton) {
      correctButton.classList.add('is-correct');
    }

    answeredRounds += 1;
    if (reason === 'answer') {
      progress.attempts = (progress.attempts ?? 0) + 1;
      progress.correct = (progress.correct ?? 0) + Number(result === 'correct');
      progress.lastPlayedAt = new Date().toISOString();
      progress.bestScore = Math.max(progress.bestScore, score);
      progress.bestStreak = Math.max(progress.bestStreak, streak);
    }
    // A skipped form was not known either, so the daily review brings it back too.
    progress.recent = rememberAnswer(
      progress.recent,
      formId(current.lv, current.tense, current.slot),
      result === 'correct',
    );
    persistProgress();
    updateHUD();

    // A mistake stays on screen until Next, so the correct form can be read.
    if (result === 'correct') {
      scheduleAdvance();
    } else {
      nextBtn.hidden = false;
      nextBtn.focus({ preventScroll: true });
    }
    revealInCard(feedbackEl.parentElement);
  }

  function advance() {
    if (!canPlay() || !lock || !current) return;
    window.clearTimeout(advanceTimerId);
    advanceTimerId = null;
    if (answeredRounds >= MAX_ROUNDS) {
      finish();
    } else {
      nextRound();
      focusRound();
    }
  }

  /** The button just pressed is gone, so keyboard and screen reader users move on with the round. */
  function focusRound() {
    (awaitingTimedStart ? startTimedBtn : qEl).focus({ preventScroll: true });
  }

  function scheduleAdvance() {
    advanceTimerId = window.setTimeout(() => {
      // Hold the round while the account is being checked; an owner change resets it instead.
      if (!canPlay()) {
        scheduleAdvance();
        return;
      }
      advance();
    }, ADVANCE_DELAY_MS);
  }

  function startRoundTimer() {
    stopRoundTimer();
    updateTimerBadge();

    roundTimerId = window.setInterval(() => {
      // Reading the settings must not cost answer time.
      if (!canPlay() || lock || panel.isOpen()) return;

      remainingMs = Math.max(0, remainingMs - 100);
      updateTimerBadge();

      if (remainingMs <= 0) {
        checkAnswer({ selected: null, reason: 'timeout' });
      }
    }, 100);
  }

  function stopRoundTimer() {
    if (!roundTimerId) return;
    window.clearInterval(roundTimerId);
    roundTimerId = null;
  }

  function updateHUD() {
    if (scoreEl) scoreEl.textContent = t('conjugationSprint.score', { score });
    if (streakEl) streakEl.textContent = t('conjugationSprint.streak', { streak });

    // An answered question stays the current one until the next appears.
    const roundValue = Math.min(answeredRounds + (lock ? 0 : 1), MAX_ROUNDS);
    if (roundEl)
      roundEl.textContent = t('conjugationSprint.round', {
        current: roundValue,
        total: MAX_ROUNDS,
      });

    updateBestBadge();
    updateTimerBadge();

    roundProgressEl.value = answeredRounds;

    renderPronounStats();
  }

  function renderPronounStats() {
    if (!perStatsEl) return;

    perStatsEl.replaceChildren();
    PRONOUNS.forEach((pronoun) => {
      const slot = SLOT_BY_PRONOUN[pronoun];
      const seen = perSeen[slot] || 0;
      const right = perRight[slot] || 0;
      const pct = seen ? Math.round((100 * right) / seen) : 0;

      const wrapper = document.createElement('div');
      const pron = document.createElement('dt');
      pron.lang = 'lv';
      pron.textContent = pronoun;
      const value = document.createElement('dd');
      value.textContent = seen ? `${pct}% (${right}/${seen})` : '–';

      wrapper.append(pron, value);
      perStatsEl.appendChild(wrapper);
    });
  }

  function updateTimerBadge() {
    if (!timerEl) return;

    timerEl.hidden = paceMode === 'untimed';
    timerEl.classList.remove('ex-chip--warn');

    if (awaitingTimedStart) {
      timerEl.textContent = t('conjugationSprint.ready', {
        seconds: (ROUND_DURATION_MS / 1000).toFixed(1),
      });
      return;
    }

    const seconds = (remainingMs / 1000).toFixed(1);
    timerEl.textContent = t('conjugationSprint.time', { seconds });
    timerEl.classList.toggle('ex-chip--warn', remainingMs <= 3000);
  }

  function updateBestBadge() {
    if (!bestEl) return;
    bestEl.textContent = t('conjugationSprint.best', {
      score: progress.bestScore,
      streak: progress.bestStreak,
    });
  }

  function finish(reasonMessage = '') {
    stopRoundTimer();
    lock = true;
    awaitingTimedStart = false;
    current = null;
    setRoundInputsEnabled(false);
    setStartTimedButton(false, false);
    skipBtn.hidden = true;
    nextBtn.hidden = true;
    againBtn.hidden = false;
    againBtn.focus({ preventScroll: true });

    labelEl.textContent = t('conjugationSprint.yourResult');
    if (qEl) qEl.textContent = t('conjugationSprint.complete');

    const weakest = findWeakestPronoun();
    if (mEl) {
      if (weakest) {
        mEl.textContent = t('conjugationSprint.weakest', {
          pronoun: weakest.pronoun,
          percent: weakest.pct,
        });
      } else {
        mEl.textContent = t('conjugationSprint.replay');
      }
    }

    if (cEl) cEl.replaceChildren();

    if (reasonMessage) {
      setFeedback(reasonMessage, 'wrong');
    } else {
      setFeedback(t('conjugationSprint.final', { score, best: progress.bestScore }), 'right');
    }

    showReward({
      title: t('conjugationSprint.complete'),
      detail: t('conjugationSprint.finalScore', { score }),
      tone: 'accent',
    });

    updateHUD();
  }

  function findWeakestPronoun() {
    const rows = PRONOUNS.map((pronoun) => {
      const slot = SLOT_BY_PRONOUN[pronoun];
      const seen = perSeen[slot] || 0;
      const right = perRight[slot] || 0;
      const pct = seen ? Math.round((100 * right) / seen) : 100;
      return { pronoun, pct, seen };
    }).filter((row) => row.seen > 0);

    if (!rows.length) return null;
    rows.sort((a, b) => a.pct - b.pct);
    return rows[0];
  }

  function setFeedback(message, tone = '') {
    feedbackEl.textContent = message;
    whyEl.textContent = '';
    feedbackEl.parentElement.dataset.tone = tone;
  }

  function persistProgress() {
    progress = { ...progress, paceMode, tenseMode };
    saveProgress(progress);
  }

  window.render_game_to_text = () =>
    JSON.stringify(
      stage.hidden
        ? { phase: 'loading' }
        : {
            phase: awaitingTimedStart
              ? 'ready'
              : !current
                ? 'complete'
                : lock
                  ? 'feedback'
                  : 'playing',
            paceMode,
            tenseMode,
            remainingMs: paceMode === 'timed' ? remainingMs : null,
            answeredRounds,
            score,
            streak,
            bestScore: progress.bestScore,
            bestStreak: progress.bestStreak,
            attempts: progress.attempts,
            correct: progress.correct,
            prompt: current
              ? { verb: current.lv, tense: current.tense, answer: current.correct }
              : null,
          },
    );

  function isInteractiveTarget(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function id(value) {
    return document.getElementById(value);
  }

  function shuffle(values) {
    const arr = [...values];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
})();
