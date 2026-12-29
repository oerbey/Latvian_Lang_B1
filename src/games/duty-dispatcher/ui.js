/**
 * @file duty-dispatcher/ui.js
 * UI rendering helpers for the Duty Dispatcher game.
 *
 * Renders feedback messages, hint text, score/streak metrics,
 * progress counters, role buttons (with highlight/disable states),
 * and the task statement display. Also loads the Latvia map SVG.
 */

import { assetUrl } from '../../lib/paths.js';

function formatScore(strings, value) {
  return `${strings.scoreLabel ?? 'Score'}: ${value}`;
}

function formatStreak(strings, value) {
  return `${strings.streakLabel ?? 'Streak'}: ${value}`;
}

/** @param {'right' | 'wrong' | ''} [tone] Without a tone the text is a plain note. */
export function setFeedback(elements, message = '', tone = '') {
  elements.feedback.textContent = message;
  if (tone) elements.feedbackBox.dataset.tone = tone;
  else delete elements.feedbackBox.dataset.tone;
}

export function setHint(elements, message = '') {
  elements.hint.textContent = message;
}

export function updateMetrics(elements, strings, score, streak) {
  elements.score.textContent = formatScore(strings, score);
  elements.streak.textContent = formatStreak(strings, streak);
}

export function updateProgress(elements, index, total) {
  const current = index >= 0 ? Math.min(index + 1, total) : 0;
  elements.progress.textContent = `${current}/${total}`;
  elements.progressBar.max = total || 1;
  elements.progressBar.value = Math.max(0, index);
}

export function clearRoleHighlights(rolesGrid) {
  rolesGrid.querySelectorAll('.dd-role').forEach((button) => {
    button.classList.remove('is-correct', 'is-wrong', 'is-selected');
    button.disabled = false;
    button.querySelector('.dd-role__duty').textContent = '';
  });
}

export function disableRoles(rolesGrid) {
  rolesGrid.querySelectorAll('.dd-role').forEach((button) => {
    button.disabled = true;
    button.classList.remove('is-selected');
  });
}

/** @param {'correct' | 'wrong'} status */
export function markRole(rolesGrid, roleId, status, dutyText = '') {
  const node = rolesGrid.querySelector(`.dd-role[data-role-id="${roleId}"]`);
  if (!node) return null;
  node.classList.remove('is-correct', 'is-wrong', 'is-selected');
  node.classList.add(`is-${status}`);
  if (status === 'correct') node.querySelector('.dd-role__duty').textContent = dutyText;
  return node;
}

export function applyStrings(elements, strings) {
  const merged = {
    ...strings,
    scoreLabel: strings?.score ?? 'Score',
    streakLabel: strings?.streak ?? 'Streak',
    hintLabel: strings?.hint ?? 'Hint',
    correct: strings?.correct ?? 'Correct!',
    wrong: strings?.wrong ?? 'Try again!',
    complete: strings?.level_complete ?? 'Level complete!',
    levelGoal: strings?.level_goal ?? 'Sasniedz 80 punktus!',
  };
  if (elements.title && strings?.title) elements.title.textContent = strings.title;
  if (elements.instructions && strings?.instructions)
    elements.instructions.textContent = strings.instructions;
  if (strings?.question) elements.label.textContent = strings.question;
  if (elements.start && strings?.start) elements.start.textContent = strings.start;
  if (elements.next && strings?.next) elements.next.textContent = strings.next;
  return merged;
}

export function renderRoles(roles, elements, handlers) {
  if (!elements.rolesGrid) return;
  elements.rolesGrid.replaceChildren();
  roles.forEach((role) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice dd-role';
    button.dataset.roleId = role.id;
    button.setAttribute('aria-label', `${role.dative} — ${role.label}`);

    const img = document.createElement('img');
    img.src = assetUrl(`assets/img/duty-dispatcher/${role.avatar}.svg`);
    img.alt = '';

    const dative = document.createElement('span');
    dative.textContent = role.dative;

    const duty = document.createElement('span');
    duty.className = 'dd-role__duty';

    button.append(img, dative, duty);

    button.addEventListener('click', handlers.handleRoleActivation);
    button.addEventListener('keydown', handlers.handleRoleKeydown);
    button.addEventListener('dragover', handlers.handleDragOver);
    button.addEventListener('dragenter', handlers.handleDragEnter);
    button.addEventListener('dragleave', handlers.handleDragLeave);
    button.addEventListener('drop', handlers.handleDrop);

    elements.rolesGrid.appendChild(button);
  });
}
