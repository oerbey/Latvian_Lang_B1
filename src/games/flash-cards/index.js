/**
 * Vārdu kartītes — screen flow, turning and swiping a card, and saving.
 *
 * Start -> play -> summary. The learner decides whether they knew a card, and every decision is
 * saved, so a round continues where it stopped.
 */
import { announceLive } from '../../lib/aria.js';
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { getTranslationLanguage, loadLanguage, t } from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { flashCardsProgress } from '../../lib/progress/flash-cards.js';
import { canSay, loadVoice, say, stopVoice } from '../../lib/voice.js';
import { loadDecks } from './data.js';
import {
  answerRound,
  applyAnswer,
  buildRound,
  describeCards,
  getFront,
  getTranslation,
  listCardIds,
  restoreRound,
  splitSentence,
} from './logic.js';

const GAME_ID = 'flash-cards';
const SWIPE_DISTANCE = 80;
/** Below this a finger that moved a little still counts as a tap. */
const TAP_SLOP = 10;

const root = mustId('fc-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const deckButtons = /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('[data-deck]')]);
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  live: mustId('fc-live'),
  error: mustId('fc-error'),
  resume: button('fc-resume'),
  known: mustId('fc-known'),
  deckName: mustId('fc-deck-name'),
  progress: /** @type {HTMLProgressElement} */ (mustId('fc-progress')),
  ask: mustId('fc-ask'),
  listen: button('fc-listen'),
  listenSentence: button('fc-listen-sentence'),
  card: button('fc-card'),
  turn: /** @type {HTMLElement} */ (root.querySelector('.fc-card__turn')),
  front: mustId('fc-front'),
  frontWord: mustId('fc-front-word'),
  frontNote: mustId('fc-front-note'),
  back: mustId('fc-back'),
  backWord: mustId('fc-back-word'),
  details: mustId('fc-details'),
  flip: button('fc-flip'),
  again: button('fc-again'),
  knew: button('fc-knew'),
  message: mustId('fc-summary-message'),
  firstTry: mustId('fc-summary-known'),
  mastered: mustId('fc-summary-mastered'),
  missed: mustId('fc-missed'),
  missedList: mustId('fc-missed-list'),
  quit: button('fc-quit'),
};

const state = {
  /** @type {any} */
  progress: flashCardsProgress.createDefault(),
  /** @type {Record<string, import('./logic.js').Card[]> | null} */
  decks: null,
  screen: 'start',
  /** @type {any} the open round, in the shape of a saved checkpoint */
  round: null,
  /** The answer has been seen, so the card can be graded. */
  revealed: false,
};
/** Replaced once the progress store is connected. */
let saveProgress;

const panel = createExercisePanel('fc-panel', { onOpen: renderTotals });

/* ---------- Screens ---------- */

function showScreen(name) {
  state.screen = name;
  els.quit.hidden = name !== 'play';
  for (const [key, screen] of Object.entries(screens)) screen.hidden = key !== name;
}

function focusTitle() {
  const title = /** @type {HTMLElement} */ (
    screens[state.screen].querySelector('.ex-prompt[tabindex]')
  );
  title.focus({ preventScroll: true });
  revealInCard(title.parentElement);
}

function renderStart() {
  if (!state.decks) return;
  for (const deckButton of deckButtons) {
    const ids = state.decks[deckButton.dataset.deck].map(({ id }) => id);
    const { total, mastered, due } = describeCards(ids, state.progress.records);
    deckButton.disabled = false;
    deckButton.querySelector('[data-deck-info]').textContent = t('flashCards.deckInfo', {
      total,
      mastered,
    });
    deckButton.querySelector('[data-deck-due]').textContent = due
      ? t('flashCards.deckDue', { count: due })
      : '';
  }
  els.resume.disabled = !savedRound();
}

function savedRound() {
  const { checkpoint } = state.progress;
  return checkpoint && restoreRound(checkpoint, state.decks[checkpoint.deck]);
}

