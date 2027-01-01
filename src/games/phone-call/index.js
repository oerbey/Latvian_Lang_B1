/**
 * Zvans par sludinājumu — screen flow of two phone calls.
 *
 * Four details of an ad are smudged. The learner builds a question from word tiles for each of
 * them; a right one is answered and fills in the ad. Every question asked drains the battery, and
 * the call ends when it is empty. A round is not resumed after a reload, but each answer is saved.
 */
import { recordAnswer } from '../../lib/answer-stats.js';
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { getTranslationLanguage, loadLanguage, protectRound, t } from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { phoneCallProgress } from '../../lib/progress/phone-call.js';
import { canSay, loadVoice, say, stopVoice } from '../../lib/voice.js';
import {
  ADS_PATH,
  BATTERY,
  buildTiles,
  CALLS,
  capitalise,
  checkQuestion,
  FULL_AD_BONUS,
  pickAds,
  POINTS,
  questionId,
  toSentence,
  toWords,
} from './logic.js';

const GAME_ID = 'phone-call';
const LOW_BATTERY = 2;

const root = mustId('pc-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  error: mustId('pc-error'),
  call: mustId('pc-call'),
  points: mustId('pc-points'),
  battery: mustId('pc-battery'),
  batteryBars: mustId('pc-battery-bars'),
  batteryText: mustId('pc-battery-text'),
  progress: /** @type {HTMLProgressElement} */ (mustId('pc-progress')),
  emoji: mustId('pc-emoji'),
  title: mustId('pc-ad-title'),
  titleTranslation: mustId('pc-ad-translation'),
  text: mustId('pc-ad-text'),
  details: mustId('pc-details'),
  prompt: mustId('pc-prompt'),
  translation: mustId('pc-translation'),
  line: mustId('pc-line'),
  spoken: mustId('pc-spoken'),
  tiles: mustId('pc-tiles'),
  feedback: mustId('pc-feedback'),
  feedbackTitle: mustId('pc-feedback-title'),
  feedbackReply: mustId('pc-feedback-reply'),
  listen: button('pc-listen'),
  feedbackText: mustId('pc-feedback-text'),
  ask: button('pc-ask'),
  next: button('pc-next'),
  quit: button('pc-quit'),
};

const state = {
  /** @type {any} */
  progress: phoneCallProgress.createDefault(),
  ads: [],
  screen: 'start',
  /** @type {any} the open round: its level, calls, points and which call is on the line */
  round: null,
};
let saveProgress;

const panel = createExercisePanel('pc-panel', { onOpen: renderTotals });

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

