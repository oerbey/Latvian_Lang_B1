/**
 * homepage.js — Fills the home page: today's review, recent exercises, the exercise list and its
 * filter. Names and links come from the exercise registry; home-catalogue.js adds the card details.
 */
import { loadCloudProgressSummary } from '../src/lib/cloud-progress.js';
import { daysBetween, suggestReview } from '../src/lib/daily-review.js';
import { getCurrentUser, onAuthChange, reconcileAccount } from '../src/lib/email-auth.js';
import { EXERCISES, getExercise } from '../src/lib/exercise-registry.js';
import { getLanguage, loadLanguage, t } from '../src/lib/i18n.js';
import { readLocalSource, toDay } from '../src/lib/review-memory.js';
import { mostRecent, readCloudExercises, readLocalExercises } from '../src/lib/recent-exercises.js';
import { CATEGORIES, FAMILIES, HOME_CATALOGUE } from './home-catalogue.js';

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

/** Versions of one exercise in a single card, each with its own link. */
function buildFamilyCard({ title, ids }) {
  const { category } = HOME_CATALOGUE[ids[0]];
  const item = element('li', 'dp-game-card-wrap');
  item.dataset.category = category;
  item.dataset.exercises = String(ids.length);
  const card = element('div', 'dp-game-card dp-game-card--family');
  const heading = element('h3', 'dp-game-card__title', title);
  const versions = element('ul', 'dp-versions');
  versions.setAttribute('role', 'list');
  versions.setAttribute('aria-label', `${title}: ${t('home.versions')}`);
  versions.append(
    ...ids.map((id) => {
      const exercise = getExercise(id);
      const link = element('a', 'dp-version');
      link.href = exercise.href;
      link.append(
        element('span', 'dp-version__name', exercise.title),
        element('span', 'dp-version__desc', t(`home.about.${id}`)),
      );
      const version = document.createElement('li');
      version.append(link);
      return version;
    }),
  );
  const thumb = buildThumb(HOME_CATALOGUE[ids[0]]);
  thumb.setAttribute('aria-hidden', 'true');
  const head = element('div', 'dp-game-card__head');
  head.append(
    heading,
    element(
      'span',
      'dp-game-card__meta',
      `${t(`home.${category}`)} · ${t('home.versions')}: ${ids.length}`,
    ),
  );
  card.append(thumb, head, versions);
  item.append(card);
  return item;
}

function buildExerciseCard(exercise) {
  const { category, minutes } = HOME_CATALOGUE[exercise.id];
  return buildCard(
    exercise,
    t(`home.about.${exercise.id}`),
    t('home.minutes', { category: t(`home.${category}`), minutes }),
  );
}

function renderExercises() {
  const grouped = new Set(FAMILIES.flatMap(({ ids }) => ids));
  const cards = EXERCISES.filter(({ id }) => !grouped.has(id)).map(buildExerciseCard);
  document.getElementById('gamesGrid').replaceChildren(
    // The taller cards share the first row, so no small card is stretched beside them.
    ...FAMILIES.map(buildFamilyCard),
    ...CATEGORIES.flatMap((category) =>
      cards.filter(({ dataset }) => dataset.category === category),
    ),
  );
}

function initFilters() {
  const live = document.querySelector('.dp-sr-live');
  const cards = [...document.querySelectorAll('#gamesGrid .dp-game-card-wrap')];
  const buttons = ['all', ...CATEGORIES].map((filter) => {
    const label = t(`home.${filter}`);
    const button = element('button', 'dp-filter-btn', label);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(filter === 'all'));
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      for (const card of cards) card.hidden = filter !== 'all' && card.dataset.category !== filter;
      const count = cards
        .filter((card) => !card.hidden)
        .reduce((total, card) => total + Number(card.dataset.exercises ?? 1), 0);
      live.textContent = t('home.filtered', { category: label, count });
    });
    return button;
  });
  document.getElementById('gameFilters').replaceChildren(...buttons);
}

function describeLastPlayed(time) {
  if (time === null) return t('home.inProgress');
  const days = Math.max(0, daysBetween(time, Date.now()));
  const when =
    days < 7
      ? new Intl.RelativeTimeFormat(getLanguage(), { numeric: 'auto' }).format(-days, 'day')
      : new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium' }).format(time);
  return t('home.lastPlayed', { when });
}

/** The ten questions of the day: not begun, begun or finished in this browser. */
function buildDailyCard(owner) {
  const saved = readLocalSource('daily-review', owner, window.localStorage);
  const today = toDay(Date.now());
  let text = 'dailyReady';
  let action = 'reviewAction';
  if (saved?.checkpoint?.day === today) {
    text = 'dailyOpen';
    action = 'continue';
  } else if (saved?.finishedDay === today) text = 'dailyDone';
  return buildCard(getExercise('daily-review'), t(`home.${text}`), t(`home.${action}`));
}

const REVIEW_TEXTS = {
  due: ({ value }) => t('home.reviewDue', { count: value }),
  missed: ({ value }) => t('home.reviewMissed', { count: value }),
  weak: ({ value }) => t('home.reviewWeak', { percent: value }),
  old: ({ value }) => t('home.reviewOld', { count: value }),
};

/**
 * Show the daily review, an exercise worth repeating and the learner's latest exercises; a
 * first-time visitor sees the starting point instead.
 */
function initRecent() {
  const reviewSection = document.getElementById('review');
  const reviewList = document.getElementById('reviewList');
  const section = document.getElementById('continue');
  const list = document.getElementById('continueList');
  const start = document.getElementById('hero-start');
  let request;

  function show(entries, review = null, owner = null) {
    start.hidden = entries.length > 0;
    reviewSection.hidden = entries.length === 0;
    reviewList.replaceChildren(
      ...(entries.length ? [buildDailyCard(owner)] : []),
      ...(review
        ? [buildCard(review.exercise, REVIEW_TEXTS[review.reason](review), t('home.reviewAction'))]
        : []),
    );
    // Both are already on the page.
    const others = entries.filter(
      ({ exercise }) => exercise !== review?.exercise && exercise.id !== 'daily-review',
    );
    const recent = mostRecent(others, RECENT_LIMIT);
    section.hidden = recent.length === 0;
    list.replaceChildren(
      ...recent.map(({ exercise, lastPlayed }) =>
        buildCard(exercise, describeLastPlayed(lastPlayed), t('home.continue')),
      ),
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
    show(local, suggestReview(owner, window.localStorage), owner);
    if (session.status !== 'authenticated') return;
    const result = await loadCloudProgressSummary({ userId: owner, signal });
    if (signal.aborted || result.status !== 'ok') return;
    show(
      [...local, ...readCloudExercises(result.exercises)],
      suggestReview(owner, window.localStorage, result.exercises),
      owner,
    );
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

await loadLanguage();
renderExercises();
initFilters();
initRecent();
