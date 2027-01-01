import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { closePanel, inPanel, openPanel, pressStart } from './exercise-screen.js';

const readRound = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
/** Pick the cards with these keys, the Latvian word first. */
async function pair(page, lv, tr = lv) {
  await page.locator(`#list-lv [data-key="${lv}"]`).click();
  await page.locator(`#list-tr [data-key="${tr}"]`).click();
}
const readData = async (path) =>
  JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url), 'utf8'));

/** Exercises with a start screen name the button that opens the first question. */
const LAYOUT_PAGES = {
  'cat-missing': '[data-level="help"]',
  'already-done': '[data-topic="tenses"]',
  'character-traits': null,
  'conjugation-sprint': null,
  'daily-review': '#dr-start',
  'darbibas-vards': null,
  'darbibas-vardi-v2': '#dv2-start',
  'decl6-detective': '#decl6-start',
  'duty-dispatcher': '#ddStart',
  'endings-builder': '[data-eb-start]',
  'form-factory': null,
  'form-factory-v2': '[data-deck="core"]',
  'form-factory-v3': '[data-deck="core"]',
  'ledus-iet': '[data-river="gauja"]',
  'maini-vai-mainies': null,
  'market-day': '#md-start',
  'passive-lab': null,
  'phone-call': '[data-level="help"]',
  'prefixed-coming-verbs': null,
  'rakstura-ipasibas-expansion': null,
  'rakstura-ipasibas-match': '#traits-start',
  'similar-word-groups': null,
  'travel-tracker': '#tt-start',
  week1: null,
};

for (const [name, start] of Object.entries(LAYOUT_PAGES)) {
  test(`${name} shows the question and every answer on a phone without scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${name}.html`);
    if (start) {
      await expect(page.locator(start)).toBeInViewport({ ratio: 1 });
      await pressStart(page, start);
    }
    const answers = page.locator('.ex-card .ex-choice:visible');
    await expect(answers.first()).toBeVisible();

    await expect(page.locator('.ex-prompt:visible').first()).toBeInViewport({ ratio: 1 });
    for (const answer of await answers.all()) await expect(answer).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    const panel = page.locator('.ex-panel');
    await expect(panel).toBeHidden();
    await openPanel(page);
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.locator('.ex-header .ex-open')).toBeFocused();
    await openPanel(page);
    await closePanel(page);
    await expect(panel).toBeHidden();
  });
}

test('Conjugation Sprint keeps a mistake on screen until Next', async ({ page }) => {
  await page.goto('/conjugation-sprint.html');
  const choices = page.locator('#choices button');
  await expect(choices).toHaveCount(4);
  const { prompt } = await readRound(page);
  const question = await page.locator('#qtext').textContent();
  const texts = await choices.allTextContents();
  await choices.nth(texts.findIndex((text) => text !== prompt.answer)).click();

  // Longer than the pause before a correct answer moves on.
  await page.waitForTimeout(1200);
  await expect(page.locator('#qtext')).toHaveText(question);
  await expect(page.locator('#feedback')).toContainText(`Pareizi: ${prompt.answer}`);
  await expect(page.locator('#next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#round')).toHaveText('Raunds 2/20');
  // The same key press must not also skip the new question.
  await expect(page.locator('#feedback')).toBeEmpty();
});

test('Conjugation Sprint pauses its timer while the settings are open', async ({ page }) => {
  await page.goto('/conjugation-sprint.html');
  await expect(page.locator('#choices button')).toHaveCount(4);
  await inPanel(page, () => page.selectOption('#paceMode', 'timed'));
  await page.locator('#startTimed').click();
  await openPanel(page);
  const paused = await page.locator('#timer').textContent();
  await page.waitForTimeout(700);
  await expect(page.locator('#timer')).toHaveText(paused);
  await closePanel(page);
  await expect(page.locator('#timer')).not.toHaveText(paused);
});

