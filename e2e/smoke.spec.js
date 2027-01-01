import { test, expect } from '@playwright/test';
import { closePanel, inPanel, openPanel, pressStart } from './exercise-screen.js';
import { readFile } from 'node:fs/promises';
import { FAMILIES } from '../scripts/home-catalogue.js';
import { EXERCISES } from '../src/lib/exercise-registry.js';
import { darbibasVardsProgress } from '../src/lib/progress/darbibas-vards.js';

test('homepage lists every exercise and filters them by skill', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#hero-title')).toBeVisible();
  const links = page.locator('#gamesGrid a');
  await expect(links).toHaveCount(EXERCISES.length);
  for (const { title, href } of EXERCISES)
    await expect(links.and(page.locator(`[href="${href}"]`))).toContainText(title);

  // Lazy pictures load when reached; a wrong path would leave one without a size.
  for (const thumb of await page.locator('#gamesGrid img').all()) {
    await thumb.scrollIntoViewIfNeeded();
    await expect.poll(() => thumb.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  }

  await page.getByRole('button', { name: 'Ciešamā kārta' }).click();
  await expect(links.filter({ visible: true })).toHaveCount(2);
  await expect(page.locator('.dp-sr-live')).toHaveText('Ciešamā kārta, vingrinājumi: 2');
  await page.getByRole('button', { name: 'Visi', exact: true }).click();
  await expect(links.filter({ visible: true })).toHaveCount(EXERCISES.length);
});

test('versions of one exercise share a card on the homepage', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('#gamesGrid .dp-game-card');
  const grouped = FAMILIES.reduce((sum, { ids }) => sum + ids.length - 1, 0);
  await expect(cards).toHaveCount(EXERCISES.length - grouped);
  for (const { title, ids } of FAMILIES) {
    const card = cards.filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await expect(card.getByRole('link')).toHaveCount(ids.length);
  }
  await page.getByRole('link', { name: 'Form Factory v2' }).click();
  await expect(page).toHaveURL(/form-factory-v2\.html$/);
});

test('homepage suggests hard words from an earlier day and leaves today alone', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#gamesGrid a').first()).toBeVisible();
  await expect(page.locator('#review')).toBeHidden();
  const save = (days) => {
    const data = darbibasVardsProgress.createDefault();
    data.stats['būt|to be'] = {
      correct: 1,
      incorrect: 2,
      lastSeen: Date.now() - days * 86400000,
    };
    return page.evaluate(
      (record) => localStorage.setItem('llb1:progress:v1:darbibas-vards:guest', record),
      JSON.stringify({ data, revision: null, pending: false }),
    );
  };

  await save(2);
  await page.reload();
  // The ten questions of the day come first, and then one exercise worth repeating.
  await expect(page.locator('#reviewList a')).toHaveCount(2);
  await expect(page.locator('#reviewList a').first()).toHaveAttribute('href', 'daily-review.html');
  const review = page.locator('#reviewList a').last();
  await expect(review).toHaveAttribute('href', 'darbibas-vards.html');
  await expect(review).toContainText('Grūtie vārdi, ko trenēt vēlreiz: 1');
  // The same exercise is not offered twice.
  await expect(page.locator('#continue')).toBeHidden();

  await save(0);
  await page.reload();
  await expect(page.locator('#continueList a')).toHaveAttribute('href', 'darbibas-vards.html');
  await expect(page.locator('#reviewList a')).toHaveCount(1);
});

test('homepage offers a first exercise, then the ones played last', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#hero-start')).toBeVisible();
  await expect(page.locator('#continue')).toBeHidden();

  await page.goto('/conjugation-sprint.html');
  await page.locator('#choices button').first().click();
  await page.goto('/');
  const recent = page.locator('#continueList .dp-game-card');
  await expect(recent).toHaveCount(1);
  await expect(recent).toHaveAttribute('href', 'conjugation-sprint.html');
  await expect(recent).toContainText('Pēdējoreiz spēlēts: šodien');
  await expect(page.locator('#hero-start')).toBeHidden();
});

test('the phone header stays on one row and its menu opens and closes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/form-factory.html');
  const menu = page.locator('#menu-toggle');
  const exercises = page.locator('#nav-links a', { hasText: 'Vingrinājumi' });
  await expect(menu).toHaveAccessibleName('Izvēlne');
  expect((await page.locator('[data-site-nav]').boundingBox()).height).toBeLessThanOrEqual(64);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(exercises).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(exercises).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('Escape');
  await expect(exercises).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await exercises.click();
  await expect(page).toHaveURL(/index\.html#games$/);
  await expect(page.locator('#games-title')).toBeInViewport();
});

