/**
 * @file scripts/topic-words/build.mjs
 * Build script: turns data/topic-words/confirmed.json into the files the exercises read.
 *
 * Writes one unit per topic for each language (word pairs, Word Catcher and flash cards), lists
 * the units in both units.json files, and adds the words whose endings the tables of Endings
 * Builder cover. Words and units from elsewhere stay as they are.
 *
 * Usage: node scripts/topic-words/build.mjs, then npm run build:offline and npm run format
 */
import { readFile, writeFile } from 'node:fs/promises';
import { TOPICS } from '../../src/lib/topic-words.js';

const CASES = ['NOM', 'GEN', 'DAT', 'ACC', 'LOC'];
/** Endings Builder tables by the Tēzaurs paradigm of the word. */
const SCHEMAS = { 1: 'decl1_masc', 7: 'decl4_fem', 13: 'hard', 14: 'soft' };
const ITEMS = 'data/endings-builder/items.json';

const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
/** Short records go on one line, as in the hand-written files, which keeps the diffs readable. */
const write = (file, data) => {
  const text = JSON.stringify(data, null, 2).replace(
    /^( *)(.*)\{\n((?: *"\w+": (?:"[^"\n]*"|\d+),?\n)+) *\}/gm,
    (block, indent, before, fields) => {
      const line = `${indent}${before}{ ${fields.trim().replace(/\n */g, ' ')} }`;
      return line.length < 100 ? line : block;
    },
  );
  return writeFile(file, `${text}\n`);
};

const words = await read('data/topic-words/confirmed.json');

for (const lang of ['en', 'ru']) {
  const base = `data/lv-${lang}`;
  const index = await read(`${base}/units.json`);
  const files = new Set(TOPICS.map(({ file }) => file));
  index.units = index.units.filter(({ file }) => !files.has(file));
  for (const { id, name, file } of TOPICS) {
    const entries = words
      .filter(({ group }) => group === id)
      .map((word) => ({
        translations: { lv: word.lv, [lang]: word[lang] },
        tags: [`topic:${id}`],
        games: ['match'],
      }));
    if (!entries.length) continue;
    index.units.push({ name, file });
    await write(`${base}/${file}`, { name, entries });
  }
  await writeFile(`${base}/units.json`, `${JSON.stringify(index, null, 2)}\n`);
}

/** The part of the word every form shares: “atslēg” of “atslēga”, “griest” of “griesti”. */
function getStem({ lv, forms }) {
  return forms.pl && !forms.sg ? forms.pl.dat.replace(/(iem|ām)$/, '') : lv.slice(0, -1);
}

function buildItem(word) {
  const { lv, en, ru, forms } = word;
  const schema = SCHEMAS[word.sources.word.match(/\d+$/)[0]];
  if (!schema) return null;
  const adjective = Boolean(forms.m);
  const stem = getStem(word);
  const numbers = ['SG', 'PL'].filter((number) => adjective || forms[number.toLowerCase()]);
  const grams = numbers.flatMap((number) =>
    CASES.flatMap((name) =>
      adjective
        ? ['M', 'F'].map((gender) => ({ case: name, number, gender }))
        : { case: name, number },
    ),
  );
  return {
    id: lv.normalize('NFD').replace(/\p{M}/gu, ''),
    stem,
    display: `${stem}-`,
    translation: { en, ru, lv },
    pos: adjective ? 'adjectives' : 'nouns',
    schema,
    grams,
  };
}

const ours = new Set(words.map(({ lv }) => lv));
const kept = (await read(ITEMS)).filter(({ translation }) => !ours.has(translation.lv));
const added = words.map(buildItem).filter(Boolean);
await write(ITEMS, [...kept, ...added]);
console.log(`${words.length} topic words, ${added.length} of them in Endings Builder`);
