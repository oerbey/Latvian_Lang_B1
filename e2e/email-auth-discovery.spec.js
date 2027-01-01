import { test, expect } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { EXERCISES } from '../src/lib/exercise-registry.js';
import { closePanel, inPanel, openPanel } from './exercise-screen.js';
import { answerRight } from './already-done-steps.js';
import { askRight } from './phone-call-steps.js';
import { findCat, markRight } from './cat-missing-steps.js';

import { readFile } from 'node:fs/promises';
import { getTranslation, normalizeVerbs } from '../src/games/darbibas-vardi-v2/logic.js';
import { darbibasVardiV2Progress } from '../src/lib/progress/darbibas-vardi-v2.js';

import { normalizeItems } from '../src/games/form-factory-v3/logic.js';
import { formFactoryV3Progress } from '../src/lib/progress/form-factory-v3.js';

import { normalizeSentenceSurgeryDataset } from '../src/games/sentence-surgery-passive/data.js';
import { alreadyDoneProgress } from '../src/lib/progress/already-done.js';
import { flashCardsProgress } from '../src/lib/progress/flash-cards.js';
import { ledusIetProgress } from '../src/lib/progress/ledus-iet.js';
import { marketDayProgress } from '../src/lib/progress/market-day.js';
import { phoneCallProgress } from '../src/lib/progress/phone-call.js';
import { catMissingProgress } from '../src/lib/progress/cat-missing.js';
import { dailyReviewProgress } from '../src/lib/progress/daily-review.js';
import { sentenceSurgeryProgress } from '../src/lib/progress/sentence-surgery-passive.js';

import {
  buildTasks,
  normalizeSimilarWordData,
  SIMILAR_WORDS_DATA_PATH,
} from '../src/games/similar-word-groups/logic.js';
import { similarWordGroupsProgress } from '../src/lib/progress/similar-word-groups.js';

import {
  normalizePrefixedVerbItems,
  PREFIXED_VERB_ITEMS_PATH,
} from '../src/games/prefixed-coming-verbs/logic.js';
import { prefixedComingVerbsProgress } from '../src/lib/progress/prefixed-coming-verbs.js';

import { conjugationSprintProgress } from '../src/lib/progress/conjugation-sprint.js';
import { darbibasVardsProgress } from '../src/lib/progress/darbibas-vards.js';
import { formFactoryProgress } from '../src/lib/progress/form-factory.js';
import { formFactoryV2Progress } from '../src/lib/progress/form-factory-v2.js';
import { endingsBuilderProgress } from '../src/lib/progress/endings-builder.js';
import { passiveLabProgress } from '../src/lib/progress/passive-lab.js';
import { mainiVaiMainiesProgress } from '../src/lib/progress/maini-vai-mainies.js';
import { dutyDispatcherProgress } from '../src/lib/progress/duty-dispatcher.js';
import { englishLatvianArcadeProgress } from '../src/lib/progress/english-latvian-arcade.js';
import { week1Progress } from '../src/lib/progress/week1.js';
import { characterTraitsProgress } from '../src/lib/progress/character-traits.js';
import { normalizePersonalityWords } from '../src/lib/personality-data.js';
import { characterTraitsMatchProgress } from '../src/lib/progress/character-traits-match.js';
import { characterTraitsExpansionProgress } from '../src/lib/progress/character-traits-expansion.js';
import { travelTrackerProgress } from '../src/lib/progress/travel-tracker.js';
import { decl6DetectiveProgress } from '../src/lib/progress/decl6-detective.js';

test.use({ locale: 'en-US' });

const tenantId = '11111111-1111-4111-8111-111111111111';
const authority = 'https://example.ciamlogin.com/';
const issuerHost = `${tenantId}.ciamlogin.com`;

test.afterEach(async ({ context }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  for (const page of context.pages()) {
    const [details] = await page.locator('#llb1-error-overlay pre').allTextContents();
    if (details) console.error(details);
  }
});

async function configureDiscovery(page, discoveredIssuerHost, callbackMode = null) {
  let nonce;
  let account = 'A';
  const clientId = '33333333-3333-4333-8333-333333333333';
  const scope = 'api://22222222-2222-4222-8222-222222222222/progress.access';
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  await page.route('**/api/authConfig', (route) =>
    route.fulfill({
      json: {
        authority,
        redirectPath: '/auth-probe.html',
        clientId: '33333333-3333-4333-8333-333333333333',
        scope: 'api://22222222-2222-4222-8222-222222222222/progress.access',
        knownAuthorities: ['example.ciamlogin.com', issuerHost],
      },
    }),
  );
  await page.route('https://example.ciamlogin.com/**', (route) => {
    if (route.request().url().includes('/.well-known/openid-configuration')) {
      return route.fulfill({
        json: {
          issuer: `https://${discoveredIssuerHost}/${tenantId}/v2.0`,
          authorization_endpoint: `${authority}${tenantId}/oauth2/v2.0/authorize`,
          token_endpoint: `${authority}${tenantId}/oauth2/v2.0/token`,
          end_session_endpoint: `${authority}${tenantId}/oauth2/v2.0/logout`,
          jwks_uri: `${authority}${tenantId}/discovery/v2.0/keys`,
        },
      });
    }
    if (new URL(route.request().url()).pathname.endsWith('/oauth2/v2.0/token')) {
      const now = Math.floor(Date.now() / 1000);
      const idToken = [
        encode({ alg: 'RS256', typ: 'JWT' }),
        encode({
          iss: `https://${issuerHost}/${tenantId}/v2.0`,
          aud: clientId,
          tid: tenantId,
          oid:
            account === 'A'
              ? '44444444-4444-4444-8444-444444444444'
              : '55555555-5555-4555-8555-555555555555',
          sub: `synthetic-user-${account}`,
          login_hint: 'synthetic-opaque-hint',
          nonce,
          iat: now,
          exp: now + 3600,
        }),
        'synthetic-signature',
      ].join('.');
      return route.fulfill({
        json: {
          token_type: 'Bearer',
          scope,
          expires_in: 3600,
          id_token: idToken,
          access_token: account === 'A' ? 'synthetic-access-token' : 'synthetic-access-token-B',
        },
      });
    }
    if (route.request().isNavigationRequest()) {
      const endpoint = new URL(route.request().url());
      if (endpoint.pathname.endsWith('/oauth2/v2.0/logout')) {
        expect(endpoint.searchParams.get('logout_hint')).toBe('synthetic-opaque-hint');
        return route.fulfill({
          status: 302,
          headers: { location: endpoint.searchParams.get('post_logout_redirect_uri') },
          body: '',
        });
      }
      if (callbackMode) {
        const request = new URL(route.request().url());
        const callback = new URL(request.searchParams.get('redirect_uri'));
        nonce = request.searchParams.get('nonce');
        const response =
          callbackMode === 'error'
            ? {
                error: 'access_denied',
                error_description: 'AADSTS65001: synthetic-private@example.com private-token',
              }
            : { code: 'synthetic-authorization-code' };
        callback.hash = new URLSearchParams({
          ...response,
          state: request.searchParams.get('state'),
        }).toString();
        return route.fulfill({ status: 302, headers: { location: callback.href }, body: '' });
      }
      return route.fulfill({ contentType: 'text/html', body: '<h1>Hosted sign-in fixture</h1>' });
    }
    return route.abort();
  });
  return {
    useAccount: (value) => {
      account = value;
    },
  };
}

test('real MSAL accepts the configured tenant issuer and starts hosted sign-in', async ({
  page,
}) => {
  await configureDiscovery(page, issuerHost);
  await page.goto('/word-quest.html');
  await expect(page.locator('#site-sign-in')).toBeEnabled();
  await page.locator('#site-sign-in').click();
  await expect(page.getByRole('heading', { name: 'Hosted sign-in fixture' })).toBeVisible();
});

test('real MSAL rejects discovery with an unrelated issuer', async ({ page }) => {
  await configureDiscovery(page, 'unrelated.ciamlogin.com');
  await page.goto('/word-quest.html');
  await expect(page.locator('#site-sign-in')).toBeEnabled();
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#site-account-status')).toContainText('Sign-in could not start');
  await expect(page).toHaveURL(/\/word-quest\.html$/);
});

test('real MSAL callback failure shows safe codes and a safe return path', async ({ page }) => {
  await configureDiscovery(page, issuerHost, 'error');
  await page.goto('/word-quest.html');
  await expect(page.locator('#site-sign-in')).toBeEnabled();
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#callback-status')).toHaveText(
    'Sign-in could not complete (access_denied; AADSTS65001). Use the return link to try again.',
  );
  await expect(page.getByRole('link', { name: 'Return to platform' })).toHaveAttribute(
    'href',
    '/word-quest.html',
  );
  await expect(page.locator('body')).not.toContainText('synthetic-private@example.com');
  await expect(page.locator('body')).not.toContainText('private-token');
});

test('real MSAL completes sign-in and hinted logout back to guest play', async ({ page }) => {
  await configureDiscovery(page, issuerHost, 'success');
  const userId = `extid:${'a'.repeat(64)}`;
  await page.route('**/api/authSession', (route) => {
    expect(route.request().headers()['x-latvian-authorization']).toBe(
      'Bearer synthetic-access-token',
    );
    expect(route.request().headers().authorization).toBeUndefined();
    return route.fulfill({ json: { userId } });
  });
  await page.route('**/api/getProgress?*', (route) => route.fulfill({ json: null }));
  await page.goto('/word-quest.html');
  await expect(page.locator('#site-sign-in')).toBeEnabled();
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#wq-auth-label')).toHaveText('Signed in');
  await expect(page.locator('#wq-sync-status')).toContainText('New account');
  await expect(page.locator('body')).not.toContainText('synthetic-access-token');
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#wq-auth-label')).toHaveText('Playing locally');
  await expect(page.locator('#wq-sync-status')).toContainText('Sign in to sync');
});

/** Sign-out reloads the page through the provider; wait for that before reading it again. */
async function signOutAndReturn(page) {
  const path = new URL(page.url()).pathname;
  const atProviderReturn = page.waitForURL(/\/auth-probe\.html/, { waitUntil: 'commit' });
  await page.locator('#site-sign-out').click();
  await atProviderReturn;
  await page.waitForURL((url) => url.pathname === path);
}

test('one real MSAL login works across pages and tabs; logout clears an active Word Quest battle', async ({
  page,
  context,
}) => {
  const identity = await configureDiscovery(context, issuerHost, 'success');
  const owners = { A: `extid:${'a'.repeat(64)}`, B: `extid:${'b'.repeat(64)}` };
  const accountFor = (route) =>
    route.request().headers()['x-latvian-authorization'] === 'Bearer synthetic-access-token-B'
      ? 'B'
      : 'A';
  await context.route('**/api/authSession', (route) =>
    route.fulfill({ json: { userId: owners[accountFor(route)] } }),
  );
  await context.route('**/api/getProgress?gameId=word-quest', (route) =>
    route.fulfill({
      json: {
        userId: owners[accountFor(route)],
        gameId: 'word-quest',
        revision: 1,
        data: {
          schemaVersion: 1,
          xp: accountFor(route) === 'A' ? 37 : 7,
          level: 1,
          streak: 0,
          bestStreak: 0,
          totalCorrect: 0,
          totalWrong: 0,
          worlds: {},
        },
      },
    }),
  );
  await context.route('**/api/getProgress?gameId=darbibas-vards', (route) =>
    route.fulfill({ body: 'null', contentType: 'application/json' }),
  );
  await page.goto('/index.html');
  const quest = await context.newPage();
  await quest.goto('/word-quest.html');
  await expect(quest.locator('#wq-sync-status')).toHaveText(
    'Sign in to sync progress across devices.',
  );
  await page.locator('#site-sign-in').click();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'authenticated');
  await expect(quest.locator('#wq-auth-label')).toHaveText('Signed in');
  await expect(quest.locator('#wq-sync-status')).toContainText('Cloud sync ready');
  expect(await quest.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(37);
  const verbs = await context.newPage();
  await verbs.goto('/darbibas-vards.html');
  await expect(verbs.locator('#site-account')).toHaveAttribute('data-auth-status', 'authenticated');
  await quest.locator('#wq-btn-play').click();
  await quest.locator('.wq-world-card').first().click();
  await quest.locator('#wq-node-path .wq-node').first().click();
  await expect(quest.locator('#wq-battle-screen')).toBeVisible();
  await signOutAndReturn(page);
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'anonymous');
  await expect(verbs.locator('#site-account')).toHaveAttribute('data-auth-status', 'anonymous');
  await expect(quest.locator('#wq-auth-label')).toHaveText('Playing locally');
  await expect(quest.locator('#wq-battle-screen')).toBeHidden();
  expect(await quest.evaluate(() => JSON.parse(window.render_game_to_text()).battle)).toBe(null);
  await quest.keyboard.press('Enter');
  expect(await quest.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(0);
  await verbs.reload();
  await expect(verbs.locator('#site-account')).toHaveAttribute('data-auth-status', 'anonymous');
  identity.useAccount('B');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'authenticated');
  await expect(quest.locator('#wq-auth-label')).toHaveText('Signed in');
  await expect(quest.locator('#wq-sync-status')).toContainText('Cloud sync ready');
  expect(await quest.evaluate(() => JSON.parse(window.render_game_to_text()).xp)).toBe(7);
});

