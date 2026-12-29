import { test, expect } from '@playwright/test';
import { EXERCISES } from '../src/lib/exercise-registry.js';

test.use({ locale: 'en-US' });
const owners = { A: `extid:${'a'.repeat(64)}`, B: `extid:${'b'.repeat(64)}` };
const state = (xp) => ({
  schemaVersion: 1,
  xp,
  level: 1,
  streak: 0,
  bestStreak: 0,
  totalCorrect: 0,
  totalWrong: 0,
  worlds: {},
});

async function fixture(
  page,
  {
    account = 'A',
    records = new Map(),
    loadHook,
    saveHook,
    expired = false,
    logoutFails = false,
  } = {},
) {
  await page.addInitScript((initial) => {
    if (!sessionStorage.getItem('fixture-started')) {
      sessionStorage.setItem('fixture-started', 'yes');
      if (initial) sessionStorage.setItem('fixture-account', initial);
    }
  }, account);
  await page.route('**/api/authConfig', (route) =>
    route.fulfill({
      json: {
        authority: 'https://example.ciamlogin.com/',
        redirectPath: '/auth-probe.html',
        clientId: '33333333-3333-4333-8333-333333333333',
        knownAuthorities: ['example.ciamlogin.com'],
        scope: 'api://22222222-2222-4222-8222-222222222222/progress.access',
      },
    }),
  );
  await page.route('**/assets/vendor/msal-browser/msal-browser.min.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
    window.msal = {
      InteractionRequiredAuthError: class extends Error {},
      CacheLookupPolicy: { AccessTokenAndRefreshToken: 2 },
      PublicClientApplication: class {
        constructor() { const id = sessionStorage.getItem('fixture-account'); this.account = id ? {homeAccountId:id} : null; }
        async initialize() {}
        async handleRedirectPromise() { return null; }
        getAllAccounts() { return this.account ? [this.account] : []; }
        getActiveAccount() { return this.account; }
        setActiveAccount(account) { this.account = account; }
        async acquireTokenSilent(request) {
          if (${expired} || window.fixtureExpired) throw new window.msal.InteractionRequiredAuthError();
          if (request.cacheLookupPolicy !== 2) throw new Error('Unexpected policy');
          return {accessToken: 'token-' + request.account.homeAccountId};
        }
        async loginRedirect() { sessionStorage.setItem('fixture-account', sessionStorage.getItem('fixture-next') || 'A'); location.href = '/auth-probe.html'; }
        async logoutRedirect() { if (${logoutFails}) throw new Error('Synthetic logout failure'); sessionStorage.removeItem('fixture-account'); this.account = null; location.href = '/auth-probe.html'; }
        async clearCache() { sessionStorage.removeItem('fixture-account'); this.account = null; }
      }
    };`,
    }),
  );
  const getOwner = (route) => {
    expect(route.request().headers().authorization).toBeUndefined();
    const account = route
      .request()
      .headers()
      ['x-latvian-authorization']?.replace('Bearer token-', '');
    expect(['A', 'B']).toContain(account);
    return owners[account];
  };
  await page.route('**/api/authSession', (route) =>
    route.fulfill({ json: { userId: getOwner(route) } }),
  );
  await page.route('**/api/getProgress?*', async (route) => {
    const owner = getOwner(route);
    if (loadHook && (await loadHook(route, owner))) return;
    await route.fulfill({ json: records.get(owner) || null });
  });
  const saves = [];
  await page.route('**/api/saveProgress', async (route) => {
    const owner = getOwner(route);
    const body = route.request().postDataJSON();
    saves.push({ owner, body });
    if (saveHook && (await saveHook(route, owner, body))) return;
    const current = records.get(owner);
    if (body.expectedRevision !== (current?.revision || 0))
      return route.fulfill({ status: 409, json: { current } });
    const item = {
      userId: owner,
      gameId: 'word-quest',
      revision: body.expectedRevision + 1,
      data: body.data,
    };
    records.set(owner, item);
    await route.fulfill({ json: { ok: true, item } });
  });
  await page.route('**/.auth/**', () => {
    throw new Error('Legacy authentication must not be used');
  });
  return { records, saves };
}

async function earnXP(page) {
  await page.locator('#wq-btn-play').click();
  await page.locator('.wq-world-card').filter({ hasText: 'Coming Verb Quest' }).click();
  await page.locator('#wq-node-path .wq-node').first().click();
  await expect(page.locator('#wq-enemy-label')).toHaveText('Coming verb challenge');
  await page.screenshot({ path: test.info().outputPath('battle.png'), fullPage: true });
  for (let index = 0; index < 3; index++) {
    const game = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    await page.getByRole('button', { name: game.battle.challenge.correct, exact: true }).click();
    await expect(page.locator('#wq-feedback-text')).toHaveText('Correct!');
    await page.locator('#wq-btn-next-battle').click();
  }
  await expect(page.locator('#wq-result-screen')).toBeVisible();
}
async function returnTitle(page) {
  await page.locator('#wq-btn-to-world').click();
  await page.locator('#wq-btn-back-map').click();
  await page.locator('#wq-btn-back-title').click();
}

test('signed-in XP saves/restores; guest and second account progress remain separate', async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { records, saves } = await fixture(page);
  await page.addInitScript(() =>
    localStorage.setItem('llb1:word-quest', JSON.stringify({ xp: 999, level: 9 })),
  );
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await earnXP(page);
  await expect(page.locator('#wq-sync-status')).toHaveText('Saved to cloud.');
  const xpA = records.get(owners.A).data.xp;
  expect(xpA).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('#wq-sync-status')).toContainText('Cloud sync ready');
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(xpA);
  await page.screenshot({ path: testInfo.outputPath('signed-in-desktop.png'), fullPage: true });
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#wq-sync-status')).toHaveText(
    'Sign in to sync progress across devices.',
  );
  await expect(page.locator('#wq-auth-label')).toHaveText('Playing locally');
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  const savedCount = saves.length;
  await earnXP(page);
  await returnTitle(page);
  expect(saves).toHaveLength(savedCount);
  const guestXP = await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp);
  await page.evaluate(() => sessionStorage.setItem('fixture-next', 'B'));
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  expect(records.has(owners.B)).toBe(false);
  await earnXP(page);
  await expect(page.locator('#wq-sync-status')).toHaveText('Saved to cloud.');
  expect(saves.at(-1).owner).toBe(owners.B);
  await returnTitle(page);
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#wq-sync-status')).toHaveText(
    'Sign in to sync progress across devices.',
  );
  await expect(page.locator('#wq-auth-label')).toHaveText('Playing locally');
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(guestXP);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('guest-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('expired renewal retains account local progress without a blind cloud write', async ({
  page,
}) => {
  const { saves } = await fixture(page);
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await page.evaluate(() => {
    window.fixtureExpired = true;
  });
  await earnXP(page);
  await expect(page.locator('#wq-sync-status')).toContainText('Sign in again');
  expect(saves).toHaveLength(0);
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBeGreaterThan(0);
  await returnTitle(page);
  await expect(page.locator('#site-sign-in')).toContainText('Sign in again');
});

test('logout during an outstanding load ignores the old account response', async ({ page }) => {
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const { saves } = await fixture(page, {
    loadHook: async (route) => {
      await pending;
      await route
        .fulfill({ json: { userId: owners.A, gameId: 'word-quest', revision: 4, data: state(88) } })
        .catch(() => {});
      return true;
    },
  });
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-auth-label')).toHaveText('Signed in');
  await expect(page.locator('#wq-sync-status')).toHaveText('Loading progress…');
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#wq-sync-status')).toHaveText(
    'Sign in to sync progress across devices.',
  );
  await expect(page.locator('#wq-auth-label')).toHaveText('Playing locally');
  release();
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  expect(saves).toHaveLength(0);
});

test('revision conflict requires an explicit choice before any retry', async ({ page }) => {
  const { saves } = await fixture(page, {
    saveHook: async (route) => {
      await route.fulfill({
        status: 409,
        json: { current: { userId: owners.A, gameId: 'word-quest', revision: 3, data: state(77) } },
      });
      return true;
    },
  });
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await page.locator('#wq-btn-play').click();
  await page.locator('.wq-world-card').filter({ hasText: 'Coming Verb Quest' }).click();
  await page.locator('#wq-node-path .wq-node').first().click();
  await expect(page.locator('#wq-enemy-label')).toHaveText('Coming verb challenge');
  const game = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.getByRole('button', { name: game.battle.challenge.correct, exact: true }).click();
  await expect(page.locator('#wq-sync-modal')).toBeVisible();
  expect(saves).toHaveLength(1);
  await page.locator('#wq-sync-use-cloud').click();
  await expect(page.locator('#wq-sync-status')).toHaveText('Cloud progress restored.');
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(77);
  expect(saves).toHaveLength(1);
});

test('logout during a pending save cannot apply its response to another account', async ({
  page,
}) => {
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const { saves } = await fixture(page, {
    saveHook: async (route, owner, body) => {
      await pending;
      await route
        .fulfill({
          json: {
            ok: true,
            item: { userId: owner, gameId: 'word-quest', revision: 9, data: body.data },
          },
        })
        .catch(() => {});
      return true;
    },
  });
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await earnXP(page);
  await expect.poll(() => saves.length).toBe(1);
  await returnTitle(page);
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#wq-sync-status')).toHaveText(
    'Sign in to sync progress across devices.',
  );
  await page.evaluate(() => sessionStorage.setItem('fixture-next', 'B'));
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  release();
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  expect(saves).toHaveLength(1);
  expect(saves[0].owner).toBe(owners.A);
});

test('configuration failure preserves guest play offline without cloud requests', async ({
  page,
}) => {
  await fixture(page, { account: null });
  await page.route('**/api/authConfig', (route) => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/*Progress*', () => {
    throw new Error('Guest must not access cloud progress');
  });
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('keep playing locally');
  await earnXP(page);
  const guestXP = await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp);
  expect(guestXP).toBeGreaterThan(0);
  await returnTitle(page);
  await page.context().setOffline(true);
  await earnXP(page);
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBeGreaterThan(
    guestXP,
  );
});

test.describe('cached guest offline play', () => {
  test.use({ serviceWorkers: 'allow' });
  test('guest progress and visited battle data survive an offline refresh', async ({ page }) => {
    await page.goto('/word-quest.html');
    await expect(page.locator('#wq-btn-play')).toBeEnabled();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
        );
    });
    await earnXP(page);
    await returnTitle(page);
    const xp = await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp);
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator('#wq-title-xp')).toHaveText(String(xp));
    await expect(page.locator('#wq-btn-play')).toBeEnabled();
    await earnXP(page);
    const updatedXP = await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp);
    expect(updatedXP).toBeGreaterThan(xp);
    await page.goto('/my-progress.html');
    await expect(page.locator('#progress-notice')).toContainText('Showing guest progress');
    const card = page.getByRole('article', { name: 'Word Quest' });
    await expect(card.getByText(String(updatedXP), { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Word Quest' }).click();
    await expect(page.locator('#wq-title-xp')).toHaveText(String(updatedXP));
    await expect(page.locator('#wq-btn-play')).toBeEnabled();
  });
});

test('failed provider logout cannot replay an old battle into the guest namespace', async ({
  page,
}) => {
  await fixture(page, { logoutFails: true });
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await earnXP(page);
  await expect(page.locator('#wq-sync-status')).toHaveText('Saved to cloud.');
  await returnTitle(page);
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#site-account-status')).toContainText(
    'Provider sign-out could not complete',
  );
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(window.render_game_to_text()).battle)).toBe(null);
});

test('same-owner reconnection preserves an active battle when cloud progress agrees', async ({
  page,
}) => {
  await fixture(page);
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await earnXP(page);
  await expect(page.locator('#wq-sync-status')).toHaveText('Saved to cloud.');
  await returnTitle(page);
  await page.locator('#wq-btn-play').click();
  await page.locator('.wq-world-card').filter({ hasText: 'Coming Verb Quest' }).click();
  await page.locator('#wq-node-path .wq-node').first().click();
  await expect(page.locator('#wq-enemy-label')).toHaveText('Coming verb challenge');
  const before = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('#wq-sync-status')).toHaveText('Cloud sync ready.');
  await expect(page.locator('#wq-battle-screen')).toBeVisible();
  const after = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(after.battle.challenge.word).toBe(before.battle.challenge.word);
  expect(after.xp).toBe(before.xp);
});

test('existing Word Quest saves and pending edits migrate once for each owner', async ({
  page,
}) => {
  const accountKey = `llb1:word-quest:v2:${owners.A}`;
  const guestKey = 'llb1:word-quest:v2:guest';
  const records = new Map([
    [owners.A, { userId: owners.A, gameId: 'word-quest', revision: 3, data: state(20) }],
  ]);
  const { saves } = await fixture(page, { records });
  await page.addInitScript(
    ({ accountKey, guestKey, local, pending, guest }) => {
      localStorage.setItem(accountKey, JSON.stringify(local));
      localStorage.setItem(`${accountKey}:sync`, JSON.stringify({ cloudRevision: 3, pending }));
      localStorage.setItem(guestKey, JSON.stringify(guest));
    },
    { accountKey, guestKey, local: state(42), pending: state(40), guest: state(11) },
  );

  await page.goto('/word-quest.html');
  await expect.poll(() => records.get(owners.A)?.revision).toBe(4);
  expect(saves.map(({ owner, body }) => [owner, body.expectedRevision, body.data.xp])).toEqual([
    [owners.A, 3, 42],
  ]);
  await page.reload();
  await expect(page.locator('#wq-sync-status')).toHaveText('Cloud sync ready.');
  await expect(page.locator('#wq-title-xp')).toHaveText('42');
  expect(saves).toHaveLength(1);
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#wq-title-xp')).toHaveText('11');
  expect(saves).toHaveLength(1);
});

/** Make saving progress fail while `window.storageFull` is set. */
async function fillableStorage(page) {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.storageFull && key.startsWith('llb1:progress:v1:'))
        throw new DOMException('Full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
}

test('a battle that cannot be saved says so at once, and a retry keeps its XP', async ({
  page,
}) => {
  await fillableStorage(page);
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-btn-play')).toBeEnabled();
  await page.evaluate(() => (window.storageFull = true));
  await earnXP(page);
  const alert = page.getByRole('alert').filter({ hasText: 'Progress is not being saved' });
  await expect(alert).toBeVisible();
  const { xp } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(xp).toBeGreaterThan(0);

  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(alert).toBeVisible();
  await page.evaluate(() => (window.storageFull = false));
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(alert).toBeHidden();
  // Saving must not throw the learner out of the result screen.
  await expect(page.locator('#wq-result-screen')).toBeVisible();
  await page.reload();
  await expect(page.locator('#wq-title-xp')).toHaveText(String(xp));
});

test('two tabs with different answers ask which to keep', async ({ page, context }) => {
  await fillableStorage(page);
  const read = (tab) => tab.evaluate(() => JSON.parse(window.render_game_to_text()));
  const answer = async (tab) => {
    await expect(tab.locator('#swgChoiceArea button').first()).toBeVisible();
    const { task } = await read(tab);
    await tab
      .locator('#swgChoiceArea')
      .getByRole('button', { name: task.answer, exact: true })
      .click();
    await tab.locator('#swgNext').click();
  };
  await page.goto('/similar-word-groups.html');
  await answer(page);
  await page.evaluate(() => (window.storageFull = true));
  await answer(page);
  await answer(page);
  const other = await context.newPage();
  await other.goto('/similar-word-groups.html');
  await answer(other);
  await page.evaluate(() => {
    window.storageFull = false;
    window.dispatchEvent(new Event('online'));
  });
  await expect(page.locator('#swgSyncComparison')).toHaveText(
    'Answers in this tab: 3. In the other tab: 2.',
  );
  await page.getByRole('button', { name: 'Keep the answers from this tab' }).click();
  await expect(page.locator('#swgSyncDialog')).toBeHidden();
  await page.reload();
  await expect(page.locator('#swgChoiceArea button').first()).toBeVisible();
  expect((await read(page)).attempts).toBe(3);
});

test('answers waiting to upload keep their label when part of the account is unavailable', async ({
  page,
}) => {
  const offline = (route) => route.fulfill({ status: 503, json: {} }).then(() => true);
  await fixture(page, { loadHook: offline });
  await page.route('**/api/getProgressSummary', (route) =>
    route.fulfill({
      json: {
        userId: owners.A,
        exercises: EXERCISES.map(({ id }) => ({
          gameId: id,
          tracking: 'cloud',
          status: id === 'week1' ? 'unavailable' : 'not-started',
          summary: null,
        })),
      },
    }),
  );
  await page.addInitScript(
    ([key, data]) =>
      localStorage.setItem(key, JSON.stringify({ data, revision: null, pending: true })),
    [`llb1:progress:v1:word-quest:${owners.A}`, state(40)],
  );
  await page.goto('/my-progress.html');
  await expect(page.locator('#progress-notice')).toContainText('Some cloud progress');
  await expect(page.getByRole('article', { name: 'Word Quest' })).toContainText('waiting to sync');
});

test('a slow account does not keep the learner from practising', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await fixture(page, { loadHook: () => held.then(() => false) });
  await page.goto('/word-quest.html');
  await expect(page.locator('#wq-sync-status')).toHaveText('Loading progress…');
  await expect(page.locator('#wq-btn-play')).toBeDisabled();
  await expect(page.locator('#wq-btn-play')).toBeEnabled();
  await earnXP(page);
  release();
  await expect(page.locator('#wq-sync-status')).toHaveText('Saved to cloud.');
  await expect(page.locator('#wq-result-screen')).toBeVisible();
});