test('conjugation sprint supports timed and untimed play modes', async ({ page }) => {
  await page.goto('/conjugation-sprint.html');
  const question = page.locator('#qtext');
  await expect(question).not.toHaveText('Ielādē…');

  const choices = page.locator('#choices button');
  await expect(choices).toHaveCount(4);

  const texts = await choices.allInnerTexts();
  expect(texts.every((text) => text.trim().length > 0)).toBe(true);

  const timer = page.locator('#timer');
  const startTimed = page.locator('#startTimed');
  await expect(timer).toBeHidden();
  await expect(startTimed).toBeHidden();

  await inPanel(page, () => page.selectOption('#paceMode', 'timed'));
  await expect(timer).toContainText('Gatavs');
  await expect(startTimed).toBeVisible();
  await expect(startTimed).toBeEnabled();

  const timedQuestion = await question.innerText();
  expect(timedQuestion).toBeTruthy();
  await expect(timer).toContainText('Gatavs');

  await startTimed.click();
  const timerBefore = await timer.innerText();
  await page.waitForTimeout(1100);
  const timerAfter = await timer.innerText();
  expect(timerBefore).not.toEqual(timerAfter);

  await expect(page.locator('#feedback')).toContainText('Laiks beidzās', { timeout: 10000 });
  await expect(question).toHaveText(timedQuestion);
  await page.locator('#next').click();
  await expect(question).not.toHaveText(timedQuestion);

  await inPanel(page, () => page.selectOption('#paceMode', 'untimed'));
  await expect(timer).toBeHidden();
  await expect(startTimed).toBeHidden();
  await expect(choices).toHaveCount(4);

  const untimedQuestion = await question.innerText();
  await page.waitForTimeout(8200);
  await expect(question).toHaveText(untimedQuestion);

  const answer = await page.evaluate(() => JSON.parse(window.render_game_to_text()).prompt.answer);
  await choices.getByText(answer, { exact: true }).click();
  await expect(page.locator('#feedback')).toBeVisible();
  await expect
    .poll(async () => (await question.innerText()) !== untimedQuestion, { timeout: 3000 })
    .toBe(true);
});

