/**
 * week1/index.js — Prefixed movement verbs in two modes: word pairs and choosing a prefix.
 * The pairs use the shared matching board; logic.js holds the rules and data.js the loading.
 */
import { mustId } from '../../lib/dom.js';
import { installGlobalErrorHandlers, showFatalError } from '../../lib/errors.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import {
  chooseCard,
  leaveMatchedCard,
  markMismatch,
  moveBetweenCards,
  renderRound,
  showHelp,
  showScore,
} from '../../lib/matching-game/render.js';
import { week1Progress } from '../../lib/progress/week1.js';
import { showReward } from '../../lib/reward.js';
import { loadString, saveString } from '../../lib/storage.js';
import { TOPICS } from '../../lib/topic-words.js';
import { loadVocabulary } from './data.js';
import {
  ALL_PREFIXES,
  CHALLENGE_LIVES,
  MODES,
  dealMatch,
  forgeOptions,
  forgeTasks,
  mismatchHint,
  resultsToCsv,
} from './logic.js';
import { getTranslationLanguage, loadLanguage, t } from '../../lib/i18n.js';

installGlobalErrorHandlers();

const TOPIC_KEY = 'week1:topic';

const els = {
  screen: mustId('week1-screen'),
  language: /** @type {HTMLSelectElement} */ (mustId('language-select')),
  topic: /** @type {HTMLSelectElement} */ (mustId('topic-select')),
  prefixes: mustId('week1-prefixes'),
  export: mustId('btn-export'),
};

const match = {
  screen: mustId('match-screen'),
  prompt: mustId('match-prompt'),
  lives: mustId('match-lives'),
  // The shared board fills these.
  lvList: mustId('list-lv'),
  trList: mustId('list-tr'),
  score: mustId('score'),
  mistakes: mustId('mistakes'),
  progress: /** @type {HTMLProgressElement} */ (mustId('match-progress')),
  help: mustId('help'),
  btnNext: /** @type {HTMLButtonElement} */ (mustId('btn-next')),
};

const forge = {
  screen: mustId('forge-screen'),
  round: mustId('forge-round'),
  score: mustId('forge-score'),
  progress: /** @type {HTMLProgressElement} */ (mustId('forge-progress')),
  prompt: mustId('forge-prompt'),
  gap: mustId('forge-gap'),
  base: mustId('forge-base'),
  clue: mustId('forge-clue'),
  options: mustId('forge-options'),
  feedback: mustId('forge-feedback'),
  feedbackTitle: mustId('forge-feedback-title'),
  answer: mustId('forge-answer'),
  note: mustId('forge-note'),
  skip: /** @type {HTMLButtonElement} */ (mustId('forge-skip')),
  next: /** @type {HTMLButtonElement} */ (mustId('forge-next')),
};

const panel = createExercisePanel('week1-panel');

const strings = await loadLanguage();

/** The language that words are paired with. */
let targetLang = getTranslationLanguage();
/** The words to pair: '' for the verbs, or a topic. It stays in this browser. */
let topic = readTopic();
let data = null;
let board = null;
let task = null;
let taskIndex = 0;
/** This visit's answers, for the export and the running score; saved totals live in `progress`. */
let results = [];
let progress = week1Progress.createDefault();
let saveSnapshot = null;
let restoreToken = 0;
let restoring = Promise.resolve();

function readTopic() {
  const saved = loadString(TOPIC_KEY, '');
  return TOPICS.some(({ id }) => id === saved) ? saved : '';
}

const seconds = (start) => Math.round((performance.now() - start) / 100) / 10;

function save() {
  saveSnapshot?.(progress);
}

function countAnswer(totals, ok) {
  totals.attempts += 1;
  totals.correct += Number(ok);
  progress.lastPlayedAt = new Date().toISOString();
}

// ---------- Word pairs ----------

function startMatch() {
  const items = dealMatch(data, {
    lang: targetLang,
    deckSizeMode: progress.deckSizeMode,
    topic,
    shortScreen: window.innerHeight < 720,
  });
  board = {
    currentLang: targetLang,
    current: items,
    selections: { lv: null, tr: null },
    score: { right: 0, wrong: 0 },
    lives: progress.difficulty === 'challenge' ? CHALLENGE_LIVES : null,
    start: performance.now(),
    details: [],
  };
  renderRound({ elements: match, items, currentLang: targetLang });
  match.trList.lang = targetLang;
  showHelp(match, items.length ? '' : t('week1.match.empty'));
  renderMatchScore();
}

