/**
 * sw.js — Service Worker for the Latvian Language B PWA.
 * =======================================================
 * Implements an offline-first caching strategy so all exercises work
 * without a network connection once visited.
 *
 * Caching strategies per resource type:
 *   • Navigation (HTML pages)  — network-first, falls back to cache (then index.html).
 *   • JSON data files          — stale-while-revalidate (serve cached, refresh in background).
 *   • Scripts, styles, images  — cache-first (immutable assets with versioned filenames).
 *   • Recordings of the voice  — cache-first in a cache of their own, filled as they are played.
 *
 * CACHE_VERSION must be bumped on every release so the activate event
 * can purge stale caches.
 */
const CACHE_VERSION = 'v83';
const CACHE_NAME = `llb1-cache-${CACHE_VERSION}`;
/**
 * Recordings are kept once they have been played, and stay through new versions of the site, as
 * all of them would be a large download. Raise this only when an existing text is recorded anew.
 */
const VOICE_CACHE_NAME = 'llb1-voice-v1';

/**
 * CORE_ASSETS — the full set of URLs pre-cached during the `install` event.
 * Includes every HTML page, JS module, CSS file, JSON data file, and icon
 * needed for offline play.
 */
const CORE_ASSETS = [
  './',
  './index.html',
  './my-progress.html',
  './src/my-progress/index.js',
  './src/my-progress/styles.css',
  './i18n/offline.js',
  './styles.css',
  './language.js',
  './theme.js',
  './scripts/page-init.js',
  './manifest.json',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/logo.svg',
  './assets/img/travel-tracker/bus.svg',
  './assets/icons/duotone-light/book.svg',
  './assets/icons/duotone-light/bulb.svg',
  './assets/icons/duotone-light/check.svg',
  './assets/icons/duotone-light/close.svg',
  './assets/icons/duotone-light/gamepad.svg',
  './assets/icons/duotone-light/globe.svg',
  './assets/icons/duotone-light/headphones.svg',
  './assets/icons/duotone-light/heart.svg',
  './assets/icons/duotone-light/home.svg',
  './assets/icons/duotone-light/info.svg',
  './assets/icons/duotone-light/map.svg',
  './assets/icons/duotone-light/microphone.svg',
  './assets/icons/duotone-light/moon.svg',
  './assets/icons/duotone-light/mute.svg',
  './assets/icons/duotone-light/pause.svg',
  './assets/icons/duotone-light/pencil.svg',
  './assets/icons/duotone-light/play.svg',
  './assets/icons/duotone-light/refresh.svg',
  './assets/icons/duotone-light/search.svg',
  './assets/icons/duotone-light/settings.svg',
  './assets/icons/duotone-light/speaker.svg',
  './assets/icons/duotone-light/star.svg',
  './assets/icons/duotone-light/stats.svg',
  './assets/icons/duotone-light/stop.svg',
  './assets/icons/duotone-light/sun.svg',
  './assets/icons/duotone-light/trophy.svg',
  './assets/icons/duotone-light/undo.svg',
  './assets/icons/duotone-light/user.svg',
  './assets/img/duty-dispatcher/role-child.svg',
  './assets/img/duty-dispatcher/role-customer.svg',
  './assets/img/duty-dispatcher/role-doctor.svg',
  './assets/img/duty-dispatcher/role-manager.svg',
  './assets/img/duty-dispatcher/role-parent.svg',
  './assets/img/duty-dispatcher/role-student.svg',
  './assets/img/duty-dispatcher/role-teacher.svg',
  './assets/img/duty-dispatcher/role-user.svg',
  './assets/img/maini-vai-mainies/avatars/avatar-happy.svg',
  './assets/img/maini-vai-mainies/avatars/avatar-neutral.svg',
  './assets/img/maini-vai-mainies/avatars/avatar-thinking.svg',
  './assets/img/travel-tracker/latvia.svg',
  './src/lib/aria.js',
  './src/lib/constants.js',
  './src/lib/dom.js',
  './src/lib/errors.js',
  './src/lib/loading.js',
  './src/lib/daily-review.js',
  './src/lib/review-memory.js',
  './src/lib/unsaved-guard.js',
  './src/lib/i18n.js',
  './src/lib/paths.js',
  './src/lib/safeHtml.js',
  './src/lib/sanitize.js',
  './src/lib/storage.js',
  './src/lib/topic-words.js',
  './src/lib/cloud-progress.js',
  './src/lib/email-auth.js',
  './src/lib/auth-sdk.js',
  './src/lib/auth-return.js',
  './src/lib/site-account.js',
  './src/lib/exercise-registry.js',
  './src/lib/progress/index.js',
  './src/lib/progress/adaptive-learning.js',
  './src/lib/progress/form-factory-v3.js',
  './src/lib/progress/sentence-surgery-passive.js',
  './src/lib/progress/flash-cards.js',
  './src/lib/answer-stats.js',
  './src/lib/progress/scored-answers.js',
  './src/lib/progress/market-day.js',
  './src/lib/progress/ledus-iet.js',
  './src/lib/progress/phone-call.js',
  './src/lib/progress/cat-missing.js',
  './src/lib/progress/already-done.js',
  './src/lib/verb-forms.js',
  './src/lib/progress/recent-answers.js',
  './src/lib/progress/daily-review.js',
  './src/lib/progress/similar-word-groups.js',
  './src/lib/progress/prefixed-coming-verbs.js',
  './src/lib/progress/task-progress.js',
  './src/lib/progress/conjugation-sprint.js',
  './src/lib/progress/form-factory.js',
  './src/lib/progress/form-factory-v2.js',
  './src/lib/progress/endings-builder.js',
  './src/lib/progress/passive-lab.js',
  './src/lib/progress/maini-vai-mainies.js',
  './src/lib/progress/duty-dispatcher.js',
  './src/lib/progress/travel-tracker.js',
  './src/lib/progress/character-traits-match.js',
  './src/lib/progress/character-traits-expansion.js',
  './src/lib/progress/character-traits.js',
  './src/lib/progress/week1.js',
  './data/endings-builder/offline.js',
  './data/week1.offline.js',
  './scripts/homepage.js',
  './scripts/home-catalogue.js',
  './scripts/nav-config.js',
  './scripts/nav.js',
  './src/games/decl6-detective/data.js',
  './src/games/decl6-detective/styles.css',
  './src/games/duty-dispatcher/data.js',
  './src/games/duty-dispatcher/handlers.js',
  './src/games/duty-dispatcher/styles.css',
  './src/games/duty-dispatcher/ui.js',
  './src/games/endings-builder/data.js',
  './src/games/endings-builder/dnd.js',
  './src/games/endings-builder/endings-resolver.js',
  './src/games/endings-builder/game-shell.js',
  './src/games/endings-builder/handlers.js',
  './src/games/endings-builder/norm.js',
  './src/games/endings-builder/rounds.js',
  './src/games/endings-builder/styles.css',
  './src/games/endings-builder/ui.js',
  './src/games/maini-vai-mainies/styles.css',
  './src/games/passive-lab/data.js',
  './src/games/passive-lab/styles.css',
  './src/games/passive-lab/ui.js',
  './src/games/travel-tracker/styles.css',
  './src/lib/game-base.js',
  './src/lib/icon.js',
  './src/lib/progress-recovery.js',
  './src/lib/progress/english-latvian-arcade.js',
  './src/games/week1/index.js',
  './src/games/week1/logic.js',
  './src/games/week1/data.js',
  './src/games/week1/styles.css',
  './src/lib/progress/decl6-detective.js',
  './src/lib/progress/queue-progress.js',
  './src/lib/legacy-xp.js',
  './src/lib/exercise-progress-sync.js',
  './src/lib/exercise-screen.css',
  './src/lib/exercise-screen.js',
  './src/lib/progress-store.js',
  './src/lib/recent-exercises.js',
  './src/lib/progress-sync.js',
  './src/lib/progress/common.js',
  './src/lib/progress/word-quest.js',
  './src/lib/progress/darbibas-vards.js',
  './src/lib/progress/darbibas-vardi-v2.js',
  './src/lib/progress/word-quest-worlds.js',
  './src/lib/auth-probe-errors.js',
  './word-quest.html',
  './src/games/word-quest/main.js',
  './src/games/word-quest/legacy-progress.js',
  './src/games/word-quest/styles.css',
  './src/lib/utils.js',
  './src/lib/voice.js',
  './src/lib/voice-file.js',
  './src/lib/why.js',
  './src/lib/words-data.js',
  './src/lib/reward.js',
  './character-traits.html',
  './conjugation-sprint.html',
  './darbibas-vards.html',
  './src/games/darbibas-vards/index.js',
  './src/games/darbibas-vards/account-progress.js',
  './src/games/darbibas-vards/legacy-progress.js',
  './src/lib/matching-game.js',
  './src/lib/matching-game/constants.js',
  './src/lib/matching-game/render.js',
  './src/lib/matching-game/storage.js',
  './darbibas-vardi-v2.html',
  './decl6-detective.html',
  './duty-dispatcher.html',
  './english-latvian-arcade.html',
  './endings-builder.html',
  './form-factory.html',
  './form-factory-v2.html',
  './form-factory-v3.html',
  './maini-vai-mainies.html',
  './passive-lab.html',
  './prefixed-coming-verbs.html',
  './similar-word-groups.html',
  './flash-cards.html',
  './market-day.html',
  './ledus-iet.html',
  './phone-call.html',
  './cat-missing.html',
  './already-done.html',
  './daily-review.html',
  './sentence-surgery-passive.html',
  './rakstura-ipasibas-expansion.html',
  './rakstura-ipasibas-match.html',
  './travel-tracker.html',
  './week1.html',
  './src/games/conjugation-sprint/index.js',
  './src/games/conjugation-sprint/logic.js',
  './src/games/conjugation-sprint/legacy-progress.js',
  './src/games/conjugation-sprint/styles.css',
  './src/games/character-traits/index.js',
  './src/games/character-traits/legacy-progress.js',
  './src/games/character-traits/styles.css',
  './src/games/character-traits-expansion/index.js',
  './src/games/character-traits-match/index.js',
  './src/games/character-traits-match/matching.js',
  './src/lib/personality-data.js',
  './src/games/character-traits-match/legacy-progress.js',
  './src/games/darbibas-vardi-v2/index.js',
  './src/games/darbibas-vardi-v2/logic.js',
  './src/games/darbibas-vardi-v2/legacy-progress.js',
  './src/games/darbibas-vardi-v2/styles.css',
  './src/games/decl6-detective/index.js',
  './src/games/decl6-detective/legacy-progress.js',
  './src/games/decl6-detective/why.js',
  './src/games/duty-dispatcher/index.js',
  './src/games/duty-dispatcher/legacy-progress.js',
  './src/games/english-latvian-arcade/index.js',
  './src/games/english-latvian-arcade/logic.js',
  './src/games/english-latvian-arcade/styles.css',
  './src/games/endings-builder/index.js',
  './src/games/endings-builder/legacy-progress.js',
  './src/games/form-factory/index.js',
  './src/games/form-factory/legacy-progress.js',
  './src/games/form-factory-v2/index.js',
  './src/games/form-factory-v2/logic.js',
  './src/games/form-factory-v2/legacy-progress.js',
  './src/games/form-factory-v3/index.js',
  './src/games/form-factory-v3/logic.js',
  './src/games/form-factory-v3/legacy-progress.js',
  './src/games/form-factory-v3/styles.css',
  './src/games/form-factory/styles.css',
  './src/games/maini-vai-mainies/index.js',
  './src/games/maini-vai-mainies/legacy-progress.js',
  './src/games/passive-lab/index.js',
  './src/games/passive-lab/legacy-progress.js',
  './src/games/prefixed-coming-verbs/index.js',
  './src/games/prefixed-coming-verbs/logic.js',
  './src/games/prefixed-coming-verbs/styles.css',
  './src/games/flash-cards/index.js',
  './src/games/flash-cards/data.js',
  './src/games/flash-cards/logic.js',
  './src/games/flash-cards/skipped-words.js',
  './src/games/flash-cards/styles.css',
  './src/games/market-day/index.js',
  './src/games/market-day/logic.js',
  './src/games/market-day/styles.css',
  './src/games/ledus-iet/index.js',
  './src/games/ledus-iet/logic.js',
  './src/games/ledus-iet/scene.js',
  './src/games/ledus-iet/styles.css',
  './src/games/phone-call/index.js',
  './src/games/phone-call/logic.js',
  './src/games/phone-call/styles.css',
  './src/games/cat-missing/index.js',
  './src/games/cat-missing/logic.js',
  './src/games/cat-missing/player.js',
  './src/games/cat-missing/styles.css',
  './src/games/already-done/index.js',
  './src/games/already-done/logic.js',
  './src/games/already-done/styles.css',
  './src/games/daily-review/index.js',
  './src/games/daily-review/data.js',
  './src/games/daily-review/logic.js',
  './src/games/daily-review/styles.css',
  './src/games/similar-word-groups/index.js',
  './src/games/similar-word-groups/logic.js',
  './src/games/similar-word-groups/styles.css',
  './src/games/sentence-surgery-passive/index.js',
  './src/games/sentence-surgery-passive/data.js',
  './src/games/sentence-surgery-passive/i18n.js',
  './src/games/sentence-surgery-passive/logic.js',
  './src/games/sentence-surgery-passive/progress.js',
  './src/games/sentence-surgery-passive/tokenize.js',
  './src/games/sentence-surgery-passive/ui.js',
  './src/games/sentence-surgery-passive/styles.css',
  './src/games/travel-tracker/index.js',
  './src/games/travel-tracker/state.js',
  './src/games/travel-tracker/utils.js',
  './src/games/travel-tracker/loaders.js',
  './src/games/travel-tracker/ui.js',
  './src/lib/i18n-format.js',
  './src/games/travel-tracker/legacy-progress.js',
  './src/games/travel-tracker/why.js',
  './data/words.json',
  './data/words/index.json',
  './data/words/chunk-01.json',
  './data/words/chunk-02.json',
  './data/words/chunk-03.json',
  './data/words/chunk-04.json',
  './data/words.offline.js',
  './data/decl6-detective/items.json',
  './data/duty-dispatcher/tasks.json',
  './data/duty-dispatcher/roles.json',
  './data/endings-builder/items.json',
  './data/endings-builder/tables.json',
  './data/form-factory/items.json',
  './data/maini-vai-mainies/items.json',
  './data/passive-lab/items.json',
  './data/latvian_prefixed_verb_exercise.spec.json',
  './data/latvian_prefixed_verb_exercise.items.json',
  './data/similar-word-groups.json',
  './data/market-day/products.json',
  './data/ledus-iet/sentences.json',
  './data/phone-call/ads.json',
  './data/cat-missing/messages.json',
  './data/voice/texts.json',
  './data/already-done/sentences.json',
  './sentence_surgery_pack/sentence_surgery_passive_dataset.json',
  './data/travel-tracker/routes.json',
  './data/personality/words.json',
  './data/lv-en/units.json',
  './data/lv-en/forge.json',
  './data/lv-en/units/mainit-mainities-gimene.json',
  './data/lv-en/units/braukt-ar-priedekliem.json',
  './data/lv-en/units/iet-ar-priedekliem.json',
  './data/lv-en/units/nakt-ar-priedekliem.json',
  './data/lv-en/units/kapt-ar-priedekliem.json',
  './data/lv-en/units/lidot-ar-priedekliem.json',
  './data/lv-en/units/nest-ar-priedekliem.json',
  './data/lv-en/units/refleksivie-un-dzives-notikumi.json',
  './data/lv-en/units/b1-paligdarbibas-vardi.json',
  './data/lv-en/units/week1-movements.json',
  './data/lv-en/units/majoklis.json',
  './data/lv-en/units/veseliba.json',
  './data/lv-en/units/satiksme.json',
  './data/lv-en/units/pakalpojumi-un-nauda.json',
  './data/lv-en/units/darbs-un-izglitiba.json',
  './data/lv-en/units/gimene-un-cilveki.json',
  './data/lv-en/units/daba-un-laikapstakli.json',
  './data/lv-en/units/brivais-laiks-un-kultura.json',
  './data/lv-en/units/valsts-un-sabiedriba.json',
  './data/lv-en/units/sazina-un-mediji.json',
  './data/lv-en/units/biezakie-vardi.json',
  './data/lv-en/units/ipasibas-vardi.json',
  './data/lv-ru/units.json',
  './data/lv-ru/forge.json',
  './data/lv-ru/units/mainit-mainities-gimene.json',
  './data/lv-ru/units/braukt-ar-priedekliem.json',
  './data/lv-ru/units/iet-ar-priedekliem.json',
  './data/lv-ru/units/nakt-ar-priedekliem.json',
  './data/lv-ru/units/kapt-ar-priedekliem.json',
  './data/lv-ru/units/lidot-ar-priedekliem.json',
  './data/lv-ru/units/nest-ar-priedekliem.json',
  './data/lv-ru/units/refleksivie-un-dzives-notikumi.json',
  './data/lv-ru/units/b1-paligdarbibas-vardi.json',
  './data/lv-ru/units/majoklis.json',
  './data/lv-ru/units/veseliba.json',
  './data/lv-ru/units/satiksme.json',
  './data/lv-ru/units/pakalpojumi-un-nauda.json',
  './data/lv-ru/units/darbs-un-izglitiba.json',
  './data/lv-ru/units/gimene-un-cilveki.json',
  './data/lv-ru/units/daba-un-laikapstakli.json',
  './data/lv-ru/units/brivais-laiks-un-kultura.json',
  './data/lv-ru/units/valsts-un-sabiedriba.json',
  './data/lv-ru/units/sazina-un-mediji.json',
  './data/lv-ru/units/biezakie-vardi.json',
  './data/lv-ru/units/ipasibas-vardi.json',
  './data/topic-words/cards.json',
  './i18n/lv.json',
  './i18n/en.json',
  './i18n/ru.json',
];