test('Form Factory shows its example sentence only after an answer', async ({ page }) => {
  const { items, extensionItems } = await readData('form-factory/items.json');
  await page.goto('/form-factory.html');
  await expect(page.locator('#ff-choices button')).toHaveCount(4);
  const { prompt } = await readRound(page);
  const { example } = [...items, ...extensionItems].find(({ id }) => id === prompt.id);
  await expect(page.locator('main')).not.toContainText(example);
  await page
    .locator('#ff-choices')
    .getByRole('button', { name: prompt.answer, exact: true })
    .click();
  await expect(page.locator('#ff-example')).toHaveText(example);
  await expect(page.locator('#ff-next')).toBeFocused();
});

test('Nākt ar priedēkļiem does not always list the correct answer first', async ({ page }) => {
  const { items } = await readData('latvian_prefixed_verb_exercise.items.json');
  // A fixed shuffle, which moves the first answer in the data to another place.
  await page.addInitScript(() => (Math.random = () => 0));
  await page.goto('/prefixed-coming-verbs.html');
  const choices = page.locator('.pcv-choice');
  await expect(choices).toHaveCount(4);
  await expect(choices.first()).not.toHaveText(items[0].answer);
});

test('Maini vai mainies can be played again after the last sentence', async ({ page }) => {
  await page.addInitScript(() => {
    const load = window.fetch;
    window.fetch = async (url, options) => {
      const response = await load(url, options);
      if (!String(url).includes('maini-vai-mainies/items.json')) return response;
      return Response.json((await response.json()).slice(0, 1));
    };
  });
  await page.goto('/maini-vai-mainies.html');
  const sentence = page.locator('.ex-prompt').first();
  await expect(page.locator('.mvm-choice').first()).toBeVisible();
  const text = await sentence.textContent();
  const next = page.locator('.ex-actions .ex-next');
  for (const choice of await page.locator('.mvm-choice').all()) {
    if (await next.isVisible()) break;
    await choice.click();
  }
  await next.click();
  await expect(next).toHaveText('Spēlēt vēlreiz');
  await next.click();
  await expect(sentence).toHaveText(text);
  await expect(page.locator('.mvm-choice').first()).toBeEnabled();
});

for (const { name, start, back } of [
  { name: 'darbibas-vardi-v2', start: '#dv2-start', back: '#dv2-quit' },
  { name: 'endings-builder', start: '[data-eb-start]', back: '[data-eb-quit]' },
  { name: 'form-factory-v2', start: '[data-deck="core"]', back: '#ffv2-quit' },
  { name: 'form-factory-v3', start: '[data-deck="core"]', back: '#ffv3-quit' },
]) {
  test(`${name} leaves a round only through its panel`, async ({ page }) => {
    await page.goto(`/${name}.html`);
    await openPanel(page);
    await expect(page.locator(back)).toBeHidden();
    await closePanel(page);

    await page.locator(start).click();
    const answer = page.locator('.ex-choices .ex-choice:visible').first();
    await expect(answer).toBeVisible();
    await openPanel(page);
    await expect(page.locator(back)).toBeVisible();
    // Escape closes the panel and must not end the round behind it.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(answer).toBeVisible();

    await openPanel(page);
    await page.locator(back).click();
    await expect(page.locator('.ex-panel')).toBeHidden();
    await expect(page.locator(start)).toBeVisible();
  });
}

test('Darbības Vārdi V2 translates an open question when the language changes', async ({
  page,
}) => {
  await page.goto('/darbibas-vardi-v2.html');
  await page.locator('#dv2-start').click();
  const text = () => page.locator('#dv2-play .ex-card, [data-screen="play"]').first().innerText();
  await expect(page.locator('#dv2-options .dv2-option')).toHaveCount(4);
  expect(await text()).not.toMatch(/[а-я]/i);
  await inPanel(page, () => page.locator('[data-language="ru"]').click());
  await expect.poll(text).toMatch(/[а-я]/i);
  await expect(page.locator('#dv2-progress-text')).toHaveText(/^0\//);
});

test('a finished round opens at its title on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/form-factory-v3.html');
  await page.locator('[data-deck="core"]').click();
  const title = page.locator('#ffv3-summary-title');
  const next = page.locator('#ffv3-next');
  // Missed forms come back, so the round is longer than its first number of questions.
  for (let step = 0; step < 60 && !(await title.isVisible()); step += 1) {
    const { prompt } = await readRound(page);
    await page
      .locator('#ffv3-options')
      .getByRole('button', { name: prompt.answer, exact: true })
      .click();
    await next.click();
  }
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport({ ratio: 1 });
  // The sticky site header must not cover it either.
  const covered = await title.evaluate((element) => {
    const { left, top } = element.getBoundingClientRect();
    return !element.contains(document.elementFromPoint(left + 4, top + 4));
  });
  expect(covered).toBe(false);
});

