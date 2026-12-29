/**
 * Tirgus diena — the shopping list, prices in words, phrases and money. Nothing here touches the
 * page. Money is counted in cents.
 */
import { pickRandom, shuffle } from '../../lib/utils.js';

export const PRODUCTS_PATH = 'data/market-day/products.json';
export const LIST_SIZE = 5;
/** Goods sold by the piece on each list; the others are sold by a measure. */
const PIECE_GOODS = 2;
export const STEPS = Object.freeze(['stall', 'order', 'pay']);
export const POINTS = 10;
export const FULL_BASKET_BONUS = 30;
/** Half a kilogram. */
const HALF = 0.5;

/** Nominative, accusative and genitive plural of each measure. */
const UNITS = {
  kilograms: { many: 'kilogrami', object: 'kilogramus', gender: 'm', of: 'kilogramu', sign: 'kg' },
  litrs: { many: 'litri', object: 'litrus', gender: 'm', of: 'litru', sign: 'l' },
  kukulis: { many: 'kukuļi', object: 'kukuļus', of: 'kukuļu', gender: 'm' },
  maisiņš: { many: 'maisiņi', object: 'maisiņus', of: 'maisiņu', gender: 'm' },
  saišķis: { many: 'saišķi', object: 'saišķus', of: 'saišķu', gender: 'm' },
  burka: { many: 'burkas', object: 'burkas', of: 'burku', gender: 'f' },
  paciņa: { many: 'paciņas', object: 'paciņas', of: 'paciņu', gender: 'f' },
  pudele: { many: 'pudeles', object: 'pudeles', of: 'pudeļu', gender: 'f' },
};

/* ---------- Numbers in words ---------- */

const ONES = ['', 'vien', 'div', 'trīs', 'četr', 'piec', 'seš', 'septiņ', 'astoņ', 'deviņ'];
const TENS = ['', 'desmit', ...ONES.slice(2).map((stem) => `${stem}desmit`)];
const ENDINGS = {
  m: { subject: ['s', 'i'], object: ['u', 'us'] },
  f: { subject: ['a', 'as'], object: ['u', 'as'] },
};

/**
 * A number from 1 to 99. Only the last word changes, and trīs and the tens never do.
 * @param {number} value
 * @param {'subject' | 'object'} role nominative or accusative
 * @param {'m' | 'f'} [gender]
 */
export function numberWords(value, role, gender = 'm') {
  const ten = Math.floor(value / 10);
  const one = value % 10;
  if (ten === 1 && one) return `${ONES[one]}padsmit`;
  const [single, plural] = ENDINGS[gender][role];
  const last = one === 3 || !one ? ONES[one] : ONES[one] + (one === 1 ? single : plural);
  return [TENS[ten], last].filter(Boolean).join(' ');
}

/** “divi eiro un piecdesmit centi”, or “divus eiro un piecdesmit centus” after “maksā”. */
export function priceWords(cents, role) {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return [
    euros ? `${numberWords(euros, role)} eiro` : '',
    rest ? `${numberWords(rest, role)} ${role === 'object' ? 'centus' : 'centi'}` : '',
  ]
    .filter(Boolean)
    .join(' un ');
}

/* ---------- Phrases ---------- */

/** What the list says, without giving away the form: “2 kg”, “2 × burka” or “3”. */
export function amountLabel({ unit }, amount) {
  if (!unit) return `${amount}`;
  const { sign } = UNITS[unit];
  if (amount === HALF) return `½ ${sign}`;
  return sign ? `${amount} ${sign}` : `${amount} × ${unit}`;
}

/** “Kilograms” or “Viena melone”, the subject of the seller's price. */
export function pricedThing({ unit, one, gender }) {
  const text = unit ?? `${numberWords(1, 'subject', gender)} ${one}`;
  return text[0].toLocaleUpperCase('lv') + text.slice(1);
}

const otherGender = (gender) => (gender === 'm' ? 'f' : 'm');

/**
 * The right words after “Dodiet, lūdzu,” and the likely mistakes, each with the rule it breaks.
 * @returns {{ answer: string, rule: string, mistakes: Array<{ text: string, rule: string }> }}
 */
