import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { closePanel, inPanel, openPanel } from './exercise-screen.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));
const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const card = (page) => page.locator('#fc-card');

async function start(page, deck = 'verbs') {
  await page.goto('/flash-cards.html');
  await page.locator(`[data-deck="${deck}"]`).click();
  await expect(card(page)).toBeVisible();
}

/** Drag a finger across the card; Playwright has no swipe of its own. */
async function swipe(page, distance) {
  await card(page).evaluate((element, dx) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const fire = (type, x) =>
      element.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          pointerType: 'touch',
          clientX: left + width / 2 + x,
          clientY: top + height / 2,
        }),
      );
    element.setPointerCapture = () => {};
    fire('pointerdown', 0);
    fire('pointermove', dx / 2);
    fire('pointermove', dx);
    fire('pointerup', dx);
  }, distance);
}

test('a flash card and its buttons fit on a phone, before and after it turns', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await start(page);
    await expect(card(page)).toBeFocused();
    await expect(page.locator('#fc-front-word')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#fc-flip')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#fc-again')).toBeHidden();
    await page.locator('#fc-flip').click();
    for (const id of ['fc-back-word', 'fc-again', 'fc-knew'])
      await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#fc-flip')).toBeHidden();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await page.evaluate(() => localStorage.clear());
  }
});

