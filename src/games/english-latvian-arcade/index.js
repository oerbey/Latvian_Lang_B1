/**
 * english-latvian-arcade/index.js — "English → Latvian Word Catcher" arcade game.
 * =================================================================================
 * Latvian phrase cards fall down a canvas; the English prompt, score and feedback are page text.
 * An English prompt is displayed and the player must steer a paddle to catch
 * the matching Latvian translation card while avoiding wrong answers.
 *
 * Controls:
 *   • Left/Right arrow keys or A/D, or on-screen touch buttons.
 *   • Mouse/touch to move the paddle.
 *
 * Scoring: points for correct catches, lives lost for wrong ones or misses.
 * Uses data/lv-en/ vocabulary units and logic.js for round building.
 * Best results and answer totals follow the account; a round is never resumed.
 */
import { mustId } from '../../lib/dom.js';
import { showFatalError } from '../../lib/errors.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import { assetUrl } from '../../lib/paths.js';
import { clamp, shuffle } from '../../lib/utils.js';
import { englishLatvianArcadeProgress } from '../../lib/progress/english-latvian-arcade.js';
import { buildRound, normalizeLvEnUnits } from './logic.js';
import { loadLanguage, protectRound, t } from '../../lib/i18n.js';

const UNIT_INDEX_PATH = 'data/lv-en/units.json';
const ROUND_DELAY_SECONDS = 0.52;
const INITIAL_LIVES = 3;
const OPTION_COUNT = 3;
const STEP_MS = 1000 / 60;
const LANE_GAP = 10;
/** Twice the field size keeps the phrases sharp on high-density screens. */
const CANVAS_SCALE = 2;

/**
 * Field sizes in world units. A phone gets its own small field: scaling the wide one down made the
 * phrases too small to read.
 */
const WIDE_FIELD = { width: 720, height: 400, cardHeight: 72, playerWidth: 120, fontSize: 19 };
const NARROW_FIELD = { width: 360, height: 330, cardHeight: 74, playerWidth: 72, fontSize: 16 };
const PLAYER_HEIGHT = 18;
const FLOOR_HEIGHT = 56;

let field = WIDE_FIELD;

/** A card crosses the field in the same time on every screen. */
const cardBaseSpeed = () => field.height * 0.21;
const playerSpeed = () => field.width * 0.45;
const playerY = () => field.height - 40;

const elements = {
  canvas: /** @type {HTMLCanvasElement} */ (mustId('lv-en-arcade-canvas')),
  mode: mustId('arcade-mode'),
  score: mustId('arcade-score'),
  streak: mustId('arcade-streak'),
  lives: mustId('arcade-lives'),
  round: mustId('arcade-round'),
  message: mustId('arcade-message'),
  startButton: /** @type {HTMLButtonElement} */ (mustId('start-btn')),
  restartButton: /** @type {HTMLButtonElement} */ (mustId('restart-btn')),
  leftTouchButton: /** @type {HTMLButtonElement} */ (mustId('arcade-left')),
  rightTouchButton: /** @type {HTMLButtonElement} */ (mustId('arcade-right')),
  livesChip: mustId('arcade-lives-chip'),
  bestScore: mustId('arcade-best-score'),
  bestStreak: mustId('arcade-best-streak'),
  card: mustId('arcade-card'),
  question: mustId('arcade-question'),
  label: mustId('arcade-label'),
  prompt: mustId('arcade-prompt'),
  feedback: mustId('arcade-feedback'),
  touch: mustId('arcade-touch'),
  actions: mustId('arcade-actions'),
  shell: mustId('arcade-shell'),
};

const panel = createExercisePanel('arcade-panel');

let progress = englishLatvianArcadeProgress.createDefault();
let saveSnapshot = null;

/** The game is held behind the instructions and while account progress is checked or chosen. */
const isHeld = () => elements.shell.hidden || elements.shell.inert || panel.isOpen();

function recordAnswer(isCorrect) {
  progress.attempts += 1;
  progress.correct += Number(isCorrect);
  progress.bestScore = Math.max(progress.bestScore, state.score);
  progress.bestStreak = Math.max(progress.bestStreak, state.streak);
  progress.lastPlayedAt = new Date().toISOString();
  saveSnapshot?.(progress);
}

