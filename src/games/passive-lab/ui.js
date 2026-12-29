/**
 * @file passive-lab/ui.js
 * UI rendering helpers for the Passive Voice Lab game.
 *
 * Updates the scoreboard (XP, streak, last played), renders
 * patient-choice buttons, tense selectors, feedback panels,
 * and the answer/explanation display.
 */

import { formatDateTime, formatNumber } from '../../lib/i18n-format.js';

export function updateScoreboard(nodes, progress) {
  if (nodes.scoreValue) {
    nodes.scoreValue.textContent = formatNumber(progress.xp ?? 0);
  }
  if (nodes.streakValue) {
    nodes.streakValue.textContent = formatNumber(progress.streak ?? 0);
  }
  if (nodes.lastPlayedValue) {
    nodes.lastPlayedValue.textContent = formatDateTime(progress.lastPlayedAt);
  }
}

export function renderPatientChoices(nodes, choices, onSelect) {
  if (!nodes.patientContainer) return;
  nodes.patientContainer.replaceChildren();
  choices.forEach((choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice passive-lab-patient-option';
    button.dataset.choiceKey = choice.key;
    button.setAttribute('aria-pressed', 'false');
    button.textContent = choice.label;
    button.addEventListener('click', () => onSelect(choice.key));
    nodes.patientContainer.appendChild(button);
  });
}

export function updatePatientSelection(nodes, selectedKey) {
  if (!nodes.patientContainer) return;
  nodes.patientContainer.querySelectorAll('button').forEach((button) => {
    const isSelected = button.dataset.choiceKey === selectedKey;
    button.setAttribute('aria-pressed', String(Boolean(isSelected)));
  });
}

export function updateTargetLabel(nodes, tense, tensePrefix, getTranslation) {
  if (!nodes.targetLabel) return;
  const tenseLabel = getTranslation(`tenseOptions.${tense}`) || tense;
  const prefix = tensePrefix[tense] || '';
  nodes.targetLabel.textContent = `${tenseLabel} · ${prefix}`;
}

export function showResult(nodes, sentence) {
  nodes.resultSentence.textContent = sentence || '';
}

export function hideResult(nodes) {
  nodes.resultSentence.textContent = '';
}

/** `tone` is 'right' or 'wrong'; without one the feedback box stays out of sight. */
export function setStatus(nodes, message, tone = '') {
  nodes.statusText.textContent = message || '';
  nodes.feedback.dataset.tone = tone;
}
