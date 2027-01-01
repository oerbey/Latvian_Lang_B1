#!/usr/bin/env node
/**
 * @file scripts/topic-words/check-words.mjs
 * Refuses a new topic word unless open dictionaries confirm it.
 *
 *   node scripts/topic-words/check-words.mjs --sources <folder> --spelling <folder>
 *     --in candidates.json --out result.json
 *
 * data/topic-words/README.md says where the sources come from.
 * A candidate is only { group, lv, en, ru }, where the group is a topic, “adjectives” or “verbs”.
 * A verb of the 1st conjugation also needs { second }, its “tu” form. The sources give the rest:
 *   word      Tēzaurs lists it with the right word type
 *   forms     built from its Tēzaurs declension, then compared with a second source: the table on
 *             tezaurs.lv, the table in Wiktionary or the Latvian spelling dictionary
 *   english   the Latvian entry of Wiktionary, a Wiktionary translation table or the wordnet
 *   russian   a table that links the Latvian and Russian words directly, or through English,
 *             and the Russian word's own entry must lead back to the same English word
 *   duplicate the app must not have it yet
 * One failed check keeps a word out. The meanings still need one read by a person or by Claude:
 * a word with several senses can pass with the wrong one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createSpeller } from './spelling.mjs';
import { buildVerbForms } from './verb-forms.mjs';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(' ')
    .split('--')
    .filter(Boolean)
    .map((part) => part.trim().split(/\s+/)),
);
const SRC = args.sources;
const read = (file) => fs.readFileSync(path.join(SRC, file), 'utf8');
const lines = (file) => read(file).split('\n').filter(Boolean);
const push = (map, key, value) => map.set(key, [...(map.get(key) ?? []), value]);
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&#39;', '’')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim();
const unstress = (text) =>
  text
    .normalize('NFD')
    .replace(/\u0301/g, '')
    .normalize('NFC');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text, word) =>
  new RegExp(`(^|[^\\p{L}])${escape(word)}($|[^\\p{L}])`, 'iu').test(text);

/* ---------- sources ---------- */
const tezaurs = new Map();
/** references.txt has the words Tēzaurs lists under another headword, such as “latvietis”. */
for (const file of ['entries', 'references']) {
  for (const line of lines(`gh_Tezaurs/wordlists/${file}.txt`)) {
    const [lemma, , pos, paradigm, ...stems] = line.split('\t');
    push(tezaurs, lemma, { pos, paradigm, stems: stems.slice(0, 3) });
  }
}
const readWiktionary = (file) => {
  const entries = new Map();
  for (const line of lines(file)) {
    const [head, body] = line.split('\t');
    const [lemma, ...forms] = head.split('|');
    push(entries, lemma, { forms, gloss: plain(body.replaceAll('<li>', ' • ')) });
  }
  return entries;
};
const lvEntries = readWiktionary(
  'gh_Wiktionary-Dictionaries/Latvian-English Wiktionary dictionary.tsv',
);
const ruEntries = readWiktionary(
  'gh_Wiktionary-Dictionaries/Russian-English Wiktionary dictionary.tsv',
);

/** Translation tables of English entries: "ticket / pass for transportation" -> words. */
const readTables = (file) => {
  const rows = [];
  for (const line of lines(file)) {
    const { title, contenthtml } = JSON.parse(line.replace(/,\s*$/, ''));
    // An English word with several origins has headings such as “etymology 1 ⟶ noun”.
    const parts = contenthtml.split(/<span class="word-type">(?:[^<]*⟶ )?([a-z ]+)<\/span>\s*<ul>/);
    for (let i = 1; i < parts.length; i += 2) {
      for (const item of parts[i + 1].split('<li style="margin-bottom: 0.5em;">').slice(1)) {
        // Most translations have a pop-up with their transliteration, the others are plain text.
        const words = [
          ...item.matchAll(/<span onmouseover='[^']*'>([^<]+)<\/span>|<li>([^<]+)<\/li>/g),
        ].map(([, popup, text]) => unstress((popup ?? text).trim()));
        rows.push({ en: title, pos: parts[i], sense: plain(item.split('<ul>')[0]), words });
      }
    }
  }
  return rows;
};
const lvTables = readTables('gh_east-central-european-dicts/Latvian/en-lv-enwiktionary_th.json');
const ruTables = readTables('ru7/en-ru-enwiktionary_th.json');

