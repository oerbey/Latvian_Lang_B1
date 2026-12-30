import { test, expect } from '@playwright/test';
import { inPanel, openPanel } from './exercise-screen.js';

const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const next = (page) => page.locator('#li-next');
const floe = (page, correct) =>
  page.locator(`#li-floes [data-correct="${correct}"]:enabled`).first();

async function start(page, river = 'gauja') {
  await page.goto('/ledus-iet.html');
  await page.locator(`[data-river="${river}"]`).click();
  await expect(page.locator('#li-sentence')).toBeFocused();
}

async function crossOver(page) {
  while ((await read(page)).screen === 'play') {
    await floe(page, true).click();
    await next(page).click();
  }
  await expect(page.locator('#li-summary-title')).toBeFocused();
}

test('the sentence, the floes and the rule fit on a phone', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await start(page, 'lielupe');
    for (let jump = 0; jump < 4; jump += 1) {
      await expect(page.locator('#li-sentence')).toBeInViewport({ ratio: 1 });
      for (const choice of await page.locator('#li-floes button').all()) {
        await expect(choice).toBeInViewport({ ratio: 1 });
        // A long form must not be broken into two lines.
        expect(
          await choice.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element.querySelector('.li-word'));
            return range.getClientRects().length;
          }),
        ).toBe(1);
      }
      if (!jump) await floe(page, false).click();
      await floe(page, true).click();
      await expect(page.locator('#li-feedback')).toBeInViewport({ ratio: 1 });
      // Its last line must not end up behind the Next button.
      await expect
        .poll(async () => {
          const text = await page.locator('#li-feedback-text').boundingBox();
          const bar = await next(page).boundingBox();
          return text.y + text.height <= bar.y;
        })
        .toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
      await next(page).click();
    }
  }
});

test('the next question stops a scroll that is still running', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await start(page);
  const covered = await page.evaluate(async () => {
    /** @type {HTMLElement} */ (document.querySelector('#li-floes [data-correct="true"]')).click();
    // A long explanation moves the page like this, and Next can be pressed before it stops.
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    document.getElementById('li-next').click();
    await new Promise((resolve) => setTimeout(resolve, 900));
    const question = document.getElementById('li-ask');
    const { left, top } = question.getBoundingClientRect();
    return document.elementFromPoint(left + 4, top + 2) !== question;
  });
  expect(covered, 'the question is behind the header or off the screen').toBe(false);
});

test('a dry crossing earns every point and the bonus', async ({ page }) => {
  await start(page);
  await crossOver(page);
  await expect(page.locator('#li-summary-title')).toHaveText('Tu esi otrā krastā!');
  await expect(page.locator('#li-summary-points')).toHaveText('100');
  await expect(page.locator('#li-summary-dry')).toHaveText('8/8');
  await expect(page.locator('#li-repeat')).toBeHidden();

  await page.reload();
  await openPanel(page);
  await expect(page.locator('#li-best')).toHaveText('100');
  await expect(page.locator('#li-accuracy')).toHaveText('100%');
});

test('a cracked floe costs a life, explains the rule and leaves the others', async ({ page }) => {
  await start(page, 'daugava');
  const { sentence } = await read(page);
  await floe(page, false).click();
  expect(await read(page)).toMatchObject({ sentence, lives: 2, points: 0 });
  await expect(page.locator('#li-feedback-title')).toHaveText('Ledus ielūza!');
  await expect(page.locator('#li-feedback-text')).toContainText('Izvēlies citu ledus gabalu.');
  await expect(page.locator('#li-sentence .ex-gap')).toHaveText('…');
  await expect(page.locator('#li-floes button:enabled')).toHaveCount(2);
  await expect(page.locator('#li-floes button:focus')).toHaveCount(1);
  await expect(next(page)).toBeDisabled();

  const answer = await floe(page, true).innerText();
  await floe(page, true).click();
  await expect(page.locator('#li-sentence .ex-gap')).toHaveText(answer);
  expect((await read(page)).points).toBe(5);
  await next(page).click();
  await expect(page.locator('#li-stand')).toHaveText(answer);

  await crossOver(page);
  await expect(page.locator('#li-summary-points')).toHaveText('75');
  await expect(page.locator('#li-summary-dry')).toHaveText('7/8');
  await expect(page.locator('#li-repeat-list li')).toHaveCount(1);
  await expect(page.locator('#li-repeat-list strong')).toContainText(answer);
});

test('the crossing ends with the third cracked floe and shows the answer', async ({ page }) => {
  await start(page);
  await floe(page, false).click();
  await floe(page, false).click();
  await floe(page, true).click();
  await next(page).click();
  const answer = await floe(page, true).innerText();
  await floe(page, false).click();
  await expect(page.locator('#li-feedback-text')).toContainText(`Pareizi: ${answer}.`);
  await expect(next(page)).toHaveText('Pabeigt');
  await next(page).click();
  await expect(page.locator('#li-summary-title')).toHaveText('Šoreiz ledus neizturēja');
  await expect(page.locator('#li-summary-points')).toHaveText('0');
  await expect(page.locator('#li-repeat-list li')).toHaveCount(2);
  await page.locator('#li-replay').click();
  expect(await read(page)).toMatchObject({ river: 'gauja', jump: 1, lives: 3, points: 0 });
});

