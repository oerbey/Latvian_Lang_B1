# Platform login and exercise progress

## Delivery checkpoint

Steps 1–7 are implemented on `feature/platform-progress-contracts`. Step 1
introduced the registry of 21 published exercises and pure progress contracts.
Step 2 adds shared account controls, validated callback return navigation and
cross-tab session invalidation. Step 3 enables API read/write for Word Quest and
Darbības Vārdi and adds authenticated account summaries. Step 4 adds reusable
browser storage and synchronization. Word Quest and original Darbības Vārdi
now use it during gameplay. My Progress shows their summaries and links to all
registered exercises. Step 8 has connected Darbības Vārdi V2, Form Factory v3,
Sentence Surgery, Līdzīgo formu treniņš, Nākt ar priedēkļiem, Conjugation Sprint,
the original Form Factory, Form Factory v2, Endings Builder,
Passive Voice Builder, Maini vai mainies, Kas jādara kam?, Kas ir manā mājā?,
Travel Tracker, both Rakstura īpašības pair pages, the Rakstura īpašības quiz,
Pārvietošanās ar priedēkļiem and English → Latvian Word Catcher, so all 21
exercises are connected. Step 9 is complete: the owner accepted Dev, and
production release `38fcc9e` was deployed and accepted on 2026-12-27. Follow-up release `5e7f50f`
was accepted on 2026-12-28.

The agreed experience is one email/password login across exercises and browser
tabs, a My Progress page with summaries and Continue links, and cross-device
restoration of saved learning state. Guest and account progress remain separate;
there is no automatic import. Detailed answer history and historical charts are
outside this version. Keep existing identity resources, verified owner IDs, Cosmos
containers and Dev/production separation.

Implement one numbered step at a time, verify its acceptance criteria, record
results in `progress.md` and stop at the checkpoint before the next step.

| Step | Change                                        | Acceptance checkpoint                                                                                                                                       | Status      |
| ---- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1    | Exercise registry and progress contracts      | Every published exercise is registered; Word Quest and Darbības Vārdi fixtures validate, restore and summarize                                              | Implemented |
| 2    | Shared login/navigation and cross-tab session | Login from Home works on other exercise pages and tabs; logout clears the displayed account in every tab; callback returns to a validated local destination | Implemented |
| 3    | Multi-exercise API and summary endpoint       | Server-owned partition access, exercise validation, missing records and revision conflicts pass API tests; existing Word Quest responses remain compatible  | Implemented |
| 4    | Owner-scoped storage and reusable sync        | Pending saves survive refresh; offline recovery, conflict choice, account changes and revisioned reset pass tests                                           | Implemented |
| 5    | Word Quest uses shared services               | Existing account, guest, logout, delayed-response and conflict checks pass with existing saved progress and account isolation                               | Implemented |
| 6    | Original Darbības Vārdi pilot                 | A partially matched board and statistics restore after refresh and on another device; guest state stays independent                                         | Implemented |
| 7    | My Progress page                              | Word Quest and Darbības Vārdi summaries agree with saved state; mobile/accessibility and empty/offline/partial-error states pass                            | Implemented |
| 8    | Remaining exercise integrations, individually | Each exercise passes adapter, sync, dashboard and cross-device acceptance before the next integration                                                       | Implemented |
| 9    | Dev acceptance and production release         | Two-account/two-tab/two-browser checks and full CI pass; release uses the existing manual production approval workflow                                      | Implemented |

## Contract interface

`src/lib/exercise-registry.js` exports immutable `EXERCISES` and
`getExercise(gameId)`. An entry has a stable `id`, page `href`, display `title`,
`tracking` (`cloud` or `planned`), intended `resume` policy and supported summary
`metrics`. Versions and the two trait-matching pages have distinct IDs. Titles
and URLs can change without changing persistent IDs. Exclude Home, the callback,
design prototypes and landing concepts from the exercise inventory.

