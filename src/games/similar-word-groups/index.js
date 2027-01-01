import { mustId } from '../../lib/dom.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { shuffle } from '../../lib/utils.js';
import { similarWordGroupsProgress } from '../../lib/progress/similar-word-groups.js';
import { fillBlank, isCorrectChoice, loadSimilarWordGroups, orderTasks } from './logic.js';
import { getLanguage, getTranslationLanguage, loadLanguage, t } from '../../lib/i18n.js';

const GAME_ID = 'similar-word-groups';
let saveProgress;

const selectors = {
  workspace: mustId('swgWorkspace'),
  title: mustId('swgTitle'),
  level: mustId('swgLevel'),
  reference: mustId('swgReference'),
  progress: mustId('swgProgress'),
  roundProgress: mustId('swgRoundProgress'),
  score: mustId('swgScore'),
  prompt: mustId('swgPrompt'),
  sentence: mustId('swgSentence'),
  choiceArea: mustId('swgChoiceArea'),
  next: mustId('swgNext'),
  restart: mustId('swgRestart'),
  feedbackPanel: mustId('swgFeedbackPanel'),
  feedback: mustId('swgFeedback'),
  explanation: mustId('swgExplanation'),
  tags: mustId('swgTags'),
  groupList: mustId('swgGroupList'),
};

const panel = createExercisePanel('swgPanel');

const state = {
  groups: [],
  /** Questions in the order of the data, and mixed for the current round. */
  allTasks: [],
  tasks: [],
  seed: newSeed(),
  index: 0,
  score: 0,
  progress: similarWordGroupsProgress.createDefault(),
  choices: [],
  wrongChoices: [],
  outcome: null,
  answered: false,
  completedIds: new Set(),
};

function newSeed() {
  return Math.floor(Math.random() * 2 ** 32);
}

function startRound(seed) {
  state.seed = seed;
  state.tasks = orderTasks(state.allTasks, seed);
}

function currentTask() {
  return state.tasks[state.index] ?? null;
}

function setText(element, value = '') {
  element.textContent = value;
}

function clearElement(element) {
  element.replaceChildren();
}

function createButton(label, className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  return button;
}

function renderTags(task) {
  clearElement(selectors.tags);
  task.tags.forEach((tag) => {
    const pill = document.createElement('span');
    pill.className = 'ex-tag swg-tag';
    pill.textContent = tag;
    selectors.tags.appendChild(pill);
  });
}

function clearFeedback() {
  selectors.feedbackPanel.dataset.tone = '';
  setText(selectors.feedback);
  setText(selectors.explanation);
  clearElement(selectors.tags);
}

function updateScore() {
  setText(selectors.score, t('common.correctCount', { count: state.score }));
}

function updateProgress() {
  setText(
    selectors.progress,
    t('common.taskOf', { current: state.index + 1, total: state.tasks.length }),
  );
}

function updateGroupList() {
  const doneByGroup = new Map();
  state.tasks.forEach((task) => {
    if (state.completedIds.has(task.id)) {
      doneByGroup.set(task.groupId, (doneByGroup.get(task.groupId) ?? 0) + 1);
    }
  });

  Array.from(selectors.groupList.children).forEach((row) => {
    const groupId = row.dataset.groupId;
    const group = state.groups.find((item) => item.id === groupId);
    const done = doneByGroup.get(groupId) ?? 0;
    const isCurrent = currentTask()?.groupId === groupId;
    row.classList.toggle('is-current', isCurrent);
    row.classList.toggle('is-done', Boolean(group && done >= group.entries.length));
    const count = row.querySelector('.swg-group-count');
    if (count && group) {
      count.textContent = `${done}/${group.entries.length}`;
    }
  });
}

function setAnswered(answered) {
  state.answered = answered;
  selectors.next.disabled = !answered;
  selectors.next.textContent = t(isLastTask() ? 'common.startOver' : 'wordTasks.next');
  selectors.roundProgress.max = state.tasks.length;
  selectors.roundProgress.value = state.index + Number(answered);
}

function isLastTask() {
  return state.index >= state.tasks.length - 1;
}

function disableChoices() {
  selectors.choiceArea.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
  });
}