test('everyday words are a set of their own, also in Russian', async ({ page }) => {
  await page.goto('/flash-cards.html');
  await expect(page.locator('[data-deck="topics"] [data-deck-info]')).toHaveText(
    'Kartītes: 237 · apgūtas: 0',
  );
  await page.evaluate(() => localStorage.clear());
  await start(page, 'topics');
  await inPanel(page, () => page.locator('[data-language="ru"]').click());
  await card(page).click();
  await expect(page.locator('#fc-back-word')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#fc-back-word')).toHaveText(/^[а-яё -]+$/i);
  await page.locator('#fc-knew').click();
  await page.reload();
  await expect(page.locator('#fc-resume')).toBeEnabled();
});

test('a card can start with a sentence that lacks its word', async ({ page }) => {
  for (const size of [
    { width: 390, height: 700 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/flash-cards.html');
    await inPanel(page, () => page.locator('[data-front="sentence"]').click());
    await page.locator('[data-deck="topics"]').click();
    await expect(page.locator('#fc-ask')).toHaveText('Kura vārda trūkst?');
    await expect(page.locator('#fc-front-word')).toContainText('_____');
    await expect(page.locator('#fc-front-note')).toHaveAttribute('lang', 'en');
    const sentence = await page.locator('#fc-front-word').textContent();
    await page.locator('#fc-flip').click();
    const word = await page.locator('#fc-back-word').textContent();
    await expect(page.locator('.fc-example')).toHaveText(sentence.replace('_____', word));
    await expect(page.locator('#fc-details')).toContainText((await read(page)).card);
    await expect(page.locator('#fc-knew')).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    // Verbs with prefixes have no sentences, so their cards start with the translation.
    await page.locator('#fc-knew').click();
    await openPanel(page);
    await page.locator('#fc-quit').click();
    await page.locator('[data-deck="prefixes"]').click();
    await expect(page.locator('#fc-ask')).toHaveText('Kā to saka latviski?');
    await page.evaluate(() => localStorage.clear());
  }
});

test('the newer verbs are asked in a sentence, which fits on a phone', async ({ page }) => {
  const newer = new Set(readJson('topic-words/verbs.json').map(({ lv }) => lv));
  await page.route('**/data/words/chunk-*.json', async (route) => {
    const response = await route.fetch();
    const rows = (await response.json()).filter(({ lv }) => newer.has(lv));
    await route.fulfill({ response, json: rows });
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/flash-cards.html');
  await inPanel(page, () => page.locator('[data-front="sentence"]').click());
  await page.locator('[data-deck="verbs"]').click();
  for (let step = 0; step < 10; step += 1) {
    await expect(page.locator('#fc-ask')).toHaveText('Kura vārda trūkst?');
    await expect(page.locator('#fc-front-word')).toContainText('_____');
    await expect(page.locator('#fc-flip')).toBeInViewport({ ratio: 1 });
    await page.locator('#fc-flip').click();
    for (const id of ['fc-back-word', 'fc-knew'])
      await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await page.locator('#fc-knew').click();
  }
  await expect(page.locator('#fc-summary-known')).toHaveText('10/10');
});

test('a missed card comes back until it is known, and is listed at the end', async ({ page }) => {
  await start(page);
  const missed = (await read(page)).card;
  // Before the answer has been seen there is nothing to grade.
  await page.keyboard.press('ArrowRight');
  expect((await read(page)).card).toBe(missed);

  await page.keyboard.press('Space');
  await expect(card(page)).toHaveAttribute('data-side', 'back');
  await expect(card(page)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#fc-known')).toHaveText('Zināmas: 0 / 10');

  for (let step = 0; step < 9; step += 1) {
    expect((await read(page)).card).not.toBe(missed);
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
  }
  expect((await read(page)).card).toBe(missed);
  await page.keyboard.press('Enter');
  await page.keyboard.press('2');

  await expect(page.locator('#fc-summary-title')).toBeFocused();
  await expect(page.locator('#fc-summary-known')).toHaveText('9/10');
  await expect(page.locator('#fc-missed-list li')).toHaveCount(1);
  await expect(page.locator('#fc-missed-list strong')).toHaveText(missed);

  await page.locator('#fc-home').click();
  await openPanel(page);
  await expect(page.locator('#fc-learning-count')).toHaveText('10');
  await expect(page.locator('#fc-due-count')).toHaveText('0');
  await closePanel(page);
});

test('cards are due again the next day, on the start screen and the home page', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-29T19:00:00Z'));
  await start(page, 'traits');
  for (let step = 0; step < 10; step += 1) {
    await page.locator('#fc-flip').click();
    await page.locator('#fc-knew').click();
  }
  await expect(page.locator('#fc-missed')).toBeHidden();
  await page.clock.setFixedTime(new Date('2026-12-30T07:00:00Z'));
  await page.goto('/flash-cards.html');
  await expect(page.locator('[data-deck="traits"] [data-deck-due]')).toHaveText('Jāatkārto: 10');
  await expect(page.locator('[data-deck="verbs"] [data-deck-due]')).toBeEmpty();
  await page.goto('/index.html');
  await expect(page.locator('#reviewList')).toContainText('Vārdu kartītes');
  await expect(page.locator('#reviewList')).toContainText('Gaida atkārtojumu: 10');
});

test('an unfinished round continues after a reload and a settings change', async ({ page }) => {
  await start(page, 'prefixes');
  await page.locator('#fc-flip').click();
  await page.locator('#fc-knew').click();
  const { card: next } = await read(page);
  await page.reload();
  await expect(page.locator('#fc-resume')).toBeVisible();
  // The setting is changed on the start screen, where no round is open.
  await inPanel(page, () => page.locator('[data-front="translation"]').click());
  await page.locator('#fc-resume').click();
  await expect(page.locator('#fc-known')).toHaveText('Zināmas: 1 / 10');
  expect((await read(page)).card).toBe(next);
  await expect(page.locator('#fc-front-word')).not.toHaveText(next);
  await page.locator('#fc-flip').click();
  await expect(page.locator('#fc-back-word')).toHaveText(next);

  await openPanel(page);
  await page.locator('#fc-quit').click();
  await expect(page.locator('#fc-resume')).toBeHidden();
  await expect(page.locator('[data-deck="prefixes"]')).toBeVisible();
});

test('a turned card can be swiped, and a short drag only slides back', async ({ page }) => {
  await start(page);
  const { card: first } = await read(page);
  await swipe(page, 200);
  expect((await read(page)).card).toBe(first);
  await page.locator('#fc-flip').click();
  await swipe(page, 40);
  expect(await read(page)).toMatchObject({ card: first, side: 'back' });
  await swipe(page, 200);
  await expect(page.locator('#fc-known')).toHaveText('Zināmas: 1 / 10');
  await expect(card(page)).toHaveAttribute('data-side', 'front');
  await page.locator('#fc-flip').click();
  await swipe(page, -200);
  await expect(page.locator('#fc-known')).toHaveText('Zināmas: 1 / 10');
  expect((await read(page)).answered).toBe(2);
  await expect(card(page)).toHaveCSS('--fc-shift', '0px');
});

test('a card says its word and its sentence, and never gives the answer away', async ({ page }) => {
  await start(page, 'topics');
  await expect(page.locator('#fc-listen')).toBeVisible();
  await expect(page.locator('#fc-listen-sentence')).toBeHidden();
  const recording = page.waitForRequest('**/assets/voice/*.mp3');
  await page.locator('#fc-listen').click();
  await recording;
  await inPanel(page, () => page.locator('[data-front="translation"]').click());
  await expect(page.locator('#fc-listen')).toBeHidden();
  await page.locator('#fc-flip').click();
  await expect(page.locator('#fc-listen')).toBeVisible();
  const sentence = page.waitForRequest('**/assets/voice/*.mp3');
  await page.locator('#fc-listen-sentence').click();
  await sentence;
});

test('without recordings or a Latvian voice there is no listen button', async ({ page }) => {
  await page.route('**/data/voice/texts.json', (route) => route.abort());
  await start(page);
  await expect(page.locator('#fc-listen')).toBeHidden();
  await page.locator('#fc-flip').click();
  await expect(page.locator('#fc-listen')).toBeHidden();
});

test.describe('with the site in Russian', () => {
  test.use({ locale: 'ru-RU' });

  test('verb cards are translated into Russian', async ({ page }) => {
    await start(page);
    await expect(page.locator('#fc-flip')).toHaveText('Показать ответ');
    await page.locator('#fc-flip').click();
    await expect(page.locator('#fc-back-word')).toHaveText(/[а-я]/i);
    await expect(page.locator('#fc-back-word')).toHaveAttribute('lang', 'ru');
    await openPanel(page);
    await expect(page.locator('[data-translation-choice]')).toBeHidden();
  });
});
