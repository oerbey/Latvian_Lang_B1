/** Dienas atkārtojums — loads the shared word lists and what the other exercises have saved. */
import { loadCloudProgress } from '../../lib/cloud-progress.js';
import { getCurrentUser } from '../../lib/email-auth.js';
import { assetUrl } from '../../lib/paths.js';
import { getProgressAdapter } from '../../lib/progress/index.js';
import { collectEvidence, readLocalSource, REVIEW_SOURCES } from '../../lib/review-memory.js';
import { loadWords } from '../../lib/words-data.js';
import { loadItems } from '../endings-builder/data.js';
import { loadVocabulary } from '../week1/data.js';
import { buildCatalogue } from './logic.js';

async function loadTopicDetails() {
  const response = await fetch(assetUrl('data/topic-words/cards.json'));
  if (!response.ok) throw new Error(`Failed to load the example sentences: ${response.status}`);
  return response.json();
}

export async function loadCatalogue() {
  const [words, english, russian, topicDetails, endingItems] = await Promise.all([
    loadWords(),
    loadVocabulary('en'),
    loadVocabulary('ru'),
    loadTopicDetails(),
    loadItems(),
  ]);
  return buildCatalogue({
    words: words.items,
    englishUnits: english.units,
    russianUnits: russian.units,
    topicDetails,
    endingItems,
  });
}

/** What the account holds from other devices. A record that cannot be read is left out. */
async function readCloudSource(gameId, options) {
  const { status, item } = await loadCloudProgress(gameId, options);
  if (status !== 'ok') return [];
  try {
    return [{ gameId, data: getProgressAdapter(gameId).normalize(item.data) }];
  } catch {
    return [];
  }
}

/**
 * Report what the learner practised elsewhere: at once from this browser, and again when the
 * account has answered.
 * @param {(evidence: ReturnType<typeof collectEvidence>) => void} onEvidence
 */
export async function watchEvidence(onEvidence, signal) {
  const session = await getCurrentUser();
  if (signal.aborted) return;
  const userId = session.user?.userId ?? null;
  const local = REVIEW_SOURCES.flatMap((gameId) => {
    const data = readLocalSource(gameId, userId, window.localStorage);
    return data ? [{ gameId, data }] : [];
  });
  onEvidence(collectEvidence(local));
  if (session.status !== 'authenticated') return;
  const cloud = await Promise.all(
    REVIEW_SOURCES.map((gameId) => readCloudSource(gameId, { userId, signal })),
  );
  if (!signal.aborted) onEvidence(collectEvidence([...local, ...cloud.flat()]));
}
