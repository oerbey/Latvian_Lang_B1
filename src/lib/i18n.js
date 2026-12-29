/**
 * i18n.js — The one language of the site: Latvian, English or Russian.
 *
 * language.js picks it before the page is drawn. Await `loadLanguage()` once before calling `t()`.
 * Static texts are marked in the HTML: `data-i18n="common.next"` for the text of an element,
 * `data-i18n-attrs="aria-label:common.close"` for attributes, separated by `;`.
 */
import { assetUrl } from './paths.js';
import { loadAppState, saveAppState } from './storage.js';

export const LANGUAGES = Object.freeze({ lv: 'Latviešu', en: 'English', ru: 'Русский' });

/** Sent before the language changes; an exercise cancels it to keep an unfinished round. */
export const LANGUAGE_CHANGE_EVENT = 'llb1:language-change';

let strings = {};
let pending = null;

export function getLanguage() {
  if (typeof document === 'undefined') return 'en';
  const code = document.documentElement.lang.slice(0, 2);
  return Object.hasOwn(LANGUAGES, code) ? code : 'en';
}

/**
 * The language of word translations. Latvian texts still need a translation, so the exercise's
 * own choice counts only there.
 * @param {string | null} [saved]
 * @returns {'en' | 'ru'}
 */
export function getTranslationLanguage(saved = 'en') {
  const site = getLanguage();
  if (site !== 'lv') return /** @type {'en' | 'ru'} */ (site);
  return saved === 'ru' ? 'ru' : 'en';
}

async function fetchStrings(language) {
  try {
    const response = await fetch(assetUrl(`i18n/${language}.json`));
    if (response.ok) return await response.json();
  } catch {
    // The bundled copy below also serves a page that is offline.
  }
  // @ts-ignore The bundle is a plain script that fills a global.
  if (!window.__LL_I18N__) await import('../../i18n/offline.js').catch(() => {});
  return window.__LL_I18N__?.[language] ?? {};
}

/** Load the texts and translate the page; every caller shares one download. */
export function loadLanguage() {
  pending ??= fetchStrings(getLanguage()).then((loaded) => {
    strings = loaded;
    translatePage();
    document.documentElement.style.removeProperty('visibility');
    return strings;
  });
  return pending;
}

/** Supply the texts directly, for tests that run without a page. */
export function setStrings(value) {
  strings = value;
}

function lookup(key) {
  return key.split('.').reduce((value, part) => value?.[part], strings);
}

/** Text for a dotted key, with `{name}` placeholders filled. A missing key shows itself. */
export function t(key, values = {}) {
  const text = lookup(key);
  if (typeof text !== 'string') return key;
  return text.replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match));
}

/** Whether the loaded texts have this key. */
export function hasText(key) {
  return typeof lookup(key) === 'string';
}

/** @param {ParentNode} [root] */
export function translatePage(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    const key = /** @type {HTMLElement} */ (node).dataset.i18n;
    if (hasText(key)) node.textContent = t(key);
  }
  for (const node of root.querySelectorAll('[data-i18n-attrs]')) {
    for (const pair of /** @type {HTMLElement} */ (node).dataset.i18nAttrs.split(';')) {
      const [name, key] = pair.split(':');
      if (hasText(key)) node.setAttribute(name, t(key));
    }
  }
  // English and Russian pages translate words into their own language, so there is nothing to choose.
  for (const node of root.querySelectorAll('[data-translation-choice]')) {
    /** @type {HTMLElement} */ (node).hidden = getLanguage() !== 'lv';
  }
}

/**
 * Keep the choice for every page and show this one in the new language. The page is loaded again,
 * so exercises continue from their saved progress.
 */
export function changeLanguage(language) {
  if (language === getLanguage()) return;
  const event = new CustomEvent(LANGUAGE_CHANGE_EVENT, { cancelable: true });
  if (!window.dispatchEvent(event)) return;
  saveAppState({ ...loadAppState(), language });
  window.location.reload();
}

/**
 * Ask before the language changes in the middle of a round that cannot be resumed.
 * @param {() => boolean} isRunning
 */
export function protectRound(isRunning) {
  window.addEventListener(LANGUAGE_CHANGE_EVENT, (event) => {
    if (isRunning() && !window.confirm(t('common.confirmLanguage'))) event.preventDefault();
  });
}
