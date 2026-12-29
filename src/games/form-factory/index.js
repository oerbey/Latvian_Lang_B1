/**
 * Form Factory — Latvian adverbial participle practice.
 *
 * Loads prompt data from data/form-factory/items.json and offers two modes:
 * multiple choice recognition and stem + ending construction.
 */
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { FORM_FACTORY_ROUND_SIZE, formFactoryProgress } from '../../lib/progress/form-factory.js';
import { sanitizeText } from '../../lib/sanitize.js';
import { shuffle } from '../../lib/utils.js';
import { readLegacyFormFactory } from './legacy-progress.js';

const DATA_PATH = 'data/form-factory/items.json';
const GAME_ID = 'form-factory';
const ENDINGS = ['-dams', '-dama', '-damies', '-damās', '-dami', '-damas'];
const HYPHEN_EDGE_RE = /^[\u2010-\u2015-]+|[\u2010-\u2015-]+$/gu;

const SUBJECT_PROFILES = new Map([
  ['viņš', { gender: 'masculine', number: 'singular' }],
  ['jānis', { gender: 'masculine', number: 'singular' }],
  ['viņa', { gender: 'feminine', number: 'singular' }],
  ['anna', { gender: 'feminine', number: 'singular' }],
  ['viņi', { gender: 'masculine', number: 'plural' }],
  ['mēs', { gender: 'masculine', number: 'plural' }],
  ['jūs', { gender: 'masculine', number: 'plural' }],
  ['viņas', { gender: 'feminine', number: 'plural' }],
]);

function subjectKey(subject) {
  return normalizeAnswer(typeof subject === 'string' ? subject : subject?.label);
}

function getSubjectProfile(subject) {
  if (subject && typeof subject === 'object') {
    const gender = subject.gender === 'feminine' ? 'feminine' : 'masculine';
    const number = subject.number === 'plural' ? 'plural' : 'singular';
    return { gender, number };
  }
  return SUBJECT_PROFILES.get(subjectKey(subject)) || null;
}

export function getRequiredEnding(subject, reflexive) {
  const profile = getSubjectProfile(subject);
  if (!profile) return '';
  if (reflexive) {
    return profile.gender === 'feminine' ? '-damās' : '-damies';
  }
  if (profile.number === 'plural') {
    return profile.gender === 'feminine' ? '-damas' : '-dami';
  }
  return profile.gender === 'feminine' ? '-dama' : '-dams';
}

export function normalizeAnswer(value) {
  return sanitizeText(value).normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('lv-LV');
}

export function isCorrectAnswer(userAnswer, item) {
  if (!item?.answer) return false;
  return normalizeAnswer(userAnswer) === normalizeAnswer(item.answer);
}

export function buildAnswerFromParts(stemHint, ending) {
  const stem = sanitizeText(stemHint).replace(HYPHEN_EDGE_RE, '');
  const suffix = sanitizeText(ending).replace(HYPHEN_EDGE_RE, '');
  return `${stem}${suffix}`;
}

export function buildChoices(
  item,
  rng = createSeededRng(`${item?.id || ''}:${item?.answer || ''}`),
) {
  if (!isUsableItem(item)) return [];

  const fallbackDistractors = ENDINGS.map((ending) => buildAnswerFromParts(item.stemHint, ending));
  const candidates = [item.answer, ...(item.distractors || []), ...fallbackDistractors];
  const seen = new Set();
  const unique = [];

  candidates.forEach((candidate) => {
    const normalized = normalizeAnswer(candidate);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    unique.push(sanitizeText(candidate));
  });

  return shuffle(unique.slice(0, 4), rng);
}

