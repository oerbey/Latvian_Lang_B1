Original prompt: [$develop-web-game](/Users/onurerbey/.codex/skills/develop-web-game/SKILL.md) Please review conjugation sprint game. Find improvements for both gaming perspective and UI. You work should be done in a remote branch.

## 2026-02-24 - Implementation start

- Created branch `codex/conjugation-sprint-balanced-pass`.
- Starting focused Conjugation Sprint upgrade implementation with optional no-timer mode.
- Added `src/games/conjugation-sprint/logic.js` with form validation, prompt-pool builder, option generation fallback, pace-mode normalization, and score delta helper.
- Reworked `src/games/conjugation-sprint/index.js` to support validated prompt pools, robust options, timed/untimed pacing, keyboard shortcuts, and persisted best stats/pace mode.
- Updated `conjugation-sprint.html` with `paceMode`, `timer`, `best`, progress bar, and `feedback` elements.
- Refreshed `src/games/conjugation-sprint/styles.css` for timer states, feedback styling, progress visuals, and mobile readability.
- Added `test/games/conjugation-sprint/logic.test.js` for prompt filtering, option guarantees, and timed/untimed scoring.
- Updated `test/games/conjugation-sprint/index.test.js` for new required DOM ids.
- Expanded `e2e/smoke.spec.js` Conjugation Sprint smoke case to cover timed timeout behavior and untimed no-timeout behavior.
- Validation run: `npm test` passed (59 tests).
- Validation run: `npm run test:e2e -- e2e/smoke.spec.js -g "conjugation sprint"` passed.
- Validation run: `npm run lint` passed.

## TODO / Suggestions for next agent

- Consider adding a dedicated integration test for localStorage persistence of `preferredPaceMode` and best stats.
- Optionally add a compact mobile variant that collapses hero badges to expose more board area above the fold.

## 2026-02-24 - Full GUI redesign pass

- Rebuilt `conjugation-sprint.html` into a new "stage + mission HUD + question panel + accuracy matrix" layout while preserving all gameplay ids/hooks.
- Replaced `src/games/conjugation-sprint/styles.css` with a complete visual system refresh (new gradients, card hierarchy, control styling, responsive layout, and motion).
- Reformatted redesign files with `npx prettier --write conjugation-sprint.html src/games/conjugation-sprint/styles.css`.
- Re-ran checks after redesign: `npm test`, `npm run test:e2e -- e2e/smoke.spec.js -g "conjugation sprint"`, and `npm run lint` all passed.
- Captured visual QA screenshots (desktop + mobile) and adjusted stacked mobile order so the question panel appears above HUD when screen is narrow.

## 2026-02-24 - Follow-up fixes (dark mode + timed start)

- Set default pace mode to `untimed` and changed fallback persisted preference to `untimed`.
- Added `#startTimed` button for timed mode; timer now starts only after explicit click per round.
- Disabled answer/skip controls while timed round is waiting for `Start timer`.
- Added timer "ready" state and new UI classes for start-gated timed rounds.
- Improved dark-mode label readability for HUD meta labels (including ROUND PROGRESS).
- Updated Conjugation Sprint smoke test to validate start-gated timed flow.
- Added `startTimed` id assertion to HTML structure test.

## 2026-02-26 - Decl6 detective full rebuild start

- Current prompt: Recreate “Kas ir manā mājā? — 6th Declension Detective” from scratch because gameplay quality is unsatisfying.
- Audited existing implementation (`decl6-detective.html`, `src/games/decl6-detective/*`, `data/decl6-detective/items.json`, `docs/decl6-detective-spec.md`).
- Decision: replace current dual-mode card flow with a new single-board detective loop and deterministic test hooks (`render_game_to_text`, `advanceTime`).
- Verified no existing e2e test directly covers gameplay for `decl6-detective`, so a new smoke path should be added after rewrite.

- Replaced `decl6-detective.html` from scratch with a new canvas-first detective stage + dossier UI.
- Replaced `src/games/decl6-detective/index.js` with a new gameplay loop: room investigation, answer lock/unlock flow, hearts/timer pressure, scoring/streak system, and restart/victory/gameover states.
- Added deterministic automation hooks: `window.render_game_to_text` (includes room coordinates + clue state) and `window.advanceTime(ms)`.
- Re-themed `src/games/decl6-detective/styles.css` for the new layout and mobile/fullscreen behavior.
- Added smoke coverage in `e2e/smoke.spec.js` for starting the detective game, solving one clue, and advancing to the next case.
- Playwright skill loop run with `$WEB_GAME_CLIENT` + temporary local server on port `4173`.
- Fixed web-game client blocker: removed `frame-ancestors` from page-level meta CSP to stop console error spam that halted iteration captures.
- Fixed automation instability: switched menu loop to stop rewriting timer text every frame when not in `playing` mode.
- Adjusted canvas status banner so non-playing modes render explicit status (`menu` / `gameover` / `victory`).
- Captured and reviewed canvas screenshots + state dumps under:
  - `output/web-game/decl6-pass4/`
  - `output/web-game/decl6-pass5/`
- Added robust e2e solve logic to avoid ambiguous text matches (`valsts` vs `valsts (pl.)`).

## 2026-02-26 - Validation summary

- `npm run test:e2e -- e2e/smoke.spec.js -g "decl6 detective"` ✅
- `npm test` ✅ (59/59)
- `npm run lint` ✅

## TODO / Suggestions for next agent

- Investigate why Playwright reports `#decl6-start` as unstable for direct mouse click and consider removing that fragility (keyboard start already works reliably).
- Consider adding one more e2e assertion that validates hearts/time penalties after wrong-room investigation.
- Optional UX improvement: add an explicit focus outline/state in the dossier options for keyboard-only learners.

## 2026-02-26 - Decl6 instructions added

- Added a dedicated in-game `Kā spēlēt / How to play` instructions block in the dossier (`decl6-detective.html`).
- Instructions now explain full round flow: start, room navigation, investigation, answer selection, penalties, and win condition.
- Added styles for a readable collapsible instruction panel in `src/games/decl6-detective/styles.css`.
- Validation: `npm run test:e2e -- e2e/smoke.spec.js -g "decl6 detective"` passed.

## 2026-05-02 - Word Quest prefixed nākt world

- Current prompt: Create another Word Quest style matching exercise for pienākt, nonākt, nākt, sanākt, pārnākt, atnākt, and pienākties.
- Audited Word Quest world definitions and battle flow in `src/games/word-quest/main.js`.
- Plan: add a sixth data-driven Word Quest world using `data/latvian_prefixed_verb_exercise.spec.json`, generating meaning-match battle prompts from `target_words`.
- Added `Coming Verb Quest` to Word Quest with 7 nodes and meaning-match battles generated from the prefixed verb spec JSON.
- Updated Word Quest copy from 5 to 6 worlds and added automation hooks (`render_game_to_text`, `advanceTime`) for state inspection.
- Fixed the Word Quest Bootstrap bundle SRI typo caught by the web-game client.
- Added e2e coverage for the sixth world and answering a prefixed-coming meaning challenge.
- Validation: `npm run lint`, focused Word Quest Playwright tests, web-game client pass, `npm test`, and full `npm run test:e2e` passed.
- Visual QA artifacts: `output/web-game/word-quest-prefixed-coming-pass2/map-screen.png` and `output/web-game/word-quest-prefixed-coming-pass2/battle-screen.png`.

## 2026-05-10 - Similar word groups exercise

- Current prompt: Create a totally new exercise from grouped Latvian words such as `atzīmēta`, `piezīmēta`, `pārzīmēta`, `rādīta`, `radīta`, and `parādīta`.
- Added standalone data-driven exercise page `similar-word-groups.html` with 11 groups and 33 word-choice tasks.
- Added `data/similar-word-groups.json`, `src/games/similar-word-groups/logic.js`, `index.js`, and `styles.css`.
- Wired the exercise into the homepage catalogue, nav, service worker cache, homepage counts, and smoke/e2e tests.
- Validation: `npm test`, `npm run lint`, `npm run typecheck`, `npm run validate:data`, `npm run validate:i18n`, `npm run test:e2e -- e2e/game-pages.spec.js`, and focused homepage smoke passed.
- Follow-up: restyled the exercise to use the shared `--dp-*` blue/teal palette in light and dark modes, removed the outdated warm brown/ruby accents, and added dark-theme e2e coverage.

## 2026-07-11 - Form Factory v3 independent UI redesign

- Current prompt: replace the v2-like Form Factory v3 interface with a genuinely new, modern mobile-first UI.
- Audited v2 and v3 and identified the shared card, chip, HUD, and stacked-answer composition as the main source of similarity.
- Rebuilt v3 around an industrial morphology workbench: assembly-line deck selector, full-screen round console, segmented production progress, 2x2 ending keyboard, integrated feedback strip, and score-poster summary.
- Split answer keys into visible stem and ending parts while retaining complete accessible names.
- Added Enter-to-advance behavior after feedback and updated the focused browser smoke test.
- Fixed inherited body scrolling, hid the oversized shared footer link list on phones, and bumped the offline cache to `v23`.
- Preserved the data model, progress storage, DOM test hooks, and 12-question round behavior.
- Visual QA completed for 390x844 light/dark start, play, feedback, and summary states plus desktop gameplay; no horizontal overflow or console errors found.
- Validation passed: `npm test` (98 tests), `npm run lint`, `npm run typecheck`, `npm run format:check`, focused Form Factory v3 Playwright smoke, and the required web-game client loop.

