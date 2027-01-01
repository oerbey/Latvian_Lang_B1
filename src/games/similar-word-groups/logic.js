import { assetUrl } from '../../lib/paths.js';
import { shuffle } from '../../lib/utils.js';

export const SIMILAR_WORDS_DATA_PATH = 'data/similar-word-groups.json';

/** Load the same task set for gameplay and the progress dashboard. */
export async function loadSimilarWordGroups() {
  const response = await fetch(assetUrl(SIMILAR_WORDS_DATA_PATH), { cache: 'no-store' });
  if (!response.ok)
    throw new Error(`Failed to load ${SIMILAR_WORDS_DATA_PATH}: ${response.status}`);
  const payload = await response.json();
  const groups = normalizeSimilarWordData(payload);
  const tasks = buildTasks(groups);
  if (!tasks.length || new Set(tasks.map(({ id }) => id)).size !== tasks.length)
    throw new Error('Similar word tasks must have unique IDs.');
  return { payload, groups, tasks };
}

function assertText(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Missing ${label}.`);
  }
  return value.trim();
}

/** Collect the texts of `name_lv`, `name_en` and `name_ru` by language. */
function readTexts(entry, name, languages, id) {
  return Object.fromEntries(
    languages.map((language) => [
      language,
      assertText(entry[`${name}_${language}`], `${name}_${language} for ${id}`),
    ]),
  );
}

export function normalizeSimilarWordData(payload) {
  if (!payload || !Array.isArray(payload.groups)) {
    throw new Error('Similar word payload must include groups.');
  }

  return payload.groups.map((group, groupIndex) => {
    const groupId = assertText(group.id ?? `group-${groupIndex + 1}`, 'group id');
    const entries = Array.isArray(group.entries) ? group.entries : [];
    if (entries.length < 2) {
      throw new Error(`Group ${groupId} must include at least two entries.`);
    }

    const normalizedEntries = entries.map((entry, entryIndex) => {
      const id = assertText(entry.id ?? `${groupId}-${entryIndex + 1}`, 'entry id');
      const word = assertText(entry.word, `word for ${id}`);
      const sentenceLv = assertText(entry.sentence_lv, `sentence for ${id}`);
      if (!sentenceLv.includes('___')) {
        throw new Error(`Sentence for ${id} must include a blank marker.`);
      }

      return {
        id,
        word,
        meaning: readTexts(entry, 'meaning', ['en', 'ru'], id),
        sentenceLv,
        explanation: readTexts(entry, 'explanation', ['lv', 'en', 'ru'], id),
        tags: Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : [],
      };
    });

    return {
      id: groupId,
      title: assertText(group.title, `title for ${groupId}`),
      focus: assertText(group.focus, `focus for ${groupId}`),
      entries: normalizedEntries,
    };
  });
}

export function buildTasks(groups) {
  return groups.flatMap((group) => {
    const choices = group.entries.map((entry) => entry.word);
    return group.entries.map((entry) => ({
      id: entry.id,
      groupId: group.id,
      groupTitle: group.title,
      groupFocus: group.focus,
      answer: entry.word,
      meaning: entry.meaning,
      sentenceLv: entry.sentenceLv,
      explanation: entry.explanation,
      tags: entry.tags,
      choices,
    }));
  });
}

/**
 * Mix the questions the same way for the same seed, so a saved round can be resumed.
 * Without a seed the round is older than the mixing and keeps the order of the data.
 */
export function orderTasks(tasks, seed) {
  if (seed === undefined) return [...tasks];
  let value = seed;
  // The mulberry32 generator, because Math.random cannot be repeated.
  const random = () => {
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return shuffle(tasks, random);
}

export function fillBlank(sentence, word) {
  return sentence.replace('___', word);
}

export function isCorrectChoice(choice, task) {
  return choice === task.answer;
}
