# Word Quest email/password integration

## Deployment boundary

Current release status, 2026-10-18: production is deployed at
`7726f787768b3975c04be3a0692222218f64751e` through the approved October 16 release.
Owner login/save/restores/logout/guest/reset/isolation checks pass. Final counts
are 2 in production, 1 in Dev, with Dev unchanged. See
[the cutover record](email-password-production-cutover.md) for evidence and limits.

Prepared from accepted Dev `ec247afba815119cdfd5cf01b390ceafbd510aca`, after the
owner confirmed real registration/login/API access/refresh/logout/password reset
on Free hosting. PR #208 is deployed to Dev at
`1d94d489bb036a3450b4f838311d2238173b2cca`; CI and public endpoint checks passed.
Live game acceptance initially reported unavailable cloud progress. PR #209 fixes
the reproduced empty response and is deployed at
`5cea6b90fbbbfa7bae1af3c5e58996ffce9e90ee`; CI/deployment and public API checks pass.
The owner confirmed sign-in, cloud save, refresh restore and same-account restore
in another browser. PR #210 is deployed at
`c8060870772747670b47f0e364fc057887b78af0`; CI/deployment succeeded. The owner also
accepted direct sign-out, refresh remaining in guest mode without account XP,
and live two-account isolation with the first account's progress retained.
The owner reported schema-2 External ID Word Quest counts of **1 in progress_dev**
and **0 in progress_prod**. Live Dev placement passes; the current container
setting was not independently reinspected during that Dev check. Production
subsequently released 7726f78 and completed requested live acceptance. The
Microsoft-only recovery build remains `cbed2cc6f70f245a3673548cc5f2deb57e764950`.
Production uses separate identity apps/settings and its verified `progress_prod`
container. No database mutations were performed by the agent.

## Application flow

Production remains the accepted October 16 release above, which syncs Word Quest
only. Dev has the platform login/progress work: all 21 exercises save from gameplay
under one shared sign-in, and a summary endpoint derives account metrics without
exposing raw learning state. See the
[platform checkpoints](platform-progress-plan.md) for implementation, test and
acceptance status.

- Sign in / Create account launches the hosted email/password flow with the
  existing Dev SPA/API registrations and delegated scope. Credentials remain
  inside Microsoft's hosted pages.
- The exact registered `/auth-probe.html` path now completes MSAL's redirect and
  returns to the exact published page that initiated sign-in/out (Home when the
  saved destination is absent or invalid). Query strings, fragments, callback/API
  paths and external URLs are rejected. MSAL v5 receives
  `handleRedirectPromise({navigateToLoginRequestUrl: false})`; callback errors
  display only safe codes and a return link. There is no automatic progress write
  as part of the callback.
- `/api/authConfig` exposes only authority, trusted hostnames, SPA ID, API scope
  and the fixed callback path. `/api/authSession` validates the access token and
  returns only the hashed owner key used for local namespaces. Both use no-store.
- Tokens use `X-Latvian-Authorization`, never URLs, logs, game storage or the
  platform-reserved Authorization header. Current source lets MSAL own shared
  browser localStorage token caching (the deployed baseline uses sessionStorage)
  and silent renewal; interaction-required failures ask for explicit sign-in.
  A write is not replayed automatically after expired/forbidden authentication.
- Both progress handlers validate tokens before accessing Cosmos. The former SWA
  authenticated route gates and principal parser are removed together; old SWA
  cookies/principal headers alone grant no application access. API errors remain
  generic and responses use no-store.
- The temporary auth probe APIs are removed. `AUTH_PROBE_ENABLED` is unused;
  existing EXTERNAL*AUTH*\* Dev settings remain unchanged. No Azure callback,
  permission, resource or plan changes are needed for the Dev integration.

## Ownership and local state

The server derives `extid:` + SHA-256(verified tid + NUL + verified oid) and writes
`${ownerKey}:word-quest` in the existing `/userId` partition. Stored metadata uses
`identityProvider: external-id` and `ownershipSchemaVersion: 2`. Request-supplied
owner/provider/schema metadata never chooses a partition.