## TODO / Suggestions for next agent

- No known follow-up items from this redesign pass.

## 2026-07-31 - Sentence Surgery focused repair redesign

- Current prompt: implement the approved mobile-first Sentence Surgery focused-repair plan with instant grading, settings/review flows, LV/EN/RU localization, accessible feedback, modular game logic, and full validation.
- Preserving the existing page URL, 52-item dataset, saved completion statistics, and unrelated worktree changes.
- Implementation started with separate workstreams for the page shell/styles, pure game logic/progress, and localization before controller integration.
- Added a Sentence Surgery JSON Schema and semantic `validate:data` checks for unique IDs, exactly one token mismatch, matching declared error tokens, and an exact-target word-bank option.
- Validation checkpoint: `npm run validate:data` passes with the new schema and semantic checks.
- Integrated the modular controller and DOM renderer; focused Sentence Surgery unit/structure/i18n tests pass under the repository jsdom setup.
- First required web-game-client capture matched `render_game_to_text`; removed the ineffective `frame-ancestors` meta directive after Chromium reported it as a console error (framing protection must be an HTTP response header).
- Replaced irrelevant agreement distractors with generated gender/number forms from the exact participle stem; runtime questions now offer only the intended grammar contrast.
- Added DOM coverage for the single prose sentence, one repair slot, delayed English translation, localized labels, wrong-choice focus preservation, and success-to-Next focus.
- Focused Playwright coverage now passes for keyboard-only wrong/correct/Next play, one attempt per activation, language persistence, review-completed, reset confirmation, 320/375px layout, desktop centering, light/dark contrast, reduced motion, and overflow.
- Mobile solved-state QA exposed and fixed a nested-scroll trap caused by the shared `height: 100%` body rule; feedback and Next are now reachable and were visually rechecked at 375×667.
- Full Playwright initially exposed one unrelated stale Form Factory smoke selector (`fx-*` versus the checked-in `ff-*` shell); updated selectors only, then confirmed the complete 25-test browser suite passes.
- Final validation: `npm test` (148/148), `npm run typecheck`, `npm run lint`, `npm run validate:data`, `npm run validate:i18n`, targeted Prettier checks, focused Sentence Surgery Playwright (3/3), required web-game-client state/screenshots, and full `npm run test:e2e` (25/25) all pass.
- Removed one stale nonexistent LV–RU file from the service worker’s all-or-nothing precache; all 131 remaining `CORE_ASSETS` paths now resolve, including the new Sentence Surgery modules and locale catalogs.

## TODO / Suggestions for next agent

- No known Sentence Surgery follow-up items.

## 2026-07-11 - Form Factory v3 dark mode and PC usability follow-up

- Current prompt: improve difficult dark-mode usage and review the PC layout.
- Root cause: `--ffv3-ink` and `--ffv3-paper` represented both text and structural surfaces, causing the console and keyboard bay to invert in dark mode.
- Split the visual system into canvas, surface, stage, text, muted text, line, console, console text, option, and navigation roles.
- Kept the run bar and answer bay consistently dark in both themes while giving dark mode readable stage and key surfaces.
- Moved the side-by-side workbench to a true desktop breakpoint and rebalanced it around a wider, vertically centered reading stage and centered ending keyboard.
- Removed the desktop workbench minimum height after visual QA showed it pushed the feedback strip below the viewport.
- Added Playwright coverage for dark-mode text contrast, desktop pane geometry, horizontal overflow, and feedback visibility within the viewport.
- Visual QA completed at 390x844 and 1440x900 for dark start, play, and feedback states; light desktop gameplay was also rechecked with the web-game client.
- Validation passed: `npm test` (98 tests), `npm run lint`, `npm run typecheck`, `npm run format:check`, focused Form Factory v3 Playwright tests, and the required web-game client loop.

## TODO / Suggestions for next agent

- No known follow-up items from this dark-mode and desktop pass.

## 2026-07-31 - Form Factory v3 adaptive ladder

- Current prompt: Apply the Darbības Vārdi V2 exercise logic and matching UI to Form Factory V3.
- Preserved the existing Form Factory v3 deck filters and data source while replacing the one-stage random cloze loop with per-item Leitner records.
- Added three automatic stages: ending-rule recognition, contextual cloze recognition, and typed full-form production.
- Added due-first round selection, a four-new-item cap, immediate one-time retries, persisted XP/mastery, and deck health summaries.
- Rebuilt the start, play, feedback, and summary layouts around the Darbības Vārdi V2 information architecture while retaining Form Factory terminology.
- Added unit coverage for record promotion/reset, adaptive ordering, deck summaries, all three task shapes, and stage-based XP; focused unit suite passes (11/11).
- Added focused browser coverage for rule, cloze, typed build, dark desktop contrast, feedback positioning, and 390px mobile fit; all 5 focused tests pass.
- Ran the required web-game client and visually inspected start, play, and feedback screenshots plus matching `render_game_to_text` state; hid the footer during play after the first feedback capture exposed an overlap.
- Final validation: full unit suite 121/121, lint, typecheck, data validation, i18n validation, focused Form Factory e2e, and all game-page e2e tests pass.
- Repository-wide `format:check` remains blocked by six pre-existing unformatted Darbības Vārdi V2 / Endings Builder files; all files changed for this task pass a targeted Prettier check.

## TODO / Suggestions for next agent

- No known Form Factory v3 follow-up items.

## 2026-07-31 - Endings Builder V2-style UI redesign

- Current prompt: make the Endings Builder exercise UI similar to Darbības Vārdi V2.
- Reframed the page into separate start and play screens using the V2 visual hierarchy and palette.
- Added a welcome overview, three-step training explanation, strict-mode setting, compact sticky HUD, focused task card, and bottom action sheet.
- Preserved ending drag/click selection, full-form typing, Latvian keypad, rule table, strict matching, score, streak, accuracy, and reporting.
- Added `render_game_to_text` and `advanceTime` browser automation hooks.
- Visual QA covered desktop start/play, 390px mobile play/feedback, and settled dark mode with no horizontal overflow or console errors.
- Fixed two issues found during QA: retained start-screen scroll and a transformed containing block that displaced the fixed action sheet.
- Fixed a stale wrong-answer timeout that could overwrite a rapid correct selection.
- Validation passed: full unit suite (121/121), lint, typecheck, targeted formatting, focused Playwright smoke, and the required web-game client loop.

## TODO / Suggestions for next agent

- No known follow-up items from this redesign pass.

## 2026-09-14 - Dev Azure deployment E2E contrast stabilization

- Current prompt: unblock the dev-only Azure sync deployment after the Sentence Surgery contrast check failed in GitHub Actions; production remains untouched.
- Reproduced the focused test ten times locally in CI mode without failure, confirming runner-dependent behavior rather than a consistent visual regression.
- Diagnostics captured the actual failing colors: the document reported dark mode while the sentence and repair text still used light-theme tokens.
- Root cause: the theme controller updated `<html>`, but shared game-theme dark palettes are selected by a `data-bs-theme` attribute on `<body>`.
- Updated the controller to keep theme attributes synchronized on both elements, and updated the test to switch through the real theme control and assert both elements.
- A full-suite run showed that Chromium can expose the new attributes before inherited color tokens finish recalculating under load, so the check now waits for the expected computed sentence color before measuring contrast.
- Added format-aware color conversion for `rgb()` and `color(srgb)` plus a browser fallback for other supported CSS color syntaxes.

## 2026-09-15 - Dev-only production-readiness identity metadata

- Current prompt: prepare the accepted Microsoft-only Azure sync implementation
  for a future production release while the owner retains control of the merge.
- Production remains untouched; all code work is on `dev` and no deployment or
  Cosmos operation is part of this task.
- Added private, server-derived identity-provider metadata and an explicit
  ownership schema version to new progress writes without changing the current
  document ID or `/userId` partition strategy.
- Public progress responses intentionally omit the new ownership metadata.
- Added API coverage proving browser-supplied ownership metadata is ignored and
  legacy records acquire server-derived metadata on their next successful save.
- Validation passed: API tests (7/7), root tests (152/152), lint, typecheck,
  formatting, data validation, i18n validation, and full Playwright (25/25).
- The required web-game client pass was visually inspected against anonymous
  Dev: the Word Quest title screen and text state matched, no console errors were
  recorded, and no authenticated API or Cosmos write was attempted.

## TODO / Suggestions for next agent

- Before enabling multiple providers, introduce a canonical application account
  ID and proof-based account linking; never link accounts by email alone.
- Treat any switch from preconfigured Entra authentication to custom OIDC as an
  identity-migration event and verify it with dedicated Dev accounts.

## 2026-10-01 - Old Dev migration bridge implementation

