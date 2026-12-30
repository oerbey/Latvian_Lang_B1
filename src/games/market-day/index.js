/**
 * Tirgus diena — screen flow of a shopping trip.
 *
 * Every thing on the list takes three steps: find the cheaper seller, order, pay. A trip is not
 * resumed after a reload, but each answer is saved for its product.
 */
import { recordAnswer } from '../../lib/answer-stats.js';
import { mustId } from '../../lib/dom.js';
import { connectExerciseProgress } from '../../lib/exercise-progress-sync.js';
import { createExercisePanel, revealInCard } from '../../lib/exercise-screen.js';
import {
  getLanguage,
  getTranslationLanguage,
  loadLanguage,
  protectRound,
  t,
} from '../../lib/i18n.js';
import { hideLoading, showLoading } from '../../lib/loading.js';
import { assetUrl } from '../../lib/paths.js';
import { marketDayProgress } from '../../lib/progress/market-day.js';
import {
  amountLabel,
  buildOrderChoices,
  buildPayChoices,
  buildPhrases,
  buildRound,
  costOf,
  FULL_BASKET_BONUS,
  LIST_SIZE,
  POINTS,
  pricedThing,
  priceWords,
  PRODUCTS_PATH,
  STEPS,
} from './logic.js';

const GAME_ID = 'market-day';
const SELLERS = ['👩‍🌾', '👨‍🌾'];

const root = mustId('md-root');
const screens = {
  start: /** @type {HTMLElement} */ (root.querySelector('[data-screen="start"]')),
  play: /** @type {HTMLElement} */ (root.querySelector('[data-screen="play"]')),
  summary: /** @type {HTMLElement} */ (root.querySelector('[data-screen="summary"]')),
};
const button = (id) => /** @type {HTMLButtonElement} */ (mustId(id));
const els = {
  error: mustId('md-error'),
  start: button('md-start'),
  purchase: mustId('md-purchase'),
  points: mustId('md-points'),
  purse: mustId('md-purse'),
  progress: /** @type {HTMLProgressElement} */ (mustId('md-progress')),
  list: mustId('md-list'),
  ask: mustId('md-ask'),
  product: mustId('md-product'),
  translation: mustId('md-translation'),
  speech: mustId('md-speech'),
  choices: mustId('md-choices'),
  feedback: mustId('md-feedback'),
  feedbackTitle: mustId('md-feedback-title'),
  feedbackText: mustId('md-feedback-text'),
  next: button('md-next'),
  quit: button('md-quit'),
};

const state = {
  /** @type {any} */
  progress: marketDayProgress.createDefault(),
  products: [],
  screen: 'start',
  /** @type {any} the open trip: its list, money, points and current step */
  trip: null,
  answered: false,
};
let saveProgress;

const panel = createExercisePanel('md-panel', { onOpen: renderTotals });
const moneyFormat = () =>
  new Intl.NumberFormat(getLanguage(), { style: 'currency', currency: 'EUR' });
const money = (cents) => moneyFormat().format(cents / 100);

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
  for (const node of document.querySelectorAll('#md-panel [data-language]'))
    node.setAttribute(
      'aria-pressed',
      String(/** @type {HTMLElement} */ (node).dataset.language === state.progress.language),
    );
}

function renderTotals() {
  const { bestScore, accuracy } = marketDayProgress.summarize(state.progress);
  mustId('md-best').textContent = String(bestScore);
  mustId('md-accuracy').textContent = `${accuracy ?? 0}%`;
}

const translate = (product) => product[state.progress.language];

/* ---------- A step ---------- */

const currentItem = () => state.trip.items[state.trip.index];

function describeItem({ product, amount }) {
  return `${product.emoji} ${product.name} · ${amountLabel(product, amount)}`;
}

function renderHud() {
  const { items, index, step, points, left } = state.trip;
  els.purchase.textContent = t('marketDay.purchase', { current: index + 1, total: items.length });
  els.points.textContent = t('marketDay.points', { points });
  els.purse.textContent = t('marketDay.purse', { money: money(left) });
  els.progress.max = items.length * STEPS.length;
  els.progress.value = index * STEPS.length + step + Number(state.answered);
  els.list.replaceChildren(
    ...items.map((item, position) => {
      const entry = document.createElement('li');
      const name = document.createElement('span');
      entry.textContent = item.product.emoji;
      name.className = 'visually-hidden';
      name.lang = 'lv';
      name.textContent = item.product.name;
      entry.append(name);
      if (item.outcome) entry.dataset.state = item.outcome;
      if (position === index) entry.setAttribute('aria-current', 'step');
      return entry;
    }),
  );
}