function persist() {
  state.progress = {
    ...state.progress,
    completedItemIds: [...state.completedIds],
    roundScore: state.score,
    checkpoint: {
      taskId: currentTask().id,
      wrongChoices: state.wrongChoices,
      outcome: state.outcome,
      ...(state.seed === undefined ? {} : { seed: state.seed }),
    },
  };
  saveProgress(state.progress);
}

function completeTask(task, outcome) {
  state.outcome = outcome;
  if (outcome === 'correct') {
    state.score += 1;
    updateScore();
  }
  state.completedIds.add(task.id);
  setAnswered(true);
  updateGroupList();
}

const explain = ({ explanation }) => explanation[getLanguage()];

const translate = ({ meaning }) => meaning[getTranslationLanguage()];

/** What the last wrong word means, so the learner sees why it does not fit. */
function explainMistake() {
  const choice = state.wrongChoices.at(-1);
  const { groupId } = currentTask();
  return explain(
    state.tasks.find((task) => task.groupId === groupId && isCorrectChoice(choice, task)),
  );
}

function showCorrect(task) {
  selectors.feedbackPanel.dataset.tone = 'right';
  setText(selectors.feedback, t('common.correct'));
  setText(selectors.explanation, `${fillBlank(task.sentenceLv, task.answer)} ${explain(task)}`);
  renderTags(task);
}

function showWrong(task) {
  selectors.feedbackPanel.dataset.tone = 'wrong';
  setText(selectors.feedback, t('common.tryAgain'));
  setText(selectors.explanation, explainMistake());
  renderTags(task);
}

function revealAnswer(task) {
  selectors.feedbackPanel.dataset.tone = 'wrong';
  setText(selectors.feedback, t('wordTasks.revealed'));
  setText(selectors.explanation, `${explainMistake()} ${explain(task)}`);
  renderTags(task);
}

function revealCorrectChoice(task) {
  selectors.choiceArea.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('is-correct', button.dataset.answer === task.answer);
  });
}

function handleChoice(button, task) {
  if (
    selectors.workspace.hidden ||
    selectors.workspace.inert ||
    state.answered ||
    button.disabled ||
    currentTask() !== task
  )
    return;
  const choice = button.dataset.answer;
  const correct = isCorrectChoice(choice, task);
  state.progress.attempts += 1;
  if (correct) state.progress.correct += 1;
  state.progress.lastPlayedAt = new Date().toISOString();

  selectors.choiceArea.querySelectorAll('button').forEach((choiceButton) => {
    choiceButton.classList.remove('is-selected');
  });
  button.classList.add('is-selected');

  if (correct) {
    showCorrect(task);
    completeTask(task, 'correct');
    revealCorrectChoice(task);
    disableChoices();
    persist();
    showNext();
    return;
  }

  state.wrongChoices.push(choice);
  button.classList.add('is-wrong');
  button.disabled = true;

  if (state.wrongChoices.length >= 2) {
    revealAnswer(task);
    completeTask(task, 'revealed');
    revealCorrectChoice(task);
    disableChoices();
    persist();
    showNext();
    return;
  }

  showWrong(task);
  persist();
  selectors.choiceArea.querySelector('button:enabled')?.focus({ preventScroll: true });
  revealInCard(selectors.feedbackPanel);
}

/** The answer button that had focus is disabled now, so focus moves on to Next. */
function showNext() {
  selectors.next.focus({ preventScroll: true });
  revealInCard(selectors.feedbackPanel);
}

function renderChoices(task) {
  clearElement(selectors.choiceArea);
  // The data lists a group's words in question order, which would give the answers away.
  state.choices = shuffle(task.choices);
  state.choices.forEach((choice) => {
    const button = createButton(choice, 'ex-choice swg-choice');
    button.dataset.answer = choice;
    button.addEventListener('click', () => handleChoice(button, task));
    selectors.choiceArea.appendChild(button);
  });
}

function renderCurrentTask() {
  const task = currentTask();
  if (!task) return;

  state.wrongChoices = [];
  state.outcome = null;
  clearFeedback();
  setAnswered(false);
  updateProgress();
  updateGroupList();
  setText(selectors.prompt, translate(task));
  setText(selectors.sentence, task.sentenceLv);
  renderChoices(task);
}