export function buildPhrases(product, amount) {
  const { unit, name, genitive, otherForms } = product;
  if (!unit) return buildPiecePhrases(product, amount);
  const { many, object, of, gender } = UNITS[unit];
  const half = amount === HALF;
  const measure = half
    ? `pus${unit.slice(0, -1)}u`
    : `${numberWords(amount, 'object', gender)} ${object}`;
  const subject = half ? `pus${unit}` : `${numberWords(amount, 'subject', gender)} ${many}`;
  return finishPhrases(`${measure} ${genitive}`, 'genitive', [
    { text: `${measure} ${name}`, rule: 'genitive' },
    ...otherForms.map((form) => ({ text: `${measure} ${form}`, rule: 'genitive' })),
    { text: `${subject} ${genitive}`, rule: 'accusative' },
    { text: `${subject} ${name}`, rule: 'genitive' },
    ...(half
      ? []
      : [
          {
            text: `${numberWords(amount, 'object', otherGender(gender))} ${object} ${genitive}`,
            rule: 'gender',
          },
          { text: `${numberWords(amount, 'object', gender)} ${of} ${genitive}`, rule: 'pieces' },
        ]),
  ]);
}

function buildPiecePhrases({ name, accusative, genitive, otherForms, gender }, amount) {
  const number = numberWords(amount, 'object', gender);
  return finishPhrases(`${number} ${accusative}`, 'accusative', [
    { text: `${numberWords(amount, 'subject', gender)} ${name}`, rule: 'accusative' },
    { text: `${number} ${genitive}`, rule: 'pieces' },
    { text: `${numberWords(amount, 'object', otherGender(gender))} ${accusative}`, rule: 'gender' },
    ...otherForms.map((form) => ({ text: `${number} ${form}`, rule: 'pieces' })),
  ]);
}

/** Forms that sound the same, such as medus and medus, must not appear twice or as a mistake. */
function finishPhrases(answer, rule, candidates) {
  const seen = new Set([answer]);
  const mistakes = candidates.filter(({ text }) => !seen.has(text) && seen.add(text));
  return { answer, rule, mistakes };
}

/* ---------- The round ---------- */

const isMissed = (entry) => entry?.incorrect > 0 && entry.incorrect >= entry.correct;

/** Goods that went wrong before come first, then new ones, then those not seen for longest. */
function chooseProducts(products, stats, count, rng) {
  const rank = ({ id }) => (isMissed(stats[id]) ? -1 : (stats[id]?.lastSeen ?? 0));
  return shuffle(products, rng)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, count);
}

const roundTo = (value, step) => Math.round(value / step) * step;

/** Two different prices for the same thing, the lower one on a random side. */
function buildPrices([low, high], rng) {
  const cheap = roundTo(low + rng() * (high - low), 10);
  const dear = Math.max(cheap + 10, roundTo(cheap * (1.12 + rng() * 0.35), 10));
  return rng() < 0.5 ? [cheap, dear] : [dear, cheap];
}

export const costOf = (price, amount) => Math.round(price * amount);

/**
 * The list and a budget that pays for it at the cheaper stalls with about a tenth to spare, so one
 * expensive choice may be fine and several are not.
 */
export function buildRound(products, stats = {}, rng = Math.random) {
  const pieces = chooseProducts(
    products.filter(({ unit }) => !unit),
    stats,
    PIECE_GOODS,
    rng,
  );
  const measured = chooseProducts(
    products.filter(({ unit }) => unit),
    stats,
    LIST_SIZE - PIECE_GOODS,
    rng,
  );
  const items = shuffle([...pieces, ...measured], rng).map((product) => {
    const amounts = product.amounts ?? (product.unit === 'kilograms' ? [HALF, 2, 3] : [2, 3]);
    return { product, amount: pickRandom(amounts, rng), prices: buildPrices(product.price, rng) };
  });
  const least = items.reduce(
    (sum, { prices, amount }) => sum + costOf(Math.min(...prices), amount),
    0,
  );
  return { items, budget: Math.ceil((least * 1.1) / 50) * 50 };
}

export function buildOrderChoices(product, amount, rng = Math.random) {
  const { answer, rule, mistakes } = buildPhrases(product, amount);
  const wrong = shuffle(mistakes, rng).slice(0, 3);
  return shuffle([{ text: answer, rule }, ...wrong], rng).map((choice) => ({
    ...choice,
    correct: choice.text === answer,
  }));
}

/** Sums that differ by what is easily misheard: one euro, or ten or fifty cents. */
export function buildPayChoices(total, rng = Math.random) {
  const near = [100, -100, 10, -10, 50, -50].map((step) => total + step).filter((sum) => sum > 0);
  return shuffle([total, ...shuffle(near, rng).slice(0, 3)], rng);
}

/** Count one answer for a product. */
export function recordAnswer(stats, id, correct, now = Date.now()) {
  const entry = stats[id] ?? { correct: 0, incorrect: 0, lastSeen: 0 };
  return {
    ...stats,
    [id]: {
      correct: entry.correct + Number(correct),
      incorrect: entry.incorrect + Number(!correct),
      lastSeen: now,
    },
  };
}
