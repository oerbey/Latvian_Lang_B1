/**
 * Word Quest — RPG-style Latvian Language Learning Adventure
 *
 * Architecture:
 *   Title Screen → World Map → World Nodes → Battle → Result
 *
 * Data sources (all from the existing project):
 *   - data/words.json          → Verb conjugation challenges
 *   - data/lv-en/forge.json    → Prefix challenges
 *   - data/latvian_prefixed_verb_exercise.spec.json → Prefixed nākt meaning matches
 *   - data/maini-vai-mainies/items.json → Reflexive verb challenges
 *   - data/personality/words.json       → Personality trait matching
 *   - data/passive-lab/items.json       → Passive voice challenges
 *
 * State is persisted to localStorage via the project's storage module.
 */

import { getCurrentUser, onAuthChange } from '../../lib/email-auth.js';
import { createRecoveryControls } from '../../lib/progress-recovery.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { createProgressSync } from '../../lib/progress-sync.js';
import { guardUnsaved } from '../../lib/unsaved-guard.js';
import { wordQuestProgress } from '../../lib/progress/word-quest.js';
import { WORD_QUEST_NODE_COUNTS } from '../../lib/progress/word-quest-worlds.js';
import { readLegacyWordQuestProgress } from './legacy-progress.js';
import { getTranslationLanguage, loadLanguage, protectRound, t } from '../../lib/i18n.js';
import { explainPassive, explainReflexive } from '../../lib/why.js';

const XP_PER_LEVEL = 120;
const BASE_XP = 10;
const MAX_LIVES = 3;
const CHALLENGES_PER_NODE = 3;

let state = wordQuestProgress.createDefault();
let gameplayGeneration = 0;
let authGeneration = 0;
let authStatus = 'checking';
let authUnverified = false;
let recovery = null;
let lastView;
let savingLocally = false;
/** @type {ReturnType<typeof createExercisePanel>} */
let panel;

const sync = createProgressSync('word-quest', {
  readLegacy: readLegacyWordQuestProgress,
  onChange: renderProgress,
});

function saveState() {
  savingLocally = true;
  try {
    sync.saveLocal(state);
  } finally {
    savingLocally = false;
  }
}

function setGameReady(ready) {
  $id('wq-btn-play').disabled = !ready;
}

function describeProgress(value) {
  const completed = Object.values(value.worlds || {}).reduce(
    (total, world) => total + (Array.isArray(world?.completed) ? world.completed.length : 0),
    0,
  );
  return t('wordQuest.describe', { level: value.level, xp: value.xp, completed });
}

function resetGameplay() {
  gameplayGeneration++;
  currentWorld = null;
  battleState = null;
  showScreen('wq-title-screen');
}

/** What the title screen says about saving; most texts are the ones every exercise uses. */
function describeSync({ userId }, status, previousStatus) {
  if (status === 'local' && userId === null && authUnverified)
    return t(authStatus === 'reauth' ? 'sync.guestReauth' : 'sync.guestFallback');
  if (status === 'local' && authStatus === 'unavailable') return t('wordQuest.signInUnavailable');
  if (status === 'reauth' || (status === 'local' && authStatus === 'reauth'))
    return t('wordQuest.signInAgain');
  if (status === 'local') return t('wordQuest.signInHint');
  if (status === 'ready') return t('wordQuest.newAccount');
  if (status === 'saved') {
    if (previousStatus === 'conflict') return t('wordQuest.restored');
    return t(
      ['syncing', 'pending'].includes(previousStatus)
        ? 'wordQuest.savedCloud'
        : 'wordQuest.syncReady',
    );
  }
  return t(`sync.${status}`);
}

/** The status line is on the title screen only, but a failed save matters most during a battle. */
function renderSaveAlert(view) {
  const failed = view.data !== null && ['unsaved', 'local-conflict'].includes(view.status);
  if (failed) {
    $id('wq-save-alert-text').textContent = t(`sync.${view.status}`);
    $id('wq-save-retry').textContent = t(
      view.status === 'unsaved' ? 'sync.recoveryRetry' : 'common.reload',
    );
  }
  $id('wq-save-alert').hidden = !failed;
  guardUnsaved(view.atRisk);
}

