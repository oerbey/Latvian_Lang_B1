import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { inPanel, openPanel } from './exercise-screen.js';
import { askRight, askWrong, build, read } from './phone-call-steps.js';

async function start(page, level = 'help') {
  await page.goto('/phone-call.html');
  await page.locator(`[data-level="${level}"]`).click();
  await expect(page.locator('#pc-prompt')).toBeFocused();
}

/** Play until the round ends. */
async function finish(page) {
  while ((await read(page)).screen === 'play') await askRight(page);
  await expect(page.locator('#pc-summary-title')).toBeFocused();
}

test('the ad, the tiles and the feedback fit on a phone', async ({ page }) => {
  // The ads with the longest questions, so that a short screen always has to scroll to the words.
  const ads = JSON.parse(await fs.readFile('data/phone-call/ads.json', 'utf8'));
  await page.route('**/data/phone-call/ads.json', (route) =>
    route.fulfill({ json: ads.filter(({ id }) => ['dejas', 'ekskursija'].includes(id)) }),
  );
  // A slow connection: the page font arrives after the first question and wraps the title.
  await page.route('**/*.woff2', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await start(page, 'exam');
    for (let question = 0; question < 4; question += 1) {
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      for (const node of await page.locator('#pc-prompt, #pc-tiles button').all())
        await expect(node).toBeInViewport({ ratio: 1 });
      await build(page, (await read(page)).answer);
      await expect(page.locator('#pc-ask')).toBeInViewport({ ratio: 1 });
      await page.locator('#pc-ask').click();
      await expect(page.locator('#pc-feedback')).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      await page.locator('#pc-next').click();
    }
  }
});

test('eight right questions fill both ads and earn the bonus', async ({ page }) => {
  await start(page);
  await build(page, (await read(page)).answer);
  await page.locator('#pc-ask').click();
  await expect(page.locator('#pc-details .pc-written')).toHaveCount(1);
  await expect(page.locator('#pc-feedback-reply')).toHaveText(/^— .+\.$/);
  const recording = page.waitForRequest('**/assets/voice/*.mp3');
  await page.locator('#pc-listen').click();
  await recording;
  await page.locator('#pc-next').click();
  await finish(page);
  await expect(page.locator('#pc-summary-title')).toHaveText('Viss ir uzzināts!');
  await expect(page.locator('#pc-summary-points')).toHaveText('120');
  await expect(page.locator('#pc-questions [data-state="answered"]')).toHaveCount(8);

  await page.reload();
  await openPanel(page);
  await expect(page.locator('#pc-best')).toHaveText('120');
  await expect(page.locator('#pc-accuracy')).toHaveText('100%');
});

test('a wrong tile explains its rule, takes one bar and leaves the bank', async ({ page }) => {
  await start(page);
  const before = await read(page);
  await askWrong(page);
  await expect(page.locator('#pc-feedback')).toHaveAttribute('data-tone', 'wrong');
  await expect(page.locator('#pc-feedback-text')).toContainText('nevis');
  await expect(page.locator('#pc-tiles .is-wrong')).toHaveCount(1);
  expect(await read(page)).toMatchObject({
    question: before.question,
    battery: before.battery - 1,
    points: 0,
  });
  await page.locator('#pc-tiles').getByText(before.answer[0], { exact: true }).first().click();
  await page.locator('#pc-ask').click();
  expect(await read(page)).toMatchObject({ battery: before.battery - 2, points: 5 });
});

test('the right words in another order cost nothing', async ({ page }) => {
  await start(page);
  const { answer, battery } = await read(page);
  await build(page, [...answer].reverse());
  await page.locator('#pc-ask').click();
  await expect(page.locator('#pc-feedback-title')).toHaveText('Vārdi ir pareizi');
  expect(await read(page)).toMatchObject({ battery, outcome: '' });
  for (let word = 0; word < answer.length; word += 1) await page.keyboard.press('Backspace');
  await build(page, answer);
  await page.locator('#pc-ask').click();
  expect(await read(page)).toMatchObject({ points: 10, outcome: 'answered' });
});

