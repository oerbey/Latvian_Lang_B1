/**
 * Kaķis pazudis — screen flow of a search by ear.
 *
 * Four neighbours leave voice messages. The learner marks two claims about each one as true, false
 * or not mentioned; two right marks cross the places of that neighbour off the map. Then they say
 * where the cat is, and can read every message. A round is not resumed after a reload, but each
 * answer is saved.
 */
import { recordAnswer } from '../../lib/answer-stats.js';
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, jumpIntoView, revealInCard } from '../../lib/exercise-screen.js';
import { getTranslationLanguage, loadLanguage, protectRound, t } from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { catMissingProgress } from '../../lib/progress/cat-missing.js';
import { loadVoice, say, stopVoice } from '../../lib/voice.js';
import {
  ANSWERS,
  CAT_POINTS,
  CLAIM_POINTS,
  claimId,
  EXAM_PLAYS,
  MESSAGES,
  MESSAGES_PATH,
  pickRound,
  PLACES,
} from './logic.js';

const GAME_ID = 'cat-missing';
const SLOW = 0.8;

const root = mustId('cm-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  error: mustId('cm-error'),
  step: mustId('cm-step'),
  points: mustId('cm-points'),
  progress: /** @type {HTMLProgressElement} */ (mustId('cm-progress')),
  map: mustId('cm-map'),
  cat: mustId('cm-cat'),
  label: mustId('cm-label'),
  prompt: mustId('cm-prompt'),
  hint: mustId('cm-hint'),
  player: mustId('cm-player'),
  play: button('cm-play'),
  playText: mustId('cm-play-text'),
  plays: mustId('cm-plays'),
  slow: button('cm-slow'),
  soundError: mustId('cm-sound-error'),
  claims: mustId('cm-claims'),
  feedback: mustId('cm-feedback'),
  feedbackTitle: mustId('cm-feedback-title'),
  feedbackText: mustId('cm-feedback-text'),
  check: button('cm-check'),
  next: button('cm-next'),
  quit: button('cm-quit'),
};
const placeButtons = /** @type {HTMLButtonElement[]} */ ([
  ...els.map.querySelectorAll('[data-place]'),
]);

const state = {
  /** @type {any} */
  progress: catMissingProgress.createDefault(),
  /** @type {import('./logic.js').Message[]} */
  messages: [],
  screen: 'start',
  /** @type {any} the open round: its level, messages, points and the places crossed off */
  round: null,
  isPlaying: false,
};
let saveProgress;

