import { mustId } from '../../lib/dom.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { shuffle } from '../../lib/utils.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { prefixedComingVerbsProgress } from '../../lib/progress/prefixed-coming-verbs.js';
import {
  fetchPrefixedVerbData,
  formatSentenceFromChunks,
  matchesExactAnswer,
  normalizePrefixedVerbItems,
  PREFIXED_VERB_ITEMS_PATH,
  PREFIXED_VERB_SPEC_PATH,
  shuffleChunks,
} from './logic.js';
import { getLanguage, getTranslationLanguage, loadLanguage, t } from '../../lib/i18n.js';

const GAME_ID = 'prefixed-coming-verbs';
let saveProgress;
const COMPLETABLE_TYPES = new Set([
  'multiple_choice_sentence_completion',
  'meaning_match',
  'case_clue',
]);

/** Translation keys of the task types. */
const typeLabels = {
  multiple_choice_sentence_completion: 'wordTasks.completeSentence',
  meaning_match: 'wordTasks.matchMeaning',
  case_clue: 'wordTasks.caseClue',
  sentence_builder: 'wordTasks.buildSentence',
};

const selectors = {
  workspace: mustId('pcvWorkspace'),
  title: mustId('pcvTitle'),
  level: mustId('pcvLevel'),
  verbList: mustId('pcvVerbList'),
  progress: mustId('pcvProgress'),
  roundProgress: mustId('pcvRoundProgress'),
  type: mustId('pcvType'),
  score: mustId('pcvScore'),
  prompt: mustId('pcvTaskTitle'),
  choiceArea: mustId('pcvChoiceArea'),
  builderArea: mustId('pcvBuilderArea'),
  chunkBank: mustId('pcvChunkBank'),
  selectedChunks: mustId('pcvSelectedChunks'),
  check: mustId('pcvCheck'),
  clear: mustId('pcvClear'),
  next: mustId('pcvNext'),
  restart: mustId('pcvRestart'),
  feedbackPanel: mustId('pcvFeedbackPanel'),
  feedback: mustId('pcvFeedback'),
  explanation: mustId('pcvExplanation'),
  tags: mustId('pcvTags'),
  itemList: mustId('pcvItemList'),
};

const panel = createExercisePanel('pcvPanel');

const state = {
  spec: null,
  items: [],
  index: 0,
  attempts: 0,
  outcome: null,
  progress: prefixedComingVerbsProgress.createDefault(),
  score: 0,
  answered: false,
  selectedChoice: '',
  selectedChunks: [],
  usedChunkIndexes: new Set(),
  completedIds: new Set(),
};

function currentItem() {
  return state.items[state.index] ?? null;
}

function setText(element, value = '') {
  if (element) {
    element.textContent = value;
  }
}

function createButton(label, className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  return button;
}

function clearElement(element) {
  element.replaceChildren();
}

function explanationFor(item) {
  return item[`explanation_${getLanguage()}`];
}

/** The choices of a meaning task are translations; every other choice is Latvian. */
function choiceLabel(item, choice) {
  const labels = getTranslationLanguage() === 'ru' && item.choices_ru;
  return labels ? labels[item.choices.indexOf(choice)] : choice;
}

/** Which verb a wrong choice belongs to. A sentence or a case pattern has none. */
function explainChoice(item) {
  const verb = item.choice_verbs?.[item.choices.indexOf(state.selectedChoice)];
  if (!verb) return '';
  const form = choiceLabel(item, state.selectedChoice);
  if (item.type !== 'multiple_choice_sentence_completion')
    return t('why.goesWith', { choice: form, verb });
  const meaning = t(`why.coming.${verb}`);
  if (form === verb) return t('why.formIs', { form, uses: meaning });
  return t('why.comesFrom', { form, verb, meaning });
}

function renderTags(item) {
  clearElement(selectors.tags);
  const tags = Array.isArray(item?.tag) ? item.tag : [];
  tags.forEach((tag) => {
    const pill = document.createElement('span');
    pill.className = 'ex-tag pcv-tag';
    pill.textContent = tag;
    selectors.tags.appendChild(pill);
  });
}

function clearFeedback() {
  setText(selectors.feedback);
  setText(selectors.explanation);
  clearElement(selectors.tags);
  selectors.feedbackPanel.dataset.tone = '';
}

function showCorrect(item) {
  selectors.feedbackPanel.dataset.tone = 'right';
  setText(selectors.feedback, t('common.correct'));
  setText(selectors.explanation, explanationFor(item));
  renderTags(item);
}