test('an empty battery ends the call and leaves the rest of the ad smudged', async ({ page }) => {
  await start(page);
  for (let question = 0; question < 2; question += 1) {
    await askWrong(page);
    const { answer } = await read(page);
    await build(page, answer.slice(0, 1));
    await page.locator('#pc-ask').click();
    await page.locator('#pc-next').click();
  }
  await askWrong(page);
  expect(await read(page)).toMatchObject({ battery: 1, outcome: '' });
  await build(page, (await read(page)).answer.slice(0, 1));
  await page.locator('#pc-ask').click();
  expect(await read(page)).toMatchObject({ battery: 0, outcome: 'answered' });
  await expect(page.locator('#pc-feedback-text')).toHaveText('Telefons izlādējās.');
  await page.locator('#pc-next').click();
  expect(await read(page)).toMatchObject({ screen: 'play', battery: 6 });
  await finish(page);
  await expect(page.locator('#pc-summary-title')).toHaveText('Daļa palika nesalasāma');
  await expect(page.locator('#pc-questions [data-state="missed"]')).toHaveCount(1);
});

test('the exam level hides the translation and adds “vai”', async ({ page }) => {
  await start(page, 'exam');
  await expect(page.locator('#pc-translation')).toBeHidden();
  const vai = page.locator('#pc-tiles').getByText('vai', { exact: true });
  await expect(vai).toBeVisible();
  const { answer } = await read(page);
  await vai.click();
  await build(page, answer.slice(1));
  await page.locator('#pc-ask').click();
  await expect(page.locator('#pc-feedback-text')).toContainText('Eksāmenā');
});

test('a question can be built with the keyboard', async ({ page }) => {
  await start(page);
  const { answer } = await read(page);
  for (const word of answer) {
    const tile = page.locator('#pc-tiles button:enabled').getByText(word, { exact: true }).first();
    await page.keyboard.press(await tile.getAttribute('data-key'));
  }
  await expect(page.locator('#pc-ask')).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(page.locator('#pc-ask')).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(page.locator('#pc-ask')).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await read(page)).toMatchObject({ outcome: 'answered', points: 10 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#pc-prompt')).toBeFocused();
});

test('leaving a round and clearing progress return to the start screen', async ({ page }) => {
  await start(page);
  await askRight(page);
  await openPanel(page);
  await page.locator('#pc-quit').click();
  await expect(page.locator('[data-level="help"]')).toBeVisible();
  await openPanel(page);
  await expect(page.locator('#pc-quit')).toBeHidden();
  await expect(page.locator('#pc-accuracy')).toHaveText('100%');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#pc-reset').click();
  await openPanel(page);
  await expect(page.locator('#pc-accuracy')).toHaveText('0%');
});

test('the translation language changes without a new question', async ({ page }) => {
  await start(page);
  const before = await read(page);
  await inPanel(page, () => page.locator('#pc-panel [data-language="ru"]').click());
  await expect(page.locator('#pc-ad-translation')).toHaveText(/[а-я]/i);
  await expect(page.locator('#pc-translation')).toHaveText(/[а-я]/i);
  expect(await read(page)).toEqual(before);
});

test('the page says so when the ads cannot be loaded', async ({ page }) => {
  await page.route('**/data/phone-call/ads.json', (route) => route.abort());
  await page.goto('/phone-call.html');
  await expect(page.locator('#pc-error')).toBeVisible();
  await expect(page.locator('[data-level="help"]')).toBeDisabled();
});

test.describe('with the site in Russian', () => {
  test.use({ locale: 'ru-RU' });

  test('rules are explained in Russian, the ad stays in Latvian', async ({ page }) => {
    await start(page);
    await expect(page.locator('#pc-translation')).toHaveText(/^Узнайте, /);
    await askWrong(page);
    await expect(page.locator('#pc-feedback-text')).toHaveText(/[а-я]/i);
    await openPanel(page);
    await expect(page.locator('[data-translation-choice]')).toBeHidden();
  });
});
