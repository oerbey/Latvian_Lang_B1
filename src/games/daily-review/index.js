/**
 * Dienas atkārtojums — screen flow of ten mixed questions, and saving.
 *
 * Start -> play -> summary. The first try of every item decides when it returns; a missed one is
 * asked again at the end of the round. Each answer is saved, so a round goes on where it stopped.
 */
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { getLanguage, getTranslationLanguage, loadLanguage, t } from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { dailyReviewProgress } from '../../lib/progress/daily-review.js';
import { toDay } from '../../lib/review-memory.js';
import { insertChar, setupKeypad } from '../endings-builder/ui.js';
import { loadCatalogue, watchEvidence } from './data.js';
import {
  answerRound,
  applyAnswer,
  buildQuestion,
  checkTyped,
  countWaiting,
  getBox,
  getReason,
  getTranslation,
  pickItems,
  restoreRound,
  splitSentence,
  trimRecords,
} from './logic.js';

const GAME_ID = 'daily-review';
const LETTERS = ['ā', 'č', 'ē', 'ģ', 'ī', 'ķ', 'ļ', 'ņ', 'š', 'ū', 'ž'];
/** What a noun in each case answers; learners know the cases by these questions. */
const CASE_QUESTIONS = { NOM: 'kas?', GEN: 'kā?', DAT: 'kam?', ACC: 'ko?', LOC: 'kur?' };

const root = mustId('dr-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  error: mustId('dr-error'),
  startTitle: mustId('dr-start-title'),
  startText: mustId('dr-start-text'),
  waiting: mustId('dr-waiting'),
  start: button('dr-start'),
  count: mustId('dr-count'),
  reason: mustId('dr-reason'),
  progress: /** @type {HTMLProgressElement} */ (mustId('dr-progress')),
  ask: mustId('dr-ask'),
  prompt: mustId('dr-prompt'),
  target: mustId('dr-target'),
  note: mustId('dr-note'),
  choices: mustId('dr-choices'),
  typing: mustId('dr-typing'),
  input: /** @type {HTMLInputElement} */ (mustId('dr-input')),
  hint: mustId('dr-hint'),
  feedback: mustId('dr-feedback'),
  feedbackTitle: mustId('dr-feedback-title'),
  feedbackText: mustId('dr-feedback-text'),
  sentence: mustId('dr-feedback-sentence'),
  sentenceMeaning: mustId('dr-feedback-meaning'),
  unknown: button('dr-unknown'),
  check: button('dr-check'),
  next: button('dr-next'),
  summaryText: mustId('dr-summary-text'),
  returns: mustId('dr-returns'),
  more: button('dr-more'),
  pause: button('dr-pause'),
};

const state = {
  /** @type {any} */
  progress: dailyReviewProgress.createDefault(),
  /** @type {Map<string, import('./logic.js').Item>} */
  catalogue: new Map(),
  /** @type {Map<string, import('../../lib/review-memory.js').Evidence>} */
  evidence: new Map(),
  /** @type {Map<string, any> | null} what arrived during a round and counts from the next one */
  newEvidence: null,
  /** The evidence of this owner has been read at least once. */
  ready: false,
  screen: 'start',
  /** @type {any} the open round, in the shape of a saved checkpoint */
  round: null,
  /** @type {ReturnType<typeof buildQuestion> | null} */
  question: null,
  answered: false,
  /** The learner has been told once that only the marks are off. */
  warned: false,
};
/** Replaced once the progress store is connected. */
let saveProgress;
/** @type {AbortController | undefined} */
let reading;

const panel = createExercisePanel('dr-panel', { onOpen: renderTotals });

/* ---------- Texts ---------- */

function fill(node, { text, lang }) {
  node.textContent = text;
  node.lang = lang;
}

const inLatvian = (text) => ({ text, lang: 'lv' });
const translate = (entry) => getTranslation(entry, state.progress.language);

