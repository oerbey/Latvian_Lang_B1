/**
 * passive-lab/index.js — Passive Voice Builder ("Ciešamās Kārtas Laboratorija").
 * ================================================================================
 * Players construct Latvian passive voice forms using the pattern:
 *   tiek/tika/tiks + past participle (with gender/number agreement).
 *
 * Two sub-modes:
 *   BUILDER — Click to select the correct patient (participle form) from a bank.
 *   TYPEIN  — Type the full passive phrase manually.
 *
 * Tense selection: present (tiek), past (tika), future (tiks).
 * Supports i18n via passive-lab/i18n.js. XP, streak, mode and the current prompt
 * follow the account.
 */
import { mustId } from '../../lib/dom.js';
import { pickRandom, shuffle } from '../../lib/utils.js';
import { createGameBase } from '../../lib/game-base.js';
import { showFatalError } from '../../lib/errors.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { showReward } from '../../lib/reward.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { passiveLabProgress } from '../../lib/progress/passive-lab.js';
import {
  applyTranslations,
  formatString,
  getTranslation,
  loadTranslations,
  populateTenseOptions,
} from './i18n.js';
import { buildPatientBank, classifyAlternates, loadItems, patientKey } from './data.js';
import { readLegacyPassiveLab } from './legacy-progress.js';
import {
  hideResult,
  renderPatientChoices,
  setStatus,
  showResult,
  updatePatientSelection,
  updateScoreboard,
  updateTargetLabel,
} from './ui.js';

