/**
 * exercise-screen.js — Behaviour shared by exercises that use the `ex-` screen layout.
 * =====================================================================================
 * The layout itself lives in exercise-screen.css: a short header, a score line, one card
 * with the question, answers, feedback and Next, and a side panel for everything else.
 *
 * Exports:
 *   createExercisePanel(id, { onOpen }) — Wire the settings and instructions panel.
 *   revealInCard(element)              — Scroll just enough to show a question or feedback.
 */
import { mustId } from './dom.js';

/**
 * Connect the panel to every button that names it in `aria-controls`. Buttons marked
 * `data-ex-close` and a click on the backdrop close it; Escape and focus return are native.
 * @param {string} id
 * @param {{ onOpen?: () => void }} [options] onOpen runs first, to refresh the panel's figures.
 */
export function createExercisePanel(id, { onOpen = () => {} } = {}) {
  const dialog = /** @type {HTMLDialogElement} */ (mustId(id));
  const isOpen = () => dialog.hasAttribute('open');

  function open() {
    if (isOpen()) return;
    onOpen();
    dialog.showModal();
  }

  function close() {
    if (isOpen()) dialog.close();
  }

  document.querySelectorAll(`[aria-controls="${id}"]`).forEach((button) => {
    button.addEventListener('click', open);
  });
  dialog.addEventListener('click', (event) => {
    const target = /** @type {Element} */ (event.target);
    // The panel's content fills it, so a click on the dialog itself is on the backdrop.
    if (target === dialog || target.closest('[data-ex-close]')) close();
  });

  return { open, close, isOpen };
}

/**
 * Bring part of the card into view. Its CSS scroll margins keep it clear of the sticky header
 * and the action bar, and nothing moves when it already fits.
 * @param {Element} element
 */
export function revealInCard(element) {
  // A smooth scroll to the last explanation may still be running. It would go on after this one
  // decides that nothing has to move, and leave a new question behind the site header.
  window.scrollTo({ top: window.scrollY, behavior: 'instant' });
  // Chromium takes an element that is only within its scroll margin for visible, so “nearest” would
  // leave the last line of an explanation behind the Next button.
  const { bottom } = element.getBoundingClientRect();
  const margin = Number.parseFloat(window.getComputedStyle(element).scrollMarginBottom) || 0;
  const isCovered = bottom <= window.innerHeight && bottom + margin > window.innerHeight;
  element.scrollIntoView({ block: isCovered ? 'end' : 'nearest' });
}

/**
 * Jump to the part of a new question that a short screen has no room for. The page font can arrive
 * after that and wrap the text above, which pushes the part down again, so look once more then.
 * @param {Element} element
 */
export function jumpIntoView(element) {
  const jump = () => element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  jump();
  if (document.fonts?.status === 'loading') document.fonts.ready.then(jump);
}