test('endings builder opens its focused trainer and accepts an ending', async ({ page }) => {
  await page.goto('/endings-builder.html');
  await expect(page.locator('[data-eb-heading]')).toBeVisible();
  await expect(page.locator('[data-eb-screen="start"]')).toBeVisible();
  await expect(page.locator('[data-eb-total]')).not.toHaveText('0');
  await expect(page.locator('[data-eb-start]')).toBeEnabled();

  await openPanel(page);
  await expect(page.locator('#eb-panel')).toContainText('Kā spēlēt');
  await closePanel(page);

  await page.locator('[data-eb-start]').click();
  await expect(page.locator('[data-eb-screen="play"]')).toBeVisible();
  await expect(page.locator('[data-eb-round]')).toContainText('Raunds');
  await expect(page.locator('#ebBoard .eb-slot')).toBeVisible();
  await expect(page.locator('#ebOptions .eb-ending').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Izlaist' })).toBeVisible();

  const actionBarBox = await page.locator('.eb-actions').boundingBox();
  const viewport = page.viewportSize();
  expect(actionBarBox).not.toBeNull();
  expect(actionBarBox.y).toBeGreaterThanOrEqual(0);
  expect(actionBarBox.y + actionBarBox.height).toBeLessThanOrEqual(viewport.height + 1);

  const hits = page.locator('[data-eb-hits]');
  const slot = page.locator('#ebBoard .eb-slot');
  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const wrongEnding = gameState.endings.find((ending) => ending !== gameState.answer);
  await expect(hits).toHaveText('0/0');
  await page.locator('#ebOptions .eb-ending').getByText(wrongEnding, { exact: true }).click();
  await expect(hits).toHaveText('0/1');
  await expect(page.locator('.eb-feedback')).toContainText(/Nepareizi|Wrong/);

  await page.locator('#ebOptions .eb-ending').getByText(gameState.answer, { exact: true }).click();
  await expect(slot).toHaveClass(/has-ending/);
  await expect(slot).toHaveClass(/is-correct/);
  await expect(slot).not.toHaveClass(/is-wrong/);
  await expect(hits).toHaveText('1/2');
  await expect(page.locator('[data-eb-explain]')).toBeVisible();
});

test('form factory loads data and checks choice and build modes', async ({ page }) => {
  await page.goto('/form-factory.html');

  await expect(page.getByRole('heading', { name: 'Form Factory' })).toBeVisible();
  await expect(page.locator('#ff-lemma')).not.toHaveText('—');
  await expect(page.locator('#ff-choices button')).toHaveCount(4);
  await page.waitForFunction(() => {
    const state = JSON.parse(window.render_game_to_text?.() || '{}');
    return Boolean(state.prompt?.answer);
  });

  const initialState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page
    .locator('#ff-choices')
    .getByRole('button', { name: initialState.prompt.answer, exact: true })
    .evaluate((button) => button.click());
  await expect(page.locator('#ff-feedback')).toContainText('Pareizi!');
  await expect(page.locator('#ff-score')).toHaveText('1');

  await page.locator('#ff-next').evaluate((button) => button.click());
  await inPanel(page, () => page.locator('label[for="ff-mode-build"]').click());
  const buildState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const ending = buildState.prompt.answer.match(/dam(?:ies|ās|as|a|i|s)$/)?.[0] || '';
  await page
    .locator('#ff-endings')
    .getByRole('button', { name: `-${ending}`, exact: true })
    .click();
  await page.locator('#ff-check-build').click();
  await expect(page.locator('#ff-feedback')).toContainText('Pareizi!');
});

test('form factory v2 starts a cloze round and checks an answer', async ({ page }) => {
  await page.goto('/form-factory-v2.html');

  await expect(page.getByRole('heading', { name: 'Form Factory v2' })).toBeVisible();
  await page.getByRole('button', { name: /Pamata raunds/ }).click();

  await expect(page.locator('#ffv2-progress-text')).toHaveText(/1\/\d+/);
  await expect(page.locator('#ffv2-options button')).toHaveCount(4);

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page
    .locator('#ffv2-options')
    .getByRole('button', { name: gameState.prompt.answer, exact: true })
    .click();

  await expect(page.locator('#ffv2-feedback')).toContainText('Pareizi!');
  await expect(page.locator('#ffv2-score')).toHaveText('1');
  await expect(page.locator('#ffv2-cloze-gap')).toHaveText(gameState.prompt.answer);
});

test('form factory v3 starts a tap-first round and checks an answer', async ({ page }) => {
  await page.goto('/form-factory-v3.html');

  await expect(page.getByRole('heading', { name: 'Form Factory v3' })).toBeVisible();
  await page.getByRole('button', { name: /Pamata/ }).click();

  await expect(page.locator('#ffv3-stage-label')).toHaveText('Likums');
  await expect(page.locator('#ffv3-progress-text')).toHaveText(/0\/\d+/);
  await expect(page.locator('#ffv3-options button')).toHaveCount(4);

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page
    .locator('#ffv3-options')
    .getByRole('button', { name: gameState.prompt.answer, exact: true })
    .click();

  await expect(page.locator('#ffv3-feedback')).toContainText('Pareizi!');
  await expect(page.locator('#ffv3-score')).toHaveText('10');
  await expect(page.locator('#ffv3-progress-text')).toHaveText(/1\/\d+/);

  await page.keyboard.press('Enter');
  await expect(page.locator('#ffv3-progress-text')).toHaveText(/1\/\d+/);
  await expect(page.locator('#ffv3-feedback')).toBeHidden();
});

test('form factory v3 keeps the adaptive dark desktop card readable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/form-factory-v3.html');

  await expect(page.getByRole('heading', { name: 'Form Factory v3' })).toBeVisible();
  if ((await page.locator('html').getAttribute('data-bs-theme')) !== 'dark') {
    await page.locator('#theme-toggle').click();
  }
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
  await page.getByRole('button', { name: /Pamata/ }).click();

  const layout = await page.evaluate(() => {
    // Drawing a colour turns every CSS notation, color-mix() included, into RGB numbers.
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (value) => {
      canvas.fillStyle = value;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (value) => {
      const channels = rgb(value).map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const contrast = (foreground, background) => {
      const lighter = Math.max(luminance(foreground), luminance(background));
      const darker = Math.min(luminance(foreground), luminance(background));
      return (lighter + 0.05) / (darker + 0.05);
    };
    const pairContrast = (foregroundSelector, backgroundSelector) => {
      const foreground = getComputedStyle(document.querySelector(foregroundSelector)).color;
      const background = getComputedStyle(
        document.querySelector(backgroundSelector),
      ).backgroundColor;
      return contrast(foreground, background);
    };
    return {
      promptContrast: pairContrast('.ffv3-prompt', '.ffv3-card'),
      mutedContrast: pairContrast('.ffv3-prompt-label', '.ffv3-card'),
      optionContrast: pairContrast('#ffv3-options .ex-choice', '#ffv3-options .ex-choice'),
      hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  expect(layout.promptContrast).toBeGreaterThanOrEqual(4.5);
  expect(layout.mutedContrast).toBeGreaterThanOrEqual(4.5);
  expect(layout.optionContrast).toBeGreaterThanOrEqual(4.5);
  expect(layout.hasHorizontalOverflow).toBe(false);

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page
    .locator('#ffv3-options')
    .getByRole('button', { name: gameState.prompt.answer, exact: true })
    .click();
  await expect(page.locator('#ffv3-feedback')).toBeVisible();
  const feedbackIsInViewport = await page.locator('#ffv3-feedback').evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight + 1;
  });
  expect(feedbackIsInViewport).toBe(true);
});

test('form factory v3 build stage requires a typed full form', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        schemaVersion: 1,
        legacyMigrated: true,
        games: {
          'form-factory-v3': {
            updatedAt: null,
            data: {
              deckId: 'core',
              records: {
                'ff-001': { box: 3, dueAt: 0, seen: 3, correct: 3, wrong: 0 },
              },
            },
          },
        },
      }),
    );
  });
  await page.goto('/form-factory-v3.html');
  await page.getByRole('button', { name: /Pamata/ }).click();

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(gameState.prompt.stage).toBe('build');
  await expect(page.locator('#ffv3-builder')).toBeVisible();
  await expect(page.locator('#ffv3-options')).toBeHidden();
  await page.locator('#ffv3-build-input').fill(gameState.prompt.answer);
  await page.locator('#ffv3-check').click();
  await expect(page.locator('#ffv3-feedback')).toContainText('Pareizi!');
  await expect(page.locator('#ffv3-score')).toHaveText('20');
});

