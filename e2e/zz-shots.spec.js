import { test } from '@playwright/test';
const DAY = 86400000;
const at = Date.now() - DAY;
const T = Math.floor(Date.now() / DAY);
const rec = (box) => ({ box, due: T, at: 1000, correct: 3, wrong: 0 });
const saved = {
  'darbibas-vards': {
    schemaVersion: 1,
    stats: {
      'maksāt|to pay, to cost': { correct: 0, incorrect: 2, lastSeen: at },
      'mest|to throw, to cast': { correct: 0, incorrect: 2, lastSeen: at },
    },
    settings: {
      language: 'en',
      boardSize: 10,
      mode: 'all',
      lockedSetSize: 10,
      prioritizeMistakes: false,
    },
    lockedSet: { order: [], cursor: 0, lastSliceStart: null, priorityChain: {} },
    recentSets: [],
    currentBoard: null,
  },
  'conjugation-sprint': {
    schemaVersion: 1,
    bestScore: 20,
    bestStreak: 5,
    attempts: 20,
    correct: 15,
    lastPlayedAt: new Date(at).toISOString(),
    paceMode: 'untimed',
    tenseMode: 'random',
    recent: { 'mēģināt|future|1s': { at, correct: false } },
  },
  'daily-review': {
    schemaVersion: 1,
    records: {
      'verb:mēģināt': rec(2),
      'word:apkure': rec(1),
      'form:runāt|past|1p': rec(2),
      'ending:apkure|GEN|PL': rec(1),
      'ending:davana|LOC|SG': rec(3),
      'word:bagāts': rec(3),
    },
    attempts: 18,
    correct: 15,
    language: 'en',
    finishedDay: null,
    lastAnswerISO: new Date(at).toISOString(),
    checkpoint: null,
  },
};
const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
async function shot(page, name) {
  await page.waitForTimeout(250);
  const data = (await page.screenshot({ type: 'jpeg', quality: 72 })).toString('base64');
  const parts = data.match(/.{1,4000}/g);
  parts.forEach((part, index) => console.log(`SHOT ${name} ${index} ${part}`));
}
for (const [tag, size, locale, dark] of [
  ['lv390', { width: 390, height: 844 }, 'lv-LV', false],
  ['en360', { width: 360, height: 640 }, 'en-US', false],
  ['ruDark', { width: 390, height: 844 }, 'ru-RU', true],
  ['desk', { width: 1100, height: 800 }, 'lv-LV', false],
]) {
  test.describe(tag, () => {
    test.use({ viewport: size, locale, colorScheme: dark ? 'dark' : 'light' });
    test('shots', async ({ page }) => {
      test.setTimeout(120000);
      await page.addInitScript((all) => {
        for (const [id, data] of Object.entries(all)) {
          const k = `llb1:progress:v1:${id}:guest`;
          if (!localStorage.getItem(k))
            localStorage.setItem(k, JSON.stringify({ data, revision: null, pending: false }));
        }
      }, saved);
      await page.goto('/index.html');
      await page.waitForSelector('#reviewList a');
      await shot(page, `${tag}-home`);
      await page.goto('/daily-review.html');
      await page.waitForSelector('#dr-start:visible');
      await shot(page, `${tag}-start`);
      await page.locator('#dr-start').click();
      const seen = new Set();
      for (let i = 0; i < 14; i += 1) {
        const r = await read(page);
        if (r.screen !== 'play') break;
        const q = r.question;
        const kind = `${q.id.split(':')[0]}-${q.typed ? 'typed' : q.mode}`;
        const fresh = !seen.has(kind);
        seen.add(kind);
        if (fresh) await shot(page, `${tag}-${kind}`);
        const wrong = i === 1 || i === 4;
        if (q.typed) {
          await page.locator('#dr-input').fill(wrong ? 'nezinu' : q.answer);
          await page.locator('#dr-check').click();
        } else
          await page
            .locator('#dr-choices button')
            .nth(q.options.findIndex((o) => (o === q.answer) !== wrong))
            .click();
        if (fresh || wrong) await shot(page, `${tag}-${kind}-after${wrong ? 'W' : ''}`);
        await page.locator('#dr-next').click();
      }
      await shot(page, `${tag}-summary`);
      await page.locator('.ex-header .ex-open').click();
      await shot(page, `${tag}-panel`);
    });
  });
}
