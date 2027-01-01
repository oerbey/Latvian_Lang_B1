import { test } from '@playwright/test';
import { choose, read, answerWrong } from './already-done-steps.js';
async function shot(page, name) {
  await page.waitForTimeout(500);
  const data = (await page.screenshot({ type: 'jpeg', quality: 70, scale: 'device' })).toString(
    'base64',
  );
  for (let i = 0; i < data.length; i += 6000)
    console.log(`SHOT ${name} ${data.slice(i, i + 6000)}`);
}
test.describe('preview', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 390, height: 844 } });
  test('phone', async ({ page }) => {
    await page.goto('/already-done.html');
    await shot(page, 'start');
    await page.locator('[data-topic="tenses"]').click();
    await shot(page, 'tense');
    const { answer } = await read(page);
    await choose(page, [answer[0], answer[1] === 'ms' ? 'fs' : 'ms']);
    await page.locator('#ad-check').click();
    await shot(page, 'mistake');
    await choose(page, [answer[1]]);
    await page.locator('#ad-check').click();
    await shot(page, 'right');
    await page.goto('about:blank');
  });
  test('commands', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/already-done.html');
    await page.locator('[data-topic="commands"]').click();
    await answerWrong(page);
    await shot(page, 'command');
  });
  test('sprint', async ({ page }) => {
    await page.goto('/conjugation-sprint.html');
    await page.locator('.ex-header .ex-open').click();
    await page.selectOption('#tenseFilter', 'conditional');
    await page.waitForTimeout(300);
    await shot(page, 'settings');
    await page.locator('.ex-panel__footer .ex-next').click();
    await shot(page, 'sprint');
  });
});
test.describe('wide', () => {
  test.use({ viewport: { width: 1100, height: 800 }, colorScheme: 'dark', locale: 'ru-RU' });
  test('wide', async ({ page }) => {
    await page.goto('/already-done.html');
    await page.evaluate(() => document.documentElement.setAttribute('data-bs-theme', 'dark'));
    await page.locator('[data-topic="tenses"]').click();
    const { answer } = await read(page);
    await choose(page, [answer[0], answer[1] === 'ms' ? 'fs' : 'ms']);
    await page.locator('#ad-check').click();
    await shot(page, 'wide');
  });
  test('home', async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('a[href="already-done.html"]').first().scrollIntoViewIfNeeded();
    await shot(page, 'home');
  });
});