test('form factory v3 cloze stage uses the full form in sentence context', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        schemaVersion: 1,
        legacyMigrated: true,
        games: {
          'form-factory-v3': {
            updatedAt: null,
            data: {
              deckId: 'core',
              records: {
                'ff-001': { box: 2, dueAt: 0, seen: 2, correct: 2, wrong: 0 },
              },
            },
          },
        },
      }),
    );
  });
  await page.goto('/form-factory-v3.html');
  await page.getByRole('button', { name: /Pamata/ }).click();

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(gameState.prompt.stage).toBe('cloze');
  await expect(page.locator('#ffv3-cloze')).toBeVisible();
  await expect(page.locator('#ffv3-options button')).toHaveCount(4);
  await page
    .locator('#ffv3-options')
    .getByRole('button', { name: gameState.prompt.answer, exact: true })
    .click();
  await expect(page.locator('#ffv3-cloze-gap')).toHaveText(gameState.prompt.answer);
  await expect(page.locator('#ffv3-score')).toHaveText('15');
});

test('form factory v3 adaptive flow fits a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/form-factory-v3.html');

  const startOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(startOverflow).toBe(false);
  await expect(page.locator('#ffv3-due-count')).toBeVisible();
  await page.getByRole('button', { name: /Pamata/ }).click();
  await expect(page.locator('.ffv3-card')).toBeVisible();
  await expect(page.locator('#ffv3-options button')).toHaveCount(4);

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page
    .locator('#ffv3-options')
    .getByRole('button', { name: gameState.prompt.answer, exact: true })
    .click();
  await expect(page.locator('#ffv3-feedback')).toBeVisible();
  await expect(page.locator('#ffv3-next')).toBeInViewport();
  const playOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(playOverflow).toBe(false);
});