const context = elements.canvas.getContext('2d');
if (!context) {
  throw new Error('2D context is not available for #lv-en-arcade-canvas');
}

const state = {
  mode: 'loading',
  entries:
    /** @type {Array<{id: string, en: string, lv: string, unit: string, tags: string[]}>} */ ([]),
  deck: /** @type {Array<{id: string, en: string, lv: string, unit: string, tags: string[]}>} */ ([]),
  deckCursor: 0,
  prompt: /** @type {{id: string, en: string, lv: string, unit: string, tags: string[]} | null} */ (
    null
  ),
  cards:
    /** @type {Array<{id: string, entryId: string, lv: string, isCorrect: boolean, x: number, y: number, width: number, height: number, speedY: number, minX: number, maxX: number, driftX: number}>} */ ([]),
  input: {
    left: false,
    right: false,
  },
  touchControl: {
    active: false,
    pointerId: null,
    targetX: null,
  },
  player: {
    x: 0,
    y: 0,
    width: 0,
    height: PLAYER_HEIGHT,
    velocityX: 0,
  },
  round: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  lives: INITIAL_LIVES,
  transitionSeconds: 0,
  message: 'Loading vocabulary...',
  isFullscreen: false,
  useExternalClock: false,
  lastTimestamp: 0,
  cardIdCounter: 0,
};

/** @param {'right' | 'wrong' | ''} [tone] Without a tone the text is a plain note. */
function setMessage(text, tone = '') {
  state.message = text;
  elements.message.textContent = text;
  if (tone) elements.feedback.dataset.tone = tone;
  else delete elements.feedback.dataset.tone;
}

const isRunning = () => state.mode === 'play' || state.mode === 'transition';
const canStart = () => state.mode === 'menu' || state.mode === 'gameover';

/** Translation keys of the state shown above the field. */
const MODE_LABELS = {
  loading: 'arcade.modeLoading',
  menu: 'arcade.modeReady',
  play: 'arcade.modePlaying',
  transition: 'arcade.modeNext',
  gameover: 'arcade.modeOver',
  error: 'arcade.modeError',
};

function updateHud() {
  elements.mode.textContent = t(MODE_LABELS[state.mode]);
  elements.score.textContent = String(state.score);
  elements.streak.textContent = String(state.streak);
  elements.lives.textContent = String(state.lives);
  elements.round.textContent = String(state.round);

  elements.livesChip.classList.toggle('ex-chip--warn', state.lives === 1);
  elements.bestScore.textContent = String(progress.bestScore);
  elements.bestStreak.textContent = String(progress.bestStreak);

  if (state.prompt) {
    elements.label.textContent = t('arcade.catchFor');
    elements.prompt.textContent = state.prompt.en;
  } else if (state.mode === 'gameover') {
    elements.label.textContent = t('arcade.modeOver');
    elements.prompt.textContent = t('arcade.finalScore', { score: state.score });
  } else {
    elements.label.textContent = 'Word Catcher';
    elements.prompt.textContent = t('arcade.catchTranslation');
  }

  const labels = {
    loading: 'common.loading',
    error: 'arcade.unavailable',
    gameover: 'common.playAgain',
  };
  elements.startButton.textContent = t(labels[state.mode] ?? 'arcade.startRound');
  elements.startButton.disabled = !canStart();
  elements.actions.hidden = isRunning();
  elements.touch.hidden = !isRunning();
  elements.restartButton.disabled = !isRunning();
}

async function fetchJson(pathname) {
  const response = await fetch(assetUrl(pathname), { cache: 'force-cache' });
  if (!response.ok) {
    throw new Error(`Failed to load ${pathname}: ${response.status}`);
  }
  return response.json();
}

