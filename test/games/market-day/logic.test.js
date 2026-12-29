import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  amountLabel,
  buildOrderChoices,
  buildPayChoices,
  buildPhrases,
  buildRound,
  costOf,
  LIST_SIZE,
  numberWords,
  pricedThing,
  priceWords,
  PRODUCTS_PATH,
  recordAnswer,
} from '../../../src/games/market-day/logic.js';

const products = JSON.parse(
  readFileSync(new URL(`../../../${PRODUCTS_PATH}`, import.meta.url), 'utf8'),
);
const find = (id) => products.find((product) => product.id === id);
const amountsOf = ({ amounts, unit }) => amounts ?? (unit === 'kilograms' ? [0.5, 2, 3] : [2, 3]);

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

test('numbers agree in gender and case, and only their last word changes', () => {
  assert.equal(numberWords(1, 'subject', 'f'), 'viena');
  assert.equal(numberWords(2, 'object', 'm'), 'divus');
  assert.equal(numberWords(2, 'object', 'f'), 'divas');
  assert.equal(numberWords(3, 'object'), 'trīs');
  assert.equal(numberWords(10, 'object'), 'desmit');
  assert.equal(numberWords(11, 'object'), 'vienpadsmit');
  assert.equal(numberWords(21, 'object'), 'divdesmit vienu');
  assert.equal(numberWords(45, 'subject'), 'četrdesmit pieci');
});

test('prices are in the accusative after maksā and in the nominative on their own', () => {
  assert.equal(priceWords(250, 'object'), 'divus eiro un piecdesmit centus');
  assert.equal(priceWords(250, 'subject'), 'divi eiro un piecdesmit centi');
  assert.equal(priceWords(2533, 'subject'), 'divdesmit pieci eiro un trīsdesmit trīs centi');
  assert.equal(priceWords(800, 'object'), 'astoņus eiro');
  assert.equal(priceWords(90, 'object'), 'deviņdesmit centus');
});

test('an order puts the amount in the accusative and measured goods in the genitive', () => {
  for (const [id, amount, phrase] of [
    ['aboli', 2, 'divus kilogramus ābolu'],
    ['aboli', 0.5, 'puskilogramu ābolu'],
    ['medus', 2, 'divas burkas medus'],
    ['rieksti', 3, 'trīs maisiņus riekstu'],
    ['citroni', 5, 'piecus citronus'],
    ['tulpes', 5, 'piecas tulpes'],
  ])
    assert.equal(buildPhrases(find(id), amount).answer, phrase);
});

test('each mistake names the rule that it breaks', () => {
  const rules = Object.fromEntries(
    buildPhrases(find('aboli'), 2).mistakes.map(({ text, rule }) => [text, rule]),
  );
  assert.equal(rules['divus kilogramus āboli'], 'genitive');
  assert.equal(rules['divus kilogramus ābolus'], 'genitive');
  assert.equal(rules['divi kilogrami ābolu'], 'accusative');
  assert.equal(rules['divas kilogramus ābolu'], 'gender');
  assert.equal(rules['divus kilogramu ābolu'], 'pieces');
});

test('every product and amount gives one right answer among four different ones', () => {
  for (const product of products)
    for (const amount of amountsOf(product))
      for (const seed of [1, 2, 3]) {
        const choices = buildOrderChoices(product, amount, seeded(seed));
        assert.equal(choices.length, 4, `${product.id} ${amount}`);
        assert.equal(new Set(choices.map(({ text }) => text)).size, 4);
        assert.equal(choices.filter(({ correct }) => correct).length, 1);
        assert.ok(choices.every(({ rule }) => rule));
      }
});

test('the list shows the amount without its form, and sellers name one unit', () => {
  assert.equal(amountLabel(find('aboli'), 0.5), '½ kg');
  assert.equal(amountLabel(find('medus'), 2), '2 × burka');
  assert.equal(amountLabel(find('citroni'), 5), '5');
  assert.equal(pricedThing(find('aboli')), 'Kilograms');
  assert.equal(pricedThing(find('melones')), 'Viena melone');
});

test('cheap choices always pay for the whole list and dear ones never do', () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const { items, budget } = buildRound(products, {}, seeded(seed));
    const total = (choose) =>
      items.reduce((sum, { prices, amount }) => sum + costOf(choose(...prices), amount), 0);
    assert.equal(new Set(items.map(({ product }) => product.id)).size, LIST_SIZE);
    assert.equal(items.filter(({ product }) => !product.unit).length, 2);
    assert.ok(items.every(({ prices: [first, second] }) => first !== second));
    assert.ok(items.every(({ prices, amount }) => prices.every((p) => (p * amount) % 1 === 0)));
    assert.ok(budget >= total(Math.min));
    assert.ok(budget < total(Math.max), `seed ${seed}`);
  }
});

test('goods that went wrong come back on the next list', () => {
  const stats = Object.fromEntries(products.map(({ id }) => [id, right(5)]));
  stats.medus = { correct: 0, incorrect: 2, lastSeen: 9 };
  stats.tulpes = { correct: 1, incorrect: 1, lastSeen: 9 };
  for (const seed of [1, 2, 3, 4]) {
    const ids = buildRound(products, stats, seeded(seed)).items.map(({ product }) => product.id);
    assert.ok(ids.includes('medus') && ids.includes('tulpes'));
  }
});

function right(lastSeen) {
  return { correct: 3, incorrect: 0, lastSeen };
}

test('sums to choose from are different, positive and include the total', () => {
  for (const total of [60, 110, 780, 2990])
    for (const seed of [1, 2, 3]) {
      const sums = buildPayChoices(total, seeded(seed));
      assert.equal(new Set(sums).size, 4);
      assert.ok(sums.includes(total) && sums.every((sum) => sum > 0));
    }
});

test('answers are counted per product without changing the earlier statistics', () => {
  const before = { medus: right(1) };
  const after = recordAnswer(recordAnswer(before, 'medus', false, 7), 'olas', true, 8);
  assert.deepEqual(before, { medus: right(1) });
  assert.deepEqual(after, {
    medus: { correct: 3, incorrect: 1, lastSeen: 7 },
    olas: { correct: 1, incorrect: 0, lastSeen: 8 },
  });
});