/** Wordnet sets: the same set number means the same meaning in every language. */
const readSets = (file) => {
  const sets = new Map();
  for (const line of lines(file)) {
    const [set, type, word] = line.split('\t');
    if (type?.endsWith('lemma')) push(sets, set, word);
  }
  return sets;
};
const lvSets = readSets('gh_omw-data/wns/wikt/wn-wikt-lav.tab');
const ruSets = readSets('gh_omw-data/wns/wikt/wn-wikt-rus.tab');
const enSets = readSets('gh_omw-data/wns/eng/wn-data-eng.tab');

const pagesFile = path.join(path.dirname(args.in), 'tezaurs-pages.json');
/** What tezaurs.lv shows for a word: { forms: one string a row, english: its WordNet translations }. */
const pages = fs.existsSync(pagesFile) ? JSON.parse(fs.readFileSync(pagesFile, 'utf8')) : {};
const glossOf = (lv) =>
  [...(lvEntries.get(lv) ?? []).map((entry) => entry.gloss), pages[lv]?.english ?? ''].join(' • ');

/* ---------- forms ---------- */
const CASES = ['nom', 'gen', 'dat', 'acc', 'loc'];
const NOUNS = {
  1: {
    drop: 's',
    name: '1st, masculine',
    sg: ['s', 'a', 'am', 'u', 'ā'],
    pl: ['i', 'u', 'iem', 'us', 'os'],
  },
  2: {
    drop: 'š',
    name: '1st, masculine',
    sg: ['š', 'a', 'am', 'u', 'ā'],
    pl: ['i', 'u', 'iem', 'us', 'os'],
  },
  3: {
    drop: 'is',
    name: '2nd, masculine',
    sg: ['is', '~a', 'im', 'i', 'ī'],
    pl: ['~i', '~u', '~iem', '~us', '~os'],
  },
  4: {
    drop: 's',
    name: '2nd, masculine',
    sg: ['s', 's', 'im', 'i', 'ī'],
    pl: ['~i', '~u', '~iem', '~us', '~os'],
  },
  6: {
    drop: 'us',
    name: '3rd, masculine',
    sg: ['us', 'us', 'um', 'u', 'ū'],
    pl: ['i', 'u', 'iem', 'us', 'os'],
  },
  7: {
    drop: 'a',
    name: '4th, feminine',
    sg: ['a', 'as', 'ai', 'u', 'ā'],
    pl: ['as', 'u', 'ām', 'as', 'ās'],
  },
  9: {
    drop: 'e',
    name: '5th, feminine',
    sg: ['e', 'es', 'ei', 'i', 'ē'],
    pl: ['es', '~u', 'ēm', 'es', 'ēs'],
  },
};
const PLURAL_ENDING = { 1: 'i', 7: 'as', 9: 'es' };
/** Tēzaurs also lists the singular; the singular is not the everyday word here. */
const PLURAL_WORDS = new Set(['atkritumi', 'sāpes']);
const SOFT = [
  ['sn', 'šņ'],
  ['zn', 'žņ'],
  ['sl', 'šļ'],
  ['zl', 'žļ'],
  ['ll', 'ļļ'],
  ['nn', 'ņņ'],
  ['dz', 'dž'],
  ['b', 'bj'],
  ['p', 'pj'],
  ['m', 'mj'],
  ['v', 'vj'],
  ['c', 'č'],
  ['d', 'ž'],
  ['t', 'š'],
  ['s', 'š'],
  ['z', 'ž'],
  ['l', 'ļ'],
  ['n', 'ņ'],
];
const soften = (stem) => {
  const [from, to] = SOFT.find(([end]) => stem.endsWith(end)) ?? ['', ''];
  return from ? stem.slice(0, -from.length) + to : stem;
};
const row = (stem, endings) =>
  Object.fromEntries(
    endings.map((end, i) => [CASES[i], end[0] === '~' ? soften(stem) + end.slice(1) : stem + end]),
  );

