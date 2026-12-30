/**
 * week1/logic.js — Rounds, hints and results for the prefixed movement verbs.
 * Nothing here touches the page, so every rule can be tested on its own.
 */
import { getTopic } from '../../lib/topic-words.js';
import { pickRandom, shuffle } from '../../lib/utils.js';

export const MODES = Object.freeze({ MATCH: 'MATCH', FORGE: 'FORGE' });
export const ALL_PREFIXES = ['iz', 'pār', 'no', 'sa', 'ap', 'ie', 'pie', 'uz', 'at', 'aiz', 'pa'];
export const CHALLENGE_LIVES = 3;

const FULL_DECK = 15;
const OPTION_COUNT = 5;

/**
 * Pick the words of one matching round: the verbs, or the words of one topic.
 * @param {{ units: Array<{ entries: Array<any> }> }} data
 * @param {{ lang: string, deckSizeMode: string, topic?: string, shortScreen?: boolean, rng?: () => number }} options
 */
export function dealMatch(
  data,
  { lang, deckSizeMode, topic = '', shortScreen = false, rng = Math.random },
) {
  const deck = data.units
    .flatMap((unit) => unit.entries)
    .filter(
      (entry) =>
        entry.games?.includes('match') && entry.translations[lang] && getTopic(entry) === topic,
    )
    .map((entry) => ({
      lv: entry.translations.lv,
      [lang]: entry.translations[lang],
      tags: entry.tags || [],
    }));
  // The automatic size keeps the whole board on one phone screen.
  const fitting = shortScreen ? 6 : 8;
  return shuffle(deck, rng).slice(0, deckSizeMode === 'full' ? FULL_DECK : fitting);
}

/** Explain a wrong pair by the first difference worth noticing between its two words. */
export function mismatchHint(word, other, notes, copy) {
  const isReflexive = ({ tags }) => tags.some((tag) => tag.includes('reflex'));
  if (isReflexive(word) !== isReflexive(other)) return copy.reflexive;
  const prefixOf = ({ tags }) => tags.find((tag) => tag.startsWith('prefix:'));
  const prefix = prefixOf(word) || prefixOf(other);
  if (!prefix) return copy.tryAgain;
  return copy.prefix.replace('{note}', () => notes[prefix] || copy.lookAtPrefix);
}

/** Tasks with a clue in the chosen language, or in English where a data set is incomplete. */
export function forgeTasks(data, lang) {
  return data.forge
    .filter((entry) => entry.games?.includes('forge'))
    .map(({ base, correct, translations }) => ({
      base,
      correct,
      clue: translations?.[lang] ?? translations?.en,
    }))
    .filter((task) => task.clue);
}

export function forgeOptions(correct, rng = Math.random) {
  const options = new Set([correct]);
  while (options.size < OPTION_COUNT) options.add(pickRandom(ALL_PREFIXES, rng));
  return shuffle([...options], rng);
}

/** One line per result; the answers themselves travel as JSON in the last column. */
export function resultsToCsv(results) {
  const rows = results.map(({ mode, ts, correct, total, time, details }) => {
    const detail = JSON.stringify(details).replaceAll('"', '""');
    return [mode, ts, correct, total, time, `"${detail}"`].join(',');
  });
  return ['mode,timestamp,correct,total,time_s,detail', ...rows].join('\n');
}