test('sign-in returns to the original matching exercise and navigation fits a phone', async ({
  page,
  context,
}, testInfo) => {
  await configureDiscovery(context, issuerHost, 'success');
  await context.route('**/api/authSession', (route) =>
    route.fulfill({ json: { userId: `extid:${'a'.repeat(64)}` } }),
  );
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/darbibas-vards.html');
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'anonymous');
  await page.locator('#site-sign-in').click();
  await expect(page).toHaveURL(/\/darbibas-vards\.html$/);
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'authenticated');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#list-lv .word-card')).toHaveCount(10);
  await page.locator('#site-sign-out').scrollIntoViewIfNeeded();
  await expect(page.locator('#site-sign-out')).toBeInViewport();
  await page.screenshot({
    path: testInfo.outputPath('platform-account-mobile.png'),
    fullPage: false,
  });
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#site-sign-out')).toHaveCSS('background-color', 'rgb(21, 27, 46)');
  await expect(page.locator('#site-sign-out')).toHaveCSS('color', 'rgb(241, 245, 249)');
  await page.screenshot({
    path: testInfo.outputPath('platform-account-mobile-dark.png'),
    fullPage: false,
  });
  await expect(page.locator('#site-progress-link')).toHaveText('My Progress');
  await page.locator('#menu-toggle').click();
  await page.locator('#site-progress-link').click();
  await expect(page.getByRole('heading', { name: 'My Progress', exact: true })).toBeVisible();
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'authenticated');
  await expect(page.getByRole('link', { name: 'Continue Word Quest' })).toHaveAttribute(
    'href',
    'word-quest.html',
  );
  await page.locator('#site-sign-out').click();
  await expect(page).toHaveURL(/\/my-progress\.html$/);
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'anonymous');
  expect(errors).toEqual([]);
});

test('callback rejects a stored external return destination', async ({ page }) => {
  await configureDiscovery(page, issuerHost);
  await page.goto('/index.html');
  await page.evaluate(() => sessionStorage.setItem('llb1:auth:return', '//evil.test'));
  await page.goto('/auth-probe.html');
  await expect(page).toHaveURL(/\/index\.html$/);
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'anonymous');
});

test('unavailable authentication leaves guest exercises playable and can retry sign-in', async ({
  page,
}) => {
  await page.route('**/api/authConfig', (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto('/darbibas-vards.html');
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'unavailable');
  await expect(page.locator('#list-lv .word-card').first()).toBeVisible();
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#site-account')).toHaveAttribute('data-auth-status', 'unavailable');
  await expect(page.locator('#site-sign-in')).toBeEnabled();
  await expect(page.locator('#list-lv .word-card').first()).toBeVisible();
});

// Only a Latvian site asks for the language of the word translations.
test.describe('with the site in Latvian', () => {
  test.use({ locale: 'lv-LV' });

  test('Darbības Vārdi restores a partial board across devices and keeps legacy guest stats apart', async ({
    page,
    context,
    browser,
    baseURL,
  }, testInfo) => {
    const owner = `extid:${'a'.repeat(64)}`;
    let record = null;
    let writes = 0;
    async function connectDevice(device) {
      await configureDiscovery(device, issuerHost, 'success');
      await device.route('**/api/authSession', (route) =>
        route.fulfill({ json: { userId: owner } }),
      );
      await device.route('**/api/getProgress?gameId=darbibas-vards', (route) =>
        route.fulfill({
          body: JSON.stringify(record),
          contentType: 'application/json',
        }),
      );
      await device.route('**/api/saveProgress', (route) => {
        const body = route.request().postDataJSON();
        expect(body.gameId).toBe('darbibas-vards');
        expect(body.expectedRevision).toBe(record?.revision ?? 0);
        record = {
          userId: owner,
          gameId: body.gameId,
          revision: body.expectedRevision + 1,
          data: body.data,
        };
        writes++;
        return route.fulfill({ json: { ok: true, item: record } });
      });
    }
    async function signIn(devicePage) {
      await devicePage.locator('#site-sign-in').click();
      await expect(devicePage.locator('#dv-sync-status')).toHaveText(/tavā kontā/);
    }
    async function pair(devicePage, left, right) {
      await devicePage.locator(`#list-lv [data-key="${left}"]`).press('Enter');
      await devicePage.locator(`#list-tr [data-key="${right}"]`).press('Enter');
    }

    await connectDevice(context);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem(
        'dv_stats',
        JSON.stringify({
          'legacy|example': { correct: 7, incorrect: 0, lastSeen: 1000 },
        }),
      );
    });
    await page.goto('/darbibas-vards.html');
    await expect(page.locator('#dv-learning-summary')).toContainText('Atbildes: 7');
    await expect(page.locator('#dv-coverage')).toContainText('0 no');
    await signIn(page);
    await expect(page.locator('#dv-learning-summary')).toContainText('Atbildes: 0');
    await inPanel(page, async () => {
      await page.locator('#count-select').selectOption('6');
      await page.locator('label[for="mode-locked-set"]').click();
    });
    await pair(page, 0, 1);
    await pair(page, 0, 0);
    await inPanel(page, () => page.locator('#language-select').selectOption('ru'));
    await expect(page.locator('#dv-sync-status')).toHaveText('Progress saglabāts tavā kontā.');
    await expect(page.locator('#dv-learning-summary')).toContainText(
      'Atbildes: 2 · precizitāte: 50% · trenētie vārdi: 1',
    );
    await expect(page.locator('#list-lv [data-key="0"]')).toHaveAttribute('aria-disabled', 'true');
    const saved = structuredClone(record.data);
    expect(saved.lockedSet.cursor).toBe(6);
    const savesBeforeRestore = writes;
    const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    try {
      await connectDevice(device);
      const second = await device.newPage();
      await second.goto('/darbibas-vards.html');
      await signIn(second);
      await expect(second.locator('#mode-locked-set')).toBeChecked();
      await expect(second.locator('#language-select')).toHaveValue('ru');
      await expect(second.locator('#count-select')).toHaveValue('6');
      await expect(second.locator('#score')).toHaveText('1/6');
      await expect(second.locator('#mistakes')).toHaveText('1');
      await expect(second.locator('#list-tr [data-key="0"]')).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      const current = await second.evaluate(() => JSON.parse(window.render_game_to_text()));
      expect(current.currentBoard).toEqual(saved.currentBoard);
      expect(current.lockedSet).toEqual(saved.lockedSet);
      await second.reload();
      await expect(second.locator('#score')).toHaveText('1/6');
      await expect(second.locator('#mistakes')).toHaveText('1');
      expect(writes).toBe(savesBeforeRestore);
      await second.locator('#score').scrollIntoViewIfNeeded();
      await second.screenshot({ path: testInfo.outputPath('restored-matching-board.png') });
      await pair(second, 1, 1);
      await expect(second.locator('#dv-sync-status')).toHaveText('Progress saglabāts tavā kontā.');
      expect(record.data.currentBoard.matchedIds).toHaveLength(2);

      // Other fixed words reach the account without touching its results.
      const { stats } = structuredClone(record.data);
      await openPanel(second);
      await second.locator('#btn-new').click();
      await expect(second.locator('#score')).toHaveText('0/6');
      await expect
        .poll(() => record.data.lockedSet.order.filter((id) => saved.lockedSet.order.includes(id)))
        .toEqual([]);
      expect(record.data.lockedSet.order).toHaveLength(10);
      expect(record.data.stats).toEqual(stats);
    } finally {
      await device.close();
    }
    await page.locator('#site-sign-out').click();
    await expect(page.locator('#dv-learning-summary')).toContainText('Atbildes: 7');
    expect(errors).toEqual([]);
  });
});

test('My Progress shows read-only guest history and fits a phone in all three languages', async ({
  page,
  context,
}, testInfo) => {
  await configureDiscovery(context, issuerHost, 'success');
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:word-quest:v2:guest',
      JSON.stringify({ xp: 17, totalCorrect: 3, totalWrong: 1 }),
    );
    localStorage.setItem(
      'dv_stats',
      JSON.stringify({ 'būt|to be': { correct: 5, incorrect: 0, lastSeen: 1735689600000 } }),
    );
    localStorage.setItem(
      `llb1:progress:v1:word-quest:extid:${'a'.repeat(64)}`,
      JSON.stringify({ data: { xp: 999 }, revision: 1, pending: false }),
    );
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-progress.html');
  await expect(page.locator('#progress-notice')).toContainText('playing as a guest');
  const quest = page.getByRole('article', { name: 'Word Quest' });
  await expect(quest.getByText('75%', { exact: true })).toBeVisible();
  await expect(quest.getByText('17', { exact: true })).toBeVisible();
  await expect(quest.getByText('999', { exact: true })).toHaveCount(0);
  await expect(quest.getByRole('link', { name: 'Continue Word Quest' })).toHaveAttribute(
    'href',
    'word-quest.html',
  );
  const verbs = page.getByRole('article', { name: 'Darbības Vārdi', exact: true });
  await expect(verbs.getByText('100%', { exact: true })).toBeVisible();
  await expect(verbs.getByText('1 of 313')).toBeVisible();
  await expect(page.locator('.progress-catalogue')).toBeHidden();
  expect(
    await page.evaluate(() => [
      localStorage.getItem('llb1:progress:v1:word-quest:guest'),
      localStorage.getItem('llb1:progress:v1:darbibas-vards:guest'),
    ]),
  ).toEqual([null, null]);
  await page.screenshot({ path: testInfo.outputPath('my-progress-mobile.png') });
  for (const [code, title] of [
    ['lv', 'Mans progress'],
    ['ru', 'Мой прогресс'],
    ['en', 'My Progress'],
  ]) {
    await page.locator('#menu-toggle').click();
    await page.locator(`[data-site-language="${code}"]`).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await expect(quest.getByText('17', { exact: true })).toBeVisible();
  await context.setOffline(true);
  await expect(page.locator('#progress-notice')).toContainText('offline');
  await expect(quest.getByText('17', { exact: true })).toBeVisible();
});

