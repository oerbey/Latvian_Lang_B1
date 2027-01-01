/**
 * @file scripts/topic-words/build.mjs
 * Build script: turns data/topic-words/confirmed.json into the files the exercises read.
 *
 * Writes one unit per topic for each language (word pairs, Word Catcher and flash cards), lists
 * the units in both units.json files, and adds the words whose endings the tables of Endings
 * Builder cover. cards.json holds the main forms and the example sentence of each word for the flash
 * cards. The verbs of verbs.json join data/words.json. Ledus iet! gets the forms of every topic word that one of its sentences uses. Words and
 * units from elsewhere stay as they are.
 *
 * Usage: node scripts/topic-words/build.mjs, then npm run build:words:chunks,
 * npm run build:offline and npm run format
 */
import { readFile, writeFile } from 'node:fs/promises';
import { TOPICS } from '../../src/lib/topic-words.js';

const CASES = ['NOM', 'GEN', 'DAT', 'ACC', 'LOC'];
/** Endings Builder tables by the Tēzaurs paradigm of the word. */
const SCHEMAS = {
  1: 'decl1_masc',
  2: 'decl1_soft',
  3: 'decl2_masc',
  7: 'decl4_fem',
  9: 'decl5_fem',
  13: 'hard',
  14: 'soft',
};
/** Ends of the dictionary form that are no part of the stem. */
const NOMINATIVE = { decl2_masc: 'is' };
const ITEMS = 'data/endings-builder/items.json';
const RIVER = 'data/ledus-iet/sentences.json';
const VERBS = 'data/words.json';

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
const verbs = await read('data/topic-words/verbs.json');
const sentences = await read('data/topic-words/sentences.json');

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

/** The part of the word before its ending: “atslēg” of “atslēga”, “griest” of “griesti”. */
function getStem({ lv, forms }, schema) {
  if (forms.pl && !forms.sg) return forms.pl.dat.replace(/(iem|ām|ēm)$/, '');
  return lv.slice(0, -(NOMINATIVE[schema]?.length ?? 1));
}

/** The stem where its last consonant changes: “ledusskapj” of “ledusskapis”, “biļeš” of “biļete”. */
function getSoftStem({ forms }, schema) {
  if (schema === 'decl2_masc') return forms.sg.gen.slice(0, -1);
  if (schema === 'decl5_fem') return forms.pl?.gen.slice(0, -1);
  return undefined;
}

function buildItem(word) {
  const { lv, en, ru, forms } = word;
  const schema = SCHEMAS[word.sources.word.match(/\d+$/)[0]];
  if (!schema) return null;
  const adjective = Boolean(forms.m);
  const stem = getStem(word, schema);
  const softStem = getSoftStem(word, schema);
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
    ...(softStem && softStem !== stem ? { softStem } : {}),
    display: `${stem}-`,
    translation: { en, ru, lv },
    pos: adjective ? 'adjectives' : 'nouns',
    schema,
    grams,
  };
}

/** The forms worth a line on a flash card: those that show how the word declines. */
function pickForms({ forms: { m, f, sg, pl } }) {
  if (m) return { feminine: f.sg.nom, plural: m.pl.nom };
  if (!sg) return { pluralGenitive: pl.gen };
  return { genitive: sg.gen, ...(pl ? { plural: pl.nom, pluralGenitive: pl.gen } : {}) };
}

const byWord = new Map(sentences.map(({ word, ...sentence }) => [word, sentence]));
await write(
  'data/topic-words/cards.json',
  Object.fromEntries([
    ...words.map((word) => [word.lv, { forms: pickForms(word), sentence: byWord.get(word.lv) }]),
    ...verbs.map(({ lv }) => [lv, { sentence: byWord.get(lv) }]),
  ]),
);

/** The checked verbs stay behind the older ones, in the order they were added. */
const checked = new Set(verbs.map(({ lv }) => lv));
const older = (await read(VERBS)).filter(({ lv }) => !checked.has(lv));
const rows = [...older, ...verbs.map(({ lv, en, ru, forms: conj }) => ({ lv, en, ru, conj }))];
await writeFile(VERBS, `${JSON.stringify(rows, null, 2)}\n`);
// The verb pages read this copy when the list cannot be loaded, as xlsx_to_json.mjs writes it.
await writeFile(
  'data/words.offline.js',
  `// Auto-generated by scripts/xlsx_to_json.mjs. Do not edit manually.\nwindow.__LATVIAN_WORDS__ = ${JSON.stringify(rows, null, 2)};\n`,
);

const river = await read(RIVER);
const used = new Set(river.sentences.map(({ noun }) => noun));
const topicNouns = words
  .filter(({ lv, group }) => group !== 'adjectives' && used.has(lv))
  .map(({ lv, forms: { type, sg, pl } }) => ({
    id: lv,
    gender: type.includes('feminine') ? 'f' : 'm',
    sg: Object.values(sg),
    pl: Object.values(pl),
  }));
const fromTopics = new Set(topicNouns.map(({ id }) => id));
river.nouns = [...river.nouns.filter(({ id }) => !fromTopics.has(id)), ...topicNouns];
await writeFile(RIVER, `${JSON.stringify(river, null, 2)}\n`);

const ours = new Set(words.map(({ lv }) => lv));
const kept = (await read(ITEMS)).filter(({ translation }) => !ours.has(translation.lv));
const added = words.map(buildItem).filter(Boolean);
/** Saved results use the id, so the first word keeps it: “sals” before “sāļš”. */
const ids = new Set(kept.map(({ id }) => id));
for (const item of added) {
  if (ids.has(item.id)) item.id = item.translation.lv;
  ids.add(item.id);
}
await write(ITEMS, [...kept, ...added]);
console.log(
  `${words.length} topic words, ${added.length} of them in Endings Builder, and ${verbs.length} verbs`,
);
