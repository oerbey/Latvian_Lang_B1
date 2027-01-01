/**
 * @file scripts/validate-data.mjs
 * Build script: validates JSON data files against JSON Schema.
 *
 * Uses Ajv to check words.json, items, routes, and other datasets
 * against their schemas in the schemas/ folder. Exits with code 1
 * on any validation failure.
 *
 * Usage: node scripts/validate-data.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import Ajv from 'ajv';
import { getTopic } from '../src/lib/topic-words.js';
import { voiceFile } from '../src/lib/voice-file.js';
import {
  createPreserveTokenSet,
  tokenizeSentence,
} from '../src/games/sentence-surgery-passive/tokenize.js';

const ROOT = process.cwd();

const DATASETS = [
  {
    name: 'words',
    dataPath: 'data/words.json',
    schemaPath: 'schemas/words.schema.json',
  },
  {
    name: 'words index',
    dataPath: 'data/words/index.json',
    schemaPath: 'schemas/words-index.schema.json',
  },
  {
    name: 'maini-vai-mainies items',
    dataPath: 'data/maini-vai-mainies/items.json',
    schemaPath: 'schemas/maini-vai-mainies-items.schema.json',
  },
  {
    name: 'duty-dispatcher roles',
    dataPath: 'data/duty-dispatcher/roles.json',
    schemaPath: 'schemas/duty-dispatcher-roles.schema.json',
  },
  {
    name: 'duty-dispatcher tasks',
    dataPath: 'data/duty-dispatcher/tasks.json',
    schemaPath: 'schemas/duty-dispatcher-tasks.schema.json',
  },
  {
    name: 'market-day products',
    dataPath: 'data/market-day/products.json',
    schemaPath: 'schemas/market-day-products.schema.json',
  },
  {
    name: 'ledus-iet sentences',
    dataPath: 'data/ledus-iet/sentences.json',
    schemaPath: 'schemas/ledus-iet-sentences.schema.json',
  },
  {
    name: 'phone-call ads',
    dataPath: 'data/phone-call/ads.json',
    schemaPath: 'schemas/phone-call-ads.schema.json',
  },
  {
    name: 'cat-missing messages',
    dataPath: 'data/cat-missing/messages.json',
    schemaPath: 'schemas/cat-missing-messages.schema.json',
  },
  {
    name: 'already-done sentences',
    dataPath: 'data/already-done/sentences.json',
    schemaPath: 'schemas/already-done-sentences.schema.json',
  },
  {
    name: 'travel-tracker routes',
    dataPath: 'data/travel-tracker/routes.json',
    schemaPath: 'schemas/travel-tracker-routes.schema.json',
  },
  {
    name: 'form-factory items',
    dataPath: 'data/form-factory/items.json',
    schemaPath: 'schemas/form-factory.schema.json',
  },
  {
    name: 'sentence-surgery passive items',
    dataPath: 'sentence_surgery_pack/sentence_surgery_passive_dataset.json',
    schemaPath: 'schemas/sentence-surgery-passive.schema.json',
  },
];

const ajv = new Ajv({ allErrors: true, strict: false });

async function readJson(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

function formatErrors(errors = []) {
  return errors.map((error) => {
    const instancePath = error.instancePath || '/';
    const message = error.message || 'Invalid value';
    return `  - ${instancePath} ${message}`;
  });
}

async function validateDataset(entry) {
  const dataFile = path.resolve(ROOT, entry.dataPath);
  const schemaFile = path.resolve(ROOT, entry.schemaPath);

  const schema = await readJson(schemaFile);
  const validate = ajv.compile(schema);
  const data = await readJson(dataFile);
  const valid = validate(data);

  if (!valid) {
    const lines = formatErrors(validate.errors);
    console.error(`\nSchema validation failed for ${entry.name}`);
    console.error(`File: ${entry.dataPath}`);
    lines.forEach((line) => console.error(line));
  }

  return valid;
}

async function validateWordChunks() {
  const indexFile = path.resolve(ROOT, 'data/words/index.json');
  const wordsSchemaFile = path.resolve(ROOT, 'schemas/words.schema.json');
  const index = await readJson(indexFile);
  const wordsSchema = await readJson(wordsSchemaFile);
  const validate = ajv.compile(wordsSchema);

  const chunks = Array.isArray(index?.chunks) ? index.chunks : [];
  if (!chunks.length) {
    console.error('\nSchema validation failed for words chunks');
    console.error('File: data/words/index.json');
    console.error('  - /chunks must contain at least one entry');
    return false;
  }

  let ok = true;
  let totalCount = 0;

  // Validate each chunk against the same schema as monolithic `words.json`.
  for (const chunkPath of chunks) {
    const dataFile = path.resolve(ROOT, chunkPath);
    const data = await readJson(dataFile);
    totalCount += Array.isArray(data) ? data.length : 0;
    const valid = validate(data);
    if (!valid) {
      ok = false;
      const lines = formatErrors(validate.errors);
      console.error(`\nSchema validation failed for words chunk`);
      console.error(`File: ${chunkPath}`);
      lines.forEach((line) => console.error(line));
    }
  }

  if (Number.isInteger(index.total) && totalCount !== index.total) {
    // Guard against stale index totals after chunk regeneration.
    ok = false;
    console.error('\nWords chunk total mismatch');
    console.error(`Expected ${index.total}, found ${totalCount}`);
  }

  return ok;
}

async function validateSentenceSurgerySemantics() {
  const dataFile = path.resolve(
    ROOT,
    'sentence_surgery_pack/sentence_surgery_passive_dataset.json',
  );
  const dataset = await readJson(dataFile);
  const items = Array.isArray(dataset?.items) ? dataset.items : [];
  const seenIds = new Set();
  const errors = [];

  items.forEach((item, index) => {
    const label = item?.id || `item ${index + 1}`;
    if (seenIds.has(item?.id)) {
      errors.push(`${label}: duplicate id`);
    }
    seenIds.add(item?.id);

    const wordBank = Array.isArray(item?.word_bank) ? item.word_bank : [];
    const preserveTokens = createPreserveTokenSet(wordBank);
    const brokenTokens = tokenizeSentence(item?.broken_lv, preserveTokens);
    const targetTokens = tokenizeSentence(item?.target_lv, preserveTokens);
    const mismatchIndices = [];
    const tokenCount = Math.max(brokenTokens.length, targetTokens.length);

    for (let tokenIndex = 0; tokenIndex < tokenCount; tokenIndex += 1) {
      if (brokenTokens[tokenIndex] !== targetTokens[tokenIndex]) {
        mismatchIndices.push(tokenIndex);
      }
    }

    if (mismatchIndices.length !== 1) {
      errors.push(`${label}: expected exactly one token mismatch, found ${mismatchIndices.length}`);
      return;
    }

    const mismatchIndex = mismatchIndices[0];
    const error = item?.errors?.[0];
    const wrongToken = brokenTokens[mismatchIndex];
    const correctToken = targetTokens[mismatchIndex];

    if (error?.wrong !== wrongToken || error?.correct !== correctToken) {
      errors.push(`${label}: declared error does not match the broken/target token pair`);
    }
    if (!wordBank.includes(correctToken)) {
      errors.push(`${label}: word bank does not include the exact target token`);
    }
  });

  if (errors.length) {
    console.error('\nSemantic validation failed for sentence-surgery passive items');
    errors.forEach((error) => console.error(`  - ${error}`));
    return false;
  }

  return true;
}

/** A topic word typed in by hand, or changed after its check, has no dictionary behind it. */
async function validateTopicWords() {
  const confirmed = new Map(
    (await readJson(path.resolve(ROOT, 'data/topic-words/confirmed.json'))).map((word) => [
      word.lv,
      word,
    ]),
  );
  const errors = [];
  for (const lang of ['en', 'ru']) {
    const base = path.resolve(ROOT, `data/lv-${lang}`);
    const { units } = await readJson(path.join(base, 'units.json'));
    const seen = new Set();
    for (const { file } of units) {
      const { entries } = await readJson(path.join(base, file));
      for (const { translations, tags } of entries) {
        const topic = getTopic({ tags });
        if (!topic) continue;
        const word = confirmed.get(translations.lv);
        if (!word) errors.push(`${lang}: “${translations.lv}” was never confirmed`);
        else if (word[lang] !== translations[lang] || word.group !== topic)
          errors.push(`${lang}: “${translations.lv}” differs from its confirmed entry`);
        if (seen.has(translations.lv)) errors.push(`${lang}: “${translations.lv}” is listed twice`);
        seen.add(translations.lv);
      }
    }
    for (const lv of confirmed.keys())
      if (!seen.has(lv)) errors.push(`${lang}: “${lv}” is confirmed but in no unit`);
  }
  if (!errors.length) return true;
  console.error('\nTopic words do not match data/topic-words/confirmed.json');
  errors.forEach((error) => console.error(`  - ${error}`));
  return false;
}