function renderProgress(view) {
  const previous = lastView;
  lastView = view;
  const changedOwner = previous?.userId !== view.userId;
  const changedData = view.data && JSON.stringify(view.data) !== JSON.stringify(previous?.data);
  if (changedOwner || (changedData && !savingLocally)) {
    state = view.data ? structuredClone(view.data) : wordQuestProgress.createDefault();
    resetGameplay();
  }
  renderTitleScreen();

  const modal = $id('wq-sync-modal');
  const hasConflict = Boolean(view.conflict);
  for (const choice of ['local', 'cloud']) {
    $id(`wq-sync-use-${choice}`).disabled = view.status !== 'conflict';
  }
  if (hasConflict) {
    const fromTab = view.conflict.source === 'tab';
    $id('wq-sync-differs').textContent = t(fromTab ? 'sync.tabsDiffer' : 'wordQuest.differs');
    $id('wq-sync-local-label').textContent = t(fromTab ? 'sync.keepTab' : 'wordQuest.useLocal');
    $id('wq-sync-cloud-label').textContent = t(
      fromTab ? 'sync.keepOtherTab' : 'wordQuest.useCloud',
    );
    $id('wq-sync-local-summary').textContent = describeProgress(view.data);
    $id('wq-sync-cloud-summary').textContent = describeProgress(view.conflict.data);
    // An open panel would cover the choice and keep the focus.
    panel.close();
    show(modal);
  } else hide(modal);

  const status =
    view.status === 'offline' && ['reauth', 'unavailable'].includes(authStatus)
      ? authStatus
      : view.status;
  $id('wq-sync-status').textContent = describeSync(view, status, previous?.status);
  $id('wq-auth-label').textContent = t(
    view.userId ? 'wordQuest.signedIn' : 'wordQuest.playingLocally',
  );
  renderSaveAlert(view);
  recovery ??= createRecoveryControls($id('wq-sync-status'), {
    retry: () => void sync.retry(),
    startOver: () => void sync.startOver(),
  });
  const unreadable = view.data === null && view.status === 'storage-error';
  if (unreadable) recovery.show();
  else recovery.hide();
  setGameReady(status !== 'checking' && !hasConflict && !unreadable);
  if (status === 'reauth' && previous?.status !== 'reauth') {
    window.dispatchEvent(new Event('llb1:auth-required'));
  }
}

async function initializeCloudSync() {
  const epoch = ++authGeneration;
  void sync.setOnline(false);
  setGameReady(false);
  recovery?.hide();
  $id('wq-sync-status').textContent = t('sync.authChecking');
  const auth = await getCurrentUser();
  if (epoch !== authGeneration) return;
  authStatus = auth.status;
  authUnverified = Boolean(auth.unverified);
  await sync.setSession(auth.user?.userId ?? null, {
    online: auth.status === 'authenticated' && navigator.onLine,
  });
}

function addXP(amount) {
  state.xp += amount;
  while (state.xp >= state.level * XP_PER_LEVEL) {
    state.xp -= state.level * XP_PER_LEVEL;
    state.level++;
  }
  saveState();
}

function xpProgress() {
  return (state.xp / (state.level * XP_PER_LEVEL)) * 100;
}

// ═══════════════════════════════════════════
//  DATA LOADING
// ═══════════════════════════════════════════
const dataCache = {};

async function loadJSON(path) {
  if (dataCache[path]) return dataCache[path];
  const resp = await fetch(path);
  if (!resp.ok) throw new Error(`Failed to load ${path}`);
  const data = await resp.json();
  dataCache[path] = data;
  return data;
}

// ═══════════════════════════════════════════
//  WORLD DEFINITIONS
// ═══════════════════════════════════════════
/** Verbs and prefixes have translations in both languages; the other worlds only in English. */
const wordLanguage = getTranslationLanguage();

/** `text` starts the translation keys of the name, description and tags. */
const WORLDS = [
  {
    id: 'verbs',
    text: 'verbs',
    emoji: '⚔️',
    accent: '#5eead4',
    glow: 'rgba(94, 234, 212, 0.3)',
    dataPath: 'data/words.json',
    nodeCount: WORD_QUEST_NODE_COUNTS.verbs,
    buildChallenges: buildVerbChallenges,
  },
  {
    id: 'prefixes',
    text: 'prefix',
    emoji: '🔮',
    accent: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.3)',
    dataPath: `data/lv-${wordLanguage}/forge.json`,
    nodeCount: WORD_QUEST_NODE_COUNTS.prefixes,
    buildChallenges: buildPrefixChallenges,
  },
  {
    id: 'prefixed-coming',
    text: 'coming',
    emoji: '🧭',
    accent: '#7dcbb5',
    glow: 'rgba(125, 203, 181, 0.3)',
    dataPath: 'data/latvian_prefixed_verb_exercise.spec.json',
    nodeCount: WORD_QUEST_NODE_COUNTS['prefixed-coming'],
    buildChallenges: buildPrefixedComingChallenges,
  },
  {
    id: 'reflexive',
    text: 'mirror',
    emoji: '🪞',
    accent: '#f472b6',
    glow: 'rgba(244, 114, 182, 0.3)',
    dataPath: 'data/maini-vai-mainies/items.json',
    nodeCount: WORD_QUEST_NODE_COUNTS.reflexive,
    buildChallenges: buildReflexiveChallenges,
  },
  {
    id: 'personality',
    text: 'trait',
    emoji: '🎭',
    accent: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.3)',
    dataPath: 'data/personality/words.json',
    nodeCount: WORD_QUEST_NODE_COUNTS.personality,
    buildChallenges: buildPersonalityChallenges,
  },
  {
    id: 'passive',
    text: 'passive',
    emoji: '🧪',
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.3)',
    dataPath: 'data/passive-lab/items.json',
    nodeCount: WORD_QUEST_NODE_COUNTS.passive,
    buildChallenges: buildPassiveChallenges,
  },
];

