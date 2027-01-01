import { loadCloudProgressSummary } from '../lib/cloud-progress.js';
import { getCurrentUser, onAuthChange, reconcileAccount } from '../lib/email-auth.js';
import { EXERCISES } from '../lib/exercise-registry.js';
import { openProgressStore } from '../lib/progress-store.js';
import { darbibasVardsProgress } from '../lib/progress/darbibas-vards.js';
import { wordQuestProgress } from '../lib/progress/word-quest.js';
import { WORD_QUEST_NODE_COUNTS } from '../lib/progress/word-quest-worlds.js';
import { readLegacyMatchingProgress } from '../games/darbibas-vards/legacy-progress.js';
import { readLegacyWordQuestProgress } from '../games/word-quest/legacy-progress.js';
import { loadWords } from '../lib/words-data.js';

import { darbibasVardiV2Progress } from '../lib/progress/darbibas-vardi-v2.js';
import { readLegacyV2Progress } from '../games/darbibas-vardi-v2/legacy-progress.js';
import { normalizeVerbs } from '../games/darbibas-vardi-v2/logic.js';

import { assetUrl } from '../lib/paths.js';
import { formFactoryV3Progress } from '../lib/progress/form-factory-v3.js';
import { normalizeItems } from '../games/form-factory-v3/logic.js';
import { readLegacyFormFactoryV3 } from '../games/form-factory-v3/legacy-progress.js';

import { sentenceSurgeryProgress } from '../lib/progress/sentence-surgery-passive.js';
import { loadSentenceSurgeryDataset } from '../games/sentence-surgery-passive/data.js';
import { readLegacySentenceSurgery } from '../games/sentence-surgery-passive/progress.js';

import { flashCardsProgress } from '../lib/progress/flash-cards.js';
import { loadDecks } from '../games/flash-cards/data.js';
import { listCardIds } from '../games/flash-cards/logic.js';

import { ledusIetProgress } from '../lib/progress/ledus-iet.js';
import { phoneCallProgress } from '../lib/progress/phone-call.js';
import { catMissingProgress } from '../lib/progress/cat-missing.js';
import { alreadyDoneProgress } from '../lib/progress/already-done.js';
import { dailyReviewProgress } from '../lib/progress/daily-review.js';
import { marketDayProgress } from '../lib/progress/market-day.js';
import { similarWordGroupsProgress } from '../lib/progress/similar-word-groups.js';
import { loadSimilarWordGroups } from '../games/similar-word-groups/logic.js';

import { prefixedComingVerbsProgress } from '../lib/progress/prefixed-coming-verbs.js';
import {
  fetchPrefixedVerbData,
  normalizePrefixedVerbItems,
  PREFIXED_VERB_ITEMS_PATH,
} from '../games/prefixed-coming-verbs/logic.js';

import { conjugationSprintProgress } from '../lib/progress/conjugation-sprint.js';
import { readLegacyConjugationSprint } from '../games/conjugation-sprint/legacy-progress.js';
import { formFactoryProgress } from '../lib/progress/form-factory.js';
import { readLegacyFormFactory } from '../games/form-factory/legacy-progress.js';
import { characterTraitsMatchProgress } from '../lib/progress/character-traits-match.js';
import { readLegacyTraitsMatch } from '../games/character-traits-match/legacy-progress.js';
import { loadPersonalityWords } from '../lib/personality-data.js';
import { characterTraitsExpansionProgress } from '../lib/progress/character-traits-expansion.js';
import { characterTraitsProgress } from '../lib/progress/character-traits.js';
import { readLegacyCharacterTraits } from '../games/character-traits/legacy-progress.js';
import { week1Progress } from '../lib/progress/week1.js';
import { englishLatvianArcadeProgress } from '../lib/progress/english-latvian-arcade.js';
import { travelTrackerProgress } from '../lib/progress/travel-tracker.js';
import { readLegacyTravelTracker } from '../games/travel-tracker/legacy-progress.js';
import { decl6DetectiveProgress } from '../lib/progress/decl6-detective.js';
import { readLegacyDecl6Detective } from '../games/decl6-detective/legacy-progress.js';
import { dutyDispatcherProgress } from '../lib/progress/duty-dispatcher.js';
import { readLegacyDutyDispatcher } from '../games/duty-dispatcher/legacy-progress.js';
import { mainiVaiMainiesProgress } from '../lib/progress/maini-vai-mainies.js';
import { readLegacyMainiVaiMainies } from '../games/maini-vai-mainies/legacy-progress.js';
import { passiveLabProgress } from '../lib/progress/passive-lab.js';
import { readLegacyPassiveLab } from '../games/passive-lab/legacy-progress.js';
import { endingsBuilderProgress } from '../lib/progress/endings-builder.js';
import { readLegacyEndingsBuilder } from '../games/endings-builder/legacy-progress.js';
import { formFactoryV2Progress } from '../lib/progress/form-factory-v2.js';
import { readLegacyFormFactoryV2 } from '../games/form-factory-v2/legacy-progress.js';
import { getLanguage, loadLanguage } from '../lib/i18n.js';