function buildForms(lv, paradigm, group) {
  if (group === 'adjectives') {
    const stem = lv.slice(0, -1);
    return {
      type: 'indefinite',
      m: { sg: row(stem, [lv.at(-1), 'a', 'am', 'u', 'ā']), pl: row(stem, NOUNS[1].pl) },
      f: { sg: row(stem, NOUNS[7].sg), pl: row(stem, NOUNS[7].pl) },
    };
  }
  const table = NOUNS[paradigm];
  if (!table) return null;
  const plural = PLURAL_ENDING[paradigm];
  if (plural && lv.endsWith(plural) && !lv.endsWith(table.drop)) {
    const stem = lv.slice(0, -plural.length);
    return { type: table.name, pl: row(stem, table.pl) };
  }
  const stem = lv.slice(0, -table.drop.length);
  const forms = { type: table.name, sg: row(stem, table.sg) };
  if (paradigm !== '6') forms.pl = row(stem, table.pl);
  return forms;
}
const tablesOf = (forms) => {
  if (forms.m) return [forms.m.sg, forms.m.pl, forms.f.sg, forms.f.pl];
  return forms.past ? [forms.present, forms.past, forms.future] : [forms.sg, forms.pl];
};
const flat = (forms) => tablesOf(forms).flatMap((table) => Object.values(table ?? {}));

const isWord = createSpeller(args.spelling);

/**
 * Compare with every second source there is. One that disagrees refuses the word, except that a
 * plural nobody confirms is dropped: Wiktionary gives izglītība and pasts in the singular only.
 */
function confirmForms(lv, forms) {
  const agree = [];
  const problems = [];
  let result = forms;
  if (pages[lv]?.forms) {
    const mine = tablesOf(forms).map((table) => Object.values(table ?? {}).join(' '));
    if (pages[lv].forms.every((text, i) => text === mine[i])) agree.push('tezaurs.lv table');
    else problems.push(`differs from tezaurs.lv: ${mine.join(' / ')}`);
  }
  const listed = (lvEntries.get(lv) ?? []).find(({ forms: all }) => all.length > 2);
  if (listed) {
    const known = new Set([lv, ...listed.forms]);
    const missing = (part) => flat(part).filter((form) => !known.has(form));
    if (missing(forms).length && forms.sg && !missing({ sg: forms.sg }).length) {
      result = { type: `${forms.type}, singular only`, sg: forms.sg };
    }
    const left = missing(result);
    if (left.length) problems.push(`not in Wiktionary's table: ${left.join(', ')}`);
    else agree.push('Wiktionary table');
  }
  if (flat(result).every(isWord)) agree.push('spelling dictionary');
  if (!agree.length) problems.push('no second source');
  return { forms: result, agree, problems };
}

/* ---------- meanings ---------- */
/** The sources list a verb without its “to”. */
const split = (text) => text.split(',').map((part) => part.trim().replace(/^to /, ''));

function confirmEnglish({ lv, en }) {
  const gloss = (lvEntries.get(lv) ?? []).map((entry) => entry.gloss).join(' • ');
  const page = pages[lv]?.english ?? '';
  return split(en).map((word) => {
    const found = [];
    if (mentions(gloss, word)) found.push('Latvian entry');
    if (mentions(page, word)) found.push('WordNet translation on tezaurs.lv');
    const table = lvTables.find(
      (t) => [t.en.toLowerCase(), t.sense].includes(word) && t.words.includes(lv),
    );
    if (table) found.push(`translation table “${table.en}: ${table.sense}”`);
    for (const [set, words] of lvSets) {
      if (words.includes(lv) && enSets.get(set)?.includes(word)) found.push(`wordnet set ${set}`);
    }
    return { word, found };
  });
}

