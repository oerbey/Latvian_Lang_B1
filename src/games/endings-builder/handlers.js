/**
 * @file endings-builder/handlers.js
 * Event handlers for the Endings Builder game.
 *
 * Owns answer checking (with strict/loose diacritics modes),
 * scoring with streak rewards, practice strength, and
 * round advancement. Dependencies injected for testability.
 */

import { showReward } from '../../lib/reward.js';
import { explainEnding, explainTyped } from './ui.js';

export function createHandlers({
  state,
  elements,
  shell,
  getStrings,
  getRounds,
  getProgress,
  getStrict,
  onAnswer,
  onRoundShown,
  onFeedback,
  buildOptions,
  renderRound,
  renderExplanation,
  setFeedback,
  norm,
  equalsLoose,
}) {
  const { answerInput, explainEl, pool } = elements;

  function bumpProgress(id, correct) {
    const progress = getProgress();
    const curr = progress[id] ?? 0;
    progress[id] = Math.max(0, curr + (correct ? 1 : -1));
  }

  function handleResult({ correct, fallback, why = '' }) {
    const strings = getStrings();
    state.attempts += 1;
    if (correct) {
      state.correct += 1;
      state.streak += 1;
      if (state.streak > 0 && state.streak % 5 === 0) {
        showReward({
          title: strings.streakTitle.replace('{count}', String(state.streak)),
          detail: strings.streakDetail,
          points: 10,
          pointsLabel: 'xp',
          tone: 'success',
        });
      }
      setFeedback('right', fallback ? strings.feedback.fallback : strings.feedback.correct);
    } else {
      state.streak = 0;
      setFeedback('wrong', strings.feedback.incorrect, why);
    }
    shell.setScore({ attempts: state.attempts, correct: state.correct, streak: state.streak });
    bumpProgress(state.current.id, correct);
    onFeedback();
  }

  function renderCurrentRound() {
    const strings = getStrings();
    renderRound({
      round: state.current,
      state,
      elements,
      strings,
      buildOptions,
      onDrop: evaluateDrop,
    });
  }

  function nextRound() {
    state.roundNumber = (state.roundNumber ?? 0) + 1;
    showRound(pickNextRound(getRounds()));
  }

  /** Present a prompt unanswered, under the current round number. */
  function showRound(round) {
    state.current = round;
    state.solved = false;
    state.lastAttemptKey = null;
    elements.pool.inert = false;
    shell.setSolved(false);
    hideRule();
    setFeedback('', '');
    answerInput.value = '';
    answerInput.disabled = false;
    renderCurrentRound();
    onRoundShown();
  }

  function hideRule() {
    explainEl.hidden = true;
    explainEl.replaceChildren();
    shell.setRuleOpen(false);
  }

  /** Lock the finished word, explain it and offer the next one. */
  function markSolved() {
    answerInput.value = state.current.fullForm;
    answerInput.disabled = true;
    state.solved = true;
    elements.pool.inert = true;
    // The slot is no longer a control: its word part should simply be read out.
    elements.board.querySelectorAll('.eb-slot, .eb-slot *').forEach((element) => {
      ['role', 'tabindex', 'aria-label', 'aria-grabbed', 'aria-pressed'].forEach((name) =>
        element.removeAttribute(name),
      );
    });
    renderExplanation({ round: state.current, strings: getStrings(), explainEl, shell });
    shell.setSolved(true);
  }

  function pickNextRound(rounds) {
    const progress = getProgress();
    if (!rounds.length) throw new Error('No rounds configured');
    const sorted = rounds.slice().sort((a, b) => {
      const pa = progress[a.id] ?? 0;
      const pb = progress[b.id] ?? 0;
      if (pa === pb) return Math.random() - 0.5;
      return pa - pb;
    });
    return sorted[0];
  }

  function evaluateDrop(text, slotEl, endingEl) {
    const strings = getStrings();
    if (state.solved) return;
    const attemptKey = `drop:${state.current.id}:${text}`;
    if (attemptKey === state.lastAttemptKey) return;
    state.lastAttemptKey = attemptKey;

    slotEl.replaceChildren(endingEl);
    slotEl.classList.add('has-ending');
    slotEl.dataset.placeholder = '';

    const correct = text === state.current.ending;
    handleResult({
      correct,
      fallback: false,
      source: 'drop',
      why: correct ? '' : explainEnding(state.current, text, strings),
    });

    if (correct) {
      slotEl.classList.remove('is-wrong');
      slotEl.classList.add('is-correct');
      markSolved();
    } else {
      slotEl.classList.add('is-wrong');
      setTimeout(() => {
        if (!slotEl.isConnected) return;
        slotEl.classList.remove('is-wrong');
        if (endingEl.parentElement === slotEl || !endingEl.isConnected) pool.append(endingEl);
        if (state.solved) return;
        slotEl.classList.remove('has-ending');
        slotEl.dataset.placeholder = strings.labels.dropPlaceholder;
      }, 600);
    }
    onAnswer(correct);
  }

  function checkTyped() {
    const strings = getStrings();
    if (state.solved) return;
    const value = norm(answerInput.value.trim());
    if (!value) {
      setFeedback('', strings.feedback.empty);
      return;
    }
    const attemptKey = `type:${state.current.id}:${value}`;
    if (attemptKey === state.lastAttemptKey) return;
    state.lastAttemptKey = attemptKey;

    const target = norm(state.current.fullForm);
    let correct = value === target;
    let fallback = false;
    if (!correct && !getStrict() && equalsLoose(answerInput.value.trim(), state.current.fullForm)) {
      correct = true;
      fallback = true;
    }

    handleResult({
      correct,
      fallback,
      source: 'type',
      why: correct ? '' : explainTyped(state.current, value, strings),
    });
    if (correct) {
      placeSolvedEnding();
      markSolved();
    }
    onAnswer(correct);
  }

  function placeSolvedEnding() {
    const slot = elements.board?.querySelector('.eb-slot');
    if (!slot) return;
    slot.replaceChildren();
    const endingEl = document.createElement('div');
    endingEl.className = 'eb-ending';
    endingEl.textContent = state.current.ending;
    slot.append(endingEl);
    slot.classList.add('has-ending', 'is-correct');
    slot.classList.remove('is-wrong');
    slot.dataset.placeholder = '';
  }

  function toggleRule() {
    if (explainEl.hidden)
      renderExplanation({ round: state.current, strings: getStrings(), explainEl, shell });
    else hideRule();
  }

  return {
    checkTyped,
    evaluateDrop,
    nextRound,
    showRound,
    toggleRule,
  };
}