function renderSettings() {
  for (const node of document.querySelectorAll('#fc-panel [data-front]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.front === state.progress.front),
    );
  for (const node of document.querySelectorAll('#fc-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  if (!state.decks) return;
  const totals = describeCards(listCardIds(state.decks), state.progress.records);
  for (const key of ['due', 'learning', 'mastered', 'fresh'])
    mustId(`fc-${key}-count`).textContent = String(totals[key]);
}

/* ---------- The card ---------- */

/** What a card asks, by what its front shows. */
const ASK = {
  lv: 'flashCards.askMeaning',
  translation: 'flashCards.askLatvian',
  sentence: 'flashCards.askMissing',
};

function currentCard() {
  return state.decks[state.round.deck].find(({ id }) => id === state.round.queue[0]);
}

function fillWord(node, { text, lang }) {
  node.textContent = text;
  node.lang = lang;
}

function detailLine(label, text, lang = 'lv') {
  const line = document.createElement('span');
  const value = document.createElement('strong');
  value.textContent = text;
  value.lang = lang;
  line.append(...(label ? [`${label}: `] : []), value);
  return line;
}

/** The example sentence with its word in bold, and what it means. */
function sentenceLines(card) {
  const { before, word, after } = splitSentence(card.sentence.lv);
  const sentence = document.createElement('span');
  sentence.className = 'fc-example';
  sentence.lang = 'lv';
  const strong = document.createElement('strong');
  strong.textContent = word;
  sentence.append(before, strong, after);
  const meaning = document.createElement('span');
  fillWord(meaning, getTranslation(card.sentence, state.progress.language));
  return [sentence, meaning];
}

/** What else is worth knowing about the word: its main forms, or how it is built. */
function buildDetails({ forms, parts, cases }) {
  const lines = Object.entries(cases ?? {}).map(([name, form]) =>
    detailLine(t(`flashCards.${name}`), form),
  );
  for (const tense of ['present', 'past'])
    if (forms?.[tense].length)
      lines.push(detailLine(t(`flashCards.${tense}`), forms[tense].join(', ')));
  if (parts) lines.push(detailLine('', `${parts.prefix}- + ${parts.base}`));
  return lines;
}

function renderCard() {
  const card = currentCard();
  stopVoice();
  const latvian = { text: card.lv, lang: 'lv' };
  const translation = getTranslation(card, state.progress.language);
  const front = getFront(card, state.progress.front);
  turnTo('front', { instant: true });
  setRevealed(false);
  const details = buildDetails(card);
  els.frontNote.textContent = '';
  if (front === 'sentence') {
    const { before, word, after } = splitSentence(card.sentence.lv);
    fillWord(els.frontWord, { text: `${before}_____${after}`, lang: 'lv' });
    fillWord(els.frontNote, getTranslation(card.sentence, state.progress.language));
    fillWord(els.backWord, { text: word, lang: 'lv' });
    details.unshift(detailLine(card.lv, translation.text, translation.lang));
  } else {
    fillWord(els.frontWord, front === 'lv' ? latvian : translation);
    fillWord(els.backWord, front === 'lv' ? translation : latvian);
  }
  if (card.sentence) details.push(...sentenceLines(card));
  els.card.toggleAttribute('data-sentence', front === 'sentence');
  els.details.replaceChildren(...details);
  els.ask.textContent = t(ASK[front]);

  const { deck, known, queue } = state.round;
  const total = known.length + queue.length;
  els.known.textContent = t('flashCards.known', { known: known.length, total });
  els.deckName.textContent = t(`flashCards.${deck}`);
  els.progress.max = total;
  els.progress.value = known.length;
  announceLive(
    els.live,
    [els.known, els.frontWord, els.frontNote]
      .map((node) => node.textContent)
      .filter(Boolean)
      .join('. '),
  );
}

/** The next word must not show its answer while the card turns back, so that turn is instant. */
function turnTo(side, { instant = false } = {}) {
  els.turn.style.transition = instant ? 'none' : '';
  els.card.dataset.side = side;
  els.front.setAttribute('aria-hidden', String(side === 'back'));
  els.back.setAttribute('aria-hidden', String(side === 'front'));
  if (instant) {
    void els.turn.offsetWidth;
    els.turn.style.transition = '';
  }
}

function setRevealed(revealed) {
  state.revealed = revealed;
  els.flip.disabled = revealed;
  els.again.disabled = !revealed;
  els.knew.disabled = !revealed;
  // The Latvian word is the answer when the card starts with its translation.
  const { lv, sentence } = currentCard();
  els.listen.hidden = !canSay(lv) || (!revealed && state.progress.front !== 'lv');
  els.listenSentence.hidden = !revealed || !sentence || !canSay(toPlain(sentence.lv));
}

function turnCard() {
  const toBack = els.card.dataset.side === 'front';
  turnTo(toBack ? 'back' : 'front');
  if (!toBack) return;
  // The button that showed the answer is gone now, so the card keeps the keyboard's place.
  if (!state.revealed) setRevealed(true);
  els.card.focus({ preventScroll: true });
  announceLive(
    els.live,
    [els.backWord, ...els.details.children].map((node) => node.textContent).join('. '),
  );
}

/* ---------- Round ---------- */

function openRound(round) {
  setRound(round);
  showScreen('play');
  renderCard();
  els.card.focus({ preventScroll: true });
  revealInCard(els.ask.parentElement);
}

function startRound(deck) {
  const queue = buildRound(state.decks[deck], state.progress.records);
  openRound({ deck, queue, known: [], missed: [] });
}

/** Keep the open round as the place to continue from; a finished one leaves nothing to resume. */
function setRound(round, changes = {}) {
  state.round = round;
  update({ ...changes, checkpoint: round?.queue.length ? round : null });
}

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function grade(knew) {
  if (state.screen !== 'play' || !state.revealed || root.inert) return;
  const now = Date.now();
  const [id] = state.round.queue;
  const { records } = state.progress;
  setRound(answerRound(state.round, knew), {
    records: { ...records, [id]: applyAnswer(records[id], knew, now) },
    lastAnswerISO: new Date(now).toISOString(),
  });
  if (state.round.queue.length) {
    renderCard();
    els.card.focus({ preventScroll: true });
  } else finishRound();
}

function finishRound() {
  const { deck, known, missed } = state.round;
  const cards = state.decks[deck];
  const { total, mastered } = describeCards(
    cards.map(({ id }) => id),
    state.progress.records,
  );
  els.message.textContent = t(missed.length ? 'flashCards.nextReview' : 'flashCards.allKnown');
  els.firstTry.textContent = `${known.length - missed.length}/${known.length}`;
  els.mastered.textContent = `${mastered}/${total}`;
  els.missed.hidden = missed.length === 0;
  els.missedList.replaceChildren(
    ...missed.map((id) => {
      const card = cards.find((entry) => entry.id === id);
      const item = document.createElement('li');
      const word = document.createElement('strong');
      const translation = document.createElement('span');
      fillWord(word, { text: card.lv, lang: 'lv' });
      fillWord(translation, getTranslation(card, state.progress.language));
      item.append(word, translation);
      return item;
    }),
  );
  renderStart();
  showScreen('summary');
  focusTitle();
}

function goToStart() {
  renderStart();
  showScreen('start');
  focusTitle();
}

/* ---------- Input ---------- */

/** Follow the finger, then grade the card or let it slide back. */
function bindSwipe() {
  let start = null;
  let shift = 0;

  function move(value) {
    shift = value;
    els.card.style.setProperty('--fc-shift', `${value}px`);
    if (Math.abs(value) < SWIPE_DISTANCE) delete els.card.dataset.swipe;
    else els.card.dataset.swipe = value > 0 ? 'knew' : 'again';
  }

  els.card.addEventListener('pointerdown', (event) => {
    // The previous swipe is over, whether or not the browser followed it with a click.
    move(0);
    if (event.pointerType === 'mouse' || !state.revealed) return;
    start = event.clientX;
    els.card.setPointerCapture(event.pointerId);
  });
  els.card.addEventListener('pointermove', (event) => {
    if (start !== null) move(event.clientX - start);
  });
  els.card.addEventListener('pointerup', () => {
    if (start === null) return;
    start = null;
    const distance = shift;
    if (Math.abs(distance) > TAP_SLOP) {
      // A swipe can end in a click, which would turn the card.
      window.addEventListener('click', stopClick, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stopClick, { capture: true }), 0);
    }
    move(0);
    if (Math.abs(distance) >= SWIPE_DISTANCE) grade(distance > 0);
  });
  els.card.addEventListener('pointercancel', () => {
    start = null;
    move(0);
  });
}

function stopClick(event) {
  event.stopPropagation();
  event.preventDefault();
}

function handleKeydown(event) {
  if (
    state.screen !== 'play' ||
    root.hidden ||
    root.inert ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.target.closest('dialog')
  )
    return;
  if (event.key === ' ' && !event.target.closest('a, button')) turnCard();
  else if (['ArrowLeft', '1'].includes(event.key)) grade(false);
  else if (['ArrowRight', '2'].includes(event.key)) grade(true);
  else return;
  event.preventDefault();
}

/** The example sentence without the brackets around its word. */
const toPlain = (sentence) => Object.values(splitSentence(sentence)).join('');

/** A device lists its voices late, and one of them may be Latvian. */
function refreshListen() {
  if (state.screen === 'play' && state.round) setRevealed(state.revealed);
}

/** A setting changes the open card at once, which starts it again from its front. */
function changeSetting(key, value) {
  update({ [key]: value });
  renderSettings();
  if (state.screen === 'play') renderCard();
}

function resetProgress() {
  if (!window.confirm(t('common.confirmClear'))) return;
  const { front, language } = state.progress;
  state.round = null;
  update({ ...flashCardsProgress.createDefault(), front, language });
  panel.close();
  goToStart();
  announceLive(els.live, t('common.progressCleared'));
}

function bindControls() {
  for (const deckButton of deckButtons)
    deckButton.addEventListener('click', () => startRound(deckButton.dataset.deck));
  els.resume.addEventListener('click', () => openRound(savedRound()));
  els.card.addEventListener('click', turnCard);
  els.flip.addEventListener('click', turnCard);
  els.again.addEventListener('click', () => grade(false));
  els.knew.addEventListener('click', () => grade(true));
  els.listen.addEventListener('click', () => say(currentCard().lv));
  els.listenSentence.addEventListener('click', () => say(toPlain(currentCard().sentence.lv)));
  mustId('fc-replay').addEventListener('click', () => startRound(state.round.deck));
  mustId('fc-home').addEventListener('click', goToStart);
  els.quit.addEventListener('click', () => {
    setRound(null);
    goToStart();
  });
  mustId('fc-reset').addEventListener('click', resetProgress);
  for (const node of document.querySelectorAll('#fc-panel [data-front], #fc-panel [data-language]'))
    node.addEventListener('click', () => {
      const { front, language } = /** @type {HTMLElement} */ (node).dataset;
      if (front) changeSetting('front', front);
      else changeSetting('language', language);
    });
  bindSwipe();
  document.addEventListener('keydown', handleKeydown);
  window.speechSynthesis?.addEventListener?.('voiceschanged', refreshListen);
}

function restore(data) {
  const progress = data ?? flashCardsProgress.createDefault();
  state.progress = { ...progress, language: getTranslationLanguage(progress.language) };
  state.round = null;
  renderSettings();
  renderStart();
  showScreen('start');
}

window.render_game_to_text = () =>
  JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    deck: state.round?.deck ?? null,
    card: state.screen === 'play' ? state.round.queue[0] : null,
    side: els.card.dataset.side,
    remaining: state.round?.queue.length ?? state.progress.checkpoint?.queue.length ?? 0,
    answered: Object.values(state.progress.records).reduce((sum, { seen }) => sum + seen, 0),
  });

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    [state.decks] = await Promise.all([loadDecks(), loadVoice()]);
    // Connected only now, because a saved round needs its cards.
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('fc-sync-status'),
      dialog: mustId('fc-sync-dialog'),
      compare: mustId('fc-sync-comparison'),
      getScreen: () => root,
      beforeCheck: panel.close,
      restore,
      describeConflict: (local, cloud) =>
        t('sync.compareAnswers', {
          local: flashCardsProgress.summarize(local).attempts,
          cloud: flashCardsProgress.summarize(cloud).attempts,
        }),
    });
  } catch (error) {
    console.error(error);
    els.error.textContent = t('common.loadError');
    els.error.hidden = false;
    root.hidden = false;
  } finally {
    hideLoading();
  }
}

await init();