test('My Progress loads account summaries, retries partial results and clears them on cross-tab logout', async ({
  page,
  context,
}, testInfo) => {
  await configureDiscovery(context, issuerHost, 'success');
  const owner = `extid:${'a'.repeat(64)}`;
  await context.route('**/api/authSession', (route) => route.fulfill({ json: { userId: owner } }));
  let matchingStatus = 'unavailable';
  let delaySummary = false;
  let finishSummary;
  let summaryStarted;
  const delayedSummary = new Promise((resolve) => (finishSummary = resolve));
  const receivedSummary = new Promise((resolve) => (summaryStarted = resolve));
  await context.route('**/api/getProgressSummary', async (route) => {
    if (delaySummary) {
      summaryStarted();
      await delayedSummary;
    }
    await route
      .fulfill({
        json: {
          userId: owner,
          exercises: EXERCISES.map(({ id, tracking }) => {
            const status =
              id === 'word-quest'
                ? 'saved'
                : id === 'darbibas-vards'
                  ? matchingStatus
                  : tracking === 'cloud'
                    ? 'not-started'
                    : 'not-connected';
            const summary =
              id === 'word-quest'
                ? {
                    xp: 83,
                    bestStreak: 8,
                    attempts: 10,
                    correct: 8,
                    accuracy: 80,
                    completion: { completed: 3, total: 49 },
                  }
                : {
                    attempts: 12,
                    correct: 9,
                    accuracy: 75,
                    coverage: { practised: 6, total: 313 },
                    wordsPractised: 6,
                  };
            return { gameId: id, tracking, status, summary: status === 'saved' ? summary : null };
          }),
        },
      })
      .catch((error) => {
        if (!delaySummary) throw error;
      });
  });
  await page.goto('/index.html');
  const dashboard = await context.newPage();
  await dashboard.goto('/my-progress.html');
  await expect(dashboard.getByRole('link', { name: 'Start Word Quest' })).toBeVisible();
  await page.locator('#site-sign-in').click();
  const quest = dashboard.getByRole('article', { name: 'Word Quest' });
  const verbs = dashboard.getByRole('article', { name: 'Darbības Vārdi', exact: true });
  await expect(quest.getByText('83', { exact: true })).toBeVisible();
  await expect(quest.getByText('3 of 49')).toBeVisible();
  await expect(page.locator('#continueList a[href="word-quest.html"]')).toBeVisible();
  await expect(verbs.getByText('Progress unavailable')).toBeVisible();
  const retry = dashboard.getByRole('button', { name: 'Try again' });
  matchingStatus = 'not-started';
  await retry.click();
  await expect(verbs.getByRole('link', { name: 'Start Darbības Vārdi' })).toBeVisible();
  await expect(retry).toBeHidden();
  matchingStatus = 'saved';
  await dashboard.reload();
  await expect(verbs.getByText('6 of 313')).toBeVisible();
  await expect(verbs.getByText('75%', { exact: true })).toBeVisible();
  await dashboard.screenshot({ path: testInfo.outputPath('my-progress-account.png') });

  await dashboard.evaluate((userId) => {
    localStorage.setItem(
      `llb1:progress:v1:word-quest:${userId}`,
      JSON.stringify({ data: { xp: 62 }, revision: 1, pending: false }),
    );
    localStorage.setItem('llb1:word-quest:v2:guest', JSON.stringify({ xp: 16 }));
  }, owner);
  await context.setOffline(true);
  await expect(quest.getByText('Account copy on this browser')).toBeVisible();
  await expect(quest.getByText('62', { exact: true })).toBeVisible();
  await expect(quest.getByText('16', { exact: true })).toHaveCount(0);
  await expect(verbs.getByText('Progress unavailable')).toBeVisible();

  delaySummary = true;
  try {
    await context.setOffline(false);
    await receivedSummary;
    await page.locator('#site-sign-out').click();
    await expect(quest.getByText('16', { exact: true })).toBeVisible();
  } finally {
    finishSummary();
  }
  await expect(page.locator('#continue')).toBeHidden();
  await expect(quest.getByText('83', { exact: true })).toHaveCount(0);
  await expect(verbs.getByText('6 of 313')).toHaveCount(0);
});

function exerciseProgressFixture(gameId, adapter, itemIds) {
  const userId = `extid:${'a'.repeat(64)}`;
  let record = null;
  const saves = [];

  async function connectDevice(device) {
    await configureDiscovery(device, issuerHost, 'success');
    await device.route('**/api/authSession', (route) => route.fulfill({ json: { userId } }));
    await device.route(`**/api/getProgress?gameId=${gameId}`, (route) =>
      route.fulfill({ body: JSON.stringify(record), contentType: 'application/json' }),
    );
    await device.route('**/api/saveProgress', (route) => {
      const body = route.request().postDataJSON();
      expect(body.gameId).toBe(gameId);
      expect(body.expectedRevision).toBe(record?.revision ?? 0);
      expect(adapter.validate(body.data)).toBeNull();
      record = { userId, gameId, revision: body.expectedRevision + 1, data: body.data };
      saves.push(record);
      return route.fulfill({ json: { ok: true, item: record } });
    });
    await device.route('**/api/getProgressSummary', (route) =>
      route.fulfill({
        json: {
          userId,
          exercises: EXERCISES.map(({ id, tracking }) => ({
            gameId: id,
            tracking,
            status:
              id === gameId && record
                ? 'saved'
                : tracking === 'cloud'
                  ? 'not-started'
                  : 'not-connected',
            summary: id === gameId && record ? adapter.summarize(record.data, { itemIds }) : null,
          })),
        },
      }),
    );
  }

  return { connectDevice, saves };
}

// Only a Latvian site asks for the language of the word translations.
test.describe('with the site in Latvian', () => {
  test.use({ locale: 'lv-LV' });

  test('Darbības Vārdi V2 resumes the next unanswered verb across browsers', async ({
    page,
    context,
    browser,
    baseURL,
  }, testInfo) => {
    const words = JSON.parse(
      await readFile(new URL('../data/words.json', import.meta.url), 'utf8'),
    );
    const verbs = normalizeVerbs(words);
    const itemIds = verbs.map(({ id }) => id);
    const { connectDevice, saves } = exerciseProgressFixture(
      'darbibas-vardi-v2',
      darbibasVardiV2Progress,
      itemIds,
    );
    await connectDevice(context);
    await page.addInitScript(() => {
      localStorage.setItem(
        'llb1:progress',
        JSON.stringify({
          games: { 'darbibas-vardi-v2': { data: { xp: 140, language: 'en' } } },
        }),
      );
    });
    await page.goto('/darbibas-vardi-v2.html');
    await expect(page.locator('#dv2-xp')).toHaveText('140');
    await page.locator('#site-sign-in').click();
    await expect(page.locator('#dv2-sync-status')).toContainText('tavā kontā');
    await expect(page.locator('#dv2-xp')).toHaveText('0');
    await inPanel(page, () => page.locator('[data-language="ru"]').click());
    await page.locator('#dv2-start').click();
    const { verbId } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    const toLatvian = (await page.locator('#dv2-prompt-label').textContent()).startsWith('Kurš');
    const verb = verbs.find((entry) => entry.id === verbId);
    const answer = toLatvian ? verb.lv : getTranslation(verb, 'ru');
    await page.locator('#dv2-options').getByText(answer, { exact: true }).click();
    await expect(page.locator('#dv2-feedback-title')).toHaveText('Pareizi!');
    await expect(page.locator('#dv2-sync-status')).toHaveText('Progress saglabāts tavā kontā.');
    const saved = structuredClone(saves.at(-1).data);
    expect(saved.checkpoint.answered).toBe(1);
    expect(saved.xp).toBe(10);
    expect(Object.values(saved.records)).toHaveLength(1);
    const next = verbs.find(({ id }) => id === saved.checkpoint.queue[0]);
    const savesBeforeRestore = saves.length;

    const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    try {
      await connectDevice(device);
      const second = await device.newPage();
      await second.goto('/my-progress.html');
      await second.locator('#site-sign-in').click();
      const card = second.getByRole('article', { name: 'Darbības Vārdi V2' });
      await expect(card.getByText(`0 no ${itemIds.length}`)).toBeVisible();
      await expect(card.getByText('100%', { exact: true })).toBeVisible();
      await card.getByRole('link', { name: 'Turpināt: Darbības Vārdi V2' }).click();
      await expect(second.locator('[data-language="ru"]')).toHaveAttribute('aria-pressed', 'true');
      await expect(second.locator('#dv2-start')).toHaveText('Turpināt treniņu');
      await second.locator('#dv2-start').click();
      await expect(second.locator('#dv2-progress-text')).toHaveText('1/10');
      const restored = await second.evaluate(() => JSON.parse(window.render_game_to_text()));
      expect(restored.verbId).toBe(next.id);
      expect(saves).toHaveLength(savesBeforeRestore);
      await second.screenshot({ path: testInfo.outputPath('restored-v2-checkpoint.png') });
      await second.locator('#site-sign-out').click();
      await expect(second.locator('#dv2-xp')).toHaveText('0');
      await expect(second.locator('#dv2-start')).toHaveText('Sākt treniņu');
    } finally {
      await device.close();
    }

    await page.locator('#site-sign-out').click();
    await expect(page.locator('#dv2-xp')).toHaveText('140');
    await expect(page.locator('#dv2-start')).toHaveText('Sākt treniņu');
    await expect(page.locator('[data-language="en"]')).toHaveAttribute('aria-pressed', 'true');
  });
});

test('Form Factory v3 restores its deck, next form, XP and scheduled retry in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const dataset = JSON.parse(
    await readFile(new URL('../data/form-factory/items.json', import.meta.url), 'utf8'),
  );
  const ids = normalizeItems(dataset).map(({ id }) => id);
  const { connectDevice, saves } = exerciseProgressFixture(
    'form-factory-v3',
    formFactoryV3Progress,
    ids,
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        games: { 'form-factory-v3': { data: { xp: 240, deckId: 'reflexive' } } },
      }),
    );
  });
  const readRound = (gamePage) => gamePage.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.goto('/form-factory-v3.html');
  await expect(page.locator('#ffv3-xp')).toHaveText('240');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#ffv3-sync-status')).toContainText('to your account');
  await expect(page.locator('#ffv3-xp')).toHaveText('0');
  await page.locator('[data-deck="reflexive"]').click();
  const first = (await readRound(page)).prompt;
  await page.locator('#ffv3-options').getByText(first.answer, { exact: true }).click();
  await expect(page.locator('#ffv3-score')).toHaveText('10');
  await page.locator('#ffv3-next').click();
  const missed = (await readRound(page)).prompt;
  const wrongAnswer = missed.options.find((option) => option !== missed.answer);
  await page.locator('#ffv3-options').getByText(wrongAnswer, { exact: true }).click();
  await expect.poll(() => saves.at(-1)?.data.checkpoint.answered).toBe(2);

  const checkpoint = saves.at(-1).data.checkpoint;
  expect(checkpoint.retried).toEqual([missed.itemId]);
  expect(checkpoint.queue.at(-1)).toBe(missed.itemId);
  const writes = saves.length;
  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Form Factory v3', exact: true });
    await expect(card.getByText('Forms mastered')).toBeVisible();
    await expect(card.getByText(`0 of ${ids.length}`)).toBeVisible();
    await expect(card.getByText('50%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Form Factory v3' }).click();
    await expect(second.locator('#ffv3-resume')).toContainText('Reflexive');
    await second.locator('#ffv3-resume').click();
    const restored = await readRound(second);
    expect(restored.deck).toBe('reflexive');
    expect(restored.prompt.itemId).toBe(checkpoint.queue[0]);
    expect(restored.round.answered).toBe(2);
    expect(restored.score.xp).toBe(10);
    expect(saves).toHaveLength(writes);
    await second.screenshot({ path: testInfo.outputPath('restored-form-factory-v3.png') });
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#ffv3-xp')).toHaveText('240');
  await expect(page.locator('#ffv3-resume')).toBeHidden();
});

test('Sentence Surgery restores an unfinished repair and advances a solved repair across browsers', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const raw = JSON.parse(
    await readFile(
      new URL('../sentence_surgery_pack/sentence_surgery_passive_dataset.json', import.meta.url),
      'utf8',
    ),
  );
  const { items } = normalizeSentenceSurgeryDataset(raw);
  const { connectDevice, saves } = exerciseProgressFixture(
    'sentence-surgery-passive',
    sentenceSurgeryProgress,
    items.map(({ id }) => id),
  );
  const readGame = (gamePage) => gamePage.evaluate(() => JSON.parse(window.render_game_to_text()));
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem('llb1:app-state', JSON.stringify({ schemaVersion: 1, language: 'en' }));
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        games: { 'sentence-surgery-passive': { data: { totalAttempts: 4, correctCount: 2 } } },
      }),
    );
  });
  await page.goto('/sentence-surgery-passive.html');
  await expect.poll(async () => (await readGame(page)).progress?.attempts).toBe(4);
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#sspv-sync-status')).toContainText('to your account');
  await expect.poll(async () => (await readGame(page)).progress?.attempts).toBe(0);
  await page.locator('#sspv-settingsOpen').click();
  await page.locator('#sspv-mode').selectOption('sequential');
  await page.locator('#sspv-applySettings').click();
  const first = (await readGame(page)).round;
  const wrong = first.choices.find(({ token }) => token !== first.targetToken).token;
  await page.locator('#sspv-choices').getByText(wrong, { exact: true }).click();
  await expect.poll(() => saves.at(-1)?.data.totalAttempts).toBe(1);
  const saved = saves.at(-1).data;
  expect(saved.checkpoint.wrongChoices).toEqual([wrong]);
  expect(saved.checkpoint.remainingIds[0]).toBe(first.id);

  const device = await browser.newContext({ baseURL, locale: 'en-US', serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Sentence Surgery — Ciešamā kārta' });
    await expect(card.getByText('Sentences repaired')).toBeVisible();
    await expect(card.getByText(`0 of ${items.length}`)).toBeVisible();
    const writes = saves.length;
    await card.getByRole('link', { name: 'Continue Sentence Surgery — Ciešamā kārta' }).click();
    await expect(second.locator('#sspv-choices').getByText(wrong, { exact: true })).toBeDisabled();
    const restored = await readGame(second);
    expect(restored).toMatchObject({
      order: 'sequential',
      progress: { attempts: 1, correct: 0 },
      round: { id: first.id, hintUsed: true },
    });
    expect(saves).toHaveLength(writes);
    await second.screenshot({ path: testInfo.outputPath('restored-sentence-surgery.png') });
    await second
      .locator('#sspv-choices')
      .getByText(restored.round.targetToken, { exact: true })
      .click();
    await expect.poll(() => saves.at(-1)?.data.correctCount).toBe(1);
    expect(saves.at(-1).data.completedItemIds).toEqual([first.id]);
    await second.reload();
    await expect
      .poll(async () => (await readGame(second)).round?.id)
      .toBe(saved.checkpoint.remainingIds[1]);
    expect((await readGame(second)).progress).toMatchObject({
      attempts: 2,
      correct: 1,
      completed: 1,
    });
  } finally {
    await device.close();
  }
  await Promise.all([
    page.waitForURL('**/auth-probe.html', { waitUntil: 'commit' }),
    page.locator('#site-sign-out').click(),
  ]);
  await page.waitForURL('**/sentence-surgery-passive.html');
  await page.waitForFunction(() => typeof window.render_game_to_text === 'function');
  await expect.poll(async () => (await readGame(page)).progress?.attempts).toBe(4);
});

