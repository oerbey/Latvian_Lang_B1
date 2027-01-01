import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { toConditional } from '../../src/lib/verb-forms.js';

const words = JSON.parse(readFileSync(new URL('../../data/words.json', import.meta.url), 'utf8'));

test('the conditional is built from the infinitive, also for irregular verbs', () => {
  const forms = { runāt: 'runātu', būt: 'būtu', iet: 'ietu', dot: 'dotu', mācīties: 'mācītos' };
  for (const [infinitive, form] of Object.entries(forms))
    assert.equal(toConditional(infinitive), form);
  assert.equal(toConditional('grāmata'), null);
  assert.equal(toConditional(''), null);
});

test('every verb of the app has a conditional', () => {
  for (const { lv } of words) assert.match(toConditional(lv) ?? '', /(?:tu|tos)$/u, lv);
});
