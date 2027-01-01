import { test, expect } from '@playwright/test';
import { closePanel, inPanel, openPanel } from './exercise-screen.js';
import { conjugationSprintProgress } from '../src/lib/progress/conjugation-sprint.js';
import { dailyReviewProgress } from '../src/lib/progress/daily-review.js';
import { darbibasVardsProgress } from '../src/lib/progress/darbibas-vards.js';

const DAY = 86400000;
const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const store = (gameId) => `llb1:progress:v1:${gameId}:guest`;
const readRecords = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)).data.records, store('daily-review'));

/** Put guest progress in place before the page opens, but leave it alone after a reload. */
function prepare(page, saved) {
  const records = Object.entries(saved).map(([gameId, data]) => [
    store(gameId),
    JSON.stringify({ data, revision: null, pending: false }),
  ]);
  return page.addInitScript((entries) => {
    for (const [key, value] of entries)
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, records);
}

async function start(page) {
  await page.goto('/daily-review.html');
  await page.locator('#dr-start').click();
  await expect(page.locator('#dr-prompt')).toBeVisible();
}

async function answer(page, right = true) {
  const { question } = await read(page);
  if (question.typed) {
    await page.locator('#dr-input').fill(right ? question.answer : 'nē');
    await page.locator('#dr-check').click();
  } else {
    const index = question.options.findIndex((text) => (text === question.answer) === right);
    await page.locator('#dr-choices button').nth(index).click();
  }
  await expect(page.locator('#dr-feedback')).toHaveAttribute(
    'data-tone',
    right ? 'right' : 'wrong',
  );
  return question;
}

const next = (page) => page.locator('#dr-next').click();

/** A verb missed in a matching game, a form missed in the sprint and one well-known word. */
function practised() {
  const at = Date.now() - DAY;
  return {
    'darbibas-vards': {
      ...darbibasVardsProgress.createDefault(),
      stats: { 'maksāt|to pay, to cost': { correct: 0, incorrect: 2, lastSeen: at } },
    },
    'conjugation-sprint': {
      ...conjugationSprintProgress.createDefault(),
      recent: { 'mēģināt|future|1s': { at, correct: false } },
    },
  };
}

test('ten mixed questions bring mistakes of other exercises back', async ({ page }) => {
  await prepare(page, practised());
  await page.goto('/daily-review.html');
  await expect(page.locator('#dr-missed-count')).toHaveText('2');
  await page.locator('#dr-start').click();
  const { question, queue } = await read(page);
  expect(queue).toHaveLength(10);
  expect(queue).toEqual(expect.arrayContaining(['verb:maksāt', 'form:mēģināt|future|1s']));

  // The first one goes wrong, so it is asked again after the other nine.
  await answer(page, false);
  await expect(page.locator('#dr-feedback-text')).toContainText(
    `Pareizā atbilde: ${question.answer}.`,
  );
  await expect(page.locator('#dr-next')).toBeFocused();
  await next(page);
  for (let step = 2; step <= 10; step += 1) {
    await expect(page.locator('#dr-count')).toHaveText(`Jautājums ${step} / 10`);
    const current = (await read(page)).question;
    await expect(page.locator('#dr-reason')).toHaveText(
      ['verb:maksāt', 'form:mēģināt|future|1s'].includes(current.id) ? 'Bija kļūda' : 'Jauns',
    );
    await answer(page);
    await next(page);
  }
  await expect(page.locator('#dr-count')).toHaveText('Kļūdas vēlreiz: 1');
  expect((await read(page)).question.id).toBe(question.id);
  await answer(page);
  await next(page);

  await expect(page.locator('#dr-summary-title')).toBeFocused();
  await expect(page.locator('#dr-summary-right')).toHaveText('9/10');
  await expect(page.locator('#dr-returns li')).toHaveCount(10);
  await expect(page.locator('#dr-returns li').first()).toHaveAttribute('data-state', 'missed');
  await expect(page.locator('#dr-returns li').first()).toContainText('rīt');
  await expect(page.locator('#dr-more')).toBeHidden();
  // The second try does not make up for the first.
  expect((await readRecords(page))[question.id]).toMatchObject({ box: 0, correct: 0, wrong: 1 });

  await page.locator('#dr-home').click();
  await expect(page.locator('#dr-start-title')).toHaveText('Šodien viss pabeigts');
  await expect(page.locator('#dr-start')).toBeHidden();
  await page.goto('/index.html');
  const card = page.locator('#reviewList a[href="daily-review.html"]');
  await expect(card).toContainText('Šodien pabeigts');
});

test('items return on their day, and well-known ones are typed', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T19:00:00Z'));
  const today = Math.floor(Date.UTC(2027, 0, 5) / DAY);
  const record = (box, due) => ({ box, due, at: 1000, correct: 3, wrong: 0 });
  await prepare(page, {
    'daily-review': {
      ...dailyReviewProgress.createDefault(),
      records: {
        'verb:maksāt': record(2, today),
        'ending:apkure|GEN|PL': record(3, today - 1),
        'word:remonts': record(3, today + 1),
      },
    },
  });
  await page.goto('/daily-review.html');
  await expect(page.locator('#dr-due-count')).toHaveText('2');
  await page.locator('#dr-start').click();
  expect((await read(page)).queue).not.toContain('word:remonts');
  for (let step = 0; step < 10; step += 1) {
    const { question } = await read(page);
    expect(question.typed).toBe(['verb:maksāt', 'ending:apkure|GEN|PL'].includes(question.id));
    await answer(page);
    await next(page);
  }
  const records = await readRecords(page);
  expect(records['verb:maksāt']).toMatchObject({ box: 3, due: today + 21 });
  expect(records['ending:apkure|GEN|PL']).toMatchObject({ box: 4, due: today + 60 });
  await page.clock.setFixedTime(new Date('2027-01-06T06:00:00Z'));
  await page.goto('/daily-review.html');
  // One item whose day has come, and the eight new ones of yesterday.
  await expect(page.locator('#dr-due-count')).toHaveText('9');
});