function confirmRussian({ lv, en, ru }) {
  const back = split(en).filter((word) =>
    (ruEntries.get(ru) ?? []).some(({ gloss }) => mentions(gloss, word)),
  );
  const direct = [];
  for (const table of lvTables.filter(({ words }) => words.includes(lv))) {
    const same = ruTables.find(
      (t) =>
        t.en === table.en && t.pos === table.pos && t.sense === table.sense && t.words.includes(ru),
    );
    if (same) direct.push(`translation table “${table.en}: ${table.sense}”`);
  }
  for (const [set, words] of lvSets) {
    if (words.includes(lv) && ruSets.get(set)?.includes(ru)) {
      direct.push(`wordnet set ${set} (${enSets.get(set)?.slice(0, 3).join(', ')})`);
    }
  }
  const gloss = glossOf(lv);
  const through = split(en)
    .filter((word) => mentions(gloss, word))
    .flatMap((word) => ruTables.filter((t) => t.en.toLowerCase() === word && t.words.includes(ru)))
    .map((t) => `“${t.en}: ${t.sense}”`);
  return { back, direct, through };
}

/* ---------- the app's own words ---------- */
const appWords = new Set();
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.json')) {
      for (const [, word] of fs
        .readFileSync(full, 'utf8')
        .matchAll(/"(?:lv|lemma)":\s*"([^"]+)"/g)) {
        appWords.add(word.toLowerCase());
      }
    }
  }
};
walk('data');
const appVerbs = JSON.parse(fs.readFileSync('data/words.json', 'utf8'));

/* ---------- run ---------- */
const confirmed = [];
const refused = [];
for (const word of JSON.parse(fs.readFileSync(args.in, 'utf8'))) {
  const problems = [];
  const wanted =
    { adjectives: ['13', '14'], verbs: ['15', '16', '17', '20'] }[word.group] ?? Object.keys(NOUNS);
  const lemma = tezaurs.get(word.lv)?.find(({ paradigm }) => wanted.includes(paradigm));
  if (!tezaurs.has(word.lv)) problems.push('word: not in Tēzaurs');
  else if (!lemma) problems.push('word: Tēzaurs gives no usable table of forms');
  if (appWords.has(word.lv)) problems.push('duplicate: already in the app');

  let forms =
    lemma &&
    (word.group === 'verbs'
      ? buildVerbForms(word.lv, lemma, word.second)
      : buildForms(word.lv, lemma.paradigm, word.group));
  if (forms && PLURAL_WORDS.has(word.lv)) forms = { type: forms.type, pl: forms.pl };
  const check = forms ? confirmForms(word.lv, forms) : { agree: [], problems: ['none'] };
  forms = check.forms;
  problems.push(...check.problems.map((text) => `forms: ${text}`));

  const english = confirmEnglish(word);
  const weak = english.filter(({ found }) => !found.length).map((e) => e.word);
  if (weak.length) problems.push(`english: no source for “${weak.join(', ')}”`);

  // Saved results and answers go by the translation, so two verbs must not share one.
  const twin =
    word.group === 'verbs' && appVerbs.find(({ en, ru }) => en === word.en || ru === word.ru);
  if (twin) problems.push(`duplicate: “${twin.lv}” already has this translation`);

  const russian = confirmRussian(word);
  if (!russian.back.length) problems.push(`russian: the entry of “${word.ru}” does not lead back`);
  if (!russian.direct.length && !russian.through.length)
    problems.push('russian: no table links the words');

  const result = {
    ...word,
    forms,
    sources: {
      word: lemma ? `Tēzaurs, paradigm ${lemma.paradigm}` : null,
      forms: check.agree,
      english: english.map(({ word: w, found }) => `${w}: ${found.join('; ') || 'NOT CONFIRMED'}`),
      russian: russian.direct.length
        ? russian.direct
        : russian.through.map((t) => `through English ${t}`),
      russianLink: russian.direct.length
        ? 'direct'
        : russian.through.length
          ? 'through English'
          : 'none',
    },
  };
  if (problems.length) refused.push({ ...result, problems });
  else confirmed.push(result);
}
fs.writeFileSync(args.out, `${JSON.stringify({ confirmed, refused }, null, 2)}\n`);
console.log(`${confirmed.length} confirmed, ${refused.length} refused`);
for (const { lv, problems } of refused) console.log(`  ${lv} — ${problems.join(' | ')}`);
console.log(
  'russian through English:',
  confirmed
    .filter((w) => w.sources.russianLink !== 'direct')
    .map((w) => w.lv)
    .join(', '),
);
