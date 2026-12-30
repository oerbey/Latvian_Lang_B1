/**
 * @file scripts/topic-words/spelling.mjs
 * Looks a word form up in a Hunspell dictionary without expanding all of its forms first, which
 * takes minutes for Latvian. Handles the suffix rules only: the forms checked here have no prefix.
 */
import fs from 'node:fs';
import path from 'node:path';

/** @param {string} dir a folder with index.aff and index.dic, as in the npm package dictionary-lv */
export function createSpeller(dir) {
  const readLines = (file) => fs.readFileSync(path.join(dir, file), 'utf8').split('\n');

  const rules = new Map();
  for (const line of readLines('index.aff')) {
    const [type, flag, strip, ending, condition] = line.trim().split(/\s+/);
    if (type !== 'SFX' || condition === undefined) continue;
    const added = ending.split('/')[0].replace(/^0$/, '');
    const rule = {
      flag,
      strip: strip === '0' ? '' : strip,
      fits: new RegExp(`${condition === '.' ? '' : condition}$`, 'u'),
    };
    rules.set(added, [...(rules.get(added) ?? []), rule]);
  }

  const stems = new Map();
  for (const line of readLines('index.dic').slice(1)) {
    const [word, flags = ''] = line.trim().split(/\s/)[0].split('/');
    stems.set(word, new Set([...(stems.get(word) ?? []), ...flags]));
  }

  return (form) => {
    if (stems.has(form)) return true;
    for (let cut = 0; cut <= form.length; cut += 1) {
      for (const { flag, strip, fits } of rules.get(form.slice(cut)) ?? []) {
        const stem = form.slice(0, cut) + strip;
        if (fits.test(stem) && stems.get(stem)?.has(flag)) return true;
      }
    }
    return false;
  };
}