const cards = document.getElementById('progress-cards');
const catalogue = document.getElementById('progress-catalogue');
const notice = document.getElementById('progress-notice');
const retry = document.getElementById('progress-retry');
const tracked = EXERCISES.filter((exercise) => exercise.tracking === 'cloud');
const { myProgress: strings } = await loadLanguage();
const locale = getLanguage();
const numberFormat = new Intl.NumberFormat(locale);
const percentFormat = new Intl.NumberFormat(locale, { style: 'percent' });
const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
let view = { status: 'checking', entries: new Map() };
let request;
let verifiedOwner = null;
let followTimer;
let outdated = false;

const metricLabels = {
  'character-traits': { completion: 'completionWords' },
  'prefixed-coming-verbs': { completion: 'completionTasks' },
  'flash-cards': { mastery: 'masteryCards' },
  'daily-review': { mastery: 'masteryReview' },
  'form-factory-v3': { mastery: 'masteryForms' },
  'sentence-surgery-passive': { completion: 'completionSentences' },
  'similar-word-groups': { completion: 'completionTasks' },
};

async function traitItemContext() {
  const items = await loadPersonalityWords().catch(() => null);
  return items ? { itemIds: items.map(({ lv, en }) => `${lv}|${en}`) } : {};
}

const localAdapters = {
  'daily-review': {
    adapter: dailyReviewProgress,
    summaryContext: () => ({}),
  },
  'market-day': {
    adapter: marketDayProgress,
    summaryContext: () => ({}),
  },
  'ledus-iet': {
    adapter: ledusIetProgress,
    summaryContext: () => ({}),
  },
  'phone-call': {
    adapter: phoneCallProgress,
    summaryContext: () => ({}),
  },
  'cat-missing': {
    adapter: catMissingProgress,
    summaryContext: () => ({}),
  },
  'already-done': {
    adapter: alreadyDoneProgress,
    summaryContext: () => ({}),
  },
  'flash-cards': {
    adapter: flashCardsProgress,
    async summaryContext() {
      const decks = await loadDecks().catch(() => null);
      return decks ? { itemIds: listCardIds(decks) } : {};
    },
  },
  'english-latvian-arcade': {
    adapter: englishLatvianArcadeProgress,
    summaryContext: () => ({}),
  },
  week1: {
    adapter: week1Progress,
    summaryContext: () => ({}),
  },
  'character-traits': {
    adapter: characterTraitsProgress,
    legacy: readLegacyCharacterTraits,
    async summaryContext() {
      const items = await loadPersonalityWords().catch(() => null);
      return items ? { itemIds: items.map(({ id }) => id) } : {};
    },
  },
  'character-traits-expansion': {
    adapter: characterTraitsExpansionProgress,
    summaryContext: traitItemContext,
  },
  'character-traits-match': {
    adapter: characterTraitsMatchProgress,
    legacy: readLegacyTraitsMatch,
    summaryContext: traitItemContext,
  },
  'travel-tracker': {
    adapter: travelTrackerProgress,
    legacy: readLegacyTravelTracker,
    summaryContext: () => ({}),
  },
  'decl6-detective': {
    adapter: decl6DetectiveProgress,
    legacy: readLegacyDecl6Detective,
    summaryContext: () => ({}),
  },
  'duty-dispatcher': {
    adapter: dutyDispatcherProgress,
    legacy: readLegacyDutyDispatcher,
    summaryContext: () => ({}),
  },
  'maini-vai-mainies': {
    adapter: mainiVaiMainiesProgress,
    legacy: readLegacyMainiVaiMainies,
    summaryContext: () => ({}),
  },
  'passive-lab': {
    adapter: passiveLabProgress,
    legacy: readLegacyPassiveLab,
    summaryContext: () => ({}),
  },
  'endings-builder': {
    adapter: endingsBuilderProgress,
    legacy: readLegacyEndingsBuilder,
    summaryContext: () => ({}),
  },
  'form-factory-v2': {
    adapter: formFactoryV2Progress,
    legacy: readLegacyFormFactoryV2,
    summaryContext: () => ({}),
  },
  'form-factory': {
    adapter: formFactoryProgress,
    legacy: readLegacyFormFactory,
    summaryContext: () => ({}),
  },
  'conjugation-sprint': {
    adapter: conjugationSprintProgress,
    legacy: readLegacyConjugationSprint,
    summaryContext: () => ({}),
  },
  'prefixed-coming-verbs': {
    adapter: prefixedComingVerbsProgress,
    async summaryContext() {
      const result = await fetchPrefixedVerbData(PREFIXED_VERB_ITEMS_PATH)
        .then(normalizePrefixedVerbItems)
        .catch(() => null);
      return result ? { itemIds: result.map(({ id }) => id) } : {};
    },
  },
  'similar-word-groups': {
    adapter: similarWordGroupsProgress,
    async summaryContext() {
      const result = await loadSimilarWordGroups().catch(() => null);
      return result ? { itemIds: result.tasks.map(({ id }) => id) } : {};
    },
  },
  'sentence-surgery-passive': {
    adapter: sentenceSurgeryProgress,
    legacy: readLegacySentenceSurgery,
    async summaryContext() {
      const result = await loadSentenceSurgeryDataset().catch(() => null);
      return result ? { itemIds: result.items.map(({ id }) => id) } : {};
    },
  },
  'form-factory-v3': {
    adapter: formFactoryV3Progress,
    legacy: readLegacyFormFactoryV3,
    async summaryContext() {
      const result = await fetch(assetUrl('data/form-factory/items.json'))
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      return result ? { itemIds: normalizeItems(result).map(({ id }) => id) } : {};
    },
  },
  'darbibas-vardi-v2': {
    adapter: darbibasVardiV2Progress,
    legacy: readLegacyV2Progress,
    async summaryContext() {
      const result = await loadWords().catch(() => null);
      return result ? { itemIds: normalizeVerbs(result.items).map(({ id }) => id) } : {};
    },
  },
  'word-quest': {
    adapter: wordQuestProgress,
    legacy: readLegacyWordQuestProgress,
    summaryContext: () => ({ worldNodeCounts: WORD_QUEST_NODE_COUNTS }),
  },
  'darbibas-vards': {
    adapter: darbibasVardsProgress,
    legacy: readLegacyMatchingProgress,
    async summaryContext() {
      const result = await loadWords().catch(() => null);
      return result ? { itemIds: result.items.map((item) => `${item.lv}|${item.en || ''}`) } : {};
    },
  },
};

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function exerciseLink(exercise, status) {
  const label =
    status === 'not-connected' ? 'play' : status === 'not-started' ? 'start' : 'continue';
  const link = element('a', strings[label], 'dp-btn dp-btn--outline');
  link.href = exercise.href;
  link.setAttribute(
    'aria-label',
    strings[`${label}Exercise`].replace('{exercise}', exercise.title),
  );
  return link;
}