function renderReference() {
  clearElement(selectors.reference);
  state.groups.forEach((group) => {
    const card = document.createElement('article');
    card.className = 'swg-reference-card';

    const title = document.createElement('h3');
    title.textContent = group.title;

    const list = document.createElement('dl');
    group.entries.forEach((entry) => {
      const term = document.createElement('dt');
      term.textContent = entry.word;
      term.lang = 'lv';
      const description = document.createElement('dd');
      description.textContent = translate(entry);
      list.append(term, description);
    });

    card.append(title, list);
    selectors.reference.appendChild(card);
  });
}

function renderGroupList() {
  clearElement(selectors.groupList);
  state.groups.forEach((group) => {
    const row = document.createElement('li');
    row.dataset.groupId = group.id;

    const title = document.createElement('span');
    title.className = 'swg-group-title';
    title.textContent = group.title;

    const count = document.createElement('span');
    count.className = 'swg-group-count';
    count.textContent = `0/${group.entries.length}`;

    row.append(title, count);
    selectors.groupList.appendChild(row);
  });
}

function restoreProgress(snapshot) {
  state.progress = snapshot ?? similarWordGroupsProgress.createDefault();
  state.completedIds = new Set(state.progress.completedItemIds);
  state.score = state.progress.roundScore;
  const checkpoint = state.progress.checkpoint;
  startRound(checkpoint ? checkpoint.seed : (state.seed ?? newSeed()));
  const savedIndex = state.tasks.findIndex(({ id }) => id === checkpoint?.taskId);
  const unfinishedIndex = state.tasks.findIndex(({ id }) => !state.completedIds.has(id));
  state.index = savedIndex >= 0 ? savedIndex : Math.max(0, unfinishedIndex);
  updateScore();
  renderCurrentTask();
  if (savedIndex < 0) return;

  const task = currentTask();
  state.wrongChoices = checkpoint.wrongChoices.filter(
    (choice) => task.choices.includes(choice) && choice !== task.answer,
  );
  for (const button of selectors.choiceArea.querySelectorAll('button')) {
    if (state.wrongChoices.includes(button.dataset.answer)) {
      button.classList.add('is-wrong');
      button.disabled = true;
    }
  }
  // An edited dataset can invalidate a revealed result's two recorded choices.
  state.outcome =
    checkpoint.outcome === 'revealed' && state.wrongChoices.length !== 2
      ? null
      : checkpoint.outcome;
  if (state.outcome === 'correct') showCorrect(task);
  else if (state.outcome === 'revealed') revealAnswer(task);
  else if (state.wrongChoices.length) showWrong(task);
  if (state.outcome) {
    setAnswered(true);
    revealCorrectChoice(task);
    disableChoices();
  }
}

function restart() {
  startRound(newSeed());
  state.index = 0;
  state.score = 0;
  updateScore();
  renderCurrentTask();
  persist();
}

function nextTask() {
  if (!state.answered || selectors.workspace.hidden || selectors.workspace.inert) return;
  if (isLastTask()) {
    restart();
  } else {
    state.index += 1;
    renderCurrentTask();
    persist();
  }
  selectors.sentence.focus({ preventScroll: true });
  revealInCard(selectors.sentence.parentElement);
}

function renderGameToText() {
  if (selectors.workspace.hidden) return JSON.stringify({ task: null });
  const task = currentTask();
  return JSON.stringify({
    index: state.index,
    score: state.score,
    total: state.tasks.length,
    completed: state.tasks.filter(({ id }) => state.completedIds.has(id)).length,
    attempts: state.progress.attempts,
    correct: state.progress.correct,
    outcome: state.outcome,
    task: task
      ? {
          id: task.id,
          groupId: task.groupId,
          sentence: task.sentenceLv,
          answer: task.answer,
          choices: state.choices,
          meaning: translate(task),
        }
      : null,
  });
}

window.render_similar_word_groups_to_text = renderGameToText;
window.render_game_to_text = renderGameToText;
window.advanceTime = renderGameToText;

async function bootstrap() {
  showLoading(t('common.loadingExercise'));
  try {
    selectors.next.addEventListener('click', nextTask);
    selectors.restart.addEventListener('click', restart);

    const { payload, groups, tasks } = await loadSimilarWordGroups();
    state.groups = groups;
    state.allTasks = tasks;
    startRound(state.seed);

    setText(selectors.title, payload.title);
    setText(selectors.level, payload.level);
    renderReference();
    renderGroupList();
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('swgSyncStatus'),
      dialog: mustId('swgSyncDialog'),
      compare: mustId('swgSyncComparison'),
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