export function normalizeItems(payload) {
  const items = Array.isArray(payload)
    ? payload
    : [
        ...(Array.isArray(payload?.items) ? payload.items : []),
        ...(Array.isArray(payload?.extensionItems) ? payload.extensionItems : []),
      ];
  if (!Array.isArray(items)) return [];
  return items.filter(isUsableItem).map((item) => ({
    ...item,
    id: sanitizeText(item.id),
    lemma: sanitizeText(item.lemma),
    translation: sanitizeText(item.translation),
    stemHint: sanitizeText(item.stemHint),
    subject: sanitizeText(item.subject),
    answer: sanitizeText(item.answer),
    distractors: item.distractors.map(sanitizeText).filter(Boolean),
    example: sanitizeText(item.example),
    explanation: sanitizeText(item.explanation),
    reflexive: item.reflexive === true,
  }));
}

export function createRoundDeck(items, rng = Math.random, limit = FORM_FACTORY_ROUND_SIZE) {
  const usableItems = Array.isArray(items) ? items.filter(isUsableItem) : [];
  if (!usableItems.length) return [];
  const size = Math.max(1, Math.min(limit, usableItems.length));
  return shuffle(usableItems, rng).slice(0, size);
}

function isUsableItem(item) {
  return Boolean(
    item &&
    typeof item === 'object' &&
    sanitizeText(item.id) &&
    sanitizeText(item.lemma) &&
    sanitizeText(item.stemHint) &&
    sanitizeText(item.subject) &&
    sanitizeText(item.answer) &&
    Array.isArray(item.distractors),
  );
}