function metricValue(key, value) {
  if (key === 'lastPlayedAt') {
    const date = typeof value === 'string' ? Date.parse(value) : NaN;
    return Number.isFinite(date) ? dateFormat.format(date) : null;
  }
  const fractionField = { completion: 'completed', coverage: 'practised', mastery: 'mastered' }[
    key
  ];
  if (fractionField) {
    const count = value?.[fractionField];
    if (
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !Number.isSafeInteger(value.total) ||
      value.total <= 0 ||
      count > value.total
    )
      return null;
    return strings.fraction
      .replace('{count}', numberFormat.format(count))
      .replace('{total}', numberFormat.format(value.total));
  }
  if (!Number.isFinite(value) || value < 0) return null;
  if (key === 'accuracy') return value <= 100 ? percentFormat.format(value / 100) : null;
  return numberFormat.format(value);
}

function exerciseCard(exercise) {
  const entry = view.entries.get(exercise.id);
  const status = entry?.status ?? (view.status === 'checking' ? 'loading' : 'unavailable');
  const card = element('article', null, 'progress-card');
  card.setAttribute('aria-labelledby', `progress-${exercise.id}`);
  const heading = element('h2', exercise.title);
  heading.id = `progress-${exercise.id}`;
  const statusLabel = element('p', strings[entry?.source ?? status]);
  card.append(heading, statusLabel);
  if (entry?.summary) {
    const metrics = element('dl', null, 'progress-metrics');
    for (const key of exercise.metrics) {
      const value = metricValue(key, entry.summary[key]);
      if (value === null) continue;
      const pair = element('div');
      const label = metricLabels[exercise.id]?.[key] ?? key;
      pair.append(element('dt', strings.metrics[label]), element('dd', value));
      metrics.append(pair);
    }
    card.append(metrics);
  }
  card.append(exerciseLink(exercise, status));
  return card;
}