const panel = createExercisePanel('cm-panel', { onOpen: renderTotals });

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
  for (const node of document.querySelectorAll('#cm-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  const { bestScore, accuracy } = catMissingProgress.summarize(state.progress);
  mustId('cm-best').textContent = String(bestScore);
  mustId('cm-accuracy').textContent = `${accuracy ?? 0}%`;
}

/* ---------- The map and the score line ---------- */

const currentItem = () => state.round.items[state.round.index];
const isSearching = () => state.round.index === MESSAGES;

function renderHud() {
  const { index, points, isOver } = state.round;
  els.step.textContent = isSearching()
    ? t('catMissing.search')
    : t('catMissing.message', { current: index + 1, total: MESSAGES });
  els.points.textContent = t('catMissing.points', { points });
  els.progress.max = MESSAGES + 1;
  els.progress.value = index + Number(isOver || (!isSearching() && currentItem().isChecked));
}

function renderMap() {
  const { crossed, cat, isOver } = state.round;
  for (const node of placeButtons) {
    const { place } = node.dataset;
    const isCat = isOver && place === cat;
    node.disabled = !isSearching() || isOver || crossed.has(place);
    node.dataset.state = isCat ? 'cat' : crossed.has(place) ? 'empty' : 'open';
    node.querySelector('.visually-hidden').textContent = t(
      `catMissing.${isCat ? 'here' : crossed.has(place) ? 'empty' : 'open'}`,
    );
  }
  els.cat.toggleAttribute('hidden', !isOver);
  els.cat.dataset.place = isOver ? cat : '';
}

/* ---------- Sound ---------- */

const hasPlaysLeft = () =>
  state.round.level === 'help' || currentItem().isChecked || currentItem().plays < EXAM_PLAYS;

function renderPlayer() {
  const { plays, isChecked } = currentItem();
  const isExam = state.round.level === 'exam';
  els.play.disabled = !state.isPlaying && !hasPlaysLeft();
  els.play.dataset.playing = String(state.isPlaying);
  els.playText.textContent = t(state.isPlaying ? 'catMissing.stop' : 'common.listen');
  els.plays.textContent =
    isExam && !isChecked ? t('catMissing.playsLeft', { count: EXAM_PLAYS - plays }) : '';
  els.slow.hidden = isExam;
  els.slow.setAttribute('aria-pressed', String(state.round.isSlow));
}

function silence() {
  stopVoice();
  state.isPlaying = false;
}

async function togglePlay() {
  if (root.inert) return;
  if (state.isPlaying) return stopVoice();
  const item = currentItem();
  if (!hasPlaysLeft()) return;
  if (!item.isChecked) item.plays += 1;
  state.isPlaying = true;
  els.soundError.hidden = true;
  renderPlayer();
  const result = await say(item.message.text, { rate: state.round.isSlow ? SLOW : 1 });
  state.isPlaying = false;
  // The round can be over, or on its next message, before the sound has stopped.
  if (state.screen !== 'play' || isSearching() || currentItem() !== item) return;
  if (result === 'failed') {
    if (!item.isChecked) item.plays -= 1;
    els.soundError.hidden = false;
  }
  renderPlayer();
}

/* ---------- A message ---------- */

function renderMessage() {
  const { message } = currentItem();
  els.label.textContent = t('catMissing.from');
  els.prompt.textContent = message.neighbour;
  els.prompt.lang = 'lv';
  els.hint.hidden = true;
  els.player.hidden = false;
  els.soundError.hidden = true;
  els.claims.hidden = false;
  els.next.disabled = true;
  showFeedback('', {});
  renderClaims();
  renderPlayer();
  renderMap();
  renderHud();
  els.prompt.focus({ preventScroll: true });
  // On a short phone the map leaves no room for both claims, so they go first.
  jumpIntoView(els.claims);
  revealInCard(els.prompt.parentElement);
}

function renderClaims() {
  const { message, marks, isChecked } = currentItem();
  const isHelp = state.round.level === 'help';
  const { language } = state.progress;
  els.claims.replaceChildren(
    ...message.claims.map((claim, index) => {
      const group = document.createElement('div');
      const text = document.createElement('p');
      const choices = document.createElement('div');
      group.className = 'cm-claim';
      group.setAttribute('role', 'group');
      text.id = `cm-claim-${index}`;
      text.className = 'cm-claim__text';
      text.lang = 'lv';
      text.textContent = claim.lv;
      group.setAttribute('aria-labelledby', text.id);
      choices.className = 'cm-claim__choices';
      choices.append(...ANSWERS.map((answer, place) => drawChoice(index, answer, place)));
      group.append(text);
      if (isHelp) {
        const translation = document.createElement('p');
        translation.className = 'ex-meta';
        translation.lang = language;
        translation.textContent = claim[language];
        group.append(translation);
      }
      group.append(choices);
      if (isChecked) group.append(drawProof(claim));
      return group;
    }),
  );
  els.check.disabled = isChecked || marks.includes(null);
  els.claims.classList.toggle('is-marked', !marks.includes(null));
}

function drawChoice(index, answer, place) {
  const { message, marks, isChecked } = currentItem();
  const node = document.createElement('button');
  const isMarked = marks[index] === answer;
  node.type = 'button';
  node.className = 'ex-choice cm-choice';
  node.textContent = t(`catMissing.${answer}`);
  node.dataset.key = String(index * ANSWERS.length + place + 1);
  node.dataset.answer = answer;
  node.setAttribute('aria-pressed', String(isMarked));
  node.disabled = isChecked;
  if (isChecked && answer === message.claims[index].answer) node.classList.add('is-correct');
  else if (isChecked && isMarked) node.classList.add('is-wrong');
  node.addEventListener('click', () => mark(index, answer));
  return node;
}

/** The words that decide a claim. Nothing can be quoted for what was not mentioned. */
function drawProof({ quote }) {
  const proof = document.createElement('p');
  proof.className = 'cm-proof';
  if (quote) proof.lang = 'lv';
  proof.textContent = quote ? `„…${quote}…”` : t('catMissing.noProof');
  return proof;
}

function mark(index, answer) {
  const item = currentItem();
  if (item.isChecked || root.inert) return;
  item.marks[index] = answer;
  renderClaims();
  const open = item.marks.indexOf(null);
  const target = open < 0 ? els.check : els.claims.children[open].querySelector('button');
  target.focus({ preventScroll: true });
  // The button that appears now would cover the last choices on a short phone.
  if (open < 0) revealInCard(els.claims);
}

function check() {
  const item = currentItem();
  const { message, marks } = item;
  if (item.isChecked || marks.includes(null) || root.inert) return;
  const now = Date.now();
  const results = message.claims.map(({ answer }, index) => marks[index] === answer);
  const right = results.filter(Boolean).length;
  item.isChecked = true;
  state.round.points += right * CLAIM_POINTS;
  update({
    stats: results.reduce(
      (stats, isRight, index) => recordAnswer(stats, claimId(message, index), isRight, now),
      state.progress.stats,
    ),
    lastPlayedAt: new Date(now).toISOString(),
  });
  const isClear = right === results.length;
  if (isClear) for (const place of message.places) state.round.crossed.add(place);
  renderClaims();
  renderPlayer();
  renderMap();
  renderHud();
  showFeedback(isClear ? 'right' : 'wrong', {
    title: t(isClear ? 'catMissing.clear' : 'catMissing.unclear'),
    text: isClear
      ? t('catMissing.crossed', { places: message.places.map(nameOf).join(', ') })
      : t('catMissing.listenAgain'),
  });
  els.next.textContent = t('common.next');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
}

const nameOf = (place) => t(`catMissing.places.${place}`);

function showFeedback(tone, { title = '', text = '' }) {
  els.feedback.dataset.tone = tone;
  els.feedbackTitle.textContent = title;
  els.feedbackText.textContent = text;
  if (title) revealInCard(els.feedback);
}

/* ---------- The cat ---------- */

function renderSearch() {
  els.label.textContent = t('catMissing.search');
  els.prompt.textContent = t('catMissing.where');
  els.prompt.lang = document.documentElement.lang;
  els.hint.hidden = false;
  els.hint.textContent = t('catMissing.pickPlace');
  els.player.hidden = true;
  els.claims.hidden = true;
  els.check.disabled = true;
  els.next.disabled = true;
  showFeedback('', {});
  renderMap();
  renderHud();
  els.prompt.focus({ preventScroll: true });
  jumpIntoView(els.map);
}

function guess(place) {
  const { round } = state;
  if (!isSearching() || round.isOver || round.crossed.has(place) || root.inert) return;
  const isFound = place === round.cat;
  if (isFound) round.points += CAT_POINTS[round.misses];
  else {
    round.misses += 1;
    round.crossed.add(place);
  }
  round.isFound = isFound;
  round.isOver = isFound || round.misses === CAT_POINTS.length;
  renderMap();
  renderHud();
  if (!round.isOver) {
    showFeedback('wrong', {
      title: t('catMissing.notHere', { place: nameOf(place) }),
      text: t('catMissing.oneMore'),
    });
    return;
  }
  els.hint.hidden = true;
  showFeedback(isFound ? 'right' : 'wrong', {
    title: t(isFound ? 'catMissing.found' : 'catMissing.escaped'),
    text: t('catMissing.wasAt', { place: nameOf(round.cat) }),
  });
  els.next.textContent = t('common.finish');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
}

/* ---------- The round ---------- */

function startRound(level) {
  const { cat, messages } = pickRound(state.messages, state.progress.stats);
  state.round = {
    level,
    cat,
    items: messages.map((message) => ({
      message,
      marks: message.claims.map(() => null),
      plays: 0,
      isChecked: false,
    })),
    index: 0,
    points: 0,
    crossed: new Set(),
    isSlow: false,
    misses: 0,
    isFound: false,
    isOver: false,
  };
  showScreen('play');
  renderMessage();
}

function goOn() {
  if (state.screen !== 'play' || els.next.disabled || root.inert) return;
  silence();
  if (state.round.isOver) return finishRound();
  state.round.index += 1;
  if (isSearching()) renderSearch();
  else renderMessage();
}

function finishRound() {
  const { items, points, isFound, cat } = state.round;
  update({ bestScore: Math.max(state.progress.bestScore, points) });
  mustId('cm-summary-title').textContent = t(isFound ? 'catMissing.found' : 'catMissing.escaped');
  mustId('cm-summary-message').textContent = t('catMissing.wasAt', { place: nameOf(cat) });
  mustId('cm-summary-points').textContent = String(points);
  mustId('cm-summary-best').textContent = String(state.progress.bestScore);
  mustId('cm-messages').replaceChildren(
    ...items.map(({ message }) => {
      const entry = document.createElement('li');
      const name = document.createElement('strong');
      const listen = document.createElement('button');
      const text = document.createElement('p');
      name.textContent = message.neighbour;
      name.lang = 'lv';
      listen.type = 'button';
      listen.className = 'ex-open cm-listen';
      listen.textContent = t('common.listen');
      listen.setAttribute('aria-label', `${t('common.listen')}: ${message.neighbour}`);
      listen.addEventListener('click', () => say(message.text));
      text.lang = 'lv';
      text.textContent = message.text;
      entry.append(name, listen, text);
      return entry;
    }),
  );
  showScreen('summary');
  focusTitle();
}

function leaveRound() {
  state.round = null;
  silence();
  showScreen('start');
  focusTitle();
}

/* ---------- Saving and input ---------- */

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function restore(data) {
  const progress = data ?? catMissingProgress.createDefault();
  state.progress = { ...progress, language: getTranslationLanguage(progress.language) };
  state.round = null;
  silence();
  renderSettings();
  renderTotals();
  showScreen('start');
}

function setLanguage(language) {
  update({ language });
  renderSettings();
  if (state.screen === 'play' && !isSearching()) renderClaims();
}

function resetProgress() {
  if (!window.confirm(t('common.confirmClear'))) return;
  update({ ...catMissingProgress.createDefault(), language: state.progress.language });
  panel.close();
  leaveRound();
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
  if (event.key === ' ' && !event.target.closest('a, button') && !isSearching()) {
    event.preventDefault();
    togglePlay();
    return;
  }
  const choice = els.claims.querySelector(`button[data-key="${CSS.escape(event.key)}"]:enabled`);
  if (!choice || els.claims.hidden) return;
  event.preventDefault();
  /** @type {HTMLButtonElement} */ (choice).click();
}

function bindControls() {
  const levels = /** @type {NodeListOf<HTMLButtonElement>} */ (
    root.querySelectorAll('[data-level]')
  );
  for (const node of levels) node.addEventListener('click', () => startRound(node.dataset.level));
  for (const node of placeButtons) node.addEventListener('click', () => guess(node.dataset.place));
  els.play.addEventListener('click', togglePlay);
  els.slow.addEventListener('click', () => {
    state.round.isSlow = !state.round.isSlow;
    renderPlayer();
  });
  els.check.addEventListener('click', check);
  els.next.addEventListener('click', goOn);
  els.quit.addEventListener('click', leaveRound);
  mustId('cm-replay').addEventListener('click', () => {
    stopVoice();
    startRound(state.round.level);
  });
  mustId('cm-home').addEventListener('click', leaveRound);
  mustId('cm-reset').addEventListener('click', resetProgress);
  mustId('cm-scoring').textContent = t('catMissing.scoring', {
    claim: CLAIM_POINTS,
    first: CAT_POINTS[0],
    second: CAT_POINTS[1],
  });
  for (const node of document.querySelectorAll('#cm-panel [data-language]'))
    node.addEventListener('click', () =>
      setLanguage(/** @type {HTMLElement} */ (node).dataset.language),
    );
  document.addEventListener('keydown', handleKeydown);
  protectRound(() => state.screen === 'play');
}

window.render_game_to_text = () => {
  const { round } = state;
  const isPlay = state.screen === 'play';
  const item = isPlay && !isSearching() ? currentItem() : null;
  return JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    level: round?.level ?? null,
    message: item?.message.id ?? null,
    answers: item?.message.claims.map(({ answer }) => answer) ?? null,
    plays: item?.plays ?? null,
    isPlaying: state.isPlaying,
    isChecked: item?.isChecked ?? null,
    cat: round?.cat ?? null,
    open: round ? PLACES.filter((place) => !round.crossed.has(place)) : [],
    points: round?.points ?? 0,
  });
};

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    const [response] = await Promise.all([fetch(assetUrl(MESSAGES_PATH)), loadVoice()]);
    if (!response.ok) throw new Error(`Failed to load ${MESSAGES_PATH}: ${response.status}`);
    state.messages = await response.json();
    if (state.messages.length < MESSAGES) throw new Error('There are too few messages.');
    for (const node of root.querySelectorAll('[data-level]'))
      /** @type {HTMLButtonElement} */ (node).disabled = false;
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('cm-sync-status'),
      dialog: mustId('cm-sync-dialog'),
      compare: mustId('cm-sync-comparison'),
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