// ═══════════════════════════════════════════
//  UTILITY
// ═══════════════════════════════════════════
const worldName = ({ text }) => t(`wordQuest.${text}Name`);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(arr, n) {
  return shuffle(arr).slice(0, n);
}

function $$(sel) {
  return document.querySelectorAll(sel);
}
function $id(id) {
  return document.getElementById(id);
}

function show(el) {
  el.hidden = false;
}
function hide(el) {
  el.hidden = true;
}

function showScreen(screenId) {
  $id('wq-btn-exit-battle').hidden = screenId !== 'wq-battle-screen';
  $$('.wq-screen').forEach((s) => (s.hidden = true));
  const screen = $id(screenId);
  if (screen) {
    screen.hidden = false;
    // re-trigger animation
    screen.style.animation = 'none';
    screen.offsetHeight; // reflow
    screen.style.animation = '';
  }
}

/** After a step the learner took: start the new screen at its top, with the focus on its heading. */
function focusHeading(id) {
  window.scrollTo(0, 0);
  $id(id).focus({ preventScroll: true });
}

// ═══════════════════════════════════════════
//  CHALLENGE BUILDERS
// ═══════════════════════════════════════════

/** Verb challenges: "What does X mean?" with 4 MC options */
function buildVerbChallenges(data, count) {
  const verbs = Array.isArray(data) ? data.filter((w) => w[wordLanguage] && w.lv) : [];
  if (verbs.length < 4) return [];
  const firstMeaning = (verb) => verb[wordLanguage].split(',')[0].trim();
  const selected = pick(verbs, count);
  return selected.map((verb) => {
    const wrongPool = verbs.filter((v) => v.lv !== verb.lv);
    const wrongs = pick(wrongPool, 3).map(firstMeaning);
    const correctAnswer = firstMeaning(verb);
    const options = shuffle([correctAnswer, ...wrongs]);
    return {
      type: 'verb',
      word: verb.lv,
      prompt: t('wordQuest.askMeaning', { word: `<strong lang="lv">${verb.lv}</strong>` }),
      hint: verb.conj ? t('wordQuest.presentHint', { form: verb.conj.present?.['1s'] || '—' }) : '',
      options,
      correct: correctAnswer,
      explain: verb[wordLanguage],
    };
  });
}

/** Prefix challenges: "Choose the prefix for [base] meaning [en]" */
function buildPrefixChallenges(data, count) {
  const entries = data?.entries || [];
  if (entries.length < 4) return [];
  const allPrefixes = [...new Set(entries.map((e) => e.correct))];
  const selected = pick(entries, count);
  return selected.map((entry) => {
    const wrongs = pick(
      allPrefixes.filter((p) => p !== entry.correct),
      3,
    );
    const options = shuffle([entry.correct, ...wrongs]);
    return {
      type: 'prefix',
      word: entry.base,
      prompt: `${t('wordQuest.addPrefix', { word: `<strong lang="lv">${entry.base}</strong>` })}<br/><span
        class="wq-prompt-hint">${entry.translations[wordLanguage]}</span>`,
      hint: `__ + ${entry.base}`,
      options,
      correct: entry.correct,
      explain: `${entry.correct}${entry.base} = ${entry.translations[wordLanguage]}`,
    };
  });
}