- Owner explicitly deferred production live two-account isolation and authorized Step 3. Production placement passed (one matching post-release record in `progress_prod`, zero in `progress_dev`); historical telemetry collection was disabled. Updated acceptance PR #201 with these results and deferrals.
- Created `feature/old-dev-migration-bridge` from accepted Dev `45f54ca6d8fc351c0cf51e2ca262086a58661a1e`.
- Added authenticated, old-origin `POST /api/migration/start`, default-disabled Dev issuance guards, server-only snapshot ownership, 256-bit random tokens, hash-only operation IDs, bounded snapshots/revisions, 15-minute expiry, one-hour TTL and no-store responses.
- Added the old-Dev-only Word Quest copy-token panel, capture/expiry messaging, sync-readiness gate and in-memory token clearing. Added required module precaching and bumped the service worker cache version.
- Azure actions: created `llb1/accounts_dev` with `/pk`, existing shared throughput, automatic indexing and TTL On (no default); verified TTL after explorer reload. No production settings, progress records or hosting plan changed.
- Azure limitation: embedded SWA environment controls could not be operated; native Brave fallback access was not approved. Old Dev accounts/issuance settings remain pending. Issuance remains disabled by default.
- Verification: root tests 152 passed, API tests 12 passed, full Playwright 28 passed before adding the additional expiry edge case; focused bridge tests cover guest/origin visibility, readiness, explicit copy, sign-out clearing, generation failure and expiry. Lint, typecheck, data/i18n validation and touched-file formatting passed. Snapshot UI screenshot uses a synthetic test token.
- Deployment state: old Dev still serves accepted `45f54ca6d8fc351c0cf51e2ca262086a58661a1e`; bridge deployment SHA/live issuance acceptance are pending. Instructions and recovery are in `docs/old-dev-migration-bridge.md`. Stop before Chunk 4 until the bridge handoff passes.

## 2026-10-07 - Merged bridge deployment and Dev accounts setting

- Owner merged PR #202 and authorized the next steps. Dev SHA `6b8c377c3298121cb6d1985be5e5bf15c9354548` passed CI and Azure Dev deployment (runs 37664952040 and 37664952672).
- Saved and verified `COSMOS_ACCOUNTS_CONTAINER=accounts_dev` through Azure Portal on the old Dev environment; `COSMOS_PROGRESS_CONTAINER=progress_dev` remains in place. Production settings and progress records were not changed.
- Live read-only verifier passed health and anonymous progress GET/POST rejection; anonymous migration POST returned 401. The deployed guest page contains the migration panel and hides it.
- Owner confirmed dedicated-account sign-in/save/refresh restore. Then saved and verified old Dev `MIGRATION_ISSUANCE_ENABLED=true`; owner confirmed live token generation, capture/expiry and explicit copy.
- Read-only Cosmos metadata returned one operation created at `2026-10-07T18:26:29.742Z`, expiring exactly 15 minutes later, TTL 3600, source revision 8, pending status, attempt count 0, schema version 1. Aggregate storage-shape query returned 1 for migration-prefixed 74-character equal id/pk keys with no raw token/userId properties. No player snapshots or identity values were read.
- Chunk 3 accepted with the previously authorized live two-account isolation deferral. Frozen bridge fallback is `6b8c377c3298121cb6d1985be5e5bf15c9354548` at the existing old Dev URL. Chunk 4 may proceed; redirect Dev workflow before further Dev merges to preserve this build.
- Chunk 4 preparation: Azure creation form prepared for `latvian-auth-dev-014d1e`, `AZ-myWebApp`, West Europe, Standard hosting, deployment-token authorization, manual source and enterprise edge off. Official pricing page displayed US$9/app/month plus applicable taxes/currency conversion and usage. Owner answered “Hold off on the paid resource.” Creation was not submitted. Reverted the uncommitted workflow redirection; no new resource or secret transfer occurred. Keep acceptance documentation as a draft until an approved workflow redirection can preserve the old bridge build.

## 2026-10-07 - Replacement email/password implementation plan

- Owner chose email/password-only authentication on Free hosting and confirmed that existing accounts/progress need not be preserved because they are the only current user.
- Added `docs/email-password-authentication-plan.md`: External ID hosted registration/login/reset with direct MSAL integration and server-validated API access tokens; existing Free resource/URLs, managed Functions and Dev/production progress containers retained.
- Removed migration, canonical-account/linking registry, social providers and the paid isolated resource from the replacement scope. New accounts start fresh; no database/account deletion is necessary.
- The plan includes a Free API feasibility gate, environment-specific app registrations, token/ownership validation, guest/account state isolation, automated/live acceptance and manually approved production release/recovery.
- This turn creates a plan only. Azure configuration, migration issuance, app code, accounts, progress and deployments have not been changed. Historical PR #203 instructions are superseded by this replacement plan and must be reconciled before implementation.

## 2026-10-07 - Retire the migration setup (replacement Step 1)

- Owner authorized the first step of the replacement email/password plan. Created `feature/retire-migration-setup` from the acceptance-record branch, preserving its history and the new plan.
- Azure: saved and verified Dev `MIGRATION_ISSUANCE_ENABLED=false`; removed Dev `COSMOS_ACCOUNTS_CONTAINER`. Progress stays `progress_dev`; no production setting, record, container, credential or hosting-plan change.
- Removed migration endpoint/route, frontend helper/panel/styles, accounts-container helper and migration-specific API/browser tests. Bumped service worker to v27, retaining cloud-progress precaching and the title-page scrolling fix. Existing Microsoft sign-in/cloud-sync handlers and gates are unchanged.
- Archived the previous multi-provider plan, recorded the replacement plan and superseded old freeze/migration instructions. Opened retirement PR #204 and closed PR #203 as superseded; existing Free Dev workflow remains the deployment path.
- Root tests 152 passed, remaining API tests 7 passed and full browser suite 25 passed. Lint, typecheck, full formatting, data/i18n validation and diff checks passed. Azure reads confirmed Free hosting and production `progress_prod` with no migration setting. Live read-only Dev and production health/anonymous progress rejection checks passed; no Cosmos writes were performed by the verifier.
- Existing deployment baselines: Dev `6b8c377c3298121cb6d1985be5e5bf15c9354548`, production `cbed2cc6f70f245a3673548cc5f2deb57e764950`. Live issuance is disabled now; code removal awaits Dev merge/deployment. External ID configuration and new email/password implementation have not started.

## 2026-10-11 - Email/password Free-hosting feasibility preparation

- Owner merged retirement PR #204 and authorized the next steps. Verified Dev `7ebbff8fe9e1d242e6043ab94ed8126dba2f27b3`, successful CI/deployment (38119742785/38119742912), health/anonymous progress rejection and retired migration endpoint 404.
- Created `feature/email-password-auth-probe` from merged Dev. Built a separate test page, public test configuration endpoint and Dev-only JWT-check endpoint. Neither reads/writes progress; existing Microsoft sync handlers and route gates are untouched.
- Created customer tenant Latvian Learning Customers (`latvianlangb1users.onmicrosoft.com`, ID `9e6866a8-fb0e-43ba-b4bb-e993e4a68c20`), Latvia/Europe, under the project subscription/resource group. An initial Entra sign-in routed to RTU; stopped that route, switched to the project Default Directory and made no RTU configuration changes.
- Owner explicitly approved Platform Policies for Dev API/browser registrations and separate admin consent for openid, offline_access and delegated progress.access. Registered API `5f30ff08-511e-4229-93f0-d449346f16c8` (v2 tokens verified) and SPA `2eabc55c-c1c0-43b4-8c4a-36c1d2111c58` (exact Dev callback); no secrets created. Browser User.Read removed. Created/assigned EmailPasswordDev, collecting only email, and verified email recovery enabled/SMS disabled without changing method policies.
- Paused at the owner's request with uncommitted work and no Dev authentication settings saved; resumed on explicit request. Saved and verified all eight AUTH*PROBE_ENABLED/EXTERNAL_AUTH*\* public settings on Dev, retaining progress_dev and Free hosting. Production settings and database credentials untouched.
- Pinned MSAL 5.25.0/jose 6.2.12; added reproducible SDK bundle/license staging to Dev deployment and local browser-test startup. Service worker v28 bypasses auth callbacks/APIs/test assets; no-referrer protects callback codes.
- Verification: root 153, API 13 and full Playwright 27 passed; focused probe checks cover phone/desktop layout, malformed success rejection and no unhandled page errors. Lint/typecheck/format/data/i18n/diff checks passed. Audits list no vulnerability entry for new auth libraries; existing findings left outside scope.
- Setup and implementation are prepared; deployment SHA and live signup/login/reset/real-token Free API acceptance remain pending. Do not start Step 3 until that gate passes. Production baseline remains cbed2cc6f70f245a3673548cc5f2deb57e764950. Detailed public config, acceptance and recovery are in docs/email-password-dev-probe.md.
- Opened PR #205. Its first clean quality run could not resolve the API's dynamic jose imports because only root dependencies were installed. Updated quality bootstrap to install API dependencies before repository-wide lint; the independent API job already passed. Recheck the corrected head before merge.

## 2026-10-14 - Dev sign-in discovery fix

