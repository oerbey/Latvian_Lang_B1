import { expect, test } from '@playwright/test';
import { EXERCISES } from '../src/lib/exercise-registry.js';

test.use({ serviceWorkers: 'allow' });

test('every exercise opens offline after visiting only Home', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('/index.html');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
  });
  await context.setOffline(true);

  const problems = [];
  for (const { href } of EXERCISES) {
    const other = await context.newPage();
    other.on('pageerror', (error) => problems.push(`${href}: ${error.message}`));
    other.on('requestfailed', (request) => {
      const url = new URL(request.url());
      if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
        // Preview pictures are large and decorative, so they stay network-only.
        if (!/^\/(api|assets\/previews)\//.test(url.pathname))
          problems.push(`${href}: ${url.pathname}`);
      }
    });
    await other.goto(`/${href}`);
    const status = other.locator('[id$="sync-status"], [id$="SyncStatus"]').first();
    await expect(status, href).toBeAttached();
    await expect(status, href).not.toHaveText(/Ielādē|Checking|Loading|Pārbauda/);
    await other.close();
  }
  expect(problems).toEqual([]);
});

test('the first visit is not reloaded when the offline worker takes over', async ({ page }) => {
  await page.goto('/form-factory.html');
  let loads = 0;
  page.on('load', () => (loads += 1));
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  // Long enough for a reload to have started.
  await page.waitForTimeout(500);
  expect(loads).toBe(0);
});

test('the offline worker installs on a host without the sign-in library', async ({
  page,
  context,
}) => {
  await context.route('**/assets/vendor/**', (route) => route.fulfill({ status: 404 }));
  await page.goto('/index.html');
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration?.active?.state ?? null;
      }),
    )
    .toBe('activated');
});

test('accepting an update reloads that tab only, and other tabs keep their round', async ({
  context,
}) => {
  const open = async () => {
    const tab = await context.newPage();
    await tab.goto('/similar-word-groups.html');
    await expect(tab.locator('#swgChoiceArea button').first()).toBeVisible();
    await tab.evaluate(() => (window.sameDocument = true));
    return tab;
  };
  const first = await open();
  await expect
    .poll(() => first.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  const second = await open();
  // Another address for the same worker installs like a new release.
  await first.evaluate(() => navigator.serviceWorker.register('sw.js?release=next'));
  await expect(second.locator('#llb1-sw-update')).toBeVisible();
  const reloaded = first.waitForEvent('load');
  await first.locator('#llb1-sw-update button').click();
  await reloaded;
  await expect
    .poll(() => second.evaluate(() => navigator.serviceWorker.controller.scriptURL))
    .toContain('release=next');
  // Long enough for a reload to have started.
  await second.waitForTimeout(500);
  expect(await second.evaluate(() => window.sameDocument)).toBe(true);

  const secondReloaded = second.waitForEvent('load');
  await second.locator('#llb1-sw-update button').click();
  await secondReloaded;
});