test('Endings Builder explains the finished word and offers the next one', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/endings-builder.html');
  await page.locator('[data-eb-start]').click();
  const check = page.locator('[data-eb-check]');
  await expect(check).toBeHidden();
  await page.locator('[data-eb-typing] summary').click();
  await expect(check).toBeVisible();

  const { fullForm } = await readRound(page);
  await page.locator('.eb-answer').fill(fullForm);
  await page.keyboard.press('Enter');
  await expect(page.locator('.eb-feedback')).toHaveAttribute('data-tone', 'right');
  await expect(page.locator('.eb-explain .is-target')).toHaveCount(1);
  await expect(check).toBeHidden();
  const next = page.locator('[data-eb-next]');
  await expect(next).toBeFocused();
  await expect(next).toBeInViewport({ ratio: 1 });
  // The key press that checked the answer must not also skip the next word.
  await expect(page.locator('[data-eb-round]')).toHaveText(/1$/);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-eb-round]')).toHaveText(/2$/);
});

test('the 6th declension detective stops its clock while the instructions are open', async ({
  page,
}) => {
  await page.goto('/decl6-detective.html');
  await page.locator('#decl6-start').click();
  await openPanel(page);
  const timer = page.locator('#decl6-timer');
  const paused = await timer.textContent();
  await page.evaluate(() => window.advanceTime(5000));
  await expect(timer).toHaveText(paused);
  await closePanel(page);
  await page.evaluate(() => window.advanceTime(5000));
  await expect(timer).not.toHaveText(paused);
});

