import { test, expect } from '@playwright/test';
import { EXERCISES } from '../src/lib/exercise-registry.js';
import fs from 'node:fs/promises';
import { closePanel, openPanel } from './exercise-screen.js';

const prefixedVerbItems = JSON.parse(
  await fs.readFile('data/latvian_prefixed_verb_exercise.items.json', 'utf8'),
).items;
const similarWordGroups = JSON.parse(await fs.readFile('data/similar-word-groups.json', 'utf8'));
const similarWordTasks = similarWordGroups.groups.flatMap((group) =>
  group.entries.map((entry) => ({
    ...entry,
    groupTitle: group.title,
    choices: group.entries.map((choice) => choice.word),
  })),
);

test('darbibas vardi page keeps its settings in the panel', async ({ page }) => {
  await page.goto('/darbibas-vards.html');

  await expect(page.getByRole('heading', { name: 'Darbības Vārdi', exact: true })).toBeVisible();
  await expect(page.locator('#list-lv .word-card').first()).toBeVisible();
  await expect(page.locator('#list-tr .word-card').first()).toBeVisible();
  await openPanel(page);
  await expect(page.locator('#btn-new')).toBeEnabled();
  const speakButton = page.locator('#btn-speak');
  await expect(speakButton).toBeVisible();
  await expect(speakButton).toHaveAttribute('aria-pressed', 'false');
  await expect(speakButton).toContainText('Izslēgta');
  await expect(page.locator('#mode-use-all')).toBeChecked();

  await speakButton.click();
  await expect(speakButton).toHaveAttribute('aria-pressed', 'true');
  await expect(speakButton).toContainText('Ieslēgta');

  await page.locator('label[for="mode-locked-set"]').click();
  await expect(page.locator('#mode-locked-set')).toBeChecked();
  await expect(page.locator('#locked-controls')).toHaveCount(0);
});

test('darbibas vardi keeps columns parallel on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/darbibas-vards.html');

  const lvColumn = page.locator('#list-lv');
  const trColumn = page.locator('#list-tr');
  await expect(lvColumn).toBeVisible();
  await expect(trColumn).toBeVisible();

  const lvBox = await lvColumn.boundingBox();
  const trBox = await trColumn.boundingBox();
  expect(lvBox).not.toBeNull();
  expect(trBox).not.toBeNull();
  expect(Math.abs((trBox?.x || 0) - (lvBox?.x || 0))).toBeGreaterThan(20);
});

test('darbibas vardi changes the fixed words with New set and keeps the results', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/darbibas-vards.html');
  await expect(page.locator('#list-lv .word-card').first()).toBeVisible();
  const words = async () => (await page.locator('#list-lv .word-card').allTextContents()).sort();
  const progress = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));

  await openPanel(page);
  await page.locator('label[for="mode-locked-set"]').click();
  await closePanel(page);
  const fixed = await words();
  expect(fixed).toHaveLength(10);

  // Finishing the board repeats the fixed words.
  for (let key = 0; key < fixed.length; key++) {
    await page.locator(`#list-lv [data-key="${key}"]`).click();
    await page.locator(`#list-tr [data-key="${key}"]`).click();
  }
  await page.locator('#btn-next').click();
  await expect(page.locator('#score')).toHaveText('0/10');
  expect(await words()).toEqual(fixed);

  const before = await progress();
  await openPanel(page);
  await expect(page.locator('#dv-panel')).toContainText('Ar pogu “Jauns komplekts”');
  await page.locator('#btn-new').click();
  await expect(page.locator('#dv-panel')).toBeHidden();
  const replaced = await words();
  expect(replaced).toHaveLength(10);
  // Compared by ID, because a few verbs are listed twice with different translations.
  const { order } = (await progress()).lockedSet;
  expect(order.filter((id) => before.lockedSet.order.includes(id))).toEqual([]);

  await page.reload();
  await expect(page.locator('#list-lv .word-card').first()).toBeVisible();
  expect(await words()).toEqual(replaced);
  await expect(page.locator('#mode-locked-set')).toBeChecked();
  const after = await progress();
  expect(before.metrics.attempts).toBe(10);
  expect(after.metrics).toEqual(before.metrics);
});