test('Tirgus diena shows the best trip of an account in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture('market-day', marketDayProgress, []);
  await connectDevice(context);
  await page.goto('/market-day.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#md-sync-status')).toContainText('to your account');
  await page.locator('#md-start').click();
  while (await page.locator('#md-choices').isVisible()) {
    await page.locator('#md-choices [data-correct="true"]').click();
    await page.locator('#md-next').click();
  }
  await expect.poll(() => saves.at(-1)?.data.bestScore).toBe(180);
  expect(Object.keys(saves.at(-1).data.stats)).toHaveLength(5);

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Tirgus diena' });
    await expect(card.getByText('180', { exact: true })).toBeVisible();
    await expect(card.getByText('100%', { exact: true })).toBeVisible();
  } finally {
    await device.close();
  }
});

test('Ledus iet! saves a crossing to the account and shows it on My Progress', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture('ledus-iet', ledusIetProgress, []);
  await connectDevice(context);
  await page.goto('/ledus-iet.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#li-sync-status')).toContainText('to your account');
  await page.locator('[data-river="daugava"]').click();
  for (let jump = 0; jump < 8; jump += 1) {
    await page.locator('#li-floes [data-correct="true"]').click();
    await page.locator('#li-next').click();
  }
  await expect.poll(() => saves.at(-1)?.data.bestScore).toBe(100);
  expect(Object.keys(saves.at(-1).data.stats)).toHaveLength(8);
  await page.goto('/my-progress.html');
  const card = page.getByRole('article', { name: 'Ledus iet!' });
  await expect(card.getByText('100', { exact: true })).toBeVisible();
});

test('Zvans par sludinājumu saves a round to the account and shows it on My Progress', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture('phone-call', phoneCallProgress, []);
  await connectDevice(context);
  await page.goto('/phone-call.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#pc-sync-status')).toContainText('to your account');
  await page.locator('[data-level="help"]').click();
  for (let question = 0; question < 8; question += 1) await askRight(page);
  await expect.poll(() => saves.at(-1)?.data.bestScore).toBe(120);
  expect(Object.keys(saves.at(-1).data.stats)).toHaveLength(8);
  await page.goto('/my-progress.html');
  const card = page.getByRole('article', { name: 'Zvans par sludinājumu' });
  await expect(card.getByText('120', { exact: true })).toBeVisible();
});

test('Kaķis pazudis saves a search to the account and shows it on My Progress', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture('cat-missing', catMissingProgress, []);
  await connectDevice(context);
  await page.goto('/cat-missing.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cm-sync-status')).toContainText('to your account');
  await page.locator('[data-level="help"]').click();
  for (let message = 0; message < 4; message += 1) await markRight(page);
  await findCat(page);
  await expect.poll(() => saves.at(-1)?.data.bestScore).toBe(100);
  expect(Object.keys(saves.at(-1).data.stats)).toHaveLength(8);
  await page.goto('/my-progress.html');
  const card = page.getByRole('article', { name: 'Kaķis pazudis' });
  await expect(card.getByText('100', { exact: true })).toBeVisible();
});

test('Jau izdarīts! saves a round to the account and shows it on My Progress', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture('already-done', alreadyDoneProgress, []);
  await connectDevice(context);
  await page.goto('/already-done.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#ad-sync-status')).toContainText('to your account');
  await page.locator('[data-topic="mixed"]').click();
  for (let sentence = 0; sentence < 10; sentence += 1) await answerRight(page);
  await expect.poll(() => saves.at(-1)?.data.bestScore).toBe(100);
  expect(Object.keys(saves.at(-1).data.stats)).toHaveLength(10);
  await page.goto('/my-progress.html');
  const card = page.getByRole('article', { name: 'Jau izdarīts!' });
  await expect(card.getByText('100', { exact: true }).first()).toBeVisible();
});

test('Dienas atkārtojums asks what the account missed on another device, not what a guest did', async ({
  page,
  context,
}) => {
  const gameId = 'daily-review';
  const { connectDevice, saves } = exerciseProgressFixture(gameId, dailyReviewProgress, []);
  const missed = (id) => ({
    ...darbibasVardsProgress.createDefault(),
    stats: { [id]: { correct: 0, incorrect: 2, lastSeen: Date.now() - 86400000 } },
  });
  await connectDevice(context);
  await context.route('**/api/getProgress?gameId=darbibas-vards', (route) =>
    route.fulfill({
      json: {
        userId: `extid:${'a'.repeat(64)}`,
        gameId: 'darbibas-vards',
        revision: 4,
        data: missed('maksāt|to pay, to cost'),
      },
    }),
  );
  await page.addInitScript(
    (record) => localStorage.setItem('llb1:progress:v1:darbibas-vards:guest', record),
    JSON.stringify({ data: missed('mest|to throw, to cast'), revision: null, pending: false }),
  );
  const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.goto('/daily-review.html');
  await expect(page.locator('#dr-missed-count')).toHaveText('1');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#dr-sync-status')).toContainText('to your account');
  await expect(page.locator('#dr-missed-count')).toHaveText('1');
  await page.locator('#dr-start').click();
  const { queue } = await read();
  expect(queue).toHaveLength(10);
  expect(queue).toContain('verb:maksāt');
  for (let step = 0; step < 10; step += 1) {
    const { question } = await read();
    const right = question.options.indexOf(question.answer);
    await page.locator('#dr-choices button').nth(right).click();
    await page.locator('#dr-next').click();
  }
  await expect(page.locator('#dr-summary-right')).toHaveText('10/10');
  await expect.poll(() => Object.keys(saves.at(-1)?.data.records ?? {}).length).toBe(10);
  await expect.poll(() => saves.at(-1).data.checkpoint).toBeNull();
  await page.goto('/my-progress.html');
  const card = page.getByRole('article', { name: 'Dienas atkārtojums' });
  await expect(card.getByText('0 of 10')).toBeVisible();
});

test('Vārdu kartītes continue the round in a second browser and keep guest cards separate', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture('flash-cards', flashCardsProgress, []);
  const answer = async (tab, button) => {
    await tab.locator('#fc-flip').click();
    await tab.locator(button).click();
  };
  await connectDevice(context);
  await page.goto('/flash-cards.html');
  await page.locator('[data-deck="traits"]').click();
  await answer(page, '#fc-knew');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#fc-sync-status')).toContainText('to your account');
  await expect(page.locator('#fc-resume')).toBeHidden();

  await page.locator('[data-deck="verbs"]').click();
  await answer(page, '#fc-knew');
  await answer(page, '#fc-again');
  await expect.poll(() => saves.at(-1)?.data.checkpoint?.missed.length).toBe(1);
  const { checkpoint, records } = saves.at(-1).data;
  expect(Object.keys(records)).toHaveLength(2);

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Vārdu kartītes' });
    await expect(card.getByText('50%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Vārdu kartītes' }).click();
    await second.locator('#fc-resume').click();
    await expect(second.locator('#fc-known')).toHaveText('Known: 1 / 10');
    const { card: shown } = await second.evaluate(() => JSON.parse(window.render_game_to_text()));
    expect(shown).toBe(checkpoint.queue[0]);
  } finally {
    await device.close();
  }
  await signOutAndReturn(page);
  await page.locator('#fc-resume').click();
  await expect(page.locator('#fc-deck-name')).toHaveText('Character traits');
  await expect(page.locator('#fc-known')).toHaveText('Known: 1 / 10');
});

test('Līdzīgo formu treniņš resumes the task and keeps guest progress separate', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const raw = JSON.parse(
    await readFile(new URL(`../${SIMILAR_WORDS_DATA_PATH}`, import.meta.url), 'utf8'),
  );
  const tasks = buildTasks(normalizeSimilarWordData(raw));
  const { connectDevice, saves } = exerciseProgressFixture(
    'similar-word-groups',
    similarWordGroupsProgress,
    tasks.map(({ id }) => id),
  );
  const choose = (gamePage, choice) =>
    gamePage.locator('#swgChoiceArea').getByRole('button', { name: choice, exact: true });
  // The questions are mixed, so the page says which one it shows.
  const readTask = async () => {
    await expect(page.locator('#swgChoiceArea button').first()).toBeVisible();
    const { task } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    return tasks.find(({ id }) => id === task.id);
  };
  await connectDevice(context);
  await page.goto('/similar-word-groups.html');
  const guestTask = await readTask();
  await choose(page, guestTask.answer).click();
  await expect(page.locator('#swgScore')).toHaveText('Correct: 1');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#swgSyncStatus')).toContainText('to your account');
  await expect(page.locator('#swgScore')).toHaveText('Correct: 0');
  const first = await readTask();
  await choose(page, first.answer).click();
  await page.locator('#swgNext').click();
  const next = await readTask();
  const [wrong, otherWrong] = next.choices.filter((choice) => choice !== next.answer);
  await choose(page, wrong).click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(2);

  const checkpoint = saves.at(-1).data.checkpoint;
  expect(checkpoint).toEqual({
    taskId: next.id,
    wrongChoices: [wrong],
    outcome: null,
    seed: expect.any(Number),
  });
  const writes = saves.length;
  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Līdzīgo formu treniņš' });
    await expect(card.getByText('Tasks completed')).toBeVisible();
    await expect(card.getByText(`1 of ${tasks.length}`)).toBeVisible();
    await expect(card.getByText('50%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Līdzīgo formu treniņš' }).click();
    await expect(second.locator('#swgPrompt')).toHaveText(next.meaning.en);
    await expect(choose(second, wrong)).toBeDisabled();
    const meaningOf = (word) =>
      tasks.find(({ answer, groupId }) => answer === word && groupId === next.groupId).explanation
        .en;
    await expect(second.locator('#swgExplanation')).toHaveText(meaningOf(wrong));
    await expect(second.locator('#swgFeedback')).toHaveText('Try again.');
    await expect(second.locator('#swgScore')).toHaveText('Correct: 1');
    expect(saves).toHaveLength(writes);
    await second.locator('#swgChoiceArea').scrollIntoViewIfNeeded();
    await second.screenshot({ path: testInfo.outputPath('restored-similar-words.png') });

    await choose(second, otherWrong).click();
    await expect(second.locator('#swgFeedback')).toHaveText('Here is the answer.');
    await expect.poll(() => saves.at(-1)?.data.checkpoint.outcome).toBe('revealed');
    await second.reload();
    await expect(second.locator('#swgFeedback')).toHaveText('Here is the answer.');
    await expect(second.locator('#swgExplanation')).toHaveText(
      `${meaningOf(otherWrong)} ${next.explanation.en}`,
    );
    await openPanel(second);
    await second.locator('#swgRestart').click();
    await expect(second.locator('#swgScore')).toHaveText('Correct: 0');
    await expect.poll(() => saves.at(-1)?.data.roundScore).toBe(0);
    expect(saves.at(-1).data).toMatchObject({
      completedItemIds: [first.id, next.id],
      attempts: 3,
      correct: 1,
    });
  } finally {
    await device.close();
  }
  await signOutAndReturn(page);
  await expect(page.locator('#swgPrompt')).toHaveText(guestTask.meaning.en);
  await expect(page.locator('#swgFeedback')).toHaveText('Correct!');
  const guest = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(guest).toMatchObject({ attempts: 1, correct: 1, completed: 1 });
});