test('typing forgives a missing mark once and offers the Latvian letters', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const record = { box: 2, due: 1, at: 1000, correct: 3, wrong: 0 };
  await prepare(page, {
    'daily-review': {
      ...dailyReviewProgress.createDefault(),
      records: { 'verb:mēģināt': record },
    },
  });
  await start(page);
  while ((await read(page)).question.id !== 'verb:mēģināt') {
    await answer(page);
    await next(page);
  }
  await expect(page.locator('#dr-prompt')).toHaveText('to try, to attempt');
  await expect(page.locator('#dr-hint')).toHaveText('Sākas ar „m”. Burtu skaits: 7.');
  for (const id of ['dr-prompt', 'dr-input', 'dr-letters', 'dr-check', 'dr-unknown'])
    await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
  const input = page.locator('#dr-input');
  await input.press('Enter');
  await expect(page.locator('#dr-feedback-text')).toHaveText('Vispirms ieraksti atbildi.');
  await input.fill('meginat');
  await input.press('Enter');
  await expect(page.locator('#dr-feedback-text')).toContainText('garumzīmes');
  await expect(page.locator('#dr-feedback')).toHaveAttribute('data-tone', '');
  await input.fill('m');
  await page.getByRole('button', { name: 'ē', exact: true }).click();
  await input.pressSequentially('ģināt');
  await input.press('Enter');
  await expect(page.locator('#dr-feedback')).toHaveAttribute('data-tone', 'right');
  await expect(page.locator('#dr-next')).toBeInViewport({ ratio: 1 });
  expect((await readRecords(page))['verb:mēģināt'].box).toBe(3);
});

test('a question, its answers and the explanation fit on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await start(page);
  for (let step = 0; step < 10; step += 1) {
    await expect(page.locator('#dr-prompt')).toBeInViewport({ ratio: 1 });
    for (const choice of await page.locator('#dr-choices button').all())
      await expect(choice).toBeInViewport({ ratio: 1 });
    await answer(page, step % 2 === 0);
    await expect(page.locator('#dr-feedback-title')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#dr-next')).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await next(page);
  }
});

test('an unfinished review goes on after a reload, with the keyboard too', async ({ page }) => {
  await start(page);
  await page.keyboard.press('1');
  await expect(page.locator('#dr-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#dr-count')).toHaveText('Jautājums 2 / 10');
  const { question } = await read(page);
  await page.reload();
  await expect(page.locator('#dr-start')).toHaveText('Turpināt atkārtojumu');
  await page.locator('#dr-start').click();
  await expect(page.locator('#dr-count')).toHaveText('Jautājums 2 / 10');
  expect((await read(page)).question.id).toBe(question.id);

  await openPanel(page);
  await page.locator('#dr-pause').click();
  await expect(page.locator('#dr-start')).toBeVisible();
  await page.locator('#dr-start').click();
  await inPanel(page, () => page.locator('[data-language="ru"]').click());
  await expect(page.locator('#dr-count')).toHaveText('Jautājums 2 / 10');
  await expect(page.locator('.ex-card:visible')).toContainText(/[а-я]/i);
  await openPanel(page);
  await expect(page.locator('#dr-total-count')).toHaveText('1');
  await closePanel(page);
});

test('Conjugation Sprint and Endings Builder tell the review what went wrong', async ({ page }) => {
  await page.goto('/conjugation-sprint.html');
  await expect(page.locator('#choices button')).toHaveCount(4);
  const { prompt } = await read(page);
  const texts = await page.locator('#choices button').allTextContents();
  await page
    .locator('#choices button')
    .nth(texts.findIndex((text) => text !== prompt.answer))
    .click();

  await page.goto('/endings-builder.html');
  await page.locator('[data-eb-start]').click();
  await page.locator('[data-eb-typing] summary').click();
  const input = page.locator('.eb-answer');
  // Only the first try counts, although the word is finished with the second.
  await input.fill('nē');
  await input.press('Enter');
  const { fullForm } = await read(page);
  await input.fill(fullForm);
  await input.press('Enter');
  await expect(page.locator('.eb-feedback')).toHaveAttribute('data-tone', 'right');

  await page.goto('/daily-review.html');
  await expect(page.locator('#dr-start')).toBeEnabled();
  const missed = await page.evaluate(
    (keys) =>
      keys.flatMap((key) => Object.values(JSON.parse(localStorage.getItem(key)).data.recent)),
    [store('conjugation-sprint'), store('endings-builder')],
  );
  expect(missed.map(({ correct }) => correct)).toEqual([false, false]);
});
