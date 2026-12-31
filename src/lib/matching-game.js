/**
 * matching-game.js — Reusable matching-game engine for multiple game pages.
 * =========================================================================
 * Provides the initMatchingGame() factory used by darbibas-vards.html,
 * rakstura-ipasibas-match.html, and rakstura-ipasibas-expansion.html.
 *
 * How it works:
 *   1. Receives DOM elements, a dataLoader, language options, and config.
 *   2. Loads vocabulary via dataLoader, optionally filtering by locked sets.
 *   3. Shuffles items and renders two columns (Latvian ↔ Translation).
 *   4. Tracks clicks; matched pairs stay green, a wrong pair is marked until the next choice.
 *   5. After all pairs are matched, the button for the next board appears.
 *
 * Key export:
 *   initMatchingGame(options) — Instantiate and wire up a matching game.
 *
 * Options include: elements, dataLoader, languages, storageKeys, pickLanguage, etc.
 */
import { shuffleInPlace } from './utils.js';
import { revealInCard } from './exercise-screen.js';
import { sanitizeText } from './sanitize.js';
import { showFatalError } from './errors.js';
import { hideLoading, showLoading } from './loading.js';
import { MODE_ALL, MODE_LOCKED } from './matching-game/constants.js';
import {
  chooseCard,
  clearSelections,
  disablePair,
  getTranslation,
  leaveMatchedCard,
  markMismatch,
  moveBetweenCards,
  renderRound,
  showHelp,
  showScore,
  speakLV,
} from './matching-game/render.js';
import { readState, writeState } from './matching-game/storage.js';
import { showReward } from './reward.js';
import { t } from './i18n.js';

