/**
 * Ledus iet! — screen flow of a river crossing.
 *
 * Every jump is a sentence with a gap. A wrong floe cracks and the learner tries again on the ones
 * that are left. A crossing is not resumed after a reload, but each answer is saved for its
 * sentence.
 */
import { recordAnswer } from '../../lib/answer-stats.js';
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { getTranslationLanguage, loadLanguage, protectRound, t } from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { ledusIetProgress } from '../../lib/progress/ledus-iet.js';
import {
  buildCrossing,
  DRY_BONUS,
  joinNouns,
  LIVES,
  POINTS,
  SENTENCES_PATH,
  solve,
} from './logic.js';

const GAME_ID = 'ledus-iet';
/** The middle of the bank, where a crossing starts. */
const START_COLUMN = 1;

const root = mustId('li-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  error: mustId('li-error'),
  jump: mustId('li-jump'),
  points: mustId('li-points'),
  lives: mustId('li-lives'),
  progress: /** @type {HTMLProgressElement} */ (mustId('li-progress')),
  ask: mustId('li-ask'),
  sentence: mustId('li-sentence'),
  translation: mustId('li-translation'),
  distance: mustId('li-distance'),
  floes: mustId('li-floes'),
  stand: mustId('li-stand'),
  cat: mustId('li-cat'),
  feedback: mustId('li-feedback'),
  feedbackTitle: mustId('li-feedback-title'),
  feedbackText: mustId('li-feedback-text'),
  next: button('li-next'),
  quit: button('li-quit'),
};
const rivers = /** @type {NodeListOf<HTMLButtonElement>} */ (root.querySelectorAll('[data-river]'));

const state = {
  /** @type {any} */
  progress: ledusIetProgress.createDefault(),
  sentences: [],
  screen: 'start',
  /** @type {any} the open crossing: its jumps, lives, points and where the cat stands */
  crossing: null,
  /** Whether this jump is over, by the right floe or the last life. */
  settled: false,
};
let saveProgress;

