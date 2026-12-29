/**
 * homepage.js — Fills the home page: recent exercises, the exercise list and its filter.
 * Names and links come from the exercise registry; home-catalogue.js adds the card details.
 */
import { loadCloudProgressSummary } from '../src/lib/cloud-progress.js';
import { getCurrentUser, onAuthChange, reconcileAccount } from '../src/lib/email-auth.js';
import { EXERCISES } from '../src/lib/exercise-registry.js';
import { mostRecent, readCloudExercises, readLocalExercises } from '../src/lib/recent-exercises.js';
import { CATEGORIES, HOME_CATALOGUE } from './home-catalogue.js';

const RECENT_LIMIT = 3;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function buildThumb({ image, hue }) {
  if (!image) return element('span', 'dp-game-card__thumb dp-game-card__thumb--icon', '⚔️');
  const thumb = /** @type {HTMLImageElement} */ (element('img', 'dp-game-card__thumb'));
  thumb.loading = 'lazy';
  thumb.width = 96;
  thumb.height = 96;
  thumb.alt = '';
  if (hue) thumb.style.filter = `hue-rotate(${hue}deg)`;
  thumb.src = `assets/previews/thumbs/${image}.webp`;
  return thumb;
}

function buildCard(exercise, desc, meta) {
  const details = HOME_CATALOGUE[exercise.id];
  const item = element('li', 'dp-game-card-wrap');
  item.dataset.category = details.category;
  const link = element('a', 'dp-game-card');
  link.href = exercise.href;
  const thumb = buildThumb(details);
  thumb.setAttribute('aria-hidden', 'true');
  const body = element('span', 'dp-game-card__body');
  body.append(
    element('span', 'dp-game-card__title', exercise.title),
    element('span', 'dp-game-card__desc', desc),
    element('span', 'dp-game-card__meta', meta),
  );
  link.append(thumb, body);
  item.append(link);
  return item;
}

function renderExercises() {
  document.getElementById('gamesGrid').replaceChildren(
    ...Object.keys(CATEGORIES).flatMap((category) =>
      EXERCISES.filter(({ id }) => HOME_CATALOGUE[id].category === category).map((exercise) => {
        const { desc, minutes } = HOME_CATALOGUE[exercise.id];
        return buildCard(exercise, desc, `${CATEGORIES[category]} · ${minutes} min`);
      }),
    ),
  );
}

function initFilters() {
  const live = document.querySelector('.dp-sr-live');
  const cards = [...document.querySelectorAll('#gamesGrid .dp-game-card-wrap')];
  const buttons = Object.entries({ all: 'All', ...CATEGORIES }).map(([filter, label]) => {
    const button = element('button', 'dp-filter-btn', label);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(filter === 'all'));
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      for (const card of cards) card.hidden = filter !== 'all' && card.dataset.category !== filter;
      const count = cards.filter((card) => !card.hidden).length;
      live.textContent = `${label}: ${count} ${count === 1 ? 'exercise' : 'exercises'}`;
    });
    return button;
  });
  document.getElementById('gameFilters').replaceChildren(...buttons);
}

function describeLastPlayed(time) {
  if (time === null) return 'In progress';
  const startOfDay = (value) => new Date(value).setHours(0, 0, 0, 0);
  // Rounding absorbs the hour that a daylight-saving change adds or removes.
  const days = Math.round((startOfDay(Date.now()) - startOfDay(time)) / 86_400_000);
  if (days <= 0) return 'Last played today';
  if (days < 7)
    return `Last played ${new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-days, 'day')}`;
  return `Last played ${new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(time)}`;
}

/** Show the learner's latest exercises; a first-time visitor sees the starting point instead. */
function initRecent() {
  const section = document.getElementById('continue');
  const list = document.getElementById('continueList');
  const start = document.getElementById('hero-start');
  let request;

  function show(entries) {
    const recent = mostRecent(entries, RECENT_LIMIT);
    section.hidden = recent.length === 0;
    start.hidden = recent.length > 0;
    list.replaceChildren(
      ...recent.map(({ exercise, lastPlayed }) => {
        const card = buildCard(exercise, describeLastPlayed(lastPlayed), 'Continue');
        return card;
      }),
    );
  }

  async function refresh() {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const session = await getCurrentUser();
    if (signal.aborted) return;
    // One owner's activity must never appear while another, or nobody, is confirmed.
    if (session.status === 'reauth') return show([]);
    const owner = session.user?.userId ?? null;
    const local = readLocalExercises(owner, window.localStorage);
    show(local);
    if (session.status !== 'authenticated') return;
    const result = await loadCloudProgressSummary({ userId: owner, signal });
    if (signal.aborted || result.status !== 'ok') return;
    show([...local, ...readCloudExercises(result.exercises)]);
  }

  onAuthChange(() => {
    show([]);
    void refresh();
  });
  window.addEventListener('pagehide', (event) => {
    request?.abort();
    if (event.persisted) show([]);
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    reconcileAccount();
    void refresh();
  });
  void refresh();
}

renderExercises();
initFilters();
initRecent();