test('darbibas vardi v2 plays an adaptive round', async ({ page }) => {
  await page.goto('/darbibas-vardi-v2.html');

  await expect(page.getByRole('heading', { name: 'Darbības Vārdi V2' })).toBeVisible();
  const start = page.locator('#dv2-start');
  await expect(start).toBeEnabled();
  await start.click();

  await expect(page.locator('[data-screen="play"]')).toBeVisible();
  // A fresh deck has no mastery records, so every verb starts on the meaning stage.
  await expect(page.locator('#dv2-stage-label')).toHaveText('Nozīme');
  await expect(page.locator('#dv2-progress-text')).toHaveText(/^0\/\d+$/);

  const options = page.locator('#dv2-options .dv2-option');
  await expect(options).toHaveCount(4);
  await options.first().click();

  const feedback = page.locator('#dv2-feedback');
  await expect(feedback).toBeVisible();
  await expect(page.locator('#dv2-progress-text')).toHaveText(/^1\/\d+$/);

  await page.locator('#dv2-next').click();
  await expect(feedback).toBeHidden();
  await expect(options.first()).toBeEnabled();

  await openPanel(page);
  await page.locator('#dv2-quit').click();
  await expect(page.locator('[data-screen="start"]')).toBeVisible();
});

test('darbibas vardi v2 fits a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/darbibas-vardi-v2.html');

  const start = page.locator('#dv2-start');
  await expect(start).toBeEnabled();
  await start.click();
  await expect(page.locator('#dv2-options .dv2-option').first()).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('english-latvian arcade page loads and starts a round', async ({ page }) => {
  await page.goto('/english-latvian-arcade.html');

  await expect(
    page.getByRole('heading', { name: 'English -> Latvian Word Catcher' }),
  ).toBeVisible();
  await expect(page.locator('#lv-en-arcade-canvas')).toBeVisible();
  await expect(page.locator('#arcade-left')).toHaveCount(1);
  await expect(page.locator('#arcade-right')).toHaveCount(1);

  await expect(page.locator('#arcade-mode')).toHaveText('Gatavs');
  await expect(page.locator('#start-btn')).toBeEnabled();

  await page.locator('#start-btn').click();

  await expect(page.locator('#arcade-mode')).toHaveText('Spēle');
  await expect(page.locator('#restart-btn')).toBeEnabled();
  await expect(page.locator('#arcade-round')).toHaveText('0');
});