- PR #205 merged as `b719f5afc60818c8bb897bcf0b3328a5e1c60e16`; Dev deployment and CI passed. Live health/anonymous progress gates pass, public probe configuration is available, and unauthenticated probe access returns 401. Production probe endpoints remain 404.
- Reproduced the owner's sign-in startup failure. Pinned MSAL validates the GUID-based discovery issuer against `knownAuthorities`, but the page supplied only the named sign-in hostname.
- Return both validated server-configured sign-in/issuer hosts in public configuration and pass them to MSAL. No authentication checks are disabled and no Azure permissions/settings are changed.
- Added a browser regression using the real pinned MSAL bundle and synthetic discovery metadata. The hosted sign-in navigation assertion failed before the fix and passed afterward. This remains a local regression, not live customer acceptance.
- Owner-controlled Dev merge/deployment and real signup, email verification, login, refresh, logout and password-reset acceptance remain required before Word Quest integration.
- Verification on Node 20.20.2: root 153 tests, API 13 tests and full Playwright 29 tests passed, including configured issuer acceptance and unrelated issuer rejection with the real SDK. Lint, typecheck, format, data/i18n validation and diff checks pass. Initial browser-suite invocation failed to start its server because nested npm exec inherited package options; reran with Node 20 directly on PATH and the suite passed.

## 2026-10-14 - Diagnose callback failure after email verification

- PR #206 merged as `1e6813c528dcf517ea3ba8714ba66dd5b365b4d9`; CI and Dev deployment passed. Dev configuration returns 200 with both expected hosts and the deployed script uses them; anonymous probe still returns 401.
- Owner reports email verification followed by the configuration-disabled message. The page previously mapped every initialization exception, including callback rejection, to that message. Actual live callback error code remains unknown.
- Separate configuration/startup/callback failures, show only allowlisted SDK codes/numeric AADSTS codes and permit a fresh login after callback failure. An older cached account cannot enable access checks after a failed callback. No raw errors, credentials, callback URLs or identity claims are displayed/logged.
- Added real-SDK synthetic callback rejection and successful code/token exchange tests, plus safe-code redaction unit coverage. Neither uses customer credentials or proves live acceptance.
- Automatic approval review blocked opening customer-tenant Azure sign-in logs because the login redirect could route to RTU. Stopped that route; no directory or permission change performed. Continue via the safe Dev status code instead.
- Owner-controlled Dev merge/deployment and live error-code diagnosis or successful sign-in/access acceptance remain pending. Word Quest integration remains gated.
- Verification: Node 20 root 154 tests, API 13 tests and full Playwright 31 tests passed. Lint/typecheck/format/data/i18n and diff checks pass. Synthetic full callback success and controlled callback error both use the real pinned SDK; these do not replace owner acceptance.
- Owner confirmed API access rejection with `{ "error": "authentication required" }`; password creation/callback succeeds. Added fixed Dev-only API rejection codes (missing/malformed bearer, issuer/audience/lifetime/signature/identity/client/scope failure and service unavailability). Shared authentication responses stay generic; only the guarded probe exposes codes. Frontend allowlists those codes and never displays raw API errors or claim values. Actual live cause remains pending the updated probe result.
- Azure's maintained issue #275 describes the managed Function gateway overwriting Authorization. Move the signed application bearer to X-Latvian-Authorization and read only that header. Standard/platform Authorization and SWA principal headers cannot grant app access. Tests cover a preserved signed app token alongside a different platform header and rejection of standard-header-only requests. This avoids the documented collision; the owner's live cause/success still needs the deployed result.
- Updated transport/diagnostic verification on Node 20: root 154, API 14 and Playwright 31 passed; lint/typecheck/format/data/i18n/diff checks pass. No live owner token was inspected or copied. PR #207 carries both the earlier callback diagnostics and this transport/API diagnostic change; live acceptance remains pending its Dev deployment.

## 2026-10-14 - Word Quest email/password integration

- Owner accepted the live probe (Access verified), refresh/logout and password reset and authorized Step 3. PR #207 merged Dev `ec247afba815119cdfd5cf01b390ceafbd510aca`; this is the accepted Free-hosting feasibility baseline.
- Created `codex/word-quest-email-password`. Replace both progress handlers with the existing signed-token validator and remove SWA role gates atomically. Server-derived External ID hash owns existing Cosmos partitions; metadata schema 2. No live records were changed.
- Added public auth config and a validated owner session endpoint, shared MSAL/client helpers, exact existing callback return page, token-bound cloud requests and guest/account-specific local namespaces. No guest/old-state import. Remove temporary probe endpoints and legacy principal parser; no legacy fallback.
- Cancel timers/requests/conflict decisions on logout, retain pending snapshots until acknowledgement and reject stale session responses. Expired/forbidden authentication needs explicit sign-in; conflicts need an explicit choice before replacement. Guests remain playable/offline.
- Renamed authentication bundle build to build:auth-client and retain Dev staging. Service worker v29 precaches Word Quest/auth helper/public SDK assets and bypasses private APIs/callbacks. Production staging is a later main-branch release prerequisite.
- Focused tests found fixture timing issues and MSAL v5's navigateToLoginRequestUrl option is passed to handleRedirectPromise (not auth configuration); fixed and verified real SDK callback success/error paths.
- Skill action loop exposed a no-op advanceTime hook that captured unfinished animations. Updated it to advance real browser frames; inspected map/desktop/mobile screenshots and game text. Local static-server console 404 for authConfig is expected because Functions are not hosted locally; mocked integration tests check page exceptions.
- Prepared docs/word-quest-email-auth.md with acceptance, owner namespaces, offline behavior, recovery and production prerequisites. Dev merge/deployment and real save/refresh/second-browser/two-account checks remain pending.
- Final Node 20 verification: root 156 tests and API 12 tests passed; lint/typecheck/format/data/i18n/diff checks pass. Full browser suite: 36 passed with CI's single-worker setting. New cases include server-signed two-identity partition ownership, expired/changed sessions, cleared local cache after failed provider logout, stale load/save responses, exact conflicts and real PWA offline refresh.
- Full-suite attempts exposed an existing Decl6 smoke locator selecting the substring distractor “brokastis (sg)” for expected “brokastis”. Fixed only its test locator to match the exact labelled answer; the full suite then passed. Gameplay source for Decl6 is unchanged.
- Inspected signed-in desktop, guest mobile and battle screenshots from the browser tests, plus the skill map screenshot and game-state output. Skill mouse bursts require a canvas and are ignored for this DOM game; repo browser specs exercise battles and authentication directly. No raw owner credentials/tokens or live Cosmos records were used.
- Next: owner merge to Dev, verify deployed auth config/session/progress/probe-removal and complete real game save/refresh/second-browser/two-account acceptance. Production registration, callback/settings and build staging remain Step 5 prerequisites.
- Final SDK cache review: logout now clears every cached account/token for this application (not just the active account), including local cleanup after provider failure. A multi-profile regression confirms a fresh page cannot silently select a second cached learner after logout. This matches the accepted probe's all-account logout behavior.
- Final guarded head verification: root 157 tests, API 12 tests and full browser suite 36 tests passed. The validator also rejects non-string oid claims (including a signed one-element array) before deriving ownership. The logout-cache guard and claim-type regression are included in PR #208; deployment/live game acceptance remain pending.
- Account-transition gameplay regression: with provider logout forced to fail before navigation, the old completed battle could award its 40 XP again to the guest namespace on Enter. The focused test reproduced the failure. Clear currentWorld/battleState whenever selecting a local owner, and discard delayed battle-data loads from an earlier session/namespace. Added a failed-logout browser regression; this is a local synthetic failure test, not an owner credential test.
- Final transition head: all 38 browser tests pass; root 157/API 12 and quality checks pass. The failed-logout regression now preserves guest XP and clears old battle context. A separate same-owner reconnection case keeps the active battle when local/cloud progress agree. Final changes are carried by PR #208; no implementation deployment or real game save/restore acceptance yet.

## 2026-10-14 - Fresh account cloud response fix

- Owner merged PR #208; Dev deployment and CI succeeded for `1d94d489bb036a3450b4f838311d2238173b2cca`. Public config matches the Dev registrations, anonymous session/read/write requests are rejected, retired probes return 404 and the callback/SDK/SW v29 are deployed. Production authConfig/authSession remain absent. No live records were changed by these checks.
- Owner reported “Cloud progress is unavailable” during game acceptance. Reproduced a fresh-account defect with the installed Azure Functions HttpResponse: `jsonBody: null` becomes HTTP 200 with an empty body, which the browser correctly rejects as invalid JSON. Requested only the owner's getProgress status/body to confirm the live failure.
- Send explicit JSON null for both missing-record paths, preserving Content-Type through the runtime no-store wrapper. Regression tests use the actual Functions serializer, covering Cosmos 404 and an undefined resource. No authentication or storage ownership checks are weakened.
- Node 20 verification: root 157/API 13 tests and all 38 Playwright tests pass; data/i18n, lint, format, typecheck and diff checks pass. The browser suite required permission to start its localhost server. Fix deployment and owner save/restore acceptance remain pending.
- PR #209 merged and deployed Dev `5cea6b90fbbbfa7bae1af3c5e58996ffce9e90ee`; CI/deployment and read-only health/anonymous progress checks pass. Owner confirmed sign-in/cloud save/refresh restore pass, followed by same-account restore in another browser. Game logout/guest separation, live two-account isolation (or documented test limit) and Dev storage placement confirmation remain before the release decision. Production preparation is still Step 5.

## 2026-10-14 - Direct sign-out