test('decl6 detective starts and solves a clue', async ({ page }) => {
  await page.goto('/decl6-detective.html');
  await expect(page.locator('#decl6-case-card')).toBeHidden();
  await expect(page.locator('#decl6-start')).toHaveAttribute('data-ready', 'true');

  await page.locator('#decl6-start').click();
  await expect(page.locator('#decl6-round')).toContainText(/1\s*\/\s*8/);
  await expect(page.locator('#decl6-overlay')).toBeHidden();
  await expect(page.locator('#decl6-options')).toBeHidden();

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(gameState.mode).toBe('playing');
  expect(gameState.clue).toBeTruthy();

  await page.locator(`.decl6-room[data-scene="${gameState.clue.scene}"]`).click();

  await expect(page.locator('#decl6-feedback')).toContainText(/Pavediens atrasts/);

  // The exact name distinguishes valid forms from distractors such as “brokastis (sg)”.
  await page
    .locator('#decl6-options')
    .getByRole('button', { name: gameState.clue.expectedAnswer, exact: true })
    .click();

  await expect(page.locator('#decl6-next')).toBeEnabled();
  await expect(page.locator('#decl6-solved')).toHaveText('1/8');

  await page.locator('#decl6-next').click();
  await expect(page.locator('#decl6-round')).toContainText(/2\s*\/\s*8/);
});

test('sentence surgery supports an exact-target keyboard repair flow', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:app-state',
      JSON.stringify({ schemaVersion: 1, theme: 'light', language: 'en' }),
    );
  });
  await page.goto('/sentence-surgery-passive.html');

  await page.waitForFunction(() => {
    const state = JSON.parse(window.render_game_to_text?.() || '{}');
    return Boolean(state.round?.id && state.round.choices?.length);
  });
  await expect(page.locator('#sspv-sentence')).toBeVisible();
  await expect(page.locator('#sspv-sentence [data-repair-slot]')).toHaveCount(1);
  await expect(page.locator('#sspv-sentence button')).toHaveCount(0);
  await expect(page.locator('#sspv-choices button').first()).toBeVisible();
  await expect(page.locator('#sspv-translation')).toBeHidden();
  await expect(page.locator('#sspv-next')).toBeHidden();
  await expect(page.locator('#sspv-live[aria-live]')).toHaveCount(1);

  const initial = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const wrongIndex = initial.round.choices.findIndex(
    (choice) => choice.token !== initial.round.targetToken,
  );
  const correctIndex = initial.round.choices.findIndex(
    (choice) => choice.token === initial.round.targetToken,
  );
  expect(wrongIndex).toBeGreaterThanOrEqual(0);
  expect(correctIndex).toBeGreaterThanOrEqual(0);

  const choices = page.locator('#sspv-choices button');
  const wrongToken = initial.round.choices[wrongIndex].token;
  const correctToken = initial.round.choices[correctIndex].token;
  await choices.evaluateAll((buttons, token) => {
    // Match exactly: some choices contain another, such as mācīta in mācītas.
    const button = buttons.find((candidate) => candidate.dataset.choice === token);
    if (!button) throw new Error(`Missing wrong choice: ${token}`);
    button.click();
  }, wrongToken);
  await expect
    .poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())))
    .toMatchObject({
      mode: 'playing',
      progress: { attempts: initial.progress.attempts + 1 },
      round: { translationVisible: true, solved: false },
    });
  await expect
    .poll(async () => {
      const state = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      return state.round.choices.find((choice) => choice.token === wrongToken)?.state;
    })
    .toBe('wrong');
  await expect(page.locator('#sspv-feedback')).toHaveAttribute('data-tone', 'error');
  await expect(page.locator('#sspv-translation')).toBeVisible();
  await expect(page.locator('#sspv-translation')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#sspv-next')).toBeHidden();

  await choices.evaluateAll((buttons, token) => {
    // Match exactly: some choices contain another, such as mācīta in mācītas.
    const button = buttons.find((candidate) => candidate.dataset.choice === token);
    if (!button) throw new Error(`Missing correct choice: ${token}`);
    button.click();
  }, correctToken);
  await expect
    .poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())))
    .toMatchObject({
      mode: 'solved',
      progress: { attempts: initial.progress.attempts + 2, correct: initial.progress.correct + 1 },
      round: { solved: true },
    });
  await expect
    .poll(async () => {
      const state = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      return state.round.choices.find((choice) => choice.token === correctToken)?.state;
    })
    .toBe('correct');
  await expect(page.locator('#sspv-sentence [data-repair-slot]')).toHaveText(
    initial.round.targetToken,
  );
  await expect(page.locator('#sspv-next')).toBeVisible();
  await page.locator('#sspv-next').evaluate((button) => button.click());
  await expect
    .poll(
      async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())).round.number,
    )
    .toBe(2);
  await expect(page.locator('#sspv-promptTitle')).toBeFocused();
});

