/**
 * @file scripts/voice/texts.mjs
 * Build script: lists every Latvian text the exercises can say in data/voice/texts.json.
 *
 * A push that changes the list starts .github/workflows/record-voice.yml, which records what has
 * no file yet. See data/voice/README.md.
 *
 * Usage: node scripts/voice/texts.mjs            write the list and delete recordings it dropped
 *        node scripts/voice/texts.mjs --missing  print the recordings still to be made, as JSON
 */
import { access, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { voiceFile } from '../../src/lib/voice-file.js';

const LIST = 'data/voice/texts.json';
const FOLDER = 'assets/voice';

const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  );

/**
 * Latvian spelling does not show whether an “e” is broad or narrow, and in some verbs only that
 * tells two forms apart: “es nesu” now and “es nesu” yesterday, “tu nes” and “viņš nes”. One
 * recording cannot serve both, so these tenses are left out and the page shows no sound for them.
 */
function hasUnclearE({ lv, conj }, tense) {
  if (tense === 'future') return false;
  const [, root, suffix] = /^(.*?)([oāēī]?)t(?:ies)?$/.exec(lv);
  const isDerived = Boolean(suffix) && /[aāeēiīouū]/.test(root);
  const lastVowel = (isDerived ? root : root + suffix).match(/ie|ei|[aāeēiīouū]/g)?.at(-1);
  if (!['e', 'ē'].includes(lastVowel)) return false;
  // “meklēt, meklēju” keeps its suffix; “cerēt, ceru” drops it, but only in the present.
  return !isDerived || (tense === 'present' && !/j(u|os)$/.test(conj.present['1s'] ?? ''));
}

/** Darbības Vārdi says the form it asks for, so a verb comes with its forms. */
const verbTexts = (verb) => [
  verb.lv,
  ...Object.entries(verb.conj ?? {}).flatMap(([tense, forms]) =>
    hasUnclearE(verb, tense) ? [] : Object.values(forms),
  ),
];

async function collect() {
  const { units } = await read('data/lv-en/units.json');
  const lists = await Promise.all(units.map(({ file }) => read(`data/lv-en/${file}`)));
  const texts = [
    ...(await read('data/words.json')).flatMap(verbTexts),
    ...lists.flatMap(({ entries }) => entries.map(({ translations }) => translations.lv)),
    ...(await read('data/personality/words.json')).map(({ lv }) => lv),
    ...(await read('data/topic-words/sentences.json')).map(({ lv }) => lv.replace(/[[\]]/g, '')),
    ...(await read('data/phone-call/ads.json')).flatMap(({ questions }) =>
      questions.flatMap(({ question, reply }) => [question, reply]),
    ),
    ...(await read('data/cat-missing/messages.json')).map(({ text }) => text),
  ];
  return [...new Set(texts.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'lv'));
}

/** The voice reads letters and digits by the rules of running text, so they are spelled out. */
const SPELLED = {
  A2: 'ā divi',
  B1: 'bē viens',
  '18.': 'astoņpadsmitajā',
  50: 'piecdesmit',
  '112.': 'viens viens divi.',
};

function toSpoken(text) {
  const spelled = text
    .split(' ')
    .map((word) => SPELLED[word] ?? word)
    .join(' ');
  if (/\d/.test(spelled)) throw new Error(`Write the number in words: ${text}`);
  // A word on its own gets a full stop, which gives it the melody of a finished statement.
  return /[.?!]$/.test(spelled) ? spelled : `${spelled}.`;
}

if (process.argv.includes('--missing')) {
  const jobs = [];
  for (const text of await read(LIST)) {
    const file = voiceFile(text);
    if (!(await exists(file)))
      jobs.push({ file, text: toSpoken(text), sentence: /[.?!]$/.test(text) });
  }
  console.log(JSON.stringify(jobs));
} else {
  const texts = await collect();
  texts.forEach(toSpoken);
  await writeFile(LIST, `${JSON.stringify(texts, null, 2)}\n`);
  const used = new Set(texts.map((text) => path.basename(voiceFile(text))));
  const files = (await readdir(FOLDER).catch(() => [])).filter((name) => name.endsWith('.mp3'));
  const unused = files.filter((name) => !used.has(name));
  await Promise.all(unused.map((name) => unlink(path.join(FOLDER, name))));
  console.log(
    `${texts.length} texts, ${used.size - (files.length - unused.length)} to record, ${unused.length} old recordings deleted`,
  );
}