/** Prefixed nākt challenges: match each verb to its core meaning and logic. */
function buildPrefixedComingChallenges(data, count) {
  const words = Array.isArray(data?.target_words) ? data.target_words : [];
  const meaningOf = (entry) => entry[`meaning_${wordLanguage}`];
  const usable = words.filter((entry) => entry.lemma && meaningOf(entry));
  if (usable.length < 4) return [];
  const selected = pick(usable, count);
  return selected.map((entry) => {
    const wrongPool = usable.filter((word) => word.lemma !== entry.lemma);
    const wrongs = pick(wrongPool, 3).map(meaningOf);
    const meaning = meaningOf(entry);
    const options = shuffle([meaning, ...wrongs]);
    return {
      type: 'meaning',
      word: entry.lemma,
      prompt: `${t('wordQuest.matchVerb')}<br/><strong lang="lv">${entry.lemma}</strong>`,
      hint: entry.example_lv ? t('wordQuest.example', { example: entry.example_lv }) : '',
      options,
      correct: meaning,
      explain: entry.example_lv
        ? `${entry.lemma} = ${meaning}. ${entry.example_lv}`
        : `${entry.lemma} = ${meaning}`,
    };
  });
}

/** Reflexive challenges: "maina or mainās?" fill-in-the-blank */
function buildReflexiveChallenges(data, count) {
  const items = Array.isArray(data) ? data : [];
  if (items.length < 2) return [];
  const selected = pick(items, count);
  return selected.map((item) => {
    const options = shuffle([...item.choices]);
    return {
      type: 'reflexive',
      word: item.choices.join(' / '),
      prompt: item.sentence.replace('____', '<strong>____</strong>'),
      hint: item.hint || '',
      options,
      correct: item.answer,
      explain: explainReflexive(item),
    };
  });
}

/** Personality challenges: "Optimist or Pessimist?" */
function buildPersonalityChallenges(data, count) {
  const words = Array.isArray(data) ? data.filter((w) => w.group) : [];
  if (words.length < 4) return [];
  const selected = pick(words, count);
  return selected.map((word) => {
    // Build a "match meaning" challenge
    const wrongPool = words.filter((w) => w.id !== word.id);
    const wrongs = pick(wrongPool, 3).map((w) => w.en);
    const options = shuffle([word.en, ...wrongs]);
    const traitEmoji = word.group === 'optimists' ? '😊' : '😔';
    const traitLabel = t(
      word.group === 'optimists' ? 'wordQuest.optimistTrait' : 'wordQuest.pesimistTrait',
    );
    return {
      type: 'personality',
      word: word.lv,
      prompt: `${t('wordQuest.askMeaning', { word: `<strong lang="lv">${word.lv}</strong>` })}<br/><span
        class="wq-prompt-hint">${traitEmoji} ${traitLabel}</span>`,
      hint: word.notes || '',
      options,
      correct: word.en,
      explain: `${word.lv} (${traitLabel}) = ${word.en}`,
    };
  });
}

/** Passive voice challenges: pick correct passive form */
function buildPassiveChallenges(data, count) {
  const items = Array.isArray(data) ? data : [];
  if (items.length < 4) return [];
  const selected = pick(items, count);
  const tenses = ['present', 'past', 'future'];
  return selected.map((item) => {
    const tense = tenses[Math.floor(Math.random() * tenses.length)];
    const correctForm = item.expected[tense];
    // Generate plausible wrong answers by mixing tenses and other items
    const wrongFromOther = pick(
      items.filter((i) => i.id !== item.id),
      2,
    ).map((i) => i.expected[tense]);
    const wrongTense = tenses.find((other) => other !== tense);
    const wrongFromSame = item.expected[wrongTense];
    const wrongs = shuffle([...wrongFromOther, wrongFromSame]).slice(0, 3);
    const options = shuffle([correctForm, ...wrongs]);
    return {
      type: 'passive',
      word: item.verb,
      prompt: `${t('wordQuest.active')} <strong lang="lv">${item.active}</strong><br/><span
        class="wq-prompt-hint">${t('wordQuest.formPassive')} <em>${t(`grammar.${tense}`)}</em></span>`,
      hint: '',
      options,
      correct: correctForm,
      explain: explainPassive(item, tense),
    };
  });
}

// ═══════════════════════════════════════════
//  SCREENS
// ═══════════════════════════════════════════

// ─── Title Screen ───
function renderTitleScreen() {
  const statsEl = $id('wq-title-stats');
  if (state.level > 1 || state.xp > 0 || state.totalCorrect > 0) {
    show(statsEl);
    $id('wq-title-level').textContent = state.level;
    $id('wq-title-xp').textContent = state.xp;
    $id('wq-title-streak').textContent = state.bestStreak;
    // Only the label changes: replacing the button's content during a tap would lose the tap.
    $id('wq-play-label').textContent = t('wordQuest.continueQuest');
  }
}

