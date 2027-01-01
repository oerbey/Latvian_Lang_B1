import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVerbForms } from '../../scripts/topic-words/verb-forms.mjs';

const list = (tense) => Object.values(tense).join(' ');

test('a verb of the 1st conjugation takes its stems and “tu” form as given', () => {
  const lemma = { paradigm: '15', stems: ['sapras', 'saprot', 'saprat'] };
  const forms = buildVerbForms('saprast', lemma, 'saproti');
  assert.equal(list(forms.present), 'saprotu saproti saprot saprotam saprotat saprot');
  assert.equal(list(forms.past), 'sapratu saprati saprata sapratām sapratāt saprata');
  assert.equal(list(forms.future), 'sapratīšu sapratīsi sapratīs sapratīsim sapratīsiet sapratīs');
  // Its stems do not show “tu”, so without it nothing is built.
  assert.equal(buildVerbForms('saprast', lemma), null);
});

test('the other conjugations follow from the infinitive', () => {
  const present = (lv, paradigm) =>
    list(buildVerbForms(lv, { paradigm, stems: ['NULL', 'NULL', 'NULL'] }).present);
  assert.equal(
    present('izmantot', '16'),
    'izmantoju izmanto izmanto izmantojam izmantojat izmanto',
  );
  assert.equal(present('turpināt', '17'), 'turpinu turpini turpina turpinām turpināt turpina');
  assert.equal(present('paredzēt', '17'), 'paredzu paredzi paredz paredzam paredzat paredz');
  assert.equal(
    present('piedalīties', '20'),
    'piedalos piedalies piedalās piedalāmies piedalāties piedalās',
  );
  assert.equal(buildVerbForms('nosacīt', { paradigm: '45', stems: [] }), null);
});
