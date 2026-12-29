/**
 * @file travel-tracker/ui.js
 * Drawing for the Travel Tracker game: the map with its bus and route, the sentence with its
 * gap, the answers, the feedback and the score line. index.js decides what happens when.
 */

import { seededShuffle } from './utils.js';
import { sanitizeText } from '../../lib/sanitize.js';
import { revealInCard } from '../../lib/exercise-screen.js';
import { formatNumber } from '../../lib/i18n-format.js';
import { getCurrentLevel, getCurrentRoute, getProgressPosition } from './state.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GAP = '____';
const BUS_ANIMATION_MS = 1100;

export function normalizeAnswer(str) {
  return sanitizeText(str).toLocaleLowerCase('lv-LV');
}

/** Three right in a row double the points, six triple them. */
export function getMultiplier(streak) {
  if (streak >= 6) return 3;
  if (streak >= 3) return 2;
  return 1;
}

/**
 * The verb for each gap once the route is done. A sentence with two gaps takes its answers in
 * order; with one gap, the learner's own right answer stays.
 */
export function filledGaps(route, answer) {
  const count = route.gap.split(GAP).length - 1;
  return count > 1 ? route.answers.slice(0, count) : [answer];
}

/**
 * Name the two stops below their cities, clear of the bus, and away from each other so that
 * neighbouring cities never print over one another. Near an edge a name turns inwards.
 */
export function placeStopLabels(from, to, viewBox) {
  const label = (point, preferLeft) => {
    const nearLeft = point.x < viewBox.width * 0.3;
    const nearRight = point.x > viewBox.width * 0.7;
    const left = nearRight || (preferLeft && !nearLeft);
    return { x: point.x + (left ? 6 : -6), y: point.y + 28, anchor: left ? 'end' : 'start' };
  };
  return [label(from, from.x < to.x), label(to, to.x < from.x)];
}

