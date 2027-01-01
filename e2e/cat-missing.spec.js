import { test, expect } from '@playwright/test';
import { inPanel, openPanel } from './exercise-screen.js';
import { findCat, mark, markRight, markWrong, read } from './cat-missing-steps.js';

async function start(page, level = 'help') {
  await page.goto('/cat-missing.html');
  await page.locator(`[data-level="${level}"]`).click();
  await expect(page.locator('#cm-prompt')).toBeFocused();
}

test('the claims, the answers and the feedback fit on a phone', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await start(page);
    for (let message = 0; message < 4; message += 1) {
      for (const node of await page.locator('#cm-play, #cm-claims button').all())
        await expect(node).toBeInViewport({ ratio: 1 });
      await mark(page, (await read(page)).answers);
      await expect(page.locator('#cm-feedback')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#cm-next')).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      await page.locator('#cm-next').click();
    }
    for (const node of await page.locator('.cm-place').all())
      await expect(node).toBeInViewport({ ratio: 1 });
  }
});

test('the button that checks covers no choice on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await start(page);
  const { answers } = await read(page);
  for (const [index, answer] of answers.entries())
    await page.locator('.cm-claim').nth(index).locator(`[data-answer="${answer}"]`).click();
  const gap = () =>
    page.evaluate(() => {
      const top = document.querySelector('#cm-check').getBoundingClientRect().top;
      return top - document.querySelector('#cm-claims').getBoundingClientRect().bottom;
    });
  await expect(page.locator('#cm-check')).toBeInViewport({ ratio: 1 });
  await expect.poll(gap).toBeGreaterThan(0);
});

test('eight right marks leave one place, and the cat is there', async ({ page }) => {
  await start(page);
  for (let message = 0; message < 4; message += 1) await markRight(page);
  const { open, cat, points } = await read(page);
  expect(open).toEqual([cat]);
  expect(points).toBe(80);
  await expect(page.locator('.cm-place:enabled')).toHaveCount(1);
  await expect(page.locator('#cm-cat')).toBeHidden();
  await page.locator(`[data-place="${cat}"]`).click();
  await expect(page.locator('#cm-cat')).toBeVisible();
  await page.locator('#cm-next').click();
  await expect(page.locator('#cm-summary-title')).toHaveText('Kaķis ir atrasts!');
  await expect(page.locator('#cm-summary-points')).toHaveText('100');
  await expect(page.locator('#cm-messages li')).toHaveCount(4);

  await page.reload();
  await openPanel(page);
  await expect(page.locator('#cm-best')).toHaveText('100');
  await expect(page.locator('#cm-accuracy')).toHaveText('100%');
});

test('wrong marks show the words that decide and cross nothing off', async ({ page }) => {
  await start(page);
  const { answers } = await read(page);
  await mark(
    page,
    answers.map((answer) => (answer === 'none' ? 'true' : 'none')),
  );
  await expect(page.locator('#cm-feedback')).toHaveAttribute('data-tone', 'wrong');
  await expect(page.locator('.cm-proof')).toHaveCount(2);
  await expect(page.locator('#cm-claims .is-wrong')).toHaveCount(2);
  await expect(page.locator('#cm-claims .is-correct')).toHaveCount(2);
  expect(await read(page)).toMatchObject({ points: 0 });
  expect((await read(page)).open).toHaveLength(6);
});

test('two wrong places end the search', async ({ page }) => {
  await start(page);
  for (let message = 0; message < 4; message += 1) await markWrong(page);
  const { open, cat } = await read(page);
  const wrong = open.filter((place) => place !== cat);
  await page.locator(`[data-place="${wrong[0]}"]`).click();
  await expect(page.locator('#cm-feedback-text')).toHaveText('Vari mēģināt vēl vienu reizi.');
  await expect(page.locator(`[data-place="${wrong[0]}"]`)).toBeDisabled();
  await page.locator(`[data-place="${wrong[1]}"]`).click();
  await expect(page.locator('#cm-feedback-title')).toHaveText('Kaķis atnāca pats');
  await expect(page.locator('#cm-cat')).toHaveAttribute('data-place', cat);
  await page.locator('#cm-next').click();
  await expect(page.locator('#cm-summary-points')).toHaveText('0');
});