function renderMatchScore() {
  const { score, current, lives } = board;
  showScore(match, score, current.length);
  match.lives.textContent = String(lives);
  match.lives.closest('.ex-chip').toggleAttribute('hidden', lives === null);
}

function chooseMatchCard(card) {
  const attempt = chooseCard(board, match, card);
  if (!attempt) return;
  const { score, current } = board;
  const word = current[attempt.lv];
  if (attempt.ok) {
    score.right += 1;
    board.details.push({ type: 'pair', lv: word.lv, [targetLang]: word[targetLang], ok: true });
    showHelp(match, t('week1.match.correct'), 'right');
  } else {
    score.wrong += 1;
    if (board.lives !== null) board.lives -= 1;
    showHelp(
      match,
      mismatchHint(word, current[attempt.tr], data.notes, strings.week1.hints),
      'wrong',
    );
  }
  renderMatchScore();

  const cleared = score.right === current.length;
  const finished = cleared || board.lives === 0;
  countAnswer(progress.match, attempt.ok);
  progress.bestScore = Math.max(progress.bestScore, score.right);
  if (finished) {
    progress.match.rounds += 1;
    finishMatch(cleared);
  }
  save();
}

function finishMatch(cleared) {
  const { score, current, start, details } = board;
  const time = seconds(start);
  results.push({
    mode: MODES.MATCH,
    ts: new Date().toISOString(),
    correct: score.right,
    total: current.length,
    time,
    details,
  });
  if (cleared) {
    const text = t('week1.match.cleared', {
      total: current.length,
      wrong: score.wrong,
      seconds: Math.round(time),
    });
    showHelp(match, text, 'right');
    showReward({
      title: t('week1.match.clearedTitle'),
      detail: t('week1.match.clearedDetail'),
      tone: 'success',
    });
  } else {
    const text = t('week1.match.lost', { done: score.right, total: current.length });
    showHelp(match, text, 'wrong');
    match.screen.querySelectorAll('.word-card').forEach((card) => {
      card.setAttribute('aria-disabled', 'true');
      card.setAttribute('tabindex', '-1');
    });
    match.btnNext.disabled = false;
  }
  match.btnNext.focus({ preventScroll: true });
  revealInCard(match.help);
}

// ---------- Choosing a prefix ----------

function startForge() {
  const tasks = forgeTasks(data, targetLang);
  const next = tasks[taskIndex % tasks.length];
  task = next ? { ...next, answered: false, start: performance.now() } : null;
  forge.feedback.dataset.tone = '';
  forge.feedbackTitle.textContent = task ? '' : t('week1.forge.empty');
  forge.answer.textContent = '';
  forge.note.textContent = '';
  forge.gap.className = 'ex-gap';
  forge.gap.textContent = '…';
  forge.base.textContent = task?.base ?? '';
  forge.clue.textContent = task?.clue ?? '';
  forge.clue.lang = targetLang;
  forge.options.replaceChildren(
    ...(task ? forgeOptions(task.correct) : []).map((prefix, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ex-choice';
      button.dataset.key = String(index + 1);
      button.dataset.prefix = prefix;
      button.textContent = `${prefix}-`;
      return button;
    }),
  );
  forge.round.textContent = t('week1.forge.task', {
    number: task ? (taskIndex % tasks.length) + 1 : 0,
    total: tasks.length,
  });
  forge.progress.max = Math.max(1, tasks.length);
  forge.progress.value = tasks.length ? taskIndex % tasks.length : 0;
  forge.skip.disabled = !task;
  forge.next.disabled = true;
  renderForgeScore();
}

function renderForgeScore() {
  const answers = results.filter(({ mode }) => mode === MODES.FORGE);
  forge.score.textContent = t('week1.forge.score', {
    correct: answers.filter(({ correct }) => correct).length,
    attempts: answers.length,
  });
}