/**
 * Built only when deploying to Azure. GitHub Pages does not have it, and one missing core asset
 * would stop the whole worker from installing there.
 */
const SIGN_IN_SDK = './assets/vendor/msal-browser/msal-browser.min.js';

/**
 * install — Pre-cache all core assets when the worker is first registered.
 * The browser waits until every URL in CORE_ASSETS is cached before
 * activating this version.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all([cache.addAll(CORE_ASSETS), cache.add(SIGN_IN_SDK).catch(() => {})]),
      ),
  );
});

/**
 * activate — Delete old caches whose names no longer match CACHE_NAME.
 * Then claim all open clients so the new worker takes effect immediately.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('llb1-') && ![CACHE_NAME, VOICE_CACHE_NAME].includes(key),
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

/**
 * message — Listen for SKIP_WAITING messages from the main thread.
 * When the UI detects a new worker is waiting, it sends this message
 * to force the waiting worker to activate immediately (instant update).
 */
self.addEventListener('message', (event) => {
  if (event?.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/**
 * Safari asks for sound in parts and refuses a whole file as the answer, so the part is cut out of
 * the stored recording.
 */
async function getRecording(request) {
  const cache = await caches.open(VOICE_CACHE_NAME);
  let response = await cache.match(request.url);
  if (!response) {
    response = await fetch(request.url);
    if (response.status !== 200) return response;
    await cache.put(request.url, response.clone());
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return response;
  const sound = await response.arrayBuffer();
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : Infinity, sound.byteLength - 1);
  return new Response(sound.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') ?? 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${sound.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

/**
 * fetch — Intercept every outgoing GET request and apply the appropriate
 * caching strategy based on request type:
 *
 *   1. Navigation requests (HTML pages) → Network-first with cache fallback.
 *      If both fail, serve cached index.html as an app-shell fallback.
 *
 *   2. Same-origin JSON files → Stale-while-revalidate: serve cached data
 *      instantly while fetching a fresh copy in the background.
 *
 *   3. Same-origin static assets (script, style, image, font) → Cache-first:
 *      serve from cache if available, otherwise fetch and cache.
 *
 *   4. Recordings in assets/voice → Cache-first, in parts if the browser asks for them.
 *
 * Non-GET requests and cross-origin requests are passed through unmodified.
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Authentication callbacks can carry authorization codes; never cache their navigation.
  if (
    /\/(?:api|\.auth)\//.test(url.pathname) ||
    url.pathname.endsWith('/auth-probe.html') ||
    url.pathname.endsWith('/src/auth-callback.js')
  ) {
    return;
  }

  if (request.method !== 'GET') {
    return;
  }

  // --- Strategy 1: Navigation — network-first with offline fallback ---
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('./index.html')),
        ),
    );
    return;
  }

  // --- Strategy 2: JSON data — stale-while-revalidate ---
  if (url.origin === self.location.origin && url.pathname.endsWith('.json')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const fetchPromise = fetch(request)
            .then((response) => {
              if (response.ok) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          if (cached) {
            event.waitUntil(fetchPromise.catch(() => {}));
            return cached;
          }
          return fetchPromise;
        }),
      ),
    );
    return;
  }

  // --- Strategy 4: Recordings — cache-first in their own cache ---
  if (url.origin === self.location.origin && url.pathname.includes('/assets/voice/')) {
    event.respondWith(getRecording(request));
    return;
  }

  // --- Strategy 3: Static assets — cache-first ---
  // SVG maps are fetched as text, so they carry no request destination.
  if (
    url.origin === self.location.origin &&
    (['script', 'style', 'image', 'font'].includes(request.destination) ||
      url.pathname.endsWith('.svg'))
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
          }
          return response;
        });
      }),
    );
    return;
  }
});
