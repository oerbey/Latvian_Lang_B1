import { t } from './i18n.js';

/**
 * Controls shown when a saved record cannot be read. The record is never overwritten
 * without the learner choosing to start over.
 */
export function createRecoveryControls(anchor, { retry, startOver }) {
  let box = null;

  function button(label, className, onClick) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    element.textContent = label;
    element.addEventListener('click', onClick);
    return element;
  }

  return {
    show() {
      if (box) return;
      box = document.createElement('p');
      box.dataset.progressRecovery = '';
      box.append(
        button(t('sync.recoveryRetry'), 'dp-btn', retry),
        ' ',
        button(t('sync.recoveryStartOver'), 'dp-btn dp-btn--outline', startOver),
      );
      anchor.after(box);
    },
    hide() {
      box?.remove();
      box = null;
    },
  };
}