function choosePrefix(prefix) {
  if (!task || task.answered) return;
  task.answered = true;
  const ok = prefix === task.correct;
  const verb = task.correct + task.base;
  results.push({
    mode: MODES.FORGE,
    ts: new Date().toISOString(),
    correct: Number(ok),
    total: 1,
    time: seconds(task.start),
    details: [{ type: 'forge', formed: prefix + task.base, ok, clue: task.clue }],
  });

  forge.options.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
    button.classList.toggle('is-correct', button.dataset.prefix === task.correct);
    button.classList.toggle('is-wrong', !ok && button.dataset.prefix === prefix);
  });
  forge.gap.textContent = task.correct;
  forge.gap.classList.add('is-correct');
  forge.feedback.dataset.tone = ok ? 'right' : 'wrong';
  forge.feedbackTitle.textContent = t(ok ? 'week1.forge.correct' : 'week1.forge.wrong');
  forge.answer.textContent = t('week1.forge.answer', { verb, clue: task.clue });
  forge.note.textContent = data.notes[`prefix:${task.correct}`] || '';
  forge.skip.disabled = true;
  forge.next.disabled = false;
  forge.next.focus({ preventScroll: true });
  revealInCard(forge.feedback);
  renderForgeScore();

  countAnswer(progress.forge, ok);
  save();
}

// ---------- Both modes ----------

/** Deal a round; `focus` moves to its question only when the learner asked for the round. */
function startRound({ focus = false } = {}) {
  const pairs = progress.mode === MODES.MATCH;
  match.screen.hidden = !pairs;
  forge.screen.hidden = pairs;
  if (pairs) startMatch();
  else startForge();
  if (!focus) return;
  const { prompt } = pairs ? match : forge;
  prompt.focus({ preventScroll: true });
  revealInCard(prompt.parentElement);
}

function nextTask() {
  taskIndex += 1;
  startRound({ focus: true });
}

function setMode(mode) {
  progress.mode = mode;
  syncControls();
  startRound();
  save();
}

function setDeckSize(deckSizeMode) {
  progress.deckSizeMode = deckSizeMode;
  syncControls();
  if (progress.mode === MODES.MATCH) startRound();
  save();
}

function setDifficulty(difficulty) {
  progress.difficulty = difficulty;
  syncControls();
  // A round keeps the rules it began with, so the new ones need a new round.
  if (progress.mode === MODES.MATCH) startRound();
  save();
}

/** Choosing words means wanting pairs, so the prefix mode gives way. */
function setTopic(value) {
  topic = value;
  saveString(TOPIC_KEY, topic);
  setMode(MODES.MATCH);
}

function syncControls() {
  const checked = {
    'mode-match': progress.mode === MODES.MATCH,
    'mode-forge': progress.mode === MODES.FORGE,
    'btn-practice': progress.difficulty === 'practice',
    'btn-challenge': progress.difficulty === 'challenge',
    'deck-auto': progress.deckSizeMode === 'auto',
    'deck-full': progress.deckSizeMode === 'full',
  };
  for (const [id, value] of Object.entries(checked)) {
    /** @type {HTMLInputElement} */ (mustId(id)).checked = value;
  }
  els.language.value = targetLang;
  els.topic.value = topic;
}

function renderPrefixes() {
  els.prefixes.replaceChildren(
    ...ALL_PREFIXES.map((prefix) => {
      const item = document.createElement('li');
      item.textContent = data.notes[`prefix:${prefix}`] || `${prefix}-`;
      return item;
    }),
  );
}

async function useLanguage(lang) {
  data = await loadVocabulary(lang);
  targetLang = lang;
  renderPrefixes();
}

async function changeTranslationLanguage() {
  const token = ++restoreToken;
  try {
    await useLanguage(els.language.value);
    if (token !== restoreToken) return;
    taskIndex = 0;
    startRound();
    progress.language = targetLang;
    save();
  } catch (err) {
    console.error('Failed to change the language', err);
    els.language.value = targetLang;
  }
}

