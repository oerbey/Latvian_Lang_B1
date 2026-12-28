# Email/password production cutover

## Current release — 2026-12-28

Production runs `5e7f50f60f64571eed74a47b1872dbde1f136456` (PR #215): shuffled Similar
Word Groups choices and continued play when browser storage is full.
[Release run #4](https://github.com/oerbey/Latvian_Lang_B1/actions/runs/52150729130)
passed validation and all CI jobs; the owner approved the production environment and
deployment succeeded at 07:05 UTC. No production settings changed. The owner confirmed
that production works.

To roll back, redeploy `38fcc9ec4f4bba4b59dc196aa29ce39598251895`. Stored progress stays compatible.

## Progress sync release — 2026-12-27

That release ran `38fcc9ec4f4bba4b59dc196aa29ce39598251895` (PR #214), with shared
login and progress sync for all 21 exercises. [Release run](https://github.com/oerbey/Latvian_Lang_B1/actions/runs/52105186461)
passed validation and all CI jobs; the owner approved the production environment and
deployment succeeded at 12:12 UTC. No production settings changed.

The owner confirmed on production: existing Word Quest progress, saving in another
exercise and My Progress, the same account in a second browser, and separation from a
second account. Password reset, a new registration and record counts were not
separately reported for this release.

Its rollback target was `7726f787768b3975c04be3a0692222218f64751e`. Word Quest records
stay compatible, and records for other exercises remain stored but unused.

## First release status — 2026-10-18

Accepted Dev: `c8060870772747670b47f0e364fc057887b78af0`. Automated checks and
owner registration/login/reset/save/refresh/second-browser/logout/guest/isolation
checks pass. Before cutover, owner-reported External ID schema-2 Word Quest
record counts were 1 in `progress_dev`, 0 in `progress_prod`.

At that date production ran `7726f787768b3975c04be3a0692222218f64751e`. The Microsoft-only
recovery build remains `cbed2cc6f70f245a3673548cc5f2deb57e764950`. Production
registrations, permissions, flow assignment and public settings are configured
and verified in Azure.
PR #211 merged into `main` at `7726f787768b3975c04be3a0692222218f64751e` on
2026-10-14. Its [main CI run](https://github.com/oerbey/Latvian_Lang_B1/actions/runs/38613990816)
passed. The owner explicitly approved starting the exact PR #211 release on
2026-10-16. [Release run #2](https://github.com/oerbey/Latvian_Lang_B1/actions/runs/38943213266)
passed release validation and all three CI jobs. The owner approved the production
environment review; deployment succeeded. Checkout logs verify the deployed
application is 7726f78, while workflow metadata references current main d4c4b1.
Public production checks pass: health/authConfig 200 with production app IDs,
anonymous session/read/write 401 with no-store, retired probes/migration 404,
and callback/auth helper/SDK/license/SW v30 present. Owner acceptance and final
storage placement passed by 2026-10-18: 2 records in `progress_prod`, 1 in
`progress_dev`, with Dev unchanged from its pre-release count. The separate GitHub Pages
deployment does not deploy the Azure API. The setup record below was verified on
2026-10-14.

### Verified production setup

| Item                      | Verified value                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------- |
| API app                   | Latvian Progress API Production — `c5d82e66-0e90-46ac-a3b6-dd6d4d7614da`           |
| SPA app                   | Latvian Email Password Production — `c06ad00d-a006-4bdb-8ea2-c1e85d5454c2`         |
| API scope                 | `api://c5d82e66-0e90-46ac-a3b6-dd6d4d7614da/progress.access`, enabled, Admins only |
| Access token version      | API manifest `requestedAccessTokenVersion: 2`                                      |
| Flow                      | EmailPasswordProduction, email with password, Email Address only                   |
| Flow application          | Only the production SPA above                                                      |
| Logout claim              | SPA optional ID-token `login_hint`                                                 |
| Consented SPA permissions | `openid`, `offline_access`, production API delegated `progress.access`             |
| Storage                   | Production `COSMOS_PROGRESS_CONTAINER=progress_prod`                               |
| Hosting                   | Existing Latvian SWA, Free                                                         |

The owner explicitly authorized production Platform Policies acceptance and
these three consented permissions. The SPA's default ungranted Graph User.Read
was removed before consent. No client secret was created. Existing tenant email
recovery remains the accepted Dev baseline; actual production reset is still an
acceptance check. Setup used Latvian Learning Customers for registrations and
Default Directory for hosting. No RTU directory was selected.

## 1. Configure separate production applications — completed

Use **Latvian Learning Customers**, tenant
`9e6866a8-fb0e-43ba-b4bb-e993e4a68c20`, domain
`latvianlangb1users.onmicrosoft.com`. Never use the RTU directory. Keep existing
Free hosting and Basic customer identity features; no secrets, paid add-ons or
new hosting resource are required.

- Register **Latvian Progress API Production**, single tenant. Set v2 access
  tokens, expose `api://c5d82e66-0e90-46ac-a3b6-dd6d4d7614da/progress.access` as an enabled
  delegated scope with administrator consent. Record its public client ID.
- Register **Latvian Email Password Production**, single tenant public SPA.
  Register the exact SPA callback
  `https://red-ocean-014d1e603.4.azurestaticapps.net/auth-probe.html`, also used as
  the post-logout return URI. Do not add Dev or wildcard callbacks to this app.
- Add optional **ID-token** claim `login_hint` to the production SPA so logout
  can identify the current provider session without an account picker.
- Grant the SPA only `openid`, `offline_access` and the production API's delegated
  `progress.access` permission. Remove unused Graph permissions from the SPA.
  Admin consent and any mandatory Platform Policies acceptance must have owner
  authorization for these production apps; earlier Dev-specific approvals are
  recorded separately.
- Create **EmailPasswordProduction** signup/signin flow using email/password,
  email verification and email address collection. Assign only the production
  SPA. Keep email-based password recovery available and SMS disabled.
- Record both public app IDs, flow assignment, permissions and claim setup.
  No password, code, raw token or customer identity belongs in source control.

## 2. Configure the existing production environment — completed

Use SWA **Latvian**, resource group **AZ-myWebApp**, existing subscription
`10aa66d9-0316-488d-b11c-8e2362fd79bf`. Select its **production** environment.
Keep existing Cosmos credentials/database and `COSMOS_PROGRESS_CONTAINER=progress_prod`.
Preserve the Microsoft-only recovery settings until the release is accepted.

Set these public authentication settings only after the production apps exist:

| Setting                       | Value                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| `EXTERNAL_AUTH_AUTHORITY`     | `https://latvianlangb1users.ciamlogin.com/`                                                            |
| `EXTERNAL_AUTH_TENANT_ID`     | `9e6866a8-fb0e-43ba-b4bb-e993e4a68c20`                                                                 |
| `EXTERNAL_AUTH_API_AUDIENCE`  | `c5d82e66-0e90-46ac-a3b6-dd6d4d7614da`                                                                 |
| `EXTERNAL_AUTH_SPA_CLIENT_ID` | `c06ad00d-a006-4bdb-8ea2-c1e85d5454c2`                                                                 |
| `EXTERNAL_AUTH_SCOPE`         | `progress.access`                                                                                      |
| `EXTERNAL_AUTH_ISSUER`        | `https://9e6866a8-fb0e-43ba-b4bb-e993e4a68c20.ciamlogin.com/9e6866a8-fb0e-43ba-b4bb-e993e4a68c20/v2.0` |
| `EXTERNAL_AUTH_JWKS_URI`      | `https://latvianlangb1users.ciamlogin.com/9e6866a8-fb0e-43ba-b4bb-e993e4a68c20/discovery/v2.0/keys`    |

Verify issuer/JWKS through the trusted tenant's discovery document before saving.
Do not enable probe/migration settings or replace existing deployment secrets.
Adding these settings does not replace the old application's handlers; the code
cutover occurs at the approved release.

## 3. Release the reviewed implementation — completed

PR #211 merged the accepted Dev code, production SDK staging and main's existing
release protections. The reviewed main candidate is
`7726f787768b3975c04be3a0692222218f64751e`. Merging does not automatically deploy
Azure production. A later candidate must receive review and the same release checks.

Dispatch **Azure Static Web Apps production release** from `main`, selecting the
reviewed full main commit SHA. The workflow checks main ancestry and the
authenticated baseline, runs CI on that exact commit, then waits for the existing
`production` environment approval. Deployment checks out the same SHA.

Staging archives tracked files, removes source API/workflow directories from the
static artifact, and builds the pinned public MSAL SDK/license into it. The API
deploys from `api`. Older Microsoft-only recovery commits without the auth build
script skip SDK staging. Do not dispatch an email/password build before its
production configuration is ready.

## 4. Production acceptance

Completed evidence:

| Check                                                  | Result                                           |
| ------------------------------------------------------ | ------------------------------------------------ |
| Release validation, quality/unit, API and browser CI   | Passed on the selected release commit            |
| Production deployment and public endpoint/asset checks | Passed, 2026-10-16                               |
| Email/password sign-in, save and refresh restore       | Owner confirmed pass                             |
| Same-account restore in another browser                | Owner confirmed pass                             |
| Direct logout and guest separation after refresh       | Owner confirmed pass                             |
| Password reset and sign-in restoring progress          | Owner confirmed pass                             |
| Second account isolation and first account restore     | Owner confirmed pass                             |
| Final schema-2 External ID Word Quest counts           | Owner reported production 2, Dev 1 on 2026-10-18 |

Registration/email verification was accepted on Dev. The owner reused customer
accounts for production sign-in; a brand-new production signup was not separately
reported. Distinct production/Dev app IDs are verified and automated validation
rejects wrong audience/client; no live cross-environment bearer-token transfer
was performed. No credentials, raw tokens or player records were inspected by
the agent. The requested production rollout acceptance is complete.

The following checklist is retained for future releases:

- Verify deployment/CI SHA, public authConfig with the production app IDs, health,
  anonymous session/read/write rejection and retired probe/migration routes.
- Owner registers/signs in with an email/password account. Existing Microsoft
  accounts/progress are not imported. Complete a node, wait for Saved to cloud,
  then check refresh and same-account restore in another browser.
- Verify direct logout, guest separation after refresh, password reset, renewed
  sign-in and two-account isolation. Keep credentials/tokens private.
- Confirm `progress_prod` contains the new production writes using metadata/counts.
  Record the Dev count before this check and confirm it remains unchanged.
- Confirm production and Dev use distinct SPA/API IDs. Their tokens must not
  authorize the other environment; exact audience/client validation remains on.
- Record deployed SHA, public settings, counts, owner acceptance and Free/Basic
  configuration. Retain the existing deployment approval gate.

## Recovery to Microsoft-only sign-in

For an ordinary rollback, use the version named under Current release. As a last resort, redeploy `cbed2cc6f70f245a3673548cc5f2deb57e764950` through the manual main release
workflow, with its matching Microsoft-only route/authentication settings and
`progress_prod`. New External ID records remain intact but are not accessible
through the Microsoft-only owner scheme. The owner permits fresh accounts and
does not require migration. Never weaken JWT or principal checks to recover.

References: [MSAL logout](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/logout),
[customer user flows](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-user-flow-sign-up-sign-in-customers).
