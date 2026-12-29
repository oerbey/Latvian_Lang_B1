import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { closePanel, inPanel, openPanel } from './exercise-screen.js';

const readRound = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const readData = async (path) =>
  JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url), 'utf8'));

const LAYOUT_PAGES = [
  'character-traits',
  'conjugation-sprint',
  'form-factory',
  'maini-vai-mainies',
  'passive-lab',
  'prefixed-coming-verbs',
  'similar-word-groups',
];

for (const name of LAYOUT_PAGES) {
  test(`${name} shows the question and every answer on a phone without scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${name}.html`);
    const answers = page.locator('.ex-choices .ex-choice:visible');
    await expect(answers.first()).toBeVisible();

    await expect(page.locator('.ex-question .ex-prompt').first()).toBeInViewport({ ratio: 1 });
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
    await expect(page.locator('.ex-open')).toBeFocused();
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