/** A text without its recording has no sound button, and nobody would notice. */
async function validateVoice() {
  const texts = await readJson(path.resolve(ROOT, 'data/voice/texts.json'));
  const expected = new Map(texts.map((text) => [path.basename(voiceFile(text)), text]));
  const files = new Set(await fs.readdir(path.resolve(ROOT, 'assets/voice')));
  const missing = [...expected].filter(([file]) => !files.has(file));
  const unused = [...files].filter((file) => !expected.has(file));
  if (!missing.length && !unused.length && expected.size === texts.length) return true;
  console.error('\nassets/voice does not match data/voice/texts.json; see data/voice/README.md');
  missing
    .slice(0, 10)
    .forEach(([file, text]) => console.error(`  - no recording: ${text} (${file})`));
  unused.slice(0, 10).forEach((file) => console.error(`  - no text: ${file}`));
  console.error(`  ${missing.length} missing, ${unused.length} unused`);
  return false;
}

async function main() {
  let ok = true;
  for (const entry of DATASETS) {
    try {
      const valid = await validateDataset(entry);
      if (!valid) ok = false;
    } catch (err) {
      ok = false;
      console.error(`\nFailed to validate ${entry.name}`);
      console.error(`File: ${entry.dataPath}`);
      console.error(err instanceof Error ? err.message : String(err));
    }
  }

  try {
    const validChunks = await validateWordChunks();
    if (!validChunks) ok = false;
  } catch (err) {
    ok = false;
    console.error('\nFailed to validate word chunks');
    console.error(err instanceof Error ? err.message : String(err));
  }

  try {
    const validSentenceSurgery = await validateSentenceSurgerySemantics();
    if (!validSentenceSurgery) ok = false;
  } catch (err) {
    ok = false;
    console.error('\nFailed to validate sentence-surgery semantics');
    console.error(err instanceof Error ? err.message : String(err));
  }

  try {
    if (!(await validateTopicWords())) ok = false;
  } catch (err) {
    ok = false;
    console.error('\nFailed to validate topic words');
    console.error(err instanceof Error ? err.message : String(err));
  }

  try {
    if (!(await validateVoice())) ok = false;
  } catch (err) {
    ok = false;
    console.error('\nFailed to validate the recordings');
    console.error(err instanceof Error ? err.message : String(err));
  }

  if (!ok) {
    process.exitCode = 1;
  } else {
    console.log('Data validation passed.');
  }
}

main();