async function loadVocabulary() {
  const index = await fetchJson(UNIT_INDEX_PATH);
  const units = Array.isArray(index?.units) ? index.units : [];
  if (!units.length) {
    throw new Error('Vocabulary index is empty.');
  }

  const payloads = await Promise.all(
    units.map(async (unit) => {
      const unitFile = typeof unit?.file === 'string' ? unit.file.trim() : '';
      if (!unitFile) return null;
      return fetchJson(`data/lv-en/${unitFile}`);
    }),
  );

  const entries = normalizeLvEnUnits(payloads.filter(Boolean));
  if (entries.length < OPTION_COUNT + 2) {
    throw new Error('Not enough English-Latvian pairs for gameplay.');
  }
  return entries;
}

function nextPrompt() {
  if (!state.entries.length) return null;
  if (!state.deck.length || state.deckCursor >= state.deck.length) {
    state.deck = shuffle(state.entries);
    state.deckCursor = 0;
  }
  const prompt = state.deck[state.deckCursor] || null;
  state.deckCursor += 1;
  return prompt;
}

/** One card per lane: two phrases never cover each other, so each can be caught on its own. */
function makeCards(options) {
  const laneWidth = field.width / Math.max(options.length, 1);
  const width = laneWidth - LANE_GAP * 2;
  const lanes = shuffle(options.map((_, index) => index));

  return options.map((option, idx) => {
    const minX = laneWidth * lanes[idx] + LANE_GAP / 2;
    const maxX = minX + LANE_GAP;
    const staggerY = field.height * (Math.random() * 0.2 + idx * 0.05);
    const speedFactor = 1 + state.round * 0.023 + Math.random() * 0.25 - 0.08;

    return {
      id: `card-${state.cardIdCounter++}`,
      entryId: option.entryId,
      lv: option.lv,
      isCorrect: Boolean(option.isCorrect),
      x: minX + Math.random() * LANE_GAP,
      y: -field.cardHeight - staggerY,
      width,
      height: field.cardHeight,
      speedY: cardBaseSpeed() * Math.max(0.8, speedFactor),
      minX,
      maxX,
      driftX: Math.random() * 16 - 8,
    };
  });
}

function beginRound() {
  const prompt = nextPrompt();
  if (!prompt) {
    state.mode = 'error';
    setMessage(t('arcade.noPrompt'), 'wrong');
    updateHud();
    return;
  }

  const round = buildRound(prompt, state.entries, Math.random, OPTION_COUNT);
  state.prompt = round.prompt;
  state.cards = makeCards(round.options);
  state.mode = 'play';
  updateHud();
}

function queueNextRound(message, tone) {
  if (state.lives <= 0) {
    state.mode = 'gameover';
    state.prompt = null;
    state.cards = [];
    state.player.velocityX = 0;
    setMessage(message, tone);
    updateHud();
    elements.prompt.focus({ preventScroll: true });
    revealInCard(elements.question);
    return;
  }

  state.mode = 'transition';
  state.transitionSeconds = ROUND_DELAY_SECONDS;
  state.cards = [];
  setMessage(message, tone);
  updateHud();
}

function resolveCatch(card) {
  const { en, lv } = state.prompt;
  if (card.isCorrect) {
    const bonus = Math.min(20, state.streak * 2);
    state.score += 10 + bonus;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.round += 1;
    recordAnswer(true);
    queueNextRound(t('arcade.caught', { en, lv }), 'right');
    return;
  }

  state.streak = 0;
  state.lives -= 1;
  state.round += 1;
  recordAnswer(false);
  queueNextRound(t('arcade.wrong', { card: card.lv, en, lv }), 'wrong');
}

function resolveMiss() {
  const { en, lv } = state.prompt;
  state.streak = 0;
  state.lives -= 1;
  state.round += 1;
  recordAnswer(false);
  queueNextRound(t('arcade.missed', { en, lv }), 'wrong');
}

function startGame() {
  if (!state.entries.length) return;
  state.mode = 'transition';
  state.round = 0;
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.lives = INITIAL_LIVES;
  state.cards = [];
  state.prompt = null;
  state.transitionSeconds = 0.2;
  fitField();
  state.player.x = (field.width - state.player.width) / 2;
  state.player.velocityX = 0;
  state.touchControl.active = false;
  state.touchControl.pointerId = null;
  state.touchControl.targetX = null;
  state.deck = shuffle(state.entries);
  state.deckCursor = 0;
  setMessage('');
  updateHud();
  // The Start button is gone now; keep the keyboard focus on the exercise.
  elements.prompt.focus({ preventScroll: true });
  revealInCard(elements.question);
}