`src/lib/progress/index.js` exports `getProgressAdapter(gameId)`. It returns an
adapter for `word-quest`, `darbibas-vards`, `darbibas-vardi-v2`,
`form-factory-v3`, `sentence-surgery-passive`, `similar-word-groups`,
`prefixed-coming-verbs`, `conjugation-sprint`, `form-factory`,
`form-factory-v2`, `endings-builder`, `passive-lab`, `maini-vai-mainies`, `duty-dispatcher` or `decl6-detective`. Other IDs return `null`. These
exercises are connected in the registry.
Neither module performs storage, authentication, network access or migration.

Adapters expose:

- `schemaVersion`: currently `1`.
- `maxBytes`: maximum UTF-8 JSON payload size. Word Quest retains 64 KiB; the
  matching snapshot permits 256 KiB to include per-word statistics, five recent
  sets, the locked set and the current board. A full current vocabulary fixture
  checks that the matching snapshot fits. Step 3 applies the matching limit to
  its API saves while preserving Word Quest's existing 64 KiB validator. The
  deployed production API remains Word Quest-only until a separate release.
- `createDefault()`: a fresh empty snapshot on every call.
- `validate(data)`: `null` for valid saved data, otherwise an error string.
- `normalize(data, context?)`: validate and return a detached restored snapshot;
  `null` or an omitted snapshot returns defaults. Invalid/future schemas throw
  `TypeError` so a caller can report failure without rewriting the stored data.
- `summarize(data, context?)`: derive summaries from raw saved data without
  recording activity or modifying the snapshot. Missing historical metrics
  remain `null`; call this before filling legacy missing fields with defaults.

The common summary fields are `attempts`, `correct`, `accuracy` (rounded integer
percentage) and `lastPlayedAt` (ISO timestamp or `null`). Zero attempts has no
accuracy (`null`), rather than a misleading 0%. Additional metrics appear only
where supported: `xp`, `bestScore`, `bestStreak`, `wordsPractised`,
`completion: { completed, total }`, `coverage: { practised, total }`, and mastery
derived from an exercise's existing learning rules when its adapter is added.
Completion, vocabulary exposure and mastery are different concepts.

The summary endpoint derives these metrics from the verified owner's saved
records, not a separate browser-supplied summary. Missing records,
tracking not yet connected and unavailable cloud data are distinct UI states.

## Step 3 API contract and packaging

Step 3 enabled `word-quest` and `darbibas-vards`. Step 8 adds
`darbibas-vardi-v2`, `form-factory-v3`, `sentence-surgery-passive`,
`similar-word-groups`, `prefixed-coming-verbs`, `conjugation-sprint`,
`form-factory`, `form-factory-v2`, `endings-builder`, `passive-lab`,
`maini-vai-mainies`, `duty-dispatcher` and `decl6-detective`.
`CLOUD_PROGRESS_GAME_IDS` describes API readiness,
independently of the registry's game/UI `tracking` rollout. Catalogue entries
without an adapter are rejected by read/write endpoints with HTTP 400, before
accessing Cosmos. Add an adapter and regenerate the API package when integrating
another exercise; do not accept arbitrary data for every catalogue ID.

- `GET /api/getProgress?gameId=<enabled-id>` returns the existing public progress
  envelope or literal JSON `null` for a missing record. Word Quest's shape and
  owner/exercise IDs are unchanged.
- `POST /api/saveProgress` retains `{ gameId, data, expectedRevision }`, the
  existing `{ ok, item }` response, server-derived ownership and revision/ETag
  conflicts. The matching payload uses the Step 1 validator; Word Quest retains
  its previously accepted optional/legacy fields and schema-version handling.
  No snapshot normalization or migration runs during these API writes.
- `GET /api/getProgressSummary` returns `{ userId, exercises }`. The owner is
  verified by the API; request user IDs do not select a partition. Each of the
  21 exercise entries is `{ gameId, tracking, status, summary }`. `summary` is
  derived from stored data, never a separately submitted metrics object.

