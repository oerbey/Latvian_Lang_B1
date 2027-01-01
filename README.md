# Latvian Language B Games

A static, browser-first collection of Latvian B-level learning games and drills.

The project is built with vanilla ES modules, ships as a Progressive Web App
(PWA), and runs without a bundler.

See [CHANGELOG.md](CHANGELOG.md) for notable changes and release history recorded
from September 2026 onward.

## Highlights

- **28 exercises** covering verbs, grammar, sentence repair, vocabulary,
  and character-trait practice
- PWA support with service-worker caching and offline fallbacks
- One Latvian / English / Russian language setting for the whole site (`i18n/`)
- Mobile-friendly responsive layouts with keyboard and screen-reader support
- Home page that lists every exercise, filters them by skill, and
  suggests what to review today and the ones played last
- One screen layout for the exercises, with settings and instructions in a side panel
- Data build pipeline for generated JSON artifacts
- Comprehensive CI: lint, format, typecheck, unit tests, data/i18n
  validation, and Playwright E2E

## Accounts and cloud saves

Accounts use hosted email/password sign-in through Microsoft Entra External ID on
Azure Static Web Apps Free hosting. Guests play locally; signed-in progress is kept
separate per account and can restore across browsers. Microsoft social login,
account linking and moving guest history into an account are not supported.

One shared sign-in syncs all 28 exercises and shows them on My Progress.

**Release status, accepted 2026-12-28:** Production runs
`5e7f50f60f64571eed74a47b1872dbde1f136456`, deployed through the approved Azure
release on 2026-12-28. The full account checks (existing progress, saving, a second
browser and two-account separation) passed on the previous release. The Free hosting plan is retained. GitHub Pages
updates from `main` for guest play only; it does not deploy the Azure API.

- [Integration and offline behavior](docs/word-quest-email-auth.md)
- [Production configuration, release and recovery](docs/email-password-production-cutover.md)
- [Implementation plan and acceptance history](docs/email-password-authentication-plan.md)
- [Platform progress expansion: contracts and implementation checkpoints](docs/platform-progress-plan.md)

## Game Entry Points

| Page                               | Focus                                                      |
| ---------------------------------- | ---------------------------------------------------------- |
| `index.html`                       | Homepage — exercise cards filtered by skill                |
| `darbibas-vards.html`              | Verb matching                                              |
| `conjugation-sprint.html`          | Conjugation speed rounds (timed / untimed)                 |
| `endings-builder.html`             | Morphology / endings drag-and-drop                         |
| `passive-lab.html`                 | Passive voice building                                     |
| `sentence-surgery-passive.html`    | Passive sentence repair                                    |
| `decl6-detective.html`             | 6th declension detective — search rooms, pick forms        |
| `travel-tracker.html`              | Route / prefix practice on a Latvia map                    |
| `maini-vai-mainies.html`           | Reflexive vs non-reflexive verbs                           |
| `duty-dispatcher.html`             | Debitive / dative role assignment (drag-and-drop)          |
| `rakstura-ipasibas-match.html`     | Character-trait matching                                   |
| `rakstura-ipasibas-expansion.html` | Expanded character-trait matching                          |
| `character-traits.html`            | Character-trait free practice                              |
| `market-day.html`                  | Market shopping: amounts, cases and prices in words        |
| `ledus-iet.html`                   | River crossing on adjective and noun endings that agree    |
| `daily-review.html`                | Ten mixed questions a day from everything practised        |
| `phone-call.html`                  | Phone calls that ask for what a smudged ad does not say    |
| `cat-missing.html`                 | Listening: neighbours’ voice messages about a missing cat  |
| `already-done.html`                | Compound tenses and commands in sentences                  |
| `flash-cards.html`                 | Flash cards with spaced reviews, in four sets              |
| `english-latvian-arcade.html`      | EN → LV Word Catcher arcade                                |
| `word-quest.html`                  | RPG-style grammar adventure                                |
| `week1.html`                       | Movement verbs with prefixes: word pairs and prefix choice |

### Concept / Prototype Pages

| Page                              | Notes                                        |
| --------------------------------- | -------------------------------------------- |
| `word-quest-landing-concept.html` | Standalone UI concept for Word Quest landing |
| `design-plan/`                    | Early design prototypes (HTML + CSS + JS)    |

## Quick Start

Requires **Node.js 20** (see `.nvmrc`).

```bash
npm ci
npm ci --prefix api
npm run start
```