function render() {
  notice.textContent = strings[view.status];
  retry.hidden = !['accountUnavailable', 'cloudUnavailable', 'partial'].includes(view.status);
  cards.replaceChildren(...tracked.map(exerciseCard));
}

function renderPage() {
  document.title = `${strings.title} — Latvian B`;
  catalogue.replaceChildren(
    ...EXERCISES.filter((exercise) => exercise.tracking !== 'cloud').map((exercise) => {
      const row = element('li');
      const description = element('div');
      description.append(element('h3', exercise.title), element('p', strings['not-connected']));
      row.append(description, exerciseLink(exercise, 'not-connected'));
      return row;
    }),
  );
  // Every exercise is connected today; the section returns if a new one is planned.
  catalogue.parentElement.hidden = catalogue.childElementCount === 0;
  render();
}

async function deviceEntry(exercise, owner) {
  try {
    const { adapter, legacy, summaryContext } = localAdapters[exercise.id];
    const { data, pending } = openProgressStore(
      exercise.id,
      owner,
      window.localStorage,
      adapter,
      owner === null ? legacy : undefined,
    ).read({ migrateLegacy: false });
    const activity = adapter.summarize(data);
    const played =
      Boolean(data.checkpoint) ||
      activity.attempts > 0 ||
      activity.wordsPractised > 0 ||
      Boolean(activity.lastPlayedAt) ||
      data.completedItemIds?.length > 0 ||
      activity.xp > 0 ||
      activity.bestStreak > 0 ||
      activity.bestScore > 0 ||
      data.level > 1 ||
      Object.values(data.worlds ?? {}).some((world) => world?.completed?.length > 0);
    if (!played) return { status: owner === null ? 'not-started' : 'unavailable' };
    return {
      status: 'saved',
      source: owner === null ? 'guestSaved' : pending ? 'pendingUpload' : 'deviceSaved',
      summary: adapter.summarize(data, await summaryContext()),
    };
  } catch {
    return { status: 'unavailable' };
  }
}

async function showDevice(status, owner, signal, entries = new Map()) {
  await Promise.all(
    tracked.map(async (exercise) => {
      const entry = entries.get(exercise.id);
      if (entry && ['saved', 'not-started'].includes(entry.status)) return;
      entries.set(exercise.id, await deviceEntry(exercise, owner));
    }),
  );
  if (signal.aborted) return;
  view = { status, entries };
  render();
}

