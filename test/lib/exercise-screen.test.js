import test from 'node:test';
import assert from 'node:assert/strict';

import { createExercisePanel, revealInCard } from '../../src/lib/exercise-screen.js';

function setUp() {
  const listeners = {};
  const dialog = {
    shown: false,
    hasAttribute: (name) => name === 'open' && dialog.shown,
    showModal: () => (dialog.shown = true),
    close: () => (dialog.shown = false),
    addEventListener: (type, listener) => (listeners[type] = listener),
    closest: () => null,
  };
  const opener = { addEventListener: (type, listener) => (opener[type] = listener) };
  global.document = {
    getElementById: (id) => (id === 'panel' ? dialog : null),
    querySelectorAll: (selector) => (selector === '[aria-controls="panel"]' ? [opener] : []),
  };
  return { dialog, opener, click: (target) => listeners.click({ target }) };
}

test('the panel opens from its button and refreshes its figures first', () => {
  const { dialog, opener } = setUp();
  let refreshed = 0;
  const panel = createExercisePanel('panel', {
    onOpen: () => {
      assert.equal(dialog.shown, false);
      refreshed += 1;
    },
  });
  opener.click();
  assert.equal(panel.isOpen(), true);
  // showModal() throws on an open dialog, so a second open must do nothing.
  panel.open();
  assert.equal(refreshed, 1);
});

test('the panel closes from a close button or the backdrop, not from its content', () => {
  const { dialog, click } = setUp();
  const panel = createExercisePanel('panel');
  panel.open();
  click({ closest: () => null });
  assert.equal(panel.isOpen(), true);
  click({ closest: (selector) => (selector === '[data-ex-close]' ? {} : null) });
  assert.equal(panel.isOpen(), false);
  panel.open();
  click(dialog);
  assert.equal(panel.isOpen(), false);
  panel.close();
  assert.equal(panel.isOpen(), false);
});

test('revealing part of the card scrolls no further than needed', (t) => {
  t.mock.method(window, 'getComputedStyle', () => ({ scrollMarginBottom: '96px' }));
  const reveal = (bottom) => {
    let options;
    revealInCard({
      getBoundingClientRect: () => ({ bottom }),
      scrollIntoView: (value) => (options = value),
    });
    return options;
  };
  assert.deepEqual(reveal(window.innerHeight - 96), { block: 'nearest' });
  // Within its margin the text is on the screen but behind the Next button.
  assert.deepEqual(reveal(window.innerHeight - 20), { block: 'end' });
  assert.deepEqual(reveal(window.innerHeight + 300), { block: 'nearest' });
});