function renderSettings() {
  for (const node of document.querySelectorAll('#pc-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  const { bestScore, accuracy } = phoneCallProgress.summarize(state.progress);
  mustId('pc-best').textContent = String(bestScore);
  mustId('pc-accuracy').textContent = `${accuracy ?? 0}%`;
}

/* ---------- The ad and the score line ---------- */

const currentCall = () => state.round.calls[state.round.index];
/** The detail that has to be found out now: its question, tiles, line and result. */
const currentItem = () => currentCall().items[currentCall().index];

function renderHud() {
  const { calls, index, points } = state.round;
  const { battery } = currentCall();
  els.call.textContent = t('phoneCall.call', { current: index + 1, total: calls.length });
  els.points.textContent = t('phoneCall.points', { points });
  els.batteryText.textContent = t('phoneCall.battery', { left: battery, total: BATTERY });
  els.battery.classList.toggle('ex-chip--warn', battery <= LOW_BATTERY);
  els.batteryBars.replaceChildren(
    ...Array.from({ length: BATTERY }, (_, bar) => {
      const node = document.createElement('i');
      node.classList.toggle('is-full', bar < battery);
      return node;
    }),
  );
  const items = calls.flatMap((call) => call.items);
  els.progress.max = items.length;
  els.progress.value = items.filter(({ outcome }) => outcome).length;
}

function renderAd() {
  const { ad, items, index } = currentCall();
  els.emoji.textContent = ad.emoji;
  els.title.textContent = ad.title;
  els.text.textContent = ad.text;
  els.details.replaceChildren(
    ...items.map(({ question, outcome }, position) => {
      const row = document.createElement('div');
      const label = document.createElement('dt');
      const value = document.createElement('dd');
      label.textContent = question.label;
      if (outcome === 'answered') {
        value.className = 'pc-written';
        value.textContent = question.value;
      } else {
        const smudge = document.createElement('span');
        const hidden = document.createElement('span');
        smudge.className = 'pc-smudge';
        hidden.className = 'visually-hidden';
        hidden.lang = document.documentElement.lang;
        hidden.textContent = t('phoneCall.smudged');
        value.append(smudge, hidden);
      }
      if (position === index) row.setAttribute('aria-current', 'step');
      row.append(label, value);
      return row;
    }),
  );
}

/* ---------- A question ---------- */

function renderTranslation() {
  const { language } = state.progress;
  const { question } = currentItem();
  // At the exam level the ad itself has to say what is missing.
  els.translation.hidden = state.round.level === 'exam';
  els.translation.textContent = t('phoneCall.find', { what: question[language] });
  els.translation.lang = document.documentElement.lang;
  els.titleTranslation.textContent = currentCall().ad[language];
  els.titleTranslation.lang = language;
}

function renderQuestion() {
  const item = currentItem();
  stopVoice();
  els.prompt.textContent = item.question.label;
  renderTranslation();
  showFeedback('', {});
  renderAd();
  renderHud();
  renderTiles();
  els.next.disabled = true;
  els.prompt.focus({ preventScroll: true });
  // A short phone has no room for the ad and all the words, so the words go first. This jumps,
  // because the reveal below would stop a smooth scroll before the words are in view.
  els.tiles.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  revealInCard(els.prompt.parentElement);
}

const lineWords = ({ line, tiles }) => line.map((tile) => (tile === null ? '' : tiles[tile].word));
const isFull = ({ line }) => !line.includes(null);

function renderTiles() {
  const item = currentItem();
  const { tiles, line, outcome } = item;
  els.line.replaceChildren(
    ...line.map((tile, place) => {
      if (tile === null) {
        const gap = document.createElement('span');
        gap.className = 'pc-place';
        return gap;
      }
      const { word } = tiles[tile];
      const text = place ? word : capitalise(word);
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'pc-place pc-place--word';
      node.textContent = text;
      node.disabled = Boolean(outcome);
      if (outcome === 'answered') node.classList.add('is-correct');
      node.addEventListener('click', () => takeBack(place));
      return node;
    }),
  );
  const mark = document.createElement('span');
  mark.className = 'pc-mark';
  mark.textContent = '?';
  els.line.append(mark);
  els.spoken.textContent = lineWords(item).filter(Boolean).join(' ');
  els.tiles.hidden = Boolean(outcome);
  els.tiles.replaceChildren(
    ...tiles.map(({ word, struck, trap }, position) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'ex-choice pc-tile';
      node.textContent = word;
      node.dataset.key = String(position + 1);
      node.dataset.trap = String(Boolean(trap));
      node.classList.toggle('is-used', line.includes(position));
      node.classList.toggle('is-wrong', Boolean(struck));
      node.disabled = Boolean(struck) || line.includes(position);
      node.addEventListener('click', () => place(position));
      return node;
    }),
  );
  els.ask.disabled = Boolean(outcome) || !isFull(item);
}

const isLocked = () => Boolean(currentItem().outcome) || root.inert;

function place(position) {
  const item = currentItem();
  const free = item.line.indexOf(null);
  if (isLocked() || free < 0) return;
  item.line[free] = position;
  renderTiles();
  const target = isFull(item) ? els.ask : els.tiles.querySelector('button:enabled');
  /** @type {HTMLElement} */ (target)?.focus({ preventScroll: true });
}

function takeBack(position) {
  const item = currentItem();
  if (isLocked()) return;
  const tile = item.line[position];
  item.line[position] = null;
  renderTiles();
  /** @type {HTMLElement} */ (els.tiles.children[tile]).focus({ preventScroll: true });
}

function ask() {
  const item = currentItem();
  if (isLocked() || !isFull(item)) return;
  const result = checkQuestion(item.question, lineWords(item));
  if (result === 'order') return askAgain(item);
  currentCall().battery -= 1;
  if (!item.misses) countFirstTry(item, result === 'right');
  if (result === 'right') answer(item);
  else reject(item);
}

/** The words are right, so nobody is confused for long and the battery stays as it was. */
function askAgain(item) {
  const [first] = toWords(item.question.question);
  const isOpened = lineWords(item)[0] === first;
  showFeedback('hint', {
    title: t('phoneCall.order'),
    text: isOpened ? t('phoneCall.orderOther') : t('phoneCall.orderFirst', { word: first }),
  });
}

/** Accuracy counts first tries only; later ones have fewer tiles to choose from. */
function countFirstTry({ id }, correct) {
  const now = Date.now();
  update({
    stats: recordAnswer(state.progress.stats, id, correct, now),
    lastPlayedAt: new Date(now).toISOString(),
  });
}

function answer(item) {
  item.outcome = 'answered';
  state.round.points += POINTS[Math.min(item.misses, POINTS.length - 1)];
  settle();
  showFeedback('right', {
    title: t('common.correct'),
    reply: item.question.reply,
    text: isCutOff() ? t('phoneCall.batteryEmpty') : '',
  });
}

function reject(item) {
  const wrong = item.line.filter((tile) => item.tiles[tile].trap);
  const rules = wrong.map((tile) => explain(item.tiles[tile].trap)).join(' ');
  item.misses += 1;
  item.line = item.line.map((tile) => (wrong.includes(tile) ? null : tile));
  for (const tile of wrong) item.tiles[tile].struck = true;
  if (!currentCall().battery) {
    item.outcome = 'missed';
    settle();
    const sentence = t('phoneCall.answer', { question: item.question.question });
    showFeedback('wrong', {
      title: t('phoneCall.batteryEmpty'),
      text: `${rules} ${sentence}`,
    });
    return;
  }
  renderHud();
  renderTiles();
  showFeedback('wrong', { title: t('phoneCall.confused'), text: rules });
  /** @type {HTMLElement} */ (els.tiles.querySelector('button:enabled'))?.focus({
    preventScroll: true,
  });
}

/** The rule that a wrong tile breaks. */
function explain({ word, rule, right }) {
  return t(`phoneCall.rules.${rule}`, {
    wrong: word,
    right,
    about: rule === 'question' ? t(`phoneCall.about.${word}`) : '',
  });
}

function settle() {
  renderAd();
  renderHud();
  renderTiles();
  els.next.textContent = t(isLastQuestion() ? 'common.finish' : 'common.next');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
}

function showFeedback(tone, { title = '', reply = '', text = '' }) {
  els.feedback.dataset.tone = tone;
  els.feedbackTitle.textContent = title;
  els.feedbackReply.textContent = reply && `— ${reply}`;
  els.listen.hidden = !reply || !canSay(reply);
  els.feedbackText.textContent = text;
  if (title) revealInCard(els.feedback);
}

/* ---------- The round ---------- */

/** The battery ran out before the last detail. */
const isCutOff = () =>
  !currentCall().battery && currentCall().index < currentCall().items.length - 1;
const isCallOver = () => isCutOff() || currentCall().index === currentCall().items.length - 1;
const isLastQuestion = () => isCallOver() && state.round.index === state.round.calls.length - 1;

function openCall(ad, level) {
  return {
    ad,
    index: 0,
    battery: BATTERY,
    items: ad.questions.map((question) => ({
      id: questionId(ad, question),
      question,
      tiles: buildTiles(question, level),
      line: toWords(question.question).map(() => null),
      misses: 0,
      /** @type {'' | 'answered' | 'missed'} */
      outcome: '',
    })),
  };
}

function startRound(level) {
  state.round = {
    level,
    calls: pickAds(state.ads, state.progress.stats).map((ad) => openCall(ad, level)),
    index: 0,
    points: 0,
  };
  showScreen('play');
  renderQuestion();
}

function goOn() {
  if (state.screen !== 'play' || !currentItem().outcome || root.inert) return;
  if (!isCallOver()) currentCall().index += 1;
  else {
    closeCall();
    if (state.round.index === state.round.calls.length - 1) return finishRound();
    state.round.index += 1;
  }
  renderQuestion();
}

function closeCall() {
  const { items } = currentCall();
  for (const item of items) item.outcome ||= 'missed';
  if (items.every(({ outcome }) => outcome === 'answered')) state.round.points += FULL_AD_BONUS;
}

function finishRound() {
  const { calls, points } = state.round;
  const items = calls.flatMap((call) => call.items);
  const found = items.filter(({ outcome }) => outcome === 'answered').length;
  const isFullRound = found === items.length;
  update({ bestScore: Math.max(state.progress.bestScore, points) });
  mustId('pc-summary-title').textContent = t(
    isFullRound ? 'phoneCall.endFull' : 'phoneCall.endPart',
  );
  mustId('pc-summary-message').textContent = t('phoneCall.endText', {
    found,
    total: items.length,
  });
  mustId('pc-summary-points').textContent = String(points);
  mustId('pc-summary-best').textContent = String(state.progress.bestScore);
  mustId('pc-questions').replaceChildren(
    ...calls.flatMap(({ ad, items: asked }) =>
      asked.map(({ question, outcome }) => {
        const entry = document.createElement('li');
        const emoji = document.createElement('span');
        const sentence = document.createElement('strong');
        const reply = document.createElement('span');
        const result = document.createElement('small');
        entry.dataset.state = outcome;
        emoji.textContent = ad.emoji;
        emoji.setAttribute('aria-hidden', 'true');
        sentence.lang = 'lv';
        sentence.textContent = question.question;
        reply.lang = 'lv';
        reply.textContent = question.reply;
        result.textContent = t(`phoneCall.${outcome}`);
        entry.append(emoji, sentence, reply, result);
        return entry;
      }),
    ),
  );
  showScreen('summary');
  focusTitle();
}

function leaveRound() {
  state.round = null;
  stopVoice();
  showScreen('start');
  focusTitle();
}

/* ---------- Saving and input ---------- */

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function restore(data) {
  const progress = data ?? phoneCallProgress.createDefault();
  state.progress = { ...progress, language: getTranslationLanguage(progress.language) };
  state.round = null;
  renderSettings();
  renderTotals();
  showScreen('start');
}

function setLanguage(language) {
  update({ language });
  renderSettings();
  if (state.screen === 'play') renderTranslation();
}

function resetProgress() {
  if (!window.confirm(t('common.confirmClear'))) return;
  update({ ...phoneCallProgress.createDefault(), language: state.progress.language });
  panel.close();
  leaveRound();
}

function handleKeydown(event) {
  if (
    state.screen !== 'play' ||
    root.hidden ||
    root.inert ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.target.closest('dialog')
  )
    return;
  if (event.key === 'Backspace') {
    const { line } = currentItem();
    const last = line.filter((tile) => tile !== null).at(-1);
    if (last === undefined) return;
    event.preventDefault();
    takeBack(line.indexOf(last));
    return;
  }
  const tile = els.tiles.querySelector(`button[data-key="${CSS.escape(event.key)}"]:enabled`);
  if (!tile) return;
  event.preventDefault();
  /** @type {HTMLButtonElement} */ (tile).click();
}

function bindControls() {
  const levels = /** @type {NodeListOf<HTMLButtonElement>} */ (
    root.querySelectorAll('[data-level]')
  );
  for (const node of levels) node.addEventListener('click', () => startRound(node.dataset.level));
  els.ask.addEventListener('click', ask);
  els.next.addEventListener('click', goOn);
  els.listen.addEventListener('click', () => {
    const { question, reply } = currentItem().question;
    say([question, reply]);
  });
  els.quit.addEventListener('click', leaveRound);
  mustId('pc-replay').addEventListener('click', () => startRound(state.round.level));
  mustId('pc-home').addEventListener('click', leaveRound);
  mustId('pc-reset').addEventListener('click', resetProgress);
  mustId('pc-bonus').textContent = t('phoneCall.bonus', { points: FULL_AD_BONUS });
  for (const node of document.querySelectorAll('#pc-panel [data-language]'))
    node.addEventListener('click', () =>
      setLanguage(/** @type {HTMLElement} */ (node).dataset.language),
    );
  document.addEventListener('keydown', handleKeydown);
  protectRound(() => state.screen === 'play');
}

window.render_game_to_text = () => {
  const { round } = state;
  const isPlaying = state.screen === 'play';
  const item = isPlaying ? currentItem() : null;
  return JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    level: round?.level ?? null,
    question: item?.id ?? null,
    answer: item ? toWords(item.question.question) : null,
    line: item
      ? toSentence(
          lineWords(item)
            .filter(Boolean)
            .concat(isFull(item) ? [] : '…'),
        )
      : null,
    outcome: item?.outcome ?? null,
    battery: isPlaying ? currentCall().battery : null,
    points: round?.points ?? 0,
  });
};

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    const response = await fetch(assetUrl(ADS_PATH));
    if (!response.ok) throw new Error(`Failed to load ${ADS_PATH}: ${response.status}`);
    state.ads = await response.json();
    await loadVoice();
    if (state.ads.length < CALLS) throw new Error('There are too few ads.');
    for (const node of root.querySelectorAll('[data-level]'))
      /** @type {HTMLButtonElement} */ (node).disabled = false;
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('pc-sync-status'),
      dialog: mustId('pc-sync-dialog'),
      compare: mustId('pc-sync-comparison'),
      getScreen: () => root,
      beforeCheck: panel.close,
      restore,
      describeConflict: (local, cloud) =>
        t('sync.compareBest', { local: local.bestScore, cloud: cloud.bestScore }),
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
