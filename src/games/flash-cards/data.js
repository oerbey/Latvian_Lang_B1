/** Vārdu kartītes — loads the four decks from word lists that other exercises already use. */
import { loadPersonalityWords } from '../../lib/personality-data.js';
import { loadWords } from '../../lib/words-data.js';
import { loadVocabulary } from '../week1/data.js';
import { buildPrefixCards, buildTopicCards, buildTraitCards, buildVerbCards } from './logic.js';

/** @returns {Promise<Record<string, import('./logic.js').Card[]>>} */
export async function loadDecks() {
  const [words, english, russian, traits] = await Promise.all([
    loadWords(),
    loadVocabulary('en'),
    loadVocabulary('ru'),
    loadPersonalityWords(),
  ]);
  return {
    topics: buildTopicCards(english.units, russian.units),
    verbs: buildVerbCards(words.items),
    prefixes: buildPrefixCards(english.units, russian.units),
    traits: buildTraitCards(traits),
  };
}