// ─── World Map ───
function renderWorldMap() {
  showScreen('wq-map-screen');
  updatePlayerBar();

  const grid = $id('wq-map-grid');
  grid.innerHTML = '';

  WORLDS.forEach((world, idx) => {
    const ws = state.worlds[world.id] || { completed: [], current: 0 };
    const completedCount = ws.completed?.length || 0;
    const progress = Math.round((completedCount / world.nodeCount) * 100);

    const card = document.createElement('div');
    card.className = 'wq-world-card';
    card.style.setProperty('--wq-card-accent', world.accent);
    card.style.setProperty('--wq-card-glow', world.glow);
    card.style.animationDelay = `${idx * 80}ms`;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', t('wordQuest.enterWorld', { name: worldName(world) }));

    const completionText =
      completedCount === world.nodeCount
        ? t('wordQuest.completed')
        : completedCount > 0
          ? t('wordQuest.continue')
          : t('wordQuest.enter');

    card.innerHTML = `
      <div class="wq-world-emoji">${world.emoji}</div>
      <h2 class="wq-world-name">${worldName(world)}</h2>
      <p class="wq-world-desc">${t(`wordQuest.${world.text}Desc`)}</p>
      <div class="wq-world-meta">
        ${['Tag1', 'Tag2']
          .map((tag) => `<span class="wq-world-tag">${t(`wordQuest.${world.text}${tag}`)}</span>`)
          .join('')}
      </div>
      <div class="wq-world-card-bar-wrap">
        <div class="wq-world-card-bar" style="width:${progress}%"></div>
      </div>
      <span class="wq-btn wq-btn--primary wq-btn--sm
        wq-world-card-play">
        ${completionText}
      </span>
    `;

    const handler = () => renderWorldNodes(world);
    card.addEventListener('click', handler);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler();
      }
    });
    grid.appendChild(card);
  });
}

// ─── World Nodes ───
let currentWorld = null;

function renderWorldNodes(world) {
  currentWorld = world;
  showScreen('wq-world-screen');

  const ws = state.worlds[world.id] || { completed: [], current: 0 };

  $id('wq-world-title').textContent = `${world.emoji} ${worldName(world)}`;
  const completedCount = ws.completed?.length || 0;
  $id('wq-world-progress-text').textContent = `${completedCount} / ${world.nodeCount}`;
  $id('wq-world-progress-bar').style.width =
    `${Math.round((completedCount / world.nodeCount) * 100)}%`;

  const path = $id('wq-node-path');
  path.innerHTML = '';

  for (let i = 0; i < world.nodeCount; i++) {
    const isCompleted = ws.completed?.includes(i);
    const isCurrent = i === (ws.current || 0) && !isCompleted;
    const isLocked = i > (ws.current || 0) && !isCompleted;

    // connector (not before first)
    if (i > 0) {
      const conn = document.createElement('div');
      const isConnCompleted = ws.completed?.includes(i - 1);
      conn.className = `wq-node-connector ${isConnCompleted ? 'completed' : ''}`;
      path.appendChild(conn);
    }

    const node = document.createElement('div');
    const classNames = [
      'wq-node',
      isCompleted ? 'wq-node--completed' : '',
      isCurrent ? 'wq-node--current' : '',
      isLocked ? 'wq-node--locked' : '',
    ]
      .filter(Boolean)
      .join(' ');
    node.className = classNames;
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', isLocked ? '-1' : '0');
    if (isLocked) node.setAttribute('aria-disabled', 'true');
    const label = isCompleted ? 'nodeCompleted' : isCurrent ? 'nodeCurrent' : 'nodeLocked';
    node.setAttribute('aria-label', t(`wordQuest.${label}`, { number: i + 1 }));

    const orbText = isCompleted ? '✓' : i + 1;
    node.innerHTML = `
      <div class="wq-node-orb">${orbText}</div>
      <div class="wq-node-label">${t('wordQuest.stage', { number: i + 1 })}</div>
    `;

    if (!isLocked) {
      const handler = () => startBattle(world, i);
      node.addEventListener('click', handler);
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handler();
        }
      });
    }

    path.appendChild(node);
  }
}

// ─── Battle ───
const TYPE_LABELS = {
  verb: 'wordQuest.typeVerb',
  prefix: 'wordQuest.typePrefix',
  meaning: 'wordQuest.typeComing',
  reflexive: 'wordQuest.typeReflexive',
  personality: 'wordQuest.typeTrait',
  passive: 'wordQuest.typePassive',
};
/** Challenges answered with a translation; the others ask for a Latvian form. */
const ANSWER_LANGUAGES = { verb: wordLanguage, meaning: 'en', personality: 'en' };

let battleState = null;