- Owner reported the hosted sign-out account picker and requested direct logout for the active account. Pass the provider-issued opaque logout hint while preserving all-account app cache clearing and the existing local guest transition. Never substitute email/username or pass an account that would leave other cached app accounts behind.
- Dev SPA needs the optional login_hint ID claim; requested the owner enable it in Latvian Learning Customers only, then sign in again after deployment. Browser inventory has no open portal tab; no tenant navigation or registration setting was changed by the agent. Production needs the same claim when its separate SPA is configured.
- Bumped the service worker to v30 so the cached authentication helper updates. Unit tests cover both hint sources and invalid/missing hints; a real MSAL synthetic callback/logout test checks the outgoing hint and guest return. Live direct logout acceptance remains pending configuration and deployment.
- Node 20 verification: root 159/API 13 and all 38 browser tests pass, including the real SDK hinted logout and existing account/guest isolation cases. Data/i18n, lint, format, typecheck and diff checks pass. Optional claim configuration is not yet confirmed; no production configuration or release was performed.
- PR #210 merged and deployed Dev `c8060870772747670b47f0e364fc057887b78af0`; CI/deployment succeeded. Owner confirmed direct sign-out works. This confirms the available live logout flow, but guest XP separation/refresh staying signed out, live second-account isolation (or explicit limitation) and Dev storage placement confirmation remain to be recorded before the release decision. No raw claims/tokens were requested and optional claim settings were not independently inspected.
- Owner confirmed both remaining browser checks pass: logout/refresh retains guest mode without account XP, and a second email/password account starts fresh while the first retains its progress. Available live Dev account/game acceptance is complete. Storage placement remains: requested the non-secret Dev container setting and only External ID schema-2 Word Quest counts in progress_dev/progress_prod. Azure CLI is unavailable and no Azure connector/open portal tab is available; no alternate credential access was attempted.
- Reviewed main's production workflow: it retains manual dispatch, main-history/authenticated-baseline validation, required CI, the production environment approval and production deployment secret. It currently archives static sources without staging the ignored MSAL SDK bundle. Step 5 must add the existing Node/build-auth-client staging before production release, configure separate production registrations/settings/claim and perform production acceptance. No release or production setting was changed.
- Owner reported schema-2 External ID Word Quest counts: progress_dev=1, progress_prod=0. Live placement passes; a second account that did not save can have no record. The container setting was not separately reconfirmed. Available Dev acceptance is complete. Prepare production changes without deploying; production registrations/settings and the explicit release remain required.

## 2026-10-14 - Production cutover preparation

- Reconciled main into the accepted Dev preparation branch. Preserved both histories in documentation, main's manual production workflow and exact-SHA reusable CI inputs/checkouts. Added the pinned SDK/license build to production staging, conditional on the selected recovery/release checkout containing the build script. No production dispatch/settings change occurred.
- Added docs/email-password-production-cutover.md with separate named production SPA/API/flow, exact callback, login_hint claim, minimal delegated permissions, public setting keys, owner release approval, acceptance and recovery. Production app IDs are still unknown; their registrations/consent/configuration remain pending in the existing customer tenant. Dev-specific policy/consent approval is not presented as production approval.
- Node 20 verification: root 159/API 13/all 38 Playwright tests pass; lint, format, typecheck, data/i18n and diff checks pass. Workflow YAML assertions verify manual dispatch, exact-SHA CI and approval references; temporary staging contains the pinned SDK and license. Production stays at the recorded Microsoft-only recovery SHA.

## 2026-09-26 - Authentication rollout baseline

- Objective: begin the Microsoft, Google and email OTP rollout plan at Chunk 0 without changing production.
- Local Dev baseline is `45f54ca6d8fc351c0cf51e2ca262086a58661a1e`. GitHub reports `main` at `2e9d43cbc9e97e6bcc37368d4cb1cd5ff5372856`, which already includes the accepted Dev commit; local `main` is stale.
- Root tests 152/152, API tests 7/7, Playwright 25/25, lint, formatting, typecheck, data validation and i18n validation passed locally under Node 22. CI uses Node 20.
- Azure Portal confirms the existing `Latvian` resource is Free, with production at `https://red-ocean-014d1e603.4.azurestaticapps.net` using `progress_prod` and Dev at `https://red-ocean-014d1e603-dev.westeurope.4.azurestaticapps.net` using `progress_dev`.
- Azure deployment history identifies historical production build `11bb4ef32acae49772896e91e2f66c8f9a474108`. Code at that SHA has anonymous progress routes and trusts browser-supplied user IDs, so it cannot serve as a safe rollback after the authenticated release. There is no safe authenticated production rollback SHA yet.
- Chunk 0 handoff: the forward minimum is `45f54ca6d8fc351c0cf51e2ca262086a58661a1e`; the exact release SHA will be chosen from `main` when dispatched. The historical production SHA is recorded above, and no safe authenticated rollback SHA exists yet.
- Azure actions: read-only portal review. No settings, deployments or Cosmos records were changed.
- Next: add and validate the manual production release workflow; establish a protected GitHub production environment before any deployment.

## 2026-09-26 - Manual production workflow implementation

- Objective: implement Chunk 1 of the authentication rollout plan without dispatching a production release.
- Added `workflow_dispatch` production deployment with a full SHA input, `main` ref and ancestry checks, and an authenticated-baseline guard against the historical anonymous build.
- Reusable CI now checks out the exact requested SHA in its quality, API and Playwright jobs; the production deploy job checks out that same SHA after CI and references the `production` environment and its dedicated token name.
- Verification: workflow YAML parses, touched files pass Prettier, and local lint, typecheck and `git diff --check` pass. The release validation script accepts the authenticated baseline and rejects the historical anonymous build and a `dev` dispatch. Full root/API/Playwright tests passed at Chunk 0 baseline. GitHub Actions execution awaits a push.
- Azure actions: copied the existing production deployment token without resetting it or exposing its value. No production deployment or Cosmos change occurred.
- GitHub actions: after explicit user approval, configured the `production` environment with `@oerbey` as required reviewer and the environment-scoped `AZURE_STATIC_WEB_APPS_API_TOKEN_PRODUCTION` secret. A subsequent explicit approval authorized disabling administrator bypass; GitHub confirmed the updated protection rule. The environment has no separate branch restriction, while the workflow itself rejects a non-`main` dispatch.
- Pushed `feature/auth-release-workflow` and opened draft PR #199 against `main`. GitHub CI passed on commit `29b9df4c473259e08a67abe73de46891aa3a5f56`: quality, API and Playwright jobs all succeeded. Production remains at historical `11bb4ef32acae49772896e91e2f66c8f9a474108`.
- Chunk 1 handoff: workflow syntax and CI passed, the reviewer and dedicated environment secret are configured, and no production deployment occurred. The PR can be reviewed and merged when the owner accepts the first-release recovery approach. Any production dispatch belongs to Chunk 2 and requires separate owner approval.

## 2026-10-14 - Production identity configuration

- Owner explicitly approved Platform Policies for both production apps and admin consent for only openid, offline_access and production progress.access. Azure Portal opened with a verified Latvian Learning Customers session; no RTU directory was selected.
- Created single-tenant Latvian Progress API Production (`c5d82e66-0e90-46ac-a3b6-dd6d4d7614da`, object `36ba04f5-8c8a-4571-9258-9777c82f6d20`). Its manifest already requests v2 access tokens. Enabled Admins-only api://c5d82e66-0e90-46ac-a3b6-dd6d4d7614da/progress.access for each learner's own progress.
- Created public SPA Latvian Email Password Production (`c06ad00d-a006-4bdb-8ea2-c1e85d5454c2`, object `18bdcebd-8965-4036-8f06-40f7dc38e206`) with exact production auth-probe.html callback. Added optional ID claim login_hint; removed default ungranted SPA Graph User.Read, then granted exactly the three approved delegated permissions. No secret was created. Created EmailPasswordProduction (email with password, Email Address only) and verified its sole assignment to the production SPA. Tenant recovery remains the previously accepted email recovery baseline.
- Switched through the portal's exact Default Directory row for hosting; verified existing subscription/resource and Free SKU. Confirmed production COSMOS_PROGRESS_CONTAINER=progress_prod. Verified public tenant discovery issuer/JWKS, saved all seven EXTERNAL_AUTH public settings with distinct production app IDs, and inspected each saved value. Cosmos credentials and other settings were not exposed or edited; no live game record was read or changed.
- PR #211 CI passed on 41a931328c42fdf3a54557b9dd9b2acd02cc39c9. Record the production configuration in the cutover guide and PR, then hand off main merge and explicit approved deployment. Production still serves the Microsoft-only recovery build; actual new registration/login/save/reset/logout and placement acceptance need the release.

## 2026-10-15 - Authentication documentation refresh

- Owner asked whether project documentation needs adjustment. Verified PR #211 merged main `7726f787768b3975c04be3a0692222218f64751e` and main CI passed. The latest Actions listing shows a separate Pages deployment but no new Azure production release; public production authConfig still returns 404. Update the status to merged/configured, with manual Azure release and production acceptance pending.
- Updated README and architecture guide for static versus Azure hosting, Word Quest email/password/session/ownership APIs, account-local/offline behavior, root/API installation, SDK staging, the three CI jobs and exact-commit release gating. Added links to the active integration/cutover/plan references.
- Reconciled active rollout status and migration retirement deployment evidence. Labelled archived probe/migration/principal-era instructions and checklists as historical, preserving their acceptance evidence. Grouped older changelog notes under a historical heading.
- Checked 23 local documentation links, npm script names and the README architecture anchor. Formatting, data/i18n and diff checks pass; root 159/API 13 and all 38 browser tests pass. No application code, settings or deployment was changed by this documentation task.

