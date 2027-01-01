/** Vārdu kartītes — loads the four decks from word lists that other exercises already use. */
import { assetUrl } from '../../lib/paths.js';
import { loadPersonalityWords } from '../../lib/personality-data.js';
import { loadWords } from '../../lib/words-data.js';
import { loadVocabulary } from '../week1/data.js';
import { buildPrefixCards, buildTopicCards, buildTraitCards, buildVerbCards } from './logic.js';

async function loadTopicDetails() {
  const response = await fetch(assetUrl('data/topic-words/cards.json'));
  if (!response.ok) throw new Error(`Failed to load the example sentences: ${response.status}`);
  return response.json();
}

/** @returns {Promise<Record<string, import('./logic.js').Card[]>>} */
export async function loadDecks() {
  const [words, english, russian, traits, details] = await Promise.all([
    loadWords(),
    loadVocabulary('en'),
    loadVocabulary('ru'),
    loadPersonalityWords(),
    loadTopicDetails(),
  ]);
  return {
    topics: buildTopicCards(english.units, russian.units, details),
    verbs: buildVerbCards(words.items, details),
    prefixes: buildPrefixCards(english.units, russian.units),
    traits: buildTraitCards(traits),
  };
}