const panel = createExercisePanel('li-panel', { onOpen: renderTotals });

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
  for (const node of document.querySelectorAll('#li-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  const { bestScore, accuracy } = ledusIetProgress.summarize(state.progress);
  mustId('li-best').textContent = String(bestScore);
  mustId('li-accuracy').textContent = `${accuracy ?? 0}%`;
}

/* ---------- A jump ---------- */

const currentJump = () => state.crossing.jumps[state.crossing.index];
/** The word that stays in the sentence and that the missing one agrees with. */
const pairOf = ({ sentence, gap }) => solve(sentence)[gap === 'noun' ? 'adjective' : 'noun'];
const lemmaOf = ({ sentence, gap }) => (gap === 'noun' ? sentence.noun.id : sentence.adjective);

function renderHud() {
  const { jumps, index, points, lives } = state.crossing;
  els.jump.textContent = t('ledusIet.jump', { current: index + 1, total: jumps.length });
  els.points.textContent = t('ledusIet.points', { points });
  els.lives.textContent = t('ledusIet.lives', { lives });
  els.progress.max = jumps.length;
  els.progress.value = index + Number(state.settled);
  els.distance.textContent = t('ledusIet.distance', {
    count: jumps.length - index - Number(state.settled),
  });
}

/** The sentence with its gap, or with the answer in it. */
function renderSentence(jump, answer) {
  const { sentence, gap } = jump;
  const blank = document.createElement('span');
  blank.className = `ex-gap${answer ? ' is-correct' : ''}`;
  blank.textContent = answer ?? '…';
  const pair = pairOf(jump);
  const words = gap === 'noun' ? [`${pair} `, blank] : [blank, ` ${pair}`];
  els.sentence.replaceChildren(`${sentence.before} `, ...words, joinAfter(sentence.after));
}

/** Punctuation follows the word directly, another word after a space. */
const joinAfter = (text) => (/^[.?!]/.test(text) ? text : ` ${text}`);

const finishedSentence = ({ sentence }) => {
  const { adjective, noun } = solve(sentence);
  return `${sentence.before} ${adjective} ${noun}${joinAfter(sentence.after)}`;
};

function renderJump() {
  state.settled = false;
  const jump = currentJump();
  const { column, stoodOn } = state.crossing;
  els.ask.textContent = t('ledusIet.ask', { word: lemmaOf(jump), pair: pairOf(jump) });
  renderSentence(jump, null);
  renderTranslation();
  showFeedback('', '', '');
  els.next.disabled = true;
  els.stand.textContent = stoodOn;
  els.stand.parentElement.dataset.place = stoodOn ? 'floe' : 'bank';
  els.stand.parentElement.style.setProperty('--li-column', String(column + 1));
  els.cat.classList.remove('is-jumping', 'is-startled');
  els.floes.replaceChildren(
    ...jump.floes.map((form, position) => {
      const floe = document.createElement('button');
      floe.type = 'button';
      floe.className = 'ex-choice li-floe';
      floe.textContent = form;
      floe.dataset.key = String(position + 1);
      floe.dataset.correct = String(form === jump.answer);
      floe.addEventListener('click', () => chooseFloe(floe, position));
      return floe;
    }),
  );
  renderHud();
  els.sentence.focus({ preventScroll: true });
  revealInCard(els.sentence.parentElement);
}

function renderTranslation() {
  els.translation.textContent = currentJump().sentence[state.progress.language];
  els.translation.lang = state.progress.language;
}

function chooseFloe(floe, position) {
  if (state.settled || floe.disabled || root.inert) return;
  const jump = currentJump();
  const correct = floe.textContent === jump.answer;
  if (!jump.misses) countFirstTry(correct);
  if (correct) landOn(floe, position);
  else crack(floe);
}

/** Accuracy counts first tries only; later ones have fewer floes to choose from. */
function countFirstTry(correct) {
  const now = Date.now();
  update({
    stats: recordAnswer(state.progress.stats, currentJump().sentence.id, correct, now),
    lastPlayedAt: new Date(now).toISOString(),
  });
}

function landOn(floe, position) {
  const { crossing } = state;
  const jump = currentJump();
  crossing.points += POINTS[jump.misses];
  crossing.crossed += 1;
  crossing.stoodOn = jump.answer;
  crossing.column = position;
  moveCatTo(floe);
  floe.classList.add('is-correct');
  settle();
  showFeedback('right', t('common.correct'), explain(jump));
}

function crack(floe) {
  const { crossing } = state;
  const jump = currentJump();
  jump.misses += 1;
  crossing.lives -= 1;
  floe.classList.add('is-wrong');
  floe.disabled = true;
  els.cat.classList.remove('is-startled');
  // Reading the size restarts the animation when a second floe cracks.
  void els.cat.offsetWidth;
  els.cat.classList.add('is-startled');
  if (crossing.lives) {
    renderHud();
    const rule = explain(jump, floe.textContent);
    showFeedback('wrong', t('ledusIet.cracked'), `${rule} ${t('ledusIet.tryAgain')}`);
    /** @type {HTMLElement} */ (els.floes.querySelector('button:enabled')).focus({
      preventScroll: true,
    });
    return;
  }
  for (const other of els.floes.querySelectorAll('button'))
    if (other.dataset.correct === 'true') other.classList.add('is-correct');
  settle();
  const answer = t('ledusIet.answer', { answer: jump.answer });
  showFeedback('wrong', t('ledusIet.cracked'), `${answer} ${explain(jump)}`);
}

function settle() {
  state.settled = true;
  for (const floe of els.floes.querySelectorAll('button')) floe.disabled = true;
  renderSentence(currentJump(), currentJump().answer);
  renderHud();
  els.next.textContent = t(isOver() ? 'common.finish' : 'common.next');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
}

/** The rule behind the answer; `chosen` is a wrong form that has just been tried. */
function explain(jump, chosen) {
  const { sentence, gap } = jump;
  const { noun, number, endings, asks, note } = sentence;
  const names = {
    case: t(`ledusIet.${sentence.case}`),
    number: t(`ledusIet.${number}`),
    gender: t(`ledusIet.${noun.gender}`),
  };
  if (gap === 'noun') {
    const rule = t('ledusIet.ruleNoun', { ...names, asks, pair: pairOf(jump) });
    return note ? `${rule} ${t(`ledusIet.${note}`)}` : rule;
  }
  const rule = t('ledusIet.ruleAdjective', { ...names, word: pairOf(jump) });
  const isTwin = chosen === solve({ ...sentence, endings: 'indefinite' }).adjective;
  if (endings !== 'definite') return rule;
  if (isTwin) return t('ledusIet.ruleDefinite');
  return chosen ? rule : `${rule} ${t('ledusIet.ruleDefinite')}`;
}

function showFeedback(tone, title, text) {
  els.feedback.dataset.tone = tone;
  els.feedbackTitle.textContent = title;
  els.feedbackText.textContent = text;
  if (text) revealInCard(els.feedback);
}

/** The way from the cat to the middle of a floe, for the jump in styles.css. */
function moveCatTo(floe) {
  const from = els.cat.getBoundingClientRect();
  const to = floe.getBoundingClientRect();
  const x = to.left + to.width / 2 - from.left - from.width / 2;
  const y = to.top - from.top - from.height / 2;
  els.cat.style.setProperty('--li-x', `${Math.round(x)}px`);
  els.cat.style.setProperty('--li-y', `${Math.round(y)}px`);
  els.cat.classList.remove('is-startled');
  els.cat.classList.add('is-jumping');
}

/* ---------- The crossing ---------- */

const isOver = () =>
  !state.crossing.lives || state.crossing.index === state.crossing.jumps.length - 1;

function startCrossing(river) {
  state.crossing = {
    river,
    jumps: buildCrossing(state.sentences, river, state.progress.stats).map((jump) => ({
      ...jump,
      misses: 0,
    })),
    index: 0,
    crossed: 0,
    points: 0,
    lives: LIVES,
    column: START_COLUMN,
    stoodOn: '',
  };
  showScreen('play');
  renderJump();
}

function goOn() {
  if (state.screen !== 'play' || !state.settled || root.inert) return;
  if (isOver()) return finishCrossing();
  state.crossing.index += 1;
  return renderJump();
}

function finishCrossing() {
  const { crossing } = state;
  const { jumps, lives, crossed } = crossing;
  if (lives === LIVES) crossing.points += DRY_BONUS;
  const { points } = crossing;
  const seen = jumps.slice(0, crossing.index + 1);
  const missed = seen.filter(({ misses }) => misses);
  update({ bestScore: Math.max(state.progress.bestScore, points) });
  mustId('li-summary-title').textContent = t(lives ? 'ledusIet.endAcross' : 'ledusIet.endWet');
  mustId('li-summary-message').textContent = t('ledusIet.endMessage', {
    count: crossed,
    total: jumps.length,
  });
  mustId('li-summary-points').textContent = String(points);
  mustId('li-summary-best').textContent = String(state.progress.bestScore);
  mustId('li-summary-dry').textContent = `${seen.length - missed.length}/${jumps.length}`;
  mustId('li-repeat').hidden = !missed.length;
  mustId('li-repeat-list').replaceChildren(
    ...missed.map((jump) => {
      const entry = document.createElement('li');
      const text = document.createElement('strong');
      const meaning = document.createElement('small');
      text.lang = 'lv';
      text.textContent = finishedSentence(jump);
      meaning.lang = state.progress.language;
      meaning.textContent = jump.sentence[state.progress.language];
      entry.append(text, meaning);
      return entry;
    }),
  );
  showScreen('summary');
  focusTitle();
}

function leaveCrossing() {
  state.crossing = null;
  showScreen('start');
  focusTitle();
}

/* ---------- Saving and input ---------- */

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function restore(data) {
  const progress = data ?? ledusIetProgress.createDefault();
  state.progress = { ...progress, language: getTranslationLanguage(progress.language) };
  state.crossing = null;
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
  update({ ...ledusIetProgress.createDefault(), language: state.progress.language });
  panel.close();
  leaveCrossing();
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
  const floe = els.floes.querySelector(`button[data-key="${CSS.escape(event.key)}"]:enabled`);
  if (!floe) return;
  event.preventDefault();
  /** @type {HTMLButtonElement} */ (floe).click();
}

function bindControls() {
  for (const river of rivers)
    river.addEventListener('click', () => startCrossing(river.dataset.river));
  els.next.addEventListener('click', goOn);
  els.quit.addEventListener('click', leaveCrossing);
  mustId('li-replay').addEventListener('click', () => startCrossing(state.crossing.river));
  mustId('li-home').addEventListener('click', leaveCrossing);
  mustId('li-reset').addEventListener('click', resetProgress);
  mustId('li-how-text').textContent = t('ledusIet.howText', {
    first: POINTS[0],
    second: POINTS[1],
    bonus: DRY_BONUS,
  });
  for (const node of document.querySelectorAll('#li-panel [data-language]'))
    node.addEventListener('click', () =>
      setLanguage(/** @type {HTMLElement} */ (node).dataset.language),
    );
  document.addEventListener('keydown', handleKeydown);
  protectRound(() => state.screen === 'play');
}

window.render_game_to_text = () => {
  const { crossing } = state;
  const jump = state.screen === 'play' ? currentJump() : null;
  return JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    river: crossing?.river ?? null,
    jump: jump ? crossing.index + 1 : null,
    sentence: jump?.sentence.id ?? null,
    gap: jump?.gap ?? null,
    lives: crossing?.lives ?? null,
    points: crossing?.points ?? 0,
  });
};

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    const response = await fetch(assetUrl(SENTENCES_PATH));
    if (!response.ok) throw new Error(`Failed to load ${SENTENCES_PATH}: ${response.status}`);
    state.sentences = joinNouns(await response.json());
    for (const river of rivers) river.disabled = false;
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('li-sync-status'),
      dialog: mustId('li-sync-dialog'),
      compare: mustId('li-sync-comparison'),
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
