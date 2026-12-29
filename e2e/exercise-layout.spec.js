import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { closePanel, inPanel, openPanel, pressStart } from './exercise-screen.js';

const readRound = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const readData = async (path) =>
  JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url), 'utf8'));

/** Exercises with a start screen name the button that opens the first question. */
const LAYOUT_PAGES = {
  'character-traits': null,
  'conjugation-sprint': null,
  'darbibas-vardi-v2': '#dv2-start',
  'decl6-detective': '#decl6-start',
  'duty-dispatcher': '#ddStart',
  'endings-builder': '[data-eb-start]',
  'form-factory': null,
  'form-factory-v2': '[data-deck="core"]',
  'form-factory-v3': '[data-deck="core"]',
  'maini-vai-mainies': null,
  'passive-lab': null,
  'prefixed-coming-verbs': null,
  'similar-word-groups': null,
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
    const answers = page.locator('.ex-choices .ex-choice:visible');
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
  await expect(page.locator('#feedback')).toContainText(`Correct: ${prompt.answer}`);
  await expect(page.locator('#next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#round')).toHaveText('Round 2/20');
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
  const { items } = await readData('form-factory/items.json');
  await page.goto('/form-factory.html');
  await expect(page.locator('#ff-choices button')).toHaveCount(4);
  const { prompt } = await readRound(page);
  const { example } = items.find(({ id }) => id === prompt.id);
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
  await expect(next).toHaveText('Sākt no jauna');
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
  await page.locator('.wq-world-card').filter({ hasText: 'Coming Verb Quest' }).click();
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
  await expect(page.locator('#wq-result-title')).toHaveText('Defeated…');

  await page.locator('#wq-btn-retry').click();
  await openPanel(page);
  await page.locator('#wq-btn-exit-battle').click();
  await expect(page.locator('#wq-world-screen')).toBeVisible();
});
