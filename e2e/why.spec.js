import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inPanel, pressStart } from './exercise-screen.js';
import { buildPromptPool, explainMistake } from '../src/games/conjugation-sprint/logic.js';
import { setStrings } from '../src/lib/i18n.js';

const readJson = async (path) =>
  JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'));
const readRound = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

// The endings of Galotņu veidotājs are not form controls, so `:enabled` would miss them.
const answers = (page) => page.locator('.ex-card .ex-choice:visible:not(:disabled)');
const wrongBox = (page) => page.locator('.ex-feedback[data-tone="wrong"]');

/** Answer until one is wrong; a lucky right answer moves on to the next question. */
async function answerWrongly(page) {
  await expect(answers(page).first()).toBeVisible();
  for (let tries = 0; tries < 12; tries += 1) {
    await answers(page).last().click();
    const tone = page.locator('.ex-feedback:is([data-tone="right"], [data-tone="wrong"])');
    await expect(tone).toBeVisible();
    if (await wrongBox(page).isVisible()) return;
    await page.locator('.ex-next:visible:enabled').click();
  }
}

/** Conjugation Sprint moves on by itself after a right answer, so the first try has to be wrong. */
async function chooseWrongForm(page) {
  await expect(answers(page)).toHaveCount(4);
  const { prompt } = await readRound(page);
  const chosen = (await answers(page).allTextContents()).find((text) => text !== prompt.answer);
  await page.locator('#choices').getByText(chosen, { exact: true }).click();
  return { prompt, chosen };
}

async function openRoom(page) {
  const { clue } = await readRound(page);
  await page.locator(`.decl6-room[data-scene="${clue.scene}"]`).click();
  const option = clue.options.find((form) => form !== clue.expectedAnswer);
  await page.locator(`#decl6-options [data-option="${option}"]`).click();
}

/** The label above the sentence already names the tense, so any other one is a mistake. */
async function buildWrongPassive(page) {
  await page.locator('.passive-lab-patient-option').first().click();
  const wanted = await page.locator('#pl-tense-target-label').textContent();
  await page.selectOption('#pl-tense-select', wanted.includes('tiek') ? 'past' : 'present');
  await page.selectOption('#pl-ending-select', '-ts');
  await page.locator('#pl-builder-check').click();
}

const EXERCISES = {
  'conjugation-sprint': { reason: '#why', mistake: chooseWrongForm },
  'decl6-detective': { start: '#decl6-start', reason: '#decl6-explain', mistake: openRoom },
  'duty-dispatcher': { start: '#ddStart', reason: '#ddHint' },
  'endings-builder': { start: '[data-eb-start]', reason: '[data-eb-why]' },
  'form-factory': { reason: '#ff-why' },
  'form-factory-v2': { start: '[data-deck="core"]', reason: '#ffv2-feedback-text' },
  'form-factory-v3': { start: '[data-deck="core"]', reason: '#ffv3-feedback-text' },
  'maini-vai-mainies': { reason: '#mvmHint' },
  'passive-lab': { reason: '#pl-item-hint', mistake: buildWrongPassive },
  'prefixed-coming-verbs': { reason: '#pcvExplanation' },
  'similar-word-groups': { reason: '#swgExplanation' },
  'travel-tracker': { start: '#tt-start', reason: '#tt-hint' },
};

test.describe('in Russian on a small phone', () => {
  test.use({ locale: 'ru-RU', viewport: { width: 360, height: 640 } });

  for (const [name, { start, reason, mistake = answerWrongly }] of Object.entries(EXERCISES)) {
    test(`${name} says why an answer is wrong, and the reason fits`, async ({ page }) => {
      await page.goto(`/${name}.html`);
      if (start) await pressStart(page, start);
      await mistake(page);

      const text = page.locator(reason);
      await expect(wrongBox(page)).toBeVisible();
      await expect(text).toHaveText(/[а-я]{3}/);
      await expect(text).not.toHaveText(/\{\w+\}|undefined|why\./);
      await expect(wrongBox(page)).toBeInViewport({ ratio: 0.99 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    });
  }

  test('a mistake in the conditional names the real form, and every person', async ({ page }) => {
    const pool = buildPromptPool(await readJson('data/words.json'));
    setStrings(await readJson('i18n/ru.json'));
    await page.goto('/conjugation-sprint.html');
    await expect(answers(page)).toHaveCount(4);
    await inPanel(page, () => page.selectOption('#tenseFilter', 'conditional'));
    await expect(page.locator('#qtext')).toContainText('(сослагательное наклонение)');
    const { prompt, chosen } = await chooseWrongForm(page);
    const target = pool.find(({ lv, tense }) => lv === prompt.verb && tense === 'conditional');
    const reason = page.locator('#why');
    await expect(reason).toHaveText(explainMistake(target, chosen, pool));
    await expect(reason).toContainText('здесь нужно сослагательное наклонение');
    await expect(reason).toContainText('Во всех лицах');
    await expect(wrongBox(page)).toBeInViewport({ ratio: 0.99 });
  });
});

for (const language of ['lv', 'en', 'ru']) {
  test.describe(`Conjugation Sprint in ${language}`, () => {
    test.use({ locale: language, viewport: { width: 390, height: 844 } });

    test('names the person of the wrong form and the ending that was needed', async ({ page }) => {
      const pool = buildPromptPool(await readJson('data/words.json'));
      await page.goto('/conjugation-sprint.html');
      const { prompt, chosen } = await chooseWrongForm(page);
      const question = await page.locator('#qtext').textContent();

      setStrings(await readJson(`i18n/${language}.json`));
      const target = pool.find(
        ({ lv, tense, pronoun, correct }) =>
          lv === prompt.verb &&
          tense === prompt.tense &&
          correct === prompt.answer &&
          question.includes(`— ${pronoun} (`),
      );
      await expect(page.locator('#why')).toHaveText(explainMistake(target, chosen, pool));
      await expect(page.locator('#next')).toBeInViewport({ ratio: 1 });
      await page.locator('#next').click();
      await expect(page.locator('#why')).toBeEmpty();
    });
  });
}