function showWrong(item) {
  selectors.feedbackPanel.dataset.tone = 'wrong';
  setText(selectors.feedback, t('common.tryAgain'));
  setText(selectors.explanation, `${explainChoice(item)} ${explanationFor(item)}`.trim());
  renderTags(item);
}

function showReveal(item) {
  selectors.feedbackPanel.dataset.tone = 'wrong';
  setText(selectors.feedback, t('common.tryAgain'));
  const answer = item.choices ? choiceLabel(item, item.answer) : item.answer;
  setText(
    selectors.explanation,
    [t('common.rightAnswer', { answer }), explainChoice(item), explanationFor(item)]
      .filter(Boolean)
      .join(' '),
  );
  renderTags(item);
}

function updateScore() {
  setText(selectors.score, t('common.correctCount', { count: state.score }));
}

function updateProgress() {
  setText(
    selectors.progress,
    t('common.taskOf', { current: state.index + 1, total: state.items.length }),
  );
}

function updateItemList() {
  Array.from(selectors.itemList.children).forEach((node, idx) => {
    node.classList.toggle('is-current', idx === state.index);
    const item = state.items[idx];
    node.classList.toggle('is-done', state.completedIds.has(item?.id));
  });
}

function setAnswered(answered) {
  state.answered = answered;
  selectors.next.disabled = !answered;
  selectors.next.textContent = t(isLastItem() ? 'common.startOver' : 'wordTasks.next');
  selectors.roundProgress.max = state.items.length;
  selectors.roundProgress.value = state.index + Number(answered);
}

function isLastItem() {
  return state.index >= state.items.length - 1;
}

function persist() {
  state.progress = {
    ...state.progress,
    completedItemIds: [...state.completedIds],
    roundScore: state.score,
    checkpoint: {
      taskId: currentItem().id,
      wrongAttempts: state.attempts,
      outcome: state.outcome,
      choice: state.selectedChoice,
      chunkIndexes: state.selectedChunks.map(({ bankIndex }) => bankIndex),
    },
  };
  saveProgress(state.progress);
}

function canPlay() {
  return !selectors.workspace.hidden && !selectors.workspace.inert;
}

function completeItem(item, outcome) {
  state.outcome = outcome;
  if (outcome === 'correct') {
    state.score++;
    updateScore();
  }
  state.completedIds.add(item.id);
  setAnswered(true);
  updateItemList();
}

function disableChoices() {
  selectors.choiceArea.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
  });
  selectors.chunkBank.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
  });
  selectors.check.hidden = true;
  selectors.clear.hidden = true;
}

function handleResult(isCorrect) {
  const item = currentItem();
  if (!item || state.answered || !canPlay()) return;
  state.progress.attempts++;
  state.progress.lastPlayedAt = new Date().toISOString();

  if (isCorrect) {
    state.progress.correct++;
    showCorrect(item);
    completeItem(item, 'correct');
    revealCorrectChoice(item);
    disableChoices();
    persist();
    showNext();
    return;
  }

  state.attempts += 1;
  if (state.attempts >= 2) {
    showReveal(item);
    completeItem(item, 'revealed');
    revealCorrectChoice(item);
    disableChoices();
    persist();
    showNext();
    return;
  }

  showWrong(item);
  persist();
  revealInCard(selectors.feedbackPanel);
}

/** The answer button that had focus is disabled now, so focus moves on to Next. */
function showNext() {
  selectors.next.focus({ preventScroll: true });
  revealInCard(selectors.feedbackPanel);
}

function revealCorrectChoice(item) {
  selectors.choiceArea.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('is-correct', button.dataset.answer === item.answer);
  });
}

function handleChoice(button, item) {
  if (!canPlay() || state.answered || currentItem() !== item) return;
  state.selectedChoice = button.dataset.answer ?? '';
  selectors.choiceArea.querySelectorAll('button').forEach((choiceButton) => {
    choiceButton.classList.toggle('is-selected', choiceButton === button);
    choiceButton.classList.remove('is-wrong');
  });

  const correct = state.selectedChoice === item.answer;
  if (!correct) {
    button.classList.add('is-wrong');
  }
  handleResult(correct);
}

function renderChoices(item) {
  clearElement(selectors.choiceArea);
  selectors.choiceArea.hidden = false;
  selectors.builderArea.hidden = true;
  selectors.check.hidden = true;
  selectors.clear.hidden = true;

  // The data lists the correct answer first.
  shuffle(item.choices).forEach((choice) => {
    const button = createButton(choiceLabel(item, choice), 'ex-choice pcv-choice');
    button.dataset.answer = choice;
    button.addEventListener('click', () => handleChoice(button, item));
    selectors.choiceArea.appendChild(button);
  });
}

