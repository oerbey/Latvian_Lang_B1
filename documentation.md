# Latvian Language B — Technical Documentation

## 1. Project Scope

Latvian Language B has a static frontend with 16 browser games for Latvian
language practice at B level. Word Quest also uses an Azure managed Functions
API and Cosmos DB for authenticated cloud progress.

Design goals:

- Keep runtime simple (plain HTML + ES modules, no bundler)
- Support static hosting for local gameplay and Azure hosting for account/cloud features
- Keep quality high (lint, tests, schema validation, E2E smoke checks)

## 2. Runtime Architecture

### 2.1 Main Shell

- `index.html` shows recent exercises and the exercise cards.
- `scripts/page-init.js` handles shared bootstrapping (service worker
  registration, error handling, offline banner).
- `scripts/nav.js` builds the shared header (Home, Exercises, My Progress, language,
  account, theme) and the footer. `scripts/nav-config.js` takes the footer links from the
  exercise registry.
- `scripts/homepage.js` renders the exercise cards and filter. Names and links come from
  `src/lib/exercise-registry.js`; `scripts/home-catalogue.js` adds the category, time
  and picture, and a unit test checks that no exercise is missing. Descriptions are
  `home.about.<id>` in the locale files. `FAMILIES` puts the versions of one exercise on a
  shared card, so add a new version there.
- `src/lib/daily-review.js` suggests one exercise to review today from the same saved
  progress. Reviews that are due come first, then missed words, weak results and old practice.
- Above that suggestion stands the exercise Dienas atkārtojums (see 2.2.1), with what this browser
  knows of today's ten questions.
- `src/lib/recent-exercises.js` picks the exercises played last from this browser's
  records and, when signed in, the account summary.
- Card pictures are 240 px WebP files in `assets/previews/thumbs/`, made from the
  originals one level up.
- `theme.js` manages Bootstrap 5.3 light/dark theme toggle with
  localStorage persistence.

### 2.2 Exercises

Each game has a dedicated HTML entry and module under `src/games/<game>/`.

Current modules:

| Module folder                | Entry      | Extra modules                                                                                                                            |
| ---------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `character-traits`           | `index.js` | `styles.css`                                                                                                                             |
| `character-traits-expansion` | `index.js` | —                                                                                                                                        |
| `character-traits-match`     | `index.js` | `matching.js`                                                                                                                            |
| `conjugation-sprint`         | `index.js` | `logic.js`, `styles.css`                                                                                                                 |
| `darbibas-vards`             | `index.js` | `account-progress.js`, `legacy-progress.js`                                                                                              |
| `decl6-detective`            | `index.js` | `data.js`, `styles.css`                                                                                                                  |
| `duty-dispatcher`            | `index.js` | `data.js`, `handlers.js`, `progress.js`, `ui.js`, `styles.css`                                                                           |
| `endings-builder`            | `index.js` | `data.js`, `dnd.js`, `endings-resolver.js`, `game-shell.js`, `handlers.js`, `norm.js`, `progress.js`, `rounds.js`, `ui.js`, `styles.css` |
| `english-latvian-arcade`     | `index.js` | `logic.js`, `styles.css`                                                                                                                 |
| `flash-cards`                | `index.js` | `data.js`, `logic.js`, `skipped-words.js`, `styles.css`                                                                                  |
| `maini-vai-mainies`          | `index.js` | `styles.css`                                                                                                                             |
| `market-day`                 | `index.js` | `logic.js`, `styles.css`                                                                                                                 |
| `ledus-iet`                  | `index.js` | `logic.js`, `scene.js`, `styles.css`                                                                                                     |
| `daily-review`               | `index.js` | `logic.js`, `data.js`, `styles.css`                                                                                                      |
| `phone-call`                 | `index.js` | `logic.js`, `styles.css`                                                                                                                 |
| `cat-missing`                | `index.js` | `logic.js`, `styles.css`                                                                                                                 |
| `already-done`               | `index.js` | `logic.js`, `styles.css`                                                                                                                 |
| `passive-lab`                | `index.js` | `data.js`, `progress.js`, `ui.js`, `styles.css`                                                                                          |
| `sentence-surgery-passive`   | `index.js` | `data.js`, `progress.js`, `tokenize.js`, `styles.css`                                                                                    |
| `travel-tracker`             | `index.js` | `loaders.js`, `state.js`, `ui.js`, `utils.js`, `styles.css`                                                                              |
| `week1`                      | `index.js` | `data.js`, `logic.js`, `styles.css`                                                                                                      |
| `word-quest`                 | `main.js`  | `styles.css`                                                                                                                             |