async function startBattle(world, nodeIndex) {
  const epoch = ++gameplayGeneration;
  battleState = null;
  $id('wq-battle-world').textContent = worldName(world);
  $id('wq-battle-title').textContent = t('wordQuest.stage', { number: nodeIndex + 1 });
  $id('wq-enemy-label').textContent = '';
  $id('wq-battle-choices').replaceChildren();
  setFeedback('');
  $id('wq-btn-next-battle').disabled = true;
  $id('wq-battle-prompt').textContent = t('common.loading');
  showScreen('wq-battle-screen');
  focusHeading('wq-battle-prompt');

  // Load data
  let data;
  try {
    data = await loadJSON(world.dataPath);
  } catch (err) {
    if (epoch !== gameplayGeneration) return;
    console.error('Data load error:', err);
    showBattleProblem(t('wordQuest.loadFailed'));
    return;
  }

  if (epoch !== gameplayGeneration || currentWorld !== world || $id('wq-battle-screen').hidden)
    return;
  const challenges = world.buildChallenges(data, CHALLENGES_PER_NODE);
  if (!challenges || challenges.length === 0) {
    showBattleProblem(t('wordQuest.noChallenges'));
    return;
  }

  battleState = {
    world,
    nodeIndex,
    challenges,
    currentIndex: 0,
    lives: MAX_LIVES,
    streak: 0,
    correctCount: 0,
    wrongCount: 0,
    xpEarned: 0,
    isAnswered: false,
  };

  renderBattleChallenge();
}

/** Without challenges the only way on is back to the world. */
function showBattleProblem(message) {
  $id('wq-battle-prompt').textContent = message;
  $id('wq-btn-next-battle').textContent = t('wordQuest.toWorld');
  $id('wq-btn-next-battle').disabled = false;
}

function returnToWorld() {
  if (!currentWorld) return renderWorldMap();
  renderWorldNodes(currentWorld);
  focusHeading('wq-world-title');
}

/** @param {'right' | 'wrong' | ''} [tone] */
function setFeedback(text, detail = '', tone = '') {
  const feedback = $id('wq-battle-feedback');
  if (tone) feedback.dataset.tone = tone;
  else delete feedback.dataset.tone;
  $id('wq-feedback-text').textContent = text;
  $id('wq-feedback-detail').textContent = detail;
}

function updateBattleScore() {
  const { lives, streak } = battleState;
  $id('wq-battle-lives').textContent = lives;
  $id('wq-battle-lives-chip').classList.toggle('ex-chip--warn', lives === 1);
  $id('wq-battle-streak').textContent = streak;
  $id('wq-battle-mult').textContent = streak >= 5 ? '×3' : streak >= 3 ? '×2' : '';
}

function renderBattleChallenge() {
  if (!battleState) return;

  const { challenges, currentIndex } = battleState;
  const ch = challenges[currentIndex];
  battleState.isAnswered = false;

  updateBattleScore();
  $id('wq-battle-round').textContent = t('wordQuest.challengeOf', {
    current: currentIndex + 1,
    total: challenges.length,
  });
  $id('wq-battle-progress').max = challenges.length;
  $id('wq-battle-progress').value = currentIndex;
  $id('wq-enemy-label').textContent = t(TYPE_LABELS[ch.type]);
  $id('wq-battle-prompt').innerHTML = ch.prompt;

  const choicesEl = $id('wq-battle-choices');
  // Screen readers need the language of the answers: some worlds ask for Latvian forms.
  choicesEl.lang = ANSWER_LANGUAGES[ch.type] ?? 'lv';
  choicesEl.replaceChildren(
    ...ch.options.map((opt, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ex-choice wq-choice-btn';
      btn.dataset.key = String(index + 1);
      btn.textContent = opt;
      btn.addEventListener('click', () => handleAnswer(opt, btn));
      return btn;
    }),
  );

  setFeedback('');
  $id('wq-btn-next-battle').textContent = t('wordQuest.nextChallenge');
  $id('wq-btn-next-battle').disabled = true;
  focusHeading('wq-battle-prompt');
}