Open [http://localhost:5173](http://localhost:5173).

Startup builds the pinned public authentication SDK into ignored
`assets/vendor/msal-browser/`. The static server supports local guest play; it
does not host `/api/*` or provide working cloud sign-in. API development needs
the managed Functions runtime/settings described in
[the architecture guide](documentation.md#25-word-quest-authentication-and-progress).
Interactive localhost sign-in also needs an explicitly registered Dev callback;
automated browser tests use synthetic authentication instead.

## Development Commands

| Command                         | Description                                                         |
| ------------------------------- | ------------------------------------------------------------------- |
| `npm run start`                 | Serve locally on port 5173                                          |
| `npm test`                      | Run Node.js unit tests                                              |
| `npm test --prefix api`         | Run API authentication and progress tests                           |
| `npm run build:auth-client`     | Stage the pinned public MSAL SDK and license                        |
| `npm run build:progress-api`    | Generate the API-local shared progress contracts and vocabulary IDs |
| `npm run validate:progress-api` | Check generated API contracts against their sources                 |
| `npm run verify:cloud:dev`      | Check Dev API health and anonymous rejection                        |
| `npm run test:watch`            | Unit tests in watch mode                                            |
| `npm run test:coverage`         | Unit tests with coverage                                            |
| `npm run test:e2e`              | Playwright E2E smoke tests (Chromium)                               |
| `npm run lint`                  | ESLint (with Prettier compat)                                       |
| `npm run format`                | Apply Prettier formatting                                           |
| `npm run format:check`          | Check Prettier formatting (CI)                                      |
| `npm run typecheck`             | TypeScript checking via `tsconfig.check.json`                       |
| `npm run validate:data`         | Validate JSON datasets against schemas                              |
| `npm run validate:i18n`         | Check locale files for key parity                                   |

## Data Build Pipeline

Source-first workflow — edit canonical source files (`.xlsx` / `.csv` /
JSON), then regenerate artifacts with scripts. Do **not** hand-edit
generated output.

| Command                      | Description                                    |
| ---------------------------- | ---------------------------------------------- |
| `npm run build:data`         | Convert spreadsheet → `data/words.json`        |
| `npm run build:words:chunks` | Split into `data/words/index.json` + chunks    |
| `npm run build:personality`  | Rebuild `data/personality/words.json` from CSV |
| `npm run build:topic-words`  | Rebuild the topic units from checked words     |
| `npm run build:offline`      | Refresh offline bundles                        |
| `npm run build:all`          | Run the full pipeline above                    |

Generated files:

- `data/words.json`
- `data/words/index.json` and `data/words/chunk-*.json`
- `data/personality/words.json`
- `data/words.offline.js`, `data/week1.offline.js`,
  `data/endings-builder/offline.js`, `i18n/offline.js`

## Testing and CI

Run these locally before opening a PR:

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm test --prefix api
npm run validate:data
npm run validate:i18n
npm run test:e2e
```

GitHub Actions CI (`.github/workflows/test.yml`) runs three jobs:

1. **Quality + Unit** — lint, format check, typecheck, coverage,
   data/i18n validation
2. **API Quality + Unit** — API authentication, validation, ownership and storage tests
3. **E2E (Playwright)** — Chromium smoke and authentication tests after both unit jobs, with failure artifact
   upload

CI features: concurrency cancellation per ref, least-privilege
permissions (`contents: read`), dependency + Playwright browser caching.

## Documentation Map

| File                                         | Purpose                                                           |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `README.md`                                  | This file — project overview and quick start                      |
| `documentation.md`                           | Technical architecture and maintenance guide                      |
| `AGENTS.md`                                  | Repository guidelines for contributors and AI agents              |
| `progress.md`                                | Development log and change history                                |
| `docs/*-spec.md`                             | Game-level specification / design documents                       |
| `docs/word-quest-email-auth.md`              | Current authentication, progress and offline behavior             |
| `docs/email-password-production-cutover.md`  | Verified environment setup and manual production release/recovery |
| `docs/email-password-authentication-plan.md` | Current release scope and implementation/acceptance history       |

The earlier multi-provider plan, migration bridge guide and Dev probe record
are historical references. Their old deployment instructions are superseded.

## Stack

- **Runtime**: Vanilla JavaScript ES modules — no bundler
- **UI**: Bootstrap 5.3 (CDN), HTML5 Canvas in Word Catcher
- **Node.js 20** (`.nvmrc`) — tooling, test runner, build scripts
- **Testing**: Node built-in test runner + Playwright E2E
- **Quality**: ESLint + Prettier (`printWidth: 100`) + TypeScript checks
- **PWA**: Service worker (`sw.js`) + `manifest.json`
- **Cloud progress**: Azure managed Node 20 Functions + Cosmos DB; Entra External ID + MSAL
- **Data**: JSON schemas (`schemas/`), XLSX/CSV sources, offline JS bundles

## Contribution Notes

- Keep branch work on feature branches
- Use imperative commit messages
- Avoid editing generated artifacts directly — run build scripts instead
- Include screenshots for user-facing UI changes when practical
- See `AGENTS.md` for detailed coding style, commenting, and testing
  guidelines
