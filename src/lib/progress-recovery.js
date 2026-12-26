/**
 * Controls shown when a saved record cannot be read. The record is never overwritten
 * without the learner choosing to start over.
 */
export function createRecoveryControls(anchor, { retry, startOver, translate }) {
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
        button(translate('recoveryRetry', 'Mēģināt vēlreiz'), 'dp-btn', retry),
        ' ',
        button(
          translate('recoveryStartOver', 'Sākt no jauna'),
          'dp-btn dp-btn--outline',
          startOver,
        ),
      );
      anchor.after(box);
    },
    hide() {
      box?.remove();
      box = null;
    },
  };
}
