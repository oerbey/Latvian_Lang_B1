import { test, expect } from '@playwright/test';
import { inPanel } from './exercise-screen.js';

const html = (page) => page.locator('html');

async function choose(page, code) {
  const menu = page.locator('#menu-toggle');
  if (await menu.isVisible()) await menu.click();
  await page.locator(`[data-site-language="${code}"]`).click();
}

test('one choice in the header changes every page and is remembered', async ({ page }) => {
  await page.goto('/form-factory-v2.html');
  await expect(html(page)).toHaveAttribute('lang', 'lv');
  await expect(page.locator('#nav-links')).toContainText('Vingrinājumi');

  await choose(page, 'ru');
  await expect(html(page)).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#nav-links')).toContainText('Упражнения');
  await expect(page.locator('[data-site-language="ru"]')).toHaveAttribute('aria-pressed', 'true');

  for (const [path, text] of [
    ['/', 'Все'],
    ['/my-progress.html', 'Мой прогресс'],
    ['/word-quest.html', 'Открыть карту'],
  ]) {
    await page.goto(path);
    await expect(html(page)).toHaveAttribute('lang', 'ru');
    await expect(page.locator('body')).toContainText(text);
    await expect(html(page)).toBeVisible();
  }
});

for (const [locale, language] of [
  ['ru-RU', 'ru'],
  ['en-GB', 'en'],
  ['de-DE', 'en'],
]) {
  test.describe(`a browser set to ${locale}`, () => {
    test.use({ locale });
    test(`first opens the site in ${language}`, async ({ page }) => {
      await page.goto('/');
      await expect(html(page)).toHaveAttribute('lang', language);
      await expect(page.locator('#nav-links')).toBeVisible();
    });
  });
}

test('changing the language asks before it ends a running round', async ({ page }) => {
  await page.goto('/conjugation-sprint.html');
  await page.locator('#choices button').first().click();
  await expect(page.locator('#feedback')).not.toBeEmpty();

  page.once('dialog', (dialog) => dialog.dismiss());
  await choose(page, 'en');
  await expect(html(page)).toHaveAttribute('lang', 'lv');
  await expect(page.locator('#feedback')).not.toBeEmpty();

  page.once('dialog', (dialog) => dialog.accept());
  await choose(page, 'en');
  await expect(html(page)).toHaveAttribute('lang', 'en');
});

test('word translations follow the site and are chosen separately only in Latvian', async ({
  page,
}) => {
  await page.goto('/week1.html');
  const translations = page.locator('#list-tr');
  const choice = page.locator('#language-select');
  await expect(translations).toContainText(/[a-z]/i);
  await inPanel(page, () => choice.selectOption('ru'));
  await expect(translations).toContainText(/[а-я]/i);

  await choose(page, 'en');
  await expect(html(page)).toHaveAttribute('lang', 'en');
  await expect(translations).toContainText(/[a-z]/i);
  await inPanel(page, () => expect(choice).toBeHidden());

  await choose(page, 'lv');
  await expect(translations).toContainText(/[а-я]/i);
});

test('texts still load in the chosen language when the locale file fails', async ({ page }) => {
  await page.route('**/i18n/*.json', (route) => route.abort());
  await page.goto('/form-factory.html');
  await choose(page, 'en');
  await expect(page.locator('#nav-links')).toContainText('Exercises');
});