export function initMatchingGame(options) {
  const {
    elements,
    dataLoader,
    languages = [{ id: 'en', label: 'English' }],
    defaultLanguage = languages[0]?.id || 'en',
    storageKeys,
    defaultConfig = { mode: MODE_ALL, size: 10, prioritizeMistakes: false },
    minCustomSize = 5,
    maxRecentSets = 5,
    priorityTurnsAhead = 3,
    maxPriorityChain = 2,
    onRoundRendered,
    onRoundComplete,
    onNewBoard,
    onProgress,
    onReady,
    autoStart = true,
    /** Decides which translation language is shown, given the saved one. */
    pickLanguage = (saved) => saved,
    speakLang = 'lv-LV',
    getItemId = (item) => `${item.lv}|${item[defaultLanguage] || ''}`,
  } = options;

  if (!elements?.lvList || !elements?.trList || !elements?.score || !elements?.help) {
    throw new Error('initMatchingGame: required DOM elements are missing.');
  }
  if (!dataLoader) throw new Error('initMatchingGame: dataLoader is required.');

  const isPlainObject = (value) =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value);

  const state = {
    data: [],
    usingFallback: false,
    current: [],
    speakOn: false,
    score: { right: 0, wrong: 0 },
    selections: { lv: null, tr: null },
    currentLang: defaultLanguage,
    itemById: new Map(),
    lockedConfig: {
      ...defaultConfig,
      mode: defaultConfig.mode === MODE_LOCKED ? MODE_LOCKED : MODE_ALL,
    },
    lockedOrder: [],
    lockedCursor: 0,
    lastSliceStart: null,
    recentSets: [],
    stats: {},
    priorityChain: new Map(),
    roundRewarded: false,
    matchedIds: new Set(),
  };

  const els = elements;
  const updateScore = () => showScore(els, state.score, state.current.length);

  function snapshot() {
    return {
      schemaVersion: 1,
      stats: state.stats,
      settings: {
        language: state.currentLang,
        boardSize: getRequestedBoardSize(),
        mode: state.lockedConfig.mode,
        lockedSetSize: state.lockedConfig.size,
        prioritizeMistakes: state.lockedConfig.prioritizeMistakes,
      },
      lockedSet: {
        order: state.lockedOrder,
        cursor: state.lockedCursor,
        lastSliceStart: state.lastSliceStart,
        priorityChain: Object.fromEntries(state.priorityChain),
      },
      recentSets: state.recentSets,
      currentBoard: state.current.length
        ? {
            itemIds: state.current.map(({ id }) => id),
            matchedIds: [...state.matchedIds],
            wrong: state.score.wrong,
          }
        : null,
    };
  }

  function notifyProgress() {
    if (onProgress) onProgress(snapshot());
  }

  function renderSavedBoard() {
    renderRound({
      elements: els,
      items: state.current,
      currentLang: state.currentLang,
    });
    state.current.forEach(({ id }, index) => {
      if (state.matchedIds.has(id)) disablePair(index);
    });
    updateScore();
    updateLockedUI({ items: state.current });
  }

  /** Restore a snapshot already normalized against the loaded vocabulary. */
  function restoreProgress(data) {
    const { settings, lockedSet, currentBoard } = structuredClone(data);
    state.stats = structuredClone(data.stats);
    state.recentSets = structuredClone(data.recentSets);
    state.currentLang = pickLanguage(settings.language);
    if (els.languageSelect) els.languageSelect.value = state.currentLang;
    els.countSelect.value = String(settings.boardSize);
    state.lockedConfig = {
      mode: settings.mode,
      size: settings.lockedSetSize,
      prioritizeMistakes: settings.prioritizeMistakes,
    };
    state.lockedOrder = lockedSet.order;
    state.lockedCursor = lockedSet.cursor;
    state.lastSliceStart = lockedSet.lastSliceStart;
    state.priorityChain = new Map(Object.entries(lockedSet.priorityChain));
    els.modeAll.checked = settings.mode === MODE_ALL;
    els.modeLocked.checked = settings.mode === MODE_LOCKED;
    if (els.prioritizeSwitch) els.prioritizeSwitch.checked = settings.prioritizeMistakes;
    syncSetSizeControls();
    if (!currentBoard) {
      if (settings.mode === MODE_LOCKED && !state.lockedOrder.length)
        handleNewMix({ quiet: true, skipRender: true });
      newGame();
      return;
    }
    state.current = currentBoard.itemIds.map((id) => state.itemById.get(id));
    state.matchedIds = new Set(currentBoard.matchedIds);
    state.score = { right: state.matchedIds.size, wrong: currentBoard.wrong };
    state.selections = { lv: null, tr: null };
    state.roundRewarded = state.score.right === state.current.length;
    showHelp(els, '');
    renderSavedBoard();
  }

  function persistConfig() {
    if (!storageKeys?.config) return;
    writeState(storageKeys.config, state.lockedConfig);
  }

  function persistActiveSet() {
    if (!storageKeys?.activeSet) return;
    if (state.lockedOrder.length) {
      writeState(storageKeys.activeSet, state.lockedOrder);
    } else {
      writeState(storageKeys.activeSet, null);
    }
  }

  function persistCursor() {
    if (!storageKeys?.cursor) return;
    if (state.lockedOrder.length) {
      writeState(storageKeys.cursor, state.lockedCursor);
    } else {
      writeState(storageKeys.cursor, null);
    }
  }

  function persistRecentSets() {
    if (!storageKeys?.recent) return;
    writeState(storageKeys.recent, state.recentSets);
  }

  function persistStats() {
    if (!storageKeys?.stats) return;
    writeState(storageKeys.stats, state.stats);
  }

  function persistSpeakPreference() {
    if (!storageKeys?.speak) return;
    writeState(storageKeys.speak, state.speakOn);
  }

  function syncSpeakControls() {
    if (els.btnSpeak) {
      els.btnSpeak.setAttribute('aria-pressed', String(state.speakOn));
      const label = els.btnSpeak.querySelector('.ex-toggle__state');
      if (label) label.textContent = t(state.speakOn ? 'common.onF' : 'common.offF');
    }
    if (els.speakToggle && typeof els.speakToggle === 'object' && 'checked' in els.speakToggle) {
      els.speakToggle.checked = state.speakOn;
      els.speakToggle.setAttribute('aria-checked', String(state.speakOn));
    }
  }

  function setSpeakOn(nextValue) {
    const shouldSpeak = Boolean(nextValue);
    state.speakOn = shouldSpeak;
    if (
      !shouldSpeak &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.speechSynthesis.cancel === 'function'
    ) {
      window.speechSynthesis.cancel();
    }
    persistSpeakPreference();
    syncSpeakControls();
  }

  function persistSetState() {
    persistActiveSet();
    persistCursor();
  }

  function recordResult(item, wasCorrect) {
    if (!item) return;
    const id = item.id || getItemId(item);
    const entry = state.stats[id] || { correct: 0, incorrect: 0, lastSeen: 0 };
    if (wasCorrect) {
      entry.correct += 1;
      state.priorityChain.delete(id);
    } else {
      entry.incorrect += 1;
      if (state.lockedConfig.mode === MODE_LOCKED && state.lockedConfig.prioritizeMistakes) {
        bumpItemForPriority(id);
      }
    }
    entry.lastSeen = Date.now();
    state.stats[id] = entry;
    persistStats();
  }

  function handleSelect(card) {
    const attempt = chooseCard(state, els, card);
    const spoken = attempt ? attempt.lv : state.selections.lv;
    if (card.dataset.list === 'lv' && spoken !== null)
      speakLV(state, speakLang, state.current[spoken].lv);
    if (!attempt) return;

    const item = state.current[attempt.lv];
    if (attempt.ok) {
      state.matchedIds.add(item.id);
      state.score.right += 1;
      updateScore();
      showHelp(els, t('matching.right'), 'right');
      if (!state.roundRewarded && state.score.right === state.current.length) {
        state.roundRewarded = true;
        showHelp(els, t('matching.cleared', state.score), 'right');
        els.btnNext?.focus({ preventScroll: true });
        revealInCard(els.help);
        showReward({
          title: t('matching.allMatched'),
          detail: t('matching.goodWork'),
          tone: 'success',
        });
        onRoundComplete?.({ items: [...state.current], score: { ...state.score } });
      }
    } else {
      state.score.wrong += 1;
      updateScore();
      const tr = getTranslation(state.current[attempt.tr], state.currentLang);
      showHelp(els, t('matching.wrong', { lv: item.lv, tr }), 'wrong');
    }
    recordResult(item, attempt.ok);
    notifyProgress();
  }

  function onClick(e) {
    const card = e.target.closest('.word-card');
    if (!card || card.getAttribute('aria-disabled') === 'true') return;
    handleSelect(card);
    leaveMatchedCard(e, els, card);
  }

  function getRequestedBoardSize() {
    const raw = Number(els.countSelect?.value || defaultConfig.size || 10);
    return Number.isFinite(raw) && raw > 0 ? raw : 10;
  }

  function getBoardSize() {
    const requested = getRequestedBoardSize();
    if (state.lockedConfig.mode === MODE_LOCKED && state.lockedOrder.length) {
      return Math.min(requested, state.lockedOrder.length);
    }
    return Math.min(requested, state.data.length || requested);
  }

  function getCurrentPool() {
    return state.data;
  }

  function getLockedChunk(count, options = {}) {
    const len = state.lockedOrder.length;
    if (!len) return { items: [], start: 0, ids: [] };
    const limit = Math.min(count, len);
    // Cursor wraps across the locked set so each board starts from a deterministic point.
    const startIndex =
      typeof options.startIndex === 'number'
        ? ((options.startIndex % len) + len) % len
        : state.lockedCursor;
    let idx = startIndex;
    const ids = [];
    for (let i = 0; i < limit; i++) {
      ids.push(state.lockedOrder[idx]);
      idx = (idx + 1) % len;
    }
    if (options.advanceCursor !== false) {
      state.lockedCursor = idx;
      persistCursor();
    }
    const items = ids.map((id) => state.itemById.get(id)).filter(Boolean);
    return { items, ids, start: startIndex };
  }

  function bumpItemForPriority(itemId) {
    if (!state.lockedOrder.length) return;
    const idx = state.lockedOrder.indexOf(itemId);
    if (idx === -1) return;
    const chainCount = state.priorityChain.get(itemId) || 0;
    if (chainCount >= maxPriorityChain || state.lockedOrder.length === 1) return;

    const normalizedCursor = state.lockedOrder.length
      ? (state.lockedCursor % state.lockedOrder.length) + state.lockedOrder.length
      : 0;
    const nextId = state.lockedOrder[normalizedCursor % state.lockedOrder.length] || null;
    const [entry] = state.lockedOrder.splice(idx, 1);
    const boardSize = Math.max(1, getRequestedBoardSize());
    // Reinsert mistakes a few turns ahead instead of immediately, to avoid easy repeats.
    const distance = Math.max(
      1,
      Math.min(state.lockedOrder.length, priorityTurnsAhead * boardSize),
    );
    let insertIdx = normalizedCursor % (state.lockedOrder.length || 1);
    insertIdx = (insertIdx + distance) % (state.lockedOrder.length + 1);
    state.lockedOrder.splice(insertIdx, 0, entry);

    if (nextId) {
      const nextIdx = state.lockedOrder.indexOf(nextId);
      state.lockedCursor = nextIdx === -1 ? 0 : nextIdx;
    } else {
      state.lockedCursor = 0;
    }
    state.priorityChain.set(itemId, chainCount + 1);
    persistSetState();
  }

  function resetPriorityChain() {
    state.priorityChain.clear();
  }

  function syncCustomInputBounds() {
    if (!els.lockedCustomInput) return;
    const poolSize = getCurrentPool().length;
    const max = Math.max(poolSize || minCustomSize, minCustomSize);
    els.lockedCustomInput.max = String(max);
  }

  function updateLockedUI(sliceInfo) {
    syncCustomInputBounds();
    const isLocked = state.lockedConfig.mode === MODE_LOCKED;
    if (els.lockedControls) els.lockedControls.classList.toggle('d-none', !isLocked);
    if (els.btnNewMix) els.btnNewMix.disabled = !isLocked;
    if (els.btnResetLocked) els.btnResetLocked.disabled = !isLocked;
    if (els.prioritizeSwitch) els.prioritizeSwitch.disabled = !isLocked;

    if (!isLocked) {
      if (els.lockedIndicator) els.lockedIndicator.textContent = '';
      if (els.lockedProgress) els.lockedProgress.textContent = '';
      if (els.lockedFeedback) els.lockedFeedback.textContent = '';
      return;
    }

    const poolSize = getCurrentPool().length;
    const desired = state.lockedConfig.size;
    const effectiveTarget = Math.max(minCustomSize, Math.min(desired, poolSize || desired));
    if (els.lockedIndicator) {
      els.lockedIndicator.textContent = state.lockedOrder.length
        ? t('matching.inLocked', { count: state.lockedOrder.length })
        : t('matching.noLocked', { count: effectiveTarget });
    }
    if (els.lockedProgress) {
      if (state.lockedOrder.length) {
        const nextIndex =
          ((state.lockedCursor % state.lockedOrder.length) + state.lockedOrder.length) %
          state.lockedOrder.length;
        const showing = sliceInfo?.items?.length || 0;
        els.lockedProgress.textContent = showing
          ? t('matching.lockedShowing', {
              showing,
              total: state.lockedOrder.length,
              next: nextIndex + 1,
            })
          : t('matching.lockedNext', { next: nextIndex + 1, total: state.lockedOrder.length });
      } else {
        els.lockedProgress.textContent = '';
      }
    }
    if (els.lockedFeedback) {
      let note = '';
      if (poolSize && desired > poolSize) {
        note = t('matching.capped', { count: poolSize });
      } else if (state.lockedOrder.length && getRequestedBoardSize() > state.lockedOrder.length) {
        note = t('matching.smallSet', { count: state.lockedOrder.length });
      }
      els.lockedFeedback.textContent = note;
    }
  }

  function syncSetSizeControls() {
    if (!els.lockedSizeSelect) return;
    if (state.lockedConfig.size === 10 || state.lockedConfig.size === 20) {
      els.lockedSizeSelect.value = String(state.lockedConfig.size);
      els.lockedCustomInput?.classList.add('d-none');
      if (els.lockedCustomInput) els.lockedCustomInput.value = state.lockedConfig.size;
    } else {
      els.lockedSizeSelect.value = 'custom';
      els.lockedCustomInput?.classList.remove('d-none');
      if (els.lockedCustomInput) els.lockedCustomInput.value = state.lockedConfig.size;
    }
  }

  function sanitizeLockedOrder() {
    state.lockedOrder = state.lockedOrder.filter((id) => state.itemById.has(id));
    if (!state.lockedOrder.length) {
      state.lockedCursor = 0;
      state.lastSliceStart = null;
      persistSetState();
      state.priorityChain.clear();
      return;
    }
    state.lockedCursor =
      ((state.lockedCursor % state.lockedOrder.length) + state.lockedOrder.length) %
      state.lockedOrder.length;
    const idsInSet = new Set(state.lockedOrder);
    state.priorityChain.forEach((_, id) => {
      if (!idsInSet.has(id)) state.priorityChain.delete(id);
    });
    persistSetState();
  }

  function pushRecentSet(setIds) {
    if (!setIds?.length) return;
    state.recentSets.push([...setIds]);
    while (state.recentSets.length > maxRecentSets) state.recentSets.shift();
    persistRecentSets();
  }

  function buildLockedSet(pool, targetSize) {
    if (!targetSize) return [];
    const candidates = shuffleInPlace(pool.slice());
    const recentIdSet = new Set(state.recentSets.flat());
    const preferred = [];
    const fallback = [];
    // Bias new mixes away from recently used ids, then backfill if needed.
    candidates.forEach((item) => {
      if (recentIdSet.has(item.id)) {
        fallback.push(item);
      } else {
        preferred.push(item);
      }
    });
    const ordered = [...preferred, ...fallback].slice(0, targetSize);
    return ordered.map((item) => item.id);
  }

  function getClampedCustomSize(value) {
    const poolSize = getCurrentPool().length || minCustomSize;
    const raw = Number(sanitizeText(value));
    if (!Number.isFinite(raw) || raw < minCustomSize) return minCustomSize;
    return Math.min(Math.floor(raw), Math.max(poolSize, minCustomSize));
  }

  function handleSetSizeSelection(value) {
    if (!els.lockedSizeSelect) return;
    if (value === 'custom') {
      els.lockedCustomInput?.classList.remove('d-none');
      els.lockedCustomInput?.focus();
      return;
    }
    els.lockedCustomInput?.classList.add('d-none');
    const size = Number(value);
    if (!Number.isFinite(size)) return;
    state.lockedConfig.size = size;
    persistConfig();
    if (state.lockedConfig.mode === MODE_LOCKED) {
      handleNewMix({ quiet: true });
    } else {
      updateLockedUI();
    }
  }

  function handleCustomSizeChange() {
    if (!els.lockedCustomInput) return;
    const clamped = getClampedCustomSize(els.lockedCustomInput.value);
    els.lockedCustomInput.value = clamped;
    state.lockedConfig.size = clamped;
    persistConfig();
    if (state.lockedConfig.mode === MODE_LOCKED) {
      handleNewMix({ quiet: true });
    } else {
      updateLockedUI();
    }
  }

  function handleModeChange(mode) {
    if (mode !== MODE_ALL && mode !== MODE_LOCKED) return;
    if (state.lockedConfig.mode === mode) return;
    state.lockedConfig.mode = mode;
    persistConfig();
    updateLockedUI();
    if (mode === MODE_LOCKED && !state.lockedOrder.length) {
      handleNewMix({ quiet: true, skipRender: true });
    }
    newGame({ initial: true });
  }

  function handleNewMix(options = {}) {
    if (state.lockedConfig.mode !== MODE_LOCKED && !options.force) {
      showHelp(els, t('matching.chooseLocked'));
      return;
    }
    const pool = getCurrentPool();
    if (!pool.length) {
      showHelp(els, t('matching.noData'));
      return;
    }
    const desired = Math.max(minCustomSize, state.lockedConfig.size || minCustomSize);
    const target = Math.min(desired, pool.length);
    const newSet = buildLockedSet(pool, target);
    state.lockedOrder = newSet;
    state.lockedCursor = 0;
    state.lastSliceStart = null;
    resetPriorityChain();
    pushRecentSet(newSet);
    persistSetState();
    updateLockedUI();
    if (!options.quiet) {
      showHelp(els, t('matching.lockedReady', { count: newSet.length }));
    }
    if (!options.skipRender) {
      newGame({ initial: true });
    }
  }

  function handleResetLockedState() {
    if (
      typeof window !== 'undefined' &&
      window.confirm &&
      !window.confirm(t('matching.confirmClear'))
    ) {
      return;
    }
    state.lockedOrder = [];
    state.lockedCursor = 0;
    state.lastSliceStart = null;
    state.recentSets = [];
    state.stats = {};
    resetPriorityChain();
    persistSetState();
    persistRecentSets();
    persistStats();
    updateLockedUI();
    showHelp(els, t('matching.clearedSet'));
    if (state.lockedConfig.mode === MODE_LOCKED) {
      newGame({ initial: true });
    }
  }

  function clearBoard() {
    state.current = [];
    els.lvList.replaceChildren();
    els.trList.replaceChildren();
    updateScore();
  }

  function newGame(options = {}) {
    showHelp(els, '');
    state.score = { right: 0, wrong: 0 };
    state.selections = { lv: null, tr: null };
    state.roundRewarded = false;
    state.matchedIds.clear();

    if (state.lockedConfig.mode === MODE_LOCKED) {
      if (!state.lockedOrder.length) {
        // No set to show: drop the old cards so they cannot be saved or resumed.
        clearBoard();
        showHelp(els, t('matching.lockedMissing'));
        updateLockedUI();
        return;
      }
      const boardSize = Math.max(1, getBoardSize());
      const sliceOptions = {};
      if (options.reuseLastSlice && state.lastSliceStart !== null) {
        // Count/language changes can rerender the same locked slice without advancing cursor.
        sliceOptions.startIndex = state.lastSliceStart;
        sliceOptions.advanceCursor = false;
      }
      const slice = getLockedChunk(boardSize, sliceOptions);
      if (!slice.items.length) {
        showHelp(els, t('matching.tooFew'));
        return;
      }
      state.lastSliceStart = slice.start;
      state.current = slice.items;
      renderRound({
        elements: els,
        items: state.current,
        currentLang: state.currentLang,
        onRoundRendered,
      });
      updateScore();
      updateLockedUI(slice);
      return;
    }

    const pool = getCurrentPool();
    if (!pool.length) {
      showHelp(els, t('matching.offline'));
      return;
    }
    const sample = [];
    const count = Math.min(getRequestedBoardSize(), pool.length);
    const used = new Set();
    while (sample.length < count) {
      const i = Math.floor(Math.random() * pool.length);
      if (!used.has(i)) {
        used.add(i);
        sample.push(pool[i]);
      }
    }
    state.current = sample;
    renderRound({
      elements: els,
      items: state.current,
      currentLang: state.currentLang,
      onRoundRendered,
    });
    updateScore();
    updateLockedUI();
  }

  async function loadData() {
    state.usingFallback = false;
    state.itemById.clear();
    state.data = [];
    const payload = await dataLoader();
    const items = Array.isArray(payload) ? payload : payload?.items || [];
    state.usingFallback = !!payload?.usingFallback;
    // Normalize ids once so matching, stats, and persistence use the same stable key.
    items.forEach((item) => {
      const id = getItemId(item);
      if (onProgress && state.itemById.has(id)) return;
      const normalized = { ...item, id };
      state.itemById.set(id, normalized);
      state.data.push(normalized);
    });
  }

  function hydrateStoredState() {
    if (storageKeys?.config) {
      const savedConfig = readState(storageKeys.config, {}, isPlainObject);
      if (savedConfig && typeof savedConfig === 'object') {
        state.lockedConfig = {
          ...state.lockedConfig,
          ...savedConfig,
          mode: savedConfig.mode === MODE_LOCKED ? MODE_LOCKED : MODE_ALL,
        };
      }
    }
    if (storageKeys?.activeSet) {
      const savedSet = readState(storageKeys.activeSet, [], Array.isArray);
      state.lockedOrder = Array.isArray(savedSet)
        ? savedSet.filter((id) => state.itemById.has(id))
        : [];
    }
    if (storageKeys?.cursor) {
      const savedCursor = readState(storageKeys.cursor, 0);
      state.lockedCursor = typeof savedCursor === 'number' ? savedCursor : 0;
    }
    sanitizeLockedOrder();
    if (storageKeys?.recent) {
      const savedRecents = readState(storageKeys.recent, [], Array.isArray);
      state.recentSets = Array.isArray(savedRecents)
        ? savedRecents
            .map((set) => (Array.isArray(set) ? set.filter((id) => state.itemById.has(id)) : []))
            .filter((set) => set.length)
        : [];
    }
    if (storageKeys?.stats) state.stats = readState(storageKeys.stats, {}, isPlainObject) || {};
    if (storageKeys?.speak) {
      const savedSpeak = readState(storageKeys.speak, false, (value) => typeof value === 'boolean');
      state.speakOn = !!savedSpeak;
    }
    syncSetSizeControls();
    if (els.prioritizeSwitch)
      els.prioritizeSwitch.checked = !!state.lockedConfig.prioritizeMistakes;
    if (els.modeAll) els.modeAll.checked = state.lockedConfig.mode === MODE_ALL;
    if (els.modeLocked) els.modeLocked.checked = state.lockedConfig.mode === MODE_LOCKED;
    syncSpeakControls();
    updateLockedUI();
  }

  function openNextBoard() {
    newGame();
    notifyProgress();
    onNewBoard?.();
  }

  // Events -------------------------------------------------------
  els.lvList.addEventListener('keydown', (e) => moveBetweenCards(e, els));
  els.trList.addEventListener('keydown', (e) => moveBetweenCards(e, els));
  els.lvList.addEventListener('click', onClick);
  els.trList.addEventListener('click', onClick);
  // The explanation of a mistake can float over cards; a tap on it frees them.
  els.help.addEventListener('click', () => markMismatch(els));

  els.btnNext?.addEventListener('click', () => openNextBoard());
  els.btnNew?.addEventListener('click', () => {
    // Without a separate control for it, this button is the only way to other fixed words.
    const replacesLocked = state.lockedConfig.mode === MODE_LOCKED && !els.btnNewMix;
    if (replacesLocked) handleNewMix({ quiet: true, skipRender: true });
    openNextBoard();
  });

  els.btnSpeak?.addEventListener('click', () => {
    setSpeakOn(!state.speakOn);
  });

  els.speakToggle?.addEventListener('change', (e) => {
    setSpeakOn(!!e.target.checked);
  });

  els.languageSelect?.addEventListener('change', () => {
    state.currentLang = els.languageSelect.value;
    if (onProgress) {
      clearSelections(state, els);
      renderSavedBoard();
      notifyProgress();
      return;
    }
    renderRound({
      elements: els,
      items: state.current,
      currentLang: state.currentLang,
      onRoundRendered,
    });
  });

  els.countSelect?.addEventListener('change', () => {
    newGame({ reuseLastSlice: state.lockedConfig.mode === MODE_LOCKED });
    notifyProgress();
  });

  els.modeAll?.addEventListener('change', (e) => {
    if (e.target.checked) {
      handleModeChange(MODE_ALL);
      notifyProgress();
    }
  });

  els.modeLocked?.addEventListener('change', (e) => {
    if (e.target.checked) {
      handleModeChange(MODE_LOCKED);
      notifyProgress();
    }
  });

  els.lockedSizeSelect?.addEventListener('change', (e) => {
    handleSetSizeSelection(e.target.value);
    notifyProgress();
  });

  els.lockedCustomInput?.addEventListener('change', () => {
    handleCustomSizeChange();
    notifyProgress();
  });

  els.btnNewMix?.addEventListener('click', () => {
    handleNewMix();
    notifyProgress();
  });

  els.btnResetLocked?.addEventListener('click', () => {
    handleResetLockedState();
    notifyProgress();
  });

  els.prioritizeSwitch?.addEventListener('change', (e) => {
    state.lockedConfig.prioritizeMistakes = !!e.target.checked;
    persistConfig();
    notifyProgress();
  });

  if (els.languageSelect) {
    els.languageSelect.value = state.currentLang;
  }

  // Bootstrap ----------------------------------------------------
  (async () => {
    showLoading(t('common.loadingExercise'));
    try {
      await loadData();
      hydrateStoredState();
      if (state.lockedConfig.mode === MODE_LOCKED && !state.lockedOrder.length) {
        handleNewMix({ quiet: true, skipRender: true });
      }
      if (autoStart) {
        await newGame({ initial: true });
      }
      onReady?.({ itemCount: state.data.length, mode: state.lockedConfig.mode });
      if (state.usingFallback) {
        showHelp(els, t('matching.fallback'));
      }
    } catch (e) {
      console.error(e);
      showHelp(els, t('matching.offline'));
      const safeError = e instanceof Error ? e : new Error('Failed to load game data.');
      showFatalError(safeError);
    } finally {
      hideLoading();
    }
  })();

  return {
    snapshot,
    restoreProgress,
    itemIds: () => [...state.itemById.keys()],
    currentItems: () => [...state.current],
    start() {
      // After a reset there is no locked set, and the play screen has no way to create one.
      if (state.lockedConfig.mode === MODE_LOCKED && !state.lockedOrder.length)
        handleNewMix({ quiet: true });
      else newGame({ initial: true });
    },
    newGame: () => newGame(),
  };
}

export const MATCHING_CONSTANTS = { MODE_ALL, MODE_LOCKED };
