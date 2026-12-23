/**
 * @file endings-builder/handlers.js
 * Event handlers for the Endings Builder game.
 *
 * Owns answer checking (with strict/loose diacritics modes),
 * scoring with streak rewards, practice strength, and
 * round advancement. Dependencies injected for testability.
 */

import { showReward } from '../../lib/reward.js';

export function createHandlers({
  state,
  elements,
  shell,
  getStrings,
  getRounds,
  getProgress,
  getStrict,
  onAnswer,
  buildOptions,
  renderRound,
  renderExplanation,
  setFeedback,
  norm,
  equalsLoose,
}) {
  const { answerInput, explainEl, pool } = elements;
  const feedbackIcons = {
    correct: 'check',
    incorrect: 'close',
    info: 'info',
  };

  function bumpProgress(id, correct) {
    const progress = getProgress();
    const curr = progress[id] ?? 0;
    progress[id] = Math.max(0, curr + (correct ? 1 : -1));
  }

  function handleResult({ correct, fallback }) {
    const strings = getStrings();
    state.attempts += 1;
    if (correct) {
      state.correct += 1;
      state.streak += 1;
      if (state.streak > 0 && state.streak % 5 === 0) {
        showReward({
          title: `Streak ${state.streak}`,
          detail: 'Clean endings streak.',
          points: 10,
          pointsLabel: 'xp',
          tone: 'success',
        });
      }
      const icon = fallback ? feedbackIcons.info : feedbackIcons.correct;
      setFeedback(icon, fallback ? strings.feedback.fallback : strings.feedback.correct);
    } else {
      state.streak = 0;
      setFeedback(feedbackIcons.incorrect, strings.feedback.incorrect);
    }
    shell.setScore({ attempts: state.attempts, correct: state.correct, streak: state.streak });
    bumpProgress(state.current.id, correct);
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
    const strings = getStrings();
    state.current = round;
    shell.setRound?.(state.roundNumber);
    state.solved = false;
    state.lastAttemptKey = null;
    shell.disableCheck(false);
    shell.setRuleActive(false);
    shell.setRuleLabel(strings.buttons.rule);
    shell.setNextLabel(strings.buttons.skip || strings.buttons.next);
    explainEl.classList.add('visually-hidden');
    explainEl.replaceChildren();
    setFeedback('', '');
    answerInput.value = '';
    answerInput.disabled = false;
    renderCurrentRound();
    answerInput.focus();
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
    });

    if (correct) {
      slotEl.classList.remove('is-wrong');
      slotEl.classList.add('is-correct');
      shell.announce(strings.announce.correct);
      answerInput.value = state.current.fullForm;
      answerInput.disabled = true;
      state.solved = true;
      shell.disableCheck(true);
      shell.setNextLabel(strings.buttons.next);
      renderExplanation({ round: state.current, strings, explainEl, shell });
    } else {
      slotEl.classList.add('is-wrong');
      shell.announce(strings.announce.incorrect);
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
      setFeedback(feedbackIcons.info, strings.feedback.empty || 'Type an answer first.');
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

    handleResult({ correct, fallback, source: 'type' });
    if (correct) {
      answerInput.value = state.current.fullForm;
      answerInput.disabled = true;
      state.solved = true;
      shell.disableCheck(true);
      shell.setNextLabel(strings.buttons.next);
      placeSolvedEnding();
      renderExplanation({ round: state.current, strings, explainEl, shell });
      shell.announce(strings.announce.correct);
    } else {
      shell.announce(strings.announce.incorrect);
    }
    onAnswer(correct);
  }

  function placeSolvedEnding() {
    const slot = elements.board?.querySelector('.eb-slot');
    if (!slot) return;
    slot.replaceChildren();
    const endingEl = document.createElement('div');
    endingEl.className = 'eb-ending is-locked';
    endingEl.textContent = state.current.ending;
    endingEl.setAttribute('aria-hidden', 'true');
    slot.append(endingEl);
    slot.classList.add('has-ending', 'is-correct');
    slot.classList.remove('is-wrong');
    slot.dataset.placeholder = '';
  }

  function toggleRule() {
    const strings = getStrings();
    const active = !explainEl.classList.contains('visually-hidden');
    if (active) {
      explainEl.classList.add('visually-hidden');
      explainEl.replaceChildren();
      shell.setRuleActive(false);
      shell.setRuleLabel(strings.buttons.rule);
      return;
    }
    renderExplanation({ round: state.current, strings, explainEl, shell });
  }

  return {
    checkTyped,
    evaluateDrop,
    nextRound,
    showRound,
    toggleRule,
  };
}