/** Apply saved preferences and deal a fresh round; boards are not resumed. */
function restore(saved) {
  progress = saved;
  const token = ++restoreToken;
  taskIndex = 0;
  // The export must not carry another owner's answers.
  results = [];
  restoring = restoring
    .then(async () => {
      if (token !== restoreToken) return;
      const lang = getTranslationLanguage(saved.language);
      if (lang !== targetLang) await useLanguage(lang);
      if (token !== restoreToken) return;
      syncControls();
      startRound();
    })
    .catch((err) => {
      console.error('Failed to restore progress', err);
      showFatalError(new Error(t('week1.loadError')));
    });
}

function exportResults() {
  const url = URL.createObjectURL(
    new Blob([resultsToCsv(results)], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'prefix-movement-results.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function handleShortcut(event) {
  const target = /** @type {HTMLElement} */ (event.target);
  // Shortcuts must not change a board hidden or held while progress is checked.
  if (els.screen.hidden || els.screen.inert || panel.isOpen()) return;
  if (event.ctrlKey || event.metaKey || event.altKey || target.closest('select, dialog')) return;
  const key = event.key.toLowerCase();
  const forging = progress.mode === MODES.FORGE;
  if (forging && /^[1-5]$/.test(key))
    /** @type {HTMLButtonElement | null} */ (
      forge.options.querySelector(`[data-key="${key}"]`)
    )?.click();
  else if (forging && key === 'n') nextTask();
  else if (key === 'm') setMode(forging ? MODES.MATCH : MODES.FORGE);
  else if (key === 'h') panel.open();
  else if (key === 'r') startRound({ focus: true });
  else if (key === 'd') setDeckSize(progress.deckSizeMode === 'auto' ? 'full' : 'auto');
}

function setupEventListeners() {
  const onChoice = (id, apply) => mustId(id).addEventListener('change', apply);
  onChoice('mode-match', () => setMode(MODES.MATCH));
  onChoice('mode-forge', () => setMode(MODES.FORGE));
  onChoice('btn-practice', () => setDifficulty('practice'));
  onChoice('btn-challenge', () => setDifficulty('challenge'));
  onChoice('deck-auto', () => setDeckSize('auto'));
  onChoice('deck-full', () => setDeckSize('full'));
  onChoice('language-select', changeTranslationLanguage);
  onChoice('topic-select', () => setTopic(els.topic.value));

  [match.lvList, match.trList].forEach((list) => {
    list.addEventListener('keydown', (event) => moveBetweenCards(event, match));
    list.addEventListener('click', (event) => {
      const card = /** @type {Element} */ (event.target).closest('.word-card');
      if (!card || card.getAttribute('aria-disabled') === 'true') return;
      chooseMatchCard(card);
      if (match.btnNext.disabled) leaveMatchedCard(event, match, card);
    });
  });
  // The explanation of a mistake can float over cards; a tap on it frees them.
  match.help.addEventListener('click', () => markMismatch(match));
  match.btnNext.addEventListener('click', () => startRound({ focus: true }));

  forge.options.addEventListener('click', (event) => {
    const button = /** @type {HTMLElement | null} */ (
      /** @type {Element} */ (event.target).closest('[data-prefix]')
    );
    if (button) choosePrefix(button.dataset.prefix);
  });
  forge.skip.addEventListener('click', nextTask);
  forge.next.addEventListener('click', nextTask);

  els.export.addEventListener('click', exportResults);
  mustId('btn-new').addEventListener('click', () => {
    panel.close();
    startRound({ focus: true });
  });
  document.addEventListener('keydown', handleShortcut);
}

async function init() {
  try {
    await useLanguage(targetLang);
  } catch (err) {
    console.error('Failed to load the exercise', err);
    mustId('week1-sync-status').hidden = true;
    showFatalError(new Error(t('week1.loadError')));
    return;
  }
  setupEventListeners();
  saveSnapshot = connectExerciseProgress('week1', {
    status: mustId('week1-sync-status'),
    dialog: mustId('week1-sync-dialog'),
    compare: mustId('week1-sync-compare'),
    getScreen: () => els.screen,
    beforeCheck: panel.close,
    restore,
    describeConflict: (local, cloud) =>
      t('sync.compareCorrect', {
        local: week1Progress.summarize(local).correct,
        cloud: week1Progress.summarize(cloud).correct,
      }),
  });
}

init();
