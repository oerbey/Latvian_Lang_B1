/**
 * week1/data.js — Texts and vocabulary for the prefixed movement verbs.
 * Both are fetched, with the copies bundled into the page as the offline fallback.
 */
import { assetUrl } from '../../lib/paths.js';

async function fetchJson(path) {
  const response = await fetch(assetUrl(path));
  if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`);
  return response.json();
}

/** @returns {Promise<{ lang: string, copy: any }>} English texts stand in for a missing language. */
export async function loadCopy(lang) {
  try {
    return { lang, copy: (await fetchJson(`i18n/${lang}.json`)).week1 };
  } catch (err) {
    console.warn('Failed to fetch translations', lang, err);
  }
  const bundled = window.__LL_I18N__ || {};
  if (bundled[lang]) return { lang, copy: bundled[lang].week1 };
  if (bundled.en) return { lang: 'en', copy: bundled.en.week1 };
  throw new Error('Failed to load translations');
}

/** @param {string} lang the language of the translations: 'en' or 'ru' */
export async function loadVocabulary(lang) {
  const base = `data/lv-${lang}/`;
  try {
    const [index, forge] = await Promise.all([
      fetchJson(`${base}units.json`),
      fetchJson(`${base}forge.json`),
    ]);
    const units = await Promise.all(index.units.map((unit) => fetchJson(base + unit.file)));
    return { units, forge: forge.entries || [], notes: forge.notes || {} };
  } catch (err) {
    console.warn('Failed to fetch vocabulary', lang, err);
  }
  const bundled = window.__WEEK1_VOCAB__?.[`lv-${lang}`];
  if (!bundled) throw new Error(`Offline vocabulary for lv-${lang} not available`);
  return {
    units: bundled.index.units.map((unit) => bundled.units[unit.file]).filter(Boolean),
    forge: bundled.forge?.entries || [],
    notes: bundled.forge?.notes || {},
  };
}