test('a message plays as a recording and can be stopped', async ({ page }) => {
  const recordings = [];
  page.on('request', (request) => {
    if (request.url().includes('/assets/voice/')) recordings.push(request.url());
  });
  await start(page);
  await page.locator('#cm-play').click();
  await expect.poll(() => recordings.length).toBeGreaterThan(0);
  await expect(page.locator('#cm-play-text')).toHaveText('Apturēt');
  await page.locator('#cm-play').click();
  await expect(page.locator('#cm-play-text')).toHaveText('Noklausīties');
  await expect(page.locator('#cm-sound-error')).toBeHidden();
});

test('the exam level plays a message twice and hides the translation', async ({ page }) => {
  await start(page, 'exam');
  await expect(page.locator('#cm-claims .ex-meta')).toHaveCount(0);
  await expect(page.locator('#cm-slow')).toBeHidden();
  const play = page.locator('#cm-play');
  await expect(page.locator('#cm-plays')).toHaveText('Vēl reizes: 2');
  for (let time = 0; time < 2; time += 1) {
    await play.click();
    await expect(page.locator('#cm-play-text')).toHaveText('Apturēt');
    await play.click();
  }
  await expect(play).toBeDisabled();
  await expect(page.locator('#cm-plays')).toHaveText('Vēl reizes: 0');
  await mark(page, (await read(page)).answers);
  // Listening again with the answers in view is how a mistake is understood.
  await expect(play).toBeEnabled();
});

test('a recording that cannot be loaded says so and costs no play', async ({ page }) => {
  await page.route('**/assets/voice/**', (route) => route.abort());
  await start(page, 'exam');
  await page.locator('#cm-play').click();
  await expect(page.locator('#cm-sound-error')).toBeVisible();
  await expect(page.locator('#cm-plays')).toHaveText('Vēl reizes: 2');
});

test('a message can be answered with the keyboard', async ({ page }) => {
  await start(page);
  const { answers } = await read(page);
  const order = ['true', 'false', 'none'];
  for (const [index, answer] of answers.entries())
    await page.keyboard.press(String(index * 3 + order.indexOf(answer) + 1));
  await expect(page.locator('#cm-check')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#cm-next')).toBeFocused();
  expect(await read(page)).toMatchObject({ points: 20, isChecked: true });
  await page.keyboard.press('Enter');
  await expect(page.locator('#cm-step')).toHaveText('Ziņa 2 / 4');
});

test('leaving a round and clearing progress return to the start screen', async ({ page }) => {
  await start(page);
  await markRight(page);
  await openPanel(page);
  await page.locator('#cm-quit').click();
  await expect(page.locator('[data-level="help"]')).toBeVisible();
  await openPanel(page);
  await expect(page.locator('#cm-accuracy')).toHaveText('100%');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#cm-reset').click();
  await openPanel(page);
  await expect(page.locator('#cm-accuracy')).toHaveText('0%');
});

test('the translation language changes without a new message', async ({ page }) => {
  await start(page);
  const before = await read(page);
  await inPanel(page, () => page.locator('#cm-panel [data-language="ru"]').click());
  await expect(page.locator('#cm-claims .ex-meta').first()).toHaveText(/[а-я]/i);
  expect(await read(page)).toEqual(before);
});

test('the page says so when the messages cannot be loaded', async ({ page }) => {
  await page.route('**/data/cat-missing/messages.json', (route) => route.abort());
  await page.goto('/cat-missing.html');
  await expect(page.locator('#cm-error')).toBeVisible();
  await expect(page.locator('[data-level="help"]')).toBeDisabled();
});

test.describe('with the site in Russian', () => {
  test.use({ locale: 'ru-RU' });

  test('a whole round can be played, with the claims in Latvian', async ({ page }) => {
    await start(page);
    await expect(page.locator('#cm-claims .ex-meta').first()).toHaveText(/[а-я]/i);
    for (let message = 0; message < 4; message += 1) await markRight(page);
    await findCat(page);
    await expect(page.locator('#cm-summary-title')).toHaveText('Кот найден!');
  });
});