test('Nākt ar priedēkļiem restores a sentence-builder draft and keeps guest answers separate', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const raw = JSON.parse(
    await readFile(new URL(`../${PREFIXED_VERB_ITEMS_PATH}`, import.meta.url), 'utf8'),
  );
  const items = normalizePrefixedVerbItems(raw);
  const builderIndex = items.findIndex(({ type }) => type === 'sentence_builder');
  const builder = items[builderIndex];
  const { connectDevice, saves } = exerciseProgressFixture(
    'prefixed-coming-verbs',
    prefixedComingVerbsProgress,
    items.map(({ id }) => id),
  );
  const choose = (gamePage, choice) =>
    gamePage.locator('#pcvChoiceArea').getByRole('button', { name: choice, exact: true });
  const chunk = (gamePage, word) =>
    gamePage.locator('#pcvChunkBank').getByRole('button', { name: word, exact: true });
  await connectDevice(context);
  await page.goto('/prefixed-coming-verbs.html');
  await choose(page, items[0].answer).click();
  await expect(page.locator('#pcvScore')).toHaveText('Correct: 1');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#pcvSyncStatus')).toContainText('to your account');
  await expect(page.locator('#pcvScore')).toHaveText('Correct: 0');
  for (const item of items.slice(0, builderIndex)) {
    await choose(page, item.answer).click();
    await page.locator('#pcvNext').click();
  }
  await chunk(page, builder.chunks[0]).click();
  await page.locator('#pcvCheck').click();
  await expect(page.locator('#pcvFeedback')).toHaveText('Try again.');
  await chunk(page, builder.chunks[1]).click();
  await expect.poll(() => saves.at(-1)?.data.checkpoint.chunkIndexes).toEqual([0, 1]);
  expect(saves.at(-1).data).toMatchObject({
    attempts: builderIndex + 1,
    correct: builderIndex,
    checkpoint: { taskId: builder.id, wrongAttempts: 1, outcome: null },
  });

  const writes = saves.length;
  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Nākt ar priedēkļiem' });
    await expect(card.getByText('Tasks completed')).toBeVisible();
    await expect(card.getByText(`${builderIndex} of ${items.length}`)).toBeVisible();
    await card.getByRole('link', { name: 'Continue Nākt ar priedēkļiem' }).click();
    await expect(second.locator('#pcvProgress')).toHaveText(
      `Task ${builderIndex + 1} / ${items.length}`,
    );
    await expect(second.locator('.pcv-selected__sentence')).toHaveText(
      builder.chunks.slice(0, 2).join(' '),
    );
    await expect(chunk(second, builder.chunks[0])).toBeDisabled();
    await expect(second.locator('#pcvFeedback')).toHaveText('Try again.');
    expect(saves).toHaveLength(writes);
    await second.locator('#pcvBuilderArea').scrollIntoViewIfNeeded();
    await second.screenshot({ path: testInfo.outputPath('restored-prefixed-coming-verbs.png') });

    for (const word of builder.chunks.slice(2)) await chunk(second, word).click();
    await second.locator('#pcvCheck').click();
    await expect(second.locator('#pcvFeedback')).toHaveText('Correct!');
    await expect.poll(() => saves.at(-1)?.data.correct).toBe(builderIndex + 1);
    expect(saves.at(-1).data.attempts).toBe(builderIndex + 2);
    await openPanel(second);
    await second.locator('#pcvRestart').click();
    await expect.poll(() => saves.at(-1)?.data.roundScore).toBe(0);
    expect(saves.at(-1).data.completedItemIds).toHaveLength(builderIndex + 1);
  } finally {
    await device.close();
  }
  await Promise.all([
    page.waitForURL('**/auth-probe.html', { waitUntil: 'commit' }),
    page.locator('#site-sign-out').click(),
  ]);
  await page.waitForURL('**/prefixed-coming-verbs.html');
  await expect(page.locator('#pcvScore')).toHaveText('Correct: 1');
  await expect(page.locator('#pcvFeedback')).toHaveText('Correct!');
  const guest = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  expect(guest).toMatchObject({ attempts: 1, correct: 1, completed: 1 });
});

test('Conjugation Sprint syncs results and settings without resuming an old timer', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  const readSprint = (gamePage) =>
    gamePage.evaluate(() => JSON.parse(window.render_game_to_text()));
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        games: {
          'conjugation-sprint': {
            data: { bestScore: 42, bestStreak: 8, preferredPaceMode: 'untimed' },
          },
        },
      }),
    );
  });
  await page.goto('/conjugation-sprint.html');
  await expect(page.locator('#best')).toHaveText('Best 42 · streak 8');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cs-sync-status')).toContainText('to your account');
  await expect(page.locator('#best')).toHaveText('Best 0 · streak 0');
  await expect(page.locator('#choices button').first()).toBeEnabled();

  const { prompt } = await readSprint(page);
  await page.locator('#choices').getByText(prompt.answer, { exact: true }).click();
  await expect(page.locator('#score')).toHaveText('Score: 2');
  await expect(page.locator('#round')).toHaveText('Round 2/20');
  await page.locator('#skip').click();
  await page.locator('#next').click();
  await expect(page.locator('#round')).toHaveText('Round 3/20');
  await inPanel(page, async () => {
    await page.locator('#tenseFilter').selectOption('past');
    await page.locator('#paceMode').selectOption('timed');
  });
  await expect.poll(() => saves.at(-1)?.data.paceMode).toBe('timed');
  expect(saves.at(-1).data).toMatchObject({
    paceMode: 'timed',
    tenseMode: 'past',
    attempts: 1,
    correct: 1,
    bestScore: 2,
    bestStreak: 1,
  });
  const writes = saves.length;
  await page.locator('#startTimed').click();
  await expect(page.locator('#timer')).toContainText('Time: ');

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Conjugation Sprint' });
    await expect(card.getByText('Best score')).toBeVisible();
    await expect(card.getByText('100%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Conjugation Sprint' }).click();
    await expect(second.locator('#timer')).toHaveText('Ready: 8.0 s');
    await expect(second.locator('#paceMode')).toHaveValue('timed');
    await expect(second.locator('#tenseFilter')).toHaveValue('past');
    await expect(second.locator('#round')).toHaveText('Round 1/20');
    await expect(second.locator('#score')).toHaveText('Score: 0');
    await expect(second.locator('#best')).toHaveText('Best 2 · streak 1');
    await expect(second.locator('#choices button').first()).toBeDisabled();
    expect((await readSprint(second)).prompt.tense).toBe('past');
    expect(saves).toHaveLength(writes);
    await second.locator('#game').scrollIntoViewIfNeeded();
    await second.screenshot({ path: testInfo.outputPath('restored-conjugation-sprint.png') });
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#best')).toHaveText('Best 42 · streak 8');
  await expect(page.locator('#timer')).toBeHidden();
  await expect(page.locator('#round')).toHaveText('Round 1/20');
});

test('original Form Factory resumes the next form with the saved mode and round score', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'form-factory',
    formFactoryProgress,
    undefined,
  );
  const readGame = (gamePage) => gamePage.evaluate(() => JSON.parse(window.render_game_to_text()));
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        games: { 'form-factory': { data: { bestScore: 10, bestStreak: 6 } } },
      }),
    );
  });
  await page.goto('/form-factory.html');
  await expect(page.locator('#ff-best')).toContainText('Best score: 10');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#ff-sync-status')).toContainText('to your account');
  await expect(page.locator('#ff-best')).toContainText('Best score: 0');
  await inPanel(page, () => page.locator('label[for="ff-mode-build"]').click());
  await expect.poll(() => saves.at(-1)?.data.mode).toBe('build');
  expect(saves.at(-1).data.lastPlayedAt).toBeNull();
  const { prompt } = await readGame(page);
  await page.locator('#ff-answer-input').fill(prompt.answer);
  await page.locator('#ff-check-build').click();
  await expect(page.locator('#ff-feedback')).toContainText('Correct!');
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  expect(saves.at(-1).data.round).toMatchObject({ answered: 1, correct: 1, streak: 1 });
  const nextId = saves.at(-1).data.round.itemIds[1];
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Form Factory', exact: true });
    await expect(card.getByText('Best score')).toBeVisible();
    await expect(card.getByText('100%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Form Factory', exact: true }).click();
    await expect(second.locator('#ff-progress')).toHaveText('2/12');
    await expect(second.locator('#ff-score')).toHaveText('1');
    await expect(second.locator('#ff-mode-build')).toBeChecked();
    await expect(second.locator('#ff-answer-input')).toHaveValue('');
    expect((await readGame(second)).prompt.id).toBe(nextId);
    expect(saves).toHaveLength(writes);
    await second.locator('#ff-build-target').scrollIntoViewIfNeeded();
    await second.screenshot({ path: testInfo.outputPath('restored-form-factory.png') });

    await second.locator('#ff-answer-input').fill('nepareiza atbilde');
    await second.locator('#ff-check-build').click();
    await expect.poll(() => saves.at(-1)?.data.attempts).toBe(2);
    await openPanel(second);
    await second.locator('#ff-restart').click();
    await expect.poll(() => saves.at(-1)?.data.round.answered).toBe(0);
    expect(saves.at(-1).data).toMatchObject({ attempts: 2, correct: 1, bestScore: 1 });
    await expect(second.locator('#ff-progress')).toHaveText('1/12');
    await expect(second.locator('#ff-score')).toHaveText('0');
  } finally {
    await device.close();
  }
  await Promise.all([
    page.waitForURL('**/auth-probe.html', { waitUntil: 'commit' }),
    page.locator('#site-sign-out').click(),
  ]);
  await page.waitForURL('**/form-factory.html');
  await expect(page.locator('#ff-best')).toContainText('Best score: 10');
  await expect(page.locator('#ff-mode-choice')).toBeChecked();
  await expect(page.locator('#ff-progress')).toHaveText('1/12');
});

test('Form Factory v2 restores results and the last deck, then starts a fresh round', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'form-factory-v2',
    formFactoryV2Progress,
    undefined,
  );
  const readGame = (gamePage) => gamePage.evaluate(() => JSON.parse(window.render_game_to_text()));
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({
        games: { 'form-factory-v2': { data: { bestScore: 9, bestStreak: 5 } } },
      }),
    );
  });
  await page.goto('/form-factory-v2.html');
  await expect(page.locator('#ffv2-start-best')).toContainText('Best score: 9');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#ffv2-sync-status')).toContainText('to your account');
  await expect(page.locator('#ffv2-start-best')).toContainText('Play your first round');
  await expect(page.locator('[data-last-deck]:visible')).toHaveCount(0);

  await page.locator('[data-deck="plural"]').click();
  await expect.poll(() => saves.at(-1)?.data.deck).toBe('plural');
  expect(saves.at(-1).data.lastPlayedAt).toBeNull();
  const { prompt } = await readGame(page);
  await page
    .locator('#ffv2-options')
    .getByRole('button', { name: prompt.answer, exact: true })
    .click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  await page.locator('#ffv2-next').click();
  await expect(page.locator('#ffv2-progress-text')).toHaveText(/^2\//);
  await expect(page.locator('#ffv2-sync-status')).toHaveText('Progress saved to your account.');
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const second = await device.newPage();
    await second.goto('/my-progress.html');
    await second.locator('#site-sign-in').click();
    const card = second.getByRole('article', { name: 'Form Factory v2', exact: true });
    await expect(card.getByText('Best score')).toBeVisible();
    await expect(card.getByText('100%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Form Factory v2', exact: true }).click();
    await expect(second.locator('#ffv2-start-best')).toHaveText('Best score: 1 · Best streak: 1');
    await expect(second.locator('[data-last-deck]:visible')).toHaveCount(1);
    await expect(second.locator('[data-deck="plural"] [data-last-deck]')).toBeVisible();
    expect(saves).toHaveLength(writes);
    await second.screenshot({ path: testInfo.outputPath('restored-form-factory-v2.png') });

    await second.locator('[data-deck="plural"]').click();
    await expect(second.locator('#ffv2-progress-text')).toHaveText(/^1\//);
    await expect(second.locator('#ffv2-score')).toHaveText('0');
    const { prompt: next } = await readGame(second);
    const wrongAnswer = second.locator(`#ffv2-options button:not([data-answer="${next.answer}"])`);
    await wrongAnswer.first().click();
    await expect.poll(() => saves.at(-1)?.data.attempts).toBe(2);
    expect(saves.at(-1).data).toMatchObject({ correct: 1, bestScore: 1, bestStreak: 1 });

    await second.locator('#ffv2-next').click();
    await openPanel(second);
    await second.locator('#ffv2-quit').click();
    await second.keyboard.press('1');
    expect((await readGame(second)).attempts).toBe(2);
  } finally {
    await device.close();
  }
  await Promise.all([
    page.waitForURL('**/auth-probe.html', { waitUntil: 'commit' }),
    page.locator('#site-sign-out').click(),
  ]);
  await page.waitForURL('**/form-factory-v2.html');
  await expect(page.locator('#ffv2-start-best')).toContainText('Best score: 9');
  await expect(page.locator('[data-last-deck]:visible')).toHaveCount(0);
});