function renderSelectedChunks() {
  clearElement(selectors.selectedChunks);
  const sentence = formatSentenceFromChunks(state.selectedChunks.map((entry) => entry.chunk));
  if (!state.selectedChunks.length) {
    const empty = document.createElement('span');
    empty.className = 'pcv-selected__placeholder';
    empty.textContent = t('wordTasks.inOrder');
    selectors.selectedChunks.appendChild(empty);
    selectors.check.disabled = true;
    return;
  }

  state.selectedChunks.forEach((entry) => {
    const button = createButton(entry.chunk, 'ex-choice pcv-selected__chunk');
    button.addEventListener('click', () => removeSelectedChunk(entry.bankIndex));
    selectors.selectedChunks.appendChild(button);
  });

  const preview = document.createElement('span');
  preview.className = 'pcv-selected__sentence';
  preview.textContent = sentence;
  selectors.selectedChunks.appendChild(preview);
  selectors.check.disabled = false;
}

function selectChunk(entry, button) {
  if (!canPlay() || state.answered || state.usedChunkIndexes.has(entry.index)) return;
  state.usedChunkIndexes.add(entry.index);
  state.selectedChunks.push({ chunk: entry.chunk, bankIndex: entry.index });
  button.disabled = true;
  renderSelectedChunks();
  persist();
}

function removeSelectedChunk(bankIndex) {
  if (!canPlay() || state.answered) return;
  state.usedChunkIndexes.delete(bankIndex);
  state.selectedChunks = state.selectedChunks.filter((entry) => entry.bankIndex !== bankIndex);
  const button = selectors.chunkBank.querySelector(`[data-bank-index="${bankIndex}"]`);
  if (button) button.disabled = false;
  renderSelectedChunks();
  persist();
}

function clearBuilder() {
  if (!canPlay() || state.answered) return;
  state.selectedChunks = [];
  state.usedChunkIndexes.clear();
  selectors.chunkBank.querySelectorAll('button').forEach((button) => {
    button.disabled = false;
  });
  renderSelectedChunks();
  persist();
}

function checkBuilderAnswer() {
  const item = currentItem();
  if (!item || state.answered || !state.selectedChunks.length || !canPlay()) return;
  const answer = formatSentenceFromChunks(state.selectedChunks.map((entry) => entry.chunk));
  handleResult(matchesExactAnswer(answer, item.answer));
}

function renderBuilder(item) {
  clearElement(selectors.choiceArea);
  clearElement(selectors.chunkBank);
  selectors.choiceArea.hidden = true;
  selectors.builderArea.hidden = false;
  selectors.check.hidden = false;
  selectors.clear.hidden = false;
  selectors.check.disabled = true;
  state.selectedChunks = [];
  state.usedChunkIndexes.clear();

  shuffleChunks(item.chunks, item.id).forEach((entry) => {
    const button = createButton(entry.chunk, 'ex-choice pcv-chunk');
    button.dataset.bankIndex = String(entry.index);
    button.addEventListener('click', () => selectChunk(entry, button));
    selectors.chunkBank.appendChild(button);
  });
  renderSelectedChunks();
}

function renderCurrentItem() {
  const item = currentItem();
  if (!item) return;
  state.attempts = 0;
  state.outcome = null;
  state.selectedChunks = [];
  state.usedChunkIndexes.clear();
  state.selectedChoice = '';
  clearFeedback();
  setAnswered(false);
  updateProgress();
  updateItemList();
  setText(selectors.type, t(typeLabels[item.type] ?? item.type));
  setText(selectors.prompt, item.prompt_lv);

  if (COMPLETABLE_TYPES.has(item.type)) {
    renderChoices(item);
  } else if (item.type === 'sentence_builder') {
    renderBuilder(item);
  } else {
    throw new Error(`Unsupported item type: ${item.type}`);
  }
}

function renderSpec() {
  if (!state.spec) return;
  setText(selectors.title, state.spec.title);
  setText(selectors.level, state.spec.level);
  clearElement(selectors.verbList);
  (state.spec.target_words ?? []).forEach((entry) => {
    const card = document.createElement('article');
    card.className = 'pcv-verb-card';
    const lemma = document.createElement('h3');
    lemma.lang = 'lv';
    lemma.textContent = entry.lemma;
    const meaning = document.createElement('p');
    meaning.textContent = entry.meaning_en;
    card.append(lemma, meaning);
    selectors.verbList.appendChild(card);
  });
}

function renderItemList() {
  clearElement(selectors.itemList);
  state.items.forEach((item, idx) => {
    const row = document.createElement('li');
    row.textContent = `${idx + 1}. ${t(typeLabels[item.type] ?? item.type)}`;
    row.dataset.itemId = item.id;
    selectors.itemList.appendChild(row);
  });
}

