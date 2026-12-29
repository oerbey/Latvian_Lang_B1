import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getFocusLabel,
  getTopicLabel,
  t,
} from '../../../src/games/sentence-surgery-passive/i18n.js';
import { setStrings } from '../../../src/lib/i18n.js';

setStrings({
  sentenceSurgery: {
    progress: '{completed} of {total}',
    topics: { all: 'All topics', real_estate: 'Real estate' },
    focus: { aux_tense: 'Auxiliary tense', other: 'Other grammar form' },
  },
});

test('texts come from the exercise namespace, then from the fallback', () => {
  assert.equal(t('progress', { completed: 0, total: 52 }), '0 of 52');
  assert.equal(t('missing', {}, 'Fallback'), 'Fallback');
  assert.equal(t('missing'), 'missing');
});

test('labels known topics and focus types with readable unknown fallbacks', () => {
  assert.equal(getTopicLabel('real_estate'), 'Real estate');
  assert.equal(getTopicLabel(), 'All topics');
  assert.equal(getTopicLabel('new_context'), 'New context');
  assert.equal(getFocusLabel('aux_tense'), 'Auxiliary tense');
  assert.equal(getFocusLabel('word_order'), 'Other grammar form');
});