test('Endings Builder restores its prompt, practice and strict setting in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'endings-builder',
    endingsBuilderProgress,
    [],
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'eb-progress-v1',
      JSON.stringify({ 'maja|NOM|SG': 4, 'zals|NOM|SG|M': 1 }),
    );
  });
  const readState = (gamePage) => gamePage.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.goto('/endings-builder.html');
  await expect(page.locator('[data-eb-practised]')).toHaveText('2');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#eb-sync-status')).toContainText('to your account');
  await expect(page.locator('[data-eb-practised]')).toHaveText('0');
  await expect(page.locator('[data-eb-start]')).toHaveText('Start practising');
  expect(saves).toHaveLength(0);

  await openPanel(page);
  await page.locator('[data-eb-strict]').click();
  await closePanel(page);
  await page.locator('[data-eb-start]').click();
  const first = await readState(page);
  await page.locator('#ebOptions').getByText(first.answer, { exact: true }).click();
  await page.locator('[data-eb-next]').click();
  const second = await readState(page);
  const wrong = second.endings.find((ending) => ending !== second.answer);
  await page.locator('#ebOptions').getByText(wrong, { exact: true }).click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(2);
  await expect(page.locator('#eb-sync-status')).toHaveText('Progress saved to your account.');
  const saved = structuredClone(saves.at(-1).data);
  expect(saved.strict).toBe(true);
  expect(saved.correct).toBe(1);
  expect(saved.checkpoint).toMatchObject({ roundNumber: 2, attempts: 2, correct: 1, streak: 0 });
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const card = other.getByRole('article', { name: 'Endings Builder' });
    await expect(card.getByText('50%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Endings Builder' }).click();
    await expect(other.locator('[data-eb-strict]')).toHaveAttribute('aria-pressed', 'true');
    await expect(other.locator('[data-eb-start]')).toHaveText('Continue practising');
    await other.locator('[data-eb-start]').click();
    const restored = await readState(other);
    expect(restored.round).toBe(2);
    await expect(other.locator('[data-eb-round]')).toHaveText('Round 2');
    expect(restored.fullForm).toBe(second.fullForm);
    expect(restored.score).toEqual({ attempts: 2, correct: 1, streak: 0 });
    expect(saves).toHaveLength(writes);
    await other.screenshot({ path: testInfo.outputPath('restored-endings-builder.png') });
    await other.locator('#site-sign-out').click();
    await expect(other.locator('[data-eb-practised]')).toHaveText('0');
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('[data-eb-practised]')).toHaveText('2');
  await expect(page.locator('[data-eb-strict]')).toHaveAttribute('aria-pressed', 'false');
});

test('Passive Voice Builder restores its prompt, mode and XP in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const items = JSON.parse(
    await readFile(new URL('../data/passive-lab/items.json', import.meta.url), 'utf8'),
  );
  const { connectDevice, saves } = exerciseProgressFixture('passive-lab', passiveLabProgress, []);
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem('llb1:passive-lab:progress', JSON.stringify({ xp: 70, streak: 2 }));
  });
  await page.goto('/passive-lab.html');
  await expect(page.locator('#pl-score-value')).toHaveText('70');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#pl-sync-status')).toContainText('to your account');
  await expect(page.locator('#pl-score-value')).toHaveText('0');
  expect(saves).toHaveLength(0);

  await inPanel(page, () => page.locator('[data-mode="typein"]').click());
  await page.locator('#pl-type-input').fill('nepareizi');
  await page.locator('#pl-type-check').click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  await expect(page.locator('#pl-sync-status')).toHaveText('Progress saved to your account.');
  const { itemId, tense } = saves.at(-1).data.checkpoint;
  const item = items.find(({ id }) => id === itemId);
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const card = other.getByRole('article', { name: 'Passive Voice Builder' });
    await expect(card.getByText('0%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Passive Voice Builder' }).click();
    await expect(other.locator('[data-mode="typein"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(other.locator('#pl-active-sentence')).toHaveText(item.active);
    const prefix = { present: 'tiek', past: 'tika', future: 'tiks' }[tense];
    await expect(other.locator('#pl-tense-target-label')).toContainText(`· ${prefix}`);
    await expect(other.locator('#pl-item-hint-row')).toBeVisible();
    expect(saves).toHaveLength(writes);
    await other.locator('#pl-type-input').fill(item.expected[tense]);
    await other.locator('#pl-type-check').click();
    // One point less than a first try, because the earlier miss was restored.
    await expect(other.locator('#pl-score-value')).toHaveText('4');
    await expect.poll(() => saves.at(-1).data.checkpoint.itemId).toBeNull();
    await other.screenshot({ path: testInfo.outputPath('restored-passive-lab.png') });
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#pl-score-value')).toHaveText('0');
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#pl-score-value')).toHaveText('70');
});

test('Maini vai mainies restores the unsolved sentence and XP in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const items = JSON.parse(
    await readFile(new URL('../data/maini-vai-mainies/items.json', import.meta.url), 'utf8'),
  );
  const { connectDevice, saves } = exerciseProgressFixture(
    'maini-vai-mainies',
    mainiVaiMainiesProgress,
    [],
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem('llb1:maini-vai-mainies:progress', JSON.stringify({ xp: 70 }));
  });
  await page.goto('/maini-vai-mainies.html');
  await expect(page.locator('#mvmScore')).toContainText('70');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#mvm-sync-status')).toContainText('to your account');
  await expect(page.locator('#mvmScore')).toContainText(': 0');
  expect(saves).toHaveLength(0);

  const sentence = await page.locator('#mvmSentence').textContent();
  const item = items.find((entry) => entry.sentence === sentence);
  const wrong = item.choices.find((choice) => choice !== item.answer);
  await page.locator('.mvm-choice').getByText(wrong, { exact: true }).click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  await expect(page.locator('#mvm-sync-status')).toHaveText('Progress saved to your account.');
  expect(saves.at(-1).data.checkpoint).toMatchObject({ misses: 1 });
  expect(saves.at(-1).data.checkpoint.queue).toHaveLength(items.length);
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const card = other.getByRole('article', { name: 'Maini vai mainies?' });
    await expect(card.getByText('0%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Maini vai mainies?' }).click();
    await expect(other.locator('#mvmSentence')).toHaveText(sentence);
    expect(saves).toHaveLength(writes);
    await other.locator('.mvm-choice').getByText(item.answer, { exact: true }).click();
    // Two points less than a first try, because the earlier miss was restored.
    await expect(other.locator('#mvmScore')).toContainText(': 3');
    await expect.poll(() => saves.at(-1).data.checkpoint.queue.length).toBe(items.length - 1);
    await other.screenshot({ path: testInfo.outputPath('restored-maini.png') });
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#mvmScore')).toContainText(': 0');
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#mvmScore')).toContainText('70');
});

test('Kas jādara kam? restores the unsolved task and XP in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const tasks = JSON.parse(
    await readFile(new URL('../data/duty-dispatcher/tasks.json', import.meta.url), 'utf8'),
  );
  const { connectDevice, saves } = exerciseProgressFixture(
    'duty-dispatcher',
    dutyDispatcherProgress,
    [],
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem('llb1:duty-dispatcher:progress', JSON.stringify({ xp: 70 }));
  });
  await page.goto('/duty-dispatcher.html');
  await expect(page.locator('#ddScore')).toContainText('70');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#dd-sync-status')).toContainText('to your account');
  await expect(page.locator('#ddScore')).toContainText(': 0');
  expect(saves).toHaveLength(0);

  await page.locator('#ddStart').click();
  const card = await page.locator('#ddDutyCard').textContent();
  const scenario = await page.locator('#ddScenario').textContent();
  const task = tasks.find((entry) => entry.card === card.trim() && entry.s === scenario);
  const roleIds = await page
    .locator('.dd-role')
    .evaluateAll((buttons) => buttons.map((button) => button.dataset.roleId));
  const wrong = roleIds.find((id) => !task.validRecipients.includes(id));
  await page.locator(`.dd-role[data-role-id="${wrong}"]`).click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  await expect(page.locator('#dd-sync-status')).toHaveText('Progress saved to your account.');
  expect(saves.at(-1).data.checkpoint.queue).toHaveLength(tasks.length);
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const summary = other.getByRole('article', { name: 'Kas jādara kam?' });
    await expect(summary.getByText('0%', { exact: true })).toBeVisible();
    await summary.getByRole('link', { name: 'Continue Kas jādara kam?' }).click();
    await expect(other.locator('#ddScenario')).toHaveText(scenario);
    await expect(other.locator('#ddStart')).toBeDisabled();
    expect(saves).toHaveLength(writes);
    await other.locator(`.dd-role[data-role-id="${task.validRecipients[0]}"]`).click();
    // Three points less than a first try, because the earlier miss was restored.
    await expect(other.locator('#ddScore')).toContainText(': 7');
    await expect.poll(() => saves.at(-1).data.checkpoint.queue.length).toBe(tasks.length - 1);
    await other.screenshot({ path: testInfo.outputPath('restored-duty.png') });
    await expect(other.locator('#dd-sync-status')).toHaveText('Progress saved to your account.');
    await other.reload();
    await expect(other.locator('#ddProgress')).toHaveText(`2/${tasks.length}`);
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#ddScore')).toContainText(': 0');
    await expect(other.locator('#ddScenario')).toHaveText('—');
    await expect(other.locator('#ddStart')).toBeEnabled();
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#ddScore')).toContainText('70');
});

test('Kas ir manā mājā? restores results in a second browser and starts afresh', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'decl6-detective',
    decl6DetectiveProgress,
    [],
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem('llb1:decl6-detective:progress', JSON.stringify({ xp: 90, streak: 6 }));
  });
  await page.goto('/decl6-detective.html');
  await expect(page.locator('#decl6-total-xp')).toHaveText('90');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#decl6-sync-status')).toContainText('to your account');
  await expect(page.locator('#decl6-total-xp')).toHaveText('0');
  expect(saves).toHaveLength(0);

  const readState = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.locator('#decl6-start').click();
  const { clue } = await readState();
  await page.locator(`.decl6-room[data-scene="${clue.scene}"]`).click();
  await page.locator(`#decl6-options button[data-option="${clue.expectedAnswer}"]`).click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  await expect(page.locator('#decl6-sync-status')).toHaveText('Progress saved to your account.');
  const { score } = (await readState()).stats;
  expect(saves.at(-1).data).toMatchObject({ xp: score, bestStreak: 1, correct: 1, bestScore: 0 });
  // Running out of time ends the round, which is when its score counts.
  await page.evaluate(() => window.advanceTime(200000));
  await expect.poll(() => saves.at(-1).data.bestScore).toBe(score);
  await expect(page.locator('#decl6-sync-status')).toHaveText('Progress saved to your account.');
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const card = other.getByRole('article', { name: 'Kas ir manā mājā?' });
    await expect(card.getByText('100%', { exact: true })).toBeVisible();
    await card.getByRole('link', { name: 'Continue Kas ir manā mājā?' }).click();
    await expect(other.locator('#decl6-total-xp')).toHaveText(String(score));
    await expect(other.locator('#decl6-best')).toHaveText('1');
    await expect(other.locator('#decl6-solved')).toHaveText('0/8');
    await expect(other.locator('#decl6-timer')).toHaveText('03:00');
    await expect(other.locator('#decl6-start')).toBeVisible();
    expect(saves).toHaveLength(writes);
    await other.screenshot({ path: testInfo.outputPath('restored-decl6.png') });
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#decl6-total-xp')).toHaveText('0');
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#decl6-total-xp')).toHaveText('90');
});