## 2026-10-16 - Approved production release

- Verified PR #211 merged at 7726f787768b3975c04be3a0692222218f64751e and its main CI passed. PR #212 subsequently changed only documentation at main d4c4b167a773bfbf03cdabbed6a4536024352265; keep the reviewed PR #211 commit as the selected application release.
- Automatic review initially rejected Run workflow because the merge confirmation did not explicitly authorize production deployment. Stopped, explained the rejection and obtained explicit owner approval for the exact release SHA. Started production workflow run 38943213266 after that approval; the existing production environment reviewer gate remains.
- Release validation and quality checkout logs confirm REQUESTED_SHA=7726f787768b3975c04be3a0692222218f64751e; workflow run metadata shows the current workflow ref d4c4b1. Release validation, quality/unit, API and browser checks all passed. Build/deploy job 117117049834 is waiting at the production environment reviewer gate for @oerbey. Opened Review deployments for owner handoff; did not approve the review. Run: https://github.com/oerbey/Latvian_Lang_B1/actions/runs/38943213266. No live owner token or Cosmos record was inspected or changed.
- Owner approved the production environment review. The workflow/deploy job completed successfully; deploy checkout logs confirm 7726f787768b3975c04be3a0692222218f64751e. Public production checks pass: health/authConfig 200 with the production SPA/API scope and only approved frontend fields, no-store session/read/write anonymous 401, retired probe/config/migration routes 404, Word Quest/callback/auth helper/SDK/license 200 and SW v30. No authenticated save or Cosmos record access was performed by the agent. Hand off live production login/save/refresh, second-browser, logout/reset/isolation and post-release placement to the owner.

## 2026-10-18 - Production rollout acceptance complete

- Owner confirmed production email/password login, cloud save, refresh restore and same-account restore in another browser. Subsequently confirmed all three remaining account flows: direct logout/guest separation after refresh, password reset/sign-in restoring progress, and second-account isolation with the first account's progress retained.
- Final owner-reported schema-2 External ID Word Quest counts: progress_prod=2, progress_dev=1. Before production tests they were production 0 / Dev 1. This confirms production placement and unchanged Dev count without displaying records, user identities or credentials.
- Requested live production acceptance is complete for deployed SHA 7726f787768b3975c04be3a0692222218f64751e. Registration/email verification was accepted on Dev; no separate fresh production signup or live cross-environment bearer transfer was reported/performed. Keep those evidence limits explicit instead of claiming additional live tests.
- Finalize README, architecture, active authentication plan/integration/status/cutover guides and the dated changelog release. Keep Free hosting, existing approved release workflow and Microsoft-only recovery SHA recorded. No further authentication implementation or deployment is needed for this rollout; hand off the documentation PR for owner merge.
- Final documentation verification on Node 20: root 159/API 13/all 38 Playwright tests pass; data/i18n, formatting and diff checks pass, and 21 local documentation link targets resolve. The PR contains documentation only; it does not change application code, Azure configuration or deployment.

## 2026-11-14 - Platform progress Step 1: registry and contracts

- User approved the platform progress roadmap with the original Darbības Vārdi
  matching exercise as the first pilot, shared browser-tab login, summary/resume
  reporting and separate guest/account progress. Work proceeds one numbered step
  at a time; this checkpoint implements Step 1 only.
- Created `feature/platform-progress-contracts` from the clean current checkout.
  Added an immutable registry covering all 21 published exercises, with distinct
  version/trait-variant IDs, target resume policies and meaningful summary metrics.
  Only Word Quest is marked as currently cloud-connected.
- Added pure progress adapters and fixtures for Word Quest and Darbības Vārdi.
  Word Quest retains its existing wire shape and unknown fields; absent historical
  metrics remain unavailable. The matching contract defines per-word statistics,
  settings, locked-set order/cursor/priority, recent sets and partial/completed
  board state, with device speech preferences excluded. Dataset restoration keeps
  historical statistics without crediting removed words to current coverage.
- Persisted the full roadmap, contracts, all-exercise inventory, guest migration
  boundaries and acceptance checkpoints in `docs/platform-progress-plan.md`.
  Added the README link and an implemented-only Unreleased changelog entry.
- Verification uses cached Node 20.20.2. Root/API tests, lint, typecheck,
  formatting, data/i18n validation and all 38 Playwright checks pass. The browser
  suite required an approved sandbox escalation for its configured local server
  on port 4173. Final contract boundary tests also cover safe answer totals.
- No live game wiring, authentication, API behavior, saved data, Azure settings
  or deployment changed. No commit or remote PR has been created. Next checkpoint:
  Step 2, platform-wide login/navigation with cross-tab session updates and a
  validated callback return destination.

## 2026-11-14 - Platform progress Step 2: shared login

- Continued on `feature/platform-progress-contracts`, retaining Step 1's changes.
  Added shared account status, Sign in/Create account, Sign out and My Progress
  controls through the existing navigation module. Account labels follow the
  page's LV/EN/RU language, including runtime language changes. The progress entry
  page links to Word Quest; per-exercise summary cards remain Step 7.
- Switched the pinned MSAL client's cache from per-tab sessionStorage to its
  shared browser localStorage mode. Added on-demand SDK loading with retry,
  synchronous session-change subscriptions, credential-free cross-tab logout
  signals and focus/page-restoration reconciliation. No application token store
  or account identity was added to browser-owned progress data. Existing per-tab
  sessions may require a new sign-in; account progress records remain intact.
- Kept the registered callback URI and logout hint behavior. Return destinations
  use tab-scoped session storage and exact published-page allowlisting; query/hash,
  callback/API and external destinations cannot be selected. Successful callback
  consumes the destination; absent/invalid state returns Home. Error pages retain
  safe error codes and a validated return link.
- Added the minimal Word Quest subscriber needed now to abort stale loads/saves,
  close conflict choices, clear battles and select guest state on shared logout
  or owner changes. Same-owner renewal follows its existing reconnection path.
  Added a post-JSON-parse session-generation check so a delayed session response
  cannot restore a signed-out owner. Shared sync extraction remains Step 5.
- The real-SDK multi-tab test reproduced MSAL's asynchronous cache-import race:
  a background tab could look up tokens before their cache entries were imported.
  Reinitializing the SDK client before new-account verification resolves it.
  First-time initialization is also serialized with Web Locks where supported.
- Bumped service worker assets to v31, retaining callback/private-API cache bypass.
  Regenerated offline bundles with `npm run build:offline` and formatted the
  output; only the i18n bundle changes, also bringing its previously stale
  Sentence Surgery keys into line with the existing locale sources.
- Node 20.20.2 verification: 180 root unit tests, 13 API tests and the complete
  42-test Playwright suite pass. Focused final mobile checks pass for light/dark
  contrast, navigation reachability, safe exercise return and runtime Russian
  labels. Reviewed phone screenshots in Playwright output. Lint, format check,
  typecheck, data/i18n validation and diff checks pass. Browser tests used the
  approved local-server sandbox escalation; hosted identity/API responses were
  fixtures, not live owner credentials or cloud writes.
- Updated the roadmap, README, architecture/integration notes and Unreleased
  changelog. No Azure resources/settings, API behavior, cloud records or deployment
  changed. No commit or PR has been created. Stop at the Step 2 checkpoint; next
  is Step 3, multi-exercise API validation/read/write and owner-scoped summaries.

## 2026-11-14 - Platform progress Step 3: multi-exercise API and summaries

- Continued on `feature/platform-progress-contracts`, retaining the earlier
  checkpoints. Read/write endpoints now accept registered IDs with implemented
  adapters: `word-quest` and `darbibas-vards`. Other exercises fail validation
  before storage access. Matching payloads use the shared versioned validator
  and 256 KiB limit; Word Quest retains its accepted optional/legacy data fields,
  schema handling, 64 KiB limit, public envelope and record IDs.
- Added authenticated `GET /api/getProgressSummary`, querying only canonical
  enabled-game records in the verified owner's explicit Cosmos partition.
  Parameterized queries ignore browser-supplied owner IDs. The response includes
  all 21 catalogue entries with saved/not-started/not-connected/unavailable
  states and derived metrics, excluding raw learning snapshots and private
  storage/ownership fields. Storage outages produce generic HTTP 503 responses;
  unsupported/corrupt individual records do not hide healthy exercise rows.
- API readiness is separate from game rollout: the matching game remains marked
  planned and locally saved until Step 6. Cloud summary reads are available in
  the transport, but the My Progress dashboard remains Step 7. Shared browser
  transport validates owner plus requested exercise on snapshots/conflicts,
  validates summary membership/status and discards cancelled decoded responses.
- Extracted Word Quest node counts into a portable shared module so gameplay and
  summary completion use the same world sizes. Matching coverage is derived
  against current vocabulary IDs, with no inference of missing historical
  activity or mastery from exposure.
- Azure deploys the API independently, so added `build:progress-api` to generate
  the committed `api/generated/progress-contracts/` package from shared source
  modules and word data. The API imports only that local ESM package. Added
  `validate:progress-api`, a CI parity check, a standalone-package test without
  website sources, and the generation step in `build:all`. Regenerated using
  `npm run build:progress-api`; no generated file was hand-edited. Service worker
  v32 caches new public transport dependencies and still bypasses private APIs.