function intersects(a, b) {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

function updatePlay(deltaSeconds) {
  if (state.touchControl.active && typeof state.touchControl.targetX === 'number') {
    const desired = clamp(state.touchControl.targetX, 0, field.width - state.player.width);
    const delta = desired - state.player.x;
    state.player.velocityX = clamp(delta * 10, -playerSpeed() * 1.25, playerSpeed() * 1.25);
    state.player.x = clamp(
      state.player.x + state.player.velocityX * deltaSeconds,
      0,
      field.width - state.player.width,
    );
  } else {
    const direction = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);
    state.player.velocityX = direction * playerSpeed();
    state.player.x = clamp(
      state.player.x + state.player.velocityX * deltaSeconds,
      0,
      field.width - state.player.width,
    );
  }

  const playerBox = {
    x: state.player.x,
    y: state.player.y,
    width: state.player.width,
    height: state.player.height,
  };

  for (const card of state.cards) {
    card.y += card.speedY * deltaSeconds;
    card.x = clamp(card.x + card.driftX * deltaSeconds, card.minX, card.maxX);
    if (card.x === card.minX || card.x === card.maxX) {
      card.driftX *= -1;
    }
  }

  for (const card of state.cards) {
    if (intersects(playerBox, card)) {
      resolveCatch(card);
      return;
    }
  }

  const missedCorrect = state.cards.some(
    (card) => card.isCorrect && card.y > field.height + card.height,
  );
  if (missedCorrect) {
    resolveMiss();
    return;
  }

  state.cards = state.cards.filter((card) => card.y <= field.height + card.height + 16);
}

function update(deltaSeconds) {
  if (isHeld()) return;
  if (state.mode === 'play') {
    updatePlay(deltaSeconds);
    return;
  }

  state.player.velocityX = 0;

  if (state.mode === 'transition') {
    state.transitionSeconds -= deltaSeconds;
    if (state.transitionSeconds <= 0) {
      beginRound();
    }
  }
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width * 0.5, height * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && ctx.measureText(next).width <= maxWidth) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

/** Shrink a long phrase until all of it fits: a cut-off ending would hide the answer. */
function drawPhrase(ctx, card) {
  const maxWidth = card.width - 12;
  let size = field.fontSize;
  let lines = [];
  for (; size >= 9; size -= 1) {
    ctx.font = `700 ${size}px "Source Sans 3", sans-serif`;
    lines = wrapText(ctx, card.lv, maxWidth);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth && lines.length * (size + 2) <= card.height - 8) break;
  }
  const top = card.y + card.height / 2 - ((lines.length - 1) * (size + 2)) / 2;
  lines.forEach((line, index) => {
    ctx.fillText(line, card.x + card.width / 2, top + index * (size + 2));
  });
}

function drawBackground() {
  const gradient = context.createLinearGradient(0, 0, 0, field.height);
  gradient.addColorStop(0, '#0d2032');
  gradient.addColorStop(1, '#132d45');
  context.fillStyle = gradient;
  context.fillRect(0, 0, field.width, field.height);

  context.fillStyle = '#205071';
  context.fillRect(0, field.height - FLOOR_HEIGHT, field.width, FLOOR_HEIGHT);

  context.strokeStyle = 'rgba(137, 191, 229, 0.22)';
  context.lineWidth = 2;
  for (let lane = 1; lane < OPTION_COUNT; lane += 1) {
    const x = (field.width / OPTION_COUNT) * lane;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, field.height - FLOOR_HEIGHT);
    context.stroke();
  }
}