test('Travel Tracker resumes the next route and score in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { levels } = JSON.parse(
    await readFile(new URL('../data/travel-tracker/routes.json', import.meta.url), 'utf8'),
  );
  const routes = levels.flatMap((level) => level.routes);
  const solve = async (target) => {
    const gap = (await target.locator('#tt-gap').textContent()).trim();
    await target.locator('#tt-input').fill(routes.find((route) => route.gap === gap).answers[0]);
    await target.locator('#checkBtn').click();
  };
  const score = (target) => target.locator('#tt-score strong');
  const { connectDevice, saves } = exerciseProgressFixture(
    'travel-tracker',
    travelTrackerProgress,
    [],
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem('llb1:travel-tracker:progress', JSON.stringify({ score: 90 }));
  });
  await page.goto('/travel-tracker.html');
  await expect(score(page)).toHaveText('90');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#tt-sync-status')).toContainText('to your account');
  await expect(score(page)).toHaveText('0');
  await page.locator('#tt-start').click();
  expect(saves).toHaveLength(0);

  await solve(page);
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  expect(saves.at(-1).data.checkpoint).toMatchObject({ levelIndex: 0, routeIndex: 1 });
  await page.locator('#tt-next').click();
  const nextGap = await page.locator('#tt-gap').textContent();
  await expect(page.locator('#tt-sync-status')).toHaveText('Progress saved to your account.');
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const summary = other.getByRole('article', { name: 'Travel Tracker' });
    await expect(summary.getByText('10', { exact: true })).toBeVisible();
    await summary.getByRole('link', { name: 'Continue Travel Tracker' }).click();
    await expect(other.locator('#tt-gap')).toHaveText(nextGap);
    await expect(score(other)).toHaveText('10');
    expect(saves).toHaveLength(writes);
    await solve(other);
    await expect(score(other)).toHaveText('20');
    await expect.poll(() => saves.at(-1).data.checkpoint.routeIndex).toBe(2);
    await other.screenshot({ path: testInfo.outputPath('restored-travel.png') });
    await openPanel(other);
    await other.locator('#tt-restart').click();
    await expect.poll(() => saves.at(-1).data.score).toBe(0);
    expect(saves.at(-1).data.bestScore).toBe(20);
    await expect(other.locator('#tt-sync-status')).toHaveText('Progress saved to your account.');
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#tt-input')).toBeDisabled();
    await expect(score(other)).toHaveText('0');
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(score(page)).toHaveText('90');
});

test('Rakstura īpašības pairs resume the same board in a second browser', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'character-traits-match',
    characterTraitsMatchProgress,
    [],
  );
  const pair = async (target, key) => {
    await target.locator(`#list-lv [data-key="${key}"]`).press('Enter');
    await target.locator(`#list-tr [data-key="${key}"]`).press('Enter');
  };
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'traits_match_stats',
      JSON.stringify({ 'old|pair': { correct: 7, incorrect: 0, lastSeen: 1000 } }),
    );
  });
  await page.goto('/rakstura-ipasibas-match.html');
  await expect(page.locator('#traits-start')).toBeEnabled();
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#traits-sync-status')).toContainText('to your account');
  expect(saves).toHaveLength(0);

  await inPanel(page, () => page.locator('#count-select').selectOption('6'));
  await page.locator('#traits-start').click();
  await pair(page, 0);
  await expect.poll(() => saves.at(-1)?.data.currentBoard.matchedIds.length).toBe(1);
  await expect(page.locator('#traits-sync-status')).toHaveText('Progress saved to your account.');
  const board = saves.at(-1).data.currentBoard;
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const summary = other.getByRole('article', { name: 'Rakstura īpašības — pāri', exact: true });
    await expect(summary.locator('div', { hasText: 'Words practised' }).locator('dd')).toHaveText(
      '1',
    );
    await summary.getByRole('link').click();
    await expect(other.locator('#traits-start')).toHaveText('Continue practising');
    await other.locator('#traits-start').click();
    await expect(other.locator('#score')).toHaveText('1/6');
    await expect(other.locator('#list-lv [data-key="0"]')).toHaveAttribute('aria-disabled', 'true');
    expect(saves).toHaveLength(writes);
    await other.screenshot({ path: testInfo.outputPath('restored-traits.png') });
    await pair(other, 1);
    await expect.poll(() => saves.at(-1).data.currentBoard.matchedIds.length).toBe(2);
    expect(saves.at(-1).data.currentBoard.itemIds).toEqual(board.itemIds);
    await expect(other.locator('#traits-sync-status')).toHaveText(
      'Progress saved to your account.',
    );
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#traits-start')).toHaveText('Start practising');
  } finally {
    await device.close();
  }
  await Promise.all([
    page.waitForURL('**/auth-probe.html', { waitUntil: 'commit' }),
    page.locator('#site-sign-out').click(),
  ]);
  await page.waitForURL('**/rakstura-ipasibas-match.html');
  await expect(page.locator('#traits-sync-status')).toContainText('Guest');
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('llb1:progress:v1:character-traits-match:guest')).data
          .stats['old|pair'].correct,
    ),
  ).toBe(7);
});

test('extended trait pairs keep their own locked set across browsers', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'character-traits-expansion',
    characterTraitsExpansionProgress,
    [],
  );
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await connectDevice(context);
  // The old shared keys stay with the standard page.
  await page.addInitScript(() => {
    localStorage.setItem(
      'traits_match_stats',
      JSON.stringify({ 'old|pair': { correct: 7, incorrect: 0, lastSeen: 1000 } }),
    );
  });
  await page.goto('/rakstura-ipasibas-expansion.html');
  await expect(page.locator('#list-lv .word-card')).toHaveCount(10);
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#traits-sync-status')).toContainText('to your account');
  expect(saves).toHaveLength(0);

  await inPanel(page, async () => {
    await page.locator('#count-select').selectOption('6');
    await page.locator('label[for="mode-locked-set"]').click();
    await page.locator('#btn-new-mix').click();
  });
  await page.locator('#list-lv [data-key="0"]').press('Enter');
  await page.locator('#list-tr [data-key="0"]').press('Enter');
  await expect.poll(() => saves.at(-1)?.data.currentBoard.matchedIds.length).toBe(1);
  expect(Object.keys(saves.at(-1).data.stats)).toHaveLength(1);
  await expect(page.locator('#traits-sync-status')).toHaveText('Progress saved to your account.');
  const saved = structuredClone(saves.at(-1).data);
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/rakstura-ipasibas-expansion.html');
    await other.locator('#site-sign-in').click();
    await expect(other.locator('#mode-locked-set')).toBeChecked();
    await expect(other.locator('#count-select')).toHaveValue('6');
    await expect(other.locator('#score')).toHaveText('1/6');
    await expect(other.locator('#mistakes')).toHaveText('0');
    await expect(other.locator('#list-lv [data-key="0"]')).toHaveAttribute('aria-disabled', 'true');
    expect(saves).toHaveLength(writes);
    await other.screenshot({ path: testInfo.outputPath('restored-extended.png') });
    await other.locator('#list-lv [data-key="1"]').press('Enter');
    await other.locator('#list-tr [data-key="1"]').press('Enter');
    await expect.poll(() => saves.at(-1).data.currentBoard.matchedIds.length).toBe(2);
    expect(saves.at(-1).data.lockedSet).toEqual(saved.lockedSet);
    await expect(other.locator('#traits-sync-status')).toHaveText(
      'Progress saved to your account.',
    );
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#mode-use-all')).toBeChecked();
    await expect(other.locator('#score')).toHaveText('0/10');
  } finally {
    await device.close();
  }
  await page.locator('#site-sign-out').click();
  await expect(page.locator('#mode-use-all')).toBeChecked();
  expect(errors).toEqual([]);
});

test('character traits resume the unfinished round across browsers', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const words = normalizePersonalityWords(
    JSON.parse(await readFile(new URL('../data/personality/words.json', import.meta.url), 'utf8')),
  );
  const { connectDevice, saves } = exerciseProgressFixture(
    'character-traits',
    characterTraitsProgress,
    words.map(({ id }) => id),
  );
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await connectDevice(context);
  await page.goto('/character-traits.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#ct-sync-status')).toContainText('to your account');
  await expect(page.locator('#question-progress')).toHaveText('Question 1 / 10');
  expect(saves).toHaveLength(0);

  const prompt = await page.locator('#question-text').textContent();
  const word = words.find(({ lv }) => lv === prompt);
  await page.locator(`#choices button[data-value="${word.group}"]`).click();
  await expect.poll(() => saves.at(-1)?.data.checkpoint?.answers.length).toBe(1);
  await expect(page.locator('#ct-sync-status')).toHaveText('Progress saved to your account.');
  const saved = structuredClone(saves.at(-1).data);
  expect(saved.completedItemIds).toEqual([word.id]);
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/my-progress.html');
    await other.locator('#site-sign-in').click();
    const card = other.getByRole('article', { name: 'Rakstura īpašības', exact: true });
    await expect(card.getByText(`1 of ${words.length}`)).toBeVisible();
    await card.getByRole('link').click();
    await expect(other.locator('#question-progress')).toHaveText('Question 2 / 10');
    await expect(other.locator('#score')).toHaveText('Score: 1 / 1');
    await expect(other.locator('#question-text')).toHaveText(
      words.find(({ id }) => id === saved.checkpoint.itemIds[1]).lv,
    );
    expect(saves).toHaveLength(writes);
    await other.screenshot({ path: testInfo.outputPath('restored-character-traits.png') });
    await inPanel(other, () => other.locator('#mode-translate').click());
    await expect.poll(() => saves.at(-1).data.mode).toBe('translate');
    expect(saves.at(-1).data.checkpoint).toBeNull();
    expect(saves.at(-1).data.completedItemIds).toEqual([word.id]);
    await other.locator('#site-sign-out').click();
    await expect(other.locator('#score')).toHaveText('Score: 0 / 0');
  } finally {
    await device.close();
  }
  expect(errors).toEqual([]);
});

// Only a Latvian site asks for the language of the word translations.
test.describe('with the site in Latvian', () => {
  test.use({ locale: 'lv-LV' });

  test('Pārvietošanās ar priedēkļiem keeps results and preferences across browsers', async ({
    page,
    context,
    browser,
    baseURL,
  }, testInfo) => {
    const { connectDevice, saves } = exerciseProgressFixture('week1', week1Progress);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await connectDevice(context);
    await page.goto('/week1.html');
    await page.locator('#site-sign-in').click();
    await expect(page.locator('#week1-sync-status')).toContainText('tavā kontā');
    await expect(page.locator('#list-lv .word-card')).toHaveCount(8);
    expect(saves).toHaveLength(0);

    await inPanel(page, async () => {
      await page.locator('label[for="btn-challenge"]').click();
      await page.locator('#language-select').selectOption('ru');
    });
    await expect.poll(() => saves.at(-1)?.data.language).toBe('ru');
    await page.locator('label[for="mode-forge"]').click();
    await expect.poll(() => saves.at(-1).data.mode).toBe('FORGE');
    expect(saves.at(-1).data.lastPlayedAt).toBeNull();
    await page.locator('#forge-options button').first().click();
    await expect.poll(() => saves.at(-1).data.forge.attempts).toBe(1);
    await expect(page.locator('#week1-sync-status')).toHaveText('Progress saglabāts tavā kontā.');
    const writes = saves.length;

    const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    try {
      await connectDevice(device);
      const other = await device.newPage();
      await other.goto('/week1.html');
      await other.locator('#site-sign-in').click();
      await expect(other.locator('#mode-forge')).toBeChecked();
      await expect(other.locator('#btn-challenge')).toBeChecked();
      await expect(other.locator('#language-select')).toHaveValue('ru');
      await expect(other.locator('#forge-options button')).toHaveCount(5);
      await expect(other.locator('#forge-clue')).toHaveText(/[а-я]/i);
      expect(saves).toHaveLength(writes);
      await other.screenshot({ path: testInfo.outputPath('restored-week1.png') });
      await other.locator('#site-sign-out').click();
      await expect(other.locator('#mode-match')).toBeChecked();
      await expect(other.locator('#language-select')).toHaveValue('en');
    } finally {
      await device.close();
    }
    expect(errors).toEqual([]);
  });
});

