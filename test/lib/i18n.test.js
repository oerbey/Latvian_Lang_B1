import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import {
  getLanguage,
  getTranslationLanguage,
  hasText,
  setStrings,
  t,
  translatePage,
} from '../../src/lib/i18n.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const pages = readdirSync(root).filter(
  (name) => name.endsWith('.html') && read(name).includes('data-site-nav'),
);

/** @param {string} html */
function withPage(html, language, run) {
  const { window } = new JSDOM(`<html lang="${language}"><body>${html}</body></html>`);
  const previous = globalThis.document;
  globalThis.document = window.document;
  try {
    return run(window.document);
  } finally {
    globalThis.document = previous;
  }
}

test('texts fill their placeholders and a missing key shows itself', () => {
  setStrings({ a: { hello: 'Hi {name}, {name}! {other}' } });
  assert.equal(t('a.hello', { name: '$& Anna' }), 'Hi $& Anna, $& Anna! {other}');
  assert.equal(t('a.nothing'), 'a.nothing');
  assert.equal(t('a'), 'a');
  assert.equal(hasText('a.hello'), true);
});

test('marked elements and attributes are translated, unknown keys keep their text', () => {
  setStrings({ a: { text: 'Teksts', label: 'Apraksts' } });
  const html = `<p data-i18n="a.text" data-i18n-attrs="title:a.label;aria-label:a.text">x</p>
    <i data-i18n="a.missing">kept</i><section data-translation-choice></section>`;
  withPage(html, 'ru', (document) => {
    translatePage(document);
    const p = document.querySelector('p');
    assert.deepEqual(
      [p.textContent, p.title, p.ariaLabel ?? p.getAttribute('aria-label')],
      ['Teksts', 'Apraksts', 'Teksts'],
    );
    assert.equal(document.querySelector('i').textContent, 'kept');
    assert.equal(document.querySelector('section').hidden, true);
  });
});

test('word translations follow the site unless it is Latvian', () => {
  const pick = (site, saved) =>
    withPage('', site, () => [getLanguage(), getTranslationLanguage(saved)]);
  assert.deepEqual(pick('en-GB', 'ru'), ['en', 'en']);
  assert.deepEqual(pick('ru', 'en'), ['ru', 'ru']);
  assert.deepEqual(pick('lv', 'ru'), ['lv', 'ru']);
  assert.deepEqual(pick('lv', null), ['lv', 'en']);
  assert.deepEqual(pick('de', 'ru'), ['en', 'en']);
});

test('every text marked in a page exists in the locale files', () => {
  setStrings(JSON.parse(read('i18n/lv.json')));
  assert.ok(pages.length > 20);
  const missing = pages.flatMap((page) => {
    const { document } = new JSDOM(read(page)).window;
    const keys = [
      ...[...document.querySelectorAll('[data-i18n]')].map((node) => node.dataset.i18n),
      ...[...document.querySelectorAll('[data-i18n-attrs]')].flatMap((node) =>
        node.dataset.i18nAttrs.split(';').map((pair) => pair.split(':')[1]),
      ),
    ];
    return keys.filter((key) => !hasText(key)).map((key) => `${page}: ${key}`);
  });
  assert.deepEqual(missing, []);
});

test('every page picks its language before it is drawn', () => {
  for (const page of pages)
    assert.match(read(page), /<meta charset[^>]*>\s*<script src="language\.js">/, page);
});