function handleAnswer(chosen, btnEl) {
  if (!battleState || battleState.isAnswered) return;
  battleState.isAnswered = true;

  const ch = battleState.challenges[battleState.currentIndex];
  const isCorrect = chosen === ch.correct;

  $$('.wq-choice-btn').forEach((btn) => {
    btn.disabled = true;
    btn.classList.toggle('is-correct', btn.textContent === ch.correct);
    btn.classList.toggle('is-wrong', btn === btnEl && !isCorrect);
  });

  // Update state
  if (isCorrect) {
    battleState.streak++;
    battleState.correctCount++;
    state.totalCorrect++;
    const multiplier = battleState.streak >= 5 ? 3 : battleState.streak >= 3 ? 2 : 1;
    const xp = BASE_XP * multiplier;
    battleState.xpEarned += xp;
    state.streak = battleState.streak;
    if (battleState.streak > state.bestStreak) state.bestStreak = battleState.streak;
  } else {
    battleState.lives--;
    battleState.wrongCount++;
    state.totalWrong++;
    battleState.streak = 0;
    state.streak = 0;
  }

  updateBattleScore();
  $id('wq-battle-progress').value = battleState.currentIndex + 1;
  setFeedback(
    t(isCorrect ? 'common.correct' : 'wordQuest.wrong'),
    ch.explain,
    isCorrect ? 'right' : 'wrong',
  );

  saveState();

  // The learner moves on when ready, also after the last life: the explanation is worth reading.
  const next = $id('wq-btn-next-battle');
  const over =
    battleState.lives <= 0 || battleState.currentIndex + 1 >= battleState.challenges.length;
  next.textContent = t(over ? 'wordQuest.seeResult' : 'wordQuest.nextChallenge');
  next.disabled = false;
  next.focus({ preventScroll: true });
  revealInCard($id('wq-battle-feedback'));
}

function nextChallenge() {
  if (!battleState) {
    returnToWorld();
    return;
  }
  if (battleState.lives <= 0) {
    showResult(false);
    return;
  }
  battleState.currentIndex++;
  if (battleState.currentIndex >= battleState.challenges.length) showResult(true);
  else renderBattleChallenge();
}

// ─── Result Screen ───
function showResult(victory) {
  showScreen('wq-result-screen');

  if (victory) {
    // Mark node complete
    const ws = state.worlds[battleState.world.id] || { completed: [], current: 0 };
    if (!ws.completed) ws.completed = [];
    if (!ws.completed.includes(battleState.nodeIndex)) {
      ws.completed.push(battleState.nodeIndex);
    }
    // Advance current
    if (ws.current === battleState.nodeIndex) {
      ws.current = Math.min(battleState.nodeIndex + 1, battleState.world.nodeCount - 1);
    }
    state.worlds[battleState.world.id] = ws;
    addXP(battleState.xpEarned);

    $id('wq-result-icon').textContent = '🏆';
    $id('wq-result-title').textContent = t('wordQuest.victory');
    $id('wq-result-sub').textContent = t('wordQuest.victoryText');

    // Confetti
    spawnConfetti();
  } else {
    $id('wq-result-icon').textContent = '💀';
    $id('wq-result-title').textContent = t('wordQuest.defeat');
    $id('wq-result-sub').textContent = t('wordQuest.defeatText');
  }

  $id('wq-result-stats').innerHTML = `
    <div class="wq-result-stat">
      <span class="wq-result-stat-val">${battleState.correctCount}</span>
      <span class="wq-result-stat-label">${t('wordQuest.statCorrect')}</span>
    </div>
    <div class="wq-result-stat">
      <span class="wq-result-stat-val">${battleState.wrongCount}</span>
      <span class="wq-result-stat-label">${t('wordQuest.statWrong')}</span>
    </div>
    <div class="wq-result-stat">
      <span class="wq-result-stat-val">+${battleState.xpEarned}</span>
      <span class="wq-result-stat-label">${t('wordQuest.statXp')}</span>
    </div>
    <div class="wq-result-stat">
      <span class="wq-result-stat-val">${state.level}</span>
      <span class="wq-result-stat-label">${t('wordQuest.level')}</span>
    </div>
  `;

  saveState();
  focusHeading('wq-result-title');
}

function spawnConfetti() {
  const container = document.createElement('div');
  container.className = 'wq-confetti-container';
  document.body.appendChild(container);

  const colors = ['#5eead4', '#fbbf24', '#f472b6', '#a78bfa', '#38bdf8', '#34d399'];
  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('div');
    piece.className = 'wq-confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.top = `${-10 - Math.random() * 20}px`;
    piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDelay = `${Math.random() * 1.5}s`;
    piece.style.animationDuration = `${2 + Math.random() * 1.5}s`;
    piece.style.width = `${6 + Math.random() * 8}px`;
    piece.style.height = `${6 + Math.random() * 8}px`;
    piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    container.appendChild(piece);
  }

  setTimeout(() => container.remove(), 4000);
}

// ─── Player Bar ───
function updatePlayerBar() {
  $id('wq-player-level').textContent = t('wordQuest.lv', { level: state.level });
  const xpLabel = `${state.xp} / ${state.level * XP_PER_LEVEL} XP`;
  $id('wq-player-xp').textContent = xpLabel;
  $id('wq-xp-bar').style.width = `${xpProgress()}%`;
}