function renderStep() {
  state.answered = false;
  const item = currentItem();
  els.product.textContent = describeItem(item);
  els.translation.textContent = translate(item.product);
  els.translation.lang = state.progress.language;
  els.speech.hidden = true;
  els.feedback.dataset.tone = '';
  els.feedbackTitle.textContent = '';
  els.feedbackText.textContent = '';
  els.next.disabled = true;
  els.choices.classList.toggle('md-stalls', STEPS[state.trip.step] === 'stall');
  renderHud();
  ({ stall: renderStalls, order: renderOrder, pay: renderPay })[STEPS[state.trip.step]](item);
  els.product.focus({ preventScroll: true });
  revealInCard(els.product.parentElement);
}

function addChoice(label, correct, onChoose) {
  const choice = document.createElement('button');
  choice.type = 'button';
  choice.className = 'ex-choice';
  choice.append(label);
  choice.dataset.key = String(els.choices.childElementCount + 1);
  choice.dataset.correct = String(correct);
  choice.addEventListener('click', () => {
    if (state.answered || root.inert) return;
    markChoices(choice);
    onChoose();
  });
  els.choices.append(choice);
  return choice;
}

function markChoices(chosen) {
  for (const choice of els.choices.querySelectorAll('button')) {
    choice.disabled = true;
    if (choice.dataset.correct === 'true') choice.classList.add('is-correct');
    else if (choice === chosen) choice.classList.add('is-wrong');
  }
}

function renderStalls({ product, prices }) {
  els.ask.textContent = t('marketDay.askStall');
  els.choices.replaceChildren();
  prices.forEach((price, position) => {
    const label = document.createDocumentFragment();
    const roof = document.createElement('span');
    const seller = document.createElement('span');
    const speech = document.createElement('span');
    roof.className = 'md-stall__roof';
    seller.className = 'md-stall__seller';
    seller.setAttribute('aria-hidden', 'true');
    seller.textContent = SELLERS[position];
    speech.textContent = `${pricedThing(product)} maksā ${priceWords(price, 'object')}.`;
    label.append(roof, seller, speech);
    addChoice(label, price === Math.min(...prices), () => chooseStall(price)).classList.add(
      'md-stall',
    );
  });
}

function chooseStall(price) {
  const item = currentItem();
  const cheap = Math.min(...item.prices);
  const correct = price === cheap;
  const cost = costOf(price, item.amount);
  item.cost = cost;
  const lesson = t(correct ? 'marketDay.stallRight' : 'marketDay.stallWrong', {
    cheap: money(cheap),
    dear: money(Math.max(...item.prices)),
  });
  if (cost <= state.trip.left) return finishStep(correct, lesson);
  item.outcome = 'missed';
  const broke = t('marketDay.broke', { cost: money(cost), money: money(state.trip.left) });
  return finishStep(correct, `${lesson} ${broke}`);
}

function renderOrder({ product, amount }) {
  els.ask.textContent = t('marketDay.askOrder');
  const gap = document.createElement('span');
  gap.className = 'ex-gap';
  gap.textContent = '…';
  els.speech.replaceChildren('Dodiet, lūdzu, ', gap, '!');
  els.speech.hidden = false;
  els.choices.replaceChildren();
  const { answer } = buildPhrases(product, amount);
  for (const { text, rule, correct } of buildOrderChoices(product, amount))
    addChoice(text, correct, () => {
      // The sentence always ends up right, so it is never shown as a mistake.
      gap.textContent = answer;
      gap.classList.add('is-correct');
      const form = rule === 'genitive' ? product.genitive : answer;
      finishStep(correct, t(`marketDay.${rule}`, { form }));
    });
}

function renderPay({ cost }) {
  els.ask.textContent = t('marketDay.askPay');
  const words = priceWords(cost, 'subject');
  els.speech.replaceChildren(`Kopā ${words}, lūdzu.`);
  els.speech.hidden = false;
  els.choices.replaceChildren();
  for (const sum of buildPayChoices(cost))
    addChoice(money(sum), sum === cost, () => {
      const correct = sum === cost;
      state.trip.left -= cost;
      currentItem().outcome = 'bought';
      finishStep(
        correct,
        t(correct ? 'marketDay.payRight' : 'marketDay.payWrong', { words, total: money(cost) }),
      );
    });
}

function finishStep(correct, text) {
  state.answered = true;
  if (correct) state.trip.points += POINTS;
  const now = Date.now();
  update({
    stats: recordAnswer(state.progress.stats, currentItem().product.id, correct, now),
    lastPlayedAt: new Date(now).toISOString(),
  });
  renderHud();
  els.feedback.dataset.tone = correct && currentItem().outcome !== 'missed' ? 'right' : 'wrong';
  els.feedbackTitle.textContent = t(correct ? 'common.correct' : 'common.notQuite');
  els.feedbackText.textContent = text;
  els.next.textContent = t(isLastStep() ? 'common.finish' : 'common.next');
  els.next.disabled = false;
  els.next.focus({ preventScroll: true });
  revealInCard(els.feedback);
}

/* ---------- The trip ---------- */