/** “es, nākotne” or “ģenitīvs (kā?), daudzskaitlis”. */
function describeForm({ slot, gram, isNoun }) {
  if (slot) return `${slot.pronoun}, ${t(`grammar.${slot.tense}`)}`;
  const name = t(`endingsBuilder.cases.${gram.case}`).toLocaleLowerCase(getLanguage());
  const question = isNoun ? ` (${CASE_QUESTIONS[gram.case]})` : '';
  const number = t(gram.number === 'SG' ? 'grammar.singular' : 'grammar.plural');
  const gender = gram.gender && t(gram.gender === 'M' ? 'grammar.masculine' : 'grammar.feminine');
  return [name + question, number, gender].filter(Boolean).join(', ');
}

/** “rīt” or “pēc 7 dienām”. */
function describeReturn({ due }) {
  const format = new Intl.RelativeTimeFormat(getLanguage(), { numeric: 'auto' });
  return format.format(due - toDay(Date.now()), 'day');
}

/* ---------- Screens ---------- */

function showScreen(name) {
  state.screen = name;
  els.pause.hidden = name !== 'play';
  for (const [key, screen] of Object.entries(screens)) screen.hidden = key !== name;
}

function focusTitle() {
  const title = /** @type {HTMLElement} */ (
    screens[state.screen].querySelector('.ex-prompt[tabindex]')
  );
  title.focus({ preventScroll: true });
  revealInCard(title.parentElement);
}

const savedRound = () => restoreRound(state.progress.checkpoint, state.catalogue);
const count = () => countWaiting(state.catalogue, state.progress.records, state.evidence);

/** A round keeps the reasons it started with, so what arrives meanwhile waits until it ends. */
function useNewEvidence() {
  if (state.newEvidence) state.evidence = state.newEvidence;
  state.newEvidence = null;
}

function renderStart() {
  useNewEvidence();
  const open = savedRound();
  const { missed, due } = count();
  const waiting = missed + due;
  const isDone = !open && state.progress.finishedDay === toDay(Date.now());
  const isNew = !state.evidence.size && !Object.keys(state.progress.records).length;
  els.startTitle.textContent = t(isDone ? 'dailyReview.doneTitle' : 'dailyReview.startTitle');
  let text = 'intro';
  if (isNew) text = 'introNew';
  if (isDone) text = waiting ? 'doneWaiting' : 'doneText';
  els.startText.textContent = t(`dailyReview.${text}`);
  mustId('dr-exercises').hidden = !isDone;
  els.waiting.hidden = isNew || (isDone && !waiting);
  mustId('dr-missed-count').textContent = String(missed);
  mustId('dr-due-count').textContent = String(due);
  let label = open ? 'continue' : 'start';
  if (isDone) label = 'more';
  els.start.textContent = t(`dailyReview.${label}`);
  // After today's ten only what really waits is worth more questions.
  els.start.disabled = !state.ready || (isDone && !waiting);
}

