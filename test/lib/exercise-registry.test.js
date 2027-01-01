import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { EXERCISES, getExercise } from '../../src/lib/exercise-registry.js';
import { getProgressAdapter } from '../../src/lib/progress/index.js';
import { CATEGORIES, FAMILIES, HOME_CATALOGUE } from '../../scripts/home-catalogue.js';
import { NAV_ITEMS } from '../../scripts/nav-config.js';

test('registry covers every published exercise with a unique stable ID and existing page', async () => {
  const links = NAV_ITEMS.filter(({ href }) => href !== 'index.html').map(({ href }) => href);
  assert.equal(new Set(EXERCISES.map(({ id }) => id)).size, EXERCISES.length);
  assert.equal(new Set(EXERCISES.map(({ href }) => href)).size, EXERCISES.length);
  assert.deepEqual(EXERCISES.map(({ href }) => href).sort(), links.sort());
  for (const entry of EXERCISES) {
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(entry.title);
    assert.ok(['board', 'checkpoint', 'round'].includes(entry.resume));
    assert.equal(new Set(entry.metrics).size, entry.metrics.length);
    await access(new URL(`../../${entry.href}`, import.meta.url));
  }
});

test('the home page has a complete card for every exercise', async () => {
  assert.deepEqual(Object.keys(HOME_CATALOGUE).sort(), EXERCISES.map(({ id }) => id).sort());
  const { home } = JSON.parse(
    await readFile(new URL('../../i18n/lv.json', import.meta.url), 'utf8'),
  );
  assert.ok(CATEGORIES.every((category) => home[category]));
  assert.deepEqual(Object.keys(home.about).sort(), Object.keys(HOME_CATALOGUE).sort());
  for (const [id, { category, minutes, image }] of Object.entries(HOME_CATALOGUE)) {
    assert.ok(CATEGORIES.includes(category), id);
    assert.match(minutes, /^\d+–\d+$/);
    if (image) await access(new URL(`../../assets/previews/thumbs/${image}.webp`, import.meta.url));
  }
});

test('versions of an exercise share one card in one category', () => {
  const ids = FAMILIES.flatMap((family) => family.ids);
  assert.equal(new Set(ids).size, ids.length);
  for (const { ids: versions } of FAMILIES) {
    assert.ok(versions.length > 1);
    assert.ok(versions.every((id) => getExercise(id)));
    assert.equal(new Set(versions.map((id) => HOME_CATALOGUE[id].category)).size, 1);
  }
  // A new version must join its family, not appear as a separate card.
  const versioned = EXERCISES.filter(({ id }) => /-v\d+$/.test(id));
  assert.ok(versioned.every(({ id }) => ids.includes(id)));
});

test('contract availability does not enable a planned exercise or alias another version', () => {
  assert.deepEqual(
    EXERCISES.filter(({ tracking }) => tracking === 'cloud').map(({ id }) => id),
    [
      'daily-review',
      'darbibas-vards',
      'darbibas-vardi-v2',
      'prefixed-coming-verbs',
      'flash-cards',
      'similar-word-groups',
      'conjugation-sprint',
      'already-done',
      'endings-builder',
      'form-factory',
      'form-factory-v2',
      'form-factory-v3',
      'passive-lab',
      'sentence-surgery-passive',
      'decl6-detective',
      'market-day',
      'ledus-iet',
      'phone-call',
      'cat-missing',
      'travel-tracker',
      'maini-vai-mainies',
      'duty-dispatcher',
      'character-traits-match',
      'character-traits-expansion',
      'character-traits',
      'english-latvian-arcade',
      'word-quest',
      'week1',
    ],
  );
  assert.ok(getProgressAdapter('word-quest'));
  assert.ok(getProgressAdapter('darbibas-vards'));
  assert.equal(getExercise('darbibas-vards').tracking, 'cloud');
  assert.ok(getProgressAdapter('darbibas-vardi-v2'));
  assert.notEqual(getProgressAdapter('darbibas-vards'), getProgressAdapter('darbibas-vardi-v2'));
  assert.ok(getProgressAdapter('form-factory-v3'));
  assert.ok(getProgressAdapter('sentence-surgery-passive'));
  assert.ok(getProgressAdapter('similar-word-groups'));
  assert.ok(getProgressAdapter('flash-cards'));
  assert.ok(getProgressAdapter('market-day'));
  assert.ok(getProgressAdapter('ledus-iet'));
  assert.ok(getProgressAdapter('phone-call'));
  assert.ok(getProgressAdapter('cat-missing'));
  assert.ok(getProgressAdapter('already-done'));
  assert.ok(getProgressAdapter('daily-review'));
  assert.ok(getProgressAdapter('prefixed-coming-verbs'));
  assert.ok(getProgressAdapter('conjugation-sprint'));
  assert.ok(getProgressAdapter('form-factory'));
  assert.notEqual(getProgressAdapter('form-factory'), getProgressAdapter('form-factory-v3'));
  assert.ok(getProgressAdapter('form-factory-v2'));
  assert.notEqual(getProgressAdapter('form-factory-v2'), getProgressAdapter('form-factory'));
  assert.ok(getProgressAdapter('endings-builder'));
  assert.ok(getProgressAdapter('passive-lab'));
  assert.ok(getProgressAdapter('maini-vai-mainies'));
  assert.ok(getProgressAdapter('duty-dispatcher'));
  assert.ok(getProgressAdapter('decl6-detective'));
  assert.ok(getProgressAdapter('travel-tracker'));
  assert.equal(getProgressAdapter('not-connected-yet'), null);
  assert.notEqual(
    getExercise('character-traits-match').id,
    getExercise('character-traits-expansion').id,
  );
  for (const unknown of ['__proto__', 'constructor', '', null, 'not-a-game']) {
    assert.equal(getExercise(unknown), null);
    assert.equal(getProgressAdapter(unknown), null);
  }
  assert.throws(() => {
    getExercise('word-quest').tracking = 'planned';
  }, TypeError);
  assert.throws(() => {
    getExercise('word-quest').metrics.push('mastery');
  }, TypeError);
});