function drawCards() {
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  for (const card of state.cards) {
    drawRoundedRect(context, card.x, card.y, card.width, card.height, 16);
    context.fillStyle = 'rgba(240, 250, 255, 0.95)';
    context.fill();
    context.strokeStyle = 'rgba(37, 82, 121, 0.62)';
    context.lineWidth = 2;
    context.stroke();

    context.fillStyle = '#11314a';
    drawPhrase(context, card);
  }

  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

function drawPlayer() {
  drawRoundedRect(
    context,
    state.player.x,
    state.player.y,
    state.player.width,
    state.player.height,
    12,
  );
  context.fillStyle = '#ffe083';
  context.fill();
  context.strokeStyle = '#b88711';
  context.lineWidth = 2;
  context.stroke();

  drawRoundedRect(
    context,
    state.player.x + 18,
    state.player.y - 12,
    state.player.width - 36,
    12,
    8,
  );
  context.fillStyle = '#f8c547';
  context.fill();
  context.strokeStyle = '#b88711';
  context.stroke();
}

function render() {
  context.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
  drawBackground();
  drawCards();
  drawPlayer();
}

/** Pick the field for the space at hand; a round in progress moves over in proportion. */
function fitField() {
  const { clientWidth } = elements.card;
  if (!clientWidth) return;
  const next = clientWidth < 520 ? NARROW_FIELD : WIDE_FIELD;
  if (next !== field || !state.player.width) {
    const scaleX = next.width / field.width;
    const scaleY = next.height / field.height;
    const laneWidth = next.width / OPTION_COUNT;
    state.cards.forEach((card) => {
      const lane = Math.floor(card.minX / (field.width / OPTION_COUNT));
      card.minX = laneWidth * lane + LANE_GAP / 2;
      card.maxX = card.minX + LANE_GAP;
      card.x = card.minX + LANE_GAP / 2;
      card.y *= scaleY;
      card.speedY *= scaleY;
      card.width = laneWidth - LANE_GAP * 2;
      card.height = next.cardHeight;
    });
    field = next;
    // Before the first fit the basket has no place yet, so it starts in the middle.
    state.player.x = state.player.width
      ? clamp(state.player.x * scaleX, 0, field.width - field.playerWidth)
      : (field.width - field.playerWidth) / 2;
    state.player.width = field.playerWidth;
    state.player.y = playerY();
    elements.canvas.width = field.width * CANVAS_SCALE;
    elements.canvas.height = field.height * CANVAS_SCALE;
  }
  render();
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await elements.card.requestFullscreen();
    }
  } catch (error) {
    console.warn('Fullscreen toggle failed', error);
  }
}

function clientXToWorldX(clientX) {
  const rect = elements.canvas.getBoundingClientRect();
  if (!rect.width) return field.width / 2;
  const ratioX = (clientX - rect.left) / rect.width;
  return clamp(ratioX * field.width, 0, field.width);
}

function updateTouchTarget(clientX) {
  const worldX = clientXToWorldX(clientX);
  state.touchControl.targetX = clamp(
    worldX - state.player.width / 2,
    0,
    field.width - state.player.width,
  );
  state.player.x = state.touchControl.targetX;
  state.player.velocityX = 0;
}

function beginTouchControl(pointerId, clientX) {
  state.touchControl.active = true;
  state.touchControl.pointerId = pointerId;
  updateTouchTarget(clientX);
}

function endTouchControl(pointerId = null) {
  if (pointerId !== null && state.touchControl.pointerId !== pointerId) {
    return;
  }
  state.touchControl.active = false;
  state.touchControl.pointerId = null;
  state.touchControl.targetX = null;
  state.player.velocityX = 0;
}

function stepWithExternalClock(ms) {
  state.useExternalClock = true;
  const totalMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const steps = Math.max(1, Math.round(totalMs / STEP_MS));
  const deltaMs = totalMs > 0 ? totalMs / steps : STEP_MS;
  for (let i = 0; i < steps; i += 1) {
    update(deltaMs / 1000);
  }
  render();
}