Summary `status` values are:

| Status          | Meaning                                                                                  | Summary                 |
| --------------- | ---------------------------------------------------------------------------------------- | ----------------------- |
| `saved`         | An enabled exercise has a readable saved snapshot                                        | Adapter-derived metrics |
| `not-started`   | An enabled exercise has no account record                                                | `null`                  |
| `not-connected` | No API adapter exists for this exercise yet                                              | `null`                  |
| `unavailable`   | A saved record cannot be summarized, including an unsupported schema or invalid revision | `null`                  |

The registry reports `cloud` for connected exercises. The dashboard uses the
flag to show their metrics.
Do not manufacture zero metrics for any `null` summary. A storage/query outage
returns HTTP 503 rather than a misleading empty account; individual unreadable
records return `unavailable` without preventing other rows from loading.

The summary query is parameterized, explicitly targets the verified `/userId`
partition and selects only canonical IDs for enabled games. It returns no raw
per-word statistics, current boards, world snapshots, SDK claims or private
Cosmos/ownership metadata. Word Quest completion uses the same world node counts
as gameplay; matching coverage uses current dataset IDs. Last answer activity is
not inferred from record update time. All progress APIs remain token-protected
and no-store, and service worker v32 bypasses private API traffic while caching
new public transport dependencies.

The browser transport retains existing load/save result shapes, validates both
the requested owner and requested game on responses/conflicts, and adds
`loadCloudProgressSummary({ userId, signal })`, returning `{ status, exercises }`.
It rejects wrong-owner, missing/duplicate exercise and malformed summary
responses, and discards cancelled responses even after JSON parsing.

Azure deploys `api/` independently of the website. Run
`npm run build:progress-api` after editing shared registry/contract modules or
rebuilding `data/words.json`. The script generates
`api/generated/progress-contracts/`, including an ESM package marker, the portable
shared modules and current vocabulary-ID context. The API imports only that
local package; it never reaches into a parent website checkout. Generated
artifacts are committed and must not be hand-edited. `npm run build:all` includes
this build. `npm run validate:progress-api` and CI verify exact source/artifact
parity without rewriting files. A standalone-package test loads the API and its
contracts without website sources present.

### Word Quest compatibility

- Retain the existing root `data` shape: `schemaVersion`, `xp`, `level`, `streak`,
  `bestStreak`, `worlds`, `totalCorrect` and `totalWrong`. Do not wrap it in a new
  state/metrics envelope or change `${ownerKey}:word-quest` record IDs.
- Normalize legacy snapshots without a schema version by supplying version 1
  defaults. Retain additional saved fields and detach nested objects. Future
  explicit schema versions are unsupported by this adapter; this does not change
  today's API validator.
- `attempts = totalCorrect + totalWrong`; accuracy uses that denominator. If a
  historical counter is absent, do not infer it from XP or level.
- Supply authoritative `context.worldNodeCounts` from the game's world
  definitions to calculate completion. Count unique in-range numeric node IDs
  only; ignore retired worlds. Without definitions, completion is unavailable.
- The current snapshot has no answer-activity timestamp. `lastPlayedAt` stays
  `null`; do not substitute the server record's update time, which may reflect a
  map visit. Resume at the saved world/node checkpoint, not inside a battle.
- Step 5 copies eligible guest/account data into the shared store for the same
  owner. The old keys remain available as a backup.

### Original Darbības Vārdi snapshot

The complete example is `test/fixtures/progress/darbibas-vards.json`.