test('sentence surgery settings keep the site language and support review and reset', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:app-state',
      JSON.stringify({ schemaVersion: 1, theme: 'light', language: 'en' }),
    );
  });
  await page.goto('/sentence-surgery-passive.html');

  await page.waitForFunction(() => {
    const state = JSON.parse(window.render_game_to_text?.() || '{}');
    return Boolean(state.round?.id && state.round.choices?.length);
  });
  const firstRound = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const firstCorrectIndex = firstRound.round.choices.findIndex(
    (choice) => choice.token === firstRound.round.targetToken,
  );
  await page
    .locator('#sspv-choices button')
    .nth(firstCorrectIndex)
    .evaluate((button) => button.click());
  await expect(page.locator('#sspv-next')).toBeVisible();

  await page.locator('#sspv-settingsOpen').click();
  await expect(page.locator('#sspv-settingsDialog')).toBeVisible();
  await page.locator('#sspv-mode').selectOption('sequential');
  await page.locator('#sspv-applySettings').click();
  await expect
    .poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())))
    .toMatchObject({ language: 'en', order: 'sequential', reviewMode: false });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.locator('#sspv-settingsOpen').click();
  await expect(page.locator('#sspv-reviewCompleted')).toBeEnabled();
  await page.locator('#sspv-reviewCompleted').click();
  await expect
    .poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())))
    .toMatchObject({
      reviewMode: true,
      round: { id: firstRound.round.id },
      progress: { completed: 1 },
    });

  const reviewRound = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const reviewCorrectIndex = reviewRound.round.choices.findIndex(
    (choice) => choice.token === reviewRound.round.targetToken,
  );
  await page.locator('#sspv-choices button').nth(reviewCorrectIndex).click();
  await page.locator('#sspv-next').click();
  await expect(page.locator('#sspv-complete')).toBeVisible();
  await page.locator('#sspv-practiceAgain').click();
  await expect
    .poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())))
    .toMatchObject({ reviewMode: true, round: { id: firstRound.round.id } });

  await page.locator('#sspv-settingsOpen').click();
  let resetPrompt = '';
  page.once('dialog', async (dialog) => {
    resetPrompt = dialog.message();
    await dialog.accept();
  });
  await page.locator('#sspv-resetProgress').click();
  await expect
    .poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text())).progress)
    .toMatchObject({ completed: 0, attempts: 0, correct: 0, streak: 0 });
  expect(resetPrompt.length).toBeGreaterThan(0);
});