function renderSettings() {
  for (const node of document.querySelectorAll('#dr-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  const { accuracy, mastery } = dailyReviewProgress.summarize(state.progress);
  mustId('dr-total-count').textContent = String(mastery?.total ?? 0);
  mustId('dr-mastered-count').textContent = String(mastery?.mastered ?? 0);
  mustId('dr-accuracy').textContent = `${accuracy ?? 0}%`;
}

function goToStart() {
  renderStart();
  showScreen('start');
  focusTitle();
}

/* ---------- A question ---------- */

const isRetry = () => !state.round.queue.length;
const currentItem = () => state.catalogue.get(state.round.queue[0] ?? state.round.again[0]);

function buildCurrent() {
  const item = currentItem();
  const box = getBox(
    state.progress.records[item.id],
    state.evidence.get(item.id),
    toDay(Date.now()),
  );
  return buildQuestion(item, box, state.catalogue, { language: state.progress.language });
}

function renderHud() {
  const { queue, again, results } = state.round;
  const answered = Object.keys(results).length;
  const total = answered + queue.length;
  const item = currentItem();
  const reason = isRetry()
    ? 'again'
    : getReason(state.progress.records[item.id], state.evidence.get(item.id), toDay(Date.now()));
  els.count.textContent = isRetry()
    ? t('dailyReview.againCount', { count: again.length })
    : t('dailyReview.question', { current: answered + 1, total });
  els.reason.textContent = t(`dailyReview.reasons.${reason}`);
  els.reason.classList.toggle('ex-chip--warn', ['missed', 'again'].includes(reason));
  els.progress.max = total;
  els.progress.value = answered;
}

function renderPrompt() {
  const { item, mode, typed } = state.question;
  const asks = { meaning: 'askMeaning', latvian: 'askLatvian' };
  els.ask.textContent = asks[mode]
    ? t(`flashCards.${asks[mode]}`)
    : t(typed ? 'dailyReview.typeForm' : 'dailyReview.chooseForm');
  const isForm = mode === 'form';
  fill(els.prompt, mode === 'latvian' ? translate(item) : inLatvian(item.lv));
  els.target.hidden = !isForm;
  els.target.textContent = isForm
    ? describeForm({ ...item, isNoun: item.gram && !item.gram.gender })
    : '';
  els.note.hidden = !isForm;
  if (isForm) fill(els.note, translate(item));
}

function renderChoices() {
  const { mode, options } = state.question;
  els.choices.hidden = !options.length;
  els.choices.replaceChildren(
    ...options.map((option, index) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'ex-choice';
      node.dataset.key = String(index + 1);
      fill(node, mode === 'meaning' ? translate(option.item) : inLatvian(option.text));
      node.addEventListener('click', () => choose(index));
      return node;
    }),
  );
}

function renderTyping() {
  const { item, mode, typed } = state.question;
  els.typing.hidden = !typed;
  els.input.value = '';
  els.input.disabled = false;
  els.input.classList.remove('is-correct', 'is-wrong');
  // Several words can have one meaning, so the first letter says which one is meant.
  els.hint.textContent =
    typed && mode === 'latvian'
      ? t('dailyReview.letterHint', { letter: item.answer[0], length: item.answer.length })
      : '';
  els.hint.hidden = !els.hint.textContent;
  for (const node of document.querySelectorAll('#dr-letters button'))
    /** @type {HTMLButtonElement} */ (node).disabled = false;
}

/** @param {{ tone?: string, title?: string, text?: string, sentence?: any }} [feedback] */
function showFeedback({ tone = '', title = '', text = '', sentence } = {}) {
  els.feedback.dataset.tone = tone;
  els.feedbackTitle.textContent = title;
  els.feedbackText.textContent = text;
  els.sentence.replaceChildren();
  els.sentenceMeaning.textContent = '';
  if (!sentence) return;
  const { before, word, after } = splitSentence(sentence.lv);
  const strong = document.createElement('strong');
  strong.textContent = word;
  els.sentence.append(before, strong, after);
  fill(els.sentenceMeaning, translate(sentence));
}

function renderQuestion() {
  state.question = buildCurrent();
  state.answered = false;
  state.warned = false;
  renderHud();
  renderPrompt();
  renderChoices();
  renderTyping();
  showFeedback();
  const { typed } = state.question;
  els.unknown.disabled = !typed;
  els.check.disabled = !typed;
  els.next.disabled = true;
  // On a phone this would open the on-screen keyboard over the question.
  const hasKeyboard = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  (typed && hasKeyboard ? els.input : els.prompt).focus({ preventScroll: true });
  revealInCard(els.ask.parentElement);
}

/* ---------- An answer ---------- */

/** What the wrong choice would have been right for. */
function explainChoice({ item }) {
  const { mode } = state.question;
  if (mode === 'form')
    return t('dailyReview.chosenForm', {
      word: item.answer,
      form: describeForm({ ...item, isNoun: item.gram && !item.gram.gender }),
    });
  return t('dailyReview.chosenMeaning', { word: item.lv, meaning: translate(item).text });
}

/** @param {boolean} right @param {{ text: string, item: any }} [chosen] the wrong choice */
function settle(right, chosen) {
  state.answered = true;
  const { item, answer } = state.question;
  const wasRetry = isRetry();
  const now = Date.now();
  const changes = {};
  if (!wasRetry) {
    const { records, attempts, correct } = state.progress;
    const record = applyAnswer(records[item.id], state.evidence.get(item.id), right, now);
    Object.assign(changes, {
      records: trimRecords({ ...records, [item.id]: record }),
      attempts: attempts + 1,
      correct: correct + Number(right),
      lastAnswerISO: new Date(now).toISOString(),
    });
  }
  setRound(answerRound(state.round, right), changes);
  const answers = [t('common.rightAnswer', { answer })];
  if (chosen) answers.push(explainChoice(chosen));
  showFeedback({
    tone: right ? 'right' : 'wrong',
    title: t(right ? 'common.correct' : 'common.notQuite'),
    text: right ? '' : answers.join(' '),
    sentence: item.sentence,
  });
  if (!wasRetry) els.progress.value += 1;
  els.unknown.disabled = true;
  els.check.disabled = true;
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
  revealInCard(els.feedback);
}

function choose(index) {
  if (state.answered || root.inert) return;
  const { options, answer } = state.question;
  const chosen = options[index];
  if (!chosen) return;
  const right = chosen.text === answer;
  [...els.choices.children].forEach((node, position) => {
    /** @type {HTMLButtonElement} */ (node).disabled = true;
    if (options[position].text === answer) node.classList.add('is-correct');
    else if (position === index) node.classList.add('is-wrong');
  });
  settle(right, right ? undefined : chosen);
}

function lockInput(right) {
  els.input.disabled = true;
  els.input.classList.add(right ? 'is-correct' : 'is-wrong');
  for (const node of document.querySelectorAll('#dr-letters button'))
    /** @type {HTMLButtonElement} */ (node).disabled = true;
}

/** Ask for another look without counting the answer. */
function askAgain(text) {
  showFeedback({ text });
  els.input.focus();
  revealInCard(els.feedback);
}

function checkInput() {
  if (state.answered || root.inert || !state.question?.typed) return;
  const { item } = state.question;
  if (!els.input.value.trim()) return askAgain(t('endingsBuilder.feedback.empty'));
  const result = checkTyped(
    state.question,
    els.input.value,
    state.catalogue,
    state.progress.language,
  );
  if (result === 'synonym') return askAgain(t('dailyReview.synonym', { letter: item.answer[0] }));
  // Phones make it easy to miss a mark, so the first time it only costs another look.
  if (result === 'marks' && !state.warned) {
    state.warned = true;
    return askAgain(t('dailyReview.marks'));
  }
  lockInput(result === 'right');
  settle(result === 'right');
}

function giveUp() {
  if (state.answered || root.inert || !state.question?.typed) return;
  lockInput(false);
  settle(false);
}

/* ---------- Round ---------- */

/** Keep the open round as the place to go on from; a finished one is done for the day. */
function setRound(round, changes = {}) {
  state.round = round;
  const isOpen = round.queue.length + round.again.length > 0;
  update({
    ...changes,
    checkpoint: isOpen ? round : null,
    ...(isOpen ? {} : { finishedDay: toDay(Date.now()) }),
  });
}

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function startRound() {
  if (root.inert || !state.ready) return;
  const open = savedRound();
  if (open) state.round = open;
  else {
    const queue = pickItems(state.catalogue, state.progress.records, state.evidence);
    setRound({ day: toDay(Date.now()), queue, again: [], results: {} });
  }
  showScreen('play');
  renderQuestion();
}

function goOn() {
  if (!state.answered || root.inert) return;
  if (state.round.queue.length + state.round.again.length) renderQuestion();
  else finishRound();
}

function finishRound() {
  const { results } = state.round;
  const answered = Object.entries(results).sort(([, a], [, b]) => Number(a) - Number(b));
  const right = answered.filter(([, isRight]) => isRight).length;
  useNewEvidence();
  const { missed, due } = count();
  els.summaryText.textContent = t(
    right === answered.length ? 'dailyReview.allRight' : 'dailyReview.missedReturn',
  );
  mustId('dr-summary-right').textContent = `${right}/${answered.length}`;
  const { mastery } = dailyReviewProgress.summarize(state.progress);
  mustId('dr-summary-mastered').textContent = `${mastery.mastered}/${mastery.total}`;
  els.returns.replaceChildren(
    ...answered.map(([id, isRight]) => {
      const item = state.catalogue.get(id);
      const row = document.createElement('li');
      row.dataset.state = isRight ? 'known' : 'missed';
      const word = document.createElement('strong');
      const when = document.createElement('span');
      const detail = document.createElement('span');
      fill(word, inLatvian(item.answer));
      when.textContent = describeReturn(state.progress.records[id]);
      const isForm = item.slot || item.gram;
      if (isForm)
        detail.textContent = `${item.lv}: ${describeForm({ ...item, isNoun: item.gram && !item.gram.gender })}`;
      else fill(detail, translate(item));
      row.append(word, when, detail);
      return row;
    }),
  );
  els.more.disabled = missed + due === 0;
  renderStart();
  showScreen('summary');
  focusTitle();
}

/* ---------- Controls ---------- */

function handleKeydown(event) {
  if (
    state.screen !== 'play' ||
    root.hidden ||
    root.inert ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.target.closest('dialog, input')
  )
    return;
  const index = Number(event.key) - 1;
  if (!(index >= 0) || index >= (state.question?.options.length ?? 0)) return;
  event.preventDefault();
  choose(index);
}

function changeLanguage(language) {
  update({ language });
  renderSettings();
  // An answered question keeps its explanation; the next one follows the new language.
  if (state.screen === 'play' && !state.answered) renderQuestion();
}

function resetProgress() {
  if (!window.confirm(t('common.confirmClear'))) return;
  const { language } = state.progress;
  state.round = null;
  update({ ...dailyReviewProgress.createDefault(), language });
  panel.close();
  goToStart();
}

function bindControls() {
  setupKeypad({
    keypadEl: mustId('dr-letters'),
    letters: LETTERS,
    onInsert: (letter) => insertChar(els.input, letter),
  });
  els.start.addEventListener('click', startRound);
  els.more.addEventListener('click', startRound);
  els.next.addEventListener('click', goOn);
  els.unknown.addEventListener('click', giveUp);
  mustId('dr-form').addEventListener('submit', (event) => {
    event.preventDefault();
    checkInput();
  });
  mustId('dr-home').addEventListener('click', goToStart);
  els.pause.addEventListener('click', goToStart);
  mustId('dr-reset').addEventListener('click', resetProgress);
  for (const node of document.querySelectorAll('#dr-panel [data-language]'))
    node.addEventListener('click', () =>
      changeLanguage(/** @type {HTMLElement} */ (node).dataset.language),
    );
  document.addEventListener('keydown', handleKeydown);
}

/** Another learner's practice must never decide what this one is asked. */
function readEvidence() {
  reading?.abort();
  reading = new AbortController();
  state.evidence = new Map();
  state.ready = false;
  state.newEvidence = null;
  const use = (evidence) => {
    state.newEvidence = evidence;
    state.ready = true;
    if (state.screen === 'start') renderStart();
  };
  // Without readable storage the review still works, from its own schedule and new items.
  watchEvidence(use, reading.signal).catch((error) => {
    console.error(error);
    if (!state.ready) use(new Map());
  });
}

function restore(data) {
  const progress = data ?? dailyReviewProgress.createDefault();
  state.progress = { ...progress, language: getTranslationLanguage(progress.language) };
  state.round = null;
  state.question = null;
  showScreen('start');
  renderSettings();
  readEvidence();
  renderStart();
}

window.render_game_to_text = () => {
  const { question, round } = state;
  const isPlaying = state.screen === 'play' && question && !root.hidden;
  return JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    ready: state.ready,
    question: isPlaying
      ? {
          id: question.item.id,
          mode: question.mode,
          typed: question.typed,
          answer: question.answer,
          options: question.options.map(({ text }) => text),
          answered: state.answered,
        }
      : null,
    queue: round?.queue ?? [],
    again: round?.again ?? [],
  });
};

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    state.catalogue = await loadCatalogue();
    // Connected only now, because a saved round needs its items.
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('dr-sync-status'),
      dialog: mustId('dr-sync-dialog'),
      compare: mustId('dr-sync-comparison'),
      getScreen: () => root,
      beforeCheck: panel.close,
      restore,
      describeConflict: (local, cloud) =>
        t('sync.compareAnswers', { local: local.attempts, cloud: cloud.attempts }),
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
