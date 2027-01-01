/**
 * Jau izdarīts! — screen flow of ten sentences on compound tenses and commands.
 *
 * A compound tense has two gaps: the form of “būt” says when, the participle says who. A command
 * has one. Each sentence allows two tries. A round is not resumed after a reload, but the first
 * try of each sentence is saved.
 */
import { recordAnswer } from '../../lib/answer-stats.js';
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { getTranslationLanguage, loadLanguage, protectRound, t } from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { alreadyDoneProgress } from '../../lib/progress/already-done.js';
import {
  buildGroups,
  endingOf,
  fitCase,
  pickRound,
  POINTS,
  SENTENCES_PATH,
  splitSentence,
  toPlain,
} from './logic.js';

const GAME_ID = 'already-done';

const root = mustId('ad-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  error: mustId('ad-error'),
  round: mustId('ad-round'),
  points: mustId('ad-points'),
  progress: /** @type {HTMLProgressElement} */ (mustId('ad-progress')),
  label: mustId('ad-label'),
  verb: mustId('ad-verb'),
  sentence: mustId('ad-sentence'),
  translation: mustId('ad-translation'),
  groups: mustId('ad-groups'),
  feedback: mustId('ad-feedback'),
  feedbackTitle: mustId('ad-feedback-title'),
  feedbackText: mustId('ad-feedback-text'),
  check: button('ad-check'),
  next: button('ad-next'),
  quit: button('ad-quit'),
};

const state = {
  /** @type {any} */
  progress: alreadyDoneProgress.createDefault(),
  sentences: [],
  screen: 'start',
  /** @type {any} the open round: its topic, questions, points and which question is shown */
  round: null,
};
let saveProgress;

