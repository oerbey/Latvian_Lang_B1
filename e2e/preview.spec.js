import { test } from '@playwright/test';
import { inPanel } from './exercise-screen.js';

async function shot(page, name) {
  const data = await page.screenshot({ type: 'jpeg', quality: 45 });
  const text = data.toString('base64');
  for (let i = 0; i < text.length; i += 4000)
    console.log(`SHOT ${name} ${text.slice(i, i + 4000)}`);
}

for (const [label, size] of [
  ['phone', { width: 360, height: 640 }],
  ['desktop', { width: 1100, height: 760 }],
])
  test(`preview ${label}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/flash-cards.html');
    await page.evaluate(() => localStorage.setItem('llb1:lang', 'en'));
    await inPanel(page, () => page.locator('[data-front="sentence"]').click());
    const round = async (id) => {
      await page.locator('[data-deck="topics"]').click();
      for (let i = 0; i < 40; i += 1) {
        const { card } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
        if (id.includes(card)) return;
        await page.locator('#fc-flip').click();
        await page.locator('#fc-knew').click();
        if (await page.locator('#fc-replay').isVisible()) await page.locator('#fc-replay').click();
      }
    };
    await round(['ugunsgrēks', 'pilsonis', 'pusaudzis', 'dzīvnieks', 'ledusskapis', 'mākslinieks']);
    await shot(page, `${label}-front`);
    await page.locator('#fc-flip').click();
    await page.waitForTimeout(500);
    await shot(page, `${label}-back`);
    console.log(
      `FIT ${label} ${await page.evaluate(() => {
        const r = document.querySelector('#fc-knew').getBoundingClientRect();
        return `${r.bottom} of ${innerHeight}, width ${document.documentElement.scrollWidth}`;
      })}`,
    );
    await page.route('**/data/endings-builder/items.json', async (route) => {
      const all = await (await route.fetch()).json();
      const items = all
        .filter(({ translation }) => translation.lv === 'ledusskapis')
        .map((item) => ({ ...item, grams: [{ case: 'GEN', number: 'SG' }] }));
      await route.fulfill({ json: items });
    });
    await page.goto('/endings-builder.html');
    await page.locator('[data-eb-start]').click();
    await shot(page, `${label}-stem`);
    await page.locator('[data-eb-typing] summary').click();
    const word = await page.locator('.eb-stem').textContent();
    const kase = await page.locator('.eb-stem').getAttribute('data-case');
    const ending = 'a';
    console.log('EB', word, kase);
    await page
      .locator('input[type="text"]')
      .first()
      .fill(word.replace('-', '') + ending);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    await shot(page, `${label}-endings`);
    await page.goto('/week1.html');
    await page.waitForTimeout(800);
    await inPanel(page, () => page.locator('#topic-select').selectOption('society'));
    await page.waitForTimeout(500);
    await shot(page, `${label}-pairs`);
  });