export function createUI({ selectors, state, getStrings, getMap }) {
  let animationId = null;

  // ---------- Map ----------

  function moveBusTo(point) {
    const { viewBox } = getMap();
    selectors.bus.style.left = `${(point.x / viewBox.width) * 100}%`;
    selectors.bus.style.top = `${(point.y / viewBox.height) * 100}%`;
    selectors.bus.classList.remove('travel-map__bus--hidden');
  }

  function cancelAnimation() {
    if (animationId !== null) cancelAnimationFrame(animationId);
    animationId = null;
  }

  function animateBus(from, to) {
    cancelAnimation();
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      moveBusTo(to);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const elapsed = Math.min(1, (now - start) / BUS_ANIMATION_MS);
      const eased = elapsed < 0.5 ? 2 * elapsed * elapsed : -1 + (4 - 2 * elapsed) * elapsed;
      moveBusTo({ x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased });
      animationId = elapsed < 1 ? requestAnimationFrame(step) : null;
    };
    animationId = requestAnimationFrame(step);
  }

  function drawRoute(route, { completed = false } = {}) {
    const { overlaySvg, cityCoords, viewBox } = getMap();
    overlaySvg.replaceChildren();
    const from = cityCoords.get(route?.from);
    const to = cityCoords.get(route?.to);
    selectors.mapInner.querySelectorAll('text').forEach((label) => {
      // The two stops get larger names below, so their small ones would only repeat them.
      const isStop = [route?.from, route?.to].includes(label.textContent.trim());
      label.classList.toggle('is-stop', isStop);
    });
    if (!from || !to) return;
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', from.x);
    line.setAttribute('y1', from.y);
    line.setAttribute('x2', to.x);
    line.setAttribute('y2', to.y);
    line.classList.toggle('is-completed', completed);
    overlaySvg.append(line);
    const names = route.from === route.to ? [route.from] : [route.from, route.to];
    const places = placeStopLabels(from, to, viewBox);
    names.forEach((name, index) => {
      const { x, y, anchor } = places[index];
      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('x', String(x));
      text.setAttribute('y', String(y));
      text.setAttribute('text-anchor', anchor);
      text.textContent = name;
      overlaySvg.append(text);
    });
  }

  // ---------- Score line ----------

  function updateScoreboard() {
    const strings = getStrings();
    const { current, total } = getProgressPosition(state);
    const multiplier = getMultiplier(state.streak);
    selectors.round.textContent = `${strings.route} ${current}/${total}`;
    selectors.progress.max = Math.max(1, total);
    selectors.progress.value = Math.max(0, current - Number(!state.routeCompleted));
    selectors.score.querySelector('strong').textContent = formatNumber(state.score);
    selectors.streak.querySelector('strong').textContent = formatNumber(state.streak);
    selectors.multiplier.hidden = multiplier === 1;
    selectors.multiplier.textContent = `×${multiplier}`;
  }

  // ---------- Question and answers ----------

  function showSentence(route) {
    if (!route) {
      selectors.routeMeta.textContent = '';
      selectors.gap.textContent = getStrings().noQuestion;
      return;
    }
    const trip = route.from === route.to ? route.from : `${route.from} → ${route.to}`;
    selectors.routeMeta.textContent = `${getCurrentLevel(state).title} • ${trip}`;
    const parts = route.gap.split(GAP);
    selectors.gap.replaceChildren(
      ...parts.flatMap((part, index) => {
        if (index === 0) return [part];
        const gap = document.createElement('span');
        gap.className = 'ex-gap';
        gap.textContent = GAP;
        return [gap, part];
      }),
    );
  }

  function showChoices(route, onChoose) {
    const options = new Set([...(route?.answers ?? []), ...(route?.distractors ?? [])]);
    selectors.choices.replaceChildren(
      ...seededShuffle([...options]).map((option, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ex-choice';
        button.dataset.key = String(index + 1);
        button.dataset.value = option;
        button.textContent = option;
        button.addEventListener('click', () => onChoose(option));
        return button;
      }),
    );
  }

  const choiceFor = (answer) =>
    Array.from(selectors.choices.children).find(
      (button) => normalizeAnswer(button.dataset.value) === normalizeAnswer(answer),
    );

  /** Take a wrong form out of play; the keyboard moves on to the next one that is left. */
  function rejectChoice(answer) {
    const button = choiceFor(answer);
    if (!button) return;
    const hadFocus = document.activeElement === button;
    button.classList.add('is-wrong');
    button.disabled = true;
    if (hadFocus) selectors.choices.querySelector('button:enabled')?.focus({ preventScroll: true });
  }

  function completeRoute(route, answer) {
    const forms = filledGaps(route, answer);
    selectors.gap.querySelectorAll('.ex-gap').forEach((gap, index) => {
      gap.textContent = forms[index];
      gap.classList.add('is-correct');
    });
    selectors.choices.querySelectorAll('button').forEach((button) => {
      button.disabled = true;
      button.classList.toggle('is-correct', route.answers.includes(button.dataset.value));
    });
    drawRoute(route, { completed: true });
  }

  // ---------- Feedback and controls ----------

  /** @param {{ title: string, detail?: string, tone?: '' | 'right' | 'wrong' }} feedback */
  function showFeedback({ title, detail = '', tone = '' }) {
    selectors.feedback.dataset.tone = tone;
    selectors.feedbackTitle.textContent = title;
    selectors.hint.textContent = detail;
    if (title) revealInCard(selectors.feedback);
  }

  function updateControls() {
    const answering = state.started && !state.routeCompleted && Boolean(getCurrentRoute(state));
    selectors.input.disabled = !answering;
    selectors.check.disabled = !answering || normalizeAnswer(selectors.input.value) === '';
    selectors.next.disabled = !state.started || !state.routeCompleted;
    selectors.restart.disabled = !state.started;
  }

  function showScreen({ focus }) {
    selectors.startScreen.hidden = state.started;
    selectors.playScreen.hidden = !state.started;
    if (!focus) return;
    selectors.gap.focus({ preventScroll: true });
    revealInCard(selectors.gap.parentElement);
  }

  return {
    animateBus,
    cancelAnimation,
    completeRoute,
    drawRoute,
    moveBusTo,
    rejectChoice,
    showChoices,
    showFeedback,
    showScreen,
    showSentence,
    updateControls,
    updateScoreboard,
  };
}
