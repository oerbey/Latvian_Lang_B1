import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { setStrings } from '../../src/lib/i18n.js';
import {
  explainParticiple,
  explainPassive,
  explainReflexive,
  explainVerbEnding,
  explainVerbForm,
  passiveEnding,
} from '../../src/lib/why.js';
import {
  buildOptions,
  buildPromptPool,
  explainMistake,
} from '../../src/games/conjugation-sprint/logic.js';
import { explainCase, explainForm, findCases } from '../../src/games/decl6-detective/why.js';
import {
  explainPrefix,
  explainPrefixMistake,
  getPrefix,
} from '../../src/games/travel-tracker/why.js';
import { normalizeSimilarWordData } from '../../src/games/similar-word-groups/logic.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url)));
const LANGUAGES = Object.fromEntries(
  ['lv', 'en', 'ru'].map((code) => [code, readJson(`i18n/${code}.json`)]),
);

/** A reason is complete when every key has a text and every placeholder a value. */
function assertComplete(text, label) {
  assert.ok(text, `${label}: no reason`);
  assert.doesNotMatch(text, /\{\w+\}|undefined|null|\b(why|grammar|ledusIet)\.\w/, label);
}

function inEveryLanguage(check) {
  for (const [code, strings] of Object.entries(LANGUAGES)) {
    setStrings(strings);
    check(code);
  }
}

const words = readJson('data/words.json');
const pool = buildPromptPool(words);
const prompt = (lv, tense, slot) =>
  pool.find((entry) => entry.lv === lv && entry.tense === tense && entry.slot === slot);

test('a wrong person is named with the ending that was needed', () => {
  setStrings(LANGUAGES.en);
  const mistake = explainMistake(prompt('mēģināt', 'future', '1s'), 'mēģinās', pool);
  assert.equal(
    mistake,
    '“mēģinās” goes with “viņš/viņa, viņi/viņas”. With “es”, the future ends in -šu.',
  );
  setStrings(LANGUAGES.ru);
  assert.equal(
    explainMistake(prompt('mācīties', 'past', '1p'), 'mācījāties', pool),
    '«mācījāties» употребляется с «jūs». «mēs», прошедшее время: форма оканчивается на -āmies.',
  );
});

test('a wrong tense and a form of another verb are told apart', () => {
  setStrings(LANGUAGES.en);
  const target = prompt('mēģināt', 'future', '1s');
  assert.match(
    explainMistake(target, 'mēģināja', pool),
    /^“mēģināja” is the past, and here you need the future\. “mēģināja” goes with “viņš\/viņa/,
  );
  const other = prompt('mācīties', 'past', '1p');
  assert.match(explainMistake(target, other.correct, pool), /form of another verb, “mācīties”/);
  assert.match(explainMistake(target, 'mēģinšu', pool), /^This verb has no form “mēģinšu”/);
});

test('a skipped question still gets the rule, and a form without one gets none', () => {
  setStrings(LANGUAGES.en);
  const target = prompt('mēģināt', 'future', '1s');
  assert.equal(explainMistake(target, null, pool), 'With “es”, the future ends in -šu.');
  assert.equal(explainMistake(prompt('mēģināt', 'present', '2s'), null, pool), '');
});

test('every ending rule holds for every verb of the word list', () => {
  setStrings(LANGUAGES.en);
  const slots = { present: ['1s', '1p', '2p'] };
  pool.forEach(({ lv, tense, slot, correct }) => {
    if (slots[tense] && !slots[tense].includes(slot)) return;
    assert.ok(explainVerbEnding({ verb: lv, tense, slot, form: correct }), `${lv} ${correct}`);
  });
});

test('a mistake in the conditional names the real form, and the ending of every person', () => {
  setStrings(LANGUAGES.en);
  const rule = 'The conditional ends in -tu for every person.';
  const target = prompt('runāt', 'conditional', '1s');
  assert.equal(
    explainMistake(target, 'runāšu', pool),
    `“runāšu” is the future, and here you need the conditional. ${rule}`,
  );
  assert.equal(
    explainMistake(target, 'runāt', pool),
    `“runāt” is the infinitive, and here you need the conditional. ${rule}`,
  );
  assert.equal(explainMistake(target, null, pool), rule);
  assert.match(
    explainMistake(prompt('abonēt', 'conditional', '1s'), 'abonēju', pool),
    /^“abonēju” is the present \/ past, and/,
  );
  assert.match(
    explainMistake(prompt('zināt', 'conditional', '2p'), 'zināt', pool),
    /^“zināt” is the infinitive \/ present, and/,
  );
  setStrings(LANGUAGES.lv);
  assert.equal(
    explainMistake(prompt('mācīties', 'conditional', '3s'), 'mācīties', pool),
    '„mācīties” ir nenoteiksme, bet šeit jālieto vēlējuma izteiksme. ' +
      'Visās personās vēlējuma izteiksme beidzas ar -tos.',
  );
});

test('a conditional chosen instead of another form is explained by its tense alone', () => {
  setStrings(LANGUAGES.en);
  assert.equal(
    explainMistake(prompt('runāt', 'past', '1s'), 'runātu', pool),
    '“runātu” is the conditional, and here you need the past. With “es”, the past ends in -u.',
  );
});

test('every wrong answer that Conjugation Sprint offers belongs to a real form', () => {
  setStrings(LANGUAGES.en);
  for (const mode of ['present', 'past', 'future', 'conditional']) {
    const asked = buildPromptPool(words, mode);
    asked.forEach((entry) =>
      buildOptions(entry, asked)
        .filter((option) => option !== entry.correct)
        .forEach((option) => {
          const text = explainMistake(entry, option, pool);
          assertComplete(text, `${mode} ${entry.lv} ${option}`);
          assert.doesNotMatch(text, /has no form/, `${mode} ${entry.lv} ${option}`);
        }),
    );
  }
});