test('the 6th declension detective can be played with the keyboard', async ({ page }) => {
  await page.goto('/decl6-detective.html');
  await page.locator('#decl6-start').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.decl6-room').first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const focused = page.locator('.decl6-room:focus');
  await expect(focused).toHaveAttribute('data-scene', 'klēts');

  const { clue } = await readRound(page);
  await page.locator(`.decl6-room[data-scene="${clue.scene}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#decl6-options')).toBeVisible();
  await page.keyboard.press(String(clue.options.indexOf(clue.expectedAnswer) + 1));
  await expect(page.locator('#decl6-feedback')).toHaveAttribute('data-tone', 'right');
  await expect(page.locator('#decl6-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#decl6-round')).toHaveText('Lieta 2 / 8');
});

test('Word Catcher shows its prompt as text and waits behind the instructions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/english-latvian-arcade.html');
  await pressStart(page, '#start-btn');
  await page.evaluate(() => window.advanceTime(1000));
  const round = await readRound(page);
  await expect(page.locator('#arcade-prompt')).toHaveText(round.prompt.en);
  await expect(page.locator('#arcade-prompt')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#lv-en-arcade-canvas')).toBeInViewport({ ratio: 1 });

  // Each card stays in its own lane, so none hides another.
  const lanes = [...round.cards].sort((a, b) => a.x - b.x);
  for (let index = 1; index < lanes.length; index += 1)
    expect(lanes[index].x).toBeGreaterThan(lanes[index - 1].x + lanes[index - 1].width);

  await openPanel(page);
  await page.evaluate(() => window.advanceTime(20000));
  expect((await readRound(page)).score.lives).toBe(round.score.lives);
  await closePanel(page);
  await page.evaluate(() => window.advanceTime(20000));
  expect((await readRound(page)).score.round).toBeGreaterThan(0);
});

test('Word Quest keeps the last explanation until the learner moves on', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/word-quest.html');
  await page.locator('#wq-btn-play').click();
  await page.locator('.wq-world-card').filter({ hasText: 'Nākšanas ceļš' }).click();
  await page.locator('#wq-node-path .wq-node').first().click();
  const next = page.locator('#wq-btn-next-battle');
  for (let lives = 2; lives >= 0; lives -= 1) {
    await expect(page.locator('#wq-battle-prompt')).toBeInViewport({ ratio: 1 });
    const { challenge } = (await readRound(page)).battle;
    const wrong = challenge.options.find((option) => option !== challenge.correct);
    await page.getByRole('button', { name: wrong, exact: true }).click();
    await expect(page.locator('#wq-battle-lives')).toHaveText(String(lives));
    await expect(page.locator('#wq-feedback-detail')).toContainText(challenge.word);
    await expect(next).toBeFocused();
    if (lives) await page.keyboard.press('Enter');
  }
  // Longer than the pause after which the result used to replace the explanation.
  await page.waitForTimeout(1400);
  await expect(page.locator('#wq-feedback-detail')).toBeVisible();
  await next.click();
  await expect(page.locator('#wq-result-title')).toHaveText('Zaudējums…');

  await page.locator('#wq-btn-retry').click();
  await openPanel(page);
  await page.locator('#wq-btn-exit-battle').click();
  await expect(page.locator('#wq-world-screen')).toBeVisible();
});

test('a matching board marks both cards of a mistake and ends with the next board', async ({
  page,
}) => {
  await page.goto('/darbibas-vards.html');
  await inPanel(page, () => page.locator('#count-select').selectOption('6'));
  await expect(page.locator('#list-lv .word-card')).toHaveCount(6);
  // A card must not show its key, which would give every pair away.
  const badge = await page
    .locator('#list-lv .word-card')
    .first()
    .evaluate((card) => getComputedStyle(card, '::before').content);
  expect(badge).toBe('none');

  await pair(page, 0, 1);
  await expect(page.locator('.word-card.is-wrong')).toHaveCount(2);
  await expect(page.locator('#mistakes')).toHaveText('1');
  await expect(page.locator('#help')).toHaveAttribute('data-tone', 'wrong');
  await page.locator('#list-lv [data-key="0"]').click();
  await expect(page.locator('.word-card.is-wrong')).toHaveCount(0);
  await page.locator('#list-tr [data-key="0"]').click();

  const next = page.locator('#btn-next');
  await expect(next).toBeHidden();
  for (let key = 1; key < 6; key += 1) await pair(page, key);
  await expect(page.locator('#score')).toHaveText('6/6');
  await expect(next).toBeFocused();
  await expect(next).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#score')).toHaveText('0/6');
  await expect(page.locator('#match-prompt')).toBeFocused();
});

test('a long matching board keeps the explanation of a mistake on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/darbibas-vards.html');
  await expect(page.locator('#list-lv .word-card')).toHaveCount(10);
  await pair(page, 0, 1);
  const help = page.locator('#help');
  await expect(help).toBeInViewport({ ratio: 1 });
  // It covers some cards, so a tap on it has to free them.
  await help.click();
  await expect(page.locator('.word-card.is-wrong')).toHaveCount(0);
  await expect(help).toHaveCSS('position', 'relative');
});

test('a matching board can be played with the keyboard', async ({ page }) => {
  await page.goto('/rakstura-ipasibas-expansion.html');
  const word = page.locator('#list-lv .word-card').first();
  await word.focus();
  await page.keyboard.press('Enter');
  await expect(word).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#list-tr .word-card').first()).toBeFocused();
  for (let step = 0; step < 10; step += 1) {
    if ((await page.locator('#list-tr .word-card:focus').getAttribute('data-key')) === '0') break;
    await page.keyboard.press('ArrowDown');
  }
  await page.keyboard.press('Space');
  await expect(word).toHaveAttribute('aria-disabled', 'true');
  // The matched card is out of play, so the keyboard goes on from the next word.
  await expect(page.locator('#list-lv [data-key="1"]')).toBeFocused();
});

test('words that share a translation accept either card', async ({ page }) => {
  await page.route('**/data/personality/words.json', (route) =>
    route.fulfill({
      json: ['viens', 'otrs', 'trešs'].map((lv, index) => ({
        id: lv,
        lv,
        en: index < 2 ? 'the same' : 'another',
        group: 'optimists',
      })),
    }),
  );
  await page.goto('/rakstura-ipasibas-expansion.html');
  await expect(page.locator('#list-lv .word-card')).toHaveCount(3);
  const same = page.locator('#list-tr .word-card').filter({ hasText: 'the same' });
  for (const [index, lv] of ['viens', 'otrs'].entries()) {
    await page.getByRole('button', { name: lv, exact: true }).click();
    await same.nth(index).click();
  }
  await expect(page.locator('#score')).toHaveText('2/3');
  await expect(page.locator('#mistakes')).toHaveText('0');
  await page.getByRole('button', { name: 'trešs', exact: true }).click();
  await page.getByRole('button', { name: 'another', exact: true }).click();
  await expect(page.locator('#score')).toHaveText('3/3');
});

test('Rakstura īpašības sums up a board and leaves it only through the panel', async ({ page }) => {
  await page.goto('/rakstura-ipasibas-match.html');
  await openPanel(page);
  await expect(page.locator('#traits-quit')).toBeHidden();
  await page.locator('#count-select').selectOption('6');
  await closePanel(page);
  await page.locator('#traits-start').click();
  await pair(page, 0, 1);
  for (let key = 0; key < 6; key += 1) await pair(page, key);
  await expect(page.locator('#traits-summary-title')).toBeFocused();
  await expect(page.locator('#traits-summary-accuracy')).toHaveText('86%');
  await expect(page.locator('#traits-review li')).toHaveCount(6);
  await page.locator('#traits-replay').click();
  await expect(page.locator('#score')).toHaveText('0/6');
  await openPanel(page);
  await page.locator('#traits-quit').click();
  await expect(page.locator('#traits-start')).toBeVisible();
});

test('week 1 keeps a prefix answer on screen until Next', async ({ page }) => {
  const { entries } = await readData('lv-en/forge.json');
  await page.goto('/week1.html');
  await page.locator('label[for="mode-forge"]').click();
  await expect(page.locator('#forge-round')).toHaveText('Uzdevums 1/52');
  const options = page.locator('#forge-options button');
  await expect(options).toHaveCount(5);
  const { base, correct } = entries[0];
  const wrong = await options.evaluateAll(
    (buttons, right) => buttons.find((button) => button.dataset.prefix !== right).dataset.key,
    correct,
  );
  await page.keyboard.press(wrong);
  await expect(page.locator('#forge-prompt')).toHaveText(correct + base);
  await expect(page.locator('#forge-feedback')).toHaveAttribute('data-tone', 'wrong');
  await expect(page.locator('#forge-answer')).toContainText(correct + base);
  await expect(page.locator('#forge-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#forge-round')).toHaveText('Uzdevums 2/52');
  await expect(page.locator('#forge-feedback')).toHaveText(/^\s*$/);
  await page.locator('#forge-skip').click();
  await expect(page.locator('#forge-round')).toHaveText('Uzdevums 3/52');
  await expect(page.locator('#forge-score')).toHaveText('Pareizi: 0/1');
});

test('week 1 pairs the words of a chosen topic and remembers it', async ({ page }) => {
  const { entries } = await readData('lv-en/units/veseliba.json');
  const words = entries.map(({ translations }) => translations.lv);
  await page.goto('/week1.html');
  await page.locator('label[for="mode-forge"]').click();
  const shown = () => page.locator('#list-lv .word-card').allTextContents();
  const allFromTopic = async () => (await shown()).every((word) => words.includes(word.trim()));
  await inPanel(page, () => page.locator('#topic-select').selectOption('health'));
  await expect(page.locator('#match-screen')).toBeVisible();
  await expect(page.locator('#list-lv .word-card')).toHaveCount(8);
  expect(await allFromTopic()).toBe(true);
  await page.reload();
  await expect(page.locator('#list-lv .word-card')).toHaveCount(8);
  expect(await allFromTopic()).toBe(true);
  await inPanel(page, () => page.locator('#topic-select').selectOption(''));
  expect((await shown()).some((word) => words.includes(word.trim()))).toBe(false);

  const common = await readData('lv-en/units/biezakie-vardi.json');
  const frequent = common.entries.map(({ translations }) => translations.lv);
  await inPanel(page, () => page.locator('#topic-select').selectOption('common'));
  await expect(page.locator('#list-lv .word-card')).toHaveCount(8);
  expect((await shown()).every((word) => frequent.includes(word.trim()))).toBe(true);
});

test('a week 1 challenge round ends after three mistakes', async ({ page }) => {
  await page.goto('/week1.html');
  await expect(page.locator('#list-lv .word-card')).toHaveCount(8);
  await expect(page.locator('#match-lives')).toBeHidden();
  await inPanel(page, () => page.locator('label[for="btn-challenge"]').click());
  for (const lives of ['2', '1', '0']) {
    // Two words can mean the same, so take a pair whose translations differ.
    const wrong = await page.locator('#list-tr').evaluate((list) => {
      const text = (key) => list.querySelector(`[data-key="${key}"]`).textContent;
      return [1, 2, 3].find((key) => text(key) !== text(0));
    });
    await pair(page, 0, wrong);
    await expect(page.locator('#match-lives')).toHaveText(lives);
  }
  await expect(page.locator('#help')).toContainText('Dzīvības beidzās');
  await expect(page.locator('#btn-next')).toBeFocused();
  await expect(page.locator('.word-card[aria-disabled="false"]')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('#match-lives')).toHaveText('3');
});

test('week 1 exports the answers of this visit', async ({ page }) => {
  await page.goto('/week1.html');
  await page.locator('label[for="mode-forge"]').click();
  await page.locator('#forge-options button').first().click();
  await openPanel(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btn-export').click(),
  ]);
  const text = await readFile(await download.path(), 'utf8');
  expect(text.split('\n')).toHaveLength(2);
  expect(text).toMatch(/^mode,timestamp,correct,total,time_s,detail\nFORGE,/);
});

test('Travel Tracker answers with one tap and explains the third mistake', async ({ page }) => {
  const { levels } = await readData('travel-tracker/routes.json');
  const routes = levels.flatMap((level) => level.routes);
  await page.goto('/travel-tracker.html');
  await page.locator('#tt-start').click();
  const gap = page.locator('#tt-gap');
  const current = async () => {
    const text = (await gap.textContent()).trim();
    return routes.find((route) => route.gap === text);
  };
  const choice = (form) => page.locator(`#tt-choices [data-value="${form}"]`);

  const first = await current();
  await choice(first.distractors[0]).click();
  await expect(choice(first.distractors[0])).toBeDisabled();
  await expect(page.locator('#tt-hint')).toContainText(`„${first.distractors[0]}”`);
  await expect(page.locator('#tt-hint')).toContainText(`„${first.cue}”`);
  await expect(page.locator('#tt-next')).toBeHidden();
  await choice(first.answers[0]).click();
  await expect(gap).toContainText(first.answers[0]);
  await expect(page.locator('#tt-score strong')).toHaveText('10');
  await expect(page.locator('#tt-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#tt-round')).toHaveText('Maršruts 2/30');

  const second = await current();
  for (const guess of ['viens', 'divi', 'trīs']) {
    await page.locator('#tt-input').fill(guess);
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('#tt-feedback-message')).toHaveText(`Atbilde: ${second.answers[0]}`);
  await expect(page.locator('#tt-hint')).toContainText(`„${second.cue}”`);
  await expect(page.locator('#tt-next')).toBeFocused();
  await expect(page.locator('#tt-streak strong')).toHaveText('0');
});