test('Word Catcher keeps best results across browsers and starts afresh', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'english-latvian-arcade',
    englishLatvianArcadeProgress,
  );
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await connectDevice(context);
  await page.goto('/english-latvian-arcade.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#arcade-sync-status')).toContainText('to your account');
  await expect(page.locator('#arcade-mode')).toHaveText('Ready');
  expect(saves).toHaveLength(0);
  await page.locator('#start-btn').click();
  // Leave the paddle where it is until the round resolves by a catch or a miss.
  await page.evaluate(() => {
    for (let i = 0; i < 200; i += 1) {
      window.advanceTime(100);
      if (JSON.parse(window.render_game_to_text()).score.round > 0) return;
    }
  });
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
  await expect(page.locator('#arcade-sync-status')).toHaveText('Progress saved to your account.');
  const saved = structuredClone(saves.at(-1).data);
  const writes = saves.length;

  const device = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connectDevice(device);
    const other = await device.newPage();
    await other.goto('/english-latvian-arcade.html');
    await other.locator('#site-sign-in').click();
    await expect(other.locator('#arcade-sync-status')).toContainText('to your account');
    await expect(other.locator('#arcade-mode')).toHaveText('Ready');
    await expect(other.locator('#arcade-score')).toHaveText('0');
    if (saved.bestScore)
      await expect(other.locator('#arcade-message')).toContainText(`Best score ${saved.bestScore}`);
    expect(saves).toHaveLength(writes);
    await other.screenshot({ path: testInfo.outputPath('restored-arcade.png') });
  } finally {
    await device.close();
  }
  expect(errors).toEqual([]);
});

test('a sign-in that recovers on focus moves the exercise to the account', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  await connectDevice(context);
  await page.goto('/conjugation-sprint.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cs-sync-status')).toContainText('to your account');

  let down = true;
  await context.route('**/api/authSession', (route) =>
    down
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { userId: `extid:${'a'.repeat(64)}` } }),
  );
  await page.reload();
  await expect(page.locator('#cs-sync-status')).toContainText('not to your account');
  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  // "not to your account" also contains that phrase, so match the whole signed-in message.
  await expect(page.locator('#cs-sync-status')).toHaveText(
    /^Progress (saved|will be saved) to your account\.$/,
  );
  await expect(page.locator('#choices button').first()).toBeEnabled();

  const { prompt } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.locator('#choices').getByText(prompt.answer, { exact: true }).click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
});

test('My Progress shows an answer still waiting to upload, then syncs it', async ({
  page,
  context,
}, testInfo) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  await connectDevice(context);
  await page.goto('/conjugation-sprint.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cs-sync-status')).toContainText('to your account');
  const { prompt } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.locator('#choices').getByText(prompt.answer, { exact: true }).click();
  // Leave before the delayed upload fires.
  await page.goto('/my-progress.html');
  expect(saves).toHaveLength(0);
  const card = page.getByRole('article', { name: 'Conjugation Sprint' });
  await expect(card.getByText('Saved on this device, waiting to sync')).toBeVisible();
  await expect(page.locator('#progress-notice')).toContainText('finish syncing');
  await page.screenshot({ path: testInfo.outputPath('pending-upload.png') });
  await card.getByRole('link').click();
  await expect.poll(() => saves.at(-1)?.data.attempts).toBe(1);
});

test('reconnecting keeps the active Conjugation Sprint round', async ({ page, context }) => {
  const { connectDevice } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  await connectDevice(context);
  for (const pace of ['untimed', 'timed']) {
    await page.goto('/conjugation-sprint.html');
    await inPanel(page, () => page.locator('#paceMode').selectOption(pace));
    if (pace === 'timed') await page.locator('#startTimed').click();
    const { prompt } = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    await page.locator('#choices').getByText(prompt.answer, { exact: true }).click();
    await expect(page.locator('#round')).toHaveText('Round 2/20');
    const score = await page.locator('#score').textContent();
    await context.setOffline(true);
    await context.setOffline(false);
    await expect(page.locator('#cs-sync-status')).toContainText('this browser');
    await expect(page.locator('#round')).toHaveText('Round 2/20');
    await expect(page.locator('#score')).toHaveText(score);
  }
});

test('a damaged save keeps the exercise usable after an explicit fresh start', async ({
  page,
  context,
}) => {
  const { connectDevice } = exerciseProgressFixture('duty-dispatcher', null, undefined);
  await connectDevice(context);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('damaged-once')) {
      sessionStorage.setItem('damaged-once', '1');
      localStorage.setItem('llb1:progress:v1:duty-dispatcher:guest', '{oops');
    }
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/duty-dispatcher.html');
  await expect(page.locator('[data-progress-recovery]')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('[data-progress-recovery]')).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('[data-progress-recovery]')).toHaveCount(0);
  await expect(page.locator('#ddStart')).toBeEnabled();
  expect(
    await page.evaluate(() =>
      localStorage.getItem('llb1:progress:v1:duty-dispatcher:guest:damaged'),
    ),
  ).toBe('{oops');
  expect(errors).toEqual([]);
});

test('blocked browser storage offers to continue without saving', async ({ page, context }) => {
  const { connectDevice } = exerciseProgressFixture('duty-dispatcher', null, undefined);
  await connectDevice(context);
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function getItem(key) {
      if (key.startsWith('llb1:progress:v1:duty-dispatcher')) throw new Error('blocked');
      return read.call(this, key);
    };
  });
  await page.goto('/duty-dispatcher.html');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('#dd-sync-status')).toContainText('not being saved');
  await expect(page.locator('#ddStart')).toBeEnabled();
});

test('resetting a locked trait set clears the board so a new size can be saved', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/rakstura-ipasibas-match.html');
  await expect(page.locator('#list-lv .word-card')).toHaveCount(10);
  await inPanel(page, async () => {
    await page.locator('label[for="mode-locked-set"]').click();
    await page.locator('#btn-new-mix').click();
    await page.locator('#btn-reset-locked').click();
    await expect(page.locator('#list-lv .word-card')).toHaveCount(0);
    await page.locator('#count-select').selectOption('6');
  });
  await page.locator('#traits-start').click();
  await expect(page.locator('#list-lv .word-card')).toHaveCount(6);
  await page.reload();
  await expect(page.locator('#count-select')).toHaveValue('6');
  // A fresh set of the chosen size is dealt; the ten cleared cards do not come back.
  await expect(page.locator('#list-lv .word-card')).toHaveCount(6);
  expect(errors).toEqual([]);
});

const readRound = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));
async function answerSprint(page) {
  const { prompt } = await readRound(page);
  await page.locator('#choices').getByText(prompt.answer, { exact: true }).click();
}

test('double-clicking Start over waits for the account copy without a conflict', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  await connectDevice(context);
  await page.goto('/conjugation-sprint.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cs-sync-status')).toContainText('to your account');
  await answerSprint(page);
  await expect(page.locator('#cs-sync-status')).toHaveText('Progress saved to your account.');

  await page.evaluate(
    (key) => localStorage.setItem(key, '{oops'),
    `llb1:progress:v1:conjugation-sprint:extid:${'a'.repeat(64)}`,
  );
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await context.route('**/api/getProgress?gameId=conjugation-sprint', async (route) => {
    await held;
    await route.fulfill({ json: saves.at(-1) });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Start over' }).dblclick();
  await expect(page.locator('#cs-sync-status')).toHaveText('Loading progress…');
  await expect(page.locator('[data-progress-recovery]')).toHaveCount(0);
  await expect(page.locator('#choices')).toBeHidden();
  release();
  await expect(page.locator('#cs-sync-status')).toHaveText('Progress saved to your account.');
  await expect(page.locator('#best')).toHaveText('Best 2 · streak 1');
  await expect(page.locator('#cs-sync-dialog')).toBeHidden();
});

test('Darbības Vārdi hides the account board when the guest save is damaged', async ({
  page,
  context,
}) => {
  const { connectDevice } = exerciseProgressFixture(
    'darbibas-vards',
    darbibasVardsProgress,
    undefined,
  );
  await connectDevice(context);
  await page.goto('/darbibas-vards.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#dv-sync-status')).toContainText('to your account');
  await expect(page.locator('#list-lv')).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem('llb1:progress:v1:darbibas-vards:guest', '{oops');
    new BroadcastChannel('llb1:auth').postMessage('signed-out');
  });
  await expect(page.locator('[data-progress-recovery]')).toBeVisible();
  await expect(page.locator('#dv-learning-summary')).toBeHidden();
  await expect(page.locator('#list-lv')).toBeHidden();
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('#list-lv .word-card')).toHaveCount(10);
  await expect(page.locator('#dv-learning-summary')).toContainText('Answers: 0');
});

for (const [gameId, status, ready] of [
  ['darbibas-vards', '#dv-sync-status', '#list-lv .word-card'],
  ['word-quest', '#wq-sync-status', '#wq-btn-play:enabled'],
  ['conjugation-sprint', '#cs-sync-status', '#choices button'],
  ['daily-review', '#dr-sync-status', '#dr-start'],
])
  test(`${gameId} can be played without saving when storage is blocked`, async ({
    page,
    context,
  }) => {
    const { connectDevice } = exerciseProgressFixture(gameId, null, undefined);
    await connectDevice(context);
    await page.addInitScript(() => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function getItem(key) {
        if (key.startsWith('llb1:progress:v1:')) throw new Error('blocked');
        return read.call(this, key);
      };
    });
    await page.goto(`/${gameId}.html`);
    const startOver = page.getByRole('button', { name: 'Start over' });
    await expect(startOver).toBeVisible();
    await expect(page.locator(ready).first()).toBeHidden();
    await startOver.click();
    await expect(page.locator(status)).toHaveText(
      'Progress is not being saved because browser storage is unavailable.',
    );
    await expect(startOver).toHaveCount(0);
    await expect(page.locator(ready).first()).toBeVisible();
  });

test('full storage with old progress to convert still lets the learner play', async ({
  page,
  context,
}) => {
  const { connectDevice } = exerciseProgressFixture('conjugation-sprint', null, undefined);
  await connectDevice(context);
  await page.addInitScript(() => {
    localStorage.setItem(
      'llb1:progress',
      JSON.stringify({ games: { 'conjugation-sprint': { data: { bestScore: 42 } } } }),
    );
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (key.startsWith('llb1:progress:v1:')) throw new DOMException('', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await page.goto('/conjugation-sprint.html');
  await page.getByRole('button', { name: 'Start over' }).click();
  await answerSprint(page);
  await expect(page.locator('#score')).toHaveText('Score: 2');
  await expect(page.locator('#cs-sync-status')).toContainText('not being saved');
});

test('My Progress follows an answer uploaded from another tab', async ({ page, context }) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  await connectDevice(context);
  await page.goto('/conjugation-sprint.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cs-sync-status')).toContainText('to your account');
  const dashboard = await context.newPage();
  await dashboard.goto('/my-progress.html');
  const card = dashboard.getByRole('article', { name: 'Conjugation Sprint' });
  await expect(card).toContainText('Not started');

  await answerSprint(page);
  await expect.poll(() => saves.length).toBe(1);
  await expect(card).toContainText('100%');
  await expect(card).not.toContainText('waiting to sync');
  await expect(dashboard.locator('#progress-notice')).toHaveText(
    'Cloud progress is saved to your account.',
  );
});

test('an expired sign-in asks the learner to sign in again', async ({ page, context }) => {
  const { connectDevice } = exerciseProgressFixture('duty-dispatcher', null, undefined);
  await connectDevice(context);
  await page.goto('/duty-dispatcher.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#dd-sync-status')).toContainText('to your account');
  await context.route('**/api/authSession', (route) => route.fulfill({ status: 401, json: {} }));
  await page.reload();
  await expect(page.locator('#dd-sync-status')).toContainText('Sign in again');
  await expect(page.locator('#dd-sync-status')).toContainText('only as a guest');
});

test('storage filling up mid-game keeps the round and saves again once there is room', async ({
  page,
  context,
}) => {
  const { connectDevice, saves } = exerciseProgressFixture(
    'conjugation-sprint',
    conjugationSprintProgress,
    undefined,
  );
  await connectDevice(context);
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (window.storageFull && key.startsWith('llb1:progress:v1:'))
        throw new DOMException('', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await page.goto('/conjugation-sprint.html');
  await page.locator('#site-sign-in').click();
  await expect(page.locator('#cs-sync-status')).toContainText('to your account');
  await answerSprint(page);
  await expect(page.locator('#round')).toHaveText('Round 2/20');
  await expect.poll(() => saves.length).toBe(1);

  await page.evaluate(() => (window.storageFull = true));
  await answerSprint(page);
  await expect(page.locator('#cs-sync-status')).toContainText('not being saved');
  await expect(page.locator('#round')).toHaveText('Round 3/20');
  // Reconnecting must not bring back the older stored copy.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('#choices button').first()).toBeEnabled();
  await expect(page.locator('#cs-sync-status')).toContainText('not being saved');
  await expect(page.locator('#round')).toHaveText('Round 3/20');

  await page.evaluate(() => (window.storageFull = false));
  await answerSprint(page);
  await expect(page.locator('#cs-sync-status')).toHaveText('Progress saved to your account.');
  await expect(page.locator('#round')).toHaveText('Round 4/20');
  expect(saves.at(-1).data.attempts).toBe(3);
});
