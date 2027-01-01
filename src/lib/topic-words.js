/**
 * topic-words.js — Everyday words by topic, checked against dictionaries before they are added.
 * data/topic-words/README.md says how; the units are built from data/topic-words/confirmed.json.
 */

/** @type {ReadonlyArray<{ id: string, name: string, file: string }>} */
export const TOPICS = Object.freeze([
  { id: 'home', name: 'Mājoklis', file: 'units/majoklis.json' },
  { id: 'health', name: 'Veselība', file: 'units/veseliba.json' },
  { id: 'transport', name: 'Satiksme', file: 'units/satiksme.json' },
  { id: 'services', name: 'Pakalpojumi un nauda', file: 'units/pakalpojumi-un-nauda.json' },
  { id: 'work', name: 'Darbs un izglītība', file: 'units/darbs-un-izglitiba.json' },
  { id: 'people', name: 'Ģimene un cilvēki', file: 'units/gimene-un-cilveki.json' },
  { id: 'nature', name: 'Daba un laikapstākļi', file: 'units/daba-un-laikapstakli.json' },
  { id: 'leisure', name: 'Brīvais laiks un kultūra', file: 'units/brivais-laiks-un-kultura.json' },
  { id: 'society', name: 'Valsts un sabiedrība', file: 'units/valsts-un-sabiedriba.json' },
  { id: 'media', name: 'Saziņa un mediji', file: 'units/sazina-un-mediji.json' },
  { id: 'common', name: 'Biežākie vārdi', file: 'units/biezakie-vardi.json' },
  { id: 'adjectives', name: 'Īpašības vārdi', file: 'units/ipasibas-vardi.json' },
]);

const TAG = 'topic:';

/** @returns {string} the topic of a unit entry, or '' for the verbs of the older units */
export function getTopic({ tags = [] }) {
  return tags.find((tag) => tag.startsWith(TAG))?.slice(TAG.length) ?? '';
}