- Node 20.20.2 verification: 186 root tests, 21 API tests and all 42 Playwright
  tests pass, including existing cross-tab auth, conflicts and offline guest
  restore. API tests verify two games/two owners, malformed/oversized payloads,
  canonical partition queries, computed summaries, missing/unsupported records,
  authorization before storage and a forced concurrent ETag update race. Lint,
  typecheck, format check, data/i18n validation, generated-source parity and diff
  checks pass. Browser regression used the approved local-server escalation.
- Updated roadmap/API contracts, README, architecture/integration notes and the
  Unreleased changelog. No live Cosmos reads/writes, identity settings, Azure
  resources or deployment were performed. No commit or PR has been created.
  Stop at Step 3; next is Step 4, owner-scoped local storage and reusable sync.

## 2026-11-21 - Platform progress Step 4

- Added shared browser storage keyed by exercise and verified owner, with a
  separate guest key. Each record stores the snapshot, base revision, and
  pending flag together. Existing exercises continue to use their current keys.
- Added a reusable sync service that saves locally before uploading, keeps
  pending changes through refresh, debounces writes, and rechecks revisions
  after transient failures. An authentication failure pauses sync until the
  caller supplies a reverified session.
- Added explicit local/cloud conflict choices tied to the current conflict,
  revisioned resets, and request cancellation on account or connectivity
  changes. The service detects newer local records from another tab before
  writes and acknowledgements. Server revisions govern cloud concurrency.
- Verified on Node 20 with 196 unit tests and 21 API tests. Ten new tests cover
  guest/account isolation, offline refresh, overlapping edits, conflict choices,
  lost acknowledgements, reauthentication, reset, account switching, stale tab
  acknowledgements, and corrupt or unavailable browser storage. Lint, typecheck,
  formatting, and data, locale, and generated API validation passed.
- The service is ready for the Word Quest integration in Step 5. This
  checkpoint involved local code and tests only.

## 2026-11-21 - Platform progress Step 5

- Connected Word Quest to the shared progress store and sync service. Site
  navigation handles account actions while the game shows sync status and
  resolves conflicts. Switching owners clears the active battle. Reconnecting
  with the same progress keeps an active battle open.
- Added first-use migration from the old Word Quest keys for the same guest or
  verified owner. Pending snapshots retain their known base revision. When the
  old snapshot and pending metadata differ, migration uses the latest game
  snapshot. Old keys remain available as a backup.
- Added a browser regression for migration, pending save acknowledgement,
  refresh and guest restore. Updated existing authentication tests to use
  shared navigation. Cached the shared sync and migration modules in service
  worker v33. Regenerated the API package after updating legacy Word Quest
  snapshot normalization. The API save and load format stayed compatible.
- Node 20 checks passed for 196 unit tests and 21 API tests, lint, formatting,
  typecheck, and validation of data, locales and generated API contracts.
- The full browser run passed 42 checks. The conflict test timed out because it
  tried to continue the battle after the conflict dialog opened. Updated it to
  submit one answer and verify the dialog immediately. The corrected conflict
  and legacy migration tests passed on rerun.

## Darbības Vārdi progress integration (Step 6)

- Connected the original matching page to shared account sync with an opt-in
  engine snapshot and restore hook. The board restores matched pairs, score,
  language, board size, and locked set position. Pronunciation stays on the
  device and the translation column reshuffles on restore.
- Added per-exercise sync status, conflict choices, and lifetime attempts,
  accuracy, practised words, and vocabulary coverage. Browser and API coverage
  use the same 358 distinct vocabulary IDs.
- The guest store copies valid old matching history on first use and retains
  the original keys as a backup. Account progress has a separate owner key.
  Updated the exercise registry and regenerated its API package.
- Ran the develop-web-game harness and inspected the board output and the
  cross-device Playwright restoration screenshot. The static server logged
  its expected missing authentication endpoint and the existing ignored
  CSP meta directive. No new page errors appeared in the authenticated flow.
- Verified 196 unit tests and 21 API tests on Node 20. Lint, typecheck,
  formatting, and data, locale, and generated API validation passed.
- Parallel browser checks exposed a cross-tab sign-in timing issue. The
  completed callback now sends an account-data-free refresh signal after
  MSAL finishes restoring the session. Receiving tabs reverify the session
  before enabling account progress. The new auth unit test passed, bringing
  the unit suite to 197 tests.
- Final browser regression passed all 44 tests, including the independent
  browser restore, nonzero locked cursor, guest isolation, and cross-tab auth.
  Browser tests used a fixture API and identity provider. The next checkpoint
  is the My Progress dashboard.

## My Progress dashboard (Step 7)

- Replaced the entry page with Word Quest and Darbības Vārdi summaries from
  one authenticated request. The catalogue links to all 21 exercises and
  marks planned integrations as coming soon.
- Added read-only guest summaries, including legacy history. Verified
  accounts can see labelled local account copies during a cloud outage.
  Account changes cancel outstanding requests and clear the previous
  learner's metrics. The dashboard supports English, Latvian and Russian,
  with offline assets precached by service worker v35.
- Playwright covers empty, saved, partial-error and offline states, mobile
  widths in all three languages, unchanged legacy saves, and guest and
  account isolation on logout with a pending response. Inspected both
  mobile guest and desktop account screenshots.
- Stabilized the existing Word Quest pending-save logout test by waiting
  for its held request. Queued answers can update the status text while
  that request is in flight.
- Verified 197 Node tests, 21 API tests, and all 46 Playwright tests. Lint,
  typecheck, formatting, and data, locale, and generated API validation passed.
  A separate service-worker check opened My Progress offline and followed
  Continue back to Word Quest with the same guest XP after restoration.
  Browser account tests used a fixture API and identity provider.

## Darbības Vārdi V2 account progress (Step 8)

- Added an independent V2 progress contract for mastery, preferences, activity
  and a checkpoint with queued verbs, retries, XP and streaks. Continue rebuilds
  the next unanswered verb prompt from the current deck. Ending a round clears
  the checkpoint while retaining lifetime results.
- Reused the shared scoped store and sync service. The old V2 save migrates to
  the guest namespace only. The API derives mastery from the same normalized
  verb IDs and mastery rule as the browser.
- Added V2 to My Progress in all three locale packs and precached its progress
  modules in service worker v36. The separate browser test verifies that
  restoring a round adds no answers, XP or writes and that signing out
  restores the migrated guest history.
- Inspected the local gameplay harness and the cross-browser checkpoint
  screenshot. The static harness server returned its expected 404 for
  authentication configuration. Full account tests use a fixture API and
  identity provider.
- Verified 200 Node tests, 22 API tests, lint, formatting, typecheck, and
  data, locale and generated API validation. Updated the Word Quest legacy
  migration browser assertion to wait for the fixture's committed revision
  because a reconnection can supersede the transient save confirmation.

## Form Factory v3 account progress (Step 8)

- Added a scoped snapshot for Form Factory v3 mastery records, XP, streaks,
  selected deck and round state. Continue rebuilds the next unanswered form
  and restores the retry queue and counters. Explicitly ending the round
  clears its checkpoint while keeping lifetime results.
- Reused the V2 adaptive validation and account sync flow. The deployment
  packages the same normalized form IDs as the exercise, including extension
  items, and My Progress labels the resulting metric as forms mastered. The
  old Form Factory v3 save stays with the guest and is retained as a backup.
- Added fixture coverage for account save, My Progress, second-browser restore
  and guest restoration. Inspected the gameplay harness screenshot and state
  after a correct answer. The only console error in the harness was the
  expected missing auth-config route on its static server.

## Sentence Surgery account progress (Step 8)

- Added a scoped snapshot for completed repairs, lifetime answers, streak,
  topic, ordering and queue position. Unfinished repairs restore wrong choices
  and the revealed hint. Successful repairs advance the saved checkpoint to
  the next sentence without counting the same answer twice.
- Reused the exercise sync controller and added a translated conflict dialog.
  Older Sentence Surgery saves migrate to the guest store with their original
  data kept as a backup. The interface language remains a device preference.
- My Progress summarizes completed sentences against the current 52-item deck.
  Verified the account and guest flows with two independent browser contexts,
  and inspected the gameplay and restored checkpoint screenshots. The static
  harness's only console error was its expected missing authentication route.
- Verified 200 Node tests, 24 API tests, and all 49 browser tests locally.
  Updated the hosted desktop layout test to wait until the account check
  finishes and the repair is visible before measuring its position.

## Līdzīgo formu treniņš account progress (Step 8)

- Added a scoped snapshot for finished tasks, lifetime attempts and correct
  answers, and the current task's round score, wrong choices and feedback.
  Restart begins a fresh round while preserving lifetime progress. The
  previous exercise kept its progress only in the open page.
- My Progress summarizes completed tasks from the current dataset. The API
  and browser use the same normalized task IDs. Guest and account saves use
  distinct keys, with the shared conflict and synchronization behavior.
- Verified 200 Node and 25 API tests plus lint, typecheck, formatting, data,
  locales and generated API contracts. The browser test restored an unfinished
  task and a revealed answer on a second browser, kept lifetime results after
  restarting, and restored the guest's earlier results after sign-out.
- Inspected the local gameplay harness and restored account screenshots. The
  harness logged the existing CSP meta warning and its static server's missing
  authentication endpoint.