const panel = createExercisePanel('ad-panel', { onOpen: renderTotals });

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
  for (const node of document.querySelectorAll('#ad-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  const { bestScore, accuracy } = alreadyDoneProgress.summarize(state.progress);
  mustId('ad-best').textContent = String(bestScore);
  mustId('ad-accuracy').textContent = `${accuracy ?? 0}%`;
}

/* ---------- A question ---------- */

/** The open question: its sentence, groups of choices, mistakes and result. */
const current = () => state.round.questions[state.round.index];
const isSolved = (group) => group.picked === group.answer && group.checked;
const isLocked = () => Boolean(current().outcome) || root.inert;

function renderQuestion() {
  const { item } = current();
  els.label.textContent =
    item.topic === 'tenses' ? t('alreadyDone.tenses') : t(`alreadyDone.to.${item.to}`);
  els.verb.textContent = item.verb;
  renderTranslation();
  showFeedback('', {});
  renderHud();
  renderGroups();
  els.next.disabled = true;
  focusTitle();
}

function renderTranslation() {
  const { language } = state.progress;
  els.translation.textContent = current().item[language];
  els.translation.lang = language;
}

function renderHud() {
  const { questions, index, points } = state.round;
  els.round.textContent = t('common.taskOf', { current: index + 1, total: questions.length });
  els.points.textContent = t('alreadyDone.points', { points });
  els.progress.max = questions.length;
  els.progress.value = questions.filter(({ outcome }) => outcome).length;
}

/** The sentence, with the chosen forms in its gaps. */
function renderSentence() {
  const { item, groups } = current();
  let position = 0;
  els.sentence.replaceChildren(
    ...splitSentence(item.sentence).map(({ text, gap }) => {
      if (text) return document.createTextNode(text);
      const group = groups[position++];
      const option = group.options.find(({ kind }) => kind === group.picked);
      const node = document.createElement('span');
      node.className = 'ex-gap';
      node.textContent = option ? fitCase(option.form, gap) : '…';
      node.classList.toggle('is-correct', isSolved(group));
      return node;
    }),
  );
}

function renderGroups() {
  const { groups, outcome } = current();
  let key = 0;
  els.groups.replaceChildren(
    ...groups.map((group) => {
      const list = document.createElement('div');
      list.className = `ex-choices ad-choices ad-choices--${group.name}`;
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', t(`alreadyDone.groups.${group.name}`));
      list.append(
        ...group.options.map(({ kind, form }) => {
          const node = document.createElement('button');
          const isStruck = group.struck.includes(kind);
          node.type = 'button';
          node.className = 'ex-choice';
          node.lang = 'lv';
          node.textContent = form;
          node.dataset.key = String((key += 1));
          node.dataset.kind = kind;
          node.setAttribute('aria-pressed', String(group.picked === kind));
          node.classList.toggle('is-wrong', isStruck);
          node.classList.toggle('is-correct', isSolved(group) && group.picked === kind);
          node.disabled = Boolean(outcome) || isStruck || isSolved(group);
          node.addEventListener('click', () => pick(group, kind));
          return node;
        }),
      );
      return list;
    }),
  );
  renderSentence();
  els.check.disabled = Boolean(outcome) || groups.some(({ picked }) => !picked);
}

function pick(group, kind) {
  if (isLocked() || isSolved(group)) return;
  group.picked = kind;
  const { groups } = current();
  renderGroups();
  const isReady = groups.every(({ picked }) => picked);
  const target = isReady
    ? els.check
    : els.groups.querySelector(`[data-kind="${kind}"][aria-pressed="true"]`);
  /** @type {HTMLElement} */ (target)?.focus({ preventScroll: true });
}

function check() {
  const question = current();
  const { item, groups } = question;
  if (isLocked() || groups.some(({ picked }) => !picked)) return;
  const wrong = groups.filter((group) => group.picked !== group.answer);
  if (!question.misses) countFirstTry(item, !wrong.length);
  const text = explain(item, wrong);
  for (const group of groups) group.checked = true;
  if (!wrong.length) {
    state.round.points += POINTS[question.misses];
    return settle('answered', { title: t('common.correct'), text });
  }
  question.misses += 1;
  for (const group of wrong) group.struck.push(group.picked);
  if (question.misses < POINTS.length) {
    for (const group of wrong) Object.assign(group, { picked: null, checked: false });
    renderGroups();
    showFeedback('wrong', { title: t('common.tryAgain'), text });
    /** @type {HTMLElement} */ (els.groups.querySelector('button:enabled')).focus({
      preventScroll: true,
    });
    return;
  }
  for (const group of wrong) group.picked = group.answer;
  settle('missed', { title: t('common.notQuite'), text });
}

/** The rule behind a mistake. Without a mistake, the rule that the sentence follows. */
function explain(item, wrong) {
  if (item.topic === 'commands') {
    const need = t(`alreadyDone.need.${item.to}`);
    if (!wrong.length) return need;
    const { kind, form } = wrong[0].options.find((option) => option.kind === wrong[0].picked);
    return `${t(`alreadyDone.chosen.${kind}`, { form })} ${need}`;
  }
  const names = wrong.map(({ name }) => name);
  const rules = [];
  if (!names.length || names.includes('auxiliary')) rules.push(t(`alreadyDone.why.${item.tense}`));
  if (names.includes('participle')) {
    rules.push(
      t('alreadyDone.agree', {
        subject: item.subject[0].toLocaleUpperCase('lv') + item.subject.slice(1),
        gender: t(item.agree[0] === 'm' ? 'grammar.masculine' : 'grammar.feminine'),
        number: t(item.agree[1] === 's' ? 'grammar.singular' : 'grammar.plural'),
        ending: endingOf(item.participles[item.agree]),
      }),
    );
    if (item.mixed) rules.push(t('alreadyDone.mixedGroup'));
  }
  return rules.join(' ');
}

/** Accuracy counts first tries only; the second one has fewer forms to choose from. */
function countFirstTry({ id }, correct) {
  const now = Date.now();
  update({
    stats: recordAnswer(state.progress.stats, id, correct, now),
    lastPlayedAt: new Date(now).toISOString(),
  });
}

function settle(outcome, feedback) {
  const { questions, index } = state.round;
  current().outcome = outcome;
  renderHud();
  renderGroups();
  els.next.textContent = t(index === questions.length - 1 ? 'common.finish' : 'common.next');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
  showFeedback(outcome === 'answered' ? 'right' : 'wrong', feedback);
}

function showFeedback(tone, { title = '', text = '' }) {
  els.feedback.dataset.tone = tone;
  els.feedbackTitle.textContent = title;
  // A hyphen that does not break keeps an ending such as “-iet” on one line.
  els.feedbackText.textContent = text.replace(/(?<=\s)-(?=\p{L})/gu, '\u2011');
  if (title) revealInCard(els.feedback);
}

/* ---------- The round ---------- */

function startRound(topic) {
  state.round = {
    topic,
    questions: pickRound(state.sentences, state.progress.stats, topic).map((item) => ({
      item,
      groups: buildGroups(item).map((group) => ({
        ...group,
        picked: null,
        checked: false,
        struck: [],
      })),
      misses: 0,
      /** @type {'' | 'answered' | 'missed'} */
      outcome: '',
    })),
    index: 0,
    points: 0,
  };
  showScreen('play');
  renderQuestion();
}

function goOn() {
  if (state.screen !== 'play' || !current().outcome || root.inert) return;
  if (state.round.index === state.round.questions.length - 1) return finishRound();
  state.round.index += 1;
  renderQuestion();
}

function finishRound() {
  const { questions, points } = state.round;
  const again = questions.filter(({ misses }) => misses);
  update({ bestScore: Math.max(state.progress.bestScore, points) });
  mustId('ad-summary-title').textContent = t(
    again.length ? 'common.roundComplete' : 'alreadyDone.endFull',
  );
  mustId('ad-summary-message').textContent = t('alreadyDone.endText', {
    first: questions.length - again.length,
    total: questions.length,
  });
  mustId('ad-summary-points').textContent = String(points);
  mustId('ad-summary-best').textContent = String(state.progress.bestScore);
  mustId('ad-repeat').hidden = !again.length;
  mustId('ad-repeat-list').replaceChildren(
    ...again.map(({ item }) => {
      const entry = document.createElement('li');
      entry.lang = 'lv';
      entry.textContent = toPlain(item.sentence);
      return entry;
    }),
  );
  showScreen('summary');
  focusTitle();
}

function leaveRound() {
  state.round = null;
  showScreen('start');
  focusTitle();
}

/* ---------- Saving and input ---------- */

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function restore(data) {
  const progress = data ?? alreadyDoneProgress.createDefault();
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
  update({ ...alreadyDoneProgress.createDefault(), language: state.progress.language });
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
  const choice = els.groups.querySelector(`button[data-key="${CSS.escape(event.key)}"]:enabled`);
  if (!choice) return;
  event.preventDefault();
  /** @type {HTMLButtonElement} */ (choice).click();
}

function bindControls() {
  const topics = /** @type {NodeListOf<HTMLButtonElement>} */ (
    root.querySelectorAll('[data-topic]')
  );
  for (const node of topics) node.addEventListener('click', () => startRound(node.dataset.topic));
  els.check.addEventListener('click', check);
  els.next.addEventListener('click', goOn);
  els.quit.addEventListener('click', leaveRound);
  mustId('ad-replay').addEventListener('click', () => startRound(state.round.topic));
  mustId('ad-home').addEventListener('click', leaveRound);
  mustId('ad-reset').addEventListener('click', resetProgress);
  for (const node of document.querySelectorAll('#ad-panel [data-language]'))
    node.addEventListener('click', () =>
      setLanguage(/** @type {HTMLElement} */ (node).dataset.language),
    );
  document.addEventListener('keydown', handleKeydown);
  protectRound(() => state.screen === 'play');
}

window.render_game_to_text = () => {
  const { round } = state;
  const question = state.screen === 'play' ? current() : null;
  return JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    topic: round?.topic ?? null,
    question: question?.item.id ?? null,
    answer: question?.groups.map(({ answer }) => answer) ?? null,
    misses: question?.misses ?? 0,
    outcome: question?.outcome ?? null,
    points: round?.points ?? 0,
  });
};

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    const response = await fetch(assetUrl(SENTENCES_PATH));
    if (!response.ok) throw new Error(`Failed to load ${SENTENCES_PATH}: ${response.status}`);
    state.sentences = await response.json();
    for (const node of root.querySelectorAll('[data-topic]'))
      /** @type {HTMLButtonElement} */ (node).disabled = false;
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('ad-sync-status'),
      dialog: mustId('ad-sync-dialog'),
      compare: mustId('ad-sync-comparison'),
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
