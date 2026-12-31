import test from 'node:test';
import assert from 'node:assert/strict';

import { initMatchingGame } from '../../src/lib/matching-game.js';

// jsdom has no layout, so a finished board has nothing to scroll into view.
window.scrollTo = () => {};
window.HTMLElement.prototype.scrollIntoView = () => {};

const WORDS = Array.from({ length: 60 }, (_, index) => ({
  lv: `vārds ${index}`,
  en: `word ${index}`,
}));

/** A page with the controls of Darbības Vārdi, plus those named in `extraButtons`. */
async function openBoard(extraButtons = []) {
  document.body.innerHTML = `
    <div id="lvList"></div><div id="trList"></div><span id="score"></span><p id="help"></p>
    <button id="btnNext"></button><button id="btnNew"></button>
    ${extraButtons.map((id) => `<button id="${id}"></button>`).join('')}
    <select id="countSelect"><option value="6" selected>6</option><option value="10">10</option></select>
    <input type="radio" name="mode" id="modeAll" checked />
    <input type="radio" name="mode" id="modeLocked" />`;
  const elements = Object.fromEntries(
    [...document.body.querySelectorAll('[id]')].map((node) => [node.id, node]),
  );
  const saves = [];
  const game = await new Promise((resolve) => {
    const created = initMatchingGame({
      elements,
      dataLoader: async () => WORDS,
      onProgress: (data) => saves.push(structuredClone(data)),
      onReady: () => resolve(created),
    });
  });
  return { elements, game, saves };
}

const boardIds = (game) => game.currentItems().map(({ id }) => id);

function matchFirstPair({ lvList, trList }) {
  lvList.querySelector('[data-key="0"]').click();
  trList.querySelector('[data-key="0"]').click();
}

test('New set replaces the fixed words and keeps the learning results', async () => {
  const { elements, game, saves } = await openBoard();
  elements.modeLocked.click();
  matchFirstPair(elements);
  const before = game.snapshot();
  const { order } = structuredClone(before.lockedSet);
  const stats = structuredClone(before.stats);
  assert.equal(order.length, 10);
  assert.equal(Object.keys(stats).length, 1);

  elements.btnNew.click();

  const after = saves.at(-1);
  assert.equal(after.settings.mode, 'locked');
  assert.equal(after.lockedSet.order.length, 10);
  assert.ok(after.lockedSet.order.every((id) => !order.includes(id)));
  assert.deepEqual(after.currentBoard.itemIds, after.lockedSet.order.slice(0, 6));
  assert.deepEqual(after.currentBoard.matchedIds, []);
  assert.deepEqual(after.stats, stats);
});

test('the next board goes on with the same fixed words', async () => {
  const { elements, game } = await openBoard();
  elements.modeLocked.click();
  const { order } = structuredClone(game.snapshot().lockedSet);
  for (const key of boardIds(game).keys()) {
    elements.lvList.querySelector(`[data-key="${key}"]`).click();
    elements.trList.querySelector(`[data-key="${key}"]`).click();
  }
  elements.btnNext.click();
  assert.deepEqual(game.snapshot().lockedSet.order, order);
  assert.deepEqual(boardIds(game), [...order.slice(6), ...order.slice(0, 2)]);
});

test('New set leaves the fixed words alone while the whole list is practised', async () => {
  const { elements, game } = await openBoard();
  elements.modeLocked.click();
  const { order } = structuredClone(game.snapshot().lockedSet);
  elements.modeAll.click();
  elements.btnNew.click();
  assert.equal(game.snapshot().settings.mode, 'all');
  assert.deepEqual(game.snapshot().lockedSet.order, order);
});

test('a page with its own button for new fixed words keeps New set for the next board', async () => {
  const { elements, game } = await openBoard(['btnNewMix']);
  elements.modeLocked.click();
  const { order } = structuredClone(game.snapshot().lockedSet);
  elements.btnNew.click();
  assert.deepEqual(game.snapshot().lockedSet.order, order);

  elements.btnNewMix.click();
  assert.ok(game.snapshot().lockedSet.order.every((id) => !order.includes(id)));
});