const isLastStep = () =>
  Boolean(currentItem().outcome) && state.trip.index === state.trip.items.length - 1;

function startTrip() {
  const { items, budget } = buildRound(state.products, state.progress.stats);
  state.trip = { items, left: budget, index: 0, step: 0, points: 0 };
  showScreen('play');
  renderStep();
}

function goOn() {
  if (state.screen !== 'play' || !state.answered || root.inert) return;
  if (isLastStep()) return finishTrip();
  if (currentItem().outcome) {
    state.trip.index += 1;
    state.trip.step = 0;
  } else state.trip.step += 1;
  return renderStep();
}

function finishTrip() {
  const { items, left } = state.trip;
  const full = items.every(({ outcome }) => outcome === 'bought');
  if (full) state.trip.points += FULL_BASKET_BONUS;
  const { points } = state.trip;
  update({ bestScore: Math.max(state.progress.bestScore, points) });
  mustId('md-summary-title').textContent = t(full ? 'marketDay.endFull' : 'marketDay.endPart');
  mustId('md-summary-message').textContent = t('marketDay.endMoney', { money: money(left) });
  mustId('md-summary-points').textContent = String(points);
  mustId('md-summary-best').textContent = String(state.progress.bestScore);
  mustId('md-summary-money').textContent = money(left);
  mustId('md-basket').replaceChildren(
    ...items.map(({ product, amount, outcome }) => {
      const entry = document.createElement('li');
      const emoji = document.createElement('span');
      const phrase = document.createElement('strong');
      const result = document.createElement('small');
      entry.dataset.state = outcome;
      emoji.textContent = product.emoji;
      emoji.setAttribute('aria-hidden', 'true');
      phrase.lang = 'lv';
      phrase.textContent = buildPhrases(product, amount).answer;
      result.textContent = t(`marketDay.${outcome}`);
      entry.append(emoji, phrase, result);
      return entry;
    }),
  );
  showScreen('summary');
  focusTitle();
}

function leaveTrip() {
  state.trip = null;
  showScreen('start');
  focusTitle();
}

/* ---------- Saving and input ---------- */

function update(changes) {
  state.progress = { ...state.progress, ...changes };
  saveProgress(state.progress);
}

function restore(data) {
  const progress = data ?? marketDayProgress.createDefault();
  state.progress = { ...progress, language: getTranslationLanguage(progress.language) };
  state.trip = null;
  renderSettings();
  renderTotals();
  showScreen('start');
}

function setLanguage(language) {
  update({ language });
  renderSettings();
  if (state.screen !== 'play') return;
  els.translation.textContent = translate(currentItem().product);
  els.translation.lang = language;
}

function resetProgress() {
  if (!window.confirm(t('common.confirmClear'))) return;
  update({ ...marketDayProgress.createDefault(), language: state.progress.language });
  panel.close();
  leaveTrip();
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
  const choice = els.choices.querySelector(`button[data-key="${CSS.escape(event.key)}"]:enabled`);
  if (!choice) return;
  event.preventDefault();
  /** @type {HTMLButtonElement} */ (choice).click();
}

function bindControls() {
  els.start.addEventListener('click', startTrip);
  els.next.addEventListener('click', goOn);
  els.quit.addEventListener('click', leaveTrip);
  mustId('md-replay').addEventListener('click', startTrip);
  mustId('md-home').addEventListener('click', leaveTrip);
  mustId('md-reset').addEventListener('click', resetProgress);
  mustId('md-bonus').textContent = t('marketDay.bonus', { points: FULL_BASKET_BONUS });
  for (const node of document.querySelectorAll('#md-panel [data-language]'))
    node.addEventListener('click', () =>
      setLanguage(/** @type {HTMLElement} */ (node).dataset.language),
    );
  document.addEventListener('keydown', handleKeydown);
  protectRound(() => state.screen === 'play');
}

window.render_game_to_text = () => {
  const { trip } = state;
  const item = state.screen === 'play' ? currentItem() : null;
  return JSON.stringify({
    screen: root.hidden ? 'checking' : state.screen,
    step: item ? STEPS[trip.step] : null,
    product: item?.product.id ?? null,
    prices: item?.prices ?? null,
    left: trip?.left ?? null,
    points: trip?.points ?? 0,
  });
};

async function init() {
  await loadLanguage();
  bindControls();
  showLoading(t('common.loadingExercise'));
  try {
    const response = await fetch(assetUrl(PRODUCTS_PATH));
    if (!response.ok) throw new Error(`Failed to load ${PRODUCTS_PATH}: ${response.status}`);
    state.products = await response.json();
    if (state.products.length < LIST_SIZE) throw new Error('The product list is too short.');
    els.start.disabled = false;
    saveProgress = connectExerciseProgress(GAME_ID, {
      status: mustId('md-sync-status'),
      dialog: mustId('md-sync-dialog'),
      compare: mustId('md-sync-comparison'),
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
