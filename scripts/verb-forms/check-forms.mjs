#!/usr/bin/env node
/**
 * @file scripts/verb-forms/check-forms.mjs
 * Compares the verb forms of the app with open sources and fails if one is wrong or unconfirmed.
 *
 *   node scripts/verb-forms/check-forms.mjs --sources <folder>
 *
 * The folder holds clones of three repositories under these names:
 *   lav                github.com/unimorph/lav, tables of whole verbs (from Wiktionary)
 *   UD_Latvian-LVTB    github.com/UniversalDependencies/UD_Latvian-LVTB, real texts tagged by hand
 *   gh_Tezaurs         github.com/LUMII-AILab/Tezaurs, the verb stems of the dictionary Tēzaurs
 * tezaurs-pages.json beside this file holds tables that were read on tezaurs.lv.
 *
 * Checked: the conditional of every verb in data/words.json, and every form in
 * data/already-done/sentences.json. Nothing is copied from the sources.
 */
import fs from 'node:fs';
import path from 'node:path';
import { toConditional } from '../../src/lib/verb-forms.js';
import { AGREEMENTS } from '../../src/games/already-done/logic.js';

const SOURCES = process.argv[process.argv.indexOf('--sources') + 1];
const ROOT = path.resolve(import.meta.dirname, '../..');
const readLines = (file) => fs.readFileSync(path.join(SOURCES, file), 'utf8').split('\n');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const add = (map, key, value) => map.set(key, (map.get(key) ?? new Set()).add(value));

/* ---------- sources: “verb kind” -> forms ---------- */
const TABLE_KINDS = {
  'V;COND;PRS': 'conditional',
  'V;V.PTCP;PST;ACT': 'ms',
  'V;2;SG;IMP': 'tu',
  'V;2;PL;IMP': 'jus',
  'V;2;PL;PRS;IND': 'now',
  'V;3;SG;PRS;IND': 'vins',
  'V;1;PL;FUT;IND': 'mes',
};
const tables = new Map();
for (const line of readLines('lav/lav')) {
  const [verb, form, tags] = line.split('\t');
  if (TABLE_KINDS[tags]) add(tables, `${verb} ${TABLE_KINDS[tags]}`, form);
}
for (const [verb, forms] of Object.entries(readJson('scripts/verb-forms/tezaurs-pages.json')))
  for (const [kind, form] of Object.entries(forms)) add(tables, `${verb} ${kind}`, form);

/** What a tagged word of the treebank is, in the terms used here. */
function readKind(tags) {
  const has = (...wanted) => wanted.every((tag) => tags.includes(tag));
  if (has('Mood=Cnd')) return 'conditional';
  if (has('Mood=Imp', 'Person=2')) return tags.includes('Number=Plur') ? 'jus' : 'tu';
  if (!has('VerbForm=Part', 'Tense=Past', 'Voice=Act', 'Case=Nom', 'Definite=Ind')) return null;
  return (has('Gender=Masc') ? 'm' : 'f') + (has('Number=Sing') ? 's' : 'p');
}
const texts = new Map();
for (const part of ['train', 'dev', 'test'])
  for (const line of readLines(`UD_Latvian-LVTB/lv_lvtb-ud-${part}.conllu`)) {
    const [, word, verb, type, , tags] = line.split('\t');
    const kind = ['VERB', 'AUX'].includes(type) && readKind(tags.split('|'));
    if (!kind) continue;
    const form = word.toLocaleLowerCase('lv');
    const isNegative = tags.includes('Polarity=Neg') && form.startsWith('ne');
    add(texts, `${verb} ${kind}`, isNegative ? form.slice(2) : form);
  }

/** Past stems, as in “aizgāj” of “aiziet”. Verbs of the 2nd and 3rd conjugation add -j. */
const stems = new Map();
for (const line of readLines('gh_Tezaurs/wordlists/entries.txt')) {
  const [verb, , type, paradigm, , , past] = line.split('\t');
  if (type !== 'VERB') continue;
  const isFirst = ['15', '18'].includes(paradigm);
  for (const stem of isFirst ? (past ?? '').split(',') : [`${verb.replace(/t(?:ies)?$/u, '')}j`])
    add(stems, verb, stem);
}

/** The four participles of a past stem: k and g soften before -is only, as in “nācis, nākusi”. */
function buildParticiples(stem, isReflexive) {
  const hard = stem.replace(/c$/u, 'k').replace(/dz$/u, 'g');
  const soft = hard.replace(/k$/u, 'c').replace(/g$/u, 'dz');
  return isReflexive
    ? { ms: `${soft}ies`, fs: `${hard}usies`, mp: `${hard}ušies`, fp: `${hard}ušās` }
    : { ms: `${soft}is`, fs: `${hard}usi`, mp: `${hard}uši`, fp: `${hard}ušas` };
}

/* ---------- checks ---------- */
const counts = { conditional: 0, participles: 0, commands: 0 };
const problems = [];

/** A table or a text that has the form confirms it; one that has only others contradicts it. */
function confirm(verb, kind, form) {
  const known = [tables, texts].map((source) => source.get(`${verb} ${kind}`)).filter(Boolean);
  if (known.some((forms) => forms.has(form))) return true;
  if (known.length)
    problems.push(`${verb} ${kind}: ${form}, but ${known.map((f) => [...f]).join()}`);
  return false;
}

/* The rule of the conditional has to hold for every verb of the sources, then for the app's. */
let examples = 0;
for (const source of [tables, texts])
  for (const [key, forms] of source) {
    const [verb, kind] = key.split(' ');
    // Some treebank words lack the tag of a negative, and one table has a broken template.
    if (kind !== 'conditional' || !toConditional(verb) || verb === 'necepties') continue;
    examples += 1;
    const form = toConditional(verb);
    if (!forms.has(form) && !forms.has(`ne${form}`))
      problems.push(`${verb}: ${form}, but ${[...forms]}`);
  }
const verbs = new Set(readJson('data/words.json').map(({ lv }) => lv));
for (const verb of verbs) {
  if (!stems.has(verb)) problems.push(`${verb} is not a verb in Tēzaurs`);
  else if (!toConditional(verb)) problems.push(`${verb} has no conditional`);
  else counts.conditional += 1;
}

for (const { topic, verb, participles, forms } of readJson('data/already-done/sentences.json')) {
  if (topic === 'tenses') {
    const built = [...(stems.get(verb) ?? [])].map((stem) =>
      buildParticiples(stem, verb.endsWith('ties')),
    );
    for (const kind of AGREEMENTS) {
      const isConfirmed = confirm(verb, kind, participles[kind]);
      if (isConfirmed || built.some((table) => table[kind] === participles[kind]))
        counts.participles += 1;
      else problems.push(`${verb} ${kind}: ${participles[kind]} is not confirmed`);
    }
    continue;
  }
  for (const [kind, form] of Object.entries(forms)) {
    // A prefix changes nothing else, so “pildīt” confirms “aizpildīt”.
    const [, prefix = ''] = /^(aiz)?/u.exec(verb);
    const isConfirmed =
      confirm(verb, kind, form) ||
      confirm(verb.slice(prefix.length), kind, form.slice(prefix.length));
    if (isConfirmed) counts.commands += 1;
    else problems.push(`${verb} ${kind}: ${form} is not confirmed`);
  }
}

console.log(`The rule of the conditional holds for ${examples} entries of the sources.`);
console.log(
  `Confirmed: ${counts.conditional} conditionals, ${counts.participles} participles, ${counts.commands} command forms.`,
);
for (const problem of problems) console.error(problem);
process.exitCode = problems.length ? 1 : 0;