| Field          | Meaning                                                                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stats`        | Map from the existing `lv\|en` matching ID to `{ correct, incorrect, lastSeen }`; `lastSeen` is answer time in Unix milliseconds, with 0 meaning unknown |
| `settings`     | `language` (`en`/`ru`), `boardSize` (6/8/10/12), `mode` (`all`/`locked`), `lockedSetSize` (integer at least 5), `prioritizeMistakes`                     |
| `lockedSet`    | Ordered word IDs, next-board `cursor`, `lastSliceStart`, and serialized per-word `priorityChain` counts (0–2)                                            |
| `recentSets`   | At most five recent arrays of word IDs, used for new-mix selection                                                                                       |
| `currentBoard` | `null` or `{ itemIds, matchedIds, wrong }` for the active/completed board; matched IDs must belong to that board                                         |

Keep the existing item ID rule (`lv` + `|` + English translation) regardless of
the selected translation language. A translation edit can retire an ID; do not
silently credit the edited item as already practised. Speech preferences remain
device-local and are excluded from the canonical snapshot, along with transient
selected tiles and feedback timers.

Supply `context.itemIds` from the loaded dataset when restoring or calculating
coverage. Omit it only when the dataset is unavailable; an explicit empty array
means there are no current items. Normalize deduplicates IDs, removes retired
IDs from sets/boards and remaps the cursor to the next surviving item without
advancing it. Retain retired statistics for lifetime answer totals. Coverage
counts only current dataset IDs with at least one correct or incorrect answer.
`wordsPractised` counts distinct historically attempted words. Neither metric
claims mastery. Last activity is the latest known timestamp of an attempted word.

The matching exercise restores the snapshot before enabling answers. It disables
matched pairs and derives the board score from unique `matchedIds`. Restoring
a board adds no attempts or rewards and leaves the locked cursor in place.
Each mutation saves a coherent snapshot.

On first guest use, the exercise copies valid learning fields from `dv_config`,
`dv_activeSet`, `dv_cursor`, `dv_recentSets`, and `dv_stats` into the guest store.
Old saves have no recorded board, language or board size. The original guest
keys remain as a backup and `dv_speak` stays device-local.

## Remaining exercise contracts and integration order

All planned integrations record new answer totals/activity from actual answer
events. Preserve available legacy metrics; missing historical counters stay
unavailable. A page visit, settings change or sync retry is not activity.
Checkpoint resumes restore learning state and begin at a safe prompt boundary.
Round resumes restore cumulative results/preferences and start a fresh timed or
animated round; they do not resurrect timers or award interrupted-round results.

| Order | Exercise ID                  | Learning state to preserve/add                                                          | Additional summaries                                  |
| ----- | ---------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Pilot | `darbibas-vards`             | Matching snapshot above                                                                 | Words practised, coverage                             |
| 1     | `darbibas-vardi-v2`          | Per-verb mastery/scheduling records, XP, streaks, rounds, language/preferences          | Existing mastery, XP, best streak                     |
| 2     | `form-factory-v3`            | Per-item mastery/scheduling, XP, deck, rounds                                           | Existing mastery, XP, best streak                     |
| 3     | `sentence-surgery-passive`   | Completed IDs, attempts, correct count, topic/order settings                            | Completed items                                       |
| 4     | `similar-word-groups`        | Completed task IDs, current group/task, answer results                                  | Completed tasks                                       |
| 5     | `prefixed-coming-verbs`      | Completed item IDs, current section/item, answer results                                | Completed items                                       |
| 6     | `conjugation-sprint`         | Best score/streak, pace and tense preferences                                           | Best score/streak                                     |
| 7     | `form-factory`               | Best score/streak, practice mode, ordered round and progress                            | Best score/streak                                     |
| 8     | `form-factory-v2`            | Best score/streak, deck preferences                                                     | Best score/streak                                     |
| 9     | `endings-builder`            | Per-item practice strength, strict setting, prompt checkpoint                           | Words practised; strength is not a mastery percentage |
| 10    | `passive-lab`                | XP, streak, settings and prompt checkpoint                                              | XP                                                    |
| 11    | `maini-vai-mainies`          | XP, streak, settings and prompt checkpoint                                              | XP                                                    |
| 12    | `duty-dispatcher`            | XP, streak, task checkpoint                                                             | XP                                                    |
| 13    | `decl6-detective`            | XP/streak and best round score; start a fresh timed investigation                       | XP, best score                                        |
| 14    | `travel-tracker`             | Level, route, seed, started flag, score/streak and safe question boundary               | Best score                                            |
| 15    | `character-traits-match`     | Independent matching snapshot using the shared matching adapter pattern                 | Words practised, coverage                             |
| 16    | `character-traits-expansion` | Independent matching snapshot, separate from standard matching                          | Words practised, coverage                             |
| 17    | `character-traits`           | Mode, per-word completed practice, last result, group results and prompt checkpoint     | Completed items                                       |
| 18    | `week1`                      | Separate Match/Forge result totals, vocabulary unit/mode/preferences; start fresh round | Best score                                            |
| 19    | `english-latvian-arcade`     | Best score/streak and result totals; start fresh arcade round                           | Best score/streak                                     |

The trait matching pages currently share `traits_match_*` local keys. Those
unscoped legacy values remain guest history; do not copy them into two account
records or claim that activity belongs to both variants. Their later integration
must keep new per-exercise account progress independent.

## Step 4 storage and sync integration

Create one `createProgressSync(gameId, { onChange })` per exercise page. Call
`setSession(userId)` with the verified owner or `null` for guest play. Tell the
service when connectivity changes with `setOnline`. Account transitions replace
the current view and abort requests and timers. Call `dispose` when the service
is no longer needed.

- `onChange` and `view()` provide detached snapshots with the current owner,
  status, progress and pending flag. Render new data from that view.
- `saveLocal(data)` and `reset()` return whether the browser accepted the change.
  Reset writes exercise defaults as a normal revisioned snapshot. Failed writes
  leave the last stored snapshot intact. `retry()` reopens local storage after a
  local error or rechecks the cloud revision after a network error. After an
  authentication failure, call `setSession` again with a reverified owner.
- The browser stores one record per owner and exercise at
  `llb1:progress:v1:<gameId>:<owner-or-guest>`. The snapshot, base revision, and
  pending flag are saved together. A delayed acknowledgement preserves newer
  edits. The service checks for changes by other tabs before writing or
  acknowledging. The cloud still uses the server's conditional revision checks.
- When a newer cloud revision differs from pending local data, the view exposes
  both snapshots. Pass the current conflict ID to `resolveConflict('local', id)`
  or `resolveConflict('cloud', id)`. An outdated choice has no effect. Refresh
  or reconnect checks the current revision again before permitting a save.

## Step 5 Word Quest integration

Word Quest uses the shared service for guest and account saves, cloud revisions,
and conflict choices. Shared navigation handles login and logout. The game still
shows its sync status and prompts for conflict choices. A change of owner clears
the active battle. Reconnecting with identical saved progress keeps it open.

The first open of each owner’s new storage key copies any valid snapshot from
`llb1:word-quest:v2:<owner-or-guest>` and reads the associated `:sync` key for an
account’s pending state. Pending changes retain their base revision where known.
If the old split keys disagree, the game snapshot takes precedence because the
old writer saved it first. Divergent legacy progress without a known pending base
requires a choice. Later opens use the shared record and the old keys remain as
a backup. The migration keeps guest and account data separate. Pre-v2 unscoped
data remains outside this migration.

Service worker v34 caches the shared sync modules and both exercises’ offline
dependencies.

## Step 6 Darbības Vārdi integration

The matching exercise uses the shared sync service and saves after answers, new
boards, language changes and study mode changes. Restoration reuses the saved
board and locked set position. Completed pairs stay disabled and restoration
adds no attempts or rewards. Translation tiles are shuffled again when the
board is displayed. The score for the open board and lifetime attempt metrics
are shown separately. Coverage counts practised entries from the current
vocabulary and the API uses the same item IDs. Pronunciation stays on the device.

The browser test restores a partially completed board in an independent browser
context using a fixture account and API. It verifies that the board, score,
language, and locked cursor resume without additional writes, and that logout
restores the original guest’s progress.

## Step 7 My Progress dashboard

The dashboard loads both account summaries with one authenticated request and
links to all 21 exercises. Tracking for the remaining exercises is marked as
coming soon. The cards use exercise-specific metrics such as Word Quest nodes
completed and Darbības Vārdi vocabulary coverage. Missing metrics are omitted.

Guests can view browser history, including supported legacy saves. The dashboard
reads the old keys without migrating them. If a cloud summary is unavailable
and the account has already been verified, the page can show a labelled copy
from that owner's browser store. A fresh offline visit shows guest history.
Sign-out and account switches clear the old view and cancel in-flight account
reads. The dashboard is available in English, Latvian and Russian and its assets
are precached by service worker v35.

## Step 8 Darbības Vārdi V2 integration

V2 stores its own versioned checkpoint and mastery records with account sync.
Continue resumes at the next unanswered verb and builds its prompt from the
current deck and saved language. The checkpoint preserves round XP, streaks,
answer counts and scheduled retries. Explicitly ending a round discards its
checkpoint and retains the lifetime results. Opening a checkpoint awards no XP.

Legacy V2 data migrates into the browser's guest namespace. The original key
remains available as a backup. Account saves preserve translation language,
pronunciation and haptics preferences. My Progress counts mastered verbs using
the same mastery threshold and normalized deck as the game.

## Step 8 Form Factory v3 integration

Form Factory v3 saves the selected deck, mastery schedule, XP, streaks and
current round. Continue rebuilds the next unanswered form in that deck and
preserves the round counters and scheduled retries. Starting a new deck or
explicitly ending the round replaces or clears the checkpoint. Legacy saves are
copied into the guest store. The dashboard counts mastered forms against the
same full dataset as the exercise, including its extension items.

## Step 8 Sentence Surgery integration

The checkpoint retains the selected topic, queue order and unanswered repair.
For an unfinished sentence it also retains earlier wrong choices and the
revealed hint. Once the repair is solved, the same save records completion and
moves the checkpoint to the next sentence. Review mode preserves its place and
keeps its existing rule for completion. Interface language remains a
device preference shared with the rest of the platform.

The dashboard derives repaired sentences from the current dataset and keeps
lifetime answer counts. Previously saved local progress is copied to the guest
store and keeps its original key as a backup.

## Step 8 Similar Word Groups integration

Līdzīgo formu treniņš saves its current task, wrong choices, feedback outcome
and round score. Reloading or opening it in another browser restores that
checkpoint. A task counts as finished when the learner answers correctly or
the exercise reveals its answer after two wrong choices. Accuracy uses every
submitted choice. Restart starts a fresh practice round and keeps lifetime
completion and answer totals. The previous exercise kept results in memory
for the open page. Guest saves now persist in the browser independently of
account saves.

## Step 8 Nākt ar priedēkļiem integration

The exercise saves completed items, lifetime answers, round score and the
current task. It restores the selected choice or sentence-builder word order,
including prior feedback. Only submitted choices and checks affect accuracy.
Restart clears the round score and keeps lifetime totals. This exercise
previously kept results in memory for the open page. Guest saves now persist
in the browser independently of accounts.

## Step 8 Conjugation Sprint integration

Conjugation Sprint syncs best score, best streak, pace and tense preferences.
A restored session starts a fresh sprint using those settings. In timed mode
the learner starts the first countdown explicitly. Submitted answers update
lifetime accuracy. Skips and timeouts affect the current sprint score.

The older browser save migrates to the guest store with its best results and
pace. Historical answer counts are unavailable. The older timestamp could
record a settings change, so the dashboard shows last played once the learner
submits an answer with the new integration.

## Step 8 Original Form Factory integration

The original Form Factory saves choice or build mode, the ordered round and its
score and streak. Continue opens the next unanswered form. If the last answer
finished the round, Continue shows the results. Restart deals a fresh round
while keeping lifetime scores and answer totals. Submitting a form updates
lifetime accuracy and last played. Unsubmitted text stays in the open page.

The previous browser save supplies best score, best streak and last played
for guest play. Its accuracy describes a single round, so lifetime accuracy
starts with new answers. The original, v2 and v3 keep independent progress.

## Step 8 Form Factory v2 integration

Form Factory v2 saves best score, best streak, answer totals and the last chosen
deck. Continue opens the deck picker with that deck marked, and choosing a deck
deals a fresh round. Interrupted rounds are not resumed, but every submitted
answer counts toward lifetime accuracy and last played. Choosing a deck is not
activity.

The previous browser save supplies best score, best streak and last played for
guest play. It held accuracy for a single round and no deck, so lifetime accuracy
starts with new answers and no deck is marked until one is chosen.

## Step 8 Endings Builder integration

Endings Builder saves the practice strength of each form, the strict setting,
answer totals and the current prompt. Continue opens the start screen with the
prompt ready and keeps its round number and counters. A solved prompt is
followed by a new one. Ending tiles are shuffled again. Skipping moves the
checkpoint without counting an answer. The dashboard counts distinct words
with practice recorded; strength is not a mastery percentage.

Earlier browser practice and the strict setting move to the guest store. The
previous save held no answer totals or activity date.

## Step 8 Passive Voice Builder integration

Passive Voice Builder saves XP, streak, answer totals, the chosen mode and the
current sentence and tense with the number of tries used on it, so reloading
does not restore full points. A solved sentence is followed by a new one.
Unsubmitted text and selections stay in the open page, and builder choices
start empty. The hint appears after a first miss, including a restored one.

The earlier browser XP, streak and activity date move to the guest store.
Answer totals were not recorded before.

## Step 8 Maini vai mainies integration

Maini vai mainies saves XP, streak, answer totals and the unsolved sentences of
the round, with the misses on the current one so reloading does not restore full
points. Finishing a round clears the checkpoint and the next visit shuffles a new
one. The earlier browser XP, streak and activity date move to the guest store.

## Step 8 Kas jādara kam? integration

Kas jādara kam? shares the round snapshot used by Maini vai mainies: XP, streak,
answer totals and the unsolved tasks with the misses on the current one. A
restored round opens on that task; otherwise the learner presses Start. Changing
accounts clears the board. The earlier browser XP, streak and activity date move
to the guest store.

## Step 8 Kas ir manā mājā? integration

The detective game saves XP, best streak, best round score and answer totals.
Every visit starts a fresh investigation; timers, lives and the current clue are
not restored. A round's score counts towards the best when the round ends by
winning or running out of lives or time, so an abandoned round does not count.
Answer totals count word-form choices, not room searches. The clock pauses while
the account is checked. The earlier XP, best streak and activity date move to
the guest store.

## Step 8 Travel Tracker integration

Travel Tracker saves score, streak, best score, answer totals and where to resume:
the shuffle seed with the level and route. A solved or revealed route resumes at
the next one; hint misses on the current route are not kept. Pressing Start alone
saves nothing. Restarting clears the score and keeps the best score. The earlier
browser score and position move to the guest store.

## Step 8 Rakstura īpašības — pāri integration

The trait pair page keeps the matching snapshot: per-word statistics, study
settings, the locked set and the current board. Start continues an unfinished
board instead of dealing another. The earlier `traits_match_*` keys, which both
trait pages wrote, move to this page's guest store only and never to an account.

The extended page keeps the same snapshot under its own ID. Its progress starts
empty, shows the saved board on arrival and is never mixed with the standard page.

## Step 8 Rakstura īpašības integration

The optimist/pessimist and translation quiz saves the chosen mode, the words
answered correctly, answer totals, the last round result and the unfinished
round. A restored round replays its answers, so the score and mistakes match,
and continues at the first unanswered word. Choosing a mode or restarting drops
the saved round without counting as activity. Earlier browser saves held only
the last result, which stays with the guest.

## Step 8 Pārvietošanās ar priedēkļiem integration

The prefix movement game saves separate Match and Forge answer totals, Match
rounds, the best score, the mode, difficulty, deck size and UI language. The
best score is the most pairs solved in one Match round. Boards are not resumed:
a restore deals a fresh round. The page lists all units together, so there is no
unit selection to save. Earlier versions kept nothing in the browser.

## Step 8 English → Latvian Word Catcher integration

Word Catcher saves best score, best streak and answer totals after every catch
or miss. Rounds are not resumed: a restore returns to the start screen. The game
is held while account progress is being checked. Earlier versions kept nothing
in the browser. This was the last exercise to connect.

## Verification and release

Step 1's Node tests cover catalogue/nav/homepage parity, published page existence,
immutable IDs/capabilities, legacy Word Quest wire compatibility, absent historical
metrics, partial/completed board restoration, dataset changes, retired statistics,
unknown schemas, malformed/oversized payloads and a full-vocabulary snapshot.
No browser UI changes are included in this step.

Step 2 adds shared navigation account status, login/logout and a My Progress
entry page that links to existing Word Quest results. Exercise summary cards are
still Step 7. Shared labels use the current page language (LV/EN/RU). The pinned
MSAL SDK loads on demand after public configuration succeeds; guest exercise
loading is independent of account availability.

MSAL now owns a `localStorage` cache shared by tabs on the same site origin.
Existing per-tab sessions may need to sign in again after this update; do not
manually copy tokens between caches. Return destinations live in tab-scoped
session storage and accept only exact published page paths, without queries,
fragments, APIs or external URLs. Missing or inaccessible return state falls back
to Home. Sign-out uses the same safe return behavior and existing registered
callback, so no identity-registration changes are required.

The auth service exposes synchronous `onAuthChange` notifications and invalidates
verified owner/token generations before views can continue. SDK account events
trigger fresh SDK cache initialization before token acquisition, preventing
lookups against incomplete asynchronous cross-tab cache imports. Web Locks
serialize first-time SDK initialization where available. A separate same-origin
sign-out signal clears other tabs before provider logout finishes. Completed
sign-in sends a refresh signal after the SDK cache is ready. Both signals carry
no account data. The API verifies identity through `/api/authSession`.
Focus/page restoration also reconciles the active account.

Word Quest has a minimal auth-change subscriber to cancel pending synchronization,
close conflicts and clear battles/account views on owner transitions. Step 5
moved synchronization to the shared service and preserved the cloud wire shape.
Same-owner renewal uses its existing reconnection path. Late parsed session responses cannot
revive a signed-out owner. Service worker v31 precaches the new public modules and
progress entry page; callbacks and private API responses still bypass caching.

Step 2 tests exercise real MSAL hosted redirects, safe error returns, one login
across three open pages/tabs, a new tab restoring the shared session, two-account
switching, logout during a battle, mobile navigation, unavailable auth and SDK
download retry. Unit tests cover immediate sign-out propagation, stale token and
session-response rejection, subscriber failures and callback destination safety.

After each implementation step, update `progress.md` and add only implemented
behavior to `CHANGELOG.md`. Use Node 20 and the repository checks. Before a PR,
run root/API tests, lint, formatting, typecheck, data/i18n validation and Playwright.
Later Dev acceptance must verify two accounts, two tabs, two browsers, offline
recovery and conflict handling. Production deployment remains a separate action
through the existing exact-SHA CI and manual environment approval workflow.