function beginCheck() {
  request?.abort();
  request = new AbortController();
  view = { status: 'checking', entries: new Map() };
  render();
  return request.signal;
}

function showReauth() {
  verifiedOwner = null;
  view = { status: 'reauth', entries: new Map() };
  render();
  window.dispatchEvent(new Event('llb1:auth-required'));
}

async function refresh() {
  outdated = false;
  const signal = beginCheck();
  if (!navigator.onLine)
    return showDevice(verifiedOwner ? 'offlineAccount' : 'offlineGuest', verifiedOwner, signal);

  const session = await getCurrentUser();
  if (signal.aborted) return;
  verifiedOwner = session.user?.userId ?? null;
  if (session.status === 'reauth') return showReauth();
  if (session.status !== 'authenticated') {
    const status =
      session.status === 'anonymous'
        ? 'guest'
        : verifiedOwner
          ? 'cloudUnavailable'
          : 'accountUnavailable';
    return showDevice(status, verifiedOwner, signal);
  }

  const result = await loadCloudProgressSummary({ userId: verifiedOwner, signal });
  if (signal.aborted) return;
  if (['reauth', 'unauthenticated', 'forbidden'].includes(result.status)) return showReauth();
  if (result.status !== 'ok') return showDevice('cloudUnavailable', verifiedOwner, signal);

  const entries = new Map(result.exercises.map((entry) => [entry.gameId, entry]));
  if (
    tracked.some((exercise) => !['saved', 'not-started'].includes(entries.get(exercise.id)?.status))
  ) {
    // Pending records replace the cloud figures before the gaps are filled from this browser.
    for (const exercise of tracked)
      if (hasPending(exercise, verifiedOwner)) entries.delete(exercise.id);
    return showDevice('partial', verifiedOwner, signal, entries);
  }

  showAccount(verifiedOwner, entries);
}

/** A cloud summary cannot know about answers this browser has not uploaded yet. */
async function showAccount(owner, entries) {
  const signal = request.signal;
  let waiting = false;
  await Promise.all(
    tracked.map(async (exercise) => {
      if (!hasPending(exercise, owner)) return;
      waiting = true;
      const entry = await deviceEntry(exercise, owner);
      entries.set(exercise.id, { ...entry, status: 'saved', source: 'pendingUpload' });
    }),
  );
  if (signal.aborted) return;
  view = { status: waiting ? 'pendingUploads' : 'account', entries };
  render();
}

function hasPending(exercise, owner) {
  try {
    const { adapter } = localAdapters[exercise.id];
    return openProgressStore(exercise.id, owner, window.localStorage, adapter).read().pending;
  } catch {
    return false;
  }
}

retry.addEventListener('click', () => void refresh());
onAuthChange(({ reason }) => {
  verifiedOwner = null;
  if (reason === 'signed-out') {
    const signal = beginCheck();
    void showDevice(navigator.onLine ? 'guest' : 'offlineGuest', null, signal);
  } else if (reason === 'signing-in') beginCheck();
  else void refresh();
});
window.addEventListener('online', () => void refresh());
window.addEventListener('offline', () => void refresh());
window.addEventListener('pagehide', (event) => {
  if (event.persisted) {
    verifiedOwner = null;
    beginCheck();
  } else request?.abort();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    reconcileAccount();
    void refresh();
  }
});
// Another tab's save or finished upload changes what this page should show. Each answer writes
// twice, and a page nobody is looking at can wait, so changes are gathered before reloading.
function followOtherTabs() {
  clearTimeout(followTimer);
  followTimer = setTimeout(() => {
    if (outdated && !document.hidden) void refresh();
  }, 300);
}
window.addEventListener('storage', (event) => {
  if (view.status === 'reauth' || !event.key?.startsWith('llb1:progress:v1:')) return;
  if (!event.key.endsWith(`:${verifiedOwner ?? 'guest'}`)) return;
  outdated = true;
  followOtherTabs();
});
document.addEventListener('visibilitychange', followOtherTabs);

renderPage();
void refresh();