The deployed baseline uses the following keys. Current source migrates each
owner into the shared browser store on first use and retains these legacy keys
as a backup. See the [Word Quest integration notes](platform-progress-plan.md#step-5-word-quest-integration).

Guest state uses `llb1:word-quest:v2:guest`; authenticated state uses
`llb1:word-quest:v2:${ownerKey}` with a corresponding `:sync` key. Old unscoped
keys are ignored. Signing in starts a fresh account or restores that account's
cloud copy; guest progress is not imported. Missing cloud records are not written
until there is account progress to save. Existing Cosmos records remain intact.
The missing-record response is literal JSON `null` with an application/json
content type; Azure Functions otherwise omits a `jsonBody: null` payload.

Sign-out clears all SDK accounts/tokens for this app, cancels debounce/retry work,
aborts requests, closes conflict choices and
returns to guest state. Owner transitions also clear the active battle/world, and
late challenge loads or result timers cannot revive the old gameplay context.
A same-owner connection retry can continue gameplay unless the player chooses a
different cloud snapshot. Every load/save/choice checks the captured session
sequence before applying a response. Tokens are bound to the captured SDK account
and verified owner, so a pending snapshot cannot be retargeted to a new account.
Pending snapshots persist until acknowledgement. A revision conflict requires
an explicit local/cloud choice before a replacement write.

Sign-out passes the active account's opaque MSAL `loginHint` or ID-token
`login_hint` as `logoutHint`, while omitting `account` so MSAL still clears every
app account. Enable the `login_hint` optional **ID** claim in Token configuration
for the Dev SPA (and the separate production SPA during setup). Sign in again to
obtain the new claim. Email addresses are never substituted for this hint. If the
claim is absent, provider logout retains its account picker; local logout still
clears the session. Production uses service worker v30; current source uses a newer cache,
which caches every exercise with its modules, styles and data for offline use.
See [Microsoft's promptless logout guidance](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/logout#promptless-logout).

Guest play works offline after assets are cached, including refresh and visited
battle data. If authentication/configuration cannot be verified on a reload,
the page opens the separate guest namespace; account-local snapshots remain
stored and become available when that account can be verified again. An existing
signed-in page can continue locally through an outage; cloud writes resume only
after its session/cloud revision have been checked. While an account cannot be
verified, exercises say that answers are saved only as guest progress; when
verification recovers they switch to the account without moving guest data into it.
If the cloud returns an older revision than this browser has already saved, the
read is retried and then offered to the learner as a conflict.

## Dev acceptance after merge

1. Verify deployment/CI and health, anonymous progress/session rejection and
   public configuration. Confirm removed probe endpoints return 404.
2. Open Dev Word Quest in a usual browser; sign in using the accepted test
   email/password account. A new account shows a fresh account message.
3. Complete a node, wait for Saved to cloud, refresh and confirm the same XP.
   Sign in in another browser and verify cloud restore.
4. Sign out and confirm the guest namespace. Sign in to a second temporary
   email/password account, verify fresh/independent progress and then switch back.
   If a second email is unavailable, document that limit before release.
5. Verify logout/password reset/session renewal, desktop/mobile status and guest
   offline behavior. Keep passwords/codes/tokens/header values private.
6. Confirm Dev storage is still `progress_dev`. No production release until
   available live game acceptance and the release decision are recorded.

The remaining placement check uses only settings and aggregate counts: confirm
the Dev `COSMOS_PROGRESS_CONTAINER` value is `progress_dev`, then run this
read-only query in `llb1`'s `progress_dev` and `progress_prod` containers:

```sql
SELECT VALUE COUNT(1) FROM c
WHERE c.identityProvider = "external-id"
  AND c.ownershipSchemaVersion = 2
  AND c.gameId = "word-quest"
```

Dev should contain the saved new account records; production should contain none
before cutover. Record only counts and the non-secret container setting. A second
account that has not saved progress need not yet have a cloud record.

## Recovery and production preparation

Dev recovery is the accepted probe/Microsoft game build above with its matching
route gates and settings. New account records need not be visible through it.
Never recover by weakening JWT checks.

Separate production registrations/settings, the exact callback and `progress_prod`
are configured; the SDK staging workflow is merged into main. Both workflows run
`node scripts/build-auth-client.mjs .swa-static`; local startup/E2E uses
`npm run build:auth-client`. The merged production workflow preserves the
manual release, exact-commit CI and approval gate, and stages the SDK for builds
that include its script. See [the production cutover guide](email-password-production-cutover.md).