test('a tense without an ending rule is still explained', () => {
  setStrings({ ...LANGUAGES.en, grammar: { ...LANGUAGES.en.grammar, debitive: 'debitive' } });
  const forms = [
    { verb: 'runāt', tense: 'debitive', slot: '1p', form: 'jārunā' },
    { verb: 'runāt', tense: 'future', slot: '1p', form: 'runāsim' },
  ];
  assert.equal(
    explainVerbForm('runāsim', forms[0], forms),
    '“runāsim” is the future, and here you need the debitive.',
  );
});

test('every sentence with a reflexive choice has a reason in every language', () => {
  const items = readJson('data/maini-vai-mainies/items.json');
  inEveryLanguage((code) =>
    items.forEach((item) => assertComplete(explainReflexive(item), `${code} ${item.id}`)),
  );
});

test('a passive reason names the ending and the auxiliary of its own sentence', () => {
  const items = readJson('data/passive-lab/items.json');
  const participle = (item) => item.expected.past.replace(/\.$/, '').split(' ').at(-1);
  inEveryLanguage((code) =>
    items.forEach((item) => {
      assert.ok(participle(item).endsWith(passiveEnding(item.patient).slice(1)), item.id);
      for (const tense of ['present', 'past', 'future']) {
        const text = explainPassive(item, tense);
        assertComplete(text, `${code} ${item.id}`);
        const auxiliary = text.match(/[“„«](tiek|tika|tiks)[”»]/)[1];
        assert.ok(item.expected[tense].includes(` ${auxiliary} `), `${item.id} ${tense}`);
      }
      assertComplete(explainPassive(item, 'past', { patient: true }), `${code} ${item.id}`);
    }),
  );
});

test('a wrong participle is explained by its ending, and a misspelt one by its stem', () => {
  setStrings(LANGUAGES.en);
  assert.equal(
    explainParticiple('lasīdama', '-dams'),
    'Your answer ends in -dama: feminine, singular, non-reflexive verb.',
  );
  assert.equal(
    explainParticiple('lasidams', '-dams'),
    'The ending is right. Check the letters before it.',
  );
  assert.equal(explainParticiple('lasa', '-dams'), '');
});

test('Travel Tracker explains every route and every wrong form', () => {
  const routes = readJson('data/travel-tracker/routes.json').levels.flatMap(
    (level) => level.routes,
  );
  inEveryLanguage((code) =>
    routes.forEach((route) => {
      assert.ok(route.gap.includes(route.cue), route.cue);
      assertComplete(explainPrefix(route), `${code} ${route.gap}`);
      route.distractors.forEach((form) => {
        assert.notEqual(getPrefix(form), null, form);
        assertComplete(explainPrefixMistake(route, form), `${code} ${form}`);
      });
    }),
  );
  setStrings(LANGUAGES.en);
  const [route] = routes;
  assert.equal(
    explainPrefixMistake(route, 'iebraucam'),
    '“iebraucam” has the prefix ie-: in, into. “no Rīgas” needs iz- (out, away from).',
  );
  assert.equal(
    explainPrefixMistake(route, 'izbrauca'),
    'The prefix is right. Check the tense and the person.',
  );
});

test('the 6th declension knows its cases, and no wrong form passes as the needed one', () => {
  assert.deepEqual(findCases('plīts', 'plītis'), [
    { case: 'NOM', number: 'PL' },
    { case: 'ACC', number: 'PL' },
  ]);
  const items = readJson('data/decl6-detective/items.json');
  const invented = [];
  inEveryLanguage((code) =>
    items.forEach((item) => {
      const isNeeded = (use) => use.case === item.case && use.number === item.number;
      assert.ok(findCases(item.lemma, item.answer).some(isNeeded), item.id);
      assertComplete(explainCase(item), `${code} ${item.id}`);
      item.options
        .filter((option) => option !== item.answer)
        .forEach((option) => {
          const uses = findCases(item.lemma, option);
          if (!uses.length && code === 'en') invented.push(option);
          assert.ok(!uses.some(isNeeded), `${item.id} ${option}`);
          assertComplete(explainForm(item, option), `${code} ${item.id} ${option}`);
        });
    }),
  );
  assert.deepEqual(invented, ['goves', 'zosses', 'zošu']);
  setStrings(LANGUAGES.en);
  assert.equal(
    explainForm(items[0], 'plīti'),
    '“plīti”: accusative, singular. ' +
      '“Uz” with a place or a surface (“uz kā?”) takes the genitive.',
  );
  assert.match(explainForm(items[0], 'plītis'), /plural\. Needed here: genitive, singular\./);
});

test('similar words and the verbs with nākt have their texts in every language', () => {
  const groups = normalizeSimilarWordData(readJson('data/similar-word-groups.json'));
  assert.equal(groups.flatMap(({ entries }) => entries).length, 33);

  const { items } = readJson('data/latvian_prefixed_verb_exercise.items.json');
  items.forEach((item) => {
    for (const code of Object.keys(LANGUAGES)) assert.ok(item[`explanation_${code}`], item.id);
    const { choices = [], choice_verbs: verbs, choices_ru: labels } = item;
    if (labels) assert.equal(labels.length, choices.length, item.id);
    if (!verbs) return;
    assert.equal(verbs.length, choices.length, item.id);
    for (const strings of Object.values(LANGUAGES))
      verbs.forEach((verb) => assert.ok(strings.why.coming[verb], verb));
  });
});