function renderGameToText() {
  const payload = {
    mode: state.mode,
    coordinateSystem: 'origin=(0,0) top-left; +x right; +y down; units=pixels',
    canvas: {
      width: field.width,
      height: field.height,
    },
    prompt: state.prompt
      ? {
          en: state.prompt.en,
          correctLv: state.prompt.lv,
          unit: state.prompt.unit,
        }
      : null,
    score: {
      points: state.score,
      streak: state.streak,
      bestStreak: state.bestStreak,
      lives: state.lives,
      round: state.round,
    },
    player: {
      x: Number(state.player.x.toFixed(2)),
      y: Number(state.player.y.toFixed(2)),
      width: state.player.width,
      height: state.player.height,
      velocityX: Number(state.player.velocityX.toFixed(2)),
    },
    cards: state.cards.map((card) => ({
      id: card.id,
      lv: card.lv,
      isCorrect: card.isCorrect,
      x: Number(card.x.toFixed(2)),
      y: Number(card.y.toFixed(2)),
      width: card.width,
      height: card.height,
      speedY: Number(card.speedY.toFixed(2)),
    })),
    controls: {
      leftPressed: state.input.left,
      rightPressed: state.input.right,
      touchActive: state.touchControl.active,
      touchTargetX:
        typeof state.touchControl.targetX === 'number'
          ? Number(state.touchControl.targetX.toFixed(2))
          : null,
      fullscreen: state.isFullscreen,
    },
    message: state.message,
  };

  return JSON.stringify(payload);
}

function handleKeyDown(event) {
  if (isHeld() || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target?.closest?.('dialog, input, textarea')) return;
  const key = event.key.toLowerCase();

  if (key === 'arrowleft' || key === 'a') {
    state.input.left = true;
    event.preventDefault();
  }

  if (key === 'arrowright' || key === 'd') {
    state.input.right = true;
    event.preventDefault();
  }

  if (key === ' ' || key === 'spacebar' || key === 'enter') {
    // Buttons and links keep their own Space and Enter.
    if (event.target?.closest?.('a, button')) return;
    if (canStart()) startGame();
    if (canStart() || isRunning()) event.preventDefault();
  }

  if (key === 'f') {
    toggleFullscreen();
    event.preventDefault();
  }

  if (key === 'r' && (isRunning() || state.mode === 'gameover')) {
    startGame();
    event.preventDefault();
  }
}

function handleKeyUp(event) {
  const key = event.key.toLowerCase();
  if (key === 'arrowleft' || key === 'a') {
    state.input.left = false;
  }
  if (key === 'arrowright' || key === 'd') {
    state.input.right = false;
  }
}

/** Adopt the owner's results and return to the start screen. */
function restore(saved) {
  progress = saved;
  Object.assign(state, {
    mode: 'menu',
    prompt: null,
    cards: [],
    round: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    lives: INITIAL_LIVES,
  });
  const best = saved.bestScore
    ? ` ${t('arcade.best', { score: saved.bestScore, streak: saved.bestStreak })}`
    : '';
  setMessage(t('arcade.phrases', { count: state.entries.length }) + best);
  updateHud();
  // The field is measured only after the sync layer has shown it again.
  queueMicrotask(fitField);
}

function loop(timestamp) {
  if (!state.lastTimestamp) {
    state.lastTimestamp = timestamp;
  }

  const deltaSeconds = Math.min(0.05, (timestamp - state.lastTimestamp) / 1000);
  state.lastTimestamp = timestamp;

  if (!state.useExternalClock) {
    update(deltaSeconds);
  }
  render();
  requestAnimationFrame(loop);
}