## Nākt ar priedēkļiem account progress (Step 8)

- Added an account-scoped snapshot for finished items, lifetime answer totals,
  and the current task. Sentence-builder checkpoints preserve the ordered
  draft and previous feedback. Editing the draft does not count as an attempt.
- Scoped guest saves to the browser. The previous exercise kept results in
  memory for the open page. Restart starts a new round while keeping lifetime
  completion and answer totals.
- Reused the sequential exercise summary rules. The dashboard and API derive
  completed tasks from the same 16 item IDs used by the exercise.
- Verified 200 Node and 26 API tests plus lint, typecheck, formatting, data,
  locale and generated API checks. In a second browser, the draft and earlier
  feedback restored without an extra attempt. Finishing the draft updated the
  account totals, and signing out restored the guest's earlier answer.
- Inspected the local gameplay harness and the restored-builder screenshot.
  The static harness logged the existing CSP meta warning and its missing
  authentication endpoint.

## Conjugation Sprint account progress (Step 8)

- Added a scoped snapshot for best score, best streak, submitted answers,
  pace and tense settings. Restoring opens a fresh sprint with the saved
  settings. Reset clears the previous timer and delayed advance.
- Preserved the legacy best results and pace as guest progress. The old
  record has no answer counters and its timestamp was also written on
  settings changes. New submitted answers provide the lifetime dashboard
  counts and last-played date. Skips and timeouts affect the running score.
- Verified 202 Node, 27 API and 52 browser tests, plus lint, typecheck,
  formatting, and data, locale and generated API checks. A second browser
  restored account results and preferences with a fresh timer. Signing out
  restored the guest's earlier best results.
- Inspected gameplay and the restored account in Chromium. The static
  gameplay server logged the existing CSP meta warning and a missing
  authentication endpoint.

## Original Form Factory account progress (Step 8)

- Added a scoped snapshot for best score, best streak, selected practice mode,
  lifetime answers and the round's ordered task IDs and counters. Restoring
  opens the next unanswered form. Restart deals a new round and preserves
  lifetime results.
- Copied older best scores, streaks and activity dates into the guest store.
  Earlier accuracy represented the last round, so lifetime accuracy uses
  newly submitted answers.
- Verified 204 Node, 28 API and 53 browser tests, plus lint, typecheck,
  formatting, and data, locale and generated API checks. Chromium restored
  the exact next form and practice mode in a second browser, kept lifetime
  totals on restart, and restored the guest's best results after sign-out.
- Inspected gameplay and the restored round in Chromium. The static
  gameplay server logged its missing authentication endpoint.

## Form Factory v2 account progress (Step 8)

- Added a scoped snapshot for best score, best streak, lifetime answers and the
  last chosen deck. Restoring opens the deck picker with that deck marked;
  choosing a deck deals a fresh round.
- Copied older best scores, streaks and activity dates into the guest store.
  Earlier accuracy represented the last round, so lifetime accuracy uses newly
  submitted answers.
- Leaving a round now clears its question. Number keys could previously answer
  the hidden question from the deck picker, which would have counted as an attempt.
- Made the Sentence Surgery sign-out browser check wait for the return
  navigation; it could read the page while it was being replaced.
- Verified 207 Node, 29 API and 54 browser tests, plus lint, typecheck,
  formatting, and data, locale and generated API checks. A second browser
  restored the results and marked deck, then dealt a fresh round. Signing out
  restored the guest's earlier best results.

## Endings Builder account progress (Step 8)

- Added a scoped snapshot for per-form practice strength, the strict setting,
  answer totals and the current prompt. Restoring shows the start screen with
  that prompt ready and writes nothing.
- Copied earlier practice, from the shared store or the oldest `eb-*` keys, into
  the guest store. It held no answer totals.
- Answers, skipping and the strict switch are blocked while the account is being
  checked or a save conflict is open.
- Fixed the prompt card, which always read round 1.
- Verified 210 Node, 29 API and 55 browser tests, plus lint, typecheck,
  formatting, and data, locale and generated API checks, on Node 22. The browser
  run used the preinstalled Chromium and served Bootstrap locally from the npm
  package because the CDN was unreachable. Sign-in and cloud responses were
  simulated; no Dev account was used.

## Passive Voice Builder account progress (Step 8)

- Added a scoped snapshot for XP, streak, answer totals, mode and the current
  sentence, tense and tries used. Restoring writes nothing.
- Copied the earlier XP, streak and activity date into the guest store. It held
  no answer totals.
- Verified 212 Node, 29 API and 56 browser tests on Node 22, plus lint,
  typecheck, formatting, and data, locale and generated API checks. No single
  full browser run after the last change was clean: the shared sign-in, offline
  refresh and dashboard retry tests each failed intermittently and passed when
  repeated. The sign-in test also failed 5 of 30 times on the previous commit.
  Sign-in and cloud responses were simulated.

## Maini vai mainies account progress (Step 8)

- Added a scoped snapshot for XP, streak, answer totals and the unsolved
  sentences of the round with the misses on the current one.
- Copied the earlier XP, streak and activity date into the guest store. It held
  no answer totals.
- Verified 214 Node and 29 API tests on Node 22, plus lint, typecheck,
  formatting, and data, locale and generated API checks. The full browser run
  passed 56 of 57; the Līdzīgo formu treniņš test read the page during its
  sign-out reload, and passed 9 of 10 repeats. Sign-in and cloud responses were
  simulated.

## Kas jādara kam? account progress (Step 8)

- Added account progress for XP, streak, answer totals and the unsolved tasks of
  the round, sharing the snapshot with Maini vai mainies. The two and Passive
  Voice Builder now share one reader for their earlier browser saves.
- The task counter keeps its place in the full round after restoring.
- Verified 216 Node and 29 API tests on Node 22, plus lint, typecheck,
  formatting, and data, locale and generated API checks. Sign-in and cloud
  responses were simulated.

## Kas ir manā mājā? account progress (Step 8)

- Added account progress for XP, best streak, best round score and answer
  totals. Each visit starts a fresh investigation and the clock pauses while the
  account is checked. Earlier browser results stay with the guest.
- Verified 218 Node and 29 API tests on Node 22, plus lint, typecheck,
  formatting, and data, locale and generated API checks. Sign-in and cloud
  responses were simulated.

## Intermittent browser tests

- The sign-in test was catching a real fault: with other tabs open, a login could
  end signed out. A signed-out tab no longer looks up the account when the sign-in
  library reports another tab's login; it restarts the library only after a
  storage notice written behind the account data.
- Both tests passed 60 times each in a row, with sign-in simulated. Still to
  check with a real Dev account and several tabs open.
- The Līdzīgo formu treniņš test now waits for the sign-out redirect.

## Travel Tracker progress sync

- Score, streak, best score, answer totals, shuffle seed and position now follow
  the account. Page load, Start and sign-in do not write progress.
- Verified 221 Node, 29 API and 61 browser tests on Node 22, plus lint, typecheck,
  formatting and generated API checks. Sign-in and cloud responses were simulated.

## Travel Tracker map and trait pairs sync

- The bus and route now share one box with the map, checked at desktop and phone
  widths.
- Rakstura īpašības — pāri follows the account. Verified 222 Node, 29 API and 63
  browser tests on Node 22, plus lint, typecheck, formatting, and data, locale
  and generated API checks. Sign-in and cloud responses were simulated.

## Extended trait pairs sync

- The extended page keeps its own account and guest progress. Verified on Node 22
  with sign-in and cloud responses simulated.

## Rakstura īpašības sync

- The quiz follows the account and resumes its unfinished round. Verified on
  Node 22 with sign-in and cloud responses simulated.

## Pārvietošanās ar priedēkļiem sync

- Results and preferences follow the account. Verified on Node 22 with sign-in
  and cloud responses simulated.

## Word Catcher sync

- Best results and answer totals follow the account; all 21 exercises are
  connected. Verified on Node 22 with sign-in and cloud responses simulated.

## Dev update preparation

- The intermittent My Progress retry test was the cross-tab sign-in bug fixed
  in `94c1fce`: 19 of 150 runs failed without that fix, 150 of 150 passed with it.
- Merged `dev` into the feature branch, keeping the branch's files: `dev` held
  only older copies of the same work.

## Dev review fixes

- Fixed all eight findings from the Dev review and the logout test race, each with a unit or
  browser test. See CHANGELOG 2026-12-27.
- A page that cannot verify a known account warns that answers go to guest progress; it does not
  block play.
- Preview pictures on related-exercise cards are not cached for offline use (about 3.6 MB).
- On Dev since 2026-12-26 and on production since 2026-12-27.
- A second review found eight further problems, mostly in the new recovery path (repeated or
  blocked "Start over", stale board after sign-out, My Progress across tabs). Each is fixed with a
  test. "Start over" now lives in `progress-sync.js`, so all exercises share one behaviour.

## 2026-12-27 - Production release

- The owner accepted Dev. PR #214 merged as `38fcc9e`, the release run passed, the owner approved it,
  and the owner confirmed the production checks. Step 9 is complete.
- The release check found that the offline worker could not install on GitHub Pages; fixed first.
- Fixed after that release and released on 2026-12-28 (PR #215, `5e7f50f`; the owner confirmed
  production works): Similar Word Groups varies its choices, and play continues when browser
  storage fills up mid-game (reproduced first).