// ═══════════════════════════════════════════
//  EVENT WIRING
// ═══════════════════════════════════════════
function init() {
  panel = createExercisePanel('wq-how-modal');
  setGameReady(false);
  renderTitleScreen();

  // Clear the active battle immediately when shared navigation changes the owner.
  onAuthChange(({ reason }) => {
    if (reason === 'refresh' || reason === 'verified') {
      void initializeCloudSync();
      return;
    }
    authGeneration++;
    authStatus = 'anonymous';
    authUnverified = false;
    void sync.setSession(null, { online: false });
    if (reason === 'signing-in') setGameReady(false);
    if (!['signed-out', 'signing-in'].includes(reason)) void initializeCloudSync();
  });
  $id('wq-save-retry').addEventListener('click', () => void sync.retry());
  for (const choice of ['local', 'cloud']) {
    $id(`wq-sync-use-${choice}`).addEventListener('click', () => {
      const conflict = lastView?.conflict;
      if (conflict) sync.resolveConflict(choice, conflict.id);
    });
  }

  // Title → Map
  $id('wq-btn-play').addEventListener('click', () => renderWorldMap());

  // How to play
  window.addEventListener('online', () => {
    void initializeCloudSync();
  });
  window.addEventListener('offline', () => {
    void sync.setOnline(false);
  });

  // Map ← Back
  $id('wq-btn-back-title').addEventListener('click', () => {
    showScreen('wq-title-screen');
    renderTitleScreen();
  });

  // World ← Back
  $id('wq-btn-back-map').addEventListener('click', () => renderWorldMap());

  // Battle: next
  $id('wq-btn-next-battle').addEventListener('click', () => nextChallenge());

  // Battle: retreat
  $id('wq-btn-exit-battle').addEventListener('click', returnToWorld);

  // Result: retry
  $id('wq-btn-retry').addEventListener('click', () => {
    if (battleState) startBattle(battleState.world, battleState.nodeIndex);
  });

  // Result: back to world
  $id('wq-btn-to-world').addEventListener('click', returnToWorld);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (!$id('wq-sync-modal').hidden || panel.isOpen()) return;
    // Number keys for quick answer in battle
    if (battleState && !battleState.isAnswered && !$id('wq-battle-screen').hidden) {
      const num = parseInt(e.key);
      if (num >= 1 && num <= 4) {
        const btns = $$('.wq-choice-btn');
        if (btns[num - 1]) btns[num - 1].click();
      }
    }
    // Enter for next challenge. Buttons and links keep their own Enter.
    if (
      e.key === 'Enter' &&
      !e.target?.closest?.('a, button') &&
      battleState?.isAnswered &&
      !$id('wq-battle-screen').hidden
    ) {
      nextChallenge();
    }
  });

  void initializeCloudSync();
}

function visibleScreenId() {
  const visible = Array.from($$('.wq-screen')).find((screen) => !screen.hidden);
  return visible?.id || null;
}

function renderGameToText() {
  const challenge = battleState?.challenges?.[battleState.currentIndex] || null;
  const payload = {
    mode: visibleScreenId(),
    level: state.level,
    xp: state.xp,
    worlds: WORLDS.map((world) => {
      const ws = state.worlds[world.id] || { completed: [], current: 0 };
      return {
        id: world.id,
        name: world.name,
        nodes: world.nodeCount,
        completed: ws.completed?.length || 0,
        current: ws.current || 0,
      };
    }),
    currentWorld: currentWorld
      ? {
          id: currentWorld.id,
          name: currentWorld.name,
        }
      : null,
    battle: battleState
      ? {
          worldId: battleState.world.id,
          nodeIndex: battleState.nodeIndex,
          challengeIndex: battleState.currentIndex,
          lives: battleState.lives,
          streak: battleState.streak,
          isAnswered: battleState.isAnswered,
          challenge: challenge
            ? {
                type: challenge.type,
                word: challenge.word,
                options: challenge.options,
                correct: challenge.correct,
              }
            : null,
        }
      : null,
  };
  return JSON.stringify(payload);
}

window.render_game_to_text = renderGameToText;
// Wait for browser frames so visual checks also advance UI animations and save timers.
window.advanceTime = (ms = 0) =>
  new Promise((resolve) => {
    const start = performance.now();
    const step = (now) => {
      if (now - start >= Math.max(0, ms)) resolve(renderGameToText());
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

// Boot
await loadLanguage();
protectRound(() => !$id('wq-battle-screen').hidden);
init();