test('sentence surgery fits mobile and desktop themes with reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:app-state',
      JSON.stringify({ schemaVersion: 1, theme: 'light', language: 'en' }),
    );
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 667 });
    await page.goto('/sentence-surgery-passive.html');
    await expect(page.locator('#sspv-choices button').first()).toBeVisible();
    await page.waitForFunction(() => {
      const state = JSON.parse(window.render_game_to_text?.() || '{}');
      return Boolean(state.round?.id && state.round.choices?.length);
    });
    const mobileLayout = await page.evaluate(() => {
      const sentence = document.querySelector('#sspv-sentence').getBoundingClientRect();
      const firstChoice = document.querySelector('#sspv-choices button').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        sentenceTop: sentence.top,
        firstChoiceBottom: firstChoice.bottom,
        firstChoiceHeight: firstChoice.height,
      };
    });
    expect(mobileLayout.overflow).toBe(false);
    expect(mobileLayout.sentenceTop).toBeGreaterThanOrEqual(0);
    expect(mobileLayout.firstChoiceBottom).toBeLessThanOrEqual(667);
    expect(mobileLayout.firstChoiceHeight).toBeGreaterThanOrEqual(44);

    if (width === 375) {
      const mobileRound = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
      const correctIndex = mobileRound.round.choices.findIndex(
        (choice) => choice.token === mobileRound.round.targetToken,
      );
      await page
        .locator('#sspv-choices button')
        .nth(correctIndex)
        .evaluate((button) => button.click());
      await expect(page.locator('#sspv-next')).toBeVisible();
      await page
        .locator('#sspv-next')
        .evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(page.locator('#sspv-next')).toBeInViewport();
      const solvedLayout = await page.evaluate(() => {
        const feedback = document.querySelector('#sspv-feedback').getBoundingClientRect();
        const next = document.querySelector('#sspv-next').getBoundingClientRect();
        return {
          documentCanScroll: document.documentElement.scrollHeight > window.innerHeight,
          feedbackGap: next.top - feedback.bottom,
        };
      });
      expect(solvedLayout.documentCanScroll).toBe(true);
      expect(solvedLayout.feedbackGap).toBeLessThanOrEqual(20);
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/sentence-surgery-passive.html');
  await expect(page.locator('#sspv-choices button').first()).toBeVisible();
  const desktopLayout = await page.evaluate(() => {
    const round = document.querySelector('#sspv-round').getBoundingClientRect();
    return {
      width: round.width,
      centered: Math.abs(round.left + round.width / 2 - window.innerWidth / 2),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  expect(desktopLayout.width).toBeLessThanOrEqual(820);
  expect(desktopLayout.centered).toBeLessThanOrEqual(2);
  expect(desktopLayout.overflow).toBe(false);

  for (const theme of ['light', 'dark']) {
    if ((await page.locator('html').getAttribute('data-bs-theme')) !== theme) {
      await page.locator('#theme-toggle').click();
    }
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme', theme);
    await expect(page.locator('body')).toHaveAttribute('data-bs-theme', theme);
    const expectedSentenceColor = theme === 'dark' ? 'rgb(241, 245, 249)' : 'rgb(15, 23, 42)';
    await expect
      .poll(() =>
        page.locator('#sspv-sentence').evaluate((element) => getComputedStyle(element).color),
      )
      .toBe(expectedSentenceColor);
    const contrast = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      const toRgb = (value) => {
        const channels = (value.match(/-?[\d.]+/gu) || []).map(Number);
        if (value.startsWith('color(srgb')) {
          return channels.slice(0, 3).map((channel) => channel * 255);
        }
        if (value.startsWith('rgb')) {
          return channels.slice(0, 3);
        }
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
      };
      const luminance = (value) => {
        const channels = toRgb(value).map((channel) => {
          const normalized = channel / 255;
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
      };
      const ratio = (foreground, background) => {
        const lighter = Math.max(luminance(foreground), luminance(background));
        const darker = Math.min(luminance(foreground), luminance(background));
        return (lighter + 0.05) / (darker + 0.05);
      };
      const pair = (foregroundSelector, backgroundSelector) =>
        ratio(
          getComputedStyle(document.querySelector(foregroundSelector)).color,
          getComputedStyle(document.querySelector(backgroundSelector)).backgroundColor,
        );
      return {
        sentence: pair('#sspv-sentence', '#sspv-round'),
        repairSlot: pair('[data-repair-slot]', '[data-repair-slot]'),
        choice: pair('.sspv-choice__label', '.sspv-choice'),
        colors: {
          sentence: getComputedStyle(document.querySelector('#sspv-sentence')).color,
          round: getComputedStyle(document.querySelector('#sspv-round')).backgroundColor,
          repairSlot: getComputedStyle(document.querySelector('[data-repair-slot]')).color,
          repairSlotBackground: getComputedStyle(document.querySelector('[data-repair-slot]'))
            .backgroundColor,
          choice: getComputedStyle(document.querySelector('.sspv-choice__label')).color,
          choiceBackground: getComputedStyle(document.querySelector('.sspv-choice'))
            .backgroundColor,
        },
      };
    });
    const contrastDetails = JSON.stringify({ theme, colors: contrast.colors });
    expect(contrast.sentence, contrastDetails).toBeGreaterThanOrEqual(4.5);
    expect(contrast.repairSlot, contrastDetails).toBeGreaterThanOrEqual(4.5);
    expect(contrast.choice, contrastDetails).toBeGreaterThanOrEqual(4.5);
  }

  const current = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const correctIndex = current.round.choices.findIndex(
    (choice) => choice.token === current.round.targetToken,
  );
  await page.locator('#sspv-choices button').nth(correctIndex).click();
  await expect(page.locator('#sspv-feedback')).toBeVisible();
  await expect(page.locator('#sspv-next')).toBeVisible();
  const reducedMotion = await page.locator('#sspv-round').evaluate((element) => {
    const duration = getComputedStyle(element).animationDuration.trim();
    return duration.endsWith('ms')
      ? Number.parseFloat(duration)
      : Number.parseFloat(duration) * 1000;
  });
  expect(reducedMotion).toBeLessThanOrEqual(0.1);
  const feedbackGap = await page.evaluate(() => {
    const feedback = document.querySelector('#sspv-feedback').getBoundingClientRect();
    const next = document.querySelector('#sspv-next').getBoundingClientRect();
    return next.top - feedback.bottom;
  });
  expect(feedbackGap).toBeLessThanOrEqual(20);
});

test('passive voice builder waits for every choice before scoring', async ({ page }) => {
  const items = JSON.parse(
    await readFile(new URL('../data/passive-lab/items.json', import.meta.url), 'utf8'),
  );
  await page.goto('/passive-lab.html');
  const patients = page.locator('.passive-lab-patient-option');
  await expect(patients.first()).toBeVisible();
  await expect(page.locator('.passive-lab-patient-option[aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator('#pl-tense-select')).toHaveValue('');
  await expect(page.locator('#pl-ending-select')).toHaveValue('');
  await expect(page.locator('#pl-item-hint-row')).toBeHidden();

  await page.locator('#pl-builder-check').click();
  await expect(page.locator('#pl-score-value')).toHaveText('0');
  await expect(page.locator('#pl-result-sentence')).toBeEmpty();
  await expect(page.locator('#pl-item-hint-row')).toBeHidden();

  const active = await page.locator('#pl-active-sentence').textContent();
  const item = items.find((entry) => entry.active === active);
  const tense = { tiek: 'present', tika: 'past', tiks: 'future' }[
    (await page.locator('#pl-tense-target-label').textContent()).split('· ')[1]
  ];
  const ending = { 'm.sg': '-ts', 'f.sg': '-ta', 'm.pl': '-ti', 'f.pl': '-tas' }[
    `${item.patient.gender}.${item.patient.number}`
  ];
  const choosePatient = () =>
    patients.filter({ hasText: new RegExp(`^${item.patient.form} \\(`) }).click();
  await choosePatient();
  await page.locator('#pl-tense-select').selectOption(tense);
  await page.locator('#pl-ending-select').selectOption(ending === '-ts' ? '-ta' : '-ts');
  await page.locator('#pl-builder-check').click();
  await expect(page.locator('#pl-item-hint-row')).toBeVisible();

  await page.locator('#pl-ending-select').selectOption(ending);
  await page.locator('#pl-builder-check').click();
  // Three points: four for this mode, less one for the earlier miss.
  await expect(page.locator('#pl-score-value')).toHaveText('3');
  await page.locator('#pl-next').click();
  await expect(page.locator('#pl-tense-select')).toHaveValue('');
  await expect(page.locator('#pl-item-hint-row')).toBeHidden();
});

test('travel tracker keeps the bus and route on their cities', async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/travel-tracker.html');
    await page.locator('#tt-start').click();
    const gap = () =>
      page.evaluate(() => {
        const meta = document.querySelector('#tt-route-meta').textContent;
        const from = meta.split('• ')[1].split(' →')[0].trim();
        const city = document.querySelector(`[data-city="${from}"]`).getBoundingClientRect();
        const bus = document.querySelector('#tt-bus').getBoundingClientRect();
        const line = document.querySelector('.travel-map__route line');
        const start = new DOMPoint(line.x1.baseVal.value, line.y1.baseVal.value).matrixTransform(
          line.getScreenCTM(),
        );
        const x = city.x + city.width / 2;
        const y = city.y + city.height / 2;
        return Math.max(
          Math.hypot(bus.x + bus.width / 2 - x, bus.bottom - y),
          Math.hypot(start.x - x, start.y - y),
        );
      });
    await expect.poll(gap).toBeLessThan(2);
  }
});

test('the page itself scrolls, so mobile browser bars and sticky parts work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/index.html', '/similar-word-groups.html', '/conjugation-sprint.html']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo({ top: 200, behavior: 'instant' });
          return [window.scrollY, document.body.scrollTop];
        }),
      )
      .toEqual([200, 0]);
  }
});

test('form factory opens at its title on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/form-factory.html');
  await expect(page.locator('.ff-choice').first()).toBeVisible();
  // Two frames cover the focus that new answers used to take on load.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
});

test('duty dispatcher keeps Start and Next in view on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/duty-dispatcher.html');
  await expect(page.locator('#ddStart')).toBeEnabled();
  await expect(page.locator('#ddStart')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#ddDutyCard')).toBeHidden();
  await pressStart(page, '#ddStart');
  await expect(page.locator('#ddDutyCard')).toBeVisible();
  await expect(page.locator('#ddDutyCard')).not.toHaveText('—');
  await expect(page.locator('#ddNext')).toBeInViewport({ ratio: 1 });
});

test('home page loads without script errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/index.html');
  await expect(page.locator('.dp-game-card').first()).toBeVisible();
  expect(errors).toEqual([]);
});