test('prefixed coming verbs exercise loads every item and gives feedback', async ({ page }) => {
  await page.goto('/prefixed-coming-verbs.html');

  await expect(
    page.getByRole('heading', {
      name: 'Pienākt, nonākt, nākt, sanākt, pārnākt, atnākt, pienākties',
    }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nākt ar priedēkļiem' }).first()).toHaveAttribute(
    'href',
    'prefixed-coming-verbs.html',
  );
  await expect(page.locator('#pcvItemList li')).toHaveCount(prefixedVerbItems.length);
  await expect(page.locator('#pcvVerbList .pcv-verb-card')).toHaveCount(7);

  const firstWrong = prefixedVerbItems[0].choices.find(
    (choice) => choice !== prefixedVerbItems[0].answer,
  );
  await page
    .locator('#pcvChoiceArea')
    .getByRole('button', { name: firstWrong, exact: true })
    .click();
  await expect(page.locator('#pcvFeedback')).toHaveText('Mēģini vēlreiz.');
  await expect(page.locator('#pcvExplanation')).toContainText(
    `„${firstWrong}” ir no „pārnākt”: atgriezties mājās.`,
  );

  const secondWrong = prefixedVerbItems[0].choices.find(
    (choice) => choice !== prefixedVerbItems[0].answer && choice !== firstWrong,
  );
  await page.locator('#pcvChoiceArea').getByRole('button', { name: secondWrong }).click();
  await expect(page.locator('#pcvExplanation')).toContainText('Pareizā atbilde: nonācām.');
  await page.locator('#pcvNext').click();

  for (const item of prefixedVerbItems.slice(1)) {
    await expect(page.locator('#pcvTaskTitle')).toHaveText(item.prompt_lv);

    if (item.type === 'sentence_builder') {
      for (const chunk of item.chunks) {
        await page
          .locator('#pcvChunkBank')
          .getByRole('button', { name: chunk, exact: true })
          .click();
      }
      await page.locator('#pcvCheck').click();
    } else {
      await page.locator('#pcvChoiceArea').getByRole('button', { name: item.answer }).click();
    }

    await expect(page.locator('#pcvFeedback')).toHaveText('Pareizi!');
    await expect(page.locator('#pcvTags .pcv-tag').first()).toBeVisible();
    if (item !== prefixedVerbItems.at(-1)) {
      await page.locator('#pcvNext').click();
    }
  }

  await expect(page.locator('#pcvScore')).toHaveText(`Pareizi: ${prefixedVerbItems.length - 1}`);
  await page.getByRole('button', { name: 'Sākt no jauna' }).click();
  await expect(page.locator('#pcvTaskTitle')).toHaveText(prefixedVerbItems[0].prompt_lv);
  await expect(page.locator('#pcvScore')).toHaveText('Pareizi: 0');
});

test('similar word groups exercise loads the supplied words and gives feedback', async ({
  page,
}) => {
  await page.goto('/similar-word-groups.html');

  await expect(page.getByRole('heading', { name: 'Līdzīgo formu treniņš' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Līdzīgo formu treniņš' }).first()).toHaveAttribute(
    'href',
    'similar-word-groups.html',
  );
  await expect(page.locator('#swgReference .swg-reference-card')).toHaveCount(
    similarWordGroups.groups.length,
  );
  await expect(page.locator('#swgReference dt')).toHaveCount(similarWordTasks.length);

  // The questions are mixed, so the page says which one it shows.
  const readTask = async () => {
    const { task } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    return similarWordTasks.find((item) => item.sentence_lv === task.sentence);
  };
  const order = [];
  const firstTask = await readTask();
  const firstWrong = firstTask.choices.find((choice) => choice !== firstTask.word);
  await expect(page.locator('#swgPrompt')).toHaveText(firstTask.meaning_en);
  await expect(page.locator('#swgSentence')).toHaveText(firstTask.sentence_lv);

  await page
    .locator('#swgChoiceArea')
    .getByRole('button', { name: firstWrong, exact: true })
    .click();
  await expect(page.locator('#swgFeedback')).toHaveText('Mēģini vēlreiz.');
  const chosen = similarWordTasks.find(({ word }) => word === firstWrong);
  await expect(page.locator('#swgExplanation')).toHaveText(chosen.explanation_lv);

  await page
    .locator('#swgChoiceArea')
    .getByRole('button', { name: firstTask.word, exact: true })
    .click();
  await expect(page.locator('#swgFeedback')).toHaveText('Pareizi!');
  await expect(page.locator('#swgExplanation')).toContainText(firstTask.word);
  await page.locator('#swgNext').click();

  order.push(firstTask.sentence_lv);
  for (let index = 1; index < similarWordTasks.length; index += 1) {
    if (index === 5) {
      // A resumed round continues in the same order.
      const before = await page.locator('#swgSentence').textContent();
      await page.reload();
      await expect(page.locator('#swgSentence')).toHaveText(before);
    }
    const task = await readTask();
    order.push(task.sentence_lv);
    await expect(page.locator('#swgPrompt')).toHaveText(task.meaning_en);
    await expect(page.locator('#swgSentence')).toHaveText(task.sentence_lv);
    await page
      .locator('#swgChoiceArea')
      .getByRole('button', { name: task.word, exact: true })
      .click();
    await expect(page.locator('#swgFeedback')).toHaveText('Pareizi!');
    if (index < similarWordTasks.length - 1) {
      await page.locator('#swgNext').click();
    }
  }

  await expect(page.locator('#swgScore')).toHaveText(`Pareizi: ${similarWordTasks.length}`);
  const listed = similarWordTasks.map((task) => task.sentence_lv);
  expect(order).not.toEqual(listed);
  expect([...order].sort()).toEqual([...listed].sort());
  await page.getByRole('button', { name: 'Sākt no jauna' }).click();
  await expect(page.locator('#swgScore')).toHaveText('Pareizi: 0');
});

for (const theme of ['light', 'dark'])
  test(`every exercise has the ${theme} colours of the home page`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript((value) => localStorage.setItem('dp-theme', value), theme);
    const readColors = () =>
      page.evaluate(() => {
        const style = getComputedStyle(document.body);
        const tokens = ['--surface', '--text', '--muted', '--border', '--accent'];
        return [style.backgroundColor, ...tokens.map((name) => style.getPropertyValue(name))];
      });
    await page.goto('/index.html');
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme', theme);
    const home = await readColors();
    for (const { href } of EXERCISES) {
      await page.goto(`/${href}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('data-bs-theme', theme);
      await expect.poll(readColors, href).toEqual(home);
      const card = page.locator('.ex-card').first();
      if (await card.count())
        expect(
          await card.evaluate((element) => getComputedStyle(element).backgroundColor),
          href,
        ).toBe(theme === 'dark' ? 'rgb(21, 27, 46)' : 'rgb(255, 255, 255)');
    }
  });

test('word quest map flow renders worlds and nodes', async ({ page }) => {
  await page.goto('/word-quest.html');

  await expect(page.locator('#wq-title-screen')).toBeVisible();
  await expect(page.locator('#wq-auth-label')).toBeVisible();
  await expect(page.locator('#wq-sync-status')).toBeVisible();
  await expect(page.locator('#wq-btn-play')).toBeVisible();

  await page.locator('#wq-btn-how').click();
  await expect(page.locator('#wq-how-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#wq-how-modal')).toBeHidden();

  await page.locator('#wq-btn-play').click();
  await expect(page.locator('#wq-map-screen')).toBeVisible();

  const worldCards = page.locator('#wq-map-grid .wq-world-card');
  await expect(worldCards).toHaveCount(6);
  await expect(worldCards.filter({ hasText: 'Nākšanas ceļš' })).toBeVisible();

  await worldCards.first().click();

  await expect(page.locator('#wq-world-screen')).toBeVisible();
  await expect(page.locator('#wq-node-path .wq-node').first()).toBeVisible();
});

test('word quest prefixed coming world matches target verb meanings', async ({ page }) => {
  await page.goto('/word-quest.html');
  await page.locator('#wq-btn-play').click();
  await expect(page.locator('#wq-map-grid .wq-world-card')).toHaveCount(6);
  await page.locator('#wq-map-grid .wq-world-card').filter({ hasText: 'Nākšanas ceļš' }).click();

  await expect(page.locator('#wq-world-title')).toContainText('Nākšanas ceļš');
  await expect(page.locator('#wq-node-path .wq-node')).toHaveCount(7);

  await page.locator('#wq-node-path .wq-node').first().click();
  await expect(page.locator('#wq-battle-screen')).toBeVisible();
  await expect(page.locator('#wq-enemy-label')).toHaveText('Nākt formas');

  const gameState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(gameState.battle.worldId).toBe('prefixed-coming');
  expect(gameState.battle.challenge.word).toBeTruthy();
  expect(gameState.battle.challenge.options).toHaveLength(4);

  await page.evaluate((answer) => {
    const button = Array.from(document.querySelectorAll('#wq-battle-choices .wq-choice-btn')).find(
      (choice) => choice.textContent?.trim() === answer,
    );
    button?.click();
  }, gameState.battle.challenge.correct);

  await expect(page.locator('#wq-feedback-text')).toHaveText('Pareizi!');
  await expect(page.locator('#wq-feedback-detail')).toContainText(gameState.battle.challenge.word);
});

test('Sentence Surgery does not leave the correct answer first', async ({ page }) => {
  // A fixed random source makes the shuffle move the dataset's first choice to the end.
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto('/sentence-surgery-passive.html');
  const choices = page.locator('#sspv-choices button');
  await expect(choices.first()).toBeVisible();
  const { round } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await expect(choices.first()).not.toHaveAttribute('data-choice', round.targetToken);
  await expect(choices.last()).toHaveAttribute('data-choice', round.targetToken);
});

test('similar word groups do not list the choices in question order', async ({ page }) => {
  // A fixed random source makes the shuffle move the first word of the group to the end.
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto('/similar-word-groups.html');
  const choices = page.locator('.swg-choice');
  await expect(choices.first()).toBeVisible();
  const { task } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await expect(choices.last()).toHaveAttribute('data-answer', task.answer);
  expect(await choices.evaluateAll((all) => all.map((b) => b.dataset.answer))).toEqual(
    task.choices,
  );
});

test('Sentence Surgery stays centred without the Bootstrap stylesheet', async ({ page }) => {
  await page.route('**/bootstrap*.css', (route) => route.abort());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/sentence-surgery-passive.html');
  await expect(page.locator('.sspv-stage')).toBeVisible();
  const offset = await page.locator('.sspv-stage').evaluate((stage) => {
    const { left, width } = stage.getBoundingClientRect();
    return left + width / 2 - document.documentElement.clientWidth / 2;
  });
  expect(Math.abs(offset)).toBeLessThan(2);
});