#### Shared exercise screen

Exercises share one screen layout, so the question and answers fit on a phone without
scrolling and Next is always in the same place. `src/lib/exercise-screen.css` holds the
`ex-` classes and `src/lib/exercise-screen.js` the behaviour. To use it, link the stylesheet,
add `ex-page` to `<body>` and follow the order in `form-factory.html`:

1. `.ex-sync` saving status, then `.ex-header` with the title and the `.ex-open` button.
2. `.ex-hud` with the round, score chips and progress bar.
3. One `.ex-card`: `.ex-question`, `.ex-choices`, `.ex-feedback` and `.ex-actions`.
4. After `<main>`, a `<dialog class="ex-panel">` with settings, instructions and statistics.

`.ex-feedback` stays unstyled until `data-tone` is `right` or `wrong`. A disabled `.ex-next` is
hidden unless it also has `.ex-waits`. Game stylesheets add only what is unique to the game.

More shared parts, for exercises that need them: `.ex-decks` (choose a deck on a start screen),
`.ex-steps` (numbered instructions), `.ex-toggle` (on/off setting), `.ex-gap` (gap in a sentence),
`.ex-review` (word list in a summary), `.ex-table`, `.ex-error`, `.ex-sync-dialog` and `.ex-pairs`
(two columns of cards to match; `src/lib/matching-game/render.js` draws and marks them).

An exercise with rounds puts its “leave the round” button in the panel footer and shows it only
during a round. Timers stop while the panel is open. Keyboard handlers ignore keys pressed inside
a dialog and leave Enter to the focused button.

Every exercise uses it except `sentence-surgery-passive`, whose own screen was the model for it.
In `word-quest` only the battles do.

#### 2.2.1 The shared memory of the daily review

Dienas atkārtojums asks ten mixed questions about verbs, everyday words, verb forms and endings. Its
own record (`src/lib/progress/daily-review.js`) says for each item when it returns: 1, 3, 7, 21 or 60
days after a right answer, and the next day after a mistake.

It reads what was practised elsewhere and never writes to another exercise. `src/lib/review-memory.js`
turns each saved record into answers about shared items, such as `verb:mēģināt` or
`form:mēģināt|future|1s`, so one verb is one item in every exercise. Signed in, it also reads the
copies in the account, because the mistakes may come from another device.

- **New words** in `data/words.json`, the topic words or `data/endings-builder/items.json` join by
  themselves. A verb may be listed only once.
- **A new tense** joins when Conjugation Sprint asks it: add it to `SPRINT_TENSES`, to the verbs or to
  `buildPromptPool`, and to `grammar.<tense>` in the locale files.
- **Another exercise** feeds the review through a reader in `SOURCES`. If its record has no answers
  per item, keep the latest ones with `src/lib/progress/recent-answers.js`, as Conjugation Sprint and
  Galotņu veidotājs do.

### 2.3 Languages

The site has one language setting (`lv`, `en` or `ru`), stored as `language` in
`llb1:app-state`. It belongs to the browser and is not synced with the account.

- `language.js` runs in every `<head>`, before anything is drawn. It uses the stored choice, then
  the browser's languages, then English, and hides the page until it is translated.
