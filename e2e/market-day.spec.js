import { test, expect } from '@playwright/test';
import { inPanel, openPanel } from './exercise-screen.js';

const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const next = (page) => page.locator('#md-next');

async function start(page) {
  await page.goto('/market-day.html');
  await page.locator('#md-start').click();
  await expect(page.locator('#md-product')).toBeFocused();
}

async function choose(page, correct = true) {
  await page.locator(`#md-choices [data-correct="${correct}"]`).first().click();
  await expect(next(page)).toBeFocused();
}

/** Answer until the trip ends; `decide` says whether a step is answered correctly. */
async function finish(page, decide) {
  while ((await read(page)).screen === 'play') {
    await choose(page, decide(await read(page)));
    await next(page).click();
  }
  await expect(page.locator('#md-summary-title')).toBeFocused();
}

test('every step and its feedback fit on a phone', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await start(page);
    for (const step of ['stall', 'order', 'pay']) {
      expect((await read(page)).step).toBe(step);
      await expect(page.locator('#md-product')).toBeInViewport({ ratio: 1 });
      for (const choice of await page.locator('#md-choices button').all())
        await expect(choice).toBeInViewport({ ratio: 1 });
      await choose(page, step !== 'order');
      await expect(page.locator('#md-feedback')).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      await next(page).click();
    }
  }
});

test('a trip without mistakes fills the basket and earns the bonus', async ({ page }) => {
  await start(page);
  await finish(page, () => true);
  await expect(page.locator('#md-summary-title')).toHaveText('Viss ir nopirkts!');
  await expect(page.locator('#md-summary-points')).toHaveText('180');
  await expect(page.locator('#md-basket [data-state="bought"]')).toHaveCount(5);
  expect((await read(page)).left).toBeGreaterThanOrEqual(0);

  await page.reload();
  await openPanel(page);
  await expect(page.locator('#md-best')).toHaveText('180');
  await expect(page.locator('#md-accuracy')).toHaveText('100%');
});

test('always choosing the expensive seller empties the purse before the list ends', async ({
  page,
}) => {
  await start(page);
  await finish(page, ({ step }) => step !== 'stall');
  await expect(page.locator('#md-summary-title')).toHaveText('Daļa saraksta palika tirgū');
  expect(await page.locator('#md-basket [data-state="missed"]').count()).toBeGreaterThan(0);
  const { left, points } = await read(page);
  expect(left).toBeGreaterThanOrEqual(0);
  expect(points).toBeLessThan(100);
});

test('a wrong order shows the right phrase and its rule, and costs no money', async ({ page }) => {
  await start(page);
  await choose(page);
  await next(page).click();
  const before = await read(page);
  const phrase = await page.locator('#md-choices [data-correct="true"]').innerText();
  await choose(page, false);
  await expect(page.locator('#md-feedback')).toHaveAttribute('data-tone', 'wrong');
  await expect(page.locator('#md-speech')).toHaveText(`Dodiet, lūdzu, ${phrase}!`);
  await expect(page.locator('#md-feedback-text')).toContainText(/ģenitīv|akuzatīv|skaitļa/i);
  expect(await read(page)).toMatchObject({ left: before.left, points: before.points });
  await next(page).click();
  await choose(page);
  expect((await read(page)).left).toBeLessThan(before.left);
});

test('the game can be played with the keyboard, one answer per step', async ({ page }) => {
  await start(page);
  await page.keyboard.press('1');
  const { points } = await read(page);
  await page.keyboard.press('2');
  expect((await read(page)).points).toBe(points);
  await page.keyboard.press('Enter');
  expect(await read(page)).not.toMatchObject({ step: 'stall', product: null });
  await expect(page.locator('#md-product')).toBeFocused();
  await page.keyboard.press('4');
  await expect(next(page)).toBeEnabled();
});

test('leaving a trip and clearing progress return to the start screen', async ({ page }) => {
  await start(page);
  await choose(page);
  await openPanel(page);
  await page.locator('#md-quit').click();
  await expect(page.locator('#md-start')).toBeVisible();
  await openPanel(page);
  await expect(page.locator('#md-quit')).toBeHidden();
  await expect(page.locator('#md-accuracy')).toHaveText('100%');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#md-reset').click();
  await openPanel(page);
  await expect(page.locator('#md-accuracy')).toHaveText('0%');
});

test('the translation language changes during a trip without a new question', async ({ page }) => {
  await start(page);
  const before = await read(page);
  await inPanel(page, () => page.locator('#md-panel [data-language="ru"]').click());
  await expect(page.locator('#md-translation')).toHaveText(/[а-я]/i);
  expect(await read(page)).toEqual(before);
});

test('the page says so when the products cannot be loaded', async ({ page }) => {
  await page.route('**/data/market-day/products.json', (route) => route.abort());
  await page.goto('/market-day.html');
  await expect(page.locator('#md-error')).toBeVisible();
  await expect(page.locator('#md-start')).toBeDisabled();
});

test.describe('with the site in Russian', () => {
  test.use({ locale: 'ru-RU' });

  test('goods and rules are explained in Russian, prices stay in Latvian', async ({ page }) => {
    await start(page);
    await expect(page.locator('#md-translation')).toHaveText(/[а-я]/i);
    await expect(page.locator('#md-choices button').first()).toContainText('maksā');
    await choose(page);
    await expect(page.locator('#md-feedback-text')).toHaveText(/[а-я]/i);
    await openPanel(page);
    await expect(page.locator('[data-translation-choice]')).toBeHidden();
  });
});
