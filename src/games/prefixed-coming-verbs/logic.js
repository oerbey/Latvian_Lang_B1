import { assetUrl } from '../../lib/paths.js';

export const PREFIXED_VERB_ITEMS_PATH = 'data/latvian_prefixed_verb_exercise.items.json';
export const PREFIXED_VERB_SPEC_PATH = 'data/latvian_prefixed_verb_exercise.spec.json';

export function normalizePrefixedVerbItems(payload) {
  const items = payload?.items;
  if (
    !Array.isArray(items) ||
    !items.length ||
    items.some((item) => typeof item?.id !== 'string' || !item.id) ||
    new Set(items.map(({ id }) => id)).size !== items.length
  )
    throw new Error('Exercise items must have unique IDs.');
  return items;
}

export async function fetchPrefixedVerbData(path) {
  const response = await fetch(assetUrl(path), { cache: 'no-store' });
  if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`);
  return response.json();
}

export function formatSentenceFromChunks(chunks) {
  return chunks
    .join(' ')
    .replace(/\s+([?.!,;:])/g, '$1')
    .trim();
}

export function matchesExactAnswer(value, answer) {
  return value === answer;
}

export function shuffleChunks(chunks, seedText = '') {
  const list = chunks.map((chunk, index) => ({ chunk, index }));
  let seed = 2166136261;
  for (const char of seedText) {
    seed ^= char.charCodeAt(0);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = list.length - 1; i > 0; i -= 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const j = Math.abs(seed) % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  if (list.length > 1 && list.every((entry, idx) => entry.index === idx)) {
    [list[0], list[1]] = [list[1], list[0]];
  }
  return list;
}