- `src/lib/i18n.js` loads the texts. `loadLanguage()` fetches `i18n/<language>.json`, or the offline
  bundle when that fails, and translates `data-i18n` (text) and
  `data-i18n-attrs="aria-label:key"` (attributes). `t(key, params)` returns a text for scripts.
- The header buttons store the choice and reload the page. An exercise that loses its round on a
  reload calls `protectRound(isRunning)`, which asks the learner first.
- `getTranslationLanguage(saved)` gives the language of word translations: the site's own, or on a
  Latvian site the choice saved in the exercise. Controls for that choice sit in an element with
  `data-translation-choice` and are hidden on English and Russian sites.
- Counts are written as “Label: 3”, so no text needs plural forms.
- Latvian practice words carry `lang="lv"`, so screen readers pronounce them correctly.

A new page needs `<script src="language.js"></script>` right after its charset, and unit tests check
that its keys exist in all three locale files.

### 2.4 Shared Libraries (`src/lib/`)

Reusable modules consumed by the exercises:

- `aria.js` — ARIA live-region helpers
- `constants.js` — shared constants
- `daily-review.js` — picks the exercise to review today
- `review-memory.js` — reads what other exercises saved about each word and form (see 2.2.1)
- `dom.js` — DOM query/manipulation helpers
- `errors.js` — centralised error reporting
- `exercise-screen.js`, `exercise-screen.css` — shared exercise layout and side panel
- `email-auth.js` — shared MSAL sign-in, verified owner session, token renewal and logout
- `cloud-progress.js` — owner-bound authenticated progress requests
- `auth-probe-errors.js` — safe callback error codes; the probe APIs are retired
- `game-base.js` — base class / helpers for standalone games
- `i18n-format.js` — i18n string formatting
- `i18n.js` — site language, texts and page translation (see 2.3)
- `why.js` — reasons for a wrong answer, built from facts in the exercise data; texts under `why` in `i18n/`. A further tense needs a row in `VERB_ENDINGS` and a `grammar.<tense>` text; the conditional has one row for every person
- `icon.js` — icon rendering
- `loading.js` — loading screen utilities
- `matching-game.js` — generic matching-game engine
- `matching-game/` — sub-modules (`constants.js`, `render.js`, `storage.js`)
- `paths.js` — URL / path utilities
- `personality-data.js` — personality vocabulary data loader
- `reward.js` — reward / celebration effects
- `safeHtml.js` — safe HTML construction
- `sanitize.js` — input sanitisation
- `storage.js` — localStorage abstraction
- `utils.js` — general-purpose utility functions
- `words-data.js` — word data loader (chunked JSON)

### 2.5 Word Quest Authentication and Progress

Production runs `5e7f50f60f64571eed74a47b1872dbde1f136456`, released and
accepted on 2026-12-28, with shared login and progress sync for all 21 exercises. See
[the cutover record](docs/email-password-production-cutover.md) for release evidence,
environment separation and recovery, and the
[platform progress checkpoints](docs/platform-progress-plan.md) for the design.

- The browser uses the pinned MSAL SDK and hosted External ID email/password
  flow. Microsoft hosts credential entry, verification and password recovery.
  `auth-probe.html` is the retained exact callback URI, now a minimal return page
  using `src/auth-callback.js`; it is not a diagnostic test page.
- `email-auth.js` initializes MSAL, acquires the progress API access token and
  asks the API for a verified hashed owner. It uses MSAL's shared
  browser `localStorage` cache and SDK account events. Application code does not copy tokens
  between stores. Logout sends the active account's provider-issued hint, clears
  cached app accounts and synchronously invalidates stale account views/work.
- Shared navigation mounts `site-account.js` on every page, with account status,
  sign-in/out and the `my-progress.html` entry link. `auth-sdk.js` stages a single
  on-demand SDK load; `auth-return.js` validates tab-scoped return destinations
  against published page paths. Callbacks never redirect to arbitrary URLs.
