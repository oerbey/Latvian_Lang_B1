/**
 * Kaķis pazudis — the messages of a round, the places they rule out and the points.
 * Nothing here touches the page.
 */
import { chooseItems } from '../../lib/answer-stats.js';
import { shuffle } from '../../lib/utils.js';

export const MESSAGES_PATH = 'data/cat-missing/messages.json';
export const PLACES = Object.freeze([
  'pagrabs',
  'skunis',
  'liepa',
  'masina',
  'jumts',
  'konteineri',
]);

/** The places are words to learn, so their names stay in Latvian on every version of the site. */
export const PLACE_NAMES = Object.freeze({
  jumts: { lv: 'Jumts', en: 'Roof', ru: 'Крыша' },
  liepa: { lv: 'Liepa', en: 'Lime tree', ru: 'Липа' },
  skunis: { lv: 'Šķūnis', en: 'Shed', ru: 'Сарай' },
  pagrabs: { lv: 'Pagrabs', en: 'Basement', ru: 'Подвал' },
  masina: { lv: 'Mašīna', en: 'Car', ru: 'Машина' },
  konteineri: { lv: 'Konteineri', en: 'Bins', ru: 'Контейнеры' },
});
export const ANSWERS = Object.freeze(['true', 'false', 'none']);
export const MESSAGES = 4;
/** The exam plays every recording twice. */
export const EXAM_PLAYS = 2;
export const CLAIM_POINTS = 10;
/** For finding the cat at the first try and at the second. */
export const CAT_POINTS = Object.freeze([20, 10]);
export const LEVELS = Object.freeze(['help', 'exam']);

/**
 * @typedef {object} Claim
 * @property {string} lv
 * @property {string} en
 * @property {string} ru
 * @property {'true' | 'false' | 'none'} answer
 * @property {string} [quote] the words of the message that decide it; none for “not mentioned”
 *
 * @typedef {object} Message
 * @property {string} id
 * @property {string} neighbour
 * @property {string[]} places where this neighbour has looked and found no cat
 * @property {string} text
 * @property {Claim[]} claims
 */

export const claimId = (message, index) => `${message.id}-${index + 1}`;

/** Messages with a claim that went wrong come first, then new ones, then the longest unheard. */
function rankMessages(messages, stats, rng) {
  const messageStats = Object.fromEntries(
    messages.map((message) => {
      const entries = message.claims.map((_, index) => stats[claimId(message, index)]);
      const missed = entries.find((entry) => entry?.incorrect && entry.incorrect >= entry.correct);
      const lastSeen = Math.min(...entries.map((entry) => entry?.lastSeen ?? 0));
      return [message.id, missed ?? { correct: 0, incorrect: 0, lastSeen }];
    }),
  );
  return chooseItems(messages, messageStats, messages.length, rng);
}

/** Add messages until only the cat's place is left. Each comes from another neighbour. */
function complete(chosen, candidates) {
  const searched = new Set(chosen.flatMap(({ places }) => places));
  if (chosen.length === MESSAGES) return searched.size === PLACES.length - 1 ? chosen : null;
  for (const [index, message] of candidates.entries()) {
    const isNews = message.places.some((place) => !searched.has(place));
    if (!isNews || chosen.some(({ neighbour }) => neighbour === message.neighbour)) continue;
    const found = complete([...chosen, message], candidates.slice(index + 1));
    if (found) return found;
  }
  return null;
}

/**
 * Four messages that together rule out every place but the one where the cat is.
 * @param {Message[]} messages
 * @returns {{ cat: string, messages: Message[] }}
 */
export function pickRound(messages, stats = {}, rng = Math.random) {
  const ranked = rankMessages(messages, stats, rng);
  for (const first of ranked) {
    const others = ranked.filter((message) => message !== first);
    for (const cat of shuffle(
      PLACES.filter((place) => !first.places.includes(place)),
      rng,
    )) {
      const found = complete(
        [first],
        others.filter(({ places }) => !places.includes(cat)),
      );
      if (found) return { cat, messages: shuffle(found, rng) };
    }
  }
  throw new Error('No four messages leave exactly one place.');
}