function bindEvents() {
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);

  elements.startButton.addEventListener('click', () => {
    if (canStart()) startGame();
  });

  elements.restartButton.addEventListener('click', () => {
    if (isRunning()) startGame();
  });

  elements.canvas.addEventListener('click', () => {
    if (canStart()) {
      startGame();
    }
  });

  elements.canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    if (canStart()) {
      startGame();
    }
    beginTouchControl(event.pointerId, event.clientX);
    if (elements.canvas.setPointerCapture) {
      try {
        elements.canvas.setPointerCapture(event.pointerId);
      } catch {
        // Some engines reject capture for synthetic or unsupported pointer ids.
      }
    }
    event.preventDefault();
  });

  elements.canvas.addEventListener('pointermove', (event) => {
    if (!state.touchControl.active || state.touchControl.pointerId !== event.pointerId) return;
    updateTouchTarget(event.clientX);
    event.preventDefault();
  });

  elements.canvas.addEventListener('pointerup', (event) => {
    endTouchControl(event.pointerId);
  });
  elements.canvas.addEventListener('pointercancel', (event) => {
    endTouchControl(event.pointerId);
  });
  elements.canvas.addEventListener('lostpointercapture', (event) => {
    endTouchControl(event.pointerId);
  });

  const bindTouchButton = (button, side) => {
    const setDirection = (isPressed) => {
      if (side === 'left') {
        state.input.left = isPressed;
      } else {
        state.input.right = isPressed;
      }
      if (isPressed) {
        endTouchControl();
      }
    };

    button.addEventListener('pointerdown', (event) => {
      setDirection(true);
      if (button.setPointerCapture) {
        try {
          button.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture failures on browsers with partial pointer support.
        }
      }
      event.preventDefault();
    });

    const release = () => {
      setDirection(false);
    };

    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('lostpointercapture', release);
  };

  bindTouchButton(elements.leftTouchButton, 'left');
  bindTouchButton(elements.rightTouchButton, 'right');

  if (!('PointerEvent' in window)) {
    const firstTouch = (event) => event.touches?.[0] || event.changedTouches?.[0] || null;

    elements.canvas.addEventListener(
      'touchstart',
      (event) => {
        const touch = firstTouch(event);
        if (!touch) return;
        if (canStart()) {
          startGame();
        }
        beginTouchControl(1, touch.clientX);
        event.preventDefault();
      },
      { passive: false },
    );

    elements.canvas.addEventListener(
      'touchmove',
      (event) => {
        if (!state.touchControl.active) return;
        const touch = firstTouch(event);
        if (!touch) return;
        updateTouchTarget(touch.clientX);
        event.preventDefault();
      },
      { passive: false },
    );

    const stopTouch = (event) => {
      endTouchControl();
      event.preventDefault();
    };
    elements.canvas.addEventListener('touchend', stopTouch, { passive: false });
    elements.canvas.addEventListener('touchcancel', stopTouch, { passive: false });

    const bindFallbackTouchButton = (button, side) => {
      const setDirection = (isPressed) => {
        if (side === 'left') {
          state.input.left = isPressed;
        } else {
          state.input.right = isPressed;
        }
      };

      button.addEventListener(
        'touchstart',
        (event) => {
          setDirection(true);
          endTouchControl();
          event.preventDefault();
        },
        { passive: false },
      );

      const release = (event) => {
        setDirection(false);
        event.preventDefault();
      };
      button.addEventListener('touchend', release, { passive: false });
      button.addEventListener('touchcancel', release, { passive: false });
    };

    bindFallbackTouchButton(elements.leftTouchButton, 'left');
    bindFallbackTouchButton(elements.rightTouchButton, 'right');
  }

  window.addEventListener('resize', fitField);

  document.addEventListener('fullscreenchange', () => {
    state.isFullscreen = Boolean(document.fullscreenElement);
    fitField();
  });
}

async function init() {
  try {
    updateHud();
    fitField();
    bindEvents();

    state.entries = await loadVocabulary();
    state.mode = 'menu';
    setMessage(t('arcade.phrases', { count: state.entries.length }));
    updateHud();

    window.render_game_to_text = renderGameToText;
    window.advanceTime = (ms) => {
      stepWithExternalClock(ms);
    };

    saveSnapshot = connectExerciseProgress('english-latvian-arcade', {
      status: mustId('arcade-sync-status'),
      dialog: mustId('arcade-sync-dialog'),
      compare: mustId('arcade-sync-compare'),
      getScreen: () => elements.shell,
      beforeCheck: panel.close,
      restore,
      describeConflict: (local, cloud) =>
        t('sync.compareBest', { local: local.bestScore, cloud: cloud.bestScore }),
    });
    requestAnimationFrame(loop);
  } catch (error) {
    elements.shell.hidden = false;
    mustId('arcade-sync-status').hidden = true;
    state.mode = 'error';
    setMessage(t('common.loadError'), 'wrong');
    updateHud();
    showFatalError(error);
  }
}

await loadLanguage();
protectRound(isRunning);
init();