- Requests send tokens in `X-Latvian-Authorization: Bearer <access-token>` because
  the managed SWA gateway can overwrite standard Authorization. The API validates
  signature, configured issuer/tenant/audience, lifetime, SPA client, delegated
  scope and user claim before touching Cosmos. Old SWA principal headers and
  browser-supplied owner fields do not grant access.
- The owner is `extid:` plus SHA-256 of verified tenant ID, NUL and user `oid`.
  Records use that owner as `/userId` partition key and `${ownerKey}:word-quest`
  as ID, with private ownership schema 2 metadata. Dev and production have
  distinct SPA/API registrations and use `progress_dev` / `progress_prod`.
- Local guest and account progress occupy separate namespaces. There is no
  guest/legacy import or account linking. Writes retain pending local state
  until acknowledged; revision conflicts require an explicit choice and
  authentication failures require renewed sign-in.
- Answers that browser storage refuses stay in memory and are stored on the next
  answer, retry or reconnect. If another tab has stored different progress
  meanwhile, the learner chooses. After 6 seconds without a cloud answer the
  learner can play on; a request fails after 30 seconds (`progress-sync.js`).

| Endpoint                                 | Purpose                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/health`                        | Public API liveness                                                                   |
| `GET /api/authConfig`                    | Approved public browser settings, no credentials                                      |
| `GET /api/authSession`                   | Validate the access token and return only the hashed owner                            |
| `GET /api/getProgress?gameId=word-quest` | Return that owner's item or literal JSON `null` when absent                           |
| `POST /api/saveProgress`                 | Validate `gameId`, `data`, `expectedRevision`; save to the verified owner's partition |

Authentication/session/progress responses use no-store. API errors remain
generic; invalid authentication does not reach storage. Missing cloud state must
be explicit JSON: Azure Functions omits `jsonBody: null`, so the handler sends
the literal `null` body. `/api/authProbe`, `/api/authProbeConfig` and the migration
endpoint are removed. `/login` and `/logout` return to Word Quest; its buttons
perform the actual SDK operations.

Current source extends read/write to `darbibas-vards` using its versioned
matching snapshot validator; registered exercises without an adapter remain
disabled. `GET /api/getProgressSummary` reads only the verified owner's partition
and returns per-exercise derived summaries, with distinct missing, planned and
unavailable states. Raw learning state/private storage metadata is excluded.
Word Quest's existing read/write envelope and optional/legacy data fields remain
compatible. See the [Step 3 API contract](docs/platform-progress-plan.md#step-3-api-contract-and-packaging).

The API imports generated portable ESM modules from
`api/generated/progress-contracts/`, not parent website files. Rebuild that
package with `npm run build:progress-api` when shared contracts, the registry or
word data change. CI checks source/artifact parity and tests the API package in
isolation from website sources.

For local setup, install both root and `api/` dependencies. Use
`api/local.settings.json.example` as the configuration template for a local
Functions host and keep real values outside source control. The root static
server does not start Functions. The current browser client accepts only the
same-origin `/auth-probe.html` callback; real local authentication requires a
matching Dev SPA redirect registration. Existing automated tests mock identity
and storage instead of using live credentials or Cosmos records.

## 3. Repository Layout

```
├── src/                    Game modules and shared runtime libraries
│   ├── games/              13 standalone game modules
│   └── lib/                Shared gameplay, authentication and cloud helpers
├── api/                    Managed Node Functions, separate lockfile and tests
│   ├── src/functions/      HTTP handlers
│   ├── src/lib/            JWT validation, Cosmos and progress rules
│   └── test/               API tests with synthetic identities/storage
├── data/                   Source and generated datasets
│   ├── words.json          Main word list (generated)
│   ├── words/              Chunked word data (generated)
│   ├── personality/        Personality vocabulary (CSV source + JSON)
│   ├── lv-en/              Latvian-English forge/unit data
│   ├── lv-ru/              Latvian-Russian forge/unit data
│   ├── decl6-detective/    6th declension items
│   ├── duty-dispatcher/    Roles + tasks data
│   ├── endings-builder/    Endings tables + items + offline bundle
│   ├── maini-vai-mainies/  Reflexive verb items
│   ├── passive-lab/        Passive voice items
│   ├── travel-tracker/     Route data
│   └── legacy/             Legacy verb data
├── i18n/                   Locale files (lv, en, ru) + offline bundle
├── schemas/                JSON validation schemas
├── scripts/                Build, validation, and utility scripts
├── assets/                 Static assets (icons, images, previews)
├── test/                   Node test suites (mirrors src/ structure)
│   ├── games/              Game-specific tests
│   ├── lib/                Library tests
│   ├── scripts/            Build script tests
│   └── helpers/            Test helpers (dom-stubs.js)
├── e2e/                    Playwright smoke tests
├── docs/                   Specs, analysis docs, and roadmap
├── design-plan/            Early design prototypes
├── sentence_surgery_pack/  Sentence surgery dataset (CSV + JSON)
├── .github/workflows/      Reusable CI, automatic Dev and manual production release
└── [root files]            HTML pages, configs, PWA files
```

## 4. Data and Build System

### 4.1 Canonical Sources

- Spreadsheet input: `data/latvian_words_with_translations.xlsx`
- CSV inputs: `data/personality/words.csv`, `data/duty-dispatcher/tasks.csv`
- Hand-authored JSON for game-specific packs

### 4.2 Generated Artifacts

Treat these as generated outputs — **do not hand-edit**:

- `data/words.json`
- `data/words/index.json` + `data/words/chunk-*.json`
- `data/personality/words.json`
- Offline bundles: `data/words.offline.js`, `data/week1.offline.js`,
  `data/endings-builder/offline.js`, `i18n/offline.js`
- API-local progress contracts and vocabulary IDs: `api/generated/progress-contracts/`

### 4.3 JSON Schemas

Schemas in `schemas/` validate key datasets:

- `words.schema.json`, `words-index.schema.json`
- `duty-dispatcher-roles.schema.json`, `duty-dispatcher-tasks.schema.json`
- `maini-vai-mainies-items.schema.json`
- `travel-tracker-routes.schema.json`

### 4.4 Build Commands

```bash
npm run build:data             # XLSX → words.json
npm run build:words:chunks     # Split words into chunks
npm run build:personality      # CSV → personality/words.json
npm run build:topic-words      # topic-words/confirmed.json → units, cards, Endings Builder and Ledus iet! words
npm run build:offline          # Generate offline JS bundles
npm run build:all              # Run entire pipeline
npm run build:auth-client      # Stage pinned public MSAL SDK/license (not a data build)
npm run build:progress-api     # Package shared progress contracts and vocabulary IDs for API deployment
npm run validate:progress-api  # Verify committed API artifacts without changing files
```

## 5. Quality Gates

### 5.1 Local Validation

```bash
npm run lint            # ESLint with Prettier compat
npm run format:check    # Prettier (printWidth: 100)
npm run typecheck       # TypeScript checking
npm test                # Node.js test runner
npm test --prefix api   # API authentication/progress tests
npm run validate:data   # JSON schema validation
npm run validate:i18n   # Locale key parity
npm run test:e2e        # Playwright Chromium smoke tests
```

### 5.2 CI Workflow

`.github/workflows/test.yml` runs on PRs, pushes to `main`/`dev`, manual dispatch
and workflow calls, split into three jobs:

1. **Quality + Unit** (`quality`):
   lint → format check → typecheck → coverage → data validation →
   i18n validation

2. **API Quality + Unit** (`api-quality`):
   separate API dependency installation and Node tests

3. **E2E** (`e2e`, runs after both unit jobs):
   Playwright Chromium smoke/authentication tests with failure artifact upload

Workflow features:

- Concurrency cancellation per ref
- Least-privilege permissions (`contents: read`)
- Dependency caching + Playwright browser caching
- 14-day retention for failure artifacts
- Optional `commit_sha` input checked out by every job for the production release gate

### 5.3 Test Coverage

Unit tests mirror the source tree under `test/`:

- `test/lib/` — shared helpers, authentication sessions and cloud transport
- `test/games/` — rules and progress of the exercises
- `test/scripts/` — build script tests
- `api/test/` — signed-token validation, partition ownership, revisions and response serialization

E2E tests in `e2e/`:

- `smoke.spec.js` — per-game smoke tests
- `game-pages.spec.js` — page-load validation
- `exercise-layout.spec.js` — the shared exercise screen on a phone, and each exercise's flow
- `email-auth-discovery.spec.js` — real SDK discovery and synthetic callback/logout flows
- `word-quest-auth.spec.js` — cloud save/restore, account changes, conflicts, slow accounts, full storage
  and offline guest play

## 6. PWA and Offline

- `sw.js`: Service worker with cache strategies and offline behaviour
- `manifest.json`: Install metadata and icons
- `scripts/page-init.js`: Service worker registration and update prompt

The service worker precaches every exercise with its modules, styles and data. The sign-in
SDK is optional there because GitHub Pages does not have it. Private
APIs, `/.auth` and callback HTML/JS bypass caches. Guest play can work offline
after assets are cached. If identity cannot be verified on reload, Word Quest
opens the guest namespace; account-local progress remains stored for the next
verified sign-in. See [offline and recovery details](docs/word-quest-email-auth.md).

When adding new pages or assets that must work offline:

1. Add assets to service-worker cache lists.
2. Bump `CACHE_VERSION` in `sw.js`. Recordings have a cache of their own, `VOICE_CACHE_NAME`; raise it only when an existing text is recorded again.
3. Re-test both online and offline behaviour.

## 7. Configuration Files

| File                              | Purpose                                               |
| --------------------------------- | ----------------------------------------------------- |
| `.nvmrc`                          | Node.js version (20)                                  |
| `.prettierrc.json`                | Prettier config (`printWidth: 100`, single quotes)    |
| `.eslintrc.cjs`                   | ESLint config with Prettier compatibility             |
| `.editorconfig`                   | Editor whitespace / encoding settings                 |
| `tsconfig.check.json`             | TypeScript checking config (no emit)                  |
| `jsconfig.json`                   | VS Code JavaScript project settings                   |
| `playwright.config.js`            | Playwright E2E configuration                          |
| `.husky/`                         | Git hooks (pre-commit: lint-staged)                   |
| `staticwebapp.config.json`        | Managed Node runtime and legacy entry redirects       |
| `api/local.settings.json.example` | Local API configuration template; no real credentials |

## 8. Documentation Governance

Documentation is intentionally scoped to active references:

- Keep technical truth in `README.md` and this file (`documentation.md`)
- Use `AGENTS.md` for contributor/agent coding guidelines
- Keep game-level behaviour and specs under `docs/*-spec.md`
- Keep the development log in `progress.md`
- Keep current authentication behavior in `docs/word-quest-email-auth.md` and
  deployment evidence/next steps in `docs/email-password-production-cutover.md`
- Retain superseded migration/probe plans only as clearly labelled historical
  evidence, linking readers to the active plan instead of leaving live-looking checklists

## 9. Deployment Notes

- GitHub Pages/other static hosts support local gameplay; they do not provide
  the Azure account/progress API.
- Dev deploys automatically from `dev` after reusable CI. Production uses
  `.github/workflows/azure-static-web-apps-production.yml`: manual dispatch from
  `main`, selected-commit ancestry/baseline checks, exact-commit CI, then the
  existing `production` environment approval. A main merge alone does not deploy Azure.
- Both Azure staging workflows build the ignored pinned MSAL SDK/license into
  the static artifact. The API deploys separately from `api/`. Older recovery
  commits without the auth build script skip SDK staging in production.
- Current release/configuration/acceptance and rollback instructions are in
  [the production cutover guide](docs/email-password-production-cutover.md).
- Validate service-worker updates whenever cached assets change
- Prefer runtime paths that work under sub-path hosting
