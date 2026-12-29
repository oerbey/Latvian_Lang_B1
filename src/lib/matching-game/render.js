/**
 * @file matching-game/render.js
 * DOM rendering for the matching-game engine.
 *
 * Creates the word cards, renders the left/right lists, shows the
 * score, and marks matched and mismatched cards.
 */

import { shuffleInPlace } from '../utils.js';

/** Show how far the board is; the button for the next board waits until every pair is found. */
export function showScore(elements, score, total) {
  elements.score.textContent = `${score.right}/${total}`;
  if (elements.mistakes) elements.mistakes.textContent = String(score.wrong);
  if (elements.progress) {
    elements.progress.max = Math.max(1, total);
    elements.progress.value = score.right;
  }
  if (elements.btnNext) elements.btnNext.disabled = !total || score.right < total;
}

/** @param {'' | 'right' | 'wrong'} [tone] */
export function showHelp(elements, text, tone = '') {
  elements.help.textContent = text;
  elements.help.dataset.tone = tone;
}

export function createCard(text, key, list) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'ex-choice word-card';
  card.id = `${list}-${key}`;
  card.dataset.key = String(key);
  card.dataset.list = list;
  card.setAttribute('aria-pressed', 'false');
  card.setAttribute('aria-disabled', 'false');
  card.textContent = text;
  return card;
}

export function getTranslation(item, currentLang) {
  if (!item) return '';
  if (item[currentLang] !== undefined) return item[currentLang];
  if (item.translations && item.translations[currentLang] !== undefined) {
    return item.translations[currentLang];
  }
  return item.en || '';
}

export function renderRound({ elements, items, currentLang, onRoundRendered }) {
  elements.lvList.replaceChildren();
  elements.trList.replaceChildren();

  const lv = items.map((it, idx) => ({ key: idx, text: it.lv }));
  const tr = items.map((it, idx) => ({ key: idx, text: getTranslation(it, currentLang) }));

  lv.forEach((o) => {
    elements.lvList.appendChild(createCard(o.text, o.key, 'lv'));
  });
  // Shuffle a copy to preserve original key alignment with Latvian cards.
  shuffleInPlace(tr.slice()).forEach((o) => {
    elements.trList.appendChild(createCard(o.text, o.key, 'tr'));
  });

  onRoundRendered?.(items);
}

export function speakLV(state, speakLang, text) {
  if (!state.speakOn || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = speakLang;
  window.speechSynthesis.speak(u);
}

function releaseCards(list) {
  list.querySelectorAll(".word-card[aria-pressed='true']").forEach((el) => {
    el.setAttribute('aria-pressed', 'false');
  });
}

export function clearSelections(state, elements) {
  state.selections.lv = null;
  state.selections.tr = null;
  releaseCards(elements.lvList);
  releaseCards(elements.trList);
}

/** Mark the two cards of a wrong guess, or clear the marks when called without keys. */
export function markMismatch(elements, lvKey = null, trKey = null) {
  for (const [list, key] of [
    [elements.lvList, lvKey],
    [elements.trList, trKey],
  ]) {
    list.querySelectorAll('.word-card').forEach((el) => {
      el.classList.toggle('is-wrong', key !== null && el.dataset.key === String(key));
    });
  }
}

/**
 * Two words can share a translation, or one word can have two. Either card is then right, so
 * the chosen translation trades places with the one stored for this word.
 */
function acceptSameMeaning(state, elements) {
  const { lv, tr } = state.selections;
  const [word, other] = [state.current[lv], state.current[tr]];
  const sameMeaning =
    getTranslation(word, state.currentLang) === getTranslation(other, state.currentLang);
  if (lv === tr || (word.lv !== other.lv && !sameMeaning)) return;
  const card = (key) => elements.trList.querySelector(`[data-key="${key}"]`);
  const [own, chosen] = [card(lv), card(tr)];
  own.dataset.key = String(tr);
  chosen.dataset.key = String(lv);
  state.selections.tr = lv;
}

export function disablePair(key) {
  document.querySelectorAll(`.word-card[data-key="${key}"]`).forEach((el) => {
    el.setAttribute('aria-disabled', 'true');
    el.setAttribute('tabindex', '-1');
    el.setAttribute('aria-pressed', 'false');
    el.classList.add('is-matched');
  });
}

/**
 * Choose or release a card. Once each column has one, the attempt is marked and both are freed.
 * @returns {{ lv: number, tr: number, ok: boolean } | null} the attempt, as card keys
 */
export function chooseCard(state, elements, card) {
  const { list } = card.dataset;
  const key = Number(card.dataset.key);
  const chosen = state.selections[list] !== key;
  markMismatch(elements);
  releaseCards(list === 'lv' ? elements.lvList : elements.trList);
  card.setAttribute('aria-pressed', String(chosen));
  state.selections[list] = chosen ? key : null;
  if (state.selections.lv === null || state.selections.tr === null) return null;
  acceptSameMeaning(state, elements);
  const { lv, tr } = state.selections;
  const ok = lv === tr;
  if (ok) disablePair(lv);
  else markMismatch(elements, lv, tr);
  clearSelections(state, elements);
  return { lv, tr, ok };
}

/** Up and down move within a column, left and right between the columns. */
export function moveBetweenCards(event, elements) {
  const target = event.target.closest('.word-card');
  if (!target) return;
  const openCards = (list) =>
    Array.from(list.querySelectorAll('.word-card[aria-disabled="false"]'));
  const inLv = target.dataset.list === 'lv';
  const cards = openCards(inLv ? elements.lvList : elements.trList);
  const index = cards.indexOf(target);
  let next;
  if (event.key === 'ArrowDown') next = cards[index + 1] || cards[0];
  else if (event.key === 'ArrowUp') next = cards[index - 1] || cards[cards.length - 1];
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const across = openCards(event.key === 'ArrowLeft' ? elements.lvList : elements.trList);
    next = across.includes(target)
      ? target
      : across[Math.min(Math.max(index, 0), across.length - 1)];
  } else return;
  event.preventDefault();
  next?.focus();
}

/**
 * A keyboard press has no click count. Its matched card is out of play, so go on from the next
 * open word; a touch or mouse press leaves the focus alone.
 */
export function leaveMatchedCard(event, elements, card) {
  if (event.detail === 0 && card.getAttribute('aria-disabled') === 'true')
    elements.lvList.querySelector('.word-card[aria-disabled="false"]')?.focus();
}