(() => {
  const TENSES = ['present', 'past', 'future'];
  const TENSE_PREFIX = { present: 'tiek', past: 'tika', future: 'tiks' };
  const BASE_POINTS = { builder: 4, typein: 5 };
  const STREAK_INTERVAL = 5;
  const STREAK_BONUS = 10;
  const ENDING_MAP = {
    'm.sg': '-ts',
    'f.sg': '-ta',
    'm.pl': '-ti',
    'f.pl': '-tas',
  };

  const mustSelect = (selector) => {
    const el = document.querySelector(selector);
    if (!el) throw new Error(`Missing required element: ${selector}`);
    return el;
  };

  const nodes = {
    statusText: mustId('pl-status-text'),
    feedback: mustSelect('.ex-feedback'),
    activeSentence: mustId('pl-active-sentence'),
    targetLabel: mustId('pl-tense-target-label'),
    patientContainer: mustId('pl-builder-patients'),
    tenseSelect: mustId('pl-tense-select'),
    endingSelect: mustId('pl-ending-select'),
    builderCheck: mustId('pl-builder-check'),
    typeCheck: mustId('pl-type-check'),
    typeInput: mustId('pl-type-input'),
    nextButton: mustId('pl-next'),
    resultSentence: mustId('pl-result-sentence'),
    itemHint: mustId('pl-item-hint'),
    itemHintRow: mustId('pl-item-hint-row'),
    endingHint: mustId('pl-ending-hint'),
    scoreValue: mustId('pl-score-value'),
    streakValue: mustId('pl-streak-value'),
    lastPlayedValue: mustId('pl-last-played-value'),
    modeButtons: Array.from(document.querySelectorAll('#pl-panel [data-mode]')),
    modePanels: Array.from(document.querySelectorAll('[data-mode-panel]')),
  };

  const panel = createExercisePanel('pl-panel');

  let i18n = {};
  let currentLang = 'lv';
  let items = [];
  let patientBank = [];
  let builderChoices = [];
  let currentItem = null;
  let currentTense = TENSES[0];
  let builderAttempts = 0;
  let typeAttempts = 0;
  let solved = false;
  let progress = passiveLabProgress.createDefault();
  let saveSnapshot = null;
  let builderSelectedKey = '';

  const t = (key, fallback = '') => getTranslation(i18n, key, fallback);
  const fmt = (template, replacements = {}) => formatString(template, replacements);

  function setI18nLoading(isLoading) {
    if (!document?.body) return;
    document.body.classList.toggle('i18n-loading', isLoading);
  }

  function updateStatus(message, tone) {
    setStatus(nodes, message, tone);
    if (tone) revealInCard(nodes.feedback);
  }

  function renderResult() {
    const value = currentItem?.expected?.[currentTense] ?? '';
    showResult(nodes, value);
  }

  function getEndingForPatient(patient) {
    const mapKey = `${patient.gender}.${patient.number}`;
    return ENDING_MAP[mapKey] || '-ts';
  }

  function createPatientChoices() {
    const targetKey = patientKey(currentItem.patient);
    const targetRecord = patientBank.find((entry) => entry.key === targetKey);
    const others = patientBank.filter((entry) => entry.key !== targetKey);
    const candidates = [targetRecord, ...shuffle(others).slice(0, 3)].filter(Boolean);
    const normalized = shuffle(candidates);
    return normalized.map((entry) => ({
      key: entry.key,
      form: entry.form,
      gender: entry.gender,
      number: entry.number,
      label: `${entry.form} (${t(`genderLabels.${entry.gender}.${entry.number}`) || `${entry.gender}.${entry.number}`})`,
    }));
  }

  function selectPatient(key) {
    builderSelectedKey = key;
    updatePatientSelection(nodes, key);
  }

  function renderPatientChoicesUi() {
    renderPatientChoices(nodes, builderChoices, selectPatient);
    selectPatient('');
  }

  // The hint often spells out the ending, so it waits for a first miss on the prompt.
  function syncHint() {
    nodes.itemHintRow.hidden = builderAttempts + typeAttempts === 0;
  }

  function updateTargetLabelUi() {
    updateTargetLabel(nodes, currentTense, TENSE_PREFIX, t);
  }

  function handleSuccess(mode) {
    solved = true;
    const attempts = mode === 'typein' ? typeAttempts : builderAttempts;
    const base = BASE_POINTS[mode] ?? BASE_POINTS.typein;
    const points = Math.max(1, base - (attempts - 1));
    progress.xp += points;
    progress.streak += 1;
    const { streak } = progress;
    const streakBonusTriggered = streak % STREAK_INTERVAL === 0;
    if (streakBonusTriggered) {
      progress.xp += STREAK_BONUS;
      showReward({
        title: `Streak ${streak}`,
        detail: `Bonus unlocked`,
        points: STREAK_BONUS,
        pointsLabel: 'xp',
        tone: 'success',
      });
    }
    recordAnswer(true);
    renderResult();
    nodes.nextButton.disabled = false;
    nodes.builderCheck.disabled = true;
    nodes.typeCheck.disabled = true;
    if (nodes.typeInput) {
      nodes.typeInput.disabled = true;
    }
    let message = t('correct') || 'Correct!';
    message += ` +${points} xp`;
    if (streakBonusTriggered) {
      message += ` ${fmt(t('status.streakBonus') || '', { count: streak })}`;
    }
    nodes.nextButton.focus({ preventScroll: true });
    updateStatus(message, 'right');
  }

  function handleFailure(detail = {}) {
    progress.streak = 0;
    recordAnswer(false);
    syncHint();
    if (detail.reason === 'ending' && nodes.endingHint) {
      const ending = getEndingForPatient(currentItem.patient);
      const genderLabel =
        t(`genderLabels.${currentItem.patient.gender}.${currentItem.patient.number}`) ||
        `${currentItem.patient.gender}.${currentItem.patient.number}`;
      nodes.endingHint.textContent = fmt(
        t('status.builderEndingHint') || 'Correct ending: {ending} ({gender}).',
        { ending, gender: genderLabel },
      );
    } else if (nodes.endingHint) {
      nodes.endingHint.textContent = '';
    }
    nodes.nextButton.disabled = true;
    updateStatus(t('wrong') || 'Try again!', 'wrong');
  }

  function normalizeSentence(value) {
    const trimmed = value.trim().replace(/[.!?]+$/, '');
    return trimmed.replace(/\s+/g, ' ').toLowerCase();
  }

  function isTypeMatch(answer) {
    const normalized = normalizeSentence(answer);
    const expected = normalizeSentence(currentItem.expected[currentTense] || '');
    if (expected && normalized === expected) {
      return true;
    }
    const alternates = currentItem.alsoAcceptByTense?.[currentTense] || [];
    return alternates.some((text) => normalizeSentence(text) === normalized);
  }

  function startRound() {
    showPrompt(pickRandom(items), pickRandom(TENSES));
  }

  function showPrompt(item, tense) {
    currentItem = item;
    currentTense = tense;
    builderAttempts = 0;
    typeAttempts = 0;
    solved = false;
    builderChoices = createPatientChoices();
    renderPatientChoicesUi();
    if (nodes.tenseSelect) {
      nodes.tenseSelect.value = '';
    }
    if (nodes.typeInput) {
      nodes.typeInput.value = '';
      nodes.typeInput.disabled = false;
    }
    if (nodes.endingSelect) {
      nodes.endingSelect.value = '';
    }
    if (nodes.builderCheck) {
      nodes.builderCheck.disabled = false;
    }
    if (nodes.typeCheck) {
      nodes.typeCheck.disabled = false;
    }
    nodes.nextButton.disabled = true;
    if (nodes.activeSentence) {
      nodes.activeSentence.textContent = currentItem.active;
    }
    if (nodes.itemHint) {
      nodes.itemHint.textContent = currentItem.hint || '';
    }
    if (nodes.endingHint) {
      nodes.endingHint.textContent = '';
    }
    hideResult(nodes);
    syncHint();
    updateTargetLabelUi();
    updateStatus('');
  }

  function save() {
    progress.checkpoint = {
      itemId: solved ? null : currentItem.id,
      tense: currentTense,
      builderAttempts,
      typeAttempts,
    };
    saveSnapshot(progress);
  }

  function recordAnswer(correct) {
    progress.attempts = (progress.attempts ?? 0) + 1;
    progress.correct = (progress.correct ?? 0) + Number(correct);
    progress.lastPlayedAt = new Date().toISOString();
    updateScoreboard(nodes, progress);
    save();
  }

  function restore(saved) {
    progress = saved;
    const checkpoint = progress.checkpoint;
    const item = items.find(({ id }) => id === checkpoint?.itemId);
    if (item) {
      showPrompt(item, checkpoint.tense);
      // Earlier tries on this prompt still reduce its points.
      builderAttempts = checkpoint.builderAttempts;
      typeAttempts = checkpoint.typeAttempts;
      syncHint();
    } else startRound();
    toggleMode(progress.mode);
    updateScoreboard(nodes, progress);
  }

  function toggleMode(target) {
    for (const modePanel of nodes.modePanels) {
      modePanel.hidden = modePanel.dataset.modePanel !== target;
    }
    nodes.modeButtons.forEach((button) => {
      const isActive = button.dataset.mode === target;
      button.setAttribute('aria-pressed', String(Boolean(isActive)));
    });
  }

  function handleBuilderSubmit() {
    if (solved || !currentItem) return;
    const selectedTense = nodes.tenseSelect?.value;
    const selectedPatient = builderChoices.find((choice) => choice.key === builderSelectedKey);
    const selectedEnding = nodes.endingSelect?.value;
    // An incomplete answer is not an attempt.
    if (!selectedTense || !selectedPatient || !selectedEnding) {
      updateStatus(t('status.chooseAll') || 'Choose a tense, patient and ending first.', 'wrong');
      return;
    }
    builderAttempts += 1;
    const endsCorrect = selectedEnding === getEndingForPatient(currentItem.patient);
    const tenseCorrect = selectedTense === currentTense;
    const patientCorrect = selectedPatient?.key === patientKey(currentItem.patient);
    if (patientCorrect && tenseCorrect && endsCorrect) {
      handleSuccess('builder');
      return;
    }
    const reason = !endsCorrect
      ? 'ending'
      : !patientCorrect
        ? 'patient'
        : !tenseCorrect
          ? 'tense'
          : undefined;
    handleFailure({ reason });
  }

  function handleTypeSubmit() {
    if (solved || !currentItem || !nodes.typeInput) return;
    const value = nodes.typeInput.value.trim();
    if (!value) {
      updateStatus(t('wrong') || 'Try again!', 'wrong');
      return;
    }
    typeAttempts += 1;
    if (isTypeMatch(value)) {
      handleSuccess('typein');
      return;
    }
    handleFailure({ reason: 'typein' });
  }

  async function loadData() {
    try {
      const payload = await loadItems('data/passive-lab/items.json');
      items = Array.isArray(payload) ? payload : [];
      items.forEach(classifyAlternates);
      patientBank = buildPatientBank(items);
    } catch (err) {
      console.error(err);
      updateStatus(t('status.loadError') || 'Failed to load items', 'wrong');
    }
  }

  function setupListeners() {
    nodes.modeButtons.forEach((button) => {
      button.addEventListener('click', () => {
        toggleMode(button.dataset.mode);
        progress.mode = button.dataset.mode;
        save();
      });
    });
    if (nodes.builderCheck) {
      nodes.builderCheck.addEventListener('click', handleBuilderSubmit);
    }
    if (nodes.typeCheck) {
      nodes.typeCheck.addEventListener('click', handleTypeSubmit);
    }
    if (nodes.typeInput) {
      nodes.typeInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          handleTypeSubmit();
        }
      });
    }
    if (nodes.nextButton) {
      nodes.nextButton.addEventListener('click', () => {
        startRound();
        save();
        nodes.activeSentence.focus({ preventScroll: true });
        revealInCard(nodes.activeSentence.parentElement);
      });
    }
  }

  async function initUI({ strings }) {
    if (strings) {
      i18n = strings;
      applyTranslations(i18n, currentLang);
      populateTenseOptions(nodes, i18n, TENSES);
      setI18nLoading(false);
    }
    const screen = mustSelect('.passive-lab-app');
    const status = mustId('pl-sync-status');
    if (!items.length) {
      status.hidden = true;
      screen.hidden = false;
      updateStatus(t('status.loadError') || 'Failed to load items', 'wrong');
      return;
    }
    setupListeners();
    saveSnapshot = connectExerciseProgress('passive-lab', {
      status,
      dialog: mustId('pl-sync-dialog'),
      compare: mustId('pl-sync-compare'),
      getScreen: () => screen,
      beforeCheck: panel.close,
      restore,
      readLegacy: readLegacyPassiveLab,
      describeConflict: (local, cloud) => `Šajā pārlūkā ${local.xp} XP · Mākonī ${cloud.xp} XP`,
    });
  }

  async function loadStrings() {
    setI18nLoading(true);
    const translations = await loadTranslations(navigator.language || 'lv');
    i18n = translations.strings;
    currentLang = translations.lang;
    return i18n;
  }

  if (typeof document !== 'undefined') {
    const game = createGameBase({
      loadStrings,
      loadData,
      initUI,
      onError: (err) => {
        console.error('Failed to initialize Passive Lab', err);
        document.getElementById('pl-sync-status').hidden = true;
        document.querySelector('.passive-lab-app').hidden = false;
        const safeError = err instanceof Error ? err : new Error('Failed to load Passive Lab.');
        showFatalError(safeError);
        setI18nLoading(false);
      },
    });
    showLoading('Loading game data...');
    game.init().finally(() => {
      hideLoading();
    });
  }
})();