test('the game can be played with the keyboard', async ({ page }) => {
  await start(page);
  const key = await floe(page, true).getAttribute('data-key');
  await page.keyboard.press(key);
  await expect(next(page)).toBeFocused();
  const { points } = await read(page);
  expect(points).toBe(10);
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  expect(await read(page)).toMatchObject({ jump: 1, points, lives: 3 });
  await page.keyboard.press('Enter');
  expect((await read(page)).jump).toBe(2);
  await expect(page.locator('#li-sentence')).toBeFocused();
});

test('leaving a crossing and clearing progress return to the rivers', async ({ page }) => {
  await start(page);
  await floe(page, true).click();
  await openPanel(page);
  await page.locator('#li-quit').click();
  await expect(page.locator('[data-river="gauja"]')).toBeVisible();
  await openPanel(page);
  await expect(page.locator('#li-quit')).toBeHidden();
  await expect(page.locator('#li-accuracy')).toHaveText('100%');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#li-reset').click();
  await openPanel(page);
  await expect(page.locator('#li-accuracy')).toHaveText('0%');
});

test('the translation language changes during a crossing without a new sentence', async ({
  page,
}) => {
  await start(page);
  const before = await read(page);
  await inPanel(page, () => page.locator('#li-panel [data-language="ru"]').click());
  await expect(page.locator('#li-translation')).toHaveText(/[а-я]/i);
  expect(await read(page)).toEqual(before);
});

test('the page says so when the sentences cannot be loaded', async ({ page }) => {
  await page.route('**/data/ledus-iet/sentences.json', (route) => route.abort());
  await page.goto('/ledus-iet.html');
  await expect(page.locator('#li-error')).toBeVisible();
  await expect(page.locator('[data-river="gauja"]')).toBeDisabled();
});

test('the last jump takes the cat to the far bank and can be skipped', async ({ page }) => {
  await start(page);
  for (let jump = 0; jump < 8; jump += 1) {
    await floe(page, true).click();
    if (jump < 7) await next(page).click();
  }
  await expect(page.locator('#li-distance')).toContainText('0');
  await next(page).click();
  expect((await read(page)).screen).toBe('ending');
  const bank = await page.locator('#li-far').boundingBox();
  await expect
    .poll(async () => {
      const cat = await page.locator('#li-cat').boundingBox();
      return cat && cat.y + cat.height < bank.y + bank.height;
    })
    .toBe(true);
  await next(page).click();
  await expect(page.locator('#li-postcard')).toHaveAttribute('data-end', 'across');
  await expect(page.locator('#li-summary-points')).toHaveText('100');
});

test('answers given in the middle of a jump still count', async ({ page }) => {
  await start(page);
  await floe(page, false).click();
  await floe(page, true).click();
  await next(page).click();
  await floe(page, true).click();
  await next(page).click();
  expect(await read(page)).toMatchObject({ jump: 3, lives: 2, points: 15 });
});

test('the river keeps its size and its choice between flowing and still', async ({ page }) => {
  await start(page);
  const height = () => page.locator('#li-river').evaluate((river) => river.clientHeight);
  const before = await height();
  await floe(page, true).click();
  await next(page).click();
  expect(await height()).toBe(before);
  const motion = () =>
    page
      .locator('.li-drifting')
      .first()
      .evaluate((ice) => getComputedStyle(ice).animationPlayState);
  expect(await motion()).toBe('running');
  await inPanel(page, () => page.locator('[data-flow="off"]').click());
  expect(await motion()).toBe('paused');
  await start(page);
  expect(await motion()).toBe('paused');
});

test.describe('without animations', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the cat still reaches the right floe', async ({ page }) => {
    await start(page);
    const target = floe(page, true);
    const box = await target.boundingBox();
    await target.click();
    const cat = await page.locator('#li-cat').boundingBox();
    expect(Math.abs(cat.x + cat.width / 2 - box.x - box.width / 2)).toBeLessThan(3);
    expect(cat.y).toBeLessThan(box.y + box.height);
    expect(
      await page
        .locator('#li-river')
        .evaluate((river) => river.getAnimations({ subtree: true }).length),
    ).toBe(0);
    await next(page).click();
    await crossOver(page);
    await expect(page.locator('#li-summary-points')).toHaveText('100');
  });
});

test.describe('with the site in Russian', () => {
  test.use({ locale: 'ru-RU' });

  test('sentences and rules are explained in Russian', async ({ page }) => {
    await start(page);
    await expect(page.locator('#li-translation')).toHaveText(/[а-я]/i);
    await floe(page, true).click();
    await expect(page.locator('#li-feedback-text')).toHaveText(/падеж/);
    await openPanel(page);
    await expect(page.locator('[data-translation-choice]')).toBeHidden();
  });
});