function createSeededRng(seedText) {
  let seed = 2166136261;
  for (const char of String(seedText)) {
    seed ^= char.codePointAt(0) || 0;
    seed = Math.imul(seed, 16777619);
  }
  return () => {
    seed += 0x6d2b79f5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function endingFromAnswer(item) {
  const answer = normalizeAnswer(item?.answer);
  return ENDINGS.find((ending) => answer.endsWith(normalizeAnswer(ending))) || '';
}

function profileText(subject, mode = 'nominative') {
  const profile = getSubjectProfile(subject);
  if (!profile) return 'subjekta forma';
  const singular = profile.number === 'singular';
  if (profile.gender === 'feminine') {
    return singular
      ? mode === 'genitive'
        ? 'sieviešu dzimtes vienskaitļa'
        : 'sieviešu dzimte, vienskaitlis'
      : mode === 'genitive'
        ? 'sieviešu dzimtes daudzskaitļa'
        : 'sieviešu dzimte, daudzskaitlis';
  }
  return singular
    ? mode === 'genitive'
      ? 'vīriešu dzimtes vienskaitļa'
      : 'vīriešu dzimte, vienskaitlis'
    : mode === 'genitive'
      ? 'vīriešu vai jauktās dzimtes daudzskaitļa'
      : 'vīriešu vai jaukta dzimte, daudzskaitlis';
}

function buildFeedback(item, correct) {
  const ending = getRequiredEnding(item.subject, item.reflexive) || endingFromAnswer(item);
  const verbType = item.reflexive
    ? 'atgriezenisks darbības vārds'
    : 'neatgriezenisks darbības vārds';
  if (correct) {
    return `Pareizi! ${capitalize(item.subject)} = ${profileText(item.subject)}; ${verbType} → ${ending}.`;
  }
  return `Gandrīz. “${capitalize(item.subject)}” prasa ${profileText(item.subject, 'genitive')} formu: ${ending}.`;
}

function capitalize(value) {
  const text = sanitizeText(value);
  if (!text) return '';
  return text.charAt(0).toLocaleUpperCase('lv-LV') + text.slice(1);
}

async function loadFormFactoryData() {
  const response = await fetch(assetUrl(DATA_PATH), { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Failed to load ${DATA_PATH}: ${response.status}`);
  }
  return response.json();
}

function persistProgress(state) {
  state.saveProgress({
    ...state.progress,
    round: {
      itemIds: state.deck.map(({ id }) => id),
      answered: state.answered,
      correct: state.correct,
      streak: state.streak,
    },
  });
}

function restoreProgress(els, state, progress, itemsById) {
  state.progress = progress;
  syncModeControls(els, state);
  const { round } = progress;
  const deck = round?.itemIds.map((id) => itemsById.get(id));
  // An edited dataset can retire a saved task. Keep lifetime results and deal a new round.
  if (!deck || deck.some((item) => !item)) {
    startRound(els, state);
    return;
  }
  state.deck = deck;
  state.index = round.answered;
  state.answered = round.answered;
  state.correct = round.correct;
  state.score = round.correct;
  state.streak = round.streak;
  renderCurrentRound(els, state);
}

function calculateAccuracy(state) {
  if (!state.answered) return 0;
  return Math.round((state.correct / state.answered) * 100);
}

function getElements(root) {
  const panel = document.getElementById('ff-panel');
  return {
    root,
    modeChoice: panel.querySelector('#ff-mode-choice'),
    modeBuild: panel.querySelector('#ff-mode-build'),
    score: root.querySelector('#ff-score'),
    streak: root.querySelector('#ff-streak'),
    accuracy: panel.querySelector('#ff-accuracy'),
    progress: root.querySelector('#ff-progress'),
    roundProgress: root.querySelector('#ff-round-progress'),
    best: panel.querySelector('#ff-best'),
    error: root.querySelector('#ff-error'),
    restart: panel.querySelector('#ff-restart'),
    next: root.querySelector('#ff-next'),
    roundHint: root.querySelector('#ff-round-hint'),
    reflexiveBadge: root.querySelector('#ff-reflexive-badge'),
    lemma: root.querySelector('#ff-lemma'),
    translation: root.querySelector('#ff-translation'),
    subject: root.querySelector('#ff-subject'),
    subjectMeta: root.querySelector('#ff-subject-meta'),
    choices: root.querySelector('#ff-choices'),
    question: root.querySelector('.ex-question'),
    feedback: root.querySelector('#ff-feedback'),
    example: root.querySelector('#ff-example'),
    choicePanel: root.querySelector('[data-ff-mode-panel="choice"]'),
    buildPanel: root.querySelector('[data-ff-mode-panel="build"]'),
    buildTarget: root.querySelector('#ff-build-target'),
    stem: root.querySelector('#ff-stem'),
    selectedEnding: root.querySelector('#ff-selected-ending'),
    input: root.querySelector('#ff-answer-input'),
    endings: root.querySelector('#ff-endings'),
    checkBuild: root.querySelector('#ff-check-build'),
  };
}

function initFormFactory(root) {
  const els = getElements(root);
  const panel = createExercisePanel('ff-panel');
  const state = {
    items: [],
    deck: [],
    index: 0,
    score: 0,
    streak: 0,
    correct: 0,
    answered: 0,
    locked: true,
    current: null,
    submittedAnswer: null,
    progress: formFactoryProgress.createDefault(),
    saveProgress: null,
  };

  bindControls(els, state);
  syncModeControls(els, state);
  updateHud(els, state);
  showLoading('Loading Form Factory data...');

  loadFormFactoryData()
    .then((payload) => {
      const items = normalizeItems(payload);
      if (!items.length) {
        throw new Error('Form Factory data has no usable items.');
      }
      state.items = items;
      const itemsById = new Map(items.map((item) => [item.id, item]));
      state.saveProgress = connectExerciseProgress(GAME_ID, {
        status: document.getElementById('ff-sync-status'),
        dialog: document.getElementById('ff-sync-dialog'),
        compare: document.getElementById('ff-sync-compare'),
        getScreen: () => root,
        beforeCheck: panel.close,
        restore: (progress) => restoreProgress(els, state, progress, itemsById),
        readLegacy: readLegacyFormFactory,
        describeConflict: (local, cloud) =>
          `Labākais rezultāts šajā pārlūkā: ${local.bestScore}. Mākonī: ${cloud.bestScore}.`,
      });
    })
    .catch((err) => {
      console.error(err);
      document.getElementById('ff-sync-status').hidden = true;
      root.hidden = false;
      showError(
        els,
        'Neizdevās ielādēt Form Factory datus. Pārbaudi savienojumu un mēģini vēlreiz.',
      );
      setFeedback(els, 'Datu ielāde neizdevās.', 'wrong');
    })
    .finally(() => hideLoading());

  window.render_game_to_text = () => renderGameToText(state);
  window.advanceTime = () => renderGameToText(state);
}

function bindControls(els, state) {
  els.modeChoice?.addEventListener('change', () => setMode(els, state, 'choice'));
  els.modeBuild?.addEventListener('change', () => setMode(els, state, 'build'));
  const restart = () => {
    if (!canPlay(els, state)) return;
    startRound(els, state, { focus: true });
    persistProgress(state);
  };
  els.restart?.addEventListener('click', restart);
  els.next?.addEventListener('click', () => {
    if (!state.current) {
      restart();
      return;
    }
    if (!canPlay(els, state) || !state.submittedAnswer) return;
    if (state.index >= state.deck.length - 1) {
      finishRound(els, state);
      return;
    }
    state.index += 1;
    renderCurrentRound(els, state, { focus: true });
  });
  els.checkBuild?.addEventListener('click', () => submitBuildAnswer(els, state));
  els.input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitBuildAnswer(els, state);
    }
  });
  els.buildTarget?.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  els.buildTarget?.addEventListener('drop', (event) => {
    event.preventDefault();
    const ending = event.dataTransfer?.getData('text/plain') || '';
    selectEnding(els, state, ending);
  });
  document.addEventListener('keydown', (event) => {
    if (!canPlay(els, state) || state.progress.mode !== 'choice' || state.locked) return;
    if (isInteractiveTarget(event.target)) return;
    if (!['1', '2', '3', '4'].includes(event.key)) return;
    const button = els.choices?.querySelectorAll('button')[Number(event.key) - 1];
    if (!button) return;
    event.preventDefault();
    submitAnswer(els, state, button.dataset.answer || button.textContent || '');
  });
}

function setMode(els, state, mode) {
  if (!canPlay(els, state) || state.progress.mode === mode) return;
  state.progress = { ...state.progress, mode };
  syncModeControls(els, state);
  renderAnswerArea(els, state, { focus: true });
  persistProgress(state);
}

function syncModeControls(els, state) {
  const choiceActive = state.progress.mode === 'choice';
  if (els.modeChoice) els.modeChoice.checked = choiceActive;
  if (els.modeBuild) els.modeBuild.checked = !choiceActive;
  if (els.choicePanel) els.choicePanel.hidden = !choiceActive;
  if (els.buildPanel) els.buildPanel.hidden = choiceActive;
  if (els.checkBuild) els.checkBuild.hidden = choiceActive;
}

function canPlay(els, state) {
  return state.items.length > 0 && !els.root.hidden && !els.root.inert;
}

function startRound(els, state, options) {
  hideError(els);
  state.deck = createRoundDeck(state.items);
  state.index = 0;
  state.score = 0;
  state.streak = 0;
  state.correct = 0;
  state.answered = 0;
  state.locked = false;
  state.current = null;
  if (!state.deck.length) {
    showError(els, 'Nav derīgu Form Factory uzdevumu.');
    return;
  }
  renderCurrentRound(els, state, options);
}

function renderCurrentRound(els, state, options) {
  const item = state.deck[state.index];
  state.current = item || null;
  state.locked = false;
  state.submittedAnswer = null;
  updateHud(els, state);

  if (!item) {
    finishRound(els, state);
    return;
  }

  setText(els.roundHint, 'Izvēlies pareizo divdabja formu');
  setText(els.lemma, item.lemma);
  setText(els.translation, item.translation ? `${item.translation} ·` : '');
  setText(els.subject, item.subject);
  setText(els.subjectMeta, profileText(item.subject));
  setText(els.reflexiveBadge, item.reflexive ? 'atgriezenisks' : 'neatgriezenisks');
  setFeedback(els, '');
  if (els.next) {
    els.next.disabled = true;
    els.next.textContent =
      state.index >= state.deck.length - 1 ? 'Pabeigt raundu' : 'Nākamais uzdevums';
  }
  renderAnswerArea(els, state, options);
  if (options?.focus) revealInCard(els.question);
}

function renderAnswerArea(els, state, { focus = false } = {}) {
  if (state.progress.mode === 'choice') {
    renderChoices(els, state, focus);
  } else {
    renderBuildMode(els, state, focus);
  }
  if (state.submittedAnswer) lockAnswerControls(els, state);
}

/** Focus moves to the answers only after a learner's action; on load it would scroll past the title. */
function renderChoices(els, state, focus) {
  if (!els.choices) return;
  els.choices.replaceChildren();
  const item = state.current;
  if (!item) return;
  buildChoices(item).forEach((choice, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice ff-choice';
    button.dataset.key = String(index + 1);
    button.dataset.answer = choice;
    button.textContent = choice;
    button.setAttribute('aria-label', choice);
    button.addEventListener('click', () => submitAnswer(els, state, choice));
    els.choices.appendChild(button);
  });
  if (focus) focusNextFrame(() => els.choices?.querySelector('button'));
}

/** Waits a frame, so a settings panel that is closing has given focus back first. */
function focusNextFrame(find) {
  requestAnimationFrame(() => find()?.focus({ preventScroll: true }));
}

function renderBuildMode(els, state, focus) {
  const item = state.current;
  if (!item) return;
  setText(els.stem, item.stemHint);
  setText(els.selectedEnding, '?');
  if (els.input) {
    els.input.value = '';
    els.input.disabled = state.locked;
    els.input.removeAttribute('aria-invalid');
    els.input.classList.remove('is-correct', 'is-wrong');
  }
  if (els.checkBuild) els.checkBuild.disabled = state.locked;
  if (!els.endings) return;
  els.endings.replaceChildren();
  ENDINGS.forEach((ending) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ex-choice';
    button.draggable = true;
    button.textContent = ending;
    button.dataset.ending = ending;
    button.addEventListener('click', () => selectEnding(els, state, ending));
    button.addEventListener('dragstart', (event) => {
      event.dataTransfer?.setData('text/plain', ending);
    });
    els.endings.appendChild(button);
  });
  if (focus) focusNextFrame(() => els.endings?.querySelector('button'));
}

function selectEnding(els, state, ending) {
  if (!canPlay(els, state) || state.locked || !ENDINGS.includes(ending) || !state.current) return;
  setText(els.selectedEnding, ending);
  if (els.input) {
    els.input.value = buildAnswerFromParts(state.current.stemHint, ending);
  }
  // Focusing the text field would open a phone's keyboard over the exercise.
  els.checkBuild?.focus({ preventScroll: true });
  els.endings?.querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.ending === ending));
  });
}

function submitBuildAnswer(els, state) {
  if (!canPlay(els, state) || state.locked) return;
  const value = els.input?.value || '';
  if (!normalizeAnswer(value)) {
    setFeedback(els, 'Ieraksti vai saliec atbildi.', 'wrong');
    els.input?.setAttribute('aria-invalid', 'true');
    return;
  }
  submitAnswer(els, state, value);
}

function submitAnswer(els, state, answer) {
  const item = state.current;
  if (!canPlay(els, state) || !item || state.locked) return;
  const correct = isCorrectAnswer(answer, item);
  state.locked = true;
  state.answered += 1;
  state.submittedAnswer = answer;

  if (correct) {
    state.score += 1;
    state.correct += 1;
    state.streak += 1;
  } else {
    state.streak = 0;
  }

  state.progress = {
    ...state.progress,
    bestScore: Math.max(state.progress.bestScore, state.score),
    bestStreak: Math.max(state.progress.bestStreak, state.streak),
    attempts: (state.progress.attempts ?? 0) + 1,
    correct: (state.progress.correct ?? 0) + Number(correct),
    lastPlayedAt: new Date().toISOString(),
  };
  persistProgress(state);
  updateHud(els, state);
  // The example contains the answer, so it is part of the feedback.
  setFeedback(els, buildFeedback(item, correct), correct ? 'right' : 'wrong', item.example);
  lockAnswerControls(els, state);
  if (els.next) {
    els.next.disabled = false;
    els.next.focus({ preventScroll: true });
  }
  revealInCard(els.feedback.parentElement);
}

function lockAnswerControls(els, state) {
  const answer = normalizeAnswer(state.submittedAnswer);
  const correct = isCorrectAnswer(answer, state.current);
  els.choices?.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
    const option = button.dataset.answer || button.textContent || '';
    const buttonCorrect = isCorrectAnswer(option, state.current);
    if (buttonCorrect) button.classList.add('is-correct');
    if (normalizeAnswer(option) === answer && !buttonCorrect) button.classList.add('is-wrong');
  });
  if (state.progress.mode === 'build' && els.input) {
    els.input.value = state.submittedAnswer;
    els.input.disabled = true;
    els.input.setAttribute('aria-invalid', String(!correct));
    els.input.classList.toggle('is-correct', correct);
    els.input.classList.toggle('is-wrong', !correct);
  }
  if (els.checkBuild) els.checkBuild.disabled = true;
  els.endings?.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
  });
}

function finishRound(els, state) {
  state.locked = true;
  state.current = null;
  state.submittedAnswer = null;
  setText(els.roundHint, 'Rezultāts');
  setText(els.lemma, 'Raunds pabeigts');
  setText(els.translation, '');
  setText(els.subject, `${state.score}/${state.deck.length}`);
  setText(els.subjectMeta, `Precizitāte: ${calculateAccuracy(state)}%`);
  setText(els.reflexiveBadge, '');
  setFeedback(els, `Raunds pabeigts: ${state.score} pareizi no ${state.deck.length}.`, 'right');
  if (els.next) {
    els.next.disabled = false;
    els.next.textContent = 'Sākt no jauna';
  }
  els.choices?.replaceChildren();
  if (els.input) {
    els.input.value = '';
    els.input.disabled = true;
  }
  if (els.checkBuild) els.checkBuild.disabled = true;
  els.endings?.replaceChildren();
  setText(els.selectedEnding, '?');
  updateHud(els, state);
}

function updateHud(els, state) {
  setText(els.score, String(state.score));
  setText(els.streak, String(state.streak));
  setText(els.accuracy, `${calculateAccuracy(state)}%`);
  const total = state.deck.length || state.items.length || 0;
  const current = state.current ? Math.min(state.index + 1, total) : state.answered;
  setText(els.progress, `${current}/${total}`);
  if (els.roundProgress) {
    els.roundProgress.max = Math.max(1, total);
    els.roundProgress.value = state.answered;
  }
  const { bestScore, bestStreak } = state.progress;
  setText(els.best, `Labākais rezultāts: ${bestScore}; labākā sērija: ${bestStreak}`);
}

function setFeedback(els, message, tone = '', example = '') {
  setText(els.feedback, message);
  setText(els.example, example);
  if (els.feedback) els.feedback.parentElement.dataset.tone = tone;
}

function showError(els, message) {
  if (!els.error) return;
  els.error.textContent = message;
  els.error.hidden = false;
}

function hideError(els) {
  if (!els.error) return;
  els.error.textContent = '';
  els.error.hidden = true;
}

function setText(element, value) {
  if (element) element.textContent = value;
}

function isInteractiveTarget(target) {
  return Boolean(
    target?.closest?.('button, input, select, textarea, a, dialog, [contenteditable="true"]'),
  );
}

function renderGameToText(state) {
  const item = state.current;
  return JSON.stringify({
    game: 'form-factory',
    mode: state.progress.mode,
    round: {
      index: state.current ? state.index + 1 : state.answered,
      total: state.deck.length,
      locked: state.locked,
    },
    prompt: item
      ? {
          id: item.id,
          lemma: item.lemma,
          subject: item.subject,
          reflexive: item.reflexive,
          answer: item.answer,
        }
      : null,
    score: state.score,
    streak: state.streak,
    accuracy: calculateAccuracy(state),
    attempts: state.progress.attempts,
    bestScore: state.progress.bestScore,
    bestStreak: state.progress.bestStreak,
  });
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-form-factory]');
  if (root) {
    initFormFactory(root);
  }
}
