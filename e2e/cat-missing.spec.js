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

/** Wait until the length of the recording is known, and the bar can be used. */
async function readyToMove(page) {
  await expect(page.locator('#cm-seek')).toBeEnabled();
  return (await read(page)).duration;
}
const time = async (page) => (await read(page)).time;

test('a message plays as a recording and goes on where it was paused', async ({ page }) => {
  await start(page);
  expect(await readyToMove(page)).toBeGreaterThan(10);
  const play = page.locator('#cm-play');
  await play.click();
  await expect(page.locator('#cm-play-text')).toHaveText('Pauze');
  await expect.poll(() => time(page)).toBeGreaterThan(0.5);
  await expect(page.locator('#cm-time')).toHaveText(/^0:0\d \/ 0:1\d$/);
  await play.click();
  await expect(page.locator('#cm-play-text')).toHaveText('Noklausīties');
  const paused = await time(page);
  expect(paused).toBeGreaterThan(0.5);
  await play.click();
  await expect.poll(() => time(page)).toBeGreaterThan(paused);
  await expect(page.locator('#cm-sound-error')).toBeHidden();

  // The next message waits at its start, and nothing plays on.
  await markRight(page);
  await readyToMove(page);
  expect(await read(page)).toMatchObject({ isPlaying: false, time: 0 });
});

test('the buttons, the bar and the arrow keys move through a message', async ({ page }) => {
  await start(page);
  const length = await readyToMove(page);
  const bar = page.locator('#cm-seek');
  const near = async (expected) =>
    expect.poll(async () => Math.abs((await time(page)) - expected)).toBeLessThan(0.3);
  await page.locator('#cm-forward').click();
  await page.locator('#cm-forward').click();
  await near(6);
  await page.locator('#cm-back').click();
  await near(3);
  await bar.click();
  await near(length / 2);
  await page.keyboard.press('ArrowRight');
  await near(length / 2 + 3);
  await page.keyboard.press('ArrowDown');
  await near(length / 2);
  await page.keyboard.press('Home');
  await near(0);

  const { x, y, width, height } = await bar.boundingBox();
  await page.mouse.move(x + 11, y + height * 0.4);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.75, y + height * 0.4, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => time(page)).toBeGreaterThan(length * 0.7);
  // Moving does not start the sound, and the arrows also work away from the bar.
  expect(await read(page)).toMatchObject({ isPlaying: false });
  await page.locator('#cm-prompt').focus();
  const before = await time(page);
  await page.keyboard.press('ArrowLeft');
  await near(before - 3);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

  test('the bar and its buttons can be tapped on a small phone', async ({ page }) => {
    await start(page);
    const length = await readyToMove(page);
    await page.locator('#cm-play').tap();
    await expect(page.locator('#cm-play-text')).toHaveText('Pauze');
    await page.locator('#cm-play').tap();
    await page.locator('#cm-seek').tap();
    await expect.poll(async () => Math.abs((await time(page)) - length / 2)).toBeLessThan(0.3);
    await page.locator('#cm-back').tap();
    await expect.poll(async () => Math.abs((await time(page)) - length / 2 + 3)).toBeLessThan(0.3);
    for (const node of await page.locator('#cm-play, #cm-track :is(button, input)').all()) {
      await expect(node).toBeInViewport({ ratio: 1 });
      expect((await node.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
  });
});

test('the messages at the end have the bar too, one at a time', async ({ page }) => {
  await start(page);
  for (let message = 0; message < 4; message += 1) await markRight(page);
  await findCat(page);
  await expect(page.locator('#cm-track')).toBeHidden();
  const entries = page.locator('#cm-messages li');
  await entries.nth(0).getByRole('button', { name: 'Noklausīties' }).click();
  await expect(entries.nth(0).locator('.cm-listen')).toHaveText('Pauze');
  await readyToMove(page);
  await entries.nth(0).locator('#cm-forward').click();
  await expect.poll(() => time(page)).toBeGreaterThan(3);
  await entries.nth(2).locator('.cm-listen').click();
  await expect(entries.nth(0).locator('.cm-listen')).toHaveText('Noklausīties');
  await expect(entries.nth(2).locator('#cm-seek')).toBeVisible();

  await page.locator('#cm-replay').click();
  await expect(page.locator('#cm-player #cm-seek')).toBeVisible();
  expect(await read(page)).toMatchObject({ isPlaying: false, time: 0 });
});

test('the exam level plays a message twice and hides the translation', async ({ page }) => {
  await start(page, 'exam');
  await expect(page.locator('#cm-claims .ex-meta')).toHaveCount(0);
  await expect(page.locator('#cm-slow')).toBeHidden();
  const play = page.locator('#cm-play');
  await expect(page.locator('#cm-plays')).toHaveText('Vēl reizes: 2');
  for (let count = 0; count < 2; count += 1) {
    await play.click();
    await expect(page.locator('#cm-play-text')).toHaveText('Apturēt');
    await play.click();
  }
  await expect(play).toBeDisabled();
  await expect(page.locator('#cm-plays')).toHaveText('Vēl reizes: 0');
  // Going back would be a third time, so the bar only shows how far the message is.
  await expect(page.locator('#cm-seek')).toBeDisabled();
  await expect(page.locator('#cm-back')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  expect(await time(page)).toBe(0);
  await mark(page, (await read(page)).answers);
  // Listening again with the answers in view is how a mistake is understood.
  await expect(play).toBeEnabled();
  await expect(page.locator('#cm-seek')).toBeEnabled();
  await expect(page.locator('#cm-back')).toBeVisible();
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
  await readyToMove(page);
  const before = await read(page);
  await inPanel(page, () => page.locator('#cm-panel [data-language="ru"]').click());
  await expect(page.locator('#cm-claims .ex-meta').first()).toHaveText(/[а-я]/i);
  expect(await read(page)).toEqual(before);
});

test('the map names the places in Latvian, with a translation only as help', async ({ page }) => {
  await start(page);
  const roof = page.locator('[data-place="jumts"]');
  await expect(roof.locator('[lang="lv"]')).toHaveText('Jumts');
  await expect(roof.locator('small')).toHaveText('Roof');
  await inPanel(page, () => page.locator('#cm-panel [data-language="ru"]').click());
  await expect(roof.locator('small')).toHaveText('Крыша');
  await start(page, 'exam');
  await expect(roof.locator('[lang="lv"]')).toBeVisible();
  await expect(roof.locator('small')).toBeHidden();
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
    await expect(page.locator('[data-place="jumts"] [lang="lv"]')).toHaveText('Jumts');
    await findCat(page);
    await expect(page.locator('#cm-summary-title')).toHaveText('Кот найден!');
  });
});
