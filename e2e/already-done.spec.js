import { test, expect } from '@playwright/test';
import { inPanel, openPanel } from './exercise-screen.js';
import { answerRight, answerWrong, choose, read } from './already-done-steps.js';

async function start(page, topic = 'tenses') {
  await page.goto('/already-done.html');
  await page.locator(`[data-topic="${topic}"]`).click();
  await expect(page.locator('#ad-sentence')).toBeFocused();
}

/** Play until the round ends. */
async function finish(page) {
  while ((await read(page)).screen === 'play') await answerRight(page);
  await expect(page.locator('#ad-summary-title')).toBeFocused();
}

test('the sentence, every form and the rule fit on a phone', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await start(page, 'mixed');
    while ((await read(page)).screen === 'play') {
      for (const node of await page.locator('#ad-sentence, #ad-groups button').all())
        await expect(node).toBeInViewport({ ratio: 1 });
      await choose(page, (await read(page)).answer);
      await expect(page.locator('#ad-check')).toBeInViewport({ ratio: 1 });
      await page.locator('#ad-check').click();
      await expect(page.locator('#ad-feedback')).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      // A long form must not be cut off or broken into two lines.
      for (const node of await page.locator('#ad-groups button').all())
        expect(await node.evaluate((button) => button.scrollWidth - button.clientWidth)).toBe(0);
      await page.locator('#ad-next').click();
    }
  }
});

test('ten right sentences earn 100 points, which are saved', async ({ page }) => {
  await start(page);
  await expect(page.locator('#ad-groups [role="group"]')).toHaveCount(2);
  await choose(page, (await read(page)).answer);
  await page.locator('#ad-check').click();
  await expect(page.locator('#ad-sentence .ex-gap.is-correct')).toHaveCount(2);
  await expect(page.locator('#ad-feedback')).toHaveAttribute('data-tone', 'right');
  await page.locator('#ad-next').click();
  await finish(page);
  await expect(page.locator('#ad-summary-title')).toHaveText('Viss ir izdarīts!');
  await expect(page.locator('#ad-summary-points')).toHaveText('100');
  await expect(page.locator('#ad-repeat')).toBeHidden();

  await page.reload();
  await openPanel(page);
  await expect(page.locator('#ad-best')).toHaveText('100');
  await expect(page.locator('#ad-accuracy')).toHaveText('100%');
});

test('a mistake explains its rule and keeps the part that was right', async ({ page }) => {
  await start(page);
  const { answer } = await read(page);
  const wrong = answer[1] === 'ms' ? 'fs' : 'ms';
  await choose(page, [answer[0], wrong]);
  await page.locator('#ad-check').click();
  await expect(page.locator('#ad-feedback-title')).toHaveText('Mēģini vēlreiz.');
  await expect(page.locator('#ad-feedback-text')).toContainText('Galotne ir \u2011');
  await expect(page.locator('#ad-groups .is-correct')).toHaveCount(1);
  await expect(page.locator('#ad-groups .is-wrong')).toHaveCount(1);
  await expect(page.locator('#ad-check')).toBeDisabled();
  await page.locator(`#ad-groups [data-kind="${answer[1]}"]`).click();
  await page.locator('#ad-check').click();
  expect(await read(page)).toMatchObject({ points: 5, outcome: 'answered' });
});

test('a second mistake shows the answer, and the sentence is listed at the end', async ({
  page,
}) => {
  await start(page, 'commands');
  await answerWrong(page);
  expect(await read(page)).toMatchObject({ misses: 1, outcome: '' });
  await answerWrong(page);
  expect(await read(page)).toMatchObject({ misses: 2, outcome: 'missed', points: 0 });
  await expect(page.locator('#ad-groups .is-correct')).toHaveCount(1);
  await expect(page.locator('#ad-groups .is-wrong')).toHaveCount(2);
  await page.locator('#ad-next').click();
  await finish(page);
  await expect(page.locator('#ad-summary-message')).toHaveText('Ar pirmo reizi: 9 no 10.');
  await expect(page.locator('#ad-repeat-list li')).toHaveCount(1);
});

test('a sentence can be answered with the keyboard', async ({ page }) => {
  await start(page);
  const { answer } = await read(page);
  for (const kind of answer) {
    const choice = page.locator(`#ad-groups [data-kind="${kind}"]`);
    await page.keyboard.press(await choice.getAttribute('data-key'));
  }
  await expect(page.locator('#ad-check')).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await read(page)).toMatchObject({ outcome: 'answered', points: 10 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#ad-sentence')).toBeFocused();
  expect(await read(page)).toMatchObject({ outcome: '' });
});

test('leaving a round and clearing progress return to the start screen', async ({ page }) => {
  await start(page, 'commands');
  await answerRight(page);
  await openPanel(page);
  await page.locator('#ad-quit').click();
  await expect(page.locator('[data-topic="mixed"]')).toBeVisible();
  await openPanel(page);
  await expect(page.locator('#ad-accuracy')).toHaveText('100%');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#ad-reset').click();
  await openPanel(page);
  await expect(page.locator('#ad-accuracy')).toHaveText('0%');
});

test('the translation language changes without a new sentence', async ({ page }) => {
  await start(page);
  const before = await read(page);
  await inPanel(page, () => page.locator('#ad-panel [data-language="ru"]').click());
  await expect(page.locator('#ad-translation')).toHaveText(/[а-я]/i);
  expect(await read(page)).toEqual(before);
});

test('the page says so when the sentences cannot be loaded', async ({ page }) => {
  await page.route('**/data/already-done/sentences.json', (route) => route.abort());
  await page.goto('/already-done.html');
  await expect(page.locator('#ad-error')).toBeVisible();
  await expect(page.locator('[data-topic="mixed"]')).toBeDisabled();
});

test('Conjugation Sprint asks for the conditional and remembers the choice', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/conjugation-sprint.html');
  await expect(page.locator('#choices button')).toHaveCount(4);
  await inPanel(page, () => page.selectOption('#tenseFilter', 'conditional'));
  await expect(page.locator('#qtext')).toContainText('(vēlējuma izteiksme)');
  const { prompt } = await read(page);
  expect(prompt.tense).toBe('conditional');
  expect(prompt.answer).toMatch(/(tu|tos)$/);
  for (const node of await page.locator('#qtext, #choices button').all())
    await expect(node).toBeInViewport({ ratio: 1 });
  await page
    .locator('#choices button')
    .filter({ hasText: new RegExp(`^${prompt.answer}$`) })
    .click();
  await expect(page.locator('#feedback')).toContainText(`Pareizi: ${prompt.answer}`);
  await page.reload();
  await expect(page.locator('#qtext')).toContainText('(vēlējuma izteiksme)');
});

test.describe('with the site in Russian', () => {
  test.use({ locale: 'ru-RU' });

  test('rules are explained in Russian, the sentence stays in Latvian', async ({ page }) => {
    await start(page, 'commands');
    await expect(page.locator('#ad-translation')).toHaveText(/[а-я]/i);
    await answerWrong(page);
    await expect(page.locator('#ad-feedback-text')).toHaveText(/[а-я]/i);
    await openPanel(page);
    await expect(page.locator('[data-translation-choice]')).toBeHidden();
  });
});