function restoreProgress(snapshot) {
  state.progress = snapshot ?? prefixedComingVerbsProgress.createDefault();
  state.completedIds = new Set(state.progress.completedItemIds);
  state.score = state.progress.roundScore;
  const checkpoint = state.progress.checkpoint;
  const savedIndex = state.items.findIndex(({ id }) => id === checkpoint?.taskId);
  const unfinishedIndex = state.items.findIndex(({ id }) => !state.completedIds.has(id));
  state.index = savedIndex >= 0 ? savedIndex : Math.max(0, unfinishedIndex);
  updateScore();
  renderCurrentItem();
  if (savedIndex < 0) return;

  const item = currentItem();
  const isBuilder = item.type === 'sentence_builder';
  state.attempts = checkpoint.wrongAttempts;
  state.outcome = checkpoint.outcome;
  if (isBuilder) {
    const validIndexes = checkpoint.chunkIndexes.filter((index) => index < item.chunks.length);
    state.usedChunkIndexes = new Set(validIndexes);
    state.selectedChunks = validIndexes.map((bankIndex) => ({
      bankIndex,
      chunk: item.chunks[bankIndex],
    }));
    for (const button of selectors.chunkBank.querySelectorAll('button'))
      button.disabled = state.usedChunkIndexes.has(Number(button.dataset.bankIndex));
    renderSelectedChunks();
  } else if (item.choices.includes(checkpoint.choice)) {
    state.selectedChoice = checkpoint.choice;
    const button = [...selectors.choiceArea.querySelectorAll('button')].find(
      (option) => option.dataset.answer === state.selectedChoice,
    );
    button.classList.add('is-selected');
    if (state.selectedChoice !== item.answer) button.classList.add('is-wrong');
  }
  if (state.outcome === 'correct') showCorrect(item);
  else if (state.outcome === 'revealed') showReveal(item);
  else if (state.attempts) showWrong(item);
  if (state.outcome) {
    revealCorrectChoice(item);
    setAnswered(true);
    disableChoices();
  }
}

function restart() {
  state.index = 0;
  state.score = 0;
  updateScore();
  renderCurrentItem();
  persist();
}

function nextItem() {
  if (!state.answered || !canPlay()) return;
  if (isLastItem()) {
    restart();
  } else {
    state.index += 1;
    renderCurrentItem();
    persist();
  }
  selectors.prompt.focus({ preventScroll: true });
  revealInCard(selectors.prompt.parentElement);
}

function renderGameToText() {
  if (selectors.workspace.hidden) return JSON.stringify({ item: null });
  const item = currentItem();
  return JSON.stringify({
    index: state.index,
    total: state.items.length,
    score: state.score,
    completed: state.items.filter(({ id }) => state.completedIds.has(id)).length,
    attempts: state.progress.attempts,
    correct: state.progress.correct,
    outcome: state.outcome,
    chunkIndexes: state.selectedChunks.map(({ bankIndex }) => bankIndex),
    item: item ? { id: item.id, type: item.type, answer: item.answer } : null,
  });
}

window.render_game_to_text = renderGameToText;
window.advanceTime = renderGameToText;

async function bootstrap() {
  showLoading(t('common.loadingExercise'));
  try {
    selectors.next.addEventListener('click', nextItem);
    selectors.restart.addEventListener('click', restart);
    selectors.clear.addEventListener('click', clearBuilder);
    selectors.check.addEventListener('click', checkBuilderAnswer);

    const [spec, itemPayload] = await Promise.all([
      fetchPrefixedVerbData(PREFIXED_VERB_SPEC_PATH),
      fetchPrefixedVerbData(PREFIXED_VERB_ITEMS_PATH),
    ]);
    state.spec = spec;
    state.items = normalizePrefixedVerbItems(itemPayload);
    renderSpec();
    renderItemList();
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('pcvSyncStatus'),
      dialog: mustId('pcvSyncDialog'),
      compare: mustId('pcvSyncComparison'),
      getScreen: () => selectors.workspace,
      beforeCheck: panel.close,
      restore: restoreProgress,
      describeConflict: (local, cloud) =>
        t('sync.compareTasks', {
          local: local.completedItemIds.length,
          localAttempts: local.attempts,
          cloud: cloud.completedItemIds.length,
          cloudAttempts: cloud.attempts,
        }),
    });
  } catch (err) {
    const safeError = err instanceof Error ? err : new Error(t('common.loadError'));
    console.error(safeError);
    showFatalError(safeError);
  } finally {
    hideLoading();
  }
}

await loadLanguage();
bootstrap();
